/**
 * Pure Villager Domain Engine for Focus Quest Civilization.
 * Milestone ERA-3a: Unified `line_dwelling` Housing Tiers (O3-A):
 * - Lv.1..5: Stone villager pool (0..10 slots, +2/lv)
 * - Lv.6..10: Bronze villager pool (0..10 slots, +2/lv)
 * - Lv.11..15: Iron villager pool (0..10 slots, +2/lv)
 * - Total capacity: 10 Stone + 10 Bronze + 10 Iron + 1 free Founder = 31 max villagers.
 */

import {
  BRONZE_LONGHOUSE_SLOTS_PER_LEVEL,
  BRONZE_VILLAGER_BASE_RECRUIT_COST,
  BRONZE_VILLAGER_MAX_PER_ROLE,
  BRONZE_VILLAGER_RECRUIT_COST_RATIO,
  IRON_HALL_SLOTS_PER_LEVEL,
  IRON_VILLAGER_BASE_RECRUIT_COST,
  IRON_VILLAGER_MAX_PER_ROLE,
  IRON_VILLAGER_RECRUIT_COST_RATIO,
  STAGGERED_GRACE_BASE_MINUTES,
  STAGGERED_GRACE_READVANCE_CAP_MINUTES,
  STAGGERED_GRACE_STEP_MINUTES,
  VILLAGER_BASE_RECRUIT_COST,
  VILLAGER_RECRUIT_COST_RATIO,
  VILLAGER_CAPACITY_PER_CAVE_LEVEL,
} from './constants.ts';
import {
  AnyVillagerRole,
  BronzeVillagerRole,
  IronVillagerRole,
  VillagerRole,
  isBronzeVillagerRole,
  isIronVillagerRole,
  isVillagerRole,
} from '../../ui/components/civilization/spriteRegistry.ts';
import { BuildingInstance, CivilizationEra, isEraUnlocked } from './buildingTypes.ts';
import { GridCoordinate } from './types.ts';
import { GridMap } from './gridMap.ts';
import {
  ConstructionJob,
  isBuildingUnderConstruction,
} from './jobs.ts';

export const VILLAGE_DWELLING_DEFINITION_ID = 'line_dwelling';
export const VILLAGE_CAVE_DEFINITION_ID = VILLAGE_DWELLING_DEFINITION_ID;
export const BRONZE_LONGHOUSE_DEFINITION_ID = VILLAGE_DWELLING_DEFINITION_ID;
export const IRON_HALL_DEFINITION_ID = VILLAGE_DWELLING_DEFINITION_ID;
export const FOUNDER_VILLAGER_ID = 'founder_villager';

export const LEGACY_STONE_CAVE_ID = 'stone_age_study_cave';
export const LEGACY_BRONZE_LONGHOUSE_ID = 'bronze_longhouse';
export const LEGACY_IRON_HALL_ID = 'iron_hall';

export interface VillagerLifecycleTimestamps {
  readonly recruitedAtFocusMinutes?: number;
  readonly graceStartedAtFocusMinutes?: number | null;
  readonly retiresAtFocusMinutes?: number | null;
}

export interface RecruitedHistory {
  readonly stone: number;
  readonly bronze: number;
  readonly iron: number;
}

export interface RetiredVillagerRecord {
  readonly id: string;
  readonly role: AnyVillagerRole;
  readonly era: CivilizationEra;
  readonly isFounder?: boolean;
  readonly retiredAtFocusMinutes: number;
}

export interface Villager extends VillagerLifecycleTimestamps {
  readonly id: string;
  readonly role: VillagerRole;
  readonly recruitedAt: number;
}

export interface BronzeVillager extends VillagerLifecycleTimestamps {
  readonly id: string;
  readonly role: BronzeVillagerRole;
  readonly recruitedAt: number;
}

export interface IronVillager extends VillagerLifecycleTimestamps {
  readonly id: string;
  readonly role: IronVillagerRole;
  readonly recruitedAt: number;
}

export type AnyVillager = Villager | BronzeVillager | IronVillager;

/**
 * Pure helper returning Stone Age + Bronze Age + Iron Age villagers including the active Founder Villager (if selected and not retired),
 * used for rendering on MapGridView and FocusSceneArea.
 */
export function getEffectiveVillagersForDisplay(
  villagers: readonly Villager[] | null | undefined,
  founderRole?: VillagerRole | null,
  bronzeVillagers?: readonly BronzeVillager[] | null,
  ironVillagers?: readonly IronVillager[] | null,
  founderRetired?: boolean | null,
  founderLifecycle?: VillagerLifecycleTimestamps | null
): readonly AnyVillager[] {
  const stoneBase: readonly Villager[] = Array.isArray(villagers) ? villagers : [];
  const bronzeBase: readonly BronzeVillager[] = Array.isArray(bronzeVillagers)
    ? bronzeVillagers
    : [];
  const ironBase: readonly IronVillager[] = Array.isArray(ironVillagers)
    ? ironVillagers
    : [];
  const withFounder: readonly AnyVillager[] =
    !founderRetired &&
    founderRole &&
    isVillagerRole(founderRole) &&
    !stoneBase.some((v) => v.id === FOUNDER_VILLAGER_ID)
      ? [
          {
            id: FOUNDER_VILLAGER_ID,
            role: founderRole,
            recruitedAt: 0,
            ...(founderLifecycle ? founderLifecycle : {}),
          },
          ...stoneBase,
        ]
      : stoneBase;
  if (bronzeBase.length === 0 && ironBase.length === 0) {
    return withFounder;
  }
  return [...withFounder, ...bronzeBase, ...ironBase];
}

export type RecruitFailureReason =
  | 'CIV_INVALID_VILLAGER_ROLE'
  | 'CIV_STONE_VILLAGER_ERA_LOCKED'
  | 'CIV_NO_VILLAGE_CAVE'
  | 'CIV_VILLAGER_CAPACITY_REACHED'
  | 'CIV_VILLAGER_INSUFFICIENT_COINS';

export interface RecruitEvaluationResult {
  readonly canRecruit: boolean;
  readonly reason?: RecruitFailureReason;
  readonly baseCost?: number;
  readonly discountRate?: number;
  readonly cost: number;
  readonly capacity: number;
  readonly currentCount: number;
  readonly shortfallCoins?: number;
}

export interface VillagerIdleSpot {
  readonly villagerId: string;
  readonly role: AnyVillagerRole;
  readonly coordinate: GridCoordinate;
}

export type BronzeRecruitFailureReason =
  | 'CIV_INVALID_VILLAGER_ROLE'
  | 'CIV_BRONZE_VILLAGER_ERA_LOCKED'
  | 'CIV_NO_BRONZE_LONGHOUSE'
  | 'CIV_BRONZE_VILLAGER_CAPACITY_REACHED'
  | 'CIV_BRONZE_VILLAGER_ROLE_CAP_REACHED'
  | 'CIV_VILLAGER_INSUFFICIENT_COINS';

export interface BronzeRecruitEvaluationResult {
  readonly canRecruit: boolean;
  readonly reason?: BronzeRecruitFailureReason;
  readonly baseCost?: number;
  readonly discountRate?: number;
  readonly cost: number;
  readonly capacity: number;
  readonly currentCount: number;
  readonly roleCount?: number;
  readonly roleCap?: number;
  readonly era?: CivilizationEra;
  readonly shortfallCoins?: number;
}

export interface EvaluateBronzeRecruitmentInput {
  readonly longhouseBuilding?: BuildingInstance;
  readonly bronzeVillagers?: readonly BronzeVillager[];
  readonly playerCoins: number;
  readonly role: unknown;
  readonly era?: CivilizationEra;
  readonly recruitDiscountRate?: number;
  readonly lifetimeRecruitedCount?: number;
}

export type IronRecruitFailureReason =
  | 'CIV_INVALID_VILLAGER_ROLE'
  | 'CIV_IRON_VILLAGER_ERA_LOCKED'
  | 'CIV_NO_IRON_HALL'
  | 'CIV_IRON_VILLAGER_CAPACITY_REACHED'
  | 'CIV_IRON_VILLAGER_ROLE_CAP_REACHED'
  | 'CIV_VILLAGER_INSUFFICIENT_COINS';

export interface IronRecruitEvaluationResult {
  readonly canRecruit: boolean;
  readonly reason?: IronRecruitFailureReason;
  readonly baseCost?: number;
  readonly discountRate?: number;
  readonly cost: number;
  readonly capacity: number;
  readonly currentCount: number;
  readonly roleCount?: number;
  readonly roleCap?: number;
  readonly era?: CivilizationEra;
  readonly shortfallCoins?: number;
}

export interface EvaluateIronRecruitmentInput {
  readonly ironHallBuilding?: BuildingInstance;
  readonly ironVillagers?: readonly IronVillager[];
  readonly playerCoins: number;
  readonly role: unknown;
  readonly era?: CivilizationEra;
  readonly recruitDiscountRate?: number;
  readonly lifetimeRecruitedCount?: number;
}

export interface EvaluateRecruitmentInput {
  readonly caveBuilding?: BuildingInstance;
  readonly villagers?: readonly Villager[];
  readonly founderRole?: VillagerRole | null;
  readonly founderRetired?: boolean;
  readonly playerCoins: number;
  readonly role: unknown;
  readonly era?: CivilizationEra;
  readonly recruitDiscountRate?: number;
  readonly lifetimeRecruitedCount?: number;
}

function applyLocalRecruitDiscount(baseCost: number, discountRate?: number): number {
  const safeRate =
    typeof discountRate === 'number' && Number.isFinite(discountRate)
      ? Math.min(1, Math.max(0, discountRate))
      : 0;
  if (safeRate <= 0) {
    return baseCost;
  }
  return Math.max(1, Math.round(baseCost * (1 - safeRate)));
}

/**
 * Finds the completed unified dwelling (`line_dwelling`, or legacy `stone_age_study_cave`) on the map.
 */
export function findVillageDwelling(
  buildings: readonly BuildingInstance[],
  jobs?: readonly ConstructionJob[] | null
): BuildingInstance | undefined {
  for (const building of buildings) {
    if (
      (building.definitionId === VILLAGE_DWELLING_DEFINITION_ID ||
        building.definitionId === LEGACY_STONE_CAVE_ID) &&
      !isBuildingUnderConstruction(building.id, jobs)
    ) {
      return building;
    }
  }
  return undefined;
}

/**
 * Finds the active settlement Dwelling instance for Stone villager slots
 * (unified `line_dwelling`, or legacy `stone_age_study_cave`).
 */
export function findVillageCave(
  buildings: readonly BuildingInstance[],
  jobs?: readonly ConstructionJob[] | null
): BuildingInstance | undefined {
  return findVillageDwelling(buildings, jobs);
}

/**
 * Calculates Stone villager capacity granted by Dwelling level (Lv.1..5 -> 2..10 slots).
 * Higher levels (6..15) preserve 10 Stone slots. Returns 0 if absent or invalid.
 */
export function getVillagerCapacity(
  caveBuilding: Pick<BuildingInstance, 'level'> | null | undefined
): number {
  if (
    !caveBuilding ||
    typeof caveBuilding.level !== 'number' ||
    !Number.isInteger(caveBuilding.level) ||
    caveBuilding.level < 1
  ) {
    return 0;
  }
  const stoneLevels = Math.min(caveBuilding.level, 5);
  return stoneLevels * VILLAGER_CAPACITY_PER_CAVE_LEVEL;
}

/**
 * Calculates the Focus Coins cost to recruit the next Stone villager given the current count:
 * Cost = Math.round(25 * 1.35^currentVillagerCount)
 */
export function getVillagerRecruitCost(currentVillagerCount: number): number {
  const count =
    typeof currentVillagerCount === 'number' &&
    Number.isFinite(currentVillagerCount) &&
    currentVillagerCount >= 0
      ? Math.floor(currentVillagerCount)
      : 0;
  const rawCost = VILLAGER_BASE_RECRUIT_COST * Math.pow(VILLAGER_RECRUIT_COST_RATIO, count);
  return Math.round(rawCost);
}

/**
 * Pure evaluator checking role validity, Dwelling existence, Stone capacity, and player Coins.
 * Founder villager consumes 0 Dwelling slots, but counts toward recruitment cost curve.
 */
export function evaluateRecruitment(input: EvaluateRecruitmentInput): RecruitEvaluationResult {
  const {
    caveBuilding,
    villagers = [],
    founderRole,
    playerCoins,
    role,
    era,
    recruitDiscountRate = 0,
    lifetimeRecruitedCount,
  } = input;
  const currentCount = Array.isArray(villagers) ? villagers.length : 0;
  const paidForCost = Math.max(
    currentCount,
    typeof lifetimeRecruitedCount === 'number' &&
      Number.isFinite(lifetimeRecruitedCount) &&
      lifetimeRecruitedCount >= 0
      ? Math.floor(lifetimeRecruitedCount)
      : currentCount
  );
  const totalForCost = paidForCost + (founderRole && isVillagerRole(founderRole) ? 1 : 0);
  const capacity = getVillagerCapacity(caveBuilding);
  const baseCost = getVillagerRecruitCost(totalForCost);
  const safeDiscount =
    typeof recruitDiscountRate === 'number' && Number.isFinite(recruitDiscountRate)
      ? Math.min(1, Math.max(0, recruitDiscountRate))
      : 0;
  const cost = applyLocalRecruitDiscount(baseCost, safeDiscount);

  if (!isVillagerRole(role)) {
    return {
      canRecruit: false,
      reason: 'CIV_INVALID_VILLAGER_ROLE',
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity,
      currentCount,
    };
  }

  if (era !== undefined && era !== 'STONE_AGE') {
    return {
      canRecruit: false,
      reason: 'CIV_STONE_VILLAGER_ERA_LOCKED',
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity: caveBuilding ? capacity : 0,
      currentCount,
    };
  }

  if (!caveBuilding) {
    return {
      canRecruit: false,
      reason: 'CIV_NO_VILLAGE_CAVE',
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity: 0,
      currentCount,
    };
  }

  if (currentCount >= capacity) {
    return {
      canRecruit: false,
      reason: 'CIV_VILLAGER_CAPACITY_REACHED',
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity,
      currentCount,
    };
  }

  if (typeof playerCoins !== 'number' || !Number.isFinite(playerCoins) || playerCoins < cost) {
    const safeBalance =
      typeof playerCoins === 'number' && Number.isFinite(playerCoins) ? playerCoins : 0;
    return {
      canRecruit: false,
      reason: 'CIV_VILLAGER_INSUFFICIENT_COINS',
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity,
      currentCount,
      shortfallCoins: Math.max(0, cost - safeBalance),
    };
  }

  return {
    canRecruit: true,
    baseCost,
    discountRate: safeDiscount,
    cost,
    capacity,
    currentCount,
  };
}

/**
 * Pure applier: returns an immutable new villager list with `newVillager` appended.
 */
export function applyRecruitment(
  villagers: readonly Villager[],
  newVillager: Villager
): readonly Villager[] {
  return [...villagers, newVillager];
}

/**
 * Finds the active Bronze-tier Dwelling (`line_dwelling` at level >= 6, or legacy `bronze_longhouse`).
 */
export function findBronzeLonghouse(
  buildings: readonly BuildingInstance[],
  jobs?: readonly ConstructionJob[] | null
): BuildingInstance | undefined {
  for (const building of buildings) {
    if (isBuildingUnderConstruction(building.id, jobs)) {
      continue;
    }
    if (building.definitionId === VILLAGE_DWELLING_DEFINITION_ID && building.level >= 6) {
      return building;
    }
    if (building.definitionId === LEGACY_BRONZE_LONGHOUSE_ID) {
      return building;
    }
  }
  return undefined;
}

/**
 * Calculates Bronze villager capacity granted by unified Dwelling (`Lv.6..10` -> `+2..10` slots)
 * or legacy `bronze_longhouse` (`Lv.1..5` -> `+2..10` slots).
 */
export function getBronzeVillagerCapacity(
  longhouseBuilding: (Pick<BuildingInstance, 'level'> & { readonly definitionId?: string }) | null | undefined
): number {
  if (
    !longhouseBuilding ||
    typeof longhouseBuilding.level !== 'number' ||
    !Number.isInteger(longhouseBuilding.level) ||
    longhouseBuilding.level < 1
  ) {
    return 0;
  }
  if (longhouseBuilding.definitionId === LEGACY_BRONZE_LONGHOUSE_ID) {
    return Math.min(longhouseBuilding.level, 5) * BRONZE_LONGHOUSE_SLOTS_PER_LEVEL;
  }
  const bronzeLevels = Math.max(0, Math.min(longhouseBuilding.level - 5, 5));
  return bronzeLevels * BRONZE_LONGHOUSE_SLOTS_PER_LEVEL;
}

/**
 * Calculates the Focus Coins cost to recruit the next Bronze Age villager given `currentBronzeCount`.
 */
export function getBronzeVillagerRecruitCost(currentBronzeCount: number): number {
  const count =
    typeof currentBronzeCount === 'number' &&
    Number.isFinite(currentBronzeCount) &&
    currentBronzeCount >= 0
      ? Math.floor(currentBronzeCount)
      : 0;
  const rawCost =
    BRONZE_VILLAGER_BASE_RECRUIT_COST * Math.pow(BRONZE_VILLAGER_RECRUIT_COST_RATIO, count);
  return Math.round(rawCost);
}

/**
 * Pure evaluator checking Bronze role validity, completed Lv.6+ Dwelling existence, capacity, and player Coins.
 */
export function evaluateBronzeRecruitment(
  input: EvaluateBronzeRecruitmentInput
): BronzeRecruitEvaluationResult {
  const {
    longhouseBuilding,
    bronzeVillagers = [],
    playerCoins,
    role,
    era,
    recruitDiscountRate = 0,
    lifetimeRecruitedCount,
  } = input;
  const currentCount = Array.isArray(bronzeVillagers) ? bronzeVillagers.length : 0;
  const paidForCost = Math.max(
    currentCount,
    typeof lifetimeRecruitedCount === 'number' &&
      Number.isFinite(lifetimeRecruitedCount) &&
      lifetimeRecruitedCount >= 0
      ? Math.floor(lifetimeRecruitedCount)
      : currentCount
  );
  const capacity = getBronzeVillagerCapacity(longhouseBuilding);
  const baseCost = getBronzeVillagerRecruitCost(paidForCost);
  const safeDiscount =
    typeof recruitDiscountRate === 'number' && Number.isFinite(recruitDiscountRate)
      ? Math.min(1, Math.max(0, recruitDiscountRate))
      : 0;
  const cost = applyLocalRecruitDiscount(baseCost, safeDiscount);

  if (!isBronzeVillagerRole(role)) {
    return {
      canRecruit: false,
      reason: 'CIV_INVALID_VILLAGER_ROLE',
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity,
      currentCount,
    };
  }

  const roleCount = Array.isArray(bronzeVillagers)
    ? bronzeVillagers.filter((v) => v && v.role === role).length
    : 0;

  if (era !== undefined && era !== 'BRONZE_AGE') {
    return {
      canRecruit: false,
      reason: 'CIV_BRONZE_VILLAGER_ERA_LOCKED',
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity: longhouseBuilding ? capacity : 0,
      currentCount,
      roleCount,
      roleCap: BRONZE_VILLAGER_MAX_PER_ROLE,
      era,
    };
  }

  if (!longhouseBuilding || capacity <= 0) {
    return {
      canRecruit: false,
      reason: 'CIV_NO_BRONZE_LONGHOUSE',
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity: 0,
      currentCount,
      roleCount,
      roleCap: BRONZE_VILLAGER_MAX_PER_ROLE,
    };
  }

  if (currentCount >= capacity) {
    return {
      canRecruit: false,
      reason: 'CIV_BRONZE_VILLAGER_CAPACITY_REACHED',
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity,
      currentCount,
      roleCount,
      roleCap: BRONZE_VILLAGER_MAX_PER_ROLE,
    };
  }

  if (roleCount >= BRONZE_VILLAGER_MAX_PER_ROLE) {
    return {
      canRecruit: false,
      reason: 'CIV_BRONZE_VILLAGER_ROLE_CAP_REACHED',
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity,
      currentCount,
      roleCount,
      roleCap: BRONZE_VILLAGER_MAX_PER_ROLE,
    };
  }

  if (typeof playerCoins !== 'number' || !Number.isFinite(playerCoins) || playerCoins < cost) {
    const safeBalance =
      typeof playerCoins === 'number' && Number.isFinite(playerCoins) ? playerCoins : 0;
    return {
      canRecruit: false,
      reason: 'CIV_VILLAGER_INSUFFICIENT_COINS',
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity,
      currentCount,
      roleCount,
      roleCap: BRONZE_VILLAGER_MAX_PER_ROLE,
      shortfallCoins: Math.max(0, cost - safeBalance),
    };
  }

  return {
    canRecruit: true,
    baseCost,
    discountRate: safeDiscount,
    cost,
    capacity,
    currentCount,
    roleCount,
    roleCap: BRONZE_VILLAGER_MAX_PER_ROLE,
  };
}

/**
 * Pure applier: returns an immutable new Bronze villager list with `newVillager` appended.
 */
export function applyBronzeRecruitment(
  bronzeVillagers: readonly BronzeVillager[],
  newVillager: BronzeVillager
): readonly BronzeVillager[] {
  return [...bronzeVillagers, newVillager];
}

/**
 * Finds the active Iron-tier Dwelling (`line_dwelling` at level >= 11, or legacy `iron_hall`).
 */
export function findIronHall(
  buildings: readonly BuildingInstance[],
  jobs?: readonly ConstructionJob[] | null
): BuildingInstance | undefined {
  for (const building of buildings) {
    if (isBuildingUnderConstruction(building.id, jobs)) {
      continue;
    }
    if (building.definitionId === VILLAGE_DWELLING_DEFINITION_ID && building.level >= 11) {
      return building;
    }
    if (building.definitionId === LEGACY_IRON_HALL_ID) {
      return building;
    }
  }
  return undefined;
}

/**
 * Calculates Iron villager capacity granted by unified Dwelling (`Lv.11..15` -> `+2..10` slots)
 * or legacy `iron_hall` (`Lv.1..5` -> `+2..10` slots).
 */
export function getIronVillagerCapacity(
  ironHallBuilding: (Pick<BuildingInstance, 'level'> & { readonly definitionId?: string }) | null | undefined
): number {
  if (
    !ironHallBuilding ||
    typeof ironHallBuilding.level !== 'number' ||
    !Number.isInteger(ironHallBuilding.level) ||
    ironHallBuilding.level < 1
  ) {
    return 0;
  }
  if (ironHallBuilding.definitionId === LEGACY_IRON_HALL_ID) {
    return Math.min(ironHallBuilding.level, 5) * IRON_HALL_SLOTS_PER_LEVEL;
  }
  const ironLevels = Math.max(0, Math.min(ironHallBuilding.level - 10, 5));
  return ironLevels * IRON_HALL_SLOTS_PER_LEVEL;
}

/**
 * Calculates the Focus Coins cost to recruit the next Iron Age villager given `currentIronCount`.
 */
export function getIronVillagerRecruitCost(currentIronCount: number): number {
  const count =
    typeof currentIronCount === 'number' &&
    Number.isFinite(currentIronCount) &&
    currentIronCount >= 0
      ? Math.floor(currentIronCount)
      : 0;
  const rawCost =
    IRON_VILLAGER_BASE_RECRUIT_COST * Math.pow(IRON_VILLAGER_RECRUIT_COST_RATIO, count);
  return Math.round(rawCost);
}

/**
 * Pure evaluator checking Iron role validity, Era unlock, completed Lv.11+ Dwelling existence, capacity, per-role cap, and player Coins.
 */
export function evaluateIronRecruitment(
  input: EvaluateIronRecruitmentInput
): IronRecruitEvaluationResult {
  const {
    ironHallBuilding,
    ironVillagers = [],
    playerCoins,
    role,
    era,
    recruitDiscountRate = 0,
    lifetimeRecruitedCount,
  } = input;
  const currentCount = Array.isArray(ironVillagers) ? ironVillagers.length : 0;
  const paidForCost = Math.max(
    currentCount,
    typeof lifetimeRecruitedCount === 'number' &&
      Number.isFinite(lifetimeRecruitedCount) &&
      lifetimeRecruitedCount >= 0
      ? Math.floor(lifetimeRecruitedCount)
      : currentCount
  );
  const capacity = getIronVillagerCapacity(ironHallBuilding);
  const baseCost = getIronVillagerRecruitCost(paidForCost);
  const safeDiscount =
    typeof recruitDiscountRate === 'number' && Number.isFinite(recruitDiscountRate)
      ? Math.min(1, Math.max(0, recruitDiscountRate))
      : 0;
  const cost = applyLocalRecruitDiscount(baseCost, safeDiscount);

  if (!isIronVillagerRole(role)) {
    return {
      canRecruit: false,
      reason: 'CIV_INVALID_VILLAGER_ROLE',
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity,
      currentCount,
    };
  }

  const roleCount = Array.isArray(ironVillagers)
    ? ironVillagers.filter((v) => v && v.role === role).length
    : 0;

  if (era !== undefined && era !== 'IRON_AGE') {
    return {
      canRecruit: false,
      reason: 'CIV_IRON_VILLAGER_ERA_LOCKED',
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity: ironHallBuilding ? capacity : 0,
      currentCount,
      roleCount,
      roleCap: IRON_VILLAGER_MAX_PER_ROLE,
      era,
    };
  }

  if (!ironHallBuilding || capacity <= 0) {
    return {
      canRecruit: false,
      reason: 'CIV_NO_IRON_HALL',
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity: 0,
      currentCount,
      roleCount,
      roleCap: IRON_VILLAGER_MAX_PER_ROLE,
    };
  }

  if (currentCount >= capacity) {
    return {
      canRecruit: false,
      reason: 'CIV_IRON_VILLAGER_CAPACITY_REACHED',
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity,
      currentCount,
      roleCount,
      roleCap: IRON_VILLAGER_MAX_PER_ROLE,
    };
  }

  if (roleCount >= IRON_VILLAGER_MAX_PER_ROLE) {
    return {
      canRecruit: false,
      reason: 'CIV_IRON_VILLAGER_ROLE_CAP_REACHED',
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity,
      currentCount,
      roleCount,
      roleCap: IRON_VILLAGER_MAX_PER_ROLE,
    };
  }

  if (typeof playerCoins !== 'number' || !Number.isFinite(playerCoins) || playerCoins < cost) {
    const safeBalance =
      typeof playerCoins === 'number' && Number.isFinite(playerCoins) ? playerCoins : 0;
    return {
      canRecruit: false,
      reason: 'CIV_VILLAGER_INSUFFICIENT_COINS',
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity,
      currentCount,
      roleCount,
      roleCap: IRON_VILLAGER_MAX_PER_ROLE,
      shortfallCoins: Math.max(0, cost - safeBalance),
    };
  }

  return {
    canRecruit: true,
    baseCost,
    discountRate: safeDiscount,
    cost,
    capacity,
    currentCount,
    roleCount,
    roleCap: IRON_VILLAGER_MAX_PER_ROLE,
  };
}

/**
 * Pure applier: returns an immutable new Iron villager list with `newVillager` appended.
 */
export function applyIronRecruitment(
  ironVillagers: readonly IronVillager[],
  newVillager: IronVillager
): readonly IronVillager[] {
  return [...ironVillagers, newVillager];
}

const PRIORITY_CAVE_ENTRANCE_OFFSETS: readonly [number, number][] = (() => {
  const offsets: [number, number][] = [
    [0, 1],
    [-1, 1],
    [1, 1],
    [-2, 0],
    [2, 0],
    [-2, 1],
    [2, 1],
    [0, 2],
    [-1, 2],
    [1, 2],
    [-2, 2],
    [2, 2],
    [-2, -1],
    [2, -1],
    [-2, -2],
    [2, -2],
    [0, -3],
    [-1, -3],
    [1, -3],
    [-2, -3],
    [2, -3],
  ];

  const seen = new Set(offsets.map(([dx, dy]) => `${dx},${dy}`));

  for (let radius = 3; radius <= 5; radius++) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        const key = `${dx},${dy}`;
        if (!seen.has(key)) {
          seen.add(key);
          offsets.push([dx, dy]);
        }
      }
    }
  }

  return offsets;
})();

/**
 * Deterministically computes unlocked, unoccupied grass cells near the 3x3 Dwelling entrance
 * (`dwelling.position.x + 1, dwelling.position.y + 2`) for idle villagers.
 */
export function getVillagerIdleSpots(
  villagers: readonly AnyVillager[],
  cave: BuildingInstance | undefined,
  gridMap: GridMap
): readonly VillagerIdleSpot[] {
  if (!cave || villagers.length === 0) {
    return [];
  }

  const entranceX = cave.position.x + 1;
  const entranceY = cave.position.y + 2;

  const sortedVillagers = [...villagers].sort(
    (a, b) => a.recruitedAt - b.recruitedAt || a.id.localeCompare(b.id)
  );

  const assignedSpots: VillagerIdleSpot[] = [];
  const usedCoords = new Set<string>();

  for (const villager of sortedVillagers) {
    let foundCoord: GridCoordinate | null = null;

    for (const [dx, dy] of PRIORITY_CAVE_ENTRANCE_OFFSETS) {
      const cx = entranceX + dx;
      const cy = entranceY + dy;
      const key = `${cx},${cy}`;

      if (usedCoords.has(key)) {
        continue;
      }

      if (gridMap.isCellUnlocked(cx, cy) && gridMap.getOccupyingBuilding(cx, cy) === undefined) {
        foundCoord = { x: cx, y: cy };
        usedCoords.add(key);
        break;
      }
    }

    if (foundCoord) {
      assignedSpots.push({
        villagerId: villager.id,
        role: villager.role,
        coordinate: foundCoord,
      });
    }
  }

  return assignedSpots;
}

export interface VillagerLifecycleHost {
  readonly era: CivilizationEra;
  readonly villagers?: readonly Villager[];
  readonly bronzeVillagers?: readonly BronzeVillager[];
  readonly ironVillagers?: readonly IronVillager[];
  readonly founderRole?: VillagerRole | null;
  readonly founderRetired?: boolean;
  readonly founderLifecycle?: VillagerLifecycleTimestamps | null;
  readonly recruitedHistory?: RecruitedHistory;
  readonly eraAdvancedAtMinutes?: Partial<Record<CivilizationEra, number>>;
  readonly recentRetirements?: readonly RetiredVillagerRecord[];
}

export function normalizeCompletedFocusMinutes(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : 0;
}

export function computeStaggeredRetireAtFocusMinutes(
  graceStartedAtFocusMinutes: number,
  index: number
): number {
  const safeStart = normalizeCompletedFocusMinutes(graceStartedAtFocusMinutes);
  const safeIdx =
    typeof index === 'number' && Number.isFinite(index) && index >= 0
      ? Math.min(10, Math.floor(index))
      : 0;
  return safeStart + STAGGERED_GRACE_BASE_MINUTES + safeIdx * STAGGERED_GRACE_STEP_MINUTES;
}

interface PriorEraVillagerRef {
  readonly kind: 'stone' | 'bronze' | 'iron' | 'founder';
  readonly index: number;
  readonly id: string;
  readonly sortMinutes: number;
  readonly recruitedAt: number;
  readonly graceStartedAtFocusMinutes: number | null;
  readonly retiresAtFocusMinutes: number | null;
}

/**
 * Transitions all prior-Era active villagers (and active Founder when targetEra !== STONE_AGE)
 * into Elder staggered grace (`STAGGERED_240_420`), ensuring Founder always sorts LAST.
 */
export function assignStaggeredGraceOnEraAdvance<T extends VillagerLifecycleHost>(
  state: T,
  targetEra: CivilizationEra,
  completedFocusMinutes: number
): T {
  const nowMinutes = normalizeCompletedFocusMinutes(completedFocusMinutes);
  const priorRefs: PriorEraVillagerRef[] = [];

  const stoneList = Array.isArray(state.villagers) ? state.villagers : [];
  const bronzeList = Array.isArray(state.bronzeVillagers) ? state.bronzeVillagers : [];
  const ironList = Array.isArray(state.ironVillagers) ? state.ironVillagers : [];

  if (targetEra !== 'STONE_AGE') {
    stoneList.forEach((v, idx) => {
      priorRefs.push({
        kind: 'stone',
        index: idx,
        id: v.id,
        sortMinutes: v.recruitedAtFocusMinutes ?? v.recruitedAt ?? 0,
        recruitedAt: v.recruitedAt ?? 0,
        graceStartedAtFocusMinutes: v.graceStartedAtFocusMinutes ?? null,
        retiresAtFocusMinutes: v.retiresAtFocusMinutes ?? null,
      });
    });

    if (!state.founderRetired && state.founderRole && isVillagerRole(state.founderRole)) {
      priorRefs.push({
        kind: 'founder',
        index: -1,
        id: FOUNDER_VILLAGER_ID,
        sortMinutes: state.founderLifecycle?.recruitedAtFocusMinutes ?? 0,
        recruitedAt: 0,
        graceStartedAtFocusMinutes: state.founderLifecycle?.graceStartedAtFocusMinutes ?? null,
        retiresAtFocusMinutes: state.founderLifecycle?.retiresAtFocusMinutes ?? null,
      });
    }
  }

  if (targetEra !== 'BRONZE_AGE' && isEraUnlocked(targetEra, 'BRONZE_AGE')) {
    bronzeList.forEach((v, idx) => {
      priorRefs.push({
        kind: 'bronze',
        index: idx,
        id: v.id,
        sortMinutes: v.recruitedAtFocusMinutes ?? v.recruitedAt ?? 0,
        recruitedAt: v.recruitedAt ?? 0,
        graceStartedAtFocusMinutes: v.graceStartedAtFocusMinutes ?? null,
        retiresAtFocusMinutes: v.retiresAtFocusMinutes ?? null,
      });
    });
  }

  if (targetEra !== 'IRON_AGE' && isEraUnlocked(targetEra, 'IRON_AGE')) {
    ironList.forEach((v, idx) => {
      priorRefs.push({
        kind: 'iron',
        index: idx,
        id: v.id,
        sortMinutes: v.recruitedAtFocusMinutes ?? v.recruitedAt ?? 0,
        recruitedAt: v.recruitedAt ?? 0,
        graceStartedAtFocusMinutes: v.graceStartedAtFocusMinutes ?? null,
        retiresAtFocusMinutes: v.retiresAtFocusMinutes ?? null,
      });
    });
  }

  priorRefs.sort((a, b) => {
    const aFounder = a.kind === 'founder';
    const bFounder = b.kind === 'founder';
    if (aFounder !== bFounder) {
      return aFounder ? 1 : -1; // Founder ALWAYS last
    }
    if (a.sortMinutes !== b.sortMinutes) {
      return a.sortMinutes - b.sortMinutes;
    }
    if (a.recruitedAt !== b.recruitedAt) {
      return a.recruitedAt - b.recruitedAt;
    }
    return a.id.localeCompare(b.id);
  });

  const nextStone = stoneList.map((v) => ({ ...v }));
  const nextBronze = bronzeList.map((v) => ({ ...v }));
  const nextIron = ironList.map((v) => ({ ...v }));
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

    if (entry.kind === 'stone') {
      nextStone[entry.index] = {
        ...nextStone[entry.index],
        graceStartedAtFocusMinutes: nextGraceStart,
        retiresAtFocusMinutes: nextRetireAt,
      };
    } else if (entry.kind === 'bronze') {
      nextBronze[entry.index] = {
        ...nextBronze[entry.index],
        graceStartedAtFocusMinutes: nextGraceStart,
        retiresAtFocusMinutes: nextRetireAt,
      };
    } else if (entry.kind === 'iron') {
      nextIron[entry.index] = {
        ...nextIron[entry.index],
        graceStartedAtFocusMinutes: nextGraceStart,
        retiresAtFocusMinutes: nextRetireAt,
      };
    } else if (entry.kind === 'founder') {
      nextFounderLifecycle = {
        recruitedAtFocusMinutes: state.founderLifecycle?.recruitedAtFocusMinutes ?? 0,
        graceStartedAtFocusMinutes: nextGraceStart,
        retiresAtFocusMinutes: nextRetireAt,
      };
    }
  });

  const existingHistory = state.recruitedHistory;
  const recruitedHistory: RecruitedHistory = {
    stone: Math.max(existingHistory?.stone ?? 0, nextStone.length),
    bronze: Math.max(existingHistory?.bronze ?? 0, nextBronze.length),
    iron: Math.max(existingHistory?.iron ?? 0, nextIron.length),
  };

  const eraAdvancedAtMinutes: Partial<Record<CivilizationEra, number>> = {
    ...(state.eraAdvancedAtMinutes ?? {}),
    [targetEra]: nowMinutes,
  };

  return {
    ...state,
    villagers: nextStone,
    bronzeVillagers: nextBronze,
    ironVillagers: nextIron,
    founderRetired: Boolean(state.founderRetired),
    founderLifecycle: nextFounderLifecycle,
    recruitedHistory,
    eraAdvancedAtMinutes,
  };
}

export interface SettleRetirementsResult<T extends VillagerLifecycleHost> {
  readonly state: T;
  readonly retired: readonly RetiredVillagerRecord[];
}

const MAX_RECENT_RETIREMENTS = 20;

/**
 * Pure retirement settlement using completed lifetime Focus minutes (`completedFocusMinutes >= retiresAtFocusMinutes`).
 * Preserves `founderRole` (blocking re-selection) while setting `founderRetired: true` when Founder retires.
 */
export function settleVillagerRetirements<T extends VillagerLifecycleHost>(
  state: T,
  completedFocusMinutes: number
): SettleRetirementsResult<T> {
  const safeMinutes = normalizeCompletedFocusMinutes(completedFocusMinutes);
  const retired: RetiredVillagerRecord[] = [];

  const isExpired = (v: VillagerLifecycleTimestamps | null | undefined): boolean =>
    Boolean(
      v &&
        typeof v.retiresAtFocusMinutes === 'number' &&
        Number.isFinite(v.retiresAtFocusMinutes) &&
        safeMinutes >= v.retiresAtFocusMinutes
    );

  const stoneList = Array.isArray(state.villagers) ? state.villagers : [];
  const nextStone: Villager[] = [];
  for (const v of stoneList) {
    if (isExpired(v)) {
      retired.push({
        id: v.id,
        role: v.role,
        era: 'STONE_AGE',
        retiredAtFocusMinutes: safeMinutes,
      });
    } else {
      nextStone.push(v);
    }
  }

  const bronzeList = Array.isArray(state.bronzeVillagers) ? state.bronzeVillagers : [];
  const nextBronze: BronzeVillager[] = [];
  for (const v of bronzeList) {
    if (isExpired(v)) {
      retired.push({
        id: v.id,
        role: v.role,
        era: 'BRONZE_AGE',
        retiredAtFocusMinutes: safeMinutes,
      });
    } else {
      nextBronze.push(v);
    }
  }

  const ironList = Array.isArray(state.ironVillagers) ? state.ironVillagers : [];
  const nextIron: IronVillager[] = [];
  for (const v of ironList) {
    if (isExpired(v)) {
      retired.push({
        id: v.id,
        role: v.role,
        era: 'IRON_AGE',
        retiredAtFocusMinutes: safeMinutes,
      });
    } else {
      nextIron.push(v);
    }
  }

  let nextFounderRetired = Boolean(state.founderRetired);
  if (
    !nextFounderRetired &&
    state.founderRole &&
    isVillagerRole(state.founderRole) &&
    isExpired(state.founderLifecycle)
  ) {
    nextFounderRetired = true;
    retired.push({
      id: FOUNDER_VILLAGER_ID,
      role: state.founderRole,
      era: 'STONE_AGE',
      isFounder: true,
      retiredAtFocusMinutes: safeMinutes,
    });
  }

  if (retired.length === 0) {
    return { state, retired: [] };
  }

  const existingHistory = state.recruitedHistory;
  const recruitedHistory: RecruitedHistory = {
    stone: Math.max(existingHistory?.stone ?? 0, stoneList.length),
    bronze: Math.max(existingHistory?.bronze ?? 0, bronzeList.length),
    iron: Math.max(existingHistory?.iron ?? 0, ironList.length),
  };

  const mergedRecent = [...(state.recentRetirements ?? []), ...retired].slice(
    -MAX_RECENT_RETIREMENTS
  );

  return {
    state: {
      ...state,
      villagers: nextStone,
      bronzeVillagers: nextBronze,
      ironVillagers: nextIron,
      founderRetired: nextFounderRetired,
      recruitedHistory,
      recentRetirements: mergedRecent,
    },
    retired,
  };
}

