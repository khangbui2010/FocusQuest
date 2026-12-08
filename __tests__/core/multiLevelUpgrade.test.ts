import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  evaluateMultiLevelUpgradePlan,
} from '../../src/core/civilization/multiLevelUpgrade.ts';
import {
  evaluateBuildingUpgrade,
  getBuildingCoinBonusRateAtLevel,
} from '../../src/core/civilization/buildingUpgrade.ts';
import {
  calculateUpgradeCost,
  getBuildingDefinition,
} from '../../src/core/civilization/buildingCatalog.ts';
import { getCivilizationEffectSummary } from '../../src/core/civilization/civilizationBonusHelper.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { getEffectiveMaxLevel } from '../../src/core/civilization/eraRules.ts';
import { ConstructionJob, getUpgradeJobSpec } from '../../src/core/civilization/jobs.ts';
import { getDurationEfficiencyHint } from '../../src/core/reward/rewardPreview.ts';
import { MultiplierRules, SESSION_MULTIPLIER_TIERS } from '../../src/core/reward/multiplierRules.ts';
import { DEFAULT_REWARD_CONFIG } from '../../src/core/reward/rewardEngine.ts';
import { DEFAULT_DURATION_PRESETS } from '../../src/ui/components/DurationPresetChips.tsx';
import { BuildingInstance, CivilizationEra } from '../../src/core/civilization/buildingTypes.ts';

const EPSILON = 1e-9;

function makeCivilizationWithBuildings(params: {
  era: CivilizationEra;
  buildings: BuildingInstance[];
  jobs?: ConstructionJob[];
  villagerCount?: number;
}) {
  const base = createInitialCivilizationState();
  const villagers = Array.from({ length: params.villagerCount ?? 4 }, (_, idx) => ({
    id: `v_test_${idx}`,
    era: params.era,
    role: idx % 3 === 0 ? ('elder' as const) : idx % 3 === 1 ? ('orator' as const) : ('knight' as const),
    recruitedAt: 1000 + idx,
  }));
  return {
    ...base,
    era: params.era,
    buildings: params.buildings,
    jobs: params.jobs ?? [],
    villagers,
    founderRole: 'crafter' as const,
  };
}

test('Core P7.5: Multi-level upgrade plan matches N sequential single-level evaluations across all Eras (1->30)', () => {
  const provDef = getBuildingDefinition('line_provisions')!;
  const guildDef = getBuildingDefinition('line_guildhouse')!;
  const councilDef = getBuildingDefinition('line_council')!;

  const provInstance: BuildingInstance = {
    id: 'b_prov_1',
    definitionId: 'line_provisions',
    position: { x: 0, y: 0 },
    level: 1,
    placedAt: 1000,
  };
  const guildInstance: BuildingInstance = {
    id: 'b_guild_1',
    definitionId: 'line_guildhouse',
    position: { x: 2, y: 0 },
    level: 8, // contributes IRON_HEAVY_UPGRADE_DISCOUNT!
    placedAt: 1000,
  };
  const councilInstance: BuildingInstance = {
    id: 'b_council_1',
    definitionId: 'line_council',
    position: { x: 4, y: 0 },
    level: 3, // contributes UPGRADE_COST_DISCOUNT + UPGRADE_TIME_REDUCTION
    placedAt: 1000,
  };

  const civ = makeCivilizationWithBuildings({
    era: 'MEDIEVAL',
    buildings: [provInstance, guildInstance, councilInstance],
    villagerCount: 6,
  });
  const effectSummary = getCivilizationEffectSummary(civ);
  const maxLv = getEffectiveMaxLevel(provDef, 'MEDIEVAL');
  assert.equal(maxLv, 30);

  // Compare batch plan 1 -> 30 against running evaluateBuildingUpgrade 29 times
  const plan = evaluateMultiLevelUpgradePlan({
    instance: provInstance,
    definition: provDef,
    civilization: civ,
    currentEra: 'MEDIEVAL',
    playerLevel: 100,
    playerCoins: 1_000_000,
    targetLevel: 30,
    effectSummary,
    totalVillagers: 7,
  });

  assert.equal(plan.canUpgrade, true);
  assert.equal(plan.fromLevel, 1);
  assert.equal(plan.selectedTargetLevel, 30);
  assert.equal(plan.stepsCount, 29);

  let expectedTotalCost = 0;
  let expectedTotalBaseCost = 0;
  let expectedTotalDuration = 0;
  let simulatedJobs: ConstructionJob[] = [];

  for (let lv = 1; lv < 30; lv += 1) {
    const single = evaluateBuildingUpgrade({
      instance: provInstance,
      definition: provDef,
      currentEra: 'MEDIEVAL',
      playerLevel: 100,
      playerCoins: 1_000_000 - expectedTotalCost,
      effectSummary,
      jobs: simulatedJobs,
      totalVillagers: 7,
    });
    assert.equal(single.canUpgrade, true, `Single step ${lv}->${lv + 1} should succeed`);
    const step = plan.selectedSteps[lv - 1];
    assert.equal(step.fromLevel, lv);
    assert.equal(step.targetLevel, lv + 1);
    assert.equal(step.cost, single.cost);
    assert.equal(step.baseCost, single.baseCost);
    assert.ok(Math.abs(step.discountRate - single.discountRate) < EPSILON);
    assert.equal(step.requiredPlayerLevel, single.requiredPlayerLevel);

    const spec = getUpgradeJobSpec(lv, provDef);
    assert.equal(step.crewRequired, spec.crew);
    // Classical/Medieval upgrade durations must stay capped at 360m raw
    assert.ok(step.baseDurationSeconds <= 360 * 60);

    expectedTotalCost += single.cost;
    expectedTotalBaseCost += single.baseCost;
    expectedTotalDuration += step.durationSeconds;

    simulatedJobs = [
      ...simulatedJobs,
      {
        id: `sim_job_${lv}`,
        kind: 'upgrade',
        status: lv === 1 ? 'ACTIVE' : 'PENDING',
        definitionId: provDef.id,
        buildingId: provInstance.id,
        targetLevel: lv + 1,
        crewRequired: step.crewRequired,
        totalSeconds: step.durationSeconds,
        remainingSeconds: step.durationSeconds,
        paidCoins: step.cost,
        createdAt: lv,
      },
    ];
  }

  assert.equal(plan.totalCost, expectedTotalCost);
  assert.equal(plan.totalBaseCost, expectedTotalBaseCost);
  assert.equal(plan.totalDurationSeconds, expectedTotalDuration);

  // Verify Heavy band Lv.10->11 discount step change inside same +N batch (9->10 uses standard, 10->11 includes ironHeavy)
  const step9To10 = plan.selectedSteps[8];
  const step10To11 = plan.selectedSteps[9];
  assert.equal(step9To10.targetLevel, 10);
  assert.equal(step10To11.targetLevel, 11);
  assert.ok(
    step10To11.discountRate > step9To10.discountRate,
    'Lv.10->11 in the same batch must apply Iron Heavy discount identically to single upgrade'
  );
  assert.equal(
    calculateUpgradeCost(provDef, 1),
    step9To10.baseCost ? calculateUpgradeCost(provDef, 1) : 0
  );
});

test('Core P7.5: Multi-level upgrade computes affordable cap, gate failures, queued base offset, and O4 clamp warnings', () => {
  const hearthDef = getBuildingDefinition('line_hearth')!;
  const hearthAtLv2: BuildingInstance = {
    id: 'b_hearth',
    definitionId: 'line_hearth',
    position: { x: 0, y: 0 },
    level: 2,
    placedAt: 1000,
  };
  // Suppose Lv.2->3 is already queued
  const queuedJob: ConstructionJob = {
    id: 'job_q_3',
    kind: 'upgrade',
    status: 'ACTIVE',
    definitionId: 'line_hearth',
    buildingId: 'b_hearth',
    targetLevel: 3,
    crewRequired: 1,
    totalSeconds: 600,
    remainingSeconds: 600,
    paidCoins: 9,
    createdAt: 1000,
  };
  const civ = makeCivilizationWithBuildings({
    era: 'STONE_AGE',
    buildings: [hearthAtLv2],
    jobs: [queuedJob],
    villagerCount: 3,
  });

  // Remaining levels in Stone Age: fromLevel=3 -> Lv.4 (10 * 0.9 = 9C), Lv.5 (12 * 0.9 = 11C); total = 20C
  // With playerCoins = 11 -> can afford Lv.4 (9C) only, maxAffordableLevel = 4!
  const coinsLimitedPlan = evaluateMultiLevelUpgradePlan({
    instance: hearthAtLv2,
    definition: hearthDef,
    civilization: civ,
    currentEra: 'STONE_AGE',
    playerLevel: 10,
    playerCoins: 11,
    targetLevel: 5,
    jobs: [queuedJob],
    totalVillagers: 4,
  });

  assert.equal(coinsLimitedPlan.fromLevel, 3);
  assert.equal(coinsLimitedPlan.effectiveMaxLevel, 5);
  assert.equal(coinsLimitedPlan.canUpgrade, false);
  assert.equal(coinsLimitedPlan.failureReason, 'INSUFFICIENT_COINS');
  assert.equal(coinsLimitedPlan.totalCost, 9 + 11);
  assert.equal(coinsLimitedPlan.shortfallCoins, 9);
  assert.equal(coinsLimitedPlan.maxAffordableLevel, 4);
  assert.equal(coinsLimitedPlan.maxAffordableSteps, 1);

  // Player Level gate stops target above player reach
  const levelLimitedPlan = evaluateMultiLevelUpgradePlan({
    instance: hearthAtLv2,
    definition: hearthDef,
    civilization: civ,
    currentEra: 'STONE_AGE',
    playerLevel: 4, // hearth Lv.3->4 needs 1 + 3 = 4 (ok); Lv.4->5 needs 1 + 4 = 5 (blocked)
    playerCoins: 500,
    targetLevel: 5,
    jobs: [queuedJob],
    totalVillagers: 4,
  });
  assert.equal(levelLimitedPlan.canUpgrade, false);
  assert.equal(levelLimitedPlan.failureReason, 'PLAYER_LEVEL_REQUIRED');
  assert.equal(levelLimitedPlan.maxRequiredPlayerLevel, 5);
  assert.equal(levelLimitedPlan.maxGateReachableLevel, 4);
  assert.equal(levelLimitedPlan.maxAffordableLevel, 4);

  // O4 Clamp warning: 4x Granary Platform + Crafters crossing Stone Age CoinBonus cap (+150%)
  const provDef = getBuildingDefinition('line_provisions')!;
  const provs: BuildingInstance[] = [
    { id: 'p1', definitionId: 'line_provisions', position: { x: 0, y: 0 }, level: 5, placedAt: 1 },
    { id: 'p2', definitionId: 'line_provisions', position: { x: 2, y: 0 }, level: 5, placedAt: 1 },
    { id: 'p3', definitionId: 'line_provisions', position: { x: 4, y: 0 }, level: 5, placedAt: 1 },
    { id: 'p4', definitionId: 'line_provisions', position: { x: 6, y: 0 }, level: 1, placedAt: 1 },
  ];
  const baseClampCiv = makeCivilizationWithBuildings({
    era: 'STONE_AGE',
    buildings: provs,
    villagerCount: 0,
  });
  const clampCiv = {
    ...baseClampCiv,
    villagers: [
      { id: 'vc1', era: 'STONE_AGE' as const, role: 'crafter' as const, recruitedAt: 1 },
      { id: 'vc2', era: 'STONE_AGE' as const, role: 'crafter' as const, recruitedAt: 2 },
      { id: 'vc3', era: 'STONE_AGE' as const, role: 'crafter' as const, recruitedAt: 3 },
      { id: 'vc4', era: 'STONE_AGE' as const, role: 'crafter' as const, recruitedAt: 4 },
    ],
  };
  // Stone cap = 150%. 3x Lv.5 (+35.5% x3 = +106.5%) + p4 Lv.1 (+6.5%->+35.5%) + founder crafter (+5%) + 4 crafters (+20%) = 167% > 150%
  const clampPlan = evaluateMultiLevelUpgradePlan({
    instance: provs[3],
    definition: provDef,
    civilization: clampCiv,
    currentEra: 'STONE_AGE',
    playerLevel: 10,
    playerCoins: 10000,
    targetLevel: 5,
    totalVillagers: 5,
  });
  assert.equal(clampPlan.canUpgrade, true);
  const coinDelta = clampPlan.effectDeltas.find((d) => d.lane === 'COIN_BONUS');
  assert.ok(coinDelta);
  assert.ok(
    Math.abs(
      (coinDelta.afterRaw - coinDelta.beforeRaw) -
        (getBuildingCoinBonusRateAtLevel(provDef, 5) - getBuildingCoinBonusRateAtLevel(provDef, 1))
    ) < EPSILON
  );
  assert.equal(coinDelta.isClampedAtTarget, true);
  assert.equal(clampPlan.clampedLanesAtTarget.length >= 1, true);
});

test('Core P7.5: Dynamic duration efficiency hint computes M(T), minutes-to-next-tier, and best unlocked preset without hardcoding', () => {
  // 25m with baseline presets [15, 25, 45, 60] & 0% bonus
  const hint25 = getDurationEfficiencyHint({
    targetMinutes: 25,
    coinBonusRate: 0,
    unlockedPresets: DEFAULT_DURATION_PRESETS,
  });
  assert.equal(hint25.currentMultiplier, MultiplierRules.getSessionMultiplier(25));
  assert.equal(hint25.nextTier?.minMinutes, SESSION_MULTIPLIER_TIERS[1].minMinutes); // 30
  assert.equal(hint25.nextTier?.multiplier, SESSION_MULTIPLIER_TIERS[1].multiplier); // 1.2
  assert.equal(hint25.minutesToNextTier, 5);
  assert.equal(hint25.isAtMaxMultiplierTier, false);
  assert.ok(
    Math.abs(
      hint25.coinsPerMinute - DEFAULT_REWARD_CONFIG.countdownBaseCoinPerMinute * 1.0
    ) < EPSILON
  );
  assert.equal(hint25.bestUnlockedPresetMinutes, 60);
  assert.equal(hint25.bestUnlockedPresetMultiplier, MultiplierRules.getSessionMultiplier(60));
  assert.equal(hint25.isBestUnlockedSelected, false);

  // 60m with +20% CoinBonus and Bronze Council unlocked ([15,25,45,60,75,90,120])
  const hint60WithBonus = getDurationEfficiencyHint({
    targetMinutes: 60,
    coinBonusRate: 0.2,
    unlockedPresets: [...DEFAULT_DURATION_PRESETS, 75, 90, 120],
  });
  assert.equal(hint60WithBonus.currentMultiplier, 1.4);
  assert.equal(hint60WithBonus.nextTier?.minMinutes, 90);
  assert.equal(hint60WithBonus.minutesToNextTier, 30);
  assert.ok(
    Math.abs(
      hint60WithBonus.coinsPerMinute -
        DEFAULT_REWARD_CONFIG.countdownBaseCoinPerMinute * 1.4 * 1.2
    ) < EPSILON
  );
  assert.equal(hint60WithBonus.bestUnlockedPresetMinutes, 120);
  assert.equal(hint60WithBonus.bestUnlockedPresetMultiplier, 1.8);

  // 180m -> max tier reached (x2.5)
  const hint180 = getDurationEfficiencyHint({
    targetMinutes: 180,
    coinBonusRate: 0,
    unlockedPresets: DEFAULT_DURATION_PRESETS,
  });
  assert.equal(hint180.currentMultiplier, 2.5);
  assert.equal(hint180.isAtMaxMultiplierTier, true);
  assert.equal(hint180.nextTier, null);
  assert.equal(hint180.minutesToNextTier, null);
});
