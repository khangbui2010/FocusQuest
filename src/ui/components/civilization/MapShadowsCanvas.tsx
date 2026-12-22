import React, { useEffect, useMemo, useRef } from 'react';
import { ShadowEffectLevel } from '../../../core/graphics/graphicsSettings.ts';
import {
  SUN_TUNING,
  SunState,
  getSunShadowQuantizedKey,
} from '../../../core/visuals/sunModel.ts';
import { PACKED_TILE_PX } from './TileImage.tsx';
import {
  BuildingShadowInput,
  OffscreenCanvasLike,
  renderBuildingShadowsPass,
} from './shadowRenderer.ts';

export interface MapShadowsCanvasProps {
  readonly minX: number;
  readonly minY: number;
  readonly cols: number;
  readonly rows: number;
  readonly cellSize: number;
  readonly buildings: readonly BuildingShadowInput[];
  readonly sunState: SunState;
  readonly effectLevel: ShadowEffectLevel;
  readonly isActive?: boolean;
  readonly onRenderDuration?: (durationMs: number, level: ShadowEffectLevel) => void;
  readonly onRenderComplete?: (result: {
    readonly durationMs: number;
    readonly skipped: boolean;
    readonly level: ShadowEffectLevel;
  }) => void;
  readonly testId?: string;
  readonly className?: string;
}

/**
 * Single integer-resolution dynamic sun-shadow canvas placed inside `map-shake-layer`
 * directly above paths (`z-[1]`) and strictly below buildings & villagers (`zIndex >= 10`).
 *
 * - Pan/zoom never trigger redraws because this canvas shares `map-shake-layer` transforms.
 * - Uses native 16 px/tile art resolution scaled via CSS `image-rendering: pixelated`.
 * - Redraws only when sun shifts past threshold (throttled upstream), shadow level changes,
 *   map bounds change, or building/construction list signature changes.
 */
export const MapShadowsCanvas: React.FC<MapShadowsCanvasProps> = ({
  minX,
  minY,
  cols,
  rows,
  cellSize,
  buildings,
  sunState,
  effectLevel,
  isActive = true,
  onRenderDuration,
  onRenderComplete,
  testId = 'map-shadows-canvas',
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offscreenRef = useRef<OffscreenCanvasLike | null>(null);
  const lastSignatureRef = useRef<string | null>(null);

  const bitmapWidth = Math.max(1, Math.trunc(cols) * PACKED_TILE_PX);
  const bitmapHeight = Math.max(1, Math.trunc(rows) * PACKED_TILE_PX);
  const cssWidth = Math.max(0, cols * cellSize);
  const cssHeight = Math.max(0, rows * cellSize);

  const buildingsSignature = useMemo(
    () =>
      buildings
        .map(
          (b) =>
            `${b.id}:${b.gridX},${b.gridY}:${b.footprint.width}x${b.footprint.height}:${b.sprite?.id ?? 'none'}`
        )
        .join('|'),
    [buildings]
  );

  const sunKey = getSunShadowQuantizedKey(sunState);
  const isShadowVisible =
    effectLevel !== 'off' && sunState.intensity > SUN_TUNING.INTENSITY_SKIP_THRESHOLD;
  const renderSignature = `${minX}:${minY}:${bitmapWidth}x${bitmapHeight}:${effectLevel}:${sunKey}:${buildingsSignature}`;

  useEffect(() => {
    if (!isActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (lastSignatureRef.current === renderSignature) {
      return;
    }

    const result = renderBuildingShadowsPass({
      targetCtx: ctx,
      widthPx: bitmapWidth,
      heightPx: bitmapHeight,
      buildings,
      renderMinX: minX,
      renderMinY: minY,
      sun: sunState,
      level: effectLevel,
      offscreenBuffer: offscreenRef.current,
      createCanvas: (w, h) => {
        if (typeof document === 'undefined') return null;
        const el = document.createElement('canvas');
        el.width = Math.max(1, Math.trunc(w));
        el.height = Math.max(1, Math.trunc(h));
        if (w === bitmapWidth && h === bitmapHeight) {
          offscreenRef.current = el;
        }
        return el;
      },
    });

    lastSignatureRef.current = renderSignature;
    if (onRenderComplete) {
      onRenderComplete({
        durationMs: result.durationMs,
        skipped: result.skipped,
        level: effectLevel,
      });
    }
    if (!result.skipped && onRenderDuration) {
      onRenderDuration(result.durationMs, effectLevel);
    }
  }, [
    isActive,
    renderSignature,
    bitmapWidth,
    bitmapHeight,
    buildings,
    minX,
    minY,
    sunState,
    effectLevel,
    onRenderDuration,
    onRenderComplete,
  ]);

  return (
    <canvas
      ref={canvasRef}
      data-testid={testId}
      data-shadow-level={effectLevel}
      data-shadow-active={isShadowVisible ? 'true' : 'false'}
      data-shadow-alpha={isShadowVisible ? sunState.intensity.toFixed(3) : '0'}
      data-bitmap-width={bitmapWidth}
      data-bitmap-height={bitmapHeight}
      width={bitmapWidth}
      height={bitmapHeight}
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
