import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bell,
  BellOff,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  Globe,
  HardDriveDownload,
  Monitor,
  Moon,
  Music,
  Palette,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { ThemeMode } from '../../core/theme/themeMode.ts';
import {
  DEFAULT_GRAPHICS_SETTINGS,
  DEFAULT_SKY_CLOCK_SPEED,
  GRAPHICS_EFFECTS,
  GRAPHICS_EFFECT_IDS,
  GRAPHICS_PRESET_ORDER,
  GraphicsEffectId,
  GraphicsEffectLevel,
  GraphicsPresetId,
  GraphicsSettings,
  GraphicsDiagnosticSnapshot,
  BuildingAnimationEffectLevel,
  MapAtmosphereEffectLevel,
  SKY_CLOCK_SPEED_OPTIONS,
  ShadowEffectLevel,
  SkyClockSpeed,
  SkyEffectLevel,
  applyGraphicsEffectOverride,
  applyGraphicsPreset,
  setGraphicsAutoQuality,
  setSkyClockSpeed,
} from '../../core/graphics/graphicsSettings.ts';
import { TutorialStatus } from '../../core/tutorial/tutorialTypes.ts';
import { SupportedLocale, TranslationKey } from '../../i18n/types.ts';
import { useTranslation } from '../../i18n/I18nContext.tsx';
import { MusicTrack } from '../../types/music.ts';
import { AmbienceDiagnosticSnapshot, AmbienceState } from '../../types/ambience.ts';
import { getActiveAmbienceKinds } from '../../core/audio/ambience/presets.ts';
import {
  LOFI_ARCHIVE_URL,
  isAttributionRequired,
  isValidHttpsUrl,
} from '../../data/musicCatalog.ts';
import { AMBIENCE_CREDITS } from '../../data/ambienceCredits.ts';

import {
  buildDiagnosticReportText,
  getRecentDiagnosticErrors,
} from '../../core/diagnostics/errorRingBuffer.ts';
import {
  getBackupInfoClient,
  getBlockingDiagnosticsClient,
} from '../services/extensionClient.ts';
import { ERA_ADVANCE_UNCAPPED } from '../../core/civilization/constants.ts';
import { CURRENT_SCHEMA_VERSION } from '../../storage/migrations/migrationRunner.ts';
import { CURRENT_CIVILIZATION_SCHEMA_VERSION } from '../../core/civilization/civilizationState.ts';

const KENNEY_SITE_URL = 'https://kenney.nl/';
const CC0_LICENSE_URL = 'https://creativecommons.org/publicdomain/zero/1.0/';
const FALLBACK_EXTENSION_VERSION = '1.0.0';

const GRAPHICS_PRESET_LABEL_KEYS: Readonly<Record<GraphicsPresetId, TranslationKey>> = {
  off: 'settings.graphics.preset.off',
  low: 'settings.graphics.preset.low',
  medium: 'settings.graphics.preset.medium',
  high: 'settings.graphics.preset.high',
  custom: 'settings.graphics.preset.custom',
};

const GRAPHICS_LEVEL_LABEL_KEYS: Readonly<Record<GraphicsEffectLevel, TranslationKey>> = {
  off: 'settings.graphics.level.off',
  simple: 'settings.graphics.level.simple',
  full: 'settings.graphics.level.full',
};

export function getExtensionVersion(): string {
  try {
    const manifest =
      typeof chrome !== 'undefined' &&
      chrome.runtime &&
      typeof chrome.runtime.getManifest === 'function'
        ? chrome.runtime.getManifest()
        : undefined;
    if (typeof manifest?.version_name === 'string' && manifest.version_name.trim().length > 0) {
      return manifest.version_name.trim();
    }
    if (typeof manifest?.version === 'string' && manifest.version.trim().length > 0) {
      return manifest.version.trim();
    }
  } catch {
    // Ignore errors outside Chrome extension runtime
  }
  return FALLBACK_EXTENSION_VERSION;
}

export function openBackupPage(): void {
  try {
    if (
      typeof chrome !== 'undefined' &&
      chrome.runtime &&
      typeof chrome.runtime.getURL === 'function' &&
      chrome.tabs &&
      typeof chrome.tabs.create === 'function'
    ) {
      void chrome.tabs.create({ url: chrome.runtime.getURL('backup.html') });
      return;
    }
  } catch {
    // Fall back when running outside Chrome extension runtime
  }
  if (typeof window !== 'undefined' && typeof window.location?.assign === 'function') {
    window.location.assign('/backup.html');
  }
}

export type SettingsModalSection = 'main' | 'credits';

export interface SettingsModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly chimeEnabled: boolean;
  readonly onToggleChime: (enabled: boolean) => void | Promise<void>;
  readonly onChangeLanguage?: (locale: SupportedLocale) => void | Promise<void>;
  readonly themeMode?: ThemeMode;
  readonly onChangeThemeMode?: (mode: ThemeMode) => void | Promise<void>;
  readonly graphicsSettings?: GraphicsSettings;
  readonly onChangeGraphicsSettings?: (next: GraphicsSettings) => void | Promise<void>;
  readonly autoReducedShadowLevel?: ShadowEffectLevel | null;
  readonly onRestoreAutoReducedShadows?: () => void;
  readonly autoReducedSkyLevel?: SkyEffectLevel | null;
  readonly onRestoreAutoReducedSky?: () => void;
  readonly autoReducedAtmosphereLevel?: MapAtmosphereEffectLevel | null;
  readonly onRestoreAutoReducedAtmosphere?: () => void;
  readonly autoReducedBuildingAnimationLevel?: BuildingAnimationEffectLevel | null;
  readonly onRestoreAutoReducedBuildingAnimation?: () => void;
  readonly getGraphicsDiagnostics?: () => GraphicsDiagnosticSnapshot;
  readonly getAmbienceDiagnostics?: () => AmbienceDiagnosticSnapshot;
  readonly ambienceState?: AmbienceState;
  readonly musicCatalog?: readonly MusicTrack[];
  readonly onRefreshCatalog?: () => Promise<void> | void;
  readonly initialSection?: SettingsModalSection;
  readonly tutorialStatus?: TutorialStatus;
  readonly onReplayTutorial?: () => void;
  readonly onResumeTutorial?: () => void;
}

interface MusicCreditGroup {
  readonly key: string;
  readonly creator: string;
  readonly license: string;
  readonly licenseUrl: string;
  readonly tracks: readonly MusicTrack[];
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  chimeEnabled,
  onToggleChime,
  onChangeLanguage,
  themeMode = 'system',
  onChangeThemeMode,
  graphicsSettings = DEFAULT_GRAPHICS_SETTINGS,
  onChangeGraphicsSettings,
  autoReducedShadowLevel = null,
  onRestoreAutoReducedShadows,
  autoReducedSkyLevel = null,
  onRestoreAutoReducedSky,
  autoReducedAtmosphereLevel = null,
  onRestoreAutoReducedAtmosphere,
  autoReducedBuildingAnimationLevel = null,
  onRestoreAutoReducedBuildingAnimation,
  getGraphicsDiagnostics,
  getAmbienceDiagnostics,
  ambienceState,
  musicCatalog = [],
  onRefreshCatalog,
  initialSection = 'main',
  tutorialStatus,
  onReplayTutorial,
  onResumeTutorial,
}) => {
  const { locale, setLocale, t } = useTranslation();
  const [section, setSection] = useState<SettingsModalSection>(initialSection);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [diagCopyStatus, setDiagCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  useEffect(() => {
    if (isOpen) {
      setSection(initialSection);
    }
  }, [isOpen, initialSection]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const safeCatalog = Array.isArray(musicCatalog) ? musicCatalog : [];

  const musicGroups = useMemo<readonly MusicCreditGroup[]>(() => {
    const grouped = new Map<
      string,
      {
        key: string;
        creator: string;
        license: string;
        licenseUrl: string;
        tracks: MusicTrack[];
      }
    >();

    for (const track of safeCatalog) {
      const creator = (track.creator || track.artist || '').trim() || 'Unknown';
      const license = (track.license || '').trim() || 'Unknown';
      const key = `${creator}::${license}`;
      let entry = grouped.get(key);
      if (!entry) {
        entry = {
          key,
          creator,
          license,
          licenseUrl: track.licenseUrl ?? '',
          tracks: [],
        };
        grouped.set(key, entry);
      }
      entry.tracks.push(track);
    }

    return Array.from(grouped.values());
  }, [safeCatalog]);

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

  const handleRefreshClick = async () => {
    if (!onRefreshCatalog || isRefreshing) return;
    setIsRefreshing(true);
    try {
      await onRefreshCatalog();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleCopyDiagnostics = async () => {
    setDiagCopyStatus('idle');
    try {
      const [infoRes, blockingRes] = await Promise.all([
        getBackupInfoClient().catch(() => null),
        getBlockingDiagnosticsClient().catch(() => null),
      ]);
      const info = infoRes?.success ? infoRes.data : undefined;
      const isDev =
        typeof import.meta !== 'undefined' &&
        typeof import.meta.env !== 'undefined' &&
        import.meta.env.DEV === true;
      const buildMode = isDev ? 'development' : ERA_ADVANCE_UNCAPPED ? 'qa' : 'production';
      const text = buildDiagnosticReportText({
        appVersion: getExtensionVersion(),
        buildMode,
        schemaVersion: info?.schemaVersion ?? CURRENT_SCHEMA_VERSION,
        civilizationSchemaVersion:
          info?.civilizationSchemaVersion ?? CURRENT_CIVILIZATION_SCHEMA_VERSION,
        era: info?.era ?? 'STONE_AGE',
        buildingCount: info?.buildingCount ?? 0,
        villagerCount: info?.villagerCount ?? 0,
        storageBytesUsed: info?.storageBytesUsed ?? 0,
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
        recentErrors: getRecentDiagnosticErrors(),
        graphics: getGraphicsDiagnostics?.(),
        ambience: getAmbienceDiagnostics?.(),
        blocking: blockingRes?.success ? blockingRes.data : undefined,
      });
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setDiagCopyStatus('copied');
      } else {
        setDiagCopyStatus('error');
      }
    } catch {
      setDiagCopyStatus('error');
    }
  };

  return (
    <div
      data-testid="settings-modal"
      role="dialog"
      aria-modal="true"
      aria-label={section === 'credits' ? t('settings.credits.title') : t('settings.modal.title')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[360px] max-h-[540px] flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 bg-slate-50/70 dark:bg-slate-800/40 gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {section === 'credits' ? (
              <>
                <button
                  type="button"
                  data-testid="settings-credits-back-btn"
                  aria-label={t('settings.credits.backAria')}
                  onClick={() => setSection('main')}
                  className="inline-flex items-center gap-1 px-1.5 py-1 -ml-1 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{t('settings.credits.backBtn')}</span>
                </button>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <h2 className="text-sm font-bold tracking-tight truncate">
                  {t('settings.credits.title')}
                </h2>
              </>
            ) : (
              <>
                <SlidersHorizontal className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <h2 className="text-sm font-bold tracking-tight truncate">
                  {t('settings.modal.title')}
                </h2>
              </>
            )}
          </div>
          <button
            type="button"
            data-testid="settings-close-btn"
            aria-label={t('settings.modal.closeAria')}
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {section === 'main' ? (
          <div className="p-4 space-y-4 overflow-y-auto overflow-x-hidden text-xs">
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

            {/* Ambience Summary (read-only; controlled in music sheet) */}
            {ambienceState && (
              <section
                data-testid="settings-ambience-summary"
                className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-800/70"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Music className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    <span>{t('settings.ambience.heading')}</span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                    {t('settings.ambience.hint')}
                  </p>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                  {ambienceState.enabled
                    ? t('settings.ambience.summaryOn', {
                        count: getActiveAmbienceKinds(ambienceState).length,
                        volume: Math.round(ambienceState.masterVolume * 100),
                      })
                    : t('settings.ambience.summaryOff')}
                </span>
              </section>
            )}

            {/* Theme Mode */}
            <section
              data-testid="settings-theme-section"
              className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    {themeMode === 'dark' ? (
                      <Moon className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    ) : themeMode === 'light' ? (
                      <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    ) : (
                      <Monitor className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    )}
                    <span>{t('settings.modal.themeHeading')}</span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                    {t('settings.modal.themeDesc')}
                  </p>
                </div>
              </div>
              <div
                role="group"
                aria-label={t('settings.modal.themeHeading')}
                className="grid grid-cols-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 gap-0.5"
              >
                <button
                  type="button"
                  data-testid="settings-theme-system-btn"
                  aria-pressed={themeMode === 'system'}
                  onClick={() => void onChangeThemeMode?.('system')}
                  className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    themeMode === 'system'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
                  }`}
                >
                  <Monitor className="w-3 h-3 shrink-0" />
                  <span>{t('settings.modal.themeSystem')}</span>
                </button>
                <button
                  type="button"
                  data-testid="settings-theme-light-btn"
                  aria-pressed={themeMode === 'light'}
                  onClick={() => void onChangeThemeMode?.('light')}
                  className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    themeMode === 'light'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
                  }`}
                >
                  <Sun className="w-3 h-3 shrink-0" />
                  <span>{t('settings.modal.themeLight')}</span>
                </button>
                <button
                  type="button"
                  data-testid="settings-theme-dark-btn"
                  aria-pressed={themeMode === 'dark'}
                  onClick={() => void onChangeThemeMode?.('dark')}
                  className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    themeMode === 'dark'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
                  }`}
                >
                  <Moon className="w-3 h-3 shrink-0" />
                  <span>{t('settings.modal.themeDark')}</span>
                </button>
              </div>
            </section>

            {/* Graphics (P8.20 / VIS-2 — extensible effect registry) */}
            <section
              data-testid="settings-graphics-section"
              className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
            >
              <div className="min-w-0">
                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>{t('settings.graphics.heading')}</span>
                </div>
                <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                  {t('settings.graphics.desc')}
                </p>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                  {t('settings.graphics.presetLabel')}
                </div>
                <div
                  role="group"
                  aria-label={t('settings.graphics.presetLabel')}
                  className="grid grid-cols-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 gap-0.5"
                >
                  {GRAPHICS_PRESET_ORDER.map((presetId: GraphicsPresetId) => {
                    const isSelected = graphicsSettings.preset === presetId;
                    const isCustom = presetId === 'custom';
                    return (
                      <button
                        key={presetId}
                        type="button"
                        data-testid={`settings-graphics-preset-${presetId}-btn`}
                        aria-pressed={isSelected}
                        disabled={isCustom}
                        onClick={() => {
                          if (presetId === 'custom') return;
                          void onChangeGraphicsSettings?.(
                            applyGraphicsPreset(graphicsSettings, presetId)
                          );
                        }}
                        className={`px-1 py-1 rounded-md text-[10px] font-bold transition-colors truncate ${
                          isSelected
                            ? 'bg-indigo-600 text-white shadow-2xs'
                            : isCustom
                              ? 'text-slate-400 dark:text-slate-500 cursor-default'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 cursor-pointer'
                        }`}
                      >
                        {t(GRAPHICS_PRESET_LABEL_KEYS[presetId])}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Render ONLY implemented effects registered in GRAPHICS_EFFECTS */}
              {GRAPHICS_EFFECT_IDS.map((effectId: GraphicsEffectId) => {
                const def = GRAPHICS_EFFECTS[effectId];
                const currentLevel = graphicsSettings.effects[effectId];
                return (
                  <div
                    key={effectId}
                    data-testid={`settings-graphics-effect-${effectId}`}
                    className="space-y-1.5"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[11px] text-slate-800 dark:text-slate-200">
                        {t(def.labelKey as TranslationKey)}
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                        {t(def.descKey as TranslationKey)}
                      </p>
                    </div>
                    <div
                      role="group"
                      aria-label={t(def.labelKey as TranslationKey)}
                      className="grid grid-cols-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 gap-0.5"
                    >
                      {def.levels.map((level: GraphicsEffectLevel) => {
                        const isActive = currentLevel === level;
                        return (
                          <button
                            key={level}
                            type="button"
                            data-testid={`settings-graphics-${effectId}-${level}-btn`}
                            aria-pressed={isActive}
                            onClick={() =>
                              void onChangeGraphicsSettings?.(
                                applyGraphicsEffectOverride(graphicsSettings, effectId, level)
                              )
                            }
                            className={`px-2 py-1 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-indigo-600 text-white shadow-2xs'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
                            }`}
                          >
                            {t(GRAPHICS_LEVEL_LABEL_KEYS[level])}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="min-w-0">
                  <div className="font-semibold text-[11px] text-slate-800 dark:text-slate-200">
                    {t('settings.graphics.autoQualityLabel')}
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                    {t('settings.graphics.autoQualityDesc')}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="settings-graphics-auto-quality-btn"
                  aria-pressed={graphicsSettings.autoQuality}
                  onClick={() =>
                    void onChangeGraphicsSettings?.(
                      setGraphicsAutoQuality(graphicsSettings, !graphicsSettings.autoQuality)
                    )
                  }
                  className={`px-2.5 py-1 rounded-lg border text-[10px] font-semibold shrink-0 transition-colors cursor-pointer ${
                    graphicsSettings.autoQuality
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {graphicsSettings.autoQuality ? t('settings.modal.chimeOn') : t('settings.modal.chimeOff')}
                </button>
              </div>

              {autoReducedShadowLevel && (
                <div
                  data-testid="settings-graphics-auto-reduced-notice"
                  role="status"
                  className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-2 text-[10px] text-amber-800 dark:text-amber-200 space-y-1.5"
                >
                  <p className="leading-snug">
                    {t('settings.graphics.autoReducedNotice', {
                      level: t(GRAPHICS_LEVEL_LABEL_KEYS[autoReducedShadowLevel]),
                    })}
                  </p>
                  {onRestoreAutoReducedShadows && (
                    <button
                      type="button"
                      data-testid="settings-graphics-restore-btn"
                      onClick={onRestoreAutoReducedShadows}
                      className="px-2 py-1 rounded border border-amber-400 dark:border-amber-700 bg-white dark:bg-slate-900 font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
                    >
                      {t('settings.graphics.reenableBtn')}
                    </button>
                  )}
                </div>
              )}

              {autoReducedSkyLevel && (
                <div
                  data-testid="settings-graphics-sky-auto-reduced-notice"
                  role="status"
                  className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-2 text-[10px] text-amber-800 dark:text-amber-200 space-y-1.5"
                >
                  <p className="leading-snug">
                    {t('settings.graphics.autoReducedSkyNotice', {
                      level: t(GRAPHICS_LEVEL_LABEL_KEYS[autoReducedSkyLevel]),
                    })}
                  </p>
                  {onRestoreAutoReducedSky && (
                    <button
                      type="button"
                      data-testid="settings-graphics-sky-restore-btn"
                      onClick={onRestoreAutoReducedSky}
                      className="px-2 py-1 rounded border border-amber-400 dark:border-amber-700 bg-white dark:bg-slate-900 font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
                    >
                      {t('settings.graphics.reenableBtn')}
                    </button>
                  )}
                </div>
              )}

              {autoReducedAtmosphereLevel && (
                <div
                  data-testid="settings-graphics-atmosphere-auto-reduced-notice"
                  role="status"
                  className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-2 text-[10px] text-amber-800 dark:text-amber-200 space-y-1.5"
                >
                  <p className="leading-snug">
                    {t('settings.graphics.autoReducedAtmosphereNotice', {
                      level: t(GRAPHICS_LEVEL_LABEL_KEYS[autoReducedAtmosphereLevel]),
                    })}
                  </p>
                  {onRestoreAutoReducedAtmosphere && (
                    <button
                      type="button"
                      data-testid="settings-graphics-atmosphere-restore-btn"
                      onClick={onRestoreAutoReducedAtmosphere}
                      className="px-2 py-1 rounded border border-amber-400 dark:border-amber-700 bg-white dark:bg-slate-900 font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
                    >
                      {t('settings.graphics.reenableBtn')}
                    </button>
                  )}
                </div>
              )}

              {autoReducedBuildingAnimationLevel && (
                <div
                  data-testid="settings-graphics-building-anim-auto-reduced-notice"
                  role="status"
                  className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-2 text-[10px] text-amber-800 dark:text-amber-200 space-y-1.5"
                >
                  <p className="leading-snug">
                    {t('settings.graphics.autoReducedBuildingAnimationNotice', {
                      level: t(GRAPHICS_LEVEL_LABEL_KEYS[autoReducedBuildingAnimationLevel]),
                    })}
                  </p>
                  {onRestoreAutoReducedBuildingAnimation && (
                    <button
                      type="button"
                      data-testid="settings-graphics-building-anim-restore-btn"
                      onClick={onRestoreAutoReducedBuildingAnimation}
                      className="px-2 py-1 rounded border border-amber-400 dark:border-amber-700 bg-white dark:bg-slate-900 font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
                    >
                      {t('settings.graphics.reenableBtn')}
                    </button>
                  )}
                </div>
              )}

              <div
                data-testid="settings-graphics-clock-speed"
                className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/80"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[11px] text-slate-800 dark:text-slate-200">
                    {t('settings.graphics.clockSpeed.label')}
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                    {t('settings.graphics.clockSpeed.desc')}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug italic">
                    {t('settings.graphics.clockSpeed.note')}
                  </p>
                </div>
                <div
                  role="group"
                  aria-label={t('settings.graphics.clockSpeed.label')}
                  className="grid grid-cols-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 gap-0.5"
                >
                  {SKY_CLOCK_SPEED_OPTIONS.map((speed: SkyClockSpeed) => {
                    const activeSpeed = graphicsSettings.skyClockSpeed ?? DEFAULT_SKY_CLOCK_SPEED;
                    const isActive = activeSpeed === speed;
                    return (
                      <button
                        key={speed}
                        type="button"
                        data-testid={`settings-graphics-clock-speed-${String(speed).replace('.', '_')}-btn`}
                        aria-pressed={isActive}
                        onClick={() =>
                          void onChangeGraphicsSettings?.(
                            setSkyClockSpeed(graphicsSettings, speed)
                          )
                        }
                        className={`px-1 py-1 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-indigo-600 text-white shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
                        }`}
                      >
                        {t('settings.graphics.clockSpeed.option', { speed })}
                      </button>
                    );
                  })}
                </div>
              </div>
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

            {/* Credits entry */}
            <section className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                data-testid="settings-credits-open-btn"
                aria-label={t('settings.credits.openAria')}
                onClick={() => setSection('credits')}
                className="w-full flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>{t('settings.credits.title')}</span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 leading-snug truncate">
                    {t('settings.credits.menuDesc')}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </section>

            {/* Guided Tutorial Replay / Resume */}
            {onReplayTutorial && (
              <section
                data-testid="settings-tutorial-section"
                className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <RotateCcw className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span>{t('settings.tutorial.heading')}</span>
                      {tutorialStatus === 'deferred' && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-[9px] font-semibold text-amber-800 dark:text-amber-300">
                          {t('settings.tutorial.statusDeferred')}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                      {t('settings.tutorial.desc')}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {tutorialStatus === 'deferred' && onResumeTutorial && (
                    <button
                      type="button"
                      data-testid="settings-resume-tutorial-btn"
                      onClick={() => {
                        onClose();
                        onResumeTutorial();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      <span>{t('settings.tutorial.resumeBtn')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="settings-replay-tutorial-btn"
                    onClick={() => {
                      onClose();
                      onReplayTutorial();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3 shrink-0" />
                    <span>{t('settings.tutorial.replayBtn')}</span>
                  </button>
                </div>
              </section>
            )}

            {/* Backup & Diagnostics */}
            <section
              data-testid="settings-backup-section"
              className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2"
            >
              <button
                type="button"
                data-testid="settings-backup-open-btn"
                onClick={() => openBackupPage()}
                className="w-full flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <HardDriveDownload className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    <span>{t('settings.backup.heading')}</span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                    {t('settings.backup.desc')}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                data-testid="settings-copy-diagnostics-btn"
                onClick={() => void handleCopyDiagnostics()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold transition-colors cursor-pointer"
              >
                {diagCopyStatus === 'copied' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                <span>
                  {diagCopyStatus === 'copied'
                    ? t('settings.diagnostics.copied')
                    : diagCopyStatus === 'error'
                      ? t('settings.diagnostics.error')
                      : t('settings.diagnostics.copyBtn')}
                </span>
              </button>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 leading-snug">
                {t('settings.diagnostics.privacyNote')}
              </p>
            </section>

            {/* Version footer */}
            <footer
              data-testid="settings-version-footer"
              className="pt-2 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-center text-[10px] font-medium text-slate-400 dark:text-slate-500 tabular-nums"
            >
              {t('settings.modal.versionLabel', { version: getExtensionVersion() })}
            </footer>
          </div>
        ) : (
          <div
            data-testid="settings-credits-section"
            className="p-4 space-y-4 overflow-y-auto overflow-x-hidden text-xs"
          >
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {t('settings.credits.subtitle')}
            </p>

            {/* Music Group */}
            <section data-testid="settings-credits-music-group" className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 min-w-0">
                  <Music className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span className="truncate">{t('settings.credits.musicHeading')}</span>
                </h3>
                <span
                  data-testid="settings-credits-music-count"
                  className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0"
                >
                  {t('settings.credits.musicCount', { count: safeCatalog.length })}
                </span>
              </div>

              {safeCatalog.length === 0 ? (
                <div
                  data-testid="settings-credits-empty-music"
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2"
                >
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    {t('settings.credits.emptyTitle')}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t('settings.credits.emptyDesc')}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {isValidHttpsUrl(LOFI_ARCHIVE_URL) && (
                      <a
                        data-testid="settings-credits-archive-link"
                        href={LOFI_ARCHIVE_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors"
                      >
                        <span>{t('settings.credits.openArchiveLink')}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    )}
                    {onRefreshCatalog && (
                      <button
                        type="button"
                        data-testid="settings-credits-refresh-btn"
                        disabled={isRefreshing}
                        onClick={() => void handleRefreshClick()}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`w-3 h-3 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`}
                        />
                        <span>
                          {isRefreshing
                            ? t('settings.credits.refreshingBtn')
                            : t('settings.credits.refreshBtn')}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {musicGroups.map((group) => {
                    const needsAttribution = isAttributionRequired(group.license);
                    return (
                      <div
                        key={group.key}
                        data-testid="settings-credits-music-creator-group"
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-2.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5 pb-1.5 border-b border-slate-200/80 dark:border-slate-700/70">
                          <div className="font-bold text-slate-800 dark:text-slate-100 min-w-0 break-words">
                            {group.creator}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-200">
                              {group.license}
                            </span>
                            {needsAttribution && (
                              <span
                                data-testid="settings-credits-attribution-badge"
                                className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-800 text-[10px] font-semibold text-amber-800 dark:text-amber-300"
                              >
                                {t('settings.credits.attributionRequired')}
                              </span>
                            )}
                          </div>
                        </div>

                        <ul className="space-y-2">
                          {group.tracks.map((track) => {
                            const trackModified = Boolean(track.isModified ?? track.modified);
                            const trackAttributionRequired = isAttributionRequired(track.license);
                            return (
                              <li
                                key={track.id}
                                data-testid={`settings-credits-track-${track.id}`}
                                className="text-[11px] space-y-1 min-w-0 break-words"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                                      {track.title}
                                    </span>
                                    <span className="text-slate-500 dark:text-slate-400">
                                      {' '}
                                      · {track.artist}
                                      {track.album ? ` · ${track.album}` : ''}
                                    </span>
                                  </div>
                                  <span className="text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                                    {trackModified
                                      ? t('settings.credits.modifiedYes')
                                      : t('settings.credits.modifiedNo')}
                                  </span>
                                </div>

                                {trackAttributionRequired && track.attribution && (
                                  <p
                                    data-testid={`settings-credits-attribution-text-${track.id}`}
                                    className="text-[10px] text-slate-600 dark:text-slate-300 leading-relaxed break-words whitespace-pre-line"
                                  >
                                    {track.attribution}
                                  </p>
                                )}

                                <div className="flex flex-wrap items-center gap-3 text-[10px]">
                                  {isValidHttpsUrl(track.sourceUrl) && (
                                    <a
                                      href={track.sourceUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300 hover:underline"
                                    >
                                      <span>{t('settings.credits.sourceLink')}</span>
                                      <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                    </a>
                                  )}
                                  {isValidHttpsUrl(track.licenseUrl) && (
                                    <a
                                      href={track.licenseUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300 hover:underline"
                                    >
                                      <span>{t('settings.credits.licenseLink')}</span>
                                      <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                    </a>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Ambience Recordings Credits Group (static offline) */}
            <section
              data-testid="settings-credits-ambience-group"
              className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  <span>{t('settings.credits.ambienceHeading')}</span>
                </h3>
                <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                  {t('settings.credits.ambienceCount', { count: AMBIENCE_CREDITS.length })}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {t('settings.credits.ambienceDesc')}
              </p>

              <ul className="space-y-2">
                {AMBIENCE_CREDITS.map((entry) => (
                  <li
                    key={entry.id}
                    data-testid={`settings-credits-ambience-${entry.id}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-2.5 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 dark:text-slate-100 leading-tight break-words">
                          {entry.title}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                          <span>{`${t('settings.credits.creatorLabel')}: ${entry.creator}`}</span>
                          {entry.loopAuthor && (
                            <span>{` · ${t('settings.credits.loopAuthorLabel')}: ${entry.loopAuthor}`}</span>
                          )}
                        </div>
                      </div>
                      <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                        {entry.license}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {entry.attributionRequired && (
                        <span
                          data-testid={`settings-credits-ambience-attribution-badge-${entry.id}`}
                          className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 border border-amber-300/70 dark:border-amber-700/60 text-[10px] font-semibold text-amber-800 dark:text-amber-200 shrink-0"
                        >
                          {t('settings.credits.attributionRequired')}
                        </span>
                      )}
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        {entry.modified
                          ? t('settings.credits.modifiedYes')
                          : t('settings.credits.modifiedNo')}
                      </span>
                    </div>

                    <p
                      data-testid={`settings-credits-ambience-attribution-text-${entry.id}`}
                      className="text-[10px] text-slate-600 dark:text-slate-300 leading-relaxed break-words"
                    >
                      {entry.attribution}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-[10px]">
                      {isValidHttpsUrl(entry.sourceUrl) && (
                        <a
                          href={entry.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300 hover:underline"
                        >
                          <span>{t('settings.credits.sourceLink')}</span>
                          <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        </a>
                      )}
                      {entry.loopSourceUrl && isValidHttpsUrl(entry.loopSourceUrl) && (
                        <a
                          href={entry.loopSourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300 hover:underline"
                        >
                          <span>{t('settings.credits.loopSourceLink')}</span>
                          <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        </a>
                      )}
                      {isValidHttpsUrl(entry.licenseUrl) && (
                        <a
                          href={entry.licenseUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300 hover:underline"
                        >
                          <span>{t('settings.credits.licenseLink')}</span>
                          <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            {/* Pixel Art & Assets Group */}
            <section
              data-testid="settings-credits-art-group"
              className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
            >
              <h3 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>{t('settings.credits.artHeading')}</span>
              </h3>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    {t('settings.credits.kenneyTitle')}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                    {t('settings.credits.kenneyLicense')}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t('settings.credits.kenneyNote')}
                </p>
                <div className="flex flex-wrap items-center gap-3 text-[10px] pt-0.5">
                  {isValidHttpsUrl(KENNEY_SITE_URL) && (
                    <a
                      href={KENNEY_SITE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300 hover:underline"
                    >
                      <span>{t('settings.credits.kenneySiteLink')}</span>
                      <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                    </a>
                  )}
                  {isValidHttpsUrl(CC0_LICENSE_URL) && (
                    <a
                      href={CC0_LICENSE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300 hover:underline"
                    >
                      <span>{t('settings.credits.cc0Link')}</span>
                      <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                    </a>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-2.5 space-y-1">
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  {t('settings.credits.projectArtTitle')}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t('settings.credits.projectArtDesc')}
                </p>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
