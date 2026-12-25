/**
 * Deterministic generators for all 8 synthesized ambience soundscapes (P9.1).
 * Supports both synchronous synthesis (for unit tests) and chunked async synthesis
 * (yields between chunks so the offscreen main thread stays responsive).
 */

import { AmbienceKind } from '../../../types/ambience.ts';
import {
  AMBIENCE_CHANNEL_SPECS,
  AMBIENCE_DEFAULT_SAMPLE_RATE,
  AMBIENCE_DEFAULT_SEED,
  AMBIENCE_PEAK_CEILING,
} from './presets.ts';
import { createSeededRng, deriveChannelSeed } from './prng.ts';
import {
  applyEqualPowerLoopCrossfade,
  createBiquad,
  createBrownNoiseState,
  createDcBlocker,
  createPinkNoiseState,
  normalizeAndLimit,
  processBiquad,
  processBrownSample,
  processDcBlocker,
  processPinkSample,
  updateBiquad,
} from './dsp.ts';

export interface GeneratedAmbienceBuffer {
  readonly kind: AmbienceKind;
  readonly sampleRate: number;
  readonly numberOfChannels: 1 | 2;
  readonly length: number;
  readonly durationSec: number;
  readonly channels: readonly Float32Array[];
  readonly byteLength: number;
  readonly dropletOrCrackleEvents: number;
  readonly generationMs: number;
}

export interface GenerateAmbienceOptions {
  readonly sampleRate?: number;
  readonly loopSeconds?: number;
  readonly seed?: number;
  readonly chunkFrames?: number;
}

function nowPerfMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function yieldTick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function synthesizeWhiteChannel(raw: Float32Array, seed: number): void {
  const rng = createSeededRng(seed);
  for (let i = 0; i < raw.length; i++) {
    raw[i] = rng.nextGaussian() * 0.4;
  }
}

function synthesizePinkChannel(raw: Float32Array, seed: number): void {
  const rng = createSeededRng(seed);
  const pink = createPinkNoiseState();
  // Warm up filter so start isn't cold
  for (let i = 0; i < 256; i++) {
    processPinkSample(pink, rng.nextSigned());
  }
  for (let i = 0; i < raw.length; i++) {
    raw[i] = processPinkSample(pink, rng.nextSigned());
  }
}

function synthesizeBrownChannel(raw: Float32Array, seed: number): void {
  const rng = createSeededRng(seed);
  const brown = createBrownNoiseState();
  for (let i = 0; i < 512; i++) {
    processBrownSample(brown, rng.nextSigned(), 0.02);
  }
  for (let i = 0; i < raw.length; i++) {
    raw[i] = processBrownSample(brown, rng.nextSigned(), 0.02);
  }
}

/**
 * Rain: filtered pink/white midrange bed (~1–7 kHz) + gentle low patter rumble
 * + Poisson-distributed short filtered droplet pings with varied pitch/decay.
 */
function synthesizeRainChannel(raw: Float32Array, sampleRate: number, seed: number): number {
  const rng = createSeededRng(seed);
  const pink = createPinkNoiseState();
  const brown = createBrownNoiseState();
  const hissBp = createBiquad('bandpass', sampleRate, 2600, 0.55);
  const warmLp = createBiquad('lowpass', sampleRate, 420, 0.7);
  const airHp = createBiquad('highpass', sampleRate, 180, 0.7);

  for (let i = 0; i < 256; i++) {
    const w = rng.nextSigned();
    processPinkSample(pink, w);
    processBrownSample(brown, w, 0.025);
  }

  for (let i = 0; i < raw.length; i++) {
    const w = rng.nextSigned();
    const p = processPinkSample(pink, w);
    const b = processBrownSample(brown, w, 0.025);
    const shower = processBiquad(hissBp, p * 0.8 + w * 0.2) * 0.85;
    const rumble = processBiquad(warmLp, b) * 0.22;
    raw[i] = processBiquad(airHp, shower + rumble + p * 0.28);
  }

  // Poisson-distributed droplets (~28 drops/sec per channel → rich soft patter)
  const lambdaPerSample = 28 / sampleRate;
  let eventCount = 0;
  let pos = Math.floor(-Math.log(Math.max(1e-9, rng.next())) / lambdaPerSample);
  while (pos < raw.length - 64) {
    const freq = rng.range(1100, 5200);
    const decaySamples = Math.max(24, Math.floor(rng.range(0.0025, 0.011) * sampleRate));
    const amp = rng.range(0.06, 0.26);
    const phaseStep = (2 * Math.PI * freq) / sampleRate;
    const end = Math.min(raw.length, pos + decaySamples);
    let phase = rng.range(0, Math.PI * 2);
    for (let i = pos; i < end; i++) {
      const env = Math.exp((-(i - pos) / decaySamples) * 4.5);
      // Slight downward chirp mimics real water impact
      raw[i] += Math.sin(phase) * env * amp;
      phase += phaseStep * (1 - 0.12 * ((i - pos) / decaySamples));
    }
    eventCount++;
    pos += Math.max(1, Math.floor(-Math.log(Math.max(1e-9, rng.next())) / lambdaPerSample));
  }

  return eventCount;
}

/**
 * Wind: brown/pink noise shaped by a slowly sweeping bandpass filter driven by
 * dual integer-cycle LFOs (so the loop wraps smoothly with gusts and lulls).
 */
function synthesizeWindChannel(
  raw: Float32Array,
  sampleRate: number,
  loopFrames: number,
  seed: number,
  channelIndex: number
): void {
  const rng = createSeededRng(seed);
  const pink = createPinkNoiseState();
  const brown = createBrownNoiseState();
  const bp = createBiquad('bandpass', sampleRate, 320, 1.35);
  const subLp = createBiquad('lowpass', sampleRate, 180, 0.7);
  const phaseOffset = channelIndex * 0.9;
  const controlStride = 64;

  for (let i = 0; i < 256; i++) {
    const w = rng.nextSigned();
    processPinkSample(pink, w);
    processBrownSample(brown, w, 0.02);
  }

  let lfoGain = 0.7;
  for (let i = 0; i < raw.length; i++) {
    if (i % controlStride === 0) {
      const theta = (2 * Math.PI * i) / loopFrames;
      const slow = 0.5 + 0.5 * Math.sin(theta + phaseOffset);
      const gust = 0.5 + 0.5 * Math.sin(2 * theta + phaseOffset * 1.7 + 0.8);
      const shimmer = 0.5 + 0.5 * Math.sin(3 * theta - phaseOffset * 0.5);
      const mod = 0.55 * slow + 0.3 * gust + 0.15 * shimmer;
      const cutoff = 180 + mod * 560;
      const q = 1.0 + mod * 1.1;
      updateBiquad(bp, 'bandpass', sampleRate, cutoff, q);
      lfoGain = 0.38 + mod * 0.78;
    }
    const w = rng.nextSigned();
    const p = processPinkSample(pink, w);
    const b = processBrownSample(brown, w, 0.02);
    const howl = processBiquad(bp, p * 0.65 + b * 0.35);
    const lowBed = processBiquad(subLp, b) * 0.25;
    raw[i] = (howl + lowBed) * lfoGain;
  }
}

/**
 * Ocean: lowpass pink surf bed shaped by an asymmetric wave swell envelope
 * (period locked to loopFrames, typically 12 s) + airy crest foam burst.
 */
function synthesizeOceanChannel(
  raw: Float32Array,
  sampleRate: number,
  loopFrames: number,
  seed: number,
  channelIndex: number
): void {
  const rng = createSeededRng(seed);
  const pink = createPinkNoiseState();
  const surfLp = createBiquad('lowpass', sampleRate, 520, 0.7);
  const foamBp = createBiquad('bandpass', sampleRate, 1850, 0.65);
  const phaseOffset = channelIndex * 0.18;
  const controlStride = 64;

  for (let i = 0; i < 256; i++) {
    processPinkSample(pink, rng.nextSigned());
  }

  let surfEnv = 0.4;
  let foamEnv = 0.1;
  for (let i = 0; i < raw.length; i++) {
    if (i % controlStride === 0) {
      // Normalized wave phase [0, 1) — 1 full swell per 12s loop
      const u = ((i / loopFrames) + phaseOffset) % 1;
      // Asymmetric swell: gentle 42% rise, 58% receding wash
      const wave =
        u < 0.42
          ? Math.pow(Math.sin((u / 0.42) * Math.PI * 0.5), 1.45)
          : Math.pow(Math.cos(((u - 0.42) / 0.58) * Math.PI * 0.5), 1.25);
      surfEnv = 0.2 + 0.85 * wave;
      // Foam peaks briefly right after crest
      const foamDist = Math.abs(u - 0.44);
      foamEnv = Math.exp(-(foamDist * foamDist) / (2 * 0.11 * 0.11)) * 0.65;
      updateBiquad(surfLp, 'lowpass', sampleRate, 260 + wave * 780, 0.7);
    }

    const w = rng.nextSigned();
    const p = processPinkSample(pink, w);
    const body = processBiquad(surfLp, p) * surfEnv;
    const foam = processBiquad(foamBp, p * 0.7 + w * 0.3) * foamEnv;
    raw[i] = body + foam;
  }
}

/**
 * Campfire: warm low brown rumble + sparse/clustered crackle ticks
 * + occasional hollow low "pop" thumps.
 */
function synthesizeCampfireChannel(raw: Float32Array, sampleRate: number, seed: number): number {
  const rng = createSeededRng(seed);
  const brown = createBrownNoiseState();
  const rumbleLp = createBiquad('lowpass', sampleRate, 280, 0.75);
  const midBp = createBiquad('bandpass', sampleRate, 680, 0.9);
  const dc = createDcBlocker();

  for (let i = 0; i < 512; i++) {
    processBrownSample(brown, rng.nextSigned(), 0.03);
  }

  for (let i = 0; i < raw.length; i++) {
    const w = rng.nextSigned();
    const b = processBrownSample(brown, w, 0.03);
    const flicker = 0.75 + 0.25 * Math.sin((2 * Math.PI * i) / (sampleRate * 3.0) + 0.4);
    const bed = processBiquad(rumbleLp, b) * 0.72 + processBiquad(midBp, b) * 0.18 * flicker;
    raw[i] = processDcBlocker(dc, bed);
  }

  // Crackle ticks (Poisson ~5.5/sec per channel with short clustered bursts)
  let eventCount = 0;
  const crackleRate = 5.5 / sampleRate;
  let pos = Math.floor(-Math.log(Math.max(1e-9, rng.next())) / crackleRate);
  while (pos < raw.length - 64) {
    const burstCount = rng.next() < 0.35 ? 2 : 1;
    for (let b = 0; b < burstCount; b++) {
      const start = pos + b * Math.floor(rng.range(0.008, 0.035) * sampleRate);
      if (start >= raw.length - 32) break;
      const tickLen = Math.max(8, Math.floor(rng.range(0.0007, 0.0032) * sampleRate));
      const amp = rng.range(0.18, 0.65);
      const end = Math.min(raw.length, start + tickLen);
      let prev = 0;
      for (let i = start; i < end; i++) {
        const env = Math.exp((-(i - start) / tickLen) * 5.0);
        const snap = rng.nextSigned() - prev * 0.5;
        prev = snap;
        raw[i] += snap * env * amp;
      }
      eventCount++;
    }
    pos += Math.max(1, Math.floor(-Math.log(Math.max(1e-9, rng.next())) / crackleRate));
  }

  // Occasional soft low wood pops (~0.6/sec)
  const popRate = 0.6 / sampleRate;
  let popPos = Math.floor(-Math.log(Math.max(1e-9, rng.next())) / popRate);
  while (popPos < raw.length - 256) {
    const len = Math.max(64, Math.floor(rng.range(0.015, 0.04) * sampleRate));
    const freq = rng.range(110, 220);
    const amp = rng.range(0.16, 0.34);
    const end = Math.min(raw.length, popPos + len);
    let phase = 0;
    for (let i = popPos; i < end; i++) {
      const t = (i - popPos) / len;
      const env = Math.sin(Math.min(1, t * 5) * Math.PI * 0.5) * Math.exp(-t * 5.2);
      raw[i] += Math.sin(phase) * env * amp;
      phase += (2 * Math.PI * (freq * (1 - 0.35 * t))) / sampleRate;
    }
    eventCount++;
    popPos += Math.max(1, Math.floor(-Math.log(Math.max(1e-9, rng.next())) / popRate));
  }

  return eventCount;
}

/**
 * Fan: steady filtered pink broadband airflow + 3 subtle blade-pass harmonics
 * (60 / 120 / 180 Hz) with tiny slow modulation so it feels alive without fatiguing.
 */
function synthesizeFanChannel(
  raw: Float32Array,
  sampleRate: number,
  loopFrames: number,
  seed: number
): void {
  const rng = createSeededRng(seed);
  const pink = createPinkNoiseState();
  const airLp = createBiquad('lowpass', sampleRate, 920, 0.65);
  const airHp = createBiquad('highpass', sampleRate, 55, 0.7);

  for (let i = 0; i < 256; i++) {
    processPinkSample(pink, rng.nextSigned());
  }

  const f0 = 60;
  for (let i = 0; i < raw.length; i++) {
    const t = i / sampleRate;
    const mod = 1 + 0.045 * Math.sin((2 * Math.PI * i) / loopFrames);
    const w = rng.nextSigned();
    const p = processPinkSample(pink, w);
    const airflow = processBiquad(airHp, processBiquad(airLp, p * 0.9 + w * 0.1));
    const hum =
      0.04 * Math.sin(2 * Math.PI * f0 * t) +
      0.022 * Math.sin(2 * Math.PI * (f0 * 2) * t + 0.3) +
      0.011 * Math.sin(2 * Math.PI * (f0 * 3) * t + 1.1);
    raw[i] = (airflow + hum) * mod;
  }
}

function generateSingleChannel(
  kind: AmbienceKind,
  sampleRate: number,
  loopFrames: number,
  fadeFrames: number,
  targetRms: number,
  seed: number,
  channelIndex: number
): { samples: Float32Array; events: number } {
  const totalFrames = loopFrames + fadeFrames;
  const raw = new Float32Array(totalFrames);
  let events = 0;

  switch (kind) {
    case 'white':
      synthesizeWhiteChannel(raw, seed);
      break;
    case 'pink':
      synthesizePinkChannel(raw, seed);
      break;
    case 'brown':
      synthesizeBrownChannel(raw, seed);
      break;
    case 'rain':
      events = synthesizeRainChannel(raw, sampleRate, seed);
      break;
    case 'wind':
      synthesizeWindChannel(raw, sampleRate, loopFrames, seed, channelIndex);
      break;
    case 'ocean':
      synthesizeOceanChannel(raw, sampleRate, loopFrames, seed, channelIndex);
      break;
    case 'campfire':
      events = synthesizeCampfireChannel(raw, sampleRate, seed);
      break;
    case 'fan':
      synthesizeFanChannel(raw, sampleRate, loopFrames, seed);
      break;
  }

  const looped = applyEqualPowerLoopCrossfade(raw, loopFrames, fadeFrames);
  normalizeAndLimit(looped, targetRms, AMBIENCE_PEAK_CEILING);
  return { samples: looped, events };
}

/**
 * Pure synchronous deterministic generator (used in unit tests and fast paths).
 */
export function generateAmbienceBuffer(
  kind: AmbienceKind,
  options: GenerateAmbienceOptions = {}
): GeneratedAmbienceBuffer {
  const startedAt = nowPerfMs();
  const spec = AMBIENCE_CHANNEL_SPECS[kind];
  const sampleRate = Math.max(8000, Math.floor(options.sampleRate ?? AMBIENCE_DEFAULT_SAMPLE_RATE));
  const loopSeconds = options.loopSeconds ?? spec.loopSeconds;
  const loopFrames = Math.max(512, Math.round(loopSeconds * sampleRate));
  const fadeFrames = Math.max(
    16,
    Math.min(Math.floor(loopFrames * 0.25), Math.round(spec.crossfadeSeconds * sampleRate))
  );
  const baseSeed = options.seed ?? AMBIENCE_DEFAULT_SEED;

  const channels: Float32Array[] = [];
  let totalEvents = 0;
  for (let ch = 0; ch < spec.channels; ch++) {
    const seed = deriveChannelSeed(baseSeed, spec.seedOffset, ch);
    const res = generateSingleChannel(
      kind,
      sampleRate,
      loopFrames,
      fadeFrames,
      spec.targetRms,
      seed,
      ch
    );
    channels.push(res.samples);
    totalEvents += res.events;
  }

  const generationMs = Math.max(0, nowPerfMs() - startedAt);
  return {
    kind,
    sampleRate,
    numberOfChannels: spec.channels,
    length: loopFrames,
    durationSec: loopFrames / sampleRate,
    channels,
    byteLength: loopFrames * spec.channels * 4,
    dropletOrCrackleEvents: totalEvents,
    generationMs,
  };
}

/**
 * Async chunked generator that yields between channels so the offscreen thread stays responsive
 * even when multiple stereo soundscapes are enabled at once.
 */
export async function generateAmbienceBufferAsync(
  kind: AmbienceKind,
  options: GenerateAmbienceOptions = {}
): Promise<GeneratedAmbienceBuffer> {
  const startedAt = nowPerfMs();
  const spec = AMBIENCE_CHANNEL_SPECS[kind];
  const sampleRate = Math.max(8000, Math.floor(options.sampleRate ?? AMBIENCE_DEFAULT_SAMPLE_RATE));
  const loopSeconds = options.loopSeconds ?? spec.loopSeconds;
  const loopFrames = Math.max(512, Math.round(loopSeconds * sampleRate));
  const fadeFrames = Math.max(
    16,
    Math.min(Math.floor(loopFrames * 0.25), Math.round(spec.crossfadeSeconds * sampleRate))
  );
  const baseSeed = options.seed ?? AMBIENCE_DEFAULT_SEED;

  const channels: Float32Array[] = [];
  let totalEvents = 0;
  for (let ch = 0; ch < spec.channels; ch++) {
    if (ch > 0) {
      await yieldTick();
    }
    const seed = deriveChannelSeed(baseSeed, spec.seedOffset, ch);
    const res = generateSingleChannel(
      kind,
      sampleRate,
      loopFrames,
      fadeFrames,
      spec.targetRms,
      seed,
      ch
    );
    channels.push(res.samples);
    totalEvents += res.events;
  }

  const generationMs = Math.max(0, nowPerfMs() - startedAt);
  return {
    kind,
    sampleRate,
    numberOfChannels: spec.channels,
    length: loopFrames,
    durationSec: loopFrames / sampleRate,
    channels,
    byteLength: loopFrames * spec.channels * 4,
    dropletOrCrackleEvents: totalEvents,
    generationMs,
  };
}
