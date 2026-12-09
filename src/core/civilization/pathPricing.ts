/**
 * Pure Era-scaled Road/Path pricing rules for Focus Quest Civilization (P7.7 / P7.8a).
 * Zero UI/DOM/storage dependencies.
 */

import {
  CivilizationEra,
  isEraAtLeast,
} from './buildingTypes.ts';

export const PATH_UNIT_COST_BY_ERA: Readonly<Record<CivilizationEra, number>> = Object.freeze({
  STONE_AGE: 0,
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

/**
 * Paths unlock in Bronze Age (`BRONZE_AGE` and above).
 */
export function isPathEraUnlocked(era: CivilizationEra | unknown): boolean {
  return isEraAtLeast(era, 'BRONZE_AGE');
}

/**
 * Returns the Coin cost of placing one 1x1 Path tile in `era`.
 * Returns `0` when Paths are locked (`STONE_AGE`) or for unknown Eras.
 */
export function getPathUnitCost(era: CivilizationEra | unknown): number {
  if (!isPathEraUnlocked(era)) {
    return 0;
  }
  return PATH_UNIT_COST_BY_ERA[era as CivilizationEra] ?? 0;
}
