/**
 * Independent session-only performance monitor for building animations (P8.23).
 *
 * Strictly separate from `ShadowPerformanceMonitor`, `SkyPerformanceMonitor`,
 * and `MapAtmospherePerformanceMonitor`.
 *
 * NOTE: Measures JavaScript CPU timer-tick duration only — does NOT measure GPU raster time.
 * Never persists changes to storage; downgrades only the current session: full -> simple -> off.
 */

import type { BuildingAnimationLevel } from '../../visuals/buildingAnimations.ts';

export const BUILDING_ANIM_BUDGET_MS = 1;
export const BUILDING_ANIM_WINDOW_SIZE = 60;
export const BUILDING_ANIM_MIN_SAMPLES = 24;

export function stepDownBuildingAnimationLevel(
  level: BuildingAnimationLevel
): BuildingAnimationLevel {
  if (level === 'full') return 'simple';
  if (level === 'simple') return 'off';
  return 'off';
}

export interface BuildingAnimationStepResult {
  readonly steppedDown: boolean;
  readonly nextLevel: BuildingAnimationLevel;
  readonly avgMs: number;
  readonly overBudgetCount: number;
  readonly fps: number;
  readonly sampleCount: number;
}

export interface BuildingAnimationDiagnosticsSnapshot {
  readonly buildingAnimationLevel: BuildingAnimationLevel;
  readonly buildingAnimationFps: number;
  readonly buildingAnimationAvgMs: number;
  readonly buildingAnimationActiveCount: number;
}

function round2(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 100) / 100;
}

function sanitizeMs(value: number): number {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

export class BuildingAnimationPerformanceMonitor {
  private readonly tickSamplesMs: number[] = [];
  private readonly tickTimestampsMs: number[] = [];
  private overBudgetCount = 0;
  private activeCount = 0;
  private readonly windowSize: number;
  private readonly minSamples: number;
  private readonly budgetMs: number;

  constructor(options?: {
    readonly windowSize?: number;
    readonly minSamples?: number;
    readonly budgetMs?: number;
  }) {
    this.windowSize = Math.max(1, options?.windowSize ?? BUILDING_ANIM_WINDOW_SIZE);
    this.minSamples = Math.max(
      1,
      Math.min(this.windowSize, options?.minSamples ?? BUILDING_ANIM_MIN_SAMPLES)
    );
    this.budgetMs = Math.max(0.1, options?.budgetMs ?? BUILDING_ANIM_BUDGET_MS);
  }

  recordTick(
    durationMs: number,
    currentLevel: BuildingAnimationLevel,
    autoQualityEnabled: boolean,
    atMs: number = 0,
    activeCount: number = 0
  ): BuildingAnimationStepResult {
    const safeMs = sanitizeMs(durationMs);
    this.activeCount = Math.max(0, Math.floor(Number.isFinite(activeCount) ? activeCount : 0));
    this.tickSamplesMs.push(safeMs);
    if (this.tickSamplesMs.length > this.windowSize) {
      this.tickSamplesMs.shift();
    }
    if (safeMs > this.budgetMs) {
      this.overBudgetCount += 1;
    }

    if (Number.isFinite(atMs) && atMs > 0) {
      this.tickTimestampsMs.push(atMs);
      while (this.tickTimestampsMs.length > this.windowSize) {
        this.tickTimestampsMs.shift();
      }
    }

    const avgMs = this.getAvgMs();
    const fps = this.getFps();

    const recentOverBudget = this.tickSamplesMs.filter((ms) => ms > this.budgetMs).length;
    const shouldStepDown =
      autoQualityEnabled &&
      currentLevel !== 'off' &&
      this.tickSamplesMs.length >= this.minSamples &&
      avgMs > this.budgetMs &&
      recentOverBudget >= Math.ceil(this.tickSamplesMs.length * 0.6);

    if (!shouldStepDown) {
      return {
        steppedDown: false,
        nextLevel: currentLevel,
        avgMs,
        overBudgetCount: this.overBudgetCount,
        fps,
        sampleCount: this.tickSamplesMs.length,
      };
    }

    const nextLevel = stepDownBuildingAnimationLevel(currentLevel);
    this.tickSamplesMs.length = 0;
    this.tickTimestampsMs.length = 0;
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
    if (this.tickSamplesMs.length === 0) return 0;
    const sum = this.tickSamplesMs.reduce((acc, v) => acc + v, 0);
    return sum / this.tickSamplesMs.length;
  }

  getOverBudgetCount(): number {
    return this.overBudgetCount;
  }

  getActiveCount(): number {
    return this.activeCount;
  }

  getFps(): number {
    if (this.tickTimestampsMs.length < 2) return 0;
    const spanMs =
      this.tickTimestampsMs[this.tickTimestampsMs.length - 1] - this.tickTimestampsMs[0];
    if (spanMs <= 0) return 0;
    const fps = ((this.tickTimestampsMs.length - 1) * 1000) / spanMs;
    return Math.min(120, Math.max(0, fps));
  }

  getDiagnosticsSnapshot(opts: {
    readonly buildingAnimationLevel: BuildingAnimationLevel;
  }): BuildingAnimationDiagnosticsSnapshot {
    const safeLevel: BuildingAnimationLevel =
      opts.buildingAnimationLevel === 'off' ||
      opts.buildingAnimationLevel === 'simple' ||
      opts.buildingAnimationLevel === 'full'
        ? opts.buildingAnimationLevel
        : 'full';
    return {
      buildingAnimationLevel: safeLevel,
      buildingAnimationFps: round2(this.getFps()),
      buildingAnimationAvgMs: round2(this.getAvgMs()),
      buildingAnimationActiveCount: Math.max(0, Math.floor(this.activeCount)),
    };
  }

  reset(options?: { readonly clearCounters?: boolean }): void {
    this.tickSamplesMs.length = 0;
    this.tickTimestampsMs.length = 0;
    this.activeCount = 0;
    if (options?.clearCounters) {
      this.overBudgetCount = 0;
    }
  }
}
