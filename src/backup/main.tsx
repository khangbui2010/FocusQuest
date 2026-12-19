import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { STORAGE_KEYS } from '../storage/storageKeys.ts';
import { I18nProvider } from '../i18n/I18nContext.tsx';
import { resolveLocale } from '../i18n/translator.ts';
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
import { ErrorBoundary } from '../ui/components/ErrorBoundary.tsx';
import { BackupPage } from './BackupPage.tsx';

function BackupRoot() {
  const [locale, setLocale] = useState<SupportedLocale>('en');
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => readCachedThemeMode());

  useEffect(() => {
    applyThemeToDocument(themeMode, document);
    writeCachedThemeMode(themeMode);
  }, [themeMode]);

  useEffect(() => {
    const syncSettings = (raw: unknown) => {
      const settings = raw as Partial<UserSettings> | undefined;
      if (settings?.language) {
        setLocale(resolveLocale(settings.language));
      }
      if (settings?.themeMode) {
        setThemeMode(sanitizeThemeMode(settings.themeMode));
      }
    };

    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      void chrome.storage.local.get([STORAGE_KEYS.SETTINGS]).then((items) => {
        syncSettings(items?.[STORAGE_KEYS.SETTINGS]);
      }).catch(() => undefined);

      const listener = (
        changes: Record<string, { newValue?: unknown }>,
        areaName: string
      ) => {
        if (areaName === 'local' && changes[STORAGE_KEYS.SETTINGS]) {
          syncSettings(changes[STORAGE_KEYS.SETTINGS].newValue);
        }
      };
      chrome.storage.onChanged?.addListener(listener);
      const unsubTheme = subscribeSystemDarkPreference((prefersDark) => {
        if (themeMode === 'system') {
          applyThemeToDocument('system', document, prefersDark);
        }
      });
      return () => {
        chrome.storage.onChanged?.removeListener(listener);
        unsubTheme();
      };
    }

    return subscribeSystemDarkPreference((prefersDark) => {
      if (themeMode === 'system') {
        applyThemeToDocument('system', document, prefersDark);
      }
    });
  }, [themeMode]);

  return (
    <I18nProvider locale={locale}>
      <BackupPage />
    </I18nProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary scope="app">
    <BackupRoot />
  </ErrorBoundary>
);
