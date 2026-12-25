/**
 * Shared types for synthesized background ambience mixer (P9.1).
 * Designed with `sourceKind` so future Tier B streamed/bundled recordings
 * can plug into the same state, coordinator, and UI without breaking changes.
 */

export const AMBIENCE_KINDS = [
  'white',
  'pink',
  'brown',
  'rain',
  'wind',
  'ocean',
  'campfire',
  'fan',
] as const;

export type AmbienceKind = (typeof AMBIENCE_KINDS)[number];

export type AmbienceChannelSourceKind = 'synth' | 'stream';

export type AmbienceErrorCode =
  | 'context_unavailable'
  | 'autoplay_blocked'
  | 'suspended'
  | 'gen_error'
  | 'memory_limit'
  | 'unknown';

export type AmbienceContextState = 'running' | 'suspended' | 'closed' | 'unavailable';

export type AmbienceIntent = 'play' | 'mute_pause' | 'stop';

export interface AmbienceChannelConfig {
  on: boolean;
  /** Normalized per-channel gain 0..1 */
  volume: number;
}

export interface AmbienceState {
  enabled: boolean;
  /** Global ambience bus volume 0..1 (default 0.5) */
  masterVolume: number;
  channels: Record<AmbienceKind, AmbienceChannelConfig>;
  /** When true, ambience fades out during breaks/pauses and only sounds during active FOCUS */
  onlyWhileFocus: boolean;
  /** Optional deterministic seed for DSP generation */
  seed?: number;
  lastUpdatedAt: number;
  lastError?: string | null;
  lastErrorCode?: AmbienceErrorCode | null;
}

export interface AmbienceChannelSpec {
  readonly id: AmbienceKind;
  readonly sourceKind: AmbienceChannelSourceKind;
  /** Number of PCM channels: 1 (mono, auto-upmixed) or 2 (stereo decorrelated) */
  readonly channels: 1 | 2;
  /** Seamless loop length in seconds (>= 10 s) */
  readonly loopSeconds: number;
  /** Crossfade window at loop seam in seconds */
  readonly crossfadeSeconds: number;
  /** Target post-normalization RMS amplitude (perceptual balance across types) */
  readonly targetRms: number;
  /** Default UI channel slider value (0..1) */
  readonly defaultVolume: number;
  /** Fixed salt mixed with master seed for deterministic independent channels */
  readonly seedOffset: number;
  readonly labelKey: string;
}

export interface AmbienceQuickPreset {
  readonly id: 'rain_focus' | 'hearthside' | 'seashore' | 'quiet_office';
  readonly labelKey: string;
  readonly channels: Partial<Record<AmbienceKind, number>>;
}

export interface AmbienceStatusSnapshot {
  enabled: boolean;
  activeKinds: AmbienceKind[];
  mutedForSession: boolean;
  contextState: AmbienceContextState;
  bufferMemoryKB: number;
  genMsMax: number;
  masterVolume: number;
  lastErrorCode: AmbienceErrorCode | null;
}

export interface AmbienceDiagnosticSnapshot {
  readonly enabled: boolean;
  readonly activeCount: number;
  readonly activeKinds: readonly AmbienceKind[];
  readonly masterVolume: number;
  readonly contextState: AmbienceContextState;
  readonly bufferMemoryKB: number;
  readonly genMsMax: number;
  readonly lastErrorCode: AmbienceErrorCode | null;
}

export interface AmbienceStateResponseData {
  state: AmbienceState;
  status: AmbienceStatusSnapshot;
}

export type OffscreenAmbienceCommand =
  | {
      target: 'offscreen';
      action: 'AMBIENCE_SET_STATE';
      state: AmbienceState;
      mutedForSession?: boolean;
    }
  | { target: 'offscreen'; action: 'AMBIENCE_GET_STATUS' }
  | { target: 'offscreen'; action: 'AMBIENCE_STOP' };

export type OffscreenAmbienceEvent = {
  target: 'background';
  action: 'AMBIENCE_ERROR';
  code: AmbienceErrorCode;
  message?: string;
};
