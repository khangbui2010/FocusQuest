/**
 * Building Catalog for Focus Quest Civilization Engine.
 * Milestone 5B.2: Building Catalog & Storage Schema v2 Migration
 *
 * Provides immutable, data-driven building definitions.
 * Initial Era: STONE_AGE (with representative DECORATIVE, FOCUS_SUPPORT, and ECONOMY_EFFECT buildings).
 * All economic figures are provisional/tunable and clearly centralized here.
 */

import {
  BuildingDefinition,
  BuildingCategory,
  CivilizationEra,
} from './buildingTypes.ts';

/**
 * Master catalog list of Stone Age building definitions.
 * Note: Costs, multipliers and bonus rates are provisional and centralized here for tuning.
 */
export const STONE_AGE_BUILDING_DEFINITIONS: readonly BuildingDefinition[] = Object.freeze([
  // --- Category: DECORATIVE ---
  {
    id: 'stone_age_campfire',
    name: 'Campfire',
    description: 'A modest communal fire providing warmth, light, and morale to early settlers.',
    era: 'STONE_AGE',
    category: 'DECORATIVE',
    footprint: { width: 1, height: 1 },
    baseCost: 4,
    upgradeCostMultiplier: 1.5,
    maxLevel: 3,
    unlockRequirements: {
      minPlayerLevel: 1,
      minTotalFocusMinutes: 0,
      minEra: 'STONE_AGE',
    },
    effects: [],
    iconIdentifier: 'flame',
  },
  {
    id: 'stone_age_totem',
    name: 'Standing Stone',
    description: 'A carved standing stone marking the settlement.',
    era: 'STONE_AGE',
    category: 'DECORATIVE',
    footprint: { width: 1, height: 1 },
    baseCost: 8,
    upgradeCostMultiplier: 1.6,
    maxLevel: 3,
    unlockRequirements: {
      minPlayerLevel: 1,
      minTotalFocusMinutes: 25,
      minEra: 'STONE_AGE',
    },
    effects: [],
    iconIdentifier: 'sparkles',
  },

  // --- Category: FOCUS_SUPPORT ---
  {
    id: 'stone_age_study_cave',
    name: 'Rock Shelter',
    description: 'A quiet shelter shielded from wind and distractions, fostering uninterrupted study.',
    era: 'STONE_AGE',
    category: 'FOCUS_SUPPORT',
    footprint: { width: 3, height: 3 },
    baseCost: 12,
    upgradeCostMultiplier: 1.75,
    maxLevel: 5,
    unlockRequirements: {
      minPlayerLevel: 1,
      minTotalFocusMinutes: 50,
      minEra: 'STONE_AGE',
    },
    effects: [
      {
        type: 'FOCUS_FEATURE_UNLOCK',
        featureId: 'focus_preset_cave_retreat',
      },
    ],
    iconIdentifier: 'book-open',
  },
  {
    id: 'stone_age_elder_hut',
    name: "Elder's Hut",
    description: 'Home of tribal mentors who record past Focus journeys and track daily wisdom.',
    era: 'STONE_AGE',
    category: 'FOCUS_SUPPORT',
    footprint: { width: 2, height: 2 },
    baseCost: 20,
    upgradeCostMultiplier: 1.8,
    maxLevel: 5,
    unlockRequirements: {
      minPlayerLevel: 2,
      minTotalFocusMinutes: 100,
      minEra: 'STONE_AGE',
    },
    effects: [
      {
        type: 'FOCUS_STAT_UNLOCK',
        statId: 'focus_metric_streak_analysis',
      },
    ],
    iconIdentifier: 'award',
  },

  // --- Category: ECONOMY_EFFECT ---
  {
    id: 'stone_age_foraging_post',
    name: 'Foraging Post',
    description: 'Organized supply gathering that boosts Focus rewards (+2% additive Coins per level).',
    era: 'STONE_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 2, height: 2 },
    baseCost: 15,
    upgradeCostMultiplier: 1.6,
    maxLevel: 5,
    unlockRequirements: {
      minPlayerLevel: 1,
      minTotalFocusMinutes: 60,
      minEra: 'STONE_AGE',
    },
    effects: [
      {
        type: 'COIN_BONUS',
        rate: 0.02, // +2% additive bonus per level on Focus session reward
      },
    ],
    iconIdentifier: 'compass',
  },
  {
    id: 'stone_age_food_cache',
    name: 'Primitive Granary',
    description: 'A secure stone cache preserving provisions (+3% additive Coins per level).',
    era: 'STONE_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 2, height: 3 },
    baseCost: 30,
    upgradeCostMultiplier: 1.8,
    maxLevel: 5,
    unlockRequirements: {
      minPlayerLevel: 2,
      minTotalFocusMinutes: 150,
      minEra: 'STONE_AGE',
    },
    effects: [
      {
        type: 'COIN_BONUS',
        rate: 0.03, // +3% additive bonus per level on Focus session reward
      },
    ],
    iconIdentifier: 'archive',
  },
]);

/**
 * Master catalog list of Bronze Age building definitions (Milestone 5C-2c-1).
 * Matches docs/BRONZE_AGE_DESIGN.md §1.1–1.2.
 */
export const BRONZE_AGE_BUILDING_DEFINITIONS: readonly BuildingDefinition[] = Object.freeze([
  // --- Category: DECORATIVE ---
  {
    id: 'bronze_apiary',
    name: 'Apiary',
    description: 'Wooden hives tended at the settlement edge for beeswax and honeycraft.',
    era: 'BRONZE_AGE',
    category: 'DECORATIVE',
    footprint: { width: 2, height: 2 },
    baseCost: 70,
    upgradeCostMultiplier: 1.0,
    maxLevel: 1,
    unlockRequirements: {
      minPlayerLevel: 9,
      minTotalFocusMinutes: 540,
      minEra: 'BRONZE_AGE',
    },
    effects: [],
    iconIdentifier: 'hexagon',
  },
  {
    id: 'bronze_watchtower',
    name: 'Watchtower',
    description: 'Timber-and-stone lookout tower guarding expanded settlement borders.',
    era: 'BRONZE_AGE',
    category: 'DECORATIVE',
    footprint: { width: 2, height: 3 },
    baseCost: 110,
    upgradeCostMultiplier: 1.0,
    maxLevel: 1,
    unlockRequirements: {
      minPlayerLevel: 12,
      minTotalFocusMinutes: 900,
      minEra: 'BRONZE_AGE',
      requiredVillagers: 11,
    },
    effects: [],
    iconIdentifier: 'eye',
  },

  // --- Category: FOCUS_SUPPORT ---
  {
    id: 'bronze_longhouse',
    name: 'Bronze Longhouse',
    description: 'Timber hall housing skilled Bronze Age specialists (+2 Bronze villager slots per level).',
    era: 'BRONZE_AGE',
    category: 'FOCUS_SUPPORT',
    footprint: { width: 4, height: 2 },
    baseCost: 120,
    upgradeCostMultiplier: 1.55,
    maxLevel: 5,
    unlockRequirements: {
      minPlayerLevel: 10,
      minTotalFocusMinutes: 600,
      minEra: 'BRONZE_AGE',
      prerequisiteBuildingIds: ['stone_age_study_cave'],
    },
    effects: [
      {
        type: 'FOCUS_FEATURE_UNLOCK',
        featureId: 'bronze_villager_housing',
      },
    ],
    iconIdentifier: 'home',
  },
  {
    id: 'bronze_scribe_hall',
    name: 'Scribe Hall',
    description: 'Archive chamber unlocking Era Focus productivity breakdowns by session length.',
    era: 'BRONZE_AGE',
    category: 'FOCUS_SUPPORT',
    footprint: { width: 2, height: 3 },
    baseCost: 180,
    upgradeCostMultiplier: 1.0,
    maxLevel: 1,
    unlockRequirements: {
      minPlayerLevel: 13,
      minTotalFocusMinutes: 1000,
      minEra: 'BRONZE_AGE',
      prerequisiteBuildingIds: ['stone_age_elder_hut'],
    },
    effects: [
      {
        type: 'FOCUS_STAT_UNLOCK',
        statId: 'focus_metric_era_productivity',
      },
    ],
    iconIdentifier: 'scroll',
  },
  {
    id: 'bronze_town_hall',
    name: 'Town Hall',
    description: 'Civic council hall organizing Bronze Age deep-focus presets and settlement milestones.',
    era: 'BRONZE_AGE',
    category: 'FOCUS_SUPPORT',
    footprint: { width: 4, height: 3 },
    baseCost: 420,
    upgradeCostMultiplier: 1.0,
    maxLevel: 1,
    unlockRequirements: {
      minPlayerLevel: 18,
      minTotalFocusMinutes: 1800,
      minEra: 'BRONZE_AGE',
      requiredVillagers: 14,
      requiredRoles: ['smith', 'merchant', 'mason'],
      prerequisiteBuildingIds: ['bronze_longhouse', 'bronze_scribe_hall'],
    },
    effects: [
      {
        type: 'FOCUS_FEATURE_UNLOCK',
        featureId: 'focus_preset_bronze_council',
      },
    ],
    iconIdentifier: 'landmark',
  },

  // --- Category: ECONOMY_EFFECT ---
  {
    id: 'bronze_market_stall',
    name: 'Market Stall',
    description: 'Barter stall trading surplus goods (+0.5% additive Focus Coins per level).',
    era: 'BRONZE_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 2, height: 2 },
    baseCost: 80,
    upgradeCostMultiplier: 1.28,
    maxLevel: 10,
    unlockRequirements: {
      minPlayerLevel: 9,
      minTotalFocusMinutes: 600,
      minEra: 'BRONZE_AGE',
      prerequisiteBuildingIds: ['bronze_longhouse'],
    },
    effects: [
      {
        type: 'COIN_BONUS',
        rate: 0.005,
      },
    ],
    iconIdentifier: 'store',
  },
  {
    id: 'bronze_irrigated_field',
    name: 'Irrigated Field',
    description: 'Canal-fed crop plot stabilizing harvests (+0.5% additive Focus Coins per level).',
    era: 'BRONZE_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 3, height: 3 },
    baseCost: 100,
    upgradeCostMultiplier: 1.28,
    maxLevel: 10,
    unlockRequirements: {
      minPlayerLevel: 11,
      minTotalFocusMinutes: 800,
      minEra: 'BRONZE_AGE',
    },
    effects: [
      {
        type: 'COIN_BONUS',
        rate: 0.005,
      },
    ],
    iconIdentifier: 'sprout',
  },
  {
    id: 'bronze_grain_silo',
    name: 'Bronze Grain Silo',
    description: 'Reinforced silo storing irrigated harvests (+0.5% additive Focus Coins per level).',
    era: 'BRONZE_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 2, height: 3 },
    baseCost: 120,
    upgradeCostMultiplier: 1.28,
    maxLevel: 10,
    unlockRequirements: {
      minPlayerLevel: 13,
      minTotalFocusMinutes: 1000,
      minEra: 'BRONZE_AGE',
      prerequisiteBuildingIds: ['bronze_irrigated_field'],
    },
    effects: [
      {
        type: 'COIN_BONUS',
        rate: 0.005,
      },
    ],
    iconIdentifier: 'warehouse',
  },
  {
    id: 'bronze_craft_workshop',
    name: 'Craft Workshop',
    description: 'Artisan workshop shaping tools and pottery (+1% additive Focus Coins per level).',
    era: 'BRONZE_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 3, height: 2 },
    baseCost: 150,
    upgradeCostMultiplier: 1.3,
    maxLevel: 10,
    unlockRequirements: {
      minPlayerLevel: 15,
      minTotalFocusMinutes: 1300,
      minEra: 'BRONZE_AGE',
      requiredRoles: ['smith'],
    },
    effects: [
      {
        type: 'COIN_BONUS',
        rate: 0.01,
      },
    ],
    iconIdentifier: 'hammer',
  },
  {
    id: 'bronze_forge',
    name: 'Bronze Forge',
    description: 'Smelting furnace casting bronze tools (+1% additive Focus Coins per level).',
    era: 'BRONZE_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 3, height: 2 },
    baseCost: 190,
    upgradeCostMultiplier: 1.3,
    maxLevel: 10,
    unlockRequirements: {
      minPlayerLevel: 18,
      minTotalFocusMinutes: 1600,
      minEra: 'BRONZE_AGE',
      requiredVillagers: 13,
      requiredRoles: ['smith'],
    },
    effects: [
      {
        type: 'COIN_BONUS',
        rate: 0.01,
      },
    ],
    iconIdentifier: 'flame',
  },
]);

/**
 * Master catalog list of Iron Age building definitions (Milestone 5C-3).
 * Matches docs/design_iron_age.md §1.
 */
export const IRON_AGE_BUILDING_DEFINITIONS: readonly BuildingDefinition[] = Object.freeze([
  // --- Category: DECORATIVE ---
  {
    id: 'iron_aqueduct',
    name: 'Aqueduct',
    description: 'Masonry viaduct carrying fresh water across expanded Iron Age districts.',
    era: 'IRON_AGE',
    category: 'DECORATIVE',
    footprint: { width: 3, height: 2 },
    baseCost: 220,
    upgradeCostMultiplier: 1.0,
    maxLevel: 1,
    unlockRequirements: {
      minPlayerLevel: 26,
      minTotalFocusMinutes: 3600,
      minEra: 'IRON_AGE',
    },
    effects: [],
    iconIdentifier: 'droplets',
  },
  {
    id: 'iron_milestone_arch',
    name: 'Milestone Arch',
    description: 'Monumental stone-and-iron arch marking civic roads and settlement endurance.',
    era: 'IRON_AGE',
    category: 'DECORATIVE',
    footprint: { width: 2, height: 2 },
    baseCost: 300,
    upgradeCostMultiplier: 1.0,
    maxLevel: 1,
    unlockRequirements: {
      minPlayerLevel: 30,
      minTotalFocusMinutes: 4500,
      minEra: 'IRON_AGE',
      requiredVillagers: 21,
    },
    effects: [],
    iconIdentifier: 'landmark',
  },

  // --- Category: FOCUS_SUPPORT ---
  {
    id: 'iron_hall',
    name: 'Iron Hall',
    description: 'Slate-roofed iron guild hall housing Iron Age specialists (+2 Iron villager slots per level).',
    era: 'IRON_AGE',
    category: 'FOCUS_SUPPORT',
    footprint: { width: 4, height: 2 },
    baseCost: 320,
    upgradeCostMultiplier: 1.5,
    maxLevel: 5,
    unlockRequirements: {
      minPlayerLevel: 26,
      minTotalFocusMinutes: 3600,
      minEra: 'IRON_AGE',
      prerequisiteBuildingIds: ['bronze_longhouse'],
    },
    effects: [
      {
        type: 'FOCUS_FEATURE_UNLOCK',
        featureId: 'iron_villager_housing',
      },
    ],
    iconIdentifier: 'home',
  },
  {
    id: 'iron_chronicle_archive',
    name: 'Chronicle Archive',
    description: 'Vaulted archive tracking deep Iron Age Focus mastery and completion quality.',
    era: 'IRON_AGE',
    category: 'FOCUS_SUPPORT',
    footprint: { width: 3, height: 2 },
    baseCost: 450,
    upgradeCostMultiplier: 1.0,
    maxLevel: 1,
    unlockRequirements: {
      minPlayerLevel: 29,
      minTotalFocusMinutes: 4200,
      minEra: 'IRON_AGE',
      prerequisiteBuildingIds: ['bronze_scribe_hall'],
    },
    effects: [
      {
        type: 'FOCUS_STAT_UNLOCK',
        statId: 'focus_metric_iron_mastery',
      },
    ],
    iconIdentifier: 'book-open',
  },
  {
    id: 'iron_senate',
    name: 'Iron Senate',
    description: 'Colonnaded civic assembly hall unlocking deep-work Iron Age presets (60m & 90m).',
    era: 'IRON_AGE',
    category: 'FOCUS_SUPPORT',
    footprint: { width: 4, height: 3 },
    baseCost: 900,
    upgradeCostMultiplier: 1.0,
    maxLevel: 1,
    unlockRequirements: {
      minPlayerLevel: 36,
      minTotalFocusMinutes: 6000,
      minEra: 'IRON_AGE',
      requiredVillagers: 25,
      requiredRoles: ['metallurgist', 'broker', 'architect'],
      prerequisiteBuildingIds: ['iron_hall', 'iron_chronicle_archive'],
    },
    effects: [
      {
        type: 'FOCUS_FEATURE_UNLOCK',
        featureId: 'focus_preset_iron_deep',
      },
    ],
    iconIdentifier: 'landmark',
  },

  // --- Category: ECONOMY_EFFECT ---
  {
    id: 'iron_watermill',
    name: 'Watermill',
    description: 'Water-driven mill powering grain and timber works (+0.4% additive Focus Coins per level).',
    era: 'IRON_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 2, height: 3 },
    baseCost: 85,
    upgradeCostMultiplier: 1.19,
    maxLevel: 15,
    unlockRequirements: {
      minPlayerLevel: 26,
      minTotalFocusMinutes: 3600,
      minEra: 'IRON_AGE',
      prerequisiteBuildingIds: ['iron_hall'],
    },
    effects: [
      {
        type: 'COIN_BONUS',
        rate: 0.004,
      },
    ],
    iconIdentifier: 'cog',
  },
  {
    id: 'iron_quarry',
    name: 'Stone Quarry',
    description: 'Stepped masonry quarry cutting dressed stone blocks (+0.4% additive Focus Coins per level).',
    era: 'IRON_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 3, height: 3 },
    baseCost: 90,
    upgradeCostMultiplier: 1.19,
    maxLevel: 15,
    unlockRequirements: {
      minPlayerLevel: 28,
      minTotalFocusMinutes: 4000,
      minEra: 'IRON_AGE',
    },
    effects: [
      {
        type: 'COIN_BONUS',
        rate: 0.004,
      },
    ],
    iconIdentifier: 'pickaxe',
  },
  {
    id: 'iron_canal_wharf',
    name: 'Canal Wharf',
    description: 'Quayside cargo dock moving bulk stone and iron goods (+0.5% additive Focus Coins per level).',
    era: 'IRON_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 3, height: 2 },
    baseCost: 105,
    upgradeCostMultiplier: 1.19,
    maxLevel: 15,
    unlockRequirements: {
      minPlayerLevel: 30,
      minTotalFocusMinutes: 4500,
      minEra: 'IRON_AGE',
      prerequisiteBuildingIds: ['iron_quarry'],
    },
    effects: [
      {
        type: 'COIN_BONUS',
        rate: 0.005,
      },
    ],
    iconIdentifier: 'ship',
  },
  {
    id: 'iron_foundry',
    name: 'Iron Foundry',
    description: 'High-heat blast furnace smelting iron blooms and tools (+0.5% additive Focus Coins per level).',
    era: 'IRON_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 3, height: 2 },
    baseCost: 110,
    upgradeCostMultiplier: 1.19,
    maxLevel: 15,
    unlockRequirements: {
      minPlayerLevel: 33,
      minTotalFocusMinutes: 5200,
      minEra: 'IRON_AGE',
      requiredRoles: ['metallurgist'],
    },
    effects: [
      {
        type: 'COIN_BONUS',
        rate: 0.005,
      },
    ],
    iconIdentifier: 'flame',
  },
  {
    id: 'iron_guildhouse',
    name: 'Iron Guildhouse',
    description: 'Organized trade & metallurgy guildhall coordinating civic contracts (+0.6% additive Focus Coins per level).',
    era: 'IRON_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 3, height: 3 },
    baseCost: 130,
    upgradeCostMultiplier: 1.19,
    maxLevel: 15,
    unlockRequirements: {
      minPlayerLevel: 36,
      minTotalFocusMinutes: 6000,
      minEra: 'IRON_AGE',
      requiredVillagers: 24,
      requiredRoles: ['metallurgist'],
    },
    effects: [
      {
        type: 'COIN_BONUS',
        rate: 0.006,
      },
    ],
    iconIdentifier: 'shield',
  },
]);

export const ALL_BUILDING_DEFINITIONS: readonly BuildingDefinition[] = Object.freeze([
  ...STONE_AGE_BUILDING_DEFINITIONS,
  ...BRONZE_AGE_BUILDING_DEFINITIONS,
  ...IRON_AGE_BUILDING_DEFINITIONS,
]);

/** Fast lookup map indexed by definition ID */
const DEFINITION_MAP: ReadonlyMap<string, BuildingDefinition> = new Map(
  ALL_BUILDING_DEFINITIONS.map((def) => [def.id, def])
);

/**
 * Retrieve a building definition by its unique identifier.
 * Returns undefined safely if not recognized.
 */
export function getBuildingDefinition(id: string): BuildingDefinition | undefined {
  if (typeof id !== 'string' || id.length === 0) return undefined;
  return DEFINITION_MAP.get(id);
}

/** Check if a building definition exists in the catalog */
export function hasBuildingDefinition(id: string): boolean {
  if (typeof id !== 'string' || id.length === 0) return false;
  return DEFINITION_MAP.has(id);
}

/** Get all registered building definitions */
export function getAllBuildingDefinitions(): readonly BuildingDefinition[] {
  return ALL_BUILDING_DEFINITIONS;
}

/** Filter building definitions by civilization era */
export function getBuildingDefinitionsByEra(era: CivilizationEra): readonly BuildingDefinition[] {
  return ALL_BUILDING_DEFINITIONS.filter((def) => def.era === era);
}

/** Filter building definitions by functional category */
export function getBuildingDefinitionsByCategory(
  category: BuildingCategory
): readonly BuildingDefinition[] {
  return ALL_BUILDING_DEFINITIONS.filter((def) => def.category === category);
}

/**
 * Pure calculation of the Coins required to upgrade a building from currentLevel to (currentLevel + 1).
 * Returns 0 if already at or above maxLevel or if parameters are invalid.
 */
export function calculateUpgradeCost(
  definition: BuildingDefinition,
  currentLevel: number
): number {
  if (
    !definition ||
    typeof currentLevel !== 'number' ||
    !Number.isInteger(currentLevel) ||
    currentLevel < 1 ||
    currentLevel >= definition.maxLevel
  ) {
    return 0;
  }

  // Cost formula: baseCost * (upgradeCostMultiplier ^ currentLevel)
  const rawCost = definition.baseCost * Math.pow(definition.upgradeCostMultiplier, currentLevel);
  if (!Number.isFinite(rawCost) || rawCost <= 0) {
    return 0;
  }

  return Math.round(rawCost);
}
