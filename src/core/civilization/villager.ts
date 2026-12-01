/**
 * Pure Villager Domain Engine for Focus Quest Civilization.
 * Milestone Villager V2: Villager Model, Cave Capacity, Recruitment & Idle Spots
 *
 * Rules:
 * - Strictly pure deterministic functions (zero Date.now(), zero Math.random(), zero I/O).
 * - Cave capacity = 2 * caveLevel (0 if no cave exists).
 * - Recruitment cost = round(25 * 1.35^currentCount).
 * - Placement limit: at most 1 Cave (MAX_VILLAGE_CAVES = 1).
 * - Deterministic idle spots around Cave entrance for MapGridView rendering.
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

export const VILLAGE_CAVE_DEFINITION_ID = 'stone_age_study_cave';
export const BRONZE_LONGHOUSE_DEFINITION_ID = 'bronze_longhouse';
export const IRON_HALL_DEFINITION_ID = 'iron_hall';
export const FOUNDER_VILLAGER_ID = 'founder_villager';

export interface Villager {
  readonly id: string;
  readonly role: VillagerRole;
  readonly recruitedAt: number;
}

export interface BronzeVillager {
  readonly id: string;
  readonly role: BronzeVillagerRole;
  readonly recruitedAt: number;
}

export interface IronVillager {
  readonly id: string;
  readonly role: IronVillagerRole;
  readonly recruitedAt: number;
}

export type AnyVillager = Villager | BronzeVillager | IronVillager;

/**
 * Pure helper returning Stone Age + Bronze Age + Iron Age villagers including the free Founder Villager (if selected),
 * used for rendering on MapGridView and FocusSceneArea.
 */
export function getEffectiveVillagersForDisplay(
  villagers: readonly Villager[] | null | undefined,
  founderRole?: VillagerRole | null,
  bronzeVillagers?: readonly BronzeVillager[] | null,
  ironVillagers?: readonly IronVillager[] | null
): readonly AnyVillager[] {
  const stoneBase: readonly Villager[] = Array.isArray(villagers) ? villagers : [];
  const bronzeBase: readonly BronzeVillager[] = Array.isArray(bronzeVillagers)
    ? bronzeVillagers
    : [];
  const ironBase: readonly IronVillager[] = Array.isArray(ironVillagers)
    ? ironVillagers
    : [];
  const withFounder: readonly AnyVillager[] =
    founderRole && isVillagerRole(founderRole) && !stoneBase.some((v) => v.id === FOUNDER_VILLAGER_ID)
      ? [{ id: FOUNDER_VILLAGER_ID, role: founderRole, recruitedAt: 0 }, ...stoneBase]
      : stoneBase;
  if (bronzeBase.length === 0 && ironBase.length === 0) {
    return withFounder;
  }
  return [...withFounder, ...bronzeBase, ...ironBase];
}

export type RecruitFailureReason =
  | 'CIV_INVALID_VILLAGER_ROLE'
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
}

export interface EvaluateRecruitmentInput {
  readonly caveBuilding?: BuildingInstance;
  readonly villagers?: readonly Villager[];
  readonly founderRole?: VillagerRole | null;
  readonly playerCoins: number;
  readonly role: unknown;
  readonly recruitDiscountRate?: number;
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
 * Finds the active Rock Shelter instance on the map (or undefined if absent or still under construction).
 */
export function findVillageCave(
  buildings: readonly BuildingInstance[],
  jobs?: readonly ConstructionJob[] | null
): BuildingInstance | undefined {
  for (const building of buildings) {
    if (
      building.definitionId === VILLAGE_CAVE_DEFINITION_ID &&
      !isBuildingUnderConstruction(building.id, jobs)
    ) {
      return building;
    }
  }
  return undefined;
}

/**
 * Calculates village population capacity granted by Rock Shelter level.
 * Each shelter level grants +2 villager capacity (Lv 1: 2, Lv 2: 4, Lv 3: 6, Lv 4: 8, Lv 5: 10).
 * Returns 0 if no shelter is placed or if level is invalid.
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
  return caveBuilding.level * VILLAGER_CAPACITY_PER_CAVE_LEVEL;
}

/**
 * Calculates the Focus Coins cost to recruit the next villager given the current count:
 * Cost = Math.round(25 * 1.35^currentVillagerCount)
 * Examples: 0 -> 25, 1 -> 34, 2 -> 46, 3 -> 62, 4 -> 83, ..., 9 -> 372.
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
 * Pure evaluator checking role validity, Cave existence, capacity, and player Coins.
 * Founder villager consumes 0 Cave capacity slots, but counts toward total villager count
 * in the recruitment cost curve `round(25 * 1.35^n)`.
 */
export function evaluateRecruitment(input: EvaluateRecruitmentInput): RecruitEvaluationResult {
  const { caveBuilding, villagers = [], founderRole, playerCoins, role, recruitDiscountRate = 0 } = input;
  const currentCount = villagers.length;
  const totalForCost = currentCount + (founderRole && isVillagerRole(founderRole) ? 1 : 0);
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
 * Finds the active Bronze Longhouse instance on the map (or undefined if absent or still under construction).
 */
export function findBronzeLonghouse(
  buildings: readonly BuildingInstance[],
  jobs?: readonly ConstructionJob[] | null
): BuildingInstance | undefined {
  for (const building of buildings) {
    if (
      building.definitionId === BRONZE_LONGHOUSE_DEFINITION_ID &&
      !isBuildingUnderConstruction(building.id, jobs)
    ) {
      return building;
    }
  }
  return undefined;
}

/**
 * Calculates Bronze villager capacity granted by Bronze Longhouse level.
 * Each level grants +2 slots (Lv 1: 2, ..., Lv 5: 10). Returns 0 if absent or invalid.
 */
export function getBronzeVillagerCapacity(
  longhouseBuilding: Pick<BuildingInstance, 'level'> | null | undefined
): number {
  if (
    !longhouseBuilding ||
    typeof longhouseBuilding.level !== 'number' ||
    !Number.isInteger(longhouseBuilding.level) ||
    longhouseBuilding.level < 1
  ) {
    return 0;
  }
  return longhouseBuilding.level * BRONZE_LONGHOUSE_SLOTS_PER_LEVEL;
}

/**
 * Calculates the Focus Coins cost to recruit the next Bronze Age villager given `currentBronzeCount` (independent of Stone Cave/Founder):
 * Cost = Math.round(120 * 1.28^currentBronzeCount)
 * Slots 0..9: [120, 154, 197, 252, 322, 412, 528, 676, 865, 1107] (total 4,633 Coins).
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
 * Pure evaluator checking Bronze role validity, completed Longhouse existence, capacity, and player Coins.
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
  } = input;
  const currentCount = Array.isArray(bronzeVillagers) ? bronzeVillagers.length : 0;
  const capacity = getBronzeVillagerCapacity(longhouseBuilding);
  const baseCost = getBronzeVillagerRecruitCost(currentCount);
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

  if (era !== undefined && !isEraUnlocked(era, 'BRONZE_AGE')) {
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

  if (!longhouseBuilding) {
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
 * Finds the active Iron Hall instance on the map (or undefined if absent or still under construction).
 */
export function findIronHall(
  buildings: readonly BuildingInstance[],
  jobs?: readonly ConstructionJob[] | null
): BuildingInstance | undefined {
  for (const building of buildings) {
    if (
      building.definitionId === IRON_HALL_DEFINITION_ID &&
      !isBuildingUnderConstruction(building.id, jobs)
    ) {
      return building;
    }
  }
  return undefined;
}

/**
 * Calculates Iron villager capacity granted by Iron Hall level.
 * Each level grants +2 slots (Lv 1: 2, ..., Lv 5: 10). Returns 0 if absent or invalid.
 */
export function getIronVillagerCapacity(
  ironHallBuilding: Pick<BuildingInstance, 'level'> | null | undefined
): number {
  if (
    !ironHallBuilding ||
    typeof ironHallBuilding.level !== 'number' ||
    !Number.isInteger(ironHallBuilding.level) ||
    ironHallBuilding.level < 1
  ) {
    return 0;
  }
  return ironHallBuilding.level * IRON_HALL_SLOTS_PER_LEVEL;
}

/**
 * Calculates the Focus Coins cost to recruit the next Iron Age villager given `currentIronCount`:
 * Cost = Math.round(200 * 1.20^currentIronCount)
 * Slots 0..9: [200, 240, 288, 346, 415, 498, 597, 717, 860, 1032] (total 5,193 Coins gross).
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
 * Pure evaluator checking Iron role validity, Era unlock, completed Iron Hall existence, capacity, per-role cap, and player Coins.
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
  } = input;
  const currentCount = Array.isArray(ironVillagers) ? ironVillagers.length : 0;
  const capacity = getIronVillagerCapacity(ironHallBuilding);
  const baseCost = getIronVillagerRecruitCost(currentCount);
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

  if (era !== undefined && !isEraUnlocked(era, 'IRON_AGE')) {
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

  if (!ironHallBuilding) {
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
    // Row 1 directly south of 3x3 Cave entrance (cave bottom row is dy=0, so dy=1 is y+3)
    [0, 1],
    [-1, 1],
    [1, 1],
    // Immediate west/east sides of Cave bottom row
    [-2, 0],
    [2, 0],
    [-2, 1],
    [2, 1],
    // Row 2 south of Cave
    [0, 2],
    [-1, 2],
    [1, 2],
    [-2, 2],
    [2, 2],
    // Flanking west/east of Cave middle & top rows
    [-2, -1],
    [2, -1],
    [-2, -2],
    [2, -2],
    // Directly north of Cave
    [0, -3],
    [-1, -3],
    [1, -3],
    [-2, -3],
    [2, -3],
  ];

  const seen = new Set(offsets.map(([dx, dy]) => `${dx},${dy}`));

  // Deterministic outer rings (radius 3..5) so up to 10 villagers always find free cells
  // whenever unlocked space exists around the Cave without overlapping buildings.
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
 * Deterministically computes unlocked, unoccupied grass cells near the 3x3 Cave entrance
 * (`cave.position.x + 1, cave.position.y + 2`) for idle villagers.
 * - Sorts stably by `(recruitedAt, id)` without mutating input array.
 * - Skips any villager if no free unlocked cell is available (never invents occupied/locked coords).
 */
export function getVillagerIdleSpots(
  villagers: readonly AnyVillager[],
  cave: BuildingInstance | undefined,
  gridMap: GridMap
): readonly VillagerIdleSpot[] {
  if (!cave || villagers.length === 0) {
    return [];
  }

  // Entrance anchor cell at bottom-center of 3x3 Cave footprint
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
