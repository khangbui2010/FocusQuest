import React from 'react';
import { X, Bell, BellOff, Globe, SlidersHorizontal } from 'lucide-react';
import { SupportedLocale } from '../../i18n/types.ts';
import { useTranslation } from '../../i18n/I18nContext.tsx';

export interface SettingsModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly chimeEnabled: boolean;
  readonly onToggleChime: (enabled: boolean) => void | Promise<void>;
  readonly onChangeLanguage?: (locale: SupportedLocale) => void | Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  chimeEnabled,
  onToggleChime,
  onChangeLanguage,
}) => {
  const { locale, setLocale, t } = useTranslation();

  if (!isOpen) {
    return null;
  }

  const handleLanguageSelect = (nextLocale: SupportedLocale) => {
    if (onChangeLanguage) {
      void onChangeLanguage(nextLocale);
    } else {
      void setLocale(nextLocale);
    }
  };

  return (
    <div
      data-testid="settings-modal"
      role="dialog"
      aria-modal="true"
      aria-label={t('settings.modal.title')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[360px] max-h-[540px] flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 bg-slate-50/70 dark:bg-slate-800/40">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-sm font-bold tracking-tight">{t('settings.modal.title')}</h2>
          </div>
          <button
            type="button"
            data-testid="settings-close-btn"
            aria-label={t('settings.modal.closeAria')}
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 overflow-y-auto text-xs">
          {/* Session Chime */}
          <section className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                {chimeEnabled ? (
                  <Bell className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                ) : (
                  <BellOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                <span>{t('settings.modal.chimeHeading')}</span>
              </div>
              <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                {t('settings.modal.chimeDesc')}
              </p>
            </div>
            <button
              type="button"
              data-testid="settings-chime-toggle-btn"
              aria-pressed={chimeEnabled}
              onClick={() => void onToggleChime(!chimeEnabled)}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold shrink-0 transition-colors cursor-pointer ${
                chimeEnabled
                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {chimeEnabled ? t('settings.modal.chimeOn') : t('settings.modal.chimeOff')}
            </button>
          </section>

          {/* Language */}
          <section className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span>{t('settings.modal.languageHeading')}</span>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-800 p-0.5 gap-0.5">
              <button
                type="button"
                data-testid="settings-lang-en-btn"
                aria-pressed={locale === 'en'}
                onClick={() => handleLanguageSelect('en')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                  locale === 'en'
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
                }`}
              >
                {t('common.language.en')}
              </button>
              <button
                type="button"
                data-testid="settings-lang-vi-btn"
                aria-pressed={locale === 'vi'}
                onClick={() => handleLanguageSelect('vi')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                  locale === 'vi'
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
                }`}
              >
                {t('common.language.vi')}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
