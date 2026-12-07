import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  createInitialCivilizationState,
  validateCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import {
  getBuildingDefinition,
  getPlacementStartLevel,
  calculateGrossPlacementCost,
} from '../../src/core/civilization/buildingCatalog.ts';
import { calculateTotalBuildingCoinsSpent } from '../../src/core/civilization/buildingUpgrade.ts';
import {
  assignJobsFifo,
  getEraMatchedPlaceJobSpec,
  getTotalVillagerCount,
  getUpgradeJobSpec,
} from '../../src/core/civilization/jobs.ts';
import {
  applyEraAdvance,
  getEffectiveMaxLevel,
  getEraAdvanceRequirements,
} from '../../src/core/civilization/eraRules.ts';
import {
  evaluateRecruitment,
  evaluateBronzeRecruitment,
  evaluateIronRecruitment,
  getBronzeVillagerRecruitCost,
  getIronVillagerRecruitCost,
  settleVillagerRetirements,
} from '../../src/core/civilization/villager.ts';
import {
  getVillagerBuffSummary,
  getVillagerRoleCounts,
  extractVillagerCoinBonuses,
} from '../../src/core/civilization/villagerBuffs.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { computeAwardMetrics } from '../../src/core/awards/awardsEngine.ts';
import { createInitialAwardCounters } from '../../src/core/awards/awardsState.ts';
import { createInitialQuestState } from '../../src/core/quests/questEngine.ts';
import type { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';

function readDesignNumbers(): Record<string, unknown> {
  const filePath = path.resolve(import.meta.dirname, '../../docs/design_numbers.json');
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
}

test('ERA-4b Retune: Bronze->Iron requirements and Bronze/Iron villager cost tables match era4aProposed', () => {
  const bronzeReq = getEraAdvanceRequirements('STONE_AGE');
  assert.ok(bronzeReq);
  assert.equal(bronzeReq.feeCoins, 2200);
  assert.equal(bronzeReq.minTotalFocusMinutes, 480);

  const ironReq = getEraAdvanceRequirements('BRONZE_AGE');
  assert.ok(ironReq);
  assert.equal(ironReq.feeCoins, 5500);
  assert.equal(ironReq.minTotalFocusMinutes, 1380);

  const bronzeCosts = Array.from({ length: 10 }, (_, n) => getBronzeVillagerRecruitCost(n));
  assert.deepStrictEqual(bronzeCosts, [60, 74, 92, 114, 142, 176, 218, 270, 335, 416]);
  assert.equal(bronzeCosts.reduce((sum, c) => sum + c, 0), 1897);

  const ironCosts = Array.from({ length: 10 }, (_, n) => getIronVillagerRecruitCost(n));
  assert.deepStrictEqual(ironCosts, [100, 120, 144, 173, 207, 249, 299, 358, 430, 516]);
  assert.equal(ironCosts.reduce((sum, c) => sum + c, 0), 2596);
});

test('ERA-4b Placement: Era-matched startLevel, gross cost, duration, and line_dwelling crew=0 match design_numbers.json', () => {
  const dn = readDesignNumbers() as {
    era4aProposed: {
      eraMatchedPlacementGrossCostsAndMinutes: Record<string, Record<string, [number, number] | null>>;
    };
  };
  const matrix = dn.era4aProposed.eraMatchedPlacementGrossCostsAndMinutes;

  for (const [defId, specs] of Object.entries(matrix)) {
    const def = getBuildingDefinition(defId);
    assert.ok(def, `Missing building ${defId}`);

    if (specs.stoneLv1) {
      const startLv = getPlacementStartLevel(def, 'STONE_AGE');
      const grossCost = calculateGrossPlacementCost(def, startLv);
      const jobSpec = getEraMatchedPlaceJobSpec(def, 'STONE_AGE');
      assert.equal(startLv, 1, `${defId} STONE_AGE startLv`);
      assert.equal(grossCost, specs.stoneLv1[0], `${defId} STONE_AGE cost`);
      assert.equal(Math.round(jobSpec.durationSeconds / 60), specs.stoneLv1[1], `${defId} STONE_AGE minutes`);
    }

    if (specs.bronzeLv6 || specs.bronzeLv1) {
      const pair = specs.bronzeLv6 ?? specs.bronzeLv1!;
      const expectedStart = specs.bronzeLv6 ? 6 : 1;
      const startLv = getPlacementStartLevel(def, 'BRONZE_AGE');
      const grossCost = calculateGrossPlacementCost(def, startLv);
      const jobSpec = getEraMatchedPlaceJobSpec(def, 'BRONZE_AGE');
      assert.equal(startLv, expectedStart, `${defId} BRONZE_AGE startLv`);
      assert.equal(grossCost, pair[0], `${defId} BRONZE_AGE cost`);
      assert.equal(Math.round(jobSpec.durationSeconds / 60), pair[1], `${defId} BRONZE_AGE minutes`);
    }

    const ironPair = specs.ironLv11 ?? specs.ironLv6 ?? specs.ironLv2 ?? specs.ironLv1;
    if (ironPair) {
      const expectedStart = specs.ironLv11 ? 11 : specs.ironLv6 ? 6 : specs.ironLv2 ? 2 : 1;
      const startLv = getPlacementStartLevel(def, 'IRON_AGE');
      const grossCost = calculateGrossPlacementCost(def, startLv);
      const jobSpec = getEraMatchedPlaceJobSpec(def, 'IRON_AGE');
      assert.equal(startLv, expectedStart, `${defId} IRON_AGE startLv`);
      assert.equal(grossCost, ironPair[0], `${defId} IRON_AGE cost`);
      assert.equal(Math.round(jobSpec.durationSeconds / 60), ironPair[1], `${defId} IRON_AGE minutes`);
    }
  }

  // Anti-softlock Pop=0: line_dwelling MUST require 0 crew on place AND all upgrades 1..14
  const dwellingDef = getBuildingDefinition('line_dwelling')!;
  for (const era of ['STONE_AGE', 'BRONZE_AGE', 'IRON_AGE'] as const) {
    assert.equal(getEraMatchedPlaceJobSpec(dwellingDef, era).crewRequired, 0);
  }
  for (let lv = 1; lv < 15; lv++) {
    assert.equal(getUpgradeJobSpec(lv, dwellingDef).crew, 0, `line_dwelling upgrade Lv.${lv}->${lv + 1}`);
  }

  // Band-aware upgrade duration: line_aqueduct Lv.1->2 (Iron Band Lv.2) = 120m (7200s), line_survey Lv.1->2 (Bronze Band Lv.2) = 45m (2700s), line_council Lv.1->2 (Iron Band Lv.1) = 100m (6000s)
  const aqueductDef = getBuildingDefinition('line_aqueduct')!;
  const surveyDef = getBuildingDefinition('line_survey')!;
  const councilDef = getBuildingDefinition('line_council')!;
  assert.equal(getUpgradeJobSpec(1, aqueductDef).durationSeconds, 7200);
  assert.equal(getUpgradeJobSpec(1, surveyDef).durationSeconds, 2700);
  assert.equal(getUpgradeJobSpec(1, councilDef).durationSeconds, 6000);

  // Total spent coins match gross placement cost at startLevel
  assert.equal(calculateTotalBuildingCoinsSpent(getBuildingDefinition('line_provisions')!, 11), 321);
});

test('ERA-4b Lifecycle: STAGGERED_240_420 retirement, Founder last, full grace buffs, Elder Quarters & crew survival', () => {
  const base = createInitialCivilizationState();
  assert.equal(base.schemaVersion, CURRENT_CIVILIZATION_SCHEMA_VERSION);
  assert.equal(CURRENT_CIVILIZATION_SCHEMA_VERSION, 4);

  const grid = GridMap.fromSnapshot(base.grid);
  grid.placeBuilding('dw_1', { x: 0, y: 0 }, { width: 3, height: 3 });
  grid.placeBuilding('hr_1', { x: 4, y: 0 }, { width: 1, height: 1 });

  const stoneBuildings: BuildingInstance[] = [
    { id: 'dw_1', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 5, placedAt: 100 },
    { id: 'hr_1', definitionId: 'line_hearth', position: { x: 4, y: 0 }, level: 5, placedAt: 100 },
  ];

  // 10 villagers (Founder + 9 recruited Stone villagers) -> Founder MUST retire LAST!
  const stoneVillagers = Array.from({ length: 9 }, (_, i) => ({
    id: `sv_${i + 1}`,
    role: (['elder', 'crafter', 'woodworker'] as const)[i % 3],
    recruitedAt: 1000 + i * 100,
    recruitedAtFocusMinutes: 50 + i * 20,
  }));

  const stoneState = {
    ...base,
    grid: grid.toSnapshot(),
    buildings: stoneBuildings,
    founderRole: 'crafter' as const,
    founderLifecycle: {
      recruitedAtFocusMinutes: 0,
      graceStartedAtFocusMinutes: null,
      retiresAtFocusMinutes: null,
    },
    founderRetired: false,
    villagers: stoneVillagers,
    recruitedHistory: { stone: 9, bronze: 0, iron: 0 },
  };

  // Advance Stone -> Bronze at 480 completed Focus minutes
  const bronzeState = applyEraAdvance(stoneState, 'STONE_AGE', 'BRONZE_AGE', 480);
  assert.equal(bronzeState.era, 'BRONZE_AGE');
  assert.equal(bronzeState.eraAdvancedAtMinutes?.BRONZE_AGE, 480);
  assert.equal(bronzeState.founderLifecycle?.graceStartedAtFocusMinutes, 480);
  // 9 villagers -> idx 0..8 -> 480 + 240..400 = 720..880; Founder idx 9 -> 480 + 240 + 180 = 900!
  assert.equal(bronzeState.founderLifecycle?.retiresAtFocusMinutes, 900);
  assert.equal(bronzeState.villagers?.[0].retiresAtFocusMinutes, 720);
  assert.equal(bronzeState.villagers?.[8].retiresAtFocusMinutes, 880);

  // During grace (700m): Elder Quarters hold all 10 Stone villagers -> 0 Bronze dwelling slots used!
  // Validation must pass even with 0 Bronze Lv.6 Dwelling (dw_1 is only Lv.5!)
  const valDuringGrace = validateCivilizationState(bronzeState);
  assert.equal(valDuringGrace.isValid, true, valDuringGrace.errors.join('; '));

  // Buffs & crew remain 100% intact during grace (700m)
  assert.equal(
    getTotalVillagerCount(
      bronzeState.villagers,
      bronzeState.founderRole,
      bronzeState.bronzeVillagers,
      bronzeState.ironVillagers,
      bronzeState.founderRetired
    ),
    10
  );
  const buffSummaryDuringGrace = getVillagerBuffSummary(
    bronzeState.villagers,
    bronzeState.founderRole,
    bronzeState.bronzeVillagers,
    bronzeState.ironVillagers,
    bronzeState.founderRetired
  );
  assert.equal(buffSummaryDuringGrace.counts.total, 10);
  assert.ok(
    extractVillagerCoinBonuses(
      bronzeState.villagers,
      bronzeState.founderRole,
      bronzeState.bronzeVillagers,
      bronzeState.ironVillagers,
      bronzeState.founderRetired
    ).length > 0
  );

  // Old-Era recruitment is locked in BRONZE_AGE
  const stoneRecruitLocked = evaluateRecruitment({
    caveBuilding: bronzeState.buildings[0],
    villagers: bronzeState.villagers ?? [],
    founderRole: bronzeState.founderRole,
    founderRetired: bronzeState.founderRetired,
    playerCoins: 9999,
    role: 'elder',
    era: 'BRONZE_AGE',
    lifetimeRecruitedCount: bronzeState.recruitedHistory?.stone,
  });
  assert.equal(stoneRecruitLocked.canRecruit, false);
  assert.equal(stoneRecruitLocked.reason, 'CIV_STONE_VILLAGER_ERA_LOCKED');

  // At 739m, sv_1 (720m) retired, sv_2..sv_9 + Founder still active (9 total)
  const settledAt739 = settleVillagerRetirements(bronzeState, 739);
  assert.equal(settledAt739.retired.length, 1);
  assert.equal(settledAt739.retired[0].id, 'sv_1');
  assert.equal(settledAt739.state.founderRetired, false);
  assert.equal(
    getTotalVillagerCount(
      settledAt739.state.villagers,
      settledAt739.state.founderRole,
      settledAt739.state.bronzeVillagers,
      settledAt739.state.ironVillagers,
      settledAt739.state.founderRetired
    ),
    9
  );

  // At 899m, sv_1..sv_9 all retired, ONLY Founder remains!
  const settledAt899 = settleVillagerRetirements(settledAt739.state, 899);
  assert.equal(settledAt899.retired.length, 8);
  assert.equal(settledAt899.state.villagers?.length, 0);
  assert.equal(settledAt899.state.founderRetired, false);
  assert.equal(
    getTotalVillagerCount(
      settledAt899.state.villagers,
      settledAt899.state.founderRole,
      settledAt899.state.bronzeVillagers,
      settledAt899.state.ironVillagers,
      settledAt899.state.founderRetired
    ),
    1
  );

  // At 900m, Founder retires LAST -> founderRetired=true, founderRole preserved!
  const settledAt900 = settleVillagerRetirements(settledAt899.state, 900);
  assert.equal(settledAt900.retired.length, 1);
  assert.equal(settledAt900.retired[0].isFounder, true);
  assert.equal(settledAt900.state.founderRetired, true);
  assert.equal(settledAt900.state.founderRole, 'crafter');
  assert.equal(
    getTotalVillagerCount(
      settledAt900.state.villagers,
      settledAt900.state.founderRole,
      settledAt900.state.bronzeVillagers,
      settledAt900.state.ironVillagers,
      settledAt900.state.founderRetired
    ),
    0
  );
  const finalStoneRoleCounts = getVillagerRoleCounts(
    settledAt900.state.villagers,
    settledAt900.state.founderRole,
    settledAt900.state.founderRetired
  );
  assert.deepStrictEqual(finalStoneRoleCounts, {
    elder: 0,
    crafter: 0,
    woodworker: 0,
    total: 0,
  });

  // Grandfathered ACTIVE job stays ACTIVE in assignJobsFifo Pass 1 even when totalCrew drops to 0
  const grandfatheredFifo = assignJobsFifo(
    [
      {
        id: 'job_active',
        kind: 'upgrade',
        status: 'ACTIVE',
        buildingId: 'hr_1',
        definitionId: 'line_hearth',
        targetLevel: 6,
        crewRequired: 2,
        totalSeconds: 1800,
        remainingSeconds: 600,
        paidCoins: 10,
        createdAt: 100,
      },
      {
        id: 'job_pending',
        kind: 'place',
        status: 'PENDING',
        buildingId: 'ws_1',
        definitionId: 'line_workshop',
        crewRequired: 2,
        totalSeconds: 1800,
        remainingSeconds: 1800,
        paidCoins: 55,
        createdAt: 200,
      },
    ],
    0
  );
  assert.equal(grandfatheredFifo.jobs[0].status, 'ACTIVE');
  assert.equal(grandfatheredFifo.jobs[1].status, 'PENDING');

  // Monotonic Bronze recruitment cost: if 2 Bronze villagers recruited and 1 retired, next costs n=2 (92C)
  const bronzeWithHistory = {
    ...settledAt900.state,
    era: 'IRON_AGE' as const,
    buildings: [
      { id: 'dw_1', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 11, placedAt: 100 },
    ],
    recruitedHistory: { stone: 9, bronze: 2, iron: 1 },
    ironVillagers: [],
  };
  const ironEval = evaluateIronRecruitment({
    ironHallBuilding: bronzeWithHistory.buildings[0],
    ironVillagers: [],
    playerCoins: 500,
    role: 'architect',
    era: 'IRON_AGE',
    lifetimeRecruitedCount: bronzeWithHistory.recruitedHistory.iron,
  });
  assert.equal(ironEval.canRecruit, true);
  assert.equal(ironEval.cost, 120); // n=1 cost, NOT 100!

  // Locked Bronze recruitment in IRON_AGE
  const bronzeLocked = evaluateBronzeRecruitment({
    longhouseBuilding: bronzeWithHistory.buildings[0],
    bronzeVillagers: [],
    playerCoins: 500,
    role: 'smith',
    era: 'IRON_AGE',
    lifetimeRecruitedCount: 2,
  });
  assert.equal(bronzeLocked.canRecruit, false);
  assert.equal(bronzeLocked.reason, 'CIV_BRONZE_VILLAGER_ERA_LOCKED');

  // Awards never regress when villagers retire
  const counters = {
    ...createInitialAwardCounters(),
    totalVillagersRecruited: 10,
    everCompletedCohort: true,
  };
  const metrics = computeAwardMetrics(
    {
      economy: { focusCoins: 500, totalXP: 1000, level: 5 },
      dailyStats: {},
      quests: createInitialQuestState(1000),
      civilization: settledAt900.state,
      todayDateKey: '2026-12-06',
      nowMs: 1000,
    },
    counters
  );
  assert.equal(metrics.tribe, 10);
  assert.equal(metrics.tribe_complete, 1);
  assert.ok(getEffectiveMaxLevel(getBuildingDefinition('line_dwelling')!, 'IRON_AGE') === 15);
});
