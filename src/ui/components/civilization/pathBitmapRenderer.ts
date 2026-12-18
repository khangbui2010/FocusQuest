import {
  CivilizationEra,
  DraftPathTile,
  PathTileRecord,
} from '../../../core/civilization/buildingTypes.ts';
import {
  PATH_BITMASK_VARIANTS,
  PathBitmask,
  computeEffectiveRailPathsForPreview,
} from '../../../core/civilization/pathRules.ts';
import { TerrainCanvasContext2D } from './terrainBitmapRenderer.ts';
import {
  PATH_ERA_SPRITESHEET_HOOKS,
  PathEraSheetHook,
  PathVisualEra,
  getPathSpriteSpec,
  resolvePathVisualEra,
} from './pathSprites.ts';
import { PACKED_TILE_PX } from './TileImage.tsx';

export interface PathRenderCellSpec {
  readonly col: number;
  readonly row: number;
  readonly gx: number;
  readonly gy: number;
  readonly visualEra: PathVisualEra;
  readonly bitmask: PathBitmask;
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

/**
 * Builds deterministic explicit-rail (`conn`/`blocked`) bitmap plan for `placedPaths ∪ draftPaths`.
 * Pan/zoom state MUST NOT appear in `contentKey`, so camera motion causes zero bitmap redraws.
 */
export function buildPathBitmapPlan(options: BuildPathBitmapPlanOptions): PathBitmapPlan {
  const safeCols = Math.max(0, Math.trunc(options.cols));
  const safeRows = Math.max(0, Math.trunc(options.rows));
  const minX = Math.trunc(options.minX);
  const minY = Math.trunc(options.minY);
  const maxX = minX + safeCols;
  const maxY = minY + safeRows;

  const previewMap = computeEffectiveRailPathsForPreview(
    options.placedPaths,
    options.draftPaths ?? []
  );

  const allEntries = Array.from(previewMap.values()).sort((a, b) =>
    a.y !== b.y ? a.y - b.y : a.x - b.x
  );

  const cells: PathRenderCellSpec[] = [];
  const keyTokens: string[] = [];

  for (const entry of allEntries) {
    const bitmask = entry.conn as PathBitmask;
    const visualEra = resolvePathVisualEra(entry.source.era ?? options.currentEra);
    keyTokens.push(
      `${entry.x},${entry.y}:${visualEra}:${entry.isDraft ? 'd' : 'p'}:${bitmask}:${entry.blocked}`
    );
    if (entry.x >= minX && entry.x < maxX && entry.y >= minY && entry.y < maxY) {
      cells.push({
        col: entry.x - minX,
        row: entry.y - minY,
        gx: entry.x,
        gy: entry.y,
        visualEra,
        bitmask,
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
 * Uses optional P8.4 64x64 PNG sheet per Era if provided, otherwise draws compiled matrix spans.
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
    } else {
      const spec = getPathSpriteSpec(cell.visualEra, cell.bitmask);
      for (const span of spec.spans) {
        ctx.fillStyle = span.color;
        ctx.fillRect(dx + span.x, dy + span.y, span.w, 1);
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
const loggedFailedEraSheets = new Set<PathVisualEra>();
const inFlightEraSheetLoads = new Map<PathVisualEra, Promise<HTMLImageElement | null>>();

function warnFailedPathSheetOnce(visualEra: PathVisualEra, assetPath: string): void {
  if (loggedFailedEraSheets.has(visualEra)) return;
  loggedFailedEraSheets.add(visualEra);
  console.warn(
    `Focus Quest: Optional path spritesheet missing or invalid for ${visualEra} (${assetPath}); using procedural road renderer.`
  );
}

export function resetPathEraSheetLoaderCacheForTests(): void {
  for (const key of Object.keys(loadedEraSheets) as PathVisualEra[]) {
    delete loadedEraSheets[key];
  }
  failedEraSheets.clear();
  loggedFailedEraSheets.clear();
  inFlightEraSheetLoads.clear();
}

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

export function loadOptionalPathEraSheet(
  visualEra: PathVisualEra,
  hookOverride?: PathEraSheetHook
): Promise<HTMLImageElement | null> {
  const hook = hookOverride ?? PATH_ERA_SPRITESHEET_HOOKS[visualEra];
  if (!hook?.hasAuthoredSheet) {
    return Promise.resolve(null);
  }

  const existing = loadedEraSheets[visualEra];
  if (existing && existing.complete && existing.naturalWidth >= 64 && existing.naturalHeight >= 64) {
    return Promise.resolve(existing);
  }
  if (typeof Image === 'undefined' || failedEraSheets.has(visualEra)) {
    return Promise.resolve(null);
  }
  const pending = inFlightEraSheetLoads.get(visualEra);
  if (pending) return pending;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    const finish = (loaded: HTMLImageElement | null) => {
      img.onload = null;
      img.onerror = null;
      inFlightEraSheetLoads.delete(visualEra);
      resolve(loaded);
    };
    const markFailed = () => {
      failedEraSheets.add(visualEra);
      warnFailedPathSheetOnce(visualEra, hook.assetPath);
      finish(null);
    };
    img.onload = () => {
      if (img.naturalWidth >= 64 && img.naturalHeight >= 64) {
        loadedEraSheets[visualEra] = img;
        finish(img);
      } else {
        markFailed();
      }
    };
    img.onerror = () => {
      markFailed();
    };
    img.src = hook.assetPath;
    if (img.complete && img.naturalWidth >= 64 && img.naturalHeight >= 64) {
      loadedEraSheets[visualEra] = img;
      finish(img);
    }
  });

  inFlightEraSheetLoads.set(visualEra, promise);
  return promise;
}
