/**
 * Deterministic seeded PRNG utilities for pure DSP synthesis (P9.1).
 * Never uses Math.random so every generated buffer is byte-reproducible.
 */

export interface SeededRng {
  /** Uniform float in [0, 1) */
  next(): number;
  /** Uniform float in [-1, 1) */
  nextSigned(): number;
  /** Approximate standard normal N(0, 1) via Box–Muller transform */
  nextGaussian(): number;
  /** Uniform float in [min, max) */
  range(min: number, max: number): number;
}

export function createSeededRng(seed: number): SeededRng {
  let state = (seed | 0) >>> 0;
  if (state === 0) {
    state = 0x6d2b79f5;
  }
  let spareGaussian: number | null = null;

  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const nextSigned = (): number => next() * 2 - 1;

  const nextGaussian = (): number => {
    if (spareGaussian !== null) {
      const value = spareGaussian;
      spareGaussian = null;
      return value;
    }
    let u = next();
    if (u < 1e-12) u = 1e-12;
    const v = next();
    const mag = Math.sqrt(-2.0 * Math.log(u));
    spareGaussian = mag * Math.sin(2.0 * Math.PI * v);
    return mag * Math.cos(2.0 * Math.PI * v);
  };

  const range = (min: number, max: number): number => min + (max - min) * next();

  return { next, nextSigned, nextGaussian, range };
}

export function deriveChannelSeed(
  baseSeed: number,
  seedOffset: number,
  channelIndex: number
): number {
  let h = (baseSeed ^ Math.imul(seedOffset, 0x9e3779b1) ^ Math.imul(channelIndex + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0 || 1;
}
