/**
 * Civilization state model and validation for Focus Quest.
 * Milestone ERA-5b (civ schema v5):
 * - Unified `villagers[]` array (each entry carrying `era: CivilizationEra`)
 * - Data-driven capacity & per-role cap checks via `VILLAGER_ERA_REGISTRY`
 * - Era-keyed `recruitedHistory: Partial<Record<CivilizationEra, number>>`
 * - Pre-v10 sanitizer preserved for storage migrations `v8` & `v9`
 */

import { GridMapSnapshot } from './types.ts';
import { GridMap } from './gridMap.ts';
import { isValidCoordinate, isValidBuildingId, getFootprintCoordinates } from './placementValidator.ts';
import {
  CivilizationEra,
  BuildingInstance,
  CIVILIZATION_ERAS,
  InventoryItemStack,
  PATH_ITEM_ID,
  PathTileRecord,
  isEraUnlocked,
  normalizeLegacyEra,
} from './buildingTypes.ts';
import { getBuildingDefinition } from './buildingCatalog.ts';
import { getBuildingPlacementLimit } from './buildingUpgrade.ts';
import { getEffectiveMaxLevel } from './eraRules.ts';
import {
  FOUNDER_VILLAGER_ID,
  RecruitedHistory,
  RetiredVillagerRecord,
  VILLAGER_ERA_REGISTRY,
  Villager,
  VillagerLifecycleTimestamps,
  findDwellingForEra,
  getEffectiveVillagerCapacityForEra,
  getVillagerCapacityForEra,
} from './villager.ts';
import {
  ConstructionJob,
  getEffectiveMaxActiveJobs,
} from './jobs.ts';
import {
  BRONZE_VILLAGER_MAX_PER_ROLE,
  CHUNK_HEIGHT,
  CHUNK_WIDTH,
  IRON_VILLAGER_MAX_PER_ROLE,
} from './constants.ts';
import {
  AnyVillagerRole,
  VillagerRole,
  getVillagerRoleEra,
  isAnyVillagerRole,
  isBronzeVillagerRole,
  isIronVillagerRole,
  isVillagerRole,
} from '../../ui/components/civilization/spriteRegistry.ts';

import { isPathEraUnlocked } from './pathPricing.ts';
import {
  PATH_CARDINAL_DIRS,
  computeLegacyAdjacentConnMask,
  sanitizeRailTopology,
  stepCoordInDir,
  toPathCoordKey,
} from './pathRules.ts';

export const CURRENT_CIVILIZATION_SCHEMA_VERSION = 9;

/**
 * Top-level state of the player's civilization stored in persistent storage (schema v9).
 */
export interface CivilizationState {
  readonly schemaVersion: number;
  readonly era: CivilizationEra;
  readonly grid: GridMapSnapshot;
  readonly buildings: readonly BuildingInstance[];
  readonly villagers?: readonly Villager[];
  readonly jobs?: readonly ConstructionJob[];
  readonly founderRole?: VillagerRole | null;
  readonly founderRetired?: boolean;
  readonly founderLifecycle?: VillagerLifecycleTimestamps | null;
  readonly recruitedHistory?: RecruitedHistory;
  readonly eraAdvancedAtMinutes?: Partial<Record<CivilizationEra, number>>;
  readonly elderTriggeredEras?: Partial<Record<CivilizationEra, boolean>>;
  readonly recentRetirements?: readonly RetiredVillagerRecord[];
  readonly inventory?: readonly InventoryItemStack[];
  readonly paths?: readonly PathTileRecord[];
  readonly processedClientTxIds?: readonly string[];
  readonly lastUpdated: number;
}

/**
 * Pre-v10 (civ schema <= 4) shape preserved exclusively for `v8` / `v9` storage migrations.
 */
export interface PreV10LegacyVillager extends VillagerLifecycleTimestamps {
  readonly id: string;
  readonly era?: CivilizationEra;
  readonly role: AnyVillagerRole;
  readonly recruitedAt: number;
}

export interface PreV10CivilizationState {
  readonly schemaVersion: number;
  readonly era: CivilizationEra;
  readonly grid: GridMapSnapshot;
  readonly buildings: readonly BuildingInstance[];
  readonly villagers?: readonly PreV10LegacyVillager[];
  readonly bronzeVillagers?: readonly PreV10LegacyVillager[];
  readonly ironVillagers?: readonly PreV10LegacyVillager[];
  readonly jobs?: readonly ConstructionJob[];
  readonly founderRole?: VillagerRole | null;
  readonly founderRetired?: boolean;
  readonly founderLifecycle?: VillagerLifecycleTimestamps | null;
  readonly recruitedHistory?: {
    readonly stone?: number;
    readonly bronze?: number;
    readonly iron?: number;
  } & RecruitedHistory;
  readonly eraAdvancedAtMinutes?: Partial<Record<CivilizationEra, number>>;
  readonly recentRetirements?: readonly RetiredVillagerRecord[];
  readonly lastUpdated: number;
}

/**
 * Result of comprehensive CivilizationState consistency validation.
 */
export interface CivilizationStateValidationResult {
  readonly isValid: boolean;
  readonly errors: readonly string[];
}

/**
 * Creates the initial, default CivilizationState (schema v7) for a new player or migrated storage.
 */
export function createInitialCivilizationState(): CivilizationState {
  const initialMap = new GridMap();
  return {
    schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
    era: 'STONE_AGE',
    grid: initialMap.toSnapshot(),
    buildings: [],
    villagers: [],
    jobs: [],
    founderRole: null,
    founderRetired: false,
    founderLifecycle: null,
    recruitedHistory: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0 },
    eraAdvancedAtMinutes: {},
    elderTriggeredEras: {},
    recentRetirements: [],
    inventory: [],
    paths: [],
    processedClientTxIds: [],
    lastUpdated: Date.now(),
  };
}

/**
 * Computes exact total Coin refund (100%) for all unplaced stacks currently in Inventory.
 */
export function calculateInventoryRefundCoins(
  inventory?: readonly InventoryItemStack[] | null
): number {
  if (!Array.isArray(inventory) || inventory.length === 0) {
    return 0;
  }
  let total = 0;
  for (const stack of inventory) {
    if (!stack || !Array.isArray(stack.paidUnitCoins)) continue;
    for (const coin of stack.paidUnitCoins) {
      if (typeof coin === 'number' && Number.isFinite(coin) && coin > 0) {
        total += coin;
      }
    }
  }
  return total;
}

/**
 * Computes exact number of units held in Inventory for `definitionId`.
 */
export function getInventoryCountByDefinition(
  inventory: readonly InventoryItemStack[] | undefined | null,
  definitionId: string
): number {
  if (!Array.isArray(inventory) || !definitionId) {
    return 0;
  }
  let count = 0;
  for (const stack of inventory) {
    if (stack && stack.definitionId === definitionId && Array.isArray(stack.paidUnitCoins)) {
      count += stack.paidUnitCoins.length;
    }
  }
  return count;
}

/**
 * Unified ownership count across placed buildings and Inventory (zero double-counting with draft ghosts).
 */
export function getOwnedBuildingCount(
  state: Pick<CivilizationState, 'buildings' | 'inventory'>,
  definitionId: string
): number {
  const placedCount = Array.isArray(state.buildings)
    ? state.buildings.filter((b) => b.definitionId === definitionId).length
    : 0;
  const inventoryCount = getInventoryCountByDefinition(state.inventory, definitionId);
  return placedCount + inventoryCount;
}

/**
 * Type guard for CivilizationEra.
 */
export function isValidEra(era: unknown): era is CivilizationEra {
  return (
    typeof era === 'string' &&
    CIVILIZATION_ERAS.includes(era as CivilizationEra)
  );
}

function validateLifecycleTimestamps(
  errors: string[],
  label: string,
  ts: VillagerLifecycleTimestamps | null | undefined
): void {
  if (ts === undefined || ts === null) return;
  if (typeof ts !== 'object') {
    errors.push(`${label} lifecycle must be an object`);
    return;
  }
  if (
    ts.recruitedAtFocusMinutes !== undefined &&
    (typeof ts.recruitedAtFocusMinutes !== 'number' ||
      !Number.isFinite(ts.recruitedAtFocusMinutes) ||
      ts.recruitedAtFocusMinutes < 0)
  ) {
    errors.push(`${label} has invalid recruitedAtFocusMinutes`);
  }
  if (
    ts.buffExpiresAtFocusMinutes !== undefined &&
    ts.buffExpiresAtFocusMinutes !== null &&
    (typeof ts.buffExpiresAtFocusMinutes !== 'number' ||
      !Number.isFinite(ts.buffExpiresAtFocusMinutes) ||
      ts.buffExpiresAtFocusMinutes < 0)
  ) {
    errors.push(`${label} has invalid buffExpiresAtFocusMinutes`);
  }
  if (
    ts.graceStartedAtFocusMinutes !== undefined &&
    ts.graceStartedAtFocusMinutes !== null &&
    (typeof ts.graceStartedAtFocusMinutes !== 'number' ||
      !Number.isFinite(ts.graceStartedAtFocusMinutes) ||
      ts.graceStartedAtFocusMinutes < 0)
  ) {
    errors.push(`${label} has invalid graceStartedAtFocusMinutes`);
  }
  if (
    ts.retiresAtFocusMinutes !== undefined &&
    ts.retiresAtFocusMinutes !== null &&
    (typeof ts.retiresAtFocusMinutes !== 'number' ||
      !Number.isFinite(ts.retiresAtFocusMinutes) ||
      ts.retiresAtFocusMinutes < 0)
  ) {
    errors.push(`${label} has invalid retiresAtFocusMinutes`);
  }
}

function validateBaseStructureAndJobs(
  state: unknown
): {
  readonly errors: string[];
  readonly reconstructedMap?: GridMap;
  readonly safeJobs: ConstructionJob[];
  readonly s?: Partial<PreV10CivilizationState>;
} {
  const errors: string[] = [];

  if (typeof state !== 'object' || state === null || Array.isArray(state)) {
    return { errors: ['State must be a non-null object'], safeJobs: [] };
  }

  const s = state as Partial<PreV10CivilizationState>;

  if (typeof s.schemaVersion !== 'number' || !Number.isInteger(s.schemaVersion) || s.schemaVersion < 1) {
    errors.push(`Invalid schemaVersion: expected integer >= 1, got ${String(s.schemaVersion)}`);
  }

  if (!isValidEra(s.era)) {
    errors.push(`Invalid era: ${String(s.era)}`);
  }

  if (
    typeof s.grid !== 'object' ||
    s.grid === null ||
    !Array.isArray(s.grid.chunks) ||
    !Array.isArray(s.grid.buildings)
  ) {
    errors.push('Invalid grid snapshot: expected GridMapSnapshot with chunks and buildings');
    return { errors, safeJobs: [], s };
  }

  let reconstructedMap: GridMap;
  try {
    reconstructedMap = GridMap.fromSnapshot(s.grid);
  } catch (err) {
    errors.push(`Failed to reconstruct GridMap from snapshot: ${err instanceof Error ? err.message : String(err)}`);
    return { errors, safeJobs: [], s };
  }

  if (!Array.isArray(s.buildings)) {
    errors.push('Buildings must be an array');
    return { errors, reconstructedMap, safeJobs: [], s };
  }

  const seenInstanceIds = new Set<string>();
  const buildingById = new Map<string, BuildingInstance>();
  let totalExpectedOccupiedCells = 0;

  for (let i = 0; i < s.buildings.length; i++) {
    const inst = s.buildings[i] as Partial<BuildingInstance>;

    if (!isValidBuildingId(inst.id)) {
      errors.push(`Building[${i}] has invalid or empty id`);
      continue;
    }
    if (seenInstanceIds.has(inst.id!)) {
      errors.push(`Duplicate building instance id detected: "${inst.id}"`);
    } else {
      seenInstanceIds.add(inst.id!);
      buildingById.set(inst.id!, inst as BuildingInstance);
    }

    if (typeof inst.definitionId !== 'string' || inst.definitionId.length === 0) {
      errors.push(`Building "${inst.id}" has invalid definitionId`);
      continue;
    }
    const def = getBuildingDefinition(inst.definitionId);
    if (!def) {
      errors.push(`Building "${inst.id}" references unknown definitionId "${inst.definitionId}"`);
      continue;
    }

    if (!isValidCoordinate(inst.position)) {
      errors.push(`Building "${inst.id}" has invalid position`);
      continue;
    }

    const effectiveMaxLevel = getEffectiveMaxLevel(def, isValidEra(s.era) ? s.era : 'STONE_AGE');
    if (
      typeof inst.level !== 'number' ||
      !Number.isInteger(inst.level) ||
      inst.level < 1 ||
      inst.level > effectiveMaxLevel
    ) {
      errors.push(
        `Building "${inst.id}" level ${String(inst.level)} is out of range [1, ${effectiveMaxLevel}]`
      );
    }

    const expectedCells = getFootprintCoordinates(inst.position, def.footprint);
    totalExpectedOccupiedCells += expectedCells.length;

    for (const cell of expectedCells) {
      if (!reconstructedMap.isCellUnlocked(cell.x, cell.y)) {
        errors.push(
          `Building "${inst.id}" occupies locked or out-of-bounds cell (${cell.x}, ${cell.y})`
        );
      } else {
        const occupyingId = reconstructedMap.getOccupyingBuilding(cell.x, cell.y);
        if (occupyingId !== inst.id) {
          errors.push(
            `GridMap occupancy mismatch at (${cell.x}, ${cell.y}): expected "${inst.id}", found "${String(occupyingId)}"`
          );
        }
      }
    }
  }

  if (reconstructedMap.getOccupiedCellCount() !== totalExpectedOccupiedCells) {
    errors.push(
      `GridMap total occupied cells (${reconstructedMap.getOccupiedCellCount()}) does not match total building footprint area (${totalExpectedOccupiedCells})`
    );
  }

  if (s.founderRole !== undefined && s.founderRole !== null && !isVillagerRole(s.founderRole)) {
    errors.push(`Invalid founderRole: "${String(s.founderRole)}"`);
  }
  if (s.founderRetired !== undefined && typeof s.founderRetired !== 'boolean') {
    errors.push('founderRetired must be a boolean when defined');
  }
  validateLifecycleTimestamps(errors, 'founderLifecycle', s.founderLifecycle);

  const safeJobs: ConstructionJob[] = [];
  if (s.jobs !== undefined) {
    if (!Array.isArray(s.jobs)) {
      errors.push('Jobs must be an array when defined');
    } else {
      const seenJobIds = new Set<string>();
      const placeBuildingIds = new Set<string>();
      const upgradePairs = new Set<string>();
      const expandOrigins = new Set<string>();
      const activeUpgradeBuildingIds = new Set<string>();
      let activeCount = 0;

      for (let i = 0; i < s.jobs.length; i += 1) {
        const job = s.jobs[i] as Partial<ConstructionJob>;
        if (!job || typeof job !== 'object') {
          errors.push(`Job[${i}] must be a non-null object`);
          continue;
        }
        if (typeof job.id !== 'string' || job.id.trim().length === 0) {
          errors.push(`Job[${i}] has invalid or empty id`);
        } else if (seenJobIds.has(job.id)) {
          errors.push(`Duplicate construction job id detected: "${job.id}"`);
        } else {
          seenJobIds.add(job.id);
        }

        if (job.kind !== 'place' && job.kind !== 'upgrade' && job.kind !== 'expand') {
          errors.push(`Job "${String(job.id)}" has invalid kind "${String(job.kind)}"`);
          continue;
        }
        if (job.status !== 'ACTIVE' && job.status !== 'PENDING') {
          errors.push(`Job "${String(job.id)}" has invalid status "${String(job.status)}"`);
          continue;
        }
        if (
          typeof job.crewRequired !== 'number' ||
          !Number.isInteger(job.crewRequired) ||
          job.crewRequired < 0
        ) {
          errors.push(`Job "${String(job.id)}" has invalid crewRequired`);
        }
        if (
          typeof job.totalSeconds !== 'number' ||
          !Number.isInteger(job.totalSeconds) ||
          job.totalSeconds <= 0
        ) {
          errors.push(`Job "${String(job.id)}" has invalid totalSeconds`);
        }
        if (
          typeof job.remainingSeconds !== 'number' ||
          !Number.isInteger(job.remainingSeconds) ||
          job.remainingSeconds < 1 ||
          (typeof job.totalSeconds === 'number' && job.remainingSeconds > job.totalSeconds)
        ) {
          errors.push(`Job "${String(job.id)}" has invalid remainingSeconds`);
        }
        if (typeof job.paidCoins !== 'number' || !Number.isFinite(job.paidCoins) || job.paidCoins < 0) {
          errors.push(`Job "${String(job.id)}" has invalid paidCoins`);
        }
        if (typeof job.createdAt !== 'number' || !Number.isFinite(job.createdAt) || job.createdAt < 0) {
          errors.push(`Job "${String(job.id)}" has invalid createdAt`);
        }

        if (job.kind === 'place') {
          if (typeof job.buildingId !== 'string' || !buildingById.has(job.buildingId)) {
            errors.push(`Place job "${String(job.id)}" references missing building "${String(job.buildingId)}"`);
          } else {
            const b = buildingById.get(job.buildingId)!;
            const placeDef = getBuildingDefinition(b.definitionId);
            const placeMax = getEffectiveMaxLevel(placeDef, isValidEra(s.era) ? s.era : 'STONE_AGE');
            if (!Number.isInteger(b.level) || b.level < 1 || b.level > placeMax) {
              errors.push(`Under-construction building "${b.id}" level ${String(b.level)} is invalid`);
            }
            if (placeBuildingIds.has(job.buildingId)) {
              errors.push(`Duplicate place job for building "${job.buildingId}"`);
            }
            placeBuildingIds.add(job.buildingId);
          }
        } else if (job.kind === 'upgrade') {
          if (typeof job.buildingId !== 'string' || !buildingById.has(job.buildingId)) {
            errors.push(`Upgrade job "${String(job.id)}" references missing building "${String(job.buildingId)}"`);
          } else {
            const b = buildingById.get(job.buildingId)!;
            const def = getBuildingDefinition(b.definitionId);
            const effMax = getEffectiveMaxLevel(def, isValidEra(s.era) ? s.era : 'STONE_AGE');
            if (
              typeof job.targetLevel !== 'number' ||
              !Number.isInteger(job.targetLevel) ||
              job.targetLevel <= b.level ||
              job.targetLevel > effMax
            ) {
              errors.push(
                `Upgrade job "${String(job.id)}" targetLevel ${String(job.targetLevel)} invalid for building level ${b.level}`
              );
            } else {
              const pairKey = `${job.buildingId}:${job.targetLevel}`;
              if (upgradePairs.has(pairKey)) {
                errors.push(`Duplicate upgrade job targeting ${pairKey}`);
              }
              upgradePairs.add(pairKey);
            }
          }
        } else if (job.kind === 'expand') {
          if (
            !isValidCoordinate(job.origin) ||
            job.origin.x % CHUNK_WIDTH !== 0 ||
            job.origin.y % CHUNK_HEIGHT !== 0
          ) {
            errors.push(`Expand job "${String(job.id)}" has invalid chunk origin`);
          } else if (reconstructedMap.hasChunkAt(job.origin.x, job.origin.y)) {
            errors.push(`Expand job "${String(job.id)}" targets already unlocked chunk`);
          } else {
            const oKey = `${job.origin.x},${job.origin.y}`;
            if (expandOrigins.has(oKey)) {
              errors.push(`Duplicate expand job for origin (${oKey})`);
            }
            expandOrigins.add(oKey);
          }
        }

        if (job.status === 'ACTIVE') {
          activeCount += 1;
          if (job.kind === 'upgrade' && job.buildingId) {
            if (activeUpgradeBuildingIds.has(job.buildingId)) {
              errors.push(`Multiple ACTIVE upgrade jobs for building "${job.buildingId}"`);
            }
            activeUpgradeBuildingIds.add(job.buildingId);
          }
        }

        safeJobs.push(job as ConstructionJob);
      }

      for (const job of safeJobs) {
        if (job.kind === 'upgrade' && job.buildingId && placeBuildingIds.has(job.buildingId)) {
          errors.push(`Building "${job.buildingId}" cannot have both 'place' and 'upgrade' jobs`);
        }
      }

      const effectiveMaxActiveJobs = getEffectiveMaxActiveJobs(s.buildings, safeJobs);
      if (activeCount > effectiveMaxActiveJobs) {
        errors.push(`Active job count (${activeCount}) exceeds limit (${effectiveMaxActiveJobs})`);
      }
    }
  }

  return { errors, reconstructedMap, safeJobs, s };
}

/**
 * Comprehensive validation of unified CivilizationState (schema v5).
 * Rejects legacy split arrays (`bronzeVillagers`, `ironVillagers`) and enforces `v.era` on all villagers.
 */
export function validateCivilizationState(state: unknown): CivilizationStateValidationResult {
  const base = validateBaseStructureAndJobs(state);
  const errors = [...base.errors];
  const s = base.s;
  if (!s || !base.reconstructedMap || !Array.isArray(s.buildings)) {
    return { isValid: false, errors };
  }

  if (s.bronzeVillagers !== undefined) {
    errors.push('Legacy bronzeVillagers field is not valid in v5 unified CivilizationState');
  }
  if (s.ironVillagers !== undefined) {
    errors.push('Legacy ironVillagers field is not valid in v5 unified CivilizationState');
  }

  if (s.recruitedHistory !== undefined) {
    if (!s.recruitedHistory || typeof s.recruitedHistory !== 'object' || Array.isArray(s.recruitedHistory)) {
      errors.push('recruitedHistory must be an object when defined');
    } else {
      for (const [key, val] of Object.entries(s.recruitedHistory)) {
        if (!isValidEra(key)) {
          errors.push(`recruitedHistory contains invalid era key "${key}"`);
          continue;
        }
        if (typeof val !== 'number' || !Number.isInteger(val) || val < 0) {
          errors.push(`recruitedHistory.${key} must be a non-negative integer`);
        }
      }
    }
  }

  const seenVillagerIds = new Set<string>([FOUNDER_VILLAGER_ID]);
  const eraSafe: CivilizationEra = isValidEra(s.era) ? s.era : 'STONE_AGE';
  const countByEra: Partial<Record<CivilizationEra, number>> = {};
  const roleCountByEra: Partial<Record<CivilizationEra, Record<string, number>>> = {};

  if (s.villagers !== undefined) {
    if (!Array.isArray(s.villagers)) {
      errors.push('Villagers must be an array when defined');
    } else {
      for (let i = 0; i < s.villagers.length; i++) {
        const v = s.villagers[i] as Partial<Villager>;
        if (!v || typeof v !== 'object') {
          errors.push(`Villager[${i}] must be a non-null object`);
          continue;
        }
        if (typeof v.id !== 'string' || v.id.trim().length === 0) {
          errors.push(`Villager[${i}] has invalid or empty id`);
        } else if (seenVillagerIds.has(v.id)) {
          errors.push(`Duplicate villager id detected: "${v.id}"`);
        } else {
          seenVillagerIds.add(v.id);
        }

        const roleEra = getVillagerRoleEra(v.role);
        if (!isValidEra(v.era)) {
          errors.push(`Villager "${String(v.id)}" has invalid or missing era "${String(v.era)}"`);
        }
        if (!isAnyVillagerRole(v.role) || !roleEra) {
          errors.push(`Villager "${String(v.id)}" has invalid role "${String(v.role)}"`);
        } else if (isValidEra(v.era) && v.era !== roleEra) {
          errors.push(
            `Villager "${String(v.id)}" era "${v.era}" does not match role "${v.role}" (${roleEra})`
          );
        } else if (isValidEra(v.era)) {
          if (!isEraUnlocked(eraSafe, v.era)) {
            errors.push(`Villager "${String(v.id)}" of era ${v.era} cannot exist in ${eraSafe}`);
          }
          countByEra[v.era] = (countByEra[v.era] ?? 0) + 1;
          const byRole = roleCountByEra[v.era] ?? {};
          byRole[v.role] = (byRole[v.role] ?? 0) + 1;
          roleCountByEra[v.era] = byRole;
        }

        if (
          typeof v.recruitedAt !== 'number' ||
          !Number.isFinite(v.recruitedAt) ||
          v.recruitedAt < 0
        ) {
          errors.push(
            `Villager "${String(v.id)}" has invalid recruitedAt: ${String(v.recruitedAt)}`
          );
        }
        validateLifecycleTimestamps(errors, `Villager "${String(v.id)}"`, v);
      }

      for (const [eraKey, byRole] of Object.entries(roleCountByEra)) {
        const spec = VILLAGER_ERA_REGISTRY[eraKey as CivilizationEra];
        if (!spec || spec.maxPerRole === null || !byRole) continue;
        for (const [roleKey, roleCount] of Object.entries(byRole)) {
          if (roleCount > spec.maxPerRole) {
            errors.push(
              `${eraKey} villager role "${roleKey}" count (${roleCount}) exceeds per-role cap (${spec.maxPerRole})`
            );
          }
        }
      }

      // Elder Quarters + Base Capacity (P6.12): active Era villagers fit within max(1, dwellingTierCap).
      const activeEraCount = countByEra[eraSafe] ?? 0;
      if (activeEraCount > 0) {
        const dwelling = findDwellingForEra(s.buildings, eraSafe, base.safeJobs);
        const capacity = getEffectiveVillagerCapacityForEra(dwelling, eraSafe, eraSafe);
        if (capacity <= 0) {
          errors.push(`${eraSafe} villagers cannot exist without an active Dwelling on the map`);
        } else if (activeEraCount > capacity) {
          errors.push(
            `${eraSafe} villager count (${activeEraCount}) exceeds Dwelling capacity (${capacity})`
          );
        }
      }
    }
  }

  const civExtras = state as Partial<CivilizationState>;
  if (civExtras.elderTriggeredEras !== undefined) {
    if (
      !civExtras.elderTriggeredEras ||
      typeof civExtras.elderTriggeredEras !== 'object' ||
      Array.isArray(civExtras.elderTriggeredEras)
    ) {
      errors.push('elderTriggeredEras must be an object when defined');
    } else {
      for (const [key, val] of Object.entries(civExtras.elderTriggeredEras)) {
        if (!isValidEra(key)) {
          errors.push(`elderTriggeredEras contains invalid era key "${key}"`);
        } else if (val !== undefined && typeof val !== 'boolean') {
          errors.push(`elderTriggeredEras.${key} must be a boolean`);
        }
      }
    }
  }
  if (civExtras.inventory !== undefined) {
    if (!Array.isArray(civExtras.inventory)) {
      errors.push('inventory must be an array when defined');
    } else {
      const seenStackDefs = new Set<string>();
      for (let i = 0; i < civExtras.inventory.length; i += 1) {
        const stack = civExtras.inventory[i] as Partial<InventoryItemStack>;
        if (!stack || typeof stack !== 'object') {
          errors.push(`Inventory[${i}] must be a non-null object`);
          continue;
        }
        if (typeof stack.definitionId !== 'string' || stack.definitionId.trim().length === 0) {
          errors.push(`Inventory[${i}] has invalid or empty definitionId`);
          continue;
        }
        if (seenStackDefs.has(stack.definitionId)) {
          errors.push(`Duplicate inventory stack for definitionId "${stack.definitionId}"`);
        } else {
          seenStackDefs.add(stack.definitionId);
        }

        const isPathItem = stack.definitionId === PATH_ITEM_ID;
        const def = isPathItem ? undefined : getBuildingDefinition(stack.definitionId);
        if (!isPathItem && !def) {
          errors.push(`Inventory[${i}] references unknown definitionId "${stack.definitionId}"`);
        }

        if (!isValidEra(stack.purchasedEra)) {
          errors.push(`Inventory "${stack.definitionId}" has invalid purchasedEra`);
        } else if (stack.purchasedEra !== eraSafe) {
          errors.push(
            `Inventory "${stack.definitionId}" purchasedEra "${stack.purchasedEra}" must match active era "${eraSafe}"`
          );
        }

        if (
          typeof stack.startLevel !== 'number' ||
          !Number.isInteger(stack.startLevel) ||
          stack.startLevel < 1 ||
          (isPathItem && stack.startLevel !== 1)
        ) {
          errors.push(`Inventory "${stack.definitionId}" has invalid startLevel`);
        }

        if (!Array.isArray(stack.paidUnitCoins) || stack.paidUnitCoins.length === 0) {
          errors.push(`Inventory "${stack.definitionId}" must contain at least 1 paidUnitCoins entry`);
        } else {
          for (let j = 0; j < stack.paidUnitCoins.length; j += 1) {
            const c = stack.paidUnitCoins[j];
            if (typeof c !== 'number' || !Number.isFinite(c) || c < 0) {
              errors.push(`Inventory "${stack.definitionId}" has invalid paidUnitCoins[${j}]`);
              break;
            }
          }
          if (def) {
            const limit = getBuildingPlacementLimit(def, eraSafe);
            if (limit !== null) {
              const placedCount = s.buildings.filter((b) => b.definitionId === def.id).length;
              if (placedCount + stack.paidUnitCoins.length > limit) {
                errors.push(
                  `Combined count (${placedCount + stack.paidUnitCoins.length}) for "${def.id}" exceeds limit (${limit})`
                );
              }
            }
          }
        }

        if (stack.unitEras !== undefined) {
          if (
            !Array.isArray(stack.unitEras) ||
            (Array.isArray(stack.paidUnitCoins) && stack.unitEras.length !== stack.paidUnitCoins.length)
          ) {
            errors.push(`Inventory "${stack.definitionId}" unitEras must match paidUnitCoins length`);
          } else {
            for (let j = 0; j < stack.unitEras.length; j += 1) {
              if (!isValidEra(stack.unitEras[j])) {
                errors.push(`Inventory "${stack.definitionId}" has invalid unitEras[${j}]`);
                break;
              }
            }
          }
        }

        if (
          typeof stack.lastPurchasedAt !== 'number' ||
          !Number.isFinite(stack.lastPurchasedAt) ||
          stack.lastPurchasedAt < 0
        ) {
          errors.push(`Inventory "${stack.definitionId}" has invalid lastPurchasedAt`);
        }
      }
    }
  }

  if (civExtras.paths !== undefined) {
    if (!Array.isArray(civExtras.paths)) {
      errors.push('paths must be an array when defined');
    } else {
      const seenPathKeys = new Set<string>();
      const validTilesByKey = new Map<string, Partial<PathTileRecord>>();
      for (let i = 0; i < civExtras.paths.length; i += 1) {
        const tile = civExtras.paths[i] as Partial<PathTileRecord>;
        if (
          !tile ||
          typeof tile !== 'object' ||
          typeof tile.x !== 'number' ||
          !Number.isInteger(tile.x) ||
          typeof tile.y !== 'number' ||
          !Number.isInteger(tile.y)
        ) {
          errors.push(`Path[${i}] has invalid coordinates`);
          continue;
        }
        const key = `${tile.x},${tile.y}`;
        if (seenPathKeys.has(key)) {
          errors.push(`Duplicate path coordinate (${key})`);
        } else {
          seenPathKeys.add(key);
          validTilesByKey.set(key, tile);
        }
        if (!base.reconstructedMap.isCellUnlocked(tile.x, tile.y)) {
          errors.push(`Path tile (${key}) is outside unlocked chunks`);
        } else if (base.reconstructedMap.getOccupyingBuilding(tile.x, tile.y)) {
          errors.push(`Path tile (${key}) overlaps a building footprint`);
        }
        if (
          typeof tile.conn !== 'number' ||
          !Number.isInteger(tile.conn) ||
          tile.conn < 0 ||
          tile.conn > 15
        ) {
          errors.push(`Path tile (${key}) has invalid conn bitmask "${String(tile.conn)}"`);
        }
        if (
          tile.blocked !== undefined &&
          (typeof tile.blocked !== 'number' ||
            !Number.isInteger(tile.blocked) ||
            tile.blocked < 0 ||
            tile.blocked > 15)
        ) {
          errors.push(`Path tile (${key}) has invalid blocked bitmask "${String(tile.blocked)}"`);
        }
        if (
          typeof tile.conn === 'number' &&
          Number.isInteger(tile.conn) &&
          typeof tile.blocked === 'number' &&
          Number.isInteger(tile.blocked) &&
          (tile.conn & tile.blocked) !== 0
        ) {
          errors.push(`Path tile (${key}) has overlapping conn and blocked bits`);
        }
        if (tile.era !== undefined && (!isValidEra(tile.era) || !isPathEraUnlocked(tile.era))) {
          errors.push(`Path tile (${key}) has invalid era "${String(tile.era)}"`);
        }
        if (
          tile.placedAt !== undefined &&
          (typeof tile.placedAt !== 'number' || !Number.isFinite(tile.placedAt) || tile.placedAt < 0)
        ) {
          errors.push(`Path tile (${key}) has invalid placedAt`);
        }
        if (
          tile.paidCoins !== undefined &&
          (typeof tile.paidCoins !== 'number' || !Number.isFinite(tile.paidCoins) || tile.paidCoins < 0)
        ) {
          errors.push(`Path tile (${key}) has invalid paidCoins`);
        }
      }

      for (const [key, tile] of validTilesByKey.entries()) {
        if (typeof tile.conn !== 'number' || !Number.isInteger(tile.conn)) continue;
        const tileBlocked =
          typeof tile.blocked === 'number' && Number.isInteger(tile.blocked) ? tile.blocked : 0;
        const coord = { x: tile.x!, y: tile.y! };
        for (const dirSpec of PATH_CARDINAL_DIRS) {
          const nbKey = toPathCoordKey(stepCoordInDir(coord, dirSpec.bit));
          const nb = validTilesByKey.get(nbKey);
          const hasConn = (tile.conn & dirSpec.bit) !== 0;
          const hasBlocked = (tileBlocked & dirSpec.bit) !== 0;
          if (!nb) {
            if (hasConn) {
              errors.push(`Path tile (${key}) conn bit ${dirSpec.bit} points to missing neighbor (${nbKey})`);
            }
            if (hasBlocked) {
              errors.push(`Path tile (${key}) blocked bit ${dirSpec.bit} points to missing neighbor (${nbKey})`);
            }
            continue;
          }
          if (typeof nb.conn === 'number' && Number.isInteger(nb.conn)) {
            const nbHasConn = (nb.conn & dirSpec.opp) !== 0;
            if (hasConn !== nbHasConn) {
              errors.push(`Asymmetric path conn between (${key}) and (${nbKey})`);
            }
          }
          const nbBlocked =
            typeof nb.blocked === 'number' && Number.isInteger(nb.blocked) ? nb.blocked : 0;
          const nbHasBlocked = (nbBlocked & dirSpec.opp) !== 0;
          if (hasBlocked !== nbHasBlocked) {
            errors.push(`Asymmetric path blocked between (${key}) and (${nbKey})`);
          }
        }
      }
    }
  }

  if (civExtras.processedClientTxIds !== undefined) {
    if (
      !Array.isArray(civExtras.processedClientTxIds) ||
      civExtras.processedClientTxIds.some((id) => typeof id !== 'string' || id.trim().length === 0)
    ) {
      errors.push('processedClientTxIds must be an array of non-empty strings when defined');
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Defensively normalizes legacy `'EARLY_MODERN'` Era 8 keys to `'ELECTRIC'` across state fields.
 */
export function normalizeLegacyCivilizationEraFields(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return raw;
  }
  const obj = raw as Record<string, unknown>;
  let mutated = false;
  const next: Record<string, unknown> = { ...obj };

  const normalizedTopEra = normalizeLegacyEra(obj.era);
  if (normalizedTopEra !== obj.era) {
    next.era = normalizedTopEra;
    mutated = true;
  }

  if (Array.isArray(obj.villagers)) {
    let villagersMutated = false;
    const mappedVillagers = obj.villagers.map((v) => {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const vr = v as Record<string, unknown>;
        const normV = normalizeLegacyEra(vr.era);
        if (normV !== vr.era) {
          villagersMutated = true;
          return { ...vr, era: normV };
        }
      }
      return v;
    });
    if (villagersMutated) {
      next.villagers = mappedVillagers;
      mutated = true;
    }
  }

  if (obj.recruitedHistory && typeof obj.recruitedHistory === 'object' && !Array.isArray(obj.recruitedHistory)) {
    const rh = obj.recruitedHistory as Record<string, unknown>;
    if (Object.prototype.hasOwnProperty.call(rh, 'EARLY_MODERN')) {
      const { EARLY_MODERN, ...rest } = rh;
      const existingElectric = typeof rest.ELECTRIC === 'number' ? rest.ELECTRIC : 0;
      const legacyVal = typeof EARLY_MODERN === 'number' ? EARLY_MODERN : 0;
      next.recruitedHistory = { ...rest, ELECTRIC: Math.max(existingElectric, legacyVal) };
      mutated = true;
    }
  }

  if (
    obj.eraAdvancedAtMinutes &&
    typeof obj.eraAdvancedAtMinutes === 'object' &&
    !Array.isArray(obj.eraAdvancedAtMinutes)
  ) {
    const ea = obj.eraAdvancedAtMinutes as Record<string, unknown>;
    if (Object.prototype.hasOwnProperty.call(ea, 'EARLY_MODERN')) {
      const { EARLY_MODERN, ...rest } = ea;
      next.eraAdvancedAtMinutes = {
        ...rest,
        ...(rest.ELECTRIC !== undefined ? {} : { ELECTRIC: EARLY_MODERN }),
      };
      mutated = true;
    }
  }

  if (Array.isArray(obj.inventory)) {
    let invMutated = false;
    const mappedInv = obj.inventory.map((stack) => {
      if (stack && typeof stack === 'object' && !Array.isArray(stack)) {
        const sr = stack as Record<string, unknown>;
        const normPurchased = normalizeLegacyEra(sr.purchasedEra);
        let unitErasMutated = false;
        const mappedUnitEras = Array.isArray(sr.unitEras)
          ? sr.unitEras.map((ue) => {
              const normUe = normalizeLegacyEra(ue);
              if (normUe !== ue) unitErasMutated = true;
              return normUe;
            })
          : sr.unitEras;
        if (normPurchased !== sr.purchasedEra || unitErasMutated) {
          invMutated = true;
          return {
            ...sr,
            purchasedEra: normPurchased,
            ...(unitErasMutated ? { unitEras: mappedUnitEras } : {}),
          };
        }
      }
      return stack;
    });
    if (invMutated) {
      next.inventory = mappedInv;
      mutated = true;
    }
  }

  if (Array.isArray(obj.paths)) {
    let pathsMutated = false;
    const mappedPaths = obj.paths.map((p) => {
      if (p && typeof p === 'object' && !Array.isArray(p)) {
        const pr = p as Record<string, unknown>;
        if (pr.era !== undefined) {
          const normPathEra = normalizeLegacyEra(pr.era);
          if (normPathEra !== pr.era) {
            pathsMutated = true;
            return { ...pr, era: normPathEra };
          }
        }
      }
      return p;
    });
    if (pathsMutated) {
      next.paths = mappedPaths;
      mutated = true;
    }
  }

  return mutated ? next : raw;
}

/**
 * Non-destructively heals legacy or corrupted `paths[]` bitmasks without discarding valid settlement data.
 */
function healRailPathsForSanitize(rawCandidate: Record<string, unknown>): Record<string, unknown> | null {
  if (!Array.isArray(rawCandidate.paths) || !rawCandidate.grid || typeof rawCandidate.grid !== 'object') {
    return null;
  }
  let gridMap: GridMap;
  try {
    gridMap = GridMap.fromSnapshot(rawCandidate.grid as GridMapSnapshot);
  } catch {
    return null;
  }

  const isCellValid = (coord: { x: number; y: number }) =>
    gridMap.isCellUnlocked(coord.x, coord.y) && !gridMap.getOccupyingBuilding(coord.x, coord.y);

  const candidateTiles: Array<Record<string, unknown> & { x: number; y: number }> = [];
  const validKeys = new Set<string>();
  for (const rawTile of rawCandidate.paths) {
    if (!rawTile || typeof rawTile !== 'object' || Array.isArray(rawTile)) continue;
    const t = rawTile as Record<string, unknown>;
    if (typeof t.x !== 'number' || !Number.isInteger(t.x) || typeof t.y !== 'number' || !Number.isInteger(t.y)) {
      continue;
    }
    const coord = { x: t.x, y: t.y };
    if (!isCellValid(coord)) continue;
    const key = toPathCoordKey(coord);
    if (validKeys.has(key)) continue;
    validKeys.add(key);
    candidateTiles.push({ ...t, x: t.x, y: t.y });
  }

  const withConn: PathTileRecord[] = candidateTiles.map((t) => {
    const conn =
      typeof t.conn === 'number' && Number.isFinite(t.conn)
        ? Math.trunc(t.conn) & 0b1111
        : computeLegacyAdjacentConnMask({ x: t.x, y: t.y }, validKeys);
    const rawBlocked =
      typeof t.blocked === 'number' && Number.isFinite(t.blocked) ? Math.trunc(t.blocked) & 0b1111 : 0;
    const out: Record<string, unknown> = { ...t, conn };
    if (rawBlocked !== 0) {
      out.blocked = rawBlocked;
    } else {
      delete out.blocked;
    }
    return out as unknown as PathTileRecord;
  });

  const healedPaths = sanitizeRailTopology(withConn, isCellValid);
  return {
    ...rawCandidate,
    paths: healedPaths,
  };
}

/**
 * Defensive sanitizer for CivilizationState loaded from storage.
 * Heals legacy pre-v8 or corrupted path bitmasks non-destructively so valid saves are never reset.
 */
export function sanitizeCivilizationState(raw: unknown): CivilizationState | null {
  if (!raw) return null;
  const normalized = normalizeLegacyCivilizationEraFields(raw);
  const validation = validateCivilizationState(normalized);
  if (validation.isValid) {
    return normalized as CivilizationState;
  }

  if (normalized && typeof normalized === 'object' && !Array.isArray(normalized)) {
    const healed = healRailPathsForSanitize(normalized as Record<string, unknown>);
    if (healed && validateCivilizationState(healed).isValid) {
      return healed as unknown as CivilizationState;
    }
  }

  return null;
}

/**
 * Legacy pre-v10 validator/sanitizer reserved for `v8` & `v9` storage migrations.
 * Accepts legacy split arrays (`villagers`, `bronzeVillagers`, `ironVillagers`) and `{ stone, bronze, iron }` history.
 */
export function validatePreV10CivilizationState(state: unknown): CivilizationStateValidationResult {
  const base = validateBaseStructureAndJobs(state);
  const errors = [...base.errors];
  const s = base.s;
  if (!s || !base.reconstructedMap || !Array.isArray(s.buildings)) {
    return { isValid: false, errors };
  }

  if (s.recruitedHistory !== undefined) {
    if (!s.recruitedHistory || typeof s.recruitedHistory !== 'object') {
      errors.push('recruitedHistory must be an object when defined');
    } else {
      for (const key of ['stone', 'bronze', 'iron'] as const) {
        const val = s.recruitedHistory[key];
        if (val !== undefined && (typeof val !== 'number' || !Number.isInteger(val) || val < 0)) {
          errors.push(`recruitedHistory.${key} must be a non-negative integer`);
        }
      }
    }
  }

  const seenAllVillagerIds = new Set<string>([FOUNDER_VILLAGER_ID]);
  const eraSafe: CivilizationEra = isValidEra(s.era) ? s.era : 'STONE_AGE';

  if (s.villagers !== undefined) {
    if (!Array.isArray(s.villagers)) {
      errors.push('Villagers must be an array when defined');
    } else {
      for (let i = 0; i < s.villagers.length; i++) {
        const v = s.villagers[i] as Partial<PreV10LegacyVillager>;
        if (!v || typeof v !== 'object') {
          errors.push(`Villager[${i}] must be a non-null object`);
          continue;
        }
        if (typeof v.id !== 'string' || v.id.trim().length === 0) {
          errors.push(`Villager[${i}] has invalid or empty id`);
        } else if (seenAllVillagerIds.has(v.id)) {
          errors.push(`Duplicate villager id detected: "${v.id}"`);
        } else {
          seenAllVillagerIds.add(v.id);
        }
        if (!isAnyVillagerRole(v.role)) {
          errors.push(`Villager "${String(v.id)}" has invalid role "${String(v.role)}"`);
        }
        if (
          typeof v.recruitedAt !== 'number' ||
          !Number.isFinite(v.recruitedAt) ||
          v.recruitedAt < 0
        ) {
          errors.push(`Villager "${String(v.id)}" has invalid recruitedAt`);
        }
        validateLifecycleTimestamps(errors, `Villager "${String(v.id)}"`, v);
      }

      if (eraSafe === 'STONE_AGE') {
        const stoneCount = s.villagers.filter((v) => !v?.era || v.era === 'STONE_AGE').length;
        const cave = findDwellingForEra(s.buildings, 'STONE_AGE', base.safeJobs);
        const cap = getVillagerCapacityForEra(cave, 'STONE_AGE');
        if (stoneCount > 0 && !cave) {
          errors.push('Villagers cannot exist without an active Meditation Cave on the map');
        } else if (stoneCount > cap) {
          errors.push(`Villager count (${stoneCount}) exceeds Cave capacity (${cap})`);
        }
      }
    }
  }

  if (s.bronzeVillagers !== undefined) {
    if (!Array.isArray(s.bronzeVillagers)) {
      errors.push('Bronze villagers must be an array when defined');
    } else {
      const counts: Record<string, number> = { smith: 0, merchant: 0, mason: 0 };
      for (let i = 0; i < s.bronzeVillagers.length; i++) {
        const bv = s.bronzeVillagers[i] as Partial<PreV10LegacyVillager>;
        if (!bv || typeof bv !== 'object') {
          errors.push(`BronzeVillager[${i}] must be a non-null object`);
          continue;
        }
        if (typeof bv.id !== 'string' || bv.id.trim().length === 0) {
          errors.push(`BronzeVillager[${i}] has invalid or empty id`);
        } else if (seenAllVillagerIds.has(bv.id)) {
          errors.push(`Duplicate villager id detected: "${bv.id}"`);
        } else {
          seenAllVillagerIds.add(bv.id);
        }
        if (!isBronzeVillagerRole(bv.role)) {
          errors.push(`BronzeVillager "${String(bv.id)}" has invalid role "${String(bv.role)}"`);
        } else {
          counts[bv.role] = (counts[bv.role] ?? 0) + 1;
        }
        if (
          typeof bv.recruitedAt !== 'number' ||
          !Number.isFinite(bv.recruitedAt) ||
          bv.recruitedAt < 0
        ) {
          errors.push(`BronzeVillager "${String(bv.id)}" has invalid recruitedAt`);
        }
        validateLifecycleTimestamps(errors, `BronzeVillager "${String(bv.id)}"`, bv);
      }
      for (const [roleKey, c] of Object.entries(counts)) {
        if (c > BRONZE_VILLAGER_MAX_PER_ROLE) {
          errors.push(`Bronze villager role "${roleKey}" exceeds cap`);
        }
      }
      if (!isEraUnlocked(eraSafe, 'IRON_AGE')) {
        const longhouse = findDwellingForEra(s.buildings, 'BRONZE_AGE', base.safeJobs);
        const cap = getVillagerCapacityForEra(longhouse, 'BRONZE_AGE');
        if (s.bronzeVillagers.length > 0 && !longhouse) {
          errors.push('Bronze villagers cannot exist without an active Bronze Longhouse on the map');
        } else if (s.bronzeVillagers.length > cap) {
          errors.push(`Bronze villager count (${s.bronzeVillagers.length}) exceeds Longhouse capacity (${cap})`);
        }
      }
    }
  }

  if (s.ironVillagers !== undefined) {
    if (!Array.isArray(s.ironVillagers)) {
      errors.push('Iron villagers must be an array when defined');
    } else {
      const counts: Record<string, number> = { metallurgist: 0, broker: 0, architect: 0 };
      for (let i = 0; i < s.ironVillagers.length; i++) {
        const iv = s.ironVillagers[i] as Partial<PreV10LegacyVillager>;
        if (!iv || typeof iv !== 'object') {
          errors.push(`IronVillager[${i}] must be a non-null object`);
          continue;
        }
        if (typeof iv.id !== 'string' || iv.id.trim().length === 0) {
          errors.push(`IronVillager[${i}] has invalid or empty id`);
        } else if (seenAllVillagerIds.has(iv.id)) {
          errors.push(`Duplicate villager id detected: "${iv.id}"`);
        } else {
          seenAllVillagerIds.add(iv.id);
        }
        if (!isIronVillagerRole(iv.role)) {
          errors.push(`IronVillager "${String(iv.id)}" has invalid role "${String(iv.role)}"`);
        } else {
          counts[iv.role] = (counts[iv.role] ?? 0) + 1;
        }
        if (
          typeof iv.recruitedAt !== 'number' ||
          !Number.isFinite(iv.recruitedAt) ||
          iv.recruitedAt < 0
        ) {
          errors.push(`IronVillager "${String(iv.id)}" has invalid recruitedAt`);
        }
        validateLifecycleTimestamps(errors, `IronVillager "${String(iv.id)}"`, iv);
      }
      for (const [roleKey, c] of Object.entries(counts)) {
        if (c > IRON_VILLAGER_MAX_PER_ROLE) {
          errors.push(`Iron villager role "${roleKey}" exceeds cap`);
        }
      }
      const ironHall = findDwellingForEra(s.buildings, 'IRON_AGE', base.safeJobs);
      const cap = getVillagerCapacityForEra(ironHall, 'IRON_AGE');
      if (s.ironVillagers.length > 0 && !ironHall) {
        errors.push('Iron villagers cannot exist without an active Iron Hall on the map');
      } else if (s.ironVillagers.length > cap) {
        errors.push(`Iron villager count (${s.ironVillagers.length}) exceeds Iron Hall capacity (${cap})`);
      }
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

export function sanitizePreV10CivilizationState(raw: unknown): PreV10CivilizationState | null {
  if (!raw) return null;
  const validation = validatePreV10CivilizationState(raw);
  if (!validation.isValid) {
    return null;
  }
  return raw as PreV10CivilizationState;
}
