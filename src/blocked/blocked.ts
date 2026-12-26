import { STORAGE_KEYS } from '../storage/storageKeys.ts';
import { resolveLocale, translate } from '../i18n/translator.ts';
import { SupportedLocale } from '../i18n/types.ts';
import { UserSettings } from '../types/storageSchema.ts';
import {
  ThemeMode,
  applyThemeToDocument,
  readCachedThemeMode,
  sanitizeThemeMode,
  subscribeSystemDarkPreference,
  writeCachedThemeMode,
} from '../core/theme/themeMode.ts';
import {
  getReturnHostForDisplay,
  parseBlockedReturnUrl,
} from '../core/blocking/blockedReturn.ts';

const READY_FALLBACK_DELAY_MS = 80;

export function resolveBlockedReturnHost(
  href: string | undefined,
  extensionId: string | undefined
): string | null {
  if (!href || !extensionId) return null;
  const parsed = parseBlockedReturnUrl(href, extensionId);
  if (!parsed) return null;
  return getReturnHostForDisplay(parsed);
}

export function applyBlockedTranslations(
  locale: SupportedLocale,
  doc: Document,
  href?: string,
  extensionId?: string
): void {
  if (!doc) return;
  if (doc.documentElement) {
    doc.documentElement.lang = locale;
  }
  doc.title = translate(locale, 'blocked.pageTitle');

  const titleEl = doc.getElementById('blocked-title');
  if (titleEl) {
    titleEl.textContent = translate(locale, 'blocked.heading');
  }

  const descEl = doc.getElementById('blocked-desc');
  if (descEl) {
    descEl.textContent = translate(locale, 'blocked.description');
  }

  const badgeEl = doc.getElementById('blocked-badge');
  if (badgeEl) {
    badgeEl.textContent = translate(locale, 'blocked.badge');
  }

  const hostEl = doc.getElementById('blocked-return-host');
  if (hostEl) {
    const resolvedHost = resolveBlockedReturnHost(href, extensionId);
    if (resolvedHost) {
      hostEl.textContent = translate(locale, 'blocked.attemptedHost', { host: resolvedHost });
      hostEl.hidden = false;
      hostEl.removeAttribute?.('hidden');
    } else {
      hostEl.textContent = '';
      hostEl.hidden = true;
      hostEl.setAttribute?.('hidden', '');
    }
  }
}

function revealBlockedCard(doc: Document): void {
  const cardEl = doc.getElementById('blocked-card');
  if (cardEl) {
    cardEl.setAttribute('data-ready', 'true');
  }
}

export interface BlockedStorageLike {
  local?: {
    get: (
      keys: string | string[],
      callback?: (items: Record<string, unknown>) => void
    ) => Promise<Record<string, unknown>> | void;
  };
  onChanged?: {
    addListener: (
      cb: (changes: Record<string, { newValue?: unknown }>, areaName: string) => void
    ) => void;
    removeListener?: (
      cb: (changes: Record<string, { newValue?: unknown }>, areaName: string) => void
    ) => void;
  };
}

export function initBlockedPage(
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined,
  storageApi: BlockedStorageLike | undefined =
    typeof chrome !== 'undefined' && chrome.storage ? (chrome.storage as BlockedStorageLike) : undefined,
  pageHref: string | undefined =
    typeof window !== 'undefined' && window.location ? window.location.href : undefined,
  extensionId: string | undefined =
    typeof chrome !== 'undefined' && chrome.runtime ? chrome.runtime.id : undefined
): () => void {
  if (!doc) return () => {};

  let currentThemeMode: ThemeMode = readCachedThemeMode();
  applyThemeToDocument(currentThemeMode, doc);

  const fallbackTimer = setTimeout(() => {
    revealBlockedCard(doc);
  }, READY_FALLBACK_DELAY_MS);

  const applyFromSettings = (settingsRaw: unknown) => {
    const settings = settingsRaw as Partial<UserSettings> | undefined;
    const locale = resolveLocale(settings?.language);
    currentThemeMode = sanitizeThemeMode(settings?.themeMode);
    writeCachedThemeMode(currentThemeMode);
    applyThemeToDocument(currentThemeMode, doc);
    applyBlockedTranslations(locale, doc, pageHref, extensionId);
    revealBlockedCard(doc);
    clearTimeout(fallbackTimer);
  };

  if (storageApi?.local?.get) {
    try {
      let callbackHandled = false;
      const maybePromise = storageApi.local.get(STORAGE_KEYS.SETTINGS, (items) => {
        callbackHandled = true;
        applyFromSettings(items?.[STORAGE_KEYS.SETTINGS]);
      });

      if (maybePromise && typeof (maybePromise as Promise<Record<string, unknown>>).then === 'function') {
        (maybePromise as Promise<Record<string, unknown>>)
          .then((items) => {
            if (!callbackHandled) {
              applyFromSettings(items?.[STORAGE_KEYS.SETTINGS]);
            }
          })
          .catch(() => {
            applyFromSettings(undefined);
          });
      }
    } catch {
      applyFromSettings(undefined);
    }
  } else {
    applyFromSettings(undefined);
  }

  const handleStorageChange = (
    changes: Record<string, { newValue?: unknown }>,
    areaName: string
  ) => {
    if (areaName !== 'local') return;
    if (changes[STORAGE_KEYS.SETTINGS]) {
      applyFromSettings(changes[STORAGE_KEYS.SETTINGS].newValue);
    }
  };

  if (storageApi?.onChanged?.addListener) {
    storageApi.onChanged.addListener(handleStorageChange);
  }

  const unsubscribeSystemTheme = subscribeSystemDarkPreference((prefersDark) => {
    if (currentThemeMode === 'system') {
      applyThemeToDocument('system', doc, prefersDark);
    }
  });

  return () => {
    clearTimeout(fallbackTimer);
    unsubscribeSystemTheme();
    if (storageApi?.onChanged?.removeListener) {
      storageApi.onChanged.removeListener(handleStorageChange);
    }
  };
}

if (
  typeof document !== 'undefined' &&
  typeof chrome !== 'undefined' &&
  Boolean(chrome.storage?.local) &&
  Boolean(document.getElementById('blocked-card'))
) {
  initBlockedPage(document, chrome.storage as BlockedStorageLike);
}
