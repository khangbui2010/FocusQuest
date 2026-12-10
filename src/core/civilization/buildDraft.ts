/**
 * Pure sanitization, reconciliation & Chrome storage helpers for `fq_build_draft` (P7.8a/b).
 */

import {
  BuildingDefinition,
  BuildDraftState,
  CivilizationEra,
  DraftBuildingGhost,
  DraftPathTile,
  PATH_ITEM_ID,
  PathTileRecord,
} from './buildingTypes.ts';
import { getBuildingDefinition } from './buildingCatalog.ts';
import { getFootprintCoordinates, isValidCoordinate } from './placementValidator.ts';
import { CivilizationState, getInventoryCountByDefinition, isValidEra } from './civilizationState.ts';
import { GridMap } from './gridMap.ts';
import { BuildingFootprint, GridCoordinate, PlacementFailureReason } from './types.ts';
import { getEraMatchedPlaceJobSpec, getTotalVillagerCount } from './jobs.ts';
import { doesFootprintOverlapChunkOrigin } from '../../ui/components/civilization/expansionReveal.ts';
import { STORAGE_KEYS } from '../../storage/storageKeys.ts';
import {
  PATH_CARDINAL_DIRS,
  clearNeighborRailBits,
  computeLegacyAdjacentConnMask,
  getNextPathBrushEra,
  stepCoordInDir,
  toPathCoordKey,
  validatePathPlacementOnGrid,
} from './pathRules.ts';
import { isPathEraUnlocked } from './pathPricing.ts';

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

  const rawValidDrafts: Array<{ coord: GridCoordinate; rec: Partial<DraftPathTile> }> = [];
  const rawDraftPathKeys = new Set<string>();
  if (Array.isArray(candidate.draftPaths)) {
    for (const rawPath of candidate.draftPaths) {
      if (!isValidCoordinate(rawPath)) continue;
      const key = `${rawPath.x},${rawPath.y}`;
      if (rawDraftPathKeys.has(key)) continue;
      rawDraftPathKeys.add(key);
      rawValidDrafts.push({
        coord: { x: rawPath.x, y: rawPath.y },
        rec: rawPath as Partial<DraftPathTile>,
      });
    }
  }

  const draftPaths: DraftPathTile[] = rawValidDrafts.map(({ coord, rec }) => {
    const conn =
      typeof rec.conn === 'number' && Number.isFinite(rec.conn)
        ? Math.trunc(rec.conn) & 0b1111
        : computeLegacyAdjacentConnMask(coord, rawDraftPathKeys);
    const blocked =
      typeof rec.blocked === 'number' && Number.isFinite(rec.blocked)
        ? (Math.trunc(rec.blocked) & 0b1111) & ~conn
        : 0;
    return {
      x: coord.x,
      y: coord.y,
      conn,
      ...(blocked !== 0 ? { blocked } : {}),
      ...(isValidEra(rec.era) && isPathEraUnlocked(rec.era) ? { era: rec.era } : {}),
      ...(typeof rec.strokeId === 'string' && rec.strokeId.trim().length > 0
        ? { strokeId: rec.strokeId }
        : {}),
      ...(typeof rec.createdAt === 'number' &&
      Number.isFinite(rec.createdAt) &&
      rec.createdAt >= 0
        ? { createdAt: rec.createdAt }
        : {}),
    };
  });

  const selectedItemKey =
    typeof candidate.selectedItemKey === 'string' && candidate.selectedItemKey.trim().length > 0
      ? candidate.selectedItemKey
      : null;

  return {
    schemaVersion: 1,
    era: currentEra,
    selectedItemKey,
    ghosts,
    ...(draftPaths.length > 0 ? { draftPaths } : {}),
    updatedAt:
      typeof candidate.updatedAt === 'number' &&
      Number.isFinite(candidate.updatedAt) &&
      candidate.updatedAt >= 0
        ? candidate.updatedAt
        : 0,
  };
}

export interface DraftCrewSummary {
  readonly totalCrew: number;
  readonly usedCrew: number;
  readonly availableCrew: number;
}

/**
 * Pure crew availability calculation for draft ghost placement & CONFIRM_PLACEMENTS:
 * - Base crew = total active villagers + non-retired founder (matches PLACE_BUILDING / UPGRADE / Shop).
 * - Deducts crewRequired of each ghost already placed in `fq_build_draft`.
 */
export function getDraftCrewSummary(
  civState: Pick<CivilizationState, 'era' | 'villagers' | 'founderRole' | 'founderRetired'>,
  ghosts: readonly DraftBuildingGhost[] | undefined | null
): DraftCrewSummary {
  const totalCrew = getTotalVillagerCount(
    civState.villagers,
    civState.founderRole,
    civState.founderRetired
  );
  let usedCrew = 0;
  if (Array.isArray(ghosts)) {
    for (const ghost of ghosts) {
      const def = getBuildingDefinition(ghost.definitionId);
      if (!def) continue;
      const spec = getEraMatchedPlaceJobSpec(def, civState.era);
      usedCrew += Math.max(0, spec.crewRequired);
    }
  }
  return {
    totalCrew,
    usedCrew,
    availableCrew: Math.max(0, totalCrew - usedCrew),
  };
}

/**
 * Computes total cumulative crew required for an ordered CONFIRM_PLACEMENTS batch.
 */
export function getPlacementBatchRequiredCrew(
  placements: readonly { readonly definitionId: string }[],
  era: CivilizationEra
): number {
  let totalRequired = 0;
  for (const item of placements) {
    const def = getBuildingDefinition(item.definitionId);
    if (!def) continue;
    totalRequired += Math.max(0, getEraMatchedPlaceJobSpec(def, era).crewRequired);
  }
  return totalRequired;
}

/**
 * Reconciles a persisted draft against the authoritative `CivilizationState`:
 * - Discards draft if Era differs.
 * - Drops ghosts referencing items exhausted in inventory, overlapping footprints,
 *   or exceeding total available crew (retaining earliest ghosts in placement order).
 */
export function reconcileBuildDraft(
  draft: BuildDraftState | null,
  civState: CivilizationState
): { readonly draft: BuildDraftState | null; readonly droppedCount: number } {
  if (!draft || draft.era !== civState.era) {
    return {
      draft: null,
      droppedCount: (draft?.ghosts?.length ?? 0) + (draft?.draftPaths?.length ?? 0),
    };
  }

  const tempMap = GridMap.fromSnapshot(civState.grid);
  const totalCrew = getTotalVillagerCount(
    civState.villagers,
    civState.founderRole,
    civState.founderRetired
  );
  const usedByDef = new Map<string, number>();
  const keptGhosts: DraftBuildingGhost[] = [];
  let usedCrew = 0;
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
    const placeSpec = getEraMatchedPlaceJobSpec(def, civState.era);
    const crewReq = Math.max(0, placeSpec.crewRequired);
    if (usedCrew + crewReq > totalCrew) {
      droppedCount += 1;
      continue;
    }
    if (!tempMap.canPlaceBuilding(ghost.position, def.footprint).isValid) {
      droppedCount += 1;
      continue;
    }
    tempMap.placeBuilding(ghost.ghostId, ghost.position, def.footprint);
    usedByDef.set(def.id, alreadyAllocated + 1);
    usedCrew += crewReq;
    keptGhosts.push(ghost);
  }

  const availablePathStock = getInventoryCountByDefinition(civState.inventory, PATH_ITEM_ID);
  const placedPathMap = new Map<string, PathTileRecord>();
  const occupiedPathKeys = new Set<string>();
  for (const tile of civState.paths ?? []) {
    const key = toPathCoordKey(tile);
    placedPathMap.set(key, tile);
    occupiedPathKeys.add(key);
  }
  const keptDraftPathsRaw: DraftPathTile[] = [];
  if (Array.isArray(draft.draftPaths)) {
    for (const dp of draft.draftPaths) {
      const key = toPathCoordKey(dp);
      if (keptDraftPathsRaw.length >= availablePathStock) {
        droppedCount += 1;
        continue;
      }
      if (occupiedPathKeys.has(key)) {
        droppedCount += 1;
        continue;
      }
      const pathCheck = validatePathPlacementOnGrid({
        gridMap: tempMap,
        coord: dp,
      });
      if (!pathCheck.isValid) {
        droppedCount += 1;
        continue;
      }
      occupiedPathKeys.add(key);
      keptDraftPathsRaw.push(dp);
    }
  }

  const keptDraftMap = new Map<string, DraftPathTile>();
  for (const dp of keptDraftPathsRaw) {
    keptDraftMap.set(toPathCoordKey(dp), dp);
  }

  const keptDraftPaths: DraftPathTile[] = keptDraftPathsRaw.map((dp) => {
    let conn = Math.trunc(dp.conn) & 0b1111;
    let blocked = Math.trunc(dp.blocked ?? 0) & 0b1111;

    for (const dirSpec of PATH_CARDINAL_DIRS) {
      const nbKey = toPathCoordKey(stepCoordInDir(dp, dirSpec.bit));
      const nbPlaced = placedPathMap.get(nbKey);
      const nbDraft = keptDraftMap.get(nbKey);
      if (!nbPlaced && !nbDraft) {
        conn &= ~dirSpec.bit;
        blocked &= ~dirSpec.bit;
      } else if (nbPlaced) {
        const nbPlacedBlocked = Math.trunc(nbPlaced.blocked ?? 0) & 0b1111;
        if ((nbPlacedBlocked & dirSpec.opp) !== 0 || (blocked & dirSpec.bit) !== 0) {
          blocked |= dirSpec.bit;
          conn &= ~dirSpec.bit;
        }
      } else if (nbDraft) {
        const nbDraftBlocked = Math.trunc(nbDraft.blocked ?? 0) & 0b1111;
        const nbDraftConn = Math.trunc(nbDraft.conn) & 0b1111;
        if ((nbDraftBlocked & dirSpec.opp) !== 0 || (blocked & dirSpec.bit) !== 0) {
          blocked |= dirSpec.bit;
          conn &= ~dirSpec.bit;
        } else if ((nbDraftConn & dirSpec.opp) === 0) {
          conn &= ~dirSpec.bit;
        }
      }
    }

    blocked &= ~conn;
    const copy: DraftPathTile = {
      ...dp,
      conn,
      ...(blocked !== 0 ? { blocked } : {}),
    };
    if (blocked === 0 && 'blocked' in copy) {
      delete (copy as { blocked?: number }).blocked;
    }
    return copy;
  });

  const remainingCrew = Math.max(0, totalCrew - usedCrew);
  let nextSelected = draft.selectedItemKey;
  if (nextSelected === PATH_ITEM_ID) {
    if (availablePathStock - keptDraftPaths.length <= 0) {
      nextSelected = null;
    }
  } else if (nextSelected) {
    const remainingStock =
      getInventoryCountByDefinition(civState.inventory, nextSelected) -
      (usedByDef.get(nextSelected) ?? 0);
    const selDef = getBuildingDefinition(nextSelected);
    const selCrewReq = selDef
      ? Math.max(0, getEraMatchedPlaceJobSpec(selDef, civState.era).crewRequired)
      : Infinity;
    if (remainingStock <= 0 || remainingCrew < selCrewReq) {
      nextSelected = null;
    }
  }

  if (keptGhosts.length === 0 && !nextSelected && keptDraftPaths.length === 0) {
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
      ...(keptDraftPaths.length > 0 ? { draftPaths: keptDraftPaths } : { draftPaths: undefined }),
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
  readonly availableCrew: number;
  readonly isCrewInsufficient: boolean;
}

export type DraftGhostValidationReason =
  | PlacementFailureReason
  | 'GHOST_OVERLAP'
  | 'CREW_INSUFFICIENT';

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
  const { availableCrew } = getDraftCrewSummary(civState, ghosts);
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
    const crewRequired = Math.max(0, placeSpec.crewRequired);
    items.push({
      definition: def,
      startLevel:
        typeof stack.startLevel === 'number' && stack.startLevel >= 1
          ? stack.startLevel
          : placeSpec.startLevel,
      totalInventory,
      draftCount,
      remainingCount,
      crewRequired,
      availableCrew,
      isCrewInsufficient: availableCrew < crewRequired,
    });
  }

  return items;
}

export interface PathDraftSummary {
  readonly totalInventory: number;
  readonly draftCount: number;
  readonly remainingCount: number;
  readonly nextBrushEra: CivilizationEra;
}

export function getPathDraftSummary(
  civState: Pick<CivilizationState, 'era' | 'inventory'>,
  draftPaths: readonly DraftPathTile[] | undefined | null
): PathDraftSummary {
  const totalInventory = getInventoryCountByDefinition(civState.inventory, PATH_ITEM_ID);
  const draftCount = Array.isArray(draftPaths) ? draftPaths.length : 0;
  const remainingCount = Math.max(0, totalInventory - draftCount);
  const nextBrushEra = getNextPathBrushEra(civState.inventory, civState.era, draftCount);
  return {
    totalInventory,
    draftCount,
    remainingCount,
    nextBrushEra,
  };
}

export function undoLastDraftPathStroke(
  draftPaths: readonly DraftPathTile[] | undefined | null
): { readonly nextDraftPaths: DraftPathTile[]; readonly removedCount: number } {
  if (!Array.isArray(draftPaths) || draftPaths.length === 0) {
    return { nextDraftPaths: [], removedCount: 0 };
  }
  const lastTile = draftPaths[draftPaths.length - 1];
  const lastStrokeId = lastTile.strokeId;
  const coordsToRemove: GridCoordinate[] =
    typeof lastStrokeId === 'string' && lastStrokeId.length > 0
      ? draftPaths
          .filter((tile) => tile.strokeId === lastStrokeId)
          .map((tile) => ({ x: tile.x, y: tile.y }))
      : [{ x: lastTile.x, y: lastTile.y }];

  const cleared = clearNeighborRailBits(draftPaths, coordsToRemove);
  return {
    nextDraftPaths: cleared.remaining,
    removedCount: cleared.removed.length,
  };
}

export function removeDraftPathsUnderFootprint(
  draftPaths: readonly DraftPathTile[] | undefined | null,
  position: GridCoordinate,
  footprint: BuildingFootprint
): DraftPathTile[] {
  if (!Array.isArray(draftPaths) || draftPaths.length === 0) return [];
  const footprintCoords = getFootprintCoordinates(position, footprint);
  return clearNeighborRailBits(draftPaths, footprintCoords).remaining;
}

export function countTotalDraftItems(
  draft: Pick<BuildDraftState, 'ghosts' | 'draftPaths'> | null | undefined
): number {
  if (!draft) return 0;
  return (draft.ghosts?.length ?? 0) + (draft.draftPaths?.length ?? 0);
}

function isBuildBarItemSelectable(item: BuildBarInventoryItem): boolean {
  return item.remainingCount > 0 && !item.isCrewInsufficient;
}

export function pickInitialBuildBarSelection(
  items: readonly BuildBarInventoryItem[],
  preferredKey: string | null,
  remainingPathStock = 0
): string | null {
  if (preferredKey === PATH_ITEM_ID && remainingPathStock > 0) {
    return PATH_ITEM_ID;
  }
  if (preferredKey) {
    const match = items.find(
      (item) => item.definition.id === preferredKey && isBuildBarItemSelectable(item)
    );
    if (match) return match.definition.id;
  }
  const firstAvailable = items.find(isBuildBarItemSelectable);
  if (firstAvailable) return firstAvailable.definition.id;
  return remainingPathStock > 0 ? PATH_ITEM_ID : null;
}

export function pickNextBuildBarSelectionAfterPlace(
  updatedItems: readonly BuildBarInventoryItem[],
  placedDefinitionId: string,
  remainingPathStock = 0
): string | null {
  const currentIdx = updatedItems.findIndex((item) => item.definition.id === placedDefinitionId);
  if (currentIdx !== -1 && isBuildBarItemSelectable(updatedItems[currentIdx])) {
    return updatedItems[currentIdx].definition.id;
  }
  if (updatedItems.length > 0) {
    const startOffset = currentIdx >= 0 ? currentIdx + 1 : 0;
    for (let i = 0; i < updatedItems.length; i += 1) {
      const candidate = updatedItems[(startOffset + i) % updatedItems.length];
      if (isBuildBarItemSelectable(candidate)) {
        return candidate.definition.id;
      }
    }
  }
  return remainingPathStock > 0 ? PATH_ITEM_ID : null;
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
  definition: Pick<BuildingDefinition, 'footprint'> & { readonly id?: string },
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

  if (typeof definition.id === 'string') {
    const fullDef = getBuildingDefinition(definition.id);
    if (fullDef) {
      const crewReq = Math.max(0, getEraMatchedPlaceJobSpec(fullDef, civState.era).crewRequired);
      const { availableCrew } = getDraftCrewSummary(civState, ghosts);
      if (availableCrew < crewReq) {
        return { isValid: false, reason: 'CREW_INSUFFICIENT' };
      }
    }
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
  const baseMap = GridMap.fromSnapshot(civState.grid);
  const totalCrew = getTotalVillagerCount(
    civState.villagers,
    civState.founderRole,
    civState.founderRetired
  );
  const usedByDef = new Map<string, number>();
  const conflictingSet = new Set<string>();
  const cellToGhostIds = new Map<string, string[]>();
  let usedCrew = 0;

  for (const ghost of ghosts) {
    const def = getBuildingDefinition(ghost.definitionId);
    if (!def) {
      conflictingSet.add(ghost.ghostId);
      continue;
    }

    const placeSpec = getEraMatchedPlaceJobSpec(def, civState.era);
    usedCrew += Math.max(0, placeSpec.crewRequired);

    const availableStock = getInventoryCountByDefinition(civState.inventory, def.id);
    const used = usedByDef.get(def.id) ?? 0;
    if (used >= availableStock) {
      conflictingSet.add(ghost.ghostId);
      continue;
    }
    usedByDef.set(def.id, used + 1);

    const baseCheck = baseMap.canPlaceBuilding(ghost.position, def.footprint);
    if (!baseCheck.isValid) {
      conflictingSet.add(ghost.ghostId);
    }

    const coords = getFootprintCoordinates(ghost.position, def.footprint);
    for (const coord of coords) {
      const key = `${coord.x},${coord.y}`;
      const occupants = cellToGhostIds.get(key);
      if (occupants) {
        occupants.push(ghost.ghostId);
      } else {
        cellToGhostIds.set(key, [ghost.ghostId]);
      }
    }
  }

  for (const occupants of cellToGhostIds.values()) {
    if (occupants.length > 1) {
      for (const ghostId of occupants) {
        conflictingSet.add(ghostId);
      }
    }
  }

  const conflictingGhostIds: string[] = [];
  for (const ghost of ghosts) {
    if (conflictingSet.has(ghost.ghostId) && !conflictingGhostIds.includes(ghost.ghostId)) {
      conflictingGhostIds.push(ghost.ghostId);
    }
  }

  return {
    conflictingGhostIds,
    crewInsufficient: usedCrew > totalCrew,
  };
}
