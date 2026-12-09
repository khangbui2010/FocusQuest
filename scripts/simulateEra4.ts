/**
 * Milestone ERA-4a: Design & Pacing Retune Simulator
 * Models:
 *  1. Villager Lifecycle (Era-gated retirement + grace period in completed Focus minutes, Fixed vs Staggered)
 *  2. Era-Matched New Building Placement (new buildings spawn at Era band entry level w/ cost & duration parity)
 *  3. Progression Pacing Retune targeting 2h/day Optimal:
 *     - Stone -> Bronze: 5 days (~600m)
 *     - Bronze -> Iron:  8 days (cum ~13d, ~1,560m)
 *     - Iron -> Era 4 (Medieval provisional): 14 days (cum ~27d, ~3,240m)
 *     - 1h/day ~ 2x (10d / 16d / 28d), 4h/day ~ 0.5x (2.5-3d / 4d / 7d)
 *
 * Uses real core engines from `src/core/` (RewardEngine, LevelSystem, QuestEngine, landExpansion, applyCostDiscount).
 * Run: `npx tsx scripts/simulateEra4.ts`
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
  MAX_ACTIVE_CONSTRUCTION_JOBS_WITH_COUNCIL,
  STONE_AGE_COIN_BONUS_CAP,
  VILLAGER_BASE_RECRUIT_COST,
  VILLAGER_RECRUIT_COST_RATIO,
} from '../src/core/civilization/constants.ts';
import {
  UNIFIED_BUILDING_LINES,
  calculateGrossPlacementCost,
  calculateUpgradeCost,
  getBuildingDefinition,
  getLineEffectRateAtLevel,
  getPlacementStartLevel,
} from '../src/core/civilization/buildingCatalog.ts';
import { getBuildingPlacementLimit } from '../src/core/civilization/buildingUpgrade.ts';
import {
  BRONZE_TO_IRON_ADVANCE_REQUIREMENTS,
  STONE_TO_BRONZE_ADVANCE_REQUIREMENTS,
  getEffectiveMaxLevel,
} from '../src/core/civilization/eraRules.ts';
import {
  getEraMatchedPlaceJobSpec,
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

type EraStage = 'STONE_AGE' | 'BRONZE_AGE' | 'IRON_AGE' | 'MEDIEVAL';

export type StrategyId =
  | 'NO_INVEST'
  | 'OPTIMAL_BALANCED'
  | 'OPTIMAL_AGGRESSIVE'
  | 'CASUAL_SUBOPTIMAL'
  | 'DISCOUNT_ONLY_EXPLOIT';

export type GraceMode = 'FIXED_240' | 'FIXED_360' | 'FIXED_480' | 'STAGGERED_240_420';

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

export interface EraBandCostSpec {
  readonly era: 'STONE_AGE' | 'BRONZE_AGE' | 'IRON_AGE';
  readonly minLevel: number;
  readonly maxLevel: number;
  readonly costMultiplier: number;
}

export interface LineEffectSpec {
  readonly lane: EffectLane;
  readonly isPrimary: boolean;
  readonly rateAtLevel: (level: number) => number;
}

export interface Era4LineSpec {
  readonly lineId: string;
  readonly nameVi: string;
  readonly unlockEra: 'STONE_AGE' | 'BRONZE_AGE' | 'IRON_AGE';
  readonly footprint: { readonly width: number; readonly height: number };
  readonly baseCost: number;
  readonly bandCosts: readonly EraBandCostSpec[];
  readonly buildLimitByEra: Record<'STONE_AGE' | 'BRONZE_AGE' | 'IRON_AGE', number>;
  readonly maxLevelByEra: Record<'STONE_AGE' | 'BRONZE_AGE' | 'IRON_AGE', number>;
  readonly placeCrew: number;
  readonly placeSeconds: number;
  readonly effectLane: EffectLane;
  readonly effects: readonly LineEffectSpec[];
}

export interface Era4PacingPreset {
  readonly id: string;
  readonly label: string;
  readonly stoneToBronze: { readonly feeCoins: number; readonly minTotalFocusMinutes: number };
  readonly bronzeToIron: { readonly feeCoins: number; readonly minTotalFocusMinutes: number };
  readonly ironToEra4: { readonly feeCoins: number; readonly minTotalFocusMinutes: number };
  readonly villagerCostScale: {
    readonly stoneBase: number;
    readonly stoneRatio: number;
    readonly bronzeBase: number;
    readonly bronzeRatio: number;
    readonly ironBase: number;
    readonly ironRatio: number;
  };
}

const PROVISIONS_CURVE = [
  0.065, 0.07, 0.07, 0.075, 0.075, // Stone Lv1..5: +35.5%/unit
  0.075, 0.075, 0.08, 0.08, 0.08, // Bronze Lv6..10: +39.0% -> cum +74.5%
  0.08, 0.08, 0.085, 0.085, 0.085, // Iron Lv11..15: +41.5% -> cum +116.0%
];

function makeFlatMultBands(
  unlockEra: 'STONE_AGE' | 'BRONZE_AGE' | 'IRON_AGE',
  multStone: number,
  multBronze: number,
  multIron: number,
  council?: boolean
): readonly EraBandCostSpec[] {
  if (council) {
    return [
      { era: 'BRONZE_AGE', minLevel: 1, maxLevel: 1, costMultiplier: multBronze },
      { era: 'IRON_AGE', minLevel: 2, maxLevel: 2, costMultiplier: multIron },
    ];
  }
  if (unlockEra === 'STONE_AGE') {
    return [
      { era: 'STONE_AGE', minLevel: 1, maxLevel: 5, costMultiplier: multStone },
      { era: 'BRONZE_AGE', minLevel: 6, maxLevel: 10, costMultiplier: multBronze },
      { era: 'IRON_AGE', minLevel: 11, maxLevel: 15, costMultiplier: multIron },
    ];
  }
  if (unlockEra === 'BRONZE_AGE') {
    return [
      { era: 'BRONZE_AGE', minLevel: 1, maxLevel: 5, costMultiplier: multBronze },
      { era: 'IRON_AGE', minLevel: 6, maxLevel: 10, costMultiplier: multIron },
    ];
  }
  return [{ era: 'IRON_AGE', minLevel: 1, maxLevel: 5, costMultiplier: multIron }];
}

export function buildEra4Lines(opts?: {
  provisionsBase?: number;
  provisionsMults?: [number, number, number];
  dwellingMults?: [number, number, number];
  wisdomMults?: [number, number, number];
  hearthMults?: [number, number, number];
  monumentMults?: [number, number, number];
  surveyBase?: number;
  surveyMults?: [number, number];
  workshopBase?: number;
  workshopMults?: [number, number];
  councilBase?: number;
  councilMults?: [number, number];
  aqueductBase?: number;
  aqueductMult?: number;
  guildhouseBase?: number;
  guildhouseMult?: number;
}): readonly Era4LineSpec[] {
  if (!opts || Object.keys(opts).length === 0) {
    return UNIFIED_BUILDING_LINES.map((def) => {
      const placeJob = getPlaceJobSpec(def.id);
      const lineEffects = def.lineEffects ?? [];
      const skinBands = def.skinBands ?? [];
      const primaryLane = (lineEffects[0]?.lane ?? 'COIN_BONUS') as EffectLane;
      return {
        lineId: def.id,
        nameVi: def.name,
        unlockEra: (def.unlockEra ?? def.era) as 'STONE_AGE' | 'BRONZE_AGE' | 'IRON_AGE',
        footprint: def.footprint,
        baseCost: def.baseCost,
        bandCosts: skinBands.map((band) => ({
          era: band.era as 'STONE_AGE' | 'BRONZE_AGE' | 'IRON_AGE',
          minLevel: band.minLevel,
          maxLevel: band.maxLevel,
          costMultiplier: band.costMultiplier,
        })),
        buildLimitByEra: {
          STONE_AGE: getBuildingPlacementLimit(def, 'STONE_AGE') ?? 0,
          BRONZE_AGE: getBuildingPlacementLimit(def, 'BRONZE_AGE') ?? 0,
          IRON_AGE: getBuildingPlacementLimit(def, 'IRON_AGE') ?? 0,
        },
        maxLevelByEra: {
          STONE_AGE: getEffectiveMaxLevel(def, 'STONE_AGE'),
          BRONZE_AGE: getEffectiveMaxLevel(def, 'BRONZE_AGE'),
          IRON_AGE: getEffectiveMaxLevel(def, 'IRON_AGE'),
        },
        placeCrew: placeJob.crew,
        placeSeconds: placeJob.durationSeconds,
        effectLane: primaryLane,
        effects: lineEffects.map((eff) => ({
          lane: eff.lane as EffectLane,
          isPrimary: eff.isPrimary,
          rateAtLevel: (lv: number) => getLineEffectRateAtLevel(eff, lv),
        })),
      };
    });
  }

  const pm = opts?.provisionsMults ?? [1.24, 1.24, 1.24];
  const dm = opts?.dwellingMults ?? [1.32, 1.32, 1.32];
  const wm = opts?.wisdomMults ?? [1.24, 1.24, 1.24];
  const hm = opts?.hearthMults ?? [1.04, 1.04, 1.04];
  const mm = opts?.monumentMults ?? [1.18, 1.18, 1.18];
  const sm = opts?.surveyMults ?? [1.12, 1.12];
  const wkm = opts?.workshopMults ?? [1.22, 1.22];
  const cm = opts?.councilMults ?? [1.24, 1.24];

  return [
    {
      lineId: 'line_provisions',
      nameVi: 'Kho Lương Sàn / Kho Ngũ Cốc Đồng / Xưởng Tiếp Tế Sắt',
      unlockEra: 'STONE_AGE',
      footprint: { width: 2, height: 2 },
      baseCost: opts?.provisionsBase ?? 8,
      bandCosts: makeFlatMultBands('STONE_AGE', pm[0], pm[1], pm[2]),
      buildLimitByEra: { STONE_AGE: 4, BRONZE_AGE: 4, IRON_AGE: 4 },
      maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
      placeCrew: 1,
      placeSeconds: 600,
      effectLane: 'COIN_BONUS',
      effects: [
        {
          lane: 'COIN_BONUS',
          isPrimary: true,
          rateAtLevel: (lv) => PROVISIONS_CURVE[lv - 1] ?? 0.085,
        },
      ],
    },
    {
      lineId: 'line_dwelling',
      nameVi: 'Hang Trú Ẩn / Nhà Dài Gạch / Đại Sảnh Sắt',
      unlockEra: 'STONE_AGE',
      footprint: { width: 3, height: 3 },
      baseCost: 12,
      bandCosts: makeFlatMultBands('STONE_AGE', dm[0], dm[1], dm[2]),
      buildLimitByEra: { STONE_AGE: 1, BRONZE_AGE: 1, IRON_AGE: 1 },
      maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
      placeCrew: 0,
      placeSeconds: 3600,
      effectLane: 'VILLAGER_CAPACITY',
      effects: [{ lane: 'VILLAGER_CAPACITY', isPrimary: true, rateAtLevel: () => 2 }],
    },
    {
      lineId: 'line_wisdom',
      nameVi: 'Lều Trưởng Lão / Phòng Hiền Giả / Kho Biên Niên Sử',
      unlockEra: 'STONE_AGE',
      footprint: { width: 2, height: 2 },
      baseCost: 22,
      bandCosts: makeFlatMultBands('STONE_AGE', wm[0], wm[1], wm[2]),
      buildLimitByEra: { STONE_AGE: 2, BRONZE_AGE: 2, IRON_AGE: 2 },
      maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
      placeCrew: 2,
      placeSeconds: 7200,
      effectLane: 'UPGRADE_COST_DISCOUNT',
      effects: [
        {
          lane: 'UPGRADE_COST_DISCOUNT',
          isPrimary: true,
          rateAtLevel: (lv) => (lv <= 5 ? 0.007 : lv <= 10 ? 0.008 : 0.009),
        },
        {
          lane: 'UPGRADE_TIME_REDUCTION',
          isPrimary: false,
          rateAtLevel: (lv) => (lv <= 5 ? 0.0025 : lv <= 10 ? 0.003 : 0.0035),
        },
      ],
    },
    {
      lineId: 'line_hearth',
      nameVi: 'Bếp Lửa Trại / Lò Rèn Đồng / Lò Luyện Kim Sắt',
      unlockEra: 'STONE_AGE',
      footprint: { width: 1, height: 1 },
      baseCost: 2,
      bandCosts: makeFlatMultBands('STONE_AGE', hm[0], hm[1], hm[2]),
      buildLimitByEra: { STONE_AGE: 3, BRONZE_AGE: 3, IRON_AGE: 3 },
      maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
      placeCrew: 0,
      placeSeconds: 0,
      effectLane: 'BUILD_COST_DISCOUNT',
      effects: [
        {
          lane: 'BUILD_COST_DISCOUNT',
          isPrimary: true,
          rateAtLevel: (lv) => (lv <= 5 ? 0.004 : lv <= 10 ? 0.0045 : 0.005),
        },
        {
          lane: 'BUILD_TIME_REDUCTION',
          isPrimary: false,
          rateAtLevel: (lv) => (lv <= 5 ? 0.0015 : lv <= 10 ? 0.0018 : 0.0021),
        },
      ],
    },
    {
      lineId: 'line_monument',
      nameVi: 'Đá Dựng / Bia Đồng / Trụ Mốc Sắt',
      unlockEra: 'STONE_AGE',
      footprint: { width: 1, height: 1 },
      baseCost: 10,
      bandCosts: makeFlatMultBands('STONE_AGE', mm[0], mm[1], mm[2]),
      buildLimitByEra: { STONE_AGE: 3, BRONZE_AGE: 3, IRON_AGE: 3 },
      maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
      placeCrew: 1,
      placeSeconds: 900,
      effectLane: 'BUILD_TIME_REDUCTION',
      effects: [
        {
          lane: 'BUILD_TIME_REDUCTION',
          isPrimary: true,
          rateAtLevel: (lv) => (lv <= 5 ? 0.0045 : lv <= 10 ? 0.005 : 0.0055),
        },
        {
          lane: 'EXPAND_TIME_REDUCTION',
          isPrimary: false,
          rateAtLevel: (lv) => (lv <= 5 ? 0.003 : lv <= 10 ? 0.0035 : 0.004),
        },
      ],
    },
    {
      lineId: 'line_survey',
      nameVi: 'Nhà Thư Lại Đồng / Sở Địa Bạ Sắt',
      unlockEra: 'BRONZE_AGE',
      footprint: { width: 2, height: 3 },
      baseCost: opts?.surveyBase ?? 25,
      bandCosts: makeFlatMultBands('BRONZE_AGE', 1.12, sm[0], sm[1]),
      buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 2, IRON_AGE: 2 },
      maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 5, IRON_AGE: 10 },
      placeCrew: 2,
      placeSeconds: 5400,
      effectLane: 'RECRUIT_COST_DISCOUNT',
      effects: [
        {
          lane: 'RECRUIT_COST_DISCOUNT',
          isPrimary: true,
          rateAtLevel: (lv) => (lv <= 5 ? 0.008 : 0.01),
        },
        {
          lane: 'LAND_COST_DISCOUNT',
          isPrimary: false,
          rateAtLevel: (lv) => (lv <= 5 ? 0.008 : 0.009),
        },
        {
          lane: 'EXPAND_TIME_REDUCTION',
          isPrimary: false,
          rateAtLevel: (lv) => (lv <= 5 ? 0.005 : 0.006),
        },
      ],
    },
    {
      lineId: 'line_workshop',
      nameVi: 'Xưởng Thủ Công Đồng / Công Xưởng Đúc Sắt',
      unlockEra: 'BRONZE_AGE',
      footprint: { width: 3, height: 2 },
      baseCost: opts?.workshopBase ?? 55,
      bandCosts: makeFlatMultBands('BRONZE_AGE', 1.22, wkm[0], wkm[1]),
      buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 2, IRON_AGE: 2 },
      maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 5, IRON_AGE: 10 },
      placeCrew: 3,
      placeSeconds: 9000,
      effectLane: 'UPGRADE_TIME_REDUCTION',
      effects: [
        {
          lane: 'UPGRADE_TIME_REDUCTION',
          isPrimary: true,
          rateAtLevel: (lv) => (lv <= 5 ? 0.01 : 0.012),
        },
        {
          lane: 'UPGRADE_COST_DISCOUNT',
          isPrimary: false,
          rateAtLevel: (lv) => (lv <= 5 ? 0.0025 : 0.003),
        },
        {
          lane: 'BUILD_TIME_REDUCTION',
          isPrimary: false,
          rateAtLevel: (lv) => (lv <= 5 ? 0.0025 : 0.003),
        },
      ],
    },
    {
      lineId: 'line_council',
      nameVi: 'Nhà Hội Đồng / Nghị Viện Sắt',
      unlockEra: 'BRONZE_AGE',
      footprint: { width: 4, height: 3 },
      baseCost: opts?.councilBase ?? 180,
      bandCosts: makeFlatMultBands('BRONZE_AGE', 1.24, cm[0], cm[1], true),
      buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 1, IRON_AGE: 1 },
      maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 1, IRON_AGE: 2 },
      placeCrew: 4,
      placeSeconds: 14400,
      effectLane: 'ACTIVE_JOB_SLOTS',
      effects: [{ lane: 'ACTIVE_JOB_SLOTS', isPrimary: true, rateAtLevel: () => 1 }],
    },
    {
      lineId: 'line_aqueduct',
      nameVi: 'Cầu Dẫn Nước',
      unlockEra: 'IRON_AGE',
      footprint: { width: 3, height: 2 },
      baseCost: opts?.aqueductBase ?? 160,
      bandCosts: makeFlatMultBands('IRON_AGE', 1.32, 1.32, opts?.aqueductMult ?? 1.32),
      buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 2 },
      maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 5 },
      placeCrew: 2,
      placeSeconds: 7200,
      effectLane: 'ALL_JOB_TIME_REDUCTION',
      effects: [
        { lane: 'ALL_JOB_TIME_REDUCTION', isPrimary: true, rateAtLevel: () => 0.015 },
        { lane: 'LAND_COST_DISCOUNT', isPrimary: false, rateAtLevel: () => 0.01 },
      ],
    },
    {
      lineId: 'line_guildhouse',
      nameVi: 'Thương Hội Sắt',
      unlockEra: 'IRON_AGE',
      footprint: { width: 3, height: 3 },
      baseCost: opts?.guildhouseBase ?? 130,
      bandCosts: makeFlatMultBands('IRON_AGE', 1.2, 1.2, opts?.guildhouseMult ?? 1.2),
      buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 1 },
      maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 5 },
      placeCrew: 4,
      placeSeconds: 14400,
      effectLane: 'IRON_HEAVY_UPGRADE_DISCOUNT',
      effects: [
        { lane: 'IRON_HEAVY_UPGRADE_DISCOUNT', isPrimary: true, rateAtLevel: () => 0.02 },
        { lane: 'RECRUIT_COST_DISCOUNT', isPrimary: false, rateAtLevel: () => 0.016 },
      ],
    },
  ];
}

const ERA_ORDER: Record<EraStage, number> = {
  STONE_AGE: 0,
  BRONZE_AGE: 1,
  IRON_AGE: 2,
  MEDIEVAL: 3,
};

const UPGRADE_BAND_RULES: Record<'STONE_AGE' | 'BRONZE_AGE' | 'IRON_AGE', { baseMin: number; stepMin: number }> = {
  STONE_AGE: { baseMin: 0, stepMin: 5 },
  BRONZE_AGE: { baseMin: 30, stepMin: 15 },
  IRON_AGE: { baseMin: 100, stepMin: 20 },
};

function getUpgradeCostForLevel(spec: Era4LineSpec, currentLevel: number): number {
  const realDef = getBuildingDefinition(spec.lineId);
  if (realDef && realDef.baseCost === spec.baseCost) {
    return calculateUpgradeCost(realDef, currentLevel);
  }
  let running = spec.baseCost;
  for (const band of spec.bandCosts) {
    if (currentLevel < band.maxLevel) {
      const lvInBand = currentLevel - band.minLevel + 1;
      return Math.round(running * Math.pow(band.costMultiplier, lvInBand));
    }
    running = running * Math.pow(band.costMultiplier, band.maxLevel - band.minLevel + 1);
  }
  const lastBand = spec.bandCosts[spec.bandCosts.length - 1];
  return Math.round(running * Math.pow(lastBand.costMultiplier, currentLevel - lastBand.maxLevel + 1));
}

function getUpgradeDurationForTarget(spec: Era4LineSpec, targetLevel: number): number {
  const realDef = getBuildingDefinition(spec.lineId);
  if (realDef) {
    return getUpgradeJobSpec(targetLevel - 1, realDef).durationSeconds;
  }
  const band =
    spec.bandCosts.find((b) => targetLevel >= b.minLevel && targetLevel <= b.maxLevel) ??
    spec.bandCosts[spec.bandCosts.length - 1];
  const levelInBand = Math.max(1, targetLevel - band.minLevel + 1);
  const rule = UPGRADE_BAND_RULES[band.era];
  const mins = rule.baseMin + rule.stepMin * (levelInBand - 1);
  return Math.max(60, mins * 60);
}

function getStartLevelForEra(spec: Era4LineSpec, era: EraStage): number {
  const realDef = getBuildingDefinition(spec.lineId);
  if (realDef && era !== 'MEDIEVAL') {
    return getPlacementStartLevel(realDef, era);
  }
  if (era === 'MEDIEVAL') {
    return spec.bandCosts[spec.bandCosts.length - 1].minLevel;
  }
  const exact = spec.bandCosts.find((b) => b.era === era);
  if (exact) return exact.minLevel;
  return spec.bandCosts[spec.bandCosts.length - 1].minLevel;
}

function getGrossPlaceCostAtStartLevel(spec: Era4LineSpec, startLevel: number): number {
  const realDef = getBuildingDefinition(spec.lineId);
  if (realDef && realDef.baseCost === spec.baseCost) {
    return calculateGrossPlacementCost(realDef, startLevel);
  }
  let total = spec.baseCost;
  for (let lv = 1; lv < startLevel; lv += 1) {
    total += getUpgradeCostForLevel(spec, lv);
  }
  return total;
}

function getBasePlaceDurationAtStartLevel(spec: Era4LineSpec, startLevel: number): number {
  const realDef = getBuildingDefinition(spec.lineId);
  if (realDef) {
    const eraForLv =
      startLevel >= 11 || realDef.unlockEra === 'IRON_AGE'
        ? 'IRON_AGE'
        : startLevel >= 6 || realDef.unlockEra === 'BRONZE_AGE'
        ? 'BRONZE_AGE'
        : 'STONE_AGE';
    if (getPlacementStartLevel(realDef, eraForLv) === startLevel) {
      return getEraMatchedPlaceJobSpec(realDef, eraForLv).durationSeconds;
    }
  }
  if (startLevel <= 1) return spec.placeSeconds;
  let totalSec = spec.placeSeconds;
  for (let lv = 2; lv <= startLevel; lv += 1) {
    totalSec += getUpgradeDurationForTarget(spec, lv);
  }
  return Math.max(60, Math.round((totalSec * 0.75) / 60) * 60);
}

const LANE_CAPS = {
  COIN_BONUS: {
    STONE_AGE: STONE_AGE_COIN_BONUS_CAP,
    BRONZE_AGE: BRONZE_AGE_COIN_BONUS_CAP,
    IRON_AGE: IRON_AGE_COIN_BONUS_CAP,
    MEDIEVAL: 4.5,
  },
  UPGRADE_COST_DISCOUNT: {
    building: BUILDING_UPGRADE_COST_DISCOUNT_CAP,
    villager: 0.3,
    combined: COMBINED_UPGRADE_COST_DISCOUNT_CAP,
  },
  BUILD_COST_DISCOUNT: {
    building: BUILDING_BUILD_COST_DISCOUNT_CAP,
    villager: 0.2,
    combined: COMBINED_BUILD_COST_DISCOUNT_CAP,
  },
  LAND_COST_DISCOUNT: {
    building: BUILDING_LAND_COST_DISCOUNT_CAP,
    villager: 0.4,
    combined: COMBINED_LAND_COST_DISCOUNT_CAP,
  },
  RECRUIT_COST_DISCOUNT: {
    building: BUILDING_RECRUIT_COST_DISCOUNT_CAP,
    villager: 0.2,
    combined: COMBINED_RECRUIT_COST_DISCOUNT_CAP,
  },
  BUILD_TIME_REDUCTION: {
    building: BUILDING_BUILD_TIME_REDUCTION_CAP,
    villager: 0.2,
    combined: COMBINED_JOB_TIME_REDUCTION_CAP,
  },
  UPGRADE_TIME_REDUCTION: {
    building: BUILDING_UPGRADE_TIME_REDUCTION_CAP,
    villager: 0.2,
    combined: COMBINED_JOB_TIME_REDUCTION_CAP,
  },
  EXPAND_TIME_REDUCTION: {
    building: BUILDING_EXPAND_TIME_REDUCTION_CAP,
    villager: 0.2,
    combined: COMBINED_JOB_TIME_REDUCTION_CAP,
  },
  ALL_TIME_COMBINED_IRON_CAP: COMBINED_IRON_ALL_JOB_TIME_REDUCTION_CAP,
  UPGRADE_COST_COMBINED_IRON_CAP: COMBINED_IRON_HEAVY_UPGRADE_COST_DISCOUNT_CAP,
  ACTIVE_JOB_SLOTS_MAX: MAX_ACTIVE_CONSTRUCTION_JOBS_WITH_COUNCIL,
};

interface ActiveSimVillager {
  readonly id: string;
  readonly era: 'STONE_AGE' | 'BRONZE_AGE' | 'IRON_AGE';
  readonly role:
    | 'elder'
    | 'crafter'
    | 'woodworker'
    | 'smith'
    | 'merchant'
    | 'mason'
    | 'metallurgist'
    | 'broker'
    | 'architect';
  readonly isFounder: boolean;
  readonly recruitedAtMin: number;
  graceStartedAtMin: number | null;
  retiresAtMin: number | null;
}

interface PlacedSimBuilding {
  lineId: string;
  level: number;
  remainingSeconds: number;
  upgradingTo: number | null;
}

interface SimJob {
  kind: 'place' | 'upgrade' | 'expand';
  crew: number;
  remainingSeconds: number;
  buildingIdx?: number;
  targetLevel?: number;
}

export interface DailyTelemetry {
  day: number;
  era: EraStage;
  coins: number;
  coinBonus: number;
  rawCoinBonus: number;
  activeStone: number;
  activeBronze: number;
  activeIron: number;
  retiredToday: number;
  upgradeCostDisc: number;
  landCostDisc: number;
}

export interface Era4SimResult {
  dayEnteredBronze: number | null;
  fracDayEnteredBronze: number | null;
  dayEnteredIron: number | null;
  fracDayEnteredIron: number | null;
  dayEnteredEra4: number | null;
  fracDayEnteredEra4: number | null;
  bronzeDurationDays: number | null;
  ironDurationDays: number | null;
  focusAtBronze: number | null;
  focusAtIron: number | null;
  focusAtEra4: number | null;
  finalCoins: number;
  totalCoinsEarned: number;
  totalFocusMinutes: number;
  peakCoinBonus: number;
  maxDipAfterStoneRetire: number;
  maxDipAfterBronzeRetire: number;
  spentBuildings: number;
  spentVillagers: number;
  spentLand: number;
  spentEraFees: number;
  telemetry: readonly DailyTelemetry[];
}

export function runEra4Simulation(params: {
  dailySessions: readonly number[];
  skipDayModulo?: number;
  mode?: SessionMode;
  preset: Era4PacingPreset;
  lines: readonly Era4LineSpec[];
  strategy: StrategyId;
  graceMode?: GraceMode;
  maxDays?: number;
  questOnlyDailyMinutes?: number;
}): Era4SimResult {
  const rewardEngine = new RewardEngine();
  const mode: SessionMode = params.mode ?? 'COUNTDOWN';
  const maxDays = params.maxDays ?? 160;
  const graceMode: GraceMode = params.graceMode ?? 'STAGGERED_240_420';
  const vScale = params.preset.villagerCostScale;

  const simState: {
    era: EraStage;
    coins: number;
    totalCoinsEarned: number;
    totalXP: number;
    totalFocusMinutes: number;
    chunks: number;
    unlockedCells: number;
    usedCells: number;
  } = {
    era: 'STONE_AGE',
    coins: 0,
    totalCoinsEarned: 0,
    totalXP: 0,
    totalFocusMinutes: 0,
    chunks: INITIAL_CHUNK_COUNT,
    unlockedCells: INITIAL_CHUNK_COUNT * 16,
    usedCells: 0,
  };

  const buildings: PlacedSimBuilding[] = [];
  const jobs: SimJob[] = [];
  let activeVillagers: ActiveSimVillager[] = [
    {
      id: 'founder',
      era: 'STONE_AGE',
      role: params.strategy === 'DISCOUNT_ONLY_EXPLOIT' ? 'elder' : 'crafter',
      isFounder: true,
      recruitedAtMin: 0,
      graceStartedAtMin: null,
      retiresAtMin: null,
    },
  ];
  const recruitedCountByEra: Record<'STONE_AGE' | 'BRONZE_AGE' | 'IRON_AGE', number> = {
    STONE_AGE: 0,
    BRONZE_AGE: 0,
    IRON_AGE: 0,
  };

  const startMs = Date.UTC(2026, 0, 1, 9, 0, 0);
  let questState: QuestState = createInitialQuestState(startMs);

  let dayEnteredBronze: number | null = null;
  let fracDayEnteredBronze: number | null = null;
  let dayEnteredIron: number | null = null;
  let fracDayEnteredIron: number | null = null;
  let dayEnteredEra4: number | null = null;
  let fracDayEnteredEra4: number | null = null;
  let focusAtBronze: number | null = null;
  let focusAtIron: number | null = null;
  let focusAtEra4: number | null = null;

  let peakCoinBonus = 0;
  let bronzeRunningPeak = 0;
  let bronzeMaxDrawdown = 0;
  let bronzePostRetirePeak = 0;
  let ironRunningPeak = 0;
  let ironMaxDrawdown = 0;
  let ironPostRetirePeak = 0;
  let stoneFirstRetireSeen = false;
  let bronzeFirstRetireSeen = false;

  let spentBuildings = 0;
  let spentVillagers = 0;
  let spentLand = 0;
  let spentEraFees = 0;
  const telemetry: DailyTelemetry[] = [];

  const getActiveLimitEra = (): 'STONE_AGE' | 'BRONZE_AGE' | 'IRON_AGE' =>
    simState.era === 'MEDIEVAL' ? 'IRON_AGE' : simState.era;

  const getLineCap = (spec: Era4LineSpec) => spec.buildLimitByEra[getActiveLimitEra()];
  const getLineMaxLv = (spec: Era4LineSpec) => spec.maxLevelByEra[getActiveLimitEra()];
  const getPlacedCount = (lineId: string) => buildings.filter((b) => b.lineId === lineId).length;
  const getTotalCrew = () => activeVillagers.length;

  const getCurrentEraDwellingCapacity = (): number => {
    const dw = buildings.find((b) => b.lineId === 'line_dwelling' && b.remainingSeconds === 0);
    if (!dw) return 0;
    if (simState.era === 'STONE_AGE') return Math.min(dw.level, 5) * 2;
    if (simState.era === 'BRONZE_AGE') return Math.max(0, Math.min(dw.level - 5, 5)) * 2;
    return Math.max(0, Math.min(dw.level - 10, 5)) * 2;
  };

  const getCurrentEraVillagersCount = (): number => {
    const cur = getActiveLimitEra();
    return activeVillagers.filter((v) => v.era === cur && !v.isFounder).length;
  };

  const getLanes = () => {
    let bCoin = 0;
    let bUpCost = 0;
    let bIronHeavyUp = 0;
    let bBuildCost = 0;
    let bLandCost = 0;
    let bRecruitCost = 0;
    let bBuildTime = 0;
    let bUpTime = 0;
    let bExpTime = 0;
    let bAllTime = 0;
    let bSlots = 0;

    for (const b of buildings) {
      if (b.remainingSeconds > 0) continue;
      const spec = params.lines.find((l) => l.lineId === b.lineId)!;
      for (const eff of spec.effects) {
        if (eff.lane === 'VILLAGER_CAPACITY') continue;
        let sum = 0;
        for (let lv = 1; lv <= b.level; lv += 1) sum += eff.rateAtLevel(lv);
        switch (eff.lane) {
          case 'COIN_BONUS':
            bCoin += sum;
            break;
          case 'UPGRADE_COST_DISCOUNT':
            bUpCost += sum;
            break;
          case 'IRON_HEAVY_UPGRADE_DISCOUNT':
            bIronHeavyUp += sum;
            break;
          case 'BUILD_COST_DISCOUNT':
            bBuildCost += sum;
            break;
          case 'LAND_COST_DISCOUNT':
            bLandCost += sum;
            break;
          case 'RECRUIT_COST_DISCOUNT':
            bRecruitCost += sum;
            break;
          case 'BUILD_TIME_REDUCTION':
            bBuildTime += sum;
            break;
          case 'UPGRADE_TIME_REDUCTION':
            bUpTime += sum;
            break;
          case 'EXPAND_TIME_REDUCTION':
            bExpTime += sum;
            break;
          case 'ALL_JOB_TIME_REDUCTION':
            bAllTime += sum;
            break;
          case 'ACTIVE_JOB_SLOTS':
            bSlots += sum;
            break;
        }
      }
    }

    const vCrafter = activeVillagers.filter((v) => v.role === 'crafter').length;
    const vElder = activeVillagers.filter((v) => v.role === 'elder').length;
    const vWood = activeVillagers.filter((v) => v.role === 'woodworker').length;
    const hasCompleteTribe = vElder >= 1 && vWood >= 1 && vCrafter >= 1;

    const vMerchant = activeVillagers.filter((v) => v.role === 'merchant').length;
    const vSmith = activeVillagers.filter((v) => v.role === 'smith').length;
    const vMason = activeVillagers.filter((v) => v.role === 'mason').length;
    const hasBronzeGuild = vMerchant >= 1 && vSmith >= 1 && vMason >= 1;

    const vBroker = activeVillagers.filter((v) => v.role === 'broker').length;
    const vMetal = activeVillagers.filter((v) => v.role === 'metallurgist').length;
    const vArch = activeVillagers.filter((v) => v.role === 'architect').length;
    const hasIronGuild = vBroker >= 1 && vMetal >= 1 && vArch >= 1;

    const vCoin =
      Math.min(0.4, vCrafter * 0.05) +
      (hasCompleteTribe ? 0.1 : 0) +
      Math.min(0.2, vMerchant * 0.05) +
      (hasBronzeGuild ? 0.1 : 0) +
      Math.min(0.2, vBroker * 0.05) +
      (hasIronGuild ? 0.1 : 0);

    const rawCoinBonus = bCoin + vCoin;
    const coinBonus = Math.min(LANE_CAPS.COIN_BONUS[simState.era], rawCoinBonus);

    const baseUpDisc = Math.min(
      LANE_CAPS.UPGRADE_COST_DISCOUNT.combined,
      Math.min(LANE_CAPS.UPGRADE_COST_DISCOUNT.building, bUpCost) +
        Math.min(LANE_CAPS.UPGRADE_COST_DISCOUNT.villager, vElder * 0.06)
    );
    const upgradeCostDisc = Math.min(
      LANE_CAPS.UPGRADE_COST_COMBINED_IRON_CAP,
      baseUpDisc + Math.min(0.1, bIronHeavyUp)
    );
    const buildCostDisc = Math.min(
      LANE_CAPS.BUILD_COST_DISCOUNT.combined,
      Math.min(LANE_CAPS.BUILD_COST_DISCOUNT.building, bBuildCost) +
        Math.min(LANE_CAPS.BUILD_COST_DISCOUNT.villager, vSmith * 0.05)
    );
    const landCostDisc = Math.min(
      LANE_CAPS.LAND_COST_DISCOUNT.combined,
      Math.min(LANE_CAPS.LAND_COST_DISCOUNT.building, bLandCost) +
        Math.min(LANE_CAPS.LAND_COST_DISCOUNT.villager, vWood * 0.05)
    );
    const recruitCostDisc = Math.min(
      LANE_CAPS.RECRUIT_COST_DISCOUNT.combined,
      Math.min(LANE_CAPS.RECRUIT_COST_DISCOUNT.building, bRecruitCost) +
        Math.min(LANE_CAPS.RECRUIT_COST_DISCOUNT.villager, vMetal * 0.05)
    );

    const timeCap =
      ERA_ORDER[simState.era] >= ERA_ORDER.IRON_AGE && bAllTime > 0
        ? LANE_CAPS.ALL_TIME_COMBINED_IRON_CAP
        : 0.4;
    const buildTimeRed = Math.min(
      timeCap,
      Math.min(LANE_CAPS.BUILD_TIME_REDUCTION.building, bBuildTime) +
        Math.min(LANE_CAPS.BUILD_TIME_REDUCTION.villager, vMason * 0.05) +
        bAllTime
    );
    const upTimeRed = Math.min(
      timeCap,
      Math.min(LANE_CAPS.UPGRADE_TIME_REDUCTION.building, bUpTime) +
        Math.min(LANE_CAPS.UPGRADE_TIME_REDUCTION.villager, vMason * 0.05) +
        bAllTime
    );
    const expTimeRed = Math.min(
      timeCap,
      Math.min(LANE_CAPS.EXPAND_TIME_REDUCTION.building, bExpTime) +
        Math.min(LANE_CAPS.EXPAND_TIME_REDUCTION.villager, vArch * 0.05) +
        bAllTime
    );
    const maxActiveJobs = Math.min(LANE_CAPS.ACTIVE_JOB_SLOTS_MAX, 4 + bSlots);

    peakCoinBonus = Math.max(peakCoinBonus, coinBonus);

    return {
      coinBonus,
      rawCoinBonus,
      upgradeCostDisc,
      buildCostDisc,
      landCostDisc,
      recruitCostDisc,
      buildTimeRed,
      upTimeRed,
      expTimeRed,
      maxActiveJobs,
    };
  };

  const applyGraceToOldVillagers = (newEra: EraStage) => {
    const nowM = simState.totalFocusMinutes;
    const oldVillagers = activeVillagers
      .filter((v) => v.era !== newEra)
      .sort((a, b) => {
        if (a.isFounder !== b.isFounder) return a.isFounder ? 1 : -1;
        return a.recruitedAtMin - b.recruitedAtMin;
      });
    oldVillagers.forEach((v, idx) => {
      let grace = 360;
      if (graceMode === 'FIXED_240') grace = 240;
      else if (graceMode === 'FIXED_480') grace = 480;
      else if (graceMode === 'STAGGERED_240_420') grace = 240 + Math.min(10, idx) * 20;

      const targetRetire = nowM + grace;
      if (v.graceStartedAtMin === null) {
        v.graceStartedAtMin = nowM;
        v.retiresAtMin = targetRetire;
      } else {
        v.retiresAtMin = Math.min(v.retiresAtMin ?? targetRetire, nowM + Math.min(180, grace));
      }
    });
  };

  const settleRetirements = (): number => {
    const before = activeVillagers.length;
    activeVillagers = activeVillagers.filter(
      (v) => v.retiresAtMin === null || simState.totalFocusMinutes < v.retiresAtMin
    );
    return before - activeVillagers.length;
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
        } else if (
          job.kind === 'upgrade' &&
          job.buildingIdx !== undefined &&
          job.targetLevel !== undefined
        ) {
          buildings[job.buildingIdx].level = job.targetLevel;
          buildings[job.buildingIdx].upgradingTo = null;
        } else if (job.kind === 'expand') {
          simState.chunks += 1;
          simState.unlockedCells = simState.chunks * 16;
        }
      }
    }
  };

  const canAffordExpandAndQueue = (): boolean => {
    if (jobs.some((j) => j.kind === 'expand')) return false;
    const playerLv = calculatePlayerLevel(simState.totalXP);
    const k = simState.chunks - INITIAL_CHUNK_COUNT + 1;
    if (playerLv < getExpansionRequiredLevel(k)) return false;
    const lanes = getLanes();
    const cost = applyCostDiscount(getExpansionCost(k), lanes.landCostDisc);
    if (simState.coins < cost || getTotalCrew() < 2) return false;
    simState.coins -= cost;
    spentLand += cost;
    const dur = Math.max(60, Math.round(3600 * (1 - lanes.expTimeRed)));
    jobs.push({ kind: 'expand', crew: 2, remainingSeconds: dur });
    return true;
  };

  const tryAdvanceEra = (day: number, fracDay: number): boolean => {
    if (
      simState.era === 'STONE_AGE' &&
      simState.totalFocusMinutes >= params.preset.stoneToBronze.minTotalFocusMinutes &&
      simState.coins >= params.preset.stoneToBronze.feeCoins
    ) {
      simState.coins -= params.preset.stoneToBronze.feeCoins;
      spentEraFees += params.preset.stoneToBronze.feeCoins;
      simState.era = 'BRONZE_AGE';
      applyGraceToOldVillagers('BRONZE_AGE');
      if (dayEnteredBronze === null) {
        dayEnteredBronze = day;
        fracDayEnteredBronze = fracDay;
        focusAtBronze = simState.totalFocusMinutes;
      }
      return true;
    }
    if (
      simState.era === 'BRONZE_AGE' &&
      simState.totalFocusMinutes >= params.preset.bronzeToIron.minTotalFocusMinutes &&
      simState.coins >= params.preset.bronzeToIron.feeCoins
    ) {
      simState.coins -= params.preset.bronzeToIron.feeCoins;
      spentEraFees += params.preset.bronzeToIron.feeCoins;
      simState.era = 'IRON_AGE';
      applyGraceToOldVillagers('IRON_AGE');
      if (dayEnteredIron === null) {
        dayEnteredIron = day;
        fracDayEnteredIron = fracDay;
        focusAtIron = simState.totalFocusMinutes;
      }
      return true;
    }
    if (
      simState.era === 'IRON_AGE' &&
      simState.totalFocusMinutes >= params.preset.ironToEra4.minTotalFocusMinutes &&
      simState.coins >= params.preset.ironToEra4.feeCoins
    ) {
      simState.coins -= params.preset.ironToEra4.feeCoins;
      spentEraFees += params.preset.ironToEra4.feeCoins;
      simState.era = 'MEDIEVAL';
      applyGraceToOldVillagers('MEDIEVAL');
      if (dayEnteredEra4 === null) {
        dayEnteredEra4 = day;
        fracDayEnteredEra4 = fracDay;
        focusAtEra4 = simState.totalFocusMinutes;
      }
      return true;
    }
    return false;
  };

  const tryPurchaseStep = (): boolean => {
    if (params.strategy === 'NO_INVEST' || simState.era === 'MEDIEVAL') return false;

    const lanes = getLanes();
    const playerLv = calculatePlayerLevel(simState.totalXP);
    const dailyMins = params.dailySessions.reduce((a, b) => a + b, 0);
    const dailyBaseFocusC = params.dailySessions.reduce((sum, mins) => {
      const rw = rewardEngine.calculateReward({
        mode,
        status: 'COMPLETED',
        targetMinutes: mins,
        actualFocusMinutes: mins,
        coinBonuses: [],
      });
      return sum + rw.coinsEarned;
    }, 0);
    const estDailyIncome = dailyBaseFocusC * (1 + lanes.coinBonus) + 61.4;

    const activeFee =
      simState.era === 'STONE_AGE'
        ? params.preset.stoneToBronze.feeCoins
        : simState.era === 'BRONZE_AGE'
        ? params.preset.bronzeToIron.feeCoins
        : params.preset.ironToEra4.feeCoins;
    const minGate =
      simState.era === 'STONE_AGE'
        ? params.preset.stoneToBronze.minTotalFocusMinutes
        : simState.era === 'BRONZE_AGE'
        ? params.preset.bronzeToIron.minTotalFocusMinutes
        : params.preset.ironToEra4.minTotalFocusMinutes;

    const daysNeedForFeeCoins = Math.max(0, (activeFee - simState.coins) / estDailyIncome);
    const daysNeedForGate = Math.max(0, (minGate - simState.totalFocusMinutes) / Math.max(1, dailyMins));
    const daysNeedForEra = Math.max(daysNeedForFeeCoins, daysNeedForGate);
    const eraCoinCap = LANE_CAPS.COIN_BONUS[simState.era];
    const atCoinCap = lanes.coinBonus >= eraCoinCap - 0.005;

    const candidates: { score: number; cost: number; paybackDays: number; isEcon: boolean; exec: () => void }[] = [];

    // 1. Dwelling
    const dwSpec = params.lines.find((l) => l.lineId === 'line_dwelling')!;
    const dw = buildings.find((b) => b.lineId === 'line_dwelling');
    if (!dw) {
      const startLv = getStartLevelForEra(dwSpec, simState.era);
      const c = applyCostDiscount(getGrossPlaceCostAtStartLevel(dwSpec, startLv), lanes.buildCostDisc);
      if (simState.usedCells + 9 <= simState.unlockedCells && c <= simState.coins) {
        candidates.push({
          score: 4.5,
          cost: c,
          paybackDays: 2.0,
          isEcon: true,
          exec: () => {
            simState.coins -= c;
            spentBuildings += c;
            simState.usedCells += 9;
            const idx = buildings.length;
            const dur = Math.max(
              60,
              Math.round(getBasePlaceDurationAtStartLevel(dwSpec, startLv) * (1 - lanes.buildTimeRed))
            );
            buildings.push({ lineId: dwSpec.lineId, level: startLv, remainingSeconds: dur, upgradingTo: null });
            jobs.push({ kind: 'place', crew: 0, remainingSeconds: dur, buildingIdx: idx });
          },
        });
      }
    } else if (dw.remainingSeconds === 0 && !dw.upgradingTo && dw.level < getLineMaxLv(dwSpec)) {
      const cap = getCurrentEraDwellingCapacity();
      const curEraCount = getCurrentEraVillagersCount();
      const needsBridge =
        (simState.era === 'BRONZE_AGE' && dw.level < 6) ||
        (simState.era === 'IRON_AGE' && dw.level < 11);
      if (needsBridge || curEraCount >= cap) {
        const c = applyCostDiscount(getUpgradeCostForLevel(dwSpec, dw.level), lanes.upgradeCostDisc);
        if (c <= simState.coins && playerLv >= dw.level + 1) {
          const dwIdx = buildings.indexOf(dw);
          candidates.push({
            score: needsBridge ? 2.6 : 0.95,
            cost: c,
            paybackDays: needsBridge ? 1.5 : 3.2,
            isEcon: true,
            exec: () => {
              simState.coins -= c;
              spentBuildings += c;
              const nextLv = dw.level + 1;
              dw.upgradingTo = nextLv;
              const dur = Math.max(
                60,
                Math.round(getUpgradeDurationForTarget(dwSpec, nextLv) * (1 - lanes.upTimeRed))
              );
              // Anti-softlock: line_dwelling upgrades never require external crew (settlement leader builds shelter)
              jobs.push({
                kind: 'upgrade',
                crew: 0,
                remainingSeconds: dur,
                buildingIdx: dwIdx,
                targetLevel: nextLv,
              });
            },
          });
        }
      }
    }

    // 2. Villagers
    const eraKey = getActiveLimitEra();
    const curEraCap = getCurrentEraDwellingCapacity();
    const curEraCount = getCurrentEraVillagersCount();
    const curEraRecruited = recruitedCountByEra[eraKey];
    if (curEraCount < curEraCap && curEraRecruited < 10) {
      if (eraKey === 'STONE_AGE') {
        const gross =
          vScale.stoneBase === VILLAGER_BASE_RECRUIT_COST && vScale.stoneRatio === VILLAGER_RECRUIT_COST_RATIO
            ? getVillagerRecruitCost(curEraRecruited)
            : Math.round(vScale.stoneBase * Math.pow(vScale.stoneRatio, curEraRecruited + 1));
        const rc = applyCostDiscount(gross, lanes.recruitCostDisc);
        if (rc <= simState.coins) {
          const cCnt = activeVillagers.filter((v) => v.role === 'crafter').length;
          const eCnt = activeVillagers.filter((v) => v.role === 'elder').length;
          const role =
            params.strategy === 'DISCOUNT_ONLY_EXPLOIT'
              ? eCnt < 5
                ? 'elder'
                : 'woodworker'
              : params.strategy === 'CASUAL_SUBOPTIMAL'
              ? eCnt < 3
                ? 'elder'
                : cCnt < 4
                ? 'crafter'
                : 'woodworker'
              : cCnt < 5
              ? 'crafter'
              : eCnt < 2
              ? 'elder'
              : 'woodworker';
          const effGain = role === 'crafter' && !atCoinCap ? 0.05 : 0.02;
          const pb = rc / Math.max(0.1, effGain * dailyBaseFocusC);
          candidates.push({
            score: 1 / pb,
            cost: rc,
            paybackDays: pb,
            isEcon: role === 'crafter',
            exec: () => {
              simState.coins -= rc;
              spentVillagers += rc;
              recruitedCountByEra.STONE_AGE += 1;
              activeVillagers.push({
                id: `s_${recruitedCountByEra.STONE_AGE}`,
                era: 'STONE_AGE',
                role,
                isFounder: false,
                recruitedAtMin: simState.totalFocusMinutes,
                graceStartedAtMin: null,
                retiresAtMin: null,
              });
            },
          });
        }
      } else if (eraKey === 'BRONZE_AGE') {
        const gross =
          vScale.bronzeBase === BRONZE_VILLAGER_BASE_RECRUIT_COST &&
          vScale.bronzeRatio === BRONZE_VILLAGER_RECRUIT_COST_RATIO
            ? getBronzeVillagerRecruitCost(curEraRecruited)
            : Math.round(vScale.bronzeBase * Math.pow(vScale.bronzeRatio, curEraRecruited));
        const rc = applyCostDiscount(gross, lanes.recruitCostDisc);
        if (rc <= simState.coins) {
          const mCnt = activeVillagers.filter((v) => v.role === 'merchant').length;
          const sCnt = activeVillagers.filter((v) => v.role === 'smith').length;
          const role =
            params.strategy === 'DISCOUNT_ONLY_EXPLOIT'
              ? sCnt < 4
                ? 'smith'
                : 'mason'
              : params.strategy === 'CASUAL_SUBOPTIMAL'
              ? sCnt < 2
                ? 'smith'
                : mCnt < 3
                ? 'merchant'
                : 'mason'
              : mCnt < 4
              ? 'merchant'
              : sCnt < 2
              ? 'smith'
              : 'mason';
          const synergyBonus =
            mCnt >= 1 && sCnt >= 1 && activeVillagers.filter((v) => v.role === 'mason').length === 0 && role === 'mason'
              ? 0.1
              : 0;
          const effGain = (role === 'merchant' ? 0.05 : synergyBonus) || 0.015;
          const pb = rc / Math.max(0.1, (atCoinCap ? 0.015 : effGain) * dailyBaseFocusC);
          candidates.push({
            score: 1 / pb,
            cost: rc,
            paybackDays: pb,
            isEcon: role === 'merchant' || synergyBonus > 0,
            exec: () => {
              simState.coins -= rc;
              spentVillagers += rc;
              recruitedCountByEra.BRONZE_AGE += 1;
              activeVillagers.push({
                id: `b_${recruitedCountByEra.BRONZE_AGE}`,
                era: 'BRONZE_AGE',
                role,
                isFounder: false,
                recruitedAtMin: simState.totalFocusMinutes,
                graceStartedAtMin: null,
                retiresAtMin: null,
              });
            },
          });
        }
      } else if (eraKey === 'IRON_AGE') {
        const gross =
          vScale.ironBase === IRON_VILLAGER_BASE_RECRUIT_COST &&
          vScale.ironRatio === IRON_VILLAGER_RECRUIT_COST_RATIO
            ? getIronVillagerRecruitCost(curEraRecruited)
            : Math.round(vScale.ironBase * Math.pow(vScale.ironRatio, curEraRecruited));
        const rc = applyCostDiscount(gross, lanes.recruitCostDisc);
        if (rc <= simState.coins) {
          const bCnt = activeVillagers.filter((v) => v.role === 'broker').length;
          const metCnt = activeVillagers.filter((v) => v.role === 'metallurgist').length;
          const role =
            params.strategy === 'DISCOUNT_ONLY_EXPLOIT'
              ? metCnt < 4
                ? 'metallurgist'
                : 'architect'
              : params.strategy === 'CASUAL_SUBOPTIMAL'
              ? metCnt < 3
                ? 'metallurgist'
                : bCnt < 4
                ? 'broker'
                : 'architect'
              : bCnt < 4
              ? 'broker'
              : metCnt < 2
              ? 'metallurgist'
              : 'architect';
          const synergyBonus =
            bCnt >= 1 && metCnt >= 1 && activeVillagers.filter((v) => v.role === 'architect').length === 0 && role === 'architect'
              ? 0.1
              : 0;
          const effGain = (role === 'broker' ? 0.05 : synergyBonus) || 0.015;
          const pb = rc / Math.max(0.1, (atCoinCap ? 0.015 : effGain) * dailyBaseFocusC);
          candidates.push({
            score: 1 / pb,
            cost: rc,
            paybackDays: pb,
            isEcon: role === 'broker' || synergyBonus > 0,
            exec: () => {
              simState.coins -= rc;
              spentVillagers += rc;
              recruitedCountByEra.IRON_AGE += 1;
              activeVillagers.push({
                id: `i_${recruitedCountByEra.IRON_AGE}`,
                era: 'IRON_AGE',
                role,
                isFounder: false,
                recruitedAtMin: simState.totalFocusMinutes,
                graceStartedAtMin: null,
                retiresAtMin: null,
              });
            },
          });
        }
      }
    }

    // 3. Buildings
    for (const spec of params.lines) {
      if (spec.lineId === 'line_dwelling') continue;
      if (params.strategy === 'DISCOUNT_ONLY_EXPLOIT' && spec.effectLane === 'COIN_BONUS') continue;

      const limit = getLineCap(spec);
      const maxLv = getLineMaxLv(spec);
      const area = spec.footprint.width * spec.footprint.height;
      const placed = getPlacedCount(spec.lineId);

      if (limit > 0 && placed < limit && getTotalCrew() >= spec.placeCrew) {
        if (simState.usedCells + area > simState.unlockedCells) {
          canAffordExpandAndQueue();
        }
        if (simState.usedCells + area <= simState.unlockedCells) {
          const startLevel = getStartLevelForEra(spec, simState.era);
          const grossBase = getGrossPlaceCostAtStartLevel(spec, startLevel);
          const c = applyCostDiscount(grossBase, lanes.buildCostDisc);
          let gainRate = 0;
          for (let lv = 1; lv <= startLevel; lv += 1) {
            gainRate += spec.effects[0].rateAtLevel(lv);
          }
          const placeSec = getBasePlaceDurationAtStartLevel(spec, startLevel);
          const buildDaysDelay = placeSec / Math.max(1, dailyMins * 60);
          const effGain = atCoinCap ? 0.005 : Math.min(gainRate, Math.max(0.01, eraCoinCap - lanes.coinBonus));
          const pb =
            spec.effectLane === 'COIN_BONUS'
              ? c / Math.max(0.1, effGain * dailyBaseFocusC) + buildDaysDelay
              : spec.effectLane === 'UPGRADE_COST_DISCOUNT' || spec.effectLane === 'RECRUIT_COST_DISCOUNT'
              ? Math.max(3, c / 14)
              : simState.era === 'IRON_AGE'
              ? 8
              : 14;

          if (c <= simState.coins) {
            const stratBias =
              params.strategy === 'CASUAL_SUBOPTIMAL'
                ? 1.0
                : spec.effectLane === 'COIN_BONUS' && !atCoinCap
                ? 1.6
                : spec.effectLane === 'UPGRADE_COST_DISCOUNT'
                ? 1.2
                : 0.65;
            candidates.push({
              score: (1 / Math.max(0.2, pb)) * stratBias,
              cost: c,
              paybackDays: pb,
              isEcon: spec.effectLane === 'COIN_BONUS',
              exec: () => {
                simState.coins -= c;
                spentBuildings += c;
                simState.usedCells += area;
                const dur =
                  placeSec === 0 ? 0 : Math.max(60, Math.round(placeSec * (1 - lanes.buildTimeRed)));
                const idx = buildings.length;
                buildings.push({ lineId: spec.lineId, level: startLevel, remainingSeconds: dur, upgradingTo: null });
                if (dur > 0) {
                  jobs.push({
                    kind: 'place',
                    crew: Math.max(spec.placeCrew, startLevel >= 11 ? 3 : startLevel >= 6 ? 2 : 0),
                    remainingSeconds: dur,
                    buildingIdx: idx,
                  });
                }
              },
            });
          }
        }
      }

      for (let i = 0; i < buildings.length; i += 1) {
        const b = buildings[i];
        if (b.lineId !== spec.lineId) continue;
        if (b.remainingSeconds > 0 || b.upgradingTo !== null) continue;
        if (b.level >= maxLv) continue;
        if (
          params.strategy !== 'DISCOUNT_ONLY_EXPLOIT' &&
          params.strategy !== 'CASUAL_SUBOPTIMAL' &&
          simState.era !== 'IRON_AGE' &&
          spec.effectLane !== 'COIN_BONUS' &&
          spec.effectLane !== 'UPGRADE_COST_DISCOUNT' &&
          b.level >= 2
        ) {
          continue;
        }
        const nextLv = b.level + 1;
        const c = applyCostDiscount(getUpgradeCostForLevel(spec, b.level), lanes.upgradeCostDisc);
        const r = spec.effects[0].rateAtLevel(nextLv);
        const effGain = atCoinCap ? 0.005 : Math.min(r, Math.max(0.01, eraCoinCap - lanes.coinBonus));
        const pb =
          spec.effectLane === 'COIN_BONUS'
            ? c / Math.max(0.1, effGain * dailyBaseFocusC)
            : spec.effectLane === 'UPGRADE_COST_DISCOUNT'
            ? Math.max(4, c / 12)
            : simState.era === 'IRON_AGE'
            ? 10
            : 20;

        if (c <= simState.coins) {
          const stratBias =
            params.strategy === 'CASUAL_SUBOPTIMAL'
              ? 1.0
              : spec.effectLane === 'COIN_BONUS' && !atCoinCap
              ? 1.55
              : spec.effectLane === 'UPGRADE_COST_DISCOUNT'
              ? 1.15
              : 0.6;
          candidates.push({
            score: (1 / Math.max(0.2, pb)) * stratBias,
            cost: c,
            paybackDays: pb,
            isEcon: spec.effectLane === 'COIN_BONUS',
            exec: () => {
              simState.coins -= c;
              spentBuildings += c;
              b.upgradingTo = nextLv;
              const dur = Math.max(
                60,
                Math.round(getUpgradeDurationForTarget(spec, nextLv) * (1 - lanes.upTimeRed))
              );
              jobs.push({
                kind: 'upgrade',
                crew: nextLv <= 3 ? 1 : 2,
                remainingSeconds: dur,
                buildingIdx: i,
                targetLevel: nextLv,
              });
            },
          });
        }
      }
    }

    if (candidates.length === 0) return false;
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];

    if (params.strategy !== 'DISCOUNT_ONLY_EXPLOIT' && params.strategy !== 'CASUAL_SUBOPTIMAL') {
      const carryFocusMins =
        params.strategy === 'OPTIMAL_AGGRESSIVE' && best.isEcon && !atCoinCap && simState.era !== 'IRON_AGE'
          ? 1080
          : params.strategy === 'OPTIMAL_AGGRESSIVE' && best.isEcon && !atCoinCap && simState.era === 'IRON_AGE'
          ? 840
          : best.isEcon && !atCoinCap
          ? 480
          : 0;
      const carryDays = carryFocusMins / Math.max(1, dailyMins);
      const horizonLimit = Math.max(daysNeedForEra * 0.9, carryDays);
      if (best.paybackDays > horizonLimit) {
        return false;
      }
    }

    best.exec();
    return true;
  };

  for (let day = 1; day <= maxDays; day += 1) {
    const dayMs = startMs + (day - 1) * 86_400_000;
    questState = rolloverQuestState(questState, dayMs);

    if (params.skipDayModulo && day % params.skipDayModulo === 0) {
      const lanesNow = getLanes();
      telemetry.push({
        day,
        era: simState.era,
        coins: Math.round(simState.coins),
        coinBonus: lanesNow.coinBonus,
        rawCoinBonus: lanesNow.rawCoinBonus,
        activeStone: activeVillagers.filter((v) => v.era === 'STONE_AGE').length,
        activeBronze: activeVillagers.filter((v) => v.era === 'BRONZE_AGE').length,
        activeIron: activeVillagers.filter((v) => v.era === 'IRON_AGE').length,
        retiredToday: 0,
        upgradeCostDisc: lanesNow.upgradeCostDisc,
        landCostDisc: lanesNow.landCostDisc,
      });
      continue;
    }

    const sessionsToday =
      params.questOnlyDailyMinutes !== undefined ? [params.questOnlyDailyMinutes] : params.dailySessions;
    let retiredToday = 0;

    for (let s = 0; s < sessionsToday.length; s += 1) {
      const fracDay = Number((day - 1 + (s + 1) / sessionsToday.length).toFixed(2));
      if (params.questOnlyDailyMinutes === undefined) {
        for (let step = 0; step < 15; step += 1) {
          if (tryAdvanceEra(day, fracDay)) continue;
          if (!tryPurchaseStep()) break;
        }
      }

      const mins = sessionsToday[s];
      const lanesPre = getLanes();
      const rw = rewardEngine.calculateReward({
        mode,
        status: 'COMPLETED',
        targetMinutes: mins,
        actualFocusMinutes: mins,
        coinBonuses: [{ id: 'era4_total', source: 'BUILDING', rate: lanesPre.coinBonus }],
      });
      simState.coins += rw.coinsEarned;
      simState.totalCoinsEarned += rw.coinsEarned;
      simState.totalXP += rw.xpEarned;
      simState.totalFocusMinutes += mins;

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
            simState.coins += res.coins;
            simState.totalCoinsEarned += res.coins;
            simState.totalXP += res.xp;
          }
        }
      }

      advanceJobsBySeconds(mins * 60);
      const preRetireLanes = getLanes();
      const retiredNow = settleRetirements();
      retiredToday += retiredNow;
      const postRetireLanes = getLanes();
      if (simState.era === 'BRONZE_AGE') {
        if (retiredNow > 0) stoneFirstRetireSeen = true;
        bronzeRunningPeak = Math.max(bronzeRunningPeak, preRetireLanes.coinBonus);
        if (stoneFirstRetireSeen) {
          bronzePostRetirePeak = Math.max(bronzePostRetirePeak, preRetireLanes.coinBonus);
          bronzeMaxDrawdown = Math.max(
            bronzeMaxDrawdown,
            bronzeRunningPeak - postRetireLanes.coinBonus
          );
        }
      } else if (simState.era === 'IRON_AGE') {
        if (retiredNow > 0) bronzeFirstRetireSeen = true;
        ironRunningPeak = Math.max(ironRunningPeak, preRetireLanes.coinBonus);
        if (bronzeFirstRetireSeen) {
          ironPostRetirePeak = Math.max(ironPostRetirePeak, preRetireLanes.coinBonus);
          ironMaxDrawdown = Math.max(
            ironMaxDrawdown,
            ironRunningPeak - postRetireLanes.coinBonus
          );
        }
      }
      tryAdvanceEra(day, fracDay);
    }

    const lanesEnd = getLanes();

    telemetry.push({
      day,
      era: simState.era,
      coins: Math.round(simState.coins),
      coinBonus: lanesEnd.coinBonus,
      rawCoinBonus: lanesEnd.rawCoinBonus,
      activeStone: activeVillagers.filter((v) => v.era === 'STONE_AGE').length,
      activeBronze: activeVillagers.filter((v) => v.era === 'BRONZE_AGE').length,
      activeIron: activeVillagers.filter((v) => v.era === 'IRON_AGE').length,
      retiredToday,
      upgradeCostDisc: lanesEnd.upgradeCostDisc,
      landCostDisc: lanesEnd.landCostDisc,
    });
  }

  return {
    dayEnteredBronze,
    fracDayEnteredBronze,
    dayEnteredIron,
    fracDayEnteredIron,
    dayEnteredEra4,
    fracDayEnteredEra4,
    bronzeDurationDays:
      dayEnteredBronze !== null && dayEnteredIron !== null ? dayEnteredIron - dayEnteredBronze : null,
    ironDurationDays:
      dayEnteredIron !== null && dayEnteredEra4 !== null ? dayEnteredEra4 - dayEnteredIron : null,
    focusAtBronze,
    focusAtIron,
    focusAtEra4,
    finalCoins: Math.round(simState.coins),
    totalCoinsEarned: Math.round(simState.totalCoinsEarned),
    totalFocusMinutes: simState.totalFocusMinutes,
    peakCoinBonus,
    maxDipAfterStoneRetire: bronzeMaxDrawdown,
    maxDipAfterBronzeRetire: ironMaxDrawdown,
    spentBuildings,
    spentVillagers,
    spentLand,
    spentEraFees,
    telemetry,
  };
}

function printCurveChecks(lines: readonly Era4LineSpec[]) {
  console.log('\n=== Q2 CURVE & PLACEMENT PARITY VERIFICATION ===');
  let allMono = true;
  for (const spec of lines) {
    const startB = getStartLevelForEra(spec, 'BRONZE_AGE');
    const startI = getStartLevelForEra(spec, 'IRON_AGE');
    const maxLv = spec.maxLevelByEra.IRON_AGE;
    const steps: number[] = [];
    let prev = spec.baseCost;
    let maxRatio = 1;
    let mono = true;
    for (let lv = 1; lv < maxLv; lv += 1) {
      const c = getUpgradeCostForLevel(spec, lv);
      steps.push(c);
      if (c < prev) mono = false;
      maxRatio = Math.max(maxRatio, c / Math.max(1, prev));
      prev = c;
    }
    if (!mono) allMono = false;
    const costLv1 = getGrossPlaceCostAtStartLevel(spec, 1);
    const costB = getGrossPlaceCostAtStartLevel(spec, startB);
    const durB = Math.round(getBasePlaceDurationAtStartLevel(spec, startB) / 60);
    const costI = getGrossPlaceCostAtStartLevel(spec, startI);
    const durI = Math.round(getBasePlaceDurationAtStartLevel(spec, startI) / 60);
    console.log(
      `  ${spec.lineId.padEnd(16)} | mono=${mono ? 'OK' : 'FAIL'} maxStep=${maxRatio.toFixed(2)}x | Place S(Lv1)=${costLv1}C (${Math.round(spec.placeSeconds / 60)}m) | B(Lv${startB})=${costB}C (${durB}m, ref=${Math.floor(costB * 0.5)}C) | I(Lv${startI})=${costI}C (${durI}m, ref=${Math.floor(costI * 0.5)}C)`
    );
  }
  console.log(`  All curves strictly non-decreasing: ${allMono ? 'YES' : 'NO'}`);
}

function main() {
  const candidates: { label: string; preset: Era4PacingPreset; lines: readonly Era4LineSpec[] }[] = [
    {
      label:
        'LIVE SRC PACE-2B (S->B 1550/420, B->I 4700/1140, I->E4 10400/2340 | Bronze V=60*1.24^n, Iron V=100*1.20^n)',
      preset: {
        id: 'ERA4A_FINAL',
        label: 'ERA4A_FINAL',
        stoneToBronze: {
          feeCoins: STONE_TO_BRONZE_ADVANCE_REQUIREMENTS.feeCoins,
          minTotalFocusMinutes: STONE_TO_BRONZE_ADVANCE_REQUIREMENTS.minTotalFocusMinutes,
        },
        bronzeToIron: {
          feeCoins: BRONZE_TO_IRON_ADVANCE_REQUIREMENTS.feeCoins,
          minTotalFocusMinutes: BRONZE_TO_IRON_ADVANCE_REQUIREMENTS.minTotalFocusMinutes,
        },
        ironToEra4: { feeCoins: 10400, minTotalFocusMinutes: 2340 },
        villagerCostScale: {
          stoneBase: VILLAGER_BASE_RECRUIT_COST,
          stoneRatio: VILLAGER_RECRUIT_COST_RATIO,
          bronzeBase: BRONZE_VILLAGER_BASE_RECRUIT_COST,
          bronzeRatio: BRONZE_VILLAGER_RECRUIT_COST_RATIO,
          ironBase: IRON_VILLAGER_BASE_RECRUIT_COST,
          ironRatio: IRON_VILLAGER_RECRUIT_COST_RATIO,
        },
      },
      lines: buildEra4Lines(),
    },
  ];

  printCurveChecks(candidates[0].lines);

  for (const cfg of candidates) {
    console.log(`\n=== ${cfg.label} ===`);
    for (const prof of [
      { label: '1h/d [60]', sessions: [60] },
      { label: '2h/d [60,60]', sessions: [60, 60] },
      { label: '4h/d [60x4]', sessions: [60, 60, 60, 60] },
      {
        label: 'Casual 1h/d [30,30, skip 1/7]',
        sessions: [30, 30],
        skip: 7,
        strat: 'CASUAL_SUBOPTIMAL' as StrategyId,
      },
      {
        label: 'Casual 2h/d [30x4, skip 1/7]',
        sessions: [30, 30, 30, 30],
        skip: 7,
        strat: 'CASUAL_SUBOPTIMAL' as StrategyId,
      },
      {
        label: 'Pomodoro 2h/d [25x5=125m]',
        sessions: [25, 25, 25, 25, 25],
        strat: 'OPTIMAL_AGGRESSIVE' as StrategyId,
      },
    ]) {
      const strats: readonly StrategyId[] = prof.strat
        ? [prof.strat]
        : ['NO_INVEST', 'OPTIMAL_BALANCED', 'OPTIMAL_AGGRESSIVE', 'DISCOUNT_ONLY_EXPLOIT'];
      console.log(`  Profile: ${prof.label}`);
      for (const strat of strats) {
        const res = runEra4Simulation({
          dailySessions: prof.sessions,
          skipDayModulo: prof.skip,
          preset: cfg.preset,
          lines: cfg.lines,
          strategy: strat,
          graceMode: 'STAGGERED_240_420',
          maxDays: 160,
        });
        const fB = res.fracDayEnteredBronze?.toFixed(2) ?? '-';
        const fI = res.fracDayEnteredIron?.toFixed(2) ?? '-';
        const fE = res.fracDayEnteredEra4?.toFixed(2) ?? '-';
        const bDurF =
          res.fracDayEnteredBronze !== null && res.fracDayEnteredIron !== null
            ? (res.fracDayEnteredIron - res.fracDayEnteredBronze).toFixed(2)
            : '-';
        const iDurF =
          res.fracDayEnteredIron !== null && res.fracDayEnteredEra4 !== null
            ? (res.fracDayEnteredEra4 - res.fracDayEnteredIron).toFixed(2)
            : '-';
        console.log(
          `    ${strat.padEnd(21)} | S->B: d${res.dayEnteredBronze ?? '-'}(${fB}d, ${res.focusAtBronze ?? '-'}m) | B->I: d${res.dayEnteredIron ?? '-'}(+${bDurF}d, ${res.focusAtIron ?? '-'}m) | I->E4: d${res.dayEnteredEra4 ?? '-'}(+${iDurF}d, ${res.focusAtEra4 ?? '-'}m) | DipS=${(res.maxDipAfterStoneRetire * 100).toFixed(0)}% DipB=${(res.maxDipAfterBronzeRetire * 100).toFixed(0)}%`
        );
      }
    }

    console.log('\n  -- Grace Period Comparison (2h/d OPTIMAL_AGGRESSIVE) --');
    for (const gm of ['FIXED_240', 'FIXED_360', 'FIXED_480', 'STAGGERED_240_420'] as const) {
      const r = runEra4Simulation({
        dailySessions: [60, 60],
        preset: cfg.preset,
        lines: cfg.lines,
        strategy: 'OPTIMAL_AGGRESSIVE',
        graceMode: gm,
        maxDays: 60,
      });
      console.log(
        `    ${gm.padEnd(18)} | S->B: d${r.dayEnteredBronze} | B->I: +${r.bronzeDurationDays}d | I->E4: +${r.ironDurationDays}d | DipS=${(r.maxDipAfterStoneRetire * 100).toFixed(0)}% DipB=${(r.maxDipAfterBronzeRetire * 100).toFixed(0)}%`
      );
    }

    console.log('\n  -- Anti-Skip & Quest-Only Edge Cases (NO_INVEST) --');
    for (const m of [5, 10, 15, 25]) {
      const r = runEra4Simulation({
        dailySessions: [m],
        preset: cfg.preset,
        lines: cfg.lines,
        strategy: 'NO_INVEST',
        maxDays: 365,
      });
      console.log(
        `    ${String(m).padStart(2)}m/day | S->B: d${r.dayEnteredBronze ?? '>365'} (${r.focusAtBronze ?? '-'}m) | B->I: d${r.dayEnteredIron ?? '>365'} (${r.focusAtIron ?? '-'}m) | I->E4: d${r.dayEnteredEra4 ?? '>365'} (${r.focusAtEra4 ?? '-'}m)`
      );
    }

    const trace = runEra4Simulation({
      dailySessions: [60, 60],
      preset: cfg.preset,
      lines: cfg.lines,
      strategy: 'OPTIMAL_AGGRESSIVE',
      graceMode: 'STAGGERED_240_420',
      maxDays: 32,
    });
    console.log('\n  -- Telemetry 2h/d OPTIMAL_AGGRESSIVE (Days 1..28) --');
    for (const t of trace.telemetry.slice(0, 28)) {
      console.log(
        `    D${String(t.day).padStart(2)} [${t.era.slice(0, 3)}] | Coins=${String(t.coins).padStart(5)} | CB=+${(t.coinBonus * 100).toFixed(0)}% (raw +${(t.rawCoinBonus * 100).toFixed(0)}%) | Pop S/B/I=${t.activeStone}/${t.activeBronze}/${t.activeIron} (ret=${t.retiredToday}) | UpgDisc=${(t.upgradeCostDisc * 100).toFixed(0)}%`
      );
    }
  }
}

main();
