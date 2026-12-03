/**
 * Building Catalog for Focus Quest Civilization Engine.
 * Milestone ERA-3a: 10 Unified Multi-Era Building Lines (Directions A: 4/4/4 provisions, no slotCostMult).
 *
 * Pure immutable data-driven building line definitions synchronized with
 * `docs/design_unified_buildings.md` and `scripts/simulateEra2.ts`.
 */

import {
  BuildingDefinition,
  BuildingCategory,
  CivilizationEra,
  LineEffectDefinition,
  SkinBandSpec,
} from './buildingTypes.ts';
import type { BuildingInstance } from './buildingTypes.ts';
import type { ConstructionJob } from './jobs.ts';
import { isBuildingUnderConstruction } from './jobs.ts';

const PROVISIONS_RATES_BY_LEVEL: readonly number[] = Object.freeze([
  0.065, 0.07, 0.07, 0.075, 0.075, // Lv.1..5 (+35.5% cumulative)
  0.075, 0.075, 0.08, 0.08, 0.08, // Lv.6..10 (+74.5% cumulative)
  0.08, 0.08, 0.085, 0.085, 0.085, // Lv.11..15 (+116.0% cumulative)
]);

function makeThreeBandRates(stoneRate: number, bronzeRate: number, ironRate: number): readonly number[] {
  return Object.freeze([
    stoneRate, stoneRate, stoneRate, stoneRate, stoneRate,
    bronzeRate, bronzeRate, bronzeRate, bronzeRate, bronzeRate,
    ironRate, ironRate, ironRate, ironRate, ironRate,
  ]);
}

function makeTwoBandRates(bronzeRate: number, ironRate: number): readonly number[] {
  return Object.freeze([
    bronzeRate, bronzeRate, bronzeRate, bronzeRate, bronzeRate,
    ironRate, ironRate, ironRate, ironRate, ironRate,
  ]);
}

function makeSingleBandRates(rate: number, maxLevel: number): readonly number[] {
  return Object.freeze(Array.from({ length: maxLevel }, () => rate));
}

/**
 * Master catalog of the 10 Unified Building Lines (ERA-3a).
 */
export const UNIFIED_BUILDING_LINES: readonly BuildingDefinition[] = Object.freeze([
  // 1. line_provisions (STONE_AGE 2x2, lim 4/4/4, maxLv 5/10/15, base 8, mult 1.24)
  {
    id: 'line_provisions',
    lineId: 'line_provisions',
    name: 'Granary Platform',
    description: 'Organized food stores amplifying Focus session Coin rewards from Lv.1 to Lv.15.',
    era: 'STONE_AGE',
    unlockEra: 'STONE_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 2, height: 2 },
    baseCost: 8,
    upgradeCostMultiplier: 1.24,
    maxLevel: 15,
    buildLimitByEra: Object.freeze({ STONE_AGE: 4, BRONZE_AGE: 4, IRON_AGE: 4 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 }),
    placeJob: Object.freeze({ crew: 1, durationSeconds: 600 }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 1,
      minTotalFocusMinutes: 60,
      minEra: 'STONE_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'COIN_BONUS',
        isPrimary: true,
        ratesByLevel: PROVISIONS_RATES_BY_LEVEL,
        labelKey: 'buildings.effects.coinBonus',
      }),
    ]),
    skinBands: Object.freeze([
      Object.freeze({
        bandId: 'STONE',
        minLevel: 1,
        maxLevel: 5,
        nameKey: 'buildings.line_provisions.bands.stone.name',
        descKey: 'buildings.line_provisions.bands.stone.desc',
        spriteId: 'line_provisions_stone',
      }),
      Object.freeze({
        bandId: 'BRONZE',
        minLevel: 6,
        maxLevel: 10,
        nameKey: 'buildings.line_provisions.bands.bronze.name',
        descKey: 'buildings.line_provisions.bands.bronze.desc',
        spriteId: 'line_provisions_bronze',
      }),
      Object.freeze({
        bandId: 'IRON',
        minLevel: 11,
        maxLevel: 15,
        nameKey: 'buildings.line_provisions.bands.iron.name',
        descKey: 'buildings.line_provisions.bands.iron.desc',
        spriteId: 'line_provisions_iron',
      }),
    ]),
    effects: Object.freeze([Object.freeze({ type: 'COIN_BONUS', rate: 0.065 })]),
    iconIdentifier: 'archive',
  },

  // 2. line_dwelling (STONE_AGE 3x3, lim 1/1/1, maxLv 5/10/15, base 12, mult 1.32)
  {
    id: 'line_dwelling',
    lineId: 'line_dwelling',
    name: 'Rock Shelter',
    description: 'Central settlement housing sheltering Stone, Bronze, and Iron specialists across level tiers.',
    era: 'STONE_AGE',
    unlockEra: 'STONE_AGE',
    category: 'FOCUS_SUPPORT',
    footprint: { width: 3, height: 3 },
    baseCost: 12,
    upgradeCostMultiplier: 1.32,
    maxLevel: 15,
    buildLimitByEra: Object.freeze({ STONE_AGE: 1, BRONZE_AGE: 1, IRON_AGE: 1 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 }),
    placeJob: Object.freeze({ crew: 1, durationSeconds: 3600 }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 1,
      minTotalFocusMinutes: 50,
      minEra: 'STONE_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'VILLAGER_CAPACITY',
        isPrimary: true,
        ratesByLevel: makeSingleBandRates(2, 15),
        labelKey: 'buildings.effects.villagerCapacity',
      }),
    ]),
    skinBands: Object.freeze([
      Object.freeze({
        bandId: 'STONE',
        minLevel: 1,
        maxLevel: 5,
        nameKey: 'buildings.line_dwelling.bands.stone.name',
        descKey: 'buildings.line_dwelling.bands.stone.desc',
        spriteId: 'line_dwelling_stone',
      }),
      Object.freeze({
        bandId: 'BRONZE',
        minLevel: 6,
        maxLevel: 10,
        nameKey: 'buildings.line_dwelling.bands.bronze.name',
        descKey: 'buildings.line_dwelling.bands.bronze.desc',
        spriteId: 'line_dwelling_bronze',
      }),
      Object.freeze({
        bandId: 'IRON',
        minLevel: 11,
        maxLevel: 15,
        nameKey: 'buildings.line_dwelling.bands.iron.name',
        descKey: 'buildings.line_dwelling.bands.iron.desc',
        spriteId: 'line_dwelling_iron',
      }),
    ]),
    functionalUnlocks: Object.freeze([
      Object.freeze({ level: 1, kind: 'FOCUS_FEATURE_UNLOCK', unlockId: 'focus_preset_cave_retreat' }),
    ]),
    effects: Object.freeze([
      Object.freeze({ type: 'FOCUS_FEATURE_UNLOCK', featureId: 'focus_preset_cave_retreat' }),
    ]),
    iconIdentifier: 'book-open',
  },

  // 3. line_wisdom (STONE_AGE 2x2, lim 2/2/2, maxLv 5/10/15, base 22, mult 1.24)
  {
    id: 'line_wisdom',
    lineId: 'line_wisdom',
    name: "Elder's Hut",
    description: 'Tribal archive lowering upgrade Coin costs and upgrade durations while unlocking Focus analytics.',
    era: 'STONE_AGE',
    unlockEra: 'STONE_AGE',
    category: 'FOCUS_SUPPORT',
    footprint: { width: 2, height: 2 },
    baseCost: 22,
    upgradeCostMultiplier: 1.24,
    maxLevel: 15,
    buildLimitByEra: Object.freeze({ STONE_AGE: 2, BRONZE_AGE: 2, IRON_AGE: 2 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 }),
    placeJob: Object.freeze({ crew: 2, durationSeconds: 7200 }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 2,
      minTotalFocusMinutes: 100,
      minEra: 'STONE_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'UPGRADE_COST_DISCOUNT',
        isPrimary: true,
        ratesByLevel: makeThreeBandRates(0.007, 0.008, 0.009),
        labelKey: 'buildings.effects.upgradeCostDiscount',
      }),
      Object.freeze({
        lane: 'UPGRADE_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: makeThreeBandRates(0.0025, 0.003, 0.0035),
        labelKey: 'buildings.effects.upgradeTimeReduction',
      }),
    ]),
    skinBands: Object.freeze([
      Object.freeze({
        bandId: 'STONE',
        minLevel: 1,
        maxLevel: 5,
        nameKey: 'buildings.line_wisdom.bands.stone.name',
        descKey: 'buildings.line_wisdom.bands.stone.desc',
        spriteId: 'line_wisdom_stone',
      }),
      Object.freeze({
        bandId: 'BRONZE',
        minLevel: 6,
        maxLevel: 10,
        nameKey: 'buildings.line_wisdom.bands.bronze.name',
        descKey: 'buildings.line_wisdom.bands.bronze.desc',
        spriteId: 'line_wisdom_bronze',
      }),
      Object.freeze({
        bandId: 'IRON',
        minLevel: 11,
        maxLevel: 15,
        nameKey: 'buildings.line_wisdom.bands.iron.name',
        descKey: 'buildings.line_wisdom.bands.iron.desc',
        spriteId: 'line_wisdom_iron',
      }),
    ]),
    functionalUnlocks: Object.freeze([
      Object.freeze({ level: 1, kind: 'FOCUS_STAT_UNLOCK', unlockId: 'focus_metric_streak_analysis' }),
      Object.freeze({ level: 6, kind: 'FOCUS_STAT_UNLOCK', unlockId: 'focus_metric_era_productivity' }),
      Object.freeze({ level: 11, kind: 'FOCUS_STAT_UNLOCK', unlockId: 'focus_metric_iron_mastery' }),
    ]),
    effects: Object.freeze([
      Object.freeze({ type: 'FOCUS_STAT_UNLOCK', statId: 'focus_metric_streak_analysis' }),
    ]),
    iconIdentifier: 'award',
  },

  // 4. line_hearth (STONE_AGE 1x1, lim 3/3/3, maxLv 5/10/15, base 2, mult 1.04)
  {
    id: 'line_hearth',
    lineId: 'line_hearth',
    name: 'Campfire',
    description: 'Communal hearth reducing new building placement Coin costs and build durations.',
    era: 'STONE_AGE',
    unlockEra: 'STONE_AGE',
    category: 'DECORATIVE',
    footprint: { width: 1, height: 1 },
    baseCost: 2,
    upgradeCostMultiplier: 1.04,
    maxLevel: 15,
    buildLimitByEra: Object.freeze({ STONE_AGE: 3, BRONZE_AGE: 3, IRON_AGE: 3 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 }),
    placeJob: Object.freeze({ crew: 0, durationSeconds: 0 }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 1,
      minTotalFocusMinutes: 0,
      minEra: 'STONE_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'BUILD_COST_DISCOUNT',
        isPrimary: true,
        ratesByLevel: makeThreeBandRates(0.004, 0.0045, 0.005),
        labelKey: 'buildings.effects.buildCostDiscount',
      }),
      Object.freeze({
        lane: 'BUILD_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: makeThreeBandRates(0.0015, 0.0018, 0.0021),
        labelKey: 'buildings.effects.buildTimeReduction',
      }),
    ]),
    skinBands: Object.freeze([
      Object.freeze({
        bandId: 'STONE',
        minLevel: 1,
        maxLevel: 5,
        nameKey: 'buildings.line_hearth.bands.stone.name',
        descKey: 'buildings.line_hearth.bands.stone.desc',
        spriteId: 'line_hearth_stone',
      }),
      Object.freeze({
        bandId: 'BRONZE',
        minLevel: 6,
        maxLevel: 10,
        nameKey: 'buildings.line_hearth.bands.bronze.name',
        descKey: 'buildings.line_hearth.bands.bronze.desc',
        spriteId: 'line_hearth_bronze',
      }),
      Object.freeze({
        bandId: 'IRON',
        minLevel: 11,
        maxLevel: 15,
        nameKey: 'buildings.line_hearth.bands.iron.name',
        descKey: 'buildings.line_hearth.bands.iron.desc',
        spriteId: 'line_hearth_iron',
      }),
    ]),
    effects: Object.freeze([]),
    iconIdentifier: 'flame',
  },

  // 5. line_monument (STONE_AGE 1x1, lim 3/3/3, maxLv 5/10/15, base 10, mult 1.18)
  {
    id: 'line_monument',
    lineId: 'line_monument',
    name: 'Standing Stone',
    description: 'Surveyed settlement landmark accelerating new building construction and territory clearing.',
    era: 'STONE_AGE',
    unlockEra: 'STONE_AGE',
    category: 'DECORATIVE',
    footprint: { width: 1, height: 1 },
    baseCost: 10,
    upgradeCostMultiplier: 1.18,
    maxLevel: 15,
    buildLimitByEra: Object.freeze({ STONE_AGE: 3, BRONZE_AGE: 3, IRON_AGE: 3 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 }),
    placeJob: Object.freeze({ crew: 1, durationSeconds: 900 }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 1,
      minTotalFocusMinutes: 25,
      minEra: 'STONE_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'BUILD_TIME_REDUCTION',
        isPrimary: true,
        ratesByLevel: makeThreeBandRates(0.0045, 0.005, 0.0055),
        labelKey: 'buildings.effects.buildTimeReduction',
      }),
      Object.freeze({
        lane: 'EXPAND_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: makeThreeBandRates(0.003, 0.0035, 0.004),
        labelKey: 'buildings.effects.expandTimeReduction',
      }),
    ]),
    skinBands: Object.freeze([
      Object.freeze({
        bandId: 'STONE',
        minLevel: 1,
        maxLevel: 5,
        nameKey: 'buildings.line_monument.bands.stone.name',
        descKey: 'buildings.line_monument.bands.stone.desc',
        spriteId: 'line_monument_stone',
      }),
      Object.freeze({
        bandId: 'BRONZE',
        minLevel: 6,
        maxLevel: 10,
        nameKey: 'buildings.line_monument.bands.bronze.name',
        descKey: 'buildings.line_monument.bands.bronze.desc',
        spriteId: 'line_monument_bronze',
      }),
      Object.freeze({
        bandId: 'IRON',
        minLevel: 11,
        maxLevel: 15,
        nameKey: 'buildings.line_monument.bands.iron.name',
        descKey: 'buildings.line_monument.bands.iron.desc',
        spriteId: 'line_monument_iron',
      }),
    ]),
    effects: Object.freeze([]),
    iconIdentifier: 'sparkles',
  },

  // 6. line_survey (BRONZE_AGE 2x3, lim 0/2/2, maxLv 0/5/10, base 25, mult 1.12)
  {
    id: 'line_survey',
    lineId: 'line_survey',
    name: 'Bronze Scribe Hall',
    description: 'Registry and land survey bureau discounting villager recruitment, land expansion costs, and clearing duration.',
    era: 'BRONZE_AGE',
    unlockEra: 'BRONZE_AGE',
    category: 'FOCUS_SUPPORT',
    footprint: { width: 2, height: 3 },
    baseCost: 25,
    upgradeCostMultiplier: 1.12,
    maxLevel: 10,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 2, IRON_AGE: 2 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 5, IRON_AGE: 10 }),
    placeJob: Object.freeze({ crew: 2, durationSeconds: 5400 }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 6,
      minTotalFocusMinutes: 480,
      minEra: 'BRONZE_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'RECRUIT_COST_DISCOUNT',
        isPrimary: true,
        ratesByLevel: makeTwoBandRates(0.008, 0.01),
        labelKey: 'buildings.effects.recruitCostDiscount',
      }),
      Object.freeze({
        lane: 'LAND_COST_DISCOUNT',
        isPrimary: false,
        ratesByLevel: makeTwoBandRates(0.008, 0.009),
        labelKey: 'buildings.effects.landCostDiscount',
      }),
      Object.freeze({
        lane: 'EXPAND_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: makeTwoBandRates(0.005, 0.006),
        labelKey: 'buildings.effects.expandTimeReduction',
      }),
    ]),
    skinBands: Object.freeze([
      Object.freeze({
        bandId: 'BRONZE',
        minLevel: 1,
        maxLevel: 5,
        nameKey: 'buildings.line_survey.bands.bronze.name',
        descKey: 'buildings.line_survey.bands.bronze.desc',
        spriteId: 'line_survey_bronze',
      }),
      Object.freeze({
        bandId: 'IRON',
        minLevel: 6,
        maxLevel: 10,
        nameKey: 'buildings.line_survey.bands.iron.name',
        descKey: 'buildings.line_survey.bands.iron.desc',
        spriteId: 'line_survey_iron',
      }),
    ]),
    effects: Object.freeze([]),
    iconIdentifier: 'scroll',
  },

  // 7. line_workshop (BRONZE_AGE 3x2, lim 0/2/2, maxLv 0/5/10, base 55, mult 1.22)
  {
    id: 'line_workshop',
    lineId: 'line_workshop',
    name: 'Bronze Craft Workshop',
    description: 'Artisan foundry accelerating upgrade times while assisting upgrade costs and new build durations.',
    era: 'BRONZE_AGE',
    unlockEra: 'BRONZE_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 3, height: 2 },
    baseCost: 55,
    upgradeCostMultiplier: 1.22,
    maxLevel: 10,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 2, IRON_AGE: 2 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 5, IRON_AGE: 10 }),
    placeJob: Object.freeze({ crew: 3, durationSeconds: 9000 }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 8,
      minTotalFocusMinutes: 600,
      minEra: 'BRONZE_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'UPGRADE_TIME_REDUCTION',
        isPrimary: true,
        ratesByLevel: makeTwoBandRates(0.01, 0.012),
        labelKey: 'buildings.effects.upgradeTimeReduction',
      }),
      Object.freeze({
        lane: 'UPGRADE_COST_DISCOUNT',
        isPrimary: false,
        ratesByLevel: makeTwoBandRates(0.0025, 0.003),
        labelKey: 'buildings.effects.upgradeCostDiscount',
      }),
      Object.freeze({
        lane: 'BUILD_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: makeTwoBandRates(0.0025, 0.003),
        labelKey: 'buildings.effects.buildTimeReduction',
      }),
    ]),
    skinBands: Object.freeze([
      Object.freeze({
        bandId: 'BRONZE',
        minLevel: 1,
        maxLevel: 5,
        nameKey: 'buildings.line_workshop.bands.bronze.name',
        descKey: 'buildings.line_workshop.bands.bronze.desc',
        spriteId: 'line_workshop_bronze',
      }),
      Object.freeze({
        bandId: 'IRON',
        minLevel: 6,
        maxLevel: 10,
        nameKey: 'buildings.line_workshop.bands.iron.name',
        descKey: 'buildings.line_workshop.bands.iron.desc',
        spriteId: 'line_workshop_iron',
      }),
    ]),
    effects: Object.freeze([]),
    iconIdentifier: 'hammer',
  },

  // 8. line_council (BRONZE_AGE 4x3, lim 0/1/1, maxLv 0/1/2, base 180, mult 1.24)
  {
    id: 'line_council',
    lineId: 'line_council',
    name: 'Council Hall',
    description: 'Civic assembly unlocking concurrent active construction slots (+1 per level) and deep-focus presets.',
    era: 'BRONZE_AGE',
    unlockEra: 'BRONZE_AGE',
    category: 'FOCUS_SUPPORT',
    footprint: { width: 4, height: 3 },
    baseCost: 180,
    upgradeCostMultiplier: 1.24,
    maxLevel: 2,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 1, IRON_AGE: 1 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 1, IRON_AGE: 2 }),
    placeJob: Object.freeze({ crew: 4, durationSeconds: 14400 }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 10,
      minTotalFocusMinutes: 900,
      minEra: 'BRONZE_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'ACTIVE_JOB_SLOTS',
        isPrimary: true,
        ratesByLevel: Object.freeze([1, 1]),
        labelKey: 'buildings.effects.activeJobSlots',
      }),
    ]),
    skinBands: Object.freeze([
      Object.freeze({
        bandId: 'BRONZE',
        minLevel: 1,
        maxLevel: 1,
        nameKey: 'buildings.line_council.bands.bronze.name',
        descKey: 'buildings.line_council.bands.bronze.desc',
        spriteId: 'line_council_bronze',
      }),
      Object.freeze({
        bandId: 'IRON',
        minLevel: 2,
        maxLevel: 2,
        nameKey: 'buildings.line_council.bands.iron.name',
        descKey: 'buildings.line_council.bands.iron.desc',
        spriteId: 'line_council_iron',
      }),
    ]),
    functionalUnlocks: Object.freeze([
      Object.freeze({ level: 1, kind: 'FOCUS_FEATURE_UNLOCK', unlockId: 'focus_preset_bronze_council' }),
      Object.freeze({ level: 2, kind: 'FOCUS_FEATURE_UNLOCK', unlockId: 'focus_preset_iron_deep' }),
    ]),
    effects: Object.freeze([
      Object.freeze({ type: 'FOCUS_FEATURE_UNLOCK', featureId: 'focus_preset_bronze_council' }),
    ]),
    iconIdentifier: 'landmark',
  },

  // 9. line_aqueduct (IRON_AGE 3x2, lim 0/0/2, maxLv 0/0/5, base 160, mult 1.32)
  {
    id: 'line_aqueduct',
    lineId: 'line_aqueduct',
    name: 'Aqueduct',
    description: 'Masonry waterworks reducing all Focus job durations (raising the Iron time cap to 50%) and cutting land expansion costs.',
    era: 'IRON_AGE',
    unlockEra: 'IRON_AGE',
    category: 'DECORATIVE',
    footprint: { width: 3, height: 2 },
    baseCost: 160,
    upgradeCostMultiplier: 1.32,
    maxLevel: 5,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 2 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 5 }),
    placeJob: Object.freeze({ crew: 2, durationSeconds: 7200 }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 14,
      minTotalFocusMinutes: 2100,
      minEra: 'IRON_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'ALL_JOB_TIME_REDUCTION',
        isPrimary: true,
        ratesByLevel: makeSingleBandRates(0.015, 5),
        labelKey: 'buildings.effects.allJobTimeReduction',
      }),
      Object.freeze({
        lane: 'LAND_COST_DISCOUNT',
        isPrimary: false,
        ratesByLevel: makeSingleBandRates(0.01, 5),
        labelKey: 'buildings.effects.landCostDiscount',
      }),
    ]),
    skinBands: Object.freeze([
      Object.freeze({
        bandId: 'IRON',
        minLevel: 1,
        maxLevel: 5,
        nameKey: 'buildings.line_aqueduct.bands.iron.name',
        descKey: 'buildings.line_aqueduct.bands.iron.desc',
        spriteId: 'line_aqueduct_iron',
      }),
    ]),
    effects: Object.freeze([]),
    iconIdentifier: 'droplets',
  },

  // 10. line_guildhouse (IRON_AGE 3x3, lim 0/0/1, maxLv 0/0/5, base 130, mult 1.20)
  {
    id: 'line_guildhouse',
    lineId: 'line_guildhouse',
    name: 'Iron Guildhouse',
    description: 'Trade & metallurgy guild discounting heavy Lv.11–15 upgrades (up to 50% combined) and lowering villager recruitment costs.',
    era: 'IRON_AGE',
    unlockEra: 'IRON_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 3, height: 3 },
    baseCost: 130,
    upgradeCostMultiplier: 1.2,
    maxLevel: 5,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 1 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 5 }),
    placeJob: Object.freeze({ crew: 4, durationSeconds: 14400 }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 16,
      minTotalFocusMinutes: 2400,
      minEra: 'IRON_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'IRON_HEAVY_UPGRADE_DISCOUNT',
        isPrimary: true,
        ratesByLevel: makeSingleBandRates(0.02, 5),
        labelKey: 'buildings.effects.ironHeavyUpgradeDiscount',
      }),
      Object.freeze({
        lane: 'RECRUIT_COST_DISCOUNT',
        isPrimary: false,
        ratesByLevel: makeSingleBandRates(0.016, 5),
        labelKey: 'buildings.effects.recruitCostDiscount',
      }),
    ]),
    skinBands: Object.freeze([
      Object.freeze({
        bandId: 'IRON',
        minLevel: 1,
        maxLevel: 5,
        nameKey: 'buildings.line_guildhouse.bands.iron.name',
        descKey: 'buildings.line_guildhouse.bands.iron.desc',
        spriteId: 'line_guildhouse_iron',
      }),
    ]),
    effects: Object.freeze([]),
    iconIdentifier: 'shield',
  },
]);

export const STONE_AGE_BUILDING_DEFINITIONS: readonly BuildingDefinition[] = Object.freeze(
  UNIFIED_BUILDING_LINES.filter((d) => (d.unlockEra ?? d.era) === 'STONE_AGE')
);

export const BRONZE_AGE_BUILDING_DEFINITIONS: readonly BuildingDefinition[] = Object.freeze(
  UNIFIED_BUILDING_LINES.filter((d) => (d.unlockEra ?? d.era) === 'BRONZE_AGE')
);

export const IRON_AGE_BUILDING_DEFINITIONS: readonly BuildingDefinition[] = Object.freeze(
  UNIFIED_BUILDING_LINES.filter((d) => (d.unlockEra ?? d.era) === 'IRON_AGE')
);

export const ALL_BUILDING_DEFINITIONS: readonly BuildingDefinition[] = UNIFIED_BUILDING_LINES;

/** Fast lookup map indexed by definition ID */
const DEFINITION_MAP: ReadonlyMap<string, BuildingDefinition> = new Map(
  ALL_BUILDING_DEFINITIONS.map((def) => [def.id, def])
);

function roundEffectRate(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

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
  return ALL_BUILDING_DEFINITIONS.filter((def) => (def.unlockEra ?? def.era) === era);
}

/** Filter building definitions by functional category */
export function getBuildingDefinitionsByCategory(
  category: BuildingCategory
): readonly BuildingDefinition[] {
  return ALL_BUILDING_DEFINITIONS.filter((def) => def.category === category);
}

/**
 * Returns the marginal effect rate added at exact `level` (1-indexed).
 */
export function getLineEffectRateAtLevel(
  effect: LineEffectDefinition,
  level: number
): number {
  if (!effect || !Array.isArray(effect.ratesByLevel) || !Number.isInteger(level) || level < 1) {
    return 0;
  }
  const idx = level - 1;
  if (idx >= effect.ratesByLevel.length) {
    return 0;
  }
  const val = effect.ratesByLevel[idx];
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : 0;
}

/**
 * Returns the cumulative effect contribution of a single building on `effect.lane` at `level`.
 */
export function getLineTotalEffectAtLevel(
  effect: LineEffectDefinition,
  level: number
): number {
  if (!effect || !Array.isArray(effect.ratesByLevel) || !Number.isInteger(level) || level < 1) {
    return 0;
  }
  const clamped = Math.min(level, effect.ratesByLevel.length);
  let sum = 0;
  for (let i = 0; i < clamped; i += 1) {
    const val = effect.ratesByLevel[i];
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      sum += val;
    }
  }
  return roundEffectRate(sum);
}

/**
 * Resolves the active SkinBandSpec for `(definition, level)`.
 * Falls back safely to the closest valid band when level is out of range.
 */
export function getBuildingSkinBand(
  definition: Pick<BuildingDefinition, 'skinBands'>,
  level: number
): SkinBandSpec | undefined {
  const bands = definition.skinBands;
  if (!Array.isArray(bands) || bands.length === 0) {
    return undefined;
  }
  const safeLevel = typeof level === 'number' && Number.isFinite(level) ? Math.floor(level) : 1;
  for (const band of bands) {
    if (safeLevel >= band.minLevel && safeLevel <= band.maxLevel) {
      return band;
    }
  }
  if (safeLevel < bands[0].minLevel) {
    return bands[0];
  }
  return bands[bands.length - 1];
}

/**
 * Collects all completed functional Focus features and stat unlocks active on the settlement map.
 * Under-construction ('place') buildings contribute zero unlocks.
 */
export function getUnlockedFocusFeaturesAndStats(
  buildings: readonly BuildingInstance[] | null | undefined,
  jobs?: readonly ConstructionJob[] | null
): {
  readonly features: ReadonlySet<string>;
  readonly stats: ReadonlySet<string>;
  readonly maxLineLevelByDefId: ReadonlyMap<string, number>;
} {
  const features = new Set<string>();
  const stats = new Set<string>();
  const maxLineLevelByDefId = new Map<string, number>();

  if (!Array.isArray(buildings)) {
    return { features, stats, maxLineLevelByDefId };
  }

  for (const b of buildings) {
    if (!b || typeof b.definitionId !== 'string') continue;
    if (isBuildingUnderConstruction(b.id, jobs)) continue;
    const def = getBuildingDefinition(b.definitionId);
    if (!def) continue;

    const lv = typeof b.level === 'number' && Number.isInteger(b.level) && b.level >= 1 ? b.level : 1;
    const prevMax = maxLineLevelByDefId.get(def.id) ?? 0;
    if (lv > prevMax) {
      maxLineLevelByDefId.set(def.id, lv);
    }

    if (Array.isArray(def.functionalUnlocks)) {
      for (const unlock of def.functionalUnlocks) {
        if (lv >= unlock.level) {
          if (unlock.kind === 'FOCUS_FEATURE_UNLOCK') {
            features.add(unlock.unlockId);
          } else if (unlock.kind === 'FOCUS_STAT_UNLOCK') {
            stats.add(unlock.unlockId);
          }
        }
      }
    }

    for (const legacyEff of def.effects) {
      if (legacyEff.type === 'FOCUS_FEATURE_UNLOCK') {
        features.add(legacyEff.featureId);
      } else if (legacyEff.type === 'FOCUS_STAT_UNLOCK') {
        stats.add(legacyEff.statId);
      }
    }
  }

  return { features, stats, maxLineLevelByDefId };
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

  // Cost formula: Math.round(baseCost * (upgradeCostMultiplier ^ currentLevel))
  const rawCost = definition.baseCost * Math.pow(definition.upgradeCostMultiplier, currentLevel);
  if (!Number.isFinite(rawCost) || rawCost <= 0) {
    return 0;
  }

  return Math.round(rawCost);
}
