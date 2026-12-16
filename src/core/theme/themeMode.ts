/**
 * UI Theme Mode helpers for Focus Quest (P8.15).
 * Supports 'system' | 'light' | 'dark' across Popup, Settings, Modals, ErrorBoundary, and blocked.html.
 * Independent of game sky clock / pixel art canvas rendering.
 */

export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_MODE_STORAGE_KEY = 'fq_theme_mode';
export const DEFAULT_THEME_MODE: ThemeMode = 'system';
export const LIGHT_THEME_COLOR = '#f8fafc';
export const DARK_THEME_COLOR = '#0f172a';

export function isValidThemeMode(value: unknown): value is ThemeMode {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function sanitizeThemeMode(value: unknown): ThemeMode {
  return isValidThemeMode(value) ? value : DEFAULT_THEME_MODE;
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

export function resolveEffectiveTheme(
  mode: ThemeMode,
  systemPrefersDark: boolean
): ResolvedTheme {
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';
  return systemPrefersDark ? 'dark' : 'light';
}

export function readCachedThemeMode(): ThemeMode {
  if (typeof window === 'undefined') {
    return DEFAULT_THEME_MODE;
  }
  try {
    return sanitizeThemeMode(window.localStorage?.getItem(THEME_MODE_STORAGE_KEY));
  } catch {
    return DEFAULT_THEME_MODE;
  }
}

export function writeCachedThemeMode(mode: ThemeMode): void {
  if (typeof window === 'undefined') {
    return;
  }
  const sanitized = sanitizeThemeMode(mode);
  try {
    window.localStorage?.setItem(THEME_MODE_STORAGE_KEY, sanitized);
  } catch {
    // Ignore storage quota/security errors
  }
}

export function applyThemeToDocument(
  mode: ThemeMode,
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined,
  systemPrefersDark: boolean = getSystemPrefersDark()
): ResolvedTheme {
  const sanitized = sanitizeThemeMode(mode);
  const resolved = resolveEffectiveTheme(sanitized, systemPrefersDark);

  if (doc?.documentElement) {
    doc.documentElement.classList?.toggle('dark', resolved === 'dark');
    doc.documentElement.setAttribute?.('data-theme-mode', sanitized);
    doc.documentElement.setAttribute?.('data-resolved-theme', resolved);
    if (doc.documentElement.style) {
      doc.documentElement.style.colorScheme = resolved;
    }
  }

  if (doc && typeof doc.querySelector === 'function') {
    const themeColorMeta = doc.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute(
        'content',
        resolved === 'dark' ? DARK_THEME_COLOR : LIGHT_THEME_COLOR
      );
    }
  }

  return resolved;
}

export function subscribeSystemDarkPreference(
  onChange: (prefersDark: boolean) => void
): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  let mql: MediaQueryList;
  try {
    mql = window.matchMedia('(prefers-color-scheme: dark)');
  } catch {
    return () => {};
  }

  const handleChange = (event: MediaQueryListEvent) => {
    onChange(Boolean(event.matches));
  };

  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', handleChange);
    return () => mql.removeEventListener('change', handleChange);
  }

  if (typeof mql.addListener === 'function') {
    mql.addListener(handleChange);
    return () => mql.removeListener(handleChange);
  }

  return () => {};
}
