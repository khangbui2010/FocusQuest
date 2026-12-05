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

  const councilDef = getBuildingDefinition('line_council')!; // 4x3
  const dwellingDef = getBuildingDefinition('line_dwelling')!; // 3x3
  const workshopDef = getBuildingDefinition('line_workshop')!; // 3x2

  // Council Hall (4x3) at (-2, -1) spans all 4 chunks: (-4,-4), (0,-4), (-4,0), (0,0)
  assert.equal(grid.canPlaceBuilding({ x: -2, y: -1 }, councilDef.footprint).isValid, true);
  assert.equal(grid.placeBuilding('th_cross', { x: -2, y: -1 }, councilDef.footprint).success, true);
  assert.equal(grid.getOccupiedCellCount(), 12);
  assert.equal(grid.getOccupyingBuilding(-2, -1), 'th_cross');
  assert.equal(grid.getOccupyingBuilding(1, 1), 'th_cross');

  // Dwelling (3x3) at (-2, 2) spans x=[-2..0], y=[2..4] across seams x=0 and y=4
  assert.equal(grid.canPlaceBuilding({ x: -2, y: 2 }, dwellingDef.footprint).isValid, true);
  assert.equal(grid.placeBuilding('lh_cross', { x: -2, y: 2 }, dwellingDef.footprint).success, true);

  // Workshop (3x2) at (2, -1) spans x=[2..4], y=[-1..0] across seams x=4 and y=0
  assert.equal(grid.canPlaceBuilding({ x: 2, y: -1 }, workshopDef.footprint).isValid, true);
  assert.equal(grid.placeBuilding('field_cross', { x: 2, y: -1 }, workshopDef.footprint).success, true);

  assert.equal(grid.getOccupiedCellCount(), 12 + 9 + 6);

  // Snapshot round-trip preserves negative and cross-chunk occupancy
  const snap = grid.toSnapshot();
  const restored = GridMap.fromSnapshot(snap);
  assert.equal(restored.getOccupiedCellCount(), 27);
  assert.equal(restored.getOccupyingBuilding(-1, 0), 'th_cross');
  assert.equal(restored.getOccupyingBuilding(0, 4), 'lh_cross');
  assert.equal(restored.getOccupyingBuilding(4, -1), 'field_cross');

  // Removing cross-chunk Council Hall frees all 12 cells cleanly
  assert.equal(restored.removeBuilding('th_cross').success, true);
  assert.equal(restored.getOccupiedCellCount(), 15);
  assert.equal(restored.getOccupyingBuilding(-2, -1), undefined);
  assert.equal(restored.canPlaceBuilding({ x: -2, y: -1 }, councilDef.footprint).isValid, true);
});

test('5C-2c-1b Core Settlement Packing & Sanitizer: full 13 Stone-line + 5 Bronze-line (18 buildings, 75 cells) passes validation, while Stone-line Lv.11 is rejected in BRONZE_AGE', () => {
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
    const limit = getBuildingPlacementLimit(def, 'BRONZE_AGE') ?? 1;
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

  // Directions A totals in BRONZE_AGE: 13 Stone lines (39 cells) + 5 Bronze lines (36 cells) = 18 buildings / 75 cells
  assert.equal(fullInstances.length, 18);
  assert.equal(grid.getOccupiedCellCount(), 75);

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

  // Mutate line_provisions to level 11 in BRONZE_AGE -> MUST be rejected (BRONZE_AGE cap <= 10)
  const illegalStoneLevelState: CivilizationState = {
    ...validState,
    buildings: validState.buildings.map((b) =>
      b.definitionId === 'line_provisions' && b.id.startsWith('full_')
        ? { ...b, level: 11 }
        : b
    ),
  };
  const illegalValidation = validateCivilizationState(illegalStoneLevelState);
  assert.equal(illegalValidation.isValid, false);
  assert.equal(sanitizeCivilizationState(illegalStoneLevelState), null);
});

test('5C-2c-1b Core Unlock Precedence, Multi-Prerequisites & Era Caps in BRONZE_AGE', () => {
  // 1. Stone lines advance up to Lv.10 in BRONZE_AGE, while line_survey/workshop cap at 5 and line_council at 1
  const hearthDef = getBuildingDefinition('line_hearth')!;
  const provisionsDef = getBuildingDefinition('line_provisions')!;
  const dwellingDef = getBuildingDefinition('line_dwelling')!;
  const surveyDef = getBuildingDefinition('line_survey')!;
  const councilDef = getBuildingDefinition('line_council')!;

  assert.equal(getEffectiveMaxLevel(hearthDef, 'BRONZE_AGE'), 10);
  assert.equal(getEffectiveMaxLevel(provisionsDef, 'BRONZE_AGE'), 10);
  assert.equal(getEffectiveMaxLevel(dwellingDef, 'BRONZE_AGE'), 10);
  assert.equal(getEffectiveMaxLevel(surveyDef, 'BRONZE_AGE'), 5);
  assert.equal(getEffectiveMaxLevel(councilDef, 'BRONZE_AGE'), 1);

  for (const [def, lv] of [
    [provisionsDef, 10],
    [dwellingDef, 10],
    [surveyDef, 5],
    [councilDef, 1],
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

  // 2. Unlock precedence on line_council (LEVEL -> FOCUS -> ERA)
  const failLevel = evaluateBuildingUnlockRequirements({
    definition: councilDef,
    playerLevel: 5,
    lifetimeFocusMinutes: 0,
    currentEra: 'STONE_AGE',
    placedBuildings: [],
  });
  assert.equal(failLevel.reason, 'CIV_REQUIRES_LEVEL');

  const failFocus = evaluateBuildingUnlockRequirements({
    definition: councilDef,
    playerLevel: 20,
    lifetimeFocusMinutes: 500,
    currentEra: 'STONE_AGE',
    placedBuildings: [],
  });
  assert.equal(failFocus.reason, 'CIV_REQUIRES_FOCUS_MINUTES');

  const failEra = evaluateBuildingUnlockRequirements({
    definition: councilDef,
    playerLevel: 20,
    lifetimeFocusMinutes: 2000,
    currentEra: 'STONE_AGE',
    placedBuildings: [],
  });
  assert.equal(failEra.reason, 'CIV_REQUIRES_ERA');

  const councilUnlocked = evaluateBuildingUnlockRequirements({
    definition: councilDef,
    playerLevel: 20,
    lifetimeFocusMinutes: 2000,
    currentEra: 'BRONZE_AGE',
    placedBuildings: [],
  });
  assert.equal(councilUnlocked.unlocked, true);

  // 3. VILLAGERS -> VILLAGER_ROLES -> PREREQUISITE_BUILDING precedence on multi-prereq gates
  const syntheticGatedDef = {
    ...councilDef,
    unlockRequirements: {
      minPlayerLevel: 10,
      minTotalFocusMinutes: 900,
      minEra: 'BRONZE_AGE' as const,
      requiredVillagers: 14,
      requiredRoles: ['smith', 'merchant', 'mason'] as const,
      prerequisiteBuildingIds: ['line_dwelling', 'line_survey'] as const,
    },
  };
  const dwellingOnly = [makeInstance('dw1', 'line_dwelling', 6)];
  const bothPrereqs = [
    makeInstance('dw1', 'line_dwelling', 6),
    makeInstance('sv1', 'line_survey', 1),
  ];

  const failVillagers = evaluateBuildingUnlockRequirements({
    definition: syntheticGatedDef,
    playerLevel: 20,
    lifetimeFocusMinutes: 2000,
    currentEra: 'BRONZE_AGE',
    placedBuildings: [],
    villagers: [{ role: 'smith' }, { role: 'merchant' }, { role: 'mason' }],
  });
  assert.equal(failVillagers.reason, 'CIV_REQUIRES_VILLAGERS');

  const failRoles = evaluateBuildingUnlockRequirements({
    definition: syntheticGatedDef,
    playerLevel: 20,
    lifetimeFocusMinutes: 2000,
    currentEra: 'BRONZE_AGE',
    placedBuildings: dwellingOnly,
    villagers: Array.from({ length: 14 }, () => ({ role: 'crafter' })),
  });
  assert.equal(failRoles.reason, 'CIV_REQUIRES_VILLAGER_ROLES');

  const syntheticRoster = [
    { role: 'smith' },
    { role: 'merchant' },
    { role: 'mason' },
    ...Array.from({ length: 11 }, () => ({ role: 'crafter' })),
  ];
  const missingSurvey = evaluateBuildingUnlockRequirements({
    definition: syntheticGatedDef,
    playerLevel: 20,
    lifetimeFocusMinutes: 2000,
    currentEra: 'BRONZE_AGE',
    placedBuildings: dwellingOnly,
    villagers: syntheticRoster,
  });
  assert.equal(missingSurvey.reason, 'CIV_REQUIRES_PREREQUISITE_BUILDING');
  assert.deepStrictEqual(missingSurvey.missingPrerequisites, ['line_survey']);

  const surveyWip = evaluateBuildingUnlockRequirements({
    definition: syntheticGatedDef,
    playerLevel: 20,
    lifetimeFocusMinutes: 2000,
    currentEra: 'BRONZE_AGE',
    placedBuildings: bothPrereqs,
    jobs: [
      {
        id: 'j_sv_wip',
        kind: 'place',
        status: 'ACTIVE',
        definitionId: 'line_survey',
        buildingId: 'sv1',
        crewRequired: 2,
        totalSeconds: 5400,
        remainingSeconds: 10,
        paidCoins: 25,
        createdAt: 1,
      },
    ],
    villagers: syntheticRoster,
  });
  assert.equal(surveyWip.reason, 'CIV_REQUIRES_PREREQUISITE_BUILDING');
  assert.deepStrictEqual(surveyWip.missingPrerequisites, ['line_survey']);

  const allMet = evaluateBuildingUnlockRequirements({
    definition: syntheticGatedDef,
    playerLevel: 20,
    lifetimeFocusMinutes: 2000,
    currentEra: 'BRONZE_AGE',
    placedBuildings: bothPrereqs,
    jobs: [],
    villagers: syntheticRoster,
  });
  assert.equal(allMet.unlocked, true);
});

test('5C-2c-1b Core Economy, Demolish, Awards master_builder & Quests: Elder -30% on line_provisions, 50% refund, master_builder counts Lv.10/Lv.5 only, and +250% ignores XP/Quests', () => {
  const provDef = getBuildingDefinition('line_provisions')!;
  const dwellingDef = getBuildingDefinition('line_dwelling')!;
  const workshopDef = getBuildingDefinition('line_workshop')!;
  const surveyDef = getBuildingDefinition('line_survey')!;

  // Elder -30% discount across Lv.1 -> Lv.10 on line_provisions
  for (let lv = 1; lv < 10; lv += 1) {
    const baseUpgrade = calculateUpgradeCost(provDef, lv);
    const expectedNet = applyCostDiscount(baseUpgrade, 0.3);
    const ev = evaluateBuildingUpgrade({
      instance: makeInstance('p1', 'line_provisions', lv),
      definition: provDef,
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

  // Demolish refund: 50% on Workshop Lv.3 + queued upgrade jobs
  const workshopLv3Refund = calculateBuildingDemolishRefund(workshopDef, 3, {
    upgradeJobs: [{ paidCoins: 100 }, { paidCoins: 122 }],
  });
  const workshopLv3Spent = 55 + calculateUpgradeCost(workshopDef, 1) + calculateUpgradeCost(workshopDef, 2);
  assert.equal(workshopLv3Refund, (workshopLv3Spent + 100 + 122) * 0.5);

  // AwardsEngine: countMaxedBuildings counts Dwelling Lv.10 and Workshop Lv.5, ignores Lv.9, WIP, and non-upgradeable
  const awardCiv: CivilizationState = {
    schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
    era: 'BRONZE_AGE',
    grid: new GridMap().toSnapshot(),
    buildings: [
      makeInstance('dw_10', dwellingDef.id, 10), // maxed Dwelling Lv.10 -> counts
      makeInstance('ws_5', workshopDef.id, 5), // maxed Bronze Workshop Lv.5 -> counts
      makeInstance('pv_9', provDef.id, 9), // not maxed -> ignored
      makeInstance('sv_wip', surveyDef.id, 5), // place job WIP -> ignored
    ],
    villagers: [],
    jobs: [
      {
        id: 'j_sv',
        kind: 'place',
        status: 'ACTIVE',
        definitionId: 'line_survey',
        buildingId: 'sv_wip',
        crewRequired: 2,
        totalSeconds: 5400,
        remainingSeconds: 1800,
        paidCoins: 25,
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

  // Moderate combo stays below cap (+222%), while max Directions A Bronze (4 provisions Lv.10 = +298% + crafters) clamps cleanly at +250%
  const moderateBuildings = [0, 2, 4, 6].map((x, i) =>
    makeInstance(`pv_${i}`, 'line_provisions', 6, { x, y: 0 })
  );
  const full5c2c1Villagers = [
    ...Array.from({ length: 8 }, (_, i) => ({ id: `c_${i}`, role: 'crafter' as const, recruitedAt: 1 })),
    { id: 'e_1', role: 'elder' as const, recruitedAt: 2 },
  ];
  const moderateRate = getCappedCivilizationCoinBonusRate({
    era: 'BRONZE_AGE',
    buildings: moderateBuildings,
    villagers: full5c2c1Villagers,
    founderRole: 'woodworker',
  });
  // 4 * 0.43 (Lv.6) + 0.40 + 0.10 = 2.22
  assert.ok(Math.abs(moderateRate - 2.22) < EPSILON);

  const maxedBronzeBuildings = [0, 2, 4, 6].map((x, i) =>
    makeInstance(`pvm_${i}`, 'line_provisions', 10, { x, y: 0 })
  );
  const cappedBonusRate = getCappedCivilizationCoinBonusRate({
    era: 'BRONZE_AGE',
    buildings: maxedBronzeBuildings,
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
