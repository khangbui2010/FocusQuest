/**
 * Shared types for background ambience mixer (P9.1 synth + P9.2 Tier B real recordings).
 * `AMBIENCE_KINDS` and `AmbienceState` stay unchanged (no schema bump).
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

export type AmbienceChannelRuntimeSource = 'synth' | 'stream' | 'synth_fallback';

export type AmbienceAssetManifestStatus = 'ok' | 'cached' | 'unavailable';

export type AmbienceAssetErrorCode =
  | 'asset_fetch_failed'
  | 'asset_hash_mismatch'
  | 'asset_decode_failed'
  | 'asset_too_large'
  | 'manifest_invalid';

export type AmbienceAssetLicense =
  | 'CC0-1.0'
  | 'CC-BY-3.0'
  | 'CC-BY-4.0'
  | 'CC-BY-SA-3.0'
  | 'CC-BY-SA-4.0';

export interface AmbienceAssetLayer {
  readonly rate: number;
  readonly gain: number;
  readonly startOffsetSec: number;
}

export interface AmbienceAssetChannelEntry {
  readonly id: AmbienceKind;
  readonly file: string;
  readonly codec: 'ogg-opus';
  readonly channels: 1 | 2;
  readonly sampleRate: number;
  readonly loopStartSec: number;
  readonly loopEndSec: number;
  readonly fileDurationSec: number;
  readonly bytes: number;
  readonly sha256: string;
  readonly layers: readonly AmbienceAssetLayer[];
  readonly title: string;
  readonly creator: string;
  readonly license: AmbienceAssetLicense;
  readonly licenseUrl: string;
  readonly sourceUrl: string;
  readonly modified: boolean;
  readonly attribution: string;
}

export interface AmbienceAssetManifest {
  readonly schemaVersion: 1;
  readonly assetVersion: string;
  readonly channels: readonly AmbienceAssetChannelEntry[];
}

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
  /** P9.2 Tier B runtime diagnostics (privacy-safe enums/numbers only). */
  assetManifest?: AmbienceAssetManifestStatus;
  assetVersion?: string | null;
  decodedBytes?: number;
  channelSources?: Partial<Record<AmbienceKind, AmbienceChannelRuntimeSource>>;
  channelErrors?: Partial<Record<AmbienceKind, AmbienceAssetErrorCode>>;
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
  readonly assetManifest?: AmbienceAssetManifestStatus;
  readonly assetVersion?: string | null;
  readonly decodedBytes?: number;
  readonly channelSources?: Partial<Record<AmbienceKind, AmbienceChannelRuntimeSource>>;
  readonly channelErrors?: Partial<Record<AmbienceKind, AmbienceAssetErrorCode>>;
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
