import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AudioWaveform,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Fan,
  Flame,
  Power,
  Radio,
  SlidersHorizontal,
  Volume2,
  Waves,
  Wind,
} from 'lucide-react';
import {
  AMBIENCE_KINDS,
  AmbienceErrorCode,
  AmbienceKind,
  AmbienceQuickPreset,
  AmbienceState,
  AmbienceStatusSnapshot,
} from '../../types/ambience.ts';
import {
  AMBIENCE_QUICK_PRESETS,
  applyAmbienceQuickPreset,
  getActiveAmbienceKinds,
} from '../../core/audio/ambience/presets.ts';
import { useTranslation } from '../../i18n/I18nContext.tsx';

const EXPANDED_STORAGE_KEY = 'fq_ambience_mixer_expanded';

const CHANNEL_ICONS: Readonly<Record<AmbienceKind, React.FC<{ className?: string }>>> = {
  white: Radio,
  pink: AudioWaveform,
  brown: Volume2,
  rain: CloudRain,
  wind: Wind,
  ocean: Waves,
  campfire: Flame,
  fan: Fan,
};

function readStoredExpanded(fallback: boolean): boolean {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage?.getItem(EXPANDED_STORAGE_KEY);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return fallback;
}

export interface AmbienceMixerSectionProps {
  readonly ambienceState: AmbienceState;
  readonly ambienceStatus?: AmbienceStatusSnapshot | null;
  readonly onChangeState: (next: AmbienceState) => Promise<void> | void;
  readonly onStopAll: () => Promise<void> | void;
  /** Optional initial expanded state (defaults to collapsed / stored preference). */
  readonly defaultExpanded?: boolean;
}

export const AmbienceMixerSection: React.FC<AmbienceMixerSectionProps> = ({
  ambienceState,
  ambienceStatus = null,
  onChangeState,
  onStopAll,
  defaultExpanded = false,
}) => {
  const { t } = useTranslation();
  const [isExpanded, setIsExpanded] = useState<boolean>(() =>
    readStoredExpanded(defaultExpanded)
  );

  const getAmbienceErrorText = (code: AmbienceErrorCode | null | undefined): string => {
    switch (code) {
      case 'context_unavailable':
        return t('ambience.error.contextUnavailable');
      case 'autoplay_blocked':
        return t('ambience.error.autoplayBlocked');
      case 'suspended':
        return t('ambience.error.suspended');
      case 'gen_error':
        return t('ambience.error.genError');
      case 'memory_limit':
        return t('ambience.error.memoryLimit');
      default:
        return t('ambience.error.unknown');
    }
  };

  const getPresetLabel = (presetId: AmbienceQuickPreset['id']): string => {
    switch (presetId) {
      case 'rain_focus':
        return t('ambience.preset.rainFocus');
      case 'hearthside':
        return t('ambience.preset.hearthside');
      case 'seashore':
        return t('ambience.preset.seashore');
      case 'quiet_office':
        return t('ambience.preset.quietOffice');
    }
  };

  const getChannelLabel = (kind: AmbienceKind): string => {
    switch (kind) {
      case 'white':
        return t('ambience.kind.white');
      case 'pink':
        return t('ambience.kind.pink');
      case 'brown':
        return t('ambience.kind.brown');
      case 'rain':
        return t('ambience.kind.rain');
      case 'wind':
        return t('ambience.kind.wind');
      case 'ocean':
        return t('ambience.kind.ocean');
      case 'campfire':
        return t('ambience.kind.campfire');
      case 'fan':
        return t('ambience.kind.fan');
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage?.setItem(EXPANDED_STORAGE_KEY, isExpanded ? 'true' : 'false');
    } catch {
      // Ignore storage access errors
    }
  }, [isExpanded]);

  const activeKinds = getActiveAmbienceKinds(ambienceState);
  const activeCount = activeKinds.length;
  const hasAnyChannelOn = AMBIENCE_KINDS.some((kind) => ambienceState.channels[kind]?.on);
  const errorCode = ambienceState.lastErrorCode ?? ambienceStatus?.lastErrorCode ?? null;
  const isMutedForSession = Boolean(ambienceStatus?.mutedForSession);

  const emitChange = (partial: Partial<AmbienceState>) => {
    void onChangeState({
      ...ambienceState,
      ...partial,
      lastUpdatedAt: Date.now(),
      lastError: null,
      lastErrorCode: null,
    });
  };

  const handleToggleMaster = () => {
    emitChange({ enabled: !ambienceState.enabled });
  };

  const handleToggleChannel = (kind: AmbienceKind) => {
    const prev = ambienceState.channels[kind];
    const nextOn = !prev.on;
    const nextChannels = {
      ...ambienceState.channels,
      [kind]: {
        ...prev,
        on: nextOn,
      },
    };
    emitChange({
      enabled: nextOn ? true : ambienceState.enabled,
      channels: nextChannels,
    });
  };

  const handleChannelVolume = (kind: AmbienceKind, volume: number) => {
    const clamped = Math.max(0, Math.min(1, volume));
    const prev = ambienceState.channels[kind];
    const nextChannels = {
      ...ambienceState.channels,
      [kind]: {
        ...prev,
        volume: clamped,
      },
    };
    emitChange({ channels: nextChannels });
  };

  const handlePresetClick = (presetId: AmbienceQuickPreset['id']) => {
    const next = applyAmbienceQuickPreset(ambienceState, presetId, Date.now());
    void onChangeState(next);
  };

  return (
    <section
      data-testid="ambience-mixer-section"
      aria-label={t('ambience.title')}
      className="mt-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/80 text-slate-900 dark:text-slate-100 overflow-hidden"
    >
      {/* Collapsible Header */}
      <div className="flex items-center justify-between gap-2 px-2.5 py-2">
        <button
          type="button"
          data-testid="ambience-expand-btn"
          aria-expanded={isExpanded}
          aria-label={isExpanded ? t('ambience.collapseAria') : t('ambience.expandAria')}
          onClick={() => setIsExpanded((prev) => !prev)}
          className="flex-1 min-w-0 min-h-[36px] flex items-center gap-2 text-left rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800/80 px-1.5 -ml-1 transition-colors motion-reduce:transition-none cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4 text-indigo-500 dark:text-indigo-400 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs font-bold truncate">{t('ambience.title')}</span>
              {activeCount > 0 && (
                <span
                  data-testid="ambience-active-count"
                  className="text-[10px] font-mono font-semibold text-indigo-600 dark:text-indigo-300 shrink-0"
                >
                  {t('ambience.activeCountBadge', { count: activeCount })}
                </span>
              )}
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate leading-tight">
              {t('ambience.subtitle')}
            </p>
          </div>
          {isExpanded ? (
            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        <button
          type="button"
          data-testid="ambience-master-toggle-btn"
          aria-pressed={ambienceState.enabled}
          aria-label={t('ambience.masterToggleAria')}
          onClick={handleToggleMaster}
          className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors motion-reduce:transition-none cursor-pointer ${
            ambienceState.enabled
              ? 'bg-indigo-600 border-indigo-500 text-white hover:bg-indigo-500'
              : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          <Power className="w-3.5 h-3.5" />
          <span>
            {ambienceState.enabled
              ? t('ambience.masterToggleOn')
              : t('ambience.masterToggleOff')}
          </span>
        </button>
      </div>

      {/* Expanded Mixer Body */}
      {isExpanded && (
        <div
          data-testid="ambience-mixer-body"
          className="px-2.5 pb-2.5 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
        >
          {errorCode && (
            <div
              data-testid="ambience-error-banner"
              role="alert"
              className="flex items-start gap-2 px-2.5 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/60 text-[11px] text-rose-700 dark:text-rose-200"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-500 dark:text-rose-400 mt-0.5" />
              <span>{getAmbienceErrorText(errorCode)}</span>
            </div>
          )}

          {isMutedForSession && ambienceState.enabled && (
            <p
              data-testid="ambience-session-muted-note"
              className="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-lg px-2 py-1"
            >
              {t('ambience.mutedForSessionNote')}
            </p>
          )}

          {/* Master Volume */}
          <div className="flex items-center gap-2">
            <Volume2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="range"
              data-testid="ambience-master-volume-slider"
              aria-label={t('ambience.masterVolumeLabel')}
              min={0}
              max={100}
              step={1}
              value={Math.round(ambienceState.masterVolume * 100)}
              onChange={(e) => {
                const vol = Math.max(0, Math.min(1, Number(e.target.value) / 100));
                emitChange({ masterVolume: vol });
              }}
              className="flex-1 h-1.5 accent-indigo-500 dark:accent-indigo-400 cursor-pointer"
            />
            <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 w-8 text-right shrink-0">
              {`${Math.round(ambienceState.masterVolume * 100)}%`}
            </span>
          </div>

          {/* Quick Presets */}
          <div className="space-y-1">
            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              {t('ambience.presetsLabel')}
            </div>
            <div
              role="group"
              aria-label={t('ambience.presetsLabel')}
              className="grid grid-cols-2 gap-1.5"
            >
              {AMBIENCE_QUICK_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`ambience-preset-${preset.id}`}
                  onClick={() => handlePresetClick(preset.id)}
                  className="min-h-[36px] px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:border-indigo-400 dark:hover:border-indigo-500/70 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors motion-reduce:transition-none cursor-pointer truncate"
                >
                  {getPresetLabel(preset.id)}
                </button>
              ))}
            </div>
          </div>

          {/* 8 Channel Toggles & Volume Sliders */}
          <div className="space-y-1">
            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              {t('ambience.channelsLabel')}
            </div>
            <div className="space-y-1">
              {AMBIENCE_KINDS.map((kind) => {
                const cfg = ambienceState.channels[kind];
                const Icon = CHANNEL_ICONS[kind];
                const label = getChannelLabel(kind);
                const isChannelActive = ambienceState.enabled && cfg.on;
                const isStreamedNow = ambienceStatus?.channelSources?.[kind] === 'stream';
                return (
                  <div
                    key={kind}
                    data-testid={`ambience-channel-row-${kind}`}
                    className={`flex items-center gap-2 px-2 py-1 rounded-lg border transition-colors motion-reduce:transition-none ${
                      isChannelActive
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-500/60'
                        : 'bg-white/80 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      data-testid={`ambience-channel-toggle-${kind}`}
                      aria-pressed={cfg.on}
                      aria-label={t('ambience.channelToggleAria', { name: label })}
                      title={isStreamedNow ? t('ambience.realRecordingTooltip') : undefined}
                      onClick={() => handleToggleChannel(kind)}
                      className={`min-h-[36px] min-w-[116px] px-2 rounded-md flex items-center gap-1.5 text-left text-[11px] font-semibold transition-colors motion-reduce:transition-none cursor-pointer shrink-0 ${
                        cfg.on
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{label}</span>
                      {isStreamedNow && (
                        <span
                          data-testid={`ambience-channel-real-${kind}`}
                          className={`ml-auto text-[9px] font-mono leading-none px-1 py-0.5 rounded shrink-0 ${
                            cfg.on
                              ? 'bg-white/20 text-indigo-50'
                              : 'bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300'
                          }`}
                        >
                          {t('ambience.realRecordingBadge')}
                        </span>
                      )}
                    </button>

                    <input
                      type="range"
                      data-testid={`ambience-channel-slider-${kind}`}
                      aria-label={t('ambience.channelVolumeAria', { name: label })}
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(cfg.volume * 100)}
                      onChange={(e) => handleChannelVolume(kind, Number(e.target.value) / 100)}
                      className="flex-1 min-w-0 h-1.5 accent-indigo-500 dark:accent-indigo-400 cursor-pointer"
                    />
                    <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 w-7 text-right shrink-0">
                      {`${Math.round(cfg.volume * 100)}%`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Only while Focus + Turn off all */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                {t('ambience.onlyWhileFocusLabel')}
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                {t('ambience.onlyWhileFocusDesc')}
              </p>
            </div>
            <button
              type="button"
              data-testid="ambience-only-focus-btn"
              aria-pressed={ambienceState.onlyWhileFocus}
              onClick={() => emitChange({ onlyWhileFocus: !ambienceState.onlyWhileFocus })}
              className={`min-h-[36px] px-2.5 rounded-lg border text-[10px] font-bold shrink-0 transition-colors motion-reduce:transition-none cursor-pointer ${
                ambienceState.onlyWhileFocus
                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {ambienceState.onlyWhileFocus
                ? t('ambience.masterToggleOn')
                : t('ambience.masterToggleOff')}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {t('ambience.offlineNote')}
            </span>
            <button
              type="button"
              data-testid="ambience-stop-all-btn"
              aria-label={t('ambience.stopAllAria')}
              disabled={!ambienceState.enabled && !hasAnyChannelOn}
              onClick={() => void onStopAll()}
              className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-rose-400 dark:hover:border-rose-700 hover:text-rose-600 dark:hover:text-rose-300 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors motion-reduce:transition-none cursor-pointer disabled:opacity-40 shrink-0"
            >
              {t('ambience.stopAllBtn')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
