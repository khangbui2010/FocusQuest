import {
  BuildingInstance,
  BuildingLightAnchorPx,
} from '../../../core/civilization/buildingTypes.ts';
import {
  BuildingFootprint,
  GridCoordinate,
} from '../../../core/civilization/types.ts';
import { isOpaqueStructurePixel, PixelSpriteMatrix } from './spriteData.ts';

export interface ComputeBuildingRenderRectInput {
  readonly position: GridCoordinate;
  readonly footprint: BuildingFootprint;
  readonly sprite: PixelSpriteMatrix | null;
  readonly renderMinX: number;
  readonly renderMinY: number;
  readonly cellSize: number;
}

export interface BuildingRenderRect {
  readonly leftPx: number;
  readonly footprintTopPx: number;
  readonly footprintWidthPx: number;
  readonly footprintHeightPx: number;
  readonly overflowTopPx: number;
  readonly spriteTopPx: number;
  readonly spriteWidthPx: number;
  readonly spriteHeightPx: number;
}

/**
 * Computes the screen-space footprint rectangle and bottom-anchored sprite rectangle.
 * The sprite's bottom edge is always flush with the footprint's bottom edge; any
 * `overflowTop` protrudes strictly upward into northern tiles.
 */
export function computeBuildingRenderRect(
  input: ComputeBuildingRenderRectInput
): BuildingRenderRect {
  const { position, footprint, sprite, renderMinX, renderMinY, cellSize } = input;
  const pixelScale = cellSize / 16;

  const leftPx = (position.x - renderMinX) * cellSize;
  const footprintTopPx = (position.y - renderMinY) * cellSize;
  const footprintWidthPx = footprint.width * cellSize;
  const footprintHeightPx = footprint.height * cellSize;

  const overflowTopPx = (sprite?.overflowTop ?? 0) * pixelScale;
  const spriteWidthPx = sprite ? sprite.width * pixelScale : footprintWidthPx;
  const spriteHeightPx = sprite ? sprite.height * pixelScale : footprintHeightPx;
  const spriteTopPx = footprintTopPx + footprintHeightPx - spriteHeightPx;

  return {
    leftPx,
    footprintTopPx,
    footprintWidthPx,
    footprintHeightPx,
    overflowTopPx,
    spriteTopPx,
    spriteWidthPx,
    spriteHeightPx,
  };
}

export interface ComputeYSortZIndexInput {
  /** Bottom grid row boundary in map tile coordinates (e.g., building y + footprint.height, or villager cell.y + 1). */
  readonly bottomEdgeRow: number;
  readonly renderMinY: number;
  /** Optional tie-breaker for entities sharing the exact same bottomEdgeRow (e.g., +1 for villagers on same row). */
  readonly laneOffset?: number;
}

/**
 * Unified Y-sort z-index formula shared by buildings and villagers inside the map shake layer.
 * Entities with larger `bottomEdgeRow` (further south) receive higher zIndex values so
 * southern objects naturally draw over the protruding upper portions of northern ones.
 */
export function computeYSortZIndex(input: ComputeYSortZIndexInput): number {
  const raw = (input.bottomEdgeRow - input.renderMinY) * 10 + (input.laneOffset ?? 0);
  return Math.max(1, Math.round(raw));
}

export interface HitTestBuildingCandidate {
  readonly building: BuildingInstance;
  readonly footprint: BuildingFootprint;
  readonly sprite: PixelSpriteMatrix | null;
  readonly zIndex: number;
}

export interface HitTestBuildingInput {
  /** Unscaled map-space X coordinate in pixels (tile X * cellSize, origin at (0,0) of grid). */
  readonly mapX: number;
  /** Unscaled map-space Y coordinate in pixels (tile Y * cellSize, origin at (0,0) of grid). */
  readonly mapY: number;
  readonly cellSize: number;
  readonly candidates: readonly HitTestBuildingCandidate[];
}

/**
 * Pixel-accurate hit-test for bottom-anchored overflow buildings in normal inspect mode.
 * Traverses candidates in front-to-back render order (highest zIndex first), hitting
 * opaque structure pixels while ignoring transparent '.' and Palette V2 ground shadow 'S'.
 */
export function hitTestBuildingAtMapPixel(input: HitTestBuildingInput): BuildingInstance | null {
  const { mapX, mapY, cellSize, candidates } = input;
  if (!Number.isFinite(mapX) || !Number.isFinite(mapY) || cellSize <= 0) {
    return null;
  }

  const ordered = [...candidates].sort((a, b) => {
    if (b.zIndex !== a.zIndex) return b.zIndex - a.zIndex;
    return b.building.placedAt - a.building.placedAt;
  });

  const pixelScale = cellSize / 16;

  for (const candidate of ordered) {
    const { building, footprint, sprite } = candidate;
    const leftPx = building.position.x * cellSize;
    const footprintTopPx = building.position.y * cellSize;
    const footprintWidthPx = footprint.width * cellSize;
    const footprintBottomPx = footprintTopPx + footprint.height * cellSize;

    if (!sprite) {
      if (
        mapX >= leftPx &&
        mapX < leftPx + footprintWidthPx &&
        mapY >= footprintTopPx &&
        mapY < footprintBottomPx
      ) {
        return building;
      }
      continue;
    }

    const spriteWidthPx = sprite.width * pixelScale;
    const spriteHeightPx = sprite.height * pixelScale;
    const spriteTopPx = footprintBottomPx - spriteHeightPx;

    if (
      mapX < leftPx ||
      mapX >= leftPx + spriteWidthPx ||
      mapY < spriteTopPx ||
      mapY >= footprintBottomPx
    ) {
      continue;
    }

    const px = Math.floor((mapX - leftPx) / pixelScale);
    const py = Math.floor((mapY - spriteTopPx) / pixelScale);
    if (px < 0 || px >= sprite.width || py < 0 || py >= sprite.height) {
      continue;
    }

    const ch = sprite.rows[py]?.[px] ?? '.';
    if (isOpaqueStructurePixel(ch, sprite.palette ?? 'tiny_town')) {
      return building;
    }
  }

  return null;
}

/**
 * Resolves a pixel anchor inside a sprite (whose top is `overflowTopPx` pixels above footprint.y)
 * into map-tile coordinates for warm light overlays.
 */
export function resolveAnchorLightTiles(
  position: GridCoordinate,
  _footprint: BuildingFootprint,
  anchorPx: BuildingLightAnchorPx,
  defaultOverflowTopPx = 0
): { readonly xTiles: number; readonly yTiles: number } {
  const ov = anchorPx.overflowTopPx ?? defaultOverflowTopPx;
  return {
    xTiles: position.x + anchorPx.x / 16,
    yTiles: position.y + (anchorPx.y - ov) / 16,
  };
}
