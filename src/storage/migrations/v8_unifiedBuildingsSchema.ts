/**
 * Migration v8: Unified Multi-Era Building Lines (`schema v8` / `civ schemaVersion 3`).
 * Milestone ERA-3a (Hướng A — `line_provisions` 4/4/4, no slotCostMult):
 *
 * Guarantees:
 * - Idempotency: skips if SCHEMA_VERSION >= 8.
 * - Preserves Stone Age player assets 100%:
 *   - `stone_age_study_cave` -> `line_dwelling` (3x3)
 *   - `stone_age_elder_hut` -> `line_wisdom` (2x2)
 *   - `stone_age_campfire` -> `line_hearth` (1x1)
 *   - `stone_age_totem` -> `line_monument` (1x1)
 *   - `stone_age_foraging_post` + `stone_age_food_cache` -> `line_provisions` (2x2, capped at 4)
 * - Keeps exact (x, y) coordinates where valid (shrinking 2x3 `food_cache` -> 2x2 frees 2 cells);
 *   relocates only if a footprint expanded (e.g. legacy 4x2 `bronze_longhouse`/`iron_hall` -> 3x3 `line_dwelling`)
 *   and exact (x, y) collides.
 * - Drops excess > 4 `line_provisions` (keeping completed > higher level > earliest placedAt > id)
 *   and deprecated/duplicate legacy Bronze/Iron buildings, issuing 100% Coin refunds of legacy spend + queued job `paidCoins`.
 * - Remaps `place` and `upgrade` jobs cleanly and recomputes `assignJobsFifo` with council job slots (4..6).
 * - Preserves XP, Level, Quests, DailyStats, Profiles, Settings, Sessions untouched; updates Awards safely with `seen: true`.
 */

import { Migration } from './types.ts';
import { IStorageAdapter } from '../storageInterface.ts';
import { STORAGE_KEYS } from '../storageKeys.ts';
import { GridMap } from '../../core/civilization/gridMap.ts';
import { getBuildingDefinition } from '../../core/civilization/buildingCatalog.ts';
import { calculateTotalBuildingCoinsSpent } from '../../core/civilization/buildingUpgrade.ts';
import { getEffectiveMaxLevel } from '../../core/civilization/eraRules.ts';
import {
  BuildingDefinition,
  BuildingInstance,
  CivilizationEra,
  isEraUnlocked,
} from '../../core/civilization/buildingTypes.ts';
import {
  Villager,
} from '../../core/civilization/villager.ts';
import {
  ConstructionJob,
  assignJobsFifo,
  getEffectiveMaxActiveJobs,
} from '../../core/civilization/jobs.ts';
import {
  CivilizationState,
  PreV10CivilizationState,
  PreV10LegacyVillager,
  createInitialCivilizationState,
  isValidEra,
} from '../../core/civilization/civilizationState.ts';
import { GridCoordinate, GridMapSnapshot } from '../../core/civilization/types.ts';
import {
  isBronzeVillagerRole,
  isIronVillagerRole,
  isVillagerRole,
} from '../../ui/components/civilization/spriteRegistry.ts';
import { backfillAwardsFromHistory } from '../../core/awards/awardsEngine.ts';
import { sanitizeAwardState } from '../../core/awards/awardsState.ts';
import { calculatePlayerLevel } from '../../core/economy/levelSystem.ts';
import { sanitizeQuestState } from '../../core/quests/questEngine.ts';
import { getLocalDateKey } from '../../core/utils/dateUtils.ts';
import { PlayerEconomy } from '../../types/economy.ts';
import { DailyStatRecord } from '../../types/storageSchema.ts';
import {
  LEGACY_BUILDING_SPECS,
  calculateLegacyTotalCoinsSpent,
} from './legacyBuildingSpecs.ts';

const LEGACY_TO_UNIFIED_LINE_MAP: Readonly<Record<string, string>> = Object.freeze({
  stone_age_study_cave: 'line_dwelling',
  bronze_longhouse: 'line_dwelling',
  iron_hall: 'line_dwelling',
  line_dwelling: 'line_dwelling',

  stone_age_elder_hut: 'line_wisdom',
  line_wisdom: 'line_wisdom',

  stone_age_campfire: 'line_hearth',
  line_hearth: 'line_hearth',

  stone_age_totem: 'line_monument',
  line_monument: 'line_monument',

  stone_age_foraging_post: 'line_provisions',
  stone_age_food_cache: 'line_provisions',
  line_provisions: 'line_provisions',

  bronze_watchtower: 'line_survey',
  bronze_scribe_hall: 'line_survey',
  line_survey: 'line_survey',

  bronze_craft_workshop: 'line_workshop',
  bronze_forge: 'line_workshop',
  iron_foundry: 'line_workshop',
  line_workshop: 'line_workshop',

  bronze_town_hall: 'line_council',
  iron_senate: 'line_council',
  line_council: 'line_council',

  iron_aqueduct: 'line_aqueduct',
  line_aqueduct: 'line_aqueduct',

  iron_guildhouse: 'line_guildhouse',
  line_guildhouse: 'line_guildhouse',
});

function computeLegacySpent(definitionId: string, level: number): number {
  if (definitionId in LEGACY_BUILDING_SPECS) {
    return calculateLegacyTotalCoinsSpent(definitionId, level);
  }
  const unifiedDef = getBuildingDefinition(definitionId);
  if (unifiedDef) {
    return calculateTotalBuildingCoinsSpent(unifiedDef, level);
  }
  return 0;
}

function getEffectivePlacementLimitForMigration(
  def: BuildingDefinition,
  era: CivilizationEra
): number {
  if (def.buildLimitByEra) {
    const inEra = def.buildLimitByEra[era];
    if (typeof inEra === 'number' && Number.isFinite(inEra) && inEra > 0) {
      return inEra;
    }
    const unlockEra = def.unlockEra ?? def.era;
    if (unlockEra && !isEraUnlocked(era, unlockEra)) {
      const unlockLim = def.buildLimitByEra[unlockEra];
      if (typeof unlockLim === 'number' && Number.isFinite(unlockLim) && unlockLim > 0) {
        return unlockLim;
      }
    }
  }
  return 1;
}

function findFirstValidRelocation(
  map: GridMap,
  footprint: { readonly width: number; readonly height: number }
): GridCoordinate | null {
  const box = map.getBoundingBox();
  for (let y = box.minY; y <= box.maxY - footprint.height + 1; y += 1) {
    for (let x = box.minX; x <= box.maxX - footprint.width + 1; x += 1) {
      if (map.canPlaceBuilding({ x, y }, footprint).isValid) {
        return { x, y };
      }
    }
  }
  return null;
}

export const v8_unifiedBuildingsSchema: Migration = {
  version: 8,
  description: 'Migrate legacy building definitions to 10 unified building lines (ERA-3a / civ v3)',
  async up(storage: IStorageAdapter): Promise<void> {
    const existingVersion = await storage.get<unknown>(STORAGE_KEYS.SCHEMA_VERSION);
    if (typeof existingVersion === 'number' && Number.isInteger(existingVersion) && existingVersion >= 8) {
      return;
    }

    const nowMs = Date.now();
    const [rawCiv, rawEconomy, rawStats, rawQuests, rawAwards] = await Promise.all([
      storage.get<unknown>(STORAGE_KEYS.CIVILIZATION),
      storage.get<Partial<PlayerEconomy>>(STORAGE_KEYS.ECONOMY),
      storage.get<Record<string, DailyStatRecord>>(STORAGE_KEYS.DAILY_STATS),
      storage.get<unknown>(STORAGE_KEYS.QUESTS),
      storage.get<unknown>(STORAGE_KEYS.AWARDS),
    ]);

    let refundTotal = 0;
    let nextCiv: PreV10CivilizationState;

    const rawObj =
      rawCiv && typeof rawCiv === 'object' && !Array.isArray(rawCiv)
        ? (rawCiv as Record<string, unknown>)
        : null;

    let baseGridMap: GridMap | null = null;
    if (rawObj && rawObj.grid && typeof rawObj.grid === 'object') {
      const g = rawObj.grid as GridMapSnapshot;
      if (Array.isArray(g.chunks)) {
        try {
          baseGridMap = GridMap.fromSnapshot({
            chunks: g.chunks,
            buildings: [],
          });
        } catch {
          baseGridMap = null;
        }
      }
    }

    if (rawObj && baseGridMap && Array.isArray(rawObj.buildings)) {
      const era: CivilizationEra = isValidEra(rawObj.era) ? rawObj.era : 'STONE_AGE';

      const safeVillagers: PreV10LegacyVillager[] = Array.isArray(rawObj.villagers)
        ? rawObj.villagers.filter(
            (v): v is PreV10LegacyVillager =>
              Boolean(v) &&
              typeof v === 'object' &&
              typeof (v as PreV10LegacyVillager).id === 'string' &&
              isVillagerRole((v as PreV10LegacyVillager).role) &&
              typeof (v as PreV10LegacyVillager).recruitedAt === 'number'
          )
        : [];
      const safeBronzeVillagers: PreV10LegacyVillager[] = Array.isArray(rawObj.bronzeVillagers)
        ? rawObj.bronzeVillagers.filter(
            (v): v is PreV10LegacyVillager =>
              Boolean(v) &&
              typeof v === 'object' &&
              typeof (v as PreV10LegacyVillager).id === 'string' &&
              isBronzeVillagerRole((v as PreV10LegacyVillager).role) &&
              typeof (v as PreV10LegacyVillager).recruitedAt === 'number'
          )
        : [];
      const safeIronVillagers: PreV10LegacyVillager[] = Array.isArray(rawObj.ironVillagers)
        ? rawObj.ironVillagers.filter(
            (v): v is PreV10LegacyVillager =>
              Boolean(v) &&
              typeof v === 'object' &&
              typeof (v as PreV10LegacyVillager).id === 'string' &&
              isIronVillagerRole((v as PreV10LegacyVillager).role) &&
              typeof (v as PreV10LegacyVillager).recruitedAt === 'number'
          )
        : [];
      const safeFounderRole = isVillagerRole(rawObj.founderRole) ? rawObj.founderRole : null;

      const rawJobs: ConstructionJob[] = Array.isArray(rawObj.jobs)
        ? rawObj.jobs.filter((j): j is ConstructionJob => Boolean(j) && typeof j === 'object')
        : [];

      const underConstructionIds = new Set<string>();
      const jobsByBuildingId = new Map<string, ConstructionJob[]>();
      const expandJobs: ConstructionJob[] = [];

      for (const job of rawJobs) {
        if (job.kind === 'expand') {
          if (job.origin && !baseGridMap.hasChunkAt(job.origin.x, job.origin.y)) {
            expandJobs.push(job);
          } else if (typeof job.paidCoins === 'number' && Number.isFinite(job.paidCoins)) {
            refundTotal += Math.max(0, job.paidCoins);
          }
          continue;
        }
        if (typeof job.buildingId === 'string') {
          if (job.kind === 'place') {
            underConstructionIds.add(job.buildingId);
          }
          const list = jobsByBuildingId.get(job.buildingId) ?? [];
          list.push(job);
          jobsByBuildingId.set(job.buildingId, list);
        }
      }

      const seenBuildingIds = new Set<string>();
      const rawBuildings = rawObj.buildings.filter((b): b is BuildingInstance => {
        if (!b || typeof b !== 'object') return false;
        const inst = b as BuildingInstance;
        if (typeof inst.id !== 'string' || inst.id.trim().length === 0) return false;
        if (typeof inst.definitionId !== 'string' || inst.definitionId.trim().length === 0) return false;
        if (
          !inst.position ||
          !Number.isInteger(inst.position.x) ||
          !Number.isInteger(inst.position.y)
        ) {
          return false;
        }
        if (seenBuildingIds.has(inst.id)) {
          return false;
        }
        seenBuildingIds.add(inst.id);
        return true;
      });

      // Helper to refund a dropped building instance and its queued jobs
      const refundDroppedBuilding = (b: BuildingInstance): void => {
        const bJobs = jobsByBuildingId.get(b.id) ?? [];
        const hasPlaceJob = bJobs.some((j) => j.kind === 'place');
        if (hasPlaceJob) {
          for (const j of bJobs) {
            if (typeof j.paidCoins === 'number' && Number.isFinite(j.paidCoins)) {
              refundTotal += Math.max(0, j.paidCoins);
            }
          }
        } else {
          refundTotal += computeLegacySpent(b.definitionId, b.level);
          for (const j of bJobs) {
            if (j.kind === 'upgrade' && typeof j.paidCoins === 'number' && Number.isFinite(j.paidCoins)) {
              refundTotal += Math.max(0, j.paidCoins);
            }
          }
        }
      };

      // Group buildings by target unified line
      const byTargetLine = new Map<string, BuildingInstance[]>();
      for (const b of rawBuildings) {
        const targetLine = LEGACY_TO_UNIFIED_LINE_MAP[b.definitionId];
        if (!targetLine) {
          refundDroppedBuilding(b);
          continue;
        }
        const list = byTargetLine.get(targetLine) ?? [];
        list.push(b);
        byTargetLine.set(targetLine, list);
      }

      interface MigratedCandidate {
        readonly instance: BuildingInstance;
        readonly oldDefinitionId: string;
        readonly oldLevel: number;
        readonly def: BuildingDefinition;
      }

      const keptCandidates: MigratedCandidate[] = [];

      const sortPriority = (a: BuildingInstance, b: BuildingInstance): number => {
        const aUnder = underConstructionIds.has(a.id) ? 1 : 0;
        const bUnder = underConstructionIds.has(b.id) ? 1 : 0;
        if (aUnder !== bUnder) return aUnder - bUnder;
        if (b.level !== a.level) return b.level - a.level;
        const aPlaced = typeof a.placedAt === 'number' ? a.placedAt : 0;
        const bPlaced = typeof b.placedAt === 'number' ? b.placedAt : 0;
        if (aPlaced !== bPlaced) return aPlaced - bPlaced;
        return a.id.localeCompare(b.id);
      };

      for (const [lineId, group] of byTargetLine.entries()) {
        const newDef = getBuildingDefinition(lineId);
        if (!newDef) {
          for (const b of group) refundDroppedBuilding(b);
          continue;
        }

        // Special case: line_dwelling merges study_cave + bronze_longhouse + iron_hall
        if (lineId === 'line_dwelling') {
          const sorted = [...group].sort((a, b) => {
            // Prefer completed primary cave/dwelling first
            const aUnder = underConstructionIds.has(a.id) ? 1 : 0;
            const bUnder = underConstructionIds.has(b.id) ? 1 : 0;
            if (aUnder !== bUnder) return aUnder - bUnder;
            const rank = (defId: string) =>
              defId === 'line_dwelling' || defId === 'stone_age_study_cave'
                ? 0
                : defId === 'bronze_longhouse'
                ? 1
                : 2;
            const rDiff = rank(a.definitionId) - rank(b.definitionId);
            if (rDiff !== 0) return rDiff;
            return sortPriority(a, b);
          });

          const primary = sorted[0];
          const longhouse = group.find((b) => b.definitionId === 'bronze_longhouse');
          const ironHall = group.find((b) => b.definitionId === 'iron_hall');

          for (let i = 1; i < sorted.length; i += 1) {
            refundDroppedBuilding(sorted[i]);
          }

          const primaryLevel =
            typeof primary.level === 'number' && Number.isInteger(primary.level) && primary.level >= 1
              ? primary.level
              : 1;
          let targetLevel = primaryLevel;

          // Ensure dwelling level covers both existing Bronze/Iron villagers AND merged tier buildings
          const minStoneLv = safeVillagers.length > 0 ? Math.ceil(safeVillagers.length / 2) : 0;
          const minBronzeFromVillagers =
            safeBronzeVillagers.length > 0
              ? 5 + Math.ceil(safeBronzeVillagers.length / 2)
              : 0;
          const minBronzeFromBuilding =
            longhouse && !underConstructionIds.has(longhouse.id)
              ? 5 + Math.min(5, Math.max(1, Number.isInteger(longhouse.level) ? longhouse.level : 1))
              : 0;
          const minBronzeLv = Math.max(minBronzeFromVillagers, minBronzeFromBuilding);

          const minIronFromVillagers =
            safeIronVillagers.length > 0
              ? 10 + Math.ceil(safeIronVillagers.length / 2)
              : 0;
          const minIronFromBuilding =
            ironHall && !underConstructionIds.has(ironHall.id)
              ? 10 + Math.min(5, Math.max(1, Number.isInteger(ironHall.level) ? ironHall.level : 1))
              : 0;
          const minIronLv = Math.max(minIronFromVillagers, minIronFromBuilding);

          targetLevel = Math.max(targetLevel, minStoneLv, minBronzeLv, minIronLv);
          const effMax = getEffectiveMaxLevel(newDef, era);
          const clampedLevel = Math.max(1, Math.min(targetLevel, effMax));
          if (primaryLevel > clampedLevel) {
            refundTotal += Math.max(
              0,
              computeLegacySpent(primary.definitionId, primaryLevel) -
                computeLegacySpent(primary.definitionId, clampedLevel)
            );
          }

          keptCandidates.push({
            oldDefinitionId: primary.definitionId,
            oldLevel: primaryLevel,
            def: newDef,
            instance: {
              ...primary,
              definitionId: newDef.id,
              level: clampedLevel,
            },
          });
          continue;
        }

        // Special case: line_council merges bronze_town_hall + iron_senate (Lv.2 when iron_senate present)
        if (lineId === 'line_council') {
          const sorted = [...group].sort(sortPriority);
          const primary = sorted[0];
          const primaryLevel =
            typeof primary.level === 'number' && Number.isInteger(primary.level) && primary.level >= 1
              ? primary.level
              : 1;
          const hasCompletedIronSenate = group.some(
            (b) => b.definitionId === 'iron_senate' && !underConstructionIds.has(b.id)
          );
          for (let i = 1; i < sorted.length; i += 1) {
            refundDroppedBuilding(sorted[i]);
          }
          const desiredLevel = hasCompletedIronSenate ? Math.max(2, primaryLevel) : primaryLevel;
          const effMax = getEffectiveMaxLevel(newDef, era);
          const clampedLevel = Math.max(1, Math.min(desiredLevel, effMax));
          if (primaryLevel > clampedLevel) {
            refundTotal += Math.max(
              0,
              computeLegacySpent(primary.definitionId, primaryLevel) -
                computeLegacySpent(primary.definitionId, clampedLevel)
            );
          }
          keptCandidates.push({
            oldDefinitionId: primary.definitionId,
            oldLevel: primaryLevel,
            def: newDef,
            instance: {
              ...primary,
              definitionId: newDef.id,
              level: clampedLevel,
            },
          });
          continue;
        }

        // General case (cap by line limit; e.g. line_provisions <= 4)
        const limit = getEffectivePlacementLimitForMigration(newDef, era);
        const sorted = [...group].sort(sortPriority);
        const kept = sorted.slice(0, limit);
        const dropped = sorted.slice(limit);

        for (const d of dropped) {
          refundDroppedBuilding(d);
        }

        const effMax = getEffectiveMaxLevel(newDef, era);
        for (const b of kept) {
          const rawLv =
            typeof b.level === 'number' && Number.isInteger(b.level) && b.level >= 1 ? b.level : 1;
          const clampedLevel = Math.max(1, Math.min(rawLv, effMax));
          if (rawLv > clampedLevel) {
            refundTotal += Math.max(
              0,
              computeLegacySpent(b.definitionId, rawLv) -
                computeLegacySpent(b.definitionId, clampedLevel)
            );
          }
          keptCandidates.push({
            oldDefinitionId: b.definitionId,
            oldLevel: rawLv,
            def: newDef,
            instance: {
              ...b,
              definitionId: newDef.id,
              level: clampedLevel,
            },
          });
        }
      }

      // Pass 1: place all kept buildings at their exact (x, y) if possible
      const placedInstances: BuildingInstance[] = [];
      const needRelocation: MigratedCandidate[] = [];

      for (const candidate of keptCandidates) {
        const res = baseGridMap.placeBuilding(
          candidate.instance.id,
          candidate.instance.position,
          candidate.def.footprint
        );
        if (res.success) {
          placedInstances.push(candidate.instance);
        } else {
          needRelocation.push(candidate);
        }
      }

      // Pass 2: relocate any building whose footprint grew and collided
      for (const candidate of needRelocation) {
        const newPos = findFirstValidRelocation(baseGridMap, candidate.def.footprint);
        if (newPos) {
          const res = baseGridMap.placeBuilding(
            candidate.instance.id,
            newPos,
            candidate.def.footprint
          );
          if (res.success) {
            placedInstances.push({
              ...candidate.instance,
              position: newPos,
            });
            continue;
          }
        }
        // Unable to fit anywhere on grid -> 100% refund
        refundDroppedBuilding({
          ...candidate.instance,
          definitionId: candidate.oldDefinitionId,
          level: candidate.oldLevel,
        });
      }

      const placedMapById = new Map(placedInstances.map((b) => [b.id, b]));
      const remappedJobs: ConstructionJob[] = [...expandJobs];

      for (const candidate of placedInstances) {
        const def = getBuildingDefinition(candidate.definitionId);
        if (!def) continue;
        const effMax = getEffectiveMaxLevel(def, era);
        const bJobs = jobsByBuildingId.get(candidate.id) ?? [];
        for (const job of bJobs) {
          if (job.kind === 'place') {
            if (candidate.level !== 1) {
              if (typeof job.paidCoins === 'number' && Number.isFinite(job.paidCoins)) {
                refundTotal += Math.max(0, job.paidCoins);
              }
              continue;
            }
            remappedJobs.push({
              ...job,
              definitionId: candidate.definitionId,
            });
          } else if (job.kind === 'upgrade') {
            const targetLv = job.targetLevel;
            if (
              typeof targetLv === 'number' &&
              Number.isInteger(targetLv) &&
              targetLv > candidate.level &&
              targetLv <= effMax
            ) {
              remappedJobs.push({
                ...job,
                definitionId: candidate.definitionId,
              });
            } else if (typeof job.paidCoins === 'number' && Number.isFinite(job.paidCoins)) {
              refundTotal += Math.max(0, job.paidCoins);
            }
          }
        }
      }

      // Clamp villagers cleanly if dwelling doesn't exist or capacity was reduced
      const dwelling = placedInstances.find(
        (b) => b.definitionId === 'line_dwelling' && !remappedJobs.some((j) => j.kind === 'place' && j.buildingId === b.id)
      );
      const stoneCap = dwelling ? Math.min(dwelling.level, 5) * 2 : 0;
      const bronzeCap = dwelling ? Math.max(0, Math.min(dwelling.level - 5, 5)) * 2 : 0;
      const ironCap = dwelling ? Math.max(0, Math.min(dwelling.level - 10, 5)) * 2 : 0;

      const finalVillagers = safeVillagers.slice(0, stoneCap);
      const finalBronzeVillagers = safeBronzeVillagers.slice(0, bronzeCap);
      const finalIronVillagers = safeIronVillagers.slice(0, ironCap);

      const totalCrew =
        finalVillagers.length +
        finalBronzeVillagers.length +
        finalIronVillagers.length +
        (safeFounderRole ? 1 : 0);
      const scheduledJobs = assignJobsFifo(
        remappedJobs,
        totalCrew,
        getEffectiveMaxActiveJobs(placedInstances, remappedJobs)
      ).jobs;

      // Ensure placedMapById order is preserved deterministically
      const finalBuildings = Array.from(placedMapById.values());

      nextCiv = {
        schemaVersion: 3,
        era,
        grid: baseGridMap.toSnapshot(),
        buildings: finalBuildings,
        villagers: finalVillagers,
        bronzeVillagers: finalBronzeVillagers,
        ironVillagers: finalIronVillagers,
        jobs: scheduledJobs,
        founderRole: safeFounderRole,
        lastUpdated:
          typeof rawObj.lastUpdated === 'number' && Number.isFinite(rawObj.lastUpdated)
            ? rawObj.lastUpdated
            : nowMs,
      };
    } else {
      nextCiv = {
        ...createInitialCivilizationState(),
        bronzeVillagers: [],
        ironVillagers: [],
        schemaVersion: 3,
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
      focusCoins: focusCoins + refundTotal,
      totalXP,
      level: calculatePlayerLevel(totalXP),
    };

    const dailyStats =
      rawStats && typeof rawStats === 'object' && !Array.isArray(rawStats) ? rawStats : {};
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
      recruitedHistory: {
        STONE_AGE: nextCiv.villagers?.length ?? 0,
        BRONZE_AGE: nextCiv.bronzeVillagers?.length ?? 0,
        IRON_AGE: nextCiv.ironVillagers?.length ?? 0,
      },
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
      [STORAGE_KEYS.SCHEMA_VERSION]: 8,
      [STORAGE_KEYS.CIVILIZATION]: nextCiv,
      [STORAGE_KEYS.AWARDS]: backfill.nextState,
    };

    if (refundTotal > 0) {
      updates[STORAGE_KEYS.ECONOMY] = {
        focusCoins: economyForBackfill.focusCoins,
        totalXP:
          rawEconomy && typeof rawEconomy.totalXP === 'number' && Number.isFinite(rawEconomy.totalXP)
            ? rawEconomy.totalXP
            : 0,
        level:
          rawEconomy &&
          typeof rawEconomy.level === 'number' &&
          Number.isInteger(rawEconomy.level) &&
          rawEconomy.level >= 1
            ? rawEconomy.level
            : 1,
      };
    }

    await storage.setMultiple(updates);
  },
};
