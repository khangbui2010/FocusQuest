/**
 * FocusGroundCanvas (P8.21b).
 *
 * Renders a cached low-res Stardew-style pixel-art ground bitmap (no bezier curves,
 * integer-scaled with `image-rendering: pixelated`) and applies continuous time-of-day
 * lighting via lightweight CSS tint + directional sun-edge glow overlays.
 *
 * Zero rAF loops: the bitmap is cached once per (Era, variant, subIndex, palette) and
 * never redrawn every second. On canvas failure, invokes `onError` so FocusSceneArea
 * falls back cleanly to its original SVG hills.
 */

import React, { useEffect, useMemo, useRef } from 'react';
import { SkyState } from '../../../core/visuals/dayNightCycle.ts';
import {
  FocusGroundMood,
  FocusGroundVariant,
  GroundBitmapResult,
  buildGroundCacheKey,
  renderFocusGroundPixels,
  resolveGroundLightingOverlay,
} from '../../../core/visuals/focusGroundRenderer.ts';

export interface FocusGroundCanvasProps {
  readonly era?: string;
  readonly variant: FocusGroundVariant;
  readonly subIndex?: number;
  readonly hillBack?: string;
  readonly hillFront?: string;
  readonly skyState: SkyState;
  readonly sceneMood: FocusGroundMood;
  readonly className?: string;
  readonly testId?: string;
  readonly onError?: () => void;
}

const GROUND_BITMAP_CACHE = new Map<string, GroundBitmapResult>();

export function getCachedFocusGroundBitmap(options: {
  readonly era?: string;
  readonly variant: FocusGroundVariant;
  readonly subIndex?: number;
  readonly hillBack?: string;
  readonly hillFront?: string;
}): GroundBitmapResult {
  const key = buildGroundCacheKey(options);
  const existing = GROUND_BITMAP_CACHE.get(key);
  if (existing) {
    return existing;
  }
  const built = renderFocusGroundPixels(options);
  // Bounded cache (max 24 entries) so repeated Era/sub-scene combos never grow unbounded
  if (GROUND_BITMAP_CACHE.size >= 24) {
    const oldestKey = GROUND_BITMAP_CACHE.keys().next().value;
    if (oldestKey !== undefined) {
      GROUND_BITMAP_CACHE.delete(oldestKey);
    }
  }
  GROUND_BITMAP_CACHE.set(key, built);
  return built;
}

export function clearFocusGroundBitmapCache(): void {
  GROUND_BITMAP_CACHE.clear();
}

export function getFocusGroundBitmapCacheSize(): number {
  return GROUND_BITMAP_CACHE.size;
}

export const FocusGroundCanvas: React.FC<FocusGroundCanvasProps> = ({
  era,
  variant,
  subIndex = 0,
  hillBack,
  hillFront,
  skyState,
  sceneMood,
  className = 'absolute inset-0 w-full h-full pointer-events-none',
  testId = 'focus-scene-ground',
  onError,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const bitmap = useMemo(
    () => getCachedFocusGroundBitmap({ era, variant, subIndex, hillBack, hillFront }),
    [era, variant, subIndex, hillBack, hillFront]
  );

  const lighting = useMemo(
    () => resolveGroundLightingOverlay(skyState, sceneMood),
    [skyState, sceneMood]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx || typeof ImageData === 'undefined') {
        onErrorRef.current?.();
        return;
      }
      if (canvas.width !== bitmap.width || canvas.height !== bitmap.height) {
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
      }
      const copy = new Uint8ClampedArray(bitmap.pixels);
      const imageData = new ImageData(copy, bitmap.width, bitmap.height);
      ctx.putImageData(imageData, 0, 0);
    } catch {
      onErrorRef.current?.();
    }
  }, [bitmap]);

  return (
    <div
      aria-hidden="true"
      data-testid={testId}
      data-ground-variant={variant}
      data-ground-key={bitmap.cacheKey}
      data-ground-grid={`${bitmap.width}x${bitmap.height}`}
      className={`${className} overflow-hidden`}
      style={{ opacity: lighting.groundOpacity }}
    >
      <canvas
        ref={canvasRef}
        width={bitmap.width}
        height={bitmap.height}
        data-testid={`${testId}-canvas`}
        className="absolute inset-0 w-full h-full block object-cover"
        style={{
          imageRendering: 'pixelated',
          filter: lighting.cssFilter,
        }}
      />
      <div
        data-testid={`${testId}-tint`}
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundColor: lighting.tintBackground,
        }}
      />
      {lighting.sunEdgeGradient !== 'none' && (
        <div
          data-testid={`${testId}-sun-glow`}
          className="absolute inset-0 pointer-events-none"
          style={{
            background: lighting.sunEdgeGradient,
          }}
        />
      )}
    </div>
  );
};
