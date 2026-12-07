/**
 * Pure Civilization Building Upgrade, Demolish Refund & Placement Limit Engine.
 * Milestone 5C-1: Building Upgrades (UPGRADE_BUILDING)
 *
 * Rules:
 * - Deterministic pure functions (zero Date.now(), zero Math.random(), zero I/O).
 * - Only ECONOMY_EFFECT buildings can be upgraded (COIN_BONUS scales as rate * level).
 * - DECORATIVE and FOCUS_SUPPORT keep their non-upgradable behavior.
 * - Required Player Level for L -> L+1: definition.unlockRequirements.minPlayerLevel + L * BUILDING_UPGRADE_PLAYER_LEVEL_STEP.
 * - Demolish refunds BUILDING_DEMOLISH_REFUND_RATE (50%) of total Coins spent (baseCost + upgrades).
 * Placed ECONOMY_EFFECT buildings are capped per building type (e.g. Foraging Post, Primitive Granary) at MAX_ECONOMY_EFFECT_BUILDINGS.
 */

import {
  BUILDING_DEMOLISH_REFUND_RATE,
  BUILDING_UPGRADE_PLAYER_LEVEL_STEP,
  MAX_BRONZE_APIARY_BUILDINGS,
  MAX_BRONZE_ECONOMY_EFFECT_BUILDINGS,
  MAX_BRONZE_LONGHOUSE_BUILDINGS,
  MAX_BRONZE_SCRIBE_HALL_BUILDINGS,
  MAX_BRONZE_TOWN_HALL_BUILDINGS,
  MAX_BRONZE_WATCHTOWER_BUILDINGS,
  MAX_CAMPFIRE_BUILDINGS,
  MAX_ECONOMY_EFFECT_BUILDINGS,
  MAX_ELDER_HUT_BUILDINGS,
  MAX_IRON_AQUEDUCT_BUILDINGS,
  MAX_IRON_CHRONICLE_ARCHIVE_BUILDINGS,
  MAX_IRON_ECONOMY_EFFECT_BUILDINGS,
  MAX_IRON_HALL_BUILDINGS,
  MAX_IRON_MILESTONE_ARCH_BUILDINGS,
  MAX_IRON_SENATE_BUILDINGS,
  MAX_TOTEM_BUILDINGS,
  MAX_VILLAGE_CAVES,
} from './constants.ts';
import {
  BuildingCategory,
  BuildingDefinition,
  BuildingInstance,
  CIVILIZATION_ERAS,
  CivilizationEra,
  isEraUnlocked,
} from './buildingTypes.ts';
import {
  calculateUpgradeCost,
  getBuildingDefinition,
  getLineTotalEffectAtLevel,
} from './buildingCatalog.ts';
import {
  CivilizationEffectSummary,
  getEffectiveUpgradeCostDiscountRate,
} from './civilizationBonusHelper.ts';
import { getEffectiveMaxLevel } from './eraRules.ts';
import { applyCostDiscount } from './villagerBuffs.ts';
import {
  ConstructionJob,
  getEffectiveTargetLevel,
  getUpgradeJobSpec,
  isBuildingUnderConstruction,
} from './jobs.ts';

export type UpgradeFailureReason =
  | 'BUILDING_NOT_FOUND'
  | 'BUILDING_UNDER_CONSTRUCTION'
  | 'NON_UPGRADEABLE_CATEGORY'
  | 'BUILDING_MAX_LEVEL'
  | 'ERA_LOCKED'
  | 'LEVEL_MISMATCH'
  | 'PLAYER_LEVEL_REQUIRED'
  | 'NOT_ENOUGH_VILLAGERS'
  | 'INSUFFICIENT_COINS'
  | 'INVALID_STATE';

export interface BuildingUpgradeEvaluation {
  readonly canUpgrade: boolean;
  readonly reason: UpgradeFailureReason | null;
  readonly currentLevel: number;
  readonly nextLevel: number | null;
  readonly maxLevel: number;
  readonly isCategoryUpgradeable: boolean;
  readonly baseCost: number;
  readonly discountRate: number;
  readonly cost: number;
  readonly requiredPlayerLevel: number;
  readonly shortfallCoins: number;
  readonly currentCoinBonusRate: number;
  readonly nextCoinBonusRate: number;
}

export interface EconomyPlacementLimitCheck {
  readonly allowed: boolean;
  readonly limit: number | null;
  readonly currentCount: number;
}

/**
 * Only ECONOMY_EFFECT categories scale generically by category.
 * Unified multi-effect lines (`lineEffects.length > 0`) and housing lines are checked
 * via `isBuildingDefinitionUpgradeable`.
 */
export function isBuildingCategoryUpgradeable(category: BuildingCategory): boolean {
  return category === 'ECONOMY_EFFECT';
}

/**
 * Determines whether a specific building definition can be upgraded.
 * Includes ECONOMY_EFFECT buildings, any unified building line carrying `lineEffects`,
 * and housing definitions.
 */
export function isBuildingDefinitionUpgradeable(
  definition: Pick<BuildingDefinition, 'id' | 'category' | 'lineEffects'>
): boolean {
  return (
    isBuildingCategoryUpgradeable(definition.category) ||
    (Array.isArray(definition.lineEffects) && definition.lineEffects.length > 0) ||
    definition.id === 'line_dwelling' ||
    definition.id === 'stone_age_study_cave' ||
    definition.id === 'bronze_longhouse' ||
    definition.id === 'iron_hall'
  );
}

/**
 * Returns the maximum number of active instances allowed per building type (under optional `era`),
 * or null when unlimited.
 */
export function getBuildingPlacementLimit(
  definition: Pick<BuildingDefinition, 'id' | 'category' | 'buildLimitByEra' | 'unlockEra'> & {
    readonly era?: CivilizationEra;
  },
  era?: CivilizationEra
): number | null {
  if (definition.buildLimitByEra) {
    const targetEra = era ?? definition.unlockEra ?? definition.era ?? 'STONE_AGE';
    const byEra = definition.buildLimitByEra[targetEra];
    if (typeof byEra === 'number' && Number.isFinite(byEra)) {
      return Math.max(0, Math.floor(byEra));
    }
    const unlockEra = definition.unlockEra ?? definition.era;
    if (unlockEra && isEraUnlocked(targetEra, unlockEra)) {
      const ironLimit = definition.buildLimitByEra.IRON_AGE;
      if (typeof ironLimit === 'number' && Number.isFinite(ironLimit)) {
        return Math.max(0, Math.floor(ironLimit));
      }
      const bronzeLimit = definition.buildLimitByEra.BRONZE_AGE;
      if (typeof bronzeLimit === 'number' && Number.isFinite(bronzeLimit)) {
        return Math.max(0, Math.floor(bronzeLimit));
      }
    }
    return 0;
  }

  switch (definition.id) {
    case 'line_hearth':
    case 'stone_age_campfire':
      return MAX_CAMPFIRE_BUILDINGS;
    case 'line_monument':
    case 'stone_age_totem':
      return MAX_TOTEM_BUILDINGS;
    case 'line_wisdom':
    case 'stone_age_elder_hut':
      return MAX_ELDER_HUT_BUILDINGS;
    case 'line_dwelling':
    case 'stone_age_study_cave':
      return MAX_VILLAGE_CAVES;
    case 'bronze_apiary':
      return MAX_BRONZE_APIARY_BUILDINGS;
    case 'bronze_watchtower':
      return MAX_BRONZE_WATCHTOWER_BUILDINGS;
    case 'bronze_longhouse':
      return MAX_BRONZE_LONGHOUSE_BUILDINGS;
    case 'bronze_scribe_hall':
      return MAX_BRONZE_SCRIBE_HALL_BUILDINGS;
    case 'bronze_town_hall':
      return MAX_BRONZE_TOWN_HALL_BUILDINGS;
    case 'iron_aqueduct':
      return MAX_IRON_AQUEDUCT_BUILDINGS;
    case 'iron_milestone_arch':
      return MAX_IRON_MILESTONE_ARCH_BUILDINGS;
    case 'iron_hall':
      return MAX_IRON_HALL_BUILDINGS;
    case 'iron_chronicle_archive':
      return MAX_IRON_CHRONICLE_ARCHIVE_BUILDINGS;
    case 'iron_senate':
      return MAX_IRON_SENATE_BUILDINGS;
    default:
      if (definition.category === 'ECONOMY_EFFECT') {
        const isIron = definition.era === 'IRON_AGE' || definition.id.startsWith('iron_');
        if (isIron) {
          return MAX_IRON_ECONOMY_EFFECT_BUILDINGS;
        }
        const isBronze =
          definition.era === 'BRONZE_AGE' || definition.id.startsWith('bronze_');
        return isBronze ? MAX_BRONZE_ECONOMY_EFFECT_BUILDINGS : MAX_ECONOMY_EFFECT_BUILDINGS;
      }
      return null;
  }
}

/**
 * Counts active building instances of a specific building definition ID on the map.
 */
export function getPlacedBuildingCountByDefinition(
  definitionId: string,
  buildings: readonly BuildingInstance[]
): number {
  let count = 0;
  for (const b of buildings) {
    if (b.definitionId === definitionId) {
      count += 1;
    }
  }
  return count;
}

/**
 * Counts total active ECONOMY_EFFECT building instances on the map.
 */
export function getPlacedEconomyBuildingsCount(
  buildings: readonly BuildingInstance[],
  resolveDef: (definitionId: string) => BuildingDefinition | undefined = getBuildingDefinition
): number {
  let count = 0;
  for (const b of buildings) {
    const def = resolveDef(b.definitionId);
    if (def && def.category === 'ECONOMY_EFFECT') {
      count += 1;
    }
  }
  return count;
}

/**
 * Checks whether another instance of `definition` may be placed given `existingBuildings`,
 * counting per building type (`definition.id`) independently.
 */
export function canPlaceAnotherBuildingOfCategory(
  definition: Pick<BuildingDefinition, 'id' | 'category' | 'buildLimitByEra' | 'unlockEra'> & {
    readonly era?: CivilizationEra;
  },
  existingBuildings: readonly BuildingInstance[],
  era?: CivilizationEra
): EconomyPlacementLimitCheck {
  const limit = getBuildingPlacementLimit(definition, era);
  if (limit === null) {
    return { allowed: true, limit: null, currentCount: 0 };
  }
  const currentCount = getPlacedBuildingCountByDefinition(definition.id, existingBuildings);
  return {
    allowed: currentCount < limit,
    limit,
    currentCount,
  };
}

/**
 * Required Player Level to upgrade a building from `currentLevel` to `currentLevel + 1`.
 */
export function getBuildingUpgradeRequiredPlayerLevel(
  definition: Pick<BuildingDefinition, 'unlockRequirements'>,
  currentLevel: number
): number {
  if (!Number.isInteger(currentLevel) || currentLevel < 1) {
    return definition.unlockRequirements.minPlayerLevel;
  }
  return (
    definition.unlockRequirements.minPlayerLevel +
    currentLevel * BUILDING_UPGRADE_PLAYER_LEVEL_STEP
  );
}

/**
 * Computes additive CoinBonus rate (e.g. 0.065 = +6.5%) provided by `definition` at `level`.
 * Uses cumulative `lineEffects` COIN_BONUS curve when available, else `effect.rate * level`.
 */
export function getBuildingCoinBonusRateAtLevel(
  definition: Pick<BuildingDefinition, 'effects' | 'lineEffects'>,
  level: number
): number {
  if (!Number.isInteger(level) || level < 1) {
    return 0;
  }
  let total = 0;
  if (Array.isArray(definition.lineEffects) && definition.lineEffects.length > 0) {
    for (const eff of definition.lineEffects) {
      if (eff.lane === 'COIN_BONUS') {
        total += getLineTotalEffectAtLevel(eff, level);
      }
    }
    return Math.round(total * 1_000_000) / 1_000_000;
  }
  for (const effect of definition.effects) {
    if (effect.type === 'COIN_BONUS' && Number.isFinite(effect.rate) && effect.rate > 0) {
      total += effect.rate * level;
    }
  }
  return Math.round(total * 1_000_000) / 1_000_000;
}

/**
 * Computes total Focus Coins invested into a building at `level` (baseCost + upgrades 1..level-1),
 * clamped against `definition.maxLevel` across all eras.
 */
export function calculateTotalBuildingCoinsSpent(
  definition: BuildingDefinition,
  level: number
): number {
  if (!Number.isInteger(level) || level < 1) {
    return 0;
  }
  const maxAllowed =
    typeof definition.maxLevel === 'number' && Number.isFinite(definition.maxLevel) && definition.maxLevel >= 1
      ? Math.floor(definition.maxLevel)
      : getEffectiveMaxLevel(definition, definition.era);
  const clampedLevel = Math.min(level, maxAllowed);
  let total = definition.baseCost;
  for (let lvl = 1; lvl < clampedLevel; lvl += 1) {
    total += calculateUpgradeCost(definition, lvl);
  }
  return total;
}

export interface DemolishRefundOptions {
  readonly placeJob?: Pick<ConstructionJob, 'paidCoins'>;
  readonly upgradeJobs?: readonly Pick<ConstructionJob, 'paidCoins'>[];
}

/**
 * Computes exact Coins refunded (50%) when demolishing a building at `level`
 * or cancelling/demolishing an under-construction / queued-upgrade building.
 */
export function calculateBuildingDemolishRefund(
  definition: BuildingDefinition | undefined,
  level: number,
  options?: DemolishRefundOptions
): number {
  if (!definition) {
    return 0;
  }
  if (options?.placeJob) {
    const placePaid =
      typeof options.placeJob.paidCoins === 'number' &&
      Number.isFinite(options.placeJob.paidCoins) &&
      options.placeJob.paidCoins > 0
        ? options.placeJob.paidCoins
        : 0;
    return placePaid * BUILDING_DEMOLISH_REFUND_RATE;
  }
  const spent = calculateTotalBuildingCoinsSpent(definition, level);
  const queuedUpgradeSpent = Array.isArray(options?.upgradeJobs)
    ? options.upgradeJobs.reduce(
        (sum, job) =>
          sum +
          (typeof job.paidCoins === 'number' && Number.isFinite(job.paidCoins) && job.paidCoins > 0
            ? job.paidCoins
            : 0),
        0
      )
    : 0;
  return (spent + queuedUpgradeSpent) * BUILDING_DEMOLISH_REFUND_RATE;
}

function isBuildingEraUnlockedForUpgrade(
  currentEra: CivilizationEra,
  buildingEra: CivilizationEra
): boolean {
  const currentIdx = CIVILIZATION_ERAS.indexOf(currentEra);
  const buildingIdx = CIVILIZATION_ERAS.indexOf(buildingEra);
  if (currentIdx === -1 || buildingIdx === -1) {
    return false;
  }
  return currentIdx >= buildingIdx;
}

export interface EvaluateBuildingUpgradeInput {
  readonly instance: BuildingInstance | undefined;
  readonly definition: BuildingDefinition | undefined;
  readonly currentEra: CivilizationEra;
  readonly playerLevel: number;
  readonly playerCoins: number;
  readonly expectedLevel?: number;
  readonly upgradeDiscountRate?: number;
  readonly effectSummary?: Pick<
    CivilizationEffectSummary,
    'upgradeCostDiscount' | 'upgradeCostDiscountWithIronHeavy'
  >;
  readonly jobs?: readonly ConstructionJob[];
  readonly totalVillagers?: number;
}

/**
 * Pure evaluator checking all invariants and gates for upgrading a placed building.
 */
export function evaluateBuildingUpgrade(
  input: EvaluateBuildingUpgradeInput
): BuildingUpgradeEvaluation {
  const {
    instance,
    definition,
    currentEra,
    playerLevel,
    playerCoins,
    expectedLevel,
    upgradeDiscountRate = 0,
    effectSummary,
    jobs,
    totalVillagers,
  } = input;

  const fallbackDiscountRate =
    typeof upgradeDiscountRate === 'number' && Number.isFinite(upgradeDiscountRate)
      ? Math.min(1, Math.max(0, upgradeDiscountRate))
      : 0;

  if (!instance || !definition) {
    return {
      canUpgrade: false,
      reason: 'BUILDING_NOT_FOUND',
      currentLevel: instance?.level ?? 0,
      nextLevel: null,
      maxLevel: definition ? getEffectiveMaxLevel(definition, currentEra) : 0,
      isCategoryUpgradeable: false,
      baseCost: 0,
      discountRate: fallbackDiscountRate,
      cost: 0,
      requiredPlayerLevel: 0,
      shortfallCoins: 0,
      currentCoinBonusRate: 0,
      nextCoinBonusRate: 0,
    };
  }

  const effectiveMaxLevel = getEffectiveMaxLevel(definition, currentEra);
  const isCategoryUpgradeable = isBuildingDefinitionUpgradeable(definition);
  const fromLevel = instance && Number.isInteger(instance.level)
    ? getEffectiveTargetLevel(instance, jobs)
    : instance?.level ?? 0;
  const currentCoinBonusRate = getBuildingCoinBonusRateAtLevel(definition, fromLevel);
  const rawComputedDiscount = effectSummary
    ? getEffectiveUpgradeCostDiscountRate(effectSummary, fromLevel + 1)
    : fallbackDiscountRate;
  const safeDiscountRate =
    typeof rawComputedDiscount === 'number' && Number.isFinite(rawComputedDiscount)
      ? Math.min(1, Math.max(0, rawComputedDiscount))
      : 0;

  if (!Number.isInteger(instance.level) || instance.level < 1) {
    return {
      canUpgrade: false,
      reason: 'INVALID_STATE',
      currentLevel: instance.level,
      nextLevel: null,
      maxLevel: effectiveMaxLevel,
      isCategoryUpgradeable,
      baseCost: 0,
      discountRate: safeDiscountRate,
      cost: 0,
      requiredPlayerLevel: definition.unlockRequirements.minPlayerLevel,
      shortfallCoins: 0,
      currentCoinBonusRate: 0,
      nextCoinBonusRate: 0,
    };
  }

  if (isBuildingUnderConstruction(instance.id, jobs)) {
    return {
      canUpgrade: false,
      reason: 'BUILDING_UNDER_CONSTRUCTION',
      currentLevel: fromLevel,
      nextLevel: null,
      maxLevel: effectiveMaxLevel,
      isCategoryUpgradeable,
      baseCost: 0,
      discountRate: safeDiscountRate,
      cost: 0,
      requiredPlayerLevel: definition.unlockRequirements.minPlayerLevel,
      shortfallCoins: 0,
      currentCoinBonusRate,
      nextCoinBonusRate: currentCoinBonusRate,
    };
  }

  if (expectedLevel !== undefined && fromLevel !== expectedLevel) {
    return {
      canUpgrade: false,
      reason: 'LEVEL_MISMATCH',
      currentLevel: fromLevel,
      nextLevel: null,
      maxLevel: effectiveMaxLevel,
      isCategoryUpgradeable,
      baseCost: 0,
      discountRate: safeDiscountRate,
      cost: 0,
      requiredPlayerLevel: getBuildingUpgradeRequiredPlayerLevel(definition, fromLevel),
      shortfallCoins: 0,
      currentCoinBonusRate,
      nextCoinBonusRate: currentCoinBonusRate,
    };
  }

  if (!isCategoryUpgradeable) {
    return {
      canUpgrade: false,
      reason: 'NON_UPGRADEABLE_CATEGORY',
      currentLevel: fromLevel,
      nextLevel: null,
      maxLevel: effectiveMaxLevel,
      isCategoryUpgradeable: false,
      baseCost: 0,
      discountRate: safeDiscountRate,
      cost: 0,
      requiredPlayerLevel: definition.unlockRequirements.minPlayerLevel,
      shortfallCoins: 0,
      currentCoinBonusRate,
      nextCoinBonusRate: currentCoinBonusRate,
    };
  }

  const unlockEra = definition.unlockEra ?? definition.era;
  if (!isBuildingEraUnlockedForUpgrade(currentEra, unlockEra)) {
    const nextLevelLocked = fromLevel + 1;
    const baseCostLocked = calculateUpgradeCost(definition, fromLevel);
    const costLocked = baseCostLocked > 0 ? applyCostDiscount(baseCostLocked, safeDiscountRate) : 0;
    const requiredPlayerLevelLocked = getBuildingUpgradeRequiredPlayerLevel(definition, fromLevel);
    const nextCoinBonusRateLocked = getBuildingCoinBonusRateAtLevel(definition, nextLevelLocked);
    return {
      canUpgrade: false,
      reason: 'ERA_LOCKED',
      currentLevel: fromLevel,
      nextLevel: nextLevelLocked,
      maxLevel: effectiveMaxLevel,
      isCategoryUpgradeable: true,
      baseCost: baseCostLocked,
      discountRate: safeDiscountRate,
      cost: costLocked,
      requiredPlayerLevel: requiredPlayerLevelLocked,
      shortfallCoins: playerCoins < costLocked ? Math.max(0, costLocked - playerCoins) : 0,
      currentCoinBonusRate,
      nextCoinBonusRate: nextCoinBonusRateLocked,
    };
  }

  if (fromLevel >= effectiveMaxLevel) {
    return {
      canUpgrade: false,
      reason: 'BUILDING_MAX_LEVEL',
      currentLevel: fromLevel,
      nextLevel: null,
      maxLevel: effectiveMaxLevel,
      isCategoryUpgradeable: true,
      baseCost: 0,
      discountRate: safeDiscountRate,
      cost: 0,
      requiredPlayerLevel: definition.unlockRequirements.minPlayerLevel,
      shortfallCoins: 0,
      currentCoinBonusRate,
      nextCoinBonusRate: currentCoinBonusRate,
    };
  }

  const nextLevel = fromLevel + 1;
  const baseCost = calculateUpgradeCost(definition, fromLevel);
  const cost = baseCost > 0 ? applyCostDiscount(baseCost, safeDiscountRate) : 0;
  const requiredPlayerLevel = getBuildingUpgradeRequiredPlayerLevel(definition, fromLevel);
  const nextCoinBonusRate = getBuildingCoinBonusRateAtLevel(definition, nextLevel);
  const shortfallCoins = playerCoins < cost ? Math.max(0, cost - playerCoins) : 0;

  if (!Number.isFinite(playerLevel) || playerLevel < requiredPlayerLevel) {
    return {
      canUpgrade: false,
      reason: 'PLAYER_LEVEL_REQUIRED',
      currentLevel: fromLevel,
      nextLevel,
      maxLevel: effectiveMaxLevel,
      isCategoryUpgradeable: true,
      baseCost,
      discountRate: safeDiscountRate,
      cost,
      requiredPlayerLevel,
      shortfallCoins,
      currentCoinBonusRate,
      nextCoinBonusRate,
    };
  }

  if (
    typeof totalVillagers === 'number' &&
    Number.isFinite(totalVillagers) &&
    totalVillagers < getUpgradeJobSpec(fromLevel, definition).crew
  ) {
    return {
      canUpgrade: false,
      reason: 'NOT_ENOUGH_VILLAGERS',
      currentLevel: fromLevel,
      nextLevel,
      maxLevel: effectiveMaxLevel,
      isCategoryUpgradeable: true,
      baseCost,
      discountRate: safeDiscountRate,
      cost,
      requiredPlayerLevel,
      shortfallCoins,
      currentCoinBonusRate,
      nextCoinBonusRate,
    };
  }

  if (!Number.isFinite(playerCoins) || playerCoins < cost) {
    return {
      canUpgrade: false,
      reason: 'INSUFFICIENT_COINS',
      currentLevel: fromLevel,
      nextLevel,
      maxLevel: effectiveMaxLevel,
      isCategoryUpgradeable: true,
      baseCost,
      discountRate: safeDiscountRate,
      cost,
      requiredPlayerLevel,
      shortfallCoins,
      currentCoinBonusRate,
      nextCoinBonusRate,
    };
  }

  return {
    canUpgrade: true,
    reason: null,
    currentLevel: fromLevel,
    nextLevel,
    maxLevel: effectiveMaxLevel,
    isCategoryUpgradeable: true,
    baseCost,
    discountRate: safeDiscountRate,
    cost,
    requiredPlayerLevel,
    shortfallCoins: 0,
    currentCoinBonusRate,
    nextCoinBonusRate,
  };
}

/**
 * Pure applier: returns an immutable upgraded clone of `instance` at `level + 1`.
 */
export function applyBuildingUpgrade(instance: BuildingInstance): BuildingInstance {
  return {
    ...instance,
    level: instance.level + 1,
  };
}

export type BuildingUnlockFailureReason =
  | 'CIV_REQUIRES_LEVEL'
  | 'CIV_REQUIRES_FOCUS_MINUTES'
  | 'CIV_REQUIRES_ERA'
  | 'CIV_REQUIRES_VILLAGERS'
  | 'CIV_REQUIRES_VILLAGER_ROLES'
  | 'CIV_REQUIRES_PREREQUISITE_BUILDING';

export interface EvaluateBuildingUnlockInput {
  readonly definition: BuildingDefinition;
  readonly playerLevel: number;
  readonly lifetimeFocusMinutes: number;
  readonly currentEra: CivilizationEra;
  readonly placedBuildings: readonly BuildingInstance[];
  readonly jobs?: readonly ConstructionJob[] | null;
  readonly villagers?: readonly { readonly role: string }[] | null;
  readonly founderRole?: string | null;
  readonly founderRetired?: boolean | null;
  readonly bronzeVillagers?: readonly { readonly role: string }[] | null;
  readonly ironVillagers?: readonly { readonly role: string }[] | null;
}

export interface BuildingUnlockEvaluation {
  readonly unlocked: boolean;
  readonly reason: BuildingUnlockFailureReason | null;
  readonly levelLocked: boolean;
  readonly focusLocked: boolean;
  readonly eraLocked: boolean;
  readonly villagersLocked: boolean;
  readonly missingRoles: readonly string[];
  readonly missingPrerequisites: readonly string[];
  readonly totalVillagers: number;
  readonly requiredVillagers: number;
}

/**
 * Pure evaluator checking all building unlock gates:
 * minPlayerLevel, minTotalFocusMinutes, minEra, requiredVillagers, requiredRoles,
 * and prerequisiteBuildingIds (must exist on map and NOT be under construction).
 */
export function evaluateBuildingUnlockRequirements(
  input: EvaluateBuildingUnlockInput
): BuildingUnlockEvaluation {
  const {
    definition,
    playerLevel,
    lifetimeFocusMinutes,
    currentEra,
    placedBuildings,
    jobs,
    villagers,
    founderRole,
    founderRetired,
    bronzeVillagers,
    ironVillagers,
  } = input;

  const req = definition.unlockRequirements;
  const levelLocked = playerLevel < req.minPlayerLevel;
  const focusLocked = lifetimeFocusMinutes < req.minTotalFocusMinutes;
  const eraLocked = req.minEra ? !isEraUnlocked(currentEra, req.minEra) : false;

  const validVillagers = Array.isArray(villagers) ? villagers : [];
  const validBronzeVillagers = Array.isArray(bronzeVillagers) ? bronzeVillagers : [];
  const validIronVillagers = Array.isArray(ironVillagers) ? ironVillagers : [];
  const hasActiveFounder =
    !founderRetired && typeof founderRole === 'string' && founderRole.length > 0;
  const totalVillagers =
    validVillagers.length +
    (hasActiveFounder ? 1 : 0) +
    validBronzeVillagers.length +
    validIronVillagers.length;
  const requiredVillagers =
    typeof req.requiredVillagers === 'number' && req.requiredVillagers > 0
      ? req.requiredVillagers
      : 0;
  const villagersLocked = requiredVillagers > 0 && totalVillagers < requiredVillagers;

  const presentRoles = new Set<string>();
  for (const v of validVillagers) {
    if (v && typeof v.role === 'string' && v.role.length > 0) {
      presentRoles.add(v.role);
    }
  }
  for (const v of validBronzeVillagers) {
    if (v && typeof v.role === 'string' && v.role.length > 0) {
      presentRoles.add(v.role);
    }
  }
  for (const v of validIronVillagers) {
    if (v && typeof v.role === 'string' && v.role.length > 0) {
      presentRoles.add(v.role);
    }
  }
  if (hasActiveFounder) {
    presentRoles.add(founderRole!);
  }
  const missingRoles = Array.isArray(req.requiredRoles)
    ? req.requiredRoles.filter((r) => !presentRoles.has(r))
    : [];

  const completedDefIds = new Set<string>();
  for (const b of placedBuildings) {
    if (!b || typeof b.definitionId !== 'string') continue;
    if (isBuildingUnderConstruction(b.id, jobs)) continue;
    completedDefIds.add(b.definitionId);
  }
  const missingPrerequisites = Array.isArray(req.prerequisiteBuildingIds)
    ? req.prerequisiteBuildingIds.filter((id) => !completedDefIds.has(id))
    : [];

  let reason: BuildingUnlockFailureReason | null = null;
  if (levelLocked) {
    reason = 'CIV_REQUIRES_LEVEL';
  } else if (focusLocked) {
    reason = 'CIV_REQUIRES_FOCUS_MINUTES';
  } else if (eraLocked) {
    reason = 'CIV_REQUIRES_ERA';
  } else if (villagersLocked) {
    reason = 'CIV_REQUIRES_VILLAGERS';
  } else if (missingRoles.length > 0) {
    reason = 'CIV_REQUIRES_VILLAGER_ROLES';
  } else if (missingPrerequisites.length > 0) {
    reason = 'CIV_REQUIRES_PREREQUISITE_BUILDING';
  }

  return {
    unlocked: reason === null,
    reason,
    levelLocked,
    focusLocked,
    eraLocked,
    villagersLocked,
    missingRoles,
    missingPrerequisites,
    totalVillagers,
    requiredVillagers,
  };
}
