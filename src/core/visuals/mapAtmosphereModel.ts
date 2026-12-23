/**
 * Pure deterministic model for Map Atmosphere effects (P8.22):
 *   - Twinkling stars (dusk -> full night 22:00-04:00 -> dawn, zero in daylight)
 *   - Seeded firefly swarm (clustered near vegetation tiles, zero Math.random per frame)
 *   - Continuous color grading curve synced to SkyState (strictly capped <= MAX_SKY_DARKNESS)
 *   - Subtle dawn/dusk atmospheric haze & light edge vignette (full tier)
 *   - Clamped building lamp bloom descriptors (full tier)
 *   - Low-resolution integer buffer sizing helper
 *
 * Pure TypeScript: zero DOM, zero chrome.*, zero Date.now(), zero Math.random().
 */

import { MAX_SKY_DARKNESS, SkyState } from './dayNightCycle.ts';
import type { ResolvedBuildingLight } from './buildingLights.ts';
import { getSunState } from './sunModel.ts';

export const MAP_ATMOSPHERE_MAX_BUFFER_PIXELS = 400_000;
export const MAP_ATMOSPHERE_SIMPLE_FIREFLY_COUNT = 12;
export const MAP_ATMOSPHERE_FULL_FIREFLY_COUNT = 32;
export const MAP_ATMOSPHERE_MAX_STAR_COUNT = 180;
export const MAP_ATMOSPHERE_MIN_STAR_COUNT = 48;
export const MAP_ATMOSPHERE_MAX_BLOOM_ALPHA = 0.28;
export const MAP_ATMOSPHERE_MAX_TOTAL_BLOOM_BUDGET = 1.65;
export const MAP_ATMOSPHERE_MAX_GRADING_ALPHA = 0.14;

export interface TileCoord {
  readonly x: number;
  readonly y: number;
}

export interface BuildingOccupancyBox {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export interface MapStar {
  /** World-tile coordinates (fractional within map render box). */
  readonly worldX: number;
  readonly worldY: number;
  readonly sizePx: 1 | 2;
  readonly shape: 'dot' | 'cross';
  readonly phaseRad: number;
  readonly speedRadPerSec: number;
  readonly baseAlpha: number;
  readonly tintRgb: readonly [number, number, number];
}

export interface MapFirefly {
  /** Home world-tile coordinates (near trees/bushes when available). */
  readonly homeX: number;
  readonly homeY: number;
  readonly driftRadiusX: number;
  readonly driftRadiusY: number;
  readonly phaseX: number;
  readonly phaseY: number;
  readonly speedX: number;
  readonly speedY: number;
  readonly pulsePhase: number;
  readonly pulseSpeed: number;
  readonly sizePx: 1 | 2;
  readonly baseAlpha: number;
  readonly hueShift: number;
}

export interface MapColorGrade {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  /** Capped so lighting darkness + grading alpha never exceed MAX_SKY_DARKNESS. */
  readonly alpha: number;
}

export interface MapBloomHalo {
  readonly xTiles: number;
  readonly yTiles: number;
  readonly radiusTiles: number;
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly alpha: number;
}

export interface MapAtmosphereCurves {
  readonly starIntensity: number;
  readonly fireflyIntensity: number;
  readonly hazeAlpha: number;
  readonly hazeRgb: readonly [number, number, number];
  readonly vignetteAlpha: number;
  readonly colorGrade: MapColorGrade;
  readonly bloomFactor: number;
}

export interface BufferSize {
  readonly width: number;
  readonly height: number;
  readonly scale: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Deterministic unsigned 32-bit hash (Mulberry-style mixing). */
export function hashUint32(seed: number): number {
  let x = (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

function rand01FromState(state: { value: number }): number {
  state.value = (state.value + 0x6d2b79f5) >>> 0;
  let t = state.value;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function parseHexToRgbTuple(hex: string): readonly [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [255, 190, 108];
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return [
    Number.isFinite(r) ? r : 255,
    Number.isFinite(g) ? g : 190,
    Number.isFinite(b) ? b : 108,
  ];
}

/**
 * Computes a low-resolution integer-scaled canvas buffer size capped <= 400,000 px
 * so crisp pixel-art atmosphere layers render cheaply on large maps.
 */
export function computeAtmosphereBufferSize(
  widthPx: number,
  heightPx: number,
  preferredDivisor = 3
): BufferSize {
  const safeW = Math.max(1, Math.floor(Number.isFinite(widthPx) ? widthPx : 1));
  const safeH = Math.max(1, Math.floor(Number.isFinite(heightPx) ? heightPx : 1));
  const div = Math.max(1, Math.floor(preferredDivisor));
  let width = Math.max(1, Math.round(safeW / div));
  let height = Math.max(1, Math.round(safeH / div));
  const pixels = width * height;
  if (pixels > MAP_ATMOSPHERE_MAX_BUFFER_PIXELS) {
    const shrink = Math.sqrt(MAP_ATMOSPHERE_MAX_BUFFER_PIXELS / pixels);
    width = Math.max(1, Math.floor(width * shrink));
    height = Math.max(1, Math.floor(height * shrink));
  }
  return {
    width,
    height,
    scale: width / safeW,
  };
}

/**
 * Shortest circular distance in hours between `hour` and a target hour range [startHour, endHour]
 * where wrap-around across midnight is supported.
 */
function hoursSinceNightStart(gameMinutes: number): number {
  const hour = (((gameMinutes % 1440) + 1440) % 1440) / 60;
  // Night curve centered around midnight: 18:00 -> 0, 22:00..04:00 -> 1, 06:00 -> 0
  if (hour >= 18) {
    return smoothstep(18, 22, hour);
  }
  if (hour <= 4) {
    return 1;
  }
  if (hour < 6) {
    return 1 - smoothstep(4, 6, hour);
  }
  return 0;
}

/**
 * Continuous atmospheric curves derived purely from `SkyState` game time.
 * Zero hard snaps across phase boundaries; combined grading alpha respects MAX_SKY_DARKNESS.
 */
export function resolveMapAtmosphereCurves(skyState: SkyState): MapAtmosphereCurves {
  const minutes = ((skyState.gameMinutes % 1440) + 1440) % 1440;
  const hour = minutes / 60;
  const sun = getSunState(minutes);

  // Stars: fade in smoothly from ~18:00 to full by 22:00, stay full 22:00-04:00, fade out by ~06:00.
  // Strictly 0 during daylight (06:00 <= hour <= 18:00).
  const starCurve = hoursSinceNightStart(minutes);
  const starIntensity = hour >= 6 && hour <= 18 ? 0 : clamp01(starCurve);

  // Fireflies: appear at dusk (~18:15), peak 20:00-03:00, fade out by dawn (~05:30).
  // Strictly 0 in daylight.
  let fireflyIntensity = 0;
  if (hour >= 18.25) {
    fireflyIntensity = smoothstep(18.25, 20, hour);
  } else if (hour <= 3) {
    fireflyIntensity = 1;
  } else if (hour < 5.5) {
    fireflyIntensity = 1 - smoothstep(3, 5.5, hour);
  }
  fireflyIntensity = clamp01(fireflyIntensity);

  // Dawn & dusk haze bands
  const dawnPeak =
    smoothstep(4.5, 6.2, hour) * (1 - smoothstep(6.6, 8.8, hour));
  const duskPeak =
    smoothstep(16.2, 17.8, hour) * (1 - smoothstep(18.4, 20.6, hour));
  const hazeAlpha = clamp01(Math.max(dawnPeak * 0.11, duskPeak * 0.14));
  const hazeMix = duskPeak >= dawnPeak ? 1 : 0;
  const hazeRgb: readonly [number, number, number] =
    hazeMix === 1 ? [246, 162, 118] : [255, 214, 152];

  // Very gentle edge vignette (slightly stronger at night, subtle in day)
  const darknessNorm = clamp01(skyState.darkness / MAX_SKY_DARKNESS);
  const vignetteAlpha = 0.045 + darknessNorm * 0.13 + duskPeak * 0.035;

  // Continuous color grading tint: warm morning, clear noon, pink-orange dusk, cool blue night
  const morningWeight = smoothstep(5.2, 7.2, hour) * (1 - smoothstep(8.2, 11.0, hour));
  const duskWeight = smoothstep(15.8, 17.8, hour) * (1 - smoothstep(18.6, 20.8, hour));
  const nightWeight = clamp01(starIntensity * 0.85 + darknessNorm * 0.15);

  let gradeR = 255;
  let gradeG = 250;
  let gradeB = 240;
  let rawGradeAlpha = 0.015; // crisp near-neutral noon

  if (nightWeight > 0.001) {
    gradeR = Math.round(gradeR * (1 - nightWeight) + 96 * nightWeight);
    gradeG = Math.round(gradeG * (1 - nightWeight) + 128 * nightWeight);
    gradeB = Math.round(gradeB * (1 - nightWeight) + 216 * nightWeight);
    rawGradeAlpha = Math.max(rawGradeAlpha, nightWeight * 0.09);
  }
  if (morningWeight > 0.001) {
    gradeR = Math.round(gradeR * (1 - morningWeight) + 255 * morningWeight);
    gradeG = Math.round(gradeG * (1 - morningWeight) + 218 * morningWeight);
    gradeB = Math.round(gradeB * (1 - morningWeight) + 150 * morningWeight);
    rawGradeAlpha = Math.max(rawGradeAlpha, morningWeight * 0.065);
  }
  if (duskWeight > 0.001) {
    gradeR = Math.round(gradeR * (1 - duskWeight) + 248 * duskWeight);
    gradeG = Math.round(gradeG * (1 - duskWeight) + 148 * duskWeight);
    gradeB = Math.round(gradeB * (1 - duskWeight) + 124 * duskWeight);
    rawGradeAlpha = Math.max(rawGradeAlpha, duskWeight * 0.085);
  }

  // Strictly guarantee combined darkness (MapLightingOverlay + colorGrade) <= MAX_SKY_DARKNESS
  const lightingDarkness = Math.min(MAX_SKY_DARKNESS, Math.max(0, skyState.darkness));
  const remainingDarknessRoom = Math.max(0, MAX_SKY_DARKNESS - lightingDarkness);
  const cappedGradeAlpha = Math.min(
    MAP_ATMOSPHERE_MAX_GRADING_ALPHA,
    rawGradeAlpha,
    remainingDarknessRoom
  );

  // Lamp bloom tracks darkness & sun below high noon
  const lowSunFactor = 1 - smoothstep(4, 24, sun.elevationDeg);
  const bloomFactor = clamp01(Math.max(skyState.lightFactor, darknessNorm * 0.9) * lowSunFactor);

  return {
    starIntensity,
    fireflyIntensity,
    hazeAlpha,
    hazeRgb,
    vignetteAlpha,
    colorGrade: {
      r: gradeR,
      g: gradeG,
      b: gradeB,
      alpha: Math.max(0, cappedGradeAlpha),
    },
    bloomFactor,
  };
}

function isPointInsideAnyBox(x: number, y: number, boxes: readonly BuildingOccupancyBox[]): boolean {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (x >= b.minX - 0.15 && x <= b.maxX + 0.15 && y >= b.minY - 0.15 && y <= b.maxY + 0.15) {
      return true;
    }
  }
  return false;
}

/**
 * Generates a deterministic star field over `[minX..minX+width, minY..minY+height]`.
 * Automatically skips coordinates occupied by buildings so stars stay over terrain/forests.
 */
export function generateMapStars(params: {
  readonly minX: number;
  readonly minY: number;
  readonly width: number;
  readonly height: number;
  readonly daySeed: number;
  readonly buildingBoxes: readonly BuildingOccupancyBox[];
  readonly maxStars?: number;
}): readonly MapStar[] {
  const { minX, minY, width, height, daySeed, buildingBoxes } = params;
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const targetCount = Math.min(
    params.maxStars ?? MAP_ATMOSPHERE_MAX_STAR_COUNT,
    Math.max(MAP_ATMOSPHERE_MIN_STAR_COUNT, Math.round(safeW * safeH * 0.22))
  );

  const rng = { value: hashUint32(daySeed ^ (safeW * 73856093) ^ (safeH * 19349663)) };
  const stars: MapStar[] = [];
  const maxAttempts = targetCount * 4;
  let attempts = 0;

  while (stars.length < targetCount && attempts < maxAttempts) {
    attempts += 1;
    const worldX = minX + rand01FromState(rng) * safeW;
    const worldY = minY + rand01FromState(rng) * safeH;
    if (isPointInsideAnyBox(worldX, worldY, buildingBoxes)) {
      continue;
    }
    const shapeRoll = rand01FromState(rng);
    const tintRoll = rand01FromState(rng);
    const sizePx: 1 | 2 = shapeRoll > 0.86 ? 2 : 1;
    const shape: 'dot' | 'cross' = shapeRoll > 0.93 ? 'cross' : 'dot';
    const tintRgb: readonly [number, number, number] =
      tintRoll < 0.2
        ? [255, 240, 200]
        : tintRoll < 0.45
          ? [206, 226, 255]
          : [242, 246, 255];

    stars.push({
      worldX,
      worldY,
      sizePx,
      shape,
      phaseRad: rand01FromState(rng) * Math.PI * 2,
      speedRadPerSec: 0.7 + rand01FromState(rng) * 1.4,
      baseAlpha: 0.42 + rand01FromState(rng) * 0.52,
      tintRgb,
    });
  }

  return stars;
}

/**
 * Generates a pre-allocated seeded array of firefly particles.
 * Clusters particles near supplied tree/bush anchor tiles when available.
 */
export function generateMapFireflies(params: {
  readonly minX: number;
  readonly minY: number;
  readonly width: number;
  readonly height: number;
  readonly count: number;
  readonly seed: number;
  readonly anchorTiles: readonly TileCoord[];
}): readonly MapFirefly[] {
  const { minX, minY, width, height, count, seed, anchorTiles } = params;
  const safeCount = Math.max(0, Math.floor(count));
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const rng = { value: hashUint32(seed ^ 0x51f15e) };
  const fireflies: MapFirefly[] = [];

  for (let i = 0; i < safeCount; i++) {
    let homeX: number;
    let homeY: number;
    if (anchorTiles.length > 0 && rand01FromState(rng) < 0.82) {
      const idx = Math.floor(rand01FromState(rng) * anchorTiles.length) % anchorTiles.length;
      const anchor = anchorTiles[idx];
      homeX = anchor.x + 0.2 + rand01FromState(rng) * 0.6;
      homeY = anchor.y + 0.2 + rand01FromState(rng) * 0.6;
    } else {
      homeX = minX + rand01FromState(rng) * safeW;
      homeY = minY + rand01FromState(rng) * safeH;
    }

    fireflies.push({
      homeX,
      homeY,
      driftRadiusX: 0.35 + rand01FromState(rng) * 0.85,
      driftRadiusY: 0.25 + rand01FromState(rng) * 0.65,
      phaseX: rand01FromState(rng) * Math.PI * 2,
      phaseY: rand01FromState(rng) * Math.PI * 2,
      speedX: 0.22 + rand01FromState(rng) * 0.38,
      speedY: 0.18 + rand01FromState(rng) * 0.34,
      pulsePhase: rand01FromState(rng) * Math.PI * 2,
      pulseSpeed: 1.1 + rand01FromState(rng) * 1.6,
      sizePx: rand01FromState(rng) > 0.72 ? 2 : 1,
      baseAlpha: 0.55 + rand01FromState(rng) * 0.4,
      hueShift: rand01FromState(rng),
    });
  }

  return fireflies;
}

/**
 * Evaluates a firefly's world position and alpha at time `timeSec` (pure, zero allocation).
 */
export function evaluateFireflyAt(
  firefly: MapFirefly,
  timeSec: number,
  globalIntensity: number
): { readonly worldX: number; readonly worldY: number; readonly alpha: number } {
  const worldX =
    firefly.homeX + Math.sin(timeSec * firefly.speedX + firefly.phaseX) * firefly.driftRadiusX;
  const worldY =
    firefly.homeY + Math.cos(timeSec * firefly.speedY + firefly.phaseY) * firefly.driftRadiusY;
  const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(timeSec * firefly.pulseSpeed + firefly.pulsePhase));
  return {
    worldX,
    worldY,
    alpha: clamp01(firefly.baseAlpha * pulse * globalIntensity),
  };
}

/**
 * Computes clamped soft bloom halos around active building lights.
 * Limits total summed alpha across many lamps to avoid over-saturation/washout.
 */
export function computeBuildingBloomHalos(
  lights: readonly ResolvedBuildingLight[],
  bloomFactor: number
): readonly MapBloomHalo[] {
  if (lights.length === 0 || bloomFactor <= 0.01) return [];

  const rawSum = lights.reduce((acc, l) => acc + Math.max(0, l.intensity) * bloomFactor, 0);
  const budgetScale =
    rawSum > MAP_ATMOSPHERE_MAX_TOTAL_BLOOM_BUDGET
      ? MAP_ATMOSPHERE_MAX_TOTAL_BLOOM_BUDGET / rawSum
      : 1;

  const halos: MapBloomHalo[] = [];
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    const [r, g, b] = parseHexToRgbTuple(l.color);
    const alpha = Math.min(
      MAP_ATMOSPHERE_MAX_BLOOM_ALPHA,
      Math.max(0, l.intensity * bloomFactor * 0.24 * budgetScale)
    );
    if (alpha <= 0.005) continue;
    halos.push({
      xTiles: l.xTiles,
      yTiles: l.yTiles,
      radiusTiles: Math.max(1.2, l.radiusTiles * 1.15),
      r,
      g,
      b,
      alpha,
    });
  }
  return halos;
}
