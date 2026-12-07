import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BUILDING_DEMOLISH_REFUND_RATE,
  BUILDING_UPGRADE_PLAYER_LEVEL_STEP,
  MAX_CAMPFIRE_BUILDINGS,
  MAX_ECONOMY_EFFECT_BUILDINGS,
  MAX_ELDER_HUT_BUILDINGS,
  MAX_TOTEM_BUILDINGS,
  MAX_VILLAGE_CAVES,
} from '../../src/core/civilization/constants.ts';
import {
  STONE_AGE_BUILDING_DEFINITIONS,
  calculateUpgradeCost,
  getBuildingDefinition,
} from '../../src/core/civilization/buildingCatalog.ts';
import {
  applyBuildingUpgrade,
  calculateBuildingDemolishRefund,
  calculateTotalBuildingCoinsSpent,
  canPlaceAnotherBuildingOfCategory,
  evaluateBuildingUpgrade,
  getBuildingCoinBonusRateAtLevel,
  getBuildingPlacementLimit,
  getBuildingUpgradeRequiredPlayerLevel,
  getPlacedBuildingCountByDefinition,
  getPlacedEconomyBuildingsCount,
  isBuildingCategoryUpgradeable,
  isBuildingDefinitionUpgradeable,
} from '../../src/core/civilization/buildingUpgrade.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import { extractBuildingCoinBonuses } from '../../src/core/civilization/civilizationBonusHelper.ts';
import { aggregateCoinBonus } from '../../src/core/economy/coinBonus.ts';

const EPSILON = 1e-12;

function makeInstance(definitionId: string, level = 1, id = 'bld_test'): BuildingInstance {
  return {
    id,
    definitionId,
    position: { x: 0, y: 0 },
    level,
    placedAt: 1700000000000,
  };
}

test('Core 5C-1 (Policy & Constants): category upgradeability, refund rate, and per-building placement cap invariants', () => {
  assert.equal(BUILDING_UPGRADE_PLAYER_LEVEL_STEP, 1);
  assert.equal(BUILDING_DEMOLISH_REFUND_RATE, 0.5);
  assert.equal(MAX_ECONOMY_EFFECT_BUILDINGS, 4);
  assert.equal(MAX_CAMPFIRE_BUILDINGS, 3);
  assert.equal(MAX_TOTEM_BUILDINGS, 3);
  assert.equal(MAX_ELDER_HUT_BUILDINGS, 2);
  assert.equal(MAX_VILLAGE_CAVES, 1);

  assert.equal(isBuildingCategoryUpgradeable('ECONOMY_EFFECT'), true);
  assert.equal(isBuildingCategoryUpgradeable('DECORATIVE'), false);
  assert.equal(isBuildingCategoryUpgradeable('FOCUS_SUPPORT'), false);
  assert.equal(isBuildingDefinitionUpgradeable(getBuildingDefinition('line_hearth')!), true);
  assert.equal(isBuildingDefinitionUpgradeable(getBuildingDefinition('line_wisdom')!), true);

  assert.equal(getBuildingPlacementLimit(getBuildingDefinition('line_provisions')!), 4);
  assert.equal(getBuildingPlacementLimit(getBuildingDefinition('line_hearth')!), 3);
  assert.equal(getBuildingPlacementLimit(getBuildingDefinition('line_monument')!), 3);
  assert.equal(getBuildingPlacementLimit(getBuildingDefinition('line_wisdom')!), 2);
  assert.equal(getBuildingPlacementLimit(getBuildingDefinition('line_dwelling')!), 1);
});

test('Core 5C-1 (Catalog & Refunds): exact cumulative Coins spent & 50% demolish refund across unified Stone Age lines', () => {
  const hearth = getBuildingDefinition('line_hearth')!;
  assert.equal(calculateTotalBuildingCoinsSpent(hearth, 1), 6);
  assert.equal(calculateBuildingDemolishRefund(hearth, 1), 3);
  assert.equal(calculateTotalBuildingCoinsSpent(hearth, 3), 6 + 7 + 9);
  assert.equal(calculateBuildingDemolishRefund(hearth, 3), 11);

  const monument = getBuildingDefinition('line_monument')!;
  assert.equal(calculateBuildingDemolishRefund(monument, 1), 5);
  assert.equal(calculateTotalBuildingCoinsSpent(monument, 3), 10 + 12 + 14);
  assert.equal(calculateBuildingDemolishRefund(monument, 3), 18);

  const provisions = getBuildingDefinition('line_provisions')!;
  const provCosts = [8, 10, 12, 15, 19]; // base 8 + L1->2..L4->5 (mult 1.24)
  assert.equal(calculateUpgradeCost(provisions, 1), 10);
  assert.equal(calculateUpgradeCost(provisions, 2), 12);
  assert.equal(calculateUpgradeCost(provisions, 3), 15);
  assert.equal(calculateUpgradeCost(provisions, 4), 19);
  assert.equal(calculateTotalBuildingCoinsSpent(provisions, 1), 8);
  assert.equal(calculateBuildingDemolishRefund(provisions, 1), 4);
  assert.equal(calculateTotalBuildingCoinsSpent(provisions, 3), 8 + 10 + 12);
  assert.equal(calculateBuildingDemolishRefund(provisions, 3), 15);
  assert.equal(
    calculateTotalBuildingCoinsSpent(provisions, 5),
    provCosts.reduce((sum, n) => sum + n, 0)
  );
  assert.equal(calculateBuildingDemolishRefund(provisions, 5), 32);

  // Unknown definition or invalid level must degrade safely to 0
  assert.equal(calculateBuildingDemolishRefund(undefined, 2), 0);
  assert.equal(calculateTotalBuildingCoinsSpent(provisions, 0), 0);
  assert.equal(STONE_AGE_BUILDING_DEFINITIONS.length, 5);
});

test('Core 5C-1 (Evaluator & Level Gates): verifies every gate precedence, CoinBonus preview, and applyBuildingUpgrade immutability', () => {
  const provisions = getBuildingDefinition('line_provisions')!;
  const wisdom = getBuildingDefinition('line_wisdom')!;

  // Required player levels: minPlayerLevel + currentLevel
  assert.equal(getBuildingUpgradeRequiredPlayerLevel(provisions, 1), 2);
  assert.equal(getBuildingUpgradeRequiredPlayerLevel(provisions, 4), 5);
  assert.equal(getBuildingUpgradeRequiredPlayerLevel(wisdom, 1), 3);
  assert.equal(getBuildingUpgradeRequiredPlayerLevel(wisdom, 4), 6);

  // CoinBonus progression
  assert.ok(Math.abs(getBuildingCoinBonusRateAtLevel(provisions, 1) - 0.065) < EPSILON);
  assert.ok(Math.abs(getBuildingCoinBonusRateAtLevel(provisions, 5) - 0.355) < EPSILON);
  assert.ok(Math.abs(getBuildingCoinBonusRateAtLevel(wisdom, 5) - 0) < EPSILON);

  // Missing building / invalid state
  assert.equal(
    evaluateBuildingUpgrade({
      instance: undefined,
      definition: provisions,
      currentEra: 'STONE_AGE',
      playerLevel: 10,
      playerCoins: 1000,
    }).reason,
    'BUILDING_NOT_FOUND'
  );
  assert.equal(
    evaluateBuildingUpgrade({
      instance: makeInstance('line_provisions', 0),
      definition: provisions,
      currentEra: 'STONE_AGE',
      playerLevel: 10,
      playerCoins: 1000,
    }).reason,
    'INVALID_STATE'
  );

  // Expected level concurrency mismatch
  assert.equal(
    evaluateBuildingUpgrade({
      instance: makeInstance('line_provisions', 2),
      definition: provisions,
      currentEra: 'STONE_AGE',
      playerLevel: 10,
      playerCoins: 1000,
      expectedLevel: 1,
    }).reason,
    'LEVEL_MISMATCH'
  );

  // Non-upgradeable category check (synthetic definition with no lineEffects)
  const syntheticDecorative = {
    ...provisions,
    id: 'synthetic_dec',
    category: 'DECORATIVE' as const,
    lineEffects: undefined,
    effects: [],
  };
  const nonUpRes = evaluateBuildingUpgrade({
    instance: makeInstance('synthetic_dec', 1),
    definition: syntheticDecorative,
    currentEra: 'STONE_AGE',
    playerLevel: 99,
    playerCoins: 99999,
  });
  assert.equal(nonUpRes.canUpgrade, false);
  assert.equal(nonUpRes.reason, 'NON_UPGRADEABLE_CATEGORY');
  assert.equal(nonUpRes.isCategoryUpgradeable, false);

  // Max level check in STONE_AGE (cap Lv.5)
  const maxRes = evaluateBuildingUpgrade({
    instance: makeInstance('line_provisions', 5),
    definition: provisions,
    currentEra: 'STONE_AGE',
    playerLevel: 99,
    playerCoins: 99999,
  });
  assert.equal(maxRes.canUpgrade, false);
  assert.equal(maxRes.reason, 'BUILDING_MAX_LEVEL');
  assert.equal(maxRes.nextLevel, null);

  // Player Level gate check
  const lvGate = evaluateBuildingUpgrade({
    instance: makeInstance('line_wisdom', 1),
    definition: wisdom,
    currentEra: 'STONE_AGE',
    playerLevel: 2, // needs Lv. 3
    playerCoins: 500,
  });
  assert.equal(lvGate.canUpgrade, false);
  assert.equal(lvGate.reason, 'PLAYER_LEVEL_REQUIRED');
  assert.equal(lvGate.requiredPlayerLevel, 3);
  assert.equal(lvGate.cost, 27); // Math.round(22 * 1.24)

  // Coins gate check
  const coinGate = evaluateBuildingUpgrade({
    instance: makeInstance('line_provisions', 1),
    definition: provisions,
    currentEra: 'STONE_AGE',
    playerLevel: 2,
    playerCoins: 5,
  });
  assert.equal(coinGate.canUpgrade, false);
  assert.equal(coinGate.reason, 'INSUFFICIENT_COINS');
  assert.equal(coinGate.cost, 10);
  assert.equal(coinGate.shortfallCoins, 5);

  // Happy path + pure immutability of applyBuildingUpgrade
  const orig = makeInstance('line_provisions', 1);
  const okEval = evaluateBuildingUpgrade({
    instance: orig,
    definition: provisions,
    currentEra: 'STONE_AGE',
    playerLevel: 2,
    playerCoins: 10,
    expectedLevel: 1,
  });
  assert.equal(okEval.canUpgrade, true);
  assert.equal(okEval.reason, null);
  assert.equal(okEval.nextLevel, 2);
  assert.equal(okEval.cost, 10);
  assert.equal(okEval.baseCost, 10);
  assert.equal(okEval.discountRate, 0);
  assert.ok(Math.abs(okEval.currentCoinBonusRate - 0.065) < EPSILON);
  assert.ok(Math.abs(okEval.nextCoinBonusRate - 0.135) < EPSILON);

  // Upgrade discount reduces upgrade cost while preserving baseCost
  const discountedEval = evaluateBuildingUpgrade({
    instance: orig,
    definition: provisions,
    currentEra: 'STONE_AGE',
    playerLevel: 2,
    playerCoins: 10,
    upgradeDiscountRate: 0.2,
  });
  assert.equal(discountedEval.canUpgrade, true);
  assert.equal(discountedEval.baseCost, 10);
  assert.equal(discountedEval.discountRate, 0.2);
  assert.equal(discountedEval.cost, 8);

  const upgraded = applyBuildingUpgrade(orig);
  assert.equal(orig.level, 1, 'original instance must remain immutable');
  assert.equal(upgraded.level, 2);
  assert.equal(upgraded.id, orig.id);
});

test('Core 5C-1 (Per-Building Build Limit & Stone Age Provisions CoinBonus): caps Provisions at 4 (Hướng A 4/4/4)', () => {
  const provisions = getBuildingDefinition('line_provisions')!;
  const hearth = getBuildingDefinition('line_hearth')!;
  const monument = getBuildingDefinition('line_monument')!;
  const wisdom = getBuildingDefinition('line_wisdom')!;

  const fourProvisions: BuildingInstance[] = [
    makeInstance('line_provisions', 5, 'p1'),
    makeInstance('line_provisions', 5, 'p2'),
    makeInstance('line_provisions', 5, 'p3'),
    makeInstance('line_provisions', 5, 'p4'),
    makeInstance('line_hearth', 1, 'c1'),
    makeInstance('line_wisdom', 1, 'h1'),
  ];

  assert.equal(getPlacedEconomyBuildingsCount(fourProvisions), 4);
  assert.equal(getPlacedBuildingCountByDefinition('line_provisions', fourProvisions), 4);

  // 5th Provisions is blocked at 4/4
  const anotherProvCheck = canPlaceAnotherBuildingOfCategory(provisions, fourProvisions);
  assert.equal(anotherProvCheck.allowed, false);
  assert.equal(anotherProvCheck.limit, 4);
  assert.equal(anotherProvCheck.currentCount, 4);

  const hearthCheck = canPlaceAnotherBuildingOfCategory(hearth, fourProvisions);
  assert.equal(hearthCheck.allowed, true);
  assert.equal(hearthCheck.limit, 3);
  assert.equal(hearthCheck.currentCount, 1);

  const cappedOthers: BuildingInstance[] = [
    makeInstance('line_hearth', 1, 'c1'),
    makeInstance('line_hearth', 1, 'c2'),
    makeInstance('line_hearth', 1, 'c3'),
    makeInstance('line_monument', 1, 't1'),
    makeInstance('line_monument', 1, 't2'),
    makeInstance('line_monument', 1, 't3'),
    makeInstance('line_wisdom', 1, 'h1'),
    makeInstance('line_wisdom', 1, 'h2'),
  ];
  assert.deepEqual(canPlaceAnotherBuildingOfCategory(hearth, cappedOthers), {
    allowed: false,
    limit: 3,
    currentCount: 3,
  });
  assert.deepEqual(canPlaceAnotherBuildingOfCategory(monument, cappedOthers), {
    allowed: false,
    limit: 3,
    currentCount: 3,
  });
  assert.deepEqual(canPlaceAnotherBuildingOfCategory(wisdom, cappedOthers), {
    allowed: false,
    limit: 2,
    currentCount: 2,
  });

  // After removing 1 Provisions, slot opens again
  const threeProv = fourProvisions.slice(1);
  assert.equal(canPlaceAnotherBuildingOfCategory(provisions, threeProv).allowed, true);

  // 4x line_provisions Lv.5 = 4 * 0.355 = +142% raw CoinBonus
  const bonuses = extractBuildingCoinBonuses(fourProvisions);
  assert.equal(bonuses.length, 4);
  assert.ok(Math.abs(aggregateCoinBonus(bonuses) - 1.42) < EPSILON);
});
