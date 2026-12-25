import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_BUILDING_DEFINITIONS,
  calculateUpgradeCost,
  calculateUpgradeCostForBand,
  getBandEffectRate,
  getBandTotalEffect,
  getBuildingDefinition,
  getBuildingSkinBand,
  getLineEffectRateAtLevel,
  getLineTotalEffectAtLevel,
  getUnlockedFocusFeaturesAndStats,
  resolveBuildingBandAtLevel,
} from '../../src/core/civilization/buildingCatalog.ts';
import {
  BuildingInstance,
  EffectLane,
  UnifiedLineId,
} from '../../src/core/civilization/buildingTypes.ts';
import {
  BUILDING_ALL_JOB_TIME_REDUCTION_CAP,
  BUILDING_BUILD_COST_DISCOUNT_CAP,
  BUILDING_BUILD_TIME_REDUCTION_CAP,
  BUILDING_EXPAND_TIME_REDUCTION_CAP,
  BUILDING_IRON_HEAVY_UPGRADE_DISCOUNT_CAP,
  BUILDING_LAND_COST_DISCOUNT_CAP,
  BUILDING_RECRUIT_COST_DISCOUNT_CAP,
  BUILDING_UPGRADE_COST_DISCOUNT_CAP,
  BUILDING_UPGRADE_TIME_REDUCTION_CAP,
  COMBINED_BUILD_COST_DISCOUNT_CAP,
  COMBINED_IRON_ALL_JOB_TIME_REDUCTION_CAP,
  COMBINED_IRON_HEAVY_UPGRADE_COST_DISCOUNT_CAP,
  COMBINED_JOB_TIME_REDUCTION_CAP,
  COMBINED_LAND_COST_DISCOUNT_CAP,
  COMBINED_RECRUIT_COST_DISCOUNT_CAP,
  COMBINED_UPGRADE_COST_DISCOUNT_CAP,
  MIN_CONSTRUCTION_DURATION_SECONDS,
} from '../../src/core/civilization/constants.ts';
import {
  getEffectiveMaxLevel,
  getEraCoinBonusCap,
} from '../../src/core/civilization/eraRules.ts';
import {
  getCivilizationEffectSummary,
  getEffectiveUpgradeCostDiscountRate,
} from '../../src/core/civilization/civilizationBonusHelper.ts';
import {
  advanceJobs,
  assignJobsFifo,
  getEffectiveMaxActiveJobs,
  getUpgradeJobSpec,
  getUpgradeJobSpecForBand,
  resolveUpgradeJobBand,
} from '../../src/core/civilization/jobs.ts';
import {
  createInitialCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import {
  getBronzeVillagerCapacity,
  getIronVillagerCapacity,
  getVillagerCapacity,
} from '../../src/core/civilization/villager.ts';
import { DEFAULT_REWARD_CONFIG, RewardEngine } from '../../src/core/reward/rewardEngine.ts';
import {
  calculateTotalBuildingCoinsSpent,
  getBuildingPlacementLimit,
} from '../../src/core/civilization/buildingUpgrade.ts';
import { applyDurationDiscount } from '../../src/core/civilization/villagerBuffs.ts';
import { formatCoins } from '../../src/ui/utils/formatters.ts';

function makeBld(id: string, definitionId: UnifiedLineId, level: number): BuildingInstance {
  return {
    id,
    definitionId,
    position: { x: 0, y: 0 },
    level,
    placedAt: 1000,
  };
}

test('ERA-3a Catalog & Economics: exact 10 Era 1-3 lines (+2 Classical +2 Medieval +2 Renaissance +2 Industrial = 18 total), 4/4/4 provisions without slotCostMult, 21 max buildings / 96 cells in Iron Age', () => {
  assert.equal(ALL_BUILDING_DEFINITIONS.length, 18);
  const actualIds = ALL_BUILDING_DEFINITIONS.map((d) => d.id);
  assert.deepStrictEqual(actualIds, [
    'line_provisions',
    'line_dwelling',
    'line_wisdom',
    'line_hearth',
    'line_monument',
    'line_survey',
    'line_workshop',
    'line_council',
    'line_aqueduct',
    'line_guildhouse',
    'line_amphitheater',
    'line_academy',
    'line_windmill',
    'line_keep',
    'line_printing_press',
    'line_observatory',
    'line_rail_depot',
    'line_conservatory',
  ]);

  const provisions = getBuildingDefinition('line_provisions')!;
  assert.equal(getBuildingPlacementLimit(provisions, 'STONE_AGE'), 4);
  assert.equal(getBuildingPlacementLimit(provisions, 'BRONZE_AGE'), 4);
  assert.equal(getBuildingPlacementLimit(provisions, 'IRON_AGE'), 4);
  assert.equal((provisions as { slotCostMult?: unknown }).slotCostMult, undefined);

  let totalMaxBuildings = 0;
  let totalMaxCells = 0;
  let placeGross = 0;
  let upgradeGross = 0;

  for (const def of ALL_BUILDING_DEFINITIONS.filter((d) => d.era !== 'CLASSICAL' && d.era !== 'MEDIEVAL' && d.era !== 'RENAISSANCE' && d.era !== 'INDUSTRIAL')) {
    const limit = getBuildingPlacementLimit(def, 'IRON_AGE') ?? 0;
    const maxLv = getEffectiveMaxLevel(def, 'IRON_AGE');
    assert.equal(getEffectiveMaxLevel(def, 'INDUSTRIAL'), def.maxLevel);
    totalMaxBuildings += limit;
    totalMaxCells += limit * def.footprint.width * def.footprint.height;
    placeGross += limit * def.baseCost;
    upgradeGross += limit * (calculateTotalBuildingCoinsSpent(def, maxLv) - def.baseCost);
  }

  assert.equal(totalMaxBuildings, 21);
  assert.equal(totalMaxCells, 96);
  assert.equal(placeGross, 926);
  assert.equal(upgradeGross, 20631);
  assert.equal(placeGross + upgradeGross, 21557);

  // Max level progression across eras (A_preserve_actual_level)
  const expectedStoneMax = { line_provisions: 5, line_dwelling: 5, line_wisdom: 5, line_hearth: 5, line_monument: 5 };
  for (const [id, expectedLv] of Object.entries(expectedStoneMax)) {
    const def = getBuildingDefinition(id)!;
    assert.equal(getEffectiveMaxLevel(def, 'STONE_AGE'), expectedLv);
    assert.equal(getEffectiveMaxLevel(def, 'BRONZE_AGE'), 10);
    assert.equal(getEffectiveMaxLevel(def, 'IRON_AGE'), 15);
  }
  assert.equal(getEffectiveMaxLevel(getBuildingDefinition('line_survey')!, 'BRONZE_AGE'), 5);
  assert.equal(getEffectiveMaxLevel(getBuildingDefinition('line_survey')!, 'IRON_AGE'), 10);
  assert.equal(getEffectiveMaxLevel(getBuildingDefinition('line_council')!, 'BRONZE_AGE'), 1);
  assert.equal(getEffectiveMaxLevel(getBuildingDefinition('line_council')!, 'IRON_AGE'), 2);
});

test('ERA-3a SkinBands, Marginal vs Cumulative Curves & Functional Unlocks', () => {
  const wisdom = getBuildingDefinition('line_wisdom')!;
  assert.equal(getBuildingSkinBand(wisdom, 1)?.bandId, 'STONE');
  assert.equal(getBuildingSkinBand(wisdom, 5)?.bandId, 'STONE');
  assert.equal(getBuildingSkinBand(wisdom, 6)?.bandId, 'BRONZE');
  assert.equal(getBuildingSkinBand(wisdom, 10)?.bandId, 'BRONZE');
  assert.equal(getBuildingSkinBand(wisdom, 11)?.bandId, 'IRON');
  assert.equal(getBuildingSkinBand(wisdom, 15)?.bandId, 'IRON');

  const prov = getBuildingDefinition('line_provisions')!;
  const coinEff = prov.lineEffects![0];
  assert.equal(getLineTotalEffectAtLevel(coinEff, 1), 0.065);
  assert.equal(getLineTotalEffectAtLevel(coinEff, 5), 0.355);
  assert.equal(getLineTotalEffectAtLevel(coinEff, 10), 0.745);
  assert.equal(getLineTotalEffectAtLevel(coinEff, 15), 1.16);

  // Functional unlock thresholds on line_wisdom (@1, @6, @11); all focus_preset_* removed (FOCUS-PRESET-1)
  const lv1Res = getUnlockedFocusFeaturesAndStats([
    makeBld('d1', 'line_dwelling', 1),
    makeBld('w1', 'line_wisdom', 1),
    makeBld('c1', 'line_council', 1),
  ]);
  assert.equal(lv1Res.features.has('focus_preset_cave_retreat'), false);
  assert.equal(lv1Res.stats.has('focus_metric_streak_analysis'), true);
  assert.equal(lv1Res.stats.has('focus_metric_era_productivity'), false);
  assert.equal(lv1Res.features.has('focus_preset_bronze_council'), false);
  assert.equal(lv1Res.features.has('focus_preset_iron_deep'), false);

  const lv11Res = getUnlockedFocusFeaturesAndStats([
    makeBld('w1', 'line_wisdom', 11),
    makeBld('c1', 'line_council', 2),
  ]);
  assert.equal(lv11Res.stats.has('focus_metric_era_productivity'), true);
  assert.equal(lv11Res.stats.has('focus_metric_iron_mastery'), true);
  assert.equal(lv11Res.features.has('focus_preset_iron_deep'), false);
});

test('ERA-3a O4 Multi-Lane Sub-Caps, Combined Caps, Strict IRON_HEAVY >= Lv.11 Gate, and 60s Construction Floor', () => {
  // Max out every unified line at IRON_AGE Lv.max alongside maxed villagers
  const maxBuildings: BuildingInstance[] = [];
  let seq = 1;
  for (const def of ALL_BUILDING_DEFINITIONS) {
    const limit = getBuildingPlacementLimit(def, 'IRON_AGE') ?? 1;
    const maxLv = getEffectiveMaxLevel(def, 'IRON_AGE');
    for (let i = 0; i < limit; i += 1) {
      maxBuildings.push(makeBld(`b_${seq++}`, def.id as UnifiedLineId, maxLv));
    }
  }

  const maxSummary = getCivilizationEffectSummary({
    era: 'IRON_AGE',
    buildings: maxBuildings,
    founderRole: 'elder',
    villagers: [
      ...Array.from({ length: 4 }, (_, i) => ({ id: `e${i}`, era: 'STONE_AGE' as const, role: 'elder' as const, recruitedAt: i })),
      ...Array.from({ length: 4 }, (_, i) => ({ id: `w${i}`, era: 'STONE_AGE' as const, role: 'woodworker' as const, recruitedAt: 10 + i })),
      ...Array.from({ length: 2 }, (_, i) => ({ id: `c${i}`, era: 'STONE_AGE' as const, role: 'crafter' as const, recruitedAt: 20 + i })),
      ...Array.from({ length: 4 }, (_, i) => ({ id: `sm${i}`, era: 'BRONZE_AGE' as const, role: 'smith' as const, recruitedAt: 30 + i })),
      ...Array.from({ length: 4 }, (_, i) => ({ id: `me${i}`, era: 'BRONZE_AGE' as const, role: 'merchant' as const, recruitedAt: 40 + i })),
      ...Array.from({ length: 2 }, (_, i) => ({ id: `ma${i}`, era: 'BRONZE_AGE' as const, role: 'mason' as const, recruitedAt: 50 + i })),
      ...Array.from({ length: 4 }, (_, i) => ({ id: `mt${i}`, era: 'IRON_AGE' as const, role: 'metallurgist' as const, recruitedAt: 60 + i })),
      ...Array.from({ length: 4 }, (_, i) => ({ id: `br${i}`, era: 'IRON_AGE' as const, role: 'broker' as const, recruitedAt: 70 + i })),
      ...Array.from({ length: 2 }, (_, i) => ({ id: `ar${i}`, era: 'IRON_AGE' as const, role: 'architect' as const, recruitedAt: 80 + i })),
    ],
  });

  // Verify every single one of the 12 EffectLanes is tracked and capped accurately
  const allLanes: EffectLane[] = [
    'COIN_BONUS',
    'VILLAGER_CAPACITY',
    'UPGRADE_COST_DISCOUNT',
    'BUILD_COST_DISCOUNT',
    'LAND_COST_DISCOUNT',
    'RECRUIT_COST_DISCOUNT',
    'BUILD_TIME_REDUCTION',
    'UPGRADE_TIME_REDUCTION',
    'EXPAND_TIME_REDUCTION',
    'ACTIVE_JOB_SLOTS',
    'ALL_JOB_TIME_REDUCTION',
    'IRON_HEAVY_UPGRADE_DISCOUNT',
  ];
  for (const lane of allLanes) {
    assert.ok(maxSummary.lanes[lane], `Missing lane summary for ${lane}`);
  }

  // O4 building sub-caps & combined caps
  assert.equal(maxSummary.coinBonus, getEraCoinBonusCap('IRON_AGE')); // 3.5
  assert.equal(maxSummary.coinBonusClamped, true);
  assert.equal(maxSummary.lanes.UPGRADE_COST_DISCOUNT.buildingEffective, BUILDING_UPGRADE_COST_DISCOUNT_CAP);
  assert.equal(maxSummary.upgradeCostDiscount, COMBINED_UPGRADE_COST_DISCOUNT_CAP);
  assert.equal(maxSummary.lanes.UPGRADE_COST_DISCOUNT.isClamped, true);
  assert.equal(maxSummary.ironHeavyUpgradeDiscount, BUILDING_IRON_HEAVY_UPGRADE_DISCOUNT_CAP);
  assert.equal(maxSummary.upgradeCostDiscountWithIronHeavy, COMBINED_IRON_HEAVY_UPGRADE_COST_DISCOUNT_CAP);

  assert.equal(maxSummary.lanes.BUILD_COST_DISCOUNT.buildingEffective, BUILDING_BUILD_COST_DISCOUNT_CAP);
  assert.equal(maxSummary.buildCostDiscount, COMBINED_BUILD_COST_DISCOUNT_CAP);
  assert.equal(maxSummary.lanes.LAND_COST_DISCOUNT.buildingEffective, BUILDING_LAND_COST_DISCOUNT_CAP);
  assert.equal(maxSummary.landCostDiscount, COMBINED_LAND_COST_DISCOUNT_CAP);
  assert.equal(maxSummary.lanes.RECRUIT_COST_DISCOUNT.buildingEffective, BUILDING_RECRUIT_COST_DISCOUNT_CAP);
  assert.equal(maxSummary.recruitCostDiscount, COMBINED_RECRUIT_COST_DISCOUNT_CAP);

  assert.equal(maxSummary.lanes.BUILD_TIME_REDUCTION.buildingEffective, BUILDING_BUILD_TIME_REDUCTION_CAP);
  assert.equal(maxSummary.lanes.UPGRADE_TIME_REDUCTION.buildingEffective, BUILDING_UPGRADE_TIME_REDUCTION_CAP);
  assert.equal(maxSummary.lanes.EXPAND_TIME_REDUCTION.buildingEffective, BUILDING_EXPAND_TIME_REDUCTION_CAP);
  assert.equal(maxSummary.allJobTimeReduction, BUILDING_ALL_JOB_TIME_REDUCTION_CAP);
  assert.equal(maxSummary.buildTimeReduction, COMBINED_IRON_ALL_JOB_TIME_REDUCTION_CAP);
  assert.equal(maxSummary.upgradeTimeReduction, COMBINED_IRON_ALL_JOB_TIME_REDUCTION_CAP);
  assert.equal(maxSummary.expandTimeReduction, COMBINED_IRON_ALL_JOB_TIME_REDUCTION_CAP);

  // Without Aqueduct / before Iron Age, combined job time cap stays 40%
  assert.equal(COMBINED_JOB_TIME_REDUCTION_CAP, 0.4);

  // Strict IRON_HEAVY gate: targetLevel 2..10 uses 0.45, targetLevel >= 11 uses 0.50
  assert.equal(getEffectiveUpgradeCostDiscountRate(maxSummary, 2), COMBINED_UPGRADE_COST_DISCOUNT_CAP);
  assert.equal(getEffectiveUpgradeCostDiscountRate(maxSummary, 10), COMBINED_UPGRADE_COST_DISCOUNT_CAP);
  assert.equal(getEffectiveUpgradeCostDiscountRate(maxSummary, 11), COMBINED_IRON_HEAVY_UPGRADE_COST_DISCOUNT_CAP);
  assert.equal(getEffectiveUpgradeCostDiscountRate(maxSummary, 15), COMBINED_IRON_HEAVY_UPGRADE_COST_DISCOUNT_CAP);

  // Construction duration floor >= 60s strictly enforced
  assert.equal(applyDurationDiscount(90, 0.5, MIN_CONSTRUCTION_DURATION_SECONDS), MIN_CONSTRUCTION_DURATION_SECONDS);
  assert.equal(applyDurationDiscount(120, 0.5, MIN_CONSTRUCTION_DURATION_SECONDS), MIN_CONSTRUCTION_DURATION_SECONDS);
});

test('ERA-3a Dynamic Council Active Job Slots (4 -> 5@Lv.1 -> 6@Lv.2) & Mid-Session FIFO Promotion', () => {
  const base = createInitialCivilizationState();
  const councilInst = makeBld('council_1', 'line_council', 1);

  // Baseline = 4 slots; under-construction Council contributes 0 extra slots (stays 4)
  assert.equal(getEffectiveMaxActiveJobs([]), 4);
  assert.equal(
    getEffectiveMaxActiveJobs([councilInst], [
      {
        id: 'j_council_place',
        kind: 'place',
        status: 'ACTIVE',
        definitionId: 'line_council',
        buildingId: 'council_1',
        crewRequired: 4,
        totalSeconds: 100,
        remainingSeconds: 100,
        paidCoins: 180,
        createdAt: 1,
      },
    ]),
    4
  );

  // Completed Council Lv.1 -> 5 slots, Lv.2 -> 6 slots
  assert.equal(getEffectiveMaxActiveJobs([councilInst], []), 5);
  assert.equal(getEffectiveMaxActiveJobs([makeBld('council_1', 'line_council', 2)], []), 6);

  // Mid-session Council placement finishes after 100s -> immediately increases slots from 4 to 5
  const gm = GridMap.fromSnapshot(base.grid);
  gm.placeBuilding('council_1', { x: 0, y: 0 }, { width: 4, height: 3 });
  const queuedJobs = Array.from({ length: 5 }, (_, i) => ({
    id: `j_extra_${i + 1}`,
    kind: 'upgrade' as const,
    status: (i < 3 ? 'ACTIVE' : 'PENDING') as 'ACTIVE' | 'PENDING',
    definitionId: 'line_hearth',
    buildingId: `h_${i + 1}`,
    targetLevel: 2,
    crewRequired: 1,
    totalSeconds: 300,
    remainingSeconds: 300,
    paidCoins: 2,
    createdAt: 20 + i,
  }));
  const councilPlaceJob = {
    id: 'j_council',
    kind: 'place' as const,
    status: 'ACTIVE' as const,
    definitionId: 'line_council',
    buildingId: 'council_1',
    crewRequired: 4,
    totalSeconds: 100,
    remainingSeconds: 100,
    paidCoins: 180,
    createdAt: 1,
  };

  // Start with 4 slots (1 council + 3 hearth active, 2 hearth pending) and 10 villagers
  const scheduled = assignJobsFifo([councilPlaceJob, ...queuedJobs], 10, 4);
  assert.equal(scheduled.activeCount, 4);

  const after100s = advanceJobs(
    {
      ...base,
      era: 'BRONZE_AGE',
      grid: gm.toSnapshot(),
      buildings: [councilInst],
      villagers: Array.from({ length: 10 }, (_, i) => ({
        id: `v${i}`,
        role: 'crafter' as const,
        recruitedAt: i,
      })),
      jobs: scheduled.jobs,
    },
    100
  );
  // Council finished -> all 5 remaining hearth jobs should now be promoted ACTIVE simultaneously!
  assert.equal(after100s.jobs.length, 5);
  assert.equal(after100s.jobs.filter((j) => j.status === 'ACTIVE').length, 5);
});

test('ERA-3a 3-Pool Villager Capacities (max 30 Paid + 1 Founder = 31) & Zero Passive Income / Reward Invariance', () => {
  const dw1 = makeBld('d1', 'line_dwelling', 1);
  const dw5 = makeBld('d1', 'line_dwelling', 5);
  const dw10 = makeBld('d1', 'line_dwelling', 10);
  const dw15 = makeBld('d1', 'line_dwelling', 15);

  assert.equal(getVillagerCapacity(dw1), 2);
  assert.equal(getVillagerCapacity(dw5), 10);
  assert.equal(getBronzeVillagerCapacity(dw5), 0);
  assert.equal(getBronzeVillagerCapacity(dw10), 10);
  assert.equal(getIronVillagerCapacity(dw10), 0);
  assert.equal(getIronVillagerCapacity(dw15), 10);

  const paidMax = getVillagerCapacity(dw15) + getBronzeVillagerCapacity(dw15) + getIronVillagerCapacity(dw15);
  assert.equal(paidMax, 30);
  assert.equal(paidMax + 1, 31);

  // Zero passive Coin income & XP unaffected by CoinBonus
  const engine = new RewardEngine(DEFAULT_REWARD_CONFIG);
  const rBase = engine.calculateReward({
    mode: 'COUNTDOWN',
    status: 'COMPLETED',
    targetMinutes: 60,
    actualFocusMinutes: 60,
    coinBonuses: [],
  });
  const rIron = engine.calculateReward({
    mode: 'COUNTDOWN',
    status: 'COMPLETED',
    targetMinutes: 60,
    actualFocusMinutes: 60,
    coinBonuses: [{ id: 'iron', source: 'BUILDING', rate: 3.5 }],
  });
  assert.equal(rIron.xpEarned, rBase.xpEarned);
  assert.ok(Math.abs(rIron.coinsEarned - rBase.coinsEarned * 4.5) < 1e-9);
});

test('ERA-3a Era-Band (bandEra, levelInBand) Helpers & K/M/B Compact Number Formatter', () => {
  for (const def of ALL_BUILDING_DEFINITIONS) {
    assert.ok(def.skinBands && def.skinBands.length >= 1);
    for (let lv = 1; lv <= def.maxLevel; lv += 1) {
      const resolved = resolveBuildingBandAtLevel(def, lv);
      assert.ok(resolved, `Missing band resolution for ${def.id} Lv.${lv}`);
      if (lv < def.maxLevel) {
        const bandCost = calculateUpgradeCostForBand(def, resolved.bandEra, resolved.levelInBand);
        const flatCost = calculateUpgradeCost(def, lv);
        assert.equal(bandCost, flatCost, `Cost mismatch for ${def.id} Lv.${lv}`);
      } else {
        assert.equal(calculateUpgradeCostForBand(def, resolved.bandEra, resolved.levelInBand), 0);
      }

      for (const eff of def.lineEffects ?? []) {
        assert.equal(
          getBandEffectRate(def, resolved.bandEra, eff.lane, resolved.levelInBand),
          getLineEffectRateAtLevel(eff, lv)
        );
        assert.equal(
          getBandTotalEffect(def, resolved.bandEra, eff.lane, resolved.levelInBand),
          getLineTotalEffectAtLevel(eff, lv)
        );
      }
    }
  }

  // Upgrade job duration (bandEra, levelInBand) matches legacy Lv.1..14 durations bit-for-bit
  const expectedMinutes = [5, 10, 15, 20, 30, 45, 60, 75, 90, 100, 120, 140, 160, 180];
  for (let lv = 1; lv <= 14; lv += 1) {
    const resolvedJob = resolveUpgradeJobBand(lv);
    const byBand = getUpgradeJobSpecForBand(resolvedJob.bandEra, resolvedJob.levelInBand);
    const flat = getUpgradeJobSpec(lv);
    assert.deepStrictEqual(byBand, flat);
    assert.equal(byBand.durationSeconds, expectedMinutes[lv - 1] * 60);
  }
  // Future Era extensibility check (e.g. MEDIEVAL band levelInBand=1..5)
  assert.ok(getUpgradeJobSpecForBand('MEDIEVAL', 1).durationSeconds > 180 * 60);

  // Full locale-aware Coin formatter preserves full digits without K/M/B compaction
  assert.equal(formatCoins(0, 'en'), '0');
  assert.equal(formatCoins(2200, 'en'), '2,200');
  assert.equal(formatCoins(9999.5, 'en'), '9,999.5');
  assert.equal(formatCoins(10000, 'en'), '10,000');
  assert.equal(formatCoins(12500, 'en'), '12,500');
  assert.equal(formatCoins(1_500_000, 'en'), '1,500,000');
  assert.equal(formatCoins(2_350_000_000, 'en'), '2,350,000,000');
  assert.equal(formatCoins(999_999.375, 'en'), '999,999.38');
  assert.equal(formatCoins(999_999.375, 'vi'), '999.999,38');
  assert.equal(formatCoins(-25000, 'en'), '-25,000');
  assert.equal(formatCoins(Number.NaN, 'en'), '0');
});
