import {
  BuildingInstance,
  BuildingLightAnchorPx,
} from '../../../core/civilization/buildingTypes.ts';
import {
  BuildingFootprint,
  GridCoordinate,
} from '../../../core/civilization/types.ts';
import {
  getSpritePixelToken,
  IndexedV3PaletteRegistry,
  isOpaqueStructurePixel,
  PixelSpriteMatrix,
} from './spriteData.ts';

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

export const MIN_BUILDING_TOUCH_TARGET_SCREEN_PX = 44;

export interface BuildingTouchRectInput {
  readonly leftPx: number;
  readonly footprintTopPx: number;
  readonly footprintWidthPx: number;
  readonly footprintHeightPx: number;
  readonly zoom?: number;
  readonly minScreenTargetPx?: number;
}

export interface BuildingTouchRect {
  readonly leftPx: number;
  readonly topPx: number;
  readonly widthPx: number;
  readonly heightPx: number;
}

/**
 * Computes the unscaled map-space touch rectangle centered on a building's footprint,
 * expanded when needed so the post-zoom screen hit target is at least 44x44 px.
 */
export function computeBuildingTouchRect(input: BuildingTouchRectInput): BuildingTouchRect {
  const {
    leftPx,
    footprintTopPx,
    footprintWidthPx,
    footprintHeightPx,
    zoom = 1,
    minScreenTargetPx = MIN_BUILDING_TOUCH_TARGET_SCREEN_PX,
  } = input;
  const effectiveZoom = zoom > 0 && Number.isFinite(zoom) ? zoom : 1;
  const minMapSpanPx =
    minScreenTargetPx > 0 && Number.isFinite(minScreenTargetPx)
      ? minScreenTargetPx / effectiveZoom
      : 0;
  const widthPx = Math.max(footprintWidthPx, minMapSpanPx);
  const heightPx = Math.max(footprintHeightPx, minMapSpanPx);
  return {
    leftPx: leftPx + (footprintWidthPx - widthPx) * 0.5,
    topPx: footprintTopPx + (footprintHeightPx - heightPx) * 0.5,
    widthPx,
    heightPx,
  };
}

export interface HitTestBuildingCandidate {
  readonly building: BuildingInstance;
  readonly footprint: BuildingFootprint;
  readonly sprite: PixelSpriteMatrix | null;
  readonly zIndex: number;
  readonly isUnderConstruction?: boolean;
}

export interface HitTestBuildingInput {
  /** Unscaled map-space X coordinate in pixels (tile X * cellSize, origin at (0,0) of grid). */
  readonly mapX: number;
  /** Unscaled map-space Y coordinate in pixels (tile Y * cellSize, origin at (0,0) of grid). */
  readonly mapY: number;
  readonly cellSize: number;
  /** Active camera zoom multiplier (default 1.0). Enforces >= 44x44 px screen target. */
  readonly zoom?: number;
  /** Minimum post-zoom screen touch target size in px (default 44). Set <= 0 to disable expansion. */
  readonly minScreenTargetPx?: number;
  readonly candidates: readonly HitTestBuildingCandidate[];
  readonly paletteRegistry?: IndexedV3PaletteRegistry;
}

/**
 * Unified map-inspect hit-test in front-to-back Y-sort order:
 * 1) Opaque sprite structure pixels (highest Y-sort wins; ignores transparent '.' and V2 shadow 'S').
 * 2) Exact building footprint fallback (guarantees under-construction _c0.._c3 scaffolds and sparse/small sprites stay selectable).
 * 3) Minimum 44x44 px post-zoom screen touch target centered on the footprint (highest Y-sort wins).
 */
export function hitTestBuildingAtMapPixel(input: HitTestBuildingInput): BuildingInstance | null {
  const {
    mapX,
    mapY,
    cellSize,
    zoom = 1,
    minScreenTargetPx = MIN_BUILDING_TOUCH_TARGET_SCREEN_PX,
    candidates,
    paletteRegistry,
  } = input;
  if (
    !Number.isFinite(mapX) ||
    !Number.isFinite(mapY) ||
    cellSize <= 0 ||
    candidates.length === 0
  ) {
    return null;
  }

  let isAlreadySorted = true;
  for (let i = 1; i < candidates.length; i++) {
    const prev = candidates[i - 1];
    const curr = candidates[i];
    if (
      curr.zIndex > prev.zIndex ||
      (curr.zIndex === prev.zIndex && curr.building.placedAt > prev.building.placedAt)
    ) {
      isAlreadySorted = false;
      break;
    }
  }

  const ordered = isAlreadySorted
    ? candidates
    : [...candidates].sort((a, b) => {
        if (b.zIndex !== a.zIndex) return b.zIndex - a.zIndex;
        return b.building.placedAt - a.building.placedAt;
      });

  const pixelScale = cellSize / 16;
  const effectiveZoom = zoom > 0 && Number.isFinite(zoom) ? zoom : 1;
  const minMapSpanPx =
    minScreenTargetPx > 0 && Number.isFinite(minScreenTargetPx)
      ? minScreenTargetPx / effectiveZoom
      : 0;

  let footprintFallbackHit: BuildingInstance | null = null;
  let expandedTargetFallbackHit: BuildingInstance | null = null;

  for (let i = 0; i < ordered.length; i++) {
    const candidate = ordered[i];
    const { building, footprint, sprite } = candidate;
    const leftPx = building.position.x * cellSize;
    const footprintTopPx = building.position.y * cellSize;
    const footprintWidthPx = footprint.width * cellSize;
    const footprintHeightPx = footprint.height * cellSize;
    const footprintRightPx = leftPx + footprintWidthPx;
    const footprintBottomPx = footprintTopPx + footprintHeightPx;

    if (sprite) {
      const spriteWidthPx = sprite.width * pixelScale;
      const spriteHeightPx = sprite.height * pixelScale;
      const spriteTopPx = footprintBottomPx - spriteHeightPx;

      if (
        mapX >= leftPx &&
        mapX < leftPx + spriteWidthPx &&
        mapY >= spriteTopPx &&
        mapY < footprintBottomPx
      ) {
        const px = Math.floor((mapX - leftPx) / pixelScale);
        const py = Math.floor((mapY - spriteTopPx) / pixelScale);
        if (px >= 0 && px < sprite.width && py >= 0 && py < sprite.height) {
          const tok = getSpritePixelToken(sprite, px, py);
          if (
            isOpaqueStructurePixel(
              tok,
              sprite.palette ?? 'tiny_town',
              sprite.paletteId,
              paletteRegistry
            )
          ) {
            return building;
          }
        }
      }
    }

    if (
      footprintFallbackHit === null &&
      mapX >= leftPx &&
      mapX < footprintRightPx &&
      mapY >= footprintTopPx &&
      mapY < footprintBottomPx
    ) {
      footprintFallbackHit = building;
    }

    if (
      expandedTargetFallbackHit === null &&
      minMapSpanPx > 0 &&
      (minMapSpanPx > footprintWidthPx || minMapSpanPx > footprintHeightPx)
    ) {
      const halfW = Math.max(footprintWidthPx, minMapSpanPx) * 0.5;
      const halfH = Math.max(footprintHeightPx, minMapSpanPx) * 0.5;
      const centerX = leftPx + footprintWidthPx * 0.5;
      const centerY = footprintTopPx + footprintHeightPx * 0.5;
      if (
        mapX >= centerX - halfW &&
        mapX < centerX + halfW &&
        mapY >= centerY - halfH &&
        mapY < centerY + halfH
      ) {
        expandedTargetFallbackHit = building;
      }
    }
  }

  return footprintFallbackHit ?? expandedTargetFallbackHit;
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
