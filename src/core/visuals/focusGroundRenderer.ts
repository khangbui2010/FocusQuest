/**
 * Pure deterministic Stardew-style pixel-art ground generator for FocusSceneArea (P8.21b).
 *
 * Replaces smooth SVG bezier hills with crisp integer-scaled stepped/dithered pixel art:
 *  - Distant hills (lighter, atmospheric, stepped ridge + 1px highlight crest)
 *  - Near hills (deeper meadow green, stepped/Bayer-dithered seam)
 *  - Textured meadow grass (deterministic mottling, tufts, wildflowers, tiny pebbles)
 *  - Warm camp earth clearing (mottled sandy/terracotta dirt with encroaching grass tufts)
 *  - Seamless natural bottom edge (NO dark grey-olive bar)
 *
 * Time-of-day lighting is resolved separately via CSS tint/edge-glow overlays
 * (`resolveGroundLightingOverlay`) so the static bitmap is cached once per (Era, variant, seed)
 * and never redrawn every second.
 *
 * Zero DOM, zero Date.now(), zero Math.random().
 */

import { MAX_SKY_DARKNESS, SkyState } from './dayNightCycle.ts';
import { DEFAULT_SUN_SCHEDULE, getFractionalGameMinutesFromSkyState, getSunState } from './sunModel.ts';

export type FocusGroundVariant = 'camp' | 'work';
export type FocusGroundMood = 'working' | 'paused' | 'resting';

export interface GroundRgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export interface FocusGroundPalette {
  readonly era: string;
  readonly hillBack: string;
  readonly hillBackShade: string;
  readonly hillBackHighlight: string;
  readonly hillFront: string;
  readonly hillFrontLight: string;
  readonly hillFrontShade: string;
  readonly grassTuft: string;
  readonly dirtEdge: string;
  readonly dirtMid: string;
  readonly dirtCenter: string;
  readonly pebble: string;
  readonly flowers: readonly string[];
}

export const FOCUS_GROUND_GRID = Object.freeze({
  camp: Object.freeze({ width: 120, height: 74 }),
  work: Object.freeze({ width: 90, height: 55 }),
});

const STONE_AGE_GROUND_PALETTE: FocusGroundPalette = Object.freeze({
  era: 'STONE_AGE',
  hillBack: '#72c98c',
  hillBackShade: '#5db37a',
  hillBackHighlight: '#9ce6b0',
  hillFront: '#3fa86b',
  hillFrontLight: '#56c27e',
  hillFrontShade: '#2e8855',
  grassTuft: '#27744a',
  dirtEdge: '#9e6243',
  dirtMid: '#c48358',
  dirtCenter: '#dfa875',
  pebble: '#9ca3af',
  flowers: Object.freeze(['#fef08a', '#fed7aa', '#fbcfe8', '#ffffff']),
});

/**
 * Era-indexed ground palettes extending FocusSceneArea's hillBack/hillFront colors.
 * Falls back cleanly to STONE_AGE palette for eras not explicitly customized.
 */
export const ERA_GROUND_PALETTES: Readonly<Record<string, FocusGroundPalette>> = Object.freeze({
  STONE_AGE: STONE_AGE_GROUND_PALETTE,
  BRONZE_AGE: Object.freeze({
    ...STONE_AGE_GROUND_PALETTE,
    era: 'BRONZE_AGE',
    hillBack: '#84cc88',
    hillBackHighlight: '#a8e3a8',
    hillFront: '#4ea860',
    hillFrontLight: '#68bf74',
    hillFrontShade: '#398648',
    dirtEdge: '#9a643d',
    dirtMid: '#c68a52',
    dirtCenter: '#e2b073',
  }),
  IRON_AGE: Object.freeze({
    ...STONE_AGE_GROUND_PALETTE,
    era: 'IRON_AGE',
    hillBack: '#78b891',
    hillBackHighlight: '#9bd2b0',
    hillFront: '#429468',
    hillFrontLight: '#58ad7d',
    hillFrontShade: '#317552',
    dirtEdge: '#8a624a',
    dirtMid: '#b08060',
    dirtCenter: '#cfa17c',
  }),
  CLASSICAL: Object.freeze({
    ...STONE_AGE_GROUND_PALETTE,
    era: 'CLASSICAL',
    hillBack: '#8ec996',
    hillBackHighlight: '#b0e2b5',
    hillFront: '#53ab6f',
    hillFrontLight: '#6ec486',
    hillFrontShade: '#3d8956',
    dirtEdge: '#aa7f58',
    dirtMid: '#cca073',
    dirtCenter: '#e6c398',
  }),
});

export function getFocusGroundPalette(
  era?: string,
  overrides?: { readonly hillBack?: string; readonly hillFront?: string }
): FocusGroundPalette {
  const base = (era && ERA_GROUND_PALETTES[era]) || STONE_AGE_GROUND_PALETTE;
  if (!overrides?.hillBack && !overrides?.hillFront) {
    return base;
  }
  return {
    ...base,
    hillBack: overrides.hillBack ?? base.hillBack,
    hillFront: overrides.hillFront ?? base.hillFront,
  };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return clamp(v, 0, 1);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function parseHex(hex: string, fallback: GroundRgb = { r: 63, g: 168, b: 107 }): GroundRgb {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return {
      r: parseInt(cleaned.slice(0, 2), 16),
      g: parseInt(cleaned.slice(2, 4), 16),
      b: parseInt(cleaned.slice(4, 6), 16),
    };
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return {
      r: parseInt(cleaned[0] + cleaned[0], 16),
      g: parseInt(cleaned[1] + cleaned[1], 16),
      b: parseInt(cleaned[2] + cleaned[2], 16),
    };
  }
  return fallback;
}

/** Deterministic 32-bit FNV-1a string hash. */
function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Deterministic seeded PRNG (mulberry32). */
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic integer 2D hash in [0, 1). */
function hash2i(x: number, y: number, seed: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Classic 4x4 Bayer matrix normalized in [0, 1). */
const BAYER_4X4: readonly number[] = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

function bayerAt(x: number, y: number): number {
  return BAYER_4X4[((y & 3) << 2) | (x & 3)] / 16;
}

export interface GroundBitmapOptions {
  readonly era?: string;
  readonly variant: FocusGroundVariant;
  readonly subIndex?: number;
  readonly hillBack?: string;
  readonly hillFront?: string;
}

export interface GroundBitmapResult {
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly cacheKey: string;
  /** Tightly packed RGBA byte array (width * height * 4). */
  readonly pixels: Uint8ClampedArray;
}

function setPixel(pixels: Uint8ClampedArray, width: number, x: number, y: number, c: GroundRgb, a = 255): void {
  const idx = (y * width + x) * 4;
  pixels[idx] = c.r;
  pixels[idx + 1] = c.g;
  pixels[idx + 2] = c.b;
  pixels[idx + 3] = a;
}

export function buildGroundCacheKey(options: GroundBitmapOptions): string {
  const palette = getFocusGroundPalette(options.era, {
    hillBack: options.hillBack,
    hillFront: options.hillFront,
  });
  const sub = Math.floor(Number.isFinite(options.subIndex) ? (options.subIndex as number) : 0);
  const grid = FOCUS_GROUND_GRID[options.variant];
  return `${palette.era}|${options.variant}|${sub}|${grid.width}x${grid.height}|${palette.hillBack}|${palette.hillFront}`;
}

/**
 * Computes a deterministic RGBA bitmap for the pixel-art hills, grass meadow,
 * and warm camp earth clearing. Upper sky area remains fully transparent (a = 0).
 */
export function renderFocusGroundPixels(options: GroundBitmapOptions): GroundBitmapResult {
  const palette = getFocusGroundPalette(options.era, {
    hillBack: options.hillBack,
    hillFront: options.hillFront,
  });
  const sub = Math.floor(Number.isFinite(options.subIndex) ? (options.subIndex as number) : 0);
  const grid = FOCUS_GROUND_GRID[options.variant];
  const width = grid.width;
  const height = grid.height;
  const cacheKey = buildGroundCacheKey(options);
  const seed = hashString(`fq-ground-p821b|${cacheKey}`);
  const rng = createSeededRng(seed);

  const pixels = new Uint8ClampedArray(width * height * 4);

  const cBack = parseHex(palette.hillBack);
  const cBackShade = parseHex(palette.hillBackShade);
  const cBackHi = parseHex(palette.hillBackHighlight);
  const cFront = parseHex(palette.hillFront);
  const cFrontLight = parseHex(palette.hillFrontLight);
  const cFrontShade = parseHex(palette.hillFrontShade);
  const cTuft = parseHex(palette.grassTuft);
  const cDirtEdge = parseHex(palette.dirtEdge);
  const cDirtMid = parseHex(palette.dirtMid);
  const cDirtCenter = parseHex(palette.dirtCenter);
  const cPebble = parseHex(palette.pebble);
  const cFlowers = palette.flowers.map((hex) => parseHex(hex));

  // Stepped integer ridge profiles (no smooth curves)
  const backPhase = (sub * 1.37 + rng() * 0.8) % (Math.PI * 2);
  const frontPhase = (sub * 2.11 + rng() * 0.9) % (Math.PI * 2);
  const isWork = options.variant === 'work';

  const backTopY: number[] = new Array(width);
  const frontTopY: number[] = new Array(width);
  for (let x = 0; x < width; x++) {
    const t = x / width;
    // Quantize horizontal steps into 2px-wide plateau feel for Stardew pixel art
    const tx = Math.floor(x / 2) / (width / 2);
    const backWave =
      Math.sin(tx * Math.PI * 2.1 + backPhase) * 0.048 +
      Math.sin(tx * Math.PI * 4.3 + backPhase * 0.7) * 0.018;
    const backBase = isWork ? 0.57 : 0.58;
    backTopY[x] = clamp(Math.round((backBase + backWave) * height), Math.floor(height * 0.45), Math.floor(height * 0.72));

    const frontWave =
      Math.sin(t * Math.PI * 1.7 + frontPhase + 1.1) * 0.032 +
      Math.cos(tx * Math.PI * 3.8 + frontPhase * 0.6) * 0.014;
    const frontBase = isWork ? 0.67 : 0.68;
    frontTopY[x] = clamp(Math.round((frontBase + frontWave) * height), Math.floor(height * 0.56), Math.floor(height * 0.80));
  }

  // Camp earth clearing geometry (centered warm mottled patch)
  const clearingCx = width * (isWork ? 0.5 : 0.5);
  const clearingCy = height * (isWork ? 0.92 : 0.91);
  const clearingRx = width * (isWork ? 0.34 : 0.29);
  const clearingRy = height * (isWork ? 0.095 : 0.09);

  for (let y = 0; y < height; y++) {
    const vNorm = y / (height - 1);
    for (let x = 0; x < width; x++) {
      const bTop = backTopY[x];
      const fTop = frontTopY[x];
      if (y < bTop && y < fTop) {
        continue; // Transparent sky area above hills
      }

      const n = hash2i(x, y, seed);
      const bayer = bayerAt(x, y);

      if (y < fTop) {
        // Distant hill band with stepped highlight crest and gentle dithered shading
        const depth = y - bTop;
        let col = cBack;
        if (depth === 0) {
          col = cBackHi;
        } else if (depth === 1 && n > 0.45) {
          col = cBackHi;
        } else if (depth > 5 && (depth - 5) / 10 + (n - 0.5) * 0.3 > bayer) {
          col = cBackShade;
        } else if (n < 0.14) {
          col = cBackShade;
        }
        setPixel(pixels, width, x, y, col);
        continue;
      }

      // Near hill & meadow grass plane (continuous down to very bottom row)
      const fDepth = y - fTop;
      const cluster = hash2i(x >> 1, y >> 1, seed + 17);
      let grassCol = cFront;
      if (fDepth === 0) {
        grassCol = cFrontLight;
      } else if (fDepth === 1 && n > 0.35) {
        grassCol = cFrontLight;
      } else if (fDepth <= 3 && n < 0.28) {
        grassCol = cFrontLight;
      } else if (vNorm > 0.86 && cluster < 0.42 && n < 0.6) {
        // Subtle natural lush depth near bottom edge (NO dark grey-olive bar)
        grassCol = cFrontShade;
      } else if (cluster > 0.72 && n > 0.35) {
        grassCol = cFrontLight;
      } else if (cluster < 0.16 && n < 0.55) {
        grassCol = cFrontShade;
      }

      // Camp earth clearing (stepped/mottled dirt with encroaching grass edges)
      const dx = (x - clearingCx) / clearingRx;
      const dy = (y - clearingCy) / clearingRy;
      const edgeJitter = (hash2i(x >> 1, y, seed + 91) - 0.5) * 0.28 + (n - 0.5) * 0.18;
      const dist = Math.sqrt(dx * dx + dy * dy) + edgeJitter;

      if (dist < 1.0 && y >= Math.floor(height * 0.79)) {
        if (dist < 0.46) {
          const dirtCol = n < 0.18 ? cDirtMid : cDirtCenter;
          setPixel(pixels, width, x, y, dirtCol);
        } else if (dist < 0.80) {
          const dirtCol = n < 0.16 ? cDirtEdge : n > 0.82 ? cDirtCenter : cDirtMid;
          setPixel(pixels, width, x, y, dirtCol);
        } else {
          // Organic encroaching grass seam along dirt perimeter
          const isDirt = bayer < 0.58 || (n > 0.48 && dist < 0.91);
          setPixel(pixels, width, x, y, isDirt ? cDirtEdge : cFrontShade);
        }
        continue;
      }

      // Subtle grass pixel dithering at bottom of dirt clearing to keep seam rich
      if (vNorm > 0.94 && dist < 1.18 && n > 0.78) {
        setPixel(pixels, width, x, y, cDirtEdge);
        continue;
      }

      setPixel(pixels, width, x, y, grassCol);
    }
  }

  // Deterministic grass tufts (1-3px pixel clusters) in meadow outside clearing center
  const tuftCount = isWork ? 14 : 26;
  for (let i = 0; i < tuftCount; i++) {
    const tx = 2 + Math.floor(rng() * (width - 4));
    const minY = frontTopY[tx] + 2;
    const maxY = height - 2;
    if (minY >= maxY) continue;
    const ty = minY + Math.floor(rng() * (maxY - minY));
    const dx = (tx - clearingCx) / clearingRx;
    const dy = (ty - clearingCy) / clearingRy;
    if (Math.sqrt(dx * dx + dy * dy) < 0.78) continue;

    setPixel(pixels, width, tx, ty, cTuft);
    if (ty - 1 >= frontTopY[tx]) {
      setPixel(pixels, width, tx, ty - 1, rng() > 0.45 ? cFrontLight : cTuft);
    }
    if (tx + 1 < width && rng() > 0.4) {
      setPixel(pixels, width, tx + 1, ty, cTuft);
    }
  }

  // Tiny wildflowers & occasional pebbles (deterministic)
  const decorCount = isWork ? 5 : 10;
  for (let i = 0; i < decorCount; i++) {
    const px = 3 + Math.floor(rng() * (width - 6));
    const minY = frontTopY[px] + 3;
    const maxY = height - 2;
    if (minY >= maxY) continue;
    const py = minY + Math.floor(rng() * (maxY - minY));
    const dx = (px - clearingCx) / clearingRx;
    const dy = (py - clearingCy) / clearingRy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 0.85) {
      // Small pebble on clearing edge
      if (dist > 0.35 && rng() > 0.45) {
        setPixel(pixels, width, px, py, cPebble);
      }
      continue;
    }
    const flower = cFlowers[Math.floor(rng() * cFlowers.length)];
    setPixel(pixels, width, px, py, flower);
  }

  return { width, height, seed, cacheKey, pixels };
}

/**
 * Computes a deterministic 32-bit FNV-1a hex hash of the rendered ground RGBA pixels.
 */
export function hashGroundBitmap(pixels: Uint8ClampedArray): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < pixels.length; i++) {
    h ^= pixels[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export interface GroundRgba {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

export interface GroundSunEdgeGlowSpec {
  readonly centerXPct: number;
  readonly centerYPct: number;
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly alpha: number;
}

export interface GroundLightingOverlay {
  /** Primary CSS color tint layered strictly over opaque ground pixels. */
  readonly tintBackground: string;
  /** Structured RGBA equivalent of `tintBackground` for alpha-masked pixel compositing. */
  readonly tintRgba: GroundRgba;
  /** Subtle sun-side warm edge glow at dawn/dusk (empty when sun is high or down). */
  readonly sunEdgeGradient: string;
  /** Structured radial glow equivalent of `sunEdgeGradient` for alpha-masked compositing. */
  readonly sunEdgeGlow: GroundSunEdgeGlowSpec | null;
  /** Lightweight CSS filter preserving paused/resting cues without redrawing bitmap. */
  readonly cssFilter: string;
  /** Opacity multiplier on the whole ground canvas. */
  readonly groundOpacity: number;
  /** Normalized night/twilight darkness factor in [0, 1]. */
  readonly darknessNorm: number;
  /** Warm twilight strength in [0, 1]. */
  readonly twilightWarmth: number;
}

/**
 * Computes a continuous time-of-day tint & mood overlay for the cached pixel-art ground.
 * Strictly smooth across 05:00 / 07:00 / 12:00 / 17:00 / 19:00 / 22:00 with zero phase snaps.
 */
export function resolveGroundLightingOverlay(
  skyState: SkyState,
  sceneMood: FocusGroundMood = 'working'
): GroundLightingOverlay {
  const rawDarkness = clamp01(skyState.darkness);
  const darknessNorm = clamp01(rawDarkness / Math.max(0.01, MAX_SKY_DARKNESS));
  const gameMinutes = getFractionalGameMinutesFromSkyState(skyState);
  const sun = getSunState(gameMinutes, DEFAULT_SUN_SCHEDULE);

  // Warmth ramps smoothly up from 0 at the horizon (zero snap at 05:00 / 19:00)
  // and fades out as the sun climbs through golden hour.
  const twilightWarmth = sun.daylight
    ? smoothstep(0, 6, sun.elevationDeg) * (1 - smoothstep(8, 36, sun.elevationDeg))
    : 0;

  // Base tint color smoothly blends daylight transparent -> warm amber twilight -> cool indigo night
  const nightR = 16;
  const nightG = 28;
  const nightB = 62;
  const warmR = 248;
  const warmG = 148;
  const warmB = 82;

  const warmAlpha = twilightWarmth * 0.20;
  const nightAlpha = darknessNorm * 0.42;
  const totalAlpha = clamp(warmAlpha + nightAlpha, 0, 0.52);

  let r = nightR;
  let g = nightG;
  let b = nightB;
  if (totalAlpha > 0.001) {
    const wMix = warmAlpha / totalAlpha;
    r = Math.round(nightR + (warmR - nightR) * wMix);
    g = Math.round(nightG + (warmG - nightG) * wMix);
    b = Math.round(nightB + (warmB - nightB) * wMix);
  }

  let tintRgba: GroundRgba = { r, g, b, a: totalAlpha };
  let tintBackground = `rgba(${r}, ${g}, ${b}, ${totalAlpha.toFixed(3)})`;
  let cssFilter = `brightness(${(1 - darknessNorm * 0.28).toFixed(3)}) saturate(${(1 - darknessNorm * 0.14).toFixed(3)})`;
  let groundOpacity = 1;

  if (sceneMood === 'paused') {
    // Preserve clear cool-grey desaturated Paused mood cue
    const pausedAlpha = 0.22 + nightAlpha * 0.45;
    cssFilter = `saturate(0.45) brightness(${(0.95 - darknessNorm * 0.2).toFixed(3)})`;
    groundOpacity = 0.86;
    tintRgba = { r: 100, g: 116, b: 139, a: pausedAlpha };
    tintBackground = `rgba(100, 116, 139, ${pausedAlpha.toFixed(3)})`;
  } else if (sceneMood === 'resting') {
    // Preserve warm peach break mood cue
    const restR = Math.round(r * 0.55 + 253 * 0.45);
    const restG = Math.round(g * 0.55 + 186 * 0.45);
    const restB = Math.round(b * 0.55 + 116 * 0.45);
    const restAlpha = clamp(0.14 + warmAlpha * 0.5 + nightAlpha * 0.55, 0, 0.48);
    cssFilter = `saturate(0.92) brightness(${(1.02 - darknessNorm * 0.22).toFixed(3)})`;
    tintRgba = { r: restR, g: restG, b: restB, a: restAlpha };
    tintBackground = `rgba(${restR}, ${restG}, ${restB}, ${restAlpha.toFixed(3)})`;
  }

  // Sun-side directional warm rim glow at dawn (east/right) or dusk (west/left)
  let sunEdgeGradient = 'none';
  let sunEdgeGlow: GroundSunEdgeGlowSpec | null = null;
  if (twilightWarmth > 0.04 && sceneMood !== 'paused') {
    const sunOnRight = sun.dayProgress < 0.5;
    const edgePct = sunOnRight ? 92 : 8;
    const glowAlpha = twilightWarmth * 0.22;
    sunEdgeGlow = {
      centerXPct: edgePct,
      centerYPct: 62,
      r: 255,
      g: 186,
      b: 108,
      alpha: glowAlpha,
    };
    sunEdgeGradient = `radial-gradient(ellipse at ${edgePct}% 62%, rgba(255, 186, 108, ${glowAlpha.toFixed(3)}) 0%, rgba(255, 186, 108, 0) 68%)`;
  }

  return {
    tintBackground,
    tintRgba,
    sunEdgeGradient,
    sunEdgeGlow,
    cssFilter,
    groundOpacity,
    darknessNorm,
    twilightWarmth,
  };
}

/**
 * Pure alpha-masked compositor (P8.23): applies time-of-day tint and directional
 * sun-edge glow strictly to non-transparent ground pixels (`alpha > 0`).
 * Every transparent sky pixel (`alpha === 0`) remains strictly untouched (`0,0,0,0`),
 * eliminating sky bleed at dawn (05:30), dusk (17:30), evening (20:00), and night (23:30).
 */
export function compositeGroundLightingPixels(
  bitmap: GroundBitmapResult,
  lighting: GroundLightingOverlay
): Uint8ClampedArray {
  const { width, height, pixels } = bitmap;
  const out = new Uint8ClampedArray(pixels.length);
  const { r: tr, g: tg, b: tb, a: taRaw } = lighting.tintRgba;
  const ta = clamp01(taRaw);
  const invTa = 1 - ta;
  const glow = lighting.sunEdgeGlow;
  const glowCx = glow ? (glow.centerXPct / 100) * width : 0;
  const glowCy = glow ? (glow.centerYPct / 100) * height : 0;
  const glowRx = Math.max(1, width * 0.68);
  const glowRy = Math.max(1, height * 0.68);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const alpha = pixels[idx + 3];
      if (alpha === 0) {
        // Strictly preserve transparent sky pixels (zero bleed!)
        out[idx] = 0;
        out[idx + 1] = 0;
        out[idx + 2] = 0;
        out[idx + 3] = 0;
        continue;
      }

      let r = pixels[idx] * invTa + tr * ta;
      let g = pixels[idx + 1] * invTa + tg * ta;
      let b = pixels[idx + 2] * invTa + tb * ta;

      if (glow && glow.alpha > 0.001) {
        const dx = (x + 0.5 - glowCx) / glowRx;
        const dy = (y + 0.5 - glowCy) / glowRy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 1) {
          const ga = clamp01(glow.alpha * (1 - dist));
          const invGa = 1 - ga;
          r = r * invGa + glow.r * ga;
          g = g * invGa + glow.g * ga;
          b = b * invGa + glow.b * ga;
        }
      }

      out[idx] = Math.max(0, Math.min(255, Math.round(r)));
      out[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      out[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      out[idx + 3] = alpha;
    }
  }

  return out;
}
