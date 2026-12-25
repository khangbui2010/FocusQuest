/**
 * Building domain types for Focus Quest Civilization Engine.
 * Milestone ERA-3a: Unified Multi-Era Building Lines & Multi-Effect Model.
 *
 * Pure domain definitions: zero UI, zero DOM, zero external runtime dependencies.
 */

import { GridCoordinate, BuildingFootprint } from './types.ts';

/** Historical / technological progression era (11 canonical Eras) */
export type CivilizationEra =
  | 'STONE_AGE'
  | 'BRONZE_AGE'
  | 'IRON_AGE'
  | 'CLASSICAL'
  | 'MEDIEVAL'
  | 'RENAISSANCE'
  | 'INDUSTRIAL'
  | 'ELECTRIC'
  | 'MODERN'
  | 'FUTURISTIC'
  | 'INTERPLANETARY';

/** Ordered list of all 11 canonical historical & technological progression eras */
export const CIVILIZATION_ERAS: readonly CivilizationEra[] = [
  'STONE_AGE',
  'BRONZE_AGE',
  'IRON_AGE',
  'CLASSICAL',
  'MEDIEVAL',
  'RENAISSANCE',
  'INDUSTRIAL',
  'ELECTRIC',
  'MODERN',
  'FUTURISTIC',
  'INTERPLANETARY',
] as const;

/** Defensive normalizer mapping legacy 'EARLY_MODERN' Era 8 key to 'ELECTRIC' */
export function normalizeLegacyEra(era: unknown): unknown {
  return era === 'EARLY_MODERN' ? 'ELECTRIC' : era;
}

/** Return 0-indexed ranking of an era (-1 if unknown) */
export function getEraIndex(era: CivilizationEra | unknown): number {
  if (typeof era !== 'string') return -1;
  return CIVILIZATION_ERAS.indexOf(era as CivilizationEra);
}

/** Check if currentEra meets or exceeds targetEra in canonical 11-Era progression */
export function isEraAtLeast(
  currentEra: CivilizationEra | unknown,
  targetEra: CivilizationEra | unknown
): boolean {
  const currentIdx = getEraIndex(currentEra);
  const targetIdx = getEraIndex(targetEra);
  return currentIdx !== -1 && targetIdx !== -1 && currentIdx >= targetIdx;
}

/** Check if current era meets or exceeds required era (optional requiredEra -> true) */
export function isEraUnlocked(currentEra: CivilizationEra, requiredEra?: CivilizationEra): boolean {
  if (!requiredEra) return true;
  return isEraAtLeast(currentEra, requiredEra);
}

/** High-level functional category of a building */
export type BuildingCategory = 'DECORATIVE' | 'FOCUS_SUPPORT' | 'ECONOMY_EFFECT';

/** Canonical identifiers for the unified building lines (10 base + Classical + Medieval + Renaissance) */
export type UnifiedLineId =
  | 'line_provisions'
  | 'line_dwelling'
  | 'line_wisdom'
  | 'line_hearth'
  | 'line_monument'
  | 'line_survey'
  | 'line_workshop'
  | 'line_council'
  | 'line_aqueduct'
  | 'line_guildhouse'
  | 'line_amphitheater'
  | 'line_academy'
  | 'line_windmill'
  | 'line_keep'
  | 'line_printing_press'
  | 'line_observatory'
  | 'line_rail_depot'
  | 'line_conservatory';

/** All 12 civilization effect lanes across unified buildings & villagers */
export type EffectLane =
  | 'COIN_BONUS'
  | 'VILLAGER_CAPACITY'
  | 'UPGRADE_COST_DISCOUNT'
  | 'BUILD_COST_DISCOUNT'
  | 'LAND_COST_DISCOUNT'
  | 'RECRUIT_COST_DISCOUNT'
  | 'BUILD_TIME_REDUCTION'
  | 'UPGRADE_TIME_REDUCTION'
  | 'EXPAND_TIME_REDUCTION'
  | 'ACTIVE_JOB_SLOTS'
  | 'ALL_JOB_TIME_REDUCTION'
  | 'IRON_HEAVY_UPGRADE_DISCOUNT';

/** Skin band tier matching visual evolution across building level ranges (extensible across 11 Eras) */
export type SkinBandId = string;

/** Multi-effect curve definition active from Lv.1..maxLevel */
export interface LineEffectDefinition {
  readonly lane: EffectLane;
  readonly isPrimary: boolean;
  /** Per-level marginal increment (index 0 = Lv.1, index k = Lv.(k+1)); cumulative = sum[0..level-1] */
  readonly ratesByLevel: readonly number[];
  readonly labelKey: string;
}

/** Visual, cost, and effect band for a building level range in a given Era */
export interface SkinBandSpec {
  readonly bandId: SkinBandId;
  /** Optional decoupled visual skin ID allowing 2-Era / 1-skin pooling (Era 7–11) */
  readonly visualSkinId?: string;
  readonly era: CivilizationEra;
  readonly minLevel: number;
  readonly maxLevel: number;
  readonly levelCount: number;
  readonly costMultiplier: number;
  readonly bandBaseCost?: number;
  /** Marks heavy-tier band for Iron Heavy Upgrade Discount & crew rules */
  readonly isHeavyBand?: boolean;
  readonly effectsByLane?: Readonly<Partial<Record<EffectLane, readonly number[]>>>;
  readonly nameKey: string;
  readonly descKey: string;
  readonly spriteId: string;
}

/** Alias highlighting that each SkinBandSpec doubles as a self-contained Era band spec */
export type EraBandSpec = SkinBandSpec;

/** Functional feature/stat unlock threshold tied to a building level */
export interface FunctionalUnlockSpec {
  readonly level: number;
  readonly kind: 'FOCUS_FEATURE_UNLOCK' | 'FOCUS_STAT_UNLOCK';
  readonly unlockId: string;
}

/**
 * Discriminated union of legacy/functional building effects.
 * Additive, extensible, type-safe:
 * - COIN_BONUS: Additive coin multiplier bonus applied exclusively to Focus session rewards.
 *               (Zero idle production, zero passive generation).
 * - FOCUS_FEATURE_UNLOCK: Unlocks a focus tool or milestone preset.
 * - FOCUS_STAT_UNLOCK: Unlocks an advanced focus statistic or metric view.
 */
export type BuildingEffect =
  | {
      readonly type: 'COIN_BONUS';
      /** Additive fraction per level, e.g. 0.02 = +2% additive bonus per level */
      readonly rate: number;
    }
  | {
      readonly type: 'FOCUS_FEATURE_UNLOCK';
      readonly featureId: string;
    }
  | {
      readonly type: 'FOCUS_STAT_UNLOCK';
      readonly statId: string;
    };

/** Criteria required before a player can construct or unlock this building */
export interface BuildingUnlockRequirements {
  /** Minimum player progression level (from PlayerEconomy.level) */
  readonly minPlayerLevel: number;
  /** Minimum lifetime focus minutes worked */
  readonly minTotalFocusMinutes: number;
  /** Minimum era reached */
  readonly minEra?: CivilizationEra;
  /** Minimum total villagers (recruited + founder) required */
  readonly requiredVillagers?: number;
  /** Distinct villager roles required across village + founder */
  readonly requiredRoles?: readonly string[];
  /** Completed building definition IDs required on the map */
  readonly prerequisiteBuildingIds?: readonly string[];
}

/** Pixel coordinate anchor inside a building sprite (measured from sprite top-left, scaled for 16px tiles) */
export interface BuildingLightAnchorPx {
  readonly x: number;
  readonly y: number;
  readonly overflowTopPx?: number;
  readonly radiusTiles?: number;
}

/** Purely visual light source configuration emitted during dusk/evening/night (P8.1) */
export interface BuildingLightSourceSpec {
  readonly radiusTiles: number;
  readonly color: string;
  readonly intensity: number;
  readonly flicker: boolean;
  readonly activeFromPhase: 'dusk' | 'evening' | 'night';
  readonly scaleWithLevel: boolean;
  readonly requiresResidents?: boolean;
  readonly kind?: 'hearth' | 'torch' | 'window' | 'forge' | 'lamp';
  readonly minLevel?: number;
  readonly maxLevel?: number;
  readonly excludedLevelRanges?: readonly {
    readonly minLevel: number;
    readonly maxLevel: number;
  }[];
  readonly maxAnchorLevel?: number;
  readonly anchorPx?: BuildingLightAnchorPx;
  readonly bandAnchors?: readonly {
    readonly minLevel: number;
    readonly maxLevel: number;
    readonly radiusTiles?: number;
    readonly anchors: readonly BuildingLightAnchorPx[];
  }[];
}

/**
 * Immutable master template definition for a building type / unified building line.
 */
export interface BuildingDefinition {
  readonly id: string;
  readonly lineId?: UnifiedLineId;
  readonly name: string;
  readonly description: string;
  readonly era: CivilizationEra;
  readonly unlockEra?: CivilizationEra;
  readonly category: BuildingCategory;
  readonly footprint: BuildingFootprint;
  /** Base construction cost in Coins */
  readonly baseCost: number;
  /** Cost multiplier applied per upgrade level */
  readonly upgradeCostMultiplier: number;
  /** Maximum level this building can reach across all implemented eras */
  readonly maxLevel: number;
  /** Era-specific max building count limits */
  readonly buildLimitByEra?: Readonly<Partial<Record<CivilizationEra, number>>>;
  /** Era-specific max upgrade level limits */
  readonly maxLevelByEra?: Readonly<Partial<Record<CivilizationEra, number>>>;
  /** Placement job crew & duration in Focus seconds */
  readonly placeJob?: { readonly crew: number; readonly durationSeconds: number };
  /** Multi-effect definitions (1..3 lanes active from Lv.1) */
  readonly lineEffects?: readonly LineEffectDefinition[];
  /** Skin evolution bands across Stone / Bronze / Iron level ranges */
  readonly skinBands?: readonly SkinBandSpec[];
  /** Level-gated Focus presets & stats unlocks */
  readonly functionalUnlocks?: readonly FunctionalUnlockSpec[];
  /** Optional purely visual night-time light source specification */
  readonly lightSource?: BuildingLightSourceSpec;
  /** Requirements needed to unlock construction */
  readonly unlockRequirements: BuildingUnlockRequirements;
  /** Legacy / functional effects provided by this building */
  readonly effects: readonly BuildingEffect[];
  /** UI icon identifier */
  readonly iconIdentifier: string;
}

/**
 * Concrete instance of a building constructed on the player's map.
 * Does not clone definition fields; references definitionId.
 */
export interface BuildingInstance {
  readonly id: string;
  readonly definitionId: string;
  readonly position: GridCoordinate;
  readonly level: number;
  readonly placedAt: number;
  readonly totalCoinsSpent?: number;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

/** Reserved Inventory / Build Bar key for 1x1 Road/Path tiles */
export const PATH_ITEM_ID = 'path' as const;

export interface InventoryItemStack {
  readonly definitionId: UnifiedLineId | typeof PATH_ITEM_ID | string;
  readonly purchasedEra: CivilizationEra;
  readonly startLevel: number;
  /** Exact per-unit paid Coins (array length === stack quantity). */
  readonly paidUnitCoins: readonly number[];
  /** Optional per-unit original Era preserved for returned tiles like Paths (length === paidUnitCoins.length). */
  readonly unitEras?: readonly CivilizationEra[];
  readonly lastPurchasedAt: number;
}

export interface PathTileRecord {
  readonly x: number;
  readonly y: number;
  /** Explicit 4-bit rail connection mask (`N=1, E=2, S=4, W=8`) controlling render topology (P7.9d). */
  readonly conn: number;
  /** Optional 4-bit manual disconnect lock mask (`blocked & conn === 0`); prevents brush auto-relink. */
  readonly blocked?: number;
  /** Historical Era style locked when purchased (P7.9); preserved across Era advances & returns to inventory. */
  readonly era?: CivilizationEra;
  readonly placedAt?: number;
  readonly paidCoins?: number;
}

export interface DraftBuildingGhost {
  readonly ghostId: string;
  readonly definitionId: string;
  readonly position: GridCoordinate;
  readonly createdAt: number;
}

export interface DraftPathTile extends GridCoordinate {
  readonly conn: number;
  readonly blocked?: number;
  readonly era?: CivilizationEra;
  readonly strokeId?: string;
  readonly createdAt?: number;
}

export interface BuildDraftState {
  readonly schemaVersion: 1;
  readonly era: CivilizationEra;
  readonly selectedItemKey: string | null;
  readonly ghosts: readonly DraftBuildingGhost[];
  readonly draftPaths?: readonly DraftPathTile[];
  readonly updatedAt: number;
}

export interface PurchaseItemSpec {
  readonly definitionId: string;
  readonly position: GridCoordinate;
}

export interface PathPlacementSpec {
  readonly x: number;
  readonly y: number;
  readonly conn: number;
  readonly blocked?: number;
}

export interface PathConnectionEdgeSpec {
  readonly coordA: GridCoordinate;
  readonly coordB: GridCoordinate;
  readonly connected: boolean;
}

