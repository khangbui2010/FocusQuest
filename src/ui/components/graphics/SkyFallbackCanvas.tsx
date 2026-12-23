/**
 * Lightweight Canvas 2D fallback sky renderer (P8.21).
 *
 * Used for:
 *  - Graphics setting `sky: 'simple'` (no WebGL2 overhead)
 *  - Automatic fallback when WebGL2 is unavailable or fails
 *
 * Renders crisp pixel-friendly gradient, sun/moon arc, minimal twinkling stars
 * at night, and simple flat block clouds (NO procedural noise).
 * Same 30 FPS cap, reducedMotion static single-frame mode, and visibility pause.
 */

import React, { useEffect, useRef } from 'react';
import {
  SKY_RENDER_TUNING,
  SkyCellRect,
  SkyRenderUniforms,
  SkyRgb,
  computeSkyBufferSize,
  computeSkyCellViewports,
  getSkyUniformQuantizedKey,
  hashDaySeed,
  resolveCellSkyUniforms,
} from '../../../core/visuals/skyRenderModel.ts';
import { getSharedSkyTimeSeconds } from './ShaderOverlay.tsx';

export interface SkyFallbackCanvasProps {
  readonly uniforms: SkyRenderUniforms;
  /** Number of work-grid sub-scene cells (<= 1 preserves exact legacy single-sky output). */
  readonly workCellCount?: number;
  /** Optional mutable ref holding normalized CSS cell rectangles measured by ResizeObserver. */
  readonly workCellRectsRef?: React.RefObject<readonly SkyCellRect[] | null>;
  readonly isActive?: boolean;
  readonly reducedMotion?: boolean;
  readonly className?: string;
  readonly style?: React.CSSProperties;
  readonly testId?: string;
  readonly onReady?: () => void;
  readonly onError?: () => void;
  readonly onFrameRendered?: (durationMs: number, atMs: number) => void;
}

function rgbCss(c: SkyRgb, alpha: number = 1): string {
  const r = Math.round(Math.max(0, Math.min(1, c[0])) * 255);
  const g = Math.round(Math.max(0, Math.min(1, c[1])) * 255);
  const b = Math.round(Math.max(0, Math.min(1, c[2])) * 255);
  if (alpha >= 0.999) return `rgb(${r},${g},${b})`;
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function mixRgb(a: SkyRgb, b: SkyRgb, t: number): SkyRgb {
  const k = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

function applyMood(c: SkyRgb, u: SkyRenderUniforms): SkyRgb {
  let out = c;
  if (u.desaturate > 0.001) {
    const luma = out[0] * 0.299 + out[1] * 0.587 + out[2] * 0.114;
    out = mixRgb(out, [luma, luma, luma], u.desaturate);
  }
  if (u.moodTintStrength > 0.001) {
    out = mixRgb(out, u.moodTint, u.moodTintStrength);
  }
  return out;
}

/** Deterministic lightweight star coordinates (no noise functions). */
const SIMPLE_STARS: readonly { x: number; y: number; r: number; phase: number }[] = Object.freeze([
  { x: 0.08, y: 0.14, r: 1, phase: 0.2 },
  { x: 0.17, y: 0.28, r: 1, phase: 1.4 },
  { x: 0.25, y: 0.11, r: 1.5, phase: 2.8 },
  { x: 0.34, y: 0.24, r: 1, phase: 3.7 },
  { x: 0.43, y: 0.16, r: 1, phase: 0.9 },
  { x: 0.52, y: 0.27, r: 1, phase: 2.1 },
  { x: 0.61, y: 0.12, r: 1.5, phase: 4.2 },
  { x: 0.71, y: 0.22, r: 1, phase: 5.0 },
  { x: 0.79, y: 0.15, r: 1, phase: 1.8 },
  { x: 0.88, y: 0.29, r: 1, phase: 3.3 },
  { x: 0.13, y: 0.39, r: 1, phase: 4.6 },
  { x: 0.48, y: 0.36, r: 1, phase: 2.5 },
  { x: 0.67, y: 0.38, r: 1, phase: 0.5 },
  { x: 0.92, y: 0.18, r: 1, phase: 5.7 },
]);

/** Minimal block cloud silhouettes (zero noise). */
const SIMPLE_CLOUDS: readonly { baseX: number; y: number; w: number; h: number }[] = Object.freeze([
  { baseX: 0.16, y: 0.25, w: 0.14, h: 0.06 },
  { baseX: 0.54, y: 0.19, w: 0.12, h: 0.05 },
  { baseX: 0.80, y: 0.32, w: 0.13, h: 0.055 },
]);

function drawSimpleSky(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: SkyRenderUniforms,
  timeSeconds: number,
  cellSeedOffset: number = 0
): void {
  const top = applyMood(u.topColor, u);
  const bottom = applyMood(u.bottomColor, u);

  // 1. Continuous sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h * (u.horizonY + 0.14));
  grad.addColorStop(0, rgbCss(top));
  grad.addColorStop(1, rgbCss(bottom));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // 2. Twinkling night stars (per-cell shifted pattern & twinkle phase when cellSeedOffset != 0)
  if (u.starIntensity > 0.004) {
    for (let i = 0; i < SIMPLE_STARS.length; i++) {
      const s = SIMPLE_STARS[i];
      const sxNorm =
        cellSeedOffset === 0
          ? s.x
          : 0.06 + hashDaySeed(cellSeedOffset + i * 31 + 3) * 0.88;
      const syNorm =
        cellSeedOffset === 0
          ? s.y
          : 0.08 + hashDaySeed(cellSeedOffset + i * 31 + 19) * 0.36;
      const phase =
        cellSeedOffset === 0 ? s.phase : s.phase + hashDaySeed(cellSeedOffset + i * 17) * Math.PI * 2;
      const twinkle = 0.68 + 0.32 * Math.sin(timeSeconds * 1.6 + phase);
      const alpha = u.starIntensity * twinkle;
      if (alpha <= 0.02) continue;
      ctx.fillStyle = rgbCss(applyMood([0.95, 0.96, 1.0], u), alpha);
      const sx = Math.round(sxNorm * w);
      const sy = Math.round(syNorm * h);
      const size = Math.max(1, Math.round(s.r));
      ctx.fillRect(sx, sy, size, size);
    }
  }

  // 3. Moon with simple fixed craters
  if (u.moon.visible && u.moon.opacity > 0.004) {
    const mx = Math.round(u.moon.x * w);
    const my = Math.round(u.moon.y * h);
    const mr = Math.max(4, Math.round(h * 0.068));
    ctx.fillStyle = rgbCss(applyMood([0.78, 0.86, 0.98], u), u.moon.opacity * 0.25);
    ctx.beginPath();
    ctx.arc(mx, my, mr * 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgbCss(applyMood([0.92, 0.94, 0.98], u), u.moon.opacity);
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();

    // Fixed craters
    ctx.fillStyle = rgbCss(applyMood([0.70, 0.75, 0.84], u), u.moon.opacity * 0.65);
    ctx.fillRect(mx - Math.round(mr * 0.35), my - Math.round(mr * 0.25), Math.max(1, Math.round(mr * 0.35)), Math.max(1, Math.round(mr * 0.3)));
    ctx.fillRect(mx + Math.round(mr * 0.12), my + Math.round(mr * 0.15), Math.max(1, Math.round(mr * 0.28)), Math.max(1, Math.round(mr * 0.24)));
  }

  // 4. Sun with bright golden dawn/dusk contrast
  if (u.sun.visible && u.sun.opacity > 0.004) {
    const sx = Math.round(u.sun.x * w);
    const sy = Math.round(u.sun.y * h);
    const sr = Math.max(4, Math.round(h * 0.072));
    const coreColor = mixRgb([1.0, 0.95, 0.48], [1.0, 0.86, 0.30], u.sun.horizonWarmth);
    const haloColor = mixRgb([1.0, 0.98, 0.76], [1.0, 0.88, 0.46], u.sun.horizonWarmth);

    ctx.fillStyle = rgbCss(
      applyMood(haloColor, u),
      u.sun.opacity * (0.18 + 0.16 * u.sun.horizonWarmth)
    );
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 1.42, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgbCss(applyMood(coreColor, u), u.sun.opacity);
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Minimal drifting block clouds
  const cloudAlpha = Math.max(0.18, 0.72 * (1 - u.darknessNorm * 0.52));
  ctx.fillStyle = rgbCss(
    applyMood(
      [
        u.cloudColor[0] * u.cloudBrightness,
        u.cloudColor[1] * u.cloudBrightness,
        u.cloudColor[2] * u.cloudBrightness,
      ],
      u
    ),
    cloudAlpha
  );
  const drift = (timeSeconds / SKY_RENDER_TUNING.CLOUD_CYCLE_SECONDS) % 1;
  for (let i = 0; i < SIMPLE_CLOUDS.length; i++) {
    const c = SIMPLE_CLOUDS[i];
    const baseX =
      cellSeedOffset === 0
        ? c.baseX
        : hashDaySeed(cellSeedOffset + i * 53 + 7);
    const yNorm =
      cellSeedOffset === 0
        ? c.y
        : 0.15 + hashDaySeed(cellSeedOffset + i * 53 + 29) * 0.24;
    const cx = ((baseX + drift * 1.2) % 1.25) - 0.12;
    const x = Math.round(cx * w);
    const y = Math.round(yNorm * h);
    const cw = Math.max(8, Math.round(c.w * w));
    const ch = Math.max(3, Math.round(c.h * h));
    ctx.fillRect(x, y, cw, ch);
    ctx.fillRect(x + Math.round(cw * 0.2), y - Math.max(2, Math.round(ch * 0.55)), Math.round(cw * 0.55), Math.max(2, Math.round(ch * 0.6)));
  }
}

function nowPerfMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : 0;
}

export const SkyFallbackCanvas: React.FC<SkyFallbackCanvasProps> = ({
  uniforms,
  workCellCount = 1,
  workCellRectsRef,
  isActive = true,
  reducedMotion = false,
  className = 'absolute inset-0 w-full h-full pointer-events-none',
  style,
  testId = 'sky-fallback-canvas',
  onReady,
  onError,
  onFrameRendered,
}) => {
  const safeCellCount = Math.max(1, Math.floor(workCellCount));
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const uniformsRef = useRef(uniforms);
  const cellCountRef = useRef(safeCellCount);
  const cellRectsPropRef = useRef(workCellRectsRef);
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);
  const onFrameRenderedRef = useRef(onFrameRendered);
  const lastStaticKeyRef = useRef<string | null>(null);
  const lastStaticDrawAtRef = useRef<number>(0);
  const drawOnceRef = useRef<(() => void) | null>(null);

  uniformsRef.current = uniforms;
  cellCountRef.current = safeCellCount;
  cellRectsPropRef.current = workCellRectsRef;
  onReadyRef.current = onReady;
  onErrorRef.current = onError;
  onFrameRenderedRef.current = onFrameRendered;

  const staticKey =
    safeCellCount > 1
      ? `${getSkyUniformQuantizedKey(uniforms)}|cells:${safeCellCount}`
      : getSkyUniformQuantizedKey(uniforms);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) {
      onErrorRef.current?.();
      return;
    }

    let disposed = false;
    let rafId: number | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let lastFrameMs = 0;

    const updateSize = () => {
      const rect = canvas.getBoundingClientRect?.();
      const cssW = rect && rect.width > 0 ? rect.width : canvas.clientWidth || 360;
      const cssH = rect && rect.height > 0 ? rect.height : canvas.clientHeight || 180;
      const dpr = typeof window.devicePixelRatio === 'number' ? window.devicePixelRatio : 1;
      const sized = computeSkyBufferSize(cssW, cssH, dpr);
      if (canvas.width !== sized.width || canvas.height !== sized.height) {
        canvas.width = sized.width;
        canvas.height = sized.height;
      }
    };

    const drawFrame = () => {
      if (disposed || !ctx) return;
      const t0 = nowPerfMs();
      try {
        updateSize();
        const elapsedSec = getSharedSkyTimeSeconds();
        const bufW = canvas.width || 120;
        const bufH = canvas.height || 60;
        const count = cellCountRef.current;

        if (count <= 1) {
          drawSimpleSky(ctx, bufW, bufH, uniformsRef.current, elapsedSec, 0);
        } else {
          ctx.clearRect(0, 0, bufW, bufH);
          const rect = canvas.getBoundingClientRect?.();
          const cssW = rect && rect.width > 0 ? rect.width : canvas.clientWidth || 360;
          const cssH = rect && rect.height > 0 ? rect.height : canvas.clientHeight || 180;
          const viewports = computeSkyCellViewports({
            bufferWidth: bufW,
            bufferHeight: bufH,
            cssWidth: cssW,
            cssHeight: cssH,
            cellCount: count,
            origin: 'top-left',
            measuredRects: cellRectsPropRef.current?.current ?? null,
            gapCssPx: 2,
          });
          for (let i = 0; i < viewports.length; i++) {
            const vp = viewports[i];
            const cellUniforms = resolveCellSkyUniforms(
              uniformsRef.current,
              vp.subIndex,
              count,
              vp.aspect
            );
            ctx.save();
            ctx.beginPath();
            ctx.rect(vp.x, vp.y, vp.width, vp.height);
            ctx.clip();
            ctx.translate(vp.x, vp.y);
            drawSimpleSky(ctx, vp.width, vp.height, cellUniforms, elapsedSec, cellUniforms.daySeed);
            ctx.restore();
          }
        }
        const t1 = nowPerfMs();
        onFrameRenderedRef.current?.(Math.max(0, t1 - t0), t1);
      } catch {
        onErrorRef.current?.();
      }
    };

    drawOnceRef.current = drawFrame;

    const stopLoop = () => {
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      rafId = null;
    };

    const shouldRun = () =>
      !disposed &&
      isActive &&
      !reducedMotion &&
      !(typeof document !== 'undefined' && document.hidden);

    const tick = (frameMs: number) => {
      rafId = null;
      if (!shouldRun()) return;
      if (lastFrameMs === 0 || frameMs - lastFrameMs >= SKY_RENDER_TUNING.FRAME_INTERVAL_MS) {
        lastFrameMs = frameMs;
        drawFrame();
      }
      if (shouldRun() && typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(tick);
      }
    };

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        stopLoop();
      } else if (shouldRun() && rafId === null && typeof requestAnimationFrame === 'function') {
        lastFrameMs = 0;
        rafId = requestAnimationFrame(tick);
      }
    };

    if (typeof ResizeObserver !== 'undefined') {
      try {
        resizeObserver = new ResizeObserver(() => {
          updateSize();
          if (!shouldRun() && isActive) {
            drawFrame();
          }
        });
        resizeObserver.observe(canvas);
      } catch {
        resizeObserver = null;
      }
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    onReadyRef.current?.();

    if (isActive) {
      drawFrame();
      lastStaticDrawAtRef.current = nowPerfMs();
      lastStaticKeyRef.current = getSkyUniformQuantizedKey(uniformsRef.current);
    }

    if (shouldRun() && typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      drawOnceRef.current = null;
      stopLoop();
      resizeObserver?.disconnect();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [isActive, reducedMotion]);

  useEffect(() => {
    if (!reducedMotion || !isActive) return;
    if (lastStaticKeyRef.current === staticKey) return;
    const now = nowPerfMs();
    const elapsed = now - lastStaticDrawAtRef.current;
    if (elapsed >= 4000) {
      lastStaticKeyRef.current = staticKey;
      lastStaticDrawAtRef.current = now;
      drawOnceRef.current?.();
      return;
    }
    const remaining = Math.max(0, 4000 - elapsed);
    const catchUpTimer = setTimeout(() => {
      const latestKey = getSkyUniformQuantizedKey(uniformsRef.current);
      if (lastStaticKeyRef.current === latestKey) return;
      lastStaticKeyRef.current = latestKey;
      lastStaticDrawAtRef.current = nowPerfMs();
      drawOnceRef.current?.();
    }, remaining);
    return () => {
      clearTimeout(catchUpTimer);
    };
  }, [reducedMotion, isActive, staticKey]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid={testId}
      data-sky-backend="canvas2d"
      data-sky-cells={safeCellCount > 1 ? safeCellCount : undefined}
      className={className}
      style={{
        imageRendering: 'pixelated',
        ...style,
      }}
    />
  );
};
