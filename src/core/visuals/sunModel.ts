/**
 * Pure continuous sun & ground-shadow model for Focus Quest (P8.20 / VIS-2).
 *
 * Single source of truth: derives sunrise/sunset directly from `SKY_PHASE_SCHEDULE`
 * (`src/core/visuals/dayNightCycle.ts`, backed by `fq_sky_clock`).
 * Strictly visual: zero DOM, zero chrome.* calls, zero gameplay/economy side-effects.
 *
 * Screen compass convention:
 *   North = up    (-y)
 *   South = down  (+y)
 *   East  = right (+x)
 *   West  = left  (-x)
 */

import {
  GAME_MINUTES_PER_DAY,
  SKY_PHASE_SCHEDULE,
  SkyPhaseConfig,
  SkyState,
} from './dayNightCycle.ts';

export interface SunTuning {
  /** Vertical squash factor for the sun's apparent southern arc: sun = (cos(pi*f), K*sin(pi*f)). */
  readonly K: number;
  /** Peak solar elevation angle in degrees at solar noon (f = 0.5). */
  readonly E_MAX_DEG: number;
  /** Maximum shadow projection length multiplier (ratio of height z). */
  readonly L_MAX: number;
  /** Hard cap on projected shadow span across the ground (in 16px-per-tile art pixels). */
  readonly MAX_SHADOW_SPAN_PX: number;
  /** Base opacity of the composited building shadow layer during full daylight. */
  readonly BASE_ALPHA: number;
  /** Elevation angle (degrees) where shadow intensity finishes ramping from 0 to BASE_ALPHA. */
  readonly INTENSITY_RAMP_END_DEG: number;
  /** Skip the entire shadow draw pass when intensity <= this threshold. */
  readonly INTENSITY_SKIP_THRESHOLD: number;
  /** Minimum absolute dir.y considered non-degenerate before treating shadow as near-horizontal. */
  readonly DEGENERATE_DIR_Y_EPSILON: number;
  /** Minimum vector-direction delta to trigger a shadow canvas redraw. */
  readonly REDRAW_DIR_DELTA: number;
  /** Minimum length-ratio delta to trigger a shadow canvas redraw. */
  readonly REDRAW_LENGTH_DELTA: number;
  /** Minimum alpha delta to trigger a shadow canvas redraw. */
  readonly REDRAW_ALPHA_DELTA: number;
  /** Relative opacity multiplier for DOM villager elliptical shadows. */
  readonly VILLAGER_SHADOW_SCALE: number;
  /** Relative opacity multiplier for terrain tree/bush shadows drawn before trees. */
  readonly TREE_SHADOW_SCALE: number;
  /** Target CPU frame budget (ms) for full-quality shadow rendering (40 buildings + trees). */
  readonly SHADOW_BUDGET_MS: number;
  /** Minimum interval (ms) between sun-driven shadow redraws; structural changes bypass this gate. */
  readonly SHADOW_MIN_REDRAW_INTERVAL_MS: number;
}

/**
 * Documented tuning block for all dynamic sun shadow constants.
 */
export const SUN_TUNING: SunTuning = Object.freeze({
  K: 0.35,
  E_MAX_DEG: 75,
  L_MAX: 1.8,
  MAX_SHADOW_SPAN_PX: 96,
  BASE_ALPHA: 0.36,
  INTENSITY_RAMP_END_DEG: 12,
  INTENSITY_SKIP_THRESHOLD: 0.005,
  DEGENERATE_DIR_Y_EPSILON: 0.05,
  REDRAW_DIR_DELTA: 0.008,
  REDRAW_LENGTH_DELTA: 0.015,
  REDRAW_ALPHA_DELTA: 0.006,
  VILLAGER_SHADOW_SCALE: 0.72,
  TREE_SHADOW_SCALE: 0.85,
  SHADOW_BUDGET_MS: 4,
  SHADOW_MIN_REDRAW_INTERVAL_MS: 400,
});

export interface SunSchedule {
  /** Sunrise in game minutes from midnight [0, 1440). Matches dawn start (05:00 = 300). */
  readonly sunriseMinutes: number;
  /** Sunset in game minutes from midnight (0, 1440]. Matches dusk end (19:00 = 1140). */
  readonly sunsetMinutes: number;
}

export interface SunVector2D {
  readonly x: number;
  readonly y: number;
}

export interface SunState {
  /** True when the sun is strictly between sunrise and sunset. */
  readonly daylight: boolean;
  /** Normalized daylight progress f in [0, 1] (0 at sunrise, 0.5 at noon, 1 at sunset). */
  readonly dayProgress: number;
  /** Solar elevation angle in degrees [0, E_MAX_DEG]. */
  readonly elevationDeg: number;
  /** Unit vector pointing opposite the sun on the ground plane (shadow direction). */
  readonly shadowDir: SunVector2D;
  /** Raw shadow projection length ratio (1 / tan(elevation), clamped to [0, L_MAX]). */
  readonly length: number;
  /** Shadow composite alpha in [0, BASE_ALPHA], 0 outside sunrise..sunset. */
  readonly intensity: number;
}

export interface ShadowAffineMatrix {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  readonly e: number;
  readonly f: number;
  readonly effectiveLength: number;
}

export interface VillagerShadowCssVars {
  readonly visible: boolean;
  readonly '--shadow-dx': string;
  readonly '--shadow-dy': string;
  readonly '--shadow-len': string;
  readonly '--shadow-alpha': string;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function smoothstepRange(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Derives sunrise and sunset minutes directly from `SKY_PHASE_SCHEDULE` (single source of truth).
 * Uses `dawn.startMinute` (05:00 = 300) and `dusk.endMinute` (19:00 = 1140).
 */
export function getSunScheduleFromSkySchedule(
  schedule: readonly SkyPhaseConfig[] = SKY_PHASE_SCHEDULE
): SunSchedule {
  const dawn = schedule.find((phase) => phase.id === 'dawn');
  const dusk = schedule.find((phase) => phase.id === 'dusk');
  const sunriseMinutes = dawn ? dawn.startMinute : 300;
  const sunsetMinutes = dusk ? dusk.endMinute : 1140;
  return {
    sunriseMinutes,
    sunsetMinutes: sunsetMinutes > sunriseMinutes ? sunsetMinutes : sunriseMinutes + 720,
  };
}

export const DEFAULT_SUN_SCHEDULE: SunSchedule = Object.freeze(getSunScheduleFromSkySchedule());

/**
 * Returns fractional game minutes in [0, 1440) from a SkyState for smooth continuous motion.
 */
export function getFractionalGameMinutesFromSkyState(skyState: SkyState): number {
  if (Number.isFinite(skyState.cycleProgress)) {
    const mins = skyState.cycleProgress * GAME_MINUTES_PER_DAY;
    return ((mins % GAME_MINUTES_PER_DAY) + GAME_MINUTES_PER_DAY) % GAME_MINUTES_PER_DAY;
  }
  const fallback = Number.isFinite(skyState.gameMinutes) ? skyState.gameMinutes : 480;
  return ((fallback % GAME_MINUTES_PER_DAY) + GAME_MINUTES_PER_DAY) % GAME_MINUTES_PER_DAY;
}

/**
 * Continuous pure sun state resolver.
 * Every output is a smooth function of `gameMinutes` with zero step/phase jumps.
 */
export function getSunState(
  gameMinutes: number,
  schedule: SunSchedule = DEFAULT_SUN_SCHEDULE,
  tuning: SunTuning = SUN_TUNING
): SunState {
  if (!Number.isFinite(gameMinutes)) {
    return {
      daylight: false,
      dayProgress: 0,
      elevationDeg: 0,
      shadowDir: { x: 0, y: -1 },
      length: 0,
      intensity: 0,
    };
  }

  const wrappedMinutes =
    ((gameMinutes % GAME_MINUTES_PER_DAY) + GAME_MINUTES_PER_DAY) % GAME_MINUTES_PER_DAY;
  const duration = schedule.sunsetMinutes - schedule.sunriseMinutes;

  if (
    duration <= 0 ||
    wrappedMinutes <= schedule.sunriseMinutes ||
    wrappedMinutes >= schedule.sunsetMinutes
  ) {
    return {
      daylight: false,
      dayProgress: wrappedMinutes <= schedule.sunriseMinutes ? 0 : 1,
      elevationDeg: 0,
      shadowDir: {
        x: wrappedMinutes <= schedule.sunriseMinutes ? -1 : 1,
        y: 0,
      },
      length: 0,
      intensity: 0,
    };
  }

  const f = clamp((wrappedMinutes - schedule.sunriseMinutes) / duration, 0, 1);
  const angle = Math.PI * f;

  // Sun travels East (+x) -> South (+y, scaled by K) -> West (-x).
  // Shadow points strictly opposite the sun vector.
  const sunX = Math.cos(angle);
  const sunY = tuning.K * Math.sin(angle);
  const mag = Math.hypot(sunX, sunY);
  const shadowDir: SunVector2D =
    mag > 1e-9 ? { x: -sunX / mag, y: -sunY / mag } : { x: 0, y: -1 };

  const elevationDeg = tuning.E_MAX_DEG * Math.sin(angle);
  const elevationRad = (elevationDeg * Math.PI) / 180;
  const tanElev = Math.tan(elevationRad);
  const rawLength = tanElev > 1e-6 ? 1 / tanElev : tuning.L_MAX;
  const length = clamp(rawLength, 0, tuning.L_MAX);

  const intensity =
    smoothstepRange(0, tuning.INTENSITY_RAMP_END_DEG, elevationDeg) * tuning.BASE_ALPHA;

  return {
    daylight: true,
    dayProgress: f,
    elevationDeg,
    shadowDir,
    length,
    intensity: intensity < 0 ? 0 : intensity,
  };
}

/**
 * Computes effective projection length ratio capped so a sprite's maximum shadow span
 * never exceeds `maxSpanPx` art pixels (default 96 px).
 */
export function clampShadowLengthForHeight(
  rawLength: number,
  maxObjectHeightPx: number,
  maxSpanPx: number = SUN_TUNING.MAX_SHADOW_SPAN_PX
): number {
  if (!Number.isFinite(rawLength) || rawLength <= 0) return 0;
  if (!Number.isFinite(maxObjectHeightPx) || maxObjectHeightPx <= 0) return rawLength;
  const maxAllowedRatio = maxSpanPx / maxObjectHeightPx;
  return Math.min(rawLength, maxAllowedRatio);
}

/**
 * Affine transform mapping sprite pixel (u, v) at base depth offset k to projected ground pixel:
 *   x' = originX + u + effectiveLength * dir.x * (yBase - v)
 *   y' = (originY + yBase) + effectiveLength * dir.y * (yBase - v) - k
 */
export function computeShadowAffineMatrix(params: {
  readonly originX: number;
  readonly originY: number;
  readonly yBase: number;
  readonly length: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly depthOffsetK: number;
  readonly maxHeightPx?: number;
  readonly maxSpanPx?: number;
}): ShadowAffineMatrix {
  const effectiveLength =
    params.maxHeightPx !== undefined
      ? clampShadowLengthForHeight(params.length, params.maxHeightPx, params.maxSpanPx)
      : Math.max(0, params.length);
  const lx = effectiveLength * params.dirX;
  const ly = effectiveLength * params.dirY;
  return {
    a: 1,
    b: 0,
    c: -lx,
    d: -ly,
    e: params.originX + lx * params.yBase,
    f: params.originY + params.yBase * (1 + ly) - params.depthOffsetK,
    effectiveLength,
  };
}

/**
 * Returns true when the sun has shifted enough relative to a previously drawn state
 * that the shadow canvas or terrain tree shadows should redraw.
 */
export function hasSunChangedSignificantly(
  prev: SunState | null,
  next: SunState,
  tuning: SunTuning = SUN_TUNING
): boolean {
  if (!prev) return true;
  const prevVisible = prev.intensity > tuning.INTENSITY_SKIP_THRESHOLD;
  const nextVisible = next.intensity > tuning.INTENSITY_SKIP_THRESHOLD;
  if (prevVisible !== nextVisible) return true;
  if (!prevVisible && !nextVisible) return false;
  if (Math.abs(prev.intensity - next.intensity) >= tuning.REDRAW_ALPHA_DELTA) return true;
  if (Math.abs(prev.length - next.length) >= tuning.REDRAW_LENGTH_DELTA) return true;
  if (Math.abs(prev.shadowDir.x - next.shadowDir.x) >= tuning.REDRAW_DIR_DELTA) return true;
  if (Math.abs(prev.shadowDir.y - next.shadowDir.y) >= tuning.REDRAW_DIR_DELTA) return true;
  return false;
}

/**
 * Quantizes sun state into a compact cache signature for terrain tree shadow redraw gating.
 */
export function getSunShadowQuantizedKey(sun: SunState): string {
  if (sun.intensity <= SUN_TUNING.INTENSITY_SKIP_THRESHOLD) {
    return 'off';
  }
  const dx = Math.round(sun.shadowDir.x / SUN_TUNING.REDRAW_DIR_DELTA);
  const dy = Math.round(sun.shadowDir.y / SUN_TUNING.REDRAW_DIR_DELTA);
  const len = Math.round(sun.length / SUN_TUNING.REDRAW_LENGTH_DELTA);
  const alpha = Math.round(sun.intensity / SUN_TUNING.REDRAW_ALPHA_DELTA);
  return `${dx},${dy},${len},${alpha}`;
}

export interface ShadowRedrawGateInput {
  readonly nowMs: number;
  readonly lastSunDrawAtMs: number | null;
  readonly structuralChanged: boolean;
  readonly sunChanged: boolean;
  readonly minIntervalMs?: number;
}

export interface ShadowRedrawGateDecision {
  readonly shouldDrawNow: boolean;
  readonly delayMs: number;
  readonly reason: 'structural' | 'sun' | 'deferred' | 'idle';
}

/**
 * Pure throttle gate for dynamic shadow updates.
 * - Structural changes (building add/remove, shadow level change, map resize) always redraw immediately.
 * - Sun-driven redraws wait until `minIntervalMs` (default 400 ms) has elapsed since the previous sun draw.
 */
export function evaluateShadowRedrawGate(
  input: ShadowRedrawGateInput
): ShadowRedrawGateDecision {
  if (input.structuralChanged) {
    return { shouldDrawNow: true, delayMs: 0, reason: 'structural' };
  }
  if (!input.sunChanged) {
    return { shouldDrawNow: false, delayMs: 0, reason: 'idle' };
  }
  const minIntervalMs = Math.max(
    0,
    input.minIntervalMs ?? SUN_TUNING.SHADOW_MIN_REDRAW_INTERVAL_MS
  );
  if (input.lastSunDrawAtMs === null || minIntervalMs === 0) {
    return { shouldDrawNow: true, delayMs: 0, reason: 'sun' };
  }
  const elapsed = input.nowMs - input.lastSunDrawAtMs;
  if (elapsed >= minIntervalMs) {
    return { shouldDrawNow: true, delayMs: 0, reason: 'sun' };
  }
  return {
    shouldDrawNow: false,
    delayMs: Math.max(1, Math.ceil(minIntervalMs - elapsed)),
    reason: 'deferred',
  };
}

/**
 * Computes CSS custom properties for DOM villager ground shadows so moving villagers
 * never trigger canvas redraws.
 */
export function computeVillagerShadowCssVars(
  sun: SunState,
  enabled: boolean,
  tuning: SunTuning = SUN_TUNING
): VillagerShadowCssVars {
  const visible = enabled && sun.intensity > tuning.INTENSITY_SKIP_THRESHOLD;
  if (!visible) {
    return {
      visible: false,
      '--shadow-dx': '0px',
      '--shadow-dy': '0px',
      '--shadow-len': '0',
      '--shadow-alpha': '0',
    };
  }
  const villagerLen = clampShadowLengthForHeight(sun.length, 16, 18);
  const dxArt = sun.shadowDir.x * Math.min(4.5, villagerLen * 2.2);
  const dyArt = sun.shadowDir.y * Math.min(2.5, villagerLen * 1.4);
  const alpha = clamp(sun.intensity * tuning.VILLAGER_SHADOW_SCALE, 0, 1);

  return {
    visible: true,
    '--shadow-dx': `${dxArt.toFixed(2)}px`,
    '--shadow-dy': `${dyArt.toFixed(2)}px`,
    '--shadow-len': villagerLen.toFixed(3),
    '--shadow-alpha': alpha.toFixed(3),
  };
}
