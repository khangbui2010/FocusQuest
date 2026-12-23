/**
 * Extensible Graphics Settings registry, presets & session-only auto-quality monitor (P8.20 / VIS-2).
 *
 * Designed so future visual effects (bloom, color grading, WebGL shaders) can be added
 * by registering an entry in `GRAPHICS_EFFECTS` and adding preset values without changing
 * the `GraphicsSettings` storage shape or preset/override logic.
 *
 * Pure TypeScript: zero DOM, zero chrome.* calls.
 */

export type ShadowEffectLevel = 'off' | 'simple' | 'full';
export type SkyEffectLevel = 'off' | 'simple' | 'full';
export type MapAtmosphereEffectLevel = 'off' | 'simple' | 'full';
export type BuildingAnimationEffectLevel = 'off' | 'simple' | 'full';
export type GraphicsEffectId = 'shadows' | 'sky' | 'mapAtmosphere' | 'buildingAnimation';
export type GraphicsEffectLevel =
  | ShadowEffectLevel
  | SkyEffectLevel
  | MapAtmosphereEffectLevel
  | BuildingAnimationEffectLevel;
export type GraphicsPresetId = 'off' | 'low' | 'medium' | 'high' | 'custom';

/** Visual-only sky clock speed multiplier (never affects gameplay/timers/economy). */
export type SkyClockSpeed = 0.5 | 1 | 2 | 4 | 8;

export const SKY_CLOCK_SPEED_OPTIONS: readonly SkyClockSpeed[] = Object.freeze([
  0.5, 1, 2, 4, 8,
]);

export const DEFAULT_SKY_CLOCK_SPEED: SkyClockSpeed = 1;

export function isValidSkyClockSpeed(value: unknown): value is SkyClockSpeed {
  return (
    value === 0.5 || value === 1 || value === 2 || value === 4 || value === 8
  );
}

export interface GraphicsEffectDefinition<TLevel extends string = GraphicsEffectLevel> {
  readonly id: GraphicsEffectId;
  readonly levels: readonly TLevel[];
  readonly defaultLevel: TLevel;
  readonly labelKey: string;
  readonly descKey: string;
}

/**
 * Single registry of implemented graphics effects.
 * Never add unimplemented effects here (Settings UI iterates only over this registry).
 */
export const GRAPHICS_EFFECTS: Readonly<Record<GraphicsEffectId, GraphicsEffectDefinition>> =
  Object.freeze({
    shadows: Object.freeze({
      id: 'shadows',
      levels: Object.freeze(['off', 'simple', 'full'] as const),
      defaultLevel: 'full',
      labelKey: 'settings.graphics.effect.shadows.label',
      descKey: 'settings.graphics.effect.shadows.desc',
    }),
    sky: Object.freeze({
      id: 'sky',
      levels: Object.freeze(['off', 'simple', 'full'] as const),
      defaultLevel: 'full',
      labelKey: 'settings.graphics.effect.sky.label',
      descKey: 'settings.graphics.effect.sky.desc',
    }),
    mapAtmosphere: Object.freeze({
      id: 'mapAtmosphere',
      levels: Object.freeze(['off', 'simple', 'full'] as const),
      defaultLevel: 'full',
      labelKey: 'settings.graphics.effect.mapAtmosphere.label',
      descKey: 'settings.graphics.effect.mapAtmosphere.desc',
    }),
    buildingAnimation: Object.freeze({
      id: 'buildingAnimation',
      levels: Object.freeze(['off', 'simple', 'full'] as const),
      defaultLevel: 'full',
      labelKey: 'settings.graphics.effect.buildingAnimation.label',
      descKey: 'settings.graphics.effect.buildingAnimation.desc',
    }),
  });

export const GRAPHICS_EFFECT_IDS: readonly GraphicsEffectId[] = Object.freeze(
  Object.keys(GRAPHICS_EFFECTS) as GraphicsEffectId[]
);

export const GRAPHICS_PRESET_ORDER: readonly GraphicsPresetId[] = Object.freeze([
  'off',
  'low',
  'medium',
  'high',
  'custom',
]);

export type GraphicsEffectsState = Record<GraphicsEffectId, GraphicsEffectLevel>;

/**
 * Centralized preset table mapping each non-custom preset to exact effect levels.
 */
export const GRAPHICS_PRESETS: Readonly<
  Record<Exclude<GraphicsPresetId, 'custom'>, Readonly<GraphicsEffectsState>>
> = Object.freeze({
  off: Object.freeze({ shadows: 'off', sky: 'off', mapAtmosphere: 'off', buildingAnimation: 'off' }),
  low: Object.freeze({ shadows: 'simple', sky: 'simple', mapAtmosphere: 'simple', buildingAnimation: 'simple' }),
  medium: Object.freeze({ shadows: 'full', sky: 'full', mapAtmosphere: 'full', buildingAnimation: 'full' }),
  high: Object.freeze({ shadows: 'full', sky: 'full', mapAtmosphere: 'full', buildingAnimation: 'full' }),
});

export interface GraphicsSettings {
  readonly preset: GraphicsPresetId;
  readonly effects: Readonly<GraphicsEffectsState>;
  readonly autoQuality: boolean;
  readonly skyClockSpeed?: SkyClockSpeed;
}

/** Default for both new installs and existing saves missing `settings.graphics`. */
export const DEFAULT_GRAPHICS_SETTINGS: GraphicsSettings = Object.freeze({
  preset: 'medium',
  effects: Object.freeze({ ...GRAPHICS_PRESETS.medium }),
  autoQuality: true,
  skyClockSpeed: DEFAULT_SKY_CLOCK_SPEED,
});

export const SHADOW_BUDGET_MS = 4;
export const AUTO_QUALITY_WINDOW_SIZE = 60;
export const AUTO_QUALITY_MIN_SAMPLES = 20;

export function isValidGraphicsPreset(value: unknown): value is GraphicsPresetId {
  return (
    value === 'off' ||
    value === 'low' ||
    value === 'medium' ||
    value === 'high' ||
    value === 'custom'
  );
}

export function isValidEffectLevel(effectId: GraphicsEffectId, value: unknown): value is GraphicsEffectLevel {
  const def = GRAPHICS_EFFECTS[effectId];
  return typeof value === 'string' && (def.levels as readonly string[]).includes(value);
}

export function cloneDefaultGraphicsSettings(): GraphicsSettings {
  return {
    preset: DEFAULT_GRAPHICS_SETTINGS.preset,
    effects: { ...DEFAULT_GRAPHICS_SETTINGS.effects },
    autoQuality: DEFAULT_GRAPHICS_SETTINGS.autoQuality,
    skyClockSpeed: DEFAULT_SKY_CLOCK_SPEED,
  };
}

/**
 * Strict validator for runtime message handlers (`SET_GRAPHICS_SETTINGS`).
 */
export function isValidGraphicsSettings(value: unknown): value is GraphicsSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const rec = value as Record<string, unknown>;
  if (!isValidGraphicsPreset(rec.preset)) return false;
  if (typeof rec.autoQuality !== 'boolean') return false;
  if (rec.skyClockSpeed !== undefined && !isValidSkyClockSpeed(rec.skyClockSpeed)) return false;
  if (!rec.effects || typeof rec.effects !== 'object' || Array.isArray(rec.effects)) return false;
  const effects = rec.effects as Record<string, unknown>;
  for (const id of GRAPHICS_EFFECT_IDS) {
    if (!isValidEffectLevel(id, effects[id])) return false;
  }
  return true;
}

/**
 * Lenient sanitizer for storage reads and legacy save imports.
 * Any missing, unknown, or corrupt field gracefully falls back to `medium` defaults.
 */
export function sanitizeGraphicsSettings(raw: unknown): GraphicsSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return cloneDefaultGraphicsSettings();
  }
  const rec = raw as Record<string, unknown>;
  const preset: GraphicsPresetId = isValidGraphicsPreset(rec.preset)
    ? rec.preset
    : DEFAULT_GRAPHICS_SETTINGS.preset;
  const autoQuality =
    typeof rec.autoQuality === 'boolean'
      ? rec.autoQuality
      : DEFAULT_GRAPHICS_SETTINGS.autoQuality;

  const baseEffects: GraphicsEffectsState =
    preset !== 'custom'
      ? { ...GRAPHICS_PRESETS[preset] }
      : { ...DEFAULT_GRAPHICS_SETTINGS.effects };

  const rawEffects =
    rec.effects && typeof rec.effects === 'object' && !Array.isArray(rec.effects)
      ? (rec.effects as Record<string, unknown>)
      : null;

  const effects: GraphicsEffectsState = { ...baseEffects };
  for (const id of GRAPHICS_EFFECT_IDS) {
    if (rawEffects && isValidEffectLevel(id, rawEffects[id])) {
      effects[id] = rawEffects[id];
    } else if (preset !== 'custom') {
      effects[id] = GRAPHICS_PRESETS[preset][id];
    } else {
      effects[id] = GRAPHICS_EFFECTS[id].defaultLevel;
    }
  }

  const skyClockSpeed: SkyClockSpeed = isValidSkyClockSpeed(rec.skyClockSpeed)
    ? rec.skyClockSpeed
    : DEFAULT_SKY_CLOCK_SPEED;

  return {
    preset,
    effects,
    autoQuality,
    skyClockSpeed,
  };
}

/**
 * Applies a named preset and synchronizes all registered effects to the preset table.
 * Preserves the user's chosen `skyClockSpeed`.
 */
export function applyGraphicsPreset(
  current: GraphicsSettings,
  preset: Exclude<GraphicsPresetId, 'custom'>
): GraphicsSettings {
  return {
    preset,
    effects: { ...GRAPHICS_PRESETS[preset] },
    autoQuality: current.autoQuality,
    skyClockSpeed: isValidSkyClockSpeed(current.skyClockSpeed)
      ? current.skyClockSpeed
      : DEFAULT_SKY_CLOCK_SPEED,
  };
}

/**
 * Applies a single effect override and switches the displayed preset to `'custom'`.
 */
export function applyGraphicsEffectOverride(
  current: GraphicsSettings,
  effectId: GraphicsEffectId,
  level: GraphicsEffectLevel
): GraphicsSettings {
  const safeLevel = isValidEffectLevel(effectId, level)
    ? level
    : GRAPHICS_EFFECTS[effectId].defaultLevel;
  return {
    preset: 'custom',
    effects: {
      ...current.effects,
      [effectId]: safeLevel,
    },
    autoQuality: current.autoQuality,
    skyClockSpeed: isValidSkyClockSpeed(current.skyClockSpeed)
      ? current.skyClockSpeed
      : DEFAULT_SKY_CLOCK_SPEED,
  };
}

export function setGraphicsAutoQuality(
  current: GraphicsSettings,
  autoQuality: boolean
): GraphicsSettings {
  return {
    preset: current.preset,
    effects: { ...current.effects },
    autoQuality: Boolean(autoQuality),
    skyClockSpeed: isValidSkyClockSpeed(current.skyClockSpeed)
      ? current.skyClockSpeed
      : DEFAULT_SKY_CLOCK_SPEED,
  };
}

/**
 * Updates the visual-only sky clock speed without altering presets or effects.
 */
export function setSkyClockSpeed(
  current: GraphicsSettings,
  speed: SkyClockSpeed
): GraphicsSettings {
  return {
    preset: current.preset,
    effects: { ...current.effects },
    autoQuality: current.autoQuality,
    skyClockSpeed: isValidSkyClockSpeed(speed) ? speed : DEFAULT_SKY_CLOCK_SPEED,
  };
}

export function stepDownShadowLevel(level: ShadowEffectLevel): ShadowEffectLevel {
  if (level === 'full') return 'simple';
  if (level === 'simple') return 'off';
  return 'off';
}

export function computeMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) * 0.5;
}

export const DIAGNOSTICS_RATE_WINDOW_MS = 60_000;

export interface ShadowUpdateMetrics {
  readonly buildingMs: number;
  readonly treeMs: number;
  readonly level: ShadowEffectLevel;
  readonly atMs?: number;
}

export interface GraphicsDiagnosticSnapshot {
  readonly shadowLevel: ShadowEffectLevel;
  readonly autoQuality: boolean;
  readonly autoReduced: boolean;
  readonly budgetMs: number;
  readonly sampleCount: number;
  readonly buildingMedianMs: number;
  readonly treeMedianMs: number;
  readonly totalMedianMs: number;
  readonly redrawsPerMin: number;
  readonly longTaskCount: number;
  readonly skyLevel?: SkyEffectLevel;
  readonly skyBackend?: 'webgl2' | 'canvas2d' | 'css';
  readonly skyAvgMs?: number;
  readonly skyFps?: number;
  readonly skyContextLost?: number;
  readonly webgl2Available?: boolean;
  readonly mapAtmosphereLevel?: MapAtmosphereEffectLevel;
  readonly mapAtmosphereBackend?: 'canvas2d' | 'off';
  readonly mapAtmosphereAvgMs?: number;
  readonly mapAtmosphereFps?: number;
  readonly skyClockSpeed?: SkyClockSpeed;
  readonly buildingAnimationLevel?: BuildingAnimationEffectLevel;
  readonly buildingAnimationFps?: number;
  readonly buildingAnimationAvgMs?: number;
  readonly buildingAnimationActiveCount?: number;
}

export interface AutoQualityStepResult {
  readonly steppedDown: boolean;
  readonly nextLevel: ShadowEffectLevel;
  readonly medianMs: number;
  readonly buildingMedianMs: number;
  readonly treeMedianMs: number;
  readonly totalMedianMs: number;
  readonly sampleCount: number;
}

function sanitizeNonNegativeMs(value: number): number {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function roundDiagMs(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 100) / 100;
}

/**
 * In-memory rolling median frame-duration monitor for session-only auto-quality step-down
 * and privacy-safe graphics diagnostics. Never persists changes to storage; the user's
 * saved preset remains intact.
 *
 * `budgetMs` (default 4 ms) applies to the combined cost of one shadow update:
 *   totalMs = buildingMs + treeMs
 */
export class ShadowPerformanceMonitor {
  private readonly buildingSamples: number[] = [];
  private readonly treeSamples: number[] = [];
  private readonly totalSamples: number[] = [];
  private readonly redrawTimestampsMs: number[] = [];
  private longTaskCount = 0;
  private readonly windowSize: number;
  private readonly minSamples: number;
  private readonly budgetMs: number;

  constructor(options?: {
    windowSize?: number;
    minSamples?: number;
    budgetMs?: number;
  }) {
    this.windowSize = Math.max(1, options?.windowSize ?? AUTO_QUALITY_WINDOW_SIZE);
    this.minSamples = Math.max(
      1,
      Math.min(this.windowSize, options?.minSamples ?? AUTO_QUALITY_MIN_SAMPLES)
    );
    this.budgetMs = options?.budgetMs ?? SHADOW_BUDGET_MS;
  }

  private pruneRedrawTimestamps(nowMs: number): void {
    const cutoff = nowMs - DIAGNOSTICS_RATE_WINDOW_MS;
    while (this.redrawTimestampsMs.length > 0 && this.redrawTimestampsMs[0] < cutoff) {
      this.redrawTimestampsMs.shift();
    }
  }

  /**
   * Records one shadow update consisting of building shadow pass + tree shadow pass.
   * Auto-quality step-down evaluates the rolling median of `totalMs = buildingMs + treeMs`.
   */
  recordBreakdown(
    input: { readonly buildingMs: number; readonly treeMs: number; readonly atMs?: number },
    currentLevel: ShadowEffectLevel,
    autoQualityEnabled: boolean
  ): AutoQualityStepResult {
    const buildingMs = sanitizeNonNegativeMs(input.buildingMs);
    const treeMs = sanitizeNonNegativeMs(input.treeMs);
    const totalMs = buildingMs + treeMs;
    const atMs = Number.isFinite(input.atMs) ? (input.atMs as number) : Date.now();

    this.buildingSamples.push(buildingMs);
    this.treeSamples.push(treeMs);
    this.totalSamples.push(totalMs);
    if (this.totalSamples.length > this.windowSize) {
      this.buildingSamples.shift();
      this.treeSamples.shift();
      this.totalSamples.shift();
    }

    this.redrawTimestampsMs.push(atMs);
    this.pruneRedrawTimestamps(atMs);

    const buildingMedianMs = computeMedian(this.buildingSamples);
    const treeMedianMs = computeMedian(this.treeSamples);
    const totalMedianMs = computeMedian(this.totalSamples);

    if (
      !autoQualityEnabled ||
      currentLevel === 'off' ||
      this.totalSamples.length < this.minSamples ||
      totalMedianMs <= this.budgetMs
    ) {
      return {
        steppedDown: false,
        nextLevel: currentLevel,
        medianMs: totalMedianMs,
        buildingMedianMs,
        treeMedianMs,
        totalMedianMs,
        sampleCount: this.totalSamples.length,
      };
    }

    const nextLevel = stepDownShadowLevel(currentLevel);
    // Reset sample windows so the new quality tier is measured cleanly
    this.buildingSamples.length = 0;
    this.treeSamples.length = 0;
    this.totalSamples.length = 0;
    return {
      steppedDown: nextLevel !== currentLevel,
      nextLevel,
      medianMs: totalMedianMs,
      buildingMedianMs,
      treeMedianMs,
      totalMedianMs,
      sampleCount: 0,
    };
  }

  /** Backward-compatible single-duration entry point (treats duration as building pass). */
  record(
    durationMs: number,
    currentLevel: ShadowEffectLevel,
    autoQualityEnabled: boolean
  ): AutoQualityStepResult {
    return this.recordBreakdown(
      { buildingMs: durationMs, treeMs: 0 },
      currentLevel,
      autoQualityEnabled
    );
  }

  recordLongTask(): void {
    this.longTaskCount += 1;
  }

  getBuildingMedianMs(): number {
    return computeMedian(this.buildingSamples);
  }

  getTreeMedianMs(): number {
    return computeMedian(this.treeSamples);
  }

  getTotalMedianMs(): number {
    return computeMedian(this.totalSamples);
  }

  getMedianMs(): number {
    return this.getTotalMedianMs();
  }

  getSampleCount(): number {
    return this.totalSamples.length;
  }

  getRedrawsPerMinute(nowMs: number = Date.now()): number {
    this.pruneRedrawTimestamps(nowMs);
    return this.redrawTimestampsMs.length;
  }

  getLongTaskCount(): number {
    return this.longTaskCount;
  }

  getDiagnosticsSnapshot(opts: {
    readonly shadowLevel: ShadowEffectLevel;
    readonly autoQuality: boolean;
    readonly autoReduced: boolean;
    readonly nowMs?: number;
  }): GraphicsDiagnosticSnapshot {
    const safeLevel: ShadowEffectLevel =
      opts.shadowLevel === 'off' || opts.shadowLevel === 'simple' || opts.shadowLevel === 'full'
        ? opts.shadowLevel
        : 'full';
    return {
      shadowLevel: safeLevel,
      autoQuality: Boolean(opts.autoQuality),
      autoReduced: Boolean(opts.autoReduced),
      budgetMs: roundDiagMs(this.budgetMs),
      sampleCount: Math.max(0, Math.floor(this.totalSamples.length)),
      buildingMedianMs: roundDiagMs(this.getBuildingMedianMs()),
      treeMedianMs: roundDiagMs(this.getTreeMedianMs()),
      totalMedianMs: roundDiagMs(this.getTotalMedianMs()),
      redrawsPerMin: Math.max(0, Math.floor(this.getRedrawsPerMinute(opts.nowMs))),
      longTaskCount: Math.max(0, Math.floor(this.longTaskCount)),
    };
  }

  reset(options?: { readonly clearLongTasks?: boolean; readonly clearRedrawHistory?: boolean }): void {
    this.buildingSamples.length = 0;
    this.treeSamples.length = 0;
    this.totalSamples.length = 0;
    if (options?.clearRedrawHistory) {
      this.redrawTimestampsMs.length = 0;
    }
    if (options?.clearLongTasks) {
      this.longTaskCount = 0;
    }
  }
}
