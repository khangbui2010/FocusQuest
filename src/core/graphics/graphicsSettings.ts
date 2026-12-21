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
export type GraphicsEffectId = 'shadows';
export type GraphicsEffectLevel = ShadowEffectLevel;
export type GraphicsPresetId = 'off' | 'low' | 'medium' | 'high' | 'custom';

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
  off: Object.freeze({ shadows: 'off' }),
  low: Object.freeze({ shadows: 'simple' }),
  medium: Object.freeze({ shadows: 'full' }),
  high: Object.freeze({ shadows: 'full' }),
});

export interface GraphicsSettings {
  readonly preset: GraphicsPresetId;
  readonly effects: Readonly<GraphicsEffectsState>;
  readonly autoQuality: boolean;
}

/** Default for both new installs and existing saves missing `settings.graphics`. */
export const DEFAULT_GRAPHICS_SETTINGS: GraphicsSettings = Object.freeze({
  preset: 'medium',
  effects: Object.freeze({ ...GRAPHICS_PRESETS.medium }),
  autoQuality: true,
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

  return {
    preset,
    effects,
    autoQuality,
  };
}

/**
 * Applies a named preset and synchronizes all registered effects to the preset table.
 */
export function applyGraphicsPreset(
  current: GraphicsSettings,
  preset: Exclude<GraphicsPresetId, 'custom'>
): GraphicsSettings {
  return {
    preset,
    effects: { ...GRAPHICS_PRESETS[preset] },
    autoQuality: current.autoQuality,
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

export interface AutoQualityStepResult {
  readonly steppedDown: boolean;
  readonly nextLevel: ShadowEffectLevel;
  readonly medianMs: number;
  readonly sampleCount: number;
}

/**
 * Rolling median frame-duration monitor for session-only auto-quality step-down.
 * Never persists changes to storage; the user's saved preset remains intact.
 */
export class ShadowPerformanceMonitor {
  private readonly samples: number[] = [];
  private readonly windowSize: number;
  private readonly minSamples: number;
  private readonly budgetMs: number;

  constructor(options?: {
    windowSize?: number;
    minSamples?: number;
    budgetMs?: number;
  }) {
    this.windowSize = Math.max(1, options?.windowSize ?? AUTO_QUALITY_WINDOW_SIZE);
    this.minSamples = Math.max(1, Math.min(this.windowSize, options?.minSamples ?? AUTO_QUALITY_MIN_SAMPLES));
    this.budgetMs = options?.budgetMs ?? SHADOW_BUDGET_MS;
  }

  record(durationMs: number, currentLevel: ShadowEffectLevel, autoQualityEnabled: boolean): AutoQualityStepResult {
    if (Number.isFinite(durationMs) && durationMs >= 0) {
      this.samples.push(durationMs);
      if (this.samples.length > this.windowSize) {
        this.samples.shift();
      }
    }

    const medianMs = computeMedian(this.samples);
    if (
      !autoQualityEnabled ||
      currentLevel === 'off' ||
      this.samples.length < this.minSamples ||
      medianMs <= this.budgetMs
    ) {
      return {
        steppedDown: false,
        nextLevel: currentLevel,
        medianMs,
        sampleCount: this.samples.length,
      };
    }

    const nextLevel = stepDownShadowLevel(currentLevel);
    this.samples.length = 0; // Reset window so the new quality tier is measured cleanly
    return {
      steppedDown: nextLevel !== currentLevel,
      nextLevel,
      medianMs,
      sampleCount: 0,
    };
  }

  getMedianMs(): number {
    return computeMedian(this.samples);
  }

  getSampleCount(): number {
    return this.samples.length;
  }

  reset(): void {
    this.samples.length = 0;
  }
}
