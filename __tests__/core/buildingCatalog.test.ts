import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_BUILDING_DEFINITIONS,
  BRONZE_AGE_BUILDING_DEFINITIONS,
  STONE_AGE_BUILDING_DEFINITIONS,
  getBuildingDefinition,
  hasBuildingDefinition,
  getAllBuildingDefinitions,
  getBuildingDefinitionsByEra,
  getBuildingDefinitionsByCategory,
  calculateUpgradeCost,
  extractBuildingCoinBonuses,
  BuildingInstance,
} from '../../src/core/civilization/index.ts';

test('BuildingCatalog: all definition IDs are unique and well-formed', () => {
  const all = getAllBuildingDefinitions();
  assert.ok(all.length >= 6, `Expected at least 6 Stone Age buildings, found ${all.length}`);

  const seenIds = new Set<string>();
  for (const def of all) {
    assert.strictEqual(typeof def.id, 'string');
    assert.ok(def.id.length > 0, 'id must not be empty');
    assert.ok(!seenIds.has(def.id), `Duplicate definition ID detected: ${def.id}`);
    seenIds.add(def.id);
  }
});

test('BuildingCatalog: definitions cover DECORATIVE, FOCUS_SUPPORT, and ECONOMY_EFFECT categories', () => {
  const decorative = getBuildingDefinitionsByCategory('DECORATIVE');
  const focusSupport = getBuildingDefinitionsByCategory('FOCUS_SUPPORT');
  const economyEffect = getBuildingDefinitionsByCategory('ECONOMY_EFFECT');

  assert.ok(decorative.length >= 2, 'Should have at least 2 decorative buildings');
  assert.ok(focusSupport.length >= 2, 'Should have at least 2 focus support buildings');
  assert.ok(economyEffect.length >= 2, 'Should have at least 2 economy effect buildings');

  // Verify era filtering (ERA-5c-3: 5 Stone + 3 Bronze + 2 Iron + 2 Classical + 2 Medieval + 2 Renaissance = 16 unified lines)
  const stoneAge = getBuildingDefinitionsByEra('STONE_AGE');
  assert.strictEqual(stoneAge.length, 5);

  const bronzeAge = getBuildingDefinitionsByEra('BRONZE_AGE');
  assert.strictEqual(bronzeAge.length, 3);

  const ironAge = getBuildingDefinitionsByEra('IRON_AGE');
  assert.strictEqual(ironAge.length, 2);

  const classicalAge = getBuildingDefinitionsByEra('CLASSICAL');
  assert.strictEqual(classicalAge.length, 2);

  const medievalAge = getBuildingDefinitionsByEra('MEDIEVAL');
  assert.strictEqual(medievalAge.length, 2);

  const renaissanceAge = getBuildingDefinitionsByEra('RENAISSANCE');
  assert.strictEqual(renaissanceAge.length, 2);

  const industrialAge = getBuildingDefinitionsByEra('INDUSTRIAL');
  assert.strictEqual(industrialAge.length, 2);

  assert.strictEqual(
    stoneAge.length +
      bronzeAge.length +
      ironAge.length +
      classicalAge.length +
      medievalAge.length +
      renaissanceAge.length +
      industrialAge.length,
    getAllBuildingDefinitions().length
  );
  assert.strictEqual(getAllBuildingDefinitions().length, 18);
});

test('BuildingCatalog: lookups return definitions correctly and handle unknown IDs safely', () => {
  assert.strictEqual(hasBuildingDefinition('line_hearth'), true);
  assert.strictEqual(hasBuildingDefinition('line_provisions'), true);
  assert.strictEqual(hasBuildingDefinition('non_existent_building'), false);
  assert.strictEqual(hasBuildingDefinition(''), false);

  const hearth = getBuildingDefinition('line_hearth');
  assert.ok(hearth);
  assert.strictEqual(hearth!.name, 'Campfire');
  assert.strictEqual(hearth!.category, 'DECORATIVE');
  assert.strictEqual(hearth!.footprint.width, 1);
  assert.strictEqual(hearth!.footprint.height, 1);

  assert.strictEqual(getBuildingDefinition('non_existent_building'), undefined);
  assert.strictEqual(getBuildingDefinition(''), undefined);
});

test('BuildingCatalog: definitions enforce valid footprints, costs, and positive limits', () => {
  for (const def of getAllBuildingDefinitions()) {
    assert.ok(def.name.length > 0);
    assert.ok(def.description.length > 0);
    assert.ok(
      def.era === 'STONE_AGE' ||
        def.era === 'BRONZE_AGE' ||
        def.era === 'IRON_AGE' ||
        def.era === 'CLASSICAL' ||
        def.era === 'MEDIEVAL' ||
        def.era === 'RENAISSANCE' ||
        def.era === 'INDUSTRIAL'
    );

    // Footprint
    assert.ok(Number.isInteger(def.footprint.width) && def.footprint.width >= 1);
    assert.ok(Number.isInteger(def.footprint.height) && def.footprint.height >= 1);

    // Costs
    assert.ok(Number.isInteger(def.baseCost) && def.baseCost > 0);
    assert.ok(
      Number.isFinite(def.upgradeCostMultiplier) &&
        (def.maxLevel > 1 ? def.upgradeCostMultiplier > 1 : def.upgradeCostMultiplier >= 1)
    );
    assert.ok(Number.isInteger(def.maxLevel) && def.maxLevel >= 1);

    // Unlock requirements
    assert.ok(def.unlockRequirements.minPlayerLevel >= 1);
    assert.ok(def.unlockRequirements.minTotalFocusMinutes >= 0);
  }
});

test('BuildingCatalog: category & unified lineEffect rules strictly isolate CoinBonus to line_provisions', () => {
  // DECORATIVE & non-Academy FOCUS_SUPPORT lines must NEVER declare CoinBonus in effects or lineEffects
  for (const def of [
    ...getBuildingDefinitionsByCategory('DECORATIVE'),
    ...getBuildingDefinitionsByCategory('FOCUS_SUPPORT'),
  ]) {
    assert.ok((def.lineEffects?.length ?? 0) >= 1, `${def.id} must declare unified lineEffects`);
    if (def.id !== 'line_academy' && def.id !== 'line_keep') {
      for (const le of def.lineEffects ?? []) {
        assert.notStrictEqual(le.lane, 'COIN_BONUS', `${def.id} must not grant COIN_BONUS`);
      }
    }
    for (const effect of def.effects) {
      assert.notStrictEqual(effect.type, 'COIN_BONUS', `${def.id} legacy effects must not award CoinBonus`);
    }
  }

  // ECONOMY_EFFECT lines must declare positive finite lineEffects
  for (const def of getBuildingDefinitionsByCategory('ECONOMY_EFFECT')) {
    assert.ok((def.lineEffects?.length ?? 0) > 0);
    for (const le of def.lineEffects ?? []) {
      assert.ok(le.ratesByLevel.length >= def.maxLevel);
      for (const r of le.ratesByLevel) {
        assert.ok(Number.isFinite(r) && r > 0 && r <= 0.11, `Invalid rate ${r} on ${def.id}`);
      }
    }
  }
});

test('BuildingCatalog: master list is frozen and cannot be mutated externally', () => {
  assert.ok(Object.isFrozen(STONE_AGE_BUILDING_DEFINITIONS));
  assert.ok(Object.isFrozen(BRONZE_AGE_BUILDING_DEFINITIONS));
  assert.ok(Object.isFrozen(ALL_BUILDING_DEFINITIONS));
});

test('calculateUpgradeCost: computes progressive integer costs for line_provisions and returns 0 at max level', () => {
  const provisions = getBuildingDefinition('line_provisions')!;
  assert.ok(provisions);
  assert.strictEqual(provisions.baseCost, 8);
  assert.strictEqual(provisions.upgradeCostMultiplier, 1.24);
  assert.strictEqual(provisions.maxLevel, 50);

  // Level 1 -> 2: Math.round(8 * 1.24^1) = 10
  const costL1 = calculateUpgradeCost(provisions, 1);
  assert.strictEqual(costL1, 10);

  // Level 2 -> 3: Math.round(8 * 1.24^2) = 12
  const costL2 = calculateUpgradeCost(provisions, 2);
  assert.strictEqual(costL2, 12);
  assert.ok(costL2 > costL1, 'Cost must scale monotonically');

  // Level 14 -> 15: Math.round(8 * 1.24^14) = 163
  const costL14 = calculateUpgradeCost(provisions, 14);
  assert.strictEqual(costL14, Math.round(8 * Math.pow(1.24, 14)));

  // At or above maxLevel (50 in Industrial): returns 0 (cannot upgrade)
  assert.strictEqual(calculateUpgradeCost(provisions, 50), 0);
  assert.strictEqual(calculateUpgradeCost(provisions, 51), 0);

  // Invalid levels
  assert.strictEqual(calculateUpgradeCost(provisions, 0), 0);
  assert.strictEqual(calculateUpgradeCost(provisions, -1), 0);
  assert.strictEqual(calculateUpgradeCost(provisions, 1.5), 0);
});

test('extractBuildingCoinBonuses: extracts cumulative CoinBonus per level from active unified line_provisions', () => {
  const instances: BuildingInstance[] = [
    {
      id: 'inst-hearth-1',
      definitionId: 'line_hearth', // non-coin discount line: 0 coin bonus
      position: { x: 0, y: 0 },
      level: 2,
      placedAt: 1000,
    },
    {
      id: 'inst-dwelling-1',
      definitionId: 'line_dwelling', // housing: 0 coin bonus
      position: { x: 5, y: 5 },
      level: 1,
      placedAt: 1000,
    },
    {
      id: 'inst-provisions-1',
      definitionId: 'line_provisions', // Lv.3 = 0.065 + 0.07 + 0.07 = 0.205
      position: { x: 10, y: 10 },
      level: 3,
      placedAt: 1000,
    },
    {
      id: 'inst-provisions-2',
      definitionId: 'line_provisions', // Lv.1 = 0.065
      position: { x: 15, y: 15 },
      level: 1,
      placedAt: 1000,
    },
  ];

  const bonuses = extractBuildingCoinBonuses(instances);

  assert.strictEqual(bonuses.length, 2);

  assert.deepStrictEqual(bonuses[0], {
    id: 'building:inst-provisions-1',
    source: 'BUILDING',
    rate: 0.205,
  });

  assert.deepStrictEqual(bonuses[1], {
    id: 'building:inst-provisions-2',
    source: 'BUILDING',
    rate: 0.065,
  });

  // Empty, null, or malformed instances return empty array
  assert.deepStrictEqual(extractBuildingCoinBonuses([]), []);
  assert.deepStrictEqual(extractBuildingCoinBonuses(null), []);
  assert.deepStrictEqual(extractBuildingCoinBonuses(undefined), []);
});
