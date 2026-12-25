/**
 * Pure Float32Array DSP primitives & analysis helpers for ambience synthesis (P9.1).
 * Zero DOM, zero AudioContext, safe to run and test directly in Node.js.
 */

import { AMBIENCE_PEAK_CEILING } from './presets.ts';

export type BiquadMode = 'lowpass' | 'highpass' | 'bandpass';

export interface BiquadState {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

export function createBiquad(
  mode: BiquadMode,
  sampleRate: number,
  freqHz: number,
  q: number = 0.707
): BiquadState {
  const bq: BiquadState = { b0: 1, b1: 0, b2: 0, a1: 0, a2: 0, x1: 0, x2: 0, y1: 0, y2: 0 };
  updateBiquad(bq, mode, sampleRate, freqHz, q);
  return bq;
}

export function updateBiquad(
  bq: BiquadState,
  mode: BiquadMode,
  sampleRate: number,
  freqHz: number,
  q: number = 0.707
): void {
  const safeFreq = Math.max(15, Math.min(sampleRate * 0.45, freqHz));
  const safeQ = Math.max(0.15, Math.min(20, q));
  const omega = (2 * Math.PI * safeFreq) / sampleRate;
  const sinW = Math.sin(omega);
  const cosW = Math.cos(omega);
  const alpha = sinW / (2 * safeQ);

  let b0 = 1;
  let b1 = 0;
  let b2 = 0;
  const a0 = 1 + alpha;
  const a1 = -2 * cosW;
  const a2 = 1 - alpha;

  if (mode === 'lowpass') {
    b0 = (1 - cosW) / 2;
    b1 = 1 - cosW;
    b2 = (1 - cosW) / 2;
  } else if (mode === 'highpass') {
    b0 = (1 + cosW) / 2;
    b1 = -(1 + cosW);
    b2 = (1 + cosW) / 2;
  } else {
    // constant 0 dB peak gain bandpass
    b0 = alpha;
    b1 = 0;
    b2 = -alpha;
  }

  const invA0 = 1 / a0;
  bq.b0 = b0 * invA0;
  bq.b1 = b1 * invA0;
  bq.b2 = b2 * invA0;
  bq.a1 = a1 * invA0;
  bq.a2 = a2 * invA0;
}

export function processBiquad(bq: BiquadState, input: number): number {
  const y = bq.b0 * input + bq.b1 * bq.x1 + bq.b2 * bq.x2 - bq.a1 * bq.y1 - bq.a2 * bq.y2;
  bq.x2 = bq.x1;
  bq.x1 = input;
  bq.y2 = bq.y1;
  bq.y1 = Number.isFinite(y) ? y : 0;
  return bq.y1;
}

export interface PinkNoiseState {
  b0: number;
  b1: number;
  b2: number;
  b3: number;
  b4: number;
  b5: number;
  b6: number;
}

export function createPinkNoiseState(): PinkNoiseState {
  return { b0: 0, b1: 0, b2: 0, b3: 0, b4: 0, b5: 0, b6: 0 };
}

/** Paul Kellet's refined pink-noise filter (~ -3 dB/octave). */
export function processPinkSample(s: PinkNoiseState, white: number): number {
  s.b0 = 0.99886 * s.b0 + white * 0.0555179;
  s.b1 = 0.99332 * s.b1 + white * 0.0750759;
  s.b2 = 0.96900 * s.b2 + white * 0.1538520;
  s.b3 = 0.86650 * s.b3 + white * 0.3104856;
  s.b4 = 0.55000 * s.b4 + white * 0.5329522;
  s.b5 = -0.7616 * s.b5 - white * 0.0168980;
  const out = s.b0 + s.b1 + s.b2 + s.b3 + s.b4 + s.b5 + s.b6 + white * 0.5362;
  s.b6 = white * 0.115926;
  return out * 0.11;
}

export interface BrownNoiseState {
  last: number;
  dcX: number;
  dcY: number;
}

export function createBrownNoiseState(): BrownNoiseState {
  return { last: 0, dcX: 0, dcY: 0 };
}

/** Leaky integrator brown noise (~ -6 dB/octave) with 1-pole DC blocker. */
export function processBrownSample(s: BrownNoiseState, white: number, leak: number = 0.02): number {
  s.last = (s.last + leak * white) / (1 + leak);
  const y = s.last - s.dcX + 0.995 * s.dcY;
  s.dcX = s.last;
  s.dcY = y;
  return y * 3.5;
}

export interface DcBlockerState {
  prevX: number;
  prevY: number;
}

export function createDcBlocker(): DcBlockerState {
  return { prevX: 0, prevY: 0 };
}

export function processDcBlocker(s: DcBlockerState, x: number, pole: number = 0.995): number {
  const y = x - s.prevX + pole * s.prevY;
  s.prevX = x;
  s.prevY = y;
  return y;
}

/**
 * Equal-power crossfade folds tail `[loopFrames .. loopFrames + fadeFrames)`
 * into head `[0 .. fadeFrames)` so the loop wraps with continuous power and zero step click.
 */
export function applyEqualPowerLoopCrossfade(
  raw: Float32Array,
  loopFrames: number,
  fadeFrames: number
): Float32Array {
  const out = new Float32Array(loopFrames);
  const safeFade = Math.max(0, Math.min(fadeFrames, Math.floor(loopFrames / 2), raw.length - loopFrames));

  out.set(raw.subarray(0, loopFrames));
  if (safeFade > 0) {
    const denom = Math.max(1, safeFade - 1);
    for (let i = 0; i < safeFade; i++) {
      const t = i / denom;
      const headGain = Math.sin(t * Math.PI * 0.5);
      const tailGain = Math.cos(t * Math.PI * 0.5);
      out[i] = raw[i] * headGain + raw[loopFrames + i] * tailGain;
    }
  }
  return out;
}

export function computeMean(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i];
  }
  return sum / samples.length;
}

export function computeRms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    sumSq += v * v;
  }
  return Math.sqrt(sumSq / samples.length);
}

export function computePeak(samples: Float32Array): number {
  let maxAbs = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > maxAbs) maxAbs = a;
  }
  return maxAbs;
}

/**
 * Removes residual DC offset, normalizes RMS to targetRms, and applies smooth soft-limiting
 * so peak amplitude is strictly bounded by `ceiling` (default -1.0 dBFS).
 */
export function normalizeAndLimit(
  samples: Float32Array,
  targetRms: number,
  ceiling: number = AMBIENCE_PEAK_CEILING
): Float32Array {
  const mean = computeMean(samples);
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    const centered = Number.isFinite(samples[i]) ? samples[i] - mean : 0;
    samples[i] = centered;
    sumSq += centered * centered;
  }
  const rms = samples.length > 0 ? Math.sqrt(sumSq / samples.length) : 0;
  if (rms <= 1e-9) {
    return samples;
  }

  const gain = targetRms / rms;
  const knee = ceiling * 0.72;
  const span = Math.max(1e-6, ceiling - knee);

  for (let i = 0; i < samples.length; i++) {
    let v = samples[i] * gain;
    const absV = Math.abs(v);
    if (absV > knee) {
      const sign = v < 0 ? -1 : 1;
      v = sign * (knee + span * Math.tanh((absV - knee) / span));
    }
    if (v > ceiling) v = ceiling;
    if (v < -ceiling) v = -ceiling;
    samples[i] = v;
  }

  // Second tiny DC cleanup pass (only if soft limiter introduced slight asymmetry)
  const postMean = computeMean(samples);
  if (Math.abs(postMean) > 1e-4) {
    for (let i = 0; i < samples.length; i++) {
      const adjusted = samples[i] - postMean;
      samples[i] = adjusted > ceiling ? ceiling : adjusted < -ceiling ? -ceiling : adjusted;
    }
  }

  return samples;
}

/**
 * In-place iterative radix-2 Cooley–Tukey FFT on real/imag arrays of power-of-two length.
 */
export function fftInPlace(real: Float64Array, imag: Float64Array): void {
  const n = real.length;
  if (n <= 1 || (n & (n - 1)) !== 0) {
    throw new Error(`FFT length must be a power of 2, got ${n}`);
  }

  // Bit-reversal permutation
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (i < j) {
      const tr = real[i];
      real[i] = real[j];
      real[j] = tr;
      const ti = imag[i];
      imag[i] = imag[j];
      imag[j] = ti;
    }
    let m = n >> 1;
    while (m >= 1 && j >= m) {
      j -= m;
      m >>= 1;
    }
    j += m;
  }

  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const angleStep = (-2 * Math.PI) / size;
    const wStepR = Math.cos(angleStep);
    const wStepI = Math.sin(angleStep);

    for (let start = 0; start < n; start += size) {
      let wr = 1;
      let wi = 0;
      for (let k = 0; k < half; k++) {
        const even = start + k;
        const odd = even + half;
        const tr = wr * real[odd] - wi * imag[odd];
        const ti = wr * imag[odd] + wi * real[odd];
        real[odd] = real[even] - tr;
        imag[odd] = imag[even] - ti;
        real[even] += tr;
        imag[even] += ti;
        const nextWr = wr * wStepR - wi * wStepI;
        wi = wr * wStepI + wi * wStepR;
        wr = nextWr;
      }
    }
  }
}

/**
 * Estimates power spectral slope in dB/octave across [minFreqHz, maxFreqHz]
 * using averaged Hann-windowed FFT frames (Welch method, pure JS for Node testing).
 */
export function estimateSpectralSlopeDbPerOctave(
  samples: Float32Array,
  sampleRate: number,
  minFreqHz: number = 120,
  maxFreqHz: number = 8000,
  fftSize: number = 4096
): number {
  const n = Math.min(fftSize, 1 << Math.floor(Math.log2(Math.max(2, samples.length))));
  const hop = Math.max(1, n >> 1);
  const window = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    window[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
  }

  const bins = n >> 1;
  const psd = new Float64Array(bins);
  const real = new Float64Array(n);
  const imag = new Float64Array(n);

  let frameCount = 0;
  for (let offset = 0; offset + n <= samples.length; offset += hop) {
    for (let i = 0; i < n; i++) {
      real[i] = samples[offset + i] * window[i];
      imag[i] = 0;
    }
    fftInPlace(real, imag);
    for (let k = 1; k < bins; k++) {
      psd[k] += real[k] * real[k] + imag[k] * imag[k];
    }
    frameCount++;
  }
  if (frameCount === 0) return 0;

  // Group into logarithmically spaced octave bands to avoid biasing high frequencies
  const bandCenters: number[] = [];
  for (let f = minFreqHz * Math.SQRT2; f <= maxFreqHz / Math.SQRT2; f *= Math.pow(2, 0.5)) {
    bandCenters.push(f);
  }

  const xs: number[] = [];
  const ys: number[] = [];
  for (const center of bandCenters) {
    const low = center / Math.pow(2, 0.25);
    const high = center * Math.pow(2, 0.25);
    const kLow = Math.max(1, Math.floor((low * n) / sampleRate));
    const kHigh = Math.min(bins - 1, Math.ceil((high * n) / sampleRate));
    if (kHigh < kLow) continue;
    let sum = 0;
    let count = 0;
    for (let k = kLow; k <= kHigh; k++) {
      sum += psd[k] / frameCount;
      count++;
    }
    const avgPower = sum / Math.max(1, count);
    if (avgPower > 1e-18) {
      xs.push(Math.log2(center));
      ys.push(10 * Math.log10(avgPower));
    }
  }

  if (xs.length < 2) return 0;
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
  const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0;
  let den = 0;
  for (let i = 0; i < xs.length; i++) {
    const dx = xs[i] - meanX;
    num += dx * (ys[i] - meanY);
    den += dx * dx;
  }
  return den > 0 ? num / den : 0;
}

/** Measures loop boundary continuity (sample jump and head/tail RMS ratio). */
export function measureLoopSeamMetrics(samples: Float32Array, windowFrames: number = 2205): {
  boundaryDelta: number;
  maxInternalDelta: number;
  headRms: number;
  tailRms: number;
  rmsRatio: number;
} {
  if (samples.length < 2) {
    return { boundaryDelta: 0, maxInternalDelta: 0, headRms: 0, tailRms: 0, rmsRatio: 1 };
  }
  const boundaryDelta = Math.abs(samples[samples.length - 1] - samples[0]);
  let maxInternalDelta = 0;
  for (let i = 1; i < samples.length; i++) {
    const d = Math.abs(samples[i] - samples[i - 1]);
    if (d > maxInternalDelta) maxInternalDelta = d;
  }
  const w = Math.max(1, Math.min(windowFrames, Math.floor(samples.length / 2)));
  const headRms = computeRms(samples.subarray(0, w));
  const tailRms = computeRms(samples.subarray(samples.length - w));
  const rmsRatio = tailRms > 1e-9 ? headRms / tailRms : 1;
  return { boundaryDelta, maxInternalDelta, headRms, tailRms, rmsRatio };
}
