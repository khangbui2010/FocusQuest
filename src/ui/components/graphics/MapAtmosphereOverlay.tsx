import React, { useEffect, useMemo, useRef } from 'react';
import type { SkyState } from '../../../core/visuals/dayNightCycle.ts';
import type { ResolvedBuildingLight } from '../../../core/visuals/buildingLights.ts';
import type { MapAtmosphereEffectLevel } from '../../../core/graphics/graphicsSettings.ts';
import type { MapAtmosphereBackendKind } from '../../../core/graphics/shader/mapAtmospherePerformanceMonitor.ts';
import {
  BuildingOccupancyBox,
  MAP_ATMOSPHERE_FULL_FIREFLY_COUNT,
  MAP_ATMOSPHERE_SIMPLE_FIREFLY_COUNT,
  TileCoord,
  computeAtmosphereBufferSize,
  computeBuildingBloomHalos,
  evaluateFireflyAt,
  generateMapFireflies,
  generateMapStars,
  resolveMapAtmosphereCurves,
} from '../../../core/visuals/mapAtmosphereModel.ts';
import { getSharedSkyTimeSeconds } from './ShaderOverlay.tsx';

export interface MapAtmosphereOverlayProps {
  readonly skyState: SkyState;
  readonly level: MapAtmosphereEffectLevel;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly cellSize: number;
  readonly renderMinX: number;
  readonly renderMinY: number;
  readonly renderWidthTiles: number;
  readonly renderHeightTiles: number;
  readonly lights: readonly ResolvedBuildingLight[];
  readonly buildingBoxes: readonly BuildingOccupancyBox[];
  readonly vegetationAnchors: readonly TileCoord[];
  readonly daySeed?: number;
  readonly isActive?: boolean;
  readonly reducedMotion?: boolean;
  readonly onFrameRendered?: (durationMs: number, atMs: number) => void;
  readonly onBackendChange?: (backend: MapAtmosphereBackendKind) => void;
}

const TARGET_FRAME_INTERVAL_MS = 1000 / 30; // max 30 FPS
const LOW_ANIM_FRAME_INTERVAL_MS = 1000 / 20; // gentle 20 FPS for fireflies/twinkle
const REDUCED_MOTION_MIN_DRAW_MS = 4_000;

function readNowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : 0;
}

function drawAtmosphereFrame(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly bufW: number;
  readonly bufH: number;
  readonly scale: number;
  readonly cellSize: number;
  readonly renderMinX: number;
  readonly renderMinY: number;
  readonly skyState: SkyState;
  readonly level: Exclude<MapAtmosphereEffectLevel, 'off'>;
  readonly stars: ReturnType<typeof generateMapStars>;
  readonly fireflies: ReturnType<typeof generateMapFireflies>;
  readonly lights: readonly ResolvedBuildingLight[];
  readonly timeSec: number;
}): void {
  const {
    ctx,
    bufW,
    bufH,
    scale,
    cellSize,
    renderMinX,
    renderMinY,
    skyState,
    level,
    stars,
    fireflies,
    lights,
    timeSec,
  } = params;

  ctx.clearRect(0, 0, bufW, bufH);

  const curves = resolveMapAtmosphereCurves(skyState);
  const worldScale = cellSize * scale;

  // 1. Continuous color grading tint (strictly capped so combined darkness <= MAX_SKY_DARKNESS)
  if (curves.colorGrade.alpha > 0.004) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(${curves.colorGrade.r}, ${curves.colorGrade.g}, ${curves.colorGrade.b}, ${curves.colorGrade.alpha.toFixed(4)})`;
    ctx.fillRect(0, 0, bufW, bufH);
  }

  // 2. Full tier: subtle dawn/dusk atmospheric haze + light edge vignette
  if (level === 'full') {
    if (curves.hazeAlpha > 0.005) {
      const [hr, hg, hb] = curves.hazeRgb;
      const hazeGrad = ctx.createLinearGradient(0, 0, 0, bufH);
      hazeGrad.addColorStop(0, `rgba(${hr}, ${hg}, ${hb}, ${(curves.hazeAlpha * 0.9).toFixed(4)})`);
      hazeGrad.addColorStop(0.55, `rgba(${hr}, ${hg}, ${hb}, ${(curves.hazeAlpha * 0.2).toFixed(4)})`);
      hazeGrad.addColorStop(1, `rgba(${hr}, ${hg}, ${hb}, 0)`);
      ctx.fillStyle = hazeGrad;
      ctx.fillRect(0, 0, bufW, bufH);
    }

    if (curves.vignetteAlpha > 0.005) {
      const cx = bufW * 0.5;
      const cy = bufH * 0.5;
      const innerR = Math.min(bufW, bufH) * 0.34;
      const outerR = Math.hypot(cx, cy);
      const vigGrad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
      vigGrad.addColorStop(0, 'rgba(6, 10, 24, 0)');
      vigGrad.addColorStop(1, `rgba(6, 10, 24, ${curves.vignetteAlpha.toFixed(4)})`);
      ctx.fillStyle = vigGrad;
      ctx.fillRect(0, 0, bufW, bufH);
    }

    // 3. Full tier: clamped soft lamp bloom around active building lights
    const halos = computeBuildingBloomHalos(lights, curves.bloomFactor);
    if (halos.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < halos.length; i++) {
        const h = halos[i];
        const px = (h.xTiles - renderMinX) * worldScale;
        const py = (h.yTiles - renderMinY) * worldScale;
        const pr = Math.max(4, h.radiusTiles * worldScale);
        if (px + pr < 0 || py + pr < 0 || px - pr > bufW || py - pr > bufH) continue;
        const grad = ctx.createRadialGradient(px, py, 0, px, py, pr);
        grad.addColorStop(0, `rgba(${h.r}, ${h.g}, ${h.b}, ${h.alpha.toFixed(4)})`);
        grad.addColorStop(0.5, `rgba(${h.r}, ${h.g}, ${h.b}, ${(h.alpha * 0.35).toFixed(4)})`);
        grad.addColorStop(1, `rgba(${h.r}, ${h.g}, ${h.b}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 4. Deterministic twinkling stars (dusk -> night -> dawn; strictly 0 in daylight)
  if (curves.starIntensity > 0.01 && stars.length > 0) {
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const sx = Math.round((s.worldX - renderMinX) * worldScale);
      const sy = Math.round((s.worldY - renderMinY) * worldScale);
      if (sx < 0 || sy < 0 || sx >= bufW || sy >= bufH) continue;
      const twinkle = 0.52 + 0.48 * Math.sin(timeSec * s.speedRadPerSec + s.phaseRad);
      const alpha = Math.min(1, s.baseAlpha * twinkle * curves.starIntensity);
      if (alpha <= 0.03) continue;
      const [sr, sg, sb] = s.tintRgb;
      ctx.fillStyle = `rgba(${sr}, ${sg}, ${sb}, ${alpha.toFixed(3)})`;
      if (s.shape === 'cross' && level === 'full') {
        ctx.fillRect(sx, sy - 1, 1, 3);
        ctx.fillRect(sx - 1, sy, 3, 1);
      } else {
        ctx.fillRect(sx, sy, s.sizePx, s.sizePx);
      }
    }
  }

  // 5. Seeded fireflies near vegetation tiles (simple = 12, full = 32)
  if (curves.fireflyIntensity > 0.01 && fireflies.length > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < fireflies.length; i++) {
      const f = fireflies[i];
      const evaled = evaluateFireflyAt(f, timeSec, curves.fireflyIntensity);
      if (evaled.alpha <= 0.03) continue;
      const fx = Math.round((evaled.worldX - renderMinX) * worldScale);
      const fy = Math.round((evaled.worldY - renderMinY) * worldScale);
      if (fx < -2 || fy < -2 || fx >= bufW + 2 || fy >= bufH + 2) continue;

      const r = 215 + Math.round(f.hueShift * 35);
      const g = 248;
      const b = 105 + Math.round((1 - f.hueShift) * 40);

      // Soft pixel halo
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(evaled.alpha * 0.28).toFixed(3)})`;
      ctx.fillRect(fx - 1, fy - 1, f.sizePx + 2, f.sizePx + 2);
      // Warm bright core
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${evaled.alpha.toFixed(3)})`;
      ctx.fillRect(fx, fy, f.sizePx, f.sizePx);
    }
    ctx.restore();
  }
}

/**
 * Purely visual low-res pixelated Canvas 2D atmosphere overlay for the top-down map (P8.22).
 *
 * Uses Canvas 2D instead of WebGL2 to avoid competing for Chrome's WebGL context limit with
 * the Timer tab's WebGL2 dynamic sky while keeping stars/fireflies/bloom crisp and fast.
 * Mounted inside `map-shake-layer` at `z-[810]` (above `MapLightingOverlay` at `z-[800]`,
 * strictly below draft ghosts at `z-[900]`), always `pointer-events-none`, zero `mix-blend-mode`.
 */
export const MapAtmosphereOverlay: React.FC<MapAtmosphereOverlayProps> = ({
  skyState,
  level,
  widthPx,
  heightPx,
  cellSize,
  renderMinX,
  renderMinY,
  renderWidthTiles,
  renderHeightTiles,
  lights,
  buildingBoxes,
  vegetationAnchors,
  daySeed = 1337,
  isActive = true,
  reducedMotion = false,
  onFrameRendered,
  onBackendChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const skyStateRef = useRef<SkyState>(skyState);
  skyStateRef.current = skyState;
  const lightsRef = useRef<readonly ResolvedBuildingLight[]>(lights);
  lightsRef.current = lights;
  const onFrameRenderedRef = useRef(onFrameRendered);
  onFrameRenderedRef.current = onFrameRendered;

  const bufferSize = useMemo(
    () => computeAtmosphereBufferSize(widthPx, heightPx, 3),
    [widthPx, heightPx]
  );

  const stars = useMemo(
    () =>
      level === 'off'
        ? []
        : generateMapStars({
            minX: renderMinX,
            minY: renderMinY,
            width: renderWidthTiles,
            height: renderHeightTiles,
            daySeed,
            buildingBoxes,
          }),
    [level, renderMinX, renderMinY, renderWidthTiles, renderHeightTiles, daySeed, buildingBoxes]
  );

  const fireflies = useMemo(() => {
    if (level === 'off') return [];
    const count =
      level === 'simple'
        ? MAP_ATMOSPHERE_SIMPLE_FIREFLY_COUNT
        : MAP_ATMOSPHERE_FULL_FIREFLY_COUNT;
    return generateMapFireflies({
      minX: renderMinX,
      minY: renderMinY,
      width: renderWidthTiles,
      height: renderHeightTiles,
      count,
      seed: daySeed,
      anchorTiles: vegetationAnchors,
    });
  }, [level, renderMinX, renderMinY, renderWidthTiles, renderHeightTiles, daySeed, vegetationAnchors]);

  useEffect(() => {
    onBackendChange?.(level === 'off' ? 'off' : 'canvas2d');
  }, [level, onBackendChange]);

  useEffect(() => {
    if (level === 'off') return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      onBackendChange?.('off');
      return undefined;
    }

    let rafId: number | null = null;
    let catchUpTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;
    let lastDrawAtMs = -Infinity;

    const renderOnce = (atMs: number) => {
      const startMs = readNowMs();
      drawAtmosphereFrame({
        ctx,
        bufW: bufferSize.width,
        bufH: bufferSize.height,
        scale: bufferSize.scale,
        cellSize,
        renderMinX,
        renderMinY,
        skyState: skyStateRef.current,
        level,
        stars,
        fireflies,
        lights: lightsRef.current,
        timeSec: reducedMotion ? 0 : getSharedSkyTimeSeconds(),
      });
      const endMs = readNowMs();
      lastDrawAtMs = atMs;
      const durationMs = Math.max(0, endMs - startMs);
      onFrameRenderedRef.current?.(durationMs, atMs);
    };

    // Always draw one frame immediately when props/sky/level change
    renderOnce(readNowMs());

    // Stop animation loop entirely when inactive, hidden, or under reducedMotion
    if (
      !isActive ||
      reducedMotion ||
      (typeof document !== 'undefined' && document.hidden)
    ) {
      return undefined;
    }

    const curves = resolveMapAtmosphereCurves(skyStateRef.current);
    const hasParticles = curves.starIntensity > 0.01 || curves.fireflyIntensity > 0.01;
    const frameIntervalMs = hasParticles
      ? LOW_ANIM_FRAME_INTERVAL_MS
      : TARGET_FRAME_INTERVAL_MS;

    const tick = () => {
      if (disposed) return;
      if (typeof document !== 'undefined' && document.hidden) {
        rafId = null;
        return;
      }
      const nowMs = readNowMs();
      if (nowMs - lastDrawAtMs >= frameIntervalMs) {
        renderOnce(nowMs);
      }
      rafId = requestAnimationFrame(tick);
    };

    // If pure daylight with no particles, draw static grading/haze/vignette and schedule gentle check
    if (!hasParticles && curves.hazeAlpha <= 0.005 && curves.bloomFactor <= 0.01) {
      catchUpTimer = setTimeout(() => {
        if (!disposed) {
          renderOnce(readNowMs());
        }
      }, REDUCED_MOTION_MIN_DRAW_MS);
    } else if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(tick);
    }

    const handleVisibility = () => {
      if (disposed) return;
      if (typeof document !== 'undefined' && document.hidden) {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        renderOnce(readNowMs());
        if (hasParticles && rafId === null && typeof requestAnimationFrame === 'function') {
          rafId = requestAnimationFrame(tick);
        }
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      disposed = true;
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (catchUpTimer !== null) {
        clearTimeout(catchUpTimer);
        catchUpTimer = null;
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [
    level,
    bufferSize.width,
    bufferSize.height,
    bufferSize.scale,
    cellSize,
    renderMinX,
    renderMinY,
    stars,
    fireflies,
    isActive,
    reducedMotion,
    skyState.phase,
    Math.round(skyState.gameMinutes / 2),
    onBackendChange,
  ]);

  if (level === 'off') {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      data-testid="map-atmosphere-overlay"
      data-atmosphere-level={level}
      data-atmosphere-backend="canvas2d"
      width={bufferSize.width}
      height={bufferSize.height}
      aria-hidden="true"
      className="absolute inset-0 z-[810] pointer-events-none select-none block"
      style={{
        width: `${widthPx}px`,
        height: `${heightPx}px`,
        imageRendering: 'pixelated',
      }}
    />
  );
};
