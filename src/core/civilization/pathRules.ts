/**
 * Pure 4-bit Explicit Rail Connection (`conn` + `blocked`), Drag-Stroke Interpolation,
 * Edge Toggle & Placement Validation for Roads/Paths (P7.9d).
 * Zero UI, DOM, or Storage dependencies.
 *
 * Bitmask convention (canonical):
 *   N = 1 (y - 1), opp = 4 (S)
 *   E = 2 (x + 1), opp = 8 (W)
 *   S = 4 (y + 1), opp = 1 (N)
 *   W = 8 (x - 1), opp = 2 (E)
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
import { CHUNK_HEIGHT, CHUNK_WIDTH } from './constants.ts';
import { isPathEraUnlocked } from './pathPricing.ts';

function isCellInChunk(cell: GridCoordinate, origin: GridCoordinate): boolean {
  return (
    cell.x >= origin.x &&
    cell.x < origin.x + CHUNK_WIDTH &&
    cell.y >= origin.y &&
    cell.y < origin.y + CHUNK_HEIGHT
  );
}

export const PATH_BIT_N = 1 as const;
export const PATH_BIT_E = 2 as const;
export const PATH_BIT_S = 4 as const;
export const PATH_BIT_W = 8 as const;

export const PATH_CONN_N = PATH_BIT_N;
export const PATH_CONN_E = PATH_BIT_E;
export const PATH_CONN_S = PATH_BIT_S;
export const PATH_CONN_W = PATH_BIT_W;

export type PathBitmask = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;
export type PathConnMask = PathBitmask;
export type PathCardinalBit = 1 | 2 | 4 | 8;

export interface PathCardinalDirSpec {
  readonly bit: PathCardinalBit;
  readonly opp: PathCardinalBit;
  readonly dx: -1 | 0 | 1;
  readonly dy: -1 | 0 | 1;
}

export const PATH_CARDINAL_DIRS: readonly PathCardinalDirSpec[] = Object.freeze([
  { bit: PATH_CONN_N, opp: PATH_CONN_S, dx: 0, dy: -1 },
  { bit: PATH_CONN_E, opp: PATH_CONN_W, dx: 1, dy: 0 },
  { bit: PATH_CONN_S, opp: PATH_CONN_N, dx: 0, dy: 1 },
  { bit: PATH_CONN_W, opp: PATH_CONN_E, dx: -1, dy: 0 },
]);

export interface PathBitmaskVariantSpec {
  readonly bitmask: PathBitmask;
  readonly slug: string;
  readonly gridCol: number;
  readonly gridRow: number;
  readonly connections: string;
}

/**
 * Canonical 16-variant rail connection lookup table (conn 0..15 -> 4x4 sprite sheet col/row).
 * Layout keeps art hand-off strictly deterministic across Eras 2-6 (64x64 packed PNG).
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

export function oppositePathBit(bit: number): PathCardinalBit | 0 {
  if (bit === PATH_CONN_N) return PATH_CONN_S;
  if (bit === PATH_CONN_E) return PATH_CONN_W;
  if (bit === PATH_CONN_S) return PATH_CONN_N;
  if (bit === PATH_CONN_W) return PATH_CONN_E;
  return 0;
}

export function popcountPathMask(mask: number): number {
  let v = mask & 0b1111;
  let count = 0;
  while (v > 0) {
    count += v & 1;
    v >>= 1;
  }
  return count;
}

export function getCardinalDir(
  from: Pick<GridCoordinate, 'x' | 'y'>,
  to: Pick<GridCoordinate, 'x' | 'y'>
): PathCardinalBit | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === -1) return PATH_CONN_N;
  if (dx === 1 && dy === 0) return PATH_CONN_E;
  if (dx === 0 && dy === 1) return PATH_CONN_S;
  if (dx === -1 && dy === 0) return PATH_CONN_W;
  return null;
}

export function stepCoordInDir(
  coord: Pick<GridCoordinate, 'x' | 'y'>,
  dirBit: number
): GridCoordinate {
  if (dirBit === PATH_CONN_N) return { x: coord.x, y: coord.y - 1 };
  if (dirBit === PATH_CONN_E) return { x: coord.x + 1, y: coord.y };
  if (dirBit === PATH_CONN_S) return { x: coord.x, y: coord.y + 1 };
  if (dirBit === PATH_CONN_W) return { x: coord.x - 1, y: coord.y };
  return { x: coord.x, y: coord.y };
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
 * Legacy v12 -> v13 migration helper: derives explicit `conn` from 4-way cardinal neighbors
 * so existing P7.9 roads keep 100% identical connectivity upon upgrading to rail topology.
 */
export function computeLegacyAdjacentConnMask(
  coord: Pick<GridCoordinate, 'x' | 'y'>,
  occupiedPathKeys: ReadonlySet<string>
): PathConnMask {
  return computePathBitmask(coord, occupiedPathKeys);
}

export interface RailTileNode {
  readonly x: number;
  readonly y: number;
  readonly conn: number;
  readonly blocked?: number;
  readonly isPlaced?: boolean;
  readonly isNew?: boolean;
}

interface MutableRailNode {
  x: number;
  y: number;
  conn: number;
  blocked: number;
  isPlaced: boolean;
  isNew: boolean;
}

function connectIfNotBlocked(
  nodes: Map<string, MutableRailNode>,
  keyA: string,
  keyB: string,
  dirAtoB: PathCardinalBit
): boolean {
  const nodeA = nodes.get(keyA);
  const nodeB = nodes.get(keyB);
  const opp = oppositePathBit(dirAtoB);
  if (!nodeA || !nodeB || opp === 0) return false;

  // Decision #2 & Rule J4: blocked always beats brush
  if ((nodeA.blocked & dirAtoB) !== 0 || (nodeB.blocked & opp) !== 0) {
    return false;
  }

  nodeA.conn = (nodeA.conn | dirAtoB) & 0b1111;
  nodeB.conn = (nodeB.conn | opp) & 0b1111;
  return true;
}

export interface ApplyRailStrokeParams {
  readonly existingTiles: ReadonlyMap<string, RailTileNode>;
  readonly rawTrace: readonly GridCoordinate[];
  readonly maxNewTiles: number;
  readonly isNewCellAllowed: (coord: GridCoordinate) => boolean;
  /** Decision #5 (J3 Head-on Stop): default true */
  readonly autoConnectHeadOnTip?: boolean;
}

export interface RailTilePatch {
  readonly x: number;
  readonly y: number;
  readonly conn: PathConnMask;
  readonly blocked?: number;
}

export interface ApplyRailStrokeResult {
  readonly addedOrder: readonly string[];
  readonly createdTiles: readonly RailTilePatch[];
  readonly existingUpdates: readonly RailTilePatch[];
  readonly nodes: ReadonlyMap<string, RailTileNode>;
}

/**
 * Core Stroke-to-Conn rail routing algorithm (P7.9d).
 *
 * Rules enforced:
 * - Only consecutive 4-connected steps in `rawTrace` create edges (parallel adjacent strokes never stick).
 * - J1: Dragging from / onto / across existing tiles links into T / + junctions cleanly.
 * - J2 (Decision #3): Single tap on 1 empty tile links ONLY to a collinear straight dead-end tip
 *   (`popcount(nb.conn) === 1` with `nb.conn === dir(c0 -> nb)`); never sticks to side lanes or isolated `conn=0`.
 * - J3 (Decision #5): Head-on stop links the last step into an adjacent tile directly ahead along stroke heading.
 * - J4 (Decision #2): Respects existing `blocked` bits absolutely (`blocked` beats brush).
 */
export function applyRailStroke(params: ApplyRailStrokeParams): ApplyRailStrokeResult {
  const autoConnectHeadOnTip = params.autoConnectHeadOnTip ?? true;
  const maxNewTiles = Math.max(0, Math.trunc(params.maxNewTiles));

  const nodes = new Map<string, MutableRailNode>();
  const initialConnByKey = new Map<string, number>();

  for (const [key, node] of params.existingTiles.entries()) {
    const cleanConn = Math.trunc(node.conn) & 0b1111;
    const cleanBlocked = Math.trunc(node.blocked ?? 0) & 0b1111;
    nodes.set(key, {
      x: node.x,
      y: node.y,
      conn: cleanConn,
      blocked: cleanBlocked,
      isPlaced: Boolean(node.isPlaced),
      isNew: false,
    });
    initialConnByKey.set(key, cleanConn);
  }

  const addedOrder: string[] = [];
  type TraceStep = { readonly coord: GridCoordinate; readonly key: string } | null;
  const traceSeq: TraceStep[] = [];
  const validNonNullKeys: string[] = [];
  let prevRawKey: string | null = null;

  for (const rawStep of params.rawTrace) {
    const step: GridCoordinate = { x: Math.trunc(rawStep.x), y: Math.trunc(rawStep.y) };
    const key = toPathCoordKey(step);
    if (key === prevRawKey) {
      continue;
    }
    prevRawKey = key;

    if (nodes.has(key)) {
      traceSeq.push({ coord: step, key });
      validNonNullKeys.push(key);
      continue;
    }

    if (addedOrder.length < maxNewTiles && params.isNewCellAllowed(step)) {
      nodes.set(key, {
        x: step.x,
        y: step.y,
        conn: 0,
        blocked: 0,
        isPlaced: false,
        isNew: true,
      });
      addedOrder.push(key);
      traceSeq.push({ coord: step, key });
      validNonNullKeys.push(key);
    } else {
      // Obstacle / locked cell / stock limit breaks cursor continuity cleanly
      traceSeq.push(null);
    }
  }

  // 1. Connect consecutive valid steps along the stroke trajectory
  for (let i = 0; i < traceSeq.length - 1; i += 1) {
    const a = traceSeq[i];
    const b = traceSeq[i + 1];
    if (!a || !b) continue;
    const dir = getCardinalDir(a.coord, b.coord);
    if (!dir) continue;
    connectIfNotBlocked(nodes, a.key, b.key, dir);
  }

  // 2. Single-tap collinear dead-end extension (J2 / Decision #3)
  if (validNonNullKeys.length === 1 && addedOrder.length === 1) {
    const singleKey = validNonNullKeys[0];
    const singleNode = nodes.get(singleKey);
    if (singleNode) {
      for (const dirSpec of PATH_CARDINAL_DIRS) {
        const nbCoord = stepCoordInDir(singleNode, dirSpec.bit);
        const nbKey = toPathCoordKey(nbCoord);
        const nb = nodes.get(nbKey);
        if (!nb) continue;
        // Collinear dead-end tip: neighbor has popcount === 1 pointing away from singleNode (so open tip points at singleNode)
        if (popcountPathMask(nb.conn) === 1 && (nb.conn & 0b1111) === dirSpec.bit) {
          connectIfNotBlocked(nodes, singleKey, nbKey, dirSpec.bit);
        }
      }
    }
  } else if (autoConnectHeadOnTip && traceSeq.length >= 2) {
    // 3. Head-on stop (J3 / Decision #5)
    const tail = traceSeq[traceSeq.length - 1];
    const prev = traceSeq[traceSeq.length - 2];
    if (tail && prev) {
      const heading = getCardinalDir(prev.coord, tail.coord);
      if (heading) {
        const aheadCoord = stepCoordInDir(tail.coord, heading);
        const aheadKey = toPathCoordKey(aheadCoord);
        if (nodes.has(aheadKey)) {
          connectIfNotBlocked(nodes, tail.key, aheadKey, heading);
        }
      }
    }
  }

  const createdTiles: RailTilePatch[] = [];
  for (const key of addedOrder) {
    const n = nodes.get(key);
    if (!n) continue;
    createdTiles.push({
      x: n.x,
      y: n.y,
      conn: (n.conn & 0b1111) as PathConnMask,
      ...(n.blocked !== 0 ? { blocked: n.blocked & 0b1111 } : {}),
    });
  }

  const existingUpdates: RailTilePatch[] = [];
  for (const [key, n] of nodes.entries()) {
    if (n.isNew) continue;
    const before = initialConnByKey.get(key) ?? 0;
    const after = n.conn & 0b1111;
    if (before !== after) {
      existingUpdates.push({
        x: n.x,
        y: n.y,
        conn: after as PathConnMask,
        ...(n.blocked !== 0 ? { blocked: n.blocked & 0b1111 } : {}),
      });
    }
  }

  return {
    addedOrder,
    createdTiles,
    existingUpdates,
    nodes,
  };
}

export interface ToggleRailEdgeResult<T extends { x: number; y: number; conn: number; blocked?: number }> {
  readonly changed: boolean;
  readonly connected: boolean;
  readonly tiles: T[];
}

/**
 * Toggles or sets the rail connection bit between two orthogonally adjacent tiles `coordA` and `coordB`.
 * Maintains 100% symmetry on `conn` & `blocked` and enforces `(conn & blocked) === 0`.
 */
export function toggleRailEdge<T extends { x: number; y: number; conn: number; blocked?: number }>(
  tiles: readonly T[],
  coordA: Pick<GridCoordinate, 'x' | 'y'>,
  coordB: Pick<GridCoordinate, 'x' | 'y'>,
  targetConnected?: boolean
): ToggleRailEdgeResult<T> {
  const dirAtoB = getCardinalDir(coordA, coordB);
  if (!dirAtoB) {
    return { changed: false, connected: false, tiles: [...tiles] };
  }
  const dirBtoA = oppositePathBit(dirAtoB);
  if (dirBtoA === 0) {
    return { changed: false, connected: false, tiles: [...tiles] };
  }

  const keyA = toPathCoordKey(coordA);
  const keyB = toPathCoordKey(coordB);
  const idxA = tiles.findIndex((t) => toPathCoordKey(t) === keyA);
  const idxB = tiles.findIndex((t) => toPathCoordKey(t) === keyB);
  if (idxA === -1 || idxB === -1) {
    return { changed: false, connected: false, tiles: [...tiles] };
  }

  const tileA = tiles[idxA];
  const tileB = tiles[idxB];
  const currentlyConnected =
    ((tileA.conn & dirAtoB) !== 0) && ((tileB.conn & dirBtoA) !== 0);
  const nextConnected =
    typeof targetConnected === 'boolean' ? targetConnected : !currentlyConnected;

  let nextConnA = Math.trunc(tileA.conn) & 0b1111;
  let nextBlockedA = Math.trunc(tileA.blocked ?? 0) & 0b1111;
  let nextConnB = Math.trunc(tileB.conn) & 0b1111;
  let nextBlockedB = Math.trunc(tileB.blocked ?? 0) & 0b1111;

  if (nextConnected) {
    nextConnA = (nextConnA | dirAtoB) & 0b1111;
    nextBlockedA = nextBlockedA & ~dirAtoB;
    nextConnB = (nextConnB | dirBtoA) & 0b1111;
    nextBlockedB = nextBlockedB & ~dirBtoA;
  } else {
    nextConnA = nextConnA & ~dirAtoB;
    nextBlockedA = (nextBlockedA | dirAtoB) & 0b1111;
    nextConnB = nextConnB & ~dirBtoA;
    nextBlockedB = (nextBlockedB | dirBtoA) & 0b1111;
  }

  const changed =
    nextConnA !== (Math.trunc(tileA.conn) & 0b1111) ||
    nextBlockedA !== (Math.trunc(tileA.blocked ?? 0) & 0b1111) ||
    nextConnB !== (Math.trunc(tileB.conn) & 0b1111) ||
    nextBlockedB !== (Math.trunc(tileB.blocked ?? 0) & 0b1111);

  const nextTiles = tiles.map((tile, idx) => {
    if (idx !== idxA && idx !== idxB) return tile;
    const nextConn = idx === idxA ? nextConnA : nextConnB;
    const nextBlocked = idx === idxA ? nextBlockedA : nextBlockedB;
    const copy = { ...tile, conn: nextConn };
    if (nextBlocked !== 0) {
      copy.blocked = nextBlocked;
    } else {
      delete copy.blocked;
    }
    return copy;
  });

  return {
    changed,
    connected: nextConnected,
    tiles: nextTiles,
  };
}

/**
 * Removes `removedCoords` from `tiles` and clears BOTH `conn` and `blocked` bits pointing
 * toward every removed cell on all surviving neighbors (Decision #6).
 */
export function clearNeighborRailBits<T extends { x: number; y: number; conn: number; blocked?: number }>(
  tiles: readonly T[],
  removedCoords: readonly Pick<GridCoordinate, 'x' | 'y'>[]
): {
  readonly remaining: T[];
  readonly removed: T[];
} {
  if (removedCoords.length === 0) {
    return { remaining: [...tiles], removed: [] };
  }

  const removedSet = new Set<string>(removedCoords.map((c) => toPathCoordKey(c)));
  const removed: T[] = [];
  const remaining: T[] = [];

  for (const tile of tiles) {
    const key = toPathCoordKey(tile);
    if (removedSet.has(key)) {
      removed.push(tile);
      continue;
    }

    let nextConn = Math.trunc(tile.conn) & 0b1111;
    let nextBlocked = Math.trunc(tile.blocked ?? 0) & 0b1111;
    let dirty = false;

    for (const dirSpec of PATH_CARDINAL_DIRS) {
      const nbKey = toPathCoordKey(stepCoordInDir(tile, dirSpec.bit));
      if (removedSet.has(nbKey)) {
        if ((nextConn & dirSpec.bit) !== 0 || (nextBlocked & dirSpec.bit) !== 0) {
          nextConn &= ~dirSpec.bit;
          nextBlocked &= ~dirSpec.bit;
          dirty = true;
        }
      }
    }

    if (!dirty) {
      remaining.push(tile);
    } else {
      const copy = { ...tile, conn: nextConn };
      if (nextBlocked !== 0) {
        copy.blocked = nextBlocked;
      } else {
        delete copy.blocked;
      }
      remaining.push(copy);
    }
  }

  return { remaining, removed };
}

/**
 * Non-destructive topology normalizer for rail tile lists:
 * 1. Strips out-of-range / invalid-neighbor `conn` & `blocked` bits.
 * 2. Enforces `blocked` symmetry via union (`blocked` wins over `conn`).
 * 3. Enforces `conn` symmetry via intersection (prevents phantom 1-sided edges).
 */
export function sanitizeRailTopology<T extends { x: number; y: number; conn: number; blocked?: number }>(
  tiles: readonly T[],
  isCellValid?: (coord: GridCoordinate) => boolean
): T[] {
  const byKey = new Map<
    string,
    {
      base: T;
      conn: number;
      blocked: number;
    }
  >();
  const orderedKeys: string[] = [];

  for (const tile of tiles) {
    if (!Number.isInteger(tile.x) || !Number.isInteger(tile.y)) continue;
    if (isCellValid && !isCellValid({ x: tile.x, y: tile.y })) continue;
    const key = toPathCoordKey(tile);
    if (byKey.has(key)) continue;
    byKey.set(key, {
      base: tile,
      conn: Number.isFinite(tile.conn) ? Math.trunc(tile.conn) & 0b1111 : 0,
      blocked: Number.isFinite(tile.blocked) ? Math.trunc(tile.blocked!) & 0b1111 : 0,
    });
    orderedKeys.push(key);
  }

  // Pass 1: strip bits pointing to missing neighbors
  for (const key of orderedKeys) {
    const entry = byKey.get(key)!;
    for (const dirSpec of PATH_CARDINAL_DIRS) {
      const nbKey = toPathCoordKey(stepCoordInDir(entry.base, dirSpec.bit));
      if (!byKey.has(nbKey)) {
        entry.conn &= ~dirSpec.bit;
        entry.blocked &= ~dirSpec.bit;
      }
    }
  }

  // Pass 2: enforce symmetry and `(conn & blocked) === 0`
  for (const key of orderedKeys) {
    const a = byKey.get(key)!;
    for (const dirSpec of PATH_CARDINAL_DIRS) {
      const nbKey = toPathCoordKey(stepCoordInDir(a.base, dirSpec.bit));
      const b = byKey.get(nbKey);
      if (!b) continue;

      const eitherBlocked =
        ((a.blocked & dirSpec.bit) !== 0) || ((b.blocked & dirSpec.opp) !== 0);
      if (eitherBlocked) {
        a.blocked |= dirSpec.bit;
        b.blocked |= dirSpec.opp;
        a.conn &= ~dirSpec.bit;
        b.conn &= ~dirSpec.opp;
      } else {
        const bothConnected =
          ((a.conn & dirSpec.bit) !== 0) && ((b.conn & dirSpec.opp) !== 0);
        if (bothConnected) {
          a.conn |= dirSpec.bit;
          b.conn |= dirSpec.opp;
        } else {
          a.conn &= ~dirSpec.bit;
          b.conn &= ~dirSpec.opp;
        }
      }
    }
  }

  return orderedKeys.map((key) => {
    const entry = byKey.get(key)!;
    const copy = { ...entry.base, conn: entry.conn & 0b1111 };
    const blocked = entry.blocked & 0b1111;
    if (blocked !== 0) {
      copy.blocked = blocked;
    } else {
      delete copy.blocked;
    }
    return copy;
  });
}

/**
 * Atomically merges `incomingTiles` into `placedTiles` during `CONFIRM_PLACEMENTS`,
 * propagating incoming `conn` & `blocked` bits onto existing `placed` neighbors symmetrically
 * before sanitizing topology.
 */
export function reconcileRailAdjacencyOnCommit<
  T extends { x: number; y: number; conn: number; blocked?: number },
>(
  placedTiles: readonly T[],
  incomingTiles: readonly T[],
  isCellValid?: (coord: GridCoordinate) => boolean
): T[] {
  const byKey = new Map<
    string,
    {
      base: T;
      conn: number;
      blocked: number;
      isIncoming: boolean;
    }
  >();
  const orderedKeys: string[] = [];

  for (const tile of placedTiles) {
    const key = toPathCoordKey(tile);
    if (byKey.has(key)) continue;
    byKey.set(key, {
      base: tile,
      conn: Math.trunc(tile.conn) & 0b1111,
      blocked: Math.trunc(tile.blocked ?? 0) & 0b1111,
      isIncoming: false,
    });
    orderedKeys.push(key);
  }

  const incomingKeys: string[] = [];
  for (const tile of incomingTiles) {
    const key = toPathCoordKey(tile);
    if (byKey.has(key)) continue;
    byKey.set(key, {
      base: tile,
      conn: Math.trunc(tile.conn) & 0b1111,
      blocked: Math.trunc(tile.blocked ?? 0) & 0b1111,
      isIncoming: true,
    });
    orderedKeys.push(key);
    incomingKeys.push(key);
  }

  // Propagate edges between incoming tiles and existing placed neighbors
  for (const key of incomingKeys) {
    const inc = byKey.get(key)!;
    for (const dirSpec of PATH_CARDINAL_DIRS) {
      const nbKey = toPathCoordKey(stepCoordInDir(inc.base, dirSpec.bit));
      const nb = byKey.get(nbKey);
      if (!nb) {
        inc.conn &= ~dirSpec.bit;
        inc.blocked &= ~dirSpec.bit;
        continue;
      }

      const isBlocked =
        ((inc.blocked & dirSpec.bit) !== 0) || ((nb.blocked & dirSpec.opp) !== 0);
      if (isBlocked) {
        inc.blocked |= dirSpec.bit;
        nb.blocked |= dirSpec.opp;
        inc.conn &= ~dirSpec.bit;
        nb.conn &= ~dirSpec.opp;
      } else if ((inc.conn & dirSpec.bit) !== 0) {
        nb.conn |= dirSpec.opp;
      } else if (!nb.isIncoming) {
        nb.conn &= ~dirSpec.opp;
      }
    }
  }

  const merged: T[] = orderedKeys.map((key) => {
    const entry = byKey.get(key)!;
    const copy = { ...entry.base, conn: entry.conn & 0b1111 };
    const blocked = entry.blocked & 0b1111;
    if (blocked !== 0) {
      copy.blocked = blocked;
    } else {
      delete copy.blocked;
    }
    return copy;
  });

  return sanitizeRailTopology(merged, isCellValid);
}

export interface EffectiveRailPreviewEntry<
  P extends { x: number; y: number; conn: number; blocked?: number } = {
    x: number;
    y: number;
    conn: number;
    blocked?: number;
  },
> {
  readonly x: number;
  readonly y: number;
  readonly conn: PathConnMask;
  readonly blocked: number;
  readonly isDraft: boolean;
  readonly source: P;
}

/**
 * Computes non-mutating display `conn` & `blocked` for `placedPaths ∪ draftPaths` during Build Mode.
 * Formula for any placed tile P:
 *   effectiveConn(P) = (P.conn & ~draftCutMaskFromNeighbors(P)) | draftConnMaskFromNeighbors(P)
 * Removing/undoing a draft tile immediately restores P's exact persisted `P.conn`.
 */
export function computeEffectiveRailPathsForPreview<
  P extends { x: number; y: number; conn: number; blocked?: number },
  D extends { x: number; y: number; conn: number; blocked?: number },
>(
  placedPaths: readonly P[],
  draftPaths: readonly D[]
): Map<string, EffectiveRailPreviewEntry<P | D>> {
  const placedMap = new Map<string, P>();
  for (const p of placedPaths) {
    placedMap.set(toPathCoordKey(p), p);
  }
  const draftMap = new Map<string, D>();
  for (const d of draftPaths) {
    const key = toPathCoordKey(d);
    if (!placedMap.has(key) && !draftMap.has(key)) {
      draftMap.set(key, d);
    }
  }

  const result = new Map<string, EffectiveRailPreviewEntry<P | D>>();

  for (const [key, p] of placedMap.entries()) {
    let draftCutMask = 0;
    let draftConnMask = 0;
    const baseConn = Math.trunc(p.conn) & 0b1111;
    const baseBlocked = Math.trunc(p.blocked ?? 0) & 0b1111;

    for (const dirSpec of PATH_CARDINAL_DIRS) {
      const nbKey = toPathCoordKey(stepCoordInDir(p, dirSpec.bit));
      const d = draftMap.get(nbKey);
      if (!d) continue;
      const dBlocked = Math.trunc(d.blocked ?? 0) & 0b1111;
      const dConn = Math.trunc(d.conn) & 0b1111;
      if ((dBlocked & dirSpec.opp) !== 0 || (baseBlocked & dirSpec.bit) !== 0) {
        draftCutMask |= dirSpec.bit;
      } else if ((dConn & dirSpec.opp) !== 0) {
        draftConnMask |= dirSpec.bit;
      }
    }

    const effectiveConn = (((baseConn & ~draftCutMask) | draftConnMask) & 0b1111) as PathConnMask;
    const effectiveBlocked = (baseBlocked | draftCutMask) & 0b1111;
    result.set(key, {
      x: p.x,
      y: p.y,
      conn: effectiveConn,
      blocked: effectiveBlocked,
      isDraft: false,
      source: p,
    });
  }

  for (const [key, d] of draftMap.entries()) {
    let conn = Math.trunc(d.conn) & 0b1111;
    let blocked = Math.trunc(d.blocked ?? 0) & 0b1111;

    for (const dirSpec of PATH_CARDINAL_DIRS) {
      const nbKey = toPathCoordKey(stepCoordInDir(d, dirSpec.bit));
      const nbPlaced = placedMap.get(nbKey);
      const nbDraft = draftMap.get(nbKey);
      if (!nbPlaced && !nbDraft) {
        conn &= ~dirSpec.bit;
        blocked &= ~dirSpec.bit;
      } else if (nbPlaced) {
        const pBlocked = Math.trunc(nbPlaced.blocked ?? 0) & 0b1111;
        if ((pBlocked & dirSpec.opp) !== 0 || (blocked & dirSpec.bit) !== 0) {
          blocked |= dirSpec.bit;
          conn &= ~dirSpec.bit;
        }
      } else if (nbDraft) {
        const nbBlocked = Math.trunc(nbDraft.blocked ?? 0) & 0b1111;
        const nbConn = Math.trunc(nbDraft.conn) & 0b1111;
        if ((nbBlocked & dirSpec.opp) !== 0 || (blocked & dirSpec.bit) !== 0) {
          blocked |= dirSpec.bit;
          conn &= ~dirSpec.bit;
        } else if ((nbConn & dirSpec.opp) === 0) {
          conn &= ~dirSpec.bit;
        }
      }
    }

    result.set(key, {
      x: d.x,
      y: d.y,
      conn: (conn & 0b1111) as PathConnMask,
      blocked: blocked & 0b1111,
      isDraft: true,
      source: d,
    });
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

/**
 * Snaps `to` strictly along the dominant cardinal axis (horizontal or vertical) from `from`
 * when Shift straight-line lock is active during drag-painting.
 */
export function snapPathTargetCardinal(
  from: GridCoordinate,
  to: GridCoordinate
): GridCoordinate {
  const x0 = Math.trunc(from.x);
  const y0 = Math.trunc(from.y);
  const x1 = Math.trunc(to.x);
  const y1 = Math.trunc(to.y);
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  if (dx >= dy) {
    return { x: x1, y: y0 };
  }
  return { x: x0, y: y1 };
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
    return { isValid: false, reason: 'INVALID_COORDINATE' };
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
