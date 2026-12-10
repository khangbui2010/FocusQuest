import React from 'react';
import { useTranslation } from '../../i18n/I18nContext.tsx';

export const DEFAULT_DURATION_PRESETS: readonly number[] = [15, 25, 45, 60];
export const BRONZE_COUNCIL_PRESETS: readonly number[] = [75, 90, 120];
export const IRON_DEEP_PRESETS: readonly number[] = [60, 90];
export const CLASSICAL_MARATHON_PRESETS: readonly number[] = [90];

export interface DurationPresetChipsProps {
  selectedMinutes: number;
  onSelectMinutes: (minutes: number) => void;
  presets?: readonly number[];
  councilPresets?: readonly number[];
  ironPresets?: readonly number[];
  classicalPresets?: readonly number[];
  disabled?: boolean;
}

export const DurationPresetChips: React.FC<DurationPresetChipsProps> = ({
  selectedMinutes,
  onSelectMinutes,
  presets = DEFAULT_DURATION_PRESETS,
  councilPresets,
  ironPresets,
  classicalPresets,
  disabled = false,
}) => {
  const { t } = useTranslation();

  return (
    <div data-testid="duration-preset-chips" className="space-y-1.5">
      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
        {t('timer.setup.quickPresets')}
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {presets.map((mins) => {
          const isSelected = selectedMinutes === mins;
          return (
            <button
              key={mins}
              type="button"
              data-testid={`duration-preset-${mins}`}
              aria-pressed={isSelected}
              disabled={disabled}
              onClick={() => onSelectMinutes(mins)}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold tabular-nums border transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                isSelected
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500'
              }`}
            >
              {`${mins}m`}
            </button>
          );
        })}
      </div>

      {councilPresets && councilPresets.length > 0 && (
        <div data-testid="bronze-council-preset-chips" className="pt-1 space-y-1">
          <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">
            {t('timer.setup.bronzeCouncilPresets')}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {councilPresets.map((mins) => {
              const isSelected = selectedMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  data-testid={`duration-preset-${mins}`}
                  aria-pressed={isSelected}
                  disabled={disabled}
                  onClick={() => onSelectMinutes(mins)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold tabular-nums border transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    isSelected
                      ? 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                      : 'bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-800/60 hover:border-amber-400 dark:hover:border-amber-500'
                  }`}
                >
                  {`${mins}m`}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {ironPresets && ironPresets.length > 0 && (
        <div data-testid="iron-deep-preset-chips" className="pt-1 space-y-1">
          <div className="text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
            {t('timer.setup.ironDeepPresets')}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {ironPresets.map((mins) => {
              const isSelected = selectedMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  data-testid={`iron-deep-preset-${mins}`}
                  aria-pressed={isSelected}
                  disabled={disabled}
                  onClick={() => onSelectMinutes(mins)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold tabular-nums border transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    isSelected
                      ? 'bg-cyan-700 text-white border-cyan-700 shadow-2xs'
                      : 'bg-cyan-50/70 dark:bg-cyan-950/30 text-cyan-800 dark:text-cyan-200 border-cyan-200 dark:border-cyan-800/60 hover:border-cyan-400 dark:hover:border-cyan-500'
                  }`}
                >
                  {`${mins}m`}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {classicalPresets && classicalPresets.length > 0 && (
        <div data-testid="classical-marathon-preset-chips" className="pt-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold text-rose-700 dark:text-rose-300">
              {t('timer.setup.classicalMarathonPresets')}
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400">
              {t('timer.setup.classicalMarathonBreakHint')}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {classicalPresets.map((mins) => {
              const isSelected = selectedMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  data-testid={`classical-marathon-preset-${mins}`}
                  aria-pressed={isSelected}
                  disabled={disabled}
                  onClick={() => onSelectMinutes(mins)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold tabular-nums border transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    isSelected
                      ? 'bg-rose-700 text-white border-rose-700 shadow-2xs'
                      : 'bg-rose-50/70 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800/60 hover:border-rose-400 dark:hover:border-rose-500'
                  }`}
                >
                  {`${mins}m`}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
