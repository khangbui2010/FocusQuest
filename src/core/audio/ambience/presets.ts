/**
 * Ambience channel specs, quick presets, state sanitization, validation, and session intent rules (P9.1).
 *
 * Memory budget math (P9.2 Tier B — 3 streamed + 5 synth active simultaneously):
 *   - 3 streamed mono 48 kHz float32 buffers (one decoded AudioBuffer per channel, shared across layers):
 *       * rain     (11.0663 s × 48,000 × 4 B) ≈  2,124,730 B ( 2.03 MiB)
 *       * wind     (49.0000 s × 48,000 × 4 B) ≈  9,408,000 B ( 8.97 MiB)
 *       * campfire (12.9000 s × 48,000 × 4 B) ≈  2,476,800 B ( 2.36 MiB)
 *       Subtotal streamed = 14,009,530 B (13.36 MiB)
 *   - 5 synth buffers @ 44,100 Hz float32:
 *       * white/pink/brown/fan (4 × 10 s mono) = 7,056,000 B ( 6.73 MiB)
 *       * ocean (12 s stereo)                  = 4,233,600 B ( 4.04 MiB)
 *       Subtotal synth    = 11,289,600 B (10.77 MiB)
 *   - Simultaneous 8-channel total ≈ 25,299,130 B (24.13 MiB) — exceeds 24 MiB by 0.13 MiB!
 *   - Cap set to 32 MiB (33,554,432 B) leaving +7.87 MiB headroom for Opus padding / future ocean stream.
 */

import {
  AMBIENCE_KINDS,
  AmbienceChannelConfig,
  AmbienceChannelSpec,
  AmbienceErrorCode,
  AmbienceIntent,
  AmbienceKind,
  AmbienceQuickPreset,
  AmbienceState,
} from '../../../types/ambience.ts';
import type { SessionSnapshot } from '../../../types/session.ts';

export const AMBIENCE_DEFAULT_SAMPLE_RATE = 44_100;
export const AMBIENCE_DEFAULT_SEED = 20260901;
export const AMBIENCE_DEFAULT_MASTER_VOLUME = 0.5;
/** Hard peak ceiling: -1.0 dBFS = 10^(-1/20) */
export const AMBIENCE_PEAK_CEILING = 0.89125;
/** Hard total PCM buffer ceiling: 32 MiB (covers 3 streamed 48 kHz + 5 synth channels = ~24.13 MiB + headroom) */
export const AMBIENCE_MAX_BUFFER_MEMORY_BYTES = 32 * 1024 * 1024;
/** Fade duration for smooth click-free transitions */
export const AMBIENCE_FADE_IN_SEC = 0.45;
export const AMBIENCE_FADE_OUT_SEC = 0.45;
export const AMBIENCE_VOLUME_RAMP_SEC = 0.06;

const AMBIENCE_KIND_SET: ReadonlySet<string> = new Set(AMBIENCE_KINDS);

const AMBIENCE_ERROR_CODES: ReadonlySet<string> = new Set<AmbienceErrorCode>([
  'context_unavailable',
  'autoplay_blocked',
  'suspended',
  'gen_error',
  'memory_limit',
  'unknown',
]);

/**
 * Perceptual loudness note:
 * White noise sounds noticeably brighter/harsher than brown/ocean at equal RMS,
 * so targetRms is perceptually balanced while keeping peaks strictly <= -1 dBFS.
 */
export const AMBIENCE_CHANNEL_SPECS: Readonly<Record<AmbienceKind, AmbienceChannelSpec>> =
  Object.freeze({
    white: {
      id: 'white',
      sourceKind: 'synth',
      channels: 1,
      loopSeconds: 10,
      crossfadeSeconds: 0.35,
      targetRms: 0.11,
      defaultVolume: 0.35,
      seedOffset: 101,
      labelKey: 'ambience.kind.white',
    },
    pink: {
      id: 'pink',
      sourceKind: 'synth',
      channels: 1,
      loopSeconds: 10,
      crossfadeSeconds: 0.35,
      targetRms: 0.14,
      defaultVolume: 0.45,
      seedOffset: 202,
      labelKey: 'ambience.kind.pink',
    },
    brown: {
      id: 'brown',
      sourceKind: 'synth',
      channels: 1,
      loopSeconds: 10,
      crossfadeSeconds: 0.4,
      targetRms: 0.17,
      defaultVolume: 0.55,
      seedOffset: 303,
      labelKey: 'ambience.kind.brown',
    },
    rain: {
      id: 'rain',
      sourceKind: 'stream',
      channels: 2,
      loopSeconds: 12,
      crossfadeSeconds: 0.5,
      targetRms: 0.14,
      defaultVolume: 0.55,
      seedOffset: 404,
      labelKey: 'ambience.kind.rain',
    },
    wind: {
      id: 'wind',
      sourceKind: 'stream',
      channels: 2,
      loopSeconds: 12,
      crossfadeSeconds: 0.5,
      targetRms: 0.15,
      defaultVolume: 0.45,
      seedOffset: 505,
      labelKey: 'ambience.kind.wind',
    },
    ocean: {
      id: 'ocean',
      sourceKind: 'synth',
      channels: 2,
      loopSeconds: 12,
      crossfadeSeconds: 0.6,
      targetRms: 0.16,
      defaultVolume: 0.55,
      seedOffset: 606,
      labelKey: 'ambience.kind.ocean',
    },
    campfire: {
      id: 'campfire',
      sourceKind: 'stream',
      channels: 2,
      loopSeconds: 12,
      crossfadeSeconds: 0.45,
      targetRms: 0.15,
      defaultVolume: 0.55,
      seedOffset: 707,
      labelKey: 'ambience.kind.campfire',
    },
    fan: {
      id: 'fan',
      sourceKind: 'synth',
      channels: 1,
      loopSeconds: 10,
      crossfadeSeconds: 0.4,
      targetRms: 0.15,
      defaultVolume: 0.5,
      seedOffset: 808,
      labelKey: 'ambience.kind.fan',
    },
  });

export const AMBIENCE_QUICK_PRESETS: readonly AmbienceQuickPreset[] = Object.freeze([
  {
    id: 'rain_focus',
    labelKey: 'ambience.preset.rainFocus',
    channels: { rain: 0.65, brown: 0.3 },
  },
  {
    id: 'hearthside',
    labelKey: 'ambience.preset.hearthside',
    channels: { campfire: 0.7, wind: 0.25 },
  },
  {
    id: 'seashore',
    labelKey: 'ambience.preset.seashore',
    channels: { ocean: 0.7, wind: 0.3 },
  },
  {
    id: 'quiet_office',
    labelKey: 'ambience.preset.quietOffice',
    channels: { fan: 0.55, pink: 0.25 },
  },
]);

export function isAmbienceKind(value: unknown): value is AmbienceKind {
  return typeof value === 'string' && AMBIENCE_KIND_SET.has(value);
}

export function isAmbienceErrorCode(value: unknown): value is AmbienceErrorCode {
  return typeof value === 'string' && AMBIENCE_ERROR_CODES.has(value);
}

export function estimateAmbienceBufferBytes(
  kind: AmbienceKind,
  sampleRate: number = AMBIENCE_DEFAULT_SAMPLE_RATE,
  loopSecondsOverride?: number
): number {
  const spec = AMBIENCE_CHANNEL_SPECS[kind];
  const duration = loopSecondsOverride ?? spec.loopSeconds;
  const frames = Math.max(1, Math.round(duration * sampleRate));
  return frames * spec.channels * 4;
}

export function clampAmbienceVolume(value: number, fallback: number = 0.5): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

export function createDefaultAmbienceChannels(): Record<AmbienceKind, AmbienceChannelConfig> {
  const channels = {} as Record<AmbienceKind, AmbienceChannelConfig>;
  for (const kind of AMBIENCE_KINDS) {
    channels[kind] = {
      on: false,
      volume: AMBIENCE_CHANNEL_SPECS[kind].defaultVolume,
    };
  }
  return channels;
}

export function createDefaultAmbienceState(nowMs: number = 0): AmbienceState {
  return {
    enabled: false,
    masterVolume: AMBIENCE_DEFAULT_MASTER_VOLUME,
    channels: createDefaultAmbienceChannels(),
    onlyWhileFocus: false,
    seed: AMBIENCE_DEFAULT_SEED,
    lastUpdatedAt: nowMs,
    lastError: null,
    lastErrorCode: null,
  };
}

export function getActiveAmbienceKinds(state: Pick<AmbienceState, 'enabled' | 'channels'>): AmbienceKind[] {
  if (!state.enabled) return [];
  const active: AmbienceKind[] = [];
  for (const kind of AMBIENCE_KINDS) {
    const ch = state.channels[kind];
    if (ch?.on && ch.volume > 0) {
      active.push(kind);
    }
  }
  return active;
}

export function isAmbienceActivelyNeeded(state: Pick<AmbienceState, 'enabled' | 'channels'>): boolean {
  if (!state.enabled) return false;
  return AMBIENCE_KINDS.some((kind) => Boolean(state.channels[kind]?.on));
}

export function applyAmbienceQuickPreset(
  current: AmbienceState,
  presetId: AmbienceQuickPreset['id'],
  nowMs: number = Date.now()
): AmbienceState {
  const preset = AMBIENCE_QUICK_PRESETS.find((p) => p.id === presetId);
  if (!preset) return current;

  const channels = createDefaultAmbienceChannels();
  for (const kind of AMBIENCE_KINDS) {
    const presetVol = preset.channels[kind];
    if (typeof presetVol === 'number' && presetVol > 0) {
      channels[kind] = {
        on: true,
        volume: clampAmbienceVolume(presetVol, AMBIENCE_CHANNEL_SPECS[kind].defaultVolume),
      };
    } else {
      channels[kind] = {
        on: false,
        volume: current.channels[kind]?.volume ?? AMBIENCE_CHANNEL_SPECS[kind].defaultVolume,
      };
    }
  }

  return {
    ...current,
    enabled: true,
    channels,
    lastUpdatedAt: nowMs,
    lastError: null,
    lastErrorCode: null,
  };
}

export function sanitizeAmbienceState(raw: unknown, nowMs: number = 0): AmbienceState {
  const defaults = createDefaultAmbienceState(nowMs);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }

  const obj = raw as Record<string, unknown>;
  const rawChannels =
    obj.channels && typeof obj.channels === 'object' && !Array.isArray(obj.channels)
      ? (obj.channels as Record<string, unknown>)
      : {};

  const channels = createDefaultAmbienceChannels();
  for (const kind of AMBIENCE_KINDS) {
    const entry = rawChannels[kind];
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const chObj = entry as Record<string, unknown>;
      channels[kind] = {
        on: chObj.on === true,
        volume: clampAmbienceVolume(
          chObj.volume as number,
          AMBIENCE_CHANNEL_SPECS[kind].defaultVolume
        ),
      };
    }
  }

  const rawSeed = obj.seed;
  const seed =
    typeof rawSeed === 'number' && Number.isInteger(rawSeed) && rawSeed > 0
      ? rawSeed
      : AMBIENCE_DEFAULT_SEED;

  return {
    enabled: obj.enabled === true,
    masterVolume: clampAmbienceVolume(
      obj.masterVolume as number,
      AMBIENCE_DEFAULT_MASTER_VOLUME
    ),
    channels,
    onlyWhileFocus: obj.onlyWhileFocus === true,
    seed,
    lastUpdatedAt:
      typeof obj.lastUpdatedAt === 'number' && Number.isFinite(obj.lastUpdatedAt)
        ? obj.lastUpdatedAt
        : nowMs,
    lastError: typeof obj.lastError === 'string' ? obj.lastError.slice(0, 240) : null,
    lastErrorCode: isAmbienceErrorCode(obj.lastErrorCode) ? obj.lastErrorCode : null,
  };
}

/**
 * Strict payload validator used by MessageHandler & offscreen command handler.
 * Rejects unknown channel kinds, non-boolean flags, non-finite or out-of-range volumes.
 */
export function validateAmbienceStatePayload(
  raw: unknown
): { valid: true; state: AmbienceState } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Ambience state payload must be an object.' };
  }
  const obj = raw as Record<string, unknown>;

  if (typeof obj.enabled !== 'boolean') {
    return { valid: false, error: 'Ambience enabled must be a boolean.' };
  }
  if (
    typeof obj.masterVolume !== 'number' ||
    !Number.isFinite(obj.masterVolume) ||
    obj.masterVolume < 0 ||
    obj.masterVolume > 1
  ) {
    return { valid: false, error: 'Ambience masterVolume must be between 0 and 1.' };
  }
  if (obj.onlyWhileFocus !== undefined && typeof obj.onlyWhileFocus !== 'boolean') {
    return { valid: false, error: 'Ambience onlyWhileFocus must be a boolean.' };
  }
  if (
    obj.seed !== undefined &&
    (typeof obj.seed !== 'number' || !Number.isInteger(obj.seed) || obj.seed <= 0)
  ) {
    return { valid: false, error: 'Ambience seed must be a positive integer.' };
  }
  if (!obj.channels || typeof obj.channels !== 'object' || Array.isArray(obj.channels)) {
    return { valid: false, error: 'Ambience channels must be an object.' };
  }

  const rawChannels = obj.channels as Record<string, unknown>;
  for (const key of Object.keys(rawChannels)) {
    if (!isAmbienceKind(key)) {
      return { valid: false, error: `Unknown ambience channel kind: ${key}.` };
    }
    const entry = rawChannels[key];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { valid: false, error: `Ambience channel '${key}' must be an object.` };
    }
    const chObj = entry as Record<string, unknown>;
    if (typeof chObj.on !== 'boolean') {
      return { valid: false, error: `Ambience channel '${key}.on' must be a boolean.` };
    }
    if (
      typeof chObj.volume !== 'number' ||
      !Number.isFinite(chObj.volume) ||
      chObj.volume < 0 ||
      chObj.volume > 1
    ) {
      return { valid: false, error: `Ambience channel '${key}.volume' must be between 0 and 1.` };
    }
  }

  return {
    valid: true,
    state: sanitizeAmbienceState(raw, Date.now()),
  };
}

/**
 * Pure session-lifecycle intent derivation matching MusicCoordinator's rule by default:
 * - No session / IDLE / COMPLETED / ABANDONED / INTERRUPTED -> 'stop'
 * - onlyWhileFocus=false (default): RUNNING (Focus/Break) & PAUSED -> 'play'
 * - onlyWhileFocus=true:
 *     * RUNNING in FOCUS (or non-Pomodoro RUNNING) -> 'play'
 *     * RUNNING in SHORT_BREAK/LONG_BREAK, or PAUSED -> 'mute_pause' (fades out softly without discarding toggles)
 */
export function deriveAmbienceIntent(
  snapshot: SessionSnapshot | null | undefined,
  onlyWhileFocus: boolean
): AmbienceIntent {
  if (!snapshot) {
    return 'stop';
  }
  if (snapshot.status !== 'RUNNING' && snapshot.status !== 'PAUSED') {
    return 'stop';
  }
  if (!onlyWhileFocus) {
    return 'play';
  }
  if (snapshot.status === 'PAUSED') {
    return 'mute_pause';
  }
  const phase = snapshot.pomodoroState?.currentPhase;
  if (phase && phase !== 'FOCUS') {
    return 'mute_pause';
  }
  return 'play';
}
