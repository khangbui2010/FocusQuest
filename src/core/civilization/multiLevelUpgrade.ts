/**
 * Pure Multi-Level Building Upgrade Planner & Atomic Execution Validator (P7.5 / ERA-5d).
 *
 * Guarantees exact 1:1 equivalence with N sequential single-level `evaluateBuildingUpgrade` /
 * `UPGRADE_BUILDING` operations:
 * - Zero new economy discounts or grouped durations.
 * - Preserves per-step discount calculation (including Heavy band Lv.11+ transition),
 *   per-step 360m duration cap, per-step player level gates, and per-step crew requirements.
 * - Zero Date.now(), zero Math.random(), zero I/O.
 */

import {
  calculateUpgradeCost,
  getLineTotalEffectAtLevel,
} from './buildingCatalog.ts';
import {
  BuildingDefinition,
  BuildingInstance,
  CIVILIZATION_ERAS,
  CivilizationEra,
  EffectLane,
  isEraUnlocked,
} from './buildingTypes.ts';
import {
  UpgradeFailureReason,
  getBuildingUpgradeRequiredPlayerLevel,
  isBuildingDefinitionUpgradeable,
} from './buildingUpgrade.ts';
import {
  CivilizationEffectSummary,
  getCivilizationEffectSummary,
  getEffectiveUpgradeCostDiscountRate,
} from './civilizationBonusHelper.ts';
import { CivilizationState } from './civilizationState.ts';
import { MIN_CONSTRUCTION_DURATION_SECONDS } from './constants.ts';
import { getEffectiveMaxLevel } from './eraRules.ts';
import {
  ConstructionJob,
  getEffectiveTargetLevel,
  getUpgradeJobSpec,
  isBuildingUnderConstruction,
} from './jobs.ts';
import { applyCostDiscount, applyDurationDiscount } from './villagerBuffs.ts';
import { getVillagerCapacityForEra } from './villager.ts';

export interface MultiLevelUpgradeStep {
  readonly fromLevel: number;
  readonly targetLevel: number;
  readonly baseCost: number;
  readonly discountRate: number;
  readonly cost: number;
  readonly crewRequired: number;
  readonly baseDurationSeconds: number;
  readonly durationSeconds: number;
  readonly requiredPlayerLevel: number;
  readonly playerLevelMet: boolean;
  readonly villagersMet: boolean;
  readonly cumulativeCost: number;
  readonly cumulativeBaseCost: number;
  readonly cumulativeDurationSeconds: number;
  readonly cumulativeBaseDurationSeconds: number;
  readonly maxCrewRequired: number;
  readonly maxRequiredPlayerLevel: number;
  readonly affordableWithCurrentCoins: boolean;
  readonly gateBlockedReason: 'PLAYER_LEVEL_REQUIRED' | 'NOT_ENOUGH_VILLAGERS' | null;
}

export interface MultiLevelEffectDelta {
  readonly lane: EffectLane;
  readonly labelKey: string;
  readonly beforeLineRaw: number;
  readonly afterLineRaw: number;
  readonly beforeRaw: number;
  readonly afterRaw: number;
  readonly beforeEffective: number;
  readonly afterEffective: number;
  readonly combinedCap: number | null;
  readonly isAlreadyClamped: boolean;
  readonly becomesClampedAtTarget: boolean;
  readonly isClampedAtTarget: boolean;
}

export interface MultiLevelDwellingPoolDelta {
  readonly era: CivilizationEra;
  readonly beforeCapacity: number;
  readonly afterCapacity: number;
}

export interface MultiLevelUpgradePlan {
  readonly validContext: boolean;
  readonly contextFailureReason: UpgradeFailureReason | null;
  readonly fromLevel: number;
  readonly effectiveMaxLevel: number;
  readonly requestedTargetLevel: number;
  readonly selectedTargetLevel: number;
  readonly stepsCount: number;
  readonly allSteps: readonly MultiLevelUpgradeStep[];
  readonly selectedSteps: readonly MultiLevelUpgradeStep[];
  readonly totalBaseCost: number;
  readonly totalCost: number;
  readonly totalBaseDurationSeconds: number;
  readonly totalDurationSeconds: number;
  readonly maxCrewRequired: number;
  readonly maxRequiredPlayerLevel: number;
  readonly canUpgrade: boolean;
  readonly failureReason: UpgradeFailureReason | null;
  readonly shortfallCoins: number;
  readonly maxAffordableLevel: number;
  readonly maxAffordableSteps: number;
  readonly maxAffordableCost: number;
  readonly maxGateReachableLevel: number;
  readonly effectDeltas: readonly MultiLevelEffectDelta[];
  readonly clampedLanesAtTarget: readonly MultiLevelEffectDelta[];
  readonly dwellingPoolDeltas: readonly MultiLevelDwellingPoolDelta[];
}

export interface EvaluateMultiLevelUpgradeInput {
  readonly instance: BuildingInstance | undefined;
  readonly definition: BuildingDefinition | undefined;
  readonly civilization?: CivilizationState;
  readonly currentEra: CivilizationEra;
  readonly playerLevel: number;
  readonly playerCoins: number;
  readonly expectedLevel?: number;
  readonly targetLevel?: number;
  readonly upgradeDiscountRate?: number;
  readonly effectSummary?: CivilizationEffectSummary;
  readonly jobs?: readonly ConstructionJob[];
  readonly totalVillagers?: number;
  readonly completedFocusMinutes?: number;
}

function emptyPlan(params: {
  reason: UpgradeFailureReason;
  fromLevel?: number;
  effectiveMaxLevel?: number;
  requestedTargetLevel?: number;
}): MultiLevelUpgradePlan {
  const fromLevel = params.fromLevel ?? 0;
  const maxLv = params.effectiveMaxLevel ?? 0;
  const reqTarget = params.requestedTargetLevel ?? fromLevel;
  return {
    validContext: false,
    contextFailureReason: params.reason,
    fromLevel,
    effectiveMaxLevel: maxLv,
    requestedTargetLevel: reqTarget,
    selectedTargetLevel: fromLevel,
    stepsCount: 0,
    allSteps: [],
    selectedSteps: [],
    totalBaseCost: 0,
    totalCost: 0,
    totalBaseDurationSeconds: 0,
    totalDurationSeconds: 0,
    maxCrewRequired: 0,
    maxRequiredPlayerLevel: 0,
    canUpgrade: false,
    failureReason: params.reason,
    shortfallCoins: 0,
    maxAffordableLevel: fromLevel,
    maxAffordableSteps: 0,
    maxAffordableCost: 0,
    maxGateReachableLevel: fromLevel,
    effectDeltas: [],
    clampedLanesAtTarget: [],
    dwellingPoolDeltas: [],
  };
}

function buildClonedStateAtBuildingLevel(
  civilization: CivilizationState,
  buildingId: string,
  level: number
): CivilizationState {
  return {
    ...civilization,
    buildings: civilization.buildings.map((b) =>
      b.id === buildingId ? { ...b, level } : b
    ),
  };
}

export function evaluateMultiLevelUpgradePlan(
  input: EvaluateMultiLevelUpgradeInput
): MultiLevelUpgradePlan {
  const {
    instance,
    definition,
    civilization,
    currentEra,
    playerLevel,
    playerCoins,
    expectedLevel,
    targetLevel,
    upgradeDiscountRate = 0,
    effectSummary,
    jobs,
    totalVillagers,
    completedFocusMinutes,
  } = input;

  if (!instance || !definition) {
    return emptyPlan({ reason: 'BUILDING_NOT_FOUND', fromLevel: instance?.level ?? 0 });
  }

  const effectiveMaxLevel = getEffectiveMaxLevel(definition, currentEra);
  const fromLevel = Number.isInteger(instance.level)
    ? getEffectiveTargetLevel(instance, jobs ?? civilization?.jobs)
    : instance.level;

  if (!Number.isInteger(instance.level) || instance.level < 1) {
    return emptyPlan({
      reason: 'INVALID_STATE',
      fromLevel: instance.level,
      effectiveMaxLevel,
      requestedTargetLevel: targetLevel ?? instance.level,
    });
  }

  if (isBuildingUnderConstruction(instance.id, jobs ?? civilization?.jobs)) {
    return emptyPlan({
      reason: 'BUILDING_UNDER_CONSTRUCTION',
      fromLevel,
      effectiveMaxLevel,
      requestedTargetLevel: targetLevel ?? fromLevel,
    });
  }

  if (expectedLevel !== undefined && fromLevel !== expectedLevel) {
    return emptyPlan({
      reason: 'LEVEL_MISMATCH',
      fromLevel,
      effectiveMaxLevel,
      requestedTargetLevel: targetLevel ?? fromLevel,
    });
  }

  if (!isBuildingDefinitionUpgradeable(definition)) {
    return emptyPlan({
      reason: 'NON_UPGRADEABLE_CATEGORY',
      fromLevel,
      effectiveMaxLevel,
      requestedTargetLevel: targetLevel ?? fromLevel,
    });
  }

  const unlockEra = definition.unlockEra ?? definition.era;
  if (!isEraUnlocked(currentEra, unlockEra)) {
    return emptyPlan({
      reason: 'ERA_LOCKED',
      fromLevel,
      effectiveMaxLevel,
      requestedTargetLevel: targetLevel ?? fromLevel,
    });
  }

  if (fromLevel >= effectiveMaxLevel) {
    return emptyPlan({
      reason: 'BUILDING_MAX_LEVEL',
      fromLevel,
      effectiveMaxLevel,
      requestedTargetLevel: targetLevel ?? fromLevel,
    });
  }

  const resolvedSummary =
    effectSummary ??
    (civilization
      ? getCivilizationEffectSummary({
          ...civilization,
          ...(completedFocusMinutes !== undefined ? { completedFocusMinutes } : {}),
        })
      : undefined);

  const fallbackDiscountRate =
    typeof upgradeDiscountRate === 'number' && Number.isFinite(upgradeDiscountRate)
      ? Math.min(1, Math.max(0, upgradeDiscountRate))
      : 0;
  const upgradeTimeReduction = resolvedSummary?.upgradeTimeReduction ?? 0;
  const safeCoins = typeof playerCoins === 'number' && Number.isFinite(playerCoins) ? playerCoins : 0;
  const safePlayerLevel =
    typeof playerLevel === 'number' && Number.isFinite(playerLevel) ? playerLevel : 0;

  const allSteps: MultiLevelUpgradeStep[] = [];
  let cumulativeCost = 0;
  let cumulativeBaseCost = 0;
  let cumulativeDurationSeconds = 0;
  let cumulativeBaseDurationSeconds = 0;
  let maxCrewRequired = 0;
  let maxRequiredPlayerLevel = 0;
  let stickyGateBlocked: 'PLAYER_LEVEL_REQUIRED' | 'NOT_ENOUGH_VILLAGERS' | null = null;
  let maxGateReachableLevel = fromLevel;
  let maxAffordableLevel = fromLevel;
  let maxAffordableCost = 0;

  for (let stepFrom = fromLevel; stepFrom < effectiveMaxLevel; stepFrom += 1) {
    const stepTarget = stepFrom + 1;
    const baseCost = calculateUpgradeCost(definition, stepFrom);
    const rawDiscount = resolvedSummary
      ? getEffectiveUpgradeCostDiscountRate(resolvedSummary, stepTarget, definition)
      : fallbackDiscountRate;
    const discountRate =
      typeof rawDiscount === 'number' && Number.isFinite(rawDiscount)
        ? Math.min(1, Math.max(0, rawDiscount))
        : 0;
    const cost = baseCost > 0 ? applyCostDiscount(baseCost, discountRate) : 0;

    const spec = getUpgradeJobSpec(stepFrom, definition);
    const baseDurationSeconds = spec.durationSeconds;
    const durationSeconds = applyDurationDiscount(
      baseDurationSeconds,
      upgradeTimeReduction,
      MIN_CONSTRUCTION_DURATION_SECONDS
    );

    const requiredPlayerLevel = getBuildingUpgradeRequiredPlayerLevel(definition, stepFrom);
    const playerLevelMet = safePlayerLevel >= requiredPlayerLevel;
    const villagersMet =
      typeof totalVillagers === 'number' && Number.isFinite(totalVillagers)
        ? totalVillagers >= spec.crew
        : true;

    cumulativeBaseCost += baseCost;
    cumulativeCost += cost;
    cumulativeBaseDurationSeconds += baseDurationSeconds;
    cumulativeDurationSeconds += durationSeconds;
    maxCrewRequired = Math.max(maxCrewRequired, spec.crew);
    maxRequiredPlayerLevel = Math.max(maxRequiredPlayerLevel, requiredPlayerLevel);

    if (stickyGateBlocked === null) {
      if (!playerLevelMet) {
        stickyGateBlocked = 'PLAYER_LEVEL_REQUIRED';
      } else if (!villagersMet) {
        stickyGateBlocked = 'NOT_ENOUGH_VILLAGERS';
      }
    }

    if (stickyGateBlocked === null) {
      maxGateReachableLevel = stepTarget;
      if (safeCoins >= cumulativeCost) {
        maxAffordableLevel = stepTarget;
        maxAffordableCost = cumulativeCost;
      }
    }

    allSteps.push({
      fromLevel: stepFrom,
      targetLevel: stepTarget,
      baseCost,
      discountRate,
      cost,
      crewRequired: spec.crew,
      baseDurationSeconds,
      durationSeconds,
      requiredPlayerLevel,
      playerLevelMet,
      villagersMet,
      cumulativeCost,
      cumulativeBaseCost,
      cumulativeDurationSeconds,
      cumulativeBaseDurationSeconds,
      maxCrewRequired,
      maxRequiredPlayerLevel,
      affordableWithCurrentCoins: safeCoins >= cumulativeCost,
      gateBlockedReason: stickyGateBlocked,
    });
  }

  const rawRequested = targetLevel ?? fromLevel + 1;
  const clampedTarget = Math.min(
    effectiveMaxLevel,
    Math.max(fromLevel + 1, Math.floor(Number.isFinite(rawRequested) ? rawRequested : fromLevel + 1))
  );
  const selectedStepsCount = clampedTarget - fromLevel;
  const selectedSteps = allSteps.slice(0, selectedStepsCount);
  const lastStep = selectedSteps[selectedSteps.length - 1];

  let failureReason: UpgradeFailureReason | null = null;
  if (lastStep) {
    if (lastStep.gateBlockedReason !== null) {
      failureReason = lastStep.gateBlockedReason;
    } else if (safeCoins < lastStep.cumulativeCost) {
      failureReason = 'INSUFFICIENT_COINS';
    }
  }

  const totalCost = lastStep?.cumulativeCost ?? 0;
  const shortfallCoins = Math.max(0, totalCost - safeCoins);

  // Compute before -> after effect deltas & O4 cap clamping across all line effects
  const summaryFrom = civilization
    ? getCivilizationEffectSummary({
        ...buildClonedStateAtBuildingLevel(civilization, instance.id, fromLevel),
        ...(completedFocusMinutes !== undefined ? { completedFocusMinutes } : {}),
      })
    : resolvedSummary;
  const summaryTarget = civilization
    ? getCivilizationEffectSummary({
        ...buildClonedStateAtBuildingLevel(civilization, instance.id, clampedTarget),
        ...(completedFocusMinutes !== undefined ? { completedFocusMinutes } : {}),
      })
    : undefined;

  const effectDeltas: MultiLevelEffectDelta[] = [];
  if (definition.lineEffects && definition.lineEffects.length > 0) {
    for (const eff of definition.lineEffects) {
      const beforeLineRaw = getLineTotalEffectAtLevel(eff, fromLevel);
      const afterLineRaw = getLineTotalEffectAtLevel(eff, clampedTarget);
      if (afterLineRaw <= beforeLineRaw && eff.lane !== 'COIN_BONUS') {
        continue;
      }

      const beforeDetail = summaryFrom?.lanes[eff.lane];
      const afterDetail = summaryTarget?.lanes[eff.lane];
      const deltaLine = Math.max(0, afterLineRaw - beforeLineRaw);
      const beforeRaw = beforeDetail?.combinedRaw ?? beforeLineRaw;
      const afterRaw = afterDetail?.combinedRaw ?? beforeRaw + deltaLine;
      const combinedCap = afterDetail?.combinedCap ?? beforeDetail?.combinedCap ?? null;
      const beforeEffective = beforeDetail?.effectiveRate ?? beforeRaw;
      const afterEffective =
        afterDetail?.effectiveRate ??
        (combinedCap !== null ? Math.min(combinedCap, afterRaw) : afterRaw);

      const isAlreadyClamped = Boolean(beforeDetail?.isClamped && combinedCap !== null);
      const isClampedAtTarget = Boolean(
        afterDetail
          ? afterDetail.isClamped && combinedCap !== null
          : combinedCap !== null && afterRaw > combinedCap + 1e-9
      );
      const becomesClampedAtTarget = !isAlreadyClamped && isClampedAtTarget;

      effectDeltas.push({
        lane: eff.lane,
        labelKey: eff.labelKey,
        beforeLineRaw,
        afterLineRaw,
        beforeRaw,
        afterRaw,
        beforeEffective,
        afterEffective,
        combinedCap,
        isAlreadyClamped,
        becomesClampedAtTarget,
        isClampedAtTarget,
      });
    }
  }

  const dwellingPoolDeltas: MultiLevelDwellingPoolDelta[] = [];
  if (definition.id === 'line_dwelling') {
    for (const era of CIVILIZATION_ERAS) {
      const beforeCapacity = getVillagerCapacityForEra(
        { level: fromLevel, definitionId: definition.id },
        era
      );
      const afterCapacity = getVillagerCapacityForEra(
        { level: clampedTarget, definitionId: definition.id },
        era
      );
      if (afterCapacity > beforeCapacity) {
        dwellingPoolDeltas.push({
          era,
          beforeCapacity,
          afterCapacity,
        });
      }
    }
  }

  return {
    validContext: true,
    contextFailureReason: null,
    fromLevel,
    effectiveMaxLevel,
    requestedTargetLevel: rawRequested,
    selectedTargetLevel: clampedTarget,
    stepsCount: selectedSteps.length,
    allSteps,
    selectedSteps,
    totalBaseCost: lastStep?.cumulativeBaseCost ?? 0,
    totalCost,
    totalBaseDurationSeconds: lastStep?.cumulativeBaseDurationSeconds ?? 0,
    totalDurationSeconds: lastStep?.cumulativeDurationSeconds ?? 0,
    maxCrewRequired: lastStep?.maxCrewRequired ?? 0,
    maxRequiredPlayerLevel: lastStep?.maxRequiredPlayerLevel ?? 0,
    canUpgrade: failureReason === null && selectedSteps.length > 0,
    failureReason,
    shortfallCoins,
    maxAffordableLevel,
    maxAffordableSteps: Math.max(0, maxAffordableLevel - fromLevel),
    maxAffordableCost,
    maxGateReachableLevel,
    effectDeltas,
    clampedLanesAtTarget: effectDeltas.filter((d) => d.isClampedAtTarget),
    dwellingPoolDeltas,
  };
}
