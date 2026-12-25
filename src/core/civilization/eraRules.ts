/**
 * Pure Era Rules & Advance Evaluator for Focus Quest Civilization.
 * Milestone ERA-3c: Unified building lines, simplified Coins + Focus minutes advance
 * requirements (2,200C + 480m for Bronze; 12,000C + 2,100m for Iron), and entryFloor = 1.
 */

import {
  BuildingDefinition,
  BuildingInstance,
  CIVILIZATION_ERAS,
  CivilizationEra,
  getEraIndex,
  isEraUnlocked,
} from './buildingTypes.ts';
import { getBuildingDefinition } from './buildingCatalog.ts';
import { VillagerLike, assignStaggeredGraceOnEraAdvance } from './villager.ts';
import {
  getBronzeVillagerRoleCounts,
  getClassicalVillagerRoleCounts,
  getIronVillagerRoleCounts,
  getMedievalVillagerRoleCounts,
  getRenaissanceVillagerRoleCounts,
  getIndustrialVillagerRoleCounts,
  getVillagerRoleCounts,
} from './villagerBuffs.ts';
import {
  AnyVillagerRole,
  VillagerRole,
  isBronzeVillagerRole,
  isClassicalVillagerRole,
  isIronVillagerRole,
  isMedievalVillagerRole,
  isRenaissanceVillagerRole,
  isIndustrialVillagerRole,
  isVillagerRole,
} from '../../ui/components/civilization/spriteRegistry.ts';
import { ConstructionJob, isBuildingUnderConstruction } from './jobs.ts';
import type { CivilizationState } from './civilizationState.ts';
import { AppError } from '../../types/errors.ts';
import {
  BRONZE_TO_IRON_ADVANCE_COINS,
  BRONZE_TO_IRON_ADVANCE_MINUTES,
  ERA_BAND_WIDTHS,
  ERA_COIN_BONUS_CAPS,
  ERA_O4_LANE_CAPS,
  EraO4LaneCaps,
} from './constants.ts';

function isValidEraLocal(era: unknown): era is CivilizationEra {
  return typeof era === 'string' && CIVILIZATION_ERAS.includes(era as CivilizationEra);
}

export interface EraLevelRule {
  readonly era: CivilizationEra;
  readonly upgradeCap: number;
  readonly entryFloor: number;
  readonly provisional: boolean;
}

export interface EraAdvanceFeeRecord {
  readonly fromEra: CivilizationEra;
  readonly nextEra: CivilizationEra;
  readonly feeCoins: number;
  readonly minTotalFocusMinutes: number;
}

/**
 * Pure data table for Era Advance Coins & Focus-minute gates (PACE-2b · 10 transitions).
 * Era 6+ entries remain data-only until `ERA_CONFIG_TABLE[nextEra].implemented === true`.
 */
export const ERA_ADVANCE_FEE_DATA: Readonly<Partial<Record<CivilizationEra, EraAdvanceFeeRecord>>> =
  Object.freeze({
    STONE_AGE: Object.freeze({
      fromEra: 'STONE_AGE',
      nextEra: 'BRONZE_AGE',
      feeCoins: 1550,
      minTotalFocusMinutes: 420,
    }),
    BRONZE_AGE: Object.freeze({
      fromEra: 'BRONZE_AGE',
      nextEra: 'IRON_AGE',
      feeCoins: BRONZE_TO_IRON_ADVANCE_COINS,
      minTotalFocusMinutes: BRONZE_TO_IRON_ADVANCE_MINUTES,
    }),
    IRON_AGE: Object.freeze({
      fromEra: 'IRON_AGE',
      nextEra: 'CLASSICAL',
      feeCoins: 10400,
      minTotalFocusMinutes: 2340,
    }),
    CLASSICAL: Object.freeze({
      fromEra: 'CLASSICAL',
      nextEra: 'MEDIEVAL',
      feeCoins: 18500,
      minTotalFocusMinutes: 4200,
    }),
    MEDIEVAL: Object.freeze({
      fromEra: 'MEDIEVAL',
      nextEra: 'RENAISSANCE',
      feeCoins: 32000,
      minTotalFocusMinutes: 6780,
    }),
    RENAISSANCE: Object.freeze({
      fromEra: 'RENAISSANCE',
      nextEra: 'INDUSTRIAL',
      feeCoins: 58000,
      minTotalFocusMinutes: 10200,
    }),
    INDUSTRIAL: Object.freeze({
      fromEra: 'INDUSTRIAL',
      nextEra: 'ELECTRIC',
      feeCoins: 92500,
      minTotalFocusMinutes: 14820,
    }),
    ELECTRIC: Object.freeze({
      fromEra: 'ELECTRIC',
      nextEra: 'MODERN',
      feeCoins: 143000,
      minTotalFocusMinutes: 20640,
    }),
    MODERN: Object.freeze({
      fromEra: 'MODERN',
      nextEra: 'FUTURISTIC',
      feeCoins: 218000,
      minTotalFocusMinutes: 27720,
    }),
    FUTURISTIC: Object.freeze({
      fromEra: 'FUTURISTIC',
      nextEra: 'INTERPLANETARY',
      feeCoins: 327000,
      minTotalFocusMinutes: 36420,
    }),
  });

export interface EraConfigEntry extends EraLevelRule {
  readonly bandWidth: number;
  readonly coinBonusCap: number;
  readonly o4Caps: EraO4LaneCaps;
  readonly implemented: boolean;
  readonly advanceData: EraAdvanceFeeRecord | null;
}

const IMPLEMENTED_ERAS: ReadonlySet<CivilizationEra> = new Set([
  'STONE_AGE',
  'BRONZE_AGE',
  'IRON_AGE',
  'CLASSICAL',
  'MEDIEVAL',
  'RENAISSANCE',
  'INDUSTRIAL',
]);

export const ERA_CONFIG_TABLE: Readonly<Record<CivilizationEra, EraConfigEntry>> = (() => {
  let cumulativeCap = 0;
  const record: Partial<Record<CivilizationEra, EraConfigEntry>> = {};
  for (const era of CIVILIZATION_ERAS) {
    const bandWidth = ERA_BAND_WIDTHS[era];
    cumulativeCap += bandWidth;
    const implemented = IMPLEMENTED_ERAS.has(era);
    record[era] = Object.freeze({
      era,
      bandWidth,
      upgradeCap: cumulativeCap,
      entryFloor: 1,
      provisional: !implemented,
      implemented,
      coinBonusCap: ERA_COIN_BONUS_CAPS[era],
      o4Caps: ERA_O4_LANE_CAPS[era],
      advanceData: ERA_ADVANCE_FEE_DATA[era] ?? null,
    });
  }
  return Object.freeze(record as Record<CivilizationEra, EraConfigEntry>);
})();

export const ERA_LEVEL_RULES: Readonly<Record<CivilizationEra, EraLevelRule>> = (() => {
  const rules: Partial<Record<CivilizationEra, EraLevelRule>> = {};
  for (const era of CIVILIZATION_ERAS) {
    const cfg = ERA_CONFIG_TABLE[era];
    rules[era] = Object.freeze({
      era: cfg.era,
      upgradeCap: cfg.upgradeCap,
      entryFloor: cfg.entryFloor,
      provisional: cfg.provisional,
    });
  }
  return Object.freeze(rules as Record<CivilizationEra, EraLevelRule>);
})();

/** Returns true only for Eras whose gameplay content is implemented & playable. */
export function isEraImplemented(era: CivilizationEra | unknown): boolean {
  if (!isValidEraLocal(era)) return false;
  return ERA_CONFIG_TABLE[era].implemented;
}

export interface EraAdvanceBuildingRequirement {
  readonly definitionId: string;
  readonly minCount: number;
  readonly minLevel: number;
}

export interface EraAdvanceVillagerRequirement {
  readonly role: AnyVillagerRole;
  readonly minCount: number;
}

export interface EraAdvanceRequirements {
  readonly fromEra: CivilizationEra;
  readonly nextEra: CivilizationEra;
  readonly minPlayerLevel: number;
  readonly minTotalFocusMinutes: number;
  readonly minLandExpansions: number;
  readonly feeCoins: number;
  readonly buildingRequirements: readonly EraAdvanceBuildingRequirement[];
  readonly villagerRequirements: readonly EraAdvanceVillagerRequirement[];
}

function makeSimpleAdvanceRequirements(fee: EraAdvanceFeeRecord): EraAdvanceRequirements {
  return Object.freeze({
    fromEra: fee.fromEra,
    nextEra: fee.nextEra,
    minPlayerLevel: 1,
    minTotalFocusMinutes: fee.minTotalFocusMinutes,
    minLandExpansions: 0,
    feeCoins: fee.feeCoins,
    buildingRequirements: Object.freeze([]),
    villagerRequirements: Object.freeze([]),
  });
}

export const STONE_TO_BRONZE_ADVANCE_REQUIREMENTS: EraAdvanceRequirements =
  makeSimpleAdvanceRequirements(ERA_ADVANCE_FEE_DATA.STONE_AGE!);

export const BRONZE_TO_IRON_ADVANCE_REQUIREMENTS: EraAdvanceRequirements =
  makeSimpleAdvanceRequirements(ERA_ADVANCE_FEE_DATA.BRONZE_AGE!);

const ERA_ADVANCE_REQUIREMENTS_MAP: Readonly<Partial<Record<CivilizationEra, EraAdvanceRequirements>>> =
  Object.freeze({
    STONE_AGE: STONE_TO_BRONZE_ADVANCE_REQUIREMENTS,
    BRONZE_AGE: BRONZE_TO_IRON_ADVANCE_REQUIREMENTS,
    IRON_AGE: makeSimpleAdvanceRequirements(ERA_ADVANCE_FEE_DATA.IRON_AGE!),
    CLASSICAL: makeSimpleAdvanceRequirements(ERA_ADVANCE_FEE_DATA.CLASSICAL!),
    MEDIEVAL: makeSimpleAdvanceRequirements(ERA_ADVANCE_FEE_DATA.MEDIEVAL!),
    RENAISSANCE: makeSimpleAdvanceRequirements(ERA_ADVANCE_FEE_DATA.RENAISSANCE!),
    INDUSTRIAL: makeSimpleAdvanceRequirements(ERA_ADVANCE_FEE_DATA.INDUSTRIAL!),
    ELECTRIC: makeSimpleAdvanceRequirements(ERA_ADVANCE_FEE_DATA.ELECTRIC!),
    MODERN: makeSimpleAdvanceRequirements(ERA_ADVANCE_FEE_DATA.MODERN!),
    FUTURISTIC: makeSimpleAdvanceRequirements(ERA_ADVANCE_FEE_DATA.FUTURISTIC!),
  });

export type EraAdvanceCheckId =
  | `building:${string}`
  | `villager:${AnyVillagerRole}`
  | 'land_expansions'
  | 'player_level'
  | 'total_focus_minutes'
  | 'fee_coins';

export interface EraAdvanceCheckItem {
  readonly id: EraAdvanceCheckId;
  readonly current: number;
  readonly required: number;
  readonly met: boolean;
}

export interface EvaluateEraAdvanceInput {
  readonly era: CivilizationEra | unknown;
  readonly buildings: readonly BuildingInstance[] | null | undefined;
  readonly villagers?: readonly VillagerLike[] | null;
  readonly jobs?: readonly ConstructionJob[] | null;
  readonly founderRole?: VillagerRole | null;
  readonly founderRetired?: boolean | null;
  readonly landExpansions?: number;
  readonly playerLevel: number;
  readonly totalFocusMinutes: number;
  readonly coins: number;
  readonly inventoryRefundCoins?: number;
}

export interface EraAdvanceEvaluation {
  readonly nextEra: CivilizationEra | null;
  readonly eligible: boolean;
  readonly feeCoins: number;
  readonly checks: readonly EraAdvanceCheckItem[];
}

/**
 * Returns the maximum building level permitted during `era`.
 * Falls back safely to STONE_AGE cap (5) on invalid/unknown input.
 */
export function getEraUpgradeCap(era: CivilizationEra | unknown): number {
  if (isValidEraLocal(era)) {
    return ERA_CONFIG_TABLE[era].upgradeCap;
  }
  return ERA_CONFIG_TABLE.STONE_AGE.upgradeCap;
}

/**
 * Returns the maximum cumulative Focus CoinBonus fraction allowed during `era`
 * from the 11-Era `ERA_CONFIG_TABLE` (e.g. +150% Stone, +250% Bronze, +350% Iron, +475% Classical...).
 * Falls back safely to STONE_AGE cap (1.5) only on invalid/unknown input.
 */
export function getEraCoinBonusCap(era: CivilizationEra | unknown): number {
  if (isValidEraLocal(era)) {
    return ERA_CONFIG_TABLE[era].coinBonusCap;
  }
  return ERA_CONFIG_TABLE.STONE_AGE.coinBonusCap;
}

/**
 * Returns the effective max upgrade level of `definition` under `era`:
 * 1. If `definition.maxLevelByEra[era]` is defined and > 0, returns that exact cap (clamped to definition.maxLevel).
 * 2. If `era` precedes `definition.unlockEra` (so `maxLevelByEra[era] === 0`), falls back to the
 *    building's initial unlock-era max level (clamped >= 1) so upgrade evaluators report `ERA_LOCKED`
 *    rather than `BUILDING_MAX_LEVEL`.
 * 3. If `era` is unlocked beyond the highest defined `maxLevelByEra` key, resolves the latest defined
 *    Era `<= era` via `CIVILIZATION_ERAS` index rather than hardcoding `IRON_AGE`.
 * 4. Otherwise falls back to `min(definition.maxLevel, getEraUpgradeCap(era))`.
 */
export function getEffectiveMaxLevel(
  definition:
    | (Pick<BuildingDefinition, 'maxLevel' | 'maxLevelByEra' | 'unlockEra'> & {
        readonly era?: CivilizationEra;
      })
    | undefined,
  era: CivilizationEra | unknown
): number {
  const cap = getEraUpgradeCap(era);
  if (
    !definition ||
    typeof definition.maxLevel !== 'number' ||
    !Number.isFinite(definition.maxLevel) ||
    definition.maxLevel < 1
  ) {
    return Math.max(1, cap);
  }

  if (definition.maxLevelByEra && isValidEraLocal(era)) {
    const byEra = definition.maxLevelByEra[era];
    if (typeof byEra === 'number' && Number.isFinite(byEra) && byEra > 0) {
      return Math.max(1, Math.min(Math.floor(byEra), Math.floor(definition.maxLevel)));
    }
    const unlockEra = definition.unlockEra ?? definition.era;
    if (unlockEra && !isEraUnlocked(era, unlockEra)) {
      const unlockMax = definition.maxLevelByEra[unlockEra];
      if (typeof unlockMax === 'number' && Number.isFinite(unlockMax) && unlockMax > 0) {
        return Math.max(1, Math.floor(unlockMax));
      }
      return 1;
    }
    const eraIdx = getEraIndex(era);
    for (let idx = eraIdx - 1; idx >= 0; idx -= 1) {
      const candidateEra = CIVILIZATION_ERAS[idx];
      const candidateMax = definition.maxLevelByEra[candidateEra];
      if (typeof candidateMax === 'number' && Number.isFinite(candidateMax) && candidateMax > 0) {
        return Math.max(1, Math.min(Math.floor(candidateMax), Math.floor(definition.maxLevel)));
      }
    }
  }

  return Math.max(1, Math.min(Math.floor(definition.maxLevel), cap));
}

/**
 * Retrieves the advance requirements out of `era`, or null when no playable next Era is implemented yet.
 */
export function getEraAdvanceRequirements(
  era: CivilizationEra | unknown
): EraAdvanceRequirements | null {
  if (!isValidEraLocal(era) || !isEraImplemented(era)) {
    return null;
  }
  const req = ERA_ADVANCE_REQUIREMENTS_MAP[era];
  if (!req || !isEraImplemented(req.nextEra)) {
    return null;
  }
  return req;
}

/**
 * Computes the entry level of a carried-over building upon entering `era`:
 * max(carriedLevel, era.entryFloor), clamped to [1, getEraUpgradeCap(era)].
 */
export function getEntryLevel(era: CivilizationEra | unknown, carriedLevel: number): number {
  const validEra: CivilizationEra = isValidEraLocal(era) ? era : 'STONE_AGE';
  const rule = ERA_CONFIG_TABLE[validEra];
  const safeCarried =
    typeof carriedLevel === 'number' && Number.isFinite(carriedLevel)
      ? Math.floor(carriedLevel)
      : 1;
  const floored = Math.max(safeCarried, rule.entryFloor);
  return Math.max(1, Math.min(floored, rule.upgradeCap));
}

function toNonNegativeFinite(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return value;
}

function countBuildingsMeetingFloor(
  buildings: readonly BuildingInstance[],
  definitionId: string,
  minLevel: number,
  era: CivilizationEra,
  jobs?: readonly ConstructionJob[] | null
): number {
  const def = getBuildingDefinition(definitionId);
  if (!def || !isEraUnlocked(era, def.unlockEra ?? def.era)) {
    return 0;
  }
  let count = 0;
  for (const b of buildings) {
    if (
      b &&
      typeof b === 'object' &&
      b.definitionId === definitionId &&
      !isBuildingUnderConstruction(b.id, jobs) &&
      typeof b.level === 'number' &&
      Number.isInteger(b.level) &&
      b.level >= minLevel
    ) {
      count += 1;
    }
  }
  return count;
}

/**
 * Pure evaluator for Era advance readiness.
 * Never mutates inputs, never deducts Coins, and handles malformed/null values safely.
 */
export function evaluateEraAdvance(input: EvaluateEraAdvanceInput | null | undefined): EraAdvanceEvaluation {
  if (!input || typeof input !== 'object') {
    return {
      nextEra: null,
      eligible: false,
      feeCoins: 0,
      checks: [],
    };
  }

  const req = getEraAdvanceRequirements(input.era);
  if (!req) {
    return {
      nextEra: null,
      eligible: false,
      feeCoins: 0,
      checks: [],
    };
  }

  const validEra = input.era as CivilizationEra;
  const safeBuildings = Array.isArray(input.buildings) ? input.buildings : [];
  const safeJobs = Array.isArray(input.jobs) ? input.jobs : null;
  const roleCounts = getVillagerRoleCounts(input.villagers, input.founderRole, input.founderRetired);
  const bronzeRoleCounts = getBronzeVillagerRoleCounts(input.villagers);
  const ironRoleCounts = getIronVillagerRoleCounts(input.villagers);
  const classicalRoleCounts = getClassicalVillagerRoleCounts(input.villagers);
  const medievalRoleCounts = getMedievalVillagerRoleCounts(input.villagers);
  const renaissanceRoleCounts = getRenaissanceVillagerRoleCounts(input.villagers);
  const industrialRoleCounts = getIndustrialVillagerRoleCounts(input.villagers);
  const safeLandExpansions = Math.floor(toNonNegativeFinite(input.landExpansions ?? 0));
  const safeLevel = Math.floor(toNonNegativeFinite(input.playerLevel));
  const safeMinutes = toNonNegativeFinite(input.totalFocusMinutes);
  const safeCoins = toNonNegativeFinite(input.coins);
  const safeRefundCoins = toNonNegativeFinite(input.inventoryRefundCoins ?? 0);
  const availableFeeCoins = safeCoins + safeRefundCoins;

  const checks: EraAdvanceCheckItem[] = [];

  for (const bReq of req.buildingRequirements) {
    const matchingCount = countBuildingsMeetingFloor(
      safeBuildings,
      bReq.definitionId,
      Math.max(1, bReq.minLevel),
      validEra,
      safeJobs
    );

    checks.push({
      id: `building:${bReq.definitionId}`,
      current: matchingCount,
      required: bReq.minCount,
      met: matchingCount >= bReq.minCount,
    });
  }

  for (const vReq of req.villagerRequirements) {
    const currentCount = isVillagerRole(vReq.role)
      ? roleCounts[vReq.role]
      : isBronzeVillagerRole(vReq.role)
      ? bronzeRoleCounts[vReq.role]
      : isIronVillagerRole(vReq.role)
      ? ironRoleCounts[vReq.role]
      : isClassicalVillagerRole(vReq.role)
      ? classicalRoleCounts[vReq.role]
      : isMedievalVillagerRole(vReq.role)
      ? medievalRoleCounts[vReq.role]
      : isRenaissanceVillagerRole(vReq.role)
      ? renaissanceRoleCounts[vReq.role]
      : isIndustrialVillagerRole(vReq.role)
      ? industrialRoleCounts[vReq.role]
      : 0;
    checks.push({
      id: `villager:${vReq.role}`,
      current: currentCount,
      required: vReq.minCount,
      met: currentCount >= vReq.minCount,
    });
  }

  if (req.minLandExpansions > 0) {
    checks.push({
      id: 'land_expansions',
      current: safeLandExpansions,
      required: req.minLandExpansions,
      met: safeLandExpansions >= req.minLandExpansions,
    });
  }

  if (req.minPlayerLevel > 1) {
    checks.push({
      id: 'player_level',
      current: safeLevel,
      required: req.minPlayerLevel,
      met: safeLevel >= req.minPlayerLevel,
    });
  }

  checks.push({
    id: 'total_focus_minutes',
    current: safeMinutes,
    required: req.minTotalFocusMinutes,
    met: safeMinutes >= req.minTotalFocusMinutes,
  });

  checks.push({
    id: 'fee_coins',
    current: availableFeeCoins,
    required: req.feeCoins,
    met: availableFeeCoins >= req.feeCoins,
  });

  const eligible = checks.every((c) => c.met);

  return {
    nextEra: req.nextEra,
    eligible,
    feeCoins: req.feeCoins,
    checks,
  };
}

/**
 * Returns the immediate sequential next Era after `era`, or null if invalid or final Era.
 */
export function getNextEra(era: CivilizationEra | unknown): CivilizationEra | null {
  if (!isValidEraLocal(era)) {
    return null;
  }
  const idx = CIVILIZATION_ERAS.indexOf(era);
  if (idx < 0 || idx + 1 >= CIVILIZATION_ERAS.length) {
    return null;
  }
  return CIVILIZATION_ERAS[idx + 1];
}

/**
 * Pure, deterministic Era transition helper for CivilizationState.
 * Validates sequential fromEra -> targetEra transition and current state.era,
 * updates `era` and `eraAdvancedAtMinutes[targetEra]`, and transitions all active prior-Era
 * villagers (and Founder) into staggered Elder grace anchored at `completedFocusMinutes`.
 */
export function applyEraAdvance(
  state: CivilizationState,
  fromEra: CivilizationEra,
  targetEra: CivilizationEra,
  completedFocusMinutes: number = 0
): CivilizationState {
  if (!isValidEraLocal(fromEra) || !isEraImplemented(fromEra)) {
    throw new AppError('ERA_FROM_MISMATCH', `Invalid source Era ("${String(fromEra)}").`, {
      fromEra: String(fromEra),
      currentEra: state && typeof state === 'object' ? String(state.era) : '',
    });
  }

  const expectedNext = getNextEra(fromEra);
  if (
    !isValidEraLocal(targetEra) ||
    !isEraImplemented(targetEra) ||
    !expectedNext ||
    targetEra !== expectedNext
  ) {
    throw new AppError('ERA_TARGET_INVALID', `Invalid target Era ("${String(targetEra)}").`, {
      targetEra: String(targetEra),
    });
  }

  if (!state || typeof state !== 'object' || !isValidEraLocal(state.era)) {
    throw new AppError('ERA_FROM_MISMATCH', 'Invalid current civilization Era.', {
      fromEra,
      currentEra: state && typeof state === 'object' ? String((state as { era?: unknown }).era) : '',
    });
  }

  if (state.era === targetEra || getEraIndex(state.era) >= getEraIndex(targetEra)) {
    throw new AppError(
      'ERA_ALREADY_ADVANCED',
      `Settlement has already advanced to ${state.era}.`,
      { currentEra: state.era }
    );
  }

  if (state.era !== fromEra) {
    throw new AppError(
      'ERA_FROM_MISMATCH',
      `Source Era mismatch (expected ${fromEra}, current: ${state.era}).`,
      { fromEra, currentEra: state.era }
    );
  }

  const nextState: CivilizationState = {
    ...state,
    era: targetEra,
  };
  return assignStaggeredGraceOnEraAdvance(nextState, targetEra, completedFocusMinutes);
}

