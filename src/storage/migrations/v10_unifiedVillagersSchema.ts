/**
 * Migration v10: Unified `villagers[]` Array & Era-keyed `recruitedHistory` (`schema v10` / `civ schemaVersion 5`).
 * Milestone ERA-5b Chặng 2:
 *
 * Guarantees:
 * - Idempotency: skips if SCHEMA_VERSION >= 10.
 * - Merges legacy `villagers[]`, `bronzeVillagers[]`, and `ironVillagers[]` into ONE unified `villagers[]`
 *   array where every villager carries explicit `era: CivilizationEra`.
 * - Preserves all lifecycle timestamps (`recruitedAt`, `recruitedAtFocusMinutes`, `graceStartedAtFocusMinutes`,
 *   `retiresAtFocusMinutes`), `founderRole`, `founderRetired`, `founderLifecycle`, `recentRetirements`,
 *   `eraAdvancedAtMinutes`, buildings, grid, and jobs.
 * - Drops `bronzeVillagers` and `ironVillagers` completely from stored CivilizationState.
 * - Normalizes `recruitedHistory` from `{ stone, bronze, iron }` to `Partial<Record<CivilizationEra, number>>`.
 * - Heals missing or corrupted CivilizationState to `createInitialCivilizationState()`.
 */

import { Migration } from './types.ts';
import { IStorageAdapter } from '../storageInterface.ts';
import { STORAGE_KEYS } from '../storageKeys.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  CivilizationState,
  PreV10LegacyVillager,
  createInitialCivilizationState,
  isValidEra,
  sanitizeCivilizationState,
  sanitizePreV10CivilizationState,
} from '../../core/civilization/civilizationState.ts';
import {
  CIVILIZATION_ERAS,
  CivilizationEra,
} from '../../core/civilization/buildingTypes.ts';
import {
  FOUNDER_VILLAGER_ID,
  RecruitedHistory,
  Villager,
  getVillagersForEra,
  normalizeRecruitedHistory,
} from '../../core/civilization/villager.ts';
import {
  assignJobsFifo,
  getEffectiveMaxActiveJobs,
  getTotalVillagerCount,
} from '../../core/civilization/jobs.ts';
import {
  getVillagerRoleEra,
  isAnyVillagerRole,
} from '../../ui/components/civilization/spriteRegistry.ts';
import { DailyStatRecord } from '../../types/storageSchema.ts';
import { PlayerEconomy } from '../../types/economy.ts';
import { calculatePlayerLevel } from '../../core/economy/levelSystem.ts';
import { sanitizeQuestState } from '../../core/quests/questEngine.ts';
import { getLocalDateKey } from '../../core/utils/dateUtils.ts';
import { sanitizeAwardState } from '../../core/awards/awardsState.ts';
import { backfillAwardsFromHistory } from '../../core/awards/awardsEngine.ts';

function toUnifiedVillagers(
  list: readonly PreV10LegacyVillager[] | undefined,
  defaultEra: CivilizationEra,
  seenIds: Set<string>
): Villager[] {
  if (!Array.isArray(list) || list.length === 0) {
    return [];
  }
  const result: Villager[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    if (typeof raw.id !== 'string' || raw.id.trim().length === 0) continue;
    if (raw.id === FOUNDER_VILLAGER_ID || seenIds.has(raw.id)) continue;
    if (!isAnyVillagerRole(raw.role)) continue;
    if (typeof raw.recruitedAt !== 'number' || !Number.isFinite(raw.recruitedAt) || raw.recruitedAt < 0) {
      continue;
    }
    const roleEra = getVillagerRoleEra(raw.role);
    const resolvedEra = isValidEra(raw.era) && raw.era === roleEra ? raw.era : (roleEra ?? defaultEra);
    seenIds.add(raw.id);
    result.push({
      id: raw.id,
      era: resolvedEra,
      role: raw.role,
      recruitedAt: raw.recruitedAt,
      ...(typeof raw.recruitedAtFocusMinutes === 'number' && Number.isFinite(raw.recruitedAtFocusMinutes)
        ? { recruitedAtFocusMinutes: Math.max(0, Math.floor(raw.recruitedAtFocusMinutes)) }
        : {}),
      ...(raw.graceStartedAtFocusMinutes !== undefined
        ? { graceStartedAtFocusMinutes: raw.graceStartedAtFocusMinutes }
        : {}),
      ...(raw.retiresAtFocusMinutes !== undefined
        ? { retiresAtFocusMinutes: raw.retiresAtFocusMinutes }
        : {}),
    });
  }
  return result;
}

export const v10_unifiedVillagersSchema: Migration = {
  version: 10,
  description: 'ERA-5b Unified villagers[] array and Era-keyed recruitedHistory (civ v5)',
  async up(storage: IStorageAdapter): Promise<void> {
    const existingVersion = await storage.get<number>(STORAGE_KEYS.SCHEMA_VERSION);
    if (typeof existingVersion === 'number' && existingVersion >= 10) {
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

    const preV10Sanitized = sanitizePreV10CivilizationState(rawCiv);
    const alreadyV10Sanitized = preV10Sanitized ? null : sanitizeCivilizationState(rawCiv);
    let nextCiv: CivilizationState;

    if (preV10Sanitized) {
      const seenIds = new Set<string>();
      const unifiedVillagers: Villager[] = [
        ...toUnifiedVillagers(preV10Sanitized.villagers, 'STONE_AGE', seenIds),
        ...toUnifiedVillagers(preV10Sanitized.bronzeVillagers, 'BRONZE_AGE', seenIds),
        ...toUnifiedVillagers(preV10Sanitized.ironVillagers, 'IRON_AGE', seenIds),
      ];

      const baseHistory = normalizeRecruitedHistory(preV10Sanitized.recruitedHistory);
      const recruitedHistory: Record<string, number> = { ...baseHistory };
      for (const eraKey of CIVILIZATION_ERAS) {
        const eraCount = getVillagersForEra(unifiedVillagers, eraKey).length;
        if (eraCount > 0 || recruitedHistory[eraKey] !== undefined) {
          recruitedHistory[eraKey] = Math.max(recruitedHistory[eraKey] ?? 0, eraCount);
        }
      }

      const existingJobs = Array.isArray(preV10Sanitized.jobs) ? preV10Sanitized.jobs : [];
      const totalCrew = getTotalVillagerCount(
        unifiedVillagers,
        preV10Sanitized.founderRole,
        preV10Sanitized.founderRetired
      );
      const scheduledJobs = assignJobsFifo(
        existingJobs,
        totalCrew,
        getEffectiveMaxActiveJobs(preV10Sanitized.buildings, existingJobs)
      ).jobs;

      const candidate: CivilizationState = {
        schemaVersion: 5,
        era: preV10Sanitized.era,
        grid: preV10Sanitized.grid,
        buildings: preV10Sanitized.buildings,
        villagers: unifiedVillagers,
        jobs: scheduledJobs,
        founderRole: preV10Sanitized.founderRole ?? null,
        founderRetired: Boolean(preV10Sanitized.founderRetired),
        founderLifecycle: preV10Sanitized.founderLifecycle ?? null,
        recruitedHistory: recruitedHistory as RecruitedHistory,
        eraAdvancedAtMinutes: { ...(preV10Sanitized.eraAdvancedAtMinutes ?? {}) },
        recentRetirements: Array.isArray(preV10Sanitized.recentRetirements)
          ? preV10Sanitized.recentRetirements
          : [],
        lastUpdated:
          typeof preV10Sanitized.lastUpdated === 'number' && Number.isFinite(preV10Sanitized.lastUpdated)
            ? preV10Sanitized.lastUpdated
            : nowMs,
      };

      nextCiv = sanitizeCivilizationState(candidate) ?? {
        ...createInitialCivilizationState(),
        schemaVersion: 5,
      };
    } else if (alreadyV10Sanitized) {
      nextCiv = {
        ...alreadyV10Sanitized,
        schemaVersion: 5,
        recruitedHistory: normalizeRecruitedHistory(alreadyV10Sanitized.recruitedHistory),
      };
    } else {
      nextCiv = {
        ...createInitialCivilizationState(),
        schemaVersion: 5,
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

    const dailyStats: Record<string, DailyStatRecord> =
      rawDailyStats && typeof rawDailyStats === 'object' && !Array.isArray(rawDailyStats)
        ? rawDailyStats
        : {};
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

    await storage.setMultiple({
      [STORAGE_KEYS.SCHEMA_VERSION]: 10,
      [STORAGE_KEYS.CIVILIZATION]: nextCiv,
      [STORAGE_KEYS.AWARDS]: backfill.nextState,
    });
  },
};
