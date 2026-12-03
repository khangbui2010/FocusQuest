import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  BRONZE_AGE_BUILDING_DEFINITIONS,
  IRON_AGE_BUILDING_DEFINITIONS,
  STONE_AGE_BUILDING_DEFINITIONS,
  calculateUpgradeCost,
  getBuildingDefinition,
} from '../../src/core/civilization/buildingCatalog.ts';
import {
  calculateTotalBuildingCoinsSpent,
  getBuildingCoinBonusRateAtLevel,
  getBuildingPlacementLimit,
} from '../../src/core/civilization/buildingUpgrade.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
} from '../../src/core/civilization/civilizationState.ts';
import {
  BRONZE_LONGHOUSE_SLOTS_PER_LEVEL,
  BRONZE_VILLAGER_BASE_RECRUIT_COST,
  BRONZE_VILLAGER_GUILD_COIN_BONUS,
  BRONZE_VILLAGER_MASON_MIN_DURATION_SECONDS,
  BRONZE_VILLAGER_MASON_TIME_DISCOUNT_CAP,
  BRONZE_VILLAGER_MASON_TIME_DISCOUNT_RATE,
  BRONZE_VILLAGER_MAX_PER_ROLE,
  BRONZE_VILLAGER_MERCHANT_COIN_BONUS_CAP,
  BRONZE_VILLAGER_MERCHANT_COIN_BONUS_RATE,
  BRONZE_VILLAGER_RECRUIT_COST_RATIO,
  BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_CAP,
  BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_RATE,
  CHUNK_HEIGHT,
  CHUNK_WIDTH,
  ERA_ADVANCE_ENABLED,
  INITIAL_CHUNK_COUNT,
  INITIAL_TOTAL_CELLS,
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
  BRONZE_TO_IRON_ADVANCE_REQUIREMENTS,
  ERA_LEVEL_RULES,
  STONE_TO_BRONZE_ADVANCE_REQUIREMENTS,
  getEffectiveMaxLevel,
  getEraCoinBonusCap,
} from '../../src/core/civilization/eraRules.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { getPlaceJobSpec, getUpgradeJobSpec } from '../../src/core/civilization/jobs.ts';
import {
  getExpansionCost,
  getExpansionRequiredLevel,
} from '../../src/core/civilization/landExpansion.ts';
import {
  evaluateBronzeRecruitment,
  evaluateIronRecruitment,
  evaluateRecruitment,
  getBronzeVillagerRecruitCost,
  getIronVillagerRecruitCost,
  getVillagerRecruitCost,
} from '../../src/core/civilization/villager.ts';
import { applyCostDiscount } from '../../src/core/civilization/villagerBuffs.ts';
import { CURRENT_SCHEMA_VERSION } from '../../src/storage/migrations/migrationRunner.ts';

interface DesignNumbersJson {
  schema: {
    appSchemaVersion: number;
    civilizationSchemaVersion: number;
    eraAdvanceEnabled: boolean;
  };
  stoneAge: {
    buildingTypesCount: number;
    maxNewBuildings: number;
    maxBuildingCells: number;
    coinBonusCapRate: number;
    entryFloor: number;
    upgradeCap: number;
    buildingFloorGrossCoins: number;
    buildingFullGrossCoins: number;
    advanceRequirements: {
      feeCoins: number;
      minPlayerLevel: number;
      minTotalFocusMinutes: number;
      minLandExpansions: number;
    };
    villagerRecruitment: {
      maxPaidVillagers: number;
      founderConsumesCaveSlots: number;
      founderCountsInCostFormula: boolean;
      costsWithoutFounder_n0to9: number[];
      totalWithoutFounder_n0to9: number;
      costsWithFounder_n1to10: number[];
      totalWithFounder_n1to10: number;
    };
  };
  bronzeAge: {
    buildingTypesCount: number;
    maxNewBuildings: number;
    maxBuildingCells: number;
    coinBonusCapRate: number;
    buildingCoinBonusMaxRate: number;
    entryFloor: number;
    entryFloorPolicy: string;
    upgradeCap: number;
    longhouseSlotsPerLevel: number;
    longhouseMaxSlots: number;
    longhouseGrossCoins: number;
    buildingFullGrossCoins: number;
    buildingFullNetCoinsAtSmith15Elder30: number;
    totalPlaceJobSeconds: number;
    totalUpgradeJobSeconds: number;
    totalBuildingJobSeconds: number;
    villagerRecruitment: {
      baseCost: number;
      costRatio: number;
      maxPaidVillagers: number;
      maxPerRole: number;
      costs_n0to9: number[];
      total_n0to9: number;
    };
    villagerBuffs: {
      smithPlaceDiscountRate: number;
      smithPlaceDiscountCap: number;
      merchantCoinBonusRate: number;
      merchantCoinBonusCap: number;
      masonTimeDiscountRate: number;
      masonTimeDiscountCap: number;
      masonMinDurationSeconds: number;
      bronzeGuildCoinBonus: number;
    };
  };
  combinedSettlement: {
    totalMaxBuildings: number;
    totalMaxBuildingCells: number;
    initialChunks: number;
    initialCells: number;
    cellsPerChunk: number;
    theoreticalMinExpansions: number;
    practicalMinExpansionsZeroBuffer: number;
    practicalMinExpansionsZeroBufferChunks: number;
    practicalMinExpansionsZeroBufferCells: number;
    practicalMinExpansionsTenToFifteenBuffer: number;
    practicalMinExpansionsTenToFifteenBufferChunks: number;
    practicalMinExpansionsTenToFifteenBufferCells: number;
    practicalMinExpansionsTenToFifteenBufferEmptyCells: number;
    expansionCostsGross_1to12: number[];
    expansionRequiredLevels_1to12: number[];
  };
  ironAge: {
    buildingTypesCount: number;
    maxNewBuildings: number;
    maxBuildingCells: number;
    coinBonusCapRate: number;
    buildingCoinBonusMaxRate: number;
    entryFloor: number;
    entryFloorPolicy: string;
    upgradeCap: number;
    ironHallSlotsPerLevel: number;
    ironHallMaxSlots: number;
    ironHallGrossCoins: number;
    buildingFullGrossCoins: number;
    buildingFullNetCoinsAtSmith20Elder30: number;
    totalPlaceJobSeconds: number;
    totalUpgradeJobSeconds: number;
    totalBuildingJobSeconds: number;
    advanceRequirementsFromBronze: {
      feeCoins: number;
      minPlayerLevel: number;
      minTotalFocusMinutes: number;
      minLandExpansions: number;
    };
    villagerRecruitment: {
      baseCost: number;
      costRatio: number;
      maxPaidVillagers: number;
      maxPerRole: number;
      costs_n0to9: number[];
      total_n0to9: number;
      totalNetAtMetallurgist20_n0to9: number;
    };
    villagerBuffs: {
      metallurgistRecruitDiscountRate: number;
      metallurgistRecruitDiscountCap: number;
      brokerCoinBonusRate: number;
      brokerCoinBonusCap: number;
      architectExpandTimeDiscountRate: number;
      architectExpandTimeDiscountCap: number;
      architectMinDurationSeconds: number;
      ironGuildCoinBonus: number;
    };
  };
  threeEraCombinedSettlement: {
    totalMaxBuildings: number;
    totalMaxBuildingCells: number;
    initialChunks: number;
    initialCells: number;
    cellsPerChunk: number;
    theoreticalMinExpansions: number;
    practicalMinExpansionsZeroBuffer: number;
    practicalMinExpansionsZeroBufferChunks: number;
    practicalMinExpansionsZeroBufferCells: number;
    practicalMinExpansionsTenToFifteenBuffer: number;
    practicalMinExpansionsTenToFifteenBufferChunks: number;
    practicalMinExpansionsTenToFifteenBufferCells: number;
    practicalMinExpansionsTenToFifteenBufferEmptyCells: number;
  };
}

function packAllBuildingsIntoExpansions(
  targetExpansions: number,
  includeIronAge = false
): {
  ok: boolean;
  chunks: number;
  unlockedCells: number;
  occupiedCells: number;
  emptyCells: number;
} {
  const map = new GridMap();
  for (let i = 0; i < targetExpansions; i += 1) {
    const slots = map.getAvailableExpansionSlots().sort((a, b) => {
      const aIn = a.x >= 0 && a.x <= 12 && a.y >= 0 && a.y <= 12 ? 0 : 1;
      const bIn = b.x >= 0 && b.x <= 12 && b.y >= 0 && b.y <= 12 ? 0 : 1;
      if (aIn !== bIn) return aIn - bIn;
      return (
        Math.max(Math.abs(a.x - 4), Math.abs(a.y - 4)) -
          Math.max(Math.abs(b.x - 4), Math.abs(b.y - 4)) ||
        a.y - b.y ||
        a.x - b.x
      );
    });
    assert.ok(slots.length > 0);
    const exp = map.expandChunk(slots[0]);
    assert.equal(exp.success, true);
  }

  const items: Array<{ id: string; w: number; h: number; area: number }> = [];
  const defs = includeIronAge
    ? [...STONE_AGE_BUILDING_DEFINITIONS, ...BRONZE_AGE_BUILDING_DEFINITIONS, ...IRON_AGE_BUILDING_DEFINITIONS]
    : [...STONE_AGE_BUILDING_DEFINITIONS, ...BRONZE_AGE_BUILDING_DEFINITIONS];
  for (const def of defs) {
    const limit = getBuildingPlacementLimit(def) ?? 1;
    for (let i = 0; i < limit; i += 1) {
      items.push({
        id: `${def.id}_${i + 1}`,
        w: def.footprint.width,
        h: def.footprint.height,
        area: def.footprint.width * def.footprint.height,
      });
    }
  }
  const ordered = [...items].sort(
    (a, b) =>
      Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.area - a.area || b.h - a.h
  );
  const bb = map.getBoundingBox();

  for (const item of ordered) {
    let bestPos: { x: number; y: number } | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (let y = bb.minY; y <= bb.maxY - item.h + 1; y += 1) {
      for (let x = bb.minX; x <= bb.maxX - item.w + 1; x += 1) {
        if (!map.canPlaceBuilding({ x, y }, { width: item.w, height: item.h }).isValid) {
          continue;
        }
        let adj = 0;
        for (let dy = 0; dy < item.h; dy += 1) {
          if (!map.isCellUnlocked(x - 1, y + dy) || map.getOccupyingBuilding(x - 1, y + dy)) {
            adj += 1;
          }
          if (
            !map.isCellUnlocked(x + item.w, y + dy) ||
            map.getOccupyingBuilding(x + item.w, y + dy)
          ) {
            adj += 1;
          }
        }
        for (let dx = 0; dx < item.w; dx += 1) {
          if (!map.isCellUnlocked(x + dx, y - 1) || map.getOccupyingBuilding(x + dx, y - 1)) {
            adj += 1;
          }
          if (
            !map.isCellUnlocked(x + dx, y + item.h) ||
            map.getOccupyingBuilding(x + dx, y + item.h)
          ) {
            adj += 1;
          }
        }
        const score = (y - bb.minY) * 100 + (x - bb.minX) * 10 - adj * 15;
        if (score < bestScore) {
          bestScore = score;
          bestPos = { x, y };
        }
      }
    }
    if (!bestPos) {
      return {
        ok: false,
        chunks: map.getUnlockedChunkCount(),
        unlockedCells: map.getUnlockedCellCount(),
        occupiedCells: map.getOccupiedCellCount(),
        emptyCells: map.getEmptyCellCount(),
      };
    }
    const res = map.placeBuilding(item.id, bestPos, { width: item.w, height: item.h });
    assert.equal(res.success, true);
  }

  return {
    ok: true,
    chunks: map.getUnlockedChunkCount(),
    unlockedCells: map.getUnlockedCellCount(),
    occupiedCells: map.getOccupiedCellCount(),
    emptyCells: map.getEmptyCellCount(),
  };
}

test('5C-2c-1c Design Numbers Sync: docs/design_numbers.json matches real catalog, Era rules, recruitment formulas, expansion costs, and GridMap packing', () => {
  const jsonPath = path.resolve(process.cwd(), 'docs/design_numbers.json');
  const designNumbers = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as DesignNumbersJson;

  // 1. Schema & feature switch
  assert.equal(designNumbers.schema.appSchemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(designNumbers.schema.civilizationSchemaVersion, CURRENT_CIVILIZATION_SCHEMA_VERSION);
  assert.equal(designNumbers.schema.eraAdvanceEnabled, ERA_ADVANCE_ENABLED);

  // 2. Stone Age catalog, rules & recruitment
  let stoneCount = 0;
  let stoneCells = 0;
  let stoneFullGross = 0;
  for (const def of STONE_AGE_BUILDING_DEFINITIONS) {
    const limit = getBuildingPlacementLimit(def) ?? 1;
    const maxLv = getEffectiveMaxLevel(def, 'STONE_AGE');
    stoneCount += limit;
    stoneCells += limit * def.footprint.width * def.footprint.height;
    stoneFullGross += limit * calculateTotalBuildingCoinsSpent(def, maxLv);
  }
  let stoneFloorGross = 0;
  for (const req of STONE_TO_BRONZE_ADVANCE_REQUIREMENTS.buildingRequirements) {
    const def = getBuildingDefinition(req.definitionId)!;
    stoneFloorGross += req.minCount * calculateTotalBuildingCoinsSpent(def, req.minLevel);
  }

  assert.equal(designNumbers.stoneAge.buildingTypesCount, STONE_AGE_BUILDING_DEFINITIONS.length);
  assert.equal(designNumbers.stoneAge.maxNewBuildings, stoneCount);
  assert.equal(designNumbers.stoneAge.maxBuildingCells, stoneCells);
  assert.equal(designNumbers.stoneAge.coinBonusCapRate, getEraCoinBonusCap('STONE_AGE'));
  assert.equal(designNumbers.stoneAge.entryFloor, ERA_LEVEL_RULES.STONE_AGE.entryFloor);
  assert.equal(designNumbers.stoneAge.upgradeCap, ERA_LEVEL_RULES.STONE_AGE.upgradeCap);
  assert.equal(designNumbers.stoneAge.buildingFloorGrossCoins, stoneFloorGross);
  assert.equal(designNumbers.stoneAge.buildingFullGrossCoins, stoneFullGross);
  assert.deepStrictEqual(designNumbers.stoneAge.advanceRequirements, {
    feeCoins: STONE_TO_BRONZE_ADVANCE_REQUIREMENTS.feeCoins,
    minPlayerLevel: STONE_TO_BRONZE_ADVANCE_REQUIREMENTS.minPlayerLevel,
    minTotalFocusMinutes: STONE_TO_BRONZE_ADVANCE_REQUIREMENTS.minTotalFocusMinutes,
    minLandExpansions: STONE_TO_BRONZE_ADVANCE_REQUIREMENTS.minLandExpansions,
  });

  // Verify real evaluateRecruitment WITH Founder (n=1..10) vs WITHOUT Founder (n=0..9)
  const caveLv5 = {
    id: 'cave_test',
    definitionId: 'stone_age_study_cave',
    position: { x: 0, y: 0 },
    level: 5,
    placedAt: 1,
  };
  const costsWithoutFounder: number[] = [];
  const costsWithFounder: number[] = [];
  for (let i = 0; i < 10; i += 1) {
    const mockVillagers = Array.from({ length: i }, (_, k) => ({
      id: `v_${k}`,
      role: 'crafter' as const,
      recruitedAt: k,
    }));
    const noFounderEval = evaluateRecruitment({
      caveBuilding: caveLv5,
      villagers: mockVillagers,
      founderRole: null,
      playerCoins: Number.MAX_SAFE_INTEGER,
      role: 'crafter',
    });
    const withFounderEval = evaluateRecruitment({
      caveBuilding: caveLv5,
      villagers: mockVillagers,
      founderRole: 'crafter',
      playerCoins: Number.MAX_SAFE_INTEGER,
      role: 'crafter',
    });
    assert.equal(noFounderEval.cost, getVillagerRecruitCost(i));
    assert.equal(withFounderEval.cost, getVillagerRecruitCost(i + 1));
    costsWithoutFounder.push(noFounderEval.cost);
    costsWithFounder.push(withFounderEval.cost);
  }
  assert.deepStrictEqual(designNumbers.stoneAge.villagerRecruitment.costsWithoutFounder_n0to9, costsWithoutFounder);
  assert.equal(
    designNumbers.stoneAge.villagerRecruitment.totalWithoutFounder_n0to9,
    costsWithoutFounder.reduce((a, b) => a + b, 0)
  );
  assert.deepStrictEqual(designNumbers.stoneAge.villagerRecruitment.costsWithFounder_n1to10, costsWithFounder);
  assert.equal(
    designNumbers.stoneAge.villagerRecruitment.totalWithFounder_n1to10,
    costsWithFounder.reduce((a, b) => a + b, 0)
  );

  // 3. Bronze Age catalog, caps, jobs & 5C-2c-2 recruitment formula
  let bronzeCount = 0;
  let bronzeCells = 0;
  let bronzeFullGross = 0;
  let bronzeFullNetExact = 0;
  let bronzeBonusMax = 0;
  let totalPlaceJobSeconds = 0;
  let totalUpgradeJobSeconds = 0;

  for (const def of BRONZE_AGE_BUILDING_DEFINITIONS) {
    const limit = getBuildingPlacementLimit(def) ?? 1;
    const maxLv = getEffectiveMaxLevel(def, 'BRONZE_AGE');
    bronzeCount += limit;
    bronzeCells += limit * def.footprint.width * def.footprint.height;
    bronzeFullGross += limit * calculateTotalBuildingCoinsSpent(def, maxLv);

    const placeNet1 = applyCostDiscount(def.baseCost, 0.15);
    let upNet1 = 0;
    let upSec1 = 0;
    for (let lv = 1; lv < maxLv; lv += 1) {
      upNet1 += applyCostDiscount(calculateUpgradeCost(def, lv), 0.3);
      upSec1 += getUpgradeJobSpec(lv).durationSeconds;
    }
    bronzeFullNetExact += limit * (placeNet1 + upNet1);
    bronzeBonusMax += limit * getBuildingCoinBonusRateAtLevel(def, maxLv);
    totalPlaceJobSeconds += limit * getPlaceJobSpec(def.id).durationSeconds;
    totalUpgradeJobSeconds += limit * upSec1;
  }

  const longhouseDef = getBuildingDefinition('bronze_longhouse')!;
  const longhouseMaxLv = getEffectiveMaxLevel(longhouseDef, 'BRONZE_AGE');
  const longhouseGross = calculateTotalBuildingCoinsSpent(longhouseDef, longhouseMaxLv);
  const longhouseLv5 = {
    id: 'longhouse_test',
    definitionId: 'bronze_longhouse',
    position: { x: 0, y: 0 },
    level: longhouseMaxLv,
    placedAt: 1,
  };
  const bronzeRecruitCosts: number[] = [];
  for (let n = 0; n < designNumbers.bronzeAge.villagerRecruitment.maxPaidVillagers; n += 1) {
    const mockBronze = Array.from({ length: n }, (_, k) => ({
      id: `bv_${k}`,
      role: (k < 4 ? 'smith' : k < 8 ? 'merchant' : 'mason') as 'smith' | 'merchant' | 'mason',
      recruitedAt: k,
    }));
    const evalRes = evaluateBronzeRecruitment({
      longhouseBuilding: longhouseLv5,
      bronzeVillagers: mockBronze,
      playerCoins: Number.MAX_SAFE_INTEGER,
      role: 'mason',
    });
    assert.equal(evalRes.canRecruit, true);
    assert.equal(evalRes.cost, getBronzeVillagerRecruitCost(n));
    bronzeRecruitCosts.push(evalRes.cost);
  }

  assert.equal(designNumbers.schema.eraAdvanceEnabled, false);
  assert.equal(designNumbers.bronzeAge.buildingTypesCount, BRONZE_AGE_BUILDING_DEFINITIONS.length);
  assert.equal(designNumbers.bronzeAge.maxNewBuildings, bronzeCount);
  assert.equal(designNumbers.bronzeAge.maxBuildingCells, bronzeCells);
  assert.equal(designNumbers.bronzeAge.coinBonusCapRate, getEraCoinBonusCap('BRONZE_AGE'));
  assert.ok(Math.abs(designNumbers.bronzeAge.buildingCoinBonusMaxRate - bronzeBonusMax) < 1e-12);
  assert.equal(designNumbers.bronzeAge.entryFloor, ERA_LEVEL_RULES.BRONZE_AGE.entryFloor);
  assert.equal(designNumbers.bronzeAge.entryFloorPolicy, 'A_preserve_actual_level');
  assert.equal(designNumbers.bronzeAge.upgradeCap, ERA_LEVEL_RULES.BRONZE_AGE.upgradeCap);
  assert.equal(designNumbers.bronzeAge.longhouseSlotsPerLevel, BRONZE_LONGHOUSE_SLOTS_PER_LEVEL);
  assert.equal(designNumbers.bronzeAge.longhouseMaxSlots, longhouseMaxLv * BRONZE_LONGHOUSE_SLOTS_PER_LEVEL);
  assert.equal(designNumbers.bronzeAge.longhouseGrossCoins, longhouseGross);
  assert.equal(designNumbers.bronzeAge.buildingFullGrossCoins, bronzeFullGross);
  assert.equal(designNumbers.bronzeAge.buildingFullNetCoinsAtSmith15Elder30, bronzeFullNetExact);
  assert.equal(designNumbers.bronzeAge.totalPlaceJobSeconds, totalPlaceJobSeconds);
  assert.equal(designNumbers.bronzeAge.totalUpgradeJobSeconds, totalUpgradeJobSeconds);
  assert.equal(
    designNumbers.bronzeAge.totalBuildingJobSeconds,
    totalPlaceJobSeconds + totalUpgradeJobSeconds
  );
  assert.equal(designNumbers.bronzeAge.villagerRecruitment.baseCost, BRONZE_VILLAGER_BASE_RECRUIT_COST);
  assert.equal(designNumbers.bronzeAge.villagerRecruitment.costRatio, BRONZE_VILLAGER_RECRUIT_COST_RATIO);
  assert.equal(designNumbers.bronzeAge.villagerRecruitment.maxPerRole, BRONZE_VILLAGER_MAX_PER_ROLE);
  assert.deepStrictEqual(
    designNumbers.bronzeAge.villagerRecruitment.costs_n0to9,
    bronzeRecruitCosts
  );
  assert.equal(
    designNumbers.bronzeAge.villagerRecruitment.total_n0to9,
    bronzeRecruitCosts.reduce((a, b) => a + b, 0)
  );
  assert.deepStrictEqual(designNumbers.bronzeAge.villagerBuffs, {
    smithPlaceDiscountRate: BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_RATE,
    smithPlaceDiscountCap: BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_CAP,
    merchantCoinBonusRate: BRONZE_VILLAGER_MERCHANT_COIN_BONUS_RATE,
    merchantCoinBonusCap: BRONZE_VILLAGER_MERCHANT_COIN_BONUS_CAP,
    masonTimeDiscountRate: BRONZE_VILLAGER_MASON_TIME_DISCOUNT_RATE,
    masonTimeDiscountCap: BRONZE_VILLAGER_MASON_TIME_DISCOUNT_CAP,
    masonMinDurationSeconds: BRONZE_VILLAGER_MASON_MIN_DURATION_SECONDS,
    bronzeGuildCoinBonus: BRONZE_VILLAGER_GUILD_COIN_BONUS,
  });

  // 4. Combined settlement capacity, real GridMap packing (0% buffer & 10-15% buffer), and expansion costs
  const totalBuildings = stoneCount + bronzeCount;
  const totalCells = stoneCells + bronzeCells;
  const cellsPerChunk = CHUNK_WIDTH * CHUNK_HEIGHT;
  const theoreticalMinExp = Math.ceil((totalCells - INITIAL_TOTAL_CELLS) / cellsPerChunk);
  const pack0 = packAllBuildingsIntoExpansions(designNumbers.combinedSettlement.practicalMinExpansionsZeroBuffer);
  const packBuf = packAllBuildingsIntoExpansions(
    designNumbers.combinedSettlement.practicalMinExpansionsTenToFifteenBuffer
  );

  assert.equal(designNumbers.combinedSettlement.totalMaxBuildings, totalBuildings);
  assert.equal(designNumbers.combinedSettlement.totalMaxBuildingCells, totalCells);
  assert.equal(designNumbers.combinedSettlement.initialChunks, INITIAL_CHUNK_COUNT);
  assert.equal(designNumbers.combinedSettlement.initialCells, INITIAL_TOTAL_CELLS);
  assert.equal(designNumbers.combinedSettlement.cellsPerChunk, cellsPerChunk);
  assert.equal(designNumbers.combinedSettlement.theoreticalMinExpansions, theoreticalMinExp);

  assert.equal(pack0.ok, true);
  assert.equal(pack0.occupiedCells, totalCells);
  assert.equal(pack0.chunks, designNumbers.combinedSettlement.practicalMinExpansionsZeroBufferChunks);
  assert.equal(pack0.unlockedCells, designNumbers.combinedSettlement.practicalMinExpansionsZeroBufferCells);

  assert.equal(packBuf.ok, true);
  assert.equal(packBuf.occupiedCells, totalCells);
  assert.equal(
    packBuf.chunks,
    designNumbers.combinedSettlement.practicalMinExpansionsTenToFifteenBufferChunks
  );
  assert.equal(
    packBuf.unlockedCells,
    designNumbers.combinedSettlement.practicalMinExpansionsTenToFifteenBufferCells
  );
  assert.equal(
    packBuf.emptyCells,
    designNumbers.combinedSettlement.practicalMinExpansionsTenToFifteenBufferEmptyCells
  );
  const bufRatio = packBuf.emptyCells / packBuf.unlockedCells;
  assert.ok(bufRatio >= 0.1 && bufRatio <= 0.15, `Expected 10-15% empty buffer, got ${(bufRatio * 100).toFixed(2)}%`);

  const expCosts1to12 = Array.from({ length: 12 }, (_, idx) => getExpansionCost(idx + 1));
  const expLevels1to12 = Array.from({ length: 12 }, (_, idx) => getExpansionRequiredLevel(idx + 1));
  assert.deepStrictEqual(designNumbers.combinedSettlement.expansionCostsGross_1to12, expCosts1to12);
  assert.deepStrictEqual(designNumbers.combinedSettlement.expansionRequiredLevels_1to12, expLevels1to12);

  // 5. Iron Age catalog, caps, jobs, Bronze->Iron advance & recruitment formula
  let ironCount = 0;
  let ironCells = 0;
  let ironFullGross = 0;
  let ironFullNetExact = 0;
  let ironBonusMax = 0;
  let ironPlaceJobSeconds = 0;
  let ironUpgradeJobSeconds = 0;

  for (const def of IRON_AGE_BUILDING_DEFINITIONS) {
    const limit = getBuildingPlacementLimit(def) ?? 1;
    const maxLv = getEffectiveMaxLevel(def, 'IRON_AGE');
    ironCount += limit;
    ironCells += limit * def.footprint.width * def.footprint.height;
    ironFullGross += limit * calculateTotalBuildingCoinsSpent(def, maxLv);

    const placeNet = applyCostDiscount(def.baseCost, 0.2);
    let upNet = 0;
    let upSec = 0;
    for (let lv = 1; lv < maxLv; lv += 1) {
      upNet += applyCostDiscount(calculateUpgradeCost(def, lv), 0.3);
      upSec += getUpgradeJobSpec(lv).durationSeconds;
    }
    ironFullNetExact += limit * (placeNet + upNet);
    ironBonusMax += limit * getBuildingCoinBonusRateAtLevel(def, maxLv);
    ironPlaceJobSeconds += limit * getPlaceJobSpec(def.id).durationSeconds;
    ironUpgradeJobSeconds += limit * upSec;
  }

  const ironHallDef = getBuildingDefinition('iron_hall')!;
  const ironHallMaxLv = getEffectiveMaxLevel(ironHallDef, 'IRON_AGE');
  const ironHallGross = calculateTotalBuildingCoinsSpent(ironHallDef, ironHallMaxLv);
  const ironHallLv5 = {
    id: 'iron_hall_test',
    definitionId: 'iron_hall',
    position: { x: 0, y: 0 },
    level: ironHallMaxLv,
    placedAt: 1,
  };
  const ironRecruitCosts: number[] = [];
  const ironRecruitNetCosts: number[] = [];
  for (let n = 0; n < designNumbers.ironAge.villagerRecruitment.maxPaidVillagers; n += 1) {
    const mockIron = Array.from({ length: n }, (_, k) => ({
      id: `iv_${k}`,
      role: (k < 4 ? 'metallurgist' : k < 8 ? 'broker' : 'architect') as
        | 'metallurgist'
        | 'broker'
        | 'architect',
      recruitedAt: k,
    }));
    const evalGross = evaluateIronRecruitment({
      ironHallBuilding: ironHallLv5,
      ironVillagers: mockIron,
      playerCoins: Number.MAX_SAFE_INTEGER,
      role: 'architect',
      era: 'IRON_AGE',
    });
    const evalNet = evaluateIronRecruitment({
      ironHallBuilding: ironHallLv5,
      ironVillagers: mockIron,
      playerCoins: Number.MAX_SAFE_INTEGER,
      role: 'architect',
      era: 'IRON_AGE',
      recruitDiscountRate: IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_CAP,
    });
    assert.equal(evalGross.canRecruit, true);
    assert.equal(evalGross.cost, getIronVillagerRecruitCost(n));
    ironRecruitCosts.push(evalGross.cost);
    ironRecruitNetCosts.push(evalNet.cost);
  }

  assert.equal(designNumbers.ironAge.buildingTypesCount, IRON_AGE_BUILDING_DEFINITIONS.length);
  assert.equal(designNumbers.ironAge.maxNewBuildings, ironCount);
  assert.equal(designNumbers.ironAge.maxBuildingCells, ironCells);
  assert.equal(designNumbers.ironAge.coinBonusCapRate, getEraCoinBonusCap('IRON_AGE'));
  assert.ok(Math.abs(designNumbers.ironAge.buildingCoinBonusMaxRate - ironBonusMax) < 1e-12);
  assert.equal(designNumbers.ironAge.entryFloor, ERA_LEVEL_RULES.IRON_AGE.entryFloor);
  assert.equal(designNumbers.ironAge.entryFloorPolicy, 'A_preserve_actual_level');
  assert.equal(designNumbers.ironAge.upgradeCap, ERA_LEVEL_RULES.IRON_AGE.upgradeCap);
  assert.equal(designNumbers.ironAge.ironHallSlotsPerLevel, IRON_HALL_SLOTS_PER_LEVEL);
  assert.equal(designNumbers.ironAge.ironHallMaxSlots, ironHallMaxLv * IRON_HALL_SLOTS_PER_LEVEL);
  assert.equal(designNumbers.ironAge.ironHallGrossCoins, ironHallGross);
  assert.equal(designNumbers.ironAge.buildingFullGrossCoins, ironFullGross);
  assert.equal(designNumbers.ironAge.buildingFullNetCoinsAtSmith20Elder30, ironFullNetExact);
  assert.equal(designNumbers.ironAge.totalPlaceJobSeconds, ironPlaceJobSeconds);
  assert.equal(designNumbers.ironAge.totalUpgradeJobSeconds, ironUpgradeJobSeconds);
  assert.equal(
    designNumbers.ironAge.totalBuildingJobSeconds,
    ironPlaceJobSeconds + ironUpgradeJobSeconds
  );
  assert.deepStrictEqual(designNumbers.ironAge.advanceRequirementsFromBronze, {
    feeCoins: BRONZE_TO_IRON_ADVANCE_REQUIREMENTS.feeCoins,
    minPlayerLevel: BRONZE_TO_IRON_ADVANCE_REQUIREMENTS.minPlayerLevel,
    minTotalFocusMinutes: BRONZE_TO_IRON_ADVANCE_REQUIREMENTS.minTotalFocusMinutes,
    minLandExpansions: BRONZE_TO_IRON_ADVANCE_REQUIREMENTS.minLandExpansions,
  });
  assert.equal(designNumbers.ironAge.villagerRecruitment.baseCost, IRON_VILLAGER_BASE_RECRUIT_COST);
  assert.equal(designNumbers.ironAge.villagerRecruitment.costRatio, IRON_VILLAGER_RECRUIT_COST_RATIO);
  assert.equal(designNumbers.ironAge.villagerRecruitment.maxPerRole, IRON_VILLAGER_MAX_PER_ROLE);
  assert.deepStrictEqual(designNumbers.ironAge.villagerRecruitment.costs_n0to9, ironRecruitCosts);
  assert.equal(
    designNumbers.ironAge.villagerRecruitment.total_n0to9,
    ironRecruitCosts.reduce((a, b) => a + b, 0)
  );
  assert.equal(
    designNumbers.ironAge.villagerRecruitment.totalNetAtMetallurgist20_n0to9,
    ironRecruitNetCosts.reduce((a, b) => a + b, 0)
  );
  assert.deepStrictEqual(designNumbers.ironAge.villagerBuffs, {
    metallurgistRecruitDiscountRate: IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_RATE,
    metallurgistRecruitDiscountCap: IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_CAP,
    brokerCoinBonusRate: IRON_VILLAGER_BROKER_COIN_BONUS_RATE,
    brokerCoinBonusCap: IRON_VILLAGER_BROKER_COIN_BONUS_CAP,
    architectExpandTimeDiscountRate: IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_RATE,
    architectExpandTimeDiscountCap: IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_CAP,
    architectMinDurationSeconds: IRON_VILLAGER_ARCHITECT_MIN_DURATION_SECONDS,
    ironGuildCoinBonus: IRON_VILLAGER_GUILD_COIN_BONUS,
  });

  // 6. Three-era combined settlement capacity & real GridMap packing
  const threeTotalBuildings = totalBuildings + ironCount;
  const threeTotalCells = totalCells + ironCells;
  const threeTheoreticalMinExp = Math.ceil((threeTotalCells - INITIAL_TOTAL_CELLS) / cellsPerChunk);
  const pack3Zero = packAllBuildingsIntoExpansions(
    designNumbers.threeEraCombinedSettlement.practicalMinExpansionsZeroBuffer,
    true
  );
  const pack3Buf = packAllBuildingsIntoExpansions(
    designNumbers.threeEraCombinedSettlement.practicalMinExpansionsTenToFifteenBuffer,
    true
  );

  assert.equal(designNumbers.threeEraCombinedSettlement.totalMaxBuildings, threeTotalBuildings);
  assert.equal(designNumbers.threeEraCombinedSettlement.totalMaxBuildingCells, threeTotalCells);
  assert.equal(designNumbers.threeEraCombinedSettlement.initialChunks, INITIAL_CHUNK_COUNT);
  assert.equal(designNumbers.threeEraCombinedSettlement.initialCells, INITIAL_TOTAL_CELLS);
  assert.equal(designNumbers.threeEraCombinedSettlement.cellsPerChunk, cellsPerChunk);
  assert.equal(designNumbers.threeEraCombinedSettlement.theoreticalMinExpansions, threeTheoreticalMinExp);

  assert.equal(pack3Zero.ok, true);
  assert.equal(pack3Zero.occupiedCells, threeTotalCells);
  assert.equal(
    pack3Zero.chunks,
    designNumbers.threeEraCombinedSettlement.practicalMinExpansionsZeroBufferChunks
  );
  assert.equal(
    pack3Zero.unlockedCells,
    designNumbers.threeEraCombinedSettlement.practicalMinExpansionsZeroBufferCells
  );

  assert.equal(pack3Buf.ok, true);
  assert.equal(pack3Buf.occupiedCells, threeTotalCells);
  assert.equal(
    pack3Buf.chunks,
    designNumbers.threeEraCombinedSettlement.practicalMinExpansionsTenToFifteenBufferChunks
  );
  assert.equal(
    pack3Buf.unlockedCells,
    designNumbers.threeEraCombinedSettlement.practicalMinExpansionsTenToFifteenBufferCells
  );
  assert.equal(
    pack3Buf.emptyCells,
    designNumbers.threeEraCombinedSettlement.practicalMinExpansionsTenToFifteenBufferEmptyCells
  );
  const threeBufRatio = pack3Buf.emptyCells / pack3Buf.unlockedCells;
  assert.ok(
    threeBufRatio >= 0.1 && threeBufRatio <= 0.15,
    `Expected 10-15% empty buffer for 3 eras, got ${(threeBufRatio * 100).toFixed(2)}%`
  );
});
