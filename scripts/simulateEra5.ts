/**
 * Milestone ERA-5a: Design & Pacing Simulator for Era 1 -> Era 6
 * (Stone -> Bronze -> Iron -> Classical -> Medieval -> Renaissance -> Industrial)
 * plus 11-Era Scaling / Overflow Sanity Verification.
 *
 * Imports real core engines and Era 1-3 definitions from `src/core/` directly:
 * - RewardEngine, calculatePlayerLevel, QuestEngine, landExpansion, applyCostDiscount
 * - UNIFIED_BUILDING_LINES, eraRules, jobs, villager, constants (Era 1-3 real data)
 *
 * Proposes & verifies Era 4-6:
 * - New Era enum slot: CLASSICAL inserted between IRON_AGE and MEDIEVAL; RENAISSANCE after MEDIEVAL
 * - Band widths per Era: 5, 5, 5, 7, 8, 9 (and 11, 12, 14, 16, 18 in Era 7-11 -> 110 levels > 100!)
 * - Tapered costMultiplier per band so step ratio <= 1.30x and zero float/int explosion
 * - Job duration cap: MAX_SINGLE_UPGRADE_JOB_MINUTES = 360m, MAX_PLACE_JOB_MINUTES = 480m
 * - Pacing target @ 2h/d Optimal:
 *   Stone 5d | Bronze +8d (d13) | Iron +14d (d27) | Classical +21-24d | Medieval +~30d | Renaissance +~40d
 *
 * Run: `npx tsx scripts/simulateEra5.ts`
 * Typecheck: `npm run lint` (`0` errors)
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
  BRONZE_AGE_COIN_BONUS_CAP,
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
  COMBINED_BUILD_COST_DISCOUNT_CAP,
  COMBINED_IRON_ALL_JOB_TIME_REDUCTION_CAP,
  COMBINED_IRON_HEAVY_UPGRADE_COST_DISCOUNT_CAP,
  COMBINED_JOB_TIME_REDUCTION_CAP,
  COMBINED_LAND_COST_DISCOUNT_CAP,
  COMBINED_RECRUIT_COST_DISCOUNT_CAP,
  COMBINED_UPGRADE_COST_DISCOUNT_CAP,
  INITIAL_CHUNK_COUNT,
  IRON_AGE_COIN_BONUS_CAP,
  IRON_VILLAGER_BASE_RECRUIT_COST,
  IRON_VILLAGER_RECRUIT_COST_RATIO,
  MIN_CONSTRUCTION_DURATION_SECONDS,
  STONE_AGE_COIN_BONUS_CAP,
  VILLAGER_BASE_RECRUIT_COST,
  VILLAGER_RECRUIT_COST_RATIO,
} from '../src/core/civilization/constants.ts';
import {
  UNIFIED_BUILDING_LINES,
  calculateUpgradeCost,
  getLineEffectRateAtLevel,
} from '../src/core/civilization/buildingCatalog.ts';
import { getBuildingPlacementLimit } from '../src/core/civilization/buildingUpgrade.ts';
import {
  BRONZE_TO_IRON_ADVANCE_REQUIREMENTS,
  STONE_TO_BRONZE_ADVANCE_REQUIREMENTS,
  getEffectiveMaxLevel,
} from '../src/core/civilization/eraRules.ts';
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

export type ExtendedEra =
  | 'STONE_AGE'
  | 'BRONZE_AGE'
  | 'IRON_AGE'
  | 'CLASSICAL'
  | 'MEDIEVAL'
  | 'RENAISSANCE'
  | 'INDUSTRIAL';

export const SIM_ERAS: readonly ExtendedEra[] = [
  'STONE_AGE',
  'BRONZE_AGE',
  'IRON_AGE',
  'CLASSICAL',
  'MEDIEVAL',
  'RENAISSANCE',
  'INDUSTRIAL',
] as const;

export type StrategyId =
  | 'NO_INVEST'
  | 'OPTIMAL_BALANCED'
  | 'OPTIMAL_AGGRESSIVE'
  | 'CASUAL_SUBOPTIMAL'
  | 'DISCOUNT_ONLY_EXPLOIT';

export type EffectLane =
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

export interface SimBandSpec {
  readonly era: ExtendedEra;
  readonly minLevel: number;
  readonly maxLevel: number;
  readonly levelCount: number;
  readonly costMultiplier: number;
  readonly anchorCost: number;
}

export interface SimLineEffect {
  readonly lane: EffectLane;
  readonly isPrimary: boolean;
  readonly rateAtLevel: (lv: number) => number;
}

export interface SimLineSpec {
  readonly lineId: string;
  readonly nameVi: string;
  readonly unlockEra: ExtendedEra;
  readonly footprint: { readonly width: number; readonly height: number };
  readonly baseCost: number;
  readonly bands: readonly SimBandSpec[];
  readonly buildLimitByEra: Readonly<Record<ExtendedEra, number>>;
  readonly maxLevelByEra: Readonly<Record<ExtendedEra, number>>;
  readonly placeCrew: number;
  readonly placeSeconds: number;
  readonly primaryLane: EffectLane;
  readonly effects: readonly SimLineEffect[];
  readonly isCouncil?: boolean;
}

export const BAND_WIDTHS_ERA_1_TO_11: ReadonlyArray<{
  readonly index: number;
  readonly era: string;
  readonly width: number;
  readonly cumStoneMaxLevel: number;
}> = [
  { index: 1, era: 'STONE_AGE', width: 5, cumStoneMaxLevel: 5 },
  { index: 2, era: 'BRONZE_AGE', width: 5, cumStoneMaxLevel: 10 },
  { index: 3, era: 'IRON_AGE', width: 5, cumStoneMaxLevel: 15 },
  { index: 4, era: 'CLASSICAL', width: 7, cumStoneMaxLevel: 22 },
  { index: 5, era: 'MEDIEVAL', width: 8, cumStoneMaxLevel: 30 },
  { index: 6, era: 'RENAISSANCE', width: 9, cumStoneMaxLevel: 39 },
  { index: 7, era: 'INDUSTRIAL', width: 11, cumStoneMaxLevel: 50 },
  { index: 8, era: 'EARLY_MODERN', width: 12, cumStoneMaxLevel: 62 },
  { index: 9, era: 'MODERN', width: 14, cumStoneMaxLevel: 76 },
  { index: 10, era: 'FUTURISTIC', width: 16, cumStoneMaxLevel: 92 },
  { index: 11, era: 'INTERPLANETARY', width: 18, cumStoneMaxLevel: 110 },
];

export const MAX_SINGLE_UPGRADE_JOB_MINUTES = 360; // 6h gross -> 1.8h..1.26h net after -55%..-65%
export const MAX_ERA_MATCHED_PLACE_JOB_MINUTES = 480; // 8h gross cap

export const ERA_COIN_BONUS_CAPS: Readonly<Record<ExtendedEra, number>> = {
  STONE_AGE: STONE_AGE_COIN_BONUS_CAP, // 1.50 (+150%)
  BRONZE_AGE: BRONZE_AGE_COIN_BONUS_CAP, // 2.50 (+250%)
  IRON_AGE: IRON_AGE_COIN_BONUS_CAP, // 3.50 (+350%)
  CLASSICAL: 4.75, // +475%
  MEDIEVAL: 6.25, // +625%
  RENAISSANCE: 8.0, // +800%
  INDUSTRIAL: 10.0, // +1000%
};

export interface EraAdvanceFee {
  readonly feeCoins: number;
  readonly minTotalFocusMinutes: number;
}

export const ERA_ADVANCE_GATES: Readonly<Partial<Record<ExtendedEra, EraAdvanceFee>>> = {
  STONE_AGE: {
    feeCoins: STONE_TO_BRONZE_ADVANCE_REQUIREMENTS.feeCoins, // 2,200
    minTotalFocusMinutes: STONE_TO_BRONZE_ADVANCE_REQUIREMENTS.minTotalFocusMinutes, // 480
  },
  BRONZE_AGE: {
    feeCoins: BRONZE_TO_IRON_ADVANCE_REQUIREMENTS.feeCoins, // 5,500
    minTotalFocusMinutes: BRONZE_TO_IRON_ADVANCE_REQUIREMENTS.minTotalFocusMinutes, // 1,380
  },
  IRON_AGE: {
    feeCoins: 12_100, // From ERA-4a/4b provisional
    minTotalFocusMinutes: 2_820,
  },
  CLASSICAL: {
    feeCoins: 24_500, // Calibrated for 21-24d (~22.5d) @ 2h/d
    minTotalFocusMinutes: 5_100, // ~85.9% of 49.5d * 120m = 5,940m
  },
  MEDIEVAL: {
    feeCoins: 37_500, // Calibrated for ~30d @ 2h/d w/ +625% CoinBonus cap
    minTotalFocusMinutes: 8_280, // ~86.8% of 79.5d * 120m = 9,540m
  },
  RENAISSANCE: {
    feeCoins: 55_000, // Calibrated for ~40d monotonic @ 2h/d w/ +800% CoinBonus cap
    minTotalFocusMinutes: 12_480, // ~87.0% of 119.5d * 120m = 14,340m
  },
};

export interface EraVillagerSpec {
  readonly era: ExtendedEra;
  readonly baseCost: number;
  readonly costRatio: number;
  readonly maxPaid: number;
  readonly maxPerRole: number;
  readonly roles: readonly [string, string, string]; // [coinRole, discRole, timeRole]
  readonly guildBonus: number;
}

export const VILLAGER_SPECS_BY_ERA: Readonly<Partial<Record<ExtendedEra, EraVillagerSpec>>> = {
  STONE_AGE: {
    era: 'STONE_AGE',
    baseCost: VILLAGER_BASE_RECRUIT_COST,
    costRatio: VILLAGER_RECRUIT_COST_RATIO,
    maxPaid: 10,
    maxPerRole: 10,
    roles: ['crafter', 'elder', 'woodworker'],
    guildBonus: 0.1,
  },
  BRONZE_AGE: {
    era: 'BRONZE_AGE',
    baseCost: BRONZE_VILLAGER_BASE_RECRUIT_COST,
    costRatio: BRONZE_VILLAGER_RECRUIT_COST_RATIO,
    maxPaid: 10,
    maxPerRole: 4,
    roles: ['merchant', 'smith', 'mason'],
    guildBonus: 0.1,
  },
  IRON_AGE: {
    era: 'IRON_AGE',
    baseCost: IRON_VILLAGER_BASE_RECRUIT_COST,
    costRatio: IRON_VILLAGER_RECRUIT_COST_RATIO,
    maxPaid: 10,
    maxPerRole: 4,
    roles: ['broker', 'metallurgist', 'architect'],
    guildBonus: 0.1,
  },
  CLASSICAL: {
    era: 'CLASSICAL',
    baseCost: 140,
    costRatio: 1.14,
    maxPaid: 10,
    maxPerRole: 4,
    roles: ['philosopher', 'orator', 'legion_engineer'],
    guildBonus: 0.15,
  },
  MEDIEVAL: {
    era: 'MEDIEVAL',
    baseCost: 180,
    costRatio: 1.12,
    maxPaid: 10,
    maxPerRole: 4,
    roles: ['knight', 'scribe', 'master_carpenter'],
    guildBonus: 0.15,
  },
  RENAISSANCE: {
    era: 'RENAISSANCE',
    baseCost: 230,
    costRatio: 1.10,
    maxPaid: 10,
    maxPerRole: 4,
    roles: ['banker', 'humanist', 'inventor'],
    guildBonus: 0.2,
  },
};

function getVillagerGrossCost(era: ExtendedEra, idx: number): number {
  if (era === 'STONE_AGE') return getVillagerRecruitCost(idx);
  if (era === 'BRONZE_AGE') return getBronzeVillagerRecruitCost(idx);
  if (era === 'IRON_AGE') return getIronVillagerRecruitCost(idx);
  const spec = VILLAGER_SPECS_BY_ERA[era];
  if (!spec) return 0;
  return Math.round(spec.baseCost * Math.pow(spec.costRatio, idx));
}

function getEraOrderIndex(era: ExtendedEra): number {
  return SIM_ERAS.indexOf(era);
}

/**
 * Helper building continuous Era bands for a line from its unlockEra through RENAISSANCE,
 * preserving exact Era 1-3 bands & anchors from `src/core/civilization/buildingCatalog.ts`
 * and smoothly tapering Era 4-6 costMultipliers (<= 1.12x) to eliminate exponential blowup.
 */
function buildBandsFromSpec(
  unlockEra: ExtendedEra,
  baseCost: number,
  multipliersByEra: Readonly<Partial<Record<ExtendedEra, number>>>,
  opts?: { isCouncil?: boolean; existingBands?: ReadonlyArray<{ era: string; minLevel: number; maxLevel: number; costMultiplier: number; bandBaseCost?: number }> }
): readonly SimBandSpec[] {
  const erasToEmit: ExtendedEra[] = SIM_ERAS.filter(
    (e) => e !== 'INDUSTRIAL' && getEraOrderIndex(e) >= getEraOrderIndex(unlockEra)
  );
  const widthMap: Record<ExtendedEra, number> = {
    STONE_AGE: 5,
    BRONZE_AGE: 5,
    IRON_AGE: 5,
    CLASSICAL: 7,
    MEDIEVAL: 8,
    RENAISSANCE: 9,
    INDUSTRIAL: 11,
  };

  const out: SimBandSpec[] = [];
  let runningAnchor = baseCost;
  let runningMin = 1;

  for (const e of erasToEmit) {
    if (opts?.isCouncil) {
      const existing = opts.existingBands?.find((b) => b.era === e);
      const mult = existing?.costMultiplier ?? multipliersByEra[e] ?? 1.12;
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

    const existing = opts?.existingBands?.find((b) => b.era === e);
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
      const w = widthMap[e];
      const mult = multipliersByEra[e] ?? 1.08;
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

function getUpgradeCostInSim(spec: SimLineSpec, currentLevel: number): number {
  const maxLv = spec.maxLevelByEra.RENAISSANCE;
  if (currentLevel < 1 || currentLevel >= maxLv) return 0;

  // Exact src/core/ pricing for levels within existing Era 1-3 definitions
  const srcDef = UNIFIED_BUILDING_LINES.find((d) => d.id === spec.lineId);
  if (srcDef && currentLevel < srcDef.maxLevel) {
    return calculateUpgradeCost(srcDef, currentLevel);
  }

  const band = spec.bands.find((b) => currentLevel >= b.minLevel && currentLevel <= b.maxLevel);
  if (!band) return 0;
  const levelInBand = currentLevel - band.minLevel + 1;
  return Math.round(band.anchorCost * Math.pow(band.costMultiplier, levelInBand));
}

function getUpgradeJobSpecInSim(
  spec: SimLineSpec,
  currentLevel: number
): { readonly crew: number; readonly durationSeconds: number } {
  const srcDef = UNIFIED_BUILDING_LINES.find((d) => d.id === spec.lineId);
  const targetLv = currentLevel + 1;
  if (srcDef && targetLv <= srcDef.maxLevel) {
    return getUpgradeJobSpec(currentLevel, srcDef);
  }

  const band = spec.bands.find((b) => targetLv >= b.minLevel && targetLv <= b.maxLevel) ?? spec.bands[spec.bands.length - 1];
  const levelInBand = Math.max(1, targetLv - band.minLevel + 1);
  const crew = spec.lineId === 'line_dwelling' ? 0 : band.era === 'STONE_AGE' && levelInBand <= 3 ? 1 : 2;

  let durationMin = 60;
  if (band.era === 'STONE_AGE') {
    durationMin = UPGRADE_JOB_BAND_RULES.STONE_AGE.baseDurationMinutes + UPGRADE_JOB_BAND_RULES.STONE_AGE.stepMinutes * (levelInBand - 1);
  } else if (band.era === 'BRONZE_AGE') {
    durationMin = UPGRADE_JOB_BAND_RULES.BRONZE_AGE.baseDurationMinutes + UPGRADE_JOB_BAND_RULES.BRONZE_AGE.stepMinutes * (levelInBand - 1);
  } else if (band.era === 'IRON_AGE') {
    durationMin = UPGRADE_JOB_BAND_RULES.IRON_AGE.baseDurationMinutes + UPGRADE_JOB_BAND_RULES.IRON_AGE.stepMinutes * (levelInBand - 1);
  } else if (band.era === 'CLASSICAL') {
    durationMin = Math.min(MAX_SINGLE_UPGRADE_JOB_MINUTES, 180 + 15 * (levelInBand - 1));
  } else if (band.era === 'MEDIEVAL') {
    durationMin = Math.min(MAX_SINGLE_UPGRADE_JOB_MINUTES, 240 + 15 * (levelInBand - 1));
  } else {
    durationMin = Math.min(MAX_SINGLE_UPGRADE_JOB_MINUTES, 280 + 10 * (levelInBand - 1));
  }
  return {
    crew,
    durationSeconds: Math.max(MIN_CONSTRUCTION_DURATION_SECONDS, durationMin * 60),
  };
}

function getStartLevelInSim(spec: SimLineSpec, currentEra: ExtendedEra): number {
  if (getEraOrderIndex(currentEra) < getEraOrderIndex(spec.unlockEra)) return 1;
  const band = spec.bands.find((b) => b.era === currentEra);
  return band ? band.minLevel : 1;
}

function getGrossPlaceCostInSim(spec: SimLineSpec, startLevel: number): number {
  let total = spec.baseCost;
  for (let lv = 1; lv < startLevel; lv += 1) {
    total += getUpgradeCostInSim(spec, lv);
  }
  return total;
}

function getBasePlaceSecondsInSim(spec: SimLineSpec, startLevel: number): number {
  if (startLevel <= 1) return spec.placeSeconds;
  let totalSec = spec.placeSeconds;
  for (let lv = 1; lv < startLevel; lv += 1) {
    totalSec += getUpgradeJobSpecInSim(spec, lv).durationSeconds;
  }
  const discountedMin = Math.min(
    MAX_ERA_MATCHED_PLACE_JOB_MINUTES,
    Math.round((totalSec * 0.75) / 60)
  );
  return Math.max(MIN_CONSTRUCTION_DURATION_SECONDS, discountedMin * 60);
}

/**
 * Builds the unified 16-line catalog (10 existing from `src/core/` + 6 new Era 4-6 lines).
 */
export function buildEra5Lines(): readonly SimLineSpec[] {
  const taperedMultipliers: Record<string, Partial<Record<ExtendedEra, number>>> = {
    line_provisions: { CLASSICAL: 1.09, MEDIEVAL: 1.06, RENAISSANCE: 1.045 },
    line_dwelling: { CLASSICAL: 1.07, MEDIEVAL: 1.05, RENAISSANCE: 1.04 },
    line_wisdom: { CLASSICAL: 1.09, MEDIEVAL: 1.06, RENAISSANCE: 1.045 },
    line_hearth: { CLASSICAL: 1.04, MEDIEVAL: 1.035, RENAISSANCE: 1.03 },
    line_monument: { CLASSICAL: 1.08, MEDIEVAL: 1.06, RENAISSANCE: 1.045 },
    line_survey: { CLASSICAL: 1.08, MEDIEVAL: 1.06, RENAISSANCE: 1.045 },
    line_workshop: { CLASSICAL: 1.09, MEDIEVAL: 1.06, RENAISSANCE: 1.045 },
    line_council: { CLASSICAL: 1.15, MEDIEVAL: 1.12, RENAISSANCE: 1.10 },
    line_aqueduct: { CLASSICAL: 1.09, MEDIEVAL: 1.06, RENAISSANCE: 1.045 },
    line_guildhouse: { CLASSICAL: 1.09, MEDIEVAL: 1.06, RENAISSANCE: 1.045 },
  };

  const existingSpecs: SimLineSpec[] = UNIFIED_BUILDING_LINES.filter(
    (def) => (def.unlockEra ?? def.era) !== 'CLASSICAL'
  ).map((def) => {
    const unlockEra = (def.unlockEra ?? def.era) as ExtendedEra;
    const isCouncil = def.id === 'line_council';
    const placeJob = getPlaceJobSpec(def.id);
    const lineEffects = def.lineEffects ?? [];
    const bands = buildBandsFromSpec(
      unlockEra,
      def.baseCost,
      taperedMultipliers[def.id] ?? { CLASSICAL: 1.10, MEDIEVAL: 1.07, RENAISSANCE: 1.055 },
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

    const maxByEra = (era: ExtendedEra): number => {
      if (getEraOrderIndex(era) < getEraOrderIndex(unlockEra)) return 0;
      const b = bands.find((x) => x.era === era);
      return b ? b.maxLevel : getEffectiveMaxLevel(def, era === 'CLASSICAL' || era === 'RENAISSANCE' ? 'IRON_AGE' : era);
    };

    const limStone = getBuildingPlacementLimit(def, 'STONE_AGE') ?? 0;
    const limBronze = getBuildingPlacementLimit(def, 'BRONZE_AGE') ?? 0;
    const limIron = getBuildingPlacementLimit(def, 'IRON_AGE') ?? 0;

    return {
      lineId: def.id,
      nameVi: def.name,
      unlockEra,
      footprint: def.footprint,
      baseCost: def.baseCost,
      bands,
      buildLimitByEra: {
        STONE_AGE: limStone,
        BRONZE_AGE: limBronze,
        IRON_AGE: limIron,
        CLASSICAL: limIron,
        MEDIEVAL: limIron,
        RENAISSANCE: limIron,
        INDUSTRIAL: limIron,
      },
      maxLevelByEra: {
        STONE_AGE: maxByEra('STONE_AGE'),
        BRONZE_AGE: maxByEra('BRONZE_AGE'),
        IRON_AGE: maxByEra('IRON_AGE'),
        CLASSICAL: maxByEra('CLASSICAL'),
        MEDIEVAL: maxByEra('MEDIEVAL'),
        RENAISSANCE: maxByEra('RENAISSANCE'),
        INDUSTRIAL: maxByEra('RENAISSANCE'),
      },
      placeCrew: placeJob.crew,
      placeSeconds: placeJob.durationSeconds,
      primaryLane: (lineEffects[0]?.lane ?? 'COIN_BONUS') as EffectLane,
      isCouncil,
      effects: lineEffects.map((eff) => ({
        lane: eff.lane as EffectLane,
        isPrimary: eff.isPrimary,
        rateAtLevel: (lv: number) => {
          if (lv <= eff.ratesByLevel.length) {
            return getLineEffectRateAtLevel(eff, lv);
          }
          // Smooth continuation above Iron Age (Lv > existing table)
          const tail = eff.ratesByLevel[eff.ratesByLevel.length - 1] ?? 0;
          if (def.id === 'line_provisions') {
            return lv <= 22 ? 0.085 : lv <= 30 ? 0.09 : 0.095;
          }
          if (def.id === 'line_dwelling') {
            // 10 new slots per Era spread smoothly across 7/8/9 levels
            if (lv >= 16 && lv <= 22) return lv <= 18 ? 2 : 1; // 2+2+2+1+1+1+1 = 10 Classical slots
            if (lv >= 23 && lv <= 30) return lv <= 24 ? 2 : 1; // 2+2+1+1+1+1+1+1 = 10 Medieval slots
            return lv === 31 ? 2 : 1; // 2+1*8 = 10 Renaissance slots
          }
          if (def.id === 'line_council') {
            return eff.lane === 'ACTIVE_JOB_SLOTS' ? 1 : 0.06;
          }
          return tail;
        },
      })),
    };
  });

  // 6 New Lines (2 Classical, 2 Medieval, 2 Renaissance)
  const newLines: SimLineSpec[] = [
    // #11 line_amphitheater (CLASSICAL 2x3, lim 1, base 180)
    {
      lineId: 'line_amphitheater',
      nameVi: 'Đấu Trường Cổ / Giảng Đài',
      unlockEra: 'CLASSICAL',
      footprint: { width: 2, height: 3 },
      baseCost: 180,
      bands: buildBandsFromSpec('CLASSICAL', 180, { CLASSICAL: 1.10, MEDIEVAL: 1.07, RENAISSANCE: 1.05 }),
      buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 1, MEDIEVAL: 1, RENAISSANCE: 1, INDUSTRIAL: 1 },
      maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 7, MEDIEVAL: 15, RENAISSANCE: 24, INDUSTRIAL: 24 },
      placeCrew: 2,
      placeSeconds: 10_800, // 180m
      primaryLane: 'COIN_BONUS',
      effects: [
        { lane: 'COIN_BONUS', isPrimary: true, rateAtLevel: (lv) => (lv <= 7 ? 0.07 : lv <= 15 ? 0.075 : 0.08) },
        { lane: 'RECRUIT_COST_DISCOUNT', isPrimary: false, rateAtLevel: () => 0.01 },
      ],
    },
    // #12 line_academy (CLASSICAL 3x2, lim 2, base 150)
    {
      lineId: 'line_academy',
      nameVi: 'Học Viện Cổ Điển',
      unlockEra: 'CLASSICAL',
      footprint: { width: 3, height: 2 },
      baseCost: 150,
      bands: buildBandsFromSpec('CLASSICAL', 150, { CLASSICAL: 1.09, MEDIEVAL: 1.07, RENAISSANCE: 1.05 }),
      buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 2, MEDIEVAL: 2, RENAISSANCE: 2, INDUSTRIAL: 2 },
      maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 7, MEDIEVAL: 15, RENAISSANCE: 24, INDUSTRIAL: 24 },
      placeCrew: 2,
      placeSeconds: 10_800, // 180m
      primaryLane: 'UPGRADE_COST_DISCOUNT',
      effects: [
        { lane: 'UPGRADE_COST_DISCOUNT', isPrimary: true, rateAtLevel: () => 0.01 },
        { lane: 'ALL_JOB_TIME_REDUCTION', isPrimary: false, rateAtLevel: () => 0.005 },
        { lane: 'COIN_BONUS', isPrimary: false, rateAtLevel: (lv) => (lv <= 7 ? 0.035 : 0.04) },
      ],
    },
    // #13 line_windmill (MEDIEVAL 2x2, lim 2, base 220)
    {
      lineId: 'line_windmill',
      nameVi: 'Cối Xay Gió Trung Cổ',
      unlockEra: 'MEDIEVAL',
      footprint: { width: 2, height: 2 },
      baseCost: 220,
      bands: buildBandsFromSpec('MEDIEVAL', 220, { MEDIEVAL: 1.07, RENAISSANCE: 1.05 }),
      buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 2, RENAISSANCE: 2, INDUSTRIAL: 2 },
      maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 8, RENAISSANCE: 17, INDUSTRIAL: 17 },
      placeCrew: 2,
      placeSeconds: 14_400, // 240m
      primaryLane: 'COIN_BONUS',
      effects: [
        { lane: 'COIN_BONUS', isPrimary: true, rateAtLevel: (lv) => (lv <= 8 ? 0.09 : 0.095) },
        { lane: 'BUILD_COST_DISCOUNT', isPrimary: false, rateAtLevel: () => 0.008 },
        { lane: 'BUILD_TIME_REDUCTION', isPrimary: false, rateAtLevel: () => 0.008 },
      ],
    },
    // #14 line_keep (MEDIEVAL 3x3, lim 1, base 280)
    {
      lineId: 'line_keep',
      nameVi: 'Thành Trì Trung Cổ',
      unlockEra: 'MEDIEVAL',
      footprint: { width: 3, height: 3 },
      baseCost: 280,
      bands: buildBandsFromSpec('MEDIEVAL', 280, { MEDIEVAL: 1.07, RENAISSANCE: 1.05 }),
      buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 1, RENAISSANCE: 1, INDUSTRIAL: 1 },
      maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 8, RENAISSANCE: 17, INDUSTRIAL: 17 },
      placeCrew: 3,
      placeSeconds: 14_400, // 240m
      primaryLane: 'ALL_JOB_TIME_REDUCTION',
      effects: [
        { lane: 'ALL_JOB_TIME_REDUCTION', isPrimary: true, rateAtLevel: () => 0.012 },
        { lane: 'IRON_HEAVY_UPGRADE_DISCOUNT', isPrimary: false, rateAtLevel: () => 0.01 },
        { lane: 'LAND_COST_DISCOUNT', isPrimary: false, rateAtLevel: () => 0.01 },
        { lane: 'COIN_BONUS', isPrimary: false, rateAtLevel: () => 0.045 },
      ],
    },
    // #15 line_printing_press (RENAISSANCE 2x2, lim 2, base 280)
    {
      lineId: 'line_printing_press',
      nameVi: 'Nhà In Phục Hưng',
      unlockEra: 'RENAISSANCE',
      footprint: { width: 2, height: 2 },
      baseCost: 280,
      bands: buildBandsFromSpec('RENAISSANCE', 280, { RENAISSANCE: 1.05 }),
      buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 0, RENAISSANCE: 2, INDUSTRIAL: 2 },
      maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 0, RENAISSANCE: 9, INDUSTRIAL: 9 },
      placeCrew: 2,
      placeSeconds: 16_800, // 280m
      primaryLane: 'COIN_BONUS',
      effects: [
        { lane: 'COIN_BONUS', isPrimary: true, rateAtLevel: () => 0.10 },
        { lane: 'RECRUIT_COST_DISCOUNT', isPrimary: false, rateAtLevel: () => 0.01 },
        { lane: 'UPGRADE_TIME_REDUCTION', isPrimary: false, rateAtLevel: () => 0.01 },
      ],
    },
    // #16 line_observatory (RENAISSANCE 3x3, lim 1, base 340)
    {
      lineId: 'line_observatory',
      nameVi: 'Đài Thiên Văn Phục Hưng',
      unlockEra: 'RENAISSANCE',
      footprint: { width: 3, height: 3 },
      baseCost: 340,
      bands: buildBandsFromSpec('RENAISSANCE', 340, { RENAISSANCE: 1.05 }),
      buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 0, RENAISSANCE: 1, INDUSTRIAL: 1 },
      maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 0, CLASSICAL: 0, MEDIEVAL: 0, RENAISSANCE: 9, INDUSTRIAL: 9 },
      placeCrew: 3,
      placeSeconds: 18_000, // 300m
      primaryLane: 'COIN_BONUS',
      effects: [
        { lane: 'COIN_BONUS', isPrimary: true, rateAtLevel: () => 0.105 },
        { lane: 'UPGRADE_COST_DISCOUNT', isPrimary: false, rateAtLevel: () => 0.01 },
        { lane: 'EXPAND_TIME_REDUCTION', isPrimary: false, rateAtLevel: () => 0.01 },
      ],
    },
  ];

  return [...existingSpecs, ...newLines];
}

interface SimBuilding {
  readonly lineId: string;
  level: number;
  remainingSeconds: number;
  upgradingTo: number | null;
}

interface SimVillager {
  readonly id: string;
  readonly era: ExtendedEra;
  readonly role: string;
  readonly isFounder: boolean;
  readonly graceStartedAtMin: number | null;
  readonly retiresAtMin: number | null;
}

interface SimJob {
  readonly kind: 'place' | 'upgrade' | 'expand';
  readonly crew: number;
  remainingSeconds: number;
  readonly buildingIdx?: number;
  readonly targetLevel?: number;
}

export interface Era5SimResult {
  readonly daysByEra: Record<'BRONZE_AGE' | 'IRON_AGE' | 'CLASSICAL' | 'MEDIEVAL' | 'RENAISSANCE' | 'INDUSTRIAL', number | null>;
  readonly fracDaysByEra: Record<'BRONZE_AGE' | 'IRON_AGE' | 'CLASSICAL' | 'MEDIEVAL' | 'RENAISSANCE' | 'INDUSTRIAL', number | null>;
  readonly focusMinutesByEra: Record<'BRONZE_AGE' | 'IRON_AGE' | 'CLASSICAL' | 'MEDIEVAL' | 'RENAISSANCE' | 'INDUSTRIAL', number | null>;
  readonly finalCoins: number;
  readonly totalCoinsEarned: number;
  readonly totalFocusMinutes: number;
  readonly peakCoinBonus: number;
  readonly maxDrawdownByEra: Record<string, number>;
  readonly coinBonusAtAdvance: Record<string, { readonly clamped: number; readonly raw: number; readonly cap: number }>;
}

function getEraCombinedLaneCaps(era: ExtendedEra): {
  upgradeCost: number;
  upgradeCostHeavy: number;
  buildCost: number;
  landCost: number;
  recruitCost: number;
  jobTime: number;
} {
  if (era === 'STONE_AGE') {
    return {
      upgradeCost: COMBINED_UPGRADE_COST_DISCOUNT_CAP,
      upgradeCostHeavy: COMBINED_UPGRADE_COST_DISCOUNT_CAP,
      buildCost: COMBINED_BUILD_COST_DISCOUNT_CAP,
      landCost: COMBINED_LAND_COST_DISCOUNT_CAP,
      recruitCost: COMBINED_RECRUIT_COST_DISCOUNT_CAP,
      jobTime: COMBINED_JOB_TIME_REDUCTION_CAP,
    };
  }
  if (era === 'BRONZE_AGE') {
    return {
      upgradeCost: COMBINED_UPGRADE_COST_DISCOUNT_CAP,
      upgradeCostHeavy: COMBINED_UPGRADE_COST_DISCOUNT_CAP,
      buildCost: COMBINED_BUILD_COST_DISCOUNT_CAP,
      landCost: COMBINED_LAND_COST_DISCOUNT_CAP,
      recruitCost: COMBINED_RECRUIT_COST_DISCOUNT_CAP,
      jobTime: COMBINED_JOB_TIME_REDUCTION_CAP,
    };
  }
  if (era === 'IRON_AGE') {
    return {
      upgradeCost: COMBINED_UPGRADE_COST_DISCOUNT_CAP,
      upgradeCostHeavy: COMBINED_IRON_HEAVY_UPGRADE_COST_DISCOUNT_CAP,
      buildCost: COMBINED_BUILD_COST_DISCOUNT_CAP,
      landCost: COMBINED_LAND_COST_DISCOUNT_CAP,
      recruitCost: COMBINED_RECRUIT_COST_DISCOUNT_CAP,
      jobTime: COMBINED_IRON_ALL_JOB_TIME_REDUCTION_CAP,
    };
  }
  if (era === 'CLASSICAL') {
    return {
      upgradeCost: 0.50,
      upgradeCostHeavy: 0.55,
      buildCost: 0.40,
      landCost: 0.50,
      recruitCost: 0.40,
      jobTime: 0.55,
    };
  }
  if (era === 'MEDIEVAL') {
    return {
      upgradeCost: 0.55,
      upgradeCostHeavy: 0.60,
      buildCost: 0.45,
      landCost: 0.55,
      recruitCost: 0.45,
      jobTime: 0.60,
    };
  }
  return {
    upgradeCost: 0.60,
    upgradeCostHeavy: 0.65,
    buildCost: 0.50,
    landCost: 0.60,
    recruitCost: 0.50,
    jobTime: 0.65,
  };
}

export function runEra5Simulation(params: {
  readonly dailySessions: readonly number[];
  readonly skipDayModulo?: number;
  readonly mode?: SessionMode;
  readonly lines: readonly SimLineSpec[];
  readonly strategy: StrategyId;
  readonly maxDays: number;
}): Era5SimResult {
  const mode: SessionMode = params.mode ?? 'COUNTDOWN';
  const rewardEngine = new RewardEngine();
  const startMs = Date.UTC(2026, 0, 1, 9, 0, 0);

  let questState: QuestState = createInitialQuestState(startMs);
  let simEra: ExtendedEra = 'STONE_AGE';
  let coins = 0;
  let totalCoinsEarned = 0;
  let totalXP = 0;
  let totalFocusMinutes = 0;
  let chunks = INITIAL_CHUNK_COUNT;
  let unlockedCells = INITIAL_CHUNK_COUNT * 16;
  let usedCells = 0;
  let peakCoinBonus = 0;

  const buildings: SimBuilding[] = [];
  let activeVillagers: SimVillager[] = [
    {
      id: 'founder',
      era: 'STONE_AGE',
      role: params.strategy === 'DISCOUNT_ONLY_EXPLOIT' ? 'elder' : 'crafter',
      isFounder: true,
      graceStartedAtMin: null,
      retiresAtMin: null,
    },
  ];
  const jobs: SimJob[] = [];

  const recruitedByEra: Record<ExtendedEra, number> = {
    STONE_AGE: 0,
    BRONZE_AGE: 0,
    IRON_AGE: 0,
    CLASSICAL: 0,
    MEDIEVAL: 0,
    RENAISSANCE: 0,
    INDUSTRIAL: 0,
  };

  const daysByEra: Era5SimResult['daysByEra'] = {
    BRONZE_AGE: null,
    IRON_AGE: null,
    CLASSICAL: null,
    MEDIEVAL: null,
    RENAISSANCE: null,
    INDUSTRIAL: null,
  };
  const fracDaysByEra: Era5SimResult['fracDaysByEra'] = {
    BRONZE_AGE: null,
    IRON_AGE: null,
    CLASSICAL: null,
    MEDIEVAL: null,
    RENAISSANCE: null,
    INDUSTRIAL: null,
  };
  const focusMinutesByEra: Era5SimResult['focusMinutesByEra'] = {
    BRONZE_AGE: null,
    IRON_AGE: null,
    CLASSICAL: null,
    MEDIEVAL: null,
    RENAISSANCE: null,
    INDUSTRIAL: null,
  };

  const runningPeakByEra: Record<string, number> = {};
  const retireSeenByEra: Record<string, boolean> = {};
  const maxDrawdownByEra: Record<string, number> = {
    BRONZE_AGE: 0,
    IRON_AGE: 0,
    CLASSICAL: 0,
    MEDIEVAL: 0,
    RENAISSANCE: 0,
  };
  const coinBonusAtAdvance: Record<string, { readonly clamped: number; readonly raw: number; readonly cap: number }> = {};

  const dailyMins = params.dailySessions.reduce((a, b) => a + b, 0);
  const dailyBaseFocusC = params.dailySessions.reduce(
    (s, m) => s + rewardEngine.calculateReward({ mode, status: 'COMPLETED', targetMinutes: m, actualFocusMinutes: m }).coinsEarned,
    0
  );

  const getTotalCrew = () => activeVillagers.length;

  const getLanes = () => {
    const sums: Record<EffectLane, number> = {
      COIN_BONUS: 0,
      VILLAGER_CAPACITY: 0,
      UPGRADE_COST_DISCOUNT: 0,
      BUILD_COST_DISCOUNT: 0,
      LAND_COST_DISCOUNT: 0,
      RECRUIT_COST_DISCOUNT: 0,
      BUILD_TIME_REDUCTION: 0,
      UPGRADE_TIME_REDUCTION: 0,
      EXPAND_TIME_REDUCTION: 0,
      ALL_JOB_TIME_REDUCTION: 0,
      IRON_HEAVY_UPGRADE_DISCOUNT: 0,
      ACTIVE_JOB_SLOTS: 0,
    };

    for (const b of buildings) {
      if (b.remainingSeconds > 0) continue;
      const spec = params.lines.find((l) => l.lineId === b.lineId);
      if (!spec) continue;
      for (const eff of spec.effects) {
        if (eff.lane === 'VILLAGER_CAPACITY') continue;
        let rate = 0;
        for (let lv = 1; lv <= b.level; lv += 1) {
          rate += eff.rateAtLevel(lv);
        }
        sums[eff.lane] += rate;
      }
    }

    const bScale = simEra === 'CLASSICAL' ? 1.15 : simEra === 'MEDIEVAL' ? 1.30 : simEra === 'RENAISSANCE' ? 1.45 : 1.0;
    const bUpDisc = Math.min(BUILDING_UPGRADE_COST_DISCOUNT_CAP * bScale, sums.UPGRADE_COST_DISCOUNT);
    const bHeavyDisc = Math.min(BUILDING_IRON_HEAVY_UPGRADE_DISCOUNT_CAP * bScale, sums.IRON_HEAVY_UPGRADE_DISCOUNT);
    const bBuildDisc = Math.min(BUILDING_BUILD_COST_DISCOUNT_CAP * bScale, sums.BUILD_COST_DISCOUNT);
    const bLandDisc = Math.min(BUILDING_LAND_COST_DISCOUNT_CAP * bScale, sums.LAND_COST_DISCOUNT);
    const bRecruitDisc = Math.min(BUILDING_RECRUIT_COST_DISCOUNT_CAP * bScale, sums.RECRUIT_COST_DISCOUNT);
    const bBuildTime = Math.min(BUILDING_BUILD_TIME_REDUCTION_CAP * bScale, sums.BUILD_TIME_REDUCTION);
    const bUpTime = Math.min(BUILDING_UPGRADE_TIME_REDUCTION_CAP * bScale, sums.UPGRADE_TIME_REDUCTION);
    const bExpTime = Math.min(BUILDING_EXPAND_TIME_REDUCTION_CAP * bScale, sums.EXPAND_TIME_REDUCTION);
    const bAllTime = Math.min(0.15 * bScale, sums.ALL_JOB_TIME_REDUCTION);

    let vCoin = 0;
    let vUpDisc = 0;
    let vBuildDisc = 0;
    let vLandDisc = 0;
    let vRecruitDisc = 0;
    let vBuildTime = 0;
    let vUpTime = 0;
    let vExpTime = 0;
    let vAllTime = 0;

    for (const eraKey of SIM_ERAS) {
      const vSpec = VILLAGER_SPECS_BY_ERA[eraKey];
      if (!vSpec) continue;
      const cohort = activeVillagers.filter((v) => v.era === eraKey);
      if (cohort.length === 0) continue;
      const c0 = Math.min(4, cohort.filter((v) => v.role === vSpec.roles[0]).length);
      const c1 = Math.min(4, cohort.filter((v) => v.role === vSpec.roles[1]).length);
      const c2 = Math.min(4, cohort.filter((v) => v.role === vSpec.roles[2]).length);

      if (eraKey === 'STONE_AGE') {
        vCoin += Math.min(0.4, cohort.filter((v) => v.role === 'crafter').length * 0.05);
        vUpDisc += Math.min(0.3, cohort.filter((v) => v.role === 'elder').length * 0.06);
        vLandDisc += Math.min(0.4, cohort.filter((v) => v.role === 'woodworker').length * 0.05);
        if (cohort.some((v) => v.role === 'crafter') && cohort.some((v) => v.role === 'elder') && cohort.some((v) => v.role === 'woodworker')) {
          vCoin += vSpec.guildBonus;
        }
      } else if (eraKey === 'BRONZE_AGE') {
        vCoin += Math.min(0.2, c0 * 0.05);
        vBuildDisc += Math.min(0.2, c1 * 0.05);
        const m = Math.min(0.2, c2 * 0.05);
        vBuildTime += m;
        vUpTime += m;
        if (c0 > 0 && c1 > 0 && c2 > 0) vCoin += vSpec.guildBonus;
      } else if (eraKey === 'IRON_AGE') {
        vCoin += Math.min(0.2, c0 * 0.05);
        vRecruitDisc += Math.min(0.2, c1 * 0.05);
        vExpTime += Math.min(0.2, c2 * 0.05);
        if (c0 > 0 && c1 > 0 && c2 > 0) vCoin += vSpec.guildBonus;
      } else if (eraKey === 'CLASSICAL') {
        vCoin += Math.min(0.2, c0 * 0.05);
        vUpDisc += Math.min(0.2, c1 * 0.05);
        vAllTime += Math.min(0.2, c2 * 0.05);
        if (c0 > 0 && c1 > 0 && c2 > 0) vCoin += vSpec.guildBonus;
      } else if (eraKey === 'MEDIEVAL') {
        vCoin += Math.min(0.2, c0 * 0.05);
        vBuildDisc += Math.min(0.2, c1 * 0.05);
        vUpTime += Math.min(0.2, c2 * 0.05);
        if (c0 > 0 && c1 > 0 && c2 > 0) vCoin += vSpec.guildBonus;
      } else if (eraKey === 'RENAISSANCE') {
        vCoin += Math.min(0.2, c0 * 0.05);
        vRecruitDisc += Math.min(0.2, c1 * 0.05);
        vAllTime += Math.min(0.2, c2 * 0.05);
        if (c0 > 0 && c1 > 0 && c2 > 0) vCoin += vSpec.guildBonus;
      }
    }

    const caps = getEraCombinedLaneCaps(simEra);
    const rawCoinBonus = sums.COIN_BONUS + vCoin;
    const eraCoinCap = ERA_COIN_BONUS_CAPS[simEra];
    const coinBonus = Math.min(eraCoinCap, rawCoinBonus);
    peakCoinBonus = Math.max(peakCoinBonus, coinBonus);

    const timeCap = simEra === 'STONE_AGE' || simEra === 'BRONZE_AGE' ? 0.4 : caps.jobTime;

    return {
      coinBonus,
      rawCoinBonus,
      eraCoinCap,
      upgradeCostDisc: Math.min(caps.upgradeCost, bUpDisc + vUpDisc),
      heavyUpgradeCostDisc: Math.min(caps.upgradeCostHeavy, bUpDisc + bHeavyDisc + vUpDisc),
      buildCostDisc: Math.min(caps.buildCost, bBuildDisc + vBuildDisc),
      landCostDisc: Math.min(caps.landCost, bLandDisc + vLandDisc),
      recruitCostDisc: Math.min(caps.recruitCost, bRecruitDisc + vRecruitDisc),
      buildTimeRed: Math.min(timeCap, bBuildTime + vBuildTime + bAllTime + vAllTime),
      upTimeRed: Math.min(timeCap, bUpTime + vUpTime + bAllTime + vAllTime),
      expTimeRed: Math.min(timeCap, bExpTime + vExpTime + bAllTime + vAllTime),
      maxActiveJobs: Math.min(10, 4 + Math.floor(sums.ACTIVE_JOB_SLOTS)),
    };
  };

  const getCurrentDwellingCapacity = (): number => {
    const dw = buildings.find((b) => b.lineId === 'line_dwelling' && b.remainingSeconds === 0);
    if (!dw) return 0;
    const spec = params.lines.find((l) => l.lineId === 'line_dwelling')!;
    const band = spec.bands.find((b) => b.era === simEra);
    if (!band || dw.level < band.minLevel) return 0;
    const eff = spec.effects[0];
    let cap = 0;
    for (let lv = band.minLevel; lv <= Math.min(dw.level, band.maxLevel); lv += 1) {
      cap += eff.rateAtLevel(lv);
    }
    return Math.min(10, cap);
  };

  const advanceJobsBySeconds = (sec: number) => {
    const lanes = getLanes();
    let remTotal = sec;
    let guard = 0;
    while (remTotal > 0 && jobs.length > 0 && guard < 200) {
      guard += 1;
      let freeCrew = getTotalCrew();
      const activeIndices: number[] = [];
      for (let i = 0; i < jobs.length && activeIndices.length < lanes.maxActiveJobs; i += 1) {
        if (jobs[i].crew <= freeCrew) {
          freeCrew -= jobs[i].crew;
          activeIndices.push(i);
        }
      }
      if (activeIndices.length === 0) break;
      const minStep = Math.min(remTotal, ...activeIndices.map((idx) => jobs[idx].remainingSeconds));
      remTotal -= minStep;
      const completed: number[] = [];
      for (const idx of activeIndices) {
        jobs[idx].remainingSeconds -= minStep;
        if (jobs[idx].remainingSeconds <= 0) completed.push(idx);
      }
      for (let c = completed.length - 1; c >= 0; c -= 1) {
        const job = jobs.splice(completed[c], 1)[0];
        if (job.kind === 'place' && job.buildingIdx !== undefined) {
          buildings[job.buildingIdx].remainingSeconds = 0;
        } else if (job.kind === 'upgrade' && job.buildingIdx !== undefined && job.targetLevel !== undefined) {
          buildings[job.buildingIdx].level = job.targetLevel;
          buildings[job.buildingIdx].upgradingTo = null;
        } else if (job.kind === 'expand') {
          chunks += 1;
          unlockedCells = chunks * 16;
        }
      }
    }
  };

  const settleRetirements = (): number => {
    const before = activeVillagers.length;
    activeVillagers = activeVillagers.filter(
      (v) => v.retiresAtMin === null || totalFocusMinutes < v.retiresAtMin
    );
    return before - activeVillagers.length;
  };

  const tryAdvanceEra = (day: number, fracDay: number): boolean => {
    const gate = ERA_ADVANCE_GATES[simEra];
    if (!gate) return false;
    if (totalFocusMinutes < gate.minTotalFocusMinutes || coins < gate.feeCoins) return false;

    const nextIdx = getEraOrderIndex(simEra) + 1;
    const nextEra = SIM_ERAS[nextIdx];
    if (!nextEra) return false;

    const prevEra = simEra;
    const preAdvLanes = getLanes();
    coinBonusAtAdvance[prevEra] = {
      clamped: preAdvLanes.coinBonus,
      raw: preAdvLanes.rawCoinBonus,
      cap: preAdvLanes.eraCoinCap,
    };

    coins -= gate.feeCoins;
    simEra = nextEra;
    if (
      nextEra === 'BRONZE_AGE' ||
      nextEra === 'IRON_AGE' ||
      nextEra === 'CLASSICAL' ||
      nextEra === 'MEDIEVAL' ||
      nextEra === 'RENAISSANCE' ||
      nextEra === 'INDUSTRIAL'
    ) {
      if (daysByEra[nextEra] === null) {
        daysByEra[nextEra] = day;
        fracDaysByEra[nextEra] = fracDay;
        focusMinutesByEra[nextEra] = totalFocusMinutes;
      }
    }

    // Assign staggered grace 240 + min(10, idx)*20 (Founder last) for prior-era cohort
    const activeNonFounder = activeVillagers.filter((v) => v.era !== simEra && !v.isFounder);
    let idx = 0;
    for (const v of activeVillagers) {
      if (v.era !== simEra && !v.isFounder) {
        const grace = 240 + Math.min(10, idx) * 20;
        const targetRetire = totalFocusMinutes + grace;
        const mut = v as { graceStartedAtMin: number | null; retiresAtMin: number | null };
        if (mut.graceStartedAtMin === null) {
          mut.graceStartedAtMin = totalFocusMinutes;
          mut.retiresAtMin = targetRetire;
        } else {
          mut.retiresAtMin = Math.min(mut.retiresAtMin ?? targetRetire, totalFocusMinutes + Math.min(180, grace));
        }
        idx += 1;
      }
    }
    const founderGrace = 240 + Math.min(10, activeNonFounder.length) * 20;
    for (const v of activeVillagers) {
      if (v.isFounder) {
        const targetRetire = totalFocusMinutes + founderGrace;
        const mut = v as { graceStartedAtMin: number | null; retiresAtMin: number | null };
        if (mut.graceStartedAtMin === null) {
          mut.graceStartedAtMin = totalFocusMinutes;
          mut.retiresAtMin = targetRetire;
        } else {
          mut.retiresAtMin = Math.min(mut.retiresAtMin ?? targetRetire, totalFocusMinutes + Math.min(180, founderGrace));
        }
      }
    }
    return true;
  };

  const tryPurchaseStep = (): boolean => {
    if (params.strategy === 'NO_INVEST' || simEra === 'INDUSTRIAL') return false;

    const lanes = getLanes();
    const eraCoinCap = lanes.eraCoinCap;
    const atCoinCap = lanes.coinBonus >= eraCoinCap - 0.005;
    const playerLv = calculatePlayerLevel(totalXP);
    const estDailyIncome = dailyBaseFocusC * (1 + lanes.coinBonus) + 61.4;

    const gate = ERA_ADVANCE_GATES[simEra];
    const remainingMins = gate ? Math.max(0, gate.minTotalFocusMinutes - totalFocusMinutes) : 0;
    const remainingFee = gate ? Math.max(0, gate.feeCoins - coins) : 0;
    const daysNeedForFeeCoins = remainingFee / estDailyIncome;
    const daysNeedForGate = remainingMins / Math.max(1, dailyMins);
    const daysNeedForEra = Math.max(daysNeedForFeeCoins, daysNeedForGate);

    const canQueueExpand = (): boolean => {
      if (jobs.some((j) => j.kind === 'expand')) return false;
      const nextK = chunks - INITIAL_CHUNK_COUNT + 1;
      if (playerLv < getExpansionRequiredLevel(nextK)) return false;
      const ec = applyCostDiscount(getExpansionCost(nextK), lanes.landCostDisc);
      if (coins < ec || getTotalCrew() < 2) return false;
      coins -= ec;
      const dur = Math.max(60, Math.round(3600 * (1 - lanes.expTimeRed)));
      jobs.push({ kind: 'expand', crew: 2, remainingSeconds: dur });
      return true;
    };

    const candidates: Array<{ score: number; isEcon: boolean; paybackDays: number; exec: () => void }> = [];

    // 1. Dwelling priority (crew=0)
    const dwSpec = params.lines.find((l) => l.lineId === 'line_dwelling')!;
    const dwPlaced = buildings.find((b) => b.lineId === 'line_dwelling');
    const dwMax = dwSpec.maxLevelByEra[simEra];
    if (!dwPlaced) {
      const startLv = getStartLevelInSim(dwSpec, simEra);
      const c = applyCostDiscount(getGrossPlaceCostInSim(dwSpec, startLv), lanes.buildCostDisc);
      if (usedCells + 9 <= unlockedCells && c <= coins) {
        candidates.push({
          score: 4.5,
          isEcon: true,
          paybackDays: 2.0,
          exec: () => {
            coins -= c;
            usedCells += 9;
            const dur = Math.max(60, Math.round(getBasePlaceSecondsInSim(dwSpec, startLv) * (1 - lanes.buildTimeRed)));
            const idx = buildings.length;
            buildings.push({ lineId: 'line_dwelling', level: startLv, remainingSeconds: dur, upgradingTo: null });
            jobs.push({ kind: 'place', crew: 0, remainingSeconds: dur, buildingIdx: idx });
          },
        });
      }
    } else if (dwPlaced.remainingSeconds === 0 && dwPlaced.upgradingTo === null && dwPlaced.level < dwMax) {
      const cohortCount = activeVillagers.filter((v) => v.era === simEra && !v.isFounder).length;
      const capNow = getCurrentDwellingCapacity();
      const targetMinForEra = dwSpec.bands.find((b) => b.era === simEra)!.minLevel;
      const needsBridge = dwPlaced.level < targetMinForEra;
      if (needsBridge || cohortCount >= capNow) {
        const c = applyCostDiscount(getUpgradeCostInSim(dwSpec, dwPlaced.level), lanes.upgradeCostDisc);
        if (c <= coins && playerLv >= dwPlaced.level + 1) {
          const dwIdx = buildings.indexOf(dwPlaced);
          candidates.push({
            score: needsBridge ? 2.6 : 0.95,
            isEcon: true,
            paybackDays: needsBridge ? 1.5 : 3.2,
            exec: () => {
              coins -= c;
              const nextLv = dwPlaced.level + 1;
              dwPlaced.upgradingTo = nextLv;
              const dur = Math.max(60, Math.round(getUpgradeJobSpecInSim(dwSpec, dwPlaced.level).durationSeconds * (1 - lanes.upTimeRed)));
              jobs.push({ kind: 'upgrade', crew: 0, remainingSeconds: dur, buildingIdx: dwIdx, targetLevel: nextLv });
            },
          });
        }
      }
    }

    // 2. Current-Era Villager Recruitment
    const vSpec = VILLAGER_SPECS_BY_ERA[simEra];
    if (vSpec) {
      const curCohort = activeVillagers.filter((v) => v.era === simEra && !v.isFounder);
      const cap = getCurrentDwellingCapacity();
      if (curCohort.length < cap && recruitedByEra[simEra] < vSpec.maxPaid) {
        const gross = getVillagerGrossCost(simEra, recruitedByEra[simEra]);
        const rc = applyCostDiscount(gross, lanes.recruitCostDisc);
        if (rc <= coins) {
          const c0 = curCohort.filter((v) => v.role === vSpec.roles[0]).length;
          const c1 = curCohort.filter((v) => v.role === vSpec.roles[1]).length;
          const c2 = curCohort.filter((v) => v.role === vSpec.roles[2]).length;
          const role =
            params.strategy === 'DISCOUNT_ONLY_EXPLOIT'
              ? c1 < vSpec.maxPerRole
                ? vSpec.roles[1]
                : vSpec.roles[2]
              : params.strategy === 'CASUAL_SUBOPTIMAL'
              ? c1 < 2
                ? vSpec.roles[1]
                : c0 < 4
                ? vSpec.roles[0]
                : vSpec.roles[2]
              : c0 < Math.min(4, vSpec.maxPerRole)
              ? vSpec.roles[0]
              : c1 < 2
              ? vSpec.roles[1]
              : c2 < 1
              ? vSpec.roles[2]
              : c1 < 4
              ? vSpec.roles[1]
              : vSpec.roles[2];
          const guildUnlock = role === vSpec.roles[2] && c0 >= 1 && c1 >= 1 && c2 === 0 ? vSpec.guildBonus : 0;
          const effGain = role === vSpec.roles[0] && !atCoinCap ? 0.05 : guildUnlock > 0 && !atCoinCap ? guildUnlock : 0.015;
          const pb = rc / Math.max(0.1, effGain * dailyBaseFocusC);
          candidates.push({
            score: 1 / Math.max(0.2, pb),
            isEcon: role === vSpec.roles[0] || guildUnlock > 0,
            paybackDays: pb,
            exec: () => {
              coins -= rc;
              recruitedByEra[simEra] += 1;
              activeVillagers.push({
                id: `${simEra}_${recruitedByEra[simEra]}`,
                era: simEra,
                role,
                isFounder: false,
                graceStartedAtMin: null,
                retiresAtMin: null,
              });
            },
          });
        }
      }
    }

    // 3. Buildings (Place & Upgrade)
    for (const spec of params.lines) {
      if (spec.lineId === 'line_dwelling') continue;
      if (params.strategy === 'DISCOUNT_ONLY_EXPLOIT' && spec.primaryLane === 'COIN_BONUS') continue;

      const limit = spec.buildLimitByEra[simEra];
      const maxLv = spec.maxLevelByEra[simEra];
      if (limit === 0 || maxLv === 0) continue;

      const placed = buildings.filter((b) => b.lineId === spec.lineId).length;
      const area = spec.footprint.width * spec.footprint.height;

      if (placed < limit && getTotalCrew() >= spec.placeCrew) {
        if (usedCells + area > unlockedCells) canQueueExpand();
        if (usedCells + area <= unlockedCells) {
          const startLv = getStartLevelInSim(spec, simEra);
          const grossCost = getGrossPlaceCostInSim(spec, startLv);
          const c = applyCostDiscount(grossCost, lanes.buildCostDisc);
          const basePlaceSec = getBasePlaceSecondsInSim(spec, startLv);
          if (c <= coins) {
            let gainCoin = 0;
            const coinEff = spec.effects.find((e) => e.lane === 'COIN_BONUS');
            if (coinEff) {
              for (let lv = 1; lv <= startLv; lv += 1) gainCoin += coinEff.rateAtLevel(lv);
            }
            const effGain = atCoinCap ? 0.005 : Math.min(gainCoin, Math.max(0.01, eraCoinCap - lanes.coinBonus));
            const pb =
              spec.primaryLane === 'COIN_BONUS' || gainCoin > 0
                ? c / Math.max(0.1, effGain * dailyBaseFocusC) + basePlaceSec / Math.max(1, dailyMins * 60)
                : spec.primaryLane === 'UPGRADE_COST_DISCOUNT' || spec.primaryLane === 'RECRUIT_COST_DISCOUNT'
                ? Math.max(3, c / 14)
                : getEraOrderIndex(simEra) >= 2
                ? 8
                : 14;
            const bias =
              params.strategy === 'CASUAL_SUBOPTIMAL'
                ? 1.0
                : (spec.primaryLane === 'COIN_BONUS' || gainCoin > 0) && !atCoinCap
                ? 1.6
                : spec.primaryLane === 'UPGRADE_COST_DISCOUNT'
                ? 1.2
                : 0.65;
            candidates.push({
              score: (1 / Math.max(0.2, pb)) * bias,
              isEcon: gainCoin > 0,
              paybackDays: pb,
              exec: () => {
                coins -= c;
                usedCells += area;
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
        if (b.lineId !== spec.lineId || b.remainingSeconds > 0 || b.upgradingTo !== null) continue;
        if (b.level >= maxLv) continue;
        if (
          params.strategy !== 'DISCOUNT_ONLY_EXPLOIT' &&
          params.strategy !== 'CASUAL_SUBOPTIMAL' &&
          getEraOrderIndex(simEra) < 2 &&
          spec.primaryLane !== 'COIN_BONUS' &&
          spec.primaryLane !== 'UPGRADE_COST_DISCOUNT' &&
          b.level >= 2
        ) {
          continue;
        }
        const nextLv = b.level + 1;
        const jobSpec = getUpgradeJobSpecInSim(spec, b.level);
        const grossCost = getUpgradeCostInSim(spec, b.level);
        const disc = nextLv >= 11 ? lanes.heavyUpgradeCostDisc : lanes.upgradeCostDisc;
        const c = applyCostDiscount(grossCost, disc);
        if (c > coins) continue;

        const coinEff = spec.effects.find((e) => e.lane === 'COIN_BONUS');
        const rCoin = coinEff ? coinEff.rateAtLevel(nextLv) : 0;
        const effGain = atCoinCap ? 0.005 : Math.min(rCoin, Math.max(0.01, eraCoinCap - lanes.coinBonus));
        const pb =
          spec.primaryLane === 'COIN_BONUS' || rCoin > 0
            ? c / Math.max(0.1, effGain * dailyBaseFocusC)
            : spec.primaryLane === 'UPGRADE_COST_DISCOUNT'
            ? Math.max(4, c / 12)
            : getEraOrderIndex(simEra) >= 2
            ? 10
            : 20;
        const bias =
          params.strategy === 'CASUAL_SUBOPTIMAL'
            ? 1.0
            : (spec.primaryLane === 'COIN_BONUS' || rCoin > 0) && !atCoinCap
            ? 1.55
            : spec.primaryLane === 'UPGRADE_COST_DISCOUNT'
            ? 1.15
            : 0.6;
        candidates.push({
          score: (1 / Math.max(0.2, pb)) * bias,
          isEcon: rCoin > 0,
          paybackDays: pb,
          exec: () => {
            coins -= c;
            b.upgradingTo = nextLv;
            const dur = Math.max(60, Math.round(jobSpec.durationSeconds * (1 - lanes.upTimeRed)));
            jobs.push({ kind: 'upgrade', crew: jobSpec.crew, remainingSeconds: dur, buildingIdx: i, targetLevel: nextLv });
          },
        });
      }
    }

    if (candidates.length === 0) return false;
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];

    if (params.strategy !== 'DISCOUNT_ONLY_EXPLOIT' && params.strategy !== 'CASUAL_SUBOPTIMAL') {
      const carryFocusMins =
        params.strategy === 'OPTIMAL_AGGRESSIVE' && best.isEcon && !atCoinCap
          ? getEraOrderIndex(simEra) < 2
            ? 1080
            : getEraOrderIndex(simEra) === 2
            ? 840
            : getEraOrderIndex(simEra) === 3
            ? 1440
            : getEraOrderIndex(simEra) === 4
            ? 1920
            : 2100
          : best.isEcon && !atCoinCap
          ? getEraOrderIndex(simEra) >= 3
            ? 1080
            : 480
          : 0;
      const carryDays = carryFocusMins / Math.max(1, dailyMins);
      const horizon = Math.max(daysNeedForEra * 0.9, carryDays);
      if (best.paybackDays > horizon) return false;
    }

    best.exec();
    return true;
  };

  for (let day = 1; day <= params.maxDays; day += 1) {
    const dayMs = startMs + (day - 1) * 86_400_000;
    questState = rolloverQuestState(questState, dayMs);

    if (params.skipDayModulo && day % params.skipDayModulo === 0) {
      continue;
    }

    for (let s = 0; s < params.dailySessions.length; s += 1) {
      const fracDay = Number((day - 1 + (s + 1) / params.dailySessions.length).toFixed(2));
      for (let step = 0; step < 15; step += 1) {
        if (tryAdvanceEra(day, fracDay)) continue;
        if (!tryPurchaseStep()) break;
      }

      const mins = params.dailySessions[s];
      const lanesPre = getLanes();
      const rw = rewardEngine.calculateReward({
        mode,
        status: 'COMPLETED',
        targetMinutes: mins,
        actualFocusMinutes: mins,
        coinBonuses: [{ id: 'era5_total', source: 'BUILDING', rate: lanesPre.coinBonus }],
      });
      coins += rw.coinsEarned;
      totalCoinsEarned += rw.coinsEarned;
      totalXP += rw.xpEarned;
      totalFocusMinutes += mins;

      const sessMs = dayMs + s * 3_600_000;
      questState = applyCompletedSession(
        questState,
        {
          completedDateKey: new Date(dayMs).toISOString().slice(0, 10),
          completedFocusMinutes: mins,
        },
        sessMs
      );
      for (const period of ['DAILY', 'WEEKLY'] as const) {
        for (const qDef of getActiveQuestDefinitions(period, questState)) {
          const res = claimQuest(questState, period, qDef.id, sessMs);
          questState = res.state;
          if (res.claimed) {
            coins += res.coins;
            totalCoinsEarned += res.coins;
            totalXP += res.xp;
          }
        }
      }

      advanceJobsBySeconds(mins * 60);
      const preRetire = getLanes().coinBonus;
      const retNow = settleRetirements();
      const postRetire = getLanes().coinBonus;
      if (simEra !== 'STONE_AGE' && simEra !== 'INDUSTRIAL') {
        runningPeakByEra[simEra] = Math.max(runningPeakByEra[simEra] ?? 0, preRetire);
        if (retNow > 0) retireSeenByEra[simEra] = true;
        if (retireSeenByEra[simEra]) {
          maxDrawdownByEra[simEra] = Math.max(
            maxDrawdownByEra[simEra] ?? 0,
            runningPeakByEra[simEra] - postRetire
          );
        }
      }
      tryAdvanceEra(day, fracDay);
    }
  }

  return {
    daysByEra,
    fracDaysByEra,
    focusMinutesByEra,
    finalCoins: Math.round(coins),
    totalCoinsEarned: Math.round(totalCoinsEarned),
    totalFocusMinutes,
    peakCoinBonus,
    maxDrawdownByEra,
    coinBonusAtAdvance,
  };
}

function verify11EraScalingAndOverflow(lines: readonly SimLineSpec[]) {
  console.log('\n=== ERA 1-11 BAND SCALING & OVERFLOW CHECK ===');
  const widths1to11 = [5, 5, 5, 7, 8, 9, 11, 12, 14, 16, 18];
  const era7to11Mults = [1.04, 1.03, 1.025, 1.02, 1.015];
  const prov = lines.find((l) => l.lineId === 'line_provisions')!;
  const dw = lines.find((l) => l.lineId === 'line_dwelling')!;

  const simMaxAt11 = (base: number, era1to6AnchorAt39: number) => {
    let cur = era1to6AnchorAt39;
    let cum = 0;
    for (let eIdx = 6; eIdx < 11; eIdx += 1) {
      const w = widths1to11[eIdx];
      const m = era7to11Mults[eIdx - 6];
      for (let k = 1; k <= w; k += 1) {
        cum += Math.round(cur * Math.pow(m, k));
      }
      cur *= Math.pow(m, w);
    }
    return { lv110UpgradeCost: Math.round(cur), extraCumEra7to11: cum, base };
  };

  let provAnchor39 = prov.bands[prov.bands.length - 1].anchorCost * Math.pow(prov.bands[prov.bands.length - 1].costMultiplier, 9);
  let dwAnchor39 = dw.bands[dw.bands.length - 1].anchorCost * Math.pow(dw.bands[dw.bands.length - 1].costMultiplier, 9);
  const prov11 = simMaxAt11(prov.baseCost, provAnchor39);
  const dw11 = simMaxAt11(dw.baseCost, dwAnchor39);
  console.log(
    `  Stone total levels by Era 11: ${widths1to11.reduce((a, b) => a + b, 0)} (> 100: YES)`
  );
  console.log(
    `  line_provisions Lv.110 upgrade cost: ${prov11.lv110UpgradeCost.toLocaleString()}C (vs MAX_SAFE_INTEGER ${Number.MAX_SAFE_INTEGER})`
  );
  console.log(
    `  line_dwelling Lv.110 upgrade cost: ${dw11.lv110UpgradeCost.toLocaleString()}C (safe margin ${(Number.MAX_SAFE_INTEGER / dw11.lv110UpgradeCost).toExponential(2)}x)`
  );

  console.log('\n=== ERA 1-6 STEP RATIO CHECK (ALL 16 LINES) ===');
  let globalMaxStep = 1;
  let era4to6MaxStep = 1;
  let allMonotonic = true;
  for (const spec of lines) {
    let prev = spec.baseCost;
    let lineMaxStep = 1;
    let lineEra4to6Step = 1;
    let mono = true;
    const maxLv = spec.maxLevelByEra.RENAISSANCE;
    const era4Min = spec.bands.find((b) => b.era === 'CLASSICAL')?.minLevel ?? 1;
    for (let lv = 1; lv < maxLv; lv += 1) {
      const c = getUpgradeCostInSim(spec, lv);
      if (c < prev) mono = false;
      const ratio = c / Math.max(1, prev);
      lineMaxStep = Math.max(lineMaxStep, ratio);
      if (lv >= era4Min) {
        lineEra4to6Step = Math.max(lineEra4to6Step, ratio);
      }
      prev = c;
    }
    globalMaxStep = Math.max(globalMaxStep, lineMaxStep);
    era4to6MaxStep = Math.max(era4to6MaxStep, lineEra4to6Step);
    if (!mono) allMonotonic = false;
    console.log(
      `  ${spec.lineId.padEnd(20)} | maxLv=${String(maxLv).padStart(2)} | maxStep=${lineMaxStep.toFixed(2)}x | era4-6MaxStep=${lineEra4to6Step.toFixed(2)}x | mono=${mono ? 'OK' : 'FAIL'}`
    );
  }
  console.log(
    `  Global Max Step Ratio: ${globalMaxStep.toFixed(2)}x | Era 4-6 Max Step Ratio: ${era4to6MaxStep.toFixed(2)}x (<= 1.30x: ${era4to6MaxStep <= 1.3 ? 'YES' : 'NO'}) | All Monotonic: ${allMonotonic ? 'YES' : 'NO'}`
  );
}

function main() {
  const lines = buildEra5Lines();
  verify11EraScalingAndOverflow(lines);

  console.log('\n=== ERA 5a FULL SIMULATION (ERA 1 -> ERA 6) ===');
  const profiles: Array<{
    label: string;
    sessions: readonly number[];
    skip?: number;
    strat?: StrategyId;
    mode?: SessionMode;
  }> = [
    { label: '2h/d [60,60] Countdown', sessions: [60, 60] },
    { label: '1h/d [60] Countdown', sessions: [60] },
    { label: '4h/d [60x4] Countdown', sessions: [60, 60, 60, 60] },
    { label: 'Pomodoro 2h/d [25x5=125m]', sessions: [25, 25, 25, 25, 25], strat: 'OPTIMAL_AGGRESSIVE' },
    { label: 'Casual 1h/d [30,30, skip 1/7]', sessions: [30, 30], skip: 7, strat: 'CASUAL_SUBOPTIMAL' },
    { label: 'Casual 2h/d [30x4, skip 1/7]', sessions: [30, 30, 30, 30], skip: 7, strat: 'CASUAL_SUBOPTIMAL' },
  ];

  for (const prof of profiles) {
    const strats: readonly StrategyId[] = prof.strat
      ? [prof.strat]
      : ['NO_INVEST', 'OPTIMAL_BALANCED', 'OPTIMAL_AGGRESSIVE', 'DISCOUNT_ONLY_EXPLOIT'];
    console.log(`\n  Profile: ${prof.label}`);
    for (const strat of strats) {
      const res = runEra5Simulation({
        dailySessions: prof.sessions,
        skipDayModulo: prof.skip,
        mode: prof.mode,
        lines,
        strategy: strat,
        maxDays: 420,
      });
      const fmtDur = (prev: number | null, cur: number | null) =>
        prev !== null && cur !== null ? `+${(cur - prev).toFixed(1)}d` : '-';
      const dB = res.fracDaysByEra.BRONZE_AGE;
      const dI = res.fracDaysByEra.IRON_AGE;
      const dC = res.fracDaysByEra.CLASSICAL;
      const dM = res.fracDaysByEra.MEDIEVAL;
      const dR = res.fracDaysByEra.RENAISSANCE;
      const dInd = res.fracDaysByEra.INDUSTRIAL;
      console.log(
        `    ${strat.padEnd(21)} | S->B:${dB?.toFixed(1) ?? '-'}d | B->I:${fmtDur(dB, dI)} (d${dI?.toFixed(0) ?? '-'}) | I->C:${fmtDur(dI, dC)} (d${dC?.toFixed(0) ?? '-'}) | C->M:${fmtDur(dC, dM)} (d${dM?.toFixed(0) ?? '-'}) | M->R:${fmtDur(dM, dR)} (d${dR?.toFixed(0) ?? '-'}) | R->Ind:${fmtDur(dR, dInd)} (d${dInd?.toFixed(0) ?? '-'})`
      );
      if (prof.label.startsWith('2h/d') && strat === 'OPTIMAL_AGGRESSIVE') {
        const cbEntries = Object.entries(res.coinBonusAtAdvance)
          .map(([e, v]) => `${e.slice(0, 4)}:+${(v.clamped * 100).toFixed(0)}% (raw +${(v.raw * 100).toFixed(0)}%, cap +${(v.cap * 100).toFixed(0)}%)`)
          .join(' | ');
        const dipEntries = Object.entries(res.maxDrawdownByEra)
          .map(([e, v]) => `${e.slice(0, 4)}=${(v * 100).toFixed(0)}%`)
          .join(' ');
        console.log(`      CoinBonus@Adv: ${cbEntries}`);
        console.log(`      RetireDip:     ${dipEntries}`);
      }
    }
  }

  console.log('\n=== ERA-MATCHED PLACEMENT GROSS COST & CAPPED DURATION (ERA 4-6) ===');
  for (const spec of lines) {
    const fmtCell = (era: ExtendedEra) => {
      if (getEraOrderIndex(era) < getEraOrderIndex(spec.unlockEra)) return '    LOCKED    ';
      const s = getStartLevelInSim(spec, era);
      const c = getGrossPlaceCostInSim(spec, s);
      const t = Math.round(getBasePlaceSecondsInSim(spec, s) / 60);
      return `Lv${String(s).padStart(2)}:${String(c).padStart(5)}C/${String(t).padStart(3)}m`;
    };
    console.log(`  ${spec.lineId.padEnd(20)} | C: ${fmtCell('CLASSICAL')} | M: ${fmtCell('MEDIEVAL')} | R: ${fmtCell('RENAISSANCE')}`);
  }

  console.log('\n=== ANTI-SKIP & QUEST-ONLY CHECKS (NO_INVEST) ===');
  for (const mins of [5, 10, 15, 25]) {
    const r = runEra5Simulation({
      dailySessions: [mins],
      lines,
      strategy: 'NO_INVEST',
      maxDays: 600,
    });
    console.log(
      `  ${String(mins).padStart(2)}m/d | S->B: d${r.daysByEra.BRONZE_AGE ?? '>600'} | B->I: d${r.daysByEra.IRON_AGE ?? '>600'} | I->C: d${r.daysByEra.CLASSICAL ?? '>600'} | C->M: d${r.daysByEra.MEDIEVAL ?? '>600'} | M->R: d${r.daysByEra.RENAISSANCE ?? '>600'}`
    );
  }
}

main();
