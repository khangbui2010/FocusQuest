import { Migration } from './types.ts';
import { IStorageAdapter } from '../storageInterface.ts';
import { STORAGE_KEYS } from '../storageKeys.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  CivilizationState,
  createInitialCivilizationState,
  isValidEra,
  sanitizeCivilizationState,
} from '../../core/civilization/civilizationState.ts';
import {
  BronzeVillager,
  IronVillager,
  RecruitedHistory,
  Villager,
  VillagerLifecycleTimestamps,
  assignStaggeredGraceOnEraAdvance,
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

    const sanitizedCiv = sanitizeCivilizationState(rawCiv);
    const hasRawCiv = rawCiv !== undefined && rawCiv !== null;
    let nextCiv: CivilizationState;
    let shouldWriteCiv = false;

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

      const recruitedHistory: RecruitedHistory = {
        stone: Math.max(sanitizedCiv.recruitedHistory?.stone ?? 0, stoneRaw.length),
        bronze: Math.max(sanitizedCiv.recruitedHistory?.bronze ?? 0, bronzeRaw.length),
        iron: Math.max(sanitizedCiv.recruitedHistory?.iron ?? 0, ironRaw.length),
      };

      const normalizedStone: readonly Villager[] = normalizeVillagerListLifecycle(
        stoneRaw,
        era === 'STONE_AGE'
      );
      const normalizedBronze: readonly BronzeVillager[] = normalizeVillagerListLifecycle(
        bronzeRaw,
        era === 'STONE_AGE' || era === 'BRONZE_AGE'
      );
      const normalizedIron: readonly IronVillager[] = normalizeVillagerListLifecycle(
        ironRaw,
        true
      );

      const baseNormalized: CivilizationState = {
        ...sanitizedCiv,
        schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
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
        // Assign staggered grace to all active prior-Era villagers + active Founder if any lack grace yet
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
          nextCiv = assignStaggeredGraceOnEraAdvance(baseNormalized, era, completedFocusMinutes);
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
      shouldWriteCiv = true;
    } else if (hasRawCiv) {
      nextCiv = createInitialCivilizationState();
      shouldWriteCiv = true;
    } else {
      nextCiv = createInitialCivilizationState();
      shouldWriteCiv = true;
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
    const backfill = backfillAwardsFromHistory(baseAwards, {
      economy: economyForBackfill,
      dailyStats,
      quests,
      civilization: nextCiv,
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
