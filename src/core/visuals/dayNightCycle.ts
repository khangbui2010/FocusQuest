/**
 * Pure 24-hour (24 real minutes) Day/Night Sky Cycle resolver for Focus Quest (P8.1b / VIS-1b).
 *
 * Strictly visual: zero economy, reward, timer, or schema side-effects.
 * Pure TypeScript: zero DOM, zero chrome.* runtime calls.
 *
 * Time mapping:
 * - 1 game day = 24 game hours = 1,440 game minutes = 24 real minutes (1,440,000 ms).
 * - 1 game minute = 1 real second (1,000 ms).
 * - Default start time for fresh state or corrupt fallback: 08:00 (480,000 ms).
 */

export type SkyPhaseId = 'dawn' | 'morning' | 'afternoon' | 'dusk' | 'evening' | 'night';

export interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export interface SkyPhaseConfig {
  readonly id: SkyPhaseId;
  readonly startTime: string;
  readonly endTime: string;
  readonly startMinute: number;
  readonly endMinute: number;
  readonly durationMinutes: number;
  readonly durationMs: number;
  readonly startMs: number;
  readonly endMs: number;
  readonly darkness: number;
  readonly tintRgb: RgbColor;
  readonly tintAlpha: number;
  readonly lightFactor: number;
  readonly skyGradientTop: string;
  readonly skyGradientBottom: string;
}

export interface SkyState {
  readonly phase: SkyPhaseId;
  readonly nextPhase: SkyPhaseId;
  readonly gameMinutes: number;
  readonly formattedTime: string;
  readonly progress: number;
  readonly cycleProgress: number;
  readonly phaseRemainingMs: number;
  readonly darkness: number;
  readonly ambientTint: string;
  readonly tintColor: RgbColor & { readonly a: number };
  readonly lightFactor: number;
  readonly transitionT: number;
  readonly skyGradientTop: string;
  readonly skyGradientBottom: string;
}

/** 24 game hours = 1,440 game minutes */
export const GAME_MINUTES_PER_DAY = 24 * 60;

/** 1 game minute = 1 real second (1,000 ms) */
export const GAME_MINUTE_MS = 1_000;

/** 24 real minutes = 1,440,000 ms */
export const DAY_CYCLE_DURATION_MS = GAME_MINUTES_PER_DAY * GAME_MINUTE_MS;

/** Default initial daytime clock: 08:00 */
export const DEFAULT_GAME_TIME_MINUTES = 8 * 60;
export const DEFAULT_SKY_CLOCK_MS = DEFAULT_GAME_TIME_MINUTES * GAME_MINUTE_MS;

/** Strict visual safety cap: night darkness never exceeds 60% */
export const MAX_SKY_DARKNESS = 0.6;

/** Smoothstep transition duration at the tail of each phase (18 game minutes = 18s real) */
export const PHASE_TRANSITION_WINDOW_MS = 18_000;

export const SKY_PHASE_ORDER: readonly SkyPhaseId[] = [
  'dawn',
  'morning',
  'afternoon',
  'dusk',
  'evening',
  'night',
] as const;

/**
 * Parses a strict 24-hour 'HH:MM' string into integer minutes [0, 1439].
 * Returns null if invalid.
 */
export function parseHHMMToMinutes(hhmm: string): number | null {
  if (typeof hhmm !== 'string') return null;
  const trimmed = hhmm.trim();
  const match = /^(\d{2}):(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const hours = Number.parseInt(match[1], 10);
  const minutes = Number.parseInt(match[2], 10);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/**
 * Formats game minutes or wrapped clock position into 24-hour 'HH:MM' (zero seconds).
 */
export function formatGameTimeHHMM(gameMinutes: number): string {
  const safe =
    typeof gameMinutes === 'number' && Number.isFinite(gameMinutes)
      ? ((Math.floor(gameMinutes) % GAME_MINUTES_PER_DAY) + GAME_MINUTES_PER_DAY) %
        GAME_MINUTES_PER_DAY
      : DEFAULT_GAME_TIME_MINUTES;
  const hh = Math.floor(safe / 60);
  const mm = safe % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function msToGameMinutes(accumulatedMs: number): number {
  const normalizedMs = normalizeCycleMs(accumulatedMs);
  return Math.floor(normalizedMs / GAME_MINUTE_MS) % GAME_MINUTES_PER_DAY;
}

export function gameMinutesToMs(gameMinutes: number): number {
  if (typeof gameMinutes !== 'number' || !Number.isFinite(gameMinutes)) {
    return DEFAULT_SKY_CLOCK_MS;
  }
  const wrapped =
    ((Math.floor(gameMinutes) % GAME_MINUTES_PER_DAY) + GAME_MINUTES_PER_DAY) %
    GAME_MINUTES_PER_DAY;
  return wrapped * GAME_MINUTE_MS;
}

/**
 * 24-hour schedule covering 00:00..23:59 with continuous transitions across midnight.
 * Sum of phase durations = 120 + 300 + 300 + 120 + 180 + 420 = 1,440 game minutes (24 real min).
 */
export const SKY_PHASE_SCHEDULE: readonly SkyPhaseConfig[] = Object.freeze([
  Object.freeze({
    id: 'dawn',
    startTime: '05:00',
    endTime: '07:00',
    startMinute: 300,
    endMinute: 420,
    durationMinutes: 120,
    durationMs: 120_000,
    startMs: 300_000,
    endMs: 420_000,
    darkness: 0.25,
    tintRgb: Object.freeze({ r: 251, g: 113, b: 133 }),
    tintAlpha: 0.14,
    lightFactor: 0.35,
    skyGradientTop: '#4c1d95',
    skyGradientBottom: '#fb923c',
  }),
  Object.freeze({
    id: 'morning',
    startTime: '07:00',
    endTime: '12:00',
    startMinute: 420,
    endMinute: 720,
    durationMinutes: 300,
    durationMs: 300_000,
    startMs: 420_000,
    endMs: 720_000,
    darkness: 0.0,
    tintRgb: Object.freeze({ r: 255, g: 255, b: 255 }),
    tintAlpha: 0.0,
    lightFactor: 0.0,
    skyGradientTop: '#dbeafe',
    skyGradientBottom: '#f0f9ff',
  }),
  Object.freeze({
    id: 'afternoon',
    startTime: '12:00',
    endTime: '17:00',
    startMinute: 720,
    endMinute: 1020,
    durationMinutes: 300,
    durationMs: 300_000,
    startMs: 720_000,
    endMs: 1_020_000,
    darkness: 0.05,
    tintRgb: Object.freeze({ r: 245, g: 158, b: 11 }),
    tintAlpha: 0.06,
    lightFactor: 0.0,
    skyGradientTop: '#bae6fd',
    skyGradientBottom: '#fef3c7',
  }),
  Object.freeze({
    id: 'dusk',
    startTime: '17:00',
    endTime: '19:00',
    startMinute: 1020,
    endMinute: 1140,
    durationMinutes: 120,
    durationMs: 120_000,
    startMs: 1_020_000,
    endMs: 1_140_000,
    darkness: 0.25,
    tintRgb: Object.freeze({ r: 234, g: 88, b: 12 }),
    tintAlpha: 0.14,
    lightFactor: 0.55,
    skyGradientTop: '#7c3aed',
    skyGradientBottom: '#ea580c',
  }),
  Object.freeze({
    id: 'evening',
    startTime: '19:00',
    endTime: '22:00',
    startMinute: 1140,
    endMinute: 1320,
    durationMinutes: 180,
    durationMs: 180_000,
    startMs: 1_140_000,
    endMs: 1_320_000,
    darkness: 0.45,
    tintRgb: Object.freeze({ r: 30, g: 58, b: 138 }),
    tintAlpha: 0.22,
    lightFactor: 0.85,
    skyGradientTop: '#1e1b4b',
    skyGradientBottom: '#1e3a8a',
  }),
  Object.freeze({
    id: 'night',
    startTime: '22:00',
    endTime: '05:00',
    startMinute: 1320,
    endMinute: 300, // wraps midnight (1320..1440 + 0..300 = 420 minutes)
    durationMinutes: 420,
    durationMs: 420_000,
    startMs: 1_320_000,
    endMs: 300_000,
    darkness: 0.58,
    tintRgb: Object.freeze({ r: 11, g: 19, b: 43 }),
    tintAlpha: 0.28,
    lightFactor: 1.0,
    skyGradientTop: '#020617',
    skyGradientBottom: '#0f172a',
  }),
]);

/** Legacy alias preserved for backward test & module compatibility */
export const SKY_PHASES: readonly SkyPhaseConfig[] = SKY_PHASE_SCHEDULE;

const LEGACY_V1_PHASES: ReadonlyArray<{
  readonly id: SkyPhaseId;
  readonly startMs: number;
  readonly endMs: number;
}> = [
  { id: 'morning', startMs: 0, endMs: 288_000 },
  { id: 'afternoon', startMs: 288_000, endMs: 576_000 },
  { id: 'dusk', startMs: 576_000, endMs: 720_000 },
  { id: 'evening', startMs: 720_000, endMs: 912_000 },
  { id: 'night', startMs: 912_000, endMs: 1_296_000 },
  { id: 'dawn', startMs: 1_296_000, endMs: 1_440_000 },
];

/**
 * Smoothly migrates a legacy P8.1 v1 accumulatedMs counter into the equivalent P8.1b 24-hour
 * sky clock position while preserving the exact current visual phase & within-phase progress.
 * (v1 accumulatedMs=0 mapped to morning start -> 08:00 bright daytime for a seamless upgrade).
 */
export function migrateV1AccumulatedMsToV2(v1AccumulatedMs: number): number {
  if (typeof v1AccumulatedMs !== 'number' || !Number.isFinite(v1AccumulatedMs) || v1AccumulatedMs < 0) {
    return DEFAULT_SKY_CLOCK_MS;
  }
  if (v1AccumulatedMs === 0) {
    return DEFAULT_SKY_CLOCK_MS;
  }
  const wrappedV1 = v1AccumulatedMs % DAY_CYCLE_DURATION_MS;
  const legacyPhase =
    LEGACY_V1_PHASES.find((p) => wrappedV1 >= p.startMs && wrappedV1 < p.endMs) ??
    LEGACY_V1_PHASES[0];
  const legacyDuration = legacyPhase.endMs - legacyPhase.startMs;
  const phaseProgress = legacyDuration > 0 ? (wrappedV1 - legacyPhase.startMs) / legacyDuration : 0;

  const targetCfg =
    SKY_PHASE_SCHEDULE.find((p) => p.id === legacyPhase.id) ?? SKY_PHASE_SCHEDULE[1];
  const mappedOffsetMs = Math.round(phaseProgress * targetCfg.durationMs);
  return (targetCfg.startMs + mappedOffsetMs) % DAY_CYCLE_DURATION_MS;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

function parseHexRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16) || 0;
  const g = Number.parseInt(clean.slice(2, 4), 16) || 0;
  const b = Number.parseInt(clean.slice(4, 6), 16) || 0;
  return { r, g, b };
}

function formatHexRgb(rgb: RgbColor): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  if (t <= 0) return hexA;
  if (t >= 1) return hexB;
  const a = parseHexRgb(hexA);
  const b = parseHexRgb(hexB);
  return formatHexRgb({
    r: lerp(a.r, b.r, t),
    g: lerp(a.g, b.g, t),
    b: lerp(a.b, b.b, t),
  });
}

/**
 * Normalizes any elapsed ms value to [0, DAY_CYCLE_DURATION_MS).
 * Negative, NaN, or Infinity inputs safely fall back to 08:00 (DEFAULT_SKY_CLOCK_MS).
 */
export function normalizeCycleMs(accumulatedMs: number): number {
  if (typeof accumulatedMs !== 'number' || !Number.isFinite(accumulatedMs) || accumulatedMs < 0) {
    return DEFAULT_SKY_CLOCK_MS;
  }
  return accumulatedMs % DAY_CYCLE_DURATION_MS;
}

/**
 * Returns a steady plateau timestamp (ms) for a target sky phase (for DevTools previews & tests).
 */
export function getPhaseAnchorMs(phase: SkyPhaseId): number {
  const cfg = SKY_PHASE_SCHEDULE.find((p) => p.id === phase) ?? SKY_PHASE_SCHEDULE[1];
  return (cfg.startMs + Math.floor(cfg.durationMs * 0.35)) % DAY_CYCLE_DURATION_MS;
}

/**
 * Pure time-of-day resolver mapping accumulated clock ms into smooth 24h sky atmosphere state.
 */
export function getTimeOfDay(accumulatedMs: number): SkyState {
  const wrappedMs = normalizeCycleMs(accumulatedMs);

  let phaseIdx = SKY_PHASE_SCHEDULE.length - 1; // default 'night' for midnight-wrapped [0, 300_000) and [1_320_000, 1_440_000)
  for (let i = 0; i < SKY_PHASE_SCHEDULE.length; i += 1) {
    const cfg = SKY_PHASE_SCHEDULE[i];
    if (cfg.startMs < cfg.endMs) {
      if (wrappedMs >= cfg.startMs && wrappedMs < cfg.endMs) {
        phaseIdx = i;
        break;
      }
    } else if (wrappedMs >= cfg.startMs || wrappedMs < cfg.endMs) {
      phaseIdx = i;
      break;
    }
  }

  const current = SKY_PHASE_SCHEDULE[phaseIdx];
  const next = SKY_PHASE_SCHEDULE[(phaseIdx + 1) % SKY_PHASE_SCHEDULE.length];
  const elapsedInPhase =
    wrappedMs >= current.startMs
      ? wrappedMs - current.startMs
      : DAY_CYCLE_DURATION_MS - current.startMs + wrappedMs;
  const progress = clamp01(elapsedInPhase / current.durationMs);
  const phaseRemainingMs = Math.max(0, current.durationMs - elapsedInPhase);

  const transitionStartInPhase = Math.max(0, current.durationMs - PHASE_TRANSITION_WINDOW_MS);
  const rawTransitionT =
    elapsedInPhase > transitionStartInPhase
      ? (elapsedInPhase - transitionStartInPhase) / PHASE_TRANSITION_WINDOW_MS
      : 0;
  const transitionT = smoothstep(rawTransitionT);

  const darkness = Math.min(
    MAX_SKY_DARKNESS,
    Math.max(0, lerp(current.darkness, next.darkness, transitionT))
  );
  const lightFactor = clamp01(lerp(current.lightFactor, next.lightFactor, transitionT));

  const r = Math.round(lerp(current.tintRgb.r, next.tintRgb.r, transitionT));
  const g = Math.round(lerp(current.tintRgb.g, next.tintRgb.g, transitionT));
  const b = Math.round(lerp(current.tintRgb.b, next.tintRgb.b, transitionT));
  const a = Number(lerp(current.tintAlpha, next.tintAlpha, transitionT).toFixed(4));

  const gameMinutes = Math.floor(wrappedMs / GAME_MINUTE_MS) % GAME_MINUTES_PER_DAY;
  const formattedTime = formatGameTimeHHMM(gameMinutes);

  return {
    phase: current.id,
    nextPhase: next.id,
    gameMinutes,
    formattedTime,
    progress,
    cycleProgress: wrappedMs / DAY_CYCLE_DURATION_MS,
    phaseRemainingMs,
    darkness,
    ambientTint: `rgba(${r}, ${g}, ${b}, ${a})`,
    tintColor: { r, g, b, a },
    lightFactor,
    transitionT,
    skyGradientTop: lerpHex(current.skyGradientTop, next.skyGradientTop, transitionT),
    skyGradientBottom: lerpHex(current.skyGradientBottom, next.skyGradientBottom, transitionT),
  };
}

/**
 * Resolves final SkyState, always adhering to the 24h Day/Night cycle unless overridden in DevTools.
 */
export function resolveSkyState(
  accumulatedMs: number,
  forcedPhase?: SkyPhaseId | null
): SkyState {
  if (forcedPhase) {
    return getTimeOfDay(getPhaseAnchorMs(forcedPhase));
  }
  return getTimeOfDay(accumulatedMs);
}
