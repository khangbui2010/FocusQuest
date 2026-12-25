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
  EffectLane,
  SkinBandId,
  SkinBandSpec,
  LineEffectDefinition,
  isEraUnlocked,
} from './buildingTypes.ts';
import type { BuildingInstance } from './buildingTypes.ts';
import type { ConstructionJob } from './jobs.ts';
import { isBuildingUnderConstruction } from './jobs.ts';
import { DWELLING_CREW_REQUIRED } from './constants.ts';

const PROVISIONS_RATES_BY_LEVEL: readonly number[] = Object.freeze([
  0.065, 0.07, 0.07, 0.075, 0.075, // Lv.1..5 (+35.5% cumulative)
  0.075, 0.075, 0.08, 0.08, 0.08, // Lv.6..10 (+74.5% cumulative)
  0.08, 0.08, 0.085, 0.085, 0.085, // Lv.11..15 (+116.0% cumulative)
  0.085, 0.085, 0.085, 0.085, 0.085, 0.085, 0.085, // Lv.16..22 (+175.5% cumulative)
  0.09, 0.09, 0.09, 0.09, 0.09, 0.09, 0.09, 0.09, // Lv.23..30 Medieval (+247.5% cumulative)
  0.095, 0.095, 0.095, 0.095, 0.095, 0.095, 0.095, 0.095, 0.095, // Lv.31..39 Renaissance (+333.0% cumulative)
  0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, // Lv.40..50 Industrial (+443.0% cumulative)
]);

const DWELLING_RATES_BY_LEVEL: readonly number[] = Object.freeze([
  2, 2, 2, 2, 2, // Lv.1..5 Stone
  2, 2, 2, 2, 2, // Lv.6..10 Bronze
  2, 2, 2, 2, 2, // Lv.11..15 Iron
  2, 2, 2, 1, 1, 1, 1, // Lv.16..22 Classical (10 new Classical slots)
  2, 2, 1, 1, 1, 1, 1, 1, // Lv.23..30 Medieval (10 new Medieval slots)
  2, 1, 1, 1, 1, 1, 1, 1, 1, // Lv.31..39 Renaissance (10 new Renaissance slots)
  2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, // Lv.40..50 Industrial (12 new Industrial slots)
]);

function makeSixBandRates(
  stoneRate: number,
  bronzeRate: number,
  ironRate: number,
  classicalRate: number = ironRate,
  medievalRate: number = classicalRate,
  renaissanceRate: number = medievalRate,
  industrialRate: number = renaissanceRate
): readonly number[] {
  return Object.freeze([
    stoneRate, stoneRate, stoneRate, stoneRate, stoneRate,
    bronzeRate, bronzeRate, bronzeRate, bronzeRate, bronzeRate,
    ironRate, ironRate, ironRate, ironRate, ironRate,
    classicalRate, classicalRate, classicalRate, classicalRate, classicalRate, classicalRate, classicalRate,
    medievalRate, medievalRate, medievalRate, medievalRate, medievalRate, medievalRate, medievalRate, medievalRate,
    renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate,
    industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate,
  ]);
}

function makeFiveBandFromBronzeRates(
  bronzeRate: number,
  ironRate: number,
  classicalRate: number = ironRate,
  medievalRate: number = classicalRate,
  renaissanceRate: number = medievalRate,
  industrialRate: number = renaissanceRate
): readonly number[] {
  return Object.freeze([
    bronzeRate, bronzeRate, bronzeRate, bronzeRate, bronzeRate,
    ironRate, ironRate, ironRate, ironRate, ironRate,
    classicalRate, classicalRate, classicalRate, classicalRate, classicalRate, classicalRate, classicalRate,
    medievalRate, medievalRate, medievalRate, medievalRate, medievalRate, medievalRate, medievalRate, medievalRate,
    renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate,
    industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate,
  ]);
}

function makeFourBandFromIronRates(
  ironRate: number,
  classicalRate: number = ironRate,
  medievalRate: number = classicalRate,
  renaissanceRate: number = medievalRate,
  industrialRate: number = renaissanceRate
): readonly number[] {
  return Object.freeze([
    ironRate, ironRate, ironRate, ironRate, ironRate,
    classicalRate, classicalRate, classicalRate, classicalRate, classicalRate, classicalRate, classicalRate,
    medievalRate, medievalRate, medievalRate, medievalRate, medievalRate, medievalRate, medievalRate, medievalRate,
    renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate,
    industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate,
  ]);
}

function makeClassicalToRenaissanceBandRates(
  classicalRate: number,
  medievalRate: number = classicalRate,
  renaissanceRate: number = medievalRate,
  industrialRate: number = renaissanceRate
): readonly number[] {
  return Object.freeze([
    classicalRate, classicalRate, classicalRate, classicalRate, classicalRate, classicalRate, classicalRate,
    medievalRate, medievalRate, medievalRate, medievalRate, medievalRate, medievalRate, medievalRate, medievalRate,
    renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate,
    industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate,
  ]);
}

function makeMedievalAndRenaissanceBandRates(
  medievalRate: number,
  renaissanceRate: number = medievalRate,
  industrialRate: number = renaissanceRate
): readonly number[] {
  return Object.freeze([
    medievalRate, medievalRate, medievalRate, medievalRate, medievalRate, medievalRate, medievalRate, medievalRate,
    renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate,
    industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate,
  ]);
}

function makeRenaissanceAndIndustrialBandRates(
  renaissanceRate: number,
  industrialRate: number = renaissanceRate
): readonly number[] {
  return Object.freeze([
    renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate, renaissanceRate,
    industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate, industrialRate,
  ]);
}

function makeSingleBandRates(rate: number, maxLevel: number): readonly number[] {
  return Object.freeze(Array.from({ length: maxLevel }, () => rate));
}

export interface EraBandInput {
  readonly bandId: SkinBandId;
  readonly visualSkinId?: string;
  readonly era: CivilizationEra;
  readonly minLevel: number;
  readonly maxLevel: number;
  readonly costMultiplier: number;
  readonly isHeavyBand?: boolean;
  readonly nameKey: string;
  readonly descKey: string;
  readonly spriteId: string;
}

export function buildEraBands(
  baseCost: number,
  lineEffects: readonly LineEffectDefinition[],
  inputs: readonly EraBandInput[]
): readonly SkinBandSpec[] {
  let runningBandBaseCost = baseCost;
  return Object.freeze(
    inputs.map((entry, idx) => {
      const levelCount = Math.max(1, entry.maxLevel - entry.minLevel + 1);
      const effectsByLane: Partial<Record<EffectLane, readonly number[]>> = {};
      for (const eff of lineEffects) {
        const sliced = eff.ratesByLevel.slice(entry.minLevel - 1, entry.maxLevel);
        if (sliced.length > 0) {
          effectsByLane[eff.lane] = Object.freeze(sliced);
        }
      }
      const spec: SkinBandSpec = Object.freeze({
        bandId: entry.bandId,
        ...(entry.visualSkinId !== undefined ? { visualSkinId: entry.visualSkinId } : {}),
        era: entry.era,
        minLevel: entry.minLevel,
        maxLevel: entry.maxLevel,
        levelCount,
        costMultiplier: entry.costMultiplier,
        bandBaseCost: runningBandBaseCost,
        isHeavyBand: entry.isHeavyBand ?? idx >= 2,
        effectsByLane: Object.freeze(effectsByLane),
        nameKey: entry.nameKey,
        descKey: entry.descKey,
        spriteId: entry.spriteId,
      });
      runningBandBaseCost = runningBandBaseCost * Math.pow(entry.costMultiplier, levelCount);
      return spec;
    })
  );
}

/**
 * Master catalog of the 10 Unified Building Lines (ERA-3a).
 */
export const UNIFIED_BUILDING_LINES: readonly BuildingDefinition[] = Object.freeze([
  // 1. line_provisions (STONE_AGE 2x2, lim 4 across Eras, maxLv 5/10/15/22/30/39, base 8, mult 1.24 -> 1.09 Classical -> 1.06 Medieval -> 1.045 Renaissance)
  {
    id: 'line_provisions',
    lineId: 'line_provisions',
    name: 'Granary Platform',
    description: 'Organized food stores amplifying Focus session Coin rewards from Lv.1 to Lv.39.',
    era: 'STONE_AGE',
    unlockEra: 'STONE_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 2, height: 2 },
    baseCost: 8,
    upgradeCostMultiplier: 1.24,
    maxLevel: 50,
    buildLimitByEra: Object.freeze({ STONE_AGE: 4, BRONZE_AGE: 4, IRON_AGE: 4, CLASSICAL: 4, MEDIEVAL: 4, RENAISSANCE: 4, INDUSTRIAL: 4 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15, CLASSICAL: 22, MEDIEVAL: 30, RENAISSANCE: 39, INDUSTRIAL: 50 }),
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
    skinBands: buildEraBands(
      8,
      [
        {
          lane: 'COIN_BONUS',
          isPrimary: true,
          ratesByLevel: PROVISIONS_RATES_BY_LEVEL,
          labelKey: 'buildings.effects.coinBonus',
        },
      ],
      [
        {
          bandId: 'STONE',
          era: 'STONE_AGE',
          minLevel: 1,
          maxLevel: 5,
          costMultiplier: 1.24,
          nameKey: 'buildings.line_provisions.bands.stone.name',
          descKey: 'buildings.line_provisions.bands.stone.desc',
          spriteId: 'line_provisions_stone',
        },
        {
          bandId: 'BRONZE',
          era: 'BRONZE_AGE',
          minLevel: 6,
          maxLevel: 10,
          costMultiplier: 1.24,
          nameKey: 'buildings.line_provisions.bands.bronze.name',
          descKey: 'buildings.line_provisions.bands.bronze.desc',
          spriteId: 'line_provisions_bronze',
        },
        {
          bandId: 'IRON',
          era: 'IRON_AGE',
          minLevel: 11,
          maxLevel: 15,
          costMultiplier: 1.24,
          nameKey: 'buildings.line_provisions.bands.iron.name',
          descKey: 'buildings.line_provisions.bands.iron.desc',
          spriteId: 'line_provisions_iron',
        },
        {
          bandId: 'CLASSICAL',
          era: 'CLASSICAL',
          minLevel: 16,
          maxLevel: 22,
          costMultiplier: 1.09,
          nameKey: 'buildings.line_provisions.bands.classical.name',
          descKey: 'buildings.line_provisions.bands.classical.desc',
          spriteId: 'line_provisions_classical',
        },
        {
          bandId: 'MEDIEVAL',
          era: 'MEDIEVAL',
          minLevel: 23,
          maxLevel: 30,
          costMultiplier: 1.06,
          nameKey: 'buildings.line_provisions.bands.medieval.name',
          descKey: 'buildings.line_provisions.bands.medieval.desc',
          spriteId: 'line_provisions_medieval',
        },
        {
          bandId: 'RENAISSANCE',
          era: 'RENAISSANCE',
          minLevel: 31,
          maxLevel: 39,
          costMultiplier: 1.045,
          nameKey: 'buildings.line_provisions.bands.renaissance.name',
          descKey: 'buildings.line_provisions.bands.renaissance.desc',
          spriteId: 'line_provisions_renaissance',
        },
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 40,
          maxLevel: 50,
          costMultiplier: 1.035,
          nameKey: 'buildings.line_provisions.bands.industrial.name',
          descKey: 'buildings.line_provisions.bands.industrial.desc',
          spriteId: 'line_provisions_industrial',
        },
      ]
    ),
    effects: Object.freeze([Object.freeze({ type: 'COIN_BONUS', rate: 0.065 })]),
    iconIdentifier: 'archive',
  },

  // 2. line_dwelling (STONE_AGE 3x3, lim 1, maxLv 5/10/15/22/30/39, base 12, mult 1.32 -> 1.07 Classical -> 1.05 Medieval -> 1.04 Renaissance)
  {
    id: 'line_dwelling',
    lineId: 'line_dwelling',
    name: 'Rock Shelter',
    description: 'Central settlement housing sheltering Stone, Bronze, Iron, Classical, Medieval, and Renaissance specialists across level tiers.',
    era: 'STONE_AGE',
    unlockEra: 'STONE_AGE',
    category: 'FOCUS_SUPPORT',
    footprint: { width: 3, height: 3 },
    baseCost: 12,
    upgradeCostMultiplier: 1.32,
    maxLevel: 50,
    buildLimitByEra: Object.freeze({ STONE_AGE: 1, BRONZE_AGE: 1, IRON_AGE: 1, CLASSICAL: 1, MEDIEVAL: 1, RENAISSANCE: 1, INDUSTRIAL: 1 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15, CLASSICAL: 22, MEDIEVAL: 30, RENAISSANCE: 39, INDUSTRIAL: 50 }),
    placeJob: Object.freeze({ crew: DWELLING_CREW_REQUIRED, durationSeconds: 3600 }),
    lightSource: Object.freeze({
      radiusTiles: 2.0,
      color: '#ffbe6b',
      intensity: 0.62,
      flicker: false,
      activeFromPhase: 'dusk',
      scaleWithLevel: true,
      requiresResidents: true,
      kind: 'window',
      anchorPx: Object.freeze({ x: 25, y: 53 }),
      bandAnchors: Object.freeze([
        Object.freeze({
          minLevel: 1,
          maxLevel: 5,
          anchors: Object.freeze([Object.freeze({ x: 25, y: 53, overflowTopPx: 16 })]),
        }),
        Object.freeze({
          minLevel: 6,
          maxLevel: 10,
          anchors: Object.freeze([Object.freeze({ x: 15, y: 54, overflowTopPx: 16 })]),
        }),
        Object.freeze({
          minLevel: 11,
          maxLevel: 15,
          radiusTiles: 6 / 16,
          anchors: Object.freeze([Object.freeze({ x: 14, y: 48, overflowTopPx: 8 })]),
        }),
        Object.freeze({
          minLevel: 16,
          maxLevel: 22,
          radiusTiles: 8 / 16,
          anchors: Object.freeze([Object.freeze({ x: 24, y: 58, overflowTopPx: 16 })]),
        }),
        Object.freeze({
          minLevel: 23,
          maxLevel: 30,
          radiusTiles: 0.5,
          anchors: Object.freeze([Object.freeze({ x: 20, y: 49, overflowTopPx: 16 })]),
        }),
        Object.freeze({
          minLevel: 31,
          maxLevel: 39,
          radiusTiles: 0.5,
          anchors: Object.freeze([Object.freeze({ x: 31, y: 47, overflowTopPx: 16 })]),
        }),
      ]),
    }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 1,
      minTotalFocusMinutes: 50,
      minEra: 'STONE_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'VILLAGER_CAPACITY',
        isPrimary: true,
        ratesByLevel: DWELLING_RATES_BY_LEVEL,
        labelKey: 'buildings.effects.villagerCapacity',
      }),
    ]),
    skinBands: buildEraBands(
      12,
      [
        {
          lane: 'VILLAGER_CAPACITY',
          isPrimary: true,
          ratesByLevel: DWELLING_RATES_BY_LEVEL,
          labelKey: 'buildings.effects.villagerCapacity',
        },
      ],
      [
        {
          bandId: 'STONE',
          era: 'STONE_AGE',
          minLevel: 1,
          maxLevel: 5,
          costMultiplier: 1.32,
          nameKey: 'buildings.line_dwelling.bands.stone.name',
          descKey: 'buildings.line_dwelling.bands.stone.desc',
          spriteId: 'line_dwelling_stone',
        },
        {
          bandId: 'BRONZE',
          era: 'BRONZE_AGE',
          minLevel: 6,
          maxLevel: 10,
          costMultiplier: 1.32,
          nameKey: 'buildings.line_dwelling.bands.bronze.name',
          descKey: 'buildings.line_dwelling.bands.bronze.desc',
          spriteId: 'line_dwelling_bronze',
        },
        {
          bandId: 'IRON',
          era: 'IRON_AGE',
          minLevel: 11,
          maxLevel: 15,
          costMultiplier: 1.32,
          nameKey: 'buildings.line_dwelling.bands.iron.name',
          descKey: 'buildings.line_dwelling.bands.iron.desc',
          spriteId: 'line_dwelling_iron',
        },
        {
          bandId: 'CLASSICAL',
          era: 'CLASSICAL',
          minLevel: 16,
          maxLevel: 22,
          costMultiplier: 1.07,
          nameKey: 'buildings.line_dwelling.bands.classical.name',
          descKey: 'buildings.line_dwelling.bands.classical.desc',
          spriteId: 'line_dwelling_classical',
        },
        {
          bandId: 'MEDIEVAL',
          era: 'MEDIEVAL',
          minLevel: 23,
          maxLevel: 30,
          costMultiplier: 1.05,
          nameKey: 'buildings.line_dwelling.bands.medieval.name',
          descKey: 'buildings.line_dwelling.bands.medieval.desc',
          spriteId: 'line_dwelling_medieval',
        },
        {
          bandId: 'RENAISSANCE',
          era: 'RENAISSANCE',
          minLevel: 31,
          maxLevel: 39,
          costMultiplier: 1.04,
          nameKey: 'buildings.line_dwelling.bands.renaissance.name',
          descKey: 'buildings.line_dwelling.bands.renaissance.desc',
          spriteId: 'line_dwelling_renaissance',
        },
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 40,
          maxLevel: 50,
          costMultiplier: 1.03,
          nameKey: 'buildings.line_dwelling.bands.industrial.name',
          descKey: 'buildings.line_dwelling.bands.industrial.desc',
          spriteId: 'line_dwelling_industrial',
        },
      ]
    ),
    functionalUnlocks: Object.freeze([]),
    effects: Object.freeze([]),
    iconIdentifier: 'book-open',
  },

  // 3. line_wisdom (STONE_AGE 2x2, lim 2, maxLv 5/10/15/22/30/39, base 22, mult 1.24 -> 1.09 Classical -> 1.06 Medieval -> 1.045 Renaissance)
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
    maxLevel: 50,
    buildLimitByEra: Object.freeze({ STONE_AGE: 2, BRONZE_AGE: 2, IRON_AGE: 2, CLASSICAL: 2, MEDIEVAL: 2, RENAISSANCE: 2, INDUSTRIAL: 2 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15, CLASSICAL: 22, MEDIEVAL: 30, RENAISSANCE: 39, INDUSTRIAL: 50 }),
    placeJob: Object.freeze({ crew: 2, durationSeconds: 7200 }),
    lightSource: Object.freeze({
      radiusTiles: 1.8,
      color: '#ffbe6b',
      intensity: 0.6,
      flicker: false,
      activeFromPhase: 'evening',
      scaleWithLevel: true,
      kind: 'lamp',
      excludedLevelRanges: Object.freeze([
        Object.freeze({ minLevel: 16, maxLevel: 22 }),
        Object.freeze({ minLevel: 23, maxLevel: 30 }),
        Object.freeze({ minLevel: 31, maxLevel: 39 }),
      ]),
      anchorPx: Object.freeze({ x: 17, y: 41 }),
      bandAnchors: Object.freeze([
        Object.freeze({
          minLevel: 1,
          maxLevel: 5,
          anchors: Object.freeze([Object.freeze({ x: 17, y: 41, overflowTopPx: 24 })]),
        }),
        Object.freeze({
          minLevel: 6,
          maxLevel: 10,
          anchors: Object.freeze([Object.freeze({ x: 15, y: 40, overflowTopPx: 16 })]),
        }),
        Object.freeze({
          minLevel: 11,
          maxLevel: 15,
          radiusTiles: 6 / 16,
          anchors: Object.freeze([Object.freeze({ x: 15, y: 40, overflowTopPx: 16 })]),
        }),
      ]),
    }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 2,
      minTotalFocusMinutes: 100,
      minEra: 'STONE_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'UPGRADE_COST_DISCOUNT',
        isPrimary: true,
        ratesByLevel: makeSixBandRates(0.007, 0.008, 0.009, 0.009, 0.009, 0.009),
        labelKey: 'buildings.effects.upgradeCostDiscount',
      }),
      Object.freeze({
        lane: 'UPGRADE_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: makeSixBandRates(0.0025, 0.003, 0.0035, 0.0035, 0.0035, 0.0035),
        labelKey: 'buildings.effects.upgradeTimeReduction',
      }),
    ]),
    skinBands: buildEraBands(
      22,
      [
        {
          lane: 'UPGRADE_COST_DISCOUNT',
          isPrimary: true,
          ratesByLevel: makeSixBandRates(0.007, 0.008, 0.009, 0.009, 0.009, 0.009),
          labelKey: 'buildings.effects.upgradeCostDiscount',
        },
        {
          lane: 'UPGRADE_TIME_REDUCTION',
          isPrimary: false,
          ratesByLevel: makeSixBandRates(0.0025, 0.003, 0.0035, 0.0035, 0.0035, 0.0035),
          labelKey: 'buildings.effects.upgradeTimeReduction',
        },
      ],
      [
        {
          bandId: 'STONE',
          era: 'STONE_AGE',
          minLevel: 1,
          maxLevel: 5,
          costMultiplier: 1.24,
          nameKey: 'buildings.line_wisdom.bands.stone.name',
          descKey: 'buildings.line_wisdom.bands.stone.desc',
          spriteId: 'line_wisdom_stone',
        },
        {
          bandId: 'BRONZE',
          era: 'BRONZE_AGE',
          minLevel: 6,
          maxLevel: 10,
          costMultiplier: 1.24,
          nameKey: 'buildings.line_wisdom.bands.bronze.name',
          descKey: 'buildings.line_wisdom.bands.bronze.desc',
          spriteId: 'line_wisdom_bronze',
        },
        {
          bandId: 'IRON',
          era: 'IRON_AGE',
          minLevel: 11,
          maxLevel: 15,
          costMultiplier: 1.24,
          nameKey: 'buildings.line_wisdom.bands.iron.name',
          descKey: 'buildings.line_wisdom.bands.iron.desc',
          spriteId: 'line_wisdom_iron',
        },
        {
          bandId: 'CLASSICAL',
          era: 'CLASSICAL',
          minLevel: 16,
          maxLevel: 22,
          costMultiplier: 1.09,
          nameKey: 'buildings.line_wisdom.bands.classical.name',
          descKey: 'buildings.line_wisdom.bands.classical.desc',
          spriteId: 'line_wisdom_classical',
        },
        {
          bandId: 'MEDIEVAL',
          era: 'MEDIEVAL',
          minLevel: 23,
          maxLevel: 30,
          costMultiplier: 1.06,
          nameKey: 'buildings.line_wisdom.bands.medieval.name',
          descKey: 'buildings.line_wisdom.bands.medieval.desc',
          spriteId: 'line_wisdom_medieval',
        },
        {
          bandId: 'RENAISSANCE',
          era: 'RENAISSANCE',
          minLevel: 31,
          maxLevel: 39,
          costMultiplier: 1.045,
          nameKey: 'buildings.line_wisdom.bands.renaissance.name',
          descKey: 'buildings.line_wisdom.bands.renaissance.desc',
          spriteId: 'line_wisdom_renaissance',
        },
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 40,
          maxLevel: 50,
          costMultiplier: 1.035,
          nameKey: 'buildings.line_wisdom.bands.industrial.name',
          descKey: 'buildings.line_wisdom.bands.industrial.desc',
          spriteId: 'line_wisdom_industrial',
        },
      ]
    ),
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

  // 4. line_hearth (STONE_AGE 1x1, lim 3, maxLv 5/10/15/22/30/39, base 6, mult 1.20 -> 1.04 Classical -> 1.035 Medieval -> 1.03 Renaissance)
  {
    id: 'line_hearth',
    lineId: 'line_hearth',
    name: 'Campfire',
    description: 'Communal hearth reducing new building placement Coin costs and build durations.',
    era: 'STONE_AGE',
    unlockEra: 'STONE_AGE',
    category: 'DECORATIVE',
    footprint: { width: 1, height: 1 },
    baseCost: 6,
    upgradeCostMultiplier: 1.2,
    maxLevel: 50,
    buildLimitByEra: Object.freeze({ STONE_AGE: 3, BRONZE_AGE: 3, IRON_AGE: 3, CLASSICAL: 3, MEDIEVAL: 3, RENAISSANCE: 3, INDUSTRIAL: 3 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15, CLASSICAL: 22, MEDIEVAL: 30, RENAISSANCE: 39, INDUSTRIAL: 50 }),
    placeJob: Object.freeze({ crew: 0, durationSeconds: 0 }),
    lightSource: Object.freeze({
      radiusTiles: 2.8,
      color: '#ff9238',
      intensity: 0.92,
      flicker: true,
      activeFromPhase: 'dusk',
      scaleWithLevel: true,
      kind: 'hearth',
      anchorPx: Object.freeze({ x: 8, y: 8 }),
      bandAnchors: Object.freeze([
        Object.freeze({
          minLevel: 1,
          maxLevel: 5,
          anchors: Object.freeze([Object.freeze({ x: 8, y: 8, overflowTopPx: 0 })]),
        }),
        Object.freeze({
          minLevel: 6,
          maxLevel: 10,
          anchors: Object.freeze([Object.freeze({ x: 8, y: 20, overflowTopPx: 8 })]),
        }),
        Object.freeze({
          minLevel: 11,
          maxLevel: 15,
          radiusTiles: 12 / 16,
          anchors: Object.freeze([Object.freeze({ x: 8, y: 19, overflowTopPx: 8 })]),
        }),
        Object.freeze({
          minLevel: 16,
          maxLevel: 22,
          radiusTiles: 12 / 16,
          anchors: Object.freeze([Object.freeze({ x: 8, y: 8, overflowTopPx: 8 })]),
        }),
        Object.freeze({
          minLevel: 23,
          maxLevel: 30,
          radiusTiles: 0.75,
          anchors: Object.freeze([Object.freeze({ x: 8, y: 5, overflowTopPx: 8 })]),
        }),
        Object.freeze({
          minLevel: 31,
          maxLevel: 39,
          radiusTiles: 0.75,
          anchors: Object.freeze([Object.freeze({ x: 8, y: 7, overflowTopPx: 16 })]),
        }),
      ]),
    }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 1,
      minTotalFocusMinutes: 0,
      minEra: 'STONE_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'BUILD_COST_DISCOUNT',
        isPrimary: true,
        ratesByLevel: makeSixBandRates(0.004, 0.0045, 0.005, 0.005, 0.005, 0.005),
        labelKey: 'buildings.effects.buildCostDiscount',
      }),
      Object.freeze({
        lane: 'BUILD_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: makeSixBandRates(0.0015, 0.0018, 0.0021, 0.0021, 0.0021, 0.0021),
        labelKey: 'buildings.effects.buildTimeReduction',
      }),
    ]),
    skinBands: buildEraBands(
      6,
      [
        {
          lane: 'BUILD_COST_DISCOUNT',
          isPrimary: true,
          ratesByLevel: makeSixBandRates(0.004, 0.0045, 0.005, 0.005, 0.005, 0.005),
          labelKey: 'buildings.effects.buildCostDiscount',
        },
        {
          lane: 'BUILD_TIME_REDUCTION',
          isPrimary: false,
          ratesByLevel: makeSixBandRates(0.0015, 0.0018, 0.0021, 0.0021, 0.0021, 0.0021),
          labelKey: 'buildings.effects.buildTimeReduction',
        },
      ],
      [
        {
          bandId: 'STONE',
          era: 'STONE_AGE',
          minLevel: 1,
          maxLevel: 5,
          costMultiplier: 1.2,
          nameKey: 'buildings.line_hearth.bands.stone.name',
          descKey: 'buildings.line_hearth.bands.stone.desc',
          spriteId: 'line_hearth_stone',
        },
        {
          bandId: 'BRONZE',
          era: 'BRONZE_AGE',
          minLevel: 6,
          maxLevel: 10,
          costMultiplier: 1.2,
          nameKey: 'buildings.line_hearth.bands.bronze.name',
          descKey: 'buildings.line_hearth.bands.bronze.desc',
          spriteId: 'line_hearth_bronze',
        },
        {
          bandId: 'IRON',
          era: 'IRON_AGE',
          minLevel: 11,
          maxLevel: 15,
          costMultiplier: 1.2,
          nameKey: 'buildings.line_hearth.bands.iron.name',
          descKey: 'buildings.line_hearth.bands.iron.desc',
          spriteId: 'line_hearth_iron',
        },
        {
          bandId: 'CLASSICAL',
          era: 'CLASSICAL',
          minLevel: 16,
          maxLevel: 22,
          costMultiplier: 1.04,
          nameKey: 'buildings.line_hearth.bands.classical.name',
          descKey: 'buildings.line_hearth.bands.classical.desc',
          spriteId: 'line_hearth_classical',
        },
        {
          bandId: 'MEDIEVAL',
          era: 'MEDIEVAL',
          minLevel: 23,
          maxLevel: 30,
          costMultiplier: 1.035,
          nameKey: 'buildings.line_hearth.bands.medieval.name',
          descKey: 'buildings.line_hearth.bands.medieval.desc',
          spriteId: 'line_hearth_medieval',
        },
        {
          bandId: 'RENAISSANCE',
          era: 'RENAISSANCE',
          minLevel: 31,
          maxLevel: 39,
          costMultiplier: 1.03,
          nameKey: 'buildings.line_hearth.bands.renaissance.name',
          descKey: 'buildings.line_hearth.bands.renaissance.desc',
          spriteId: 'line_hearth_renaissance',
        },
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 40,
          maxLevel: 50,
          costMultiplier: 1.025,
          nameKey: 'buildings.line_hearth.bands.industrial.name',
          descKey: 'buildings.line_hearth.bands.industrial.desc',
          spriteId: 'line_hearth_industrial',
        },
      ]
    ),
    effects: Object.freeze([]),
    iconIdentifier: 'flame',
  },

  // 5. line_monument (STONE_AGE 1x1, lim 3, maxLv 5/10/15/22/30/39, base 10, mult 1.18 -> 1.08 Classical -> 1.06 Medieval -> 1.045 Renaissance)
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
    maxLevel: 50,
    buildLimitByEra: Object.freeze({ STONE_AGE: 3, BRONZE_AGE: 3, IRON_AGE: 3, CLASSICAL: 3, MEDIEVAL: 3, RENAISSANCE: 3, INDUSTRIAL: 3 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15, CLASSICAL: 22, MEDIEVAL: 30, RENAISSANCE: 39, INDUSTRIAL: 50 }),
    placeJob: Object.freeze({ crew: 1, durationSeconds: 900 }),
    lightSource: Object.freeze({
      radiusTiles: 1.5,
      color: '#ffb35c',
      intensity: 0.55,
      flicker: true,
      activeFromPhase: 'evening',
      scaleWithLevel: true,
      kind: 'torch',
      minLevel: 11,
      excludedLevelRanges: Object.freeze([
        Object.freeze({ minLevel: 11, maxLevel: 15 }),
        Object.freeze({ minLevel: 16, maxLevel: 22 }),
        Object.freeze({ minLevel: 23, maxLevel: 30 }),
        Object.freeze({ minLevel: 31, maxLevel: 39 }),
      ]),
    }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 1,
      minTotalFocusMinutes: 25,
      minEra: 'STONE_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'BUILD_TIME_REDUCTION',
        isPrimary: true,
        ratesByLevel: makeSixBandRates(0.0045, 0.005, 0.0055, 0.0055, 0.0055, 0.0055),
        labelKey: 'buildings.effects.buildTimeReduction',
      }),
      Object.freeze({
        lane: 'EXPAND_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: makeSixBandRates(0.003, 0.0035, 0.004, 0.004, 0.004, 0.004),
        labelKey: 'buildings.effects.expandTimeReduction',
      }),
    ]),
    skinBands: buildEraBands(
      10,
      [
        {
          lane: 'BUILD_TIME_REDUCTION',
          isPrimary: true,
          ratesByLevel: makeSixBandRates(0.0045, 0.005, 0.0055, 0.0055, 0.0055, 0.0055),
          labelKey: 'buildings.effects.buildTimeReduction',
        },
        {
          lane: 'EXPAND_TIME_REDUCTION',
          isPrimary: false,
          ratesByLevel: makeSixBandRates(0.003, 0.0035, 0.004, 0.004, 0.004, 0.004),
          labelKey: 'buildings.effects.expandTimeReduction',
        },
      ],
      [
        {
          bandId: 'STONE',
          era: 'STONE_AGE',
          minLevel: 1,
          maxLevel: 5,
          costMultiplier: 1.18,
          nameKey: 'buildings.line_monument.bands.stone.name',
          descKey: 'buildings.line_monument.bands.stone.desc',
          spriteId: 'line_monument_stone',
        },
        {
          bandId: 'BRONZE',
          era: 'BRONZE_AGE',
          minLevel: 6,
          maxLevel: 10,
          costMultiplier: 1.18,
          nameKey: 'buildings.line_monument.bands.bronze.name',
          descKey: 'buildings.line_monument.bands.bronze.desc',
          spriteId: 'line_monument_bronze',
        },
        {
          bandId: 'IRON',
          era: 'IRON_AGE',
          minLevel: 11,
          maxLevel: 15,
          costMultiplier: 1.18,
          nameKey: 'buildings.line_monument.bands.iron.name',
          descKey: 'buildings.line_monument.bands.iron.desc',
          spriteId: 'line_monument_iron',
        },
        {
          bandId: 'CLASSICAL',
          era: 'CLASSICAL',
          minLevel: 16,
          maxLevel: 22,
          costMultiplier: 1.08,
          nameKey: 'buildings.line_monument.bands.classical.name',
          descKey: 'buildings.line_monument.bands.classical.desc',
          spriteId: 'line_monument_classical',
        },
        {
          bandId: 'MEDIEVAL',
          era: 'MEDIEVAL',
          minLevel: 23,
          maxLevel: 30,
          costMultiplier: 1.06,
          nameKey: 'buildings.line_monument.bands.medieval.name',
          descKey: 'buildings.line_monument.bands.medieval.desc',
          spriteId: 'line_monument_medieval',
        },
        {
          bandId: 'RENAISSANCE',
          era: 'RENAISSANCE',
          minLevel: 31,
          maxLevel: 39,
          costMultiplier: 1.045,
          nameKey: 'buildings.line_monument.bands.renaissance.name',
          descKey: 'buildings.line_monument.bands.renaissance.desc',
          spriteId: 'line_monument_renaissance',
        },
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 40,
          maxLevel: 50,
          costMultiplier: 1.035,
          nameKey: 'buildings.line_monument.bands.industrial.name',
          descKey: 'buildings.line_monument.bands.industrial.desc',
          spriteId: 'line_monument_industrial',
        },
      ]
    ),
    effects: Object.freeze([]),
    iconIdentifier: 'sparkles',
  },

  // 6. line_survey (BRONZE_AGE 2x3, lim 0/2/2/2/2/2, maxLv 0/5/10/17/25/34, base 25, mult 1.12 -> 1.08 Classical -> 1.06 Medieval -> 1.045 Renaissance)
  {
    id: 'line_survey',
    lineId: 'line_survey',
    name: 'Land Archive',
    description: 'Clay-tablet contract archive discounting villager recruitment, land expansion costs, and clearing duration.',
    era: 'BRONZE_AGE',
    unlockEra: 'BRONZE_AGE',
    category: 'FOCUS_SUPPORT',
    footprint: { width: 2, height: 3 },
    baseCost: 25,
    upgradeCostMultiplier: 1.12,
    maxLevel: 45,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 2, IRON_AGE: 2, CLASSICAL: 2, MEDIEVAL: 2, RENAISSANCE: 2, INDUSTRIAL: 2 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 5, IRON_AGE: 10, CLASSICAL: 17, MEDIEVAL: 25, RENAISSANCE: 34, INDUSTRIAL: 45 }),
    placeJob: Object.freeze({ crew: 2, durationSeconds: 5400 }),
    lightSource: Object.freeze({
      radiusTiles: 20 / 16,
      color: '#ffbe6b',
      intensity: 0.78,
      flicker: true,
      activeFromPhase: 'dusk',
      scaleWithLevel: false,
      kind: 'torch',
      minLevel: 11,
      maxLevel: 34,
      bandAnchors: Object.freeze([
        Object.freeze({
          minLevel: 11,
          maxLevel: 17,
          radiusTiles: 20 / 16,
          anchors: Object.freeze([Object.freeze({ x: 15, y: 7, overflowTopPx: 24 })]),
        }),
        Object.freeze({
          minLevel: 18,
          maxLevel: 25,
          radiusTiles: 1.375,
          anchors: Object.freeze([Object.freeze({ x: 16, y: 8, overflowTopPx: 24 })]),
        }),
        Object.freeze({
          minLevel: 26,
          maxLevel: 34,
          radiusTiles: 1.375,
          anchors: Object.freeze([Object.freeze({ x: 17, y: 17, overflowTopPx: 32 })]),
        }),
      ]),
    }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 6,
      minTotalFocusMinutes: 420,
      minEra: 'BRONZE_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'RECRUIT_COST_DISCOUNT',
        isPrimary: true,
        ratesByLevel: makeFiveBandFromBronzeRates(0.008, 0.01, 0.01, 0.01, 0.01),
        labelKey: 'buildings.effects.recruitCostDiscount',
      }),
      Object.freeze({
        lane: 'LAND_COST_DISCOUNT',
        isPrimary: false,
        ratesByLevel: makeFiveBandFromBronzeRates(0.008, 0.009, 0.009, 0.009, 0.009),
        labelKey: 'buildings.effects.landCostDiscount',
      }),
      Object.freeze({
        lane: 'EXPAND_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: makeFiveBandFromBronzeRates(0.005, 0.006, 0.006, 0.006, 0.006),
        labelKey: 'buildings.effects.expandTimeReduction',
      }),
    ]),
    skinBands: buildEraBands(
      25,
      [
        {
          lane: 'RECRUIT_COST_DISCOUNT',
          isPrimary: true,
          ratesByLevel: makeFiveBandFromBronzeRates(0.008, 0.01, 0.01, 0.01, 0.01),
          labelKey: 'buildings.effects.recruitCostDiscount',
        },
        {
          lane: 'LAND_COST_DISCOUNT',
          isPrimary: false,
          ratesByLevel: makeFiveBandFromBronzeRates(0.008, 0.009, 0.009, 0.009, 0.009),
          labelKey: 'buildings.effects.landCostDiscount',
        },
        {
          lane: 'EXPAND_TIME_REDUCTION',
          isPrimary: false,
          ratesByLevel: makeFiveBandFromBronzeRates(0.005, 0.006, 0.006, 0.006, 0.006),
          labelKey: 'buildings.effects.expandTimeReduction',
        },
      ],
      [
        {
          bandId: 'BRONZE',
          era: 'BRONZE_AGE',
          minLevel: 1,
          maxLevel: 5,
          costMultiplier: 1.12,
          nameKey: 'buildings.line_survey.bands.bronze.name',
          descKey: 'buildings.line_survey.bands.bronze.desc',
          spriteId: 'line_survey_bronze',
        },
        {
          bandId: 'IRON',
          era: 'IRON_AGE',
          minLevel: 6,
          maxLevel: 10,
          costMultiplier: 1.12,
          nameKey: 'buildings.line_survey.bands.iron.name',
          descKey: 'buildings.line_survey.bands.iron.desc',
          spriteId: 'line_survey_iron',
        },
        {
          bandId: 'CLASSICAL',
          era: 'CLASSICAL',
          minLevel: 11,
          maxLevel: 17,
          costMultiplier: 1.08,
          nameKey: 'buildings.line_survey.bands.classical.name',
          descKey: 'buildings.line_survey.bands.classical.desc',
          spriteId: 'line_survey_classical',
        },
        {
          bandId: 'MEDIEVAL',
          era: 'MEDIEVAL',
          minLevel: 18,
          maxLevel: 25,
          costMultiplier: 1.06,
          nameKey: 'buildings.line_survey.bands.medieval.name',
          descKey: 'buildings.line_survey.bands.medieval.desc',
          spriteId: 'line_survey_medieval',
        },
        {
          bandId: 'RENAISSANCE',
          era: 'RENAISSANCE',
          minLevel: 26,
          maxLevel: 34,
          costMultiplier: 1.045,
          nameKey: 'buildings.line_survey.bands.renaissance.name',
          descKey: 'buildings.line_survey.bands.renaissance.desc',
          spriteId: 'line_survey_renaissance',
        },
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 35,
          maxLevel: 45,
          costMultiplier: 1.035,
          nameKey: 'buildings.line_survey.bands.industrial.name',
          descKey: 'buildings.line_survey.bands.industrial.desc',
          spriteId: 'line_survey_industrial',
        },
      ]
    ),
    effects: Object.freeze([]),
    iconIdentifier: 'scroll',
  },

  // 7. line_workshop (BRONZE_AGE 3x2, lim 0/2/2/2/2/2, maxLv 0/5/10/17/25/34, base 55, mult 1.22 -> 1.09 Classical -> 1.06 Medieval -> 1.045 Renaissance)
  {
    id: 'line_workshop',
    lineId: 'line_workshop',
    name: 'Bronze Foundry Yard',
    description: 'Bronze-casting and pottery workshop accelerating upgrade times while assisting upgrade costs and new build durations.',
    era: 'BRONZE_AGE',
    unlockEra: 'BRONZE_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 3, height: 2 },
    baseCost: 55,
    upgradeCostMultiplier: 1.22,
    maxLevel: 45,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 2, IRON_AGE: 2, CLASSICAL: 2, MEDIEVAL: 2, RENAISSANCE: 2, INDUSTRIAL: 2 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 5, IRON_AGE: 10, CLASSICAL: 17, MEDIEVAL: 25, RENAISSANCE: 34, INDUSTRIAL: 45 }),
    placeJob: Object.freeze({ crew: 3, durationSeconds: 9000 }),
    lightSource: Object.freeze({
      radiusTiles: 2.3,
      color: '#ff7438',
      intensity: 0.78,
      flicker: true,
      activeFromPhase: 'dusk',
      scaleWithLevel: true,
      kind: 'forge',
      bandAnchors: Object.freeze([
        Object.freeze({
          minLevel: 1,
          maxLevel: 5,
          anchors: Object.freeze([Object.freeze({ x: 35, y: 42, overflowTopPx: 16 })]),
        }),
        Object.freeze({
          minLevel: 6,
          maxLevel: 10,
          radiusTiles: 14 / 16,
          anchors: Object.freeze([Object.freeze({ x: 36, y: 40, overflowTopPx: 16 })]),
        }),
        Object.freeze({
          minLevel: 11,
          maxLevel: 17,
          radiusTiles: 14 / 16,
          anchors: Object.freeze([Object.freeze({ x: 37, y: 33, overflowTopPx: 8 })]),
        }),
        Object.freeze({
          minLevel: 18,
          maxLevel: 25,
          radiusTiles: 0.875,
          anchors: Object.freeze([Object.freeze({ x: 15, y: 31, overflowTopPx: 8 })]),
        }),
        Object.freeze({
          minLevel: 26,
          maxLevel: 34,
          radiusTiles: 0.875,
          anchors: Object.freeze([Object.freeze({ x: 14, y: 39, overflowTopPx: 16 })]),
        }),
      ]),
    }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 8,
      minTotalFocusMinutes: 480,
      minEra: 'BRONZE_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'UPGRADE_TIME_REDUCTION',
        isPrimary: true,
        ratesByLevel: makeFiveBandFromBronzeRates(0.01, 0.012, 0.012, 0.012, 0.012),
        labelKey: 'buildings.effects.upgradeTimeReduction',
      }),
      Object.freeze({
        lane: 'UPGRADE_COST_DISCOUNT',
        isPrimary: false,
        ratesByLevel: makeFiveBandFromBronzeRates(0.0025, 0.003, 0.003, 0.003, 0.003),
        labelKey: 'buildings.effects.upgradeCostDiscount',
      }),
      Object.freeze({
        lane: 'BUILD_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: makeFiveBandFromBronzeRates(0.0025, 0.003, 0.003, 0.003, 0.003),
        labelKey: 'buildings.effects.buildTimeReduction',
      }),
    ]),
    skinBands: buildEraBands(
      55,
      [
        {
          lane: 'UPGRADE_TIME_REDUCTION',
          isPrimary: true,
          ratesByLevel: makeFiveBandFromBronzeRates(0.01, 0.012, 0.012, 0.012, 0.012),
          labelKey: 'buildings.effects.upgradeTimeReduction',
        },
        {
          lane: 'UPGRADE_COST_DISCOUNT',
          isPrimary: false,
          ratesByLevel: makeFiveBandFromBronzeRates(0.0025, 0.003, 0.003, 0.003, 0.003),
          labelKey: 'buildings.effects.upgradeCostDiscount',
        },
        {
          lane: 'BUILD_TIME_REDUCTION',
          isPrimary: false,
          ratesByLevel: makeFiveBandFromBronzeRates(0.0025, 0.003, 0.003, 0.003, 0.003),
          labelKey: 'buildings.effects.buildTimeReduction',
        },
      ],
      [
        {
          bandId: 'BRONZE',
          era: 'BRONZE_AGE',
          minLevel: 1,
          maxLevel: 5,
          costMultiplier: 1.22,
          nameKey: 'buildings.line_workshop.bands.bronze.name',
          descKey: 'buildings.line_workshop.bands.bronze.desc',
          spriteId: 'line_workshop_bronze',
        },
        {
          bandId: 'IRON',
          era: 'IRON_AGE',
          minLevel: 6,
          maxLevel: 10,
          costMultiplier: 1.22,
          nameKey: 'buildings.line_workshop.bands.iron.name',
          descKey: 'buildings.line_workshop.bands.iron.desc',
          spriteId: 'line_workshop_iron',
        },
        {
          bandId: 'CLASSICAL',
          era: 'CLASSICAL',
          minLevel: 11,
          maxLevel: 17,
          costMultiplier: 1.09,
          nameKey: 'buildings.line_workshop.bands.classical.name',
          descKey: 'buildings.line_workshop.bands.classical.desc',
          spriteId: 'line_workshop_classical',
        },
        {
          bandId: 'MEDIEVAL',
          era: 'MEDIEVAL',
          minLevel: 18,
          maxLevel: 25,
          costMultiplier: 1.06,
          nameKey: 'buildings.line_workshop.bands.medieval.name',
          descKey: 'buildings.line_workshop.bands.medieval.desc',
          spriteId: 'line_workshop_medieval',
        },
        {
          bandId: 'RENAISSANCE',
          era: 'RENAISSANCE',
          minLevel: 26,
          maxLevel: 34,
          costMultiplier: 1.045,
          nameKey: 'buildings.line_workshop.bands.renaissance.name',
          descKey: 'buildings.line_workshop.bands.renaissance.desc',
          spriteId: 'line_workshop_renaissance',
        },
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 35,
          maxLevel: 45,
          costMultiplier: 1.035,
          nameKey: 'buildings.line_workshop.bands.industrial.name',
          descKey: 'buildings.line_workshop.bands.industrial.desc',
          spriteId: 'line_workshop_industrial',
        },
      ]
    ),
    effects: Object.freeze([]),
    iconIdentifier: 'hammer',
  },

  // 8. line_council (BRONZE_AGE 4x3, lim 0/1/1/1/1/1, maxLv 0/1/2/3/4/5, base 180, mult 1.24 -> 1.15 Classical -> 1.12 Medieval -> 1.10 Renaissance)
  {
    id: 'line_council',
    lineId: 'line_council',
    name: 'Citadel Council Hall',
    description: 'Civic assembly unlocking concurrent active construction slots (+1 per level) and job acceleration from Classical Lv.3 onward.',
    era: 'BRONZE_AGE',
    unlockEra: 'BRONZE_AGE',
    category: 'FOCUS_SUPPORT',
    footprint: { width: 4, height: 3 },
    baseCost: 180,
    upgradeCostMultiplier: 1.24,
    maxLevel: 6,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 1, IRON_AGE: 1, CLASSICAL: 1, MEDIEVAL: 1, RENAISSANCE: 1, INDUSTRIAL: 1 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 1, IRON_AGE: 2, CLASSICAL: 3, MEDIEVAL: 4, RENAISSANCE: 5, INDUSTRIAL: 6 }),
    placeJob: Object.freeze({ crew: 4, durationSeconds: 14400 }),
    lightSource: Object.freeze({
      radiusTiles: 2.2,
      color: '#ff9238',
      intensity: 0.72,
      flicker: true,
      activeFromPhase: 'dusk',
      scaleWithLevel: false,
      kind: 'torch',
      minLevel: 1,
      maxLevel: 5,
      bandAnchors: Object.freeze([
        Object.freeze({
          minLevel: 1,
          maxLevel: 1,
          anchors: Object.freeze([
            Object.freeze({ x: 22, y: 29, overflowTopPx: 24 }),
            Object.freeze({ x: 41, y: 29, overflowTopPx: 24 }),
          ]),
        }),
        Object.freeze({
          minLevel: 2,
          maxLevel: 2,
          radiusTiles: 12 / 16,
          anchors: Object.freeze([
            Object.freeze({ x: 32, y: 52, overflowTopPx: 24 }),
          ]),
        }),
        Object.freeze({
          minLevel: 3,
          maxLevel: 3,
          radiusTiles: 8 / 16,
          anchors: Object.freeze([
            Object.freeze({ x: 17, y: 63, overflowTopPx: 24 }),
            Object.freeze({ x: 48, y: 63, overflowTopPx: 24 }),
          ]),
        }),
        Object.freeze({
          minLevel: 4,
          maxLevel: 4,
          radiusTiles: 0.5,
          anchors: Object.freeze([
            Object.freeze({ x: 22, y: 56, overflowTopPx: 24 }),
            Object.freeze({ x: 43, y: 56, overflowTopPx: 24 }),
          ]),
        }),
        Object.freeze({
          minLevel: 5,
          maxLevel: 5,
          radiusTiles: 0.5,
          anchors: Object.freeze([
            Object.freeze({ x: 22, y: 58, overflowTopPx: 32 }),
            Object.freeze({ x: 43, y: 58, overflowTopPx: 32 }),
          ]),
        }),
      ]),
    }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 9,
      minTotalFocusMinutes: 600,
      minEra: 'BRONZE_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'ACTIVE_JOB_SLOTS',
        isPrimary: true,
        ratesByLevel: Object.freeze([1, 1, 1, 1, 1, 1]),
        labelKey: 'buildings.effects.activeJobSlots',
      }),
      Object.freeze({
        lane: 'ALL_JOB_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: Object.freeze([0, 0, 0.06, 0.06, 0.06, 0.06]),
        labelKey: 'buildings.effects.allJobTimeReduction',
      }),
    ]),
    skinBands: buildEraBands(
      180,
      [
        {
          lane: 'ACTIVE_JOB_SLOTS',
          isPrimary: true,
          ratesByLevel: Object.freeze([1, 1, 1, 1, 1, 1]),
          labelKey: 'buildings.effects.activeJobSlots',
        },
        {
          lane: 'ALL_JOB_TIME_REDUCTION',
          isPrimary: false,
          ratesByLevel: Object.freeze([0, 0, 0.06, 0.06, 0.06, 0.06]),
          labelKey: 'buildings.effects.allJobTimeReduction',
        },
      ],
      [
        {
          bandId: 'BRONZE',
          era: 'BRONZE_AGE',
          minLevel: 1,
          maxLevel: 1,
          costMultiplier: 1.24,
          isHeavyBand: false,
          nameKey: 'buildings.line_council.bands.bronze.name',
          descKey: 'buildings.line_council.bands.bronze.desc',
          spriteId: 'line_council_bronze',
        },
        {
          bandId: 'IRON',
          era: 'IRON_AGE',
          minLevel: 2,
          maxLevel: 2,
          costMultiplier: 1.24,
          isHeavyBand: true,
          nameKey: 'buildings.line_council.bands.iron.name',
          descKey: 'buildings.line_council.bands.iron.desc',
          spriteId: 'line_council_iron',
        },
        {
          bandId: 'CLASSICAL',
          era: 'CLASSICAL',
          minLevel: 3,
          maxLevel: 3,
          costMultiplier: 1.15,
          isHeavyBand: false,
          nameKey: 'buildings.line_council.bands.classical.name',
          descKey: 'buildings.line_council.bands.classical.desc',
          spriteId: 'line_council_classical',
        },
        {
          bandId: 'MEDIEVAL',
          era: 'MEDIEVAL',
          minLevel: 4,
          maxLevel: 4,
          costMultiplier: 1.12,
          isHeavyBand: false,
          nameKey: 'buildings.line_council.bands.medieval.name',
          descKey: 'buildings.line_council.bands.medieval.desc',
          spriteId: 'line_council_medieval',
        },
        {
          bandId: 'RENAISSANCE',
          era: 'RENAISSANCE',
          minLevel: 5,
          maxLevel: 5,
          costMultiplier: 1.1,
          isHeavyBand: false,
          nameKey: 'buildings.line_council.bands.renaissance.name',
          descKey: 'buildings.line_council.bands.renaissance.desc',
          spriteId: 'line_council_renaissance',
        },
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 6,
          maxLevel: 6,
          costMultiplier: 1.08,
          isHeavyBand: false,
          nameKey: 'buildings.line_council.bands.industrial.name',
          descKey: 'buildings.line_council.bands.industrial.desc',
          spriteId: 'line_council_industrial',
        },
      ]
    ),
    functionalUnlocks: Object.freeze([]),
    effects: Object.freeze([]),
    iconIdentifier: 'landmark',
  },

  // 9. line_aqueduct (IRON_AGE 3x2, lim 0/0/2/2/2/2, maxLv 0/0/5/12/20/29, base 160, mult 1.32 -> 1.09 Classical -> 1.06 Medieval -> 1.045 Renaissance)
  {
    id: 'line_aqueduct',
    lineId: 'line_aqueduct',
    name: 'Aqueduct',
    description: 'Masonry waterworks reducing all Focus job durations and cutting land expansion costs.',
    era: 'IRON_AGE',
    unlockEra: 'IRON_AGE',
    category: 'DECORATIVE',
    footprint: { width: 3, height: 2 },
    baseCost: 160,
    upgradeCostMultiplier: 1.32,
    maxLevel: 40,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 2, CLASSICAL: 2, MEDIEVAL: 2, RENAISSANCE: 2, INDUSTRIAL: 2 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 5, CLASSICAL: 12, MEDIEVAL: 20, RENAISSANCE: 29, INDUSTRIAL: 40 }),
    placeJob: Object.freeze({ crew: 2, durationSeconds: 7200 }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 13,
      minTotalFocusMinutes: 1140,
      minEra: 'IRON_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'ALL_JOB_TIME_REDUCTION',
        isPrimary: true,
        ratesByLevel: makeFourBandFromIronRates(0.015, 0.015, 0.015, 0.015),
        labelKey: 'buildings.effects.allJobTimeReduction',
      }),
      Object.freeze({
        lane: 'LAND_COST_DISCOUNT',
        isPrimary: false,
        ratesByLevel: makeFourBandFromIronRates(0.01, 0.01, 0.01, 0.01),
        labelKey: 'buildings.effects.landCostDiscount',
      }),
    ]),
    skinBands: buildEraBands(
      160,
      [
        {
          lane: 'ALL_JOB_TIME_REDUCTION',
          isPrimary: true,
          ratesByLevel: makeFourBandFromIronRates(0.015, 0.015, 0.015, 0.015),
          labelKey: 'buildings.effects.allJobTimeReduction',
        },
        {
          lane: 'LAND_COST_DISCOUNT',
          isPrimary: false,
          ratesByLevel: makeFourBandFromIronRates(0.01, 0.01, 0.01, 0.01),
          labelKey: 'buildings.effects.landCostDiscount',
        },
      ],
      [
        {
          bandId: 'IRON',
          era: 'IRON_AGE',
          minLevel: 1,
          maxLevel: 5,
          costMultiplier: 1.32,
          isHeavyBand: false,
          nameKey: 'buildings.line_aqueduct.bands.iron.name',
          descKey: 'buildings.line_aqueduct.bands.iron.desc',
          spriteId: 'line_aqueduct_iron',
        },
        {
          bandId: 'CLASSICAL',
          era: 'CLASSICAL',
          minLevel: 6,
          maxLevel: 12,
          costMultiplier: 1.09,
          isHeavyBand: false,
          nameKey: 'buildings.line_aqueduct.bands.classical.name',
          descKey: 'buildings.line_aqueduct.bands.classical.desc',
          spriteId: 'line_aqueduct_classical',
        },
        {
          bandId: 'MEDIEVAL',
          era: 'MEDIEVAL',
          minLevel: 13,
          maxLevel: 20,
          costMultiplier: 1.06,
          isHeavyBand: false,
          nameKey: 'buildings.line_aqueduct.bands.medieval.name',
          descKey: 'buildings.line_aqueduct.bands.medieval.desc',
          spriteId: 'line_aqueduct_medieval',
        },
        {
          bandId: 'RENAISSANCE',
          era: 'RENAISSANCE',
          minLevel: 21,
          maxLevel: 29,
          costMultiplier: 1.045,
          isHeavyBand: false,
          nameKey: 'buildings.line_aqueduct.bands.renaissance.name',
          descKey: 'buildings.line_aqueduct.bands.renaissance.desc',
          spriteId: 'line_aqueduct_renaissance',
        },
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 30,
          maxLevel: 40,
          costMultiplier: 1.035,
          isHeavyBand: false,
          nameKey: 'buildings.line_aqueduct.bands.industrial.name',
          descKey: 'buildings.line_aqueduct.bands.industrial.desc',
          spriteId: 'line_aqueduct_industrial',
        },
      ]
    ),
    effects: Object.freeze([]),
    iconIdentifier: 'droplets',
  },

  // 10. line_guildhouse (IRON_AGE 3x3, lim 0/0/1/1/1/1, maxLv 0/0/5/12/20/29, base 130, mult 1.20 -> 1.09 Classical -> 1.06 Medieval -> 1.045 Renaissance)
  {
    id: 'line_guildhouse',
    lineId: 'line_guildhouse',
    name: "Merchants' Hall",
    description: 'Iron Age mercantile & metallurgy hall discounting heavy Lv.11+ upgrades and lowering villager recruitment costs.',
    era: 'IRON_AGE',
    unlockEra: 'IRON_AGE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 3, height: 3 },
    baseCost: 130,
    upgradeCostMultiplier: 1.2,
    maxLevel: 40,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 1, CLASSICAL: 1, MEDIEVAL: 1, RENAISSANCE: 1, INDUSTRIAL: 1 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 5, CLASSICAL: 12, MEDIEVAL: 20, RENAISSANCE: 29, INDUSTRIAL: 40 }),
    placeJob: Object.freeze({ crew: 4, durationSeconds: 14400 }),
    lightSource: Object.freeze({
      radiusTiles: 2.4,
      color: '#ff8547',
      intensity: 0.75,
      flicker: true,
      activeFromPhase: 'evening',
      scaleWithLevel: true,
      kind: 'forge',
      excludedLevelRanges: Object.freeze([
        Object.freeze({ minLevel: 1, maxLevel: 5 }),
        Object.freeze({ minLevel: 6, maxLevel: 12 }),
        Object.freeze({ minLevel: 13, maxLevel: 20 }),
        Object.freeze({ minLevel: 21, maxLevel: 29 }),
      ]),
    }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 14,
      minTotalFocusMinutes: 1320,
      minEra: 'IRON_AGE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'IRON_HEAVY_UPGRADE_DISCOUNT',
        isPrimary: true,
        ratesByLevel: makeFourBandFromIronRates(0.02, 0.02, 0.02, 0.02),
        labelKey: 'buildings.effects.ironHeavyUpgradeDiscount',
      }),
      Object.freeze({
        lane: 'RECRUIT_COST_DISCOUNT',
        isPrimary: false,
        ratesByLevel: makeFourBandFromIronRates(0.016, 0.016, 0.016, 0.016),
        labelKey: 'buildings.effects.recruitCostDiscount',
      }),
    ]),
    skinBands: buildEraBands(
      130,
      [
        {
          lane: 'IRON_HEAVY_UPGRADE_DISCOUNT',
          isPrimary: true,
          ratesByLevel: makeFourBandFromIronRates(0.02, 0.02, 0.02, 0.02),
          labelKey: 'buildings.effects.ironHeavyUpgradeDiscount',
        },
        {
          lane: 'RECRUIT_COST_DISCOUNT',
          isPrimary: false,
          ratesByLevel: makeFourBandFromIronRates(0.016, 0.016, 0.016, 0.016),
          labelKey: 'buildings.effects.recruitCostDiscount',
        },
      ],
      [
        {
          bandId: 'IRON',
          era: 'IRON_AGE',
          minLevel: 1,
          maxLevel: 5,
          costMultiplier: 1.2,
          isHeavyBand: false,
          nameKey: 'buildings.line_guildhouse.bands.iron.name',
          descKey: 'buildings.line_guildhouse.bands.iron.desc',
          spriteId: 'line_guildhouse_iron',
        },
        {
          bandId: 'CLASSICAL',
          era: 'CLASSICAL',
          minLevel: 6,
          maxLevel: 12,
          costMultiplier: 1.09,
          isHeavyBand: false,
          nameKey: 'buildings.line_guildhouse.bands.classical.name',
          descKey: 'buildings.line_guildhouse.bands.classical.desc',
          spriteId: 'line_guildhouse_classical',
        },
        {
          bandId: 'MEDIEVAL',
          era: 'MEDIEVAL',
          minLevel: 13,
          maxLevel: 20,
          costMultiplier: 1.06,
          isHeavyBand: false,
          nameKey: 'buildings.line_guildhouse.bands.medieval.name',
          descKey: 'buildings.line_guildhouse.bands.medieval.desc',
          spriteId: 'line_guildhouse_medieval',
        },
        {
          bandId: 'RENAISSANCE',
          era: 'RENAISSANCE',
          minLevel: 21,
          maxLevel: 29,
          costMultiplier: 1.045,
          isHeavyBand: false,
          nameKey: 'buildings.line_guildhouse.bands.renaissance.name',
          descKey: 'buildings.line_guildhouse.bands.renaissance.desc',
          spriteId: 'line_guildhouse_renaissance',
        },
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 30,
          maxLevel: 40,
          costMultiplier: 1.035,
          isHeavyBand: false,
          nameKey: 'buildings.line_guildhouse.bands.industrial.name',
          descKey: 'buildings.line_guildhouse.bands.industrial.desc',
          spriteId: 'line_guildhouse_industrial',
        },
      ]
    ),
    effects: Object.freeze([]),
    iconIdentifier: 'shield',
  },

  // 11. line_amphitheater (CLASSICAL 2x3, lim 0/0/0/1/1/1, maxLv 0/0/0/7/15/24, base 180, mult 1.10 Classical -> 1.07 Medieval -> 1.05 Renaissance)
  {
    id: 'line_amphitheater',
    lineId: 'line_amphitheater',
    name: 'Amphitheatre',
    description: 'Tiered limestone amphitheatre shaded by a striped velarium awning, amplifying Focus session Coin rewards and discounting villager recruitment.',
    era: 'CLASSICAL',
    unlockEra: 'CLASSICAL',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 2, height: 3 },
    baseCost: 180,
    upgradeCostMultiplier: 1.1,
    maxLevel: 35,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 1, MEDIEVAL: 1, RENAISSANCE: 1, INDUSTRIAL: 1 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 7, MEDIEVAL: 15, RENAISSANCE: 24, INDUSTRIAL: 35 }),
    placeJob: Object.freeze({ crew: 2, durationSeconds: 10800 }),
    lightSource: Object.freeze({
      radiusTiles: 2.6,
      color: '#ffa94d',
      intensity: 0.76,
      flicker: true,
      activeFromPhase: 'dusk',
      scaleWithLevel: true,
      kind: 'torch',
      minLevel: 8,
      excludedLevelRanges: Object.freeze([
        Object.freeze({ minLevel: 8, maxLevel: 15 }),
        Object.freeze({ minLevel: 16, maxLevel: 24 }),
      ]),
    }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 18,
      minTotalFocusMinutes: 2340,
      minEra: 'CLASSICAL',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'COIN_BONUS',
        isPrimary: true,
        ratesByLevel: makeClassicalToRenaissanceBandRates(0.07, 0.075, 0.08, 0.085),
        labelKey: 'buildings.effects.coinBonus',
      }),
      Object.freeze({
        lane: 'RECRUIT_COST_DISCOUNT',
        isPrimary: false,
        ratesByLevel: makeClassicalToRenaissanceBandRates(0.01, 0.01, 0.01),
        labelKey: 'buildings.effects.recruitCostDiscount',
      }),
    ]),
    skinBands: buildEraBands(
      180,
      [
        {
          lane: 'COIN_BONUS',
          isPrimary: true,
          ratesByLevel: makeClassicalToRenaissanceBandRates(0.07, 0.075, 0.08, 0.085),
          labelKey: 'buildings.effects.coinBonus',
        },
        {
          lane: 'RECRUIT_COST_DISCOUNT',
          isPrimary: false,
          ratesByLevel: makeClassicalToRenaissanceBandRates(0.01, 0.01, 0.01),
          labelKey: 'buildings.effects.recruitCostDiscount',
        },
      ],
      [
        {
          bandId: 'CLASSICAL',
          era: 'CLASSICAL',
          minLevel: 1,
          maxLevel: 7,
          costMultiplier: 1.1,
          isHeavyBand: false,
          nameKey: 'buildings.line_amphitheater.bands.classical.name',
          descKey: 'buildings.line_amphitheater.bands.classical.desc',
          spriteId: 'line_amphitheater_classical',
        },
        {
          bandId: 'MEDIEVAL',
          era: 'MEDIEVAL',
          minLevel: 8,
          maxLevel: 15,
          costMultiplier: 1.07,
          isHeavyBand: false,
          nameKey: 'buildings.line_amphitheater.bands.medieval.name',
          descKey: 'buildings.line_amphitheater.bands.medieval.desc',
          spriteId: 'line_amphitheater_medieval',
        },
        {
          bandId: 'RENAISSANCE',
          era: 'RENAISSANCE',
          minLevel: 16,
          maxLevel: 24,
          costMultiplier: 1.05,
          isHeavyBand: false,
          nameKey: 'buildings.line_amphitheater.bands.renaissance.name',
          descKey: 'buildings.line_amphitheater.bands.renaissance.desc',
          spriteId: 'line_amphitheater_renaissance',
        },
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 25,
          maxLevel: 35,
          costMultiplier: 1.04,
          isHeavyBand: false,
          nameKey: 'buildings.line_amphitheater.bands.industrial.name',
          descKey: 'buildings.line_amphitheater.bands.industrial.desc',
          spriteId: 'line_amphitheater_industrial',
        },
      ]
    ),
    functionalUnlocks: Object.freeze([]),
    effects: Object.freeze([
      Object.freeze({ type: 'COIN_BONUS', rate: 0.07 }),
    ]),
    iconIdentifier: 'landmark',
  },

  // 12. line_academy (CLASSICAL 3x2, lim 0/0/0/2/2/2, maxLv 0/0/0/7/15/24, base 150, mult 1.09 Classical -> 1.07 Medieval -> 1.05 Renaissance)
  {
    id: 'line_academy',
    lineId: 'line_academy',
    name: 'Gymnasium & Academy',
    description: 'Olive-grove philosophical gymnasium and academy lowering building upgrade Coin costs, accelerating all Focus jobs, and lifting Coins yield while unlocking Focus consistency analytics.',
    era: 'CLASSICAL',
    unlockEra: 'CLASSICAL',
    category: 'FOCUS_SUPPORT',
    footprint: { width: 3, height: 2 },
    baseCost: 150,
    upgradeCostMultiplier: 1.09,
    maxLevel: 35,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 2, MEDIEVAL: 2, RENAISSANCE: 2, INDUSTRIAL: 2 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 7, MEDIEVAL: 15, RENAISSANCE: 24, INDUSTRIAL: 35 }),
    placeJob: Object.freeze({ crew: 2, durationSeconds: 10800 }),
    lightSource: Object.freeze({
      radiusTiles: 2.1,
      color: '#ffd178',
      intensity: 0.64,
      flicker: false,
      activeFromPhase: 'evening',
      scaleWithLevel: true,
      kind: 'lamp',
      minLevel: 8,
      excludedLevelRanges: Object.freeze([
        Object.freeze({ minLevel: 8, maxLevel: 15 }),
        Object.freeze({ minLevel: 16, maxLevel: 24 }),
      ]),
    }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 19,
      minTotalFocusMinutes: 2520,
      minEra: 'CLASSICAL',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'UPGRADE_COST_DISCOUNT',
        isPrimary: true,
        ratesByLevel: makeClassicalToRenaissanceBandRates(0.01, 0.01, 0.01),
        labelKey: 'buildings.effects.upgradeCostDiscount',
      }),
      Object.freeze({
        lane: 'ALL_JOB_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: makeClassicalToRenaissanceBandRates(0.005, 0.005, 0.005),
        labelKey: 'buildings.effects.allJobTimeReduction',
      }),
      Object.freeze({
        lane: 'COIN_BONUS',
        isPrimary: false,
        ratesByLevel: makeClassicalToRenaissanceBandRates(0.035, 0.04, 0.043, 0.045),
        labelKey: 'buildings.effects.coinBonus',
      }),
    ]),
    skinBands: buildEraBands(
      150,
      [
        {
          lane: 'UPGRADE_COST_DISCOUNT',
          isPrimary: true,
          ratesByLevel: makeClassicalToRenaissanceBandRates(0.01, 0.01, 0.01),
          labelKey: 'buildings.effects.upgradeCostDiscount',
        },
        {
          lane: 'ALL_JOB_TIME_REDUCTION',
          isPrimary: false,
          ratesByLevel: makeClassicalToRenaissanceBandRates(0.005, 0.005, 0.005),
          labelKey: 'buildings.effects.allJobTimeReduction',
        },
        {
          lane: 'COIN_BONUS',
          isPrimary: false,
          ratesByLevel: makeClassicalToRenaissanceBandRates(0.035, 0.04, 0.043, 0.045),
          labelKey: 'buildings.effects.coinBonus',
        },
      ],
      [
        {
          bandId: 'CLASSICAL',
          era: 'CLASSICAL',
          minLevel: 1,
          maxLevel: 7,
          costMultiplier: 1.09,
          isHeavyBand: false,
          nameKey: 'buildings.line_academy.bands.classical.name',
          descKey: 'buildings.line_academy.bands.classical.desc',
          spriteId: 'line_academy_classical',
        },
        {
          bandId: 'MEDIEVAL',
          era: 'MEDIEVAL',
          minLevel: 8,
          maxLevel: 15,
          costMultiplier: 1.07,
          isHeavyBand: false,
          nameKey: 'buildings.line_academy.bands.medieval.name',
          descKey: 'buildings.line_academy.bands.medieval.desc',
          spriteId: 'line_academy_medieval',
        },
        {
          bandId: 'RENAISSANCE',
          era: 'RENAISSANCE',
          minLevel: 16,
          maxLevel: 24,
          costMultiplier: 1.05,
          isHeavyBand: false,
          nameKey: 'buildings.line_academy.bands.renaissance.name',
          descKey: 'buildings.line_academy.bands.renaissance.desc',
          spriteId: 'line_academy_renaissance',
        },
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 25,
          maxLevel: 35,
          costMultiplier: 1.04,
          isHeavyBand: false,
          nameKey: 'buildings.line_academy.bands.industrial.name',
          descKey: 'buildings.line_academy.bands.industrial.desc',
          spriteId: 'line_academy_industrial',
        },
      ]
    ),
    functionalUnlocks: Object.freeze([
      Object.freeze({ level: 1, kind: 'FOCUS_STAT_UNLOCK', unlockId: 'focus_metric_classical_consistency' }),
    ]),
    effects: Object.freeze([
      Object.freeze({ type: 'FOCUS_STAT_UNLOCK', statId: 'focus_metric_classical_consistency' }),
    ]),
    iconIdentifier: 'book-open',
  },

  // 13. line_windmill (MEDIEVAL 2x2, lim 0/0/0/0/2/2, maxLv 0/0/0/0/8/17, base 220, mult 1.07 -> 1.05 Renaissance)
  {
    id: 'line_windmill',
    lineId: 'line_windmill',
    name: 'Medieval Windmill',
    description: 'Grain-grinding wind tower boosting Focus Coin rewards while discounting new building costs and construction times.',
    era: 'MEDIEVAL',
    unlockEra: 'MEDIEVAL',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 2, height: 2 },
    baseCost: 220,
    upgradeCostMultiplier: 1.07,
    maxLevel: 28,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 2, RENAISSANCE: 2, INDUSTRIAL: 2 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 8, RENAISSANCE: 17, INDUSTRIAL: 28 }),
    placeJob: Object.freeze({ crew: 2, durationSeconds: 14400 }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 21,
      minTotalFocusMinutes: 4200,
      minEra: 'MEDIEVAL',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'COIN_BONUS',
        isPrimary: true,
        ratesByLevel: makeMedievalAndRenaissanceBandRates(0.09, 0.095, 0.1),
        labelKey: 'buildings.effects.coinBonus',
      }),
      Object.freeze({
        lane: 'BUILD_COST_DISCOUNT',
        isPrimary: false,
        ratesByLevel: makeMedievalAndRenaissanceBandRates(0.008, 0.008),
        labelKey: 'buildings.effects.buildCostDiscount',
      }),
      Object.freeze({
        lane: 'BUILD_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: makeMedievalAndRenaissanceBandRates(0.008, 0.008),
        labelKey: 'buildings.effects.buildTimeReduction',
      }),
    ]),
    skinBands: buildEraBands(
      220,
      [
        {
          lane: 'COIN_BONUS',
          isPrimary: true,
          ratesByLevel: makeMedievalAndRenaissanceBandRates(0.09, 0.095, 0.1),
          labelKey: 'buildings.effects.coinBonus',
        },
        {
          lane: 'BUILD_COST_DISCOUNT',
          isPrimary: false,
          ratesByLevel: makeMedievalAndRenaissanceBandRates(0.008, 0.008),
          labelKey: 'buildings.effects.buildCostDiscount',
        },
        {
          lane: 'BUILD_TIME_REDUCTION',
          isPrimary: false,
          ratesByLevel: makeMedievalAndRenaissanceBandRates(0.008, 0.008),
          labelKey: 'buildings.effects.buildTimeReduction',
        },
      ],
      [
        {
          bandId: 'MEDIEVAL',
          era: 'MEDIEVAL',
          minLevel: 1,
          maxLevel: 8,
          costMultiplier: 1.07,
          isHeavyBand: false,
          nameKey: 'buildings.line_windmill.bands.medieval.name',
          descKey: 'buildings.line_windmill.bands.medieval.desc',
          spriteId: 'line_windmill_medieval',
        },
        {
          bandId: 'RENAISSANCE',
          era: 'RENAISSANCE',
          minLevel: 9,
          maxLevel: 17,
          costMultiplier: 1.05,
          isHeavyBand: false,
          nameKey: 'buildings.line_windmill.bands.renaissance.name',
          descKey: 'buildings.line_windmill.bands.renaissance.desc',
          spriteId: 'line_windmill_renaissance',
        },
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 18,
          maxLevel: 28,
          costMultiplier: 1.04,
          isHeavyBand: false,
          nameKey: 'buildings.line_windmill.bands.industrial.name',
          descKey: 'buildings.line_windmill.bands.industrial.desc',
          spriteId: 'line_windmill_industrial',
        },
      ]
    ),
    effects: Object.freeze([
      Object.freeze({ type: 'COIN_BONUS', rate: 0.09 }),
    ]),
    iconIdentifier: 'wind',
  },

  // 14. line_keep (MEDIEVAL 3x3, lim 0/0/0/0/1/1, maxLv 0/0/0/0/8/17, base 280, mult 1.07 -> 1.05 Renaissance)
  {
    id: 'line_keep',
    lineId: 'line_keep',
    name: 'Medieval Keep',
    description: 'Fortified feudal citadel accelerating all construction jobs, cutting heavy upgrades and land costs, and boosting Coins while unlocking Medieval ROI analytics.',
    era: 'MEDIEVAL',
    unlockEra: 'MEDIEVAL',
    category: 'FOCUS_SUPPORT',
    footprint: { width: 3, height: 3 },
    baseCost: 280,
    upgradeCostMultiplier: 1.07,
    maxLevel: 28,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 1, RENAISSANCE: 1, INDUSTRIAL: 1 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 8, RENAISSANCE: 17, INDUSTRIAL: 28 }),
    placeJob: Object.freeze({ crew: 3, durationSeconds: 14400 }),
    lightSource: Object.freeze({
      radiusTiles: 2.5,
      color: '#ff9e44',
      intensity: 0.78,
      flicker: true,
      activeFromPhase: 'evening',
      scaleWithLevel: true,
      kind: 'torch',
      bandAnchors: Object.freeze([
        Object.freeze({
          minLevel: 1,
          maxLevel: 8,
          radiusTiles: 0.5,
          anchors: Object.freeze([
            Object.freeze({ x: 15, y: 50, overflowTopPx: 32 }),
            Object.freeze({ x: 32, y: 50, overflowTopPx: 32 }),
          ]),
        }),
        Object.freeze({
          minLevel: 9,
          maxLevel: 17,
          radiusTiles: 0.5,
          anchors: Object.freeze([
            Object.freeze({ x: 15, y: 51, overflowTopPx: 24 }),
            Object.freeze({ x: 31, y: 51, overflowTopPx: 24 }),
          ]),
        }),
      ]),
    }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 22,
      minTotalFocusMinutes: 4500,
      minEra: 'MEDIEVAL',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'ALL_JOB_TIME_REDUCTION',
        isPrimary: true,
        ratesByLevel: makeMedievalAndRenaissanceBandRates(0.012, 0.012),
        labelKey: 'buildings.effects.allJobTimeReduction',
      }),
      Object.freeze({
        lane: 'IRON_HEAVY_UPGRADE_DISCOUNT',
        isPrimary: false,
        ratesByLevel: makeMedievalAndRenaissanceBandRates(0.01, 0.01),
        labelKey: 'buildings.effects.ironHeavyUpgradeDiscount',
      }),
      Object.freeze({
        lane: 'LAND_COST_DISCOUNT',
        isPrimary: false,
        ratesByLevel: makeMedievalAndRenaissanceBandRates(0.01, 0.01),
        labelKey: 'buildings.effects.landCostDiscount',
      }),
      Object.freeze({
        lane: 'COIN_BONUS',
        isPrimary: false,
        ratesByLevel: makeMedievalAndRenaissanceBandRates(0.045, 0.048, 0.05),
        labelKey: 'buildings.effects.coinBonus',
      }),
    ]),
    skinBands: buildEraBands(
      280,
      [
        {
          lane: 'ALL_JOB_TIME_REDUCTION',
          isPrimary: true,
          ratesByLevel: makeMedievalAndRenaissanceBandRates(0.012, 0.012),
          labelKey: 'buildings.effects.allJobTimeReduction',
        },
        {
          lane: 'IRON_HEAVY_UPGRADE_DISCOUNT',
          isPrimary: false,
          ratesByLevel: makeMedievalAndRenaissanceBandRates(0.01, 0.01),
          labelKey: 'buildings.effects.ironHeavyUpgradeDiscount',
        },
        {
          lane: 'LAND_COST_DISCOUNT',
          isPrimary: false,
          ratesByLevel: makeMedievalAndRenaissanceBandRates(0.01, 0.01),
          labelKey: 'buildings.effects.landCostDiscount',
        },
        {
          lane: 'COIN_BONUS',
          isPrimary: false,
          ratesByLevel: makeMedievalAndRenaissanceBandRates(0.045, 0.048, 0.05),
          labelKey: 'buildings.effects.coinBonus',
        },
      ],
      [
        {
          bandId: 'MEDIEVAL',
          era: 'MEDIEVAL',
          minLevel: 1,
          maxLevel: 8,
          costMultiplier: 1.07,
          isHeavyBand: false,
          nameKey: 'buildings.line_keep.bands.medieval.name',
          descKey: 'buildings.line_keep.bands.medieval.desc',
          spriteId: 'line_keep_medieval',
        },
        {
          bandId: 'RENAISSANCE',
          era: 'RENAISSANCE',
          minLevel: 9,
          maxLevel: 17,
          costMultiplier: 1.05,
          isHeavyBand: false,
          nameKey: 'buildings.line_keep.bands.renaissance.name',
          descKey: 'buildings.line_keep.bands.renaissance.desc',
          spriteId: 'line_keep_renaissance',
        },
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 18,
          maxLevel: 28,
          costMultiplier: 1.04,
          isHeavyBand: false,
          nameKey: 'buildings.line_keep.bands.industrial.name',
          descKey: 'buildings.line_keep.bands.industrial.desc',
          spriteId: 'line_keep_industrial',
        },
      ]
    ),
    functionalUnlocks: Object.freeze([
      Object.freeze({ level: 1, kind: 'FOCUS_STAT_UNLOCK', unlockId: 'focus_metric_medieval_roi' }),
    ]),
    effects: Object.freeze([
      Object.freeze({ type: 'FOCUS_STAT_UNLOCK', statId: 'focus_metric_medieval_roi' }),
    ]),
    iconIdentifier: 'castle',
  },

  // 15. line_printing_press (RENAISSANCE 2x2, lim 0/0/0/0/0/2, maxLv 0/0/0/0/0/9, base 280, mult 1.05)
  {
    id: 'line_printing_press',
    lineId: 'line_printing_press',
    name: 'Renaissance Printing Press',
    description: 'Movable-type publishing workshop boosting Focus Coin rewards while discounting recruitment and accelerating building upgrades.',
    era: 'RENAISSANCE',
    unlockEra: 'RENAISSANCE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 2, height: 2 },
    baseCost: 280,
    upgradeCostMultiplier: 1.05,
    maxLevel: 20,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 0, RENAISSANCE: 2, INDUSTRIAL: 2 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 0, RENAISSANCE: 9, INDUSTRIAL: 20 }),
    placeJob: Object.freeze({ crew: 2, durationSeconds: 16800 }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 26,
      minTotalFocusMinutes: 6780,
      minEra: 'RENAISSANCE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'COIN_BONUS',
        isPrimary: true,
        ratesByLevel: makeRenaissanceAndIndustrialBandRates(0.1, 0.105),
        labelKey: 'buildings.effects.coinBonus',
      }),
      Object.freeze({
        lane: 'RECRUIT_COST_DISCOUNT',
        isPrimary: false,
        ratesByLevel: makeRenaissanceAndIndustrialBandRates(0.01, 0.01),
        labelKey: 'buildings.effects.recruitCostDiscount',
      }),
      Object.freeze({
        lane: 'UPGRADE_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: makeRenaissanceAndIndustrialBandRates(0.01, 0.01),
        labelKey: 'buildings.effects.upgradeTimeReduction',
      }),
    ]),
    skinBands: buildEraBands(
      280,
      [
        {
          lane: 'COIN_BONUS',
          isPrimary: true,
          ratesByLevel: makeRenaissanceAndIndustrialBandRates(0.1, 0.105),
          labelKey: 'buildings.effects.coinBonus',
        },
        {
          lane: 'RECRUIT_COST_DISCOUNT',
          isPrimary: false,
          ratesByLevel: makeRenaissanceAndIndustrialBandRates(0.01, 0.01),
          labelKey: 'buildings.effects.recruitCostDiscount',
        },
        {
          lane: 'UPGRADE_TIME_REDUCTION',
          isPrimary: false,
          ratesByLevel: makeRenaissanceAndIndustrialBandRates(0.01, 0.01),
          labelKey: 'buildings.effects.upgradeTimeReduction',
        },
      ],
      [
        {
          bandId: 'RENAISSANCE',
          era: 'RENAISSANCE',
          minLevel: 1,
          maxLevel: 9,
          costMultiplier: 1.05,
          isHeavyBand: false,
          nameKey: 'buildings.line_printing_press.bands.renaissance.name',
          descKey: 'buildings.line_printing_press.bands.renaissance.desc',
          spriteId: 'line_printing_press_renaissance',
        },
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 10,
          maxLevel: 20,
          costMultiplier: 1.04,
          isHeavyBand: false,
          nameKey: 'buildings.line_printing_press.bands.industrial.name',
          descKey: 'buildings.line_printing_press.bands.industrial.desc',
          spriteId: 'line_printing_press_industrial',
        },
      ]
    ),
    functionalUnlocks: Object.freeze([]),
    effects: Object.freeze([
      Object.freeze({ type: 'COIN_BONUS', rate: 0.1 }),
    ]),
    iconIdentifier: 'printer',
  },

  // 16. line_observatory (RENAISSANCE 3x3, lim 0/0/0/0/0/1, maxLv 0/0/0/0/0/9, base 340, mult 1.05)
  {
    id: 'line_observatory',
    lineId: 'line_observatory',
    name: 'Renaissance Observatory',
    description: 'Astronomical dome multiplying Focus Coin rewards while discounting building upgrades and speeding territory expansion.',
    era: 'RENAISSANCE',
    unlockEra: 'RENAISSANCE',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 3, height: 3 },
    baseCost: 340,
    upgradeCostMultiplier: 1.05,
    maxLevel: 20,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 0, RENAISSANCE: 1, INDUSTRIAL: 1 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 0, RENAISSANCE: 9, INDUSTRIAL: 20 }),
    placeJob: Object.freeze({ crew: 3, durationSeconds: 18000 }),
    lightSource: Object.freeze({
      radiusTiles: 0.5,
      color: '#ffd27d',
      intensity: 0.78,
      flicker: false,
      activeFromPhase: 'evening',
      scaleWithLevel: true,
      kind: 'lamp',
      bandAnchors: Object.freeze([
        Object.freeze({
          minLevel: 1,
          maxLevel: 9,
          radiusTiles: 0.5,
          anchors: Object.freeze([
            Object.freeze({ x: 18, y: 65, overflowTopPx: 32, radiusTiles: 0.5 }),
            Object.freeze({ x: 13, y: 34, overflowTopPx: 32, radiusTiles: 0.375 }),
            Object.freeze({ x: 21, y: 34, overflowTopPx: 32, radiusTiles: 0.375 }),
            Object.freeze({ x: 29, y: 34, overflowTopPx: 32, radiusTiles: 0.375 }),
            Object.freeze({ x: 35, y: 34, overflowTopPx: 32, radiusTiles: 0.375 }),
          ]),
        }),
      ]),
    }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 28,
      minTotalFocusMinutes: 7200,
      minEra: 'RENAISSANCE',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'COIN_BONUS',
        isPrimary: true,
        ratesByLevel: makeRenaissanceAndIndustrialBandRates(0.105, 0.11),
        labelKey: 'buildings.effects.coinBonus',
      }),
      Object.freeze({
        lane: 'UPGRADE_COST_DISCOUNT',
        isPrimary: false,
        ratesByLevel: makeRenaissanceAndIndustrialBandRates(0.01, 0.01),
        labelKey: 'buildings.effects.upgradeCostDiscount',
      }),
      Object.freeze({
        lane: 'EXPAND_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: makeRenaissanceAndIndustrialBandRates(0.01, 0.01),
        labelKey: 'buildings.effects.expandTimeReduction',
      }),
    ]),
    skinBands: buildEraBands(
      340,
      [
        {
          lane: 'COIN_BONUS',
          isPrimary: true,
          ratesByLevel: makeRenaissanceAndIndustrialBandRates(0.105, 0.11),
          labelKey: 'buildings.effects.coinBonus',
        },
        {
          lane: 'UPGRADE_COST_DISCOUNT',
          isPrimary: false,
          ratesByLevel: makeRenaissanceAndIndustrialBandRates(0.01, 0.01),
          labelKey: 'buildings.effects.upgradeCostDiscount',
        },
        {
          lane: 'EXPAND_TIME_REDUCTION',
          isPrimary: false,
          ratesByLevel: makeRenaissanceAndIndustrialBandRates(0.01, 0.01),
          labelKey: 'buildings.effects.expandTimeReduction',
        },
      ],
      [
        {
          bandId: 'RENAISSANCE',
          era: 'RENAISSANCE',
          minLevel: 1,
          maxLevel: 9,
          costMultiplier: 1.05,
          isHeavyBand: false,
          nameKey: 'buildings.line_observatory.bands.renaissance.name',
          descKey: 'buildings.line_observatory.bands.renaissance.desc',
          spriteId: 'line_observatory_renaissance',
        },
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 10,
          maxLevel: 20,
          costMultiplier: 1.04,
          isHeavyBand: false,
          nameKey: 'buildings.line_observatory.bands.industrial.name',
          descKey: 'buildings.line_observatory.bands.industrial.desc',
          spriteId: 'line_observatory_industrial',
        },
      ]
    ),
    functionalUnlocks: Object.freeze([]),
    effects: Object.freeze([
      Object.freeze({ type: 'COIN_BONUS', rate: 0.105 }),
    ]),
    iconIdentifier: 'compass',
  },

  // 17. line_rail_depot (INDUSTRIAL 3x2, lim 0/0/0/0/0/0/1, maxLv 0..11, base 420, mult 1.04)
  {
    id: 'line_rail_depot',
    lineId: 'line_rail_depot',
    name: 'Steam Rail Depot',
    description: 'Cast-iron and red-brick locomotive depot boosting Focus Coin rewards while accelerating all Focus jobs and building construction.',
    era: 'INDUSTRIAL',
    unlockEra: 'INDUSTRIAL',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 3, height: 2 },
    baseCost: 420,
    upgradeCostMultiplier: 1.04,
    maxLevel: 11,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 0, RENAISSANCE: 0, INDUSTRIAL: 1 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 0, RENAISSANCE: 0, INDUSTRIAL: 11 }),
    placeJob: Object.freeze({ crew: 3, durationSeconds: 18000 }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 32,
      minTotalFocusMinutes: 10200,
      minEra: 'INDUSTRIAL',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'COIN_BONUS',
        isPrimary: true,
        ratesByLevel: makeSingleBandRates(0.1, 11),
        labelKey: 'buildings.effects.coinBonus',
      }),
      Object.freeze({
        lane: 'ALL_JOB_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: makeSingleBandRates(0.01, 11),
        labelKey: 'buildings.effects.allJobTimeReduction',
      }),
      Object.freeze({
        lane: 'BUILD_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: makeSingleBandRates(0.008, 11),
        labelKey: 'buildings.effects.buildTimeReduction',
      }),
    ]),
    skinBands: buildEraBands(
      420,
      [
        {
          lane: 'COIN_BONUS',
          isPrimary: true,
          ratesByLevel: makeSingleBandRates(0.1, 11),
          labelKey: 'buildings.effects.coinBonus',
        },
        {
          lane: 'ALL_JOB_TIME_REDUCTION',
          isPrimary: false,
          ratesByLevel: makeSingleBandRates(0.01, 11),
          labelKey: 'buildings.effects.allJobTimeReduction',
        },
        {
          lane: 'BUILD_TIME_REDUCTION',
          isPrimary: false,
          ratesByLevel: makeSingleBandRates(0.008, 11),
          labelKey: 'buildings.effects.buildTimeReduction',
        },
      ],
      [
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 1,
          maxLevel: 11,
          costMultiplier: 1.04,
          isHeavyBand: false,
          nameKey: 'buildings.line_rail_depot.bands.industrial.name',
          descKey: 'buildings.line_rail_depot.bands.industrial.desc',
          spriteId: 'line_rail_depot_industrial',
        },
      ]
    ),
    functionalUnlocks: Object.freeze([]),
    effects: Object.freeze([
      Object.freeze({ type: 'COIN_BONUS', rate: 0.1 }),
    ]),
    iconIdentifier: 'landmark',
  },

  // 18. line_conservatory (INDUSTRIAL 2x2, lim 0/0/0/0/0/0/2, maxLv 0..11, base 360, mult 1.04)
  {
    id: 'line_conservatory',
    lineId: 'line_conservatory',
    name: 'Crystal Conservatory',
    description: 'Wrought-iron and glass botanical pavilion compounding Focus Coin rewards while discounting land expansion costs and clearing time.',
    era: 'INDUSTRIAL',
    unlockEra: 'INDUSTRIAL',
    category: 'ECONOMY_EFFECT',
    footprint: { width: 2, height: 2 },
    baseCost: 360,
    upgradeCostMultiplier: 1.04,
    maxLevel: 11,
    buildLimitByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 0, RENAISSANCE: 0, INDUSTRIAL: 2 }),
    maxLevelByEra: Object.freeze({ STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 0, RENAISSANCE: 0, INDUSTRIAL: 11 }),
    placeJob: Object.freeze({ crew: 2, durationSeconds: 16800 }),
    unlockRequirements: Object.freeze({
      minPlayerLevel: 34,
      minTotalFocusMinutes: 10800,
      minEra: 'INDUSTRIAL',
    }),
    lineEffects: Object.freeze([
      Object.freeze({
        lane: 'COIN_BONUS',
        isPrimary: true,
        ratesByLevel: makeSingleBandRates(0.105, 11),
        labelKey: 'buildings.effects.coinBonus',
      }),
      Object.freeze({
        lane: 'LAND_COST_DISCOUNT',
        isPrimary: false,
        ratesByLevel: makeSingleBandRates(0.01, 11),
        labelKey: 'buildings.effects.landCostDiscount',
      }),
      Object.freeze({
        lane: 'EXPAND_TIME_REDUCTION',
        isPrimary: false,
        ratesByLevel: makeSingleBandRates(0.008, 11),
        labelKey: 'buildings.effects.expandTimeReduction',
      }),
    ]),
    skinBands: buildEraBands(
      360,
      [
        {
          lane: 'COIN_BONUS',
          isPrimary: true,
          ratesByLevel: makeSingleBandRates(0.105, 11),
          labelKey: 'buildings.effects.coinBonus',
        },
        {
          lane: 'LAND_COST_DISCOUNT',
          isPrimary: false,
          ratesByLevel: makeSingleBandRates(0.01, 11),
          labelKey: 'buildings.effects.landCostDiscount',
        },
        {
          lane: 'EXPAND_TIME_REDUCTION',
          isPrimary: false,
          ratesByLevel: makeSingleBandRates(0.008, 11),
          labelKey: 'buildings.effects.expandTimeReduction',
        },
      ],
      [
        {
          bandId: 'INDUSTRIAL',
          era: 'INDUSTRIAL',
          minLevel: 1,
          maxLevel: 11,
          costMultiplier: 1.04,
          isHeavyBand: false,
          nameKey: 'buildings.line_conservatory.bands.industrial.name',
          descKey: 'buildings.line_conservatory.bands.industrial.desc',
          spriteId: 'line_conservatory_industrial',
        },
      ]
    ),
    functionalUnlocks: Object.freeze([]),
    effects: Object.freeze([
      Object.freeze({ type: 'COIN_BONUS', rate: 0.105 }),
    ]),
    iconIdentifier: 'sparkles',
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

export const CLASSICAL_AGE_BUILDING_DEFINITIONS: readonly BuildingDefinition[] = Object.freeze(
  UNIFIED_BUILDING_LINES.filter((d) => (d.unlockEra ?? d.era) === 'CLASSICAL')
);

export const MEDIEVAL_AGE_BUILDING_DEFINITIONS: readonly BuildingDefinition[] = Object.freeze(
  UNIFIED_BUILDING_LINES.filter((d) => (d.unlockEra ?? d.era) === 'MEDIEVAL')
);

export const RENAISSANCE_AGE_BUILDING_DEFINITIONS: readonly BuildingDefinition[] = Object.freeze(
  UNIFIED_BUILDING_LINES.filter((d) => (d.unlockEra ?? d.era) === 'RENAISSANCE')
);

export const INDUSTRIAL_AGE_BUILDING_DEFINITIONS: readonly BuildingDefinition[] = Object.freeze(
  UNIFIED_BUILDING_LINES.filter((d) => (d.unlockEra ?? d.era) === 'INDUSTRIAL')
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
 * Resolves the active SkinBandSpec plus `(bandEra, levelInBand)` for `(definition, level)`.
 */
export function resolveBuildingBandAtLevel(
  definition: Pick<BuildingDefinition, 'skinBands'>,
  level: number
): {
  readonly band: SkinBandSpec;
  readonly bandIndex: number;
  readonly bandEra: CivilizationEra;
  readonly levelInBand: number;
} | undefined {
  const bands = definition.skinBands;
  if (!Array.isArray(bands) || bands.length === 0) {
    return undefined;
  }
  const safeLevel = typeof level === 'number' && Number.isFinite(level) ? Math.floor(level) : 1;
  for (let i = 0; i < bands.length; i += 1) {
    const band = bands[i];
    if (safeLevel >= band.minLevel && safeLevel <= band.maxLevel) {
      return {
        band,
        bandIndex: i,
        bandEra: band.era,
        levelInBand: Math.max(1, safeLevel - band.minLevel + 1),
      };
    }
  }
  if (safeLevel < bands[0].minLevel) {
    const first = bands[0];
    return {
      band: first,
      bandIndex: 0,
      bandEra: first.era,
      levelInBand: 1,
    };
  }
  const lastIdx = bands.length - 1;
  const last = bands[lastIdx];
  return {
    band: last,
    bandIndex: lastIdx,
    bandEra: last.era,
    levelInBand: Math.max(1, last.maxLevel - last.minLevel + 1),
  };
}

/**
 * Looks up a building's Era band spec by `bandEra`.
 */
export function getBuildingBandByEra(
  definition: Pick<BuildingDefinition, 'skinBands'>,
  bandEra: CivilizationEra
): { readonly band: SkinBandSpec; readonly bandIndex: number } | undefined {
  const bands = definition.skinBands;
  if (!Array.isArray(bands) || bands.length === 0) {
    return undefined;
  }
  for (let i = 0; i < bands.length; i += 1) {
    if (bands[i].era === bandEra) {
      return { band: bands[i], bandIndex: i };
    }
  }
  return undefined;
}

/**
 * Resolves the active SkinBandSpec for `(definition, level)`.
 * Falls back safely to the closest valid band when level is out of range.
 */
export function getBuildingSkinBand(
  definition: Pick<BuildingDefinition, 'skinBands'>,
  level: number
): SkinBandSpec | undefined {
  return resolveBuildingBandAtLevel(definition, level)?.band;
}

/**
 * Returns the marginal effect rate added at `(bandEra, levelInBand)` (1-indexed within that band).
 */
export function getBandEffectRate(
  definition: Pick<BuildingDefinition, 'skinBands' | 'lineEffects'>,
  bandEra: CivilizationEra,
  lane: EffectLane,
  levelInBand: number
): number {
  if (!Number.isInteger(levelInBand) || levelInBand < 1) {
    return 0;
  }
  const found = getBuildingBandByEra(definition, bandEra);
  if (found) {
    const bandRates = found.band.effectsByLane?.[lane];
    if (Array.isArray(bandRates) && levelInBand <= bandRates.length) {
      const val = bandRates[levelInBand - 1];
      return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : 0;
    }
    const globalLv = found.band.minLevel - 1 + levelInBand;
    const eff = definition.lineEffects?.find((e) => e.lane === lane);
    return eff ? getLineEffectRateAtLevel(eff, globalLv) : 0;
  }
  return 0;
}

/**
 * Returns the cumulative effect contribution of a building on `lane` through `(bandEra, levelInBand)`.
 */
export function getBandTotalEffect(
  definition: Pick<BuildingDefinition, 'skinBands' | 'lineEffects'>,
  bandEra: CivilizationEra,
  lane: EffectLane,
  levelInBand: number
): number {
  if (!Number.isInteger(levelInBand) || levelInBand < 1) {
    return 0;
  }
  const found = getBuildingBandByEra(definition, bandEra);
  if (!found || !Array.isArray(definition.skinBands)) {
    return 0;
  }
  const clampedInBand = Math.min(levelInBand, found.band.levelCount);
  let sum = 0;
  for (let i = 0; i <= found.bandIndex; i += 1) {
    const b = definition.skinBands[i];
    const bandRates = b.effectsByLane?.[lane];
    const limit = i === found.bandIndex ? clampedInBand : b.levelCount;
    if (Array.isArray(bandRates)) {
      for (let k = 0; k < Math.min(limit, bandRates.length); k += 1) {
        const val = bandRates[k];
        if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
          sum += val;
        }
      }
    } else {
      const eff = definition.lineEffects?.find((e) => e.lane === lane);
      if (eff) {
        return getLineTotalEffectAtLevel(eff, found.band.minLevel - 1 + clampedInBand);
      }
    }
  }
  return roundEffectRate(sum);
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

function resolveBandAnchorCost(
  definition: Pick<BuildingDefinition, 'baseCost' | 'skinBands'>,
  bandIndex: number
): number {
  const bands = definition.skinBands;
  if (!Array.isArray(bands) || bandIndex < 0 || bandIndex >= bands.length) {
    return definition.baseCost;
  }
  const explicit = bands[bandIndex].bandBaseCost;
  if (typeof explicit === 'number' && Number.isFinite(explicit) && explicit > 0) {
    return explicit;
  }
  let anchor = definition.baseCost;
  for (let i = 0; i < bandIndex; i += 1) {
    anchor *= Math.pow(bands[i].costMultiplier, Math.max(1, bands[i].levelCount));
  }
  return anchor;
}

/**
 * Pure calculation of Coins required to upgrade from `(bandEra, levelInBand)` to the next level.
 * Each Era band uses its own `costMultiplier` and chained `bandBaseCost`, scaling cleanly across many Eras.
 */
export function calculateUpgradeCostForBand(
  definition: Pick<BuildingDefinition, 'baseCost' | 'upgradeCostMultiplier' | 'maxLevel' | 'skinBands'>,
  bandEra: CivilizationEra,
  levelInBand: number
): number {
  if (
    !definition ||
    typeof levelInBand !== 'number' ||
    !Number.isInteger(levelInBand) ||
    levelInBand < 1
  ) {
    return 0;
  }
  const found = getBuildingBandByEra(definition, bandEra);
  if (!found) {
    return 0;
  }
  const { band, bandIndex } = found;
  if (levelInBand > band.levelCount) {
    return 0;
  }
  const globalLevel = band.minLevel - 1 + levelInBand;
  if (globalLevel >= definition.maxLevel) {
    return 0;
  }
  const anchorCost = resolveBandAnchorCost(definition, bandIndex);
  const rawCost = anchorCost * Math.pow(band.costMultiplier, levelInBand);
  if (!Number.isFinite(rawCost) || rawCost <= 0) {
    return 0;
  }
  return Math.round(rawCost);
}

/**
 * Resolves the Era-matched starting level for placing a NEW building instance in `currentEra`
 * (e.g., Stone lines start at Lv.1 in Stone, Lv.6 in Bronze, Lv.11 in Iron).
 */
export function getPlacementStartLevel(
  definition: Pick<BuildingDefinition, 'unlockEra' | 'era' | 'maxLevel' | 'skinBands'>,
  currentEra: CivilizationEra
): number {
  const unlockEra = definition.unlockEra ?? definition.era;
  if (!isEraUnlocked(currentEra, unlockEra)) {
    return 1;
  }
  const byEra = getBuildingBandByEra(definition, currentEra);
  if (byEra) {
    return Math.max(1, Math.min(definition.maxLevel, byEra.band.minLevel));
  }
  const bands = definition.skinBands;
  if (Array.isArray(bands) && bands.length > 0) {
    const last = bands[bands.length - 1];
    return Math.max(1, Math.min(definition.maxLevel, last.minLevel));
  }
  return 1;
}

/**
 * Computes gross Coins required to place a new building directly at `startLevel`
 * (`baseCost + sum(upgradeCost Lv.1 .. startLevel - 1)`).
 */
export function calculateGrossPlacementCost(
  definition: BuildingDefinition,
  startLevel: number
): number {
  const safeStart =
    typeof startLevel === 'number' && Number.isInteger(startLevel) && startLevel >= 1
      ? Math.min(startLevel, Math.max(1, definition.maxLevel))
      : 1;
  let total = definition.baseCost;
  for (let lv = 1; lv < safeStart; lv += 1) {
    total += calculateUpgradeCost(definition, lv);
  }
  return total;
}


/**
 * Pure calculation of the Coins required to upgrade a building from currentLevel to (currentLevel + 1).
 * Resolves `(bandEra, levelInBand)` from `definition.skinBands` when present, with safe fallback.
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

  const resolved = resolveBuildingBandAtLevel(definition, currentLevel);
  if (resolved) {
    return calculateUpgradeCostForBand(definition, resolved.bandEra, resolved.levelInBand);
  }

  // Fallback for minimal mock definitions without skinBands
  const rawCost = definition.baseCost * Math.pow(definition.upgradeCostMultiplier, currentLevel);
  if (!Number.isFinite(rawCost) || rawCost <= 0) {
    return 0;
  }

  return Math.round(rawCost);
}
