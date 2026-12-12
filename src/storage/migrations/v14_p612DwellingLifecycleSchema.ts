/**
 * Migration v14: P6.12 Dwelling-Gated Villager Lifecycle & Base Capacity (`schema v14` / `civ schemaVersion 9`).
 *
 * Guarantees:
 * - Idempotency: skips if SCHEMA_VERSION >= 14.
 * - Preserves 100% of v13 CivilizationState fields (buildings, grid, jobs, villagers, founder, paths, inventory).
 * - Initializes `elderTriggeredEras` non-destructively (marking the active Era as already triggered
 *   only when it already has an active-Era Dwelling completed and no prior-Era villagers still waiting).
 * - Backfills `buffExpiresAtFocusMinutes` from `retiresAtFocusMinutes` on any pre-existing villagers
 *   (and `founderLifecycle`) whose retirement grace timer had already started prior to v14.
 * - Leaves Economy, DailyStats, Quests, Awards, Profiles, Settings, BuildDraft, and SkyClock untouched.
 */

import { Migration } from './types.ts';
import { IStorageAdapter } from '../storageInterface.ts';
import { STORAGE_KEYS } from '../storageKeys.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  CivilizationState,
  createInitialCivilizationState,
  isValidEra,
  normalizeLegacyCivilizationEraFields,
  sanitizeCivilizationState,
} from '../../core/civilization/civilizationState.ts';
import { CIVILIZATION_ERAS, CivilizationEra } from '../../core/civilization/buildingTypes.ts';
import {
  VillagerLifecycleTimestamps,
  findDwellingForEra,
} from '../../core/civilization/villager.ts';

function toNonNegativeIntOrNull(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return Math.max(0, Math.floor(value));
}

function backfillLifecycleBuffExpiry<T extends Record<string, unknown>>(
  entry: T
): T {
  const existingBuffExpiry = toNonNegativeIntOrNull(entry.buffExpiresAtFocusMinutes);
  if (existingBuffExpiry !== null) {
    return {
      ...entry,
      buffExpiresAtFocusMinutes: existingBuffExpiry,
    };
  }

  const graceStart = toNonNegativeIntOrNull(entry.graceStartedAtFocusMinutes);
  const retiresAt = toNonNegativeIntOrNull(entry.retiresAtFocusMinutes);
  if (graceStart !== null || retiresAt !== null) {
    return {
      ...entry,
      buffExpiresAtFocusMinutes: retiresAt,
    };
  }

  return entry;
}

export const v14_p612DwellingLifecycleSchema: Migration = {
  version: 14,
  description: 'P6.12 Dwelling-gated villager lifecycle & elderTriggeredEras schema (civ v9)',
  async up(storage: IStorageAdapter): Promise<void> {
    const existingVersion = await storage.get<number>(STORAGE_KEYS.SCHEMA_VERSION);
    if (typeof existingVersion === 'number' && existingVersion >= 14) {
      return;
    }

    const rawCiv = await storage.get<unknown>(STORAGE_KEYS.CIVILIZATION);
    const normalizedRaw = normalizeLegacyCivilizationEraFields(rawCiv);

    let nextCiv: CivilizationState;
    if (normalizedRaw && typeof normalizedRaw === 'object' && !Array.isArray(normalizedRaw)) {
      const obj = normalizedRaw as Record<string, unknown>;

      const rawElderTriggered =
        obj.elderTriggeredEras &&
        typeof obj.elderTriggeredEras === 'object' &&
        !Array.isArray(obj.elderTriggeredEras)
          ? (obj.elderTriggeredEras as Record<string, unknown>)
          : {};
      const elderTriggeredEras: Partial<Record<CivilizationEra, boolean>> = {};
      for (const eraKey of CIVILIZATION_ERAS) {
        if (rawElderTriggered[eraKey] === true) {
          elderTriggeredEras[eraKey] = true;
        } else if (rawElderTriggered[eraKey] === false) {
          elderTriggeredEras[eraKey] = false;
        }
      }

      const rawVillagers = Array.isArray(obj.villagers) ? obj.villagers : [];
      const backfilledVillagers = rawVillagers.map((v) =>
        v && typeof v === 'object' && !Array.isArray(v)
          ? backfillLifecycleBuffExpiry(v as Record<string, unknown>)
          : v
      );

      const rawFounderLifecycle =
        obj.founderLifecycle &&
        typeof obj.founderLifecycle === 'object' &&
        !Array.isArray(obj.founderLifecycle)
          ? backfillLifecycleBuffExpiry(
              obj.founderLifecycle as Record<string, unknown> & VillagerLifecycleTimestamps
            )
          : obj.founderLifecycle ?? null;

      const sanitizedBase = sanitizeCivilizationState({
        ...obj,
        schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
        villagers: backfilledVillagers,
        founderLifecycle: rawFounderLifecycle,
        elderTriggeredEras,
      });

      if (sanitizedBase) {
        const era = isValidEra(sanitizedBase.era) ? sanitizedBase.era : 'STONE_AGE';
        const eraIdx = CIVILIZATION_ERAS.indexOf(era);
        const nextTriggered: Partial<Record<CivilizationEra, boolean>> = {
          ...(sanitizedBase.elderTriggeredEras ?? {}),
        };

        if (eraIdx > 0 && nextTriggered[era] === undefined) {
          const hasCompletedEraDwelling = Boolean(
            findDwellingForEra(sanitizedBase.buildings, era, sanitizedBase.jobs)
          );
          if (hasCompletedEraDwelling) {
            nextTriggered[era] = true;
          }
        }

        nextCiv =
          sanitizeCivilizationState({
            ...sanitizedBase,
            schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
            elderTriggeredEras: nextTriggered,
          }) ?? createInitialCivilizationState();
      } else {
        nextCiv = createInitialCivilizationState();
      }
    } else {
      nextCiv = createInitialCivilizationState();
    }

    await storage.setMultiple({
      [STORAGE_KEYS.SCHEMA_VERSION]: 14,
      [STORAGE_KEYS.CIVILIZATION]: nextCiv,
    });
  },
};
