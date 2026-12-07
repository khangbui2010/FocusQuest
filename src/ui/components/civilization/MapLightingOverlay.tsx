import React, { useEffect, useMemo, useRef } from 'react';
import { MAX_SKY_DARKNESS, SkyState } from '../../../core/visuals/dayNightCycle.ts';
import { ResolvedBuildingLight } from '../../../core/visuals/buildingLights.ts';

export interface LightingSignatureInput {
  readonly skyState: SkyState;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly lights: readonly ResolvedBuildingLight[];
}

export interface MapLightingOverlayProps {
  readonly skyState: SkyState;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly cellSize: number;
  readonly renderMinX: number;
  readonly renderMinY: number;
  readonly lights: readonly ResolvedBuildingLight[];
  readonly reducedMotion?: boolean;
}

const MAX_ADDITIVE_WARM_ALPHA = 0.42;

function parseHexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { r: 255, g: 168, b: 76 };
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return {
    r: Number.isFinite(r) ? r : 255,
    g: Number.isFinite(g) ? g : 168,
    b: Number.isFinite(b) ? b : 76,
  };
}

/**
 * Computes a quantized render signature for the map lighting canvas.
 * Stays constant inside steady phase plateaus and ignores CSS flicker frames,
 * preventing unnecessary per-frame canvas redraws.
 */
export function computeLightingRenderSignature(input: LightingSignatureInput): string {
  const { skyState, widthPx, heightPx, lights } = input;
  if (skyState.isAlwaysDay || skyState.darkness <= 0.005) {
    return `DAY:${widthPx}x${heightPx}`;
  }
  const qDark = Math.round(skyState.darkness * 50);
  const qTintA = Math.round(skyState.tintColor.a * 50);
  const qLightFactor = Math.round(skyState.lightFactor * 50);
  const lightSig = lights
    .map(
      (l) =>
        `${l.buildingId}@${l.xTiles.toFixed(2)},${l.yTiles.toFixed(2)},${l.radiusTiles.toFixed(2)},${Math.round(l.intensity * 50)},${l.color}`
    )
    .join(';');

  return `${skyState.phase}:${qDark}:${skyState.tintColor.r},${skyState.tintColor.g},${skyState.tintColor.b},${qTintA}:${qLightFactor}:${widthPx}x${heightPx}|${lightSig}`;
}

/**
 * Purely visual lighting overlay rendered onto a single 2D <canvas> plus optional CSS flicker halos.
 * Placed inside map-shake-layer at z-[14] above terrain/buildings/villagers and below HUD controls.
 */
export const MapLightingOverlay: React.FC<MapLightingOverlayProps> = ({
  skyState,
  widthPx,
  heightPx,
  cellSize,
  renderMinX,
  renderMinY,
  lights,
  reducedMotion = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastDrawnSignatureRef = useRef<string>('');

  const renderSignature = useMemo(
    () =>
      computeLightingRenderSignature({
        skyState,
        widthPx,
        heightPx,
        lights,
      }),
    [skyState, widthPx, heightPx, lights]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (lastDrawnSignatureRef.current === renderSignature) {
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    lastDrawnSignatureRef.current = renderSignature;
    ctx.clearRect(0, 0, widthPx, heightPx);

    if (skyState.isAlwaysDay || skyState.darkness <= 0.005) {
      return;
    }

    // 1. Base darkness + ambient sky tint (strictly capped <= 0.60)
    const clampedDarkness = Math.min(MAX_SKY_DARKNESS, Math.max(0, skyState.darkness));
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(9, 14, 34, ${clampedDarkness.toFixed(3)})`;
    ctx.fillRect(0, 0, widthPx, heightPx);

    if (skyState.tintColor.a > 0.005) {
      ctx.fillStyle = skyState.ambientTint;
      ctx.fillRect(0, 0, widthPx, heightPx);
    }

    // 2. Carve radial light cones via destination-out (natural overlapping accumulation)
    if (lights.length > 0) {
      ctx.globalCompositeOperation = 'destination-out';
      for (const light of lights) {
        const cx = (light.xTiles - renderMinX) * cellSize;
        const cy = (light.yTiles - renderMinY) * cellSize;
        const radiusPx = Math.max(8, light.radiusTiles * cellSize);
        const cutoutStrength = Math.min(0.95, 0.55 + light.intensity * 0.4);

        const grad = ctx.createRadialGradient(cx, cy, radiusPx * 0.12, cx, cy, radiusPx);
        grad.addColorStop(0, `rgba(0, 0, 0, ${cutoutStrength.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(0, 0, 0, ${(cutoutStrength * 0.52).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Soft warm halo tint with clamped alpha so adjacent light sources never blow out white
      ctx.globalCompositeOperation = 'source-over';
      for (const light of lights) {
        const cx = (light.xTiles - renderMinX) * cellSize;
        const cy = (light.yTiles - renderMinY) * cellSize;
        const radiusPx = Math.max(8, light.radiusTiles * cellSize * 0.85);
        const rgb = parseHexToRgb(light.color);
        const warmAlpha = Math.min(MAX_ADDITIVE_WARM_ALPHA, 0.24 * light.intensity);

        const warmGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radiusPx);
        warmGrad.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${warmAlpha.toFixed(3)})`);
        warmGrad.addColorStop(0.5, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(warmAlpha * 0.35).toFixed(3)})`);
        warmGrad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);

        ctx.fillStyle = warmGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }, [renderSignature, skyState, widthPx, heightPx, cellSize, renderMinX, renderMinY, lights]);

  const showCssFlicker =
    !reducedMotion &&
    !skyState.isAlwaysDay &&
    skyState.lightFactor > 0.1 &&
    lights.some((l) => l.flicker);

  return (
    <div
      data-testid="map-lighting-overlay"
      data-sky-phase={skyState.phase}
      data-sky-mode={skyState.isAlwaysDay ? 'always_day' : 'clock'}
      data-render-signature={renderSignature}
      className="absolute inset-0 z-[14] pointer-events-none overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        data-testid="map-lighting-canvas"
        width={widthPx}
        height={heightPx}
        className="block w-full h-full pointer-events-none"
      />
      {showCssFlicker &&
        lights
          .filter((l) => l.flicker)
          .map((light) => {
            const left = (light.xTiles - renderMinX) * cellSize;
            const top = (light.yTiles - renderMinY) * cellSize;
            const size = Math.round(light.radiusTiles * cellSize * 0.95);
            return (
              <div
                key={`flicker-${light.buildingId}`}
                aria-hidden="true"
                className="fq-light-flicker absolute rounded-full pointer-events-none"
                style={{
                  left,
                  top,
                  width: size,
                  height: size,
                  background: `radial-gradient(circle, ${light.color}40 0%, ${light.color}00 70%)`,
                }}
              />
            );
          })}
    </div>
  );
};
