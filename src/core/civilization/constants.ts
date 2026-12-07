/**
 * Grid, Chunk, O4 Sub-Cap & Civilization constants for Focus Quest.
 * Milestone ERA-3a: Unified 10-line model + 12-lane O4 sub-caps & combined caps.
 */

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

// Milestone ERA-3a: Unified 10-line placement caps & dynamic active construction slots (4 -> 6)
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

export const BASE_ACTIVE_CONSTRUCTION_JOBS = 4;
export const MAX_ACTIVE_CONSTRUCTION_JOBS_WITH_COUNCIL = 6;
export const MIN_CONSTRUCTION_DURATION_SECONDS = 60;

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

// Era Advance feature switch (default OFF in production builds; QA opt-in via VITE_ERA_ADVANCE=true)
declare const __FQ_ERA_ADVANCE_ENABLED__: boolean | undefined;

export function resolveDefaultEraAdvanceEnabled(): boolean {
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

export const ERA_ADVANCE_ENABLED: boolean = resolveDefaultEraAdvanceEnabled();

// Era CoinBonus combined caps (+150% Stone / +250% Bronze / +350% Iron)
export const STONE_AGE_COIN_BONUS_CAP = 1.5;
export const BRONZE_AGE_COIN_BONUS_CAP = 2.5;
export const IRON_AGE_COIN_BONUS_CAP = 3.5;

// Milestone ERA-3a: O4 Building sub-caps & Combined Building+Villager lane caps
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

// ERA-4b Pacing Retune & Villager Staggered Retirement Grace constants
export const BRONZE_TO_IRON_ADVANCE_COINS = 5500;
export const BRONZE_TO_IRON_ADVANCE_MINUTES = 1380;
export const VILLAGER_RETIRE_GRACE_MODE = 'STAGGERED_240_420' as const;
export const STAGGERED_GRACE_BASE_MINUTES = 240;
export const STAGGERED_GRACE_STEP_MINUTES = 20;
export const STAGGERED_GRACE_MAX_MINUTES = 420;
export const STAGGERED_GRACE_READVANCE_CAP_MINUTES = 180;

