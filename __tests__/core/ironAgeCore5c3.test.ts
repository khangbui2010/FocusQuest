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
  const buildings: BuildingInstance[] = [];
  let idx = 0;
  for (const bReq of req.buildingRequirements) {
    for (let c = 0; c < bReq.minCount; c += 1) {
      idx += 1;
      buildings.push(makeBuilding(`b_${idx}`, bReq.definitionId, bReq.minLevel, (idx % 4) * 2, Math.floor(idx / 4) * 2));
    }
  }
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

test('5C-3 Core: 10 Iron Age buildings, footprints, multipliers, placement limits, job specs, and prereqs match spec', () => {
  assert.equal(IRON_AGE_BUILDING_DEFINITIONS.length, 10);
  assert.deepStrictEqual(
    getBuildingDefinitionsByEra('IRON_AGE').map((d) => d.id),
    [
      'iron_aqueduct',
      'iron_milestone_arch',
      'iron_hall',
      'iron_chronicle_archive',
      'iron_senate',
      'iron_watermill',
      'iron_quarry',
      'iron_canal_wharf',
      'iron_foundry',
      'iron_guildhouse',
    ]
  );

  // Decorative & Focus Support limits + footprints + maxLevels
  const aqueduct = getBuildingDefinition('iron_aqueduct')!;
  const arch = getBuildingDefinition('iron_milestone_arch')!;
  const ironHall = getBuildingDefinition('iron_hall')!;
  const archive = getBuildingDefinition('iron_chronicle_archive')!;
  const senate = getBuildingDefinition('iron_senate')!;

  assert.equal(aqueduct.category, 'DECORATIVE');
  assert.deepStrictEqual(aqueduct.footprint, { width: 3, height: 2 });
  assert.equal(aqueduct.maxLevel, 1);
  assert.equal(getBuildingPlacementLimit(aqueduct), 2);
  assert.deepStrictEqual(getPlaceJobSpec('iron_aqueduct'), { crew: 2, durationSeconds: 7200 });

  assert.equal(arch.category, 'DECORATIVE');
  assert.deepStrictEqual(arch.footprint, { width: 2, height: 2 });
  assert.equal(getBuildingPlacementLimit(arch), 2);
  assert.deepStrictEqual(getPlaceJobSpec('iron_milestone_arch'), { crew: 2, durationSeconds: 9000 });

  assert.equal(ironHall.category, 'FOCUS_SUPPORT');
  assert.deepStrictEqual(ironHall.footprint, { width: 4, height: 2 });
  assert.equal(ironHall.baseCost, 320);
  assert.equal(ironHall.upgradeCostMultiplier, 1.5);
  assert.equal(ironHall.maxLevel, 5);
  assert.equal(isBuildingDefinitionUpgradeable(ironHall), true);
  assert.equal(getBuildingPlacementLimit(ironHall), 1);
  assert.deepStrictEqual(ironHall.unlockRequirements.prerequisiteBuildingIds, ['bronze_longhouse']);
  assert.deepStrictEqual(getPlaceJobSpec('iron_hall'), { crew: 3, durationSeconds: 10800 });

  assert.equal(archive.category, 'FOCUS_SUPPORT');
  assert.deepStrictEqual(archive.footprint, { width: 3, height: 2 });
  assert.equal(archive.baseCost, 450);
  assert.equal(archive.maxLevel, 1);
  assert.equal(getBuildingPlacementLimit(archive), 1);
  assert.deepStrictEqual(archive.unlockRequirements.prerequisiteBuildingIds, ['bronze_scribe_hall']);

  assert.equal(senate.category, 'FOCUS_SUPPORT');
  assert.deepStrictEqual(senate.footprint, { width: 4, height: 3 });
  assert.equal(senate.baseCost, 900);
  assert.equal(senate.maxLevel, 1);
  assert.equal(getBuildingPlacementLimit(senate), 1);
  assert.equal(senate.unlockRequirements.requiredVillagers, 25);
  assert.deepStrictEqual(senate.unlockRequirements.requiredRoles, ['metallurgist', 'broker', 'architect']);
  assert.deepStrictEqual(senate.unlockRequirements.prerequisiteBuildingIds, ['iron_hall', 'iron_chronicle_archive']);

  // All 5 Iron economy buildings upgrade up to Lv.15 with 1.19 multiplier and max 2 instances each
  const econIds = ['iron_watermill', 'iron_quarry', 'iron_canal_wharf', 'iron_foundry', 'iron_guildhouse'];
  for (const id of econIds) {
    const def = getBuildingDefinition(id)!;
    assert.equal(def.category, 'ECONOMY_EFFECT');
    assert.equal(def.upgradeCostMultiplier, 1.19);
    assert.equal(def.maxLevel, 15);
    assert.equal(getEffectiveMaxLevel(def, 'IRON_AGE'), 15);
    assert.equal(getBuildingPlacementLimit(def), 2);
    assert.ok(calculateUpgradeCost(def, 14) > calculateUpgradeCost(def, 1));
    assert.equal(calculateUpgradeCost(def, 15), 0);
  }

  // Iron Watermill Lv.15 bonus = 15 * 0.4% = 6%
  assert.ok(Math.abs(getBuildingCoinBonusRateAtLevel(getBuildingDefinition('iron_watermill')!, 15) - 0.06) < 1e-12);
  // Iron Guildhouse Lv.15 bonus = 15 * 0.6% = 9%
  assert.ok(Math.abs(getBuildingCoinBonusRateAtLevel(getBuildingDefinition('iron_guildhouse')!, 15) - 0.09) < 1e-12);

  // Placement limit check blocks 3rd economy building of same type and 2nd Iron Hall
  const twoWatermills = [makeBuilding('w1', 'iron_watermill'), makeBuilding('w2', 'iron_watermill')];
  assert.equal(canPlaceAnotherBuildingOfCategory(getBuildingDefinition('iron_watermill')!, twoWatermills).allowed, false);
  const oneHall = [makeBuilding('ih1', 'iron_hall')];
  assert.equal(canPlaceAnotherBuildingOfCategory(ironHall, oneHall).allowed, false);

  // Iron Senate unlock evaluation checks 25 total villagers (Stone+Founder+Bronze+Iron) + 3 Iron roles + prereq buildings
  const stoneV = Array.from({ length: 10 }, (_, i) => ({ id: `sv_${i}`, role: 'crafter' as const, recruitedAt: i }));
  const bronzeV = Array.from({ length: 10 }, (_, i) => ({ id: `bv_${i}`, role: 'smith' as const, recruitedAt: i }));
  const ironVAll = [
    { id: 'iv_1', role: 'metallurgist' as const, recruitedAt: 1 },
    { id: 'iv_2', role: 'broker' as const, recruitedAt: 2 },
    { id: 'iv_3', role: 'architect' as const, recruitedAt: 3 },
    { id: 'iv_4', role: 'architect' as const, recruitedAt: 4 },
  ]; // 10 + 1 founder + 10 + 4 = 25 total villagers
  const prereqs = [makeBuilding('ih1', 'iron_hall'), makeBuilding('ica1', 'iron_chronicle_archive')];

  const senateFailCount = evaluateBuildingUnlockRequirements({
    definition: senate,
    playerLevel: 36,
    lifetimeFocusMinutes: 6000,
    currentEra: 'IRON_AGE',
    placedBuildings: prereqs,
    villagers: stoneV,
    bronzeVillagers: bronzeV,
    ironVillagers: ironVAll.slice(0, 3), // 24 villagers total
    founderRole: 'elder',
  });
  assert.equal(senateFailCount.unlocked, false);
  assert.equal(senateFailCount.villagersLocked, true);
  assert.equal(senateFailCount.totalVillagers, 24);
  assert.equal(senateFailCount.requiredVillagers, 25);

  const senatePass = evaluateBuildingUnlockRequirements({
    definition: senate,
    playerLevel: 36,
    lifetimeFocusMinutes: 6000,
    currentEra: 'IRON_AGE',
    placedBuildings: prereqs,
    villagers: stoneV,
    bronzeVillagers: bronzeV,
    ironVillagers: ironVAll,
    founderRole: 'elder',
  });
  assert.equal(senatePass.unlocked, true);

  // Stone and Bronze ceilings remain locked at 5 and 10 even after entering IRON_AGE
  const foraging = getBuildingDefinition('stone_age_foraging_post')!;
  const market = getBuildingDefinition('bronze_market_stall')!;
  assert.equal(getEffectiveMaxLevel(foraging, 'IRON_AGE'), 5);
  assert.equal(getEffectiveMaxLevel(market, 'IRON_AGE'), 10);
  const maxedBronzeInIron = evaluateBuildingUpgrade({
    instance: makeBuilding('bm1', 'bronze_market_stall', 10),
    definition: market,
    currentEra: 'IRON_AGE',
    playerLevel: 50,
    playerCoins: 10_000,
  });
  assert.equal(maxedBronzeInIron.canUpgrade, false);
  assert.equal(maxedBronzeInIron.reason, 'BUILDING_MAX_LEVEL');
});

test('5C-3 Core: Iron villager recruitment, Metallurgist discount across all 3 eras, Architect/Broker buffs & 350% CoinBonus cap', () => {
  const ironHallLv1 = makeBuilding('ih_1', 'iron_hall', 1);
  const ironHallLv5 = makeBuilding('ih_1', 'iron_hall', 5);
  assert.equal(getIronVillagerCapacity(undefined), 0);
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

  // Cost curve 200 * 1.2^n & per-role cap 4
  assert.equal(IRON_VILLAGER_BASE_RECRUIT_COST, 200);
  assert.equal(IRON_VILLAGER_RECRUIT_COST_RATIO, 1.2);
  assert.equal(getIronVillagerRecruitCost(0), 200);
  assert.equal(getIronVillagerRecruitCost(1), 240);
  assert.equal(getIronVillagerRecruitCost(9), 1032);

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
    playerCoins: 199,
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

  // Stone Cave recruit gets 20% off (25 -> 20)
  const stoneDisc = evaluateRecruitment({
    caveBuilding: makeBuilding('c1', 'stone_age_study_cave', 5),
    villagers: [],
    founderRole: null,
    playerCoins: 100,
    role: 'elder',
    recruitDiscountRate: buffSummary.recruitDiscountRate,
  });
  assert.equal(stoneDisc.baseCost, getVillagerRecruitCost(0));
  assert.equal(stoneDisc.cost, 20);

  // Bronze Longhouse recruit gets 20% off (120 -> 96)
  const bronzeDisc = evaluateBronzeRecruitment({
    longhouseBuilding: makeBuilding('lh1', 'bronze_longhouse', 5),
    bronzeVillagers: [],
    playerCoins: 200,
    role: 'smith',
    era: 'IRON_AGE',
    recruitDiscountRate: buffSummary.recruitDiscountRate,
  });
  assert.equal(bronzeDisc.cost, 96);

  // Iron Hall recruit gets 20% off and never drops below 1 Coin
  const ironDisc = evaluateIronRecruitment({
    ironHallBuilding: ironHallLv5,
    ironVillagers: fourMetallurgists.slice(0, 1), // n=1 -> 240 base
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
    ...Array.from({ length: 2 }, (_, i) => makeBuilding(`ig_${i}`, 'iron_guildhouse', 15)), // 2 * 9% = 18%
    ...Array.from({ length: 2 }, (_, i) => makeBuilding(`bm_${i}`, 'bronze_forge', 10)),
    ...Array.from({ length: 4 }, (_, i) => makeBuilding(`sg_${i}`, 'stone_age_food_cache', 5)),
  ];
  const capped = getCappedCivilizationCoinBonusRate({
    era: 'IRON_AGE',
    buildings: massiveBuildings,
    villagers: Array.from({ length: 8 }, (_, i) => ({ id: `c_${i}`, role: 'crafter' as const, recruitedAt: i })),
    bronzeVillagers: Array.from({ length: 4 }, (_, i) => ({ id: `bm_${i}`, role: 'merchant' as const, recruitedAt: i })),
    ironVillagers: maxIronVillagers,
  });
  assert.ok(capped <= 3.5 && capped > 1.0);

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
  assert.equal(evalOk.feeCoins, 2000);
  assert.ok(evalOk.checks.every((c) => c.met));

  // Missing 1 Bronze Mason or 1 Lv.10 Forge breaks eligibility
  const missingMason = evaluateEraAdvance({
    era: 'BRONZE_AGE',
    buildings: happy.buildings,
    villagers: happy.villagers,
    bronzeVillagers: happy.bronzeVillagers.filter((v) => v.role !== 'mason'),
    landExpansions: happy.landExpansions,
    playerLevel: happy.playerLevel,
    totalFocusMinutes: happy.totalFocusMinutes,
    coins: happy.coins,
  });
  assert.equal(missingMason.eligible, false);
  assert.equal(missingMason.checks.find((c) => c.id === 'villager:mason')?.met, false);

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
  assert.deepStrictEqual(ironState.bronzeVillagers, bronzeState.bronzeVillagers);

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
          makeBuilding('ih', 'iron_hall', 5),
          makeBuilding('is', 'iron_senate', 1),
          ...['iron_watermill', 'iron_quarry', 'iron_canal_wharf', 'iron_foundry', 'iron_guildhouse'].flatMap(
            (id, i) => [makeBuilding(`${id}_1`, id, 15, i, 0), makeBuilding(`${id}_2`, id, 15, i, 1)]
          ),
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
  assert.equal(validGrid.placeBuilding('ih', { x: 0, y: 0 }, { width: 4, height: 2 }).success, true);
  const validIron = {
    ...createInitialCivilizationState(),
    era: 'IRON_AGE' as const,
    grid: validGrid.toSnapshot(),
    ironVillagers: [{ id: 'iv_1', role: 'architect' as const, recruitedAt: 500 }],
    buildings: [makeBuilding('ih', 'iron_hall', 1, 0, 0)],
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
