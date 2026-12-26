/**
 * Pure URL helpers & shared types for P10.1 blocked-tab auto-return.
 *
 * Format carried solely inside the blocked tab's own URL (zero storage writes):
 *   chrome-extension://<extension-id>/blocked.html?u=<verbatim http/https URL>
 */

export const BLOCKED_RETURN_USE_REGEX_SUBSTITUTION = true;
export const MAX_RETURN_URL_LENGTH = 8192;
export const BLOCKED_RETURN_QUERY_MARKER = '?u=';
export const BLOCKED_PAGE_FILENAME = 'blocked.html';
export const BLOCKED_REDIRECT_REGEX_FILTER = '^https?://.+$';

export type BlockingRedirectMode = 'regex_substitution' | 'extension_path' | 'none';

export interface BlockingRestoreCounts {
  readonly restored: number;
  readonly skipped: number;
  readonly failed: number;
}

export interface BlockingDiagnosticSnapshot {
  readonly redirectMode: BlockingRedirectMode;
  readonly lastRestore: BlockingRestoreCounts;
  readonly lastRestoreAt: number | null;
}

// ASCII control chars (0x00–0x1F, 0x7F)
// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;

function hasControlOrEdgeWhitespace(raw: string): boolean {
  return raw !== raw.trim() || CONTROL_CHAR_RE.test(raw);
}

function isSafeExtensionId(extensionId: unknown): extensionId is string {
  if (typeof extensionId !== 'string') return false;
  if (extensionId.length === 0) return false;
  if (hasControlOrEdgeWhitespace(extensionId)) return false;
  return !/[/?#\\]/.test(extensionId);
}

function validateReturnTarget(rawUrl: string): string | null {
  if (typeof rawUrl !== 'string') return null;
  if (rawUrl.length === 0 || rawUrl.length > MAX_RETURN_URL_LENGTH) return null;
  if (hasControlOrEdgeWhitespace(rawUrl)) return null;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  // Strictly allow only http: and https: (never chrome-extension:, javascript:, data:, file:, etc.)
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  if (!parsed.hostname || parsed.hostname.length === 0) {
    return null;
  }
  if (parsed.href.length > MAX_RETURN_URL_LENGTH) {
    return null;
  }
  return parsed.href;
}

/**
 * Returns `chrome-extension://<extensionId>/blocked.html` (or `/blocked.html` if id is missing).
 */
export function getBlockedPageBaseUrl(extensionId: string): string {
  if (!isSafeExtensionId(extensionId)) {
    return `/${BLOCKED_PAGE_FILENAME}`;
  }
  return `chrome-extension://${extensionId}/${BLOCKED_PAGE_FILENAME}`;
}

/**
 * Builds `chrome-extension://<extensionId>/blocked.html?u=<originalUrl>` verbatim (no re-encoding).
 * If `originalUrl` is invalid or longer than MAX_RETURN_URL_LENGTH, omits `?u=`.
 */
export function buildBlockedPageUrl(extensionId: string, originalUrl: string): string {
  const base = getBlockedPageBaseUrl(extensionId);
  if (!isSafeExtensionId(extensionId)) {
    return base;
  }
  if (validateReturnTarget(originalUrl) === null) {
    return base;
  }
  return `${base}${BLOCKED_RETURN_QUERY_MARKER}${originalUrl}`;
}

/**
 * Extracts and validates the original http/https URL after the FIRST `?u=` marker.
 * Deliberately does NOT use URLSearchParams so `?`, `&`, and `#fragment` remain intact.
 */
export function parseBlockedReturnUrl(blockedPageHref: string, extensionId: string): string | null {
  if (typeof blockedPageHref !== 'string' || !isSafeExtensionId(extensionId)) {
    return null;
  }
  const prefix = `${getBlockedPageBaseUrl(extensionId)}${BLOCKED_RETURN_QUERY_MARKER}`;
  if (!blockedPageHref.startsWith(prefix)) {
    return null;
  }
  const rawTarget = blockedPageHref.slice(prefix.length);
  return validateReturnTarget(rawTarget);
}

/**
 * Returns true iff `url` points to this extension's own `blocked.html` page (with or without `?u=`).
 */
export function isOwnBlockedPageUrl(url: string, extensionId: string): boolean {
  if (typeof url !== 'string' || !isSafeExtensionId(extensionId)) {
    return false;
  }
  const base = getBlockedPageBaseUrl(extensionId);
  return url === base || url.startsWith(`${base}?`) || url.startsWith(`${base}#`);
}

/**
 * Returns only the hostname of a valid http/https URL for safe UI display (never full URL/query).
 */
export function getReturnHostForDisplay(url: string): string | null {
  const validated = validateReturnTarget(url);
  if (!validated) return null;
  try {
    return new URL(validated).hostname || null;
  } catch {
    return null;
  }
}
