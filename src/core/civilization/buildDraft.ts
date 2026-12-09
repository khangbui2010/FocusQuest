/**
 * Pure sanitization, reconciliation & Chrome storage helpers for `fq_build_draft` (P7.8a/b).
 */

import {
  BuildingDefinition,
  BuildDraftState,
  CivilizationEra,
  DraftBuildingGhost,
  PATH_ITEM_ID,
} from './buildingTypes.ts';
import { getBuildingDefinition } from './buildingCatalog.ts';
import { isValidCoordinate } from './placementValidator.ts';
import { CivilizationState, getInventoryCountByDefinition, isValidEra } from './civilizationState.ts';
import { GridMap } from './gridMap.ts';
import { GridCoordinate, PlacementFailureReason } from './types.ts';
import { getEraMatchedPlaceJobSpec, getTotalVillagerCount } from './jobs.ts';
import { doesFootprintOverlapChunkOrigin } from '../../ui/components/civilization/expansionReveal.ts';
import { STORAGE_KEYS } from '../../storage/storageKeys.ts';

export function sanitizeBuildDraftState(
  raw: unknown,
  currentEra: CivilizationEra
): BuildDraftState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const candidate = raw as Partial<BuildDraftState>;
  if (candidate.schemaVersion !== 1 || !isValidEra(candidate.era) || candidate.era !== currentEra) {
    return null;
  }

  const ghosts: DraftBuildingGhost[] = [];
  const seenGhostIds = new Set<string>();
  if (Array.isArray(candidate.ghosts)) {
    for (const rawGhost of candidate.ghosts) {
      if (!rawGhost || typeof rawGhost !== 'object') continue;
      const g = rawGhost as Partial<DraftBuildingGhost>;
      if (
        typeof g.ghostId !== 'string' ||
        !g.ghostId.trim() ||
        seenGhostIds.has(g.ghostId) ||
        typeof g.definitionId !== 'string' ||
        !getBuildingDefinition(g.definitionId) ||
        !isValidCoordinate(g.position)
      ) {
        continue;
      }
      seenGhostIds.add(g.ghostId);
      ghosts.push({
        ghostId: g.ghostId,
        definitionId: g.definitionId,
        position: { x: g.position.x, y: g.position.y },
        createdAt:
          typeof g.createdAt === 'number' && Number.isFinite(g.createdAt) && g.createdAt >= 0
            ? g.createdAt
            : 0,
      });
    }
  }

  const draftPaths = Array.isArray(candidate.draftPaths)
    ? candidate.draftPaths
        .filter((coord) => isValidCoordinate(coord))
        .map((coord) => ({ x: coord.x, y: coord.y }))
    : undefined;

  const selectedItemKey =
    typeof candidate.selectedItemKey === 'string' && candidate.selectedItemKey.trim().length > 0
      ? candidate.selectedItemKey
      : null;

  return {
    schemaVersion: 1,
    era: currentEra,
    selectedItemKey,
    ghosts,
    ...(draftPaths && draftPaths.length > 0 ? { draftPaths } : {}),
    updatedAt:
      typeof candidate.updatedAt === 'number' &&
      Number.isFinite(candidate.updatedAt) &&
      candidate.updatedAt >= 0
        ? candidate.updatedAt
        : 0,
  };
}

/**
 * Reconciles a persisted draft against the authoritative `CivilizationState`:
 * - Discards draft if Era differs.
 * - Drops ghosts referencing items exhausted in inventory or footprints overlapping placed buildings / earlier ghosts.
 */
export function reconcileBuildDraft(
  draft: BuildDraftState | null,
  civState: CivilizationState
): { readonly draft: BuildDraftState | null; readonly droppedCount: number } {
  if (!draft || draft.era !== civState.era) {
    return {
      draft: null,
      droppedCount: draft?.ghosts?.length ?? 0,
    };
  }

  const tempMap = GridMap.fromSnapshot(civState.grid);
  const usedByDef = new Map<string, number>();
  const keptGhosts: DraftBuildingGhost[] = [];
  let droppedCount = 0;

  for (const ghost of draft.ghosts) {
    const def = getBuildingDefinition(ghost.definitionId);
    if (!def) {
      droppedCount += 1;
      continue;
    }
    const availableStock = getInventoryCountByDefinition(civState.inventory, def.id);
    const alreadyAllocated = usedByDef.get(def.id) ?? 0;
    if (alreadyAllocated >= availableStock) {
      droppedCount += 1;
      continue;
    }
    if (!tempMap.canPlaceBuilding(ghost.position, def.footprint).isValid) {
      droppedCount += 1;
      continue;
    }
    tempMap.placeBuilding(ghost.ghostId, ghost.position, def.footprint);
    usedByDef.set(def.id, alreadyAllocated + 1);
    keptGhosts.push(ghost);
  }

  let nextSelected = draft.selectedItemKey;
  if (
    nextSelected &&
    nextSelected !== PATH_ITEM_ID &&
    getInventoryCountByDefinition(civState.inventory, nextSelected) - (usedByDef.get(nextSelected) ?? 0) <=
      0
  ) {
    nextSelected = null;
  }

  if (keptGhosts.length === 0 && !nextSelected && (!draft.draftPaths || draft.draftPaths.length === 0)) {
    return {
      draft: null,
      droppedCount,
    };
  }

  return {
    draft: {
      ...draft,
      selectedItemKey: nextSelected,
      ghosts: keptGhosts,
    },
    droppedCount,
  };
}

export async function readBuildDraft(currentEra: CivilizationEra): Promise<BuildDraftState | null> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const result = await chrome.storage.local.get([STORAGE_KEYS.BUILD_DRAFT]);
      return sanitizeBuildDraftState(result?.[STORAGE_KEYS.BUILD_DRAFT], currentEra);
    }
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_KEYS.BUILD_DRAFT);
      return raw ? sanitizeBuildDraftState(JSON.parse(raw), currentEra) : null;
    }
  } catch {
    return null;
  }
  return null;
}

export async function writeBuildDraft(draft: BuildDraftState): Promise<void> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [STORAGE_KEYS.BUILD_DRAFT]: draft });
      return;
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.BUILD_DRAFT, JSON.stringify(draft));
    }
  } catch {
    // Ignore storage quota / test harness errors cleanly
  }
}

export async function clearBuildDraft(): Promise<void> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.remove([STORAGE_KEYS.BUILD_DRAFT]);
      return;
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEYS.BUILD_DRAFT);
    }
  } catch {
    // Ignore cleanup failures
  }
}

export interface BuildBarInventoryItem {
  readonly definition: BuildingDefinition;
  readonly startLevel: number;
  readonly totalInventory: number;
  readonly draftCount: number;
  readonly remainingCount: number;
  readonly crewRequired: number;
}

export type DraftGhostValidationReason = PlacementFailureReason | 'GHOST_OVERLAP';

export interface DraftGhostValidationResult {
  readonly isValid: boolean;
  readonly reason?: DraftGhostValidationReason;
  readonly conflictingBuildingId?: string;
}

export function countDraftGhostsByDefinition(
  ghosts: readonly DraftBuildingGhost[] | undefined | null
): Record<string, number> {
  const counts: Record<string, number> = {};
  if (!Array.isArray(ghosts)) return counts;
  for (const g of ghosts) {
    counts[g.definitionId] = (counts[g.definitionId] ?? 0) + 1;
  }
  return counts;
}

export function getBuildBarInventoryItems(
  civState: CivilizationState,
  ghosts: readonly DraftBuildingGhost[] | undefined | null
): BuildBarInventoryItem[] {
  const safeInventory = Array.isArray(civState.inventory) ? civState.inventory : [];
  const draftCounts = countDraftGhostsByDefinition(ghosts);
  const items: BuildBarInventoryItem[] = [];

  for (const stack of safeInventory) {
    if (!stack || stack.definitionId === PATH_ITEM_ID) continue;
    const totalInventory = Array.isArray(stack.paidUnitCoins) ? stack.paidUnitCoins.length : 0;
    if (totalInventory <= 0) continue;
    const def = getBuildingDefinition(stack.definitionId);
    if (!def) continue;
    const placeSpec = getEraMatchedPlaceJobSpec(def, civState.era);
    const draftCount = draftCounts[def.id] ?? 0;
    const remainingCount = Math.max(0, totalInventory - draftCount);
    items.push({
      definition: def,
      startLevel:
        typeof stack.startLevel === 'number' && stack.startLevel >= 1
          ? stack.startLevel
          : placeSpec.startLevel,
      totalInventory,
      draftCount,
      remainingCount,
      crewRequired: placeSpec.crewRequired,
    });
  }

  return items;
}

export function pickInitialBuildBarSelection(
  items: readonly BuildBarInventoryItem[],
  preferredKey: string | null
): string | null {
  if (preferredKey) {
    const match = items.find(
      (item) => item.definition.id === preferredKey && item.remainingCount > 0
    );
    if (match) return match.definition.id;
  }
  const firstAvailable = items.find((item) => item.remainingCount > 0);
  return firstAvailable ? firstAvailable.definition.id : null;
}

export function pickNextBuildBarSelectionAfterPlace(
  updatedItems: readonly BuildBarInventoryItem[],
  placedDefinitionId: string
): string | null {
  const currentIdx = updatedItems.findIndex((item) => item.definition.id === placedDefinitionId);
  if (currentIdx !== -1 && updatedItems[currentIdx].remainingCount > 0) {
    return updatedItems[currentIdx].definition.id;
  }
  if (updatedItems.length === 0) return null;
  const startOffset = currentIdx >= 0 ? currentIdx + 1 : 0;
  for (let i = 0; i < updatedItems.length; i += 1) {
    const candidate = updatedItems[(startOffset + i) % updatedItems.length];
    if (candidate.remainingCount > 0) {
      return candidate.definition.id;
    }
  }
  return null;
}

export function buildDraftGridMap(
  civState: CivilizationState,
  ghosts: readonly DraftBuildingGhost[] | undefined | null,
  ignoreGhostId?: string
): GridMap {
  const map = GridMap.fromSnapshot(civState.grid);
  if (!Array.isArray(ghosts)) return map;
  for (const ghost of ghosts) {
    if (ignoreGhostId && ghost.ghostId === ignoreGhostId) continue;
    const def = getBuildingDefinition(ghost.definitionId);
    if (!def) continue;
    map.placeBuilding(ghost.ghostId, ghost.position, def.footprint);
  }
  return map;
}

export function validateDraftGhostAt(
  civState: CivilizationState,
  ghosts: readonly DraftBuildingGhost[] | undefined | null,
  position: GridCoordinate,
  definition: Pick<BuildingDefinition, 'footprint'>,
  unrevealedChunkOrigin?: GridCoordinate | null
): DraftGhostValidationResult {
  if (
    unrevealedChunkOrigin &&
    doesFootprintOverlapChunkOrigin(position, definition.footprint, unrevealedChunkOrigin)
  ) {
    return { isValid: false, reason: 'CELL_LOCKED' };
  }

  const baseMap = GridMap.fromSnapshot(civState.grid);
  const baseCheck = baseMap.canPlaceBuilding(position, definition.footprint);
  if (!baseCheck.isValid) {
    return {
      isValid: false,
      reason: baseCheck.reason,
      conflictingBuildingId: baseCheck.conflictingBuildingId,
    };
  }

  const withGhosts = buildDraftGridMap(civState, ghosts);
  const ghostCheck = withGhosts.canPlaceBuilding(position, definition.footprint);
  if (!ghostCheck.isValid) {
    return {
      isValid: false,
      reason: ghostCheck.reason === 'CELL_OCCUPIED' ? 'GHOST_OVERLAP' : ghostCheck.reason,
      conflictingBuildingId: ghostCheck.conflictingBuildingId,
    };
  }

  return { isValid: true };
}

export function revalidateAllDraftGhosts(
  civState: CivilizationState,
  ghosts: readonly DraftBuildingGhost[]
): {
  readonly conflictingGhostIds: string[];
  readonly crewInsufficient: boolean;
} {
  const tempMap = GridMap.fromSnapshot(civState.grid);
  const totalCrew = getTotalVillagerCount(
    civState.villagers,
    civState.founderRole,
    civState.founderRetired
  );
  const usedByDef = new Map<string, number>();
  const conflictingGhostIds: string[] = [];
  let crewInsufficient = false;

  for (const ghost of ghosts) {
    const def = getBuildingDefinition(ghost.definitionId);
    if (!def) {
      conflictingGhostIds.push(ghost.ghostId);
      continue;
    }
    const availableStock = getInventoryCountByDefinition(civState.inventory, def.id);
    const used = usedByDef.get(def.id) ?? 0;
    if (used >= availableStock) {
      conflictingGhostIds.push(ghost.ghostId);
      continue;
    }
    const placeSpec = getEraMatchedPlaceJobSpec(def, civState.era);
    if (totalCrew < placeSpec.crewRequired) {
      crewInsufficient = true;
      conflictingGhostIds.push(ghost.ghostId);
    }
    const check = tempMap.canPlaceBuilding(ghost.position, def.footprint);
    if (!check.isValid) {
      if (!conflictingGhostIds.includes(ghost.ghostId)) {
        conflictingGhostIds.push(ghost.ghostId);
      }
      continue;
    }
    tempMap.placeBuilding(ghost.ghostId, ghost.position, def.footprint);
    usedByDef.set(def.id, used + 1);
  }

  return {
    conflictingGhostIds,
    crewInsufficient,
  };
}
