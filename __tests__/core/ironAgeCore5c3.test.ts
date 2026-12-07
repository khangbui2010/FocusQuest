import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  IRON_AGE_BUILDING_DEFINITIONS,
  getBuildingDefinition,
  getBuildingDefinitionsByEra,
  calculateUpgradeCost,
} from '../../src/core/civilization/buildingCatalog.ts';
import {
  canPlaceAnotherBuildingOfCategory,
  evaluateBuildingUnlockRequirements,
  evaluateBuildingUpgrade,
  getBuildingCoinBonusRateAtLevel,
  getBuildingPlacementLimit,
  isBuildingDefinitionUpgradeable,
} from '../../src/core/civilization/buildingUpgrade.ts';
import {
  BRONZE_TO_IRON_ADVANCE_REQUIREMENTS,
  ERA_LEVEL_RULES,
  applyEraAdvance,
  evaluateEraAdvance,
  getEffectiveMaxLevel,
  getEraAdvanceRequirements,
  getEraCoinBonusCap,
} from '../../src/core/civilization/eraRules.ts';
import {
  IRON_AGE_COIN_BONUS_CAP,
  IRON_HALL_SLOTS_PER_LEVEL,
  IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_CAP,
  IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_RATE,
  IRON_VILLAGER_ARCHITECT_MIN_DURATION_SECONDS,
  IRON_VILLAGER_BASE_RECRUIT_COST,
  IRON_VILLAGER_BROKER_COIN_BONUS_CAP,
  IRON_VILLAGER_BROKER_COIN_BONUS_RATE,
  IRON_VILLAGER_GUILD_COIN_BONUS,
  IRON_VILLAGER_MAX_PER_ROLE,
  IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_CAP,
  IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_RATE,
  IRON_VILLAGER_RECRUIT_COST_RATIO,
} from '../../src/core/civilization/constants.ts';
import {
  applyIronRecruitment,
  evaluateBronzeRecruitment,
  evaluateIronRecruitment,
  evaluateRecruitment,
  findIronHall,
  getEffectiveVillagersForDisplay,
  getIronVillagerCapacity,
  getIronVillagerRecruitCost,
  getVillagerRecruitCost,
} from '../../src/core/civilization/villager.ts';
import {
  applyDurationDiscount,
  getVillagerBuffSummary,
  hasIronGuildSynergy,
} from '../../src/core/civilization/villagerBuffs.ts';
import { getCappedCivilizationCoinBonusRate } from '../../src/core/civilization/civilizationBonusHelper.ts';
import { getPlaceJobSpec, getTotalVillagerCount } from '../../src/core/civilization/jobs.ts';
import {
  createInitialCivilizationState,
  validateCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import {
  ALL_AWARDS_CATALOG,
  IRON_AGE_AWARDS_CATALOG,
  STONE_AGE_AWARDS_CATALOG,
} from '../../src/core/awards/awardsCatalog.ts';
import { buildAwardViewModels, computeAwardMetrics } from '../../src/core/awards/awardsEngine.ts';
import { createInitialAwardCounters, createInitialAwardState } from '../../src/core/awards/awardsState.ts';
import { createInitialQuestState } from '../../src/core/quests/questEngine.ts';
import { MigrationRunner } from '../../src/storage/migrations/migrationRunner.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { AppError } from '../../src/types/errors.ts';

function makeBuilding(id: string, definitionId: string, level = 1, x = 0, y = 0): BuildingInstance {
  return {
    id,
    definitionId,
    level,
    position: { x, y },
    placedAt: 1_760_000_000_000,
  };
}

function buildEligibleBronzeFixture(coins = BRONZE_TO_IRON_ADVANCE_REQUIREMENTS.feeCoins) {
  const req = BRONZE_TO_IRON_ADVANCE_REQUIREMENTS;
  const buildings: BuildingInstance[] = [
    makeBuilding('b_dw', 'line_dwelling', 10, 0, 0),
    makeBuilding('b_pv1', 'line_provisions', 10, 4, 0),
    makeBuilding('b_ws1', 'line_workshop', 5, 6, 0),
  ];
  return {
    buildings,
    villagers: [
      { id: 'v1', role: 'crafter' as const, recruitedAt: 1 },
      { id: 'v2', role: 'elder' as const, recruitedAt: 2 },
      { id: 'v3', role: 'woodworker' as const, recruitedAt: 3 },
    ],
    bronzeVillagers: [
      { id: 'bv1', role: 'smith' as const, recruitedAt: 4 },
      { id: 'bv2', role: 'merchant' as const, recruitedAt: 5 },
      { id: 'bv3', role: 'mason' as const, recruitedAt: 6 },
    ],
    landExpansions: req.minLandExpansions,
    playerLevel: req.minPlayerLevel,
    totalFocusMinutes: req.minTotalFocusMinutes,
    coins,
  };
}

test('5C-3 Core: Iron Age unified lines (Aqueduct, Guildhouse), footprints, limits, job specs & era caps match spec', () => {
  assert.equal(IRON_AGE_BUILDING_DEFINITIONS.length, 2);
  assert.deepStrictEqual(
    getBuildingDefinitionsByEra('IRON_AGE').map((d) => d.id),
    ['line_aqueduct', 'line_guildhouse']
  );

  const aqueduct = getBuildingDefinition('line_aqueduct')!;
  const guildhouse = getBuildingDefinition('line_guildhouse')!;
  const dwelling = getBuildingDefinition('line_dwelling')!;
  const council = getBuildingDefinition('line_council')!;

  assert.equal(aqueduct.category, 'DECORATIVE');
  assert.deepStrictEqual(aqueduct.footprint, { width: 3, height: 2 });
  assert.equal(aqueduct.baseCost, 160);
  assert.equal(aqueduct.upgradeCostMultiplier, 1.32);
  assert.equal(aqueduct.maxLevel, 5);
  assert.equal(getEffectiveMaxLevel(aqueduct, 'IRON_AGE'), 5);
  assert.equal(getBuildingPlacementLimit(aqueduct, 'IRON_AGE'), 2);
  assert.deepStrictEqual(getPlaceJobSpec('line_aqueduct'), { crew: 2, durationSeconds: 7200 });

  assert.equal(guildhouse.category, 'ECONOMY_EFFECT');
  assert.deepStrictEqual(guildhouse.footprint, { width: 3, height: 3 });
  assert.equal(guildhouse.baseCost, 130);
  assert.equal(guildhouse.upgradeCostMultiplier, 1.2);
  assert.equal(guildhouse.maxLevel, 5);
  assert.equal(getEffectiveMaxLevel(guildhouse, 'IRON_AGE'), 5);
  assert.equal(getBuildingPlacementLimit(guildhouse, 'IRON_AGE'), 1);
  assert.deepStrictEqual(getPlaceJobSpec('line_guildhouse'), { crew: 4, durationSeconds: 14400 });

  assert.equal(dwelling.maxLevel, 15);
  assert.equal(getEffectiveMaxLevel(dwelling, 'STONE_AGE'), 5);
  assert.equal(getEffectiveMaxLevel(dwelling, 'BRONZE_AGE'), 10);
  assert.equal(getEffectiveMaxLevel(dwelling, 'IRON_AGE'), 15);
  assert.equal(getBuildingPlacementLimit(dwelling, 'IRON_AGE'), 1);
  assert.equal(isBuildingDefinitionUpgradeable(dwelling), true);

  assert.equal(council.maxLevel, 2);
  assert.equal(getEffectiveMaxLevel(council, 'BRONZE_AGE'), 1);
  assert.equal(getEffectiveMaxLevel(council, 'IRON_AGE'), 2);

  // Provisions Lv.15 cumulative CoinBonus = 1.16 (+116%)
  const prov = getBuildingDefinition('line_provisions')!;
  assert.equal(getEffectiveMaxLevel(prov, 'IRON_AGE'), 15);
  assert.ok(Math.abs(getBuildingCoinBonusRateAtLevel(prov, 15) - 1.16) < 1e-9);
  assert.ok(calculateUpgradeCost(prov, 14) > calculateUpgradeCost(prov, 1));
  assert.equal(calculateUpgradeCost(prov, 15), 0);

  // Placement limit check blocks 3rd aqueduct & 2nd dwelling/guildhouse
  const twoAqueducts = [makeBuilding('a1', 'line_aqueduct'), makeBuilding('a2', 'line_aqueduct')];
  assert.equal(canPlaceAnotherBuildingOfCategory(aqueduct, twoAqueducts, 'IRON_AGE').allowed, false);
  const oneDwelling = [makeBuilding('dw1', 'line_dwelling', 11)];
  assert.equal(canPlaceAnotherBuildingOfCategory(dwelling, oneDwelling, 'IRON_AGE').allowed, false);

  // Bronze lines stop at Lv.10 (survey/workshop) and Lv.2 (council) in IRON_AGE
  const workshop = getBuildingDefinition('line_workshop')!;
  assert.equal(getEffectiveMaxLevel(workshop, 'BRONZE_AGE'), 5);
  assert.equal(getEffectiveMaxLevel(workshop, 'IRON_AGE'), 10);
  const maxedWorkshop = evaluateBuildingUpgrade({
    instance: makeBuilding('ws1', 'line_workshop', 10),
    definition: workshop,
    currentEra: 'IRON_AGE',
    playerLevel: 50,
    playerCoins: 10_000,
  });
  assert.equal(maxedWorkshop.canUpgrade, false);
  assert.equal(maxedWorkshop.reason, 'BUILDING_MAX_LEVEL');
});

test('5C-3 Core: Iron villager recruitment, Metallurgist discount across all 3 eras, Architect/Broker buffs & 350% CoinBonus cap', () => {
  const ironHallLv1 = makeBuilding('ih_1', 'line_dwelling', 11);
  const ironHallLv5 = makeBuilding('ih_1', 'line_dwelling', 15);
  assert.equal(getIronVillagerCapacity(undefined), 0);
  assert.equal(getIronVillagerCapacity(makeBuilding('ih_0', 'line_dwelling', 10)), 0);
  assert.equal(getIronVillagerCapacity(ironHallLv1), 2);
  assert.equal(getIronVillagerCapacity(ironHallLv5), 10);
  assert.equal(IRON_HALL_SLOTS_PER_LEVEL, 2);

  // Era-locked in STONE_AGE / BRONZE_AGE
  const lockedEval = evaluateIronRecruitment({
    ironHallBuilding: ironHallLv5,
    ironVillagers: [],
    playerCoins: 5000,
    role: 'metallurgist',
    era: 'BRONZE_AGE',
  });
  assert.equal(lockedEval.canRecruit, false);
  assert.equal(lockedEval.reason, 'CIV_IRON_VILLAGER_ERA_LOCKED');

  // Missing Iron Hall -> CIV_NO_IRON_HALL
  const noHall = evaluateIronRecruitment({
    ironHallBuilding: undefined,
    ironVillagers: [],
    playerCoins: 5000,
    role: 'broker',
    era: 'IRON_AGE',
  });
  assert.equal(noHall.canRecruit, false);
  assert.equal(noHall.reason, 'CIV_NO_IRON_HALL');

  // Cost curve 100 * 1.2^n & per-role cap 4
  assert.equal(IRON_VILLAGER_BASE_RECRUIT_COST, 100);
  assert.equal(IRON_VILLAGER_RECRUIT_COST_RATIO, 1.2);
  assert.equal(getIronVillagerRecruitCost(0), 100);
  assert.equal(getIronVillagerRecruitCost(1), 120);
  assert.equal(getIronVillagerRecruitCost(9), 516);

  const fourMetallurgists = Array.from({ length: 4 }, (_, i) => ({
    id: `m_${i}`,
    role: 'metallurgist' as const,
    recruitedAt: i,
  }));
  const roleCapEval = evaluateIronRecruitment({
    ironHallBuilding: ironHallLv5,
    ironVillagers: fourMetallurgists,
    playerCoins: 5000,
    role: 'metallurgist',
    era: 'IRON_AGE',
  });
  assert.equal(roleCapEval.canRecruit, false);
  assert.equal(roleCapEval.reason, 'CIV_IRON_VILLAGER_ROLE_CAP_REACHED');
  assert.equal(roleCapEval.roleCap, IRON_VILLAGER_MAX_PER_ROLE);

  // Capacity reached at Lv.1 (2 slots)
  const capFullEval = evaluateIronRecruitment({
    ironHallBuilding: ironHallLv1,
    ironVillagers: fourMetallurgists.slice(0, 2),
    playerCoins: 5000,
    role: 'broker',
    era: 'IRON_AGE',
  });
  assert.equal(capFullEval.canRecruit, false);
  assert.equal(capFullEval.reason, 'CIV_IRON_VILLAGER_CAPACITY_REACHED');

  // Insufficient coins
  const poorEval = evaluateIronRecruitment({
    ironHallBuilding: ironHallLv5,
    ironVillagers: [],
    playerCoins: 99,
    role: 'architect',
    era: 'IRON_AGE',
  });
  assert.equal(poorEval.canRecruit, false);
  assert.equal(poorEval.reason, 'CIV_VILLAGER_INSUFFICIENT_COINS');
  assert.equal(poorEval.shortfallCoins, 1);

  // Metallurgist discount (-5% each, cap -20% at 4) applies to Stone, Bronze, and Iron recruitment (floor 1 Coin)
  const maxIronVillagers = [
    ...fourMetallurgists,
    { id: 'b1', role: 'broker' as const, recruitedAt: 10 },
    { id: 'b2', role: 'broker' as const, recruitedAt: 11 },
    { id: 'b3', role: 'broker' as const, recruitedAt: 12 },
    { id: 'b4', role: 'broker' as const, recruitedAt: 13 },
    { id: 'a1', role: 'architect' as const, recruitedAt: 14 },
    { id: 'a2', role: 'architect' as const, recruitedAt: 15 },
  ];
  const buffSummary = getVillagerBuffSummary([], null, [], maxIronVillagers);
  assert.equal(buffSummary.recruitDiscountRate, IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_CAP);
  assert.equal(buffSummary.recruitAtCap, true);
  assert.equal(buffSummary.brokerCoinBonus, IRON_VILLAGER_BROKER_COIN_BONUS_CAP);
  assert.equal(buffSummary.brokerAtCap, true);
  assert.equal(buffSummary.expandTimeDiscountRate, 0.1);
  assert.equal(buffSummary.hasIronGuild, true);
  assert.equal(buffSummary.ironGuildCoinBonus, IRON_VILLAGER_GUILD_COIN_BONUS);
  assert.equal(hasIronGuildSynergy(maxIronVillagers), true);

  // Stone Dwelling recruit gets 20% off (25 -> 20)
  const stoneDisc = evaluateRecruitment({
    caveBuilding: makeBuilding('c1', 'line_dwelling', 5),
    villagers: [],
    founderRole: null,
    playerCoins: 100,
    role: 'elder',
    recruitDiscountRate: buffSummary.recruitDiscountRate,
  });
  assert.equal(stoneDisc.baseCost, getVillagerRecruitCost(0));
  assert.equal(stoneDisc.cost, 20);

  // Bronze-tier Dwelling recruit gets 20% off (60 -> 48)
  const bronzeDisc = evaluateBronzeRecruitment({
    longhouseBuilding: makeBuilding('lh1', 'line_dwelling', 10),
    bronzeVillagers: [],
    playerCoins: 200,
    role: 'smith',
    era: 'IRON_AGE',
    recruitDiscountRate: buffSummary.recruitDiscountRate,
  });
  assert.equal(bronzeDisc.cost, 48);

  // Iron-tier Dwelling recruit gets 20% off and never drops below 1 Coin
  const ironDisc = evaluateIronRecruitment({
    ironHallBuilding: ironHallLv5,
    ironVillagers: fourMetallurgists.slice(0, 1), // n=1 -> 120 base
    playerCoins: 500,
    role: 'broker',
    era: 'IRON_AGE',
    recruitDiscountRate: 0.999, // even extreme rate floors at 1 Coin
  });
  assert.equal(ironDisc.cost, 1);

  // Architect expand duration discount (-5% each, cap -20% at 4, floor 60s)
  const fourArchitects = Array.from({ length: 4 }, (_, i) => ({
    id: `arch_${i}`,
    role: 'architect' as const,
    recruitedAt: i,
  }));
  const archSummary = getVillagerBuffSummary([], null, [], fourArchitects);
  assert.equal(archSummary.expandTimeDiscountRate, IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_CAP);
  assert.equal(applyDurationDiscount(3600, archSummary.expandTimeDiscountRate, IRON_VILLAGER_ARCHITECT_MIN_DURATION_SECONDS), 2880);
  assert.equal(applyDurationDiscount(70, 0.5, IRON_VILLAGER_ARCHITECT_MIN_DURATION_SECONDS), 60);

  // Rate math constants sanity
  assert.equal(IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_RATE, 0.05);
  assert.equal(IRON_VILLAGER_BROKER_COIN_BONUS_RATE, 0.05);
  assert.equal(IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_RATE, 0.05);

  // Era CoinBonus cap = +350% (3.5) under IRON_AGE, aggregating Buildings + Stone + Bronze + Iron villagers
  assert.equal(getEraCoinBonusCap('IRON_AGE'), IRON_AGE_COIN_BONUS_CAP);
  assert.equal(IRON_AGE_COIN_BONUS_CAP, 3.5);
  const massiveBuildings: BuildingInstance[] = [
    ...Array.from({ length: 4 }, (_, i) => makeBuilding(`pv_${i}`, 'line_provisions', 15)), // 4 * 116% = 464%
  ];
  const capped = getCappedCivilizationCoinBonusRate({
    era: 'IRON_AGE',
    buildings: massiveBuildings,
    villagers: Array.from({ length: 8 }, (_, i) => ({ id: `c_${i}`, role: 'crafter' as const, recruitedAt: i })),
    bronzeVillagers: Array.from({ length: 4 }, (_, i) => ({ id: `bm_${i}`, role: 'merchant' as const, recruitedAt: i })),
    ironVillagers: maxIronVillagers,
  });
  assert.equal(capped, 3.5);

  // applyIronRecruitment immutability & display/crew counters
  const appended = applyIronRecruitment([], { id: 'iv_new', role: 'broker', recruitedAt: 100 });
  assert.equal(appended.length, 1);
  assert.equal(getTotalVillagerCount([], 'elder', [], appended), 2);
  assert.equal(getEffectiveVillagersForDisplay([], 'elder', [], appended).length, 2);
  assert.ok(findIronHall([ironHallLv5]));
});

test('5C-3 Core: Bronze -> Iron advance truth table, applyEraAdvance, Iron Age Awards & state migration', async () => {
  const req = BRONZE_TO_IRON_ADVANCE_REQUIREMENTS;
  assert.deepStrictEqual(getEraAdvanceRequirements('BRONZE_AGE'), req);
  assert.equal(ERA_LEVEL_RULES.IRON_AGE.upgradeCap, 15);
  assert.equal(ERA_LEVEL_RULES.IRON_AGE.provisional, false);

  const happy = buildEligibleBronzeFixture();
  const evalOk = evaluateEraAdvance({
    era: 'BRONZE_AGE',
    buildings: happy.buildings,
    villagers: happy.villagers,
    bronzeVillagers: happy.bronzeVillagers,
    landExpansions: happy.landExpansions,
    playerLevel: happy.playerLevel,
    totalFocusMinutes: happy.totalFocusMinutes,
    coins: happy.coins,
  });
  assert.equal(evalOk.eligible, true);
  assert.equal(evalOk.nextEra, 'IRON_AGE');
  assert.equal(evalOk.feeCoins, 5500);
  assert.deepStrictEqual(
    evalOk.checks.map((c) => c.id),
    ['total_focus_minutes', 'fee_coins']
  );
  assert.ok(evalOk.checks.every((c) => c.met));

  // Missing Coins or Focus Minutes breaks Bronze -> Iron eligibility
  const missingMins = evaluateEraAdvance({
    era: 'BRONZE_AGE',
    buildings: happy.buildings,
    villagers: happy.villagers,
    bronzeVillagers: happy.bronzeVillagers,
    landExpansions: happy.landExpansions,
    playerLevel: happy.playerLevel,
    totalFocusMinutes: req.minTotalFocusMinutes - 1,
    coins: happy.coins,
  });
  assert.equal(missingMins.eligible, false);
  assert.equal(missingMins.checks.find((c) => c.id === 'total_focus_minutes')?.met, false);

  const missingCoins = evaluateEraAdvance({
    era: 'BRONZE_AGE',
    buildings: happy.buildings,
    villagers: happy.villagers,
    bronzeVillagers: happy.bronzeVillagers,
    landExpansions: happy.landExpansions,
    playerLevel: happy.playerLevel,
    totalFocusMinutes: happy.totalFocusMinutes,
    coins: happy.coins - 1,
  });
  assert.equal(missingCoins.eligible, false);
  assert.equal(missingCoins.checks.find((c) => c.id === 'fee_coins')?.met, false);

  // applyEraAdvance Bronze -> Iron preserves buildings/villagers, updates only era
  const bronzeState = {
    ...createInitialCivilizationState(),
    era: 'BRONZE_AGE' as const,
    buildings: happy.buildings,
    villagers: happy.villagers,
    bronzeVillagers: happy.bronzeVillagers,
  };
  const ironState = applyEraAdvance(bronzeState, 'BRONZE_AGE', 'IRON_AGE');
  assert.equal(ironState.era, 'IRON_AGE');
  assert.deepStrictEqual(ironState.buildings, bronzeState.buildings);
  assert.equal(ironState.bronzeVillagers?.length, bronzeState.bronzeVillagers.length);
  assert.equal(ironState.bronzeVillagers?.[0].graceStartedAtFocusMinutes, 0);
  assert.equal(ironState.bronzeVillagers?.[0].retiresAtFocusMinutes, 300);

  assert.equal(getEraAdvanceRequirements('IRON_AGE'), null);
  assert.equal(
    evaluateEraAdvance({
      era: 'IRON_AGE',
      buildings: ironState.buildings,
      villagers: ironState.villagers,
      bronzeVillagers: ironState.bronzeVillagers,
      landExpansions: happy.landExpansions,
      playerLevel: happy.playerLevel,
      totalFocusMinutes: happy.totalFocusMinutes,
      coins: happy.coins,
    }).nextEra,
    null
  );
  assert.throws(
    () => applyEraAdvance(ironState, 'IRON_AGE', 'EARLY_MODERN'),
    (err: unknown) => err instanceof AppError && err.code === 'ERA_TARGET_INVALID'
  );

  // Awards catalog: 13 Stone + 5 Iron = 18; Iron awards hidden before IRON_AGE, visible & unlockable in IRON_AGE
  assert.equal(STONE_AGE_AWARDS_CATALOG.length, 13);
  assert.equal(IRON_AGE_AWARDS_CATALOG.length, 5);
  assert.equal(ALL_AWARDS_CATALOG.length, 18);

  const stoneView = buildAwardViewModels(createInitialAwardState(), {
    economy: { focusCoins: 0, totalXP: 0, level: 1 },
    dailyStats: {},
    quests: createInitialQuestState(1_760_000_000_000),
    civilization: createInitialCivilizationState(),
    todayDateKey: '2026-10-01',
    nowMs: 1_760_000_000_000,
  });
  assert.equal(stoneView.length, 13);

  const ironMetrics = computeAwardMetrics(
    {
      economy: { focusCoins: 0, totalXP: 0, level: 40 },
      dailyStats: {},
      quests: createInitialQuestState(1_760_000_000_000),
      civilization: {
        ...ironState,
        buildings: [
          makeBuilding('dw', 'line_dwelling', 15, 0, 0),
          makeBuilding('cn', 'line_council', 2, 4, 0),
          makeBuilding('aq1', 'line_aqueduct', 5, 0, 4),
          makeBuilding('aq2', 'line_aqueduct', 5, 3, 4),
          makeBuilding('gh', 'line_guildhouse', 5, 4, 4),
        ],
        ironVillagers: [
          { id: 'i1', role: 'metallurgist', recruitedAt: 1 },
          { id: 'i2', role: 'broker', recruitedAt: 2 },
          { id: 'i3', role: 'architect', recruitedAt: 3 },
        ],
      },
      todayDateKey: '2026-10-01',
      nowMs: 1_760_000_000_000,
    },
    createInitialAwardCounters()
  );
  assert.equal(ironMetrics.iron_pioneer, 1);
  assert.equal(ironMetrics.iron_hall_architect, 1);
  assert.equal(ironMetrics.iron_guild, 1);
  assert.equal(ironMetrics.iron_senate, 1);
  assert.equal(ironMetrics.iron_master, 1);

  // CivilizationState validation & migration preserve ironVillagers and IRON_AGE era
  const validGrid = new GridMap();
  assert.equal(validGrid.placeBuilding('ih', { x: 0, y: 0 }, { width: 3, height: 3 }).success, true);
  const validIron = {
    ...createInitialCivilizationState(),
    era: 'IRON_AGE' as const,
    grid: validGrid.toSnapshot(),
    ironVillagers: [{ id: 'iv_1', role: 'architect' as const, recruitedAt: 500 }],
    buildings: [makeBuilding('ih', 'line_dwelling', 11, 0, 0)],
  };
  assert.equal(validateCivilizationState(validIron).isValid, true);

  const mem = new MemoryStorageAdapter();
  await mem.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 7,
    [STORAGE_KEYS.CIVILIZATION]: validIron,
  });
  await new MigrationRunner(mem).runMigrations();
  const afterMig = (await mem.get(STORAGE_KEYS.CIVILIZATION)) as typeof validIron;
  assert.equal(afterMig.era, 'IRON_AGE');
  assert.equal(afterMig.ironVillagers.length, 1);
  assert.equal(afterMig.ironVillagers[0].role, 'architect');
});
