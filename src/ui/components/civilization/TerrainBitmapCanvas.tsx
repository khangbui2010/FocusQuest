import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LOCKED_FOREST_DARKEN_OPACITY,
  LOCKED_TREE_DARKEN_FACTOR,
  TERRAIN_DECOR_SEED,
} from './terrainDecor.ts';
import { SunState } from '../../../core/visuals/sunModel.ts';
import {
  TerrainLayerDrawCounters,
  TreeShadowRenderResult,
  buildTerrainBitmapPlan,
  getCachedTinyTownTileSheet,
  loadTinyTownTileSheet,
  renderTerrainCanopyLayerIfNeeded,
  renderTerrainGroundLayerIfNeeded,
  renderTreeShadowLayerIfNeeded,
} from './terrainBitmapRenderer.ts';

export interface TerrainBitmapCanvasProps {
  minX: number;
  minY: number;
  cols: number;
  rows: number;
  cellSize: number;
  isCellUnlocked: (cx: number, cy: number) => boolean;
  seed?: number;
  darkenOpacity?: number;
  treeDarkenFactor?: number;
  sunState?: SunState | null;
  shadowsEnabled?: boolean;
  onTreeShadowRender?: (result: TreeShadowRenderResult) => void;
  layerDrawCounters?: TerrainLayerDrawCounters;
  testId?: string;
  className?: string;
}

type SheetState = 'loading' | 'loaded' | 'error';

/**
 * Renders terrain across 3 independent integer-aligned 16px-per-tile `<canvas>` layers
 * (`image-rendering: pixelated`) stacked bottom-to-top:
 *   1. Ground (static — redraws only on contentKey / sheetState change)
 *   2. Tree/bush cast shadows (dynamic — mounted ONLY when `shadowsEnabled` is true)
 *   3. Trees/canopy overlays & locked-forest top scrim (static — redraws only on contentKey / sheetState change)
 *
 * Separating the layers ensures sun shifts never redraw ground or canopies, tree shadows never
 * darken trunks/canopies, and shadows-off allocates zero tree-shadow canvas or offscreen buffer.
 */
export const TerrainBitmapCanvas: React.FC<TerrainBitmapCanvasProps> = ({
  minX,
  minY,
  cols,
  rows,
  cellSize,
  isCellUnlocked,
  seed = TERRAIN_DECOR_SEED,
  darkenOpacity = LOCKED_FOREST_DARKEN_OPACITY,
  treeDarkenFactor = LOCKED_TREE_DARKEN_FACTOR,
  sunState = null,
  shadowsEnabled = false,
  onTreeShadowRender,
  layerDrawCounters,
  testId = 'map-terrain-bitmap',
  className = '',
}) => {
  const groundCanvasRef = useRef<HTMLCanvasElement>(null);
  const treeShadowCanvasRef = useRef<HTMLCanvasElement>(null);
  const canopyCanvasRef = useRef<HTMLCanvasElement>(null);
  const shadowBufferRef = useRef<HTMLCanvasElement | null>(null);

  const lastGroundSigRef = useRef<string | null>(null);
  const lastTreeShadowSigRef = useRef<string | null>(null);
  const lastCanopySigRef = useRef<string | null>(null);

  const [sheetState, setSheetState] = useState<SheetState>(() =>
    getCachedTinyTownTileSheet() ? 'loaded' : 'loading'
  );

  useEffect(() => {
    const cached = getCachedTinyTownTileSheet();
    if (cached) {
      setSheetState('loaded');
      return;
    }

    let cancelled = false;
    loadTinyTownTileSheet().then((result) => {
      if (cancelled) return;
      setSheetState(result.status === 'loaded' ? 'loaded' : 'error');
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const plan = useMemo(
    () =>
      buildTerrainBitmapPlan({
        minX,
        minY,
        cols,
        rows,
        seed,
        darkenOpacity,
        treeDarkenFactor,
        isCellUnlocked,
      }),
    [minX, minY, cols, rows, seed, darkenOpacity, treeDarkenFactor, isCellUnlocked]
  );

  // Layer 1 (static ground) & Layer 3 (static canopy/top-scrim): NEVER depend on sunState or shadowsEnabled.
  useEffect(() => {
    const tileSheet = sheetState === 'loaded' ? getCachedTinyTownTileSheet() : null;

    const groundCanvas = groundCanvasRef.current;
    const groundCtx = groundCanvas?.getContext('2d') ?? null;
    if (groundCtx) {
      const groundResult = renderTerrainGroundLayerIfNeeded(
        groundCtx,
        plan,
        tileSheet,
        lastGroundSigRef.current,
        layerDrawCounters
      );
      lastGroundSigRef.current = groundResult.renderSignature;
    }

    const canopyCanvas = canopyCanvasRef.current;
    const canopyCtx = canopyCanvas?.getContext('2d') ?? null;
    if (canopyCtx) {
      const canopyResult = renderTerrainCanopyLayerIfNeeded(
        canopyCtx,
        plan,
        tileSheet,
        lastCanopySigRef.current,
        layerDrawCounters
      );
      lastCanopySigRef.current = canopyResult.renderSignature;
    }
  }, [plan, sheetState, layerDrawCounters]);

  // Release offscreen tree-shadow buffer & signature whenever shadows are turned off.
  useEffect(() => {
    if (!shadowsEnabled) {
      shadowBufferRef.current = null;
      lastTreeShadowSigRef.current = null;
    }
  }, [shadowsEnabled]);

  // Layer 2 (dynamic tree/bush cast shadows): only runs while shadowsEnabled is true.
  useEffect(() => {
    if (!shadowsEnabled) return;
    const canvas = treeShadowCanvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;
    if (!ctx) return;

    if (sunState && !shadowBufferRef.current && typeof document !== 'undefined') {
      const buf = document.createElement('canvas');
      buf.width = plan.bitmapWidth;
      buf.height = plan.bitmapHeight;
      shadowBufferRef.current = buf;
    }

    const result = renderTreeShadowLayerIfNeeded(
      ctx,
      plan,
      lastTreeShadowSigRef.current,
      {
        sunState,
        shadowsEnabled: true,
        shadowOffscreenBuffer: shadowBufferRef.current,
      },
      layerDrawCounters
    );
    lastTreeShadowSigRef.current = result.renderSignature;
    if (result.drawn && onTreeShadowRender) {
      onTreeShadowRender(result);
    }
  }, [plan, sunState, shadowsEnabled, layerDrawCounters, onTreeShadowRender]);

  const cssWidth = cols * cellSize;
  const cssHeight = rows * cellSize;

  return (
    <div
      data-testid={`${testId}-layers`}
      aria-hidden="true"
      style={{
        width: cssWidth,
        height: cssHeight,
      }}
      className={className}
    >
      {/* Layer 1: Static base ground */}
      <canvas
        ref={groundCanvasRef}
        data-testid={testId}
        data-terrain-layer="ground"
        data-terrain-key={plan.contentKey}
        data-bitmap-width={plan.bitmapWidth}
        data-bitmap-height={plan.bitmapHeight}
        data-sheet-state={sheetState}
        width={plan.bitmapWidth}
        height={plan.bitmapHeight}
        aria-hidden="true"
        style={{
          width: cssWidth,
          height: cssHeight,
          imageRendering: 'pixelated',
        }}
        className="block pointer-events-none select-none"
      />
      {/* Layer 2: Dynamic tree/bush shadows (omitted completely when shadows are OFF) */}
      {shadowsEnabled && (
        <canvas
          ref={treeShadowCanvasRef}
          data-testid={`${testId}-tree-shadows`}
          data-terrain-layer="tree-shadows"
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
          className="absolute inset-0 block pointer-events-none select-none"
        />
      )}
      {/* Layer 3: Static tree/canopy overlays & top scrim (strictly above tree shadows) */}
      <canvas
        ref={canopyCanvasRef}
        data-testid={`${testId}-canopy`}
        data-terrain-layer="canopy"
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
        className="absolute inset-0 block pointer-events-none select-none"
      />
    </div>
  );
};
