/**
 * Pure Era Rules & Advance Evaluator for Focus Quest Civilization.
 * Milestone ERA-3a: Supports `maxLevelByEra` on unified building lines.
 * (Chặng 3 / ERA-3c will simplify Era advance requirements & set Bronze entryFloor = 1).
 */

import {
  BuildingDefinition,
  BuildingInstance,
  CIVILIZATION_ERAS,
  CivilizationEra,
  isEraUnlocked,
} from './buildingTypes.ts';
import { getBuildingDefinition } from './buildingCatalog.ts';
import { BronzeVillager, IronVillager, Villager } from './villager.ts';
import {
  getBronzeVillagerRoleCounts,
  getIronVillagerRoleCounts,
  getVillagerRoleCounts,
} from './villagerBuffs.ts';
import {
  AnyVillagerRole,
  VillagerRole,
  isBronzeVillagerRole,
  isIronVillagerRole,
  isVillagerRole,
} from '../../ui/components/civilization/spriteRegistry.ts';
import { ConstructionJob, isBuildingUnderConstruction } from './jobs.ts';
import type { CivilizationState } from './civilizationState.ts';
import { AppError } from '../../types/errors.ts';
import {
  BRONZE_AGE_COIN_BONUS_CAP,
  IRON_AGE_COIN_BONUS_CAP,
  STONE_AGE_COIN_BONUS_CAP,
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

export const ERA_LEVEL_RULES: Readonly<Record<CivilizationEra, EraLevelRule>> = Object.freeze({
  STONE_AGE: Object.freeze({ era: 'STONE_AGE', upgradeCap: 5, entryFloor: 1, provisional: false }),
  BRONZE_AGE: Object.freeze({ era: 'BRONZE_AGE', upgradeCap: 10, entryFloor: 5, provisional: false }),
  IRON_AGE: Object.freeze({ era: 'IRON_AGE', upgradeCap: 15, entryFloor: 1, provisional: false }),
  // Provisional caps for unimplemented future eras:
  MEDIEVAL: Object.freeze({ era: 'MEDIEVAL', upgradeCap: 20, entryFloor: 1, provisional: true }),
  EARLY_MODERN: Object.freeze({ era: 'EARLY_MODERN', upgradeCap: 30, entryFloor: 1, provisional: true }),
  MODERN: Object.freeze({ era: 'MODERN', upgradeCap: 40, entryFloor: 1, provisional: true }),
  FUTURISTIC: Object.freeze({ era: 'FUTURISTIC', upgradeCap: 50, entryFloor: 1, provisional: true }),
  INTERPLANETARY: Object.freeze({ era: 'INTERPLANETARY', upgradeCap: 60, entryFloor: 1, provisional: true }),
});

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

export const STONE_TO_BRONZE_ADVANCE_REQUIREMENTS: EraAdvanceRequirements = Object.freeze({
  fromEra: 'STONE_AGE',
  nextEra: 'BRONZE_AGE',
  minPlayerLevel: 9,
  minTotalFocusMinutes: 500,
  minLandExpansions: 3,
  feeCoins: 500,
  buildingRequirements: Object.freeze([
    Object.freeze({ definitionId: 'line_hearth', minCount: 1, minLevel: 1 }),
    Object.freeze({ definitionId: 'line_monument', minCount: 1, minLevel: 1 }),
    Object.freeze({ definitionId: 'line_wisdom', minCount: 1, minLevel: 1 }),
    Object.freeze({ definitionId: 'line_dwelling', minCount: 1, minLevel: 5 }),
    Object.freeze({ definitionId: 'line_provisions', minCount: 4, minLevel: 5 }),
  ]),
  villagerRequirements: Object.freeze([
    Object.freeze({ role: 'crafter', minCount: 1 }),
    Object.freeze({ role: 'elder', minCount: 1 }),
    Object.freeze({ role: 'woodworker', minCount: 1 }),
  ]),
});

export const BRONZE_TO_IRON_ADVANCE_REQUIREMENTS: EraAdvanceRequirements = Object.freeze({
  fromEra: 'BRONZE_AGE',
  nextEra: 'IRON_AGE',
  minPlayerLevel: 27,
  minTotalFocusMinutes: 3600,
  minLandExpansions: 8,
  feeCoins: 2000,
  buildingRequirements: Object.freeze([
    Object.freeze({ definitionId: 'line_dwelling', minCount: 1, minLevel: 10 }),
    Object.freeze({ definitionId: 'line_wisdom', minCount: 2, minLevel: 10 }),
    Object.freeze({ definitionId: 'line_provisions', minCount: 4, minLevel: 10 }),
    Object.freeze({ definitionId: 'line_survey', minCount: 2, minLevel: 5 }),
    Object.freeze({ definitionId: 'line_workshop', minCount: 2, minLevel: 5 }),
    Object.freeze({ definitionId: 'line_council', minCount: 1, minLevel: 1 }),
  ]),
  villagerRequirements: Object.freeze([
    Object.freeze({ role: 'crafter', minCount: 1 }),
    Object.freeze({ role: 'elder', minCount: 1 }),
    Object.freeze({ role: 'woodworker', minCount: 1 }),
    Object.freeze({ role: 'smith', minCount: 1 }),
    Object.freeze({ role: 'merchant', minCount: 1 }),
    Object.freeze({ role: 'mason', minCount: 1 }),
  ]),
});

const ERA_ADVANCE_REQUIREMENTS_MAP: Readonly<Partial<Record<CivilizationEra, EraAdvanceRequirements>>> = {
  STONE_AGE: STONE_TO_BRONZE_ADVANCE_REQUIREMENTS,
  BRONZE_AGE: BRONZE_TO_IRON_ADVANCE_REQUIREMENTS,
};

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
  readonly villagers?: readonly Villager[] | null;
  readonly bronzeVillagers?: readonly BronzeVillager[] | null;
  readonly ironVillagers?: readonly IronVillager[] | null;
  readonly jobs?: readonly ConstructionJob[] | null;
  readonly founderRole?: VillagerRole | null;
  readonly landExpansions?: number;
  readonly playerLevel: number;
  readonly totalFocusMinutes: number;
  readonly coins: number;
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
    return ERA_LEVEL_RULES[era].upgradeCap;
  }
  return ERA_LEVEL_RULES.STONE_AGE.upgradeCap;
}

/**
 * Returns the maximum cumulative Focus CoinBonus fraction allowed during `era`
 * (e.g. +150% = 1.5 for STONE_AGE, +250% = 2.5 for BRONZE_AGE, +350% = 3.5 for IRON_AGE+).
 * Falls back safely to STONE_AGE_COIN_BONUS_CAP (1.5) on invalid/unknown input.
 */
export function getEraCoinBonusCap(era: CivilizationEra | unknown): number {
  if (!isValidEraLocal(era) || era === 'STONE_AGE') {
    return STONE_AGE_COIN_BONUS_CAP;
  }
  if (era === 'BRONZE_AGE') {
    return BRONZE_AGE_COIN_BONUS_CAP;
  }
  return IRON_AGE_COIN_BONUS_CAP;
}

/**
 * Returns the effective max upgrade level of `definition` under `era`:
 * 1. If `definition.maxLevelByEra[era]` is defined and > 0, returns that exact cap (clamped to definition.maxLevel).
 * 2. If `era` precedes `definition.unlockEra` (so `maxLevelByEra[era] === 0`), falls back to the
 *    building's initial unlock-era max level (clamped >= 1) so upgrade evaluators report `ERA_LOCKED`
 *    rather than `BUILDING_MAX_LEVEL`.
 * 3. Otherwise falls back to `min(definition.maxLevel, getEraUpgradeCap(era))`.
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
    // Future unimplemented eras beyond IRON_AGE preserve implemented maxLevel
    if (
      definition.maxLevelByEra.IRON_AGE &&
      Number.isFinite(definition.maxLevelByEra.IRON_AGE) &&
      definition.maxLevelByEra.IRON_AGE > 0
    ) {
      return Math.max(1, Math.min(Math.floor(definition.maxLevelByEra.IRON_AGE), Math.floor(definition.maxLevel)));
    }
  }

  return Math.max(1, Math.min(Math.floor(definition.maxLevel), cap));
}

/**
 * Retrieves the advance requirements out of `era`, or null when no next Era is defined yet.
 */
export function getEraAdvanceRequirements(
  era: CivilizationEra | unknown
): EraAdvanceRequirements | null {
  if (!isValidEraLocal(era)) {
    return null;
  }
  return ERA_ADVANCE_REQUIREMENTS_MAP[era] ?? null;
}

/**
 * Computes the entry level of a carried-over building upon entering `era`:
 * max(carriedLevel, era.entryFloor), clamped to [1, getEraUpgradeCap(era)].
 */
export function getEntryLevel(era: CivilizationEra | unknown, carriedLevel: number): number {
  const validEra: CivilizationEra = isValidEraLocal(era) ? era : 'STONE_AGE';
  const rule = ERA_LEVEL_RULES[validEra];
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
  const roleCounts = getVillagerRoleCounts(input.villagers, input.founderRole);
  const bronzeRoleCounts = getBronzeVillagerRoleCounts(input.bronzeVillagers);
  const ironRoleCounts = getIronVillagerRoleCounts(input.ironVillagers);
  const safeLandExpansions = Math.floor(toNonNegativeFinite(input.landExpansions ?? 0));
  const safeLevel = Math.floor(toNonNegativeFinite(input.playerLevel));
  const safeMinutes = toNonNegativeFinite(input.totalFocusMinutes);
  const safeCoins = toNonNegativeFinite(input.coins);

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
      : 0;
    checks.push({
      id: `villager:${vReq.role}`,
      current: currentCount,
      required: vReq.minCount,
      met: currentCount >= vReq.minCount,
    });
  }

  checks.push({
    id: 'land_expansions',
    current: safeLandExpansions,
    required: req.minLandExpansions,
    met: safeLandExpansions >= req.minLandExpansions,
  });

  checks.push({
    id: 'player_level',
    current: safeLevel,
    required: req.minPlayerLevel,
    met: safeLevel >= req.minPlayerLevel,
  });

  checks.push({
    id: 'total_focus_minutes',
    current: safeMinutes,
    required: req.minTotalFocusMinutes,
    met: safeMinutes >= req.minTotalFocusMinutes,
  });

  checks.push({
    id: 'fee_coins',
    current: safeCoins,
    required: req.feeCoins,
    met: safeCoins >= req.feeCoins,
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

function getEraIndex(era: CivilizationEra | unknown): number {
  if (!isValidEraLocal(era)) {
    return -1;
  }
  return CIVILIZATION_ERAS.indexOf(era);
}

/**
 * Pure, deterministic Era transition helper for CivilizationState.
 * Validates sequential fromEra -> targetEra transition and current state.era,
 * returning a shallow-copied CivilizationState with ONLY `era` updated.
 * Never mutates inputs, never touches buildings/grid/villagers/jobs/founderRole/lastUpdated,
 * and never calls Date.now() or Math.random().
 */
export function applyEraAdvance(
  state: CivilizationState,
  fromEra: CivilizationEra,
  targetEra: CivilizationEra
): CivilizationState {
  if (!isValidEraLocal(fromEra)) {
    throw new AppError('ERA_FROM_MISMATCH', `Invalid source Era ("${String(fromEra)}").`, {
      fromEra: String(fromEra),
      currentEra: state && typeof state === 'object' ? String(state.era) : '',
    });
  }

  const expectedNext = getNextEra(fromEra);
  if (!isValidEraLocal(targetEra) || !expectedNext || targetEra !== expectedNext) {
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

  return {
    ...state,
    era: targetEra,
  };
}
