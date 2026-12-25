import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BRONZE_TO_IRON_ADVANCE_REQUIREMENTS,
  ERA_ADVANCE_FEE_DATA,
  ERA_LEVEL_RULES,
  STONE_TO_BRONZE_ADVANCE_REQUIREMENTS,
  evaluateEraAdvance,
  getEffectiveMaxLevel,
  getEntryLevel,
  getEraAdvanceRequirements,
  getEraUpgradeCap,
} from '../../src/core/civilization/eraRules.ts';
import { getBuildingDefinition } from '../../src/core/civilization/buildingCatalog.ts';
import {
  BuildingInstance,
  CIVILIZATION_ERAS,
  CivilizationEra,
} from '../../src/core/civilization/buildingTypes.ts';
import { Villager } from '../../src/core/civilization/villager.ts';

// Helpers for simplified 2-condition Era advance truth table tests.

test('EraRules: ERA_LEVEL_RULES caps, provisional flags, getEraUpgradeCap & getEffectiveMaxLevel', () => {
  assert.strictEqual(ERA_LEVEL_RULES.STONE_AGE.upgradeCap, 5);
  assert.strictEqual(ERA_LEVEL_RULES.STONE_AGE.provisional, false);
  assert.strictEqual(ERA_LEVEL_RULES.BRONZE_AGE.upgradeCap, 10);
  assert.strictEqual(ERA_LEVEL_RULES.BRONZE_AGE.entryFloor, 1);
  assert.strictEqual(ERA_LEVEL_RULES.BRONZE_AGE.provisional, false);
  assert.strictEqual(ERA_LEVEL_RULES.IRON_AGE.upgradeCap, 15);
  assert.strictEqual(ERA_LEVEL_RULES.IRON_AGE.entryFloor, 1);
  assert.strictEqual(ERA_LEVEL_RULES.IRON_AGE.provisional, false);

  assert.strictEqual(ERA_LEVEL_RULES.MEDIEVAL.provisional, false);
  assert.strictEqual(ERA_LEVEL_RULES.RENAISSANCE.provisional, false);
  assert.strictEqual(ERA_LEVEL_RULES.INDUSTRIAL.provisional, false);

  const provisionalEras: CivilizationEra[] = [
    'ELECTRIC',
    'MODERN',
    'FUTURISTIC',
    'INTERPLANETARY',
  ];
  for (const era of provisionalEras) {
    assert.strictEqual(ERA_LEVEL_RULES[era].provisional, true, `${era} must be provisional`);
  }

  for (const era of CIVILIZATION_ERAS) {
    assert.strictEqual(getEraUpgradeCap(era), ERA_LEVEL_RULES[era].upgradeCap);
  }
  assert.strictEqual(getEraUpgradeCap('UNKNOWN_ERA'), 5);
  assert.strictEqual(getEraUpgradeCap(null), 5);

  // Unified lines match era-banded caps across STONE_AGE / BRONZE_AGE / IRON_AGE
  assert.strictEqual(getEffectiveMaxLevel(getBuildingDefinition('line_hearth'), 'STONE_AGE'), 5);
  assert.strictEqual(getEffectiveMaxLevel(getBuildingDefinition('line_monument'), 'BRONZE_AGE'), 10);
  assert.strictEqual(getEffectiveMaxLevel(getBuildingDefinition('line_dwelling'), 'STONE_AGE'), 5);
  assert.strictEqual(getEffectiveMaxLevel(getBuildingDefinition('line_provisions'), 'STONE_AGE'), 5);
  assert.strictEqual(getEffectiveMaxLevel(getBuildingDefinition('line_provisions'), 'BRONZE_AGE'), 10);
  assert.strictEqual(getEffectiveMaxLevel(getBuildingDefinition('line_provisions'), 'IRON_AGE'), 15);
  assert.strictEqual(getEffectiveMaxLevel(getBuildingDefinition('line_survey'), 'BRONZE_AGE'), 5);
  assert.strictEqual(getEffectiveMaxLevel(getBuildingDefinition('line_survey'), 'IRON_AGE'), 10);
  assert.strictEqual(getEffectiveMaxLevel(getBuildingDefinition('line_council'), 'BRONZE_AGE'), 1);
  assert.strictEqual(getEffectiveMaxLevel(getBuildingDefinition('line_council'), 'IRON_AGE'), 2);
  // Higher catalog maxLevel is capped by STONE_AGE (5), allowed up to 10 in BRONZE_AGE, and up to 15 in IRON_AGE
  assert.strictEqual(getEffectiveMaxLevel({ maxLevel: 10 }, 'STONE_AGE'), 5);
  assert.strictEqual(getEffectiveMaxLevel({ maxLevel: 10 }, 'BRONZE_AGE'), 10);
  assert.strictEqual(getEffectiveMaxLevel({ maxLevel: 15 }, 'IRON_AGE'), 15);
  assert.strictEqual(getEffectiveMaxLevel(undefined, 'STONE_AGE'), 5);
});

test('EraRules: getEntryLevel preserves carried levels under Bronze entryFloor = 1 and caps safely', () => {
  const bronzeFloor = ERA_LEVEL_RULES.BRONZE_AGE.entryFloor;
  const bronzeCap = ERA_LEVEL_RULES.BRONZE_AGE.upgradeCap;
  assert.strictEqual(bronzeFloor, 1);

  assert.strictEqual(getEntryLevel('STONE_AGE', 1), 1);
  assert.strictEqual(getEntryLevel('BRONZE_AGE', 1), 1);
  assert.strictEqual(getEntryLevel('BRONZE_AGE', 4), 4);
  assert.strictEqual(getEntryLevel('BRONZE_AGE', 5), 5);
  assert.strictEqual(getEntryLevel('BRONZE_AGE', 7), 7);
  assert.strictEqual(getEntryLevel('BRONZE_AGE', bronzeCap), bronzeCap);
  assert.strictEqual(getEntryLevel('BRONZE_AGE', 15), bronzeCap);
  assert.strictEqual(getEntryLevel('BRONZE_AGE', -5), bronzeFloor);
  assert.strictEqual(getEntryLevel('BRONZE_AGE', Number.NaN), bronzeFloor);
  assert.strictEqual(getEntryLevel('INVALID_ERA', 3), 3);
});

test('EraRules: STONE_TO_BRONZE_ADVANCE_REQUIREMENTS & evaluateEraAdvance truth table (2 conditions: 420m + 1550C)', () => {
  const req = STONE_TO_BRONZE_ADVANCE_REQUIREMENTS;
  assert.deepStrictEqual(getEraAdvanceRequirements('STONE_AGE'), req);
  assert.deepStrictEqual(getEraAdvanceRequirements('BRONZE_AGE'), BRONZE_TO_IRON_ADVANCE_REQUIREMENTS);
  const ironAdv = getEraAdvanceRequirements('IRON_AGE');
  assert.ok(ironAdv);
  assert.strictEqual(ironAdv.feeCoins, ERA_ADVANCE_FEE_DATA.IRON_AGE!.feeCoins);
  assert.strictEqual(ironAdv.minTotalFocusMinutes, ERA_ADVANCE_FEE_DATA.IRON_AGE!.minTotalFocusMinutes);
  const classicalAdv = getEraAdvanceRequirements('CLASSICAL');
  assert.ok(classicalAdv);
  assert.strictEqual(classicalAdv.feeCoins, ERA_ADVANCE_FEE_DATA.CLASSICAL!.feeCoins);
  assert.strictEqual(classicalAdv.minTotalFocusMinutes, ERA_ADVANCE_FEE_DATA.CLASSICAL!.minTotalFocusMinutes);
  const medievalAdv = getEraAdvanceRequirements('MEDIEVAL');
  assert.ok(medievalAdv);
  assert.strictEqual(medievalAdv.feeCoins, ERA_ADVANCE_FEE_DATA.MEDIEVAL!.feeCoins);
  assert.strictEqual(medievalAdv.minTotalFocusMinutes, ERA_ADVANCE_FEE_DATA.MEDIEVAL!.minTotalFocusMinutes);
  const renaissanceAdv = getEraAdvanceRequirements('RENAISSANCE');
  assert.ok(renaissanceAdv);
  assert.strictEqual(renaissanceAdv.feeCoins, ERA_ADVANCE_FEE_DATA.RENAISSANCE!.feeCoins);
  assert.strictEqual(renaissanceAdv.minTotalFocusMinutes, ERA_ADVANCE_FEE_DATA.RENAISSANCE!.minTotalFocusMinutes);
  assert.strictEqual(getEraAdvanceRequirements('INDUSTRIAL'), null);
  assert.strictEqual(getEraAdvanceRequirements('BAD'), null);

  assert.strictEqual(req.minPlayerLevel, 1);
  assert.strictEqual(req.minTotalFocusMinutes, 420);
  assert.strictEqual(req.minLandExpansions, 0);
  assert.strictEqual(req.feeCoins, 1550);
  assert.strictEqual(req.buildingRequirements.length, 0);
  assert.strictEqual(req.villagerRequirements.length, 0);

  const baseCoins = req.feeCoins;
  const happy = evaluateEraAdvance({
    era: 'STONE_AGE',
    buildings: [],
    villagers: [],
    landExpansions: 0,
    playerLevel: 1,
    totalFocusMinutes: req.minTotalFocusMinutes,
    coins: baseCoins,
  });

  assert.strictEqual(happy.eligible, true);
  assert.strictEqual(happy.nextEra, 'BRONZE_AGE');
  assert.strictEqual(happy.feeCoins, req.feeCoins);
  assert.deepStrictEqual(
    happy.checks.map((c) => c.id),
    ['total_focus_minutes', 'fee_coins']
  );
  assert.ok(happy.checks.every((c) => c.met));
  assert.strictEqual(baseCoins, req.feeCoins);

  // 479 minutes fails (480 passes above)
  const lowMinutes = evaluateEraAdvance({
    era: 'STONE_AGE',
    buildings: [],
    villagers: [],
    landExpansions: 0,
    playerLevel: 1,
    totalFocusMinutes: req.minTotalFocusMinutes - 1,
    coins: req.feeCoins,
  });
  assert.strictEqual(lowMinutes.eligible, false);
  assert.strictEqual(lowMinutes.checks.find((c) => c.id === 'total_focus_minutes')?.met, false);

  // 2199 Coins fails (2200 passes above)
  const lowCoins = evaluateEraAdvance({
    era: 'STONE_AGE',
    buildings: [],
    villagers: [],
    landExpansions: 0,
    playerLevel: 1,
    totalFocusMinutes: req.minTotalFocusMinutes,
    coins: req.feeCoins - 1,
  });
  assert.strictEqual(lowCoins.eligible, false);
  assert.strictEqual(lowCoins.checks.find((c) => c.id === 'fee_coins')?.met, false);

  // Safe on null/undefined/frozen inputs (must not mutate frozen arrays or objects)
  assert.strictEqual(evaluateEraAdvance(null).eligible, false);
  assert.strictEqual(evaluateEraAdvance(undefined).eligible, false);
  const sampleBuildings: BuildingInstance[] = [
    { id: 'c1', definitionId: 'line_hearth', position: { x: 0, y: 0 }, level: 1, placedAt: 1 },
  ];
  const sampleVillagers: Villager[] = [{ id: 'v1', era: 'STONE_AGE', role: 'crafter', recruitedAt: 1 }];
  const frozenBuildings = Object.freeze(sampleBuildings.map((b) => Object.freeze(b)));
  const frozenVillagers = Object.freeze(sampleVillagers.map((v) => Object.freeze(v)));
  assert.strictEqual(
    evaluateEraAdvance({
      era: 'STONE_AGE',
      buildings: frozenBuildings,
      villagers: frozenVillagers,
      landExpansions: 0,
      playerLevel: 1,
      totalFocusMinutes: req.minTotalFocusMinutes,
      coins: req.feeCoins,
    }).eligible,
    true
  );
});

