/**
 * Pure building animation foundation (P8.23).
 *
 * Provides:
 *  1) `CYCLE_GROUPS` (flame & water) with CSS custom property bindings and subtle
 *     phase-shifted color cycling outside React (zero re-renders per tick).
 *  2) Explicit per-sprite coordinate masks (`SPRITE_CYCLE_MASKS`) so color
 *     collisions verified in Stage 0 (e.g. `#d9442a` on medieval jousting tents,
 *     `#1c6084`/`#2f9cbc`/`#86dce0` on glazed tiles/glass/banners) NEVER cycle
 *     non-flame/non-water pixels. Zero mutations to sprite matrices or hashes.
 *  3) `SpriteAnimationDef` frame-delta infrastructure (overlay pixel patches +
 *     erase rectangles, validator, loop/pingpong frame resolver, concurrency cap).
 *     Production `SPRITE_ANIMATIONS` starts empty until hand-authored deltas arrive.
 *  4) `SMOKE_ANCHORS` for verified chimney/hearth tops (CSS-only wisps, strictly
 *     capped at <= 3 particles per anchor and <= 20 total active particles).
 *
 * Pure TypeScript: zero DOM, zero React, zero chrome.* calls, zero Date.now().
 */

import type {
  IndexedV3PaletteRegistry,
  PixelSpriteMatrix,
  SpritePaletteMode,
} from '../../ui/components/civilization/spriteData.ts';
import {
  ERA_PALETTES_V3,
  getIndexedV3Palette,
  getSpritePalette,
  getSpritePixelToken,
  V3_SHADOW_TOKEN,
  V3_TRANSPARENT_TOKEN,
} from '../../ui/components/civilization/spriteData.ts';

export type BuildingAnimationLevel = 'off' | 'simple' | 'full';
export type CycleGroupId = 'flame' | 'water';
export type SpriteAnimationLoopMode = 'loop' | 'pingpong';

export const BUILDING_ANIM_TARGET_FPS = 8;
export const BUILDING_ANIM_TICK_INTERVAL_MS = Math.round(1000 / BUILDING_ANIM_TARGET_FPS); // 125 ms
export const MAX_CONCURRENT_FRAME_ANIMATIONS = 24;
export const MAX_SMOKE_PARTICLES_PER_ANCHOR = 3;
export const MAX_TOTAL_SMOKE_PARTICLES = 20;

export const MIN_SPRITE_ANIM_FPS = 2;
export const MAX_SPRITE_ANIM_FPS = 8;

export interface CycleMaskRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface SpriteCycleRegion {
  readonly group: CycleGroupId;
  /** Optional explicit palette chars to include inside `rects` (defaults to group's chars). */
  readonly chars?: readonly string[];
  /** Bounding boxes in sprite pixel coordinates (inclusive start, exclusive end). */
  readonly rects: readonly CycleMaskRect[];
  /** Optional phase offset to keep multiple regions visually asynchronous. */
  readonly phaseOffset?: number;
}

export interface CycleGroupDef {
  readonly id: CycleGroupId;
  /** Base palette characters belonging to this group inside masked regions. */
  readonly chars: readonly string[];
  /** Number of independent phase slots emitted as CSS custom properties (`--fq-<id>-0..N-1`). */
  readonly phaseCount: number;
  /** Ordered palette steps cycled through smoothly (length >= 3). */
  readonly steps: readonly string[];
  /** Step rate in steps per second. */
  readonly stepsPerSecond: number;
  /** CSS custom property prefix (e.g. `--fq-flame-`). */
  readonly cssVarPrefix: string;
}

/**
 * Verified Stage-0 cycling groups.
 *
 * - `flame`: cycles warm fire tones (#d9442a -> #ff8a2a -> #ffc84a -> #fff3b0)
 *   across 4 staggered phase variables so adjacent fire pixels flicker naturally.
 * - `water`: ripples cool water tones (#1c6084 -> #2f9cbc -> #86dce0 -> #76e4ff)
 *   across 3 row-staggered phase variables inside water channels/fountains/troughs.
 */
export const CYCLE_GROUPS: Readonly<Record<CycleGroupId, CycleGroupDef>> = Object.freeze({
  flame: Object.freeze({
    id: 'flame',
    chars: Object.freeze(['9', 'h', '0', '4']),
    phaseCount: 4,
    steps: Object.freeze(['#d9442a', '#ff8a2a', '#ffc84a', '#fff3b0']),
    stepsPerSecond: 6.5,
    cssVarPrefix: '--fq-flame-',
  }),
  water: Object.freeze({
    id: 'water',
    chars: Object.freeze(['&', '*', '=', 'B', 'C']),
    phaseCount: 3,
    steps: Object.freeze(['#1c6084', '#2f9cbc', '#86dce0', '#58c8e8']),
    stepsPerSecond: 4.5,
    cssVarPrefix: '--fq-water-',
  }),
});

export const CYCLE_GROUP_IDS: readonly CycleGroupId[] = Object.freeze(['flame', 'water']);

/**
 * Explicit per-sprite coordinate masks verified against all 65 Stardew V2 matrices
 * in Stage 0. Never modifies sprite matrices or hashes.
 *
 * Intentionally EXCLUDES non-fire/non-water color collisions:
 *  - `medieval_line_amphitheater_l8_15` (`9` red jousting tents, `&`/`*` blue banners)
 *  - `iron_line_dwelling_l11_15`, `iron_line_wisdom_l11_15`, `iron_line_survey_l6_10`,
 *    `iron_line_council_l2`, `iron_guildhouse`, `iron_line_monument_l11_15` (glazed blue tiles)
 *  - `medieval_line_dwelling_l23_30`, `medieval_line_wisdom_l23_30`,
 *    `medieval_line_guildhouse_l13_20`, `medieval_line_academy_l8_15`,
 *    `medieval_line_council_l4` windows (blue glass panes)
 *  - `renaissance_line_observatory_l1_9`, `renaissance_line_monument_l31_39`,
 *    `bronze_line_survey_l1_5`, `renaissance_line_academy_l16_24`,
 *    `renaissance_line_printing_press_l1_9` (gilded/glass/tile accents)
 */
export const SPRITE_CYCLE_MASKS: Readonly<Record<string, readonly SpriteCycleRegion[]>> =
  Object.freeze({
    // --- HEARTH LINE (fire/braziers/furnaces) ---
    stone_line_hearth_l1_5: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([{ x: 4, y: 1, w: 9, h: 9 }]),
      }),
    ]),
    bronze_line_hearth_l6_10: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([{ x: 6, y: 19, w: 4, h: 3 }]),
      }),
    ]),
    iron_line_hearth_l11_15: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([{ x: 6, y: 17, w: 4, h: 5 }]),
        phaseOffset: 1,
      }),
    ]),
    classical_line_hearth_l16_22: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([{ x: 5, y: 4, w: 6, h: 8 }]),
        phaseOffset: 2,
      }),
    ]),
    medieval_line_hearth_l23_30: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([{ x: 4, y: 1, w: 8, h: 7 }]),
        phaseOffset: 3,
      }),
    ]),
    renaissance_line_hearth_l31_39: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([{ x: 5, y: 6, w: 6, h: 5 }]),
        phaseOffset: 1,
      }),
    ]),

    // --- DWELLING CAMPFIRE (Stone Age rock shelter) ---
    stone_line_dwelling_l1_5: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([{ x: 18, y: 46, w: 13, h: 12 }]),
      }),
    ]),

    // --- WORKSHOPS (forges/kilns/furnaces + iron quench trough) ---
    bronze_line_workshop_l1_5: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([{ x: 31, y: 40, w: 6, h: 4 }]),
      }),
    ]),
    iron_line_workshop_l6_10: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([{ x: 34, y: 35, w: 5, h: 9 }]),
      }),
      Object.freeze({
        group: 'water',
        rects: Object.freeze([{ x: 6, y: 41, w: 9, h: 2 }]),
      }),
    ]),
    classical_line_workshop_l11_17: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([{ x: 34, y: 30, w: 5, h: 6 }]),
        phaseOffset: 2,
      }),
    ]),
    medieval_line_workshop_l18_25: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([{ x: 9, y: 29, w: 12, h: 6 }]),
        phaseOffset: 1,
      }),
    ]),
    renaissance_line_workshop_l26_34: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([{ x: 8, y: 36, w: 9, h: 8 }]),
        phaseOffset: 3,
      }),
    ]),

    // --- BEACONS & LIGHTHOUSES ---
    classical_line_survey_l11_17: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([{ x: 12, y: 4, w: 9, h: 7 }]),
      }),
    ]),
    medieval_line_survey_l18_25: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([{ x: 12, y: 3, w: 8, h: 10 }]),
        phaseOffset: 2,
      }),
    ]),

    // --- COUNCIL BRAZIERS (paired front torches) ---
    bronze_line_council_l1: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([
          { x: 19, y: 61, w: 2, h: 1 },
          { x: 44, y: 61, w: 2, h: 1 },
        ]),
      }),
    ]),
    classical_line_council_l3: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([
          { x: 16, y: 63, w: 2, h: 1 },
          { x: 47, y: 63, w: 2, h: 1 },
        ]),
      }),
    ]),
    medieval_line_council_l4: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([
          { x: 19, y: 54, w: 4, h: 5 },
          { x: 41, y: 54, w: 4, h: 5 },
        ]),
      }),
    ]),
    renaissance_line_council_l5: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([
          { x: 19, y: 56, w: 4, h: 6 },
          { x: 41, y: 56, w: 4, h: 6 },
        ]),
      }),
    ]),

    // --- KEEP TORCHES ---
    medieval_line_keep_l1_8: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([
          { x: 13, y: 48, w: 3, h: 4 },
          { x: 31, y: 48, w: 3, h: 4 },
        ]),
      }),
    ]),
    renaissance_line_keep_l9_17: Object.freeze([
      Object.freeze({
        group: 'flame',
        rects: Object.freeze([
          { x: 13, y: 49, w: 3, h: 4 },
          { x: 30, y: 49, w: 3, h: 4 },
        ]),
      }),
    ]),

    // --- AQUEDUCT / WATER MILL / GRAND FOUNTAIN (water channels, falls, pools, jets) ---
    iron_aqueduct: Object.freeze([
      Object.freeze({
        group: 'water',
        rects: Object.freeze([
          { x: 3, y: 12, w: 42, h: 3 },
          { x: 43, y: 16, w: 2, h: 9 },
        ]),
      }),
    ]),
    classical_line_aqueduct_l6_12: Object.freeze([
      Object.freeze({
        group: 'water',
        rects: Object.freeze([
          { x: 3, y: 10, w: 42, h: 3 },
          { x: 43, y: 13, w: 2, h: 10 },
        ]),
      }),
    ]),
    medieval_line_aqueduct_l13_20: Object.freeze([
      Object.freeze({
        group: 'water',
        rects: Object.freeze([
          { x: 26, y: 14, w: 18, h: 1 },
          { x: 31, y: 15, w: 3, h: 10 },
          { x: 25, y: 43, w: 19, h: 4 },
        ]),
      }),
    ]),
    renaissance_line_aqueduct_l21_29: Object.freeze([
      Object.freeze({
        group: 'water',
        rects: Object.freeze([
          { x: 2, y: 2, w: 44, h: 2 },
          { x: 19, y: 15, w: 10, h: 8 },
          { x: 4, y: 30, w: 40, h: 6 },
        ]),
      }),
    ]),
  });

export function getSpriteCycleRegions(spriteId: string): readonly SpriteCycleRegion[] | null {
  return SPRITE_CYCLE_MASKS[spriteId] ?? null;
}

export function hasSpritePaletteCycle(spriteId: string): boolean {
  const regions = SPRITE_CYCLE_MASKS[spriteId];
  return Boolean(regions && regions.length > 0);
}

/**
 * Resolves the CSS custom property variable name for a pixel `(x, y)` inside a sprite
 * if and only if that pixel falls inside an explicit `SPRITE_CYCLE_MASKS` region and
 * matches one of the region's allowed characters. Returns `null` for all unmasked pixels.
 */
export function resolvePixelCycleCssVar(
  spriteId: string,
  x: number,
  y: number,
  ch: string
): string | null {
  const regions = SPRITE_CYCLE_MASKS[spriteId];
  if (!regions) return null;

  for (let i = 0; i < regions.length; i++) {
    const region = regions[i];
    const allowedChars = region.chars ?? CYCLE_GROUPS[region.group].chars;
    if (!allowedChars.includes(ch)) continue;

    for (let r = 0; r < region.rects.length; r++) {
      const rect = region.rects[r];
      if (x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h) {
        const group = CYCLE_GROUPS[region.group];
        const charIdx = Math.max(0, group.chars.indexOf(ch));
        // Stagger phases deterministically by row, column band, character rank, and region offset
        const phase =
          (y + Math.floor(x / 2) + charIdx + (region.phaseOffset ?? 0)) % group.phaseCount;
        return `${group.cssVarPrefix}${phase}`;
      }
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Palette cycling color math (pure, deterministic, optional lightFactor warmth)
// ---------------------------------------------------------------------------

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function parseHexRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.trim().replace(/^#/, '');
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function toHexByte(n: number): string {
  const clamped = Math.max(0, Math.min(255, Math.round(n)));
  return clamped.toString(16).padStart(2, '0');
}

function formatRgbHex(r: number, g: number, b: number): string {
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

/**
 * Samples one CSS hex color for a given group phase and elapsed time.
 * Optionally modulates flame brightness subtly using `lightFactor` (0=day, 1=night).
 */
export function sampleCycleGroupColor(
  groupId: CycleGroupId,
  phaseIndex: number,
  elapsedSec: number,
  lightFactor: number = 0.5
): string {
  const group = CYCLE_GROUPS[groupId];
  const stepCount = group.steps.length;
  const safeTime = Number.isFinite(elapsedSec) && elapsedSec >= 0 ? elapsedSec : 0;
  const safePhase = ((Math.floor(phaseIndex) % group.phaseCount) + group.phaseCount) % group.phaseCount;
  const rawIndex = Math.floor(safeTime * group.stepsPerSecond) + safePhase;
  const stepIdx = ((rawIndex % stepCount) + stepCount) % stepCount;
  const baseHex = group.steps[stepIdx];

  if (groupId !== 'flame') {
    return baseHex;
  }

  // Subtle night warmth boost (max +12% luminance at night, -4% at noon)
  const lf = clamp01(lightFactor);
  const brightness = 0.96 + lf * 0.16;
  const { r, g, b } = parseHexRgb(baseHex);
  return formatRgbHex(r * brightness, g * brightness, b * brightness);
}

/**
 * Builds the complete map of CSS custom properties written to the map root element
 * on each shared timer tick (outside React).
 */
export function computeCycleCssVariables(
  elapsedSec: number,
  lightFactor: number = 0.5
): Readonly<Record<string, string>> {
  const vars: Record<string, string> = {};
  for (let g = 0; g < CYCLE_GROUP_IDS.length; g++) {
    const groupId = CYCLE_GROUP_IDS[g];
    const group = CYCLE_GROUPS[groupId];
    for (let p = 0; p < group.phaseCount; p++) {
      vars[`${group.cssVarPrefix}${p}`] = sampleCycleGroupColor(
        groupId,
        p,
        elapsedSec,
        lightFactor
      );
    }
  }
  return vars;
}

// ---------------------------------------------------------------------------
// Smoke anchors (CSS-only wisps for `full` level)
// ---------------------------------------------------------------------------

export interface SmokeAnchorSpec {
  readonly x: number;
  readonly y: number;
  /** Number of wisps (1..MAX_SMOKE_PARTICLES_PER_ANCHOR). */
  readonly count?: number;
}

/**
 * Verified Stage-0 chimney/hearth smoke anchor coordinates (in sprite pixel space).
 * Zero modification to sprite matrices.
 */
export const SMOKE_ANCHORS: Readonly<Record<string, readonly SmokeAnchorSpec[]>> = Object.freeze({
  stone_line_hearth_l1_5: Object.freeze([{ x: 7.5, y: 2, count: 2 }]),
  bronze_line_hearth_l6_10: Object.freeze([{ x: 9, y: 1, count: 2 }]),
  iron_line_hearth_l11_15: Object.freeze([{ x: 8, y: 0.5, count: 2 }]),
  medieval_line_workshop_l18_25: Object.freeze([{ x: 37, y: 0.5, count: 3 }]),
  renaissance_line_workshop_l26_34: Object.freeze([{ x: 37, y: 0.5, count: 3 }]),
});

export function getSmokeAnchorsForSprite(spriteId: string): readonly SmokeAnchorSpec[] {
  return SMOKE_ANCHORS[spriteId] ?? [];
}

/**
 * Caps total smoke particles across visible buildings so DOM overhead stays tiny (<= 20).
 */
export function selectActiveSmokeAnchors(
  candidates: readonly {
    readonly buildingId: string;
    readonly spriteId: string;
    readonly distanceToCenterSq: number;
  }[],
  maxTotalParticles: number = MAX_TOTAL_SMOKE_PARTICLES
): ReadonlyMap<string, readonly SmokeAnchorSpec[]> {
  const result = new Map<string, readonly SmokeAnchorSpec[]>();
  const budget = Math.max(0, Math.min(MAX_TOTAL_SMOKE_PARTICLES, Math.floor(maxTotalParticles)));
  if (budget === 0) return result;

  const sorted = [...candidates]
    .filter((c) => (SMOKE_ANCHORS[c.spriteId]?.length ?? 0) > 0)
    .sort((a, b) => a.distanceToCenterSq - b.distanceToCenterSq || a.buildingId.localeCompare(b.buildingId));

  let used = 0;
  for (let i = 0; i < sorted.length && used < budget; i++) {
    const c = sorted[i];
    const anchors = SMOKE_ANCHORS[c.spriteId];
    if (!anchors) continue;
    const picked: SmokeAnchorSpec[] = [];
    for (let a = 0; a < anchors.length && used < budget; a++) {
      const anchor = anchors[a];
      const desired = Math.max(1, Math.min(MAX_SMOKE_PARTICLES_PER_ANCHOR, anchor.count ?? 2));
      const allowed = Math.min(desired, budget - used);
      if (allowed > 0) {
        picked.push({ x: anchor.x, y: anchor.y, count: allowed });
        used += allowed;
      }
    }
    if (picked.length > 0) {
      result.set(c.buildingId, picked);
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Frame-delta animation infrastructure (`full` level)
// ---------------------------------------------------------------------------

export interface SpritePatchEraseRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface SpriteAnimationPatch {
  readonly x: number;
  readonly y: number;
  readonly rows: readonly string[];
  readonly erase?: readonly SpritePatchEraseRect[];
}

export interface SpriteAnimationFrame {
  readonly patches: readonly SpriteAnimationPatch[];
}

export interface SpriteAnimationDef {
  readonly spriteId: string;
  readonly fps: number; // 2..8
  readonly loop: SpriteAnimationLoopMode;
  readonly frames: readonly SpriteAnimationFrame[];
}

export interface SpriteAnimationValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

/**
 * Production frame-delta registry.
 * Intentionally EMPTY in P8.23 — owner supplies hand-authored pixel deltas
 * (windmill blades, waterwheel, flags, fountain jets) in follow-up art prompts.
 */
export const SPRITE_ANIMATIONS: Readonly<Record<string, SpriteAnimationDef>> = Object.freeze({});

export function getSpriteAnimationDef(spriteId: string): SpriteAnimationDef | null {
  return SPRITE_ANIMATIONS[spriteId] ?? null;
}

/**
 * Pure validator enforcing every P8.23 frame-delta invariant:
 *  - `fps` within [2, 8]
 *  - `frames.length >= 1`
 *  - every patch lies strictly inside `[0, sprite.width) x [0, sprite.height)`
 *  - every non-'.' character exists in the sprite's palette
 *  - never patches onto V2 shadow pixels ('S')
 *  - every `erase` rectangle has positive w/h and lies inside sprite bounds
 */
export function validateSpriteAnimationDef(
  def: SpriteAnimationDef,
  sprite: PixelSpriteMatrix,
  paletteRegistry: IndexedV3PaletteRegistry = ERA_PALETTES_V3
): SpriteAnimationValidationResult {
  const errors: string[] = [];
  const paletteMode: SpritePaletteMode = sprite.palette ?? 'tiny_town';
  const isV3 = paletteMode === 'indexed-v3';
  const v3Palette = isV3 ? getIndexedV3Palette(sprite.paletteId, paletteRegistry) : undefined;
  const palette = isV3 ? undefined : getSpritePalette(sprite);

  if (isV3 && !v3Palette) {
    errors.push(`unknown indexed-v3 paletteId '${sprite.paletteId ?? ''}'`);
  }

  if (!def.spriteId || def.spriteId !== sprite.id) {
    errors.push(`spriteId mismatch: expected '${sprite.id}', got '${def.spriteId}'`);
  }
  if (!Number.isFinite(def.fps) || def.fps < MIN_SPRITE_ANIM_FPS || def.fps > MAX_SPRITE_ANIM_FPS) {
    errors.push(`fps must be within [${MIN_SPRITE_ANIM_FPS}, ${MAX_SPRITE_ANIM_FPS}], got ${def.fps}`);
  }
  if (def.loop !== 'loop' && def.loop !== 'pingpong') {
    errors.push(`invalid loop mode: ${String(def.loop)}`);
  }
  if (!Array.isArray(def.frames) || def.frames.length < 1) {
    errors.push('frames must contain at least 1 frame');
    return { valid: false, errors };
  }

  for (let f = 0; f < def.frames.length; f++) {
    const frame: SpriteAnimationFrame = def.frames[f];
    for (let p = 0; p < frame.patches.length; p++) {
      const patch: SpriteAnimationPatch = frame.patches[p];
      if (!Number.isInteger(patch.x) || !Number.isInteger(patch.y)) {
        errors.push(`frame ${f} patch ${p}: x/y must be integers`);
        continue;
      }
      if (patch.x < 0 || patch.y < 0) {
        errors.push(`frame ${f} patch ${p}: negative origin (${patch.x},${patch.y})`);
      }
      if (patch.y + patch.rows.length > sprite.height) {
        errors.push(
          `frame ${f} patch ${p}: bottom row ${patch.y + patch.rows.length} exceeds sprite height ${sprite.height}`
        );
      }

      for (let ry = 0; ry < patch.rows.length; ry++) {
        const row: string = patch.rows[ry];
        const targetY = patch.y + ry;
        if (isV3) {
          if (row.length % 2 !== 0) {
            errors.push(`frame ${f} patch ${p} row ${ry}: indexed-v3 patch row length must be even, got ${row.length}`);
          }
          const pixelWidth = Math.floor(row.length / 2);
          if (patch.x + pixelWidth > sprite.width) {
            errors.push(
              `frame ${f} patch ${p} row ${ry}: right edge ${patch.x + pixelWidth} exceeds sprite width ${sprite.width}`
            );
          }
          for (let rx = 0; rx < pixelWidth; rx++) {
            const token = row.slice(rx * 2, rx * 2 + 2);
            if (!/^[0-9a-f]{2}$/.test(token)) {
              errors.push(
                `frame ${f} patch ${p}: invalid indexed-v3 token '${token}' at (${patch.x + rx},${targetY})`
              );
              continue;
            }
            if (token === V3_TRANSPARENT_TOKEN) continue;
            if (token === V3_SHADOW_TOKEN) {
              errors.push(`frame ${f} patch ${p}: cannot write shadow token '01' at (${patch.x + rx},${targetY})`);
              continue;
            }
            const baseTok = getSpritePixelToken(sprite, patch.x + rx, targetY);
            if (baseTok === V3_SHADOW_TOKEN) {
              errors.push(
                `frame ${f} patch ${p}: cannot overwrite indexed-v3 ground shadow pixel '01' at (${patch.x + rx},${targetY})`
              );
              continue;
            }
            const idx = parseInt(token, 16) - 2;
            if (!v3Palette || idx < 0 || idx >= v3Palette.length) {
              errors.push(
                `frame ${f} patch ${p}: token '${token}' out of range for paletteId '${sprite.paletteId ?? ''}' at (${patch.x + rx},${targetY})`
              );
            }
          }
          continue;
        }

        if (patch.x + row.length > sprite.width) {
          errors.push(
            `frame ${f} patch ${p} row ${ry}: right edge ${patch.x + row.length} exceeds sprite width ${sprite.width}`
          );
        }
        const baseRow = sprite.rows[targetY] ?? '';
        for (let rx = 0; rx < row.length; rx++) {
          const ch = row[rx];
          if (ch === '.') continue;
          if (paletteMode === 'v2' && ch === 'S') {
            errors.push(`frame ${f} patch ${p}: cannot write shadow pixel 'S' at (${patch.x + rx},${targetY})`);
            continue;
          }
          if (paletteMode === 'v2' && baseRow[patch.x + rx] === 'S') {
            errors.push(
              `frame ${f} patch ${p}: cannot overwrite V2 ground shadow row pixel 'S' at (${patch.x + rx},${targetY})`
            );
            continue;
          }
          if (!palette?.[ch]) {
            errors.push(
              `frame ${f} patch ${p}: char '${ch}' not found in palette '${paletteMode}' at (${patch.x + rx},${targetY})`
            );
          }
        }
      }

      if (patch.erase) {
        for (let e = 0; e < patch.erase.length; e++) {
          const er = patch.erase[e];
          if (er.w <= 0 || er.h <= 0) {
            errors.push(`frame ${f} patch ${p} erase ${e}: width/height must be > 0`);
          }
          if (er.x < 0 || er.y < 0 || er.x + er.w > sprite.width || er.y + er.h > sprite.height) {
            errors.push(`frame ${f} patch ${p} erase ${e}: rect out of sprite bounds`);
          }
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Pure deterministic frame resolver supporting `'loop'` and `'pingpong'`.
 */
export function resolveAnimationFrameIndex(
  def: SpriteAnimationDef,
  elapsedSec: number
): number {
  const count = def.frames.length;
  if (count <= 1) return 0;
  const safeElapsed = Number.isFinite(elapsedSec) && elapsedSec >= 0 ? elapsedSec : 0;
  const rawStep = Math.floor(safeElapsed * def.fps);

  if (def.loop === 'loop') {
    return ((rawStep % count) + count) % count;
  }

  // Pingpong: e.g. 3 frames -> 0, 1, 2, 1 (period = 2 * (count - 1))
  const period = (count - 1) * 2;
  const pos = ((rawStep % period) + period) % period;
  return pos < count ? pos : period - pos;
}

/**
 * Prioritizes visible buildings closest to the viewport center and caps active
 * frame-delta animations at `maxConcurrent` (default 24). Others freeze at frame 0.
 */
export function selectActiveAnimatedBuildingIds(
  candidates: readonly {
    readonly buildingId: string;
    readonly distanceToCenterSq: number;
  }[],
  maxConcurrent: number = MAX_CONCURRENT_FRAME_ANIMATIONS
): ReadonlySet<string> {
  const cap = Math.max(0, Math.floor(maxConcurrent));
  if (cap === 0 || candidates.length === 0) {
    return new Set();
  }
  const sorted = [...candidates].sort(
    (a, b) => a.distanceToCenterSq - b.distanceToCenterSq || a.buildingId.localeCompare(b.buildingId)
  );
  const selected = new Set<string>();
  const limit = Math.min(cap, sorted.length);
  for (let i = 0; i < limit; i++) {
    selected.add(sorted[i].buildingId);
  }
  return selected;
}

/**
 * Checks whether a pixel coordinate `(x, y)` lies inside any erase rectangle.
 */
export function isPixelErasedByRects(
  x: number,
  y: number,
  eraseRects: readonly SpritePatchEraseRect[]
): boolean {
  for (let i = 0; i < eraseRects.length; i++) {
    const r = eraseRects[i];
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) {
      return true;
    }
  }
  return false;
}

/**
 * Collects all erase rectangles across a frame's patches.
 */
export function collectFrameEraseRects(
  frame: SpriteAnimationFrame
): readonly SpritePatchEraseRect[] {
  const rects: SpritePatchEraseRect[] = [];
  for (let p = 0; p < frame.patches.length; p++) {
    const erase = frame.patches[p].erase;
    if (!erase) continue;
    for (let e = 0; e < erase.length; e++) {
      rects.push(erase[e]);
    }
  }
  return rects;
}

/**
 * Pure run-length encoder for a single animation frame's patch pixels.
 */
export function computeAnimationFrameRects(
  sprite: PixelSpriteMatrix,
  frame: SpriteAnimationFrame,
  paletteRegistry: IndexedV3PaletteRegistry = ERA_PALETTES_V3
): readonly { readonly x: number; readonly y: number; readonly width: number; readonly fill: string }[] {
  const runs: { x: number; y: number; width: number; fill: string }[] = [];

  if (sprite.palette === 'indexed-v3') {
    const v3Palette = getIndexedV3Palette(sprite.paletteId, paletteRegistry);
    if (!v3Palette) return runs;
    for (let p = 0; p < frame.patches.length; p++) {
      const patch = frame.patches[p];
      for (let ry = 0; ry < patch.rows.length; ry++) {
        const row = patch.rows[ry];
        const pixelWidth = Math.floor(row.length / 2);
        let rx = 0;
        while (rx < pixelWidth) {
          const token = row.slice(rx * 2, rx * 2 + 2);
          if (token === V3_TRANSPARENT_TOKEN || token === V3_SHADOW_TOKEN || !/^[0-9a-f]{2}$/.test(token)) {
            rx++;
            continue;
          }
          const idx = parseInt(token, 16) - 2;
          const fill = idx >= 0 && idx < v3Palette.length ? v3Palette[idx] : undefined;
          if (!fill) {
            rx++;
            continue;
          }
          let end = rx + 1;
          while (end < pixelWidth && row.slice(end * 2, end * 2 + 2) === token) {
            end++;
          }
          runs.push({
            x: patch.x + rx,
            y: patch.y + ry,
            width: end - rx,
            fill,
          });
          rx = end;
        }
      }
    }
    return runs;
  }

  const palette = getSpritePalette(sprite);
  for (let p = 0; p < frame.patches.length; p++) {
    const patch = frame.patches[p];
    for (let ry = 0; ry < patch.rows.length; ry++) {
      const row = patch.rows[ry];
      let rx = 0;
      while (rx < row.length) {
        const ch = row[rx];
        if (ch === '.' || !palette[ch]) {
          rx++;
          continue;
        }
        let end = rx + 1;
        while (end < row.length && row[end] === ch) {
          end++;
        }
        runs.push({
          x: patch.x + rx,
          y: patch.y + ry,
          width: end - rx,
          fill: palette[ch],
        });
        rx = end;
      }
    }
  }

  return runs;
}
