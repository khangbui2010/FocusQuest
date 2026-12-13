/**
 * Migration v13: Rail Path Connection Topology (`schema v13` / `civ schemaVersion 8`).
 * Milestone P7.9d (RAIL-CODE Chặng B):
 *
 * Guarantees:
 * - Idempotency: skips if SCHEMA_VERSION >= 13.
 * - Preserves 100% of v12 CivilizationState fields & existing placed Path `era` & `paidCoins`.
 * - For any pre-v8 `paths[]` entry lacking explicit integer `conn`, computes 4-way cardinal
 *   adjacency (`computeLegacyAdjacentConnMask`) so previously built roads keep identical visuals.
 * - Preserves existing valid `conn` & `blocked` bits if already present (`civ.schemaVersion >= 8`),
 *   running non-destructive `sanitizeRailTopology` against unlocked non-building cells.
 * - Upgrades persisted `fq_build_draft.draftPaths` lacking `conn` (considering `placed ∪ draft`)
 *   so in-progress build drafts survive the extension update cleanly.
 * - Leaves Economy, DailyStats, Quests, Awards, Profiles, Settings, and SkyClock untouched.
 */

import { Migration } from './types.ts';
import { IStorageAdapter } from '../storageInterface.ts';
import { STORAGE_KEYS } from '../storageKeys.ts';
import {
  CivilizationState,
  createInitialCivilizationState,
  normalizeLegacyCivilizationEraFields,
  sanitizeCivilizationState,
} from '../../core/civilization/civilizationState.ts';
import { GridMap } from '../../core/civilization/gridMap.ts';
import { PathTileRecord } from '../../core/civilization/buildingTypes.ts';
import { sanitizeBuildDraftState } from '../../core/civilization/buildDraft.ts';
import {
  computeLegacyAdjacentConnMask,
  sanitizeRailTopology,
  toPathCoordKey,
} from '../../core/civilization/pathRules.ts';

function isValidBitmask(val: unknown): val is number {
  return typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 15;
}

export const v13_pathRailConnSchema: Migration = {
  version: 13,
  description: 'P7.9d Rail path connection topology schema (civ v8)',
  async up(storage: IStorageAdapter): Promise<void> {
    const existingVersion = await storage.get<number>(STORAGE_KEYS.SCHEMA_VERSION);
    if (typeof existingVersion === 'number' && existingVersion >= 13) {
      return;
    }

    const rawCiv = await storage.get<unknown>(STORAGE_KEYS.CIVILIZATION);
    const normalizedRaw = normalizeLegacyCivilizationEraFields(rawCiv);

    let nextCiv: CivilizationState;
    if (normalizedRaw && typeof normalizedRaw === 'object' && !Array.isArray(normalizedRaw)) {
      const obj = normalizedRaw as Record<string, unknown>;
      let candidateObj: Record<string, unknown> = {
        ...obj,
        schemaVersion: 8,
      };

      if (Array.isArray(obj.paths) && obj.grid && typeof obj.grid === 'object') {
        try {
          const gridMap = GridMap.fromSnapshot(obj.grid as CivilizationState['grid']);
          const isCellValid = (coord: { x: number; y: number }) =>
            gridMap.isCellUnlocked(coord.x, coord.y) && !gridMap.getOccupyingBuilding(coord.x, coord.y);

          const rawValidTiles: Array<Record<string, unknown> & { x: number; y: number }> = [];
          const allPathKeys = new Set<string>();
          for (const entry of obj.paths) {
            if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
            const rec = entry as Record<string, unknown>;
            if (
              typeof rec.x !== 'number' ||
              !Number.isInteger(rec.x) ||
              typeof rec.y !== 'number' ||
              !Number.isInteger(rec.y)
            ) {
              continue;
            }
            const coord = { x: rec.x, y: rec.y };
            if (!isCellValid(coord)) continue;
            const key = toPathCoordKey(coord);
            if (allPathKeys.has(key)) continue;
            allPathKeys.add(key);
            rawValidTiles.push({ ...rec, x: rec.x, y: rec.y });
          }

          const isPreV8 = typeof obj.schemaVersion !== 'number' || obj.schemaVersion < 8;
          const mappedPaths: PathTileRecord[] = rawValidTiles.map((rec) => {
            const hasExplicitConn = isValidBitmask(rec.conn);
            const conn =
              hasExplicitConn && (!isPreV8 || rec.conn !== undefined)
                ? rec.conn!
                : computeLegacyAdjacentConnMask({ x: rec.x, y: rec.y }, allPathKeys);
            const blocked = isValidBitmask(rec.blocked) ? rec.blocked : 0;
            const out: Record<string, unknown> = { ...rec, conn };
            if (blocked !== 0) {
              out.blocked = blocked;
            } else {
              delete out.blocked;
            }
            return out as unknown as PathTileRecord;
          });

          const sanitizedPaths = sanitizeRailTopology(mappedPaths, isCellValid);
          candidateObj = {
            ...candidateObj,
            paths: sanitizedPaths,
          };
        } catch {
          // Defer to sanitizeCivilizationState fallback below
        }
      }

      nextCiv = sanitizeCivilizationState(candidateObj) ?? {
        ...createInitialCivilizationState(),
        schemaVersion: 8,
      };
    } else {
      nextCiv = {
        ...createInitialCivilizationState(),
        schemaVersion: 8,
      };
    }

    const rawDraft = await storage.get<unknown>(STORAGE_KEYS.BUILD_DRAFT);
    let nextDraftUpdate: Record<string, unknown> | undefined;
    if (rawDraft && typeof rawDraft === 'object' && !Array.isArray(rawDraft)) {
      const draftObj = rawDraft as Record<string, unknown>;
      if (Array.isArray(draftObj.draftPaths) && draftObj.draftPaths.length > 0) {
        const unionKeys = new Set<string>(
          (nextCiv.paths ?? []).map((p) => toPathCoordKey(p))
        );
        for (const dp of draftObj.draftPaths) {
          if (
            dp &&
            typeof dp === 'object' &&
            typeof (dp as { x?: unknown }).x === 'number' &&
            Number.isInteger((dp as { x: number }).x) &&
            typeof (dp as { y?: unknown }).y === 'number' &&
            Number.isInteger((dp as { y: number }).y)
          ) {
            unionKeys.add(toPathCoordKey(dp as { x: number; y: number }));
          }
        }
        const upgradedDraftPaths = draftObj.draftPaths.map((dp) => {
          if (!dp || typeof dp !== 'object' || Array.isArray(dp)) return dp;
          const rec = dp as Record<string, unknown>;
          if (isValidBitmask(rec.conn)) return rec;
          if (
            typeof rec.x === 'number' &&
            Number.isInteger(rec.x) &&
            typeof rec.y === 'number' &&
            Number.isInteger(rec.y)
          ) {
            return {
              ...rec,
              conn: computeLegacyAdjacentConnMask({ x: rec.x, y: rec.y }, unionKeys),
            };
          }
          return rec;
        });
        const sanitizedDraft = sanitizeBuildDraftState(
          { ...draftObj, draftPaths: upgradedDraftPaths },
          nextCiv.era
        );
        if (sanitizedDraft) {
          nextDraftUpdate = { [STORAGE_KEYS.BUILD_DRAFT]: sanitizedDraft };
        }
      }
    }

    await storage.setMultiple({
      [STORAGE_KEYS.SCHEMA_VERSION]: 13,
      [STORAGE_KEYS.CIVILIZATION]: nextCiv,
      ...(nextDraftUpdate ?? {}),
    });
  },
};
