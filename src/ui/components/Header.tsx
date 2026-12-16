import React from 'react';
import { Coins, Award, Shield, Settings } from 'lucide-react';
import { PlayerEconomy } from '../../types/economy.ts';
import { FocusProfile } from '../../types/profiles.ts';
import { CivilizationEra } from '../../core/civilization/buildingTypes.ts';
import { LevelSystem } from '../../core/economy/levelSystem.ts';
import { formatCoins } from '../utils/formatters.ts';
import { useTranslation } from '../../i18n/I18nContext.tsx';
import { TranslationKey } from '../../i18n/types.ts';
import { ActiveTab } from './Navbar.tsx';
import { getEraAccent } from '../theme/eraAccent.ts';

export interface HeaderProps {
  economy: PlayerEconomy;
  activeProfile?: FocusProfile | null;
  onOpenProfiles?: () => void;
  onOpenHelp?: () => void;
  onOpenSettings?: () => void;
  isBlockingActive?: boolean;
  isSessionActive?: boolean;
  era?: CivilizationEra | string;
  activeView?: ActiveTab;
  onNavigateHome?: () => void;
}

const levelSystem = new LevelSystem();

const ERA_TRANSLATION_KEYS: Record<string, TranslationKey> = {
  STONE_AGE: 'eras.STONE_AGE',
  BRONZE_AGE: 'eras.BRONZE_AGE',
  IRON_AGE: 'eras.IRON_AGE',
  CLASSICAL: 'eras.CLASSICAL',
  MEDIEVAL: 'eras.MEDIEVAL',
  RENAISSANCE: 'eras.RENAISSANCE',
  INDUSTRIAL: 'eras.INDUSTRIAL',
  ELECTRIC: 'eras.ELECTRIC',
  MODERN: 'eras.MODERN',
  FUTURISTIC: 'eras.FUTURISTIC',
  INTERPLANETARY: 'eras.INTERPLANETARY',
};

const ERA_SHORT_TRANSLATION_KEYS: Record<string, TranslationKey> = {
  STONE_AGE: 'header.eraShort.STONE_AGE',
  BRONZE_AGE: 'header.eraShort.BRONZE_AGE',
  IRON_AGE: 'header.eraShort.IRON_AGE',
  CLASSICAL: 'header.eraShort.CLASSICAL',
  MEDIEVAL: 'header.eraShort.MEDIEVAL',
  RENAISSANCE: 'header.eraShort.RENAISSANCE',
  INDUSTRIAL: 'header.eraShort.INDUSTRIAL',
  ELECTRIC: 'header.eraShort.ELECTRIC',
  MODERN: 'header.eraShort.MODERN',
  FUTURISTIC: 'header.eraShort.FUTURISTIC',
  INTERPLANETARY: 'header.eraShort.INTERPLANETARY',
};

export const Header: React.FC<HeaderProps> = ({
  economy,
  activeProfile,
  onOpenProfiles,
  onOpenHelp,
  onOpenSettings,
  isBlockingActive = false,
  isSessionActive = false,
  era = 'STONE_AGE',
  activeView: _activeView = 'map',
  onNavigateHome,
}) => {
  const { locale, t } = useTranslation();
  const levelProgress = levelSystem.calculateLevel(economy.totalXP);

  const eraKey = ERA_TRANSLATION_KEYS[era] ?? 'eras.STONE_AGE';
  const eraShortKey = ERA_SHORT_TRANSLATION_KEYS[era] ?? 'header.eraShort.STONE_AGE';
  const eraLabel = t(eraKey);
  const eraShortLabel = t(eraShortKey);
  const eraAccent = getEraAccent(era);
  const showActiveShield = Boolean((isSessionActive || isBlockingActive) && activeProfile);
  const xpProgressPct = Math.max(
    0,
    Math.min(100, Number.isFinite(levelProgress.progressPercentage) ? levelProgress.progressPercentage : 0)
  );

  return (
    <header
      data-testid="compact-header"
      data-era-accent={eraAccent.id}
      className={`border-b ${eraAccent.headerBorderClass} bg-white dark:bg-slate-900 px-3 py-1.5 shrink-0 transition-colors`}
    >
      {/* Row 1: FQ + Era chip (+ Shield when active) | Coins + Help + Settings */}
      <div className="flex items-center justify-between gap-1.5 min-h-[26px]">
        <div className="flex-1 min-w-0 flex items-center gap-1 overflow-hidden">
          {onNavigateHome ? (
            <button
              type="button"
              data-testid="header-brand-home"
              onClick={onNavigateHome}
              aria-label={t('header.goHomeAria')}
              className="flex items-center shrink-0 hover:opacity-85 transition-opacity cursor-pointer"
            >
              <div className="w-5 h-5 rounded-md bg-indigo-600 flex items-center justify-center text-white font-bold text-[10px] shadow-2xs shrink-0">
                FQ
              </div>
            </button>
          ) : (
            <div className="flex items-center shrink-0">
              <div className="w-5 h-5 rounded-md bg-indigo-600 flex items-center justify-center text-white font-bold text-[10px] shadow-2xs shrink-0">
                FQ
              </div>
            </div>
          )}

          <span
            data-testid="header-era-badge"
            title={t('header.eraTitle', { era: eraLabel })}
            className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors ${eraAccent.badgeClass}`}
          >
            {eraShortLabel}
          </span>

          {showActiveShield && (
            <button
              type="button"
              data-testid="header-shield-badge"
              onClick={onOpenProfiles}
              title={t('header.shieldTitle', {
                name: activeProfile?.name || t('header.defaultProfile'),
              })}
              className="min-w-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/60 text-[10px] font-medium text-emerald-700 dark:text-emerald-300 truncate cursor-pointer hover:bg-emerald-100/70 dark:hover:bg-emerald-900/50 transition-colors"
            >
              <Shield className="w-2.5 h-2.5 text-emerald-500 shrink-0" />
              <span className="truncate">
                {t('header.shieldOnLabel', {
                  name: activeProfile?.name || t('header.defaultProfile'),
                })}
              </span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Coins */}
          <div
            data-testid="header-coin-chip"
            data-tutorial-target="header-coin-chip"
            className="flex items-center gap-1 px-1.5 py-0.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 rounded text-[11px] font-semibold text-amber-900 dark:text-amber-200 tabular-nums whitespace-nowrap shrink-0"
          >
            <Coins className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{formatCoins(economy.focusCoins, locale)}</span>
          </div>

          {/* Help button */}
          {onOpenHelp && (
            <button
              type="button"
              data-testid="help-btn"
              aria-label={t('header.helpAria')}
              onClick={onOpenHelp}
              title={t('header.helpTitle')}
              className="w-6 h-6 rounded-full border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-400 text-[11px] font-bold flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              ?
            </button>
          )}

          {/* Settings button */}
          {onOpenSettings && (
            <button
              type="button"
              data-testid="settings-btn"
              data-tutorial-target="header-settings-btn"
              aria-label={t('header.settingsAria')}
              onClick={onOpenSettings}
              title={t('header.settingsTitle')}
              className="w-6 h-6 rounded-full border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-400 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Level badge + XP progress bar + cur/next */}
      <div
        data-tutorial-target="header-stats-row"
        className="mt-1 flex items-center gap-1.5 h-[18px] text-[10px] leading-none"
      >
        <div
          data-testid="header-level-badge"
          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 border rounded text-[10px] font-semibold tabular-nums whitespace-nowrap shrink-0 transition-colors ${eraAccent.levelBadgeClass}`}
        >
          <Award className={`w-2.5 h-2.5 shrink-0 ${eraAccent.levelIconClass}`} />
          <span>{t('header.levelShort', { level: levelProgress.level })}</span>
        </div>

        <div className="flex-1 min-w-[40px] bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
          <div
            data-testid="header-xp-bar"
            className={`${eraAccent.xpBarClass} h-full transition-all duration-300 rounded-full`}
            style={{ width: `${xpProgressPct}%` }}
          />
        </div>

        <span className="tabular-nums font-mono text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
          {formatCoins(levelProgress.currentLevelXP, locale)}/{formatCoins(levelProgress.xpForNextLevel, locale)}
        </span>
      </div>
    </header>
  );
};
