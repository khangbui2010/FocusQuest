import {
  BuildingInstance,
  CivilizationEra,
} from '../../../core/civilization/buildingTypes.ts';
import { GridMap } from '../../../core/civilization/gridMap.ts';
import { ConstructionJob } from '../../../core/civilization/jobs.ts';
import { GridCoordinate } from '../../../core/civilization/types.ts';
import {
  FOUNDER_VILLAGER_ID,
  RetiredVillagerRecord,
  VILLAGE_DWELLING_DEFINITION_ID,
  findDwellingForEra,
} from '../../../core/civilization/villager.ts';
import { collectWalkableCells, coordKey } from '../../../core/civilization/villagerWander.ts';
import {
  AnyVillagerRole,
  VillagerAnimationName,
  VillagerDirection,
  getVillagerAnimationForDirection,
  getVillagerRoleEra,
} from './spriteRegistry.ts';
import { getVillagerEntryDirection } from './villagerEntryAnimation.ts';

export const MAX_CONCURRENT_VILLAGER_EXITS = 4;
export const VILLAGER_EXIT_TOTAL_DURATION_MS = 1500;
export const VILLAGER_EXIT_STEP_MS = 220;
export const VILLAGER_EXIT_FADE_OUT_MS = 400;
const MAX_EXIT_BFS_DEPTH = 6;

export type VillagerExitMode = 'walk-to-edge' | 'fade-in-place';

export interface VillagerExitPlan {
  readonly mode: VillagerExitMode;
  readonly startCell: GridCoordinate;
  readonly targetCell: GridCoordinate;
  readonly path: readonly GridCoordinate[];
  readonly steps: number;
  readonly stepMs: number;
  readonly walkDurationMs: number;
  readonly holdMs: number;
  readonly fadeOutMs: number;
  readonly totalDurationMs: number;
  readonly initialDirection: VillagerDirection;
}

export interface ActiveVillagerExit {
  readonly record: RetiredVillagerRecord;
  readonly plan: VillagerExitPlan;
  readonly startedAt: number;
  readonly previewElapsedMs?: number;
}

export interface VillagerExitFrame {
  readonly x: number;
  readonly y: number;
  readonly cell: GridCoordinate;
  readonly direction: VillagerDirection;
  readonly animation: VillagerAnimationName;
  readonly opacity: number;
  readonly elapsedMs: number;
  readonly progress: number;
  readonly finished: boolean;
}

interface ExitBfsNode {
  readonly cell: GridCoordinate;
  readonly depth: number;
  readonly parentKey: string | null;
}

const EXIT_CARDINAL_DELTAS: ReadonlyArray<readonly [number, number]> = Object.freeze([
  [0, 1],
  [1, 0],
  [-1, 0],
  [0, -1],
]);

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function isBorderOrForestEdge(
  cell: GridCoordinate,
  gridMap: GridMap,
  bounds: { readonly minX: number; readonly maxX: number; readonly minY: number; readonly maxY: number }
): boolean {
  if (
    cell.x <= bounds.minX ||
    cell.x >= bounds.maxX ||
    cell.y <= bounds.minY ||
    cell.y >= bounds.maxY
  ) {
    return true;
  }
  for (const [dx, dy] of EXIT_CARDINAL_DELTAS) {
    if (!gridMap.isCellUnlocked(cell.x + dx, cell.y + dy)) {
      return true;
    }
  }
  return false;
}

function reconstructPath(
  endKey: string,
  visited: ReadonlyMap<string, ExitBfsNode>
): GridCoordinate[] {
  const reversed: GridCoordinate[] = [];
  let cursor = visited.get(endKey);
  while (cursor) {
    reversed.push({ x: cursor.cell.x, y: cursor.cell.y });
    if (cursor.parentKey === null) break;
    cursor = visited.get(cursor.parentKey);
  }
  return reversed.reverse();
}

const EXIT_DWELLING_ERA_ORDER: readonly CivilizationEra[] = Object.freeze([
  'RENAISSANCE',
  'MEDIEVAL',
  'CLASSICAL',
  'IRON_AGE',
  'BRONZE_AGE',
  'STONE_AGE',
]);

export function resolveVillagerExitDwelling(
  buildings: readonly BuildingInstance[],
  jobs?: readonly ConstructionJob[] | null,
  preferredRole?: AnyVillagerRole | string | null
): BuildingInstance | undefined {
  if (preferredRole) {
    const roleEra = getVillagerRoleEra(preferredRole);
    if (roleEra) {
      const matched = findDwellingForEra(buildings, roleEra, jobs);
      if (matched) return matched;
    }
  }
  for (const era of EXIT_DWELLING_ERA_ORDER) {
    const found = findDwellingForEra(buildings, era, jobs);
    if (found) return found;
  }
  return undefined;
}

export function resolveVillagerExitStartCell(
  buildings: readonly BuildingInstance[],
  jobs?: readonly ConstructionJob[] | null,
  preferredRole?: AnyVillagerRole | string | null
): GridCoordinate | null {
  const dwelling = resolveVillagerExitDwelling(buildings, jobs, preferredRole);
  if (!dwelling) return null;
  const is3x3 =
    dwelling.definitionId === VILLAGE_DWELLING_DEFINITION_ID ||
    dwelling.definitionId === 'stone_age_study_cave';
  return { x: dwelling.position.x + 1, y: dwelling.position.y + (is3x3 ? 3 : 2) };
}

export interface ComputeVillagerExitInput {
  readonly record: RetiredVillagerRecord;
  readonly startCell?: GridCoordinate | null;
  readonly buildings: readonly BuildingInstance[];
  readonly gridMap: GridMap;
}

/**
 * Pure planner computing a bounded (~1.5s) retirement walk-off path toward a settlement/forest edge,
 * falling back cleanly to a fade-in-place when no path is walkable.
 */
export function computeVillagerExitPlan({
  record,
  startCell,
  buildings,
  gridMap,
}: ComputeVillagerExitInput): VillagerExitPlan {
  const { walkableSet, walkableCells } = collectWalkableCells(gridMap, buildings);
  const bounds = gridMap.getBoundingBox();

  const resolvedStart: GridCoordinate =
    startCell && walkableSet.has(coordKey(startCell))
      ? startCell
      : walkableCells.length > 0
      ? walkableCells[
          Math.abs(
            record.id.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 7)
          ) % walkableCells.length
        ]
      : startCell ?? { x: bounds.minX, y: bounds.minY };

  const startKey = coordKey(resolvedStart);
  if (!walkableSet.has(startKey) || walkableCells.length <= 1) {
    const holdMs = 300;
    const fadeOutMs = VILLAGER_EXIT_TOTAL_DURATION_MS - holdMs;
    return {
      mode: 'fade-in-place',
      startCell: resolvedStart,
      targetCell: resolvedStart,
      path: [resolvedStart],
      steps: 0,
      stepMs: 0,
      walkDurationMs: 0,
      holdMs,
      fadeOutMs,
      totalDurationMs: VILLAGER_EXIT_TOTAL_DURATION_MS,
      initialDirection: record.id === FOUNDER_VILLAGER_ID ? 'down' : 'down',
    };
  }

  const visited = new Map<string, ExitBfsNode>();
  const queue: ExitBfsNode[] = [{ cell: resolvedStart, depth: 0, parentKey: null }];
  visited.set(startKey, queue[0]);

  let head = 0;
  while (head < queue.length) {
    const current = queue[head++];
    if (current.depth >= MAX_EXIT_BFS_DEPTH) continue;
    const currentKey = coordKey(current.cell);

    for (const [dx, dy] of EXIT_CARDINAL_DELTAS) {
      const nx = current.cell.x + dx;
      const ny = current.cell.y + dy;
      const nKey = `${nx},${ny}`;
      if (visited.has(nKey) || !walkableSet.has(nKey)) continue;
      const node: ExitBfsNode = {
        cell: { x: nx, y: ny },
        depth: current.depth + 1,
        parentKey: currentKey,
      };
      visited.set(nKey, node);
      queue.push(node);
    }
  }

  const reachable = [...visited.values()].filter((n) => n.depth >= 1);
  const edgeNodes = reachable.filter((n) => isBorderOrForestEdge(n.cell, gridMap, bounds));
  const candidates = edgeNodes.length > 0 ? edgeNodes : reachable;

  if (candidates.length === 0) {
    const holdMs = 300;
    const fadeOutMs = VILLAGER_EXIT_TOTAL_DURATION_MS - holdMs;
    return {
      mode: 'fade-in-place',
      startCell: resolvedStart,
      targetCell: resolvedStart,
      path: [resolvedStart],
      steps: 0,
      stepMs: 0,
      walkDurationMs: 0,
      holdMs,
      fadeOutMs,
      totalDurationMs: VILLAGER_EXIT_TOTAL_DURATION_MS,
      initialDirection: 'down',
    };
  }

  const targetNode = [...candidates].sort((a, b) => {
    const scoreA = Math.abs(a.depth - 4);
    const scoreB = Math.abs(b.depth - 4);
    if (scoreA !== scoreB) return scoreA - scoreB;
    if (a.cell.y !== b.cell.y) return b.cell.y - a.cell.y;
    return a.cell.x - b.cell.x;
  })[0];

  const path = reconstructPath(coordKey(targetNode.cell), visited);
  const steps = Math.max(1, path.length - 1);
  const fadeOutMs = VILLAGER_EXIT_FADE_OUT_MS;
  const maxWalkBudget = Math.max(300, VILLAGER_EXIT_TOTAL_DURATION_MS - fadeOutMs);
  const stepMs = Math.max(110, Math.min(VILLAGER_EXIT_STEP_MS, Math.floor(maxWalkBudget / steps)));
  const walkDurationMs = steps * stepMs;
  const totalDurationMs = Math.min(
    VILLAGER_EXIT_TOTAL_DURATION_MS,
    walkDurationMs + fadeOutMs
  );
  const initialDirection =
    path.length >= 2 ? getVillagerEntryDirection(path[0], path[1]) : 'down';

  return {
    mode: 'walk-to-edge',
    startCell: path[0],
    targetCell: path[path.length - 1],
    path,
    steps,
    stepMs,
    walkDurationMs,
    holdMs: 0,
    fadeOutMs: Math.max(200, totalDurationMs - walkDurationMs),
    totalDurationMs,
    initialDirection,
  };
}

/**
 * Pure frame sampler returning exact interpolated grid coordinates, sprite animation, and opacity.
 */
export function sampleVillagerExitFrame(
  plan: VillagerExitPlan,
  elapsedMs: number
): VillagerExitFrame {
  const safeTotal = Math.max(1, plan.totalDurationMs);
  const clamped = Math.max(0, Math.min(safeTotal, Number.isFinite(elapsedMs) ? elapsedMs : 0));
  const progress = clamp01(clamped / safeTotal);
  const finished = clamped >= safeTotal;

  if (plan.mode === 'fade-in-place' || plan.steps === 0 || plan.path.length <= 1) {
    const fadeStart = plan.holdMs;
    const opacity =
      clamped <= fadeStart
        ? 1
        : plan.fadeOutMs > 0
        ? clamp01(1 - (clamped - fadeStart) / plan.fadeOutMs)
        : 0;
    return {
      x: plan.startCell.x,
      y: plan.startCell.y,
      cell: plan.startCell,
      direction: plan.initialDirection,
      animation: getVillagerAnimationForDirection(plan.initialDirection, false),
      opacity,
      elapsedMs: clamped,
      progress,
      finished,
    };
  }

  if (clamped < plan.walkDurationMs && plan.stepMs > 0) {
    const stepIndex = Math.min(plan.steps - 1, Math.floor(clamped / plan.stepMs));
    const stepProgress = clamp01((clamped - stepIndex * plan.stepMs) / plan.stepMs);
    const from = plan.path[stepIndex];
    const to = plan.path[stepIndex + 1];
    const direction = getVillagerEntryDirection(from, to);
    const fadeStart = Math.max(0, safeTotal - plan.fadeOutMs);
    const opacity =
      clamped >= fadeStart && plan.fadeOutMs > 0
        ? clamp01(1 - (clamped - fadeStart) / plan.fadeOutMs)
        : 1;

    return {
      x: from.x + (to.x - from.x) * stepProgress,
      y: from.y + (to.y - from.y) * stepProgress,
      cell: stepProgress >= 0.5 ? to : from,
      direction,
      animation: getVillagerAnimationForDirection(direction, true),
      opacity,
      elapsedMs: clamped,
      progress,
      finished,
    };
  }

  const endCell = plan.targetCell;
  const endDir =
    plan.path.length >= 2
      ? getVillagerEntryDirection(plan.path[plan.path.length - 2], plan.path[plan.path.length - 1])
      : plan.initialDirection;
  const fadeElapsed = clamped - plan.walkDurationMs;
  const opacity = plan.fadeOutMs > 0 ? clamp01(1 - fadeElapsed / plan.fadeOutMs) : 0;

  return {
    x: endCell.x,
    y: endCell.y,
    cell: endCell,
    direction: endDir,
    animation: getVillagerAnimationForDirection(endDir, false),
    opacity,
    elapsedMs: clamped,
    progress,
    finished,
  };
}
