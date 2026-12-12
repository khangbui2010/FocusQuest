/**
 * Milestone PACE-2a (PHASE 6.10): 11-Era Pacing & Economy Verification Simulator
 *
 * Strictly design/simulation verification (zero mutations to `src/`, `public/`, `__tests__/`, `tools/`).
 * Imports real pure engines & Era 1-5 data directly from `src/core/`:
 * - RewardEngine, calculatePlayerLevel, QuestEngine, landExpansion, applyCostDiscount
 * - UNIFIED_BUILDING_LINES, calculateUpgradeCost, getLineEffectRateAtLevel
 * - UPGRADE_JOB_BAND_RULES, getPlaceJobSpec, getUpgradeJobSpec
 * - getVillagerRecruitCost, getBronzeVillagerRecruitCost, getIronVillagerRecruitCost
 *
 * Note: Parametric Era 6 (RENAISSANCE) uses `docs/design_era_4_6.md`; Era 7-11 (INDUSTRIAL,
 * ELECTRIC, MODERN, FUTURISTIC, INTERPLANETARY) use explicit parametric extrapolations marked
 * clearly as extrapolated curves for unimplemented Eras.
 *
 * Run: `npx tsx scripts/simulatePacing.ts`
 * Typecheck: `npm run lint`
 */

import { RewardEngine } from '../src/core/reward/rewardEngine.ts';
import { calculatePlayerLevel } from '../src/core/economy/levelSystem.ts';
import {
  applyCompletedSession,
  claimQuest,
  createInitialQuestState,
  getActiveQuestDefinitions,
  rolloverQuestState,
} from '../src/core/quests/questEngine.ts';
import { applyCostDiscount } from '../src/core/civilization/villagerBuffs.ts';
import { getExpansionCost, getExpansionRequiredLevel } from '../src/core/civilization/landExpansion.ts';
import {
  BRONZE_VILLAGER_BASE_RECRUIT_COST,
  BRONZE_VILLAGER_RECRUIT_COST_RATIO,
  BUILDING_BUILD_COST_DISCOUNT_CAP,
  BUILDING_BUILD_TIME_REDUCTION_CAP,
  BUILDING_EXPAND_TIME_REDUCTION_CAP,
  BUILDING_IRON_HEAVY_UPGRADE_DISCOUNT_CAP,
  BUILDING_LAND_COST_DISCOUNT_CAP,
  BUILDING_RECRUIT_COST_DISCOUNT_CAP,
  BUILDING_UPGRADE_COST_DISCOUNT_CAP,
  BUILDING_UPGRADE_TIME_REDUCTION_CAP,
  ERA_COIN_BONUS_CAPS,
  ERA_O4_LANE_CAPS,
  INITIAL_CHUNK_COUNT,
  IRON_VILLAGER_BASE_RECRUIT_COST,
  IRON_VILLAGER_RECRUIT_COST_RATIO,
  MAX_ACTIVE_CONSTRUCTION_JOBS_CAP,
  MAX_ERA_MATCHED_PLACE_JOB_MINUTES,
  MAX_SINGLE_UPGRADE_JOB_MINUTES,
  MIN_CONSTRUCTION_DURATION_SECONDS,
  VILLAGER_BASE_RECRUIT_COST,
  VILLAGER_RECRUIT_COST_RATIO,
  type EraO4LaneCaps,
} from '../src/core/civilization/constants.ts';
import {
  UNIFIED_BUILDING_LINES,
  calculateUpgradeCost,
  getLineEffectRateAtLevel,
} from '../src/core/civilization/buildingCatalog.ts';
import { getBuildingPlacementLimit } from '../src/core/civilization/buildingUpgrade.ts';
import { ERA_ADVANCE_FEE_DATA } from '../src/core/civilization/eraRules.ts';
import {
  UPGRADE_JOB_BAND_RULES,
  getPlaceJobSpec,
  getUpgradeJobSpec,
} from '../src/core/civilization/jobs.ts';
import {
  getBronzeVillagerRecruitCost,
  getIronVillagerRecruitCost,
  getVillagerRecruitCost,
} from '../src/core/civilization/villager.ts';
import type { QuestState } from '../src/types/quests.ts';
import type { SessionMode } from '../src/types/session.ts';

export type PaceEra =
  | 'STONE_AGE'
  | 'BRONZE_AGE'
  | 'IRON_AGE'
  | 'CLASSICAL'
  | 'MEDIEVAL'
  | 'RENAISSANCE'
  | 'INDUSTRIAL'
  | 'ELECTRIC'
  | 'MODERN'
  | 'FUTURISTIC'
  | 'INTERPLANETARY';

export const PACE_ERAS: readonly PaceEra[] = [
  'STONE_AGE',
  'BRONZE_AGE',
  'IRON_AGE',
  'CLASSICAL',
  'MEDIEVAL',
  'RENAISSANCE',
  'INDUSTRIAL',
  'ELECTRIC',
  'MODERN',
  'FUTURISTIC',
  'INTERPLANETARY',
] as const;

export const BAND_WIDTH_BY_ERA: Readonly<Record<PaceEra, number>> = {
  STONE_AGE: 5,
  BRONZE_AGE: 5,
  IRON_AGE: 5,
  CLASSICAL: 7,
  MEDIEVAL: 8,
  RENAISSANCE: 9,
  INDUSTRIAL: 11,
  ELECTRIC: 12,
  MODERN: 14,
  FUTURISTIC: 16,
  INTERPLANETARY: 18,
};

export const TARGET_DAYS_BY_ERA: Readonly<Partial<Record<PaceEra, {
  readonly nextEra: PaceEra;
  readonly targetDurationDays: number;
  readonly targetCumDays: number;
  readonly tolerancePct: number;
}>>> = {
  STONE_AGE:      { nextEra: 'BRONZE_AGE',     targetDurationDays:  4, targetCumDays:   4, tolerancePct: 7 },
  BRONZE_AGE:     { nextEra: 'IRON_AGE',       targetDurationDays:  7, targetCumDays:  11, tolerancePct: 7 },
  IRON_AGE:       { nextEra: 'CLASSICAL',      targetDurationDays: 12, targetCumDays:  23, tolerancePct: 7 },
  CLASSICAL:      { nextEra: 'MEDIEVAL',       targetDurationDays: 18, targetCumDays:  41, tolerancePct: 7 },
  MEDIEVAL:       { nextEra: 'RENAISSANCE',    targetDurationDays: 25, targetCumDays:  66, tolerancePct: 7 },
  RENAISSANCE:    { nextEra: 'INDUSTRIAL',     targetDurationDays: 34, targetCumDays: 100, tolerancePct: 7 },
  INDUSTRIAL:     { nextEra: 'ELECTRIC',       targetDurationDays: 45, targetCumDays: 145, tolerancePct: 10 },
  ELECTRIC:       { nextEra: 'MODERN',         targetDurationDays: 57, targetCumDays: 202, tolerancePct: 10 },
  MODERN:         { nextEra: 'FUTURISTIC',     targetDurationDays: 70, targetCumDays: 272, tolerancePct: 10 },
  FUTURISTIC:     { nextEra: 'INTERPLANETARY', targetDurationDays: 85, targetCumDays: 357, tolerancePct: 10 },
};

export interface EraGateSpec {
  readonly feeCoins: number;
  readonly minTotalFocusMinutes: number;
}

export type GateMap = Readonly<Partial<Record<PaceEra, EraGateSpec>>>;

export const CURRENT_GATES_ERA1TO6: GateMap = {
  STONE_AGE:   { feeCoins: ERA_ADVANCE_FEE_DATA.STONE_AGE!.feeCoins,   minTotalFocusMinutes: ERA_ADVANCE_FEE_DATA.STONE_AGE!.minTotalFocusMinutes },
  BRONZE_AGE:  { feeCoins: ERA_ADVANCE_FEE_DATA.BRONZE_AGE!.feeCoins,  minTotalFocusMinutes: ERA_ADVANCE_FEE_DATA.BRONZE_AGE!.minTotalFocusMinutes },
  IRON_AGE:    { feeCoins: ERA_ADVANCE_FEE_DATA.IRON_AGE!.feeCoins,    minTotalFocusMinutes: ERA_ADVANCE_FEE_DATA.IRON_AGE!.minTotalFocusMinutes },
  CLASSICAL:   { feeCoins: ERA_ADVANCE_FEE_DATA.CLASSICAL!.feeCoins,   minTotalFocusMinutes: ERA_ADVANCE_FEE_DATA.CLASSICAL!.minTotalFocusMinutes },
  MEDIEVAL:    { feeCoins: ERA_ADVANCE_FEE_DATA.MEDIEVAL!.feeCoins,    minTotalFocusMinutes: ERA_ADVANCE_FEE_DATA.MEDIEVAL!.minTotalFocusMinutes },
  RENAISSANCE: { feeCoins: ERA_ADVANCE_FEE_DATA.RENAISSANCE!.feeCoins, minTotalFocusMinutes: ERA_ADVANCE_FEE_DATA.RENAISSANCE!.minTotalFocusMinutes },
};

export const PROPOSED_GATES_PACE2A: GateMap = {
  STONE_AGE:   { feeCoins:   1550, minTotalFocusMinutes:   420 }, // 87.5% of 480m
  BRONZE_AGE:  { feeCoins:   4700, minTotalFocusMinutes:  1140 }, // 86.4% of 1,320m
  IRON_AGE:    { feeCoins:  10400, minTotalFocusMinutes:  2340 }, // 84.8% of 2,760m
  CLASSICAL:   { feeCoins:  18500, minTotalFocusMinutes:  4200 }, // 85.4% of 4,920m
  MEDIEVAL:    { feeCoins:  32000, minTotalFocusMinutes:  6780 }, // 85.6% of 7,920m
  RENAISSANCE: { feeCoins:  58000, minTotalFocusMinutes: 10200 }, // 85.0% of 12,000m
  INDUSTRIAL:  { feeCoins:  92500, minTotalFocusMinutes: 14820 }, // 85.2% of 17,400m
  ELECTRIC:    { feeCoins: 143000, minTotalFocusMinutes: 20640 }, // 85.1% of 24,240m
  MODERN:      { feeCoins: 218000, minTotalFocusMinutes: 27720 }, // 84.9% of 32,640m
  FUTURISTIC:  { feeCoins: 327000, minTotalFocusMinutes: 36420 }, // 85.0% of 42,840m
};

const O4_CAPS_BY_ERA: Readonly<Record<PaceEra, EraO4LaneCaps>> = {
  STONE_AGE: ERA_O4_LANE_CAPS.STONE_AGE,
  BRONZE_AGE: ERA_O4_LANE_CAPS.BRONZE_AGE,
  IRON_AGE: ERA_O4_LANE_CAPS.IRON_AGE,
  CLASSICAL: ERA_O4_LANE_CAPS.CLASSICAL,
  MEDIEVAL: ERA_O4_LANE_CAPS.MEDIEVAL,
  RENAISSANCE: ERA_O4_LANE_CAPS.RENAISSANCE,
  INDUSTRIAL: ERA_O4_LANE_CAPS.INDUSTRIAL,
  ELECTRIC: ERA_O4_LANE_CAPS.ELECTRIC,
  MODERN: ERA_O4_LANE_CAPS.MODERN,
  FUTURISTIC: ERA_O4_LANE_CAPS.FUTURISTIC,
  INTERPLANETARY: ERA_O4_LANE_CAPS.INTERPLANETARY,
};

type StrategyId =
  | 'NO_INVEST'
  | 'OPTIMAL_BALANCED'
  | 'OPTIMAL_AGGRESSIVE'
  | 'CASUAL_SUBOPTIMAL'
  | 'DISCOUNT_ONLY_EXPLOIT';

type EffectLane =
  | 'COIN_BONUS'
  | 'VILLAGER_CAPACITY'
  | 'UPGRADE_COST_DISCOUNT'
  | 'BUILD_COST_DISCOUNT'
  | 'LAND_COST_DISCOUNT'
  | 'RECRUIT_COST_DISCOUNT'
  | 'BUILD_TIME_REDUCTION'
  | 'UPGRADE_TIME_REDUCTION'
  | 'EXPAND_TIME_REDUCTION'
  | 'ALL_JOB_TIME_REDUCTION'
  | 'IRON_HEAVY_UPGRADE_DISCOUNT'
  | 'ACTIVE_JOB_SLOTS';

interface SimBandSpec {
  readonly era: PaceEra;
  readonly minLevel: number;
  readonly maxLevel: number;
  readonly levelCount: number;
  readonly costMultiplier: number;
  readonly anchorCost: number;
}

interface SimLineSpec {
  readonly lineId: string;
  readonly unlockEra: PaceEra;
  readonly footprint: { readonly width: number; readonly height: number };
  readonly baseCost: number;
  readonly bands: readonly SimBandSpec[];
  readonly buildLimitByEra: Readonly<Record<PaceEra, number>>;
  readonly maxLevelByEra: Readonly<Record<PaceEra, number>>;
  readonly placeCrew: number;
  readonly placeSeconds: number;
  readonly primaryLane: EffectLane;
  readonly isCouncil?: boolean;
  readonly effects: readonly {
    readonly lane: EffectLane;
    readonly isPrimary: boolean;
    readonly rateAtLevel: (lv: number) => number;
  }[];
}

function getEraIdx(era: PaceEra): number {
  return PACE_ERAS.indexOf(era);
}

function buildBandsFromSpec(
  unlockEra: PaceEra,
  baseCost: number,
  mults: Readonly<Partial<Record<PaceEra, number>>>,
  opts?: {
    isCouncil?: boolean;
    existingBands?: ReadonlyArray<{ era: string; minLevel: number; maxLevel: number; costMultiplier: number; bandBaseCost?: number }>;
  }
): readonly SimBandSpec[] {
  const unlockIdx = getEraIdx(unlockEra);
  const out: SimBandSpec[] = [];
  let runningAnchor = baseCost;
  let runningMin = 1;

  for (let i = unlockIdx; i < PACE_ERAS.length; i += 1) {
    const e = PACE_ERAS[i];
    const existing = opts?.existingBands?.find((b) => b.era === e);
    if (opts?.isCouncil) {
      const mult = existing?.costMultiplier ?? mults[e] ?? 1.06;
      const anchor = existing?.bandBaseCost ?? runningAnchor;
      out.push({
        era: e,
        minLevel: runningMin,
        maxLevel: runningMin,
        levelCount: 1,
        costMultiplier: mult,
        anchorCost: anchor,
      });
      runningAnchor = anchor * mult;
      runningMin += 1;
      continue;
    }
    if (existing) {
      const levelCount = existing.maxLevel - existing.minLevel + 1;
      const anchor = existing.bandBaseCost ?? runningAnchor;
      out.push({
        era: e,
        minLevel: existing.minLevel,
        maxLevel: existing.maxLevel,
        levelCount,
        costMultiplier: existing.costMultiplier,
        anchorCost: anchor,
      });
      runningAnchor = anchor * Math.pow(existing.costMultiplier, levelCount);
      runningMin = existing.maxLevel + 1;
    } else {
      const w = BAND_WIDTH_BY_ERA[e];
      const mult = mults[e] ?? 1.02;
      out.push({
        era: e,
        minLevel: runningMin,
        maxLevel: runningMin + w - 1,
        levelCount: w,
        costMultiplier: mult,
        anchorCost: runningAnchor,
      });
      runningAnchor = runningAnchor * Math.pow(mult, w);
      runningMin += w;
    }
  }
  return out;
}

export function buildAll26Lines(): readonly SimLineSpec[] {
  const laterMults: Record<string, Partial<Record<PaceEra, number>>> = {
    line_provisions: { RENAISSANCE: 1.045, INDUSTRIAL: 1.04, ELECTRIC: 1.03, MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 },
    line_dwelling:   { RENAISSANCE: 1.04,  INDUSTRIAL: 1.035, ELECTRIC: 1.028, MODERN: 1.022, FUTURISTIC: 1.018, INTERPLANETARY: 1.015 },
    line_wisdom:     { RENAISSANCE: 1.045, INDUSTRIAL: 1.04, ELECTRIC: 1.03, MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 },
    line_hearth:     { RENAISSANCE: 1.03,  INDUSTRIAL: 1.025, ELECTRIC: 1.02, MODERN: 1.018, FUTURISTIC: 1.015, INTERPLANETARY: 1.012 },
    line_monument:   { RENAISSANCE: 1.045, INDUSTRIAL: 1.04, ELECTRIC: 1.03, MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 },
    line_survey:     { RENAISSANCE: 1.045, INDUSTRIAL: 1.04, ELECTRIC: 1.03, MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 },
    line_workshop:   { RENAISSANCE: 1.045, INDUSTRIAL: 1.04, ELECTRIC: 1.03, MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 },
    line_council:    { RENAISSANCE: 1.10,  INDUSTRIAL: 1.08, ELECTRIC: 1.07, MODERN: 1.06,  FUTURISTIC: 1.05, INTERPLANETARY: 1.04 },
    line_aqueduct:   { RENAISSANCE: 1.045, INDUSTRIAL: 1.04, ELECTRIC: 1.03, MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 },
    line_guildhouse: { RENAISSANCE: 1.045, INDUSTRIAL: 1.04, ELECTRIC: 1.03, MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 },
    line_amphitheater: { RENAISSANCE: 1.05, INDUSTRIAL: 1.04, ELECTRIC: 1.03, MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 },
    line_academy:    { RENAISSANCE: 1.05,  INDUSTRIAL: 1.04, ELECTRIC: 1.03, MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 },
    line_windmill:   { RENAISSANCE: 1.05,  INDUSTRIAL: 1.04, ELECTRIC: 1.03, MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 },
    line_keep:       { RENAISSANCE: 1.05,  INDUSTRIAL: 1.04, ELECTRIC: 1.03, MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 },
  };

  const makeLimitMap = (unlockEra: PaceEra, fn: (e: PaceEra) => number): Record<PaceEra, number> => {
    const m = {} as Record<PaceEra, number>;
    for (const e of PACE_ERAS) {
      m[e] = getEraIdx(e) < getEraIdx(unlockEra) ? 0 : fn(e);
    }
    return m;
  };
  const makeMaxMap = (bands: readonly SimBandSpec[], unlockEra: PaceEra): Record<PaceEra, number> => {
    const m = {} as Record<PaceEra, number>;
    for (const e of PACE_ERAS) {
      m[e] = getEraIdx(e) < getEraIdx(unlockEra) ? 0 : (bands.find((b) => b.era === e)?.maxLevel ?? 0);
    }
    return m;
  };

  // Deduplicated 16 implemented lines directly from src/core/
  const existing: SimLineSpec[] = UNIFIED_BUILDING_LINES.map((def) => {
    const unlockEra = (def.unlockEra ?? def.era) as PaceEra;
    const isCouncil = def.id === 'line_council';
    const placeJob = getPlaceJobSpec(def.id);
    const lineEffects = def.lineEffects ?? [];
    const bands = buildBandsFromSpec(
      unlockEra,
      def.baseCost,
      laterMults[def.id] ?? { RENAISSANCE: 1.05, INDUSTRIAL: 1.04, ELECTRIC: 1.03, MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 },
      {
        isCouncil,
        existingBands: (def.skinBands ?? []).map((b) => ({
          era: b.era,
          minLevel: b.minLevel,
          maxLevel: b.maxLevel,
          costMultiplier: b.costMultiplier,
          bandBaseCost: b.bandBaseCost,
        })),
      }
    );
    const limTop =
      getBuildingPlacementLimit(def, 'RENAISSANCE') ??
      getBuildingPlacementLimit(def, 'MEDIEVAL') ??
      getBuildingPlacementLimit(def, 'IRON_AGE') ??
      1;

    return {
      lineId: def.id,
      unlockEra,
      footprint: def.footprint,
      baseCost: def.baseCost,
      bands,
      buildLimitByEra: makeLimitMap(unlockEra, (e) => {
        if (
          e === 'STONE_AGE' ||
          e === 'BRONZE_AGE' ||
          e === 'IRON_AGE' ||
          e === 'CLASSICAL' ||
          e === 'MEDIEVAL' ||
          e === 'RENAISSANCE'
        ) {
          return getBuildingPlacementLimit(def, e) ?? 0;
        }
        return limTop;
      }),
      maxLevelByEra: makeMaxMap(bands, unlockEra),
      placeCrew: placeJob.crew,
      placeSeconds: placeJob.durationSeconds,
      primaryLane: (lineEffects[0]?.lane ?? 'COIN_BONUS') as EffectLane,
      isCouncil,
      effects: lineEffects.map((eff) => ({
        lane: eff.lane as EffectLane,
        isPrimary: eff.isPrimary,
        rateAtLevel: (lv: number) => {
          if (lv <= eff.ratesByLevel.length) return getLineEffectRateAtLevel(eff, lv);
          const tail = eff.ratesByLevel[eff.ratesByLevel.length - 1] ?? 0;
          if (def.id === 'line_dwelling') {
            const band = bands.find((b) => lv >= b.minLevel && lv <= b.maxLevel);
            if (!band) return 1;
            const pos = lv - band.minLevel;
            return pos < Math.max(1, 10 - band.levelCount) ? 2 : band.levelCount > 10 && pos >= 10 ? 0 : 1;
          }
          if (def.id === 'line_council') {
            return eff.lane === 'ACTIVE_JOB_SLOTS' ? 1 : 0.06;
          }
          if (eff.lane === 'COIN_BONUS') {
            const band = bands.find((b) => lv >= b.minLevel && lv <= b.maxLevel);
            const bIdx = band ? getEraIdx(band.era) : 5;
            if (def.id === 'line_provisions') return 0.09 + Math.max(0, bIdx - 4) * 0.005;
            if (def.id === 'line_windmill') return 0.09 + Math.max(0, bIdx - 4) * 0.005;
            if (def.id === 'line_amphitheater') return 0.075 + Math.max(0, bIdx - 4) * 0.005;
            return tail + Math.max(0, bIdx - 4) * 0.003;
          }
          return tail;
        },
      })),
    };
  });

  const makeExtraLine = (cfg: {
    lineId: string;
    unlockEra: PaceEra;
    w: number;
    h: number;
    lim: number;
    baseCost: number;
    placeMin: number;
    crew: number;
    mults: Partial<Record<PaceEra, number>>;
    coinRateBase: number;
    coinRateStep?: number;
    secLane?: { lane: EffectLane; rate: number };
  }): SimLineSpec => {
    const bands = buildBandsFromSpec(cfg.unlockEra, cfg.baseCost, cfg.mults);
    const effects: SimLineSpec['effects'] = [
      {
        lane: 'COIN_BONUS',
        isPrimary: true,
        rateAtLevel: (lv) => {
          const b = bands.find((x) => lv >= x.minLevel && lv <= x.maxLevel);
          const d = b ? Math.max(0, getEraIdx(b.era) - getEraIdx(cfg.unlockEra)) : 0;
          return cfg.coinRateBase + d * (cfg.coinRateStep ?? 0.005);
        },
      },
      ...(cfg.secLane ? [{ lane: cfg.secLane.lane, isPrimary: false, rateAtLevel: () => cfg.secLane!.rate }] : []),
    ];
    return {
      lineId: cfg.lineId,
      unlockEra: cfg.unlockEra,
      footprint: { width: cfg.w, height: cfg.h },
      baseCost: cfg.baseCost,
      bands,
      buildLimitByEra: makeLimitMap(cfg.unlockEra, () => cfg.lim),
      maxLevelByEra: makeMaxMap(bands, cfg.unlockEra),
      placeCrew: cfg.crew,
      placeSeconds: cfg.placeMin * 60,
      primaryLane: 'COIN_BONUS',
      effects,
    };
  };

  // 10 extrapolated Era 7-11 lines (Era 1-6 16 lines come directly from src/core/)
  const extra: SimLineSpec[] = [
    makeExtraLine({ lineId: 'line_steam_foundry', unlockEra: 'INDUSTRIAL', w: 2, h: 2, lim: 2, baseCost: 420, placeMin: 320, crew: 2, mults: { INDUSTRIAL: 1.04, ELECTRIC: 1.03, MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 }, coinRateBase: 0.12 }),
    makeExtraLine({ lineId: 'line_rail_depot', unlockEra: 'INDUSTRIAL', w: 3, h: 2, lim: 1, baseCost: 520, placeMin: 340, crew: 3, mults: { INDUSTRIAL: 1.04, ELECTRIC: 1.03, MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 }, coinRateBase: 0.13 }),
    makeExtraLine({ lineId: 'line_power_plant', unlockEra: 'ELECTRIC', w: 2, h: 2, lim: 2, baseCost: 640, placeMin: 340, crew: 2, mults: { ELECTRIC: 1.03, MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 }, coinRateBase: 0.145 }),
    makeExtraLine({ lineId: 'line_radio_tower', unlockEra: 'ELECTRIC', w: 2, h: 3, lim: 1, baseCost: 780, placeMin: 360, crew: 3, mults: { ELECTRIC: 1.03, MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 }, coinRateBase: 0.16 }),
    makeExtraLine({ lineId: 'line_research_lab', unlockEra: 'MODERN', w: 2, h: 2, lim: 2, baseCost: 960, placeMin: 360, crew: 2, mults: { MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 }, coinRateBase: 0.175 }),
    makeExtraLine({ lineId: 'line_sky_exchange', unlockEra: 'MODERN', w: 3, h: 3, lim: 1, baseCost: 1180, placeMin: 360, crew: 3, mults: { MODERN: 1.025, FUTURISTIC: 1.02, INTERPLANETARY: 1.015 }, coinRateBase: 0.19 }),
    makeExtraLine({ lineId: 'line_fusion_core', unlockEra: 'FUTURISTIC', w: 2, h: 2, lim: 2, baseCost: 1450, placeMin: 360, crew: 2, mults: { FUTURISTIC: 1.02, INTERPLANETARY: 1.015 }, coinRateBase: 0.21 }),
    makeExtraLine({ lineId: 'line_arcology', unlockEra: 'FUTURISTIC', w: 3, h: 3, lim: 1, baseCost: 1800, placeMin: 360, crew: 3, mults: { FUTURISTIC: 1.02, INTERPLANETARY: 1.015 }, coinRateBase: 0.23 }),
    makeExtraLine({ lineId: 'line_starport', unlockEra: 'INTERPLANETARY', w: 2, h: 3, lim: 2, baseCost: 2200, placeMin: 360, crew: 2, mults: { INTERPLANETARY: 1.015 }, coinRateBase: 0.25 }),
    makeExtraLine({ lineId: 'line_terraformer', unlockEra: 'INTERPLANETARY', w: 3, h: 3, lim: 1, baseCost: 2700, placeMin: 360, crew: 3, mults: { INTERPLANETARY: 1.015 }, coinRateBase: 0.28 }),
  ];

  return [...existing, ...extra];
}

const VILLAGER_SPECS: Record<PaceEra, { baseCost: number; ratio: number; maxPaid: number; maxPerRole: number; roles: [string, string, string]; guildBonus: number }> = {
  STONE_AGE:      { baseCost: VILLAGER_BASE_RECRUIT_COST, ratio: VILLAGER_RECRUIT_COST_RATIO, maxPaid: 10, maxPerRole: 10, roles: ['crafter', 'elder', 'woodworker'], guildBonus: 0.10 },
  BRONZE_AGE:     { baseCost: BRONZE_VILLAGER_BASE_RECRUIT_COST, ratio: BRONZE_VILLAGER_RECRUIT_COST_RATIO, maxPaid: 10, maxPerRole: 4, roles: ['merchant', 'smith', 'mason'], guildBonus: 0.10 },
  IRON_AGE:       { baseCost: IRON_VILLAGER_BASE_RECRUIT_COST, ratio: IRON_VILLAGER_RECRUIT_COST_RATIO, maxPaid: 10, maxPerRole: 4, roles: ['broker', 'metallurgist', 'architect'], guildBonus: 0.10 },
  CLASSICAL:      { baseCost: 140, ratio: 1.14, maxPaid: 10, maxPerRole: 4, roles: ['philosopher', 'orator', 'legion_engineer'], guildBonus: 0.15 },
  MEDIEVAL:       { baseCost: 180, ratio: 1.12, maxPaid: 10, maxPerRole: 4, roles: ['knight', 'scribe', 'master_carpenter'], guildBonus: 0.15 },
  RENAISSANCE:    { baseCost: 230, ratio: 1.10, maxPaid: 10, maxPerRole: 4, roles: ['banker', 'humanist', 'inventor'], guildBonus: 0.20 },
  INDUSTRIAL:     { baseCost: 290, ratio: 1.09, maxPaid: 10, maxPerRole: 4, roles: ['industrialist', 'foreman', 'rail_engineer'], guildBonus: 0.20 },
  ELECTRIC:       { baseCost: 360, ratio: 1.08, maxPaid: 10, maxPerRole: 4, roles: ['dynamo_master', 'grid_planner', 'turbine_tech'], guildBonus: 0.25 },
  MODERN:         { baseCost: 450, ratio: 1.07, maxPaid: 10, maxPerRole: 4, roles: ['quant_analyst', 'systems_architect', 'automation_lead'], guildBonus: 0.25 },
  FUTURISTIC:     { baseCost: 560, ratio: 1.06, maxPaid: 10, maxPerRole: 4, roles: ['quantum_economist', 'nanofab_director', 'fusion_pilot'], guildBonus: 0.30 },
  INTERPLANETARY: { baseCost: 700, ratio: 1.05, maxPaid: 10, maxPerRole: 4, roles: ['orbital_trader', 'terra_planner', 'warp_engineer'], guildBonus: 0.30 },
};

function getUpgradeCostInSim(spec: SimLineSpec, currentLevel: number): number {
  const maxLv = spec.maxLevelByEra.INTERPLANETARY;
  if (currentLevel < 1 || currentLevel >= maxLv) return 0;
  const srcDef = UNIFIED_BUILDING_LINES.find((d) => d.id === spec.lineId);
  if (srcDef && currentLevel < srcDef.maxLevel) {
    return calculateUpgradeCost(srcDef, currentLevel);
  }
  const band = spec.bands.find((b) => currentLevel >= b.minLevel && currentLevel <= b.maxLevel);
  if (!band) return 0;
  const levelInBand = currentLevel - band.minLevel + 1;
  return Math.round(band.anchorCost * Math.pow(band.costMultiplier, levelInBand));
}

function getUpgradeJobSpecInSim(spec: SimLineSpec, currentLevel: number): { crew: number; durationSeconds: number } {
  const srcDef = UNIFIED_BUILDING_LINES.find((d) => d.id === spec.lineId);
  const targetLv = currentLevel + 1;
  if (srcDef && targetLv <= srcDef.maxLevel) {
    return getUpgradeJobSpec(currentLevel, srcDef);
  }
  const band = spec.bands.find((b) => targetLv >= b.minLevel && targetLv <= b.maxLevel) ?? spec.bands[spec.bands.length - 1];
  const levelInBand = Math.max(1, targetLv - band.minLevel + 1);
  const crew = spec.lineId === 'line_dwelling' ? 1 : band.era === 'STONE_AGE' && levelInBand <= 3 ? 1 : 2;
  let durationMin = 60;
  if (band.era === 'STONE_AGE') durationMin = UPGRADE_JOB_BAND_RULES.STONE_AGE.baseDurationMinutes + UPGRADE_JOB_BAND_RULES.STONE_AGE.stepMinutes * (levelInBand - 1);
  else if (band.era === 'BRONZE_AGE') durationMin = UPGRADE_JOB_BAND_RULES.BRONZE_AGE.baseDurationMinutes + UPGRADE_JOB_BAND_RULES.BRONZE_AGE.stepMinutes * (levelInBand - 1);
  else if (band.era === 'IRON_AGE') durationMin = UPGRADE_JOB_BAND_RULES.IRON_AGE.baseDurationMinutes + UPGRADE_JOB_BAND_RULES.IRON_AGE.stepMinutes * (levelInBand - 1);
  else if (band.era === 'CLASSICAL') durationMin = Math.min(MAX_SINGLE_UPGRADE_JOB_MINUTES, 180 + 15 * (levelInBand - 1));
  else if (band.era === 'MEDIEVAL') durationMin = Math.min(MAX_SINGLE_UPGRADE_JOB_MINUTES, 240 + 15 * (levelInBand - 1));
  else durationMin = Math.min(MAX_SINGLE_UPGRADE_JOB_MINUTES, 280 + 10 * (levelInBand - 1));
  return { crew, durationSeconds: Math.max(MIN_CONSTRUCTION_DURATION_SECONDS, durationMin * 60) };
}

function getStartLevelInSim(spec: SimLineSpec, currentEra: PaceEra): number {
  if (getEraIdx(currentEra) < getEraIdx(spec.unlockEra)) return 1;
  return spec.bands.find((b) => b.era === currentEra)?.minLevel ?? 1;
}

function getGrossPlaceCostInSim(spec: SimLineSpec, startLevel: number): number {
  let total = spec.baseCost;
  for (let lv = 1; lv < startLevel; lv += 1) total += getUpgradeCostInSim(spec, lv);
  return total;
}

function getBasePlaceSecondsInSim(spec: SimLineSpec, startLevel: number): number {
  if (startLevel <= 1) return spec.placeSeconds;
  let totalSec = spec.placeSeconds;
  for (let lv = 1; lv < startLevel; lv += 1) totalSec += getUpgradeJobSpecInSim(spec, lv).durationSeconds;
  const discountedMin = Math.min(MAX_ERA_MATCHED_PLACE_JOB_MINUTES, Math.round((totalSec * 0.75) / 60));
  return Math.max(MIN_CONSTRUCTION_DURATION_SECONDS, discountedMin * 60);
}

export interface PacingSimResult {
  readonly fracDaysByEra: Readonly<Partial<Record<PaceEra, number>>>;
  readonly focusByEra: Readonly<Partial<Record<PaceEra, number>>>;
  readonly coinBonusAtAdvance: Readonly<Partial<Record<PaceEra, { readonly clamped: number; readonly raw: number; readonly cap: number }>>>;
  readonly maxDrawdownByEra: Readonly<Partial<Record<PaceEra, number>>>;
  readonly finalCoins: number;
  readonly totalCoinsEarned: number;
}

export function runPacingSimulation(params: {
  readonly dailySessions: readonly number[];
  readonly skipDayModulo?: number;
  readonly mode?: SessionMode;
  readonly lines: readonly SimLineSpec[];
  readonly strategy: StrategyId;
  readonly maxDays: number;
  readonly gates: GateMap;
  readonly stopAtEra?: PaceEra;
}): PacingSimResult {
  const mode: SessionMode = params.mode ?? 'COUNTDOWN';
  const rewardEngine = new RewardEngine();
  const startMs = Date.UTC(2026, 0, 1, 9, 0, 0);
  let questState: QuestState = createInitialQuestState(startMs);
  let simEra: PaceEra = 'STONE_AGE';
  let coins = 0;
  let totalCoinsEarned = 0;
  let totalXP = 0;
  let totalFocusMinutes = 0;
  let chunks = INITIAL_CHUNK_COUNT;
  let unlockedCells = INITIAL_CHUNK_COUNT * 16;
  let usedCells = 0;

  const buildings: { lineId: string; level: number; remainingSeconds: number; upgradingTo: number | null }[] = [];
  let activeVillagers: {
    id: string;
    era: PaceEra;
    role: string;
    isFounder: boolean;
    buffExpiresAtMin: number | null;
    graceStartedAtMin: number | null;
    retiresAtMin: number | null;
  }[] = [
    {
      id: 'founder',
      era: 'STONE_AGE',
      role: params.strategy === 'DISCOUNT_ONLY_EXPLOIT' ? 'elder' : 'crafter',
      isFounder: true,
      buffExpiresAtMin: null,
      graceStartedAtMin: null,
      retiresAtMin: null,
    },
  ];
  const jobs: { kind: 'place' | 'upgrade' | 'expand'; crew: number; remainingSeconds: number; buildingIdx?: number; targetLevel?: number }[] = [];
  const recruitedByEra: Record<string, number> = {};
  const elderTriggeredEras: Partial<Record<PaceEra, boolean>> = {};
  for (const e of PACE_ERAS) recruitedByEra[e] = 0;

  const fracDaysByEra: Partial<Record<PaceEra, number>> = {};
  const focusByEra: Partial<Record<PaceEra, number>> = {};
  const coinBonusAtAdvance: Partial<Record<PaceEra, { clamped: number; raw: number; cap: number }>> = {};
  const runningPeakByEra: Partial<Record<PaceEra, number>> = {};
  const retireSeenByEra: Partial<Record<PaceEra, boolean>> = {};
  const maxDrawdownByEra: Partial<Record<PaceEra, number>> = {};

  const dailyMins = params.dailySessions.reduce((a, b) => a + b, 0);
  const dailyBaseFocusC = params.dailySessions.reduce(
    (s, m) => s + rewardEngine.calculateReward({ mode, status: 'COMPLETED', targetMinutes: m, actualFocusMinutes: m }).coinsEarned,
    0
  );

  const getLanes = () => {
    const sums: Record<EffectLane, number> = {
      COIN_BONUS: 0, VILLAGER_CAPACITY: 0, UPGRADE_COST_DISCOUNT: 0, BUILD_COST_DISCOUNT: 0,
      LAND_COST_DISCOUNT: 0, RECRUIT_COST_DISCOUNT: 0, BUILD_TIME_REDUCTION: 0, UPGRADE_TIME_REDUCTION: 0,
      EXPAND_TIME_REDUCTION: 0, ALL_JOB_TIME_REDUCTION: 0, IRON_HEAVY_UPGRADE_DISCOUNT: 0, ACTIVE_JOB_SLOTS: 0,
    };
    for (const b of buildings) {
      if (b.remainingSeconds > 0) continue;
      const spec = params.lines.find((l) => l.lineId === b.lineId);
      if (!spec) continue;
      for (const eff of spec.effects) {
        if (eff.lane === 'VILLAGER_CAPACITY') continue;
        let r = 0;
        for (let lv = 1; lv <= b.level; lv += 1) r += eff.rateAtLevel(lv);
        sums[eff.lane] += r;
      }
    }

    const o4 = O4_CAPS_BY_ERA[simEra];
    let vCoin = 0, vUpDisc = 0, vBuildDisc = 0, vLandDisc = 0, vRecruitDisc = 0, vBuildTime = 0, vUpTime = 0, vExpTime = 0, vAllTime = 0;
    for (const e of PACE_ERAS) {
      const vs = VILLAGER_SPECS[e];
      // P6.12 Full Model: buff-active villagers exclude entries past buffExpiresAtMin
      const cohort = activeVillagers.filter(
        (v) => v.era === e && (v.buffExpiresAtMin === null || totalFocusMinutes < v.buffExpiresAtMin)
      );
      if (cohort.length === 0) continue;
      const c0 = cohort.filter((v) => v.role === vs.roles[0]).length;
      const c1 = cohort.filter((v) => v.role === vs.roles[1]).length;
      const c2 = cohort.filter((v) => v.role === vs.roles[2]).length;
      if (e === 'STONE_AGE') {
        vCoin += Math.min(0.4, c0 * 0.05);
        vUpDisc += Math.min(0.3, c1 * 0.06);
        vLandDisc += Math.min(0.4, c2 * 0.05);
      } else {
        const idxE = getEraIdx(e);
        vCoin += Math.min(0.2, Math.min(4, c0) * 0.05);
        if (idxE % 3 === 1) {
          vBuildDisc += Math.min(0.2, Math.min(4, c1) * 0.05);
          if (e === 'BRONZE_AGE') {
            const m = Math.min(0.2, Math.min(4, c2) * 0.05);
            vBuildTime += m; vUpTime += m;
          } else {
            vUpTime += Math.min(0.2, Math.min(4, c2) * 0.05);
          }
        } else if (idxE % 3 === 2) {
          vRecruitDisc += Math.min(0.2, Math.min(4, c1) * 0.05);
          if (e === 'IRON_AGE') vExpTime += Math.min(0.2, Math.min(4, c2) * 0.05);
          else vAllTime += Math.min(0.2, Math.min(4, c2) * 0.05);
        } else {
          vUpDisc += Math.min(0.2, Math.min(4, c1) * 0.05);
          vAllTime += Math.min(0.2, Math.min(4, c2) * 0.05);
        }
      }
      if (c0 > 0 && c1 > 0 && c2 > 0) vCoin += vs.guildBonus;
    }

    const rawCoinBonus = sums.COIN_BONUS + vCoin;
    const coinBonus = Math.min(o4.coinBonus, rawCoinBonus);
    return {
      coinBonus,
      rawCoinBonus,
      eraCoinCap: o4.coinBonus,
      upgradeCostDisc: Math.min(o4.upgradeCostCombinedCap, Math.min(o4.upgradeCostBuildingCap, sums.UPGRADE_COST_DISCOUNT) + vUpDisc),
      heavyUpgradeCostDisc: Math.min(o4.ironHeavyCombinedCap, Math.min(o4.upgradeCostBuildingCap, sums.UPGRADE_COST_DISCOUNT) + Math.min(o4.ironHeavyBuildingCap, sums.IRON_HEAVY_UPGRADE_DISCOUNT) + vUpDisc),
      buildCostDisc: Math.min(o4.buildCostCombinedCap, Math.min(o4.buildCostBuildingCap, sums.BUILD_COST_DISCOUNT) + vBuildDisc),
      landCostDisc: Math.min(o4.landCostCombinedCap, Math.min(o4.landCostBuildingCap, sums.LAND_COST_DISCOUNT) + vLandDisc),
      recruitCostDisc: Math.min(o4.recruitCostCombinedCap, Math.min(o4.recruitCostBuildingCap, sums.RECRUIT_COST_DISCOUNT) + vRecruitDisc),
      buildTimeRed: Math.min(o4.jobTimeCombinedCap, Math.min(o4.buildTimeBuildingCap, sums.BUILD_TIME_REDUCTION) + vBuildTime + Math.min(o4.allJobTimeBuildingCap, sums.ALL_JOB_TIME_REDUCTION) + vAllTime),
      upTimeRed: Math.min(o4.jobTimeCombinedCap, Math.min(o4.buildTimeBuildingCap, sums.UPGRADE_TIME_REDUCTION) + vUpTime + Math.min(o4.allJobTimeBuildingCap, sums.ALL_JOB_TIME_REDUCTION) + vAllTime),
      expTimeRed: Math.min(o4.jobTimeCombinedCap, Math.min(o4.buildTimeBuildingCap, sums.EXPAND_TIME_REDUCTION) + vExpTime + Math.min(o4.allJobTimeBuildingCap, sums.ALL_JOB_TIME_REDUCTION) + vAllTime),
      maxActiveJobs: Math.min(MAX_ACTIVE_CONSTRUCTION_JOBS_CAP, 4 + Math.floor(sums.ACTIVE_JOB_SLOTS)),
    };
  };

  const getDwCap = (): number => {
    const dw = buildings.find((b) => b.lineId === 'line_dwelling' && b.remainingSeconds === 0);
    if (!dw) return 1; // P6.12 Chặng C: BASE_VILLAGER_CAPACITY = 1 for active Era
    const spec = params.lines.find((l) => l.lineId === 'line_dwelling')!;
    const band = spec.bands.find((b) => b.era === simEra);
    if (!band || dw.level < band.minLevel) return 1;
    const eff = spec.effects[0];
    let cap = 0;
    for (let lv = band.minLevel; lv <= Math.min(dw.level, band.maxLevel); lv += 1) cap += eff.rateAtLevel(lv);
    return Math.max(1, Math.min(10, cap));
  };

  const triggerDwellingElderInSim = (eventMinutes: number) => {
    const simIdx = getEraIdx(simEra);
    if (simIdx <= 0 || elderTriggeredEras[simEra]) return;
    const dw = buildings.find((b) => b.lineId === 'line_dwelling' && b.remainingSeconds === 0);
    if (!dw) return;
    const dwSpec = params.lines.find((l) => l.lineId === 'line_dwelling')!;
    const band = dwSpec.bands.find((b) => b.era === simEra);
    if (!band || dw.level < band.minLevel) return;

    const priorWaiting = activeVillagers.filter(
      (v) => v.era !== simEra && v.graceStartedAtMin === null && v.retiresAtMin === null
    );
    const ordered = [
      ...priorWaiting.filter((v) => !v.isFounder),
      ...priorWaiting.filter((v) => v.isFounder),
    ];
    ordered.forEach((v, idx) => {
      const grace = 240 + Math.min(10, idx) * 20;
      v.graceStartedAtMin = eventMinutes;
      v.retiresAtMin = eventMinutes + grace;
    });
    elderTriggeredEras[simEra] = true;
  };

  const advanceJobsBySeconds = (sec: number, minutesAtEnd: number) => {
    const lanes = getLanes();
    let rem = sec;
    let guard = 0;
    while (rem > 0 && jobs.length > 0 && guard < 200) {
      guard += 1;
      let freeCrew = activeVillagers.length;
      const activeIdx: number[] = [];
      for (let i = 0; i < jobs.length && activeIdx.length < lanes.maxActiveJobs; i += 1) {
        if (jobs[i].crew <= freeCrew) { freeCrew -= jobs[i].crew; activeIdx.push(i); }
      }
      if (activeIdx.length === 0) break;
      const step = Math.min(rem, ...activeIdx.map((i) => jobs[i].remainingSeconds));
      rem -= step;
      const done: number[] = [];
      for (const i of activeIdx) {
        jobs[i].remainingSeconds -= step;
        if (jobs[i].remainingSeconds <= 0) done.push(i);
      }
      for (let c = done.length - 1; c >= 0; c -= 1) {
        const job = jobs.splice(done[c], 1)[0];
        if (job.kind === 'place' && job.buildingIdx !== undefined) {
          buildings[job.buildingIdx].remainingSeconds = 0;
          if (buildings[job.buildingIdx].lineId === 'line_dwelling') {
            triggerDwellingElderInSim(minutesAtEnd);
          }
        } else if (job.kind === 'upgrade' && job.buildingIdx !== undefined && job.targetLevel !== undefined) {
          buildings[job.buildingIdx].level = job.targetLevel;
          buildings[job.buildingIdx].upgradingTo = null;
          if (buildings[job.buildingIdx].lineId === 'line_dwelling') {
            triggerDwellingElderInSim(minutesAtEnd);
          }
        } else if (job.kind === 'expand') {
          chunks += 1;
          unlockedCells = chunks * 16;
        }
      }
    }
  };

  const tryAdvanceEra = (fracDay: number): boolean => {
    const gate = params.gates[simEra];
    if (!gate) return false;
    if (totalFocusMinutes < gate.minTotalFocusMinutes || coins < gate.feeCoins) return false;
    const nextIdx = getEraIdx(simEra) + 1;
    const nextEra = PACE_ERAS[nextIdx];
    if (!nextEra) return false;

    const preLanes = getLanes();
    coinBonusAtAdvance[simEra] = { clamped: preLanes.coinBonus, raw: preLanes.rawCoinBonus, cap: preLanes.eraCoinCap };
    coins -= gate.feeCoins;
    simEra = nextEra;
    fracDaysByEra[nextEra] = fracDay;
    focusByEra[nextEra] = totalFocusMinutes;
    elderTriggeredEras[nextEra] = false;

    const targetEraIdx = getEraIdx(simEra);
    const orderedPrior = [
      ...activeVillagers.filter((v) => v.era !== simEra && !v.isFounder),
      ...activeVillagers.filter((v) => v.isFounder),
    ];
    orderedPrior.forEach((v, idx) => {
      const grace = 240 + Math.min(10, idx) * 20;
      const t = totalFocusMinutes + grace;
      if (v.buffExpiresAtMin === null) v.buffExpiresAtMin = t;
      else v.buffExpiresAtMin = Math.min(v.buffExpiresAtMin, totalFocusMinutes + Math.min(180, grace));
    });

    // Rule B.3: consecutive Era advance triggers Elder for cohorts >= 2 Eras behind & tightens existing Elders
    const elderQualifying = orderedPrior.filter(
      (v) =>
        v.graceStartedAtMin !== null ||
        v.retiresAtMin !== null ||
        (targetEraIdx >= 2 && getEraIdx(v.era) <= targetEraIdx - 2)
    );
    elderQualifying.forEach((v, idx) => {
      const grace = 240 + Math.min(10, idx) * 20;
      const t = totalFocusMinutes + grace;
      if (v.graceStartedAtMin === null) {
        v.graceStartedAtMin = totalFocusMinutes;
        v.retiresAtMin = t;
      } else {
        v.retiresAtMin = Math.min(v.retiresAtMin ?? t, totalFocusMinutes + Math.min(180, grace));
      }
    });
    return true;
  };

  const tryPurchaseStep = (): boolean => {
    if (params.strategy === 'NO_INVEST') return false;
    if (params.stopAtEra && simEra === params.stopAtEra) return false;
    const lanes = getLanes();
    const atCoinCap = lanes.coinBonus >= lanes.eraCoinCap - 0.005;
    const playerLv = calculatePlayerLevel(totalXP);
    const estDailyIncome = dailyBaseFocusC * (1 + lanes.coinBonus) + 61.4;
    const gate = params.gates[simEra];
    const remMins = gate ? Math.max(0, gate.minTotalFocusMinutes - totalFocusMinutes) : 0;
    const remFee = gate ? Math.max(0, gate.feeCoins - coins) : 999_999_999;
    const daysNeed = Math.max(remFee / estDailyIncome, remMins / Math.max(1, dailyMins));

    const canQueueExpand = (): boolean => {
      if (jobs.some((j) => j.kind === 'expand')) return false;
      const nextK = chunks - INITIAL_CHUNK_COUNT + 1;
      if (playerLv < getExpansionRequiredLevel(nextK)) return false;
      const ec = applyCostDiscount(getExpansionCost(nextK), lanes.landCostDisc);
      if (coins < ec || activeVillagers.length < 2) return false;
      coins -= ec;
      const dur = Math.max(60, Math.round(3600 * (1 - lanes.expTimeRed)));
      jobs.push({ kind: 'expand', crew: 2, remainingSeconds: dur });
      return true;
    };

    const cands: { score: number; isEcon: boolean; isVillager?: boolean; pb: number; exec: () => void }[] = [];

    const dwSpec = params.lines.find((l) => l.lineId === 'line_dwelling')!;
    const dw = buildings.find((b) => b.lineId === 'line_dwelling');
    const dwMax = dwSpec.maxLevelByEra[simEra];
    if (!dw) {
      const startLv = getStartLevelInSim(dwSpec, simEra);
      const c = applyCostDiscount(getGrossPlaceCostInSim(dwSpec, startLv), lanes.buildCostDisc);
      if (usedCells + 9 <= unlockedCells && c <= coins && activeVillagers.length >= 1) {
        cands.push({
          score: 4.5, isEcon: true, pb: 2.0,
          exec: () => {
            coins -= c; usedCells += 9;
            const dur = Math.max(60, Math.round(getBasePlaceSecondsInSim(dwSpec, startLv) * (1 - lanes.buildTimeRed)));
            const idx = buildings.length;
            buildings.push({ lineId: 'line_dwelling', level: startLv, remainingSeconds: dur, upgradingTo: null });
            jobs.push({ kind: 'place', crew: 1, remainingSeconds: dur, buildingIdx: idx });
          },
        });
      }
    } else if (dw.remainingSeconds === 0 && dw.upgradingTo === null && dw.level < dwMax) {
      const cohort = activeVillagers.filter((v) => v.era === simEra && !v.isFounder).length;
      const cap = getDwCap();
      const targetMin = dwSpec.bands.find((b) => b.era === simEra)!.minLevel;
      const bridge = dw.level < targetMin;
      if (bridge || cohort >= cap) {
        const c = applyCostDiscount(getUpgradeCostInSim(dwSpec, dw.level), lanes.upgradeCostDisc);
        if (c <= coins && playerLv >= dw.level + 1 && activeVillagers.length >= 1) {
          const dwIdx = buildings.indexOf(dw);
          cands.push({
            score: bridge ? 2.6 : cohort < 4 ? 1.8 : 0.95,
            isEcon: !atCoinCap || cohort < 4,
            pb: bridge || cohort < 4 ? 1.5 : atCoinCap ? 9999 : Math.max(3.5, c / Math.max(20, 0.12 * dailyBaseFocusC)),
            exec: () => {
              coins -= c;
              const nextLv = dw.level + 1;
              dw.upgradingTo = nextLv;
              const dur = Math.max(60, Math.round(getUpgradeJobSpecInSim(dwSpec, dw.level).durationSeconds * (1 - lanes.upTimeRed)));
              jobs.push({ kind: 'upgrade', crew: 1, remainingSeconds: dur, buildingIdx: dwIdx, targetLevel: nextLv });
            },
          });
        }
      }
    }

    const vs = VILLAGER_SPECS[simEra];
    const cohort = activeVillagers.filter((v) => v.era === simEra && !v.isFounder);
    if (cohort.length < getDwCap() && recruitedByEra[simEra] < vs.maxPaid) {
      const gross =
        simEra === 'STONE_AGE' ? getVillagerRecruitCost(recruitedByEra[simEra])
        : simEra === 'BRONZE_AGE' ? getBronzeVillagerRecruitCost(recruitedByEra[simEra])
        : simEra === 'IRON_AGE' ? getIronVillagerRecruitCost(recruitedByEra[simEra])
        : Math.round(vs.baseCost * Math.pow(vs.ratio, recruitedByEra[simEra]));
      const rc = applyCostDiscount(gross, lanes.recruitCostDisc);
      if (rc <= coins) {
        const c0 = cohort.filter((v) => v.role === vs.roles[0]).length;
        const c1 = cohort.filter((v) => v.role === vs.roles[1]).length;
        const c2 = cohort.filter((v) => v.role === vs.roles[2]).length;
        const role =
          params.strategy === 'DISCOUNT_ONLY_EXPLOIT' ? (c1 < vs.maxPerRole ? vs.roles[1] : vs.roles[2])
          : params.strategy === 'CASUAL_SUBOPTIMAL' ? (c1 < 2 ? vs.roles[1] : c0 < 4 ? vs.roles[0] : vs.roles[2])
          : (c0 < Math.min(4, vs.maxPerRole) ? vs.roles[0] : c1 < 2 ? vs.roles[1] : c2 < 1 ? vs.roles[2] : c1 < 4 ? vs.roles[1] : vs.roles[2]);
        const guildUnlock = role === vs.roles[2] && c0 >= 1 && c1 >= 1 && c2 === 0 ? vs.guildBonus : 0;
        const isEssentialCrew = cohort.length < 4;
        const effGain = (role === vs.roles[0] && !atCoinCap) ? 0.05 : (guildUnlock > 0 && !atCoinCap) ? guildUnlock : (role === vs.roles[1] ? 0.02 : 0.005);
        const pb = isEssentialCrew ? Math.min(2.5, rc / Math.max(1, 0.08 * dailyBaseFocusC)) : (atCoinCap && role === vs.roles[0] ? 9999 : rc / Math.max(0.1, effGain * dailyBaseFocusC));
        cands.push({
          score: 1 / Math.max(0.2, pb),
          isEcon: role === vs.roles[0] || guildUnlock > 0,
          isVillager: true,
          pb,
          exec: () => {
            coins -= rc;
            recruitedByEra[simEra] += 1;
            activeVillagers.push({
              id: `${simEra}_${recruitedByEra[simEra]}`,
              era: simEra,
              role,
              isFounder: false,
              buffExpiresAtMin: null,
              graceStartedAtMin: null,
              retiresAtMin: null,
            });
          },
        });
      }
    }

    for (const spec of params.lines) {
      if (spec.lineId === 'line_dwelling') continue;
      if (params.strategy === 'DISCOUNT_ONLY_EXPLOIT' && spec.primaryLane === 'COIN_BONUS') continue;
      const lim = spec.buildLimitByEra[simEra];
      const maxLv = spec.maxLevelByEra[simEra];
      if (lim === 0 || maxLv === 0) continue;
      const placed = buildings.filter((b) => b.lineId === spec.lineId).length;
      const area = spec.footprint.width * spec.footprint.height;

      if (placed < lim && activeVillagers.length >= spec.placeCrew) {
        if (usedCells + area > unlockedCells) canQueueExpand();
        if (usedCells + area <= unlockedCells) {
          const startLv = getStartLevelInSim(spec, simEra);
          const c = applyCostDiscount(getGrossPlaceCostInSim(spec, startLv), lanes.buildCostDisc);
          const basePlaceSec = getBasePlaceSecondsInSim(spec, startLv);
          if (c <= coins) {
            let gainCoin = 0;
            const ce = spec.effects.find((e) => e.lane === 'COIN_BONUS');
            if (ce) for (let lv = 1; lv <= startLv; lv += 1) gainCoin += ce.rateAtLevel(lv);
            const effGain = atCoinCap || gainCoin <= 0 ? 0 : Math.min(gainCoin, Math.max(0, lanes.eraCoinCap - lanes.coinBonus));
            const upRoomP = Math.max(0, O4_CAPS_BY_ERA[simEra].upgradeCostCombinedCap - lanes.upgradeCostDisc);
            const pb =
              (gainCoin > 0 && effGain > 0)
                ? c / Math.max(0.1, effGain * dailyBaseFocusC) + basePlaceSec / Math.max(1, dailyMins * 60)
                : (spec.primaryLane === 'UPGRADE_COST_DISCOUNT' && upRoomP > 0.005)
                ? Math.max(4, c / 60)
                : 9999;
            const bias = params.strategy === 'CASUAL_SUBOPTIMAL' ? 1.0 : (spec.primaryLane === 'COIN_BONUS' || gainCoin > 0) && !atCoinCap ? 1.6 : spec.primaryLane === 'UPGRADE_COST_DISCOUNT' ? 1.2 : 0.65;
            cands.push({
              score: (1 / Math.max(0.2, pb)) * bias,
              isEcon: gainCoin > 0,
              pb,
              exec: () => {
                coins -= c; usedCells += area;
                const dur = basePlaceSec === 0 ? 0 : Math.max(60, Math.round(basePlaceSec * (1 - lanes.buildTimeRed)));
                const idx = buildings.length;
                buildings.push({ lineId: spec.lineId, level: startLv, remainingSeconds: dur, upgradingTo: null });
                if (dur > 0) {
                  const crew = Math.max(spec.placeCrew, startLv >= 11 ? 3 : startLv >= 6 ? 2 : 0);
                  jobs.push({ kind: 'place', crew, remainingSeconds: dur, buildingIdx: idx });
                }
              },
            });
          }
        }
      }

      for (let i = 0; i < buildings.length; i += 1) {
        const b = buildings[i];
        if (b.lineId !== spec.lineId || b.remainingSeconds > 0 || b.upgradingTo !== null || b.level >= maxLv) continue;
        if (params.strategy !== 'DISCOUNT_ONLY_EXPLOIT' && params.strategy !== 'CASUAL_SUBOPTIMAL' && getEraIdx(simEra) < 2 && spec.primaryLane !== 'COIN_BONUS' && spec.primaryLane !== 'UPGRADE_COST_DISCOUNT' && b.level >= 2) continue;
        const nextLv = b.level + 1;
        const js = getUpgradeJobSpecInSim(spec, b.level);
        const grossCost = getUpgradeCostInSim(spec, b.level);
        const disc = nextLv >= 11 ? lanes.heavyUpgradeCostDisc : lanes.upgradeCostDisc;
        const c = applyCostDiscount(grossCost, disc);
        if (c > coins) continue;
        const ce = spec.effects.find((e) => e.lane === 'COIN_BONUS');
        const rCoin = ce ? ce.rateAtLevel(nextLv) : 0;
        const coinRoom = Math.max(0, lanes.eraCoinCap - lanes.coinBonus);
        const effGain = atCoinCap || rCoin <= 0 ? 0 : Math.min(rCoin, coinRoom);
        const upRoom = Math.max(0, O4_CAPS_BY_ERA[simEra].upgradeCostCombinedCap - lanes.upgradeCostDisc);
        const pb =
          rCoin > 0 && effGain > 0 ? c / Math.max(0.1, effGain * dailyBaseFocusC)
          : spec.primaryLane === 'UPGRADE_COST_DISCOUNT' && upRoom > 0.005 ? Math.max(4, c / 60)
          : spec.primaryLane === 'ALL_JOB_TIME_REDUCTION' && lanes.upTimeRed < O4_CAPS_BY_ERA[simEra].jobTimeCombinedCap - 0.01 ? Math.max(6, c / 80)
          : 9999;
        const bias = params.strategy === 'CASUAL_SUBOPTIMAL' ? 1.0 : (spec.primaryLane === 'COIN_BONUS' || rCoin > 0) && !atCoinCap ? 1.55 : spec.primaryLane === 'UPGRADE_COST_DISCOUNT' ? 1.15 : 0.6;
        cands.push({
          score: (1 / Math.max(0.2, pb)) * bias,
          isEcon: rCoin > 0,
          pb,
          exec: () => {
            coins -= c; b.upgradingTo = nextLv;
            const dur = Math.max(60, Math.round(js.durationSeconds * (1 - lanes.upTimeRed)));
            jobs.push({ kind: 'upgrade', crew: js.crew, remainingSeconds: dur, buildingIdx: i, targetLevel: nextLv });
          },
        });
      }
    }

    let filtered = cands;
    if (params.strategy !== 'DISCOUNT_ONLY_EXPLOIT' && params.strategy !== 'CASUAL_SUBOPTIMAL') {
      const eIdx = getEraIdx(simEra);
      const feeTarget = gate ? gate.feeCoins : 999_999_999;
      const savingPhase = coins >= feeTarget * 0.75 || daysNeed <= Math.max(1.5, eIdx * 0.6);
      filtered = cands.filter((cand) => {
        if (params.strategy === 'OPTIMAL_BALANCED') {
          if (savingPhase) return cand.pb <= daysNeed * 0.90;
          const balHoriz = cand.isVillager ? daysNeed + 2.0 : Math.max(daysNeed * 0.95, Math.min(22, 5 + eIdx * 2));
          return cand.pb <= balHoriz;
        }
        if (savingPhase) return cand.pb <= daysNeed * 0.92;
        if (cand.isVillager) return cand.pb <= daysNeed + 3.0;
        if (!cand.isEcon || atCoinCap) return cand.pb <= daysNeed * 0.90;
        const multiEraHorizon = Math.max(daysNeed * 1.15, Math.min(48, 6 + eIdx * 4.5));
        return cand.pb <= multiEraHorizon;
      });
    }
    if (filtered.length === 0) return false;
    filtered.sort((a, b) => b.score - a.score);
    filtered[0].exec();
    return true;
  };

  for (let day = 1; day <= params.maxDays; day += 1) {
    const dayMs = startMs + (day - 1) * 86_400_000;
    questState = rolloverQuestState(questState, dayMs);
    if (params.skipDayModulo && day % params.skipDayModulo === 0) continue;

    for (let s = 0; s < params.dailySessions.length; s += 1) {
      const fracDay = Number((day - 1 + (s + 1) / params.dailySessions.length).toFixed(2));
      for (let step = 0; step < 15; step += 1) {
        if (tryAdvanceEra(fracDay)) continue;
        if (!tryPurchaseStep()) break;
      }

      const mins = params.dailySessions[s];
      const preLanes = getLanes();
      const rw = rewardEngine.calculateReward({
        mode,
        status: 'COMPLETED',
        targetMinutes: mins,
        actualFocusMinutes: mins,
        coinBonuses: [{ id: 'total', source: 'BUILDING', rate: preLanes.coinBonus }],
      });
      coins += rw.coinsEarned;
      totalCoinsEarned += rw.coinsEarned;
      totalXP += rw.xpEarned;
      totalFocusMinutes += mins;

      const sessMs = dayMs + s * 3_600_000;
      questState = applyCompletedSession(questState, { completedDateKey: new Date(dayMs).toISOString().slice(0, 10), completedFocusMinutes: mins }, sessMs);
      for (const period of ['DAILY', 'WEEKLY'] as const) {
        for (const qDef of getActiveQuestDefinitions(period, questState)) {
          const res = claimQuest(questState, period, qDef.id, sessMs);
          questState = res.state;
          if (res.claimed) { coins += res.coins; totalCoinsEarned += res.coins; totalXP += res.xp; }
        }
      }

      advanceJobsBySeconds(mins * 60, totalFocusMinutes);
      const preRetire = getLanes().coinBonus;
      const beforeCount = activeVillagers.length;
      activeVillagers = activeVillagers.filter((v) => v.retiresAtMin === null || totalFocusMinutes < v.retiresAtMin);
      const postRetire = getLanes().coinBonus;
      const currentEra = simEra as PaceEra;
      if (currentEra !== 'STONE_AGE' && currentEra !== 'INTERPLANETARY') {
        runningPeakByEra[currentEra] = Math.max(runningPeakByEra[currentEra] ?? 0, preRetire);
        if (beforeCount - activeVillagers.length > 0) retireSeenByEra[currentEra] = true;
        if (retireSeenByEra[currentEra]) {
          maxDrawdownByEra[currentEra] = Math.max(maxDrawdownByEra[currentEra] ?? 0, (runningPeakByEra[currentEra] ?? 0) - postRetire);
        }
      }
      tryAdvanceEra(fracDay);
    }
  }

  return {
    fracDaysByEra,
    focusByEra,
    coinBonusAtAdvance,
    maxDrawdownByEra,
    finalCoins: Math.round(coins),
    totalCoinsEarned: Math.round(totalCoinsEarned),
  };
}

function fmtRow(label: string, r: PacingSimResult, maxEraIdx = 10) {
  let prev = 0;
  const cells: string[] = [];
  for (let i = 1; i <= maxEraIdx; i += 1) {
    const e = PACE_ERAS[i];
    const d = r.fracDaysByEra[e];
    if (d == null) {
      cells.push(`${e.slice(0, 3)}:-`);
    } else {
      cells.push(`${e.slice(0, 3)}:+${(d - prev).toFixed(1)}d(d${d.toFixed(0)})`);
      prev = d;
    }
  }
  console.log(`  ${label.padEnd(28)} | ${cells.join(' | ')}`);
}

function runAllChecks() {
  const lines = buildAll26Lines();

  console.log('=== 1. ERA 1-11 SCALING, STEP RATIO & LV.110 OVERFLOW CHECK (26 LINES) ===');
  let globalMaxStep = 1;
  let era4to11MaxStep = 1;
  let allMonotonic = true;
  let maxSingleLv110Cost = 0;
  let maxCumCost = 0;
  let maxLineName = '';
  for (const spec of lines) {
    const maxLv = spec.maxLevelByEra.INTERPLANETARY;
    let prev = spec.baseCost;
    let cumCost = spec.baseCost;
    let lineMax = 1;
    let line4to11Max = 1;
    let mono = true;
    const era4Min = spec.bands.find((b) => b.era === 'CLASSICAL')?.minLevel ?? spec.bands[0].minLevel;
    let lastUpCost = spec.baseCost;
    for (let lv = 1; lv < maxLv; lv += 1) {
      const c = getUpgradeCostInSim(spec, lv);
      if (c < prev) mono = false;
      const ratio = c / Math.max(1, prev);
      lineMax = Math.max(lineMax, ratio);
      if (lv >= era4Min) line4to11Max = Math.max(line4to11Max, ratio);
      cumCost += c;
      lastUpCost = c;
      prev = c;
    }
    globalMaxStep = Math.max(globalMaxStep, lineMax);
    era4to11MaxStep = Math.max(era4to11MaxStep, line4to11Max);
    if (!mono) allMonotonic = false;
    if (lastUpCost > maxSingleLv110Cost) { maxSingleLv110Cost = lastUpCost; maxLineName = spec.lineId; }
    if (cumCost > maxCumCost) maxCumCost = cumCost;
  }
  const stoneMaxLv = lines.find((l) => l.lineId === 'line_provisions')!.maxLevelByEra.INTERPLANETARY;
  console.log(`  Total lines modeled: ${lines.length} (16 real src/core + 10 Era 7-11 extrapolated)`);
  console.log(`  Stone-origin maxLv at Era 11: ${stoneMaxLv} (> 100: ${stoneMaxLv > 100 ? 'YES' : 'NO'})`);
  console.log(`  Max single upgrade cost at Lv.109->110: ${maxSingleLv110Cost.toLocaleString()}C (${maxLineName}, margin ${(Number.MAX_SAFE_INTEGER / maxSingleLv110Cost).toExponential(2)}x)`);
  console.log(`  Max cumulative line cost (Lv.1..maxLv): ${maxCumCost.toLocaleString()}C (All Monotonic: ${allMonotonic ? 'YES' : 'NO'})`);
  console.log(`  Global maxStep: ${globalMaxStep.toFixed(2)}x | Era 4-11 maxStep: ${era4to11MaxStep.toFixed(2)}x (<= 1.30x: ${era4to11MaxStep <= 1.30 ? 'YES' : 'NO'})`);

  console.log('\n=== 2. CURRENT vs PROPOSED PACE-2a (ERA 1->6 @ 2h/d [60,60] Countdown) ===');
  const curAgg = runPacingSimulation({ dailySessions: [60, 60], lines, strategy: 'OPTIMAL_AGGRESSIVE', maxDays: 300, gates: CURRENT_GATES_ERA1TO6, stopAtEra: 'INDUSTRIAL' });
  const curBal = runPacingSimulation({ dailySessions: [60, 60], lines, strategy: 'OPTIMAL_BALANCED', maxDays: 300, gates: CURRENT_GATES_ERA1TO6, stopAtEra: 'INDUSTRIAL' });
  const propAgg = runPacingSimulation({ dailySessions: [60, 60], lines, strategy: 'OPTIMAL_AGGRESSIVE', maxDays: 600, gates: PROPOSED_GATES_PACE2A });
  const propBal = runPacingSimulation({ dailySessions: [60, 60], lines, strategy: 'OPTIMAL_BALANCED', maxDays: 600, gates: PROPOSED_GATES_PACE2A });
  fmtRow('CURRENT  OPTIMAL_AGGRESSIVE', curAgg, 6);
  fmtRow('CURRENT  OPTIMAL_BALANCED', curBal, 6);
  fmtRow('PROPOSED OPTIMAL_AGGRESSIVE', propAgg, 6);
  fmtRow('PROPOSED OPTIMAL_BALANCED', propBal, 6);

  console.log('\n=== 3. PROPOSED PACE-2a TARGET CONFORMANCE & GATES (ERA 1->11 @ 2h/d [60,60]) ===');
  let prevAgg = 0;
  let allPass = true;
  for (let i = 0; i < 10; i += 1) {
    const fromE = PACE_ERAS[i];
    const toE = PACE_ERAS[i + 1];
    const tgt = TARGET_DAYS_BY_ERA[fromE]!;
    const gate = PROPOSED_GATES_PACE2A[fromE]!;
    const cumD = propAgg.fracDaysByEra[toE] ?? 0;
    const durD = cumD - prevAgg;
    prevAgg = cumD;
    const errPct = ((durD - tgt.targetDurationDays) / tgt.targetDurationDays) * 100;
    const ok = Math.abs(errPct) <= tgt.tolerancePct;
    if (!ok) allPass = false;
    const maxFocus = tgt.targetCumDays * 120;
    const gatePct = (gate.minTotalFocusMinutes / maxFocus) * 100;
    const cb = propAgg.coinBonusAtAdvance[fromE];
    const dip = propAgg.maxDrawdownByEra[fromE] ?? 0;
    console.log(
      `  ${fromE.padEnd(11)}->${toE.slice(0, 6).padEnd(6)} | fee=${String(gate.feeCoins).padStart(7)}C | gate=${String(gate.minTotalFocusMinutes).padStart(5)}m (${gatePct.toFixed(1)}%) | Target=${String(tgt.targetDurationDays).padStart(2)}d (d${String(tgt.targetCumDays).padStart(3)}) | Actual=${durD.toFixed(1).padStart(4)}d (d${String(cumD).padStart(3)}, ${errPct >= 0 ? '+' : ''}${errPct.toFixed(1)}%, tol±${tgt.tolerancePct}% ${ok ? 'OK' : 'FAIL'}) | CB=+${((cb?.clamped ?? 0) * 100).toFixed(0)}%/${((cb?.cap ?? 0) * 100).toFixed(0)}% (raw+${((cb?.raw ?? 0) * 100).toFixed(0)}%) | Dip=${(dip * 100).toFixed(0)}%`
    );
  }
  console.log(`  ALL 10 TRANSITIONS WITHIN TOLERANCE: ${allPass ? 'PASS' : 'FAIL'}`);

  console.log('\n=== 4. STRATEGY CHECKS (2h/d [60,60], ERA 1->11) ===');
  for (const strat of ['NO_INVEST', 'OPTIMAL_BALANCED', 'OPTIMAL_AGGRESSIVE', 'DISCOUNT_ONLY_EXPLOIT'] as const) {
    const r = strat === 'OPTIMAL_AGGRESSIVE' ? propAgg : strat === 'OPTIMAL_BALANCED' ? propBal
      : runPacingSimulation({ dailySessions: [60, 60], lines, strategy: strat, maxDays: 950, gates: PROPOSED_GATES_PACE2A });
    fmtRow(strat, r, 10);
  }

  console.log('\n=== 5. 2h/d SESSION SPLIT COMPARISON ([120], [90,30], [40x3], [30x4] vs [60,60]) ===');
  for (const [label, sess] of [
    ['[60, 60] (Std 1.4x)', [60, 60]],
    ['[120] (1x120m 1.8x)', [120]],
    ['[90, 30] (1.6x + 1.2x)', [90, 30]],
    ['[40, 40, 40] (1.2x x3)', [40, 40, 40]],
    ['[30, 30, 30, 30] (1.2x x4)', [30, 30, 30, 30]],
  ] as const) {
    const r = label.startsWith('[60, 60]')
      ? propAgg
      : runPacingSimulation({ dailySessions: [...sess], lines, strategy: 'OPTIMAL_AGGRESSIVE', maxDays: 600, gates: PROPOSED_GATES_PACE2A });
    fmtRow(label, r, 10);
  }

  console.log('\n=== 6. ALL PLAYER PROFILES (ERA 1->11) ===');
  for (const [label, sess, skip, strat] of [
    ['1h/d [60] OPTIMAL_AGG', [60], undefined, 'OPTIMAL_AGGRESSIVE'],
    ['1h/d [60] OPTIMAL_BAL', [60], undefined, 'OPTIMAL_BALANCED'],
    ['4h/d [60x4] OPTIMAL_AGG', [60, 60, 60, 60], undefined, 'OPTIMAL_AGGRESSIVE'],
    ['Pomodoro 2h [25x5=125m]', [25, 25, 25, 25, 25], undefined, 'OPTIMAL_AGGRESSIVE'],
    ['Casual 1h/d [30,30 skp 1/7]', [30, 30], 7, 'CASUAL_SUBOPTIMAL'],
    ['Casual 2h/d [30x4 skp 1/7]', [30, 30, 30, 30], 7, 'CASUAL_SUBOPTIMAL'],
  ] as const) {
    const r = runPacingSimulation({ dailySessions: [...sess], skipDayModulo: skip, lines, strategy: strat, maxDays: 1400, gates: PROPOSED_GATES_PACE2A });
    fmtRow(label, r, 10);
  }

  console.log('\n=== 7. ANTI-SKIP & QUEST-ONLY CHECKS (NO_INVEST) ===');
  for (const mins of [5, 10, 15, 25]) {
    const r = runPacingSimulation({ dailySessions: [mins], lines, strategy: 'NO_INVEST', maxDays: 600, gates: PROPOSED_GATES_PACE2A });
    fmtRow(`${mins}m/d NO_INVEST`, r, 5);
  }
}

runAllChecks();
