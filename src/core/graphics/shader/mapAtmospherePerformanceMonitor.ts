/**
 * Independent session-only performance monitor for the map atmosphere overlay (P8.22).
 *
 * Strictly separate from both `ShadowPerformanceMonitor` (4 ms shadow redraw budget)
 * and `SkyPerformanceMonitor` (2 ms Timer-tab sky budget).
 *
 * NOTE: Measures JavaScript/Canvas 2D CPU submit duration only — does NOT measure GPU raster time.
 * Never persists changes to storage; downgrades only the current session: full -> simple -> off.
 */

import type { MapAtmosphereEffectLevel } from '../graphicsSettings.ts';

export type MapAtmosphereBackendKind = 'canvas2d' | 'off';

export const MAP_ATMOSPHERE_BUDGET_MS = 2;
export const MAP_ATMOSPHERE_WINDOW_SIZE = 60;
export const MAP_ATMOSPHERE_MIN_SAMPLES = 30;
export const MAP_ATMOSPHERE_TARGET_FPS = 30;

export function stepDownMapAtmosphereLevel(
  level: MapAtmosphereEffectLevel
): MapAtmosphereEffectLevel {
  if (level === 'full') return 'simple';
  if (level === 'simple') return 'off';
  return 'off';
}

export interface MapAtmosphereStepResult {
  readonly steppedDown: boolean;
  readonly nextLevel: MapAtmosphereEffectLevel;
  readonly avgMs: number;
  readonly overBudgetCount: number;
  readonly fps: number;
  readonly sampleCount: number;
}

export interface MapAtmosphereDiagnosticsSnapshot {
  readonly mapAtmosphereLevel: MapAtmosphereEffectLevel;
  readonly mapAtmosphereBackend: MapAtmosphereBackendKind;
  readonly mapAtmosphereAvgMs: number;
  readonly mapAtmosphereFps: number;
}

function round2(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 100) / 100;
}

function sanitizeMs(value: number): number {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

export class MapAtmospherePerformanceMonitor {
  private readonly frameSamplesMs: number[] = [];
  private readonly frameTimestampsMs: number[] = [];
  private overBudgetCount = 0;
  private readonly windowSize: number;
  private readonly minSamples: number;
  private readonly budgetMs: number;

  constructor(options?: {
    readonly windowSize?: number;
    readonly minSamples?: number;
    readonly budgetMs?: number;
  }) {
    this.windowSize = Math.max(1, options?.windowSize ?? MAP_ATMOSPHERE_WINDOW_SIZE);
    this.minSamples = Math.max(
      1,
      Math.min(this.windowSize, options?.minSamples ?? MAP_ATMOSPHERE_MIN_SAMPLES)
    );
    this.budgetMs = Math.max(0.1, options?.budgetMs ?? MAP_ATMOSPHERE_BUDGET_MS);
  }

  recordFrame(
    durationMs: number,
    currentLevel: MapAtmosphereEffectLevel,
    autoQualityEnabled: boolean,
    atMs: number = 0
  ): MapAtmosphereStepResult {
    const safeMs = sanitizeMs(durationMs);
    this.frameSamplesMs.push(safeMs);
    if (this.frameSamplesMs.length > this.windowSize) {
      this.frameSamplesMs.shift();
    }
    if (safeMs > this.budgetMs) {
      this.overBudgetCount += 1;
    }

    if (Number.isFinite(atMs) && atMs > 0) {
      this.frameTimestampsMs.push(atMs);
      while (this.frameTimestampsMs.length > this.windowSize) {
        this.frameTimestampsMs.shift();
      }
    }

    const avgMs = this.getAvgMs();
    const fps = this.getFps();

    const recentOverBudget = this.frameSamplesMs.filter((ms) => ms > this.budgetMs).length;
    const shouldStepDown =
      autoQualityEnabled &&
      currentLevel !== 'off' &&
      this.frameSamplesMs.length >= this.minSamples &&
      avgMs > this.budgetMs &&
      recentOverBudget >= Math.ceil(this.frameSamplesMs.length * 0.6);

    if (!shouldStepDown) {
      return {
        steppedDown: false,
        nextLevel: currentLevel,
        avgMs,
        overBudgetCount: this.overBudgetCount,
        fps,
        sampleCount: this.frameSamplesMs.length,
      };
    }

    const nextLevel = stepDownMapAtmosphereLevel(currentLevel);
    this.frameSamplesMs.length = 0;
    this.frameTimestampsMs.length = 0;
    return {
      steppedDown: nextLevel !== currentLevel,
      nextLevel,
      avgMs,
      overBudgetCount: this.overBudgetCount,
      fps,
      sampleCount: 0,
    };
  }

  getAvgMs(): number {
    if (this.frameSamplesMs.length === 0) return 0;
    const sum = this.frameSamplesMs.reduce((acc, v) => acc + v, 0);
    return sum / this.frameSamplesMs.length;
  }

  getOverBudgetCount(): number {
    return this.overBudgetCount;
  }

  getFps(): number {
    if (this.frameTimestampsMs.length < 2) return 0;
    const spanMs =
      this.frameTimestampsMs[this.frameTimestampsMs.length - 1] - this.frameTimestampsMs[0];
    if (spanMs <= 0) return 0;
    const fps = ((this.frameTimestampsMs.length - 1) * 1000) / spanMs;
    return Math.min(120, Math.max(0, fps));
  }

  getDiagnosticsSnapshot(opts: {
    readonly mapAtmosphereLevel: MapAtmosphereEffectLevel;
    readonly mapAtmosphereBackend: MapAtmosphereBackendKind;
  }): MapAtmosphereDiagnosticsSnapshot {
    const safeLevel: MapAtmosphereEffectLevel =
      opts.mapAtmosphereLevel === 'off' ||
      opts.mapAtmosphereLevel === 'simple' ||
      opts.mapAtmosphereLevel === 'full'
        ? opts.mapAtmosphereLevel
        : 'full';
    const safeBackend: MapAtmosphereBackendKind =
      opts.mapAtmosphereBackend === 'canvas2d' || opts.mapAtmosphereBackend === 'off'
        ? opts.mapAtmosphereBackend
        : 'off';
    return {
      mapAtmosphereLevel: safeLevel,
      mapAtmosphereBackend: safeBackend,
      mapAtmosphereAvgMs: round2(this.getAvgMs()),
      mapAtmosphereFps: round2(this.getFps()),
    };
  }

  reset(options?: { readonly clearCounters?: boolean }): void {
    this.frameSamplesMs.length = 0;
    this.frameTimestampsMs.length = 0;
    if (options?.clearCounters) {
      this.overBudgetCount = 0;
    }
  }
}
