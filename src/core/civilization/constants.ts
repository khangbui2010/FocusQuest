/**
 * Grid & Chunk constants for Focus Quest Civilization Map Engine.
 * Milestone 5B.1 & 5B.5 Stage 4a-2 (ĐC-12):
 * - Initial 8x8 map (64 cells) structured as 2x2 chunks of 4x4.
 */

export const INITIAL_GRID_WIDTH = 8;
export const INITIAL_GRID_HEIGHT = 8;

export const CHUNK_WIDTH = 4;
export const CHUNK_HEIGHT = 4;

export const INITIAL_TOTAL_CELLS = INITIAL_GRID_WIDTH * INITIAL_GRID_HEIGHT; // 64 cells
export const INITIAL_CHUNK_COUNT =
  (INITIAL_GRID_WIDTH / CHUNK_WIDTH) * (INITIAL_GRID_HEIGHT / CHUNK_HEIGHT); // 4 chunks

export const INITIAL_ORIGIN_X = 0;
export const INITIAL_ORIGIN_Y = 0;

// Milestone 5E-1 (Stage C): Arithmetic Land Expansion cost & level gate constants
export const LAND_EXPANSION_BASE_COST = 30;
export const LAND_EXPANSION_INITIAL_INCREMENT = 10;
export const LAND_EXPANSION_STEP_BONUS = 5;
export const LAND_EXPANSION_STEP_GROUP_SIZE = 5;
export const LAND_EXPANSION_LEVEL_OFFSET = 2;

// Milestone 5C-1: Building Upgrade, Demolish Refund & Economy Cap constants
export const BUILDING_UPGRADE_PLAYER_LEVEL_STEP = 1;
export const BUILDING_DEMOLISH_REFUND_RATE = 0.5;
export const MAX_ECONOMY_EFFECT_BUILDINGS = 4;

// Milestone Villager V5.2 + 5D-2 follow-up: Villager recruitment, Cave capacity, and per-building placement limit constants
export const VILLAGER_BASE_RECRUIT_COST = 25;
export const VILLAGER_RECRUIT_COST_RATIO = 1.35;
export const VILLAGER_CAPACITY_PER_CAVE_LEVEL = 2;
export const MAX_VILLAGE_CAVES = 1;
export const MAX_CAMPFIRE_BUILDINGS = 3;
export const MAX_TOTEM_BUILDINGS = 3;
export const MAX_ELDER_HUT_BUILDINGS = 2;

// Milestone Villager V5.2: Villager role buff rates, caps & complete tribe synergy
export const VILLAGER_CRAFTER_COIN_BONUS_RATE = 0.05;
export const VILLAGER_CRAFTER_COIN_BONUS_CAP = 0.4;
export const VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_RATE = 0.05;
export const VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_CAP = 0.4;
export const VILLAGER_ELDER_UPGRADE_DISCOUNT_RATE = 0.06;
export const VILLAGER_ELDER_UPGRADE_DISCOUNT_CAP = 0.3;
export const VILLAGER_COMPLETE_TRIBE_COIN_BONUS = 0.1;

// Milestone 5C-2a / 5C-3: Era Advance feature switch (default OFF in production builds; QA opt-in via VITE_ERA_ADVANCE=true)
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

// Milestone 5C-2c-1: Bronze Age building placement limits & Era CoinBonus caps
export const MAX_BRONZE_APIARY_BUILDINGS = 2;
export const MAX_BRONZE_WATCHTOWER_BUILDINGS = 2;
export const MAX_BRONZE_LONGHOUSE_BUILDINGS = 1;
export const MAX_BRONZE_SCRIBE_HALL_BUILDINGS = 1;
export const MAX_BRONZE_TOWN_HALL_BUILDINGS = 1;
export const MAX_BRONZE_ECONOMY_EFFECT_BUILDINGS = 2;
export const BRONZE_LONGHOUSE_SLOTS_PER_LEVEL = 2;
export const STONE_AGE_COIN_BONUS_CAP = 1.5; // +150%
export const BRONZE_AGE_COIN_BONUS_CAP = 2.5; // +250%

// Milestone 5C-2c-2: Bronze Age villager recruitment & role buff constants
export const BRONZE_VILLAGER_BASE_RECRUIT_COST = 120;
export const BRONZE_VILLAGER_RECRUIT_COST_RATIO = 1.28;
export const BRONZE_VILLAGER_MAX_PER_ROLE = 4;
export const BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_RATE = 0.05;
export const BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_CAP = 0.2;
export const BRONZE_VILLAGER_MERCHANT_COIN_BONUS_RATE = 0.05;
export const BRONZE_VILLAGER_MERCHANT_COIN_BONUS_CAP = 0.2;
export const BRONZE_VILLAGER_MASON_TIME_DISCOUNT_RATE = 0.05;
export const BRONZE_VILLAGER_MASON_TIME_DISCOUNT_CAP = 0.2;
export const BRONZE_VILLAGER_MASON_MIN_DURATION_SECONDS = 60;
export const BRONZE_VILLAGER_GUILD_COIN_BONUS = 0.1;

// Milestone 5C-3: Iron Age building placement limits, Era CoinBonus cap & Iron villager constants
export const MAX_IRON_AQUEDUCT_BUILDINGS = 2;
export const MAX_IRON_MILESTONE_ARCH_BUILDINGS = 2;
export const MAX_IRON_HALL_BUILDINGS = 1;
export const MAX_IRON_CHRONICLE_ARCHIVE_BUILDINGS = 1;
export const MAX_IRON_SENATE_BUILDINGS = 1;
export const MAX_IRON_ECONOMY_EFFECT_BUILDINGS = 2;
export const IRON_HALL_SLOTS_PER_LEVEL = 2;
export const IRON_AGE_COIN_BONUS_CAP = 3.5; // +350%

export const IRON_VILLAGER_BASE_RECRUIT_COST = 200;
export const IRON_VILLAGER_RECRUIT_COST_RATIO = 1.2;
export const IRON_VILLAGER_MAX_PER_ROLE = 4;
export const IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_RATE = 0.05;
export const IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_CAP = 0.2;
export const IRON_VILLAGER_BROKER_COIN_BONUS_RATE = 0.05;
export const IRON_VILLAGER_BROKER_COIN_BONUS_CAP = 0.2;
export const IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_RATE = 0.05;
export const IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_CAP = 0.2;
export const IRON_VILLAGER_ARCHITECT_MIN_DURATION_SECONDS = 60;
export const IRON_VILLAGER_GUILD_COIN_BONUS = 0.1;
