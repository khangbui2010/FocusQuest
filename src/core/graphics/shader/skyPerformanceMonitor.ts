/**
 * Independent session-only performance monitor for the dynamic sky effect (P8.21).
 *
 * Kept strictly separate from `ShadowPerformanceMonitor` (4 ms shadow redraw budget)
 * because the animated sky runs on its own 30 FPS budget (2 ms/frame).
 * Never persists changes to storage; downgrades only the current session: full -> simple -> off.
 */

import type { SkyEffectLevel } from '../graphicsSettings.ts';

export type SkyBackendKind = 'webgl2' | 'canvas2d' | 'css';

export const SKY_BUDGET_MS = 2;
export const SKY_AUTO_QUALITY_WINDOW_SIZE = 60;
export const SKY_AUTO_QUALITY_MIN_SAMPLES = 30;
export const SKY_TARGET_FPS = 30;

export function stepDownSkyLevel(level: SkyEffectLevel): SkyEffectLevel {
  if (level === 'full') return 'simple';
  if (level === 'simple') return 'off';
  return 'off';
}

export interface SkyStepResult {
  readonly steppedDown: boolean;
  readonly nextLevel: SkyEffectLevel;
  readonly avgMs: number;
  readonly overBudgetCount: number;
  readonly fps: number;
  readonly sampleCount: number;
}

export interface SkyDiagnosticsSnapshot {
  readonly skyLevel: SkyEffectLevel;
  readonly skyBackend: SkyBackendKind;
  readonly skyAvgMs: number;
  readonly skyFps: number;
  readonly skyContextLost: number;
  readonly webgl2Available: boolean;
}

function round2(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 100) / 100;
}

function sanitizeMs(value: number): number {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

/**
 * Rolling frame-time & FPS monitor for dynamic sky rendering.
 * Triggers session-only step-down when rolling average exceeds `budgetMs` (default 2 ms)
 * across at least `minSamples` (default 30) frames and over-budget frames predominate.
 */
export class SkyPerformanceMonitor {
  private readonly frameSamplesMs: number[] = [];
  private readonly frameTimestampsMs: number[] = [];
  private overBudgetCount = 0;
  private contextLostCount = 0;
  private readonly windowSize: number;
  private readonly minSamples: number;
  private readonly budgetMs: number;

  constructor(options?: {
    readonly windowSize?: number;
    readonly minSamples?: number;
    readonly budgetMs?: number;
  }) {
    this.windowSize = Math.max(1, options?.windowSize ?? SKY_AUTO_QUALITY_WINDOW_SIZE);
    this.minSamples = Math.max(
      1,
      Math.min(this.windowSize, options?.minSamples ?? SKY_AUTO_QUALITY_MIN_SAMPLES)
    );
    this.budgetMs = Math.max(0.1, options?.budgetMs ?? SKY_BUDGET_MS);
  }

  recordFrame(
    durationMs: number,
    currentLevel: SkyEffectLevel,
    autoQualityEnabled: boolean,
    atMs: number = 0
  ): SkyStepResult {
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

    const nextLevel = stepDownSkyLevel(currentLevel);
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

  recordContextLost(): void {
    this.contextLostCount += 1;
  }

  getAvgMs(): number {
    if (this.frameSamplesMs.length === 0) return 0;
    const sum = this.frameSamplesMs.reduce((acc, v) => acc + v, 0);
    return sum / this.frameSamplesMs.length;
  }

  getOverBudgetCount(): number {
    return this.overBudgetCount;
  }

  getContextLostCount(): number {
    return this.contextLostCount;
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
    readonly skyLevel: SkyEffectLevel;
    readonly skyBackend: SkyBackendKind;
    readonly webgl2Available: boolean;
  }): SkyDiagnosticsSnapshot {
    const safeLevel: SkyEffectLevel =
      opts.skyLevel === 'off' || opts.skyLevel === 'simple' || opts.skyLevel === 'full'
        ? opts.skyLevel
        : 'full';
    const safeBackend: SkyBackendKind =
      opts.skyBackend === 'webgl2' || opts.skyBackend === 'canvas2d' || opts.skyBackend === 'css'
        ? opts.skyBackend
        : 'css';
    return {
      skyLevel: safeLevel,
      skyBackend: safeBackend,
      skyAvgMs: round2(this.getAvgMs()),
      skyFps: round2(this.getFps()),
      skyContextLost: Math.max(0, Math.floor(this.contextLostCount)),
      webgl2Available: Boolean(opts.webgl2Available),
    };
  }

  reset(options?: { readonly clearCounters?: boolean }): void {
    this.frameSamplesMs.length = 0;
    this.frameTimestampsMs.length = 0;
    if (options?.clearCounters) {
      this.overBudgetCount = 0;
      this.contextLostCount = 0;
    }
  }
}
