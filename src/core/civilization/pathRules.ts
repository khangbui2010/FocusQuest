/**
 * Pure 4-bit Cardinal Auto-Tiling, Drag-Stroke Interpolation & Placement Validation for Roads/Paths (P7.9).
 * Zero UI, DOM, or Storage dependencies.
 *
 * Bitmask convention (canonical):
 *   N = 1 (y - 1)
 *   E = 2 (x + 1)
 *   S = 4 (y + 1)
 *   W = 8 (x - 1)
 */

import {
  CivilizationEra,
  DraftBuildingGhost,
  InventoryItemStack,
  PATH_ITEM_ID,
} from './buildingTypes.ts';
import { getBuildingDefinition } from './buildingCatalog.ts';
import { getFootprintCoordinates } from './placementValidator.ts';
import { GridMap } from './gridMap.ts';
import { GridCoordinate, PlacementFailureReason } from './types.ts';
import { isCellInChunk } from '../../ui/components/civilization/expansionReveal.ts';
import { isPathEraUnlocked } from './pathPricing.ts';

export const PATH_BIT_N = 1 as const;
export const PATH_BIT_E = 2 as const;
export const PATH_BIT_S = 4 as const;
export const PATH_BIT_W = 8 as const;

export type PathBitmask = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;

export interface PathBitmaskVariantSpec {
  readonly bitmask: PathBitmask;
  readonly slug: string;
  readonly gridCol: number;
  readonly gridRow: number;
  readonly connections: string;
}

/**
 * Canonical 16-variant auto-tiling lookup table (bitmask 0..15 -> 4x4 sprite sheet col/row).
 * Bitmask layout keeps art hand-off strictly deterministic across Eras 2-6.
 */
export const PATH_BITMASK_VARIANTS: readonly PathBitmaskVariantSpec[] = Object.freeze([
  { bitmask: 0, slug: 'isolated', gridCol: 0, gridRow: 0, connections: 'None' },
  { bitmask: 1, slug: 'end_n', gridCol: 1, gridRow: 0, connections: 'N' },
  { bitmask: 2, slug: 'end_e', gridCol: 2, gridRow: 0, connections: 'E' },
  { bitmask: 3, slug: 'corner_ne', gridCol: 3, gridRow: 0, connections: 'N + E' },
  { bitmask: 4, slug: 'end_s', gridCol: 0, gridRow: 1, connections: 'S' },
  { bitmask: 5, slug: 'straight_ns', gridCol: 1, gridRow: 1, connections: 'N + S' },
  { bitmask: 6, slug: 'corner_es', gridCol: 2, gridRow: 1, connections: 'E + S' },
  { bitmask: 7, slug: 'tee_nes', gridCol: 3, gridRow: 1, connections: 'N + E + S' },
  { bitmask: 8, slug: 'end_w', gridCol: 0, gridRow: 2, connections: 'W' },
  { bitmask: 9, slug: 'corner_nw', gridCol: 1, gridRow: 2, connections: 'N + W' },
  { bitmask: 10, slug: 'straight_ew', gridCol: 2, gridRow: 2, connections: 'E + W' },
  { bitmask: 11, slug: 'tee_new', gridCol: 3, gridRow: 2, connections: 'N + E + W' },
  { bitmask: 12, slug: 'corner_sw', gridCol: 0, gridRow: 3, connections: 'S + W' },
  { bitmask: 13, slug: 'tee_nsw', gridCol: 1, gridRow: 3, connections: 'N + S + W' },
  { bitmask: 14, slug: 'tee_esw', gridCol: 2, gridRow: 3, connections: 'E + S + W' },
  { bitmask: 15, slug: 'cross_nesw', gridCol: 3, gridRow: 3, connections: 'N + E + S + W' },
]);

export function toPathCoordKey(coord: Pick<GridCoordinate, 'x' | 'y'>): string {
  return `${coord.x},${coord.y}`;
}

export function computePathBitmask(
  coord: Pick<GridCoordinate, 'x' | 'y'>,
  occupiedPathKeys: ReadonlySet<string>
): PathBitmask {
  let mask = 0;
  if (occupiedPathKeys.has(`${coord.x},${coord.y - 1}`)) mask |= PATH_BIT_N;
  if (occupiedPathKeys.has(`${coord.x + 1},${coord.y}`)) mask |= PATH_BIT_E;
  if (occupiedPathKeys.has(`${coord.x},${coord.y + 1}`)) mask |= PATH_BIT_S;
  if (occupiedPathKeys.has(`${coord.x - 1},${coord.y}`)) mask |= PATH_BIT_W;
  return mask as PathBitmask;
}

export function computePathBitmaskMap(
  coords: readonly Pick<GridCoordinate, 'x' | 'y'>[]
): Map<string, PathBitmask> {
  const occupied = new Set<string>();
  for (const c of coords) {
    occupied.add(`${c.x},${c.y}`);
  }
  const result = new Map<string, PathBitmask>();
  for (const c of coords) {
    const key = `${c.x},${c.y}`;
    if (!result.has(key)) {
      result.set(key, computePathBitmask(c, occupied));
    }
  }
  return result;
}

/**
 * 4-connected Manhattan supercover interpolation between two integer grid cells.
 * Guarantees every intermediate tile shares a cardinal edge (zero diagonal skips during fast pointer drags).
 */
export function interpolateManhattanPath(
  from: GridCoordinate,
  to: GridCoordinate
): GridCoordinate[] {
  const x0 = Math.trunc(from.x);
  const y0 = Math.trunc(from.y);
  const x1 = Math.trunc(to.x);
  const y1 = Math.trunc(to.y);

  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;

  const cells: GridCoordinate[] = [{ x: x0, y: y0 }];
  if (dx === 0 && dy === 0) {
    return cells;
  }

  let cx = x0;
  let cy = y0;
  // Walk strictly by orthogonal steps following the line slope cleanly
  let err = dx - dy;
  while (cx !== x1 || cy !== y1) {
    const e2 = 2 * err;
    if (e2 >= -dy && cx !== x1) {
      err -= dy;
      cx += sx;
      cells.push({ x: cx, y: cy });
    } else if (cy !== y1) {
      err += dx;
      cy += sy;
      cells.push({ x: cx, y: cy });
    }
  }

  return cells;
}

export type PathPlacementBlockReason =
  | PlacementFailureReason
  | 'GHOST_OVERLAP'
  | 'ALREADY_PATH';

export interface PathCellValidationResult {
  readonly isValid: boolean;
  readonly reason?: PathPlacementBlockReason;
}

/**
 * Validates whether a single 1x1 Path tile can be painted onto `coord`.
 * Rejects locked/outside cells, building footprints, draft building ghost footprints,
 * and already-placed/already-drafted path coordinates.
 */
export function validatePathPlacementOnGrid(params: {
  readonly gridMap: GridMap;
  readonly coord: GridCoordinate;
  readonly draftGhosts?: readonly DraftBuildingGhost[];
  readonly occupiedPathKeys?: ReadonlySet<string>;
  readonly unrevealedChunkOrigin?: GridCoordinate | null;
}): PathCellValidationResult {
  const { coord, gridMap, draftGhosts, occupiedPathKeys, unrevealedChunkOrigin } = params;

  if (!Number.isInteger(coord.x) || !Number.isInteger(coord.y)) {
    return { isValid: false, reason: 'CELL_OUTSIDE_GRID' };
  }

  if (unrevealedChunkOrigin && isCellInChunk(coord, unrevealedChunkOrigin)) {
    return { isValid: false, reason: 'CELL_LOCKED' };
  }

  if (!gridMap.isCellUnlocked(coord.x, coord.y)) {
    return { isValid: false, reason: 'CELL_LOCKED' };
  }

  if (gridMap.getOccupyingBuilding(coord.x, coord.y)) {
    return { isValid: false, reason: 'CELL_OCCUPIED' };
  }

  if (Array.isArray(draftGhosts)) {
    for (const ghost of draftGhosts) {
      const def = getBuildingDefinition(ghost.definitionId);
      if (!def) continue;
      const footprintCoords = getFootprintCoordinates(ghost.position, def.footprint);
      if (footprintCoords.some((c) => c.x === coord.x && c.y === coord.y)) {
        return { isValid: false, reason: 'GHOST_OVERLAP' };
      }
    }
  }

  if (occupiedPathKeys && occupiedPathKeys.has(`${coord.x},${coord.y}`)) {
    return { isValid: false, reason: 'ALREADY_PATH' };
  }

  return { isValid: true };
}

/**
 * Resolves the display Era for the next Path tile to be popped FIFO from `inventory`.
 */
export function getNextPathBrushEra(
  inventory: readonly InventoryItemStack[] | undefined | null,
  fallbackEra: CivilizationEra,
  draftOffset = 0
): CivilizationEra {
  const stack = Array.isArray(inventory)
    ? inventory.find((s) => s.definitionId === PATH_ITEM_ID)
    : undefined;
  const safeFallback = isPathEraUnlocked(fallbackEra) ? fallbackEra : 'BRONZE_AGE';
  if (!stack || stack.paidUnitCoins.length === 0) {
    return safeFallback;
  }
  const idx = Math.max(0, Math.min(stack.paidUnitCoins.length - 1, Math.trunc(draftOffset)));
  const unitEra = stack.unitEras?.[idx];
  if (unitEra && isPathEraUnlocked(unitEra)) {
    return unitEra;
  }
  return isPathEraUnlocked(stack.purchasedEra) ? stack.purchasedEra : safeFallback;
}
