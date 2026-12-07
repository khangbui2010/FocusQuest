import { Migration } from './types.ts';
import { IStorageAdapter } from '../storageInterface.ts';
import { STORAGE_KEYS } from '../storageKeys.ts';
import {
  CivilizationState,
  PreV10CivilizationState,
  PreV10LegacyVillager,
  createInitialCivilizationState,
  isValidEra,
  sanitizePreV10CivilizationState,
} from '../../core/civilization/civilizationState.ts';
import { CivilizationEra } from '../../core/civilization/buildingTypes.ts';
import {
  STAGGERED_GRACE_BASE_MINUTES,
  STAGGERED_GRACE_READVANCE_CAP_MINUTES,
  STAGGERED_GRACE_STEP_MINUTES,
} from '../../core/civilization/constants.ts';
import {
  FOUNDER_VILLAGER_ID,
  Villager,
  VillagerLifecycleTimestamps,
  normalizeCompletedFocusMinutes,
  normalizeRecruitedHistory,
} from '../../core/civilization/villager.ts';
import { calculateCompletedLifetimeFocusMinutes } from '../../core/stats/statsAggregator.ts';
import { DailyStatRecord } from '../../types/storageSchema.ts';
import { PlayerEconomy } from '../../types/economy.ts';
import { calculatePlayerLevel } from '../../core/economy/levelSystem.ts';
import { sanitizeQuestState } from '../../core/quests/questEngine.ts';
import { getLocalDateKey } from '../../core/utils/dateUtils.ts';
import { sanitizeAwardState } from '../../core/awards/awardsState.ts';
import { backfillAwardsFromHistory } from '../../core/awards/awardsEngine.ts';
import { isVillagerRole } from '../../ui/components/civilization/spriteRegistry.ts';

function normalizeVillagerListLifecycle<T extends VillagerLifecycleTimestamps>(
  list: readonly T[] | undefined,
  clearGrace: boolean
): readonly T[] {
  if (!Array.isArray(list)) {
    return [];
  }
  return list.map((v) => ({
    ...v,
    recruitedAtFocusMinutes:
      typeof v.recruitedAtFocusMinutes === 'number' && Number.isFinite(v.recruitedAtFocusMinutes)
        ? Math.max(0, Math.floor(v.recruitedAtFocusMinutes))
        : 0,
    ...(clearGrace
      ? {
          graceStartedAtFocusMinutes: null,
          retiresAtFocusMinutes: null,
        }
      : {}),
  }));
}

function assignPreV10StaggeredGraceOnEraAdvance(
  state: PreV10CivilizationState,
  targetEra: CivilizationEra,
  completedFocusMinutes: number
): PreV10CivilizationState {
  const nowMinutes = normalizeCompletedFocusMinutes(completedFocusMinutes);

  interface PriorRef {
    readonly bucket: 'stone' | 'bronze' | 'founder';
    readonly index: number;
    readonly id: string;
    readonly sortMinutes: number;
    readonly recruitedAt: number;
    readonly graceStartedAtFocusMinutes: number | null;
    readonly retiresAtFocusMinutes: number | null;
  }

  const priorRefs: PriorRef[] = [];
  const stoneList = Array.isArray(state.villagers) ? state.villagers : [];
  const bronzeList = Array.isArray(state.bronzeVillagers) ? state.bronzeVillagers : [];

  if (targetEra === 'BRONZE_AGE' || targetEra === 'IRON_AGE') {
    stoneList.forEach((v, idx) => {
      priorRefs.push({
        bucket: 'stone',
        index: idx,
        id: v.id,
        sortMinutes: v.recruitedAtFocusMinutes ?? v.recruitedAt ?? 0,
        recruitedAt: v.recruitedAt ?? 0,
        graceStartedAtFocusMinutes: v.graceStartedAtFocusMinutes ?? null,
        retiresAtFocusMinutes: v.retiresAtFocusMinutes ?? null,
      });
    });
  }

  if (targetEra === 'IRON_AGE') {
    bronzeList.forEach((v, idx) => {
      priorRefs.push({
        bucket: 'bronze',
        index: idx,
        id: v.id,
        sortMinutes: v.recruitedAtFocusMinutes ?? v.recruitedAt ?? 0,
        recruitedAt: v.recruitedAt ?? 0,
        graceStartedAtFocusMinutes: v.graceStartedAtFocusMinutes ?? null,
        retiresAtFocusMinutes: v.retiresAtFocusMinutes ?? null,
      });
    });
  }

  if (targetEra !== 'STONE_AGE' && !state.founderRetired && state.founderRole && isVillagerRole(state.founderRole)) {
    priorRefs.push({
      bucket: 'founder',
      index: -1,
      id: FOUNDER_VILLAGER_ID,
      sortMinutes: state.founderLifecycle?.recruitedAtFocusMinutes ?? 0,
      recruitedAt: 0,
      graceStartedAtFocusMinutes: state.founderLifecycle?.graceStartedAtFocusMinutes ?? null,
      retiresAtFocusMinutes: state.founderLifecycle?.retiresAtFocusMinutes ?? null,
    });
  }

  priorRefs.sort((a, b) => {
    const aFounder = a.bucket === 'founder';
    const bFounder = b.bucket === 'founder';
    if (aFounder !== bFounder) {
      return aFounder ? 1 : -1;
    }
    if (a.sortMinutes !== b.sortMinutes) {
      return a.sortMinutes - b.sortMinutes;
    }
    if (a.recruitedAt !== b.recruitedAt) {
      return a.recruitedAt - b.recruitedAt;
    }
    return a.id.localeCompare(b.id);
  });

  const nextStone: PreV10LegacyVillager[] = stoneList.map((v) => ({ ...v }));
  const nextBronze: PreV10LegacyVillager[] = bronzeList.map((v) => ({ ...v }));
  let nextFounderLifecycle = state.founderLifecycle ? { ...state.founderLifecycle } : null;

  priorRefs.forEach((entry, sortedIdx) => {
    const grace =
      STAGGERED_GRACE_BASE_MINUTES + Math.min(10, sortedIdx) * STAGGERED_GRACE_STEP_MINUTES;
    const targetRetire = nowMinutes + grace;
    const nextGraceStart =
      entry.graceStartedAtFocusMinutes !== null && entry.graceStartedAtFocusMinutes !== undefined
        ? entry.graceStartedAtFocusMinutes
        : nowMinutes;
    const nextRetireAt =
      entry.graceStartedAtFocusMinutes !== null && entry.graceStartedAtFocusMinutes !== undefined
        ? Math.min(
            entry.retiresAtFocusMinutes ?? targetRetire,
            nowMinutes + Math.min(STAGGERED_GRACE_READVANCE_CAP_MINUTES, grace)
          )
        : targetRetire;

    if (entry.bucket === 'founder') {
      nextFounderLifecycle = {
        recruitedAtFocusMinutes: state.founderLifecycle?.recruitedAtFocusMinutes ?? 0,
        graceStartedAtFocusMinutes: nextGraceStart,
        retiresAtFocusMinutes: nextRetireAt,
      };
    } else if (entry.bucket === 'stone' && entry.index >= 0 && entry.index < nextStone.length) {
      nextStone[entry.index] = {
        ...nextStone[entry.index],
        graceStartedAtFocusMinutes: nextGraceStart,
        retiresAtFocusMinutes: nextRetireAt,
      };
    } else if (entry.bucket === 'bronze' && entry.index >= 0 && entry.index < nextBronze.length) {
      nextBronze[entry.index] = {
        ...nextBronze[entry.index],
        graceStartedAtFocusMinutes: nextGraceStart,
        retiresAtFocusMinutes: nextRetireAt,
      };
    }
  });

  const existingStoneHistory = state.recruitedHistory?.stone ?? 0;
  const existingBronzeHistory = state.recruitedHistory?.bronze ?? 0;
  const existingIronHistory = state.recruitedHistory?.iron ?? 0;

  return {
    ...state,
    villagers: nextStone,
    bronzeVillagers: nextBronze,
    founderRetired: Boolean(state.founderRetired),
    founderLifecycle: nextFounderLifecycle,
    recruitedHistory: {
      stone: Math.max(existingStoneHistory, nextStone.length),
      bronze: Math.max(existingBronzeHistory, nextBronze.length),
      iron: Math.max(existingIronHistory, Array.isArray(state.ironVillagers) ? state.ironVillagers.length : 0),
    },
    eraAdvancedAtMinutes: {
      ...(state.eraAdvancedAtMinutes ?? {}),
      [targetEra]: nowMinutes,
    },
  };
}

export const v9_eraLifecycleSchema: Migration = {
  version: 9,
  description: 'ERA-4b Villager Lifecycle, Era-matched placement & pacing retune',
  async up(storage: IStorageAdapter): Promise<void> {
    const existingVersion = await storage.get<number>(STORAGE_KEYS.SCHEMA_VERSION);
    if (typeof existingVersion === 'number' && existingVersion >= 9) {
      return;
    }

    const nowMs = Date.now();
    const [rawCiv, rawDailyStats, rawEconomy, rawQuests, rawAwards] = await Promise.all([
      storage.get<unknown>(STORAGE_KEYS.CIVILIZATION),
      storage.get<Record<string, DailyStatRecord>>(STORAGE_KEYS.DAILY_STATS),
      storage.get<Partial<PlayerEconomy>>(STORAGE_KEYS.ECONOMY),
      storage.get<unknown>(STORAGE_KEYS.QUESTS),
      storage.get<unknown>(STORAGE_KEYS.AWARDS),
    ]);

    const dailyStats: Record<string, DailyStatRecord> =
      rawDailyStats && typeof rawDailyStats === 'object' && !Array.isArray(rawDailyStats)
        ? rawDailyStats
        : {};
    const completedFocusMinutes = Math.max(
      0,
      Math.floor(calculateCompletedLifetimeFocusMinutes(dailyStats))
    );

    const sanitizedCiv = sanitizePreV10CivilizationState(rawCiv);
    let nextCiv: PreV10CivilizationState;
    const shouldWriteCiv = true;

    if (sanitizedCiv) {
      const era = isValidEra(sanitizedCiv.era) ? sanitizedCiv.era : 'STONE_AGE';
      const stoneRaw = Array.isArray(sanitizedCiv.villagers) ? sanitizedCiv.villagers : [];
      const bronzeRaw = Array.isArray(sanitizedCiv.bronzeVillagers)
        ? sanitizedCiv.bronzeVillagers
        : [];
      const ironRaw = Array.isArray(sanitizedCiv.ironVillagers) ? sanitizedCiv.ironVillagers : [];

      const safeFounderRole =
        sanitizedCiv.founderRole && isVillagerRole(sanitizedCiv.founderRole)
          ? sanitizedCiv.founderRole
          : null;
      const founderRetired = Boolean(sanitizedCiv.founderRetired);
      const founderLifecycle: VillagerLifecycleTimestamps | null = safeFounderRole
        ? {
            recruitedAtFocusMinutes:
              typeof sanitizedCiv.founderLifecycle?.recruitedAtFocusMinutes === 'number' &&
              Number.isFinite(sanitizedCiv.founderLifecycle.recruitedAtFocusMinutes)
                ? Math.max(0, Math.floor(sanitizedCiv.founderLifecycle.recruitedAtFocusMinutes))
                : 0,
            graceStartedAtFocusMinutes:
              sanitizedCiv.founderLifecycle?.graceStartedAtFocusMinutes ?? null,
            retiresAtFocusMinutes: sanitizedCiv.founderLifecycle?.retiresAtFocusMinutes ?? null,
          }
        : null;

      const recruitedHistory = {
        stone: Math.max(sanitizedCiv.recruitedHistory?.stone ?? 0, stoneRaw.length),
        bronze: Math.max(sanitizedCiv.recruitedHistory?.bronze ?? 0, bronzeRaw.length),
        iron: Math.max(sanitizedCiv.recruitedHistory?.iron ?? 0, ironRaw.length),
      };

      const normalizedStone = normalizeVillagerListLifecycle(stoneRaw, era === 'STONE_AGE');
      const normalizedBronze = normalizeVillagerListLifecycle(
        bronzeRaw,
        era === 'STONE_AGE' || era === 'BRONZE_AGE'
      );
      const normalizedIron = normalizeVillagerListLifecycle(ironRaw, true);

      const baseNormalized: PreV10CivilizationState = {
        ...sanitizedCiv,
        schemaVersion: 4,
        era,
        villagers: normalizedStone,
        bronzeVillagers: normalizedBronze,
        ironVillagers: normalizedIron,
        founderRole: safeFounderRole,
        founderRetired,
        founderLifecycle:
          era === 'STONE_AGE' && founderLifecycle
            ? {
                recruitedAtFocusMinutes: founderLifecycle.recruitedAtFocusMinutes ?? 0,
                graceStartedAtFocusMinutes: null,
                retiresAtFocusMinutes: null,
              }
            : founderLifecycle,
        recruitedHistory,
        eraAdvancedAtMinutes: { ...(sanitizedCiv.eraAdvancedAtMinutes ?? {}) },
        recentRetirements: Array.isArray(sanitizedCiv.recentRetirements)
          ? sanitizedCiv.recentRetirements
          : [],
      };

      if (era !== 'STONE_AGE') {
        const hasMissingPriorGrace =
          normalizedStone.some((v) => v.graceStartedAtFocusMinutes == null) ||
          (era === 'IRON_AGE' &&
            normalizedBronze.some((v) => v.graceStartedAtFocusMinutes == null)) ||
          Boolean(
            safeFounderRole &&
              !founderRetired &&
              founderLifecycle &&
              founderLifecycle.graceStartedAtFocusMinutes == null
          );

        if (hasMissingPriorGrace) {
          nextCiv = assignPreV10StaggeredGraceOnEraAdvance(baseNormalized, era, completedFocusMinutes);
        } else {
          nextCiv = {
            ...baseNormalized,
            eraAdvancedAtMinutes: {
              ...(baseNormalized.eraAdvancedAtMinutes ?? {}),
              [era]: baseNormalized.eraAdvancedAtMinutes?.[era] ?? completedFocusMinutes,
            },
          };
        }
      } else {
        nextCiv = baseNormalized;
      }
    } else {
      const initial = createInitialCivilizationState();
      nextCiv = {
        ...initial,
        schemaVersion: 4,
        bronzeVillagers: [],
        ironVillagers: [],
        recruitedHistory: { stone: 0, bronze: 0, iron: 0 },
      };
    }

    const totalXP =
      rawEconomy && typeof rawEconomy.totalXP === 'number' && Number.isFinite(rawEconomy.totalXP)
        ? Math.max(0, rawEconomy.totalXP)
        : 0;
    const focusCoins =
      rawEconomy &&
      typeof rawEconomy.focusCoins === 'number' &&
      Number.isFinite(rawEconomy.focusCoins)
        ? Math.max(0, rawEconomy.focusCoins)
        : 0;
    const economyForBackfill: PlayerEconomy = {
      focusCoins,
      totalXP,
      level: calculatePlayerLevel(totalXP),
    };

    const quests = sanitizeQuestState(rawQuests, nowMs);
    const baseAwards = sanitizeAwardState(rawAwards);
    const civForAwards: CivilizationState = {
      schemaVersion: nextCiv.schemaVersion,
      era: nextCiv.era,
      grid: nextCiv.grid,
      buildings: nextCiv.buildings,
      villagers: [
        ...(nextCiv.villagers ?? []).map((v): Villager => ({ ...v, era: v.era ?? 'STONE_AGE' })),
        ...(nextCiv.bronzeVillagers ?? []).map((v): Villager => ({ ...v, era: 'BRONZE_AGE' })),
        ...(nextCiv.ironVillagers ?? []).map((v): Villager => ({ ...v, era: 'IRON_AGE' })),
      ],
      jobs: nextCiv.jobs,
      founderRole: nextCiv.founderRole,
      founderRetired: nextCiv.founderRetired,
      founderLifecycle: nextCiv.founderLifecycle,
      recruitedHistory: normalizeRecruitedHistory(nextCiv.recruitedHistory),
      eraAdvancedAtMinutes: nextCiv.eraAdvancedAtMinutes,
      recentRetirements: nextCiv.recentRetirements,
      lastUpdated: nextCiv.lastUpdated,
    };
    const backfill = backfillAwardsFromHistory(baseAwards, {
      economy: economyForBackfill,
      dailyStats,
      quests,
      civilization: civForAwards,
      todayDateKey: getLocalDateKey(nowMs),
      nowMs,
    });

    const updates: Record<string, unknown> = {
      [STORAGE_KEYS.SCHEMA_VERSION]: 9,
      [STORAGE_KEYS.AWARDS]: backfill.nextState,
    };
    if (shouldWriteCiv) {
      updates[STORAGE_KEYS.CIVILIZATION] = nextCiv;
    }

    await storage.setMultiple(updates);
  },
};
