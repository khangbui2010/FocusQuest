import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  ALL_BUILDING_DEFINITIONS,
  BRONZE_AGE_BUILDING_DEFINITIONS,
  CLASSICAL_AGE_BUILDING_DEFINITIONS,
  IRON_AGE_BUILDING_DEFINITIONS,
  MEDIEVAL_AGE_BUILDING_DEFINITIONS,
  RENAISSANCE_AGE_BUILDING_DEFINITIONS,
  STONE_AGE_BUILDING_DEFINITIONS,
  calculateUpgradeCost,
  getBuildingDefinition,
} from '../../src/core/civilization/buildingCatalog.ts';
import { isEraUnlocked } from '../../src/core/civilization/buildingTypes.ts';
import {
  calculateTotalBuildingCoinsSpent,
  getBuildingCoinBonusRateAtLevel,
  getBuildingPlacementLimit,
} from '../../src/core/civilization/buildingUpgrade.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
} from '../../src/core/civilization/civilizationState.ts';
import {
  BASE_ACTIVE_CONSTRUCTION_JOBS,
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
  BUILDING_ALL_JOB_TIME_REDUCTION_CAP,
  BUILDING_BUILD_COST_DISCOUNT_CAP,
  BUILDING_BUILD_TIME_REDUCTION_CAP,
  BUILDING_EXPAND_TIME_REDUCTION_CAP,
  BUILDING_IRON_HEAVY_UPGRADE_DISCOUNT_CAP,
  BUILDING_LAND_COST_DISCOUNT_CAP,
  BUILDING_RECRUIT_COST_DISCOUNT_CAP,
  BUILDING_UPGRADE_COST_DISCOUNT_CAP,
  BUILDING_UPGRADE_TIME_REDUCTION_CAP,
  CHUNK_HEIGHT,
  CHUNK_WIDTH,
  COMBINED_BUILD_COST_DISCOUNT_CAP,
  COMBINED_IRON_ALL_JOB_TIME_REDUCTION_CAP,
  COMBINED_IRON_HEAVY_UPGRADE_COST_DISCOUNT_CAP,
  COMBINED_JOB_TIME_REDUCTION_CAP,
  COMBINED_LAND_COST_DISCOUNT_CAP,
  COMBINED_RECRUIT_COST_DISCOUNT_CAP,
  COMBINED_UPGRADE_COST_DISCOUNT_CAP,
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
  MAX_ACTIVE_CONSTRUCTION_JOBS_WITH_COUNCIL,
  MIN_CONSTRUCTION_DURATION_SECONDS,
  VILLAGER_ELDER_UPGRADE_DISCOUNT_CAP,
  VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_CAP,
} from '../../src/core/civilization/constants.ts';
import {
  ERA_ADVANCE_FEE_DATA,
  ERA_LEVEL_RULES,
  getEffectiveMaxLevel,
  getEraCoinBonusCap,
} from '../../src/core/civilization/eraRules.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import {
  getExpansionCost,
  getExpansionRequiredLevel,
} from '../../src/core/civilization/landExpansion.ts';
import {
  CLASSICAL_VILLAGER_BASE_RECRUIT_COST,
  CLASSICAL_VILLAGER_GUILD_COIN_BONUS,
  CLASSICAL_VILLAGER_LEGION_ENGINEER_TIME_DISCOUNT_CAP,
  CLASSICAL_VILLAGER_LEGION_ENGINEER_TIME_DISCOUNT_RATE,
  CLASSICAL_VILLAGER_MAX_PER_ROLE,
  CLASSICAL_VILLAGER_ORATOR_UPGRADE_DISCOUNT_CAP,
  CLASSICAL_VILLAGER_ORATOR_UPGRADE_DISCOUNT_RATE,
  CLASSICAL_VILLAGER_PHILOSOPHER_COIN_BONUS_CAP,
  CLASSICAL_VILLAGER_PHILOSOPHER_COIN_BONUS_RATE,
  CLASSICAL_VILLAGER_RECRUIT_COST_RATIO,
  MEDIEVAL_VILLAGER_BASE_RECRUIT_COST,
  MEDIEVAL_VILLAGER_GUILD_COIN_BONUS,
  MEDIEVAL_VILLAGER_KNIGHT_COIN_BONUS_CAP,
  MEDIEVAL_VILLAGER_KNIGHT_COIN_BONUS_RATE,
  MEDIEVAL_VILLAGER_MASTER_CARPENTER_MIN_DURATION_SECONDS,
  MEDIEVAL_VILLAGER_MASTER_CARPENTER_UPGRADE_TIME_DISCOUNT_CAP,
  MEDIEVAL_VILLAGER_MASTER_CARPENTER_UPGRADE_TIME_DISCOUNT_RATE,
  MEDIEVAL_VILLAGER_MAX_PER_ROLE,
  MEDIEVAL_VILLAGER_RECRUIT_COST_RATIO,
  MEDIEVAL_VILLAGER_SCRIBE_BUILD_DISCOUNT_CAP,
  MEDIEVAL_VILLAGER_SCRIBE_BUILD_DISCOUNT_RATE,
  RENAISSANCE_VILLAGER_BANKER_COIN_BONUS_CAP,
  RENAISSANCE_VILLAGER_BANKER_COIN_BONUS_RATE,
  RENAISSANCE_VILLAGER_BASE_RECRUIT_COST,
  RENAISSANCE_VILLAGER_GUILD_COIN_BONUS,
  RENAISSANCE_VILLAGER_HUMANIST_RECRUIT_DISCOUNT_CAP,
  RENAISSANCE_VILLAGER_HUMANIST_RECRUIT_DISCOUNT_RATE,
  RENAISSANCE_VILLAGER_INVENTOR_TIME_DISCOUNT_CAP,
  RENAISSANCE_VILLAGER_INVENTOR_TIME_DISCOUNT_RATE,
  RENAISSANCE_VILLAGER_MAX_PER_ROLE,
  RENAISSANCE_VILLAGER_RECRUIT_COST_RATIO,
} from '../../src/core/civilization/constants.ts';
import {
  VILLAGER_ERA_REGISTRY,
  evaluateBronzeRecruitment,
  evaluateIronRecruitment,
  evaluateRecruitment,
  getBronzeVillagerRecruitCost,
  getIronVillagerRecruitCost,
  getVillagerRecruitCost,
  getVillagerRecruitCostForEra,
} from '../../src/core/civilization/villager.ts';
import { CURRENT_SCHEMA_VERSION } from '../../src/storage/migrations/migrationRunner.ts';

interface DesignNumbersJson {
  schema: {
    appSchemaVersion: number;
    civilizationSchemaVersion: number;
    eraAdvanceEnabled: boolean;
  };
  unifiedModel: {
    buildingLinesCount: number;
    totalMaxBuildings: number;
    totalMaxBuildingCells: number;
    placeGrossCoins: number;
    upgradeGrossCoins: number;
    allGrossCoins: number;
    provisionsBuildLimitByEra: {
      STONE_AGE: number;
      BRONZE_AGE: number;
      IRON_AGE: number;
    };
    slotCostMultiplierRemoved: boolean;
    minConstructionDurationSeconds: number;
    baseActiveConstructionJobs: number;
    maxActiveConstructionJobsWithCouncil: number;
    o4LaneCaps: {
      COIN_BONUS: { STONE_AGE: number; BRONZE_AGE: number; IRON_AGE: number };
      UPGRADE_COST_DISCOUNT: {
        building: number;
        villager: number;
        combined: number;
        ironHeavyBuildingCap: number;
        ironHeavyCombinedCap: number;
      };
      BUILD_COST_DISCOUNT: { building: number; villager: number; combined: number };
      LAND_COST_DISCOUNT: { building: number; villager: number; combined: number };
      RECRUIT_COST_DISCOUNT: { building: number; villager: number; combined: number };
      BUILD_TIME_REDUCTION: {
        building: number;
        villager: number;
        combined: number;
        ironWithAllJobCombinedCap: number;
      };
      UPGRADE_TIME_REDUCTION: {
        building: number;
        villager: number;
        combined: number;
        ironWithAllJobCombinedCap: number;
      };
      EXPAND_TIME_REDUCTION: {
        building: number;
        villager: number;
        combined: number;
        ironWithAllJobCombinedCap: number;
      };
      ALL_JOB_TIME_REDUCTION: { building: number };
    };
  };
  stoneAge: {
    buildingTypesCount: number;
    maxNewBuildings: number;
    maxBuildingCells: number;
    coinBonusCapRate: number;
    provisionsRawMaxCoinBonus: number;
    entryFloor: number;
    upgradeCap: number;
    advanceRequirements: {
      feeCoins: number;
      minTotalFocusMinutes: number;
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
    maxCumulativeBuildings: number;
    maxCumulativeBuildingCells: number;
    coinBonusCapRate: number;
    provisionsRawMaxCoinBonus: number;
    entryFloor: number;
    entryFloorPolicy: string;
    upgradeCap: number;
    dwellingSlotsRange: string;
    dwellingBronzeSlotsPerLevel: number;
    dwellingBronzeMaxSlots: number;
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
    minChunksToFitAll: number;
    comfortableChunksWithPaths: number;
    comfortableCellsWithPaths: number;
    expansionCostsGross_1to12: number[];
    expansionRequiredLevels_1to12: number[];
  };
  ironAge: {
    buildingTypesCount: number;
    maxCumulativeBuildings: number;
    maxCumulativeBuildingCells: number;
    coinBonusCapRate: number;
    provisionsRawMaxCoinBonus: number;
    entryFloor: number;
    entryFloorPolicy: string;
    upgradeCap: number;
    dwellingSlotsRange: string;
    dwellingIronSlotsPerLevel: number;
    dwellingIronMaxSlots: number;
    advanceRequirementsFromBronze: {
      feeCoins: number;
      minTotalFocusMinutes: number;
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
  classical: {
    buildingTypesCount: number;
    maxCumulativeBuildings: number;
    maxCumulativeBuildingCells: number;
    coinBonusCapRate: number;
    entryFloor: number;
    upgradeCap: number;
    dwellingSlotsRange: string;
    dwellingClassicalSlotsSchedule: number[];
    dwellingClassicalMaxSlots: number;
    advanceRequirementsFromIron: {
      feeCoins: number;
      minTotalFocusMinutes: number;
    };
    villagerRecruitment: {
      baseCost: number;
      costRatio: number;
      maxPaidVillagers: number;
      maxPerRole: number;
      costs_n0to9: number[];
      total_n0to9: number;
    };
    villagerBuffs: {
      philosopherCoinBonusRate: number;
      philosopherCoinBonusCap: number;
      oratorUpgradeDiscountRate: number;
      oratorUpgradeDiscountCap: number;
      legionEngineerAllJobTimeDiscountRate: number;
      legionEngineerAllJobTimeDiscountCap: number;
      classicalGuildCoinBonus: number;
    };
  };
  medieval: {
    buildingTypesCount: number;
    maxCumulativeBuildings: number;
    maxCumulativeBuildingCells: number;
    coinBonusCapRate: number;
    entryFloor: number;
    upgradeCap: number;
    dwellingSlotsRange: string;
    dwellingMedievalSlotsSchedule: number[];
    dwellingMedievalMaxSlots: number;
    advanceRequirementsFromClassical: {
      feeCoins: number;
      minTotalFocusMinutes: number;
    };
    villagerRecruitment: {
      baseCost: number;
      costRatio: number;
      maxPaidVillagers: number;
      maxPerRole: number;
      costs_n0to9: number[];
      total_n0to9: number;
    };
    villagerBuffs: {
      knightCoinBonusRate: number;
      knightCoinBonusCap: number;
      scribeBuildDiscountRate: number;
      scribeBuildDiscountCap: number;
      masterCarpenterUpgradeTimeDiscountRate: number;
      masterCarpenterUpgradeTimeDiscountCap: number;
      medievalGuildCoinBonus: number;
    };
  };
  renaissance: {
    buildingTypesCount: number;
    maxCumulativeBuildings: number;
    maxCumulativeBuildingCells: number;
    coinBonusCapRate: number;
    entryFloor: number;
    upgradeCap: number;
    dwellingSlotsRange: string;
    dwellingRenaissanceSlotsSchedule: number[];
    dwellingRenaissanceMaxSlots: number;
    advanceRequirementsFromMedieval: {
      feeCoins: number;
      minTotalFocusMinutes: number;
    };
    villagerRecruitment: {
      baseCost: number;
      costRatio: number;
      maxPaidVillagers: number;
      maxPerRole: number;
      costs_n0to9: number[];
      total_n0to9: number;
    };
    villagerBuffs: {
      bankerCoinBonusRate: number;
      bankerCoinBonusCap: number;
      humanistRecruitDiscountRate: number;
      humanistRecruitDiscountCap: number;
      inventorAllJobTimeDiscountRate: number;
      inventorAllJobTimeDiscountCap: number;
      renaissanceGuildCoinBonus: number;
    };
  };
}

function packAllUnifiedBuildings(targetExpansions: number): {
  ok: boolean;
  chunks: number;
  unlockedCells: number;
  occupiedCells: number;
  emptyCells: number;
} {
  const map = new GridMap();
  if (targetExpansions === 2) {
    // Tight 6-chunk 8x12 rectangle: initial (0,0),(4,0),(0,4),(4,4) + (0,8),(4,8)
    assert.equal(map.expandChunk({ x: 0, y: 8 }).success, true);
    assert.equal(map.expandChunk({ x: 4, y: 8 }).success, true);

    const exactPlacements: ReadonlyArray<{ id: string; x: number; y: number; w: number; h: number }> = [
      // y = 0..2 (height 3, width 8)
      { id: 'line_council_1', x: 0, y: 0, w: 4, h: 3 },
      { id: 'line_survey_1', x: 4, y: 0, w: 2, h: 3 },
      { id: 'line_survey_2', x: 6, y: 0, w: 2, h: 3 },
      // y = 3..5 (height 3, width 8)
      { id: 'line_dwelling_1', x: 0, y: 3, w: 3, h: 3 },
      { id: 'line_guildhouse_1', x: 3, y: 3, w: 3, h: 3 },
      { id: 'line_provisions_1', x: 6, y: 3, w: 2, h: 2 },
      { id: 'line_hearth_1', x: 6, y: 5, w: 1, h: 1 },
      { id: 'line_hearth_2', x: 7, y: 5, w: 1, h: 1 },
      // y = 6..7 (height 2, width 8)
      { id: 'line_workshop_1', x: 0, y: 6, w: 3, h: 2 },
      { id: 'line_workshop_2', x: 3, y: 6, w: 3, h: 2 },
      { id: 'line_provisions_2', x: 6, y: 6, w: 2, h: 2 },
      // y = 8..9 (height 2, width 8)
      { id: 'line_aqueduct_1', x: 0, y: 8, w: 3, h: 2 },
      { id: 'line_aqueduct_2', x: 3, y: 8, w: 3, h: 2 },
      { id: 'line_provisions_3', x: 6, y: 8, w: 2, h: 2 },
      // y = 10..11 (height 2, width 8)
      { id: 'line_provisions_4', x: 0, y: 10, w: 2, h: 2 },
      { id: 'line_wisdom_1', x: 2, y: 10, w: 2, h: 2 },
      { id: 'line_wisdom_2', x: 4, y: 10, w: 2, h: 2 },
      { id: 'line_hearth_3', x: 6, y: 10, w: 1, h: 1 },
      { id: 'line_monument_1', x: 7, y: 10, w: 1, h: 1 },
      { id: 'line_monument_2', x: 6, y: 11, w: 1, h: 1 },
      { id: 'line_monument_3', x: 7, y: 11, w: 1, h: 1 },
    ];
    assert.equal(exactPlacements.length, 21);
    for (const p of exactPlacements) {
      const def = getBuildingDefinition(p.id.replace(/_\d+$/, ''))!;
      assert.ok(def);
      assert.equal(def.footprint.width, p.w);
      assert.equal(def.footprint.height, p.h);
      const res = map.placeBuilding(p.id, { x: p.x, y: p.y }, { width: p.w, height: p.h });
      assert.equal(res.success, true, `Failed placing ${p.id} at (${p.x},${p.y})`);
    }
    return {
      ok: true,
      chunks: map.getUnlockedChunkCount(),
      unlockedCells: map.getUnlockedCellCount(),
      occupiedCells: map.getOccupiedCellCount(),
      emptyCells: map.getEmptyCellCount(),
    };
  }

  for (let i = 0; i < targetExpansions; i += 1) {
    const slots = map.getAvailableExpansionSlots().sort((a, b) => {
      const aIn = a.x >= 0 && a.x <= 8 && a.y >= 0 && a.y <= 8 ? 0 : 1;
      const bIn = b.x >= 0 && b.x <= 8 && b.y >= 0 && b.y <= 8 ? 0 : 1;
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
  for (const def of ALL_BUILDING_DEFINITIONS.filter((d) => isEraUnlocked('IRON_AGE', d.unlockEra ?? d.era))) {
    const limit = getBuildingPlacementLimit(def, 'IRON_AGE') ?? 0;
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
    (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.area - a.area || b.h - a.h
  );
  const bb = map.getBoundingBox();

  for (const item of ordered) {
    let placed: { x: number; y: number } | null = null;
    outer: for (let y = bb.minY; y <= bb.maxY - item.h + 1; y += 1) {
      for (let x = bb.minX; x <= bb.maxX - item.w + 1; x += 1) {
        if (map.canPlaceBuilding({ x, y }, { width: item.w, height: item.h }).isValid) {
          placed = { x, y };
          break outer;
        }
      }
    }
    if (!placed) {
      return {
        ok: false,
        chunks: map.getUnlockedChunkCount(),
        unlockedCells: map.getUnlockedCellCount(),
        occupiedCells: map.getOccupiedCellCount(),
        emptyCells: map.getEmptyCellCount(),
      };
    }
    const res = map.placeBuilding(item.id, placed, { width: item.w, height: item.h });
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

test('ERA-3a Design Numbers Sync: docs/design_numbers.json matches unified 10-line catalog, O4 lane caps, recruitment formulas, expansion costs, and GridMap packing', () => {
  const jsonPath = path.resolve(process.cwd(), 'docs/design_numbers.json');
  const designNumbers = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as DesignNumbersJson;

  // 1. Schema & feature switch
  assert.equal(designNumbers.schema.appSchemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(designNumbers.schema.civilizationSchemaVersion, CURRENT_CIVILIZATION_SCHEMA_VERSION);
  assert.equal(designNumbers.schema.eraAdvanceEnabled, ERA_ADVANCE_ENABLED);

  // 2. Unified model totals & O4 caps
  let totalBuildings = 0;
  let totalCells = 0;
  let placeGrossCoins = 0;
  let upgradeGrossCoins = 0;
  for (const def of ALL_BUILDING_DEFINITIONS.filter((d) => isEraUnlocked('IRON_AGE', d.unlockEra ?? d.era))) {
    const limit = getBuildingPlacementLimit(def, 'IRON_AGE') ?? 0;
    const maxLv = getEffectiveMaxLevel(def, 'IRON_AGE');
    totalBuildings += limit;
    totalCells += limit * def.footprint.width * def.footprint.height;
    placeGrossCoins += limit * def.baseCost;
    let perLineUpgrades = 0;
    for (let lv = 1; lv < maxLv; lv += 1) {
      perLineUpgrades += calculateUpgradeCost(def, lv);
    }
    upgradeGrossCoins += limit * perLineUpgrades;
  }

  assert.equal(
    designNumbers.unifiedModel.buildingLinesCount,
    ALL_BUILDING_DEFINITIONS.filter((d) => isEraUnlocked('RENAISSANCE', d.unlockEra ?? d.era)).length
  );
  assert.equal(designNumbers.unifiedModel.totalMaxBuildings, totalBuildings);
  assert.equal(designNumbers.unifiedModel.totalMaxBuildingCells, totalCells);
  assert.equal(designNumbers.unifiedModel.placeGrossCoins, placeGrossCoins);
  assert.equal(designNumbers.unifiedModel.upgradeGrossCoins, upgradeGrossCoins);
  assert.equal(designNumbers.unifiedModel.allGrossCoins, placeGrossCoins + upgradeGrossCoins);

  const provDef = getBuildingDefinition('line_provisions')!;
  assert.deepStrictEqual(designNumbers.unifiedModel.provisionsBuildLimitByEra, {
    STONE_AGE: getBuildingPlacementLimit(provDef, 'STONE_AGE'),
    BRONZE_AGE: getBuildingPlacementLimit(provDef, 'BRONZE_AGE'),
    IRON_AGE: getBuildingPlacementLimit(provDef, 'IRON_AGE'),
  });
  assert.equal(designNumbers.unifiedModel.slotCostMultiplierRemoved, true);
  assert.equal(designNumbers.unifiedModel.minConstructionDurationSeconds, MIN_CONSTRUCTION_DURATION_SECONDS);
  assert.equal(designNumbers.unifiedModel.baseActiveConstructionJobs, BASE_ACTIVE_CONSTRUCTION_JOBS);
  assert.equal(
    designNumbers.unifiedModel.maxActiveConstructionJobsWithCouncil,
    MAX_ACTIVE_CONSTRUCTION_JOBS_WITH_COUNCIL
  );
  assert.deepStrictEqual(designNumbers.unifiedModel.o4LaneCaps, {
    COIN_BONUS: {
      STONE_AGE: getEraCoinBonusCap('STONE_AGE'),
      BRONZE_AGE: getEraCoinBonusCap('BRONZE_AGE'),
      IRON_AGE: getEraCoinBonusCap('IRON_AGE'),
    },
    UPGRADE_COST_DISCOUNT: {
      building: BUILDING_UPGRADE_COST_DISCOUNT_CAP,
      villager: VILLAGER_ELDER_UPGRADE_DISCOUNT_CAP,
      combined: COMBINED_UPGRADE_COST_DISCOUNT_CAP,
      ironHeavyBuildingCap: BUILDING_IRON_HEAVY_UPGRADE_DISCOUNT_CAP,
      ironHeavyCombinedCap: COMBINED_IRON_HEAVY_UPGRADE_COST_DISCOUNT_CAP,
    },
    BUILD_COST_DISCOUNT: {
      building: BUILDING_BUILD_COST_DISCOUNT_CAP,
      villager: BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_CAP,
      combined: COMBINED_BUILD_COST_DISCOUNT_CAP,
    },
    LAND_COST_DISCOUNT: {
      building: BUILDING_LAND_COST_DISCOUNT_CAP,
      villager: VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_CAP,
      combined: COMBINED_LAND_COST_DISCOUNT_CAP,
    },
    RECRUIT_COST_DISCOUNT: {
      building: BUILDING_RECRUIT_COST_DISCOUNT_CAP,
      villager: IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_CAP,
      combined: COMBINED_RECRUIT_COST_DISCOUNT_CAP,
    },
    BUILD_TIME_REDUCTION: {
      building: BUILDING_BUILD_TIME_REDUCTION_CAP,
      villager: BRONZE_VILLAGER_MASON_TIME_DISCOUNT_CAP,
      combined: COMBINED_JOB_TIME_REDUCTION_CAP,
      ironWithAllJobCombinedCap: COMBINED_IRON_ALL_JOB_TIME_REDUCTION_CAP,
    },
    UPGRADE_TIME_REDUCTION: {
      building: BUILDING_UPGRADE_TIME_REDUCTION_CAP,
      villager: BRONZE_VILLAGER_MASON_TIME_DISCOUNT_CAP,
      combined: COMBINED_JOB_TIME_REDUCTION_CAP,
      ironWithAllJobCombinedCap: COMBINED_IRON_ALL_JOB_TIME_REDUCTION_CAP,
    },
    EXPAND_TIME_REDUCTION: {
      building: BUILDING_EXPAND_TIME_REDUCTION_CAP,
      villager: IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_CAP,
      combined: COMBINED_JOB_TIME_REDUCTION_CAP,
      ironWithAllJobCombinedCap: COMBINED_IRON_ALL_JOB_TIME_REDUCTION_CAP,
    },
    ALL_JOB_TIME_REDUCTION: { building: BUILDING_ALL_JOB_TIME_REDUCTION_CAP },
  });

  // 3. Stone Age counts, raw provisions max, and Stone villager costs
  let stoneBuildings = 0;
  let stoneCells = 0;
  for (const def of STONE_AGE_BUILDING_DEFINITIONS) {
    const limit = getBuildingPlacementLimit(def, 'STONE_AGE') ?? 1;
    stoneBuildings += limit;
    stoneCells += limit * def.footprint.width * def.footprint.height;
  }
  const provLimit = getBuildingPlacementLimit(provDef, 'STONE_AGE') ?? 4;
  assert.equal(designNumbers.stoneAge.buildingTypesCount, STONE_AGE_BUILDING_DEFINITIONS.length);
  assert.equal(designNumbers.stoneAge.maxNewBuildings, stoneBuildings);
  assert.equal(designNumbers.stoneAge.maxBuildingCells, stoneCells);
  assert.equal(designNumbers.stoneAge.coinBonusCapRate, getEraCoinBonusCap('STONE_AGE'));
  assert.ok(
    Math.abs(
      designNumbers.stoneAge.provisionsRawMaxCoinBonus -
        provLimit * getBuildingCoinBonusRateAtLevel(provDef, 5)
    ) < 1e-9
  );
  assert.equal(designNumbers.stoneAge.entryFloor, ERA_LEVEL_RULES.STONE_AGE.entryFloor);
  assert.equal(designNumbers.stoneAge.upgradeCap, ERA_LEVEL_RULES.STONE_AGE.upgradeCap);
  // Sync with PACE-2b values (1550C / 420m).
  assert.equal(designNumbers.stoneAge.advanceRequirements.feeCoins, 1550);
  assert.equal(designNumbers.stoneAge.advanceRequirements.minTotalFocusMinutes, 420);

  const dwellingLv5 = {
    id: 'dwelling_test',
    definitionId: 'line_dwelling',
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
      caveBuilding: dwellingLv5,
      villagers: mockVillagers,
      founderRole: null,
      playerCoins: Number.MAX_SAFE_INTEGER,
      role: 'crafter',
    });
    const withFounderEval = evaluateRecruitment({
      caveBuilding: dwellingLv5,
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

  // 4. Bronze Age cumulative counts & villager recruitment
  let bronzeCumBuildings = 0;
  let bronzeCumCells = 0;
  for (const def of [...STONE_AGE_BUILDING_DEFINITIONS, ...BRONZE_AGE_BUILDING_DEFINITIONS]) {
    const limit = getBuildingPlacementLimit(def, 'BRONZE_AGE') ?? 1;
    bronzeCumBuildings += limit;
    bronzeCumCells += limit * def.footprint.width * def.footprint.height;
  }
  const dwellingLv10 = { ...dwellingLv5, level: 10 };
  const bronzeRecruitCosts: number[] = [];
  for (let n = 0; n < designNumbers.bronzeAge.villagerRecruitment.maxPaidVillagers; n += 1) {
    const mockBronze = Array.from({ length: n }, (_, k) => ({
      id: `bv_${k}`,
      role: (k < 4 ? 'smith' : k < 8 ? 'merchant' : 'mason') as 'smith' | 'merchant' | 'mason',
      recruitedAt: k,
    }));
    const evalRes = evaluateBronzeRecruitment({
      longhouseBuilding: dwellingLv10,
      bronzeVillagers: mockBronze,
      playerCoins: Number.MAX_SAFE_INTEGER,
      role: 'mason',
    });
    assert.equal(evalRes.canRecruit, true);
    assert.equal(evalRes.cost, getBronzeVillagerRecruitCost(n));
    bronzeRecruitCosts.push(evalRes.cost);
  }

  assert.equal(designNumbers.bronzeAge.buildingTypesCount, BRONZE_AGE_BUILDING_DEFINITIONS.length);
  assert.equal(designNumbers.bronzeAge.maxCumulativeBuildings, bronzeCumBuildings);
  assert.equal(designNumbers.bronzeAge.maxCumulativeBuildingCells, bronzeCumCells);
  assert.equal(designNumbers.bronzeAge.coinBonusCapRate, getEraCoinBonusCap('BRONZE_AGE'));
  assert.ok(
    Math.abs(
      designNumbers.bronzeAge.provisionsRawMaxCoinBonus -
        provLimit * getBuildingCoinBonusRateAtLevel(provDef, 10)
    ) < 1e-9
  );
  // Note: designNumbers.bronzeAge.entryFloor = 1 syncs with eraRules.ts in Chặng 3 (ERA-3c).
  assert.equal(designNumbers.bronzeAge.entryFloor, 1);
  assert.equal(designNumbers.bronzeAge.entryFloorPolicy, 'A_preserve_actual_level');
  assert.equal(designNumbers.bronzeAge.upgradeCap, ERA_LEVEL_RULES.BRONZE_AGE.upgradeCap);
  assert.equal(designNumbers.bronzeAge.dwellingBronzeSlotsPerLevel, BRONZE_LONGHOUSE_SLOTS_PER_LEVEL);
  assert.equal(designNumbers.bronzeAge.dwellingBronzeMaxSlots, 5 * BRONZE_LONGHOUSE_SLOTS_PER_LEVEL);
  assert.equal(designNumbers.bronzeAge.villagerRecruitment.baseCost, BRONZE_VILLAGER_BASE_RECRUIT_COST);
  assert.equal(designNumbers.bronzeAge.villagerRecruitment.costRatio, BRONZE_VILLAGER_RECRUIT_COST_RATIO);
  assert.equal(designNumbers.bronzeAge.villagerRecruitment.maxPerRole, BRONZE_VILLAGER_MAX_PER_ROLE);
  assert.deepStrictEqual(designNumbers.bronzeAge.villagerRecruitment.costs_n0to9, bronzeRecruitCosts);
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

  // 5. Combined settlement GridMap packing (6 chunks tight fit / 8 chunks comfortable) & expansion costs
  const cellsPerChunk = CHUNK_WIDTH * CHUNK_HEIGHT;
  const packMin = packAllUnifiedBuildings(
    designNumbers.combinedSettlement.minChunksToFitAll - INITIAL_CHUNK_COUNT
  );
  const packComf = packAllUnifiedBuildings(
    designNumbers.combinedSettlement.comfortableChunksWithPaths - INITIAL_CHUNK_COUNT
  );
  assert.equal(packMin.ok, true);
  assert.equal(packMin.occupiedCells, totalCells);
  assert.equal(packMin.chunks, designNumbers.combinedSettlement.minChunksToFitAll);
  assert.equal(packComf.ok, true);
  assert.equal(packComf.chunks, designNumbers.combinedSettlement.comfortableChunksWithPaths);
  assert.equal(packComf.unlockedCells, designNumbers.combinedSettlement.comfortableCellsWithPaths);

  assert.equal(designNumbers.combinedSettlement.totalMaxBuildings, totalBuildings);
  assert.equal(designNumbers.combinedSettlement.totalMaxBuildingCells, totalCells);
  assert.equal(designNumbers.combinedSettlement.initialChunks, INITIAL_CHUNK_COUNT);
  assert.equal(designNumbers.combinedSettlement.initialCells, INITIAL_TOTAL_CELLS);
  assert.equal(designNumbers.combinedSettlement.cellsPerChunk, cellsPerChunk);

  const expCosts1to12 = Array.from({ length: 12 }, (_, idx) => getExpansionCost(idx + 1));
  const expLevels1to12 = Array.from({ length: 12 }, (_, idx) => getExpansionRequiredLevel(idx + 1));
  assert.deepStrictEqual(designNumbers.combinedSettlement.expansionCostsGross_1to12, expCosts1to12);
  assert.deepStrictEqual(designNumbers.combinedSettlement.expansionRequiredLevels_1to12, expLevels1to12);

  // 6. Iron Age cumulative counts, raw provisions max, and Iron villager recruitment
  const dwellingLv15 = { ...dwellingLv5, level: 15 };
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
      ironHallBuilding: dwellingLv15,
      ironVillagers: mockIron,
      playerCoins: Number.MAX_SAFE_INTEGER,
      role: 'architect',
      era: 'IRON_AGE',
    });
    const evalNet = evaluateIronRecruitment({
      ironHallBuilding: dwellingLv15,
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
  assert.equal(designNumbers.ironAge.maxCumulativeBuildings, totalBuildings);
  assert.equal(designNumbers.ironAge.maxCumulativeBuildingCells, totalCells);
  assert.equal(designNumbers.ironAge.coinBonusCapRate, getEraCoinBonusCap('IRON_AGE'));
  assert.ok(
    Math.abs(
      designNumbers.ironAge.provisionsRawMaxCoinBonus -
        provLimit * getBuildingCoinBonusRateAtLevel(provDef, 15)
    ) < 1e-9
  );
  assert.equal(designNumbers.ironAge.entryFloor, ERA_LEVEL_RULES.IRON_AGE.entryFloor);
  assert.equal(designNumbers.ironAge.entryFloorPolicy, 'A_preserve_actual_level');
  assert.equal(designNumbers.ironAge.upgradeCap, ERA_LEVEL_RULES.IRON_AGE.upgradeCap);
  assert.equal(designNumbers.ironAge.dwellingIronSlotsPerLevel, IRON_HALL_SLOTS_PER_LEVEL);
  assert.equal(designNumbers.ironAge.dwellingIronMaxSlots, 5 * IRON_HALL_SLOTS_PER_LEVEL);
  // Sync with PACE-2b values (4700C / 1140m).
  assert.equal(designNumbers.ironAge.advanceRequirementsFromBronze.feeCoins, 4700);
  assert.equal(designNumbers.ironAge.advanceRequirementsFromBronze.minTotalFocusMinutes, 1140);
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

  // 7. Classical Era counts, CoinBonus cap, Iron->Classical advance, and Classical villager costs/buffs
  let classicalCumBuildings = 0;
  let classicalCumCells = 0;
  for (const def of ALL_BUILDING_DEFINITIONS) {
    const limit = getBuildingPlacementLimit(def, 'CLASSICAL') ?? 0;
    classicalCumBuildings += limit;
    classicalCumCells += limit * def.footprint.width * def.footprint.height;
  }
  const classicalRecruitCosts = Array.from(
    { length: designNumbers.classical.villagerRecruitment.maxPaidVillagers },
    (_, n) => getVillagerRecruitCostForEra('CLASSICAL', n)
  );
  assert.equal(designNumbers.classical.buildingTypesCount, CLASSICAL_AGE_BUILDING_DEFINITIONS.length);
  assert.equal(designNumbers.classical.maxCumulativeBuildings, classicalCumBuildings);
  assert.equal(designNumbers.classical.maxCumulativeBuildingCells, classicalCumCells);
  assert.equal(designNumbers.classical.coinBonusCapRate, getEraCoinBonusCap('CLASSICAL'));
  assert.equal(designNumbers.classical.entryFloor, ERA_LEVEL_RULES.CLASSICAL.entryFloor);
  assert.equal(designNumbers.classical.upgradeCap, ERA_LEVEL_RULES.CLASSICAL.upgradeCap);
  assert.equal(designNumbers.classical.villagerRecruitment.baseCost, CLASSICAL_VILLAGER_BASE_RECRUIT_COST);
  assert.equal(designNumbers.classical.villagerRecruitment.costRatio, CLASSICAL_VILLAGER_RECRUIT_COST_RATIO);
  assert.equal(designNumbers.classical.villagerRecruitment.maxPerRole, CLASSICAL_VILLAGER_MAX_PER_ROLE);
  assert.deepStrictEqual(designNumbers.classical.villagerRecruitment.costs_n0to9, classicalRecruitCosts);
  assert.equal(
    designNumbers.classical.villagerRecruitment.total_n0to9,
    classicalRecruitCosts.reduce((a, b) => a + b, 0)
  );
  assert.deepStrictEqual(designNumbers.classical.villagerBuffs, {
    philosopherCoinBonusRate: CLASSICAL_VILLAGER_PHILOSOPHER_COIN_BONUS_RATE,
    philosopherCoinBonusCap: CLASSICAL_VILLAGER_PHILOSOPHER_COIN_BONUS_CAP,
    oratorUpgradeDiscountRate: CLASSICAL_VILLAGER_ORATOR_UPGRADE_DISCOUNT_RATE,
    oratorUpgradeDiscountCap: CLASSICAL_VILLAGER_ORATOR_UPGRADE_DISCOUNT_CAP,
    legionEngineerAllJobTimeDiscountRate: CLASSICAL_VILLAGER_LEGION_ENGINEER_TIME_DISCOUNT_RATE,
    legionEngineerAllJobTimeDiscountCap: CLASSICAL_VILLAGER_LEGION_ENGINEER_TIME_DISCOUNT_CAP,
    classicalGuildCoinBonus: CLASSICAL_VILLAGER_GUILD_COIN_BONUS,
  });

  // 8. Medieval Era counts, CoinBonus cap, Classical->Medieval advance, and Medieval villager costs/buffs
  let medievalCumBuildings = 0;
  let medievalCumCells = 0;
  for (const def of ALL_BUILDING_DEFINITIONS) {
    const limit = getBuildingPlacementLimit(def, 'MEDIEVAL') ?? 0;
    medievalCumBuildings += limit;
    medievalCumCells += limit * def.footprint.width * def.footprint.height;
  }
  const medievalRecruitCosts = Array.from(
    { length: designNumbers.medieval.villagerRecruitment.maxPaidVillagers },
    (_, n) => getVillagerRecruitCostForEra('MEDIEVAL', n)
  );
  const medievalReg = VILLAGER_ERA_REGISTRY.MEDIEVAL!;
  const medievalSchedule = medievalReg.slotsPerLevelSchedule ?? [];
  assert.equal(designNumbers.medieval.buildingTypesCount, MEDIEVAL_AGE_BUILDING_DEFINITIONS.length);
  assert.equal(designNumbers.medieval.maxCumulativeBuildings, medievalCumBuildings);
  assert.equal(designNumbers.medieval.maxCumulativeBuildingCells, medievalCumCells);
  assert.equal(designNumbers.medieval.coinBonusCapRate, getEraCoinBonusCap('MEDIEVAL'));
  assert.equal(designNumbers.medieval.entryFloor, ERA_LEVEL_RULES.MEDIEVAL.entryFloor);
  assert.equal(designNumbers.medieval.upgradeCap, ERA_LEVEL_RULES.MEDIEVAL.upgradeCap);
  assert.equal(
    designNumbers.medieval.dwellingSlotsRange,
    `${medievalReg.dwellingMinLevel}..${medievalReg.dwellingMaxLevel}`
  );
  assert.deepStrictEqual(designNumbers.medieval.dwellingMedievalSlotsSchedule, [...medievalSchedule]);
  assert.equal(
    designNumbers.medieval.dwellingMedievalMaxSlots,
    medievalSchedule.reduce((a, b) => a + b, 0)
  );
  assert.deepStrictEqual(designNumbers.medieval.advanceRequirementsFromClassical, {
    feeCoins: ERA_ADVANCE_FEE_DATA.CLASSICAL!.feeCoins,
    minTotalFocusMinutes: ERA_ADVANCE_FEE_DATA.CLASSICAL!.minTotalFocusMinutes,
  });
  assert.equal(designNumbers.medieval.villagerRecruitment.baseCost, MEDIEVAL_VILLAGER_BASE_RECRUIT_COST);
  assert.equal(designNumbers.medieval.villagerRecruitment.costRatio, MEDIEVAL_VILLAGER_RECRUIT_COST_RATIO);
  assert.equal(designNumbers.medieval.villagerRecruitment.maxPerRole, MEDIEVAL_VILLAGER_MAX_PER_ROLE);
  assert.deepStrictEqual(designNumbers.medieval.villagerRecruitment.costs_n0to9, medievalRecruitCosts);
  assert.equal(
    designNumbers.medieval.villagerRecruitment.total_n0to9,
    medievalRecruitCosts.reduce((a, b) => a + b, 0)
  );
  assert.deepStrictEqual(designNumbers.medieval.villagerBuffs, {
    knightCoinBonusRate: MEDIEVAL_VILLAGER_KNIGHT_COIN_BONUS_RATE,
    knightCoinBonusCap: MEDIEVAL_VILLAGER_KNIGHT_COIN_BONUS_CAP,
    scribeBuildDiscountRate: MEDIEVAL_VILLAGER_SCRIBE_BUILD_DISCOUNT_RATE,
    scribeBuildDiscountCap: MEDIEVAL_VILLAGER_SCRIBE_BUILD_DISCOUNT_CAP,
    masterCarpenterUpgradeTimeDiscountRate: MEDIEVAL_VILLAGER_MASTER_CARPENTER_UPGRADE_TIME_DISCOUNT_RATE,
    masterCarpenterUpgradeTimeDiscountCap: MEDIEVAL_VILLAGER_MASTER_CARPENTER_UPGRADE_TIME_DISCOUNT_CAP,
    medievalGuildCoinBonus: MEDIEVAL_VILLAGER_GUILD_COIN_BONUS,
  });

  // 9. Renaissance Era counts, CoinBonus cap, Medieval->Renaissance advance, and Renaissance villager costs/buffs
  let renaissanceCumBuildings = 0;
  let renaissanceCumCells = 0;
  for (const def of ALL_BUILDING_DEFINITIONS) {
    const limit = getBuildingPlacementLimit(def, 'RENAISSANCE') ?? 0;
    renaissanceCumBuildings += limit;
    renaissanceCumCells += limit * def.footprint.width * def.footprint.height;
  }
  const renaissanceRecruitCosts = Array.from(
    { length: designNumbers.renaissance.villagerRecruitment.maxPaidVillagers },
    (_, n) => getVillagerRecruitCostForEra('RENAISSANCE', n)
  );
  const renaissanceReg = VILLAGER_ERA_REGISTRY.RENAISSANCE!;
  const renaissanceSchedule = renaissanceReg.slotsPerLevelSchedule ?? [];
  assert.equal(designNumbers.renaissance.buildingTypesCount, RENAISSANCE_AGE_BUILDING_DEFINITIONS.length);
  assert.equal(designNumbers.renaissance.maxCumulativeBuildings, renaissanceCumBuildings);
  assert.equal(designNumbers.renaissance.maxCumulativeBuildingCells, renaissanceCumCells);
  assert.equal(designNumbers.renaissance.coinBonusCapRate, getEraCoinBonusCap('RENAISSANCE'));
  assert.equal(designNumbers.renaissance.entryFloor, ERA_LEVEL_RULES.RENAISSANCE.entryFloor);
  assert.equal(designNumbers.renaissance.upgradeCap, ERA_LEVEL_RULES.RENAISSANCE.upgradeCap);
  assert.equal(
    designNumbers.renaissance.dwellingSlotsRange,
    `${renaissanceReg.dwellingMinLevel}..${renaissanceReg.dwellingMaxLevel}`
  );
  assert.deepStrictEqual(designNumbers.renaissance.dwellingRenaissanceSlotsSchedule, [...renaissanceSchedule]);
  assert.equal(
    designNumbers.renaissance.dwellingRenaissanceMaxSlots,
    renaissanceSchedule.reduce((a, b) => a + b, 0)
  );
  assert.deepStrictEqual(designNumbers.renaissance.advanceRequirementsFromMedieval, {
    feeCoins: ERA_ADVANCE_FEE_DATA.MEDIEVAL!.feeCoins,
    minTotalFocusMinutes: ERA_ADVANCE_FEE_DATA.MEDIEVAL!.minTotalFocusMinutes,
  });
  assert.equal(designNumbers.renaissance.villagerRecruitment.baseCost, RENAISSANCE_VILLAGER_BASE_RECRUIT_COST);
  assert.equal(designNumbers.renaissance.villagerRecruitment.costRatio, RENAISSANCE_VILLAGER_RECRUIT_COST_RATIO);
  assert.equal(designNumbers.renaissance.villagerRecruitment.maxPerRole, RENAISSANCE_VILLAGER_MAX_PER_ROLE);
  assert.deepStrictEqual(designNumbers.renaissance.villagerRecruitment.costs_n0to9, renaissanceRecruitCosts);
  assert.equal(
    designNumbers.renaissance.villagerRecruitment.total_n0to9,
    renaissanceRecruitCosts.reduce((a, b) => a + b, 0)
  );
  assert.deepStrictEqual(designNumbers.renaissance.villagerBuffs, {
    bankerCoinBonusRate: RENAISSANCE_VILLAGER_BANKER_COIN_BONUS_RATE,
    bankerCoinBonusCap: RENAISSANCE_VILLAGER_BANKER_COIN_BONUS_CAP,
    humanistRecruitDiscountRate: RENAISSANCE_VILLAGER_HUMANIST_RECRUIT_DISCOUNT_RATE,
    humanistRecruitDiscountCap: RENAISSANCE_VILLAGER_HUMANIST_RECRUIT_DISCOUNT_CAP,
    inventorAllJobTimeDiscountRate: RENAISSANCE_VILLAGER_INVENTOR_TIME_DISCOUNT_RATE,
    inventorAllJobTimeDiscountCap: RENAISSANCE_VILLAGER_INVENTOR_TIME_DISCOUNT_CAP,
    renaissanceGuildCoinBonus: RENAISSANCE_VILLAGER_GUILD_COIN_BONUS,
  });
});
