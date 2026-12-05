/**
 * Pre-ERA-3 legacy building catalog metadata & pre-v8 structural guard.
 * Used exclusively by storage migrations (v2..v8) to preserve 100% of legacy saves
 * and compute exact 100% Coin refunds during Schema v8 unification.
 */

import { GridMap } from '../../core/civilization/gridMap.ts';
import { hasBuildingDefinition } from '../../core/civilization/buildingCatalog.ts';
import { isValidEra } from '../../core/civilization/civilizationState.ts';
import type { CivilizationState } from '../../core/civilization/civilizationState.ts';
import type { GridMapSnapshot } from '../../core/civilization/types.ts';

export interface LegacyBuildingSpec {
  readonly baseCost: number;
  readonly upgradeCostMultiplier: number;
  readonly maxLevel: number;
  readonly footprint: { readonly width: number; readonly height: number };
}

export const LEGACY_BUILDING_SPECS: Readonly<Record<string, LegacyBuildingSpec>> = Object.freeze({
  // Stone Age (6)
  stone_age_campfire: { baseCost: 4, upgradeCostMultiplier: 1.5, maxLevel: 3, footprint: { width: 1, height: 1 } },
  stone_age_totem: { baseCost: 8, upgradeCostMultiplier: 1.6, maxLevel: 3, footprint: { width: 1, height: 1 } },
  stone_age_study_cave: { baseCost: 12, upgradeCostMultiplier: 1.75, maxLevel: 5, footprint: { width: 3, height: 3 } },
  stone_age_elder_hut: { baseCost: 20, upgradeCostMultiplier: 1.8, maxLevel: 1, footprint: { width: 2, height: 2 } },
  stone_age_foraging_post: { baseCost: 15, upgradeCostMultiplier: 1.6, maxLevel: 5, footprint: { width: 2, height: 2 } },
  stone_age_food_cache: { baseCost: 30, upgradeCostMultiplier: 1.8, maxLevel: 5, footprint: { width: 2, height: 3 } },

  // Bronze Age (10)
  bronze_apiary: { baseCost: 70, upgradeCostMultiplier: 1.0, maxLevel: 1, footprint: { width: 2, height: 2 } },
  bronze_watchtower: { baseCost: 110, upgradeCostMultiplier: 1.0, maxLevel: 1, footprint: { width: 2, height: 3 } },
  bronze_longhouse: { baseCost: 120, upgradeCostMultiplier: 1.55, maxLevel: 5, footprint: { width: 4, height: 2 } },
  bronze_scribe_hall: { baseCost: 180, upgradeCostMultiplier: 1.0, maxLevel: 1, footprint: { width: 2, height: 3 } },
  bronze_town_hall: { baseCost: 420, upgradeCostMultiplier: 1.0, maxLevel: 1, footprint: { width: 4, height: 3 } },
  bronze_market_stall: { baseCost: 80, upgradeCostMultiplier: 1.28, maxLevel: 10, footprint: { width: 2, height: 2 } },
  bronze_irrigated_field: { baseCost: 100, upgradeCostMultiplier: 1.28, maxLevel: 10, footprint: { width: 3, height: 3 } },
  bronze_grain_silo: { baseCost: 120, upgradeCostMultiplier: 1.28, maxLevel: 10, footprint: { width: 2, height: 3 } },
  bronze_craft_workshop: { baseCost: 150, upgradeCostMultiplier: 1.3, maxLevel: 10, footprint: { width: 3, height: 2 } },
  bronze_forge: { baseCost: 190, upgradeCostMultiplier: 1.3, maxLevel: 10, footprint: { width: 3, height: 2 } },

  // Iron Age (10)
  iron_aqueduct: { baseCost: 220, upgradeCostMultiplier: 1.0, maxLevel: 1, footprint: { width: 3, height: 2 } },
  iron_milestone_arch: { baseCost: 300, upgradeCostMultiplier: 1.0, maxLevel: 1, footprint: { width: 2, height: 2 } },
  iron_hall: { baseCost: 320, upgradeCostMultiplier: 1.5, maxLevel: 5, footprint: { width: 4, height: 2 } },
  iron_chronicle_archive: { baseCost: 450, upgradeCostMultiplier: 1.0, maxLevel: 1, footprint: { width: 3, height: 2 } },
  iron_senate: { baseCost: 900, upgradeCostMultiplier: 1.0, maxLevel: 1, footprint: { width: 4, height: 3 } },
  iron_watermill: { baseCost: 85, upgradeCostMultiplier: 1.19, maxLevel: 15, footprint: { width: 2, height: 3 } },
  iron_quarry: { baseCost: 90, upgradeCostMultiplier: 1.19, maxLevel: 15, footprint: { width: 3, height: 3 } },
  iron_canal_wharf: { baseCost: 105, upgradeCostMultiplier: 1.19, maxLevel: 15, footprint: { width: 3, height: 2 } },
  iron_foundry: { baseCost: 110, upgradeCostMultiplier: 1.19, maxLevel: 15, footprint: { width: 3, height: 2 } },
  iron_guildhouse: { baseCost: 130, upgradeCostMultiplier: 1.19, maxLevel: 15, footprint: { width: 3, height: 3 } },
});

export function isKnownLegacyOrUnifiedBuildingId(id: string): boolean {
  return id in LEGACY_BUILDING_SPECS || hasBuildingDefinition(id);
}

export function calculateLegacyTotalCoinsSpent(definitionId: string, level: number): number {
  const spec = LEGACY_BUILDING_SPECS[definitionId];
  if (!spec) {
    return 0;
  }
  const safeLevel =
    typeof level === 'number' && Number.isFinite(level) && level >= 1
      ? Math.min(Math.floor(level), spec.maxLevel)
      : 1;

  let total = spec.baseCost;
  for (let lv = 1; lv < safeLevel; lv += 1) {
    const step = Math.round(spec.baseCost * Math.pow(spec.upgradeCostMultiplier, lv));
    if (Number.isFinite(step) && step > 0) {
      total += step;
    }
  }
  return total;
}

/**
 * Lightweight structural validation for pre-v8 CivilizationState objects
 * that reference legacy `stone_age_*` / `bronze_*` / `iron_*` building IDs.
 */
export function asValidPreV8CivilizationState(raw: unknown): CivilizationState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const s = raw as Partial<CivilizationState>;
  if (typeof s.schemaVersion !== 'number' || !Number.isInteger(s.schemaVersion) || s.schemaVersion < 1) {
    return null;
  }
  if (!isValidEra(s.era)) {
    return null;
  }
  if (!s.grid || typeof s.grid !== 'object' || !Array.isArray(s.grid.chunks) || !Array.isArray(s.grid.buildings)) {
    return null;
  }
  try {
    GridMap.fromSnapshot(s.grid as GridMapSnapshot);
  } catch {
    return null;
  }
  if (!Array.isArray(s.buildings)) {
    return null;
  }
  for (const b of s.buildings) {
    if (!b || typeof b !== 'object') return null;
    if (typeof b.id !== 'string' || b.id.trim().length === 0) return null;
    if (typeof b.definitionId !== 'string' || !isKnownLegacyOrUnifiedBuildingId(b.definitionId)) {
      return null;
    }
  }
  return s as CivilizationState;
}
