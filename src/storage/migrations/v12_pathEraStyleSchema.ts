/**
 * Migration v12: Path Era Style Locking (`schema v12` / `civ schemaVersion 7`).
 * Milestone P7.9 (PATH-1):
 *
 * Guarantees:
 * - Idempotency: skips if SCHEMA_VERSION >= 12.
 * - Preserves 100% of v11 CivilizationState fields (`buildings`, `villagers`, `jobs`, `grid`,
 *   `recruitedHistory`, `founderRole`, `founderRetired`, `founderLifecycle`, `eraAdvancedAtMinutes`,
 *   `recentRetirements`, `inventory`, `processedClientTxIds`, `era`).
 * - Backfills `era` on any `paths[]` entry lacking `era` using `civ.era` (or `'BRONZE_AGE'` if Stone).
 * - Sets `schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION` (`7`).
 * - Leaves Economy, DailyStats, Quests, Awards, Profiles, Settings, and SkyClock untouched.
 */

import { Migration } from './types.ts';
import { IStorageAdapter } from '../storageInterface.ts';
import { STORAGE_KEYS } from '../storageKeys.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  CivilizationState,
  createInitialCivilizationState,
  isValidEra,
  sanitizeCivilizationState,
} from '../../core/civilization/civilizationState.ts';
import { CivilizationEra, PathTileRecord } from '../../core/civilization/buildingTypes.ts';
import { isPathEraUnlocked } from '../../core/civilization/pathPricing.ts';

export const v12_pathEraStyleSchema: Migration = {
  version: 12,
  description: 'P7.9 Path Era style locking normalization (civ v7)',
  async up(storage: IStorageAdapter): Promise<void> {
    const existingVersion = await storage.get<number>(STORAGE_KEYS.SCHEMA_VERSION);
    if (typeof existingVersion === 'number' && existingVersion >= 12) {
      return;
    }

    const rawCiv = await storage.get<unknown>(STORAGE_KEYS.CIVILIZATION);
    const sanitized = sanitizeCivilizationState(rawCiv);

    let nextCiv: CivilizationState;
    if (sanitized) {
      const fallbackPathEra: CivilizationEra = isPathEraUnlocked(sanitized.era)
        ? sanitized.era
        : 'BRONZE_AGE';
      const normalizedPaths: PathTileRecord[] = Array.isArray(sanitized.paths)
        ? sanitized.paths.map((tile) => ({
            ...tile,
            era:
              tile.era && isValidEra(tile.era) && isPathEraUnlocked(tile.era)
                ? tile.era
                : fallbackPathEra,
          }))
        : [];

      const candidate: CivilizationState = {
        ...sanitized,
        schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
        inventory: Array.isArray(sanitized.inventory) ? sanitized.inventory : [],
        paths: normalizedPaths,
        processedClientTxIds: Array.isArray(sanitized.processedClientTxIds)
          ? sanitized.processedClientTxIds
          : [],
      };
      nextCiv = sanitizeCivilizationState(candidate) ?? createInitialCivilizationState();
    } else {
      nextCiv = createInitialCivilizationState();
    }

    await storage.setMultiple({
      [STORAGE_KEYS.SCHEMA_VERSION]: 12,
      [STORAGE_KEYS.CIVILIZATION]: nextCiv,
    });
  },
};
