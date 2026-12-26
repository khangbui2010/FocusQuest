import { IDNRAdapter, DNRRule } from '../chrome/dnrAdapter.ts';
import { ITabsAdapter, ChromeTab } from '../chrome/tabsAdapter.ts';
import { FocusProfile } from '../types/profiles.ts';
import { SessionSnapshot } from '../types/session.ts';
import { DomainNormalizer } from '../core/profiles/domainNormalizer.ts';
import {
  BLOCKED_REDIRECT_REGEX_FILTER,
  BLOCKED_RETURN_USE_REGEX_SUBSTITUTION,
  BlockingDiagnosticSnapshot,
  BlockingRedirectMode,
  BlockingRestoreCounts,
  buildBlockedPageUrl,
  isOwnBlockedPageUrl,
  parseBlockedReturnUrl,
} from '../core/blocking/blockedReturn.ts';

export const FOCUS_BLOCK_RULE_BASE_ID = 20000;
export const BLOCKED_PAGE_PATH = '/blocked.html';
export const RESTORE_STAGGER_MS = 120;
export const MAX_RESTORE_TABS_PER_PASS = 50;

export interface BlockingCoordinatorOptions {
  readonly extensionId?: string;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly nowFn?: () => number;
  readonly useRegexSubstitution?: boolean;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
export const EXEMPT_URL_SCHEMES = [
  'file:',
  'view-source:',
  'devtools:',
  'chrome-search:',
  'chrome:',
  'chrome-extension:',
  'about:',
  'edge:',
  'blob:',
] as const;

/**
 * Background session state is the single source of truth for whether Focus
 * Quest may block websites.
 *
 * Blocking is only allowed while a session is RUNNING and, for Pomodoro modes,
 * only during the FOCUS phase. Breaks (short and long) and PAUSED sessions must
 * leave every blocking mechanism disabled.
 */
export function isWebsiteBlockingActive(
  session: SessionSnapshot | null | undefined
): boolean {
  if (!session || session.status !== 'RUNNING') return false;
  if (session.mode === 'POMODORO_COUNTDOWN' || session.mode === 'POMODORO_STOPWATCH') {
    return session.pomodoroState?.currentPhase === 'FOCUS';
  }
  return true;
}

export class BlockingCoordinator {
  /**
   * Monotonic intent version used to make later phase decisions win over
   * in-flight DNR operations from an older phase. A stale FOCUS apply can
   * never re-enable rules after the session moved to a break.
   */
  private blockingIntentVersion = 0;
  private desiredBlocking = false;

  /**
   * Serializes DNR writes so the *last* phase intent always wins. Without this,
   * a slow FOCUS apply could finish after a newer break clear and leave rules
   * installed in Chrome.
   */
  private blockingQueue: Promise<void> = Promise.resolve();
  private readonly extensionId?: string;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly nowFn: () => number;
  private readonly useRegexSubstitution: boolean;
  private redirectMode: BlockingRedirectMode = 'none';
  private lastRestore: BlockingRestoreCounts = { restored: 0, skipped: 0, failed: 0 };
  private lastRestoreAt: number | null = null;

  constructor(
    private dnr: IDNRAdapter,
    private tabs?: ITabsAdapter,
    options?: BlockingCoordinatorOptions
  ) {
    this.extensionId =
      options && 'extensionId' in options
        ? options.extensionId || undefined
        : typeof chrome !== 'undefined' && chrome.runtime?.id
          ? chrome.runtime.id
          : undefined;
    this.sleep = options?.sleep ?? defaultSleep;
    this.nowFn = options?.nowFn ?? (() => Date.now());
    this.useRegexSubstitution =
      options?.useRegexSubstitution ?? BLOCKED_RETURN_USE_REGEX_SUBSTITUTION;
  }

  /**
   * Privacy-safe blocking diagnostics (enums & counts only — never URLs or hostnames).
   */
  getDiagnostics(): BlockingDiagnosticSnapshot {
    return {
      redirectMode: this.redirectMode,
      lastRestore: { ...this.lastRestore },
      lastRestoreAt: this.lastRestoreAt,
    };
  }

  private beginBlockingSync(shouldBlock: boolean): number {
    this.blockingIntentVersion += 1;
    this.desiredBlocking = shouldBlock;
    return this.blockingIntentVersion;
  }

  private isIntentVersionCurrent(version: number): boolean {
    return version === this.blockingIntentVersion;
  }

  /**
   * Apply or clear *all* Focus Quest blocking mechanisms for the intended
   * state. Later calls supersede earlier in-flight ones.
   */
  async syncBlocking(shouldBlock: boolean, profile: FocusProfile | null): Promise<void> {
    const effective = shouldBlock && !!profile;
    const version = this.beginBlockingSync(effective);

    const run = this.blockingQueue.then(() =>
      this.applyBlockingIntent(version, effective, profile)
    );
    // Keep the queue alive even if one intent fails; the caller still sees the error.
    this.blockingQueue = run.catch(() => undefined);
    return run;
  }

  private async applyBlockingIntent(
    version: number,
    effective: boolean,
    profile: FocusProfile | null
  ): Promise<void> {
    // A newer intent is already queued behind us: let it decide the final state.
    if (!this.isIntentVersionCurrent(version)) return;

    if (effective && profile) {
      await this.applyAllowlistRules(profile, version);
      if (this.isIntentVersionCurrent(version) && this.desiredBlocking) {
        await this.redirectAlreadyOpenBlockedTabs(profile, version);
      }
      return;
    }

    // Strict ordering: remove blocking rules FIRST so restored tabs aren't caught again.
    await this.clearBlockingRules(version);
    if (this.isIntentVersionCurrent(version) && !this.desiredBlocking) {
      await this.restoreBlockedTabs(version);
    }
  }

  /**
   * Convert an array of user domain patterns (e.g. ['wikipedia.org', '*.github.com'])
   * into clean requestDomains suitable for declarativeNetRequest condition exclusion.
   */
  private extractExcludedDomains(allowedDomains: string[]): string[] {
    const cleanList: string[] = [];
    for (const pattern of allowedDomains) {
      const normalized = DomainNormalizer.normalizeHostname(pattern);
      if (!normalized) continue;
      // Strip leading '*.' if present for DNR domain matching
      const baseDomain = normalized.startsWith('*.') ? normalized.slice(2) : normalized;
      if (!cleanList.includes(baseDomain)) {
        cleanList.push(baseDomain);
      }
    }
    return cleanList;
  }

  /**
   * Apply allowlist-only blocking rules for an active session.
   * If allowedDomains is empty, ALL external web pages are blocked.
   * If allowedDomains has domains, only those domains are accessible; all others are blocked/redirected.
   */
  async applyAllowlistRules(profile: FocusProfile, intentVersion?: number): Promise<void> {
    if (intentVersion !== undefined && !this.isIntentVersionCurrent(intentVersion)) return;

    const existingRules = await this.dnr.getDynamicRules();
    if (intentVersion !== undefined && !this.isIntentVersionCurrent(intentVersion)) return;

    const existingRuleIds = existingRules.map((r) => r.id);

    const excludedDomains = this.extractExcludedDomains(profile.allowedDomains);
    const excludedField = excludedDomains.length > 0 ? excludedDomains : undefined;

    const buildLegacyRule = (): DNRRule => ({
      id: FOCUS_BLOCK_RULE_BASE_ID,
      priority: 1,
      action: {
        type: 'redirect',
        redirect: {
          extensionPath: BLOCKED_PAGE_PATH,
        },
      },
      condition: {
        urlFilter: '|http*', // Match http:// and https:// URLs
        resourceTypes: ['main_frame'],
        excludedRequestDomains: excludedField,
      },
    });

    const shouldTryRegex = Boolean(this.useRegexSubstitution && this.extensionId);
    if (shouldTryRegex && this.extensionId) {
      const regexRule: DNRRule = {
        id: FOCUS_BLOCK_RULE_BASE_ID,
        priority: 1,
        action: {
          type: 'redirect',
          redirect: {
            regexSubstitution: `chrome-extension://${this.extensionId}/blocked.html?u=\\0`,
          },
        },
        condition: {
          regexFilter: BLOCKED_REDIRECT_REGEX_FILTER,
          resourceTypes: ['main_frame'],
          excludedRequestDomains: excludedField,
        },
      };

      try {
        await this.dnr.updateDynamicRules({
          removeRuleIds: existingRuleIds,
          addRules: [regexRule],
        });
        this.redirectMode = 'regex_substitution';
        return;
      } catch {
        // Fallback immediately to extensionPath rule if Chrome rejects regexSubstitution
        if (intentVersion !== undefined && !this.isIntentVersionCurrent(intentVersion)) return;
        await this.dnr.updateDynamicRules({
          removeRuleIds: existingRuleIds,
          addRules: [buildLegacyRule()],
        });
        this.redirectMode = 'extension_path';
        return;
      }
    }

    await this.dnr.updateDynamicRules({
      removeRuleIds: existingRuleIds,
      addRules: [buildLegacyRule()],
    });
    this.redirectMode = 'extension_path';
  }

  /**
   * Remove all active blocking rules (when session is idle, completed, or stopped).
   */
  async clearBlockingRules(intentVersion?: number): Promise<void> {
    if (intentVersion !== undefined && !this.isIntentVersionCurrent(intentVersion)) return;

    const existingRules = await this.dnr.getDynamicRules();
    if (intentVersion !== undefined && !this.isIntentVersionCurrent(intentVersion)) return;
    if (existingRules.length === 0) return;

    const existingRuleIds = existingRules.map((r) => r.id);
    await this.dnr.updateDynamicRules({
      removeRuleIds: existingRuleIds,
    });
  }

  /**
   * Reconcile current DNR state with expected session status.
   * Ensures blocking is active only when session is RUNNING.
   * When PAUSED, IDLE, COMPLETED, ABANDONED, or INTERRUPTED, blocking is cleared.
   */
  async reconcile(sessionStatus: string | null | undefined, activeProfile: FocusProfile | null): Promise<void> {
    const isActiveSession = sessionStatus === 'RUNNING';

    if (isActiveSession && activeProfile) {
      await this.applyAllowlistRules(activeProfile);
      await this.redirectAlreadyOpenBlockedTabs(activeProfile);
    } else {
      await this.clearBlockingRules();
      if (!this.desiredBlocking) {
        await this.restoreBlockedTabs();
      }
    }
  }

  private isProtectedOrInternalUrl(url: string): boolean {
    const trimmed = url.trim();
    const lower = trimmed.toLowerCase();
    if (
      trimmed === BLOCKED_PAGE_PATH ||
      EXEMPT_URL_SCHEMES.some((scheme) => lower.startsWith(scheme))
    ) {
      return true;
    }

    // Only external HTTP/HTTPS pages are within host_permissions scope (`http://*/*`, `https://*/*`).
    // Without the broad `tabs` permission, Chromium does not expose `tab.url` for non-HTTP tabs
    // such as top-level `data:`, `chrome://`, or `mailto:`; leave non-HTTP schemes untouched.
    if (!lower.startsWith('http://') && !lower.startsWith('https://')) {
      return true;
    }

    const host = DomainNormalizer.normalizeHostname(trimmed);
    if (host === 'chromewebstore.google.com' || host.endsWith('.chromewebstore.google.com')) {
      return true;
    }

    return false;
  }

  /**
   * Redirect any currently open HTTP/HTTPS tabs that are not in the profile's allowlist to blocked.html.
   * Strictly preserves exempt internal/local schemes (chrome:, about:, file:, blob:, etc.),
   * Chrome Web Store, non-HTTP schemes, and allowlisted tabs. Safe against API absence or errors.
   */
  async redirectAlreadyOpenBlockedTabs(profile: FocusProfile, intentVersion?: number): Promise<number> {
    if (!this.tabs) return 0;
    try {
      const openTabs = await this.tabs.query({});
      let redirectedCount = 0;
      const legacyBlockedUrl =
        typeof chrome !== 'undefined' && chrome.runtime?.getURL
          ? chrome.runtime.getURL('blocked.html')
          : BLOCKED_PAGE_PATH;

      for (const tab of openTabs) {
        // Stop as soon as a newer phase intent (e.g. a break) supersedes this one.
        if (
          intentVersion !== undefined &&
          (!this.isIntentVersionCurrent(intentVersion) || !this.desiredBlocking)
        ) {
          return redirectedCount;
        }

        if (!tab.id || !tab.url) continue;

        // Never touch exempt schemes, non-HTTP schemes, or Chrome Web Store
        if (this.isProtectedOrInternalUrl(tab.url)) {
          continue;
        }

        const isAllowed = DomainNormalizer.isUrlAllowed(tab.url, profile.allowedDomains);
        if (!isAllowed) {
          const targetBlockedUrl = this.extensionId
            ? buildBlockedPageUrl(this.extensionId, tab.url)
            : legacyBlockedUrl;
          await this.tabs.update(tab.id, { url: targetBlockedUrl });
          redirectedCount++;
        }
      }
      return redirectedCount;
    } catch (err) {
      console.warn('BlockingCoordinator: safe warning during redirectAlreadyOpenBlockedTabs:', err);
      return 0;
    }
  }

  /**
   * Restore any tabs currently sitting on this extension's `blocked.html?u=<url>` page
   * back to their original http/https URL. Idempotent when no blocked tabs exist.
   * Stops immediately if a newer blocking intent supersedes this pass.
   */
  async restoreBlockedTabs(intentVersion?: number): Promise<BlockingRestoreCounts> {
    if (!this.tabs || !this.extensionId) {
      return { restored: 0, skipped: 0, failed: 0 };
    }
    const shouldStop = (): boolean =>
      intentVersion !== undefined &&
      (!this.isIntentVersionCurrent(intentVersion) || this.desiredBlocking);

    if (shouldStop()) {
      return { restored: 0, skipped: 0, failed: 0 };
    }

    let restored = 0;
    let skipped = 0;
    let failed = 0;

    try {
      const openTabs = await this.tabs.query({});
      if (shouldStop()) {
        return { restored: 0, skipped: 0, failed: 0 };
      }

      let attempted = 0;
      for (const tab of openTabs) {
        if (shouldStop() || this.desiredBlocking) {
          break;
        }
        if (!tab.id || !tab.url) continue;
        if (!isOwnBlockedPageUrl(tab.url, this.extensionId)) continue;

        const targetUrl = parseBlockedReturnUrl(tab.url, this.extensionId);
        if (!targetUrl) {
          skipped++;
          continue;
        }

        if (attempted >= MAX_RESTORE_TABS_PER_PASS) {
          break;
        }

        if (attempted > 0 && RESTORE_STAGGER_MS > 0) {
          await this.sleep(RESTORE_STAGGER_MS);
          if (shouldStop() || this.desiredBlocking) {
            break;
          }
        }

        attempted++;
        try {
          await this.tabs.update(tab.id, { url: targetUrl });
          restored++;
        } catch {
          failed++;
        }
      }
    } catch {
      // Non-fatal query error; keep counts observed so far
    }

    if (restored > 0 || skipped > 0 || failed > 0) {
      this.lastRestore = { restored, skipped, failed };
      this.lastRestoreAt = this.nowFn();
    }

    return { restored, skipped, failed };
  }

  /**
   * Evaluate a tab update event during an active session.
   * If an HTTP/HTTPS tab navigates to a domain not in the allowlist, redirects to blocked.html.
   * Strictly preserves exempt internal/local schemes, non-HTTP schemes, and allowlisted domains.
   */
  async handleTabUpdate(
    tabId: number,
    changeInfo: { status?: string; url?: string },
    tab: ChromeTab,
    activeProfile: FocusProfile | null,
    session?: SessionSnapshot | null
  ): Promise<boolean> {
    // When the caller supplies the authoritative session, enforce the phase
    // gate here as well so breaks can never redirect navigations.
    if (session !== undefined && !isWebsiteBlockingActive(session)) return false;
    if (!this.tabs || !activeProfile || tabId < 0) return false;
    const url = changeInfo.url || tab.url;
    if (!url) return false;

    // Never touch exempt internal/local schemes, non-HTTP schemes, or Chrome Web Store
    if (this.isProtectedOrInternalUrl(url)) {
      return false;
    }

    const isAllowed = DomainNormalizer.isUrlAllowed(url, activeProfile.allowedDomains);
    if (!isAllowed) {
      const targetBlockedUrl = this.extensionId
        ? buildBlockedPageUrl(this.extensionId, url)
        : typeof chrome !== 'undefined' && chrome.runtime?.getURL
          ? chrome.runtime.getURL('blocked.html')
          : BLOCKED_PAGE_PATH;
      await this.tabs.update(tabId, { url: targetBlockedUrl });
      return true;
    }
    return false;
  }
}
