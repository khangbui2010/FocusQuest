import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CivilizationEra,
  DraftPathTile,
  PathTileRecord,
} from '../../../core/civilization/buildingTypes.ts';
import {
  PathEraSheetMap,
  buildPathBitmapPlan,
  getCachedPathEraSheets,
  loadOptionalPathEraSheet,
  renderPathBitmapIfNeeded,
} from './pathBitmapRenderer.ts';
import { PATH_ERA_SPRITESHEET_HOOKS, resolvePathVisualEra } from './pathSprites.ts';

export interface PathBitmapCanvasProps {
  readonly minX: number;
  readonly minY: number;
  readonly cols: number;
  readonly rows: number;
  readonly cellSize: number;
  readonly placedPaths: readonly PathTileRecord[];
  readonly draftPaths?: readonly DraftPathTile[];
  readonly currentEra: CivilizationEra;
  readonly testId?: string;
  readonly className?: string;
}

/**
 * Renders all placed and draft road tiles into ONE crisp pixel-aligned `<canvas>`
 * above ground terrain and below buildings/villagers, redrawing only when tile coordinates
 * or eras change (never on pan/zoom).
 */
export const PathBitmapCanvas: React.FC<PathBitmapCanvasProps> = ({
  minX,
  minY,
  cols,
  rows,
  cellSize,
  placedPaths,
  draftPaths = [],
  currentEra,
  testId = 'map-path-bitmap',
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastRenderSignatureRef = useRef<string | null>(null);
  const [sheetTick, setSheetTick] = useState(0);

  const plan = useMemo(
    () =>
      buildPathBitmapPlan({
        minX,
        minY,
        cols,
        rows,
        placedPaths,
        draftPaths,
        currentEra,
      }),
    [minX, minY, cols, rows, placedPaths, draftPaths, currentEra]
  );

  // Trigger non-blocking optional PNG sheet discovery for visible visual eras (P8.4 hook)
  const visibleVisualErasKey = useMemo(() => {
    const eras = new Set(plan.cells.map((c) => c.visualEra));
    if (eras.size === 0) eras.add(resolvePathVisualEra(currentEra));
    return Array.from(eras).sort().join(',');
  }, [plan.cells, currentEra]);

  useEffect(() => {
    let cancelled = false;
    const eras = visibleVisualErasKey.split(',').filter(Boolean);
    for (const visualEra of eras) {
      const resolved = resolvePathVisualEra(visualEra);
      if (!PATH_ERA_SPRITESHEET_HOOKS[resolved].hasAuthoredSheet) {
        continue;
      }
      void loadOptionalPathEraSheet(resolved).then((loaded) => {
        if (!cancelled && loaded) {
          setSheetTick((t) => t + 1);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [visibleVisualErasKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const eraSheets: PathEraSheetMap = getCachedPathEraSheets();
    const res = renderPathBitmapIfNeeded(ctx, plan, lastRenderSignatureRef.current, eraSheets);
    lastRenderSignatureRef.current = res.renderSignature;
  }, [plan, sheetTick]);

  const cssWidth = cols * cellSize;
  const cssHeight = rows * cellSize;

  return (
    <canvas
      ref={canvasRef}
      data-testid={testId}
      data-path-key={plan.contentKey}
      data-path-count={plan.cells.length}
      data-bitmap-width={plan.bitmapWidth}
      data-bitmap-height={plan.bitmapHeight}
      width={plan.bitmapWidth}
      height={plan.bitmapHeight}
      aria-hidden="true"
      style={{
        width: cssWidth,
        height: cssHeight,
        imageRendering: 'pixelated',
      }}
      className={className}
    />
  );
};
