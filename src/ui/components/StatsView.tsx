import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Crown,
  Flame,
  Landmark,
  Lock,
  RefreshCw,
  ScrollText,
} from 'lucide-react';
import { BuildingInstance } from '../../core/civilization/buildingTypes.ts';
import { CivilizationState } from '../../core/civilization/civilizationState.ts';
import { ConstructionJob } from '../../core/civilization/jobs.ts';
import { computeMedievalRoiSummary } from '../../core/stats/medievalRoi.ts';
import {
  aggregateDayStats,
  aggregateMonthStats,
  aggregateYearStats,
  calculateFocusStreak,
  dateKeyToEpochDay,
  isValidDateKey,
} from '../../core/stats/statsAggregator.ts';
import { getLocalDateKey } from '../../core/utils/dateUtils.ts';
import { useTranslation } from '../../i18n/I18nContext.tsx';
import { TranslationKey } from '../../i18n/types.ts';
import { localizeErrorMessage } from '../../i18n/errorTranslator.ts';
import { DailyStatRecord } from '../../types/storageSchema.ts';
import {
  getCivilizationStateClient,
  getDailyStatsClient,
} from '../services/extensionClient.ts';
import { getLocalizedBuildingName, getLocalizedEraName } from '../utils/buildingI18n.ts';
import {
  CLASSICAL_CONSISTENCY_STAT_ID,
  ERA_PRODUCTIVITY_STAT_ID,
  IRON_MASTERY_STAT_ID,
  MEDIEVAL_ROI_STAT_ID,
  STREAK_ANALYSIS_STAT_ID,
  getUnlockingBuildingDefinition,
  hasFocusStatUnlock,
} from '../utils/focusStatUnlock.ts';
import { formatRewardAmount } from '../utils/formatters.ts';
import {
  StatsPeriodMode,
  canStepPeriod,
  dayTrendToBars,
  formatMonthPeriodLabel,
  getCurrentKeyForMode,
  getMonthShortLabel,
  getPeriodKeysFromToday,
  monthDaysToBars,
  stepStatsPeriod,
  yearMonthsToBars,
} from '../utils/statsPeriod.ts';
import { StatsBarChart, StatsBarDatum } from './StatsBarChart.tsx';

export interface StatsViewProps {
  todayStats: DailyStatRecord | null;
  buildings?: readonly BuildingInstance[];
  jobs?: readonly ConstructionJob[];
  civilizationState?: CivilizationState | null;
  initialAllDailyStats?: Record<string, DailyStatRecord> | null;
  initialPeriod?: StatsPeriodMode;
  initialPeriodKey?: string;
  todayOverride?: string;
}

const WEEKDAY_DISPLAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
const WEEKDAY_SHORT_KEYS: Readonly<Record<number, TranslationKey>> = {
  0: 'stats.weekdayShort.0',
  1: 'stats.weekdayShort.1',
  2: 'stats.weekdayShort.2',
  3: 'stats.weekdayShort.3',
  4: 'stats.weekdayShort.4',
  5: 'stats.weekdayShort.5',
  6: 'stats.weekdayShort.6',
};

export const StatsView: React.FC<StatsViewProps> = ({
  todayStats,
  buildings,
  jobs,
  civilizationState,
  initialAllDailyStats = null,
  initialPeriod = 'day',
  initialPeriodKey,
  todayOverride,
}) => {
  const { t, locale } = useTranslation();

  const todayDateKey = useMemo(() => {
    if (todayOverride && isValidDateKey(todayOverride)) {
      return todayOverride;
    }
    return getLocalDateKey();
  }, [todayOverride]);

  const { todayMonthKey, todayYearKey } = useMemo(
    () => getPeriodKeysFromToday(todayDateKey),
    [todayDateKey]
  );

  const [period, setPeriod] = useState<StatsPeriodMode>(initialPeriod);
  const [selectedDayKey, setSelectedDayKey] = useState<string>(() =>
    initialPeriod === 'day' && initialPeriodKey && isValidDateKey(initialPeriodKey)
      ? initialPeriodKey
      : todayDateKey
  );
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(() =>
    initialPeriod === 'month' && initialPeriodKey
      ? initialPeriodKey
      : todayMonthKey
  );
  const [selectedYearKey, setSelectedYearKey] = useState<string>(() =>
    initialPeriod === 'year' && initialPeriodKey
      ? initialPeriodKey
      : todayYearKey
  );

  const [allDailyStats, setAllDailyStats] = useState<Record<string, DailyStatRecord> | null>(
    initialAllDailyStats
  );
  const [fetchedBuildings, setFetchedBuildings] = useState<readonly BuildingInstance[]>(
    buildings ?? []
  );
  const [fetchedJobs, setFetchedJobs] = useState<readonly ConstructionJob[]>(
    jobs ?? []
  );
  const [fetchedCivState, setFetchedCivState] = useState<CivilizationState | null>(
    civilizationState ?? null
  );
  const [isLoading, setIsLoading] = useState<boolean>(initialAllDailyStats === null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadHistoricalStats = useCallback(async () => {
    try {
      const statsRes = await getDailyStatsClient();
      if (!isMountedRef.current) return;
      if (statsRes.success && statsRes.data) {
        setAllDailyStats(statsRes.data);
        setLoadError(null);
      } else {
        setLoadError(
          localizeErrorMessage(locale, statsRes.error, statsRes.errorCode, statsRes.errorParams) ||
            t('stats.loadError')
        );
      }

      if (buildings === undefined || civilizationState === undefined) {
        const civRes = await getCivilizationStateClient();
        if (isMountedRef.current && civRes.success && civRes.data) {
          setFetchedCivState(civRes.data);
          if (buildings === undefined) {
            setFetchedBuildings(civRes.data.buildings);
            setFetchedJobs(civRes.data.jobs ?? []);
          }
        }
      }
    } catch {
      if (isMountedRef.current) {
        setLoadError(t('stats.loadError'));
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [buildings, civilizationState, locale, t]);

  useEffect(() => {
    if (initialAllDailyStats !== null) {
      return;
    }
    void loadHistoricalStats();
  }, [initialAllDailyStats, loadHistoricalStats, todayStats]);

  // Merge live todayStats so active day always reflects latest settled session
  const effectiveDailyStats = useMemo<Record<string, DailyStatRecord>>(() => {
    const base = allDailyStats ? { ...allDailyStats } : {};
    if (todayStats) {
      const key = isValidDateKey(todayStats.date) ? todayStats.date : todayDateKey;
      if (!allDailyStats) {
        // SSR / pre-fetch fallback: bind passed todayStats onto active anchor too if dates differ
        base[key] = todayStats;
        base[todayDateKey] = todayStats;
      } else if (todayStats.date && isValidDateKey(todayStats.date)) {
        base[todayStats.date] = todayStats;
      }
    }
    return base;
  }, [allDailyStats, todayDateKey, todayStats]);

  const effectiveBuildings = buildings !== undefined ? buildings : fetchedBuildings;
  const effectiveJobs = jobs !== undefined ? jobs : fetchedJobs;
  const isStreakUnlocked = hasFocusStatUnlock(
    effectiveBuildings,
    STREAK_ANALYSIS_STAT_ID,
    effectiveJobs
  );
  const unlockingBuildingDef = getUnlockingBuildingDefinition(STREAK_ANALYSIS_STAT_ID);
  const streakUnlockLevel =
    unlockingBuildingDef?.functionalUnlocks?.find((u) => u.unlockId === STREAK_ANALYSIS_STAT_ID)
      ?.level ?? 1;
  const unlockingBuildingName = getLocalizedBuildingName(
    locale,
    unlockingBuildingDef ?? 'line_wisdom',
    undefined,
    streakUnlockLevel
  );
  const isProductivityUnlocked = hasFocusStatUnlock(
    effectiveBuildings,
    ERA_PRODUCTIVITY_STAT_ID,
    effectiveJobs
  );
  const productivityBuildingDef = getUnlockingBuildingDefinition(ERA_PRODUCTIVITY_STAT_ID);
  const productivityUnlockLevel =
    productivityBuildingDef?.functionalUnlocks?.find((u) => u.unlockId === ERA_PRODUCTIVITY_STAT_ID)
      ?.level ?? 6;
  const productivityBuildingName = getLocalizedBuildingName(
    locale,
    productivityBuildingDef ?? 'line_wisdom',
    undefined,
    productivityUnlockLevel
  );
  const isIronMasteryUnlocked = hasFocusStatUnlock(
    effectiveBuildings,
    IRON_MASTERY_STAT_ID,
    effectiveJobs
  );
  const ironMasteryBuildingDef = getUnlockingBuildingDefinition(IRON_MASTERY_STAT_ID);
  const ironMasteryUnlockLevel =
    ironMasteryBuildingDef?.functionalUnlocks?.find((u) => u.unlockId === IRON_MASTERY_STAT_ID)
      ?.level ?? 11;
  const ironMasteryBuildingName = getLocalizedBuildingName(
    locale,
    ironMasteryBuildingDef ?? 'line_wisdom',
    undefined,
    ironMasteryUnlockLevel
  );
  const isClassicalConsistencyUnlocked = hasFocusStatUnlock(
    effectiveBuildings,
    CLASSICAL_CONSISTENCY_STAT_ID,
    effectiveJobs
  );
  const classicalConsistencyBuildingDef = getUnlockingBuildingDefinition(
    CLASSICAL_CONSISTENCY_STAT_ID
  );
  const classicalConsistencyUnlockLevel =
    classicalConsistencyBuildingDef?.functionalUnlocks?.find(
      (u) => u.unlockId === CLASSICAL_CONSISTENCY_STAT_ID
    )?.level ?? 1;
  const classicalConsistencyBuildingName = getLocalizedBuildingName(
    locale,
    classicalConsistencyBuildingDef ?? 'line_academy',
    undefined,
    classicalConsistencyUnlockLevel
  );
  const isMedievalRoiUnlocked = hasFocusStatUnlock(
    effectiveBuildings,
    MEDIEVAL_ROI_STAT_ID,
    effectiveJobs
  );
  const medievalRoiBuildingDef = getUnlockingBuildingDefinition(MEDIEVAL_ROI_STAT_ID);
  const medievalRoiUnlockLevel =
    medievalRoiBuildingDef?.functionalUnlocks?.find((u) => u.unlockId === MEDIEVAL_ROI_STAT_ID)
      ?.level ?? 1;
  const medievalRoiBuildingName = getLocalizedBuildingName(
    locale,
    medievalRoiBuildingDef ?? 'line_keep',
    undefined,
    medievalRoiUnlockLevel
  );
  const effectiveCivState = civilizationState !== undefined ? civilizationState : fetchedCivState;
  const medievalRoiSummary = useMemo(
    () =>
      computeMedievalRoiSummary(
        effectiveDailyStats,
        todayDateKey,
        effectiveCivState ?? {
          era: isMedievalRoiUnlocked ? 'MEDIEVAL' : 'STONE_AGE',
          buildings: effectiveBuildings,
          villagers: [],
          jobs: effectiveJobs,
        },
        effectiveJobs
      ),
    [effectiveBuildings, effectiveCivState, effectiveDailyStats, effectiveJobs, isMedievalRoiUnlocked, todayDateKey]
  );
  const eraProductivity = useMemo(() => {
    let totalFocusMinutes = 0;
    let totalCompleted = 0;
    let totalAbandoned = 0;
    let totalCoins = 0;
    let activeDays = 0;
    for (const rec of Object.values(effectiveDailyStats)) {
      if (!rec) continue;
      if (Number.isFinite(rec.totalFocusMinutes) && rec.totalFocusMinutes > 0) {
        totalFocusMinutes += rec.totalFocusMinutes;
        activeDays += 1;
      }
      if (Number.isFinite(rec.completedSessions) && rec.completedSessions > 0) {
        totalCompleted += rec.completedSessions;
      }
      if (Number.isFinite(rec.abandonedSessions) && rec.abandonedSessions > 0) {
        totalAbandoned += rec.abandonedSessions;
      }
      if (Number.isFinite(rec.coinsEarned) && rec.coinsEarned > 0) {
        totalCoins += rec.coinsEarned;
      }
    }
    const totalAttempts = totalCompleted + totalAbandoned;
    const avgSessionMinutes =
      totalCompleted > 0 ? Math.round((totalFocusMinutes / totalCompleted) * 10) / 10 : 0;
    const avgCoinsPerSession =
      totalCompleted > 0 ? Math.round((totalCoins / totalCompleted) * 10) / 10 : 0;
    const completionRatePercent =
      totalAttempts > 0 ? Math.round((totalCompleted / totalAttempts) * 100) : null;
    return {
      totalFocusMinutes,
      totalCompleted,
      avgSessionMinutes,
      completionRatePercent,
      avgCoinsPerSession,
      activeDays,
    };
  }, [effectiveDailyStats]);
  const classicalConsistency = useMemo(() => {
    const todayEpoch = dateKeyToEpochDay(todayDateKey);
    const windowStart = todayEpoch !== null ? todayEpoch - 27 : null;
    let activeDays28 = 0;
    const weekdayMinutes: Record<number, number> = {
      0: 0,
      1: 0,
      2: 0,
      3: 0,
      4: 0,
      5: 0,
      6: 0,
    };
    for (const [dateKey, rec] of Object.entries(effectiveDailyStats)) {
      if (!rec || !Number.isFinite(rec.totalFocusMinutes) || rec.totalFocusMinutes <= 0) {
        continue;
      }
      const recDateKey = isValidDateKey(dateKey) ? dateKey : isValidDateKey(rec.date) ? rec.date : null;
      if (!recDateKey) continue;
      const epochDay = dateKeyToEpochDay(recDateKey);
      if (epochDay === null) continue;
      if (todayEpoch !== null && windowStart !== null && epochDay >= windowStart && epochDay <= todayEpoch) {
        activeDays28 += 1;
      }
      const weekday = (((epochDay + 4) % 7) + 7) % 7;
      weekdayMinutes[weekday] += rec.totalFocusMinutes;
    }
    const rhythmPct28 = Math.round((activeDays28 / 28) * 100);
    let bestWeekday: { weekday: number; minutes: number } | null = null;
    for (const wd of WEEKDAY_DISPLAY_ORDER) {
      const mins = weekdayMinutes[wd];
      if (mins > 0 && (bestWeekday === null || mins > bestWeekday.minutes)) {
        bestWeekday = { weekday: wd, minutes: mins };
      }
    }
    const maxWeekdayMinutes = Math.max(1, ...WEEKDAY_DISPLAY_ORDER.map((wd) => weekdayMinutes[wd]));
    return {
      activeDays28,
      windowDays: 28,
      rhythmPct28,
      weekdayMinutes,
      bestWeekday,
      maxWeekdayMinutes,
    };
  }, [effectiveDailyStats, todayDateKey]);
  const focusStreak = useMemo(
    () => calculateFocusStreak(effectiveDailyStats, todayDateKey),
    [effectiveDailyStats, todayDateKey]
  );

  const activeKey =
    period === 'day'
      ? selectedDayKey
      : period === 'month'
      ? selectedMonthKey
      : selectedYearKey;

  const currentDefaultKey = getCurrentKeyForMode(period, todayDateKey);
  const isCurrentPeriod = activeKey === currentDefaultKey;
  const canPrev = canStepPeriod(period, activeKey, -1, todayDateKey);
  const canNext = canStepPeriod(period, activeKey, 1, todayDateKey);

  const handleStep = (delta: -1 | 1) => {
    if (period === 'day') {
      setSelectedDayKey((prev) => stepStatsPeriod('day', prev, delta, todayDateKey));
    } else if (period === 'month') {
      setSelectedMonthKey((prev) => stepStatsPeriod('month', prev, delta, todayDateKey));
    } else {
      setSelectedYearKey((prev) => stepStatsPeriod('year', prev, delta, todayDateKey));
    }
  };

  const handleJumpCurrent = () => {
    if (period === 'day') {
      setSelectedDayKey(todayDateKey);
    } else if (period === 'month') {
      setSelectedMonthKey(todayMonthKey);
    } else {
      setSelectedYearKey(todayYearKey);
    }
  };

  const daySummary = useMemo(
    () => aggregateDayStats(effectiveDailyStats, selectedDayKey),
    [effectiveDailyStats, selectedDayKey]
  );

  const monthSummary = useMemo(
    () => aggregateMonthStats(effectiveDailyStats, selectedMonthKey),
    [effectiveDailyStats, selectedMonthKey]
  );

  const yearSummary = useMemo(
    () => aggregateYearStats(effectiveDailyStats, selectedYearKey),
    [effectiveDailyStats, selectedYearKey]
  );

  const chartTooltipFormatter = useCallback(
    (bar: StatsBarDatum) =>
      t('stats.chart.tooltip', {
        minutes: formatRewardAmount(bar.value),
        sessions: bar.sessions ?? 0,
      }),
    [t]
  );

  const periodDisplayLabel =
    period === 'day'
      ? selectedDayKey
      : period === 'month'
      ? formatMonthPeriodLabel(selectedMonthKey, t)
      : selectedYearKey;

  const jumpCurrentLabel =
    period === 'day'
      ? t('stats.nav.today')
      : period === 'month'
      ? t('stats.nav.thisMonth')
      : t('stats.nav.thisYear');

  return (
    <div data-testid="stats-view" className="flex-1 flex flex-col p-3.5 space-y-3.5">
      {/* Period Selector Tabs (Day / Month / Year) */}
      <div className="space-y-2">
        <div
          role="tablist"
          aria-label={t('stats.period.tablistAria')}
          className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80"
        >
          {(['day', 'month', 'year'] as const).map((mode) => {
            const selected = period === mode;
            const label =
              mode === 'day'
                ? t('stats.period.day')
                : mode === 'month'
                ? t('stats.period.month')
                : t('stats.period.year');
            return (
              <button
                key={mode}
                type="button"
                role="tab"
                data-testid={`stats-tab-${mode}`}
                aria-selected={selected}
                onClick={() => setPeriod(mode)}
                className={`py-1.5 px-2 rounded-md text-xs font-semibold whitespace-nowrap transition-colors duration-150 motion-reduce:transition-none cursor-pointer ${
                  selected
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Period Navigation Row (< Label > Today) */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="stats-prev-btn"
              aria-label={t('stats.nav.prevPeriodAria')}
              disabled={!canPrev}
              onClick={() => handleStep(-1)}
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span
              data-testid="stats-period-label"
              className="px-2 text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums"
            >
              {periodDisplayLabel}
            </span>
            <button
              type="button"
              data-testid="stats-next-btn"
              aria-label={t('stats.nav.nextPeriodAria')}
              disabled={!canNext}
              onClick={() => handleStep(1)}
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {!isCurrentPeriod && (
            <button
              type="button"
              data-testid="stats-jump-current-btn"
              onClick={handleJumpCurrent}
              className="px-2 py-1 rounded-md border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 whitespace-nowrap cursor-pointer"
            >
              {jumpCurrentLabel}
            </button>
          )}
        </div>
      </div>

      {/* Inline load error banner if historical stats failed */}
      {loadError && (
        <div
          role="alert"
          data-testid="stats-load-error"
          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200"
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{loadError}</span>
          </span>
          <button
            type="button"
            data-testid="stats-retry-btn"
            onClick={() => {
              setIsLoading(true);
              setLoadError(null);
              void loadHistoricalStats();
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>{t('stats.retryBtn')}</span>
          </button>
        </div>
      )}

      {/* Optional lightweight loading hint before first historical fetch */}
      {isLoading && !allDailyStats && !todayStats && (
        <div
          data-testid="stats-loading"
          className="text-xs text-slate-500 dark:text-slate-400"
        >
          {t('stats.loading')}
        </div>
      )}

      {/* DAY TAB */}
      {period === 'day' && (
        <section data-testid="stats-panel-day" className="space-y-3">
          <div className="flex items-center justify-between text-xs pb-1.5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
              <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>
                {selectedDayKey === todayDateKey
                  ? t('stats.todaySummaryTitle')
                  : t('stats.daySummaryTitle')}
              </span>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {todayStats && !allDailyStats ? todayStats.date || selectedDayKey : selectedDayKey}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 rounded-lg">
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                <Clock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>{t('stats.focusTimeLabel')}</span>
              </div>
              <div className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                {daySummary.focusMinutes}{' '}
                <span className="text-xs font-normal text-slate-500 font-sans">
                  {t('stats.minsUnit')}
                </span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 rounded-lg">
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{t('stats.questsFinishedLabel')}</span>
              </div>
              <div className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums flex items-baseline gap-2">
                <span>{daySummary.completed}</span>
                {daySummary.abandoned > 0 && (
                  <span className="text-xs font-normal text-rose-500 dark:text-rose-400 font-sans">
                    {t('stats.forfeitedCount', { count: daySummary.abandoned })}
                  </span>
                )}
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 rounded-lg">
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                <Coins className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>{t('stats.coinsEarnedLabel')}</span>
              </div>
              <div className="text-xl font-bold font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                +{formatRewardAmount(daySummary.coins)}
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 rounded-lg">
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                <Award className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>{t('stats.xpEarnedLabel')}</span>
              </div>
              <div className="text-xl font-bold font-mono text-indigo-600 dark:text-indigo-400 tabular-nums">
                +{formatRewardAmount(daySummary.xp)}
              </div>
            </div>
          </div>

          {daySummary.focusMinutes === 0 && daySummary.sessions === 0 && (
            <p
              data-testid="stats-day-empty"
              className="text-[11px] text-slate-500 dark:text-slate-400"
            >
              {t('stats.day.emptyDay')}
            </p>
          )}

          <div className="space-y-1.5">
            <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('stats.day.trendTitle')}
            </h2>
            <StatsBarChart
              bars={dayTrendToBars(daySummary)}
              highlightKey={selectedDayKey}
              ariaLabel={t('stats.chart.ariaLabel')}
              emptyLabel={t('stats.chart.empty')}
              tooltipFormatter={chartTooltipFormatter}
            />
          </div>
        </section>
      )}

      {/* MONTH TAB */}
      {period === 'month' && (
        <section data-testid="stats-panel-month" className="space-y-3">
          <div className="flex items-center justify-between text-xs pb-1.5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
              <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{t('stats.month.summaryTitle')}</span>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {formatMonthPeriodLabel(selectedMonthKey, t)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 rounded-lg">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('stats.focusTimeLabel')}
              </div>
              <div className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                {monthSummary.totalFocusMinutes}{' '}
                <span className="text-xs font-normal text-slate-500 font-sans">
                  {t('stats.minsUnit')}
                </span>
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                {t('stats.sessionsCompletedSub', {
                  completed: monthSummary.completed,
                  abandoned: monthSummary.abandoned,
                })}
              </div>
            </div>

            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 rounded-lg">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('stats.month.activeDaysLabel')}
              </div>
              <div className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                {t('stats.month.activeDaysValue', {
                  active: monthSummary.activeDays,
                  total: monthSummary.daysInMonth,
                })}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                {t('stats.month.completionRateLabel')}:{' '}
                {monthSummary.completionRate === null
                  ? t('stats.noRateValue')
                  : `${Math.round(monthSummary.completionRate * 100)}%`}
              </div>
            </div>

            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 rounded-lg">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('stats.month.avgPerDayLabel')}
              </div>
              <div className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                {formatRewardAmount(monthSummary.averageFocusPerActiveDay)}{' '}
                <span className="text-xs font-normal text-slate-500 font-sans">
                  {t('stats.minsUnit')}
                </span>
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                {t('stats.month.avgCalendarLabel', {
                  mins: formatRewardAmount(monthSummary.averageFocusPerCalendarDay),
                })}
              </div>
            </div>

            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 rounded-lg">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('stats.month.peakDayLabel')}
              </div>
              <div
                data-testid="stats-month-peak"
                className="text-xs font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums mt-1"
              >
                {monthSummary.peakDay
                  ? t('stats.month.peakDayValue', {
                      date: monthSummary.peakDay.dateISO.slice(5),
                      mins: monthSummary.peakDay.focusMinutes,
                    })
                  : t('stats.noRateValue')}
              </div>
              <div className="text-[10px] font-mono text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                +{formatRewardAmount(monthSummary.coins)} C · +{formatRewardAmount(monthSummary.xp)}{' '}
                {t('header.xpLabel')}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('stats.month.chartTitle')}
            </h2>
            <StatsBarChart
              bars={monthDaysToBars(monthSummary, todayDateKey)}
              highlightKey={todayDateKey}
              ariaLabel={t('stats.chart.ariaLabel')}
              emptyLabel={t('stats.chart.empty')}
              tooltipFormatter={chartTooltipFormatter}
            />
          </div>
        </section>
      )}

      {/* YEAR TAB */}
      {period === 'year' && (
        <section data-testid="stats-panel-year" className="space-y-3">
          <div className="flex items-center justify-between text-xs pb-1.5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
              <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{t('stats.year.summaryTitle')}</span>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {selectedYearKey}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 rounded-lg">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('stats.focusTimeLabel')}
              </div>
              <div className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                {yearSummary.totalFocusMinutes}{' '}
                <span className="text-xs font-normal text-slate-500 font-sans">
                  {t('stats.minsUnit')}
                </span>
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                {t('stats.sessionsCompletedSub', {
                  completed: yearSummary.completed,
                  abandoned: yearSummary.abandoned,
                })}
              </div>
            </div>

            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 rounded-lg">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('stats.month.activeDaysLabel')}
              </div>
              <div className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                {yearSummary.activeDays}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                {t('stats.month.completionRateLabel')}:{' '}
                {yearSummary.completionRate === null
                  ? t('stats.noRateValue')
                  : `${Math.round(yearSummary.completionRate * 100)}%`}
              </div>
            </div>

            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 rounded-lg">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('stats.year.bestMonthLabel')}
              </div>
              <div
                data-testid="stats-year-best-month"
                className="text-xs font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums mt-1"
              >
                {yearSummary.bestMonth
                  ? t('stats.year.bestMonthValue', {
                      month: getMonthShortLabel(yearSummary.bestMonth.monthNumber, t),
                      mins: yearSummary.bestMonth.focusMinutes,
                    })
                  : t('stats.noRateValue')}
              </div>
            </div>

            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 rounded-lg">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('stats.coinsEarnedLabel')} · {t('stats.xpEarnedLabel')}
              </div>
              <div className="text-xs font-bold font-mono tabular-nums mt-1">
                <span className="text-amber-600 dark:text-amber-400">
                  +{formatRewardAmount(yearSummary.coins)} C
                </span>
                <span className="mx-1 text-slate-400">·</span>
                <span className="text-indigo-600 dark:text-indigo-400">
                  +{formatRewardAmount(yearSummary.xp)} {t('header.xpLabel')}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('stats.year.chartTitle')}
            </h2>
            <StatsBarChart
              bars={yearMonthsToBars(yearSummary, todayMonthKey, t)}
              highlightKey={todayMonthKey}
              ariaLabel={t('stats.chart.ariaLabel')}
              emptyLabel={t('stats.chart.empty')}
              tooltipFormatter={chartTooltipFormatter}
            />
          </div>
        </section>
      )}

      {/* Focus Streak Card (Elder's Hut FOCUS_STAT_UNLOCK gate) */}
      <section
        data-testid="stats-focus-streak-card"
        data-unlocked={isStreakUnlocked ? 'true' : 'false'}
        className={`rounded-lg border p-3 space-y-1.5 ${
          isStreakUnlocked
            ? 'bg-slate-50 dark:bg-slate-800/80 border-slate-200/90 dark:border-slate-700/80'
            : 'bg-slate-100/70 dark:bg-slate-900/60 border-slate-200/70 dark:border-slate-800 opacity-85'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
            {isStreakUnlocked ? (
              <Flame className="w-4 h-4 text-amber-500 shrink-0" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            )}
            <span>{t('stats.streak.title')}</span>
          </div>
          <span
            className={`text-[11px] font-semibold ${
              isStreakUnlocked
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {isStreakUnlocked
              ? t('stats.streak.unlockedBadge')
              : t('stats.streak.lockedBadge')}
          </span>
        </div>

        {isStreakUnlocked ? (
          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('stats.streak.currentLabel')}
              </div>
              <div
                data-testid="stats-focus-streak-current"
                className="text-base font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums"
              >
                {t('stats.streak.daysCount', { count: focusStreak.current })}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('stats.streak.longestLabel')}
              </div>
              <div
                data-testid="stats-focus-streak-longest"
                className="text-base font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums"
              >
                {t('stats.streak.daysCount', { count: focusStreak.longest })}
              </div>
            </div>
          </div>
        ) : (
          <p
            data-testid="stats-focus-streak-locked-hint"
            className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed"
          >
            {t('stats.streak.lockedHint', { building: unlockingBuildingName })}
          </p>
        )}
      </section>

      {/* Era Focus Productivity Card (Scribe Hall FOCUS_STAT_UNLOCK gate) */}
      <section
        data-testid="stats-era-productivity-card"
        data-unlocked={isProductivityUnlocked ? 'true' : 'false'}
        className={`rounded-lg border p-3 space-y-1.5 ${
          isProductivityUnlocked
            ? 'bg-slate-50 dark:bg-slate-800/80 border-slate-200/90 dark:border-slate-700/80'
            : 'bg-slate-100/70 dark:bg-slate-900/60 border-slate-200/70 dark:border-slate-800 opacity-85'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
            {isProductivityUnlocked ? (
              <ScrollText className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            )}
            <span>{t('stats.productivity.title')}</span>
          </div>
          <span
            className={`text-[11px] font-semibold ${
              isProductivityUnlocked
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {isProductivityUnlocked
              ? t('stats.productivity.unlockedBadge')
              : t('stats.productivity.lockedBadge')}
          </span>
        </div>

        {isProductivityUnlocked ? (
          <div className="grid grid-cols-3 gap-2 pt-0.5">
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {t('stats.productivity.avgSessionLabel')}
              </div>
              <div
                data-testid="stats-era-productivity-avg"
                className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums"
              >
                {t('stats.productivity.minsPerSessionValue', {
                  mins: formatRewardAmount(eraProductivity.avgSessionMinutes),
                })}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {t('stats.productivity.completionRateLabel')}
              </div>
              <div
                data-testid="stats-era-productivity-rate"
                className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums"
              >
                {eraProductivity.completionRatePercent === null
                  ? t('stats.noRateValue')
                  : `${eraProductivity.completionRatePercent}%`}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {t('stats.productivity.totalSessionsLabel')}
              </div>
              <div
                data-testid="stats-era-productivity-total"
                className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums"
              >
                {eraProductivity.totalFocusMinutes}{' '}
                <span className="text-[10px] font-normal text-slate-500 font-sans">
                  {t('stats.minsUnit')}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <p
            data-testid="stats-era-productivity-locked-hint"
            className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed"
          >
            {t('stats.productivity.lockedHint', { building: productivityBuildingName })}
          </p>
        )}
      </section>

      {/* Iron Mastery Card (Chronicle Archive FOCUS_STAT_UNLOCK gate) */}
      <section
        data-testid="stats-iron-mastery-card"
        data-unlocked={isIronMasteryUnlocked ? 'true' : 'false'}
        className={`rounded-lg border p-3 space-y-1.5 ${
          isIronMasteryUnlocked
            ? 'bg-slate-50 dark:bg-slate-800/80 border-slate-200/90 dark:border-slate-700/80'
            : 'bg-slate-100/70 dark:bg-slate-900/60 border-slate-200/70 dark:border-slate-800 opacity-85'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
            {isIronMasteryUnlocked ? (
              <Landmark className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            )}
            <span>{t('stats.ironMastery.title')}</span>
          </div>
          <span
            className={`text-[11px] font-semibold ${
              isIronMasteryUnlocked
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {isIronMasteryUnlocked
              ? t('stats.ironMastery.unlockedBadge')
              : t('stats.ironMastery.lockedBadge')}
          </span>
        </div>

        {isIronMasteryUnlocked ? (
          <div className="grid grid-cols-3 gap-2 pt-0.5">
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {t('stats.ironMastery.avgCoinsLabel')}
              </div>
              <div
                data-testid="stats-iron-mastery-avg-coins"
                className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums"
              >
                {t('stats.ironMastery.coinsPerSessionValue', {
                  coins: formatRewardAmount(eraProductivity.avgCoinsPerSession),
                })}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {t('stats.ironMastery.activeDaysLabel')}
              </div>
              <div
                data-testid="stats-iron-mastery-active-days"
                className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums"
              >
                {eraProductivity.activeDays}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {t('stats.ironMastery.completedSessionsLabel')}
              </div>
              <div
                data-testid="stats-iron-mastery-completed-sessions"
                className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums"
              >
                {eraProductivity.totalCompleted}
              </div>
            </div>
          </div>
        ) : (
          <p
            data-testid="stats-iron-mastery-locked-hint"
            className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed"
          >
            {t('stats.ironMastery.lockedHint', { building: ironMasteryBuildingName })}
          </p>
        )}
      </section>

      {/* Classical Focus Consistency Card (Classical Academy FOCUS_STAT_UNLOCK gate) */}
      <section
        data-testid="stats-classical-consistency-card"
        data-unlocked={isClassicalConsistencyUnlocked ? 'true' : 'false'}
        className={`rounded-lg border p-3 space-y-2 ${
          isClassicalConsistencyUnlocked
            ? 'bg-slate-50 dark:bg-slate-800/80 border-slate-200/90 dark:border-slate-700/80'
            : 'bg-slate-100/70 dark:bg-slate-900/60 border-slate-200/70 dark:border-slate-800 opacity-85'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
            {isClassicalConsistencyUnlocked ? (
              <Calendar className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            )}
            <span>{t('stats.classicalConsistency.title')}</span>
          </div>
          <span
            className={`text-[11px] font-semibold ${
              isClassicalConsistencyUnlocked
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {isClassicalConsistencyUnlocked
              ? t('stats.classicalConsistency.unlockedBadge')
              : t('stats.classicalConsistency.lockedBadge')}
          </span>
        </div>

        {isClassicalConsistencyUnlocked ? (
          <div className="space-y-2 pt-0.5">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {t('stats.classicalConsistency.daysActiveLabel')}
                </div>
                <div
                  data-testid="stats-classical-consistency-rhythm"
                  className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums"
                >
                  {t('stats.classicalConsistency.daysActiveValue', {
                    active: classicalConsistency.activeDays28,
                    total: classicalConsistency.windowDays,
                    pct: classicalConsistency.rhythmPct28,
                  })}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {t('stats.classicalConsistency.bestWeekdayLabel')}
                </div>
                <div
                  data-testid="stats-classical-consistency-best-weekday"
                  className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums"
                >
                  {classicalConsistency.bestWeekday
                    ? t('stats.classicalConsistency.weekdayValue', {
                        weekday: t(
                          WEEKDAY_SHORT_KEYS[classicalConsistency.bestWeekday.weekday]
                        ),
                        mins: formatRewardAmount(classicalConsistency.bestWeekday.minutes),
                      })
                    : t('stats.classicalConsistency.noDataValue')}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                {t('stats.classicalConsistency.weekdayBarsTitle')}
              </div>
              <div
                data-testid="stats-classical-consistency-weekday-bars"
                className="grid grid-cols-7 gap-1 items-end"
              >
                {WEEKDAY_DISPLAY_ORDER.map((wd) => {
                  const mins = classicalConsistency.weekdayMinutes[wd];
                  const barPct =
                    mins > 0
                      ? Math.max(15, Math.round((mins / classicalConsistency.maxWeekdayMinutes) * 100))
                      : 0;
                  const isBest = classicalConsistency.bestWeekday?.weekday === wd;
                  return (
                    <div
                      key={wd}
                      data-testid={`stats-classical-weekday-${wd}`}
                      className="flex flex-col items-center gap-0.5"
                    >
                      <div className="w-full h-7 flex items-end justify-center bg-slate-200/70 dark:bg-slate-700/60 rounded overflow-hidden">
                        {barPct > 0 && (
                          <div
                            style={{ height: `${barPct}%` }}
                            className={`w-full rounded-t ${
                              isBest
                                ? 'bg-rose-600 dark:bg-rose-500'
                                : 'bg-indigo-500/80 dark:bg-indigo-400/80'
                            }`}
                          />
                        )}
                      </div>
                      <span className="text-[9px] font-medium text-slate-500 dark:text-slate-400">
                        {t(WEEKDAY_SHORT_KEYS[wd])}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <p
            data-testid="stats-classical-consistency-locked-hint"
            className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed"
          >
            {t('stats.classicalConsistency.lockedHint', {
              building: classicalConsistencyBuildingName,
            })}
          </p>
        )}
      </section>

      {/* Medieval Focus ROI & Era Contributions Card (Keep FOCUS_STAT_UNLOCK gate) */}
      <section
        data-testid="stats-medieval-roi-card"
        data-unlocked={isMedievalRoiUnlocked ? 'true' : 'false'}
        className={`rounded-lg border p-3 space-y-2 ${
          isMedievalRoiUnlocked
            ? 'bg-slate-50 dark:bg-slate-800/80 border-slate-200/90 dark:border-slate-700/80'
            : 'bg-slate-100/70 dark:bg-slate-900/60 border-slate-200/70 dark:border-slate-800 opacity-85'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
            {isMedievalRoiUnlocked ? (
              <Crown className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            )}
            <span>{t('stats.medievalRoi.title')}</span>
          </div>
          <span
            className={`text-[11px] font-semibold ${
              isMedievalRoiUnlocked
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {isMedievalRoiUnlocked
              ? t('stats.medievalRoi.unlockedBadge')
              : t('stats.medievalRoi.lockedBadge')}
          </span>
        </div>

        {isMedievalRoiUnlocked ? (
          <div className="space-y-2 pt-0.5">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {t('stats.medievalRoi.coinsPerHourLabel')}
                </div>
                <div
                  data-testid="stats-medieval-roi-cph"
                  className="text-sm font-bold font-mono text-amber-700 dark:text-amber-300 tabular-nums"
                >
                  {medievalRoiSummary.totalFocusMinutes28 > 0
                    ? t('stats.medievalRoi.coinsPerHourValue', {
                        rate: formatRewardAmount(medievalRoiSummary.currentCoinsPerHour),
                        unit: t('timer.liveReward.coinUnit'),
                      })
                    : t('stats.medievalRoi.noDataValue')}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {t('stats.medievalRoi.activeBonusLabel')}
                </div>
                <div
                  data-testid="stats-medieval-roi-bonus"
                  className="text-sm font-bold font-mono text-emerald-700 dark:text-emerald-400 tabular-nums"
                >
                  {`+${formatRewardAmount(medievalRoiSummary.activeCoinBonusRate * 100)}%`}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {t('stats.medievalRoi.total28Label')}
                </div>
                <div
                  data-testid="stats-medieval-roi-total28"
                  className="text-xs font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums mt-0.5"
                >
                  {t('stats.medievalRoi.total28Value', {
                    mins: formatRewardAmount(medievalRoiSummary.totalFocusMinutes28),
                    coins: `${formatRewardAmount(medievalRoiSummary.totalCoinsEarned28)} ${t(
                      'timer.liveReward.coinUnit'
                    )}`,
                  })}
                </div>
              </div>
            </div>

            <div data-testid="stats-medieval-roi-weeks" className="space-y-1">
              <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                {t('stats.medievalRoi.weeklyTitle')}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {medievalRoiSummary.weeklyCycles.map((wk) => (
                  <div
                    key={wk.weekIndex}
                    data-testid={`stats-medieval-roi-week-${wk.weekIndex}`}
                    className="px-2 py-1 rounded bg-white/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700/70 flex items-center justify-between gap-1 text-[10px] tabular-nums"
                  >
                    <span className="text-slate-600 dark:text-slate-300 truncate">
                      {t('stats.medievalRoi.weekLabel', {
                        week: wk.weekIndex,
                        start: wk.startISO.slice(5),
                        end: wk.endISO.slice(5),
                      })}
                    </span>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-100 shrink-0">
                      {t('stats.medievalRoi.weekStatsValue', {
                        mins: formatRewardAmount(wk.focusMinutes),
                        rate: `${formatRewardAmount(wk.coinsPerHour)} ${t(
                          'timer.liveReward.coinUnit'
                        )}`,
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div data-testid="stats-medieval-roi-era-contribs" className="space-y-1">
              <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                {t('stats.medievalRoi.eraContribTitle')}
              </div>
              <div className="space-y-1">
                {medievalRoiSummary.eraContributions.map((row) => (
                  <div
                    key={row.era}
                    data-testid={`stats-medieval-roi-era-${row.era}`}
                    className="px-2 py-1 rounded bg-white/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700/70 flex items-center justify-between gap-2 text-[10px] tabular-nums"
                  >
                    <span className="text-slate-700 dark:text-slate-300 truncate">
                      {t('stats.medievalRoi.eraRowLabel', {
                        era: getLocalizedEraName(locale, row.era),
                        count: row.buildingCount,
                        levels: row.totalLevels,
                      })}
                    </span>
                    <span className="font-mono font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                      {t('stats.medievalRoi.eraInvestedValue', {
                        coins: `${formatRewardAmount(row.coinsInvested)} ${t(
                          'timer.liveReward.coinUnit'
                        )}`,
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <p
            data-testid="stats-medieval-roi-locked-hint"
            className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed"
          >
            {t('stats.medievalRoi.lockedHint', { building: medievalRoiBuildingName })}
          </p>
        )}
      </section>

      {/* Boundary & Persistence Notes */}
      <div className="p-2.5 bg-slate-50/60 dark:bg-slate-900/40 border border-slate-200/60 dark:border-slate-800 rounded-lg text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed space-y-1">
        <p>{t('stats.focusRewardsNote')}</p>
        <p>{t('stats.persistenceNote')}</p>
      </div>
    </div>
  );
};
