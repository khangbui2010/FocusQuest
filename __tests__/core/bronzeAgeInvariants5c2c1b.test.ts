import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BRONZE_AGE_BUILDING_DEFINITIONS,
  STONE_AGE_BUILDING_DEFINITIONS,
  calculateUpgradeCost,
  getBuildingDefinition,
} from '../../src/core/civilization/buildingCatalog.ts';
import {
  calculateBuildingDemolishRefund,
  evaluateBuildingUnlockRequirements,
  evaluateBuildingUpgrade,
  getBuildingPlacementLimit,
} from '../../src/core/civilization/buildingUpgrade.ts';
import { getCappedCivilizationCoinBonusRate } from '../../src/core/civilization/civilizationBonusHelper.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  CivilizationState,
  sanitizeCivilizationState,
  validateCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { BRONZE_AGE_COIN_BONUS_CAP } from '../../src/core/civilization/constants.ts';
import { getEffectiveMaxLevel, getEraCoinBonusCap } from '../../src/core/civilization/eraRules.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { applyCostDiscount } from '../../src/core/civilization/villagerBuffs.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import { countMaxedBuildings, evaluateAwards } from '../../src/core/awards/awardsEngine.ts';
import { createInitialAwardState } from '../../src/core/awards/awardsState.ts';
import { DEFAULT_REWARD_CONFIG, RewardEngine } from '../../src/core/reward/rewardEngine.ts';
import {
  applyCompletedSession,
  claimQuest,
  createInitialQuestState,
  getActiveQuestDefinitions,
} from '../../src/core/quests/questEngine.ts';

const EPSILON = 1e-12;

function makeInstance(
  id: string,
  definitionId: string,
  level: number,
  position = { x: 0, y: 0 }
): BuildingInstance {
  return {
    id,
    definitionId,
    level,
    position,
    placedAt: 1_760_000_000_000,
  };
}

test('5C-2c-1b Core Cross-Chunk & Negative Coords: places 4x3, 4x2, and 3x3 Bronze footprints across negative/positive chunk seams and removes cleanly', () => {
  const grid = new GridMap();
  // Initial chunks cover [0..7] x [0..7]. Expand West (-4,0), North (0,-4), NW (-4,-4), NE (4,-4), and SW (-4,4)
  // so all negative/positive seams around x=0, x=4, y=0, y=4 are unlocked (9 chunks = 144 cells).
  assert.equal(grid.expandChunk({ x: -4, y: 0 }).success, true);
  assert.equal(grid.expandChunk({ x: 0, y: -4 }).success, true);
  assert.equal(grid.expandChunk({ x: -4, y: -4 }).success, true);
  assert.equal(grid.expandChunk({ x: 4, y: -4 }).success, true);
  assert.equal(grid.expandChunk({ x: -4, y: 4 }).success, true);
  assert.equal(grid.getUnlockedCellCount(), 9 * 16);

  const townHallDef = getBuildingDefinition('bronze_town_hall')!; // 4x3
  const longhouseDef = getBuildingDefinition('bronze_longhouse')!; // 4x2
  const fieldDef = getBuildingDefinition('bronze_irrigated_field')!; // 3x3

  // Town Hall (4x3) at (-2, -1) spans all 4 chunks: (-4,-4), (0,-4), (-4,0), (0,0)
  assert.equal(grid.canPlaceBuilding({ x: -2, y: -1 }, townHallDef.footprint).isValid, true);
  assert.equal(grid.placeBuilding('th_cross', { x: -2, y: -1 }, townHallDef.footprint).success, true);
  assert.equal(grid.getOccupiedCellCount(), 12);
  assert.equal(grid.getOccupyingBuilding(-2, -1), 'th_cross');
  assert.equal(grid.getOccupyingBuilding(1, 1), 'th_cross');

  // Longhouse (4x2) at (-2, 3) spans x=[-2..1], y=[3..4] across seams x=0 and y=4
  assert.equal(grid.canPlaceBuilding({ x: -2, y: 3 }, longhouseDef.footprint).isValid, true);
  assert.equal(grid.placeBuilding('lh_cross', { x: -2, y: 3 }, longhouseDef.footprint).success, true);

  // Irrigated Field (3x3) at (2, -2) spans x=[2..4], y=[-2..0] across seams x=4 and y=0
  assert.equal(grid.canPlaceBuilding({ x: 2, y: -2 }, fieldDef.footprint).isValid, true);
  assert.equal(grid.placeBuilding('field_cross', { x: 2, y: -2 }, fieldDef.footprint).success, true);

  assert.equal(grid.getOccupiedCellCount(), 12 + 8 + 9);

  // Snapshot round-trip preserves negative and cross-chunk occupancy
  const snap = grid.toSnapshot();
  const restored = GridMap.fromSnapshot(snap);
  assert.equal(restored.getOccupiedCellCount(), 29);
  assert.equal(restored.getOccupyingBuilding(-1, 0), 'th_cross');
  assert.equal(restored.getOccupyingBuilding(-2, 4), 'lh_cross');
  assert.equal(restored.getOccupyingBuilding(4, -2), 'field_cross');

  // Removing cross-chunk Town Hall frees all 12 cells cleanly
  assert.equal(restored.removeBuilding('th_cross').success, true);
  assert.equal(restored.getOccupiedCellCount(), 17);
  assert.equal(restored.getOccupyingBuilding(-2, -1), undefined);
  assert.equal(restored.canPlaceBuilding({ x: -2, y: -1 }, townHallDef.footprint).isValid, true);
});

test('5C-2c-1b Core Settlement Packing & Sanitizer: full 17 Stone + 17 Bronze (34 buildings, 171 cells) passes validation, while Stone Lv.6 is rejected', () => {
  const grid = new GridMap();
  // Expand to 16 chunks arranged as 4x4 chunks = 16x16 = 256 cells ([0..15] x [0..15])
  for (let cy = 0; cy < 16; cy += 4) {
    for (let cx = 0; cx < 16; cx += 4) {
      if (cx < 8 && cy < 8) continue;
      assert.equal(grid.expandChunk({ x: cx, y: cy }).success, true);
    }
  }
  assert.equal(grid.getUnlockedCellCount(), 256);

  const fullInstances: BuildingInstance[] = [];
  let seq = 1;
  for (const def of [...STONE_AGE_BUILDING_DEFINITIONS, ...BRONZE_AGE_BUILDING_DEFINITIONS]) {
    const limit = getBuildingPlacementLimit(def) ?? 1;
    const maxLv = getEffectiveMaxLevel(def, 'BRONZE_AGE');
    for (let i = 0; i < limit; i += 1) {
      let placedPos: { x: number; y: number } | null = null;
      outer: for (let y = 0; y <= 16 - def.footprint.height; y += 1) {
        for (let x = 0; x <= 16 - def.footprint.width; x += 1) {
          if (grid.canPlaceBuilding({ x, y }, def.footprint).isValid) {
            placedPos = { x, y };
            break outer;
          }
        }
      }
      assert.ok(placedPos, `Expected free slot for ${def.id} #${i + 1}`);
      const id = `full_${seq++}_${def.id}`;
      assert.equal(grid.placeBuilding(id, placedPos, def.footprint).success, true);
      fullInstances.push(makeInstance(id, def.id, maxLv, placedPos));
    }
  }

  // Exact totals: 17 Stone (63 cells) + 17 Bronze (108 cells) = 34 buildings / 171 cells
  assert.equal(fullInstances.length, 34);
  assert.equal(grid.getOccupiedCellCount(), 171);

  const validState: CivilizationState = {
    schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
    era: 'BRONZE_AGE',
    grid: grid.toSnapshot(),
    buildings: fullInstances,
    villagers: [],
    jobs: [],
    founderRole: 'crafter',
    lastUpdated: 1_760_000_000_000,
  };

  const validation = validateCivilizationState(validState);
  assert.equal(validation.isValid, true, `Unexpected validation errors: ${validation.errors.join('; ')}`);
  assert.ok(sanitizeCivilizationState(validState));

  // Mutate one Stone Economy building to level 6 in BRONZE_AGE -> MUST be rejected (Stone maxLevel <= 5)
  const illegalStoneLevelState: CivilizationState = {
    ...validState,
    buildings: validState.buildings.map((b) =>
      b.definitionId === 'stone_age_foraging_post' && b.id.startsWith('full_')
        ? { ...b, level: 6 }
        : b
    ),
  };
  const illegalValidation = validateCivilizationState(illegalStoneLevelState);
  assert.equal(illegalValidation.isValid, false);
  assert.equal(sanitizeCivilizationState(illegalStoneLevelState), null);
});

test('5C-2c-1b Core Unlock Precedence, Multi-Prerequisites & Stone Lv.5 Cap in BRONZE_AGE', () => {
  // 1. Stone buildings keep maxLevel 3/5 in BRONZE_AGE and return BUILDING_MAX_LEVEL
  const campfireDef = getBuildingDefinition('stone_age_campfire')!;
  const foragingDef = getBuildingDefinition('stone_age_foraging_post')!;
  const granaryDef = getBuildingDefinition('stone_age_food_cache')!;
  const caveDef = getBuildingDefinition('stone_age_study_cave')!;

  assert.equal(getEffectiveMaxLevel(campfireDef, 'BRONZE_AGE'), 3);
  assert.equal(getEffectiveMaxLevel(foragingDef, 'BRONZE_AGE'), 5);
  assert.equal(getEffectiveMaxLevel(granaryDef, 'BRONZE_AGE'), 5);
  assert.equal(getEffectiveMaxLevel(caveDef, 'BRONZE_AGE'), 5);

  for (const [def, lv] of [
    [foragingDef, 5],
    [granaryDef, 5],
    [caveDef, 5],
  ] as const) {
    const evalMax = evaluateBuildingUpgrade({
      instance: makeInstance(`s_${def.id}`, def.id, lv),
      definition: def,
      currentEra: 'BRONZE_AGE',
      playerLevel: 50,
      playerCoins: 100_000,
      totalVillagers: 11,
    });
    assert.equal(evalMax.canUpgrade, false);
    assert.equal(evalMax.reason, 'BUILDING_MAX_LEVEL');
  }

  // 2. Multi-prerequisite gates: bronze_town_hall requires BOTH bronze_longhouse and bronze_scribe_hall
  const townHallDef = getBuildingDefinition('bronze_town_hall')!;
  const longhouseOnly = [makeInstance('lh1', 'bronze_longhouse', 1)];
  const bothPrereqs = [
    makeInstance('lh1', 'bronze_longhouse', 1),
    makeInstance('sh1', 'bronze_scribe_hall', 1),
  ];

  // Precedence order: LEVEL -> FOCUS -> ERA -> VILLAGERS -> VILLAGER_ROLES -> PREREQUISITE_BUILDING
  const failLevel = evaluateBuildingUnlockRequirements({
    definition: townHallDef,
    playerLevel: 5,
    lifetimeFocusMinutes: 0,
    currentEra: 'STONE_AGE',
    placedBuildings: [],
  });
  assert.equal(failLevel.reason, 'CIV_REQUIRES_LEVEL');

  const failFocus = evaluateBuildingUnlockRequirements({
    definition: townHallDef,
    playerLevel: 20,
    lifetimeFocusMinutes: 500,
    currentEra: 'STONE_AGE',
    placedBuildings: [],
  });
  assert.equal(failFocus.reason, 'CIV_REQUIRES_FOCUS_MINUTES');

  const failEra = evaluateBuildingUnlockRequirements({
    definition: townHallDef,
    playerLevel: 20,
    lifetimeFocusMinutes: 2000,
    currentEra: 'STONE_AGE',
    placedBuildings: [],
  });
  assert.equal(failEra.reason, 'CIV_REQUIRES_ERA');

  const failVillagers = evaluateBuildingUnlockRequirements({
    definition: townHallDef,
    playerLevel: 20,
    lifetimeFocusMinutes: 2000,
    currentEra: 'BRONZE_AGE',
    placedBuildings: [],
    villagers: [{ role: 'smith' }, { role: 'merchant' }, { role: 'mason' }],
  });
  assert.equal(failVillagers.reason, 'CIV_REQUIRES_VILLAGERS');

  const failRoles = evaluateBuildingUnlockRequirements({
    definition: townHallDef,
    playerLevel: 20,
    lifetimeFocusMinutes: 2000,
    currentEra: 'BRONZE_AGE',
    placedBuildings: longhouseOnly,
    villagers: Array.from({ length: 14 }, () => ({ role: 'crafter' })),
  });
  assert.equal(failRoles.reason, 'CIV_REQUIRES_VILLAGER_ROLES');

  const syntheticRoster = [
    { role: 'smith' },
    { role: 'merchant' },
    { role: 'mason' },
    ...Array.from({ length: 11 }, () => ({ role: 'crafter' })),
  ];
  const missingScribe = evaluateBuildingUnlockRequirements({
    definition: townHallDef,
    playerLevel: 20,
    lifetimeFocusMinutes: 2000,
    currentEra: 'BRONZE_AGE',
    placedBuildings: longhouseOnly,
    villagers: syntheticRoster,
  });
  assert.equal(missingScribe.reason, 'CIV_REQUIRES_PREREQUISITE_BUILDING');
  assert.deepStrictEqual(missingScribe.missingPrerequisites, ['bronze_scribe_hall']);

  const scribeWip = evaluateBuildingUnlockRequirements({
    definition: townHallDef,
    playerLevel: 20,
    lifetimeFocusMinutes: 2000,
    currentEra: 'BRONZE_AGE',
    placedBuildings: bothPrereqs,
    jobs: [
      {
        id: 'j_sh_wip',
        kind: 'place',
        status: 'ACTIVE',
        definitionId: 'bronze_scribe_hall',
        buildingId: 'sh1',
        crewRequired: 2,
        totalSeconds: 7200,
        remainingSeconds: 10,
        paidCoins: 180,
        createdAt: 1,
      },
    ],
    villagers: syntheticRoster,
  });
  assert.equal(scribeWip.reason, 'CIV_REQUIRES_PREREQUISITE_BUILDING');
  assert.deepStrictEqual(scribeWip.missingPrerequisites, ['bronze_scribe_hall']);

  const allMet = evaluateBuildingUnlockRequirements({
    definition: townHallDef,
    playerLevel: 20,
    lifetimeFocusMinutes: 2000,
    currentEra: 'BRONZE_AGE',
    placedBuildings: bothPrereqs,
    jobs: [],
    villagers: syntheticRoster,
  });
  assert.equal(allMet.unlocked, true);

  // Grain Silo requires Irrigated Field completed
  const siloDef = getBuildingDefinition('bronze_grain_silo')!;
  assert.equal(
    evaluateBuildingUnlockRequirements({
      definition: siloDef,
      playerLevel: 20,
      lifetimeFocusMinutes: 2000,
      currentEra: 'BRONZE_AGE',
      placedBuildings: [],
    }).reason,
    'CIV_REQUIRES_PREREQUISITE_BUILDING'
  );
  assert.equal(
    evaluateBuildingUnlockRequirements({
      definition: siloDef,
      playerLevel: 20,
      lifetimeFocusMinutes: 2000,
      currentEra: 'BRONZE_AGE',
      placedBuildings: [makeInstance('if1', 'bronze_irrigated_field', 1)],
    }).unlocked,
    true
  );
});

test('5C-2c-1b Core Economy, Demolish, Awards master_builder & Quests: Elder -30% on Bronze Forge, 50% refund, master_builder counts Lv.10/Lv.5 only, and +250% ignores XP/Quests', () => {
  const forgeDef = getBuildingDefinition('bronze_forge')!;
  const longhouseDef = getBuildingDefinition('bronze_longhouse')!;
  const apiaryDef = getBuildingDefinition('bronze_apiary')!;
  const townHallDef = getBuildingDefinition('bronze_town_hall')!;

  // Elder -30% discount across Lv.1 -> Lv.10 on bronze_forge
  for (let lv = 1; lv < 10; lv += 1) {
    const baseUpgrade = calculateUpgradeCost(forgeDef, lv);
    const expectedNet = applyCostDiscount(baseUpgrade, 0.3);
    const ev = evaluateBuildingUpgrade({
      instance: makeInstance('f1', 'bronze_forge', lv),
      definition: forgeDef,
      currentEra: 'BRONZE_AGE',
      playerLevel: 40,
      playerCoins: 100_000,
      upgradeDiscountRate: 0.3,
      totalVillagers: 5,
    });
    assert.equal(ev.canUpgrade, true);
    assert.equal(ev.baseCost, baseUpgrade);
    assert.equal(ev.cost, expectedNet);
  }

  // Demolish refund: 50% on Forge Lv.1..10 + queued upgrade jobs
  const forgeLv3Refund = calculateBuildingDemolishRefund(forgeDef, 3, {
    upgradeJobs: [{ paidCoins: 292 }, { paidCoins: 380 }],
  });
  const forgeLv3Spent = 190 + calculateUpgradeCost(forgeDef, 1) + calculateUpgradeCost(forgeDef, 2);
  assert.equal(forgeLv3Refund, (forgeLv3Spent + 292 + 380) * 0.5);

  // AwardsEngine: countMaxedBuildings counts Longhouse Lv.5 and Economy Lv.10, ignores WIP, Apiary & Town Hall
  const awardCiv: CivilizationState = {
    schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
    era: 'BRONZE_AGE',
    grid: new GridMap().toSnapshot(),
    buildings: [
      makeInstance('lh_5', longhouseDef.id, 5), // upgradeable Bronze focus building Lv.5 -> counts
      makeInstance('bf_10', forgeDef.id, 10), // upgradeable Bronze economy Lv.10 -> counts
      makeInstance('bf_9', forgeDef.id, 9), // not maxed -> ignored
      makeInstance('ms_10_wip', 'bronze_market_stall', 1), // place job WIP -> ignored
      makeInstance('ap_1', apiaryDef.id, 1), // DECORATIVE non-upgradeable -> ignored
      makeInstance('th_1', townHallDef.id, 1), // FOCUS_SUPPORT non-upgradeable -> ignored
    ],
    villagers: [],
    jobs: [
      {
        id: 'j_ms',
        kind: 'place',
        status: 'ACTIVE',
        definitionId: 'bronze_market_stall',
        buildingId: 'ms_10_wip',
        crewRequired: 1,
        totalSeconds: 3600,
        remainingSeconds: 1800,
        paidCoins: 80,
        createdAt: 1,
      },
    ],
    founderRole: 'crafter',
    lastUpdated: 1,
  };
  assert.equal(countMaxedBuildings(awardCiv), 2);
  const evalAwards = evaluateAwards(
    createInitialAwardState(),
    {
      economy: { focusCoins: 1000, totalXP: 100_000, level: 20 },
      dailyStats: {},
      quests: createInitialQuestState(1_760_000_000_000),
      civilization: awardCiv,
      todayDateKey: '2026-11-28',
      nowMs: 1_760_000_000_000,
    },
    { markNewAsSeen: false }
  );
  const masterBuilderVm = evalAwards.viewModels.find((vm) => vm.id === 'master_builder');
  assert.ok(masterBuilderVm);
  assert.equal(masterBuilderVm.currentMetric, 2);

  // +220% legal 5C-2c-1 max exceeds Stone +150% cap, and +250% Bronze CoinBonus cap clamps excess bonuses (never affects XP or Quests)
  const legal5c2c1Buildings = [
    makeInstance('f1', 'stone_age_foraging_post', 5),
    makeInstance('f2', 'stone_age_foraging_post', 5),
    makeInstance('f3', 'stone_age_foraging_post', 5),
    makeInstance('f4', 'stone_age_foraging_post', 5),
    makeInstance('g1', 'stone_age_food_cache', 5),
    makeInstance('g2', 'stone_age_food_cache', 5),
    makeInstance('g3', 'stone_age_food_cache', 5),
    makeInstance('g4', 'stone_age_food_cache', 5),
    makeInstance('bf1', 'bronze_forge', 10),
    makeInstance('bf2', 'bronze_forge', 10),
    makeInstance('cw1', 'bronze_craft_workshop', 10),
    makeInstance('cw2', 'bronze_craft_workshop', 10),
    makeInstance('ms1', 'bronze_market_stall', 10),
    makeInstance('ms2', 'bronze_market_stall', 10),
    makeInstance('if1', 'bronze_irrigated_field', 10),
    makeInstance('if2', 'bronze_irrigated_field', 10),
    makeInstance('gs1', 'bronze_grain_silo', 10),
    makeInstance('gs2', 'bronze_grain_silo', 10),
  ];
  const full5c2c1Villagers = [
    ...Array.from({ length: 8 }, (_, i) => ({ id: `c_${i}`, role: 'crafter' as const, recruitedAt: 1 })),
    { id: 'e_1', role: 'elder' as const, recruitedAt: 2 },
  ];
  const legalMaxRate = getCappedCivilizationCoinBonusRate({
    era: 'BRONZE_AGE',
    buildings: legal5c2c1Buildings,
    villagers: full5c2c1Villagers,
    founderRole: 'woodworker',
  });
  assert.ok(Math.abs(legalMaxRate - 2.2) < EPSILON);

  const cappedBonusRate = getCappedCivilizationCoinBonusRate({
    era: 'BRONZE_AGE',
    buildings: [
      ...legal5c2c1Buildings,
      makeInstance('bf_cap_1', 'bronze_forge', 10),
      makeInstance('bf_cap_2', 'bronze_forge', 10),
      makeInstance('bf_cap_3', 'bronze_forge', 10),
      makeInstance('bf_cap_4', 'bronze_forge', 10),
    ],
    villagers: full5c2c1Villagers,
    founderRole: 'woodworker',
  });
  assert.ok(Math.abs(cappedBonusRate - BRONZE_AGE_COIN_BONUS_CAP) < EPSILON);
  assert.equal(getEraCoinBonusCap('STONE_AGE'), 1.5);
  assert.equal(getEraCoinBonusCap('BRONZE_AGE'), 2.5);

  const rewardEngine = new RewardEngine(DEFAULT_REWARD_CONFIG);
  const reward0 = rewardEngine.calculateReward({
    mode: 'COUNTDOWN',
    status: 'COMPLETED',
    targetMinutes: 60,
    actualFocusMinutes: 60,
    coinBonuses: [],
  });
  const reward250 = rewardEngine.calculateReward({
    mode: 'COUNTDOWN',
    status: 'COMPLETED',
    targetMinutes: 60,
    actualFocusMinutes: 60,
    coinBonuses: [{ id: 'cap', source: 'BUILDING', rate: cappedBonusRate }],
  });
  assert.ok(Math.abs(reward250.coinsEarned - reward0.coinsEarned * 3.5) < EPSILON);
  assert.equal(reward250.xpEarned, reward0.xpEarned);

  const nowMs = 1_760_000_000_000;
  let questState = createInitialQuestState(nowMs, { salt: 'salt' });
  const activeDaily = getActiveQuestDefinitions('DAILY', questState);
  questState = applyCompletedSession(
    questState,
    { completedDateKey: questState.dailyDateKey, completedFocusMinutes: 120 },
    nowMs
  );
  const readyQuest = activeDaily.find((q) => questState.daily[q.id]?.completed);
  assert.ok(readyQuest);
  const claimRes = claimQuest(questState, 'DAILY', readyQuest.id, nowMs);
  assert.equal(claimRes.claimed, true);
  assert.equal(claimRes.coins, readyQuest.rewardCoins);
  assert.equal(claimRes.xp, readyQuest.rewardXp);
});
