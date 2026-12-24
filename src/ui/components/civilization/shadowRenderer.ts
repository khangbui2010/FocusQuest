/**
 * Dynamic sun-shadow mask cache, affine projection math, and single-pass offscreen
 * composite renderer for Focus Quest buildings (P8.20 / VIS-2).
 *
 * Strictly visual:
 * - Zero mutations to sprite data or SHA-256 hashes.
 * - Excludes V2 ground-shadow pixels ('S') from shadow masks and base-row bounds.
 * - Draws all opaque shadow silhouettes onto ONE offscreen buffer and composites ONCE
 *   onto the visible map shadow canvas at `globalAlpha = sun.intensity` so overlapping
 *   building shadows never double-darken.
 */

import { BuildingFootprint } from '../../../core/civilization/types.ts';
import { ShadowEffectLevel } from '../../../core/graphics/graphicsSettings.ts';
import {
  SUN_TUNING,
  SunState,
  computeShadowAffineMatrix,
  clampShadowLengthForHeight,
} from '../../../core/visuals/sunModel.ts';
import { PACKED_TILE_PX } from './TileImage.tsx';
import { PixelSpriteMatrix, isOpaqueStructurePixel } from './spriteData.ts';

/** Deep cool-olive shadow tint matching Stardew-style sunlit grass/road shadows. */
export const DYNAMIC_SHADOW_COLOR = '#111b14';
export const FULL_SWEEP_MAX_DRAWS = 6;
export const FULL_SWEEP_TARGET_STEP_PX = 3;

export interface ShadowRun {
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

export interface SpriteShadowMaskMetrics {
  readonly spriteId: string;
  readonly width: number;
  readonly height: number;
  /** Row index (0-based) of the highest opaque structure pixel. */
  readonly firstOpaqueRow: number;
  /** Row index (0-based) of the bottom-most opaque structure pixel (contact row above 'S'). */
  readonly yBase: number;
  /** Horizontal opaque pixel span on the bottom contact band (for base rects & degenerate dir.y). */
  readonly baseMinX: number;
  readonly baseMaxX: number;
  /** Vertical height in art pixels from firstOpaqueRow through yBase (inclusive). */
  readonly bodyHeightPx: number;
  /** Run-length encoded opaque pixels (excluding '.' and V2 'S'). */
  readonly runs: readonly ShadowRun[];
  /** Approximate memory size of an RGBA alpha mask canvas for reporting. */
  readonly approxRgbaBytes: number;
}

export interface ShadowDrawCommandRect {
  readonly kind: 'rect';
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ShadowDrawCommandMask {
  readonly kind: 'mask';
  readonly spriteId: string;
  readonly matrix: {
    readonly a: number;
    readonly b: number;
    readonly c: number;
    readonly d: number;
    readonly e: number;
    readonly f: number;
  };
  readonly depthOffsetK: number;
  readonly effectiveLength: number;
}

export type ShadowDrawCommand = ShadowDrawCommandRect | ShadowDrawCommandMask;

export interface ShadowCanvasContextLike {
  imageSmoothingEnabled: boolean;
  globalAlpha: number;
  fillStyle: string | CanvasGradient | CanvasPattern;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  resetTransform?(): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  drawImage(image: unknown, dx: number, dy: number): void;
}

export interface OffscreenCanvasLike {
  width: number;
  height: number;
  getContext(type: '2d'): ShadowCanvasContextLike | null;
}

const maskMetricsCache = new Map<string, SpriteShadowMaskMetrics>();
const maskCanvasCache = new Map<string, OffscreenCanvasLike>();

/**
 * Pure RLE mask builder extracting solid structure pixels (never '.' and never V2 'S').
 * Safe on Node.js SSR and cached per sprite id.
 */
export function getSpriteShadowMaskMetrics(
  sprite: PixelSpriteMatrix,
  paletteRegistry?: Record<string, readonly string[]>
): SpriteShadowMaskMetrics {
  const paletteMode = sprite.palette ?? 'tiny_town';
  const cacheKey = `${paletteMode}:${sprite.paletteId ?? ''}:${sprite.id}:${sprite.width}x${sprite.height}`;
  const cached = !paletteRegistry ? maskMetricsCache.get(cacheKey) : undefined;
  if (cached) return cached;

  const isV3 = paletteMode === 'indexed-v3';
  const runs: ShadowRun[] = [];
  let firstOpaqueRow = -1;
  let yBase = -1;

  for (let y = 0; y < sprite.rows.length; y++) {
    const row = sprite.rows[y];
    const pixelCount = isV3 ? Math.floor(row.length / 2) : row.length;
    let x = 0;
    while (x < pixelCount) {
      const tok = isV3 ? row.slice(x * 2, x * 2 + 2) : row[x];
      if (!isOpaqueStructurePixel(tok, paletteMode, sprite.paletteId, paletteRegistry)) {
        x++;
        continue;
      }
      if (firstOpaqueRow === -1) firstOpaqueRow = y;
      yBase = y;
      let runEnd = x + 1;
      while (runEnd < pixelCount) {
        const nextTok = isV3 ? row.slice(runEnd * 2, runEnd * 2 + 2) : row[runEnd];
        if (!isOpaqueStructurePixel(nextTok, paletteMode, sprite.paletteId, paletteRegistry)) {
          break;
        }
        runEnd++;
      }
      runs.push({ x, y, width: runEnd - x });
      x = runEnd;
    }
  }

  let baseMinX = sprite.width;
  let baseMaxX = -1;
  if (yBase >= 0) {
    // Measure contact horizontal span across bottom 2 opaque rows for sturdy grounding
    const contactStart = Math.max(0, yBase - 1);
    for (const run of runs) {
      if (run.y >= contactStart && run.y <= yBase) {
        if (run.x < baseMinX) baseMinX = run.x;
        const end = run.x + run.width - 1;
        if (end > baseMaxX) baseMaxX = end;
      }
    }
  }

  if (yBase < 0) {
    yBase = Math.max(0, sprite.height - 1);
    firstOpaqueRow = yBase;
    baseMinX = 0;
    baseMaxX = Math.max(0, sprite.width - 1);
  } else if (baseMaxX < baseMinX) {
    baseMinX = 0;
    baseMaxX = Math.max(0, sprite.width - 1);
  }

  const metrics: SpriteShadowMaskMetrics = {
    spriteId: sprite.id,
    width: sprite.width,
    height: sprite.height,
    firstOpaqueRow,
    yBase,
    baseMinX,
    baseMaxX,
    bodyHeightPx: Math.max(1, yBase - firstOpaqueRow + 1),
    runs,
    approxRgbaBytes: sprite.width * sprite.height * 4,
  };

  maskMetricsCache.set(cacheKey, metrics);
  return metrics;
}

export function getShadowMaskCacheStats(): {
  readonly metricsCount: number;
  readonly canvasCount: number;
  readonly approxMaskBytes: number;
} {
  let approxMaskBytes = 0;
  for (const m of maskMetricsCache.values()) {
    approxMaskBytes += m.approxRgbaBytes;
  }
  return {
    metricsCount: maskMetricsCache.size,
    canvasCount: maskCanvasCache.size,
    approxMaskBytes,
  };
}

export function clearShadowMaskCache(): void {
  maskMetricsCache.clear();
  maskCanvasCache.clear();
}

function getOrCreateMaskCanvas(
  sprite: PixelSpriteMatrix,
  metrics: SpriteShadowMaskMetrics,
  createCanvas: (w: number, h: number) => OffscreenCanvasLike | null
): OffscreenCanvasLike | null {
  const cacheKey = `${sprite.palette ?? 'tiny_town'}:${sprite.id}:${sprite.width}x${sprite.height}`;
  const cached = maskCanvasCache.get(cacheKey);
  if (cached) return cached;

  const canvas = createCanvas(sprite.width, sprite.height);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, sprite.width, sprite.height);
  ctx.fillStyle = DYNAMIC_SHADOW_COLOR;
  for (const run of metrics.runs) {
    ctx.fillRect(run.x, run.y, run.width, 1);
  }

  maskCanvasCache.set(cacheKey, canvas);
  return canvas;
}

/**
 * Computes k-sweep depth offsets covering [0, depthPx].
 * - `full`: evenly spaced draws covering 0..depthPx (step <= 3px when possible, capped at 6 draws).
 * - `simple`: single draw at k = 0 (paired with one footprint base rect).
 */
export function computeShadowSweepOffsets(
  depthPx: number,
  level: ShadowEffectLevel
): readonly number[] {
  if (level === 'off') return [];
  if (level === 'simple' || depthPx <= 0) return [0];

  const idealDraws = Math.ceil(depthPx / FULL_SWEEP_TARGET_STEP_PX) + 1;
  const drawCount = Math.max(2, Math.min(FULL_SWEEP_MAX_DRAWS, idealDraws));
  const offsets: number[] = [];
  for (let i = 0; i < drawCount; i++) {
    offsets.push((depthPx * i) / (drawCount - 1));
  }
  return offsets;
}

export interface BuildingShadowInput {
  readonly id: string;
  readonly gridX: number;
  readonly gridY: number;
  readonly footprint: BuildingFootprint;
  readonly sprite: PixelSpriteMatrix | null;
}

/**
 * Pure planner producing exact affine draw commands for a single building.
 * Used identically by runtime canvas rendering and analytical unit tests.
 */
export function buildBuildingShadowCommands(params: {
  readonly building: BuildingShadowInput;
  readonly renderMinX: number;
  readonly renderMinY: number;
  readonly sun: SunState;
  readonly level: ShadowEffectLevel;
}): readonly ShadowDrawCommand[] {
  const { building, renderMinX, renderMinY, sun, level } = params;
  if (level === 'off' || sun.intensity <= SUN_TUNING.INTENSITY_SKIP_THRESHOLD) {
    return [];
  }

  const footprintWidthPx = building.footprint.width * PACKED_TILE_PX;
  const footprintDepthPx = building.footprint.height * PACKED_TILE_PX;
  const footprintLeftPx = (building.gridX - renderMinX) * PACKED_TILE_PX;
  const footprintTopPx = (building.gridY - renderMinY) * PACKED_TILE_PX;
  const footprintBottomPx = footprintTopPx + footprintDepthPx;

  if (!building.sprite) {
    // Fallback icon-only building box shadow anchored to footprint
    const boxHeight = PACKED_TILE_PX;
    const effLen = clampShadowLengthForHeight(sun.length, boxHeight);
    const shiftX = effLen * sun.shadowDir.x * boxHeight;
    const shiftY = effLen * sun.shadowDir.y * boxHeight;
    const minX = Math.min(footprintLeftPx, footprintLeftPx + shiftX);
    const maxX = Math.max(footprintLeftPx + footprintWidthPx, footprintLeftPx + footprintWidthPx + shiftX);
    const minY = Math.min(footprintTopPx, footprintTopPx + shiftY);
    const maxY = Math.max(footprintBottomPx, footprintBottomPx + shiftY);
    return [
      {
        kind: 'rect',
        x: minX,
        y: minY,
        width: maxX - minX,
        height: maxY - minY,
      },
    ];
  }

  const metrics = getSpriteShadowMaskMetrics(building.sprite);
  const spriteOriginX = footprintLeftPx;
  const spriteOriginY = footprintBottomPx - building.sprite.height;
  // Use contact row coordinate (bottom edge of yBase row is yBase + 1 when measuring height from ground)
  const yBase = metrics.yBase;
  const baseRectX = spriteOriginX + metrics.baseMinX;
  const baseRectWidth = Math.max(1, metrics.baseMaxX - metrics.baseMinX + 1);
  const baseRectY = spriteOriginY + yBase + 1 - footprintDepthPx;

  const commands: ShadowDrawCommand[] = [];
  const isDegenerateDirY = Math.abs(sun.shadowDir.y) <= SUN_TUNING.DEGENERATE_DIR_Y_EPSILON;

  // Base footprint contact strip guarantees solid depth D in simple mode AND at degenerate dir.y ~= 0
  if (level === 'simple' || isDegenerateDirY) {
    commands.push({
      kind: 'rect',
      x: baseRectX,
      y: baseRectY,
      width: baseRectWidth,
      height: footprintDepthPx,
    });
  }

  const offsets = computeShadowSweepOffsets(footprintDepthPx, level);
  for (const k of offsets) {
    const affine = computeShadowAffineMatrix({
      originX: spriteOriginX,
      originY: spriteOriginY,
      yBase,
      length: sun.length,
      dirX: sun.shadowDir.x,
      dirY: sun.shadowDir.y,
      depthOffsetK: k,
      maxHeightPx: metrics.bodyHeightPx,
      maxSpanPx: SUN_TUNING.MAX_SHADOW_SPAN_PX,
    });
    commands.push({
      kind: 'mask',
      spriteId: building.sprite.id,
      matrix: {
        a: affine.a,
        b: affine.b,
        c: affine.c,
        d: affine.d,
        e: affine.e,
        f: affine.f,
      },
      depthOffsetK: k,
      effectiveLength: affine.effectiveLength,
    });
  }

  return commands;
}

export interface RenderBuildingShadowsResult {
  readonly skipped: boolean;
  readonly drawCalls: number;
  readonly buildingCount: number;
  readonly durationMs: number;
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function defaultCreateOffscreenCanvas(width: number, height: number): OffscreenCanvasLike | null {
  if (typeof document === 'undefined') return null;
  const el = document.createElement('canvas');
  el.width = Math.max(1, Math.trunc(width));
  el.height = Math.max(1, Math.trunc(height));
  return el;
}

/**
 * Renders all building shadows in one offscreen pass and composites ONCE onto `targetCtx`
 * at `globalAlpha = sun.intensity` (zero double-darkening where shadows overlap).
 */
export function renderBuildingShadowsPass(params: {
  readonly targetCtx: ShadowCanvasContextLike;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly buildings: readonly BuildingShadowInput[];
  readonly renderMinX: number;
  readonly renderMinY: number;
  readonly sun: SunState;
  readonly level: ShadowEffectLevel;
  readonly offscreenBuffer?: OffscreenCanvasLike | null;
  readonly createCanvas?: (w: number, h: number) => OffscreenCanvasLike | null;
}): RenderBuildingShadowsResult {
  const start = nowMs();
  const {
    targetCtx,
    widthPx,
    heightPx,
    buildings,
    renderMinX,
    renderMinY,
    sun,
    level,
    createCanvas = defaultCreateOffscreenCanvas,
  } = params;

  targetCtx.setTransform(1, 0, 0, 1, 0, 0);
  targetCtx.globalAlpha = 1;
  targetCtx.clearRect(0, 0, widthPx, heightPx);

  if (
    level === 'off' ||
    buildings.length === 0 ||
    sun.intensity <= SUN_TUNING.INTENSITY_SKIP_THRESHOLD
  ) {
    return {
      skipped: true,
      drawCalls: 0,
      buildingCount: 0,
      durationMs: Math.max(0, nowMs() - start),
    };
  }

  let offscreen = params.offscreenBuffer ?? null;
  if (!offscreen || offscreen.width !== widthPx || offscreen.height !== heightPx) {
    offscreen = createCanvas(widthPx, heightPx);
  }
  const offCtx = offscreen?.getContext('2d') ?? null;
  if (!offscreen || !offCtx) {
    return {
      skipped: true,
      drawCalls: 0,
      buildingCount: 0,
      durationMs: Math.max(0, nowMs() - start),
    };
  }

  offCtx.setTransform(1, 0, 0, 1, 0, 0);
  offCtx.imageSmoothingEnabled = false;
  offCtx.globalAlpha = 1;
  offCtx.clearRect(0, 0, widthPx, heightPx);
  offCtx.fillStyle = DYNAMIC_SHADOW_COLOR;

  let drawCalls = 0;

  for (const building of buildings) {
    const commands = buildBuildingShadowCommands({
      building,
      renderMinX,
      renderMinY,
      sun,
      level,
    });
    if (commands.length === 0) continue;

    let maskCanvas: OffscreenCanvasLike | null = null;
    if (building.sprite) {
      const metrics = getSpriteShadowMaskMetrics(building.sprite);
      maskCanvas = getOrCreateMaskCanvas(building.sprite, metrics, createCanvas);
    }

    for (const cmd of commands) {
      if (cmd.kind === 'rect') {
        offCtx.setTransform(1, 0, 0, 1, 0, 0);
        offCtx.fillStyle = DYNAMIC_SHADOW_COLOR;
        offCtx.fillRect(
          Math.round(cmd.x),
          Math.round(cmd.y),
          Math.max(1, Math.round(cmd.width)),
          Math.max(1, Math.round(cmd.height))
        );
        drawCalls += 1;
      } else if (maskCanvas) {
        const m = cmd.matrix;
        offCtx.setTransform(m.a, m.b, m.c, m.d, m.e, m.f);
        offCtx.drawImage(maskCanvas, 0, 0);
        drawCalls += 1;
      }
    }
  }

  // Single composite onto the visible shadow canvas -> zero double-darkening on overlap
  targetCtx.setTransform(1, 0, 0, 1, 0, 0);
  targetCtx.imageSmoothingEnabled = false;
  targetCtx.globalAlpha = sun.intensity;
  targetCtx.drawImage(offscreen, 0, 0);
  targetCtx.globalAlpha = 1;

  return {
    skipped: false,
    drawCalls,
    buildingCount: buildings.length,
    durationMs: Math.max(0, nowMs() - start),
  };
}
