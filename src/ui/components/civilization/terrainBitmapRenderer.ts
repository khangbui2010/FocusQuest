import { PACKED_TILE_PX, getTileSourceCoords } from './TileImage.tsx';
import { REUSED_TINY_TOWN_TILES, TINY_TOWN_SHEET_PATH } from './spriteData.ts';
import {
  CellDecor,
  LOCKED_FOREST_DARKEN_OPACITY,
  LOCKED_TREE_DARKEN_FACTOR,
  TERRAIN_DECOR_SEED,
  computeLockedForestOpacities,
  getCellDecor,
} from './terrainDecor.ts';
import {
  SUN_TUNING,
  SunState,
  clampShadowLengthForHeight,
  getSunShadowQuantizedKey,
} from '../../../core/visuals/sunModel.ts';
import { DYNAMIC_SHADOW_COLOR } from './shadowRenderer.ts';

/** Tailwind slate-950 hex matching bg-slate-950 in TerrainCellLayers */
export const LOCKED_FOREST_SCRIM_COLOR = '#020617';

export const FALLBACK_TERRAIN_COLORS = Object.freeze({
  grass: '#84c669',
  dirt: '#cf8254',
  stone: '#8b9bb4',
  overlay: '#479f4a',
});

export interface TreeShadowAnchorSpec {
  readonly kind: 'tall_tree' | 'canopy_cluster' | 'canopy_cross' | 'bush';
  /** Center X offset within the 16x16 anchor cell (art px). */
  readonly anchorOffsetX: number;
  /** Contact Y offset within the 16x16 anchor cell (art px). */
  readonly anchorOffsetY: number;
  /** Approximate shadow base width (art px). */
  readonly widthPx: number;
  /** Approximate vertical height above ground anchor (art px). */
  readonly heightPx: number;
  /** Base depth thickness on the ground (art px). */
  readonly baseThicknessPx: number;
}

/**
 * Reliable bottom-anchor specifications for terrain vegetation overlays.
 * Flat ground micro-decor (grass, flowers, dirt, mossy stone 43, sprout 17, mushroom 29)
 * intentionally have no cast shadow.
 */
export const TREE_SHADOW_ANCHORS: Readonly<Record<number, TreeShadowAnchorSpec>> = Object.freeze({
  // M1 & M2 bottom trunk tiles (15, 16) of tall 1x2 trees
  [REUSED_TINY_TOWN_TILES.TREE_ROUND_ORANGE]: Object.freeze({
    kind: 'tall_tree',
    anchorOffsetX: 8,
    anchorOffsetY: 14,
    widthPx: 12,
    heightPx: 26,
    baseThicknessPx: 6,
  }),
  [REUSED_TINY_TOWN_TILES.TREE_ROUND_GREEN]: Object.freeze({
    kind: 'tall_tree',
    anchorOffsetX: 8,
    anchorOffsetY: 14,
    widthPx: 12,
    heightPx: 26,
    baseThicknessPx: 6,
  }),
  // M3 & M4 bottom row tiles (30, 32, 33, 35) of 2x2 canopy clusters
  [REUSED_TINY_TOWN_TILES.CANOPY_GREEN_BL]: Object.freeze({
    kind: 'canopy_cluster',
    anchorOffsetX: 10,
    anchorOffsetY: 14,
    widthPx: 14,
    heightPx: 24,
    baseThicknessPx: 8,
  }),
  [REUSED_TINY_TOWN_TILES.CANOPY_GREEN_BR]: Object.freeze({
    kind: 'canopy_cluster',
    anchorOffsetX: 6,
    anchorOffsetY: 14,
    widthPx: 14,
    heightPx: 24,
    baseThicknessPx: 8,
  }),
  [REUSED_TINY_TOWN_TILES.CANOPY_ORANGE_BL]: Object.freeze({
    kind: 'canopy_cluster',
    anchorOffsetX: 10,
    anchorOffsetY: 14,
    widthPx: 14,
    heightPx: 24,
    baseThicknessPx: 8,
  }),
  [REUSED_TINY_TOWN_TILES.CANOPY_ORANGE_BR]: Object.freeze({
    kind: 'canopy_cluster',
    anchorOffsetX: 6,
    anchorOffsetY: 14,
    widthPx: 14,
    heightPx: 24,
    baseThicknessPx: 8,
  }),
  // M5 & M6 bottom center tiles (31, 34) of 3x3 cross clusters
  [REUSED_TINY_TOWN_TILES.CANOPY_GREEN_B]: Object.freeze({
    kind: 'canopy_cross',
    anchorOffsetX: 8,
    anchorOffsetY: 14,
    widthPx: 18,
    heightPx: 30,
    baseThicknessPx: 10,
  }),
  [REUSED_TINY_TOWN_TILES.CANOPY_ORANGE_B]: Object.freeze({
    kind: 'canopy_cross',
    anchorOffsetX: 8,
    anchorOffsetY: 14,
    widthPx: 18,
    heightPx: 30,
    baseThicknessPx: 10,
  }),
  // Standalone 1x1 green bush (5) — used both in unlocked grass and locked forest filler
  [REUSED_TINY_TOWN_TILES.GREEN_BUSH]: Object.freeze({
    kind: 'bush',
    anchorOffsetX: 8,
    anchorOffsetY: 13,
    widthPx: 12,
    heightPx: 10,
    baseThicknessPx: 5,
  }),
});

export function getTreeShadowAnchorSpec(overlayTile: number | null): TreeShadowAnchorSpec | null {
  if (overlayTile === null) return null;
  return TREE_SHADOW_ANCHORS[overlayTile] ?? null;
}

export interface TerrainCanvasContext2D {
  imageSmoothingEnabled: boolean;
  fillStyle: string | CanvasGradient | CanvasPattern;
  globalAlpha: number;
  filter?: string;
  drawImage(
    image: CanvasImageSource | unknown,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number
  ): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  clearRect?(x: number, y: number, w: number, h: number): void;
  beginPath?(): void;
  ellipse?(
    x: number,
    y: number,
    radiusX: number,
    radiusY: number,
    rotation: number,
    startAngle: number,
    endAngle: number
  ): void;
  fill?(): void;
}

export interface TerrainBitmapCellSpec {
  readonly col: number;
  readonly row: number;
  readonly gx: number;
  readonly gy: number;
  readonly isUnlocked: boolean;
  readonly decor: CellDecor;
}

export interface TerrainBitmapPlan {
  readonly contentKey: string;
  readonly minX: number;
  readonly minY: number;
  readonly cols: number;
  readonly rows: number;
  readonly bitmapWidth: number;
  readonly bitmapHeight: number;
  readonly seed: number;
  readonly darkenOpacity: number;
  readonly treeDarkenFactor: number;
  readonly cells: readonly TerrainBitmapCellSpec[];
}

export interface BuildTerrainBitmapPlanOptions {
  readonly minX: number;
  readonly minY: number;
  readonly cols: number;
  readonly rows: number;
  readonly seed?: number;
  readonly darkenOpacity?: number;
  readonly treeDarkenFactor?: number;
  readonly isCellUnlocked: (cx: number, cy: number) => boolean;
}

export interface TerrainShadowRenderOptions {
  readonly sunState?: SunState | null;
  readonly shadowsEnabled?: boolean;
  readonly shadowOffscreenBuffer?: HTMLCanvasElement | null;
}

/**
 * Computes the deterministic cell list and stable content cache key for the map terrain bitmap.
 * Pan/zoom state MUST NOT appear in `contentKey`, so camera motion never triggers bitmap redraws.
 */
export function buildTerrainBitmapPlan(options: BuildTerrainBitmapPlanOptions): TerrainBitmapPlan {
  const safeCols = Math.max(0, Math.trunc(options.cols));
  const safeRows = Math.max(0, Math.trunc(options.rows));
  const minX = Math.trunc(options.minX);
  const minY = Math.trunc(options.minY);
  const seed = options.seed ?? TERRAIN_DECOR_SEED;
  const darkenOpacity = options.darkenOpacity ?? LOCKED_FOREST_DARKEN_OPACITY;
  const treeDarkenFactor = options.treeDarkenFactor ?? LOCKED_TREE_DARKEN_FACTOR;

  const cells: TerrainBitmapCellSpec[] = [];
  let unlockedBits = '';

  for (let row = 0; row < safeRows; row++) {
    const gy = minY + row;
    for (let col = 0; col < safeCols; col++) {
      const gx = minX + col;
      const isUnlocked = Boolean(options.isCellUnlocked(gx, gy));
      unlockedBits += isUnlocked ? '1' : '0';
      const decor = getCellDecor(gx, gy, isUnlocked, seed, options.isCellUnlocked);
      cells.push({
        col,
        row,
        gx,
        gy,
        isUnlocked,
        decor,
      });
    }
  }

  const contentKey = [
    seed,
    minX,
    minY,
    safeCols,
    safeRows,
    darkenOpacity,
    treeDarkenFactor,
    unlockedBits,
  ].join(':');

  return {
    contentKey,
    minX,
    minY,
    cols: safeCols,
    rows: safeRows,
    bitmapWidth: safeCols * PACKED_TILE_PX,
    bitmapHeight: safeRows * PACKED_TILE_PX,
    seed,
    darkenOpacity,
    treeDarkenFactor,
    cells,
  };
}

function getFallbackGroundColor(decor: CellDecor): string {
  if (decor.kind === 'dirt') return FALLBACK_TERRAIN_COLORS.dirt;
  if (decor.kind === 'stone') return FALLBACK_TERRAIN_COLORS.stone;
  return FALLBACK_TERRAIN_COLORS.grass;
}

function nowPerfMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

export interface TerrainLayerDrawCounters {
  ground: number;
  treeShadows: number;
  canopy: number;
}

export interface TerrainLayerRenderResult {
  readonly drawn: boolean;
  readonly renderSignature: string;
  readonly durationMs: number;
}

export interface TreeShadowRenderResult extends TerrainLayerRenderResult {
  readonly anchorCount: number;
}

function drawTreeShadowShapes(
  ctx: TerrainCanvasContext2D,
  plan: TerrainBitmapPlan,
  sun: SunState
): number {
  ctx.fillStyle = DYNAMIC_SHADOW_COLOR;
  const canEllipse =
    typeof ctx.beginPath === 'function' &&
    typeof ctx.ellipse === 'function' &&
    typeof ctx.fill === 'function';

  let anchorCount = 0;
  for (const cell of plan.cells) {
    const spec = getTreeShadowAnchorSpec(cell.decor.overlayTile);
    if (!spec) continue;
    anchorCount += 1;

    const effLen = clampShadowLengthForHeight(
      sun.length,
      spec.heightPx,
      SUN_TUNING.MAX_SHADOW_SPAN_PX
    );
    const shiftX = effLen * sun.shadowDir.x * spec.heightPx * 0.45;
    const shiftY = effLen * sun.shadowDir.y * spec.heightPx * 0.45;
    const baseCx = cell.col * PACKED_TILE_PX + spec.anchorOffsetX;
    const baseCy = cell.row * PACKED_TILE_PX + spec.anchorOffsetY;

    // Projected shadow center moves opposite sun while remaining tethered to trunk/bush base
    const centerX = Math.round(baseCx + shiftX * 0.55);
    const centerY = Math.round(baseCy + shiftY * 0.55);
    const radiusX = Math.max(
      2,
      Math.round(spec.widthPx * 0.5 + Math.abs(shiftX) * 0.42)
    );
    const radiusY = Math.max(
      2,
      Math.round(spec.baseThicknessPx * 0.5 + Math.abs(shiftY) * 0.35)
    );

    if (canEllipse) {
      ctx.beginPath!();
      ctx.ellipse!(centerX, centerY, radiusX, radiusY, 0, 0, Math.PI * 2);
      ctx.fill!();
    } else {
      ctx.fillRect(
        centerX - radiusX,
        centerY - radiusY,
        radiusX * 2,
        radiusY * 2
      );
    }
  }
  return anchorCount;
}

function drawGroundPass(
  ctx: TerrainCanvasContext2D,
  plan: TerrainBitmapPlan,
  tileSheet: CanvasImageSource | unknown | null
): void {
  for (const cell of plan.cells) {
    const dx = cell.col * PACKED_TILE_PX;
    const dy = cell.row * PACKED_TILE_PX;
    const { decor } = cell;

    if (tileSheet !== null) {
      const srcBase = getTileSourceCoords(decor.baseTile);
      ctx.globalAlpha = 1;
      ctx.drawImage(
        tileSheet,
        srcBase.x,
        srcBase.y,
        PACKED_TILE_PX,
        PACKED_TILE_PX,
        dx,
        dy,
        PACKED_TILE_PX,
        PACKED_TILE_PX
      );
    } else {
      ctx.globalAlpha = 1;
      ctx.fillStyle = getFallbackGroundColor(decor);
      ctx.fillRect(dx, dy, PACKED_TILE_PX, PACKED_TILE_PX);
    }

    const opacities = decor.isDarkened
      ? computeLockedForestOpacities(
          decor.overlayTile !== null,
          plan.darkenOpacity,
          plan.treeDarkenFactor
        )
      : null;

    if (opacities && opacities.groundUnderOverlayOpacity > 0) {
      ctx.fillStyle = LOCKED_FOREST_SCRIM_COLOR;
      ctx.globalAlpha = opacities.groundUnderOverlayOpacity;
      ctx.fillRect(dx, dy, PACKED_TILE_PX, PACKED_TILE_PX);
      ctx.globalAlpha = 1;
    }
  }
}

function drawTreeShadowPass(
  ctx: TerrainCanvasContext2D,
  plan: TerrainBitmapPlan,
  shadowOptions?: TerrainShadowRenderOptions
): number {
  const sun = shadowOptions?.sunState ?? null;
  const shouldDrawTreeShadows = Boolean(
    shadowOptions?.shadowsEnabled !== false &&
      sun &&
      sun.intensity > SUN_TUNING.INTENSITY_SKIP_THRESHOLD
  );
  if (!shouldDrawTreeShadows || !sun) {
    return 0;
  }

  const treeShadowAlpha = Math.min(1, Math.max(0, sun.intensity * SUN_TUNING.TREE_SHADOW_SCALE));
  const offscreen = shadowOptions?.shadowOffscreenBuffer ?? null;
  const offCtx = offscreen ? offscreen.getContext('2d') : null;
  if (offscreen && offCtx) {
    if (offscreen.width !== plan.bitmapWidth) offscreen.width = plan.bitmapWidth;
    if (offscreen.height !== plan.bitmapHeight) offscreen.height = plan.bitmapHeight;
    offCtx.imageSmoothingEnabled = false;
    offCtx.globalAlpha = 1;
    offCtx.clearRect(0, 0, plan.bitmapWidth, plan.bitmapHeight);
    const anchorCount = drawTreeShadowShapes(offCtx, plan, sun);

    // Single composite prevents overlapping forest shadows from double-darkening
    ctx.globalAlpha = treeShadowAlpha;
    ctx.drawImage(
      offscreen,
      0,
      0,
      plan.bitmapWidth,
      plan.bitmapHeight,
      0,
      0,
      plan.bitmapWidth,
      plan.bitmapHeight
    );
    ctx.globalAlpha = 1;
    return anchorCount;
  }

  ctx.globalAlpha = treeShadowAlpha;
  const anchorCount = drawTreeShadowShapes(ctx, plan, sun);
  ctx.globalAlpha = 1;
  return anchorCount;
}

function drawCanopyAndScrimPass(
  ctx: TerrainCanvasContext2D,
  plan: TerrainBitmapPlan,
  tileSheet: CanvasImageSource | unknown | null
): void {
  for (const cell of plan.cells) {
    const dx = cell.col * PACKED_TILE_PX;
    const dy = cell.row * PACKED_TILE_PX;
    const { decor } = cell;

    const opacities = decor.isDarkened
      ? computeLockedForestOpacities(
          decor.overlayTile !== null,
          plan.darkenOpacity,
          plan.treeDarkenFactor
        )
      : null;

    if (decor.overlayTile !== null) {
      if (tileSheet !== null) {
        const hasFilterProp = 'filter' in ctx;
        const appliedBrightness =
          opacities && opacities.treeBrightnessFactor !== 1 && hasFilterProp;
        if (appliedBrightness) {
          ctx.filter = `brightness(${opacities.treeBrightnessFactor})`;
        }
        const srcOverlay = getTileSourceCoords(decor.overlayTile);
        ctx.globalAlpha = 1;
        ctx.drawImage(
          tileSheet,
          srcOverlay.x,
          srcOverlay.y,
          PACKED_TILE_PX,
          PACKED_TILE_PX,
          dx,
          dy,
          PACKED_TILE_PX,
          PACKED_TILE_PX
        );
        if (appliedBrightness) {
          ctx.filter = 'none';
        }
      } else {
        ctx.globalAlpha = 1;
        ctx.fillStyle = FALLBACK_TERRAIN_COLORS.overlay;
        ctx.fillRect(dx + 2, dy + 2, PACKED_TILE_PX - 4, PACKED_TILE_PX - 4);
      }
    }

    if (opacities && opacities.topScrimOpacity > 0) {
      ctx.fillStyle = LOCKED_FOREST_SCRIM_COLOR;
      ctx.globalAlpha = opacities.topScrimOpacity;
      ctx.fillRect(dx, dy, PACKED_TILE_PX, PACKED_TILE_PX);
      ctx.globalAlpha = 1;
    }
  }
}

/**
 * Layer 1 (static): base ground tiles + under-tree compensation scrim.
 * Redraws only when `contentKey` or tileSheet availability changes (never on sun shifts).
 */
export function renderTerrainGroundLayer(
  ctx: TerrainCanvasContext2D,
  plan: TerrainBitmapPlan,
  tileSheet: CanvasImageSource | unknown | null
): number {
  const start = nowPerfMs();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;
  ctx.clearRect?.(0, 0, plan.bitmapWidth, plan.bitmapHeight);
  drawGroundPass(ctx, plan, tileSheet);
  ctx.globalAlpha = 1;
  return Math.max(0, nowPerfMs() - start);
}

/**
 * Layer 2 (dynamic): tree/bush cast shadows ONLY.
 * Drawn strictly ABOVE ground and strictly BELOW tree/canopy overlays so trunks/canopies are never darkened.
 */
export function renderTreeShadowLayer(
  ctx: TerrainCanvasContext2D,
  plan: TerrainBitmapPlan,
  shadowOptions?: TerrainShadowRenderOptions
): { readonly durationMs: number; readonly anchorCount: number } {
  const start = nowPerfMs();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;
  ctx.clearRect?.(0, 0, plan.bitmapWidth, plan.bitmapHeight);
  const anchorCount = drawTreeShadowPass(ctx, plan, shadowOptions);
  ctx.globalAlpha = 1;
  return {
    durationMs: Math.max(0, nowPerfMs() - start),
    anchorCount,
  };
}

/**
 * Layer 3 (static): tree/canopy/bush/micro-decor overlays + locked-forest top scrim.
 * Redraws only when `contentKey` or tileSheet availability changes (never on sun shifts).
 */
export function renderTerrainCanopyLayer(
  ctx: TerrainCanvasContext2D,
  plan: TerrainBitmapPlan,
  tileSheet: CanvasImageSource | unknown | null
): number {
  const start = nowPerfMs();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;
  ctx.clearRect?.(0, 0, plan.bitmapWidth, plan.bitmapHeight);
  drawCanopyAndScrimPass(ctx, plan, tileSheet);
  ctx.globalAlpha = 1;
  return Math.max(0, nowPerfMs() - start);
}

export function renderTerrainGroundLayerIfNeeded(
  ctx: TerrainCanvasContext2D,
  plan: TerrainBitmapPlan,
  tileSheet: CanvasImageSource | unknown | null,
  prevRenderSignature: string | null,
  counters?: TerrainLayerDrawCounters
): TerrainLayerRenderResult {
  const sheetMode = tileSheet !== null ? 'sheet' : 'fallback';
  const renderSignature = `${plan.contentKey}:${sheetMode}`;
  if (prevRenderSignature === renderSignature) {
    return { drawn: false, renderSignature, durationMs: 0 };
  }
  const durationMs = renderTerrainGroundLayer(ctx, plan, tileSheet);
  if (counters) counters.ground += 1;
  return { drawn: true, renderSignature, durationMs };
}

export function renderTreeShadowLayerIfNeeded(
  ctx: TerrainCanvasContext2D,
  plan: TerrainBitmapPlan,
  prevRenderSignature: string | null,
  shadowOptions?: TerrainShadowRenderOptions,
  counters?: TerrainLayerDrawCounters
): TreeShadowRenderResult {
  const sunKey =
    shadowOptions?.shadowsEnabled !== false && shadowOptions?.sunState
      ? getSunShadowQuantizedKey(shadowOptions.sunState)
      : 'off';
  const renderSignature = `${plan.contentKey}:${sunKey}`;
  if (prevRenderSignature === renderSignature) {
    return { drawn: false, renderSignature, durationMs: 0, anchorCount: 0 };
  }
  const { durationMs, anchorCount } = renderTreeShadowLayer(ctx, plan, shadowOptions);
  if (counters) counters.treeShadows += 1;
  return { drawn: true, renderSignature, durationMs, anchorCount };
}

export function renderTerrainCanopyLayerIfNeeded(
  ctx: TerrainCanvasContext2D,
  plan: TerrainBitmapPlan,
  tileSheet: CanvasImageSource | unknown | null,
  prevRenderSignature: string | null,
  counters?: TerrainLayerDrawCounters
): TerrainLayerRenderResult {
  const sheetMode = tileSheet !== null ? 'sheet' : 'fallback';
  const renderSignature = `${plan.contentKey}:${sheetMode}`;
  if (prevRenderSignature === renderSignature) {
    return { drawn: false, renderSignature, durationMs: 0 };
  }
  const durationMs = renderTerrainCanopyLayer(ctx, plan, tileSheet);
  if (counters) counters.canopy += 1;
  return { drawn: true, renderSignature, durationMs };
}

/**
 * Convenience composite renderer (ground -> optional dynamic tree/bush shadows -> trees/canopy overlays
 * -> locked-forest dark scrim) into a single buffer for previews and legacy unit tests.
 */
export function renderTerrainBitmap(
  ctx: TerrainCanvasContext2D,
  plan: TerrainBitmapPlan,
  tileSheet: CanvasImageSource | unknown | null,
  shadowOptions?: TerrainShadowRenderOptions
): void {
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;
  ctx.clearRect?.(0, 0, plan.bitmapWidth, plan.bitmapHeight);
  drawGroundPass(ctx, plan, tileSheet);
  drawTreeShadowPass(ctx, plan, shadowOptions);
  drawCanopyAndScrimPass(ctx, plan, tileSheet);
  ctx.globalAlpha = 1;
}

export interface RenderTerrainIfNeededResult {
  readonly drawn: boolean;
  readonly renderSignature: string;
}

/**
 * Redraws the composite terrain bitmap ONLY when `contentKey`, sheet availability, or quantized sun state changes.
 */
export function renderTerrainBitmapIfNeeded(
  ctx: TerrainCanvasContext2D,
  plan: TerrainBitmapPlan,
  tileSheet: CanvasImageSource | unknown | null,
  prevRenderSignature: string | null,
  shadowOptions?: TerrainShadowRenderOptions
): RenderTerrainIfNeededResult {
  const sheetMode = tileSheet !== null ? 'sheet' : 'fallback';
  const sunKey =
    shadowOptions?.shadowsEnabled !== false && shadowOptions?.sunState
      ? getSunShadowQuantizedKey(shadowOptions.sunState)
      : 'off';
  const renderSignature = `${plan.contentKey}:${sheetMode}:${sunKey}`;

  if (prevRenderSignature === renderSignature) {
    return {
      drawn: false,
      renderSignature,
    };
  }

  renderTerrainBitmap(ctx, plan, tileSheet, shadowOptions);
  return {
    drawn: true,
    renderSignature,
  };
}

export type TileSheetLoadResult =
  | { readonly status: 'loaded'; readonly image: HTMLImageElement }
  | { readonly status: 'error' | 'unavailable'; readonly image: null };

let cachedTileSheetImage: HTMLImageElement | null = null;
let cachedTileSheetStatus: 'idle' | 'loaded' | 'error' = 'idle';
let inFlightSheetLoad: Promise<TileSheetLoadResult> | null = null;

export function getCachedTinyTownTileSheet(): HTMLImageElement | null {
  if (
    cachedTileSheetStatus === 'loaded' &&
    cachedTileSheetImage &&
    cachedTileSheetImage.complete &&
    cachedTileSheetImage.naturalWidth > 0
  ) {
    return cachedTileSheetImage;
  }
  return null;
}

/**
 * Loads and caches the Tiny Town packed spritesheet once per page lifecycle.
 * SSR-safe and resolves cleanly on load errors so callers can draw flat fallback terrain.
 */
export function loadTinyTownTileSheet(): Promise<TileSheetLoadResult> {
  const existing = getCachedTinyTownTileSheet();
  if (existing) {
    return Promise.resolve({ status: 'loaded', image: existing });
  }
  if (typeof Image === 'undefined') {
    return Promise.resolve({ status: 'unavailable', image: null });
  }
  if (cachedTileSheetStatus === 'error') {
    return Promise.resolve({ status: 'error', image: null });
  }
  if (inFlightSheetLoad) {
    return inFlightSheetLoad;
  }

  inFlightSheetLoad = new Promise<TileSheetLoadResult>((resolve) => {
    const img = new Image();
    img.decoding = 'async';

    const cleanup = () => {
      img.onload = null;
      img.onerror = null;
      inFlightSheetLoad = null;
    };

    img.onload = () => {
      cleanup();
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        cachedTileSheetImage = img;
        cachedTileSheetStatus = 'loaded';
        resolve({ status: 'loaded', image: img });
      } else {
        cachedTileSheetStatus = 'error';
        resolve({ status: 'error', image: null });
      }
    };

    img.onerror = () => {
      cleanup();
      cachedTileSheetStatus = 'error';
      resolve({ status: 'error', image: null });
    };

    img.src = TINY_TOWN_SHEET_PATH;

    // Handle cached synchronous completion in browsers if `onload` didn't fire synchronously
    if (img.complete && img.naturalWidth > 0) {
      cleanup();
      cachedTileSheetImage = img;
      cachedTileSheetStatus = 'loaded';
      resolve({ status: 'loaded', image: img });
    }
  });

  return inFlightSheetLoad;
}
