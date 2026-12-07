/**
 * Pure 24-minute Day/Night Sky Cycle resolver for Focus Quest (Milestone P8.1).
 *
 * Strictly visual: zero economy, reward, timer, or schema side-effects.
 * Pure TypeScript: zero DOM, zero chrome.* runtime calls.
 */

export type SkyPhaseId = 'morning' | 'afternoon' | 'dusk' | 'evening' | 'night' | 'dawn';

export type SkyMode = 'clock' | 'always_day';

export interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export interface SkyPhaseConfig {
  readonly id: SkyPhaseId;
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
  readonly isAlwaysDay: boolean;
}

/** 24 real visible minutes = 1,440,000 ms */
export const DAY_CYCLE_DURATION_MS = 24 * 60 * 1000;

/** Strict visual safety cap: night darkness never exceeds 60% */
export const MAX_SKY_DARKNESS = 0.6;

/** Smoothstep transition duration at the tail of each phase */
export const PHASE_TRANSITION_WINDOW_MS = 18_000;

export const SKY_PHASE_ORDER: readonly SkyPhaseId[] = [
  'morning',
  'afternoon',
  'dusk',
  'evening',
  'night',
  'dawn',
] as const;

export const SKY_PHASES: readonly SkyPhaseConfig[] = Object.freeze([
  Object.freeze({
    id: 'morning',
    durationMs: 288_000, // 4.8m
    startMs: 0,
    endMs: 288_000,
    darkness: 0.0,
    tintRgb: Object.freeze({ r: 255, g: 255, b: 255 }),
    tintAlpha: 0.0,
    lightFactor: 0.0,
    skyGradientTop: '#dbeafe',
    skyGradientBottom: '#f0f9ff',
  }),
  Object.freeze({
    id: 'afternoon',
    durationMs: 288_000, // 4.8m
    startMs: 288_000,
    endMs: 576_000,
    darkness: 0.05,
    tintRgb: Object.freeze({ r: 245, g: 158, b: 11 }),
    tintAlpha: 0.06,
    lightFactor: 0.0,
    skyGradientTop: '#bae6fd',
    skyGradientBottom: '#fef3c7',
  }),
  Object.freeze({
    id: 'dusk',
    durationMs: 144_000, // 2.4m
    startMs: 576_000,
    endMs: 720_000,
    darkness: 0.25,
    tintRgb: Object.freeze({ r: 234, g: 88, b: 12 }),
    tintAlpha: 0.14,
    lightFactor: 0.55,
    skyGradientTop: '#7c3aed',
    skyGradientBottom: '#ea580c',
  }),
  Object.freeze({
    id: 'evening',
    durationMs: 192_000, // 3.2m
    startMs: 720_000,
    endMs: 912_000,
    darkness: 0.45,
    tintRgb: Object.freeze({ r: 30, g: 58, b: 138 }),
    tintAlpha: 0.22,
    lightFactor: 0.85,
    skyGradientTop: '#1e1b4b',
    skyGradientBottom: '#1e3a8a',
  }),
  Object.freeze({
    id: 'night',
    durationMs: 384_000, // 6.4m
    startMs: 912_000,
    endMs: 1_296_000,
    darkness: 0.58,
    tintRgb: Object.freeze({ r: 11, g: 19, b: 43 }),
    tintAlpha: 0.28,
    lightFactor: 1.0,
    skyGradientTop: '#020617',
    skyGradientBottom: '#0f172a',
  }),
  Object.freeze({
    id: 'dawn',
    durationMs: 144_000, // 2.4m
    startMs: 1_296_000,
    endMs: 1_440_000,
    darkness: 0.25,
    tintRgb: Object.freeze({ r: 251, g: 113, b: 133 }),
    tintAlpha: 0.14,
    lightFactor: 0.35,
    skyGradientTop: '#4c1d95',
    skyGradientBottom: '#fb923c',
  }),
]);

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
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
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
 * Negative, NaN, or Infinity inputs safely fall back to 0 (morning).
 */
export function normalizeCycleMs(accumulatedMs: number): number {
  if (typeof accumulatedMs !== 'number' || !Number.isFinite(accumulatedMs) || accumulatedMs <= 0) {
    return 0;
  }
  return accumulatedMs % DAY_CYCLE_DURATION_MS;
}

/**
 * Returns a steady plateau timestamp (ms) for a target sky phase (for DevTools previews & tests).
 */
export function getPhaseAnchorMs(phase: SkyPhaseId): number {
  const cfg = SKY_PHASES.find((p) => p.id === phase) ?? SKY_PHASES[0];
  return cfg.startMs + Math.floor(cfg.durationMs * 0.35);
}

/**
 * Pure time-of-day resolver mapping accumulated visible ms into smooth sky atmosphere state.
 */
export function getTimeOfDay(accumulatedMs: number): SkyState {
  const wrappedMs = normalizeCycleMs(accumulatedMs);

  let phaseIdx = 0;
  for (let i = 0; i < SKY_PHASES.length; i += 1) {
    if (wrappedMs >= SKY_PHASES[i].startMs && wrappedMs < SKY_PHASES[i].endMs) {
      phaseIdx = i;
      break;
    }
  }

  const current = SKY_PHASES[phaseIdx];
  const next = SKY_PHASES[(phaseIdx + 1) % SKY_PHASES.length];
  const elapsedInPhase = wrappedMs - current.startMs;
  const progress = clamp01(elapsedInPhase / current.durationMs);
  const phaseRemainingMs = Math.max(0, current.endMs - wrappedMs);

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

  return {
    phase: current.id,
    nextPhase: next.id,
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
    isAlwaysDay: false,
  };
}

/**
 * Resolves final SkyState factoring in user's skyMode ('clock' vs 'always_day') and optional DevTools override.
 */
export function resolveSkyState(
  accumulatedMs: number,
  skyMode: SkyMode = 'clock',
  forcedPhase?: SkyPhaseId | null
): SkyState {
  if (forcedPhase) {
    return {
      ...getTimeOfDay(getPhaseAnchorMs(forcedPhase)),
      isAlwaysDay: false,
    };
  }
  if (skyMode === 'always_day') {
    const morning = getTimeOfDay(0);
    return {
      ...morning,
      isAlwaysDay: true,
    };
  }
  return getTimeOfDay(accumulatedMs);
}
