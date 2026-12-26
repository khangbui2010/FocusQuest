/**
 * Web Audio mixing graph for background ambience (P9.1 synth + P9.2 Tier B real recordings).
 *
 * Graph topology:
 *   Streamed (1..3 layers sharing 1 decoded AudioBuffer):
 *     [AudioBufferSourceNode (loop/loopStart/loopEnd/rate)] -> [Layer GainNode] ─┐
 *   Synthesized / fallback:                                                        ├──> [Channel GainNode] -> [Master GainNode] -> [DynamicsCompressorNode] -> [destination]
 *     [AudioBufferSourceNode (loop)] ──────────────────────────────────────────────┘
 *
 * Lofi music continues to play through `<audio id="lofi-audio">` untouched.
 * All Web Audio and asset-loading interfaces are abstracted so Node.js unit tests
 * can drive this controller directly with fakes and zero network access.
 */

import {
  AMBIENCE_KINDS,
  AmbienceAssetErrorCode,
  AmbienceChannelRuntimeSource,
  AmbienceContextState,
  AmbienceErrorCode,
  AmbienceKind,
  AmbienceState,
  AmbienceStatusSnapshot,
  OffscreenAmbienceCommand,
  OffscreenAmbienceEvent,
} from '../types/ambience.ts';
import {
  AMBIENCE_CHANNEL_SPECS,
  AMBIENCE_DEFAULT_SAMPLE_RATE,
  AMBIENCE_FADE_IN_SEC,
  AMBIENCE_FADE_OUT_SEC,
  AMBIENCE_MAX_BUFFER_MEMORY_BYTES,
  AMBIENCE_PEAK_CEILING,
  AMBIENCE_VOLUME_RAMP_SEC,
  AmbienceAssetLoader,
  clampAmbienceVolume,
  createAmbienceAssetLoader,
  createDefaultAmbienceState,
  estimateAmbienceBufferBytes,
  generateAmbienceBufferAsync,
  GeneratedAmbienceBuffer,
  getActiveAmbienceKinds,
  sanitizeAmbienceState,
} from '../core/audio/ambience/index.ts';

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, startTime: number): void;
  linearRampToValueAtTime(value: number, endTime: number): void;
  setTargetAtTime?(target: number, startTime: number, timeConstant: number): void;
  cancelScheduledValues?(cancelTime: number): void;
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): void;
  disconnect(): void;
}

export interface GainNodeLike extends AudioNodeLike {
  readonly gain: AudioParamLike;
}

export interface DynamicsCompressorNodeLike extends AudioNodeLike {
  readonly threshold: AudioParamLike;
  readonly knee: AudioParamLike;
  readonly ratio: AudioParamLike;
  readonly attack: AudioParamLike;
  readonly release: AudioParamLike;
}

export interface AudioBufferLike {
  readonly numberOfChannels: number;
  readonly length: number;
  readonly sampleRate: number;
  copyToChannel?(source: Float32Array, channelNumber: number, bufferOffset?: number): void;
  getChannelData(channel: number): Float32Array;
}

export interface AudioBufferSourceNodeLike extends AudioNodeLike {
  buffer: AudioBufferLike | null;
  loop: boolean;
  loopStart?: number;
  loopEnd?: number;
  playbackRate?: AudioParamLike;
  start(when?: number, offset?: number): void;
  stop(when?: number): void;
}

export interface AudioContextLike {
  readonly state: 'running' | 'suspended' | 'closed';
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: AudioNodeLike;
  createBuffer(numberOfChannels: number, length: number, sampleRate: number): AudioBufferLike;
  createBufferSource(): AudioBufferSourceNodeLike;
  createGain(): GainNodeLike;
  createDynamicsCompressor(): DynamicsCompressorNodeLike;
  decodeAudioData?(audioData: ArrayBuffer): Promise<AudioBufferLike>;
  resume(): Promise<void>;
  close(): Promise<void>;
}

export interface AmbienceEngineOptions {
  readonly createAudioContext?: () => AudioContextLike | null;
  readonly assetLoader?: AmbienceAssetLoader;
  readonly generateBuffer?: (
    kind: AmbienceKind,
    seed: number,
    sampleRate: number
  ) => Promise<GeneratedAmbienceBuffer>;
  readonly sampleRate?: number;
  readonly maxBufferMemoryBytes?: number;
  readonly fadeInSec?: number;
  readonly fadeOutSec?: number;
  readonly volumeRampSec?: number;
  readonly onEvent?: (event: OffscreenAmbienceEvent) => void;
  /** Optional hook so tests can fire fade cleanup immediately */
  readonly scheduleCleanup?: (fn: () => void, delayMs: number) => () => void;
}

export interface AmbienceCommandResult {
  success: boolean;
  data?: AmbienceStatusSnapshot;
  error?: string;
  code?: AmbienceErrorCode;
}

export interface AmbienceAudioEngine {
  handleCommand(command: OffscreenAmbienceCommand): Promise<AmbienceCommandResult>;
  getStatus(): AmbienceStatusSnapshot;
  dispose(): void;
}

interface ActiveChannelHandle {
  kind: AmbienceKind;
  runtimeSource: AmbienceChannelRuntimeSource;
  sources: AudioBufferSourceNodeLike[];
  layerGains: GainNodeLike[];
  gain: GainNodeLike;
  bufferBytes: number;
  buffer: AudioBufferLike | null;
  seed: number;
  cleanupCancel: (() => void) | null;
  stopping: boolean;
}

function defaultCreateAudioContext(): AudioContextLike | null {
  if (typeof globalThis === 'undefined') return null;
  const Ctor = (
    globalThis as unknown as {
      AudioContext?: new () => AudioContextLike;
      webkitAudioContext?: new () => AudioContextLike;
    }
  ).AudioContext ??
    (
      globalThis as unknown as {
        webkitAudioContext?: new () => AudioContextLike;
      }
    ).webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

function defaultScheduleCleanup(fn: () => void, delayMs: number): () => void {
  const timer = setTimeout(fn, Math.max(0, Math.round(delayMs)));
  return () => clearTimeout(timer);
}

function classifyAmbienceError(err: unknown): AmbienceErrorCode {
  if (err && typeof err === 'object') {
    const name = String((err as { name?: string }).name ?? '');
    const msg = String((err as { message?: string }).message ?? '').toLowerCase();
    if (name === 'NotAllowedError' || msg.includes('autoplay') || msg.includes('gesture')) {
      return 'autoplay_blocked';
    }
    if (msg.includes('memory')) {
      return 'memory_limit';
    }
    if (msg.includes('suspend')) {
      return 'suspended';
    }
  }
  return 'unknown';
}

function rampGain(
  param: AudioParamLike,
  target: number,
  now: number,
  durationSec: number
): void {
  const safeTarget = Math.max(0, Math.min(1, Number.isFinite(target) ? target : 0));
  try {
    param.cancelScheduledValues?.(now);
    const current = Number.isFinite(param.value) ? param.value : 0;
    param.setValueAtTime(current, now);
    if (durationSec <= 0.001) {
      param.setValueAtTime(safeTarget, now);
    } else {
      param.linearRampToValueAtTime(safeTarget, now + durationSec);
    }
  } catch {
    param.value = safeTarget;
  }
}

export function createAmbienceAudioEngine(options: AmbienceEngineOptions = {}): AmbienceAudioEngine {
  const createCtx = options.createAudioContext ?? defaultCreateAudioContext;
  const maxMemoryBytes = options.maxBufferMemoryBytes ?? AMBIENCE_MAX_BUFFER_MEMORY_BYTES;
  const sampleRate = options.sampleRate ?? AMBIENCE_DEFAULT_SAMPLE_RATE;
  const fadeInSec = options.fadeInSec ?? AMBIENCE_FADE_IN_SEC;
  const fadeOutSec = options.fadeOutSec ?? AMBIENCE_FADE_OUT_SEC;
  const volumeRampSec = options.volumeRampSec ?? AMBIENCE_VOLUME_RAMP_SEC;
  const scheduleCleanup = options.scheduleCleanup ?? defaultScheduleCleanup;
  const generateBuffer =
    options.generateBuffer ??
    ((kind: AmbienceKind, seed: number, sr: number) =>
      generateAmbienceBufferAsync(kind, { seed, sampleRate: sr }));

  const assetLoader = options.assetLoader ?? createAmbienceAssetLoader();

  let ctx: AudioContextLike | null = null;
  let masterGain: GainNodeLike | null = null;
  let limiter: DynamicsCompressorNodeLike | null = null;
  let currentState: AmbienceState = createDefaultAmbienceState();
  let mutedForSession = false;
  let lastErrorCode: AmbienceErrorCode | null = null;
  let genMsMax = 0;
  let stateGeneration = 0;

  const activeHandles = new Map<AmbienceKind, ActiveChannelHandle>();
  const channelSources: Partial<Record<AmbienceKind, AmbienceChannelRuntimeSource>> = {};
  const channelErrors: Partial<Record<AmbienceKind, AmbienceAssetErrorCode>> = {};

  const emitError = (code: AmbienceErrorCode, message: string) => {
    lastErrorCode = code;
    options.onEvent?.({
      target: 'background',
      action: 'AMBIENCE_ERROR',
      code,
      message,
    });
  };

  const getTotalBufferBytes = (): number => {
    let total = 0;
    for (const handle of activeHandles.values()) {
      total += handle.bufferBytes;
    }
    return total;
  };

  const getDecodedStreamBytes = (): number => {
    let total = 0;
    for (const handle of activeHandles.values()) {
      if (handle.runtimeSource === 'stream') {
        total += handle.bufferBytes;
      }
    }
    return total;
  };

  const getContextState = (): AmbienceContextState => {
    if (!ctx) return 'unavailable';
    if (ctx.state === 'running' || ctx.state === 'suspended' || ctx.state === 'closed') {
      return ctx.state;
    }
    return 'unavailable';
  };

  const getStatus = (): AmbienceStatusSnapshot => {
    const manifestStatus = assetLoader.getManifestStatus();
    return {
      enabled: currentState.enabled,
      activeKinds: [...activeHandles.entries()]
        .filter(([, h]) => !h.stopping)
        .map(([kind]) => kind),
      mutedForSession,
      contextState: getContextState(),
      bufferMemoryKB: Math.round(getTotalBufferBytes() / 1024),
      genMsMax: Math.round(genMsMax * 100) / 100,
      masterVolume: Math.round(currentState.masterVolume * 100) / 100,
      lastErrorCode,
      assetManifest: manifestStatus.status,
      assetVersion: manifestStatus.version,
      decodedBytes: getDecodedStreamBytes(),
      channelSources: { ...channelSources },
      channelErrors: { ...channelErrors },
    };
  };

  const ensureGraph = async (): Promise<AudioContextLike | null> => {
    if (!ctx || ctx.state === 'closed') {
      const created = createCtx();
      if (!created) {
        emitError('context_unavailable', 'Web Audio AudioContext is unavailable in this environment.');
        return null;
      }
      ctx = created;
      masterGain = ctx.createGain();
      limiter = ctx.createDynamicsCompressor();
      limiter.threshold.setValueAtTime(-6, ctx.currentTime);
      limiter.knee.setValueAtTime(6, ctx.currentTime);
      limiter.ratio.setValueAtTime(12, ctx.currentTime);
      limiter.attack.setValueAtTime(0.003, ctx.currentTime);
      limiter.release.setValueAtTime(0.15, ctx.currentTime);
      masterGain.gain.setValueAtTime(0, ctx.currentTime);
      masterGain.connect(limiter);
      limiter.connect(ctx.destination);
    }

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch (err) {
        const code = classifyAmbienceError(err);
        emitError(
          code === 'unknown' ? 'suspended' : code,
          err instanceof Error ? err.message : 'Unable to resume AudioContext.'
        );
        return null;
      }
      if (ctx.state === 'suspended') {
        emitError('suspended', 'AudioContext remained suspended after resume().');
        return null;
      }
    }

    return ctx;
  };

  const destroyHandleImmediate = (kind: AmbienceKind, handle: ActiveChannelHandle): void => {
    if (handle.cleanupCancel) {
      handle.cleanupCancel();
      handle.cleanupCancel = null;
    }
    for (const source of handle.sources) {
      try {
        source.stop(0);
      } catch {
        // Source may already be stopped
      }
      try {
        source.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      source.buffer = null;
    }
    for (const layerGain of handle.layerGains) {
      try {
        layerGain.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
    try {
      handle.gain.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    handle.sources = [];
    handle.layerGains = [];
    handle.buffer = null;
    handle.bufferBytes = 0;
    if (activeHandles.get(kind) === handle) {
      activeHandles.delete(kind);
    }
  };

  const stopChannelWithFade = (kind: AmbienceKind, immediate: boolean = false): void => {
    const handle = activeHandles.get(kind);
    if (!handle) return;
    if (immediate || !ctx || ctx.state === 'closed') {
      destroyHandleImmediate(kind, handle);
      return;
    }
    if (handle.stopping) return;
    handle.stopping = true;
    rampGain(handle.gain.gain, 0, ctx.currentTime, fadeOutSec);
    handle.cleanupCancel = scheduleCleanup(() => {
      destroyHandleImmediate(kind, handle);
    }, Math.ceil(fadeOutSec * 1000) + 40);
  };

  const teardownContext = async (): Promise<void> => {
    for (const [kind, handle] of [...activeHandles.entries()]) {
      destroyHandleImmediate(kind, handle);
    }
    if (masterGain) {
      try {
        masterGain.disconnect();
      } catch {
        // Ignore
      }
      masterGain = null;
    }
    if (limiter) {
      try {
        limiter.disconnect();
      } catch {
        // Ignore
      }
      limiter = null;
    }
    if (ctx) {
      const toClose = ctx;
      ctx = null;
      try {
        if (toClose.state !== 'closed') {
          await toClose.close();
        }
      } catch {
        // Ignore close errors
      }
    }
  };

  const applyState = async (nextState: AmbienceState, nextMutedForSession: boolean): Promise<AmbienceCommandResult> => {
    const gen = ++stateGeneration;
    currentState = sanitizeAmbienceState(nextState, Date.now());
    mutedForSession = nextMutedForSession;

    const desiredKinds = mutedForSession ? [] : getActiveAmbienceKinds(currentState);
    if (!currentState.enabled || desiredKinds.length === 0) {
      // Fade out active channels when muted for session (keep AudioContext closed if disabled entirely)
      if (!currentState.enabled || !mutedForSession) {
        if (ctx && activeHandles.size > 0 && mutedForSession) {
          for (const kind of [...activeHandles.keys()]) {
            stopChannelWithFade(kind, false);
          }
          if (masterGain) {
            rampGain(masterGain.gain, 0, ctx.currentTime, fadeOutSec);
          }
          lastErrorCode = null;
          return { success: true, data: getStatus() };
        }
        await teardownContext();
      } else if (ctx && masterGain) {
        for (const kind of [...activeHandles.keys()]) {
          stopChannelWithFade(kind, false);
        }
        rampGain(masterGain.gain, 0, ctx.currentTime, fadeOutSec);
      }
      lastErrorCode = null;
      return { success: true, data: getStatus() };
    }

    const activeCtx = await ensureGraph();
    if (!activeCtx || !masterGain || gen !== stateGeneration) {
      if (!activeCtx) {
        return {
          success: false,
          error: 'AudioContext unavailable or suspended.',
          code: lastErrorCode ?? 'context_unavailable',
          data: getStatus(),
        };
      }
      return { success: true, data: getStatus() };
    }

    lastErrorCode = null;
    const targetMaster = clampAmbienceVolume(currentState.masterVolume, 0.5) * AMBIENCE_PEAK_CEILING;
    rampGain(masterGain.gain, targetMaster, activeCtx.currentTime, volumeRampSec);

    const desiredSet = new Set<AmbienceKind>(desiredKinds);

    // 1. Fade out channels that were disabled
    for (const kind of AMBIENCE_KINDS) {
      if (!desiredSet.has(kind) && activeHandles.has(kind)) {
        stopChannelWithFade(kind, false);
      }
    }

    // 2. Update running channels or lazily synthesize newly enabled ones
    const seed = currentState.seed ?? 20260901;
    for (const kind of desiredKinds) {
      if (gen !== stateGeneration) {
        return { success: true, data: getStatus() };
      }
      const targetVol = clampAmbienceVolume(currentState.channels[kind].volume, 0.5);
      const existing = activeHandles.get(kind);
      if (existing && existing.seed === seed) {
        if (existing.stopping) {
          existing.stopping = false;
          if (existing.cleanupCancel) {
            existing.cleanupCancel();
            existing.cleanupCancel = null;
          }
          rampGain(existing.gain.gain, targetVol, activeCtx.currentTime, fadeInSec);
        } else {
          rampGain(existing.gain.gain, targetVol, activeCtx.currentTime, volumeRampSec);
        }
        continue;
      }

      if (existing) {
        destroyHandleImmediate(kind, existing);
      }

      const spec = AMBIENCE_CHANNEL_SPECS[kind];
      const shouldTryStream =
        spec.sourceKind === 'stream' ||
        kind === 'ocean' ||
        assetLoader.getChannelEntry(kind) !== null;
      let fellBackToSynth = false;

      if (shouldTryStream) {
        let assetResult;
        try {
          assetResult = await assetLoader.loadChannelAsset(kind);
        } catch {
          assetResult = {
            ok: false,
            bytes: null,
            entry: null,
            fromCache: false,
            errorCode: 'asset_fetch_failed' as AmbienceAssetErrorCode,
          };
        }

        if (gen !== stateGeneration || !ctx || ctx.state === 'closed' || !masterGain) {
          return { success: true, data: getStatus() };
        }

        if (assetResult.ok && assetResult.bytes && assetResult.entry) {
          const entry = assetResult.entry;
          if (typeof activeCtx.decodeAudioData === 'function') {
            let decoded: AudioBufferLike | null = null;
            try {
              decoded = await activeCtx.decodeAudioData(assetResult.bytes);
            } catch {
              channelErrors[kind] = 'asset_decode_failed';
              fellBackToSynth = true;
            }

            if (gen !== stateGeneration || !ctx || ctx !== activeCtx || !masterGain) {
              return { success: true, data: getStatus() };
            }

            if (decoded) {
              const decodedBytes = Math.max(0, decoded.length * decoded.numberOfChannels * 4);
              if (getTotalBufferBytes() + decodedBytes > maxMemoryBytes) {
                emitError(
                  'memory_limit',
                  `Ambience buffer memory cap (${Math.round(maxMemoryBytes / 1024 / 1024)} MB) reached.`
                );
                continue;
              }

              const gain = activeCtx.createGain();
              gain.gain.setValueAtTime(0, activeCtx.currentTime);
              rampGain(gain.gain, targetVol, activeCtx.currentTime, fadeInSec);
              gain.connect(masterGain);

              const sources: AudioBufferSourceNodeLike[] = [];
              const layerGains: GainNodeLike[] = [];

              for (const layer of entry.layers) {
                const source = activeCtx.createBufferSource();
                source.buffer = decoded;
                source.loop = true;
                source.loopStart = entry.loopStartSec;
                source.loopEnd = entry.loopEndSec;
                if (source.playbackRate) {
                  source.playbackRate.value = layer.rate;
                  if (typeof source.playbackRate.setValueAtTime === 'function') {
                    source.playbackRate.setValueAtTime(layer.rate, activeCtx.currentTime);
                  }
                }

                const layerGain = activeCtx.createGain();
                layerGain.gain.value = layer.gain;
                layerGain.gain.setValueAtTime(layer.gain, activeCtx.currentTime);

                source.connect(layerGain);
                layerGain.connect(gain);
                source.start(activeCtx.currentTime, layer.startOffsetSec);

                sources.push(source);
                layerGains.push(layerGain);
              }

              delete channelErrors[kind];
              channelSources[kind] = 'stream';
              activeHandles.set(kind, {
                kind,
                runtimeSource: 'stream',
                sources,
                layerGains,
                gain,
                bufferBytes: decodedBytes,
                buffer: decoded,
                seed,
                cleanupCancel: null,
                stopping: false,
              });
              continue;
            }
          } else {
            channelErrors[kind] = 'asset_decode_failed';
            fellBackToSynth = true;
          }
        } else if (spec.sourceKind === 'stream' || assetResult.errorCode) {
          channelErrors[kind] = assetResult.errorCode ?? 'asset_fetch_failed';
          fellBackToSynth = true;
        }
      }

      const estimatedBytes = estimateAmbienceBufferBytes(kind, sampleRate);
      if (getTotalBufferBytes() + estimatedBytes > maxMemoryBytes) {
        emitError(
          'memory_limit',
          `Ambience buffer memory cap (${Math.round(maxMemoryBytes / 1024 / 1024)} MB) reached.`
        );
        continue;
      }

      let generated: GeneratedAmbienceBuffer;
      try {
        generated = await generateBuffer(kind, seed, sampleRate);
      } catch (err) {
        emitError(
          'gen_error',
          err instanceof Error ? err.message : `Failed to synthesize ambience '${kind}'.`
        );
        continue;
      }

      if (gen !== stateGeneration || !ctx || ctx.state === 'closed' || !masterGain) {
        return { success: true, data: getStatus() };
      }

      if (generated.generationMs > genMsMax) {
        genMsMax = generated.generationMs;
      }

      if (getTotalBufferBytes() + generated.byteLength > maxMemoryBytes) {
        emitError(
          'memory_limit',
          `Ambience buffer memory cap (${Math.round(maxMemoryBytes / 1024 / 1024)} MB) reached.`
        );
        continue;
      }

      const audioBuffer = activeCtx.createBuffer(
        generated.numberOfChannels,
        generated.length,
        generated.sampleRate
      );
      for (let ch = 0; ch < generated.numberOfChannels; ch++) {
        if (typeof audioBuffer.copyToChannel === 'function') {
          audioBuffer.copyToChannel(generated.channels[ch], ch);
        } else {
          audioBuffer.getChannelData(ch).set(generated.channels[ch]);
        }
      }

      const source = activeCtx.createBufferSource();
      source.buffer = audioBuffer;
      source.loop = true;

      const gain = activeCtx.createGain();
      gain.gain.setValueAtTime(0, activeCtx.currentTime);
      rampGain(gain.gain, targetVol, activeCtx.currentTime, fadeInSec);

      source.connect(gain);
      gain.connect(masterGain);
      source.start(activeCtx.currentTime);

      const runtimeSource: AmbienceChannelRuntimeSource = fellBackToSynth
        ? 'synth_fallback'
        : 'synth';
      if (!fellBackToSynth) {
        delete channelErrors[kind];
      }
      channelSources[kind] = runtimeSource;

      activeHandles.set(kind, {
        kind,
        runtimeSource,
        sources: [source],
        layerGains: [],
        gain,
        bufferBytes: generated.byteLength,
        buffer: audioBuffer,
        seed,
        cleanupCancel: null,
        stopping: false,
      });
    }

    return {
      success: lastErrorCode === null,
      data: getStatus(),
      code: lastErrorCode ?? undefined,
    };
  };

  const handleCommand = async (command: OffscreenAmbienceCommand): Promise<AmbienceCommandResult> => {
    try {
      switch (command.action) {
        case 'AMBIENCE_SET_STATE':
          return await applyState(command.state, Boolean(command.mutedForSession));

        case 'AMBIENCE_STOP': {
          stateGeneration++;
          currentState = {
            ...currentState,
            enabled: false,
          };
          mutedForSession = false;
          await teardownContext();
          lastErrorCode = null;
          return { success: true, data: getStatus() };
        }

        case 'AMBIENCE_GET_STATUS':
          return { success: true, data: getStatus() };

        default:
          return { success: false, error: 'Unsupported offscreen ambience command.', code: 'unknown' };
      }
    } catch (err) {
      const code = classifyAmbienceError(err);
      emitError(code, err instanceof Error ? err.message : String(err));
      return {
        success: false,
        error: err instanceof Error ? err.message : String(err),
        code,
        data: getStatus(),
      };
    }
  };

  return {
    handleCommand,
    getStatus,
    dispose() {
      stateGeneration++;
      void teardownContext();
    },
  };
}
