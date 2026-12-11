/**
 * Pure Villager Domain Engine for Focus Quest Civilization.
 * Milestone ERA-5b: Unified `villagers[]` array (with `era: CivilizationEra`)
 * backed by data-driven `VILLAGER_ERA_REGISTRY` + unified Elder Quarters lifecycle.
 */

import {
  BRONZE_LONGHOUSE_SLOTS_PER_LEVEL,
  BRONZE_VILLAGER_BASE_RECRUIT_COST,
  BRONZE_VILLAGER_MAX_PER_ROLE,
  BRONZE_VILLAGER_RECRUIT_COST_RATIO,
  CLASSICAL_VILLAGER_BASE_RECRUIT_COST,
  CLASSICAL_VILLAGER_MAX_PER_ROLE,
  CLASSICAL_VILLAGER_RECRUIT_COST_RATIO,
  IRON_HALL_SLOTS_PER_LEVEL,
  IRON_VILLAGER_BASE_RECRUIT_COST,
  IRON_VILLAGER_MAX_PER_ROLE,
  IRON_VILLAGER_RECRUIT_COST_RATIO,
  MEDIEVAL_VILLAGER_BASE_RECRUIT_COST,
  MEDIEVAL_VILLAGER_MAX_PER_ROLE,
  MEDIEVAL_VILLAGER_RECRUIT_COST_RATIO,
  RENAISSANCE_VILLAGER_BASE_RECRUIT_COST,
  RENAISSANCE_VILLAGER_MAX_PER_ROLE,
  RENAISSANCE_VILLAGER_RECRUIT_COST_RATIO,
  STAGGERED_GRACE_BASE_MINUTES,
  STAGGERED_GRACE_READVANCE_CAP_MINUTES,
  STAGGERED_GRACE_STEP_MINUTES,
  VILLAGER_BASE_RECRUIT_COST,
  VILLAGER_RECRUIT_COST_RATIO,
  VILLAGER_CAPACITY_PER_CAVE_LEVEL,
} from './constants.ts';
import {
  AnyVillagerRole,
  BRONZE_VILLAGER_ROLES,
  BronzeVillagerRole,
  CLASSICAL_VILLAGER_ROLES,
  ClassicalVillagerRole,
  IRON_VILLAGER_ROLES,
  IronVillagerRole,
  MEDIEVAL_VILLAGER_ROLES,
  MedievalVillagerRole,
  RENAISSANCE_VILLAGER_ROLES,
  RenaissanceVillagerRole,
  VILLAGER_ROLES,
  VillagerRole,
  getVillagerRoleEra,
  isAnyVillagerRole,
  isBronzeVillagerRole,
  isClassicalVillagerRole,
  isIronVillagerRole,
  isMedievalVillagerRole,
  isRenaissanceVillagerRole,
  isVillagerRole,
} from '../../ui/components/civilization/spriteRegistry.ts';
import {
  BuildingInstance,
  CIVILIZATION_ERAS,
  CivilizationEra,
  getEraIndex,
} from './buildingTypes.ts';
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

export const LEGACY_DWELLING_IDS_BY_ERA: Readonly<Partial<Record<CivilizationEra, string>>> =
  Object.freeze({
    STONE_AGE: LEGACY_STONE_CAVE_ID,
    BRONZE_AGE: LEGACY_BRONZE_LONGHOUSE_ID,
    IRON_AGE: LEGACY_IRON_HALL_ID,
  });

export interface VillagerEraSpec {
  readonly era: CivilizationEra;
  readonly roles: readonly AnyVillagerRole[];
  readonly baseCost: number;
  readonly costRatio: number;
  readonly slotsPerLevel: number;
  readonly slotsPerLevelSchedule?: readonly number[];
  readonly dwellingMinLevel: number;
  readonly dwellingMaxLevel: number;
  readonly maxPerRole: number | null;
  readonly founderCountsForCost: boolean;
}

export const VILLAGER_ERA_REGISTRY: Readonly<Partial<Record<CivilizationEra, VillagerEraSpec>>> =
  Object.freeze({
    STONE_AGE: Object.freeze({
      era: 'STONE_AGE',
      roles: VILLAGER_ROLES,
      baseCost: VILLAGER_BASE_RECRUIT_COST,
      costRatio: VILLAGER_RECRUIT_COST_RATIO,
      slotsPerLevel: VILLAGER_CAPACITY_PER_CAVE_LEVEL,
      dwellingMinLevel: 1,
      dwellingMaxLevel: 5,
      maxPerRole: null,
      founderCountsForCost: true,
    }),
    BRONZE_AGE: Object.freeze({
      era: 'BRONZE_AGE',
      roles: BRONZE_VILLAGER_ROLES,
      baseCost: BRONZE_VILLAGER_BASE_RECRUIT_COST,
      costRatio: BRONZE_VILLAGER_RECRUIT_COST_RATIO,
      slotsPerLevel: BRONZE_LONGHOUSE_SLOTS_PER_LEVEL,
      dwellingMinLevel: 6,
      dwellingMaxLevel: 10,
      maxPerRole: BRONZE_VILLAGER_MAX_PER_ROLE,
      founderCountsForCost: false,
    }),
    IRON_AGE: Object.freeze({
      era: 'IRON_AGE',
      roles: IRON_VILLAGER_ROLES,
      baseCost: IRON_VILLAGER_BASE_RECRUIT_COST,
      costRatio: IRON_VILLAGER_RECRUIT_COST_RATIO,
      slotsPerLevel: IRON_HALL_SLOTS_PER_LEVEL,
      dwellingMinLevel: 11,
      dwellingMaxLevel: 15,
      maxPerRole: IRON_VILLAGER_MAX_PER_ROLE,
      founderCountsForCost: false,
    }),
    CLASSICAL: Object.freeze({
      era: 'CLASSICAL',
      roles: CLASSICAL_VILLAGER_ROLES,
      baseCost: CLASSICAL_VILLAGER_BASE_RECRUIT_COST,
      costRatio: CLASSICAL_VILLAGER_RECRUIT_COST_RATIO,
      slotsPerLevel: 1,
      slotsPerLevelSchedule: Object.freeze([2, 2, 2, 1, 1, 1, 1]),
      dwellingMinLevel: 16,
      dwellingMaxLevel: 22,
      maxPerRole: CLASSICAL_VILLAGER_MAX_PER_ROLE,
      founderCountsForCost: false,
    }),
    MEDIEVAL: Object.freeze({
      era: 'MEDIEVAL',
      roles: MEDIEVAL_VILLAGER_ROLES,
      baseCost: MEDIEVAL_VILLAGER_BASE_RECRUIT_COST,
      costRatio: MEDIEVAL_VILLAGER_RECRUIT_COST_RATIO,
      slotsPerLevel: 1,
      slotsPerLevelSchedule: Object.freeze([2, 2, 1, 1, 1, 1, 1, 1]),
      dwellingMinLevel: 23,
      dwellingMaxLevel: 30,
      maxPerRole: MEDIEVAL_VILLAGER_MAX_PER_ROLE,
      founderCountsForCost: false,
    }),
    RENAISSANCE: Object.freeze({
      era: 'RENAISSANCE',
      roles: RENAISSANCE_VILLAGER_ROLES,
      baseCost: RENAISSANCE_VILLAGER_BASE_RECRUIT_COST,
      costRatio: RENAISSANCE_VILLAGER_RECRUIT_COST_RATIO,
      slotsPerLevel: 1,
      slotsPerLevelSchedule: Object.freeze([2, 1, 1, 1, 1, 1, 1, 1, 1]),
      dwellingMinLevel: 31,
      dwellingMaxLevel: 39,
      maxPerRole: RENAISSANCE_VILLAGER_MAX_PER_ROLE,
      founderCountsForCost: false,
    }),
  });

export interface VillagerLifecycleTimestamps {
  readonly recruitedAtFocusMinutes?: number;
  readonly graceStartedAtFocusMinutes?: number | null;
  readonly retiresAtFocusMinutes?: number | null;
}

export type RecruitedHistory = Partial<Record<CivilizationEra, number>>;

export interface RetiredVillagerRecord {
  readonly id: string;
  readonly role: AnyVillagerRole;
  readonly era: CivilizationEra;
  readonly isFounder?: boolean;
  readonly retiredAtFocusMinutes: number;
}

export interface Villager extends VillagerLifecycleTimestamps {
  readonly id: string;
  readonly era: CivilizationEra;
  readonly role: AnyVillagerRole;
  readonly recruitedAt: number;
}

export interface VillagerLike extends VillagerLifecycleTimestamps {
  readonly id: string;
  readonly era?: CivilizationEra;
  readonly role: AnyVillagerRole;
  readonly recruitedAt: number;
}

export type AnyVillager = Villager;

export function getVillagerEraSpec(era: CivilizationEra | unknown): VillagerEraSpec | null {
  if (typeof era !== 'string') return null;
  return VILLAGER_ERA_REGISTRY[era as CivilizationEra] ?? null;
}

export function resolveVillagerEra(
  villager: Pick<VillagerLike, 'role' | 'era'> | null | undefined
): CivilizationEra {
  if (!villager || typeof villager !== 'object') {
    return 'STONE_AGE';
  }
  if (typeof villager.era === 'string' && getEraIndex(villager.era) !== -1) {
    return villager.era;
  }
  return getVillagerRoleEra(villager.role) ?? 'STONE_AGE';
}

export function getVillagersForEra<T extends Pick<VillagerLike, 'role' | 'era'>>(
  villagers: readonly T[] | null | undefined,
  era: CivilizationEra
): readonly T[] {
  if (!Array.isArray(villagers) || villagers.length === 0) {
    return [];
  }
  return villagers.filter((v) => v && typeof v === 'object' && resolveVillagerEra(v) === era);
}

export function normalizeRecruitedHistory(raw: unknown): RecruitedHistory {
  const result: Partial<Record<CivilizationEra, number>> = {
    STONE_AGE: 0,
    BRONZE_AGE: 0,
    IRON_AGE: 0,
  };
  if (!raw || typeof raw !== 'object') {
    return result;
  }
  const obj = raw as Record<string, unknown>;
  const legacyKeyMap: Readonly<Record<string, CivilizationEra>> = {
    stone: 'STONE_AGE',
    bronze: 'BRONZE_AGE',
    iron: 'IRON_AGE',
  };
  for (const [key, val] of Object.entries(obj)) {
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) continue;
    const count = Math.floor(val);
    const mappedEra = legacyKeyMap[key] ?? (getEraIndex(key) !== -1 ? (key as CivilizationEra) : null);
    if (mappedEra) {
      result[mappedEra] = Math.max(result[mappedEra] ?? 0, count);
    }
  }
  return result;
}

/**
 * Pure helper returning all villagers including the active Founder Villager (if selected and not retired),
 * used for rendering on MapGridView and FocusSceneArea.
 */
export function getEffectiveVillagersForDisplay(
  villagers: readonly VillagerLike[] | null | undefined,
  founderRole?: VillagerRole | null,
  founderRetired?: boolean | null,
  founderLifecycle?: VillagerLifecycleTimestamps | null
): readonly Villager[] {
  const base: readonly Villager[] = Array.isArray(villagers)
    ? villagers
        .filter((v): v is VillagerLike => Boolean(v && typeof v === 'object'))
        .map((v) => ({
          ...v,
          era: resolveVillagerEra(v),
        }))
    : [];

  if (
    !founderRetired &&
    founderRole &&
    isVillagerRole(founderRole) &&
    !base.some((v) => v.id === FOUNDER_VILLAGER_ID)
  ) {
    return [
      {
        id: FOUNDER_VILLAGER_ID,
        era: 'STONE_AGE',
        role: founderRole,
        recruitedAt: 0,
        ...(founderLifecycle ? founderLifecycle : {}),
      },
      ...base,
    ];
  }

  return base;
}

export type UnifiedRecruitFailureReason =
  | 'CIV_INVALID_VILLAGER_ROLE'
  | 'CIV_VILLAGER_ERA_LOCKED'
  | 'CIV_NO_DWELLING_FOR_ERA'
  | 'CIV_VILLAGER_CAPACITY_REACHED'
  | 'CIV_VILLAGER_ROLE_CAP_REACHED'
  | 'CIV_VILLAGER_INSUFFICIENT_COINS';

export interface UnifiedRecruitEvaluationResult {
  readonly canRecruit: boolean;
  readonly reason?: UnifiedRecruitFailureReason;
  readonly targetEra?: CivilizationEra;
  readonly baseCost: number;
  readonly discountRate: number;
  readonly cost: number;
  readonly capacity: number;
  readonly currentCount: number;
  readonly roleCount: number;
  readonly roleCap: number | null;
  readonly shortfallCoins?: number;
}

export interface EvaluateVillagerRecruitmentForEraInput {
  readonly role: unknown;
  readonly currentEra?: CivilizationEra;
  readonly buildings?: readonly BuildingInstance[];
  readonly dwellingBuilding?: BuildingInstance;
  readonly villagers?: readonly VillagerLike[];
  readonly jobs?: readonly ConstructionJob[] | null;
  readonly founderRole?: VillagerRole | null;
  readonly founderRetired?: boolean;
  readonly playerCoins: number;
  readonly recruitDiscountRate?: number;
  readonly lifetimeRecruitedCount?: number;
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
  readonly bronzeVillagers?: readonly VillagerLike[];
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
  readonly ironVillagers?: readonly VillagerLike[];
  readonly playerCoins: number;
  readonly role: unknown;
  readonly era?: CivilizationEra;
  readonly recruitDiscountRate?: number;
  readonly lifetimeRecruitedCount?: number;
}

export interface EvaluateRecruitmentInput {
  readonly caveBuilding?: BuildingInstance;
  readonly villagers?: readonly VillagerLike[];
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
 * Finds the active Dwelling instance meeting the level gate for `era` (data-driven via VILLAGER_ERA_REGISTRY).
 */
export function findDwellingForEra(
  buildings: readonly BuildingInstance[],
  era: CivilizationEra,
  jobs?: readonly ConstructionJob[] | null
): BuildingInstance | undefined {
  const spec = VILLAGER_ERA_REGISTRY[era];
  if (!spec) {
    return undefined;
  }
  const legacyId = LEGACY_DWELLING_IDS_BY_ERA[era];
  for (const building of buildings) {
    if (isBuildingUnderConstruction(building.id, jobs)) {
      continue;
    }
    if (
      building.definitionId === VILLAGE_DWELLING_DEFINITION_ID &&
      building.level >= spec.dwellingMinLevel
    ) {
      return building;
    }
    if (legacyId && building.definitionId === legacyId) {
      return building;
    }
  }
  return undefined;
}

/**
 * Calculates Era-specific villager capacity granted by a Dwelling instance via VILLAGER_ERA_REGISTRY.
 */
export function getVillagerCapacityForEra(
  dwelling: (Pick<BuildingInstance, 'level'> & { readonly definitionId?: string }) | null | undefined,
  era: CivilizationEra
): number {
  if (
    !dwelling ||
    typeof dwelling.level !== 'number' ||
    !Number.isInteger(dwelling.level) ||
    dwelling.level < 1
  ) {
    return 0;
  }
  const spec = VILLAGER_ERA_REGISTRY[era];
  if (!spec) {
    return 0;
  }
  const bandWidth = Math.max(1, spec.dwellingMaxLevel - spec.dwellingMinLevel + 1);
  const legacyId = LEGACY_DWELLING_IDS_BY_ERA[era];
  const tierLevels =
    legacyId && dwelling.definitionId === legacyId
      ? Math.min(dwelling.level, bandWidth)
      : Math.max(0, Math.min(dwelling.level - (spec.dwellingMinLevel - 1), bandWidth));
  if (Array.isArray(spec.slotsPerLevelSchedule) && spec.slotsPerLevelSchedule.length > 0) {
    let total = 0;
    for (let i = 0; i < tierLevels; i += 1) {
      total += spec.slotsPerLevelSchedule[i] ?? spec.slotsPerLevel;
    }
    return total;
  }
  return tierLevels * spec.slotsPerLevel;
}

/**
 * Calculates the Focus Coins cost to recruit the next villager of `era` given `currentEraCount`.
 */
export function getVillagerRecruitCostForEra(
  era: CivilizationEra,
  currentEraCount: number
): number {
  const spec = VILLAGER_ERA_REGISTRY[era] ?? VILLAGER_ERA_REGISTRY.STONE_AGE!;
  const count =
    typeof currentEraCount === 'number' &&
    Number.isFinite(currentEraCount) &&
    currentEraCount >= 0
      ? Math.floor(currentEraCount)
      : 0;
  return Math.round(spec.baseCost * Math.pow(spec.costRatio, count));
}

/**
 * Unified data-driven recruitment evaluator backed by VILLAGER_ERA_REGISTRY.
 * Emits unified reason codes (`CIV_VILLAGER_ERA_LOCKED`, `CIV_NO_DWELLING_FOR_ERA`, etc.).
 */
export function evaluateVillagerRecruitmentForEra(
  input: EvaluateVillagerRecruitmentForEraInput
): UnifiedRecruitEvaluationResult {
  const {
    role,
    currentEra,
    buildings,
    dwellingBuilding,
    villagers = [],
    jobs,
    founderRole,
    playerCoins,
    recruitDiscountRate = 0,
    lifetimeRecruitedCount,
  } = input;

  const targetEra = getVillagerRoleEra(role);
  const spec = targetEra ? VILLAGER_ERA_REGISTRY[targetEra] : undefined;
  const safeDiscount =
    typeof recruitDiscountRate === 'number' && Number.isFinite(recruitDiscountRate)
      ? Math.min(1, Math.max(0, recruitDiscountRate))
      : 0;

  if (!isAnyVillagerRole(role) || !targetEra || !spec) {
    return {
      canRecruit: false,
      reason: 'CIV_INVALID_VILLAGER_ROLE',
      baseCost: VILLAGER_BASE_RECRUIT_COST,
      discountRate: safeDiscount,
      cost: applyLocalRecruitDiscount(VILLAGER_BASE_RECRUIT_COST, safeDiscount),
      capacity: 0,
      currentCount: 0,
      roleCount: 0,
      roleCap: null,
    };
  }

  const eraVillagers = getVillagersForEra(villagers, targetEra);
  const currentCount = eraVillagers.length;
  const roleCount = eraVillagers.filter((v) => v.role === role).length;
  const paidForCost = Math.max(
    currentCount,
    typeof lifetimeRecruitedCount === 'number' &&
      Number.isFinite(lifetimeRecruitedCount) &&
      lifetimeRecruitedCount >= 0
      ? Math.floor(lifetimeRecruitedCount)
      : currentCount
  );
  const totalForCost =
    paidForCost + (spec.founderCountsForCost && founderRole && isVillagerRole(founderRole) ? 1 : 0);
  const baseCost = getVillagerRecruitCostForEra(targetEra, totalForCost);
  const cost = applyLocalRecruitDiscount(baseCost, safeDiscount);
  const resolvedDwelling =
    dwellingBuilding ?? (Array.isArray(buildings) ? findDwellingForEra(buildings, targetEra, jobs) : undefined);
  const capacity = getVillagerCapacityForEra(resolvedDwelling, targetEra);

  if (currentEra !== undefined && currentEra !== targetEra) {
    return {
      canRecruit: false,
      reason: 'CIV_VILLAGER_ERA_LOCKED',
      targetEra,
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity: resolvedDwelling ? capacity : 0,
      currentCount,
      roleCount,
      roleCap: spec.maxPerRole,
    };
  }

  if (!resolvedDwelling || capacity <= 0) {
    return {
      canRecruit: false,
      reason: 'CIV_NO_DWELLING_FOR_ERA',
      targetEra,
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity: 0,
      currentCount,
      roleCount,
      roleCap: spec.maxPerRole,
    };
  }

  if (currentCount >= capacity) {
    return {
      canRecruit: false,
      reason: 'CIV_VILLAGER_CAPACITY_REACHED',
      targetEra,
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity,
      currentCount,
      roleCount,
      roleCap: spec.maxPerRole,
    };
  }

  if (spec.maxPerRole !== null && roleCount >= spec.maxPerRole) {
    return {
      canRecruit: false,
      reason: 'CIV_VILLAGER_ROLE_CAP_REACHED',
      targetEra,
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity,
      currentCount,
      roleCount,
      roleCap: spec.maxPerRole,
    };
  }

  if (typeof playerCoins !== 'number' || !Number.isFinite(playerCoins) || playerCoins < cost) {
    const safeBalance =
      typeof playerCoins === 'number' && Number.isFinite(playerCoins) ? playerCoins : 0;
    return {
      canRecruit: false,
      reason: 'CIV_VILLAGER_INSUFFICIENT_COINS',
      targetEra,
      baseCost,
      discountRate: safeDiscount,
      cost,
      capacity,
      currentCount,
      roleCount,
      roleCap: spec.maxPerRole,
      shortfallCoins: Math.max(0, cost - safeBalance),
    };
  }

  return {
    canRecruit: true,
    targetEra,
    baseCost,
    discountRate: safeDiscount,
    cost,
    capacity,
    currentCount,
    roleCount,
    roleCap: spec.maxPerRole,
  };
}

export function applyVillagerRecruitment(
  villagers: readonly Villager[],
  newVillager: Villager
): readonly Villager[] {
  return [...villagers, newVillager];
}

// --- Compatibility wrappers delegating to VILLAGER_ERA_REGISTRY ---

export function findVillageCave(
  buildings: readonly BuildingInstance[],
  jobs?: readonly ConstructionJob[] | null
): BuildingInstance | undefined {
  return findDwellingForEra(buildings, 'STONE_AGE', jobs);
}

export function getVillagerCapacity(
  caveBuilding: Pick<BuildingInstance, 'level'> | null | undefined
): number {
  return getVillagerCapacityForEra(caveBuilding, 'STONE_AGE');
}

export function getVillagerRecruitCost(currentVillagerCount: number): number {
  return getVillagerRecruitCostForEra('STONE_AGE', currentVillagerCount);
}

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
  const stoneVillagers = getVillagersForEra(villagers, 'STONE_AGE');
  const currentCount = stoneVillagers.length;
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

export function applyRecruitment(
  villagers: readonly Villager[],
  newVillager: VillagerLike
): readonly Villager[] {
  return [
    ...villagers,
    {
      ...newVillager,
      era: resolveVillagerEra(newVillager),
    },
  ];
}

export function findBronzeLonghouse(
  buildings: readonly BuildingInstance[],
  jobs?: readonly ConstructionJob[] | null
): BuildingInstance | undefined {
  return findDwellingForEra(buildings, 'BRONZE_AGE', jobs);
}

export function getBronzeVillagerCapacity(
  longhouseBuilding: (Pick<BuildingInstance, 'level'> & { readonly definitionId?: string }) | null | undefined
): number {
  return getVillagerCapacityForEra(longhouseBuilding, 'BRONZE_AGE');
}

export function getBronzeVillagerRecruitCost(currentBronzeCount: number): number {
  return getVillagerRecruitCostForEra('BRONZE_AGE', currentBronzeCount);
}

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
  const bronzePool = getVillagersForEra(bronzeVillagers, 'BRONZE_AGE');
  const currentCount = bronzePool.length;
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

  const roleCount = bronzePool.filter((v) => v.role === role).length;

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

export function findIronHall(
  buildings: readonly BuildingInstance[],
  jobs?: readonly ConstructionJob[] | null
): BuildingInstance | undefined {
  return findDwellingForEra(buildings, 'IRON_AGE', jobs);
}

export function getIronVillagerCapacity(
  ironHallBuilding: (Pick<BuildingInstance, 'level'> & { readonly definitionId?: string }) | null | undefined
): number {
  return getVillagerCapacityForEra(ironHallBuilding, 'IRON_AGE');
}

export function getIronVillagerRecruitCost(currentIronCount: number): number {
  return getVillagerRecruitCostForEra('IRON_AGE', currentIronCount);
}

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
  const ironPool = getVillagersForEra(ironVillagers, 'IRON_AGE');
  const currentCount = ironPool.length;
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

  const roleCount = ironPool.filter((v) => v.role === role).length;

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
  villagers: readonly VillagerLike[],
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
  readonly isFounder: boolean;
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
  const targetEraIdx = getEraIndex(targetEra);
  const priorRefs: PriorEraVillagerRef[] = [];

  const list = Array.isArray(state.villagers) ? state.villagers : [];
  list.forEach((v, idx) => {
    const vEra = resolveVillagerEra(v);
    const vEraIdx = getEraIndex(vEra);
    if (targetEraIdx > 0 && vEraIdx !== -1 && vEraIdx < targetEraIdx) {
      priorRefs.push({
        isFounder: false,
        index: idx,
        id: v.id,
        sortMinutes: v.recruitedAtFocusMinutes ?? v.recruitedAt ?? 0,
        recruitedAt: v.recruitedAt ?? 0,
        graceStartedAtFocusMinutes: v.graceStartedAtFocusMinutes ?? null,
        retiresAtFocusMinutes: v.retiresAtFocusMinutes ?? null,
      });
    }
  });

  if (targetEra !== 'STONE_AGE' && !state.founderRetired && state.founderRole && isVillagerRole(state.founderRole)) {
    priorRefs.push({
      isFounder: true,
      index: -1,
      id: FOUNDER_VILLAGER_ID,
      sortMinutes: state.founderLifecycle?.recruitedAtFocusMinutes ?? 0,
      recruitedAt: 0,
      graceStartedAtFocusMinutes: state.founderLifecycle?.graceStartedAtFocusMinutes ?? null,
      retiresAtFocusMinutes: state.founderLifecycle?.retiresAtFocusMinutes ?? null,
    });
  }

  priorRefs.sort((a, b) => {
    if (a.isFounder !== b.isFounder) {
      return a.isFounder ? 1 : -1; // Founder ALWAYS last
    }
    if (a.sortMinutes !== b.sortMinutes) {
      return a.sortMinutes - b.sortMinutes;
    }
    if (a.recruitedAt !== b.recruitedAt) {
      return a.recruitedAt - b.recruitedAt;
    }
    return a.id.localeCompare(b.id);
  });

  const nextVillagers: Villager[] = list.map((v) => ({
    ...v,
    era: resolveVillagerEra(v),
  }));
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

    if (entry.isFounder) {
      nextFounderLifecycle = {
        recruitedAtFocusMinutes: state.founderLifecycle?.recruitedAtFocusMinutes ?? 0,
        graceStartedAtFocusMinutes: nextGraceStart,
        retiresAtFocusMinutes: nextRetireAt,
      };
    } else if (entry.index >= 0 && entry.index < nextVillagers.length) {
      nextVillagers[entry.index] = {
        ...nextVillagers[entry.index],
        graceStartedAtFocusMinutes: nextGraceStart,
        retiresAtFocusMinutes: nextRetireAt,
      };
    }
  });

  const existingHistory = normalizeRecruitedHistory(state.recruitedHistory);
  const countsByEra: Partial<Record<CivilizationEra, number>> = { ...existingHistory };
  for (const era of CIVILIZATION_ERAS) {
    const eraCount = nextVillagers.filter((v) => v.era === era).length;
    if (eraCount > 0 || countsByEra[era] !== undefined) {
      countsByEra[era] = Math.max(countsByEra[era] ?? 0, eraCount);
    }
  }

  const eraAdvancedAtMinutes: Partial<Record<CivilizationEra, number>> = {
    ...(state.eraAdvancedAtMinutes ?? {}),
    [targetEra]: nowMinutes,
  };

  return {
    ...state,
    villagers: nextVillagers,
    founderRetired: Boolean(state.founderRetired),
    founderLifecycle: nextFounderLifecycle,
    recruitedHistory: countsByEra,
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

  const list = Array.isArray(state.villagers) ? state.villagers : [];
  const preCountByEra: Partial<Record<CivilizationEra, number>> = {};
  const nextVillagers: Villager[] = [];
  for (const v of list) {
    const vEra = resolveVillagerEra(v);
    preCountByEra[vEra] = (preCountByEra[vEra] ?? 0) + 1;
    if (isExpired(v)) {
      retired.push({
        id: v.id,
        role: v.role,
        era: vEra,
        retiredAtFocusMinutes: safeMinutes,
      });
    } else {
      nextVillagers.push({ ...v, era: vEra });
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

  const existingHistory = normalizeRecruitedHistory(state.recruitedHistory);
  const recruitedHistory: RecruitedHistory = { ...existingHistory };
  for (const era of CIVILIZATION_ERAS) {
    const count = preCountByEra[era] ?? 0;
    if (count > 0 || recruitedHistory[era] !== undefined) {
      recruitedHistory[era] = Math.max(recruitedHistory[era] ?? 0, count);
    }
  }

  const mergedRecent = [...(state.recentRetirements ?? []), ...retired].slice(
    -MAX_RECENT_RETIREMENTS
  );

  return {
    state: {
      ...state,
      villagers: nextVillagers,
      founderRetired: nextFounderRetired,
      recruitedHistory,
      recentRetirements: mergedRecent,
    },
    retired,
  };
}
