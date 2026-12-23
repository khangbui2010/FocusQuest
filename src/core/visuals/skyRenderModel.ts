/**
 * Pure continuous dynamic sky render model for Focus Quest (P8.21).
 *
 * Single source of truth: derives sun/moon positions strictly from `sunModel.ts`
 * (`getSunState`, backed by `SKY_PHASE_SCHEDULE` / `fq_sky_clock`) and sky palette
 * colors strictly from `SkyState` (`dayNightCycle.ts`).
 *
 * Zero DOM, zero WebGL, zero chrome.* calls, zero Date.now().
 * Coordinate convention (normalized UV, origin top-left for UI consistency; WebGL flips y):
 *   x: 0 = left (west), 1 = right (east)
 *   y: 0 = top (zenith), 1 = bottom (below ground)
 */

import {
  GAME_MINUTES_PER_DAY,
  MAX_SKY_DARKNESS,
  SkyState,
} from './dayNightCycle.ts';
import {
  DEFAULT_SUN_SCHEDULE,
  SunSchedule,
  getFractionalGameMinutesFromSkyState,
  getSunState,
} from './sunModel.ts';

export type SkySceneMood = 'working' | 'paused' | 'resting';

export type SkyRgb = readonly [number, number, number];

export interface CelestialBodyState {
  /** Normalized screen x in [0, 1] (east = right ~0.92, west = left ~0.08). */
  readonly x: number;
  /** Normalized screen y in [0, 1] (0 = top edge, horizon ~0.64). */
  readonly y: number;
  /** Elevation angle in degrees [0, E_MAX_DEG]. */
  readonly elevationDeg: number;
  /** Smooth horizon/visibility alpha in [0, 1]. Strictly 0 when below horizon. */
  readonly opacity: number;
  /** True only when body is above horizon and visibly rendered. */
  readonly visible: boolean;
  /** Warmth factor in [0, 1] (1 near horizon sunrise/sunset, 0 high noon). */
  readonly horizonWarmth: number;
}

export interface SkyRenderUniforms {
  /** Top gradient color RGB (0..1) from existing SKY_PHASE_SCHEDULE. */
  readonly topColor: SkyRgb;
  /** Bottom gradient color RGB (0..1) from existing SKY_PHASE_SCHEDULE. */
  readonly bottomColor: SkyRgb;
  /** Phase tint color RGB (0..1) from SkyState. */
  readonly tintColor: SkyRgb;
  /** Darkness normalized [0, 1] relative to MAX_SKY_DARKNESS. */
  readonly darknessNorm: number;
  /** Raw darkness from SkyState [0, MAX_SKY_DARKNESS]. */
  readonly rawDarkness: number;
  /** Normalized y coordinate of the visual horizon (top=0, bottom=1). */
  readonly horizonY: number;
  /** Continuous fractional game minutes [0, 1440). */
  readonly gameMinutes: number;
  /** Continuous real-time animation clock in seconds (>= 0). */
  readonly timeSeconds: number;
  /** Sun position & horizon fade (rises right, peaks center, sets left). */
  readonly sun: CelestialBodyState;
  /** Moon position & horizon fade (12 game hours offset, rises right, sets left). */
  readonly moon: CelestialBodyState;
  /** Procedural star field intensity in [0, 1] (strictly 0 in full daylight). */
  readonly starIntensity: number;
  /** Deterministic cloud coverage/density for the current day in [0.32, 0.72]. */
  readonly cloudDensity: number;
  /** Slow drift offset in UV units (1 full cycle every ~180 real seconds). */
  readonly cloudDrift: number;
  /** Cloud albedo brightness multiplier in [0.22, 1.0]. */
  readonly cloudBrightness: number;
  /** Cloud tint RGB (0..1) blended from sky tint & twilight warmth. */
  readonly cloudColor: SkyRgb;
  /** Desaturation strength [0, 1] used to preserve Paused state readability. */
  readonly desaturate: number;
  /** Mood overlay tint RGB (0..1) for Paused/Resting distinction. */
  readonly moodTint: SkyRgb;
  /** Mood overlay blend strength [0, 1]. */
  readonly moodTintStrength: number;
  /** Color quantization levels per channel (pixel-art-friendly). */
  readonly quantizeLevels: number;
  /** Deterministic day seed integer used for cloud shape/density. */
  readonly daySeed: number;
}

export const SKY_RENDER_TUNING = Object.freeze({
  /** Horizon line in normalized top-down screen UV (matches hills ridge in FocusSceneArea). */
  HORIZON_Y: 0.64,
  /** Horizontal half-span of sun/moon arc (0.42 -> x in [0.08, 0.92]). */
  ARC_HALF_SPAN_X: 0.42,
  /** Vertical lift above horizon at solar/lunar peak (0.45 -> apex y = 0.19). */
  ARC_PEAK_LIFT_Y: 0.45,
  /** Moon offset in game minutes (strictly 12 game hours = 720m). */
  MOON_OFFSET_MINUTES: 720,
  /** Full cloud drift loop period in real seconds (3 minutes). */
  CLOUD_CYCLE_SECONDS: 180,
  /** Pixel-art color quantization levels per channel (8 levels + light Bayer dither). */
  QUANTIZE_LEVELS: 8,
  /** Max internal pixel count cap for low-res sky shader buffer. */
  MAX_INTERNAL_PIXELS: 400_000,
  /** Downscale divisor relative to CSS pixels to preserve crisp pixel-art aesthetic. */
  PIXEL_ART_DIVISOR: 3,
  /** Target max frame rate for animated sky layers. */
  MAX_FPS: 30,
  /** Minimum ms between rAF frames at 30 FPS. */
  FRAME_INTERVAL_MS: 1000 / 30,
});

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

function lerpRgb(a: SkyRgb, b: SkyRgb, t: number): SkyRgb {
  const k = clamp01(t);
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

/**
 * Parses a #RGB or #RRGGBB hex string into normalized [r, g, b] in [0, 1].
 * Never throws; returns fallback on invalid input.
 */
export function parseHexColorToRgb(
  hex: string | undefined,
  fallback: SkyRgb = [0.43, 0.76, 0.94]
): SkyRgb {
  if (typeof hex !== 'string') return fallback;
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return [
      parseInt(cleaned.slice(0, 2), 16) / 255,
      parseInt(cleaned.slice(2, 4), 16) / 255,
      parseInt(cleaned.slice(4, 6), 16) / 255,
    ];
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return [
      parseInt(cleaned[0] + cleaned[0], 16) / 255,
      parseInt(cleaned[1] + cleaned[1], 16) / 255,
      parseInt(cleaned[2] + cleaned[2], 16) / 255,
    ];
  }
  return fallback;
}

/**
 * Pure deterministic hash in [0, 1) from an integer day seed.
 */
export function hashDaySeed(daySeed: number): number {
  const n = Math.floor(Number.isFinite(daySeed) ? daySeed : 0);
  let h = (n ^ 0x45d9f3b) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 0x100000000;
}

/**
 * Computes deterministic cloud density in [0.32, 0.72] for a given game day index.
 */
export function computeCloudDensityForDay(daySeed: number): number {
  return lerp(0.32, 0.72, hashDaySeed(daySeed));
}

/**
 * Maps a sun/moon `SunState` onto normalized screen arc coordinates.
 * Strictly rises on the RIGHT (east, x ≈ 0.92) and sets on the LEFT (west, x ≈ 0.08).
 */
function mapBodyArc(
  gameMinutes: number,
  schedule: SunSchedule,
  extraAlphaMultiplier: number
): CelestialBodyState {
  const body = getSunState(gameMinutes, schedule);
  const f = clamp01(body.dayProgress);
  const angle = Math.PI * f;
  // Matches sunModel.ts: cos(0) = +1 (East/right), cos(pi) = -1 (West/left)
  const x = 0.5 + SKY_RENDER_TUNING.ARC_HALF_SPAN_X * Math.cos(angle);
  const elevNorm = Math.sin(angle);
  // Keep y strictly continuous at horizon crossing (opacity already fades smoothly to 0)
  const y = body.daylight
    ? SKY_RENDER_TUNING.HORIZON_Y - SKY_RENDER_TUNING.ARC_PEAK_LIFT_Y * elevNorm
    : SKY_RENDER_TUNING.HORIZON_Y;

  const horizonFade = body.daylight ? smoothstep(0, 8, body.elevationDeg) : 0;
  const opacity = clamp01(horizonFade * clamp01(extraAlphaMultiplier));
  const horizonWarmth = body.daylight ? 1 - smoothstep(0, 32, body.elevationDeg) : 1;

  return {
    x,
    y,
    elevationDeg: body.daylight ? body.elevationDeg : 0,
    opacity,
    visible: body.daylight && opacity > 0.004,
    horizonWarmth,
  };
}

/**
 * Computes star field intensity from sky darkness.
 * Strictly 0 during daylight so daytime skies remain crisp and uncluttered.
 */
export function computeStarIntensity(rawDarkness: number): number {
  const norm = clamp01(rawDarkness / Math.max(0.01, MAX_SKY_DARKNESS));
  return smoothstep(0.16, 0.78, norm);
}

/**
 * Computes low-resolution pixel-art internal buffer size capped by both
 * DPR (<= 2) and MAX_INTERNAL_PIXELS (~400k pixels).
 */
export function computeSkyBufferSize(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number = 1,
  options?: {
    readonly divisor?: number;
    readonly maxPixels?: number;
  }
): { readonly width: number; readonly height: number; readonly dpr: number } {
  const safeCssW = Math.max(16, Math.round(Number.isFinite(cssWidth) ? cssWidth : 360));
  const safeCssH = Math.max(16, Math.round(Number.isFinite(cssHeight) ? cssHeight : 180));
  const safeDpr = Math.max(1, Math.min(2, Number.isFinite(devicePixelRatio) ? devicePixelRatio : 1));
  const divisor = Math.max(1, options?.divisor ?? SKY_RENDER_TUNING.PIXEL_ART_DIVISOR);
  const maxPixels = Math.max(1024, options?.maxPixels ?? SKY_RENDER_TUNING.MAX_INTERNAL_PIXELS);

  let width = Math.max(48, Math.round((safeCssW * safeDpr) / divisor));
  let height = Math.max(24, Math.round((safeCssH * safeDpr) / divisor));

  const totalPixels = width * height;
  if (totalPixels > maxPixels) {
    const scale = Math.sqrt(maxPixels / totalPixels);
    width = Math.max(48, Math.floor(width * scale));
    height = Math.max(24, Math.floor(height * scale));
  }
  return { width, height, dpr: safeDpr };
}

/**
 * Builds the complete pure sky uniform packet for either WebGL2 or Canvas 2D fallback.
 */
export function resolveSkyRenderUniforms(
  skyState: SkyState,
  timeSeconds: number = 0,
  options?: {
    readonly sceneMood?: SkySceneMood;
    readonly daySeed?: number;
    readonly schedule?: SunSchedule;
  }
): SkyRenderUniforms {
  const schedule = options?.schedule ?? DEFAULT_SUN_SCHEDULE;
  const mood: SkySceneMood = options?.sceneMood ?? 'working';
  const daySeed = Number.isFinite(options?.daySeed) ? Math.floor(options!.daySeed as number) : 0;
  const safeTime = Number.isFinite(timeSeconds) && timeSeconds >= 0 ? timeSeconds : 0;

  const gameMinutes = getFractionalGameMinutesFromSkyState(skyState);
  const rawDarkness = clamp01(skyState.darkness);
  const darknessNorm = clamp01(rawDarkness / Math.max(0.01, MAX_SKY_DARKNESS));

  const topColor = parseHexColorToRgb(skyState.skyGradientTop, [0.43, 0.76, 0.94]);
  const bottomColor = parseHexColorToRgb(skyState.skyGradientBottom, [0.83, 0.94, 1.0]);
  const tintColor: SkyRgb = skyState.tintColor
    ? [
        clamp01(skyState.tintColor.r / 255),
        clamp01(skyState.tintColor.g / 255),
        clamp01(skyState.tintColor.b / 255),
      ]
    : [1, 1, 1];

  // Sun rises East (right) and sets West (left), matched strictly to map shadow sunModel
  const sun = mapBodyArc(gameMinutes, schedule, 1);

  // Moon travels opposite arc offset by strictly 12 game hours.
  // P8.21b: fade moon out smoothly as sun rises (and symmetrically before dusk finishes)
  // using sun elevation so a crisp bright moon never competes with the dawn sun.
  const moonMinutes =
    (gameMinutes + SKY_RENDER_TUNING.MOON_OFFSET_MINUTES) % GAME_MINUTES_PER_DAY;
  const sunElevationFade = 1 - smoothstep(0, 12, sun.elevationDeg);
  const moonTwilightFade = smoothstep(0.02, 0.26, rawDarkness) * sunElevationFade;
  const moon = mapBodyArc(moonMinutes, schedule, moonTwilightFade);

  const starIntensity = computeStarIntensity(rawDarkness);
  const cloudDensity = computeCloudDensityForDay(daySeed);
  const cloudDrift = (safeTime / SKY_RENDER_TUNING.CLOUD_CYCLE_SECONDS) % 1000;

  // Cloud brightness & tint smoothly follow sky darkness + dawn/dusk warmth
  const cloudBrightness = lerp(1.0, 0.28, darknessNorm);
  const baseCloudWhite: SkyRgb = [0.98, 0.99, 1.0];
  const warmCloudTint = lerpRgb(baseCloudWhite, tintColor, 0.45);
  const nightCloudColor: SkyRgb = [0.28, 0.34, 0.49];
  const cloudColor = lerpRgb(warmCloudTint, nightCloudColor, darknessNorm * 0.75);

  // Preserve clear Paused / Resting visual mood cues
  let desaturate = 0;
  let moodTint: SkyRgb = [1, 1, 1];
  let moodTintStrength = 0;
  if (mood === 'paused') {
    desaturate = 0.55;
    moodTint = [0.8, 0.84, 0.9]; // cool slate haze matching existing paused card palette
    moodTintStrength = 0.28;
  } else if (mood === 'resting') {
    desaturate = 0.08;
    moodTint = [0.99, 0.82, 0.74]; // soft warm peach break cue
    moodTintStrength = 0.22;
  }

  return {
    topColor,
    bottomColor,
    tintColor,
    darknessNorm,
    rawDarkness,
    horizonY: SKY_RENDER_TUNING.HORIZON_Y,
    gameMinutes,
    timeSeconds: safeTime,
    sun,
    moon,
    starIntensity,
    cloudDensity,
    cloudDrift,
    cloudBrightness,
    cloudColor,
    desaturate,
    moodTint,
    moodTintStrength,
    quantizeLevels: SKY_RENDER_TUNING.QUANTIZE_LEVELS,
    daySeed,
  };
}

/**
 * Computes a compact quantization key for reducedMotion / low-power refresh checks
 * so static frames only re-render when sky visuals change noticeably.
 */
export function getSkyUniformQuantizedKey(u: SkyRenderUniforms): string {
  const rgbKey = (c: SkyRgb) =>
    `${Math.round(c[0] * 100)},${Math.round(c[1] * 100)},${Math.round(c[2] * 100)}`;
  return [
    rgbKey(u.topColor),
    rgbKey(u.bottomColor),
    Math.round(u.sun.x * 200),
    Math.round(u.sun.y * 200),
    Math.round(u.sun.opacity * 50),
    Math.round(u.moon.x * 200),
    Math.round(u.moon.y * 200),
    Math.round(u.moon.opacity * 50),
    Math.round(u.starIntensity * 50),
    Math.round(u.cloudDensity * 50),
    Math.round(u.desaturate * 20),
    Math.round(u.moodTintStrength * 20),
    u.daySeed,
  ].join('|');
}

/* -------------------------------------------------------------------------- */
/* P8.23b — Work Grid Per-Cell Skies (pure deterministic helpers)             */
/* -------------------------------------------------------------------------- */

export interface SkyGridTopology {
  readonly cols: number;
  readonly rows: number;
}

/** Normalized cell rectangle inside container CSS box (origin top-left, [0..1]). */
export interface SkyCellRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly subIndex: number;
}

/** Resolved integer buffer-space viewport for a single cell. */
export interface SkyCellViewport {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly subIndex: number;
  readonly aspect: number;
}

/**
 * Deterministic horizontal celestial-body offsets per work sub-scene cell.
 * Magnitudes stay strictly inside [0.08, 0.15] so each cell shows a distinct
 * framing of the same East->West solar/lunar arc without leaving any cell empty.
 */
export const CELL_BODY_X_OFFSETS: readonly number[] = Object.freeze([
  -0.14,
  0.12,
  -0.08,
  0.15,
  -0.12,
  0.09,
]);

/** Matches `getWorkSceneGridClass` in `focusWorkSceneModel.ts`. */
export function computeWorkGridTopology(count: number): SkyGridTopology {
  if (count <= 1) return { cols: 1, rows: 1 };
  if (count === 2) return { cols: 2, rows: 1 };
  if (count === 3) return { cols: 3, rows: 1 };
  if (count <= 4) return { cols: 2, rows: 2 };
  return { cols: 3, rows: 2 };
}

/**
 * Returns a deterministic per-cell seed derived from `daySeed + subIndex`.
 * Single-cell scenes (`cellCount <= 1`) strictly preserve `daySeed` untouched.
 */
export function computeCellSkySeed(
  daySeed: number,
  subIndex: number,
  cellCount: number
): number {
  const safeDay = Number.isFinite(daySeed) ? Math.floor(daySeed) : 0;
  if (cellCount <= 1) return safeDay;
  const idx = Math.max(0, Math.floor(Number.isFinite(subIndex) ? subIndex : 0));
  return safeDay + (idx + 1) * 101 + idx * idx * 37;
}

function shiftBodyIntoSafeCellFrame(
  body: CelestialBodyState,
  offsetX: number,
  cellAspect: number
): CelestialBodyState {
  const safeAspect = Math.max(0.5, Number.isFinite(cellAspect) ? cellAspect : 1);
  // Ensure sun/moon disk radius (~0.072 in normalized height) fits comfortably inside narrow 3x1 cells
  const safeMarginX = Math.max(0.10, Math.min(0.20, 0.09 / safeAspect));
  const shifted = body.x + offsetX;
  const clampedX =
    shifted < safeMarginX ? safeMarginX : shifted > 1 - safeMarginX ? 1 - safeMarginX : shifted;
  return {
    ...body,
    x: clampedX,
  };
}

/**
 * Derives a per-cell `SkyRenderUniforms` packet sharing exact time-of-day colors,
 * brightness, and mood while giving each cell its own cloud/star seed, slight cloud
 * density variation, and safely framed horizontal sun/moon offset.
 *
 * Regression invariant: when `cellCount <= 1`, returns `base` unchanged (exact identity).
 */
export function resolveCellSkyUniforms(
  base: SkyRenderUniforms,
  subIndex: number,
  cellCount: number,
  cellAspect: number = 1
): SkyRenderUniforms {
  if (cellCount <= 1) {
    return base;
  }
  const idx = Math.max(0, Math.floor(Number.isFinite(subIndex) ? subIndex : 0));
  const cellSeed = computeCellSkySeed(base.daySeed, idx, cellCount);
  const densityJitter = (hashDaySeed(cellSeed + 17) - 0.5) * 0.16;
  const cloudDensity = Math.max(0.30, Math.min(0.74, base.cloudDensity + densityJitter));
  const offsetX = CELL_BODY_X_OFFSETS[idx % CELL_BODY_X_OFFSETS.length];

  return {
    ...base,
    daySeed: cellSeed,
    cloudDensity,
    sun: shiftBodyIntoSafeCellFrame(base.sun, offsetX, cellAspect),
    moon: shiftBodyIntoSafeCellFrame(base.moon, offsetX, cellAspect),
  };
}

/**
 * Computes integer pixel viewports for all work-grid cells inside the shared sky buffer.
 * - For `origin === 'bottom-left'` (WebGL2 `gl.viewport` / `gl.scissor`), flips Y cleanly.
 * - For `origin === 'top-left'` (Canvas 2D `clip`), keeps Y top-down.
 * - When `measuredRects` is absent or count mismatches (e.g. SSR/first mount), computes
 *   deterministic equal-grid rectangles honoring `gapCssPx` (default `2px`).
 */
export function computeSkyCellViewports(params: {
  readonly bufferWidth: number;
  readonly bufferHeight: number;
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly cellCount: number;
  readonly origin: 'bottom-left' | 'top-left';
  readonly measuredRects?: readonly SkyCellRect[] | null;
  readonly gapCssPx?: number;
}): readonly SkyCellViewport[] {
  const bufW = Math.max(1, Math.round(params.bufferWidth));
  const bufH = Math.max(1, Math.round(params.bufferHeight));
  const cssW = Math.max(1, params.cssWidth);
  const cssH = Math.max(1, params.cssHeight);
  const count = Math.max(1, Math.floor(params.cellCount));

  if (count <= 1) {
    return [
      {
        x: 0,
        y: 0,
        width: bufW,
        height: bufH,
        subIndex: 0,
        aspect: bufW / bufH,
      },
    ];
  }

  let rects: readonly SkyCellRect[];
  if (params.measuredRects && params.measuredRects.length === count) {
    rects = params.measuredRects;
  } else {
    const topo = computeWorkGridTopology(count);
    const gapX = (params.gapCssPx ?? 2) / cssW;
    const gapY = (params.gapCssPx ?? 2) / cssH;
    const cellW = Math.max(0.01, (1 - gapX * (topo.cols - 1)) / topo.cols);
    const cellH = Math.max(0.01, (1 - gapY * (topo.rows - 1)) / topo.rows);
    const generated: SkyCellRect[] = [];
    for (let i = 0; i < count; i++) {
      const col = i % topo.cols;
      const row = Math.floor(i / topo.cols);
      generated.push({
        x: col * (cellW + gapX),
        y: row * (cellH + gapY),
        width: cellW,
        height: cellH,
        subIndex: i,
      });
    }
    rects = generated;
  }

  const out: SkyCellViewport[] = [];
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    const x0 = Math.max(0, Math.min(bufW - 1, Math.round(r.x * bufW)));
    const x1 = Math.max(x0 + 1, Math.min(bufW, Math.round((r.x + r.width) * bufW)));
    const topY0 = Math.max(0, Math.min(bufH - 1, Math.round(r.y * bufH)));
    const topY1 = Math.max(topY0 + 1, Math.min(bufH, Math.round((r.y + r.height) * bufH)));
    const width = x1 - x0;
    const height = topY1 - topY0;
    const y = params.origin === 'bottom-left' ? bufH - topY1 : topY0;
    out.push({
      x: x0,
      y,
      width,
      height,
      subIndex: r.subIndex,
      aspect: width / Math.max(1, height),
    });
  }
  return out;
}
