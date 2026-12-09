/**
 * Migration v11: Shop Inventory, Path Tiles & Client Transaction Ledger (`schema v11` / `civ schemaVersion 6`).
 * Milestone P7.8a (SHOP-1):
 *
 * Guarantees:
 * - Idempotency: skips if SCHEMA_VERSION >= 11.
 * - Preserves 100% of v10 CivilizationState fields (`buildings`, `villagers`, `jobs`, `grid`,
 *   `recruitedHistory`, `founderRole`, `founderRetired`, `founderLifecycle`, `eraAdvancedAtMinutes`,
 *   `recentRetirements`, `era`).
 * - Defaults `inventory: []`, `paths: []`, `processedClientTxIds: []` when missing.
 * - Sets `schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION` (`6`).
 * - Clears any leftover `fq_build_draft` key from chrome.storage.local.
 * - Leaves Economy, DailyStats, Quests, Awards, Profiles, Settings, and SkyClock untouched.
 */

import { Migration } from './types.ts';
import { IStorageAdapter } from '../storageInterface.ts';
import { STORAGE_KEYS } from '../storageKeys.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  CivilizationState,
  createInitialCivilizationState,
  sanitizeCivilizationState,
} from '../../core/civilization/civilizationState.ts';

export const v11_shopInventoryAndPathsSchema: Migration = {
  version: 11,
  description: 'P7.8a Shop Inventory, Path tiles, and ClientTxId ring buffer (civ v6)',
  async up(storage: IStorageAdapter): Promise<void> {
    const existingVersion = await storage.get<number>(STORAGE_KEYS.SCHEMA_VERSION);
    if (typeof existingVersion === 'number' && existingVersion >= 11) {
      return;
    }

    const rawCiv = await storage.get<unknown>(STORAGE_KEYS.CIVILIZATION);
    const sanitized = sanitizeCivilizationState(rawCiv);

    let nextCiv: CivilizationState;
    if (sanitized) {
      const candidate: CivilizationState = {
        ...sanitized,
        schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
        inventory: Array.isArray(sanitized.inventory) ? sanitized.inventory : [],
        paths: Array.isArray(sanitized.paths) ? sanitized.paths : [],
        processedClientTxIds: Array.isArray(sanitized.processedClientTxIds)
          ? sanitized.processedClientTxIds
          : [],
      };
      nextCiv = sanitizeCivilizationState(candidate) ?? createInitialCivilizationState();
    } else {
      nextCiv = createInitialCivilizationState();
    }

    await storage.setMultiple({
      [STORAGE_KEYS.SCHEMA_VERSION]: 11,
      [STORAGE_KEYS.CIVILIZATION]: nextCiv,
    });
    await storage.remove(STORAGE_KEYS.BUILD_DRAFT);
  },
};
