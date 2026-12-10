import {
  CivilizationEra,
  DraftPathTile,
  PathTileRecord,
} from '../../../core/civilization/buildingTypes.ts';
import {
  PATH_BITMASK_VARIANTS,
  PATH_CORNER_VARIANTS,
  PathBitmask,
  PathCornerMask,
  computePathAutoTileMasks,
} from '../../../core/civilization/pathRules.ts';
import { TerrainCanvasContext2D } from './terrainBitmapRenderer.ts';
import {
  PATH_ERA_SPRITESHEET_HOOKS,
  PathVisualEra,
  getPathCornerSpriteSpec,
  getPathSpriteSpec,
  resolvePathVisualEra,
} from './pathSprites.ts';
import { TINY_TOWN_PALETTE } from './spriteData.ts';
import { PACKED_TILE_PX } from './TileImage.tsx';

export interface PathRenderCellSpec {
  readonly col: number;
  readonly row: number;
  readonly gx: number;
  readonly gy: number;
  readonly visualEra: PathVisualEra;
  readonly bitmask: PathBitmask;
  readonly cornerMask: PathCornerMask;
  readonly isDraft: boolean;
}

export interface PathBitmapPlan {
  readonly contentKey: string;
  readonly minX: number;
  readonly minY: number;
  readonly cols: number;
  readonly rows: number;
  readonly bitmapWidth: number;
  readonly bitmapHeight: number;
  readonly cells: readonly PathRenderCellSpec[];
}

export interface BuildPathBitmapPlanOptions {
  readonly minX: number;
  readonly minY: number;
  readonly cols: number;
  readonly rows: number;
  readonly placedPaths: readonly PathTileRecord[];
  readonly draftPaths?: readonly DraftPathTile[];
  readonly currentEra: CivilizationEra;
}

function getSheetPixelSize(sheet: unknown): { width: number; height: number } | null {
  if (!sheet || typeof sheet !== 'object') return null;
  const s = sheet as {
    naturalWidth?: number;
    naturalHeight?: number;
    width?: number;
    height?: number;
  };
  const width =
    typeof s.naturalWidth === 'number' && s.naturalWidth > 0 ? s.naturalWidth : (s.width ?? 0);
  const height =
    typeof s.naturalHeight === 'number' && s.naturalHeight > 0 ? s.naturalHeight : (s.height ?? 0);
  return width > 0 && height > 0 ? { width, height } : null;
}

function sheetSupportsCornerRow(sheet: unknown): boolean {
  const size = getSheetPixelSize(sheet);
  return Boolean(size && size.width >= 64 && size.height >= 80);
}

/**
 * Builds deterministic combined auto-tiling bitmap plan for `placedPaths ∪ draftPaths`.
 * Pan/zoom state MUST NOT appear in `contentKey`, so camera motion causes zero bitmap redraws.
 */
export function buildPathBitmapPlan(options: BuildPathBitmapPlanOptions): PathBitmapPlan {
  const safeCols = Math.max(0, Math.trunc(options.cols));
  const safeRows = Math.max(0, Math.trunc(options.rows));
  const minX = Math.trunc(options.minX);
  const minY = Math.trunc(options.minY);
  const maxX = minX + safeCols;
  const maxY = minY + safeRows;

  type MergedEntry = {
    readonly x: number;
    readonly y: number;
    readonly visualEra: PathVisualEra;
    readonly isDraft: boolean;
  };

  const merged = new Map<string, MergedEntry>();

  for (const tile of options.placedPaths) {
    const key = `${tile.x},${tile.y}`;
    merged.set(key, {
      x: tile.x,
      y: tile.y,
      visualEra: resolvePathVisualEra(tile.era ?? options.currentEra),
      isDraft: false,
    });
  }

  if (Array.isArray(options.draftPaths)) {
    for (const draft of options.draftPaths) {
      const key = `${draft.x},${draft.y}`;
      if (!merged.has(key)) {
        merged.set(key, {
          x: draft.x,
          y: draft.y,
          visualEra: resolvePathVisualEra(draft.era ?? options.currentEra),
          isDraft: true,
        });
      }
    }
  }

  const allEntries = Array.from(merged.values()).sort((a, b) =>
    a.y !== b.y ? a.y - b.y : a.x - b.x
  );
  const autoMasks = computePathAutoTileMasks(allEntries);

  const cells: PathRenderCellSpec[] = [];
  const keyTokens: string[] = [];

  for (const entry of allEntries) {
    const maskPair = autoMasks.get(`${entry.x},${entry.y}`) ?? {
      bitmask: 0 as PathBitmask,
      cornerMask: 0 as PathCornerMask,
    };
    keyTokens.push(
      `${entry.x},${entry.y}:${entry.visualEra}:${entry.isDraft ? 'd' : 'p'}:${maskPair.bitmask}:${maskPair.cornerMask}`
    );
    if (entry.x >= minX && entry.x < maxX && entry.y >= minY && entry.y < maxY) {
      cells.push({
        col: entry.x - minX,
        row: entry.y - minY,
        gx: entry.x,
        gy: entry.y,
        visualEra: entry.visualEra,
        bitmask: maskPair.bitmask,
        cornerMask: maskPair.cornerMask,
        isDraft: entry.isDraft,
      });
    }
  }

  const contentKey = `${minX},${minY},${safeCols},${safeRows}|${keyTokens.join(';')}`;

  return {
    contentKey,
    minX,
    minY,
    cols: safeCols,
    rows: safeRows,
    bitmapWidth: safeCols * PACKED_TILE_PX,
    bitmapHeight: safeRows * PACKED_TILE_PX,
    cells,
  };
}

export type PathEraSheetMap = Readonly<Partial<Record<PathVisualEra, CanvasImageSource | unknown>>>;

/**
 * Renders every placed and draft path tile into one crisp 16px-per-tile bitmap.
 * Uses optional P8.4 PNG sheet per Era (64x80 with Row 4 corners, or legacy 64x64 fallback)
 * if provided, otherwise draws compiled flush base spans + corner notch overlays.
 */
export function renderPathBitmap(
  ctx: TerrainCanvasContext2D,
  plan: PathBitmapPlan,
  eraSheets?: PathEraSheetMap
): void {
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;
  ctx.clearRect?.(0, 0, plan.bitmapWidth, plan.bitmapHeight);

  for (const cell of plan.cells) {
    const dx = cell.col * PACKED_TILE_PX;
    const dy = cell.row * PACKED_TILE_PX;
    const sheet = eraSheets?.[cell.visualEra];
    ctx.globalAlpha = cell.isDraft ? 0.78 : 1;

    if (sheet) {
      const variant = PATH_BITMASK_VARIANTS[cell.bitmask];
      ctx.drawImage(
        sheet,
        variant.gridCol * PACKED_TILE_PX,
        variant.gridRow * PACKED_TILE_PX,
        PACKED_TILE_PX,
        PACKED_TILE_PX,
        dx,
        dy,
        PACKED_TILE_PX,
        PACKED_TILE_PX
      );
      if (cell.cornerMask !== 0 && sheetSupportsCornerRow(sheet)) {
        for (const cv of PATH_CORNER_VARIANTS) {
          if ((cell.cornerMask & cv.bit) === 0) continue;
          if (ctx.clearRect) {
            const cSpec = getPathCornerSpriteSpec(cell.visualEra, cv.bit);
            for (const cut of cSpec.cutoutSpans) {
              ctx.clearRect(dx + cut.x, dy + cut.y, cut.w, 1);
            }
          }
          ctx.drawImage(
            sheet,
            cv.gridCol * PACKED_TILE_PX,
            cv.gridRow * PACKED_TILE_PX,
            PACKED_TILE_PX,
            PACKED_TILE_PX,
            dx,
            dy,
            PACKED_TILE_PX,
            PACKED_TILE_PX
          );
        }
      }
    } else {
      const spec = getPathSpriteSpec(cell.visualEra, cell.bitmask);
      for (const span of spec.spans) {
        ctx.fillStyle = span.color;
        ctx.fillRect(dx + span.x, dy + span.y, span.w, 1);
      }
      if (cell.cornerMask !== 0) {
        for (const cv of PATH_CORNER_VARIANTS) {
          if ((cell.cornerMask & cv.bit) === 0) continue;
          const cSpec = getPathCornerSpriteSpec(cell.visualEra, cv.bit);
          for (const curb of cSpec.curbSpans) {
            ctx.fillStyle = curb.color;
            ctx.fillRect(dx + curb.x, dy + curb.y, curb.w, 1);
          }
          for (const cut of cSpec.cutoutSpans) {
            if (ctx.clearRect) {
              ctx.clearRect(dx + cut.x, dy + cut.y, cut.w, 1);
            } else {
              ctx.fillStyle = TINY_TOWN_PALETTE.G;
              ctx.fillRect(dx + cut.x, dy + cut.y, cut.w, 1);
            }
          }
        }
      }
    }

    if (cell.isDraft) {
      // Crisp 2px amber corner pip so draft tiles stand out clearly before Confirm
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(dx + 1, dy + 1, 2, 2);
    }
  }

  ctx.globalAlpha = 1;
}

export interface RenderPathIfNeededResult {
  readonly drawn: boolean;
  readonly renderSignature: string;
}

export function renderPathBitmapIfNeeded(
  ctx: TerrainCanvasContext2D,
  plan: PathBitmapPlan,
  prevRenderSignature: string | null,
  eraSheets?: PathEraSheetMap
): RenderPathIfNeededResult {
  const sheetFlags = eraSheets
    ? Object.keys(eraSheets)
        .filter((k) => Boolean(eraSheets[k as PathVisualEra]))
        .sort()
        .map((k) => {
          const s = eraSheets[k as PathVisualEra];
          return `${k}:${sheetSupportsCornerRow(s) ? '80' : '64'}`;
        })
        .join(',')
    : '';
  const renderSignature = `${plan.contentKey}#${sheetFlags}`;

  if (prevRenderSignature === renderSignature) {
    return {
      drawn: false,
      renderSignature,
    };
  }

  renderPathBitmap(ctx, plan, eraSheets);
  return {
    drawn: true,
    renderSignature,
  };
}

// Optional non-blocking PNG sheet loader cache for P8.4 hand-drawn road artwork
const loadedEraSheets: Partial<Record<PathVisualEra, HTMLImageElement>> = {};
const failedEraSheets = new Set<PathVisualEra>();
const inFlightEraSheetLoads = new Map<PathVisualEra, Promise<HTMLImageElement | null>>();

export function getCachedPathEraSheets(): PathEraSheetMap {
  const out: Partial<Record<PathVisualEra, HTMLImageElement>> = {};
  for (const key of Object.keys(loadedEraSheets) as PathVisualEra[]) {
    const img = loadedEraSheets[key];
    if (img && img.complete && img.naturalWidth >= 64 && img.naturalHeight >= 64) {
      out[key] = img;
    }
  }
  return out;
}

export function loadOptionalPathEraSheet(visualEra: PathVisualEra): Promise<HTMLImageElement | null> {
  const existing = loadedEraSheets[visualEra];
  if (existing && existing.complete && existing.naturalWidth >= 64) {
    return Promise.resolve(existing);
  }
  if (typeof Image === 'undefined' || failedEraSheets.has(visualEra)) {
    return Promise.resolve(null);
  }
  const pending = inFlightEraSheetLoads.get(visualEra);
  if (pending) return pending;

  const hook = PATH_ERA_SPRITESHEET_HOOKS[visualEra];
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    const finish = (loaded: HTMLImageElement | null) => {
      img.onload = null;
      img.onerror = null;
      inFlightEraSheetLoads.delete(visualEra);
      resolve(loaded);
    };
    img.onload = () => {
      if (img.naturalWidth >= 64 && img.naturalHeight >= 64) {
        loadedEraSheets[visualEra] = img;
        finish(img);
      } else {
        failedEraSheets.add(visualEra);
        finish(null);
      }
    };
    img.onerror = () => {
      failedEraSheets.add(visualEra);
      finish(null);
    };
    img.src = hook.assetPath;
    if (img.complete && img.naturalWidth >= 64) {
      loadedEraSheets[visualEra] = img;
      finish(img);
    }
  });

  inFlightEraSheetLoads.set(visualEra, promise);
  return promise;
}
