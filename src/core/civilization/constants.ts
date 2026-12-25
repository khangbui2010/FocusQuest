/**
 * Grid, Chunk, O4 Sub-Cap & Civilization constants for Focus Quest.
 * Milestone ERA-3a: Unified 10-line model + 12-lane O4 sub-caps & combined caps.
 */

import type { CivilizationEra } from './buildingTypes.ts';

export const INITIAL_GRID_WIDTH = 8;
export const INITIAL_GRID_HEIGHT = 8;

export const CHUNK_WIDTH = 4;
export const CHUNK_HEIGHT = 4;

export const INITIAL_TOTAL_CELLS = INITIAL_GRID_WIDTH * INITIAL_GRID_HEIGHT; // 64 cells
export const INITIAL_CHUNK_COUNT =
  (INITIAL_GRID_WIDTH / CHUNK_WIDTH) * (INITIAL_GRID_HEIGHT / CHUNK_HEIGHT); // 4 chunks

// Milestone 5E-1 (Stage C): Arithmetic Land Expansion cost & level gate constants
export const LAND_EXPANSION_BASE_COST = 30;
export const LAND_EXPANSION_INITIAL_INCREMENT = 10;
export const LAND_EXPANSION_STEP_BONUS = 5;
export const LAND_EXPANSION_STEP_GROUP_SIZE = 5;
export const LAND_EXPANSION_LEVEL_OFFSET = 2;

export const INITIAL_ORIGIN_X = 0;
export const INITIAL_ORIGIN_Y = 0;

// Milestone 5C-1: Building Upgrade & Demolish Refund constants
export const BUILDING_UPGRADE_PLAYER_LEVEL_STEP = 1;
export const BUILDING_DEMOLISH_REFUND_RATE = 0.5;

// Milestone ERA-3a: Unified 10-line placement caps & dynamic active construction slots (4 -> 14)
export const MAX_PROVISIONS_BUILDINGS = 4; // Hướng A: 4/4/4 across Stone/Bronze/Iron (no slotCostMult)
export const MAX_DWELLING_BUILDINGS = 1;
export const MAX_WISDOM_BUILDINGS = 2;
export const MAX_HEARTH_BUILDINGS = 3;
export const MAX_MONUMENT_BUILDINGS = 3;
export const MAX_SURVEY_BUILDINGS = 2;
export const MAX_WORKSHOP_BUILDINGS = 2;
export const MAX_COUNCIL_BUILDINGS = 1;
export const MAX_AQUEDUCT_BUILDINGS = 2;
export const MAX_GUILDHOUSE_BUILDINGS = 1;
export const MAX_PRINTING_PRESS_BUILDINGS = 2;
export const MAX_OBSERVATORY_BUILDINGS = 1;
export const MAX_RAIL_DEPOT_BUILDINGS = 1;
export const MAX_CONSERVATORY_BUILDINGS = 2;

export const BASE_ACTIVE_CONSTRUCTION_JOBS = 4;
/** Iron Age Council Lv.2 active slot count (kept for Era 1-3 design_numbers parity) */
export const MAX_ACTIVE_CONSTRUCTION_JOBS_WITH_COUNCIL = 6;
/** 11-Era Council active slot ceiling (4 base + 10 Council levels at Interplanetary) */
export const MAX_ACTIVE_CONSTRUCTION_JOBS_CAP = 14;
export const MIN_CONSTRUCTION_DURATION_SECONDS = 60;
/** ERA-5b: Job duration caps applied from Era 4 (CLASSICAL) onward */
export const MAX_SINGLE_UPGRADE_JOB_MINUTES = 360;
export const MAX_ERA_MATCHED_PLACE_JOB_MINUTES = 480;

// Legacy placement limit aliases preserved for compatibility with existing callers/tests
export const MAX_ECONOMY_EFFECT_BUILDINGS = MAX_PROVISIONS_BUILDINGS;
export const MAX_VILLAGE_CAVES = MAX_DWELLING_BUILDINGS;
export const MAX_CAMPFIRE_BUILDINGS = MAX_HEARTH_BUILDINGS;
export const MAX_TOTEM_BUILDINGS = MAX_MONUMENT_BUILDINGS;
export const MAX_ELDER_HUT_BUILDINGS = MAX_WISDOM_BUILDINGS;
export const MAX_BRONZE_APIARY_BUILDINGS = 2;
export const MAX_BRONZE_WATCHTOWER_BUILDINGS = 2;
export const MAX_BRONZE_LONGHOUSE_BUILDINGS = 1;
export const MAX_BRONZE_SCRIBE_HALL_BUILDINGS = 1;
export const MAX_BRONZE_TOWN_HALL_BUILDINGS = 1;
export const MAX_BRONZE_ECONOMY_EFFECT_BUILDINGS = 2;
export const MAX_IRON_AQUEDUCT_BUILDINGS = 2;
export const MAX_IRON_MILESTONE_ARCH_BUILDINGS = 2;
export const MAX_IRON_HALL_BUILDINGS = 1;
export const MAX_IRON_CHRONICLE_ARCHIVE_BUILDINGS = 1;
export const MAX_IRON_SENATE_BUILDINGS = 1;
export const MAX_IRON_ECONOMY_EFFECT_BUILDINGS = 2;

// Milestone Villager V5.2 + 5D-2 follow-up: Villager recruitment & Dwelling capacity constants
export const DWELLING_CREW_REQUIRED = 1;
export const BASE_VILLAGER_CAPACITY = 1;
export const VILLAGER_BASE_RECRUIT_COST = 25;
export const VILLAGER_RECRUIT_COST_RATIO = 1.35;
export const VILLAGER_CAPACITY_PER_CAVE_LEVEL = 2;
export const BRONZE_LONGHOUSE_SLOTS_PER_LEVEL = 2;
export const IRON_HALL_SLOTS_PER_LEVEL = 2;

// Milestone Villager V5.2: Villager role buff rates, caps & complete tribe synergy
export const VILLAGER_CRAFTER_COIN_BONUS_RATE = 0.05;
export const VILLAGER_CRAFTER_COIN_BONUS_CAP = 0.4;
export const VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_RATE = 0.05;
export const VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_CAP = 0.4;
export const VILLAGER_ELDER_UPGRADE_DISCOUNT_RATE = 0.06;
export const VILLAGER_ELDER_UPGRADE_DISCOUNT_CAP = 0.3;
export const VILLAGER_COMPLETE_TRIBE_COIN_BONUS = 0.1;

// Beta release cap: production allows advancing up to RENAISSANCE (Era 6).
// QA builds (`VITE_ERA_ADVANCE=true`) bypass this cap to test all implemented Eras.
export const RELEASE_MAX_ERA: CivilizationEra = 'RENAISSANCE';

declare const __FQ_ERA_ADVANCE_ENABLED__: boolean | undefined;

export function resolveDefaultEraAdvanceUncapped(): boolean {
  if (typeof __FQ_ERA_ADVANCE_ENABLED__ === 'boolean') {
    return __FQ_ERA_ADVANCE_ENABLED__;
  }
  if (
    typeof process !== 'undefined' &&
    typeof process.env === 'object' &&
    process.env !== null &&
    process.env.VITE_ERA_ADVANCE === 'true'
  ) {
    return true;
  }
  return false;
}

export function resolveDefaultEraAdvanceEnabled(): boolean {
  return true;
}

export const ERA_ADVANCE_ENABLED: boolean = resolveDefaultEraAdvanceEnabled();
export const ERA_ADVANCE_UNCAPPED: boolean = resolveDefaultEraAdvanceUncapped();

// Era CoinBonus combined caps (+150% Stone / +250% Bronze / +350% Iron / +475%..+2300% Era 4-11)
export const STONE_AGE_COIN_BONUS_CAP = 1.5;
export const BRONZE_AGE_COIN_BONUS_CAP = 2.5;
export const IRON_AGE_COIN_BONUS_CAP = 3.5;

export const ERA_COIN_BONUS_CAPS: Readonly<Record<CivilizationEra, number>> = Object.freeze({
  STONE_AGE: STONE_AGE_COIN_BONUS_CAP,
  BRONZE_AGE: BRONZE_AGE_COIN_BONUS_CAP,
  IRON_AGE: IRON_AGE_COIN_BONUS_CAP,
  CLASSICAL: 4.75,
  MEDIEVAL: 6.25,
  RENAISSANCE: 8.0,
  INDUSTRIAL: 10.0,
  ELECTRIC: 12.5,
  MODERN: 15.5,
  FUTURISTIC: 19.0,
  INTERPLANETARY: 23.0,
});

export const ERA_BAND_WIDTHS: Readonly<Record<CivilizationEra, number>> = Object.freeze({
  STONE_AGE: 5,
  BRONZE_AGE: 5,
  IRON_AGE: 5,
  CLASSICAL: 7,
  MEDIEVAL: 8,
  RENAISSANCE: 9,
  INDUSTRIAL: 11,
  ELECTRIC: 12,
  MODERN: 14,
  FUTURISTIC: 16,
  INTERPLANETARY: 18,
});

// Milestone ERA-3a: O4 Building sub-caps & Combined Building+Villager lane caps (Era 1-3 baseline)
export const BUILDING_UPGRADE_COST_DISCOUNT_CAP = 0.25;
export const COMBINED_UPGRADE_COST_DISCOUNT_CAP = 0.45;
export const BUILDING_IRON_HEAVY_UPGRADE_DISCOUNT_CAP = 0.1;
export const COMBINED_IRON_HEAVY_UPGRADE_COST_DISCOUNT_CAP = 0.5;

export const BUILDING_BUILD_COST_DISCOUNT_CAP = 0.2;
export const COMBINED_BUILD_COST_DISCOUNT_CAP = 0.35;

export const BUILDING_LAND_COST_DISCOUNT_CAP = 0.25;
export const COMBINED_LAND_COST_DISCOUNT_CAP = 0.45;

export const BUILDING_RECRUIT_COST_DISCOUNT_CAP = 0.2;
export const COMBINED_RECRUIT_COST_DISCOUNT_CAP = 0.35;

export const BUILDING_BUILD_TIME_REDUCTION_CAP = 0.25;
export const BUILDING_UPGRADE_TIME_REDUCTION_CAP = 0.25;
export const BUILDING_EXPAND_TIME_REDUCTION_CAP = 0.25;
export const BUILDING_ALL_JOB_TIME_REDUCTION_CAP = 0.15;
export const COMBINED_JOB_TIME_REDUCTION_CAP = 0.4;
export const COMBINED_IRON_ALL_JOB_TIME_REDUCTION_CAP = 0.5;

export interface EraO4LaneCaps {
  readonly coinBonus: number;
  readonly upgradeCostBuildingCap: number;
  readonly upgradeCostCombinedCap: number;
  readonly ironHeavyBuildingCap: number;
  readonly ironHeavyCombinedCap: number;
  readonly buildCostBuildingCap: number;
  readonly buildCostCombinedCap: number;
  readonly landCostBuildingCap: number;
  readonly landCostCombinedCap: number;
  readonly recruitCostBuildingCap: number;
  readonly recruitCostCombinedCap: number;
  readonly buildTimeBuildingCap: number;
  readonly jobTimeCombinedCap: number;
  readonly allJobTimeBuildingCap: number;
}

function makeEraO4Caps(
  coinBonus: number,
  eraScaleFactor: number,
  upgradeCostCombined: number,
  ironHeavyCombined: number,
  buildCostCombined: number,
  landCostCombined: number,
  recruitCostCombined: number,
  jobTimeCombined: number
): EraO4LaneCaps {
  const scaleCap = (base: number) => Math.round(base * eraScaleFactor * 10000) / 10000;
  return Object.freeze({
    coinBonus,
    upgradeCostBuildingCap: scaleCap(BUILDING_UPGRADE_COST_DISCOUNT_CAP),
    upgradeCostCombinedCap: upgradeCostCombined,
    ironHeavyBuildingCap: scaleCap(BUILDING_IRON_HEAVY_UPGRADE_DISCOUNT_CAP),
    ironHeavyCombinedCap: ironHeavyCombined,
    buildCostBuildingCap: scaleCap(BUILDING_BUILD_COST_DISCOUNT_CAP),
    buildCostCombinedCap: buildCostCombined,
    landCostBuildingCap: scaleCap(BUILDING_LAND_COST_DISCOUNT_CAP),
    landCostCombinedCap: landCostCombined,
    recruitCostBuildingCap: scaleCap(BUILDING_RECRUIT_COST_DISCOUNT_CAP),
    recruitCostCombinedCap: recruitCostCombined,
    buildTimeBuildingCap: scaleCap(BUILDING_BUILD_TIME_REDUCTION_CAP),
    jobTimeCombinedCap: jobTimeCombined,
    allJobTimeBuildingCap: scaleCap(BUILDING_ALL_JOB_TIME_REDUCTION_CAP),
  });
}

export const ERA_O4_LANE_CAPS: Readonly<Record<CivilizationEra, EraO4LaneCaps>> = Object.freeze({
  STONE_AGE: makeEraO4Caps(STONE_AGE_COIN_BONUS_CAP, 1, 0.45, 0.45, 0.35, 0.45, 0.35, 0.4),
  BRONZE_AGE: makeEraO4Caps(BRONZE_AGE_COIN_BONUS_CAP, 1, 0.45, 0.45, 0.35, 0.45, 0.35, 0.4),
  IRON_AGE: makeEraO4Caps(IRON_AGE_COIN_BONUS_CAP, 1, 0.45, 0.5, 0.35, 0.45, 0.35, 0.5),
  CLASSICAL: makeEraO4Caps(ERA_COIN_BONUS_CAPS.CLASSICAL, 1.15, 0.5, 0.55, 0.4, 0.5, 0.4, 0.55),
  MEDIEVAL: makeEraO4Caps(ERA_COIN_BONUS_CAPS.MEDIEVAL, 1.3, 0.55, 0.6, 0.45, 0.55, 0.45, 0.6),
  RENAISSANCE: makeEraO4Caps(ERA_COIN_BONUS_CAPS.RENAISSANCE, 1.45, 0.6, 0.65, 0.5, 0.6, 0.5, 0.65),
  INDUSTRIAL: makeEraO4Caps(ERA_COIN_BONUS_CAPS.INDUSTRIAL, 1.5, 0.6, 0.65, 0.5, 0.6, 0.5, 0.65),
  ELECTRIC: makeEraO4Caps(ERA_COIN_BONUS_CAPS.ELECTRIC, 1.5, 0.6, 0.65, 0.5, 0.6, 0.5, 0.65),
  MODERN: makeEraO4Caps(ERA_COIN_BONUS_CAPS.MODERN, 1.5, 0.6, 0.65, 0.5, 0.6, 0.5, 0.65),
  FUTURISTIC: makeEraO4Caps(ERA_COIN_BONUS_CAPS.FUTURISTIC, 1.5, 0.6, 0.65, 0.5, 0.6, 0.5, 0.65),
  INTERPLANETARY: makeEraO4Caps(ERA_COIN_BONUS_CAPS.INTERPLANETARY, 1.5, 0.6, 0.65, 0.5, 0.6, 0.5, 0.65),
});

// Bronze Age villager recruitment & role buff constants (ERA-4b retune: 60 * 1.24^n)
export const BRONZE_VILLAGER_BASE_RECRUIT_COST = 60;
export const BRONZE_VILLAGER_RECRUIT_COST_RATIO = 1.24;
export const BRONZE_VILLAGER_MAX_PER_ROLE = 4;
export const BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_RATE = 0.05;
export const BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_CAP = 0.2;
export const BRONZE_VILLAGER_MERCHANT_COIN_BONUS_RATE = 0.05;
export const BRONZE_VILLAGER_MERCHANT_COIN_BONUS_CAP = 0.2;
export const BRONZE_VILLAGER_MASON_TIME_DISCOUNT_RATE = 0.05;
export const BRONZE_VILLAGER_MASON_TIME_DISCOUNT_CAP = 0.2;
export const BRONZE_VILLAGER_MASON_MIN_DURATION_SECONDS = MIN_CONSTRUCTION_DURATION_SECONDS;
export const BRONZE_VILLAGER_GUILD_COIN_BONUS = 0.1;

// Iron Age villager recruitment & role buff constants (ERA-4b retune: 100 * 1.20^n)
export const IRON_VILLAGER_BASE_RECRUIT_COST = 100;
export const IRON_VILLAGER_RECRUIT_COST_RATIO = 1.2;
export const IRON_VILLAGER_MAX_PER_ROLE = 4;
export const IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_RATE = 0.05;
export const IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_CAP = 0.2;
export const IRON_VILLAGER_BROKER_COIN_BONUS_RATE = 0.05;
export const IRON_VILLAGER_BROKER_COIN_BONUS_CAP = 0.2;
export const IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_RATE = 0.05;
export const IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_CAP = 0.2;
export const IRON_VILLAGER_ARCHITECT_MIN_DURATION_SECONDS = MIN_CONSTRUCTION_DURATION_SECONDS;
export const IRON_VILLAGER_GUILD_COIN_BONUS = 0.1;

// Classical Era villager recruitment & role buff constants (ERA-5c-1: 140 * 1.14^n)
export const CLASSICAL_VILLAGER_BASE_RECRUIT_COST = 140;
export const CLASSICAL_VILLAGER_RECRUIT_COST_RATIO = 1.14;
export const CLASSICAL_VILLAGER_MAX_PER_ROLE = 4;
export const CLASSICAL_VILLAGER_PHILOSOPHER_COIN_BONUS_RATE = 0.05;
export const CLASSICAL_VILLAGER_PHILOSOPHER_COIN_BONUS_CAP = 0.2;
export const CLASSICAL_VILLAGER_ORATOR_UPGRADE_DISCOUNT_RATE = 0.05;
export const CLASSICAL_VILLAGER_ORATOR_UPGRADE_DISCOUNT_CAP = 0.2;
export const CLASSICAL_VILLAGER_LEGION_ENGINEER_TIME_DISCOUNT_RATE = 0.05;
export const CLASSICAL_VILLAGER_LEGION_ENGINEER_TIME_DISCOUNT_CAP = 0.2;
export const CLASSICAL_VILLAGER_LEGION_ENGINEER_MIN_DURATION_SECONDS = MIN_CONSTRUCTION_DURATION_SECONDS;
export const CLASSICAL_VILLAGER_GUILD_COIN_BONUS = 0.15;

// Medieval Era villager recruitment & role buff constants (ERA-5c-2: 180 * 1.12^n)
export const MEDIEVAL_VILLAGER_BASE_RECRUIT_COST = 180;
export const MEDIEVAL_VILLAGER_RECRUIT_COST_RATIO = 1.12;
export const MEDIEVAL_VILLAGER_MAX_PER_ROLE = 4;
export const MEDIEVAL_VILLAGER_KNIGHT_COIN_BONUS_RATE = 0.05;
export const MEDIEVAL_VILLAGER_KNIGHT_COIN_BONUS_CAP = 0.2;
export const MEDIEVAL_VILLAGER_SCRIBE_BUILD_DISCOUNT_RATE = 0.05;
export const MEDIEVAL_VILLAGER_SCRIBE_BUILD_DISCOUNT_CAP = 0.2;
export const MEDIEVAL_VILLAGER_MASTER_CARPENTER_UPGRADE_TIME_DISCOUNT_RATE = 0.05;
export const MEDIEVAL_VILLAGER_MASTER_CARPENTER_UPGRADE_TIME_DISCOUNT_CAP = 0.2;
export const MEDIEVAL_VILLAGER_MASTER_CARPENTER_MIN_DURATION_SECONDS = MIN_CONSTRUCTION_DURATION_SECONDS;
export const MEDIEVAL_VILLAGER_GUILD_COIN_BONUS = 0.15;

// Renaissance Era villager recruitment & role buff constants (ERA-5c-3: 230 * 1.10^n)
export const RENAISSANCE_VILLAGER_BASE_RECRUIT_COST = 230;
export const RENAISSANCE_VILLAGER_RECRUIT_COST_RATIO = 1.1;
export const RENAISSANCE_VILLAGER_MAX_PER_ROLE = 4;
export const RENAISSANCE_VILLAGER_BANKER_COIN_BONUS_RATE = 0.05;
export const RENAISSANCE_VILLAGER_BANKER_COIN_BONUS_CAP = 0.2;
export const RENAISSANCE_VILLAGER_HUMANIST_RECRUIT_DISCOUNT_RATE = 0.05;
export const RENAISSANCE_VILLAGER_HUMANIST_RECRUIT_DISCOUNT_CAP = 0.2;
export const RENAISSANCE_VILLAGER_INVENTOR_TIME_DISCOUNT_RATE = 0.05;
export const RENAISSANCE_VILLAGER_INVENTOR_TIME_DISCOUNT_CAP = 0.2;
export const RENAISSANCE_VILLAGER_INVENTOR_MIN_DURATION_SECONDS = MIN_CONSTRUCTION_DURATION_SECONDS;
export const RENAISSANCE_VILLAGER_GUILD_COIN_BONUS = 0.2;

// Industrial Era villager recruitment & role buff constants (P-Era7-1: 290 * 1.09^n)
export const INDUSTRIAL_VILLAGER_BASE_RECRUIT_COST = 290;
export const INDUSTRIAL_VILLAGER_RECRUIT_COST_RATIO = 1.09;
export const INDUSTRIAL_VILLAGER_MAX_PER_ROLE = 4;
export const INDUSTRIAL_VILLAGER_INDUSTRIALIST_COIN_BONUS_RATE = 0.05;
export const INDUSTRIAL_VILLAGER_INDUSTRIALIST_COIN_BONUS_CAP = 0.2;
export const INDUSTRIAL_VILLAGER_FOREMAN_RECRUIT_DISCOUNT_RATE = 0.05;
export const INDUSTRIAL_VILLAGER_FOREMAN_RECRUIT_DISCOUNT_CAP = 0.2;
export const INDUSTRIAL_VILLAGER_ENGINEER_TIME_DISCOUNT_RATE = 0.05;
export const INDUSTRIAL_VILLAGER_ENGINEER_TIME_DISCOUNT_CAP = 0.2;
export const INDUSTRIAL_VILLAGER_ENGINEER_MIN_DURATION_SECONDS = MIN_CONSTRUCTION_DURATION_SECONDS;
export const INDUSTRIAL_VILLAGER_GUILD_COIN_BONUS = 0.25;

// PACE-2b Pacing Gates & Villager Staggered Retirement Grace constants
export const BRONZE_TO_IRON_ADVANCE_COINS = 4700;
export const BRONZE_TO_IRON_ADVANCE_MINUTES = 1140;
export const VILLAGER_RETIRE_GRACE_MODE = 'STAGGERED_240_420' as const;
export const STAGGERED_GRACE_BASE_MINUTES = 240;
export const STAGGERED_GRACE_STEP_MINUTES = 20;
export const STAGGERED_GRACE_MAX_MINUTES = 420;
export const STAGGERED_GRACE_READVANCE_CAP_MINUTES = 180;

// P7.8a -> P7.9 Shop, Inventory & Path Data Constants
export const PATH_SHOP_UI_ENABLED = true;
export const MAX_CLIENT_TX_ID_HISTORY = 20;
export const MAX_PURCHASE_BATCH_QUANTITY = 20;
export const MAX_CONFIRM_PLACEMENTS_BATCH = 20;
export const MAX_PATH_PURCHASE_BATCH_QUANTITY = 200;
export const MAX_CONFIRM_PATHS_BATCH = 500;

export const PATH_PRICES_BY_ERA: Readonly<Record<CivilizationEra, number | null>> = Object.freeze({
  STONE_AGE: null,
  BRONZE_AGE: 2,
  IRON_AGE: 4,
  CLASSICAL: 6,
  MEDIEVAL: 8,
  RENAISSANCE: 10,
  INDUSTRIAL: 14,
  ELECTRIC: 18,
  MODERN: 24,
  FUTURISTIC: 30,
  INTERPLANETARY: 40,
});
