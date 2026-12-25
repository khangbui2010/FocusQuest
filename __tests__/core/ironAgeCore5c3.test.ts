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
  ERA_ADVANCE_FEE_DATA,
  ERA_LEVEL_RULES,
  applyEraAdvance,
  evaluateEraAdvance,
  getEffectiveMaxLevel,
  getEraAdvanceRequirements,
  getEraCoinBonusCap,
} from '../../src/core/civilization/eraRules.ts';
import { isEraUnlocked } from '../../src/core/civilization/buildingTypes.ts';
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
  Villager,
  applyVillagerRecruitment,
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
  CivilizationState,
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
  const villagers: Villager[] = [
    { id: 'v1', era: 'STONE_AGE', role: 'crafter', recruitedAt: 1 },
    { id: 'v2', era: 'STONE_AGE', role: 'elder', recruitedAt: 2 },
    { id: 'v3', era: 'STONE_AGE', role: 'woodworker', recruitedAt: 3 },
    { id: 'bv1', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 4 },
    { id: 'bv2', era: 'BRONZE_AGE', role: 'merchant', recruitedAt: 5 },
    { id: 'bv3', era: 'BRONZE_AGE', role: 'mason', recruitedAt: 6 },
  ];
  return {
    buildings,
    villagers,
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
  assert.equal(aqueduct.maxLevel, 40);
  assert.equal(getEffectiveMaxLevel(aqueduct, 'IRON_AGE'), 5);
  assert.equal(getEffectiveMaxLevel(aqueduct, 'CLASSICAL'), 12);
  assert.equal(getEffectiveMaxLevel(aqueduct, 'MEDIEVAL'), 20);
  assert.equal(getEffectiveMaxLevel(aqueduct, 'RENAISSANCE'), 29);
  assert.equal(getBuildingPlacementLimit(aqueduct, 'IRON_AGE'), 2);
  assert.deepStrictEqual(getPlaceJobSpec('line_aqueduct'), { crew: 2, durationSeconds: 7200 });

  assert.equal(guildhouse.category, 'ECONOMY_EFFECT');
  assert.deepStrictEqual(guildhouse.footprint, { width: 3, height: 3 });
  assert.equal(guildhouse.baseCost, 130);
  assert.equal(guildhouse.upgradeCostMultiplier, 1.2);
  assert.equal(guildhouse.maxLevel, 40);
  assert.equal(getEffectiveMaxLevel(guildhouse, 'IRON_AGE'), 5);
  assert.equal(getEffectiveMaxLevel(guildhouse, 'CLASSICAL'), 12);
  assert.equal(getEffectiveMaxLevel(guildhouse, 'MEDIEVAL'), 20);
  assert.equal(getEffectiveMaxLevel(guildhouse, 'RENAISSANCE'), 29);
  assert.equal(getBuildingPlacementLimit(guildhouse, 'IRON_AGE'), 1);
  assert.deepStrictEqual(getPlaceJobSpec('line_guildhouse'), { crew: 4, durationSeconds: 14400 });

  assert.equal(dwelling.maxLevel, 50);
  assert.equal(getEffectiveMaxLevel(dwelling, 'STONE_AGE'), 5);
  assert.equal(getEffectiveMaxLevel(dwelling, 'BRONZE_AGE'), 10);
  assert.equal(getEffectiveMaxLevel(dwelling, 'IRON_AGE'), 15);
  assert.equal(getEffectiveMaxLevel(dwelling, 'CLASSICAL'), 22);
  assert.equal(getEffectiveMaxLevel(dwelling, 'MEDIEVAL'), 30);
  assert.equal(getEffectiveMaxLevel(dwelling, 'RENAISSANCE'), 39);
  assert.equal(getBuildingPlacementLimit(dwelling, 'IRON_AGE'), 1);
  assert.equal(isBuildingDefinitionUpgradeable(dwelling), true);

  assert.equal(council.maxLevel, 6);
  assert.equal(getEffectiveMaxLevel(council, 'BRONZE_AGE'), 1);
  assert.equal(getEffectiveMaxLevel(council, 'IRON_AGE'), 2);
  assert.equal(getEffectiveMaxLevel(council, 'CLASSICAL'), 3);
  assert.equal(getEffectiveMaxLevel(council, 'MEDIEVAL'), 4);
  assert.equal(getEffectiveMaxLevel(council, 'RENAISSANCE'), 5);

  // Provisions Lv.15 cumulative CoinBonus = 1.16 (+116%)
  const prov = getBuildingDefinition('line_provisions')!;
  assert.equal(getEffectiveMaxLevel(prov, 'IRON_AGE'), 15);
  assert.ok(Math.abs(getBuildingCoinBonusRateAtLevel(prov, 15) - 1.16) < 1e-9);
  assert.ok(calculateUpgradeCost(prov, 14) > calculateUpgradeCost(prov, 1));
  assert.equal(calculateUpgradeCost(prov, prov.maxLevel), 0);
  const maxedProvIron = evaluateBuildingUpgrade({
    instance: makeBuilding('pv1', 'line_provisions', 15),
    definition: prov,
    currentEra: 'IRON_AGE',
    playerLevel: 50,
    playerCoins: 10_000,
  });
  assert.equal(maxedProvIron.canUpgrade, false);
  assert.equal(maxedProvIron.reason, 'BUILDING_MAX_LEVEL');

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

  const fourMetallurgists: Villager[] = Array.from({ length: 4 }, (_, i) => ({
    id: `m_${i}`,
    era: 'IRON_AGE' as const,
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
  const maxIronVillagers: Villager[] = [
    ...fourMetallurgists,
    { id: 'b1', era: 'IRON_AGE', role: 'broker', recruitedAt: 10 },
    { id: 'b2', era: 'IRON_AGE', role: 'broker', recruitedAt: 11 },
    { id: 'b3', era: 'IRON_AGE', role: 'broker', recruitedAt: 12 },
    { id: 'b4', era: 'IRON_AGE', role: 'broker', recruitedAt: 13 },
    { id: 'a1', era: 'IRON_AGE', role: 'architect', recruitedAt: 14 },
    { id: 'a2', era: 'IRON_AGE', role: 'architect', recruitedAt: 15 },
  ];
  const buffSummary = getVillagerBuffSummary(maxIronVillagers, null);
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
  const fourArchitects: Villager[] = Array.from({ length: 4 }, (_, i) => ({
    id: `arch_${i}`,
    era: 'IRON_AGE' as const,
    role: 'architect' as const,
    recruitedAt: i,
  }));
  const archSummary = getVillagerBuffSummary(fourArchitects, null);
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
    villagers: [
      ...Array.from({ length: 8 }, (_, i) => ({ id: `c_${i}`, era: 'STONE_AGE' as const, role: 'crafter' as const, recruitedAt: i })),
      ...Array.from({ length: 4 }, (_, i) => ({ id: `bm_${i}`, era: 'BRONZE_AGE' as const, role: 'merchant' as const, recruitedAt: i })),
      ...maxIronVillagers,
    ],
  });
  assert.equal(capped, 3.5);

  // applyVillagerRecruitment immutability & display/crew counters
  const appended = applyVillagerRecruitment([], {
    id: 'iv_new',
    era: 'IRON_AGE',
    role: 'broker',
    recruitedAt: 100,
  });
  assert.equal(appended.length, 1);
  assert.equal(getTotalVillagerCount(appended, 'elder'), 2);
  assert.equal(getEffectiveVillagersForDisplay(appended, 'elder').length, 2);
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
    landExpansions: happy.landExpansions,
    playerLevel: happy.playerLevel,
    totalFocusMinutes: happy.totalFocusMinutes,
    coins: happy.coins,
  });
  assert.equal(evalOk.eligible, true);
  assert.equal(evalOk.nextEra, 'IRON_AGE');
  assert.equal(evalOk.feeCoins, 4700);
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
    landExpansions: happy.landExpansions,
    playerLevel: happy.playerLevel,
    totalFocusMinutes: happy.totalFocusMinutes,
    coins: happy.coins - 1,
  });
  assert.equal(missingCoins.eligible, false);
  assert.equal(missingCoins.checks.find((c) => c.id === 'fee_coins')?.met, false);

  // applyEraAdvance Bronze -> Iron sets buffExpiresAtFocusMinutes immediately, keeping Elder timer null until Dwelling Lv.11
  const bronzeState = {
    ...createInitialCivilizationState(),
    era: 'BRONZE_AGE' as const,
    buildings: happy.buildings,
    villagers: happy.villagers,
  };
  const ironState = applyEraAdvance(bronzeState, 'BRONZE_AGE', 'IRON_AGE');
  assert.equal(ironState.era, 'IRON_AGE');
  assert.deepStrictEqual(ironState.buildings, bronzeState.buildings);
  const ironBronzeVillagers = (ironState.villagers ?? []).filter((v) => v.era === 'BRONZE_AGE');
  assert.equal(ironBronzeVillagers.length, 3);
  assert.equal(ironBronzeVillagers[0].buffExpiresAtFocusMinutes, 300);
  assert.equal(ironBronzeVillagers[0].graceStartedAtFocusMinutes ?? null, null);
  assert.equal(ironBronzeVillagers[0].retiresAtFocusMinutes ?? null, null);

  const ironAdvReq = getEraAdvanceRequirements('IRON_AGE');
  assert.ok(ironAdvReq);
  assert.equal(ironAdvReq.nextEra, 'CLASSICAL');
  assert.equal(ironAdvReq.feeCoins, ERA_ADVANCE_FEE_DATA.IRON_AGE!.feeCoins);
  assert.equal(ironAdvReq.minTotalFocusMinutes, ERA_ADVANCE_FEE_DATA.IRON_AGE!.minTotalFocusMinutes);
  assert.equal(getEraAdvanceRequirements('CLASSICAL')?.nextEra, 'MEDIEVAL');
  assert.equal(getEraAdvanceRequirements('MEDIEVAL')?.nextEra, 'RENAISSANCE');
  assert.equal(getEraAdvanceRequirements('RENAISSANCE')?.nextEra, 'INDUSTRIAL');
  assert.equal(getEraAdvanceRequirements('INDUSTRIAL'), null);
  assert.equal(
    evaluateEraAdvance({
      era: 'IRON_AGE',
      buildings: ironState.buildings,
      villagers: ironState.villagers,
      landExpansions: happy.landExpansions,
      playerLevel: happy.playerLevel,
      totalFocusMinutes: happy.totalFocusMinutes,
      coins: happy.coins,
    }).nextEra,
    'CLASSICAL'
  );
  assert.throws(
    () => applyEraAdvance(ironState, 'IRON_AGE', 'ELECTRIC'),
    (err: unknown) => err instanceof AppError && err.code === 'ERA_TARGET_INVALID'
  );

  // Awards catalog: 13 Stone + 5 Iron = 18 unlocked in Iron Age (+2 Classical + 2 Medieval + 2 Renaissance + 2 Industrial = 26 total)
  assert.equal(STONE_AGE_AWARDS_CATALOG.length, 13);
  assert.equal(IRON_AGE_AWARDS_CATALOG.length, 5);
  assert.equal(
    ALL_AWARDS_CATALOG.filter((a) => isEraUnlocked('IRON_AGE', a.availableFrom)).length,
    18
  );
  assert.equal(ALL_AWARDS_CATALOG.length, 26);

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
        villagers: [
          ...(ironState.villagers ?? []),
          { id: 'i1', era: 'IRON_AGE', role: 'metallurgist', recruitedAt: 1 },
          { id: 'i2', era: 'IRON_AGE', role: 'broker', recruitedAt: 2 },
          { id: 'i3', era: 'IRON_AGE', role: 'architect', recruitedAt: 3 },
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

  // CivilizationState validation & v7->v10 migration preserve Iron villagers in unified villagers[]
  const validGrid = new GridMap();
  assert.equal(validGrid.placeBuilding('ih', { x: 0, y: 0 }, { width: 3, height: 3 }).success, true);
  const validIron = {
    ...createInitialCivilizationState(),
    era: 'IRON_AGE' as const,
    grid: validGrid.toSnapshot(),
    villagers: [{ id: 'iv_1', era: 'IRON_AGE' as const, role: 'architect' as const, recruitedAt: 500 }],
    buildings: [makeBuilding('ih', 'line_dwelling', 11, 0, 0)],
  };
  assert.equal(validateCivilizationState(validIron).isValid, true);

  const legacyV7Iron = {
    ...createInitialCivilizationState(),
    schemaVersion: 3,
    era: 'IRON_AGE' as const,
    grid: validGrid.toSnapshot(),
    ironVillagers: [{ id: 'iv_1', role: 'architect' as const, recruitedAt: 500 }],
    buildings: [makeBuilding('ih', 'line_dwelling', 11, 0, 0)],
  };
  const mem = new MemoryStorageAdapter();
  await mem.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 7,
    [STORAGE_KEYS.CIVILIZATION]: legacyV7Iron,
  });
  await new MigrationRunner(mem).runMigrations();
  const afterMig = (await mem.get(STORAGE_KEYS.CIVILIZATION)) as CivilizationState;
  assert.equal(afterMig.era, 'IRON_AGE');
  assert.equal(afterMig.schemaVersion, 9);
  const migratedVillagers = afterMig.villagers ?? [];
  assert.equal(migratedVillagers.length, 1);
  assert.equal(migratedVillagers[0].role, 'architect');
  assert.equal(migratedVillagers[0].era, 'IRON_AGE');
});
