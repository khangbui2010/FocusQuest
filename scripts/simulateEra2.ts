/**
 * Milestone ERA-2 / ERA-2b: Economic & Progression Simulator for Unified Building Lines.
 * Uses real core engines from `src/core/` (RewardEngine, LevelSystem, QuestEngine, landExpansion, applyCostDiscount).
 *
 * Run: `npx tsx scripts/simulateEra2.ts`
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
import { INITIAL_CHUNK_COUNT } from '../src/core/civilization/constants.ts';
import type { CivilizationEra } from '../src/core/civilization/buildingTypes.ts';
import type { QuestState } from '../src/types/quests.ts';
import type { SessionMode } from '../src/types/session.ts';

type EraStage = 'STONE_AGE' | 'BRONZE_AGE' | 'IRON_AGE';
type PacingId = 'SHORT' | 'MEDIUM' | 'LONG';
export type StrategyId =
  | 'NO_INVEST'
  | 'PAYBACK_GREEDY'
  | 'COIN_LANE_FIRST'
  | 'BALANCED'
  | 'DISCOUNT_ONLY_EXPLOIT';

export type O6Mode = 'O6_B_RAW' | 'O6_B_SLOT_SCALED' | 'O6_C_FLOOR_LV6';

export interface PacingPreset {
  readonly id: PacingId;
  readonly label: string;
  readonly stoneToBronze: { readonly feeCoins: number; readonly minTotalFocusMinutes: number };
  readonly bronzeToIron: { readonly feeCoins: number; readonly minTotalFocusMinutes: number };
}

export const ERA2_BASELINE_PRESETS: readonly PacingPreset[] = [
  {
    id: 'SHORT',
    label: 'Ngắn (ERA-2)',
    stoneToBronze: { feeCoins: 1200, minTotalFocusMinutes: 480 },
    bronzeToIron: { feeCoins: 6000, minTotalFocusMinutes: 2400 },
  },
  {
    id: 'MEDIUM',
    label: 'Trung bình (ERA-2)',
    stoneToBronze: { feeCoins: 1600, minTotalFocusMinutes: 600 },
    bronzeToIron: { feeCoins: 12000, minTotalFocusMinutes: 4200 },
  },
  {
    id: 'LONG',
    label: 'Dài (ERA-2)',
    stoneToBronze: { feeCoins: 2000, minTotalFocusMinutes: 720 },
    bronzeToIron: { feeCoins: 20000, minTotalFocusMinutes: 6000 },
  },
];

export const ERA2B_PROPOSED_PRESETS: readonly PacingPreset[] = [
  {
    id: 'SHORT',
    label: 'Ngắn (ERA-2b)',
    stoneToBronze: { feeCoins: 1800, minTotalFocusMinutes: 420 },
    bronzeToIron: { feeCoins: 6000, minTotalFocusMinutes: 1440 },
  },
  {
    id: 'MEDIUM',
    label: 'Trung bình (ERA-2b Đề xuất)',
    stoneToBronze: { feeCoins: 2200, minTotalFocusMinutes: 480 },
    bronzeToIron: { feeCoins: 12000, minTotalFocusMinutes: 2100 },
  },
  {
    id: 'LONG',
    label: 'Dài (ERA-2b)',
    stoneToBronze: { feeCoins: 2600, minTotalFocusMinutes: 540 },
    bronzeToIron: { feeCoins: 20000, minTotalFocusMinutes: 3000 },
  },
];

export type EffectLane =
  | 'COIN_BONUS'
  | 'VILLAGER_CAPACITY'
  | 'UPGRADE_COST_DISCOUNT'
  | 'BUILD_COST_DISCOUNT'
  | 'BUILD_AND_LAND_COST_DISCOUNT'
  | 'BUILD_TIME_REDUCTION'
  | 'BUILD_AND_EXPAND_TIME_REDUCTION'
  | 'LAND_COST_DISCOUNT'
  | 'UPGRADE_TIME_REDUCTION'
  | 'ACTIVE_JOB_SLOTS'
  | 'EXPAND_TIME_REDUCTION'
  | 'RECRUIT_COST_DISCOUNT'
  | 'ALL_JOB_TIME_REDUCTION'
  | 'IRON_HEAVY_UPGRADE_DISCOUNT';

export interface LineEffectSpec {
  readonly lane: EffectLane;
  readonly isPrimary: boolean;
  readonly rateAtLevel: (level: number) => number;
  readonly lineCap?: number; // optional max sum contributed by all units of this single line
}

export interface UnifiedLineSpec {
  readonly lineId: string;
  readonly nameVi: string;
  readonly unlockEra: CivilizationEra;
  readonly footprint: { readonly width: number; readonly height: number };
  readonly baseCost: number;
  readonly mult: number;
  readonly buildLimitByEra: Record<EraStage, number>;
  readonly maxLevelByEra: Record<EraStage, number>;
  readonly placeCrew: number;
  readonly placeSeconds: number;
  readonly effectLane: EffectLane;
  readonly rateAtLevel: (level: number) => number;
  readonly effects?: readonly LineEffectSpec[];
  readonly slotCostMult?: (slotIndex1Based: number) => number;
}

// ERA-2 baseline lines (with #10 updated to locked decision line_guildhouse 3x3 -> 104 cells)
export const ERA2_BASELINE_LINES: readonly UnifiedLineSpec[] = [
  {
    lineId: 'line_provisions',
    nameVi: 'Thu Hái & Kho Lương',
    unlockEra: 'STONE_AGE',
    footprint: { width: 2, height: 2 },
    baseCost: 22,
    mult: 1.25,
    buildLimitByEra: { STONE_AGE: 4, BRONZE_AGE: 5, IRON_AGE: 6 },
    maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
    placeCrew: 1,
    placeSeconds: 3600,
    effectLane: 'COIN_BONUS',
    rateAtLevel: (lv) => (lv <= 5 ? 0.05 : lv <= 10 ? 0.025 : 0.02),
  },
  {
    lineId: 'line_dwelling',
    nameVi: 'Nhà Ở Dân Làng',
    unlockEra: 'STONE_AGE',
    footprint: { width: 3, height: 3 },
    baseCost: 12,
    mult: 1.32,
    buildLimitByEra: { STONE_AGE: 1, BRONZE_AGE: 1, IRON_AGE: 1 },
    maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
    placeCrew: 1,
    placeSeconds: 3600,
    effectLane: 'VILLAGER_CAPACITY',
    rateAtLevel: () => 2,
  },
  {
    lineId: 'line_wisdom',
    nameVi: 'Tri Thức & Lưu Trữ',
    unlockEra: 'STONE_AGE',
    footprint: { width: 2, height: 2 },
    baseCost: 22,
    mult: 1.24,
    buildLimitByEra: { STONE_AGE: 2, BRONZE_AGE: 2, IRON_AGE: 2 },
    maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
    placeCrew: 2,
    placeSeconds: 7200,
    effectLane: 'UPGRADE_COST_DISCOUNT',
    rateAtLevel: (lv) => (lv <= 5 ? 0.01 : 0.008),
  },
  {
    lineId: 'line_hearth',
    nameVi: 'Lửa Trại & Lò Rèn',
    unlockEra: 'STONE_AGE',
    footprint: { width: 1, height: 1 },
    baseCost: 4,
    mult: 1.14,
    buildLimitByEra: { STONE_AGE: 3, BRONZE_AGE: 3, IRON_AGE: 3 },
    maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
    placeCrew: 0,
    placeSeconds: 0,
    effectLane: 'BUILD_COST_DISCOUNT',
    rateAtLevel: (lv) => (lv === 1 ? 0 : 0.005),
  },
  {
    lineId: 'line_monument',
    nameVi: 'Đài Tưởng Niệm',
    unlockEra: 'STONE_AGE',
    footprint: { width: 1, height: 1 },
    baseCost: 10,
    mult: 1.22,
    buildLimitByEra: { STONE_AGE: 3, BRONZE_AGE: 3, IRON_AGE: 3 },
    maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
    placeCrew: 1,
    placeSeconds: 3600,
    effectLane: 'BUILD_TIME_REDUCTION',
    rateAtLevel: () => 0.006,
  },
  {
    lineId: 'line_survey',
    nameVi: 'Chòi Đo Đạc (Bronze)',
    unlockEra: 'BRONZE_AGE',
    footprint: { width: 2, height: 3 },
    baseCost: 25,
    mult: 1.12,
    buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 2, IRON_AGE: 2 },
    maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 5, IRON_AGE: 10 },
    placeCrew: 2,
    placeSeconds: 5400,
    effectLane: 'LAND_COST_DISCOUNT',
    rateAtLevel: () => 0.015,
  },
  {
    lineId: 'line_workshop',
    nameVi: 'Xưởng Cơ Khí (Bronze)',
    unlockEra: 'BRONZE_AGE',
    footprint: { width: 3, height: 2 },
    baseCost: 55,
    mult: 1.22,
    buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 2, IRON_AGE: 2 },
    maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 5, IRON_AGE: 10 },
    placeCrew: 3,
    placeSeconds: 9000,
    effectLane: 'UPGRADE_TIME_REDUCTION',
    rateAtLevel: () => 0.015,
  },
  {
    lineId: 'line_council',
    nameVi: 'Nhà Hội Đồng (Bronze)',
    unlockEra: 'BRONZE_AGE',
    footprint: { width: 4, height: 3 },
    baseCost: 180,
    mult: 1.24,
    buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 1, IRON_AGE: 1 },
    maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 5, IRON_AGE: 10 },
    placeCrew: 4,
    placeSeconds: 14400,
    effectLane: 'ACTIVE_JOB_SLOTS',
    rateAtLevel: (lv) => (lv === 1 || lv === 6 ? 1 : 0),
  },
  {
    lineId: 'line_aqueduct',
    nameVi: 'Cầu Dẫn Nước (Iron)',
    unlockEra: 'IRON_AGE',
    footprint: { width: 3, height: 2 },
    baseCost: 160,
    mult: 1.32,
    buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 2 },
    maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 5 },
    placeCrew: 2,
    placeSeconds: 7200,
    effectLane: 'EXPAND_TIME_REDUCTION',
    rateAtLevel: () => 0.025,
  },
  {
    lineId: 'line_guildhouse',
    nameVi: 'Thương Hội Sắt (Iron)',
    unlockEra: 'IRON_AGE',
    footprint: { width: 3, height: 3 },
    baseCost: 130,
    mult: 1.20,
    buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 1 },
    maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 5 },
    placeCrew: 4,
    placeSeconds: 14400,
    effectLane: 'RECRUIT_COST_DISCOUNT',
    rateAtLevel: () => 0.04,
  },
];

// ERA-2b proposed adjustments addressing B1-B5 while preserving O1-O6 & 104 cells
export const ERA2B_PROPOSED_LINES: readonly UnifiedLineSpec[] = [
  {
    lineId: 'line_provisions',
    nameVi: 'Thu Hái & Kho Lương',
    unlockEra: 'STONE_AGE',
    footprint: { width: 2, height: 2 },
    baseCost: 16,
    mult: 1.25,
    buildLimitByEra: { STONE_AGE: 4, BRONZE_AGE: 5, IRON_AGE: 6 },
    maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
    placeCrew: 1,
    placeSeconds: 1200, // 20m (1/3 session) so Stone build-up fits 5d @ 2h/d
    effectLane: 'COIN_BONUS',
    // +10%/lv Lv1..3 (+30%), +2%/lv Lv4..5 (+4% => +34%/unit Stone), +3%/lv Lv6..15
    rateAtLevel: (lv) => (lv <= 3 ? 0.1 : lv <= 5 ? 0.02 : 0.03),
    slotCostMult: (slot) => (slot <= 4 ? 1 : slot === 5 ? 4 : 10),
  },
  {
    lineId: 'line_dwelling',
    nameVi: 'Nhà Ở Dân Làng',
    unlockEra: 'STONE_AGE',
    footprint: { width: 3, height: 3 },
    baseCost: 12,
    mult: 1.32,
    buildLimitByEra: { STONE_AGE: 1, BRONZE_AGE: 1, IRON_AGE: 1 },
    maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
    placeCrew: 1,
    placeSeconds: 3600,
    effectLane: 'VILLAGER_CAPACITY',
    rateAtLevel: () => 2,
  },
  {
    lineId: 'line_wisdom',
    nameVi: 'Tri Thức & Lưu Trữ',
    unlockEra: 'STONE_AGE',
    footprint: { width: 2, height: 2 },
    baseCost: 22,
    mult: 1.24,
    buildLimitByEra: { STONE_AGE: 2, BRONZE_AGE: 2, IRON_AGE: 2 },
    maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
    placeCrew: 2,
    placeSeconds: 7200,
    effectLane: 'UPGRADE_COST_DISCOUNT',
    rateAtLevel: (lv) => (lv <= 5 ? 0.01 : 0.008),
  },
  {
    lineId: 'line_hearth',
    nameVi: 'Lửa Trại & Lò Rèn',
    unlockEra: 'STONE_AGE',
    footprint: { width: 1, height: 1 },
    baseCost: 2,
    mult: 1.04,
    buildLimitByEra: { STONE_AGE: 3, BRONZE_AGE: 3, IRON_AGE: 3 },
    maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
    placeCrew: 0,
    placeSeconds: 0,
    effectLane: 'BUILD_AND_LAND_COST_DISCOUNT',
    rateAtLevel: (lv) => (lv === 1 ? 0 : 0.005),
  },
  {
    lineId: 'line_monument',
    nameVi: 'Đài Tưởng Niệm',
    unlockEra: 'STONE_AGE',
    footprint: { width: 1, height: 1 },
    baseCost: 10,
    mult: 1.18,
    buildLimitByEra: { STONE_AGE: 3, BRONZE_AGE: 3, IRON_AGE: 3 },
    maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
    placeCrew: 1,
    placeSeconds: 900, // 15m quick placement
    effectLane: 'BUILD_AND_EXPAND_TIME_REDUCTION',
    // Fast Stone/Bronze scaling: -2%/lv Lv1..3, -1%/lv Lv4..5 => 3 units * 8% = -24% in Stone; -0.5%/lv Lv6..10 => hits -25% cap
    rateAtLevel: (lv) => (lv <= 3 ? 0.02 : lv <= 5 ? 0.01 : 0.002),
  },
  {
    lineId: 'line_survey',
    nameVi: 'Chòi Đo Đạc (Bronze)',
    unlockEra: 'BRONZE_AGE',
    footprint: { width: 2, height: 3 },
    baseCost: 25,
    mult: 1.12,
    buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 2, IRON_AGE: 2 },
    maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 5, IRON_AGE: 10 },
    placeCrew: 2,
    placeSeconds: 5400,
    effectLane: 'RECRUIT_COST_DISCOUNT',
    rateAtLevel: () => 0.012,
  },
  {
    lineId: 'line_workshop',
    nameVi: 'Xưởng Cơ Khí (Bronze)',
    unlockEra: 'BRONZE_AGE',
    footprint: { width: 3, height: 2 },
    baseCost: 55,
    mult: 1.22,
    buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 2, IRON_AGE: 2 },
    maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 5, IRON_AGE: 10 },
    placeCrew: 3,
    placeSeconds: 9000,
    effectLane: 'UPGRADE_TIME_REDUCTION',
    rateAtLevel: (lv) => (lv <= 5 ? 0.02 : 0.008),
  },
  {
    lineId: 'line_council',
    nameVi: 'Nhà Hội Đồng (Bronze)',
    unlockEra: 'BRONZE_AGE',
    footprint: { width: 4, height: 3 },
    baseCost: 180,
    mult: 1.24,
    buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 1, IRON_AGE: 1 },
    maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 1, IRON_AGE: 2 }, // Eliminates 8 dead levels
    placeCrew: 4,
    placeSeconds: 14400,
    effectLane: 'ACTIVE_JOB_SLOTS',
    rateAtLevel: () => 1, // Lv1 -> +1 (5), Lv2 -> +1 (6)
  },
  {
    lineId: 'line_aqueduct',
    nameVi: 'Cầu Dẫn Nước (Iron)',
    unlockEra: 'IRON_AGE',
    footprint: { width: 3, height: 2 },
    baseCost: 160,
    mult: 1.32,
    buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 2 },
    maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 5 },
    placeCrew: 2,
    placeSeconds: 7200,
    effectLane: 'ALL_JOB_TIME_REDUCTION',
    rateAtLevel: () => 0.015, // 2*5*1.5% = -15% across all jobs (raises Iron combined cap 40% -> 50%, floor >=60s)
  },
  {
    lineId: 'line_guildhouse',
    nameVi: 'Thương Hội Sắt (Iron)',
    unlockEra: 'IRON_AGE',
    footprint: { width: 3, height: 3 },
    baseCost: 130,
    mult: 1.20,
    buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 1 },
    maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 5 },
    placeCrew: 4,
    placeSeconds: 14400,
    effectLane: 'IRON_HEAVY_UPGRADE_DISCOUNT', // -2%/lv (cap -10%) extra upgrade discount for Lv11..15 (combined <= 50%)
    rateAtLevel: () => 0.02,
  },
];

// ERA-2c: Q1 (Scribe Hall / Hearth build-only), Q2 (smooth non-decreasing curves <=1.25x, 0 dead levels), Q3 (1-3 effects active from Lv.1)
const PROVISIONS_CURVE = [
  0.065, 0.07, 0.07, 0.075, 0.075, // Stone Lv1..5: +35.5%/unit (x4 = +142.0%, +Founder = +147% <= 150% cap)
  0.075, 0.075, 0.08, 0.08, 0.08, // Bronze Lv6..10: +39.0% -> cum +74.5%
  0.08, 0.08, 0.085, 0.085, 0.085, // Iron Lv11..15: +41.5% -> cum +116.0% (clamped cleanly to Era cap)
];

export const ERA2C_PROPOSED_LINES: readonly UnifiedLineSpec[] = [
  {
    lineId: 'line_provisions',
    nameVi: 'Kho Lương Sàn / Kho Ngũ Cốc Đồng / Xưởng Tiếp Tế Sắt',
    unlockEra: 'STONE_AGE',
    footprint: { width: 2, height: 2 },
    baseCost: 8,
    mult: 1.24,
    buildLimitByEra: { STONE_AGE: 4, BRONZE_AGE: 5, IRON_AGE: 6 },
    maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
    placeCrew: 1,
    placeSeconds: 600, // 10m quick staging so smooth +6.5..7.5% Stone curve pays back within Stone window
    effectLane: 'COIN_BONUS',
    rateAtLevel: (lv) => PROVISIONS_CURVE[lv - 1] ?? 0.085,
    effects: [
      {
        lane: 'COIN_BONUS',
        isPrimary: true,
        rateAtLevel: (lv) => PROVISIONS_CURVE[lv - 1] ?? 0.085,
      },
    ],
    slotCostMult: (slot) => (slot <= 4 ? 1 : slot === 5 ? 4 : 10),
  },
  {
    lineId: 'line_dwelling',
    nameVi: 'Hang Trú Ẩn / Nhà Dài Gạch / Đại Sảnh Sắt',
    unlockEra: 'STONE_AGE',
    footprint: { width: 3, height: 3 },
    baseCost: 12,
    mult: 1.32,
    buildLimitByEra: { STONE_AGE: 1, BRONZE_AGE: 1, IRON_AGE: 1 },
    maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
    placeCrew: 1,
    placeSeconds: 3600,
    effectLane: 'VILLAGER_CAPACITY',
    rateAtLevel: () => 2,
    effects: [{ lane: 'VILLAGER_CAPACITY', isPrimary: true, rateAtLevel: () => 2 }],
  },
  {
    lineId: 'line_wisdom',
    nameVi: 'Lều Trưởng Lão / Phòng Hiền Giả / Kho Biên Niên Sử',
    unlockEra: 'STONE_AGE',
    footprint: { width: 2, height: 2 },
    baseCost: 22,
    mult: 1.24,
    buildLimitByEra: { STONE_AGE: 2, BRONZE_AGE: 2, IRON_AGE: 2 },
    maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
    placeCrew: 2,
    placeSeconds: 7200,
    effectLane: 'UPGRADE_COST_DISCOUNT',
    rateAtLevel: (lv) => (lv <= 5 ? 0.007 : lv <= 10 ? 0.008 : 0.009),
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
    mult: 1.04,
    buildLimitByEra: { STONE_AGE: 3, BRONZE_AGE: 3, IRON_AGE: 3 },
    maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
    placeCrew: 0,
    placeSeconds: 0,
    effectLane: 'BUILD_COST_DISCOUNT',
    rateAtLevel: (lv) => (lv <= 5 ? 0.004 : lv <= 10 ? 0.0045 : 0.005),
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
    mult: 1.18,
    buildLimitByEra: { STONE_AGE: 3, BRONZE_AGE: 3, IRON_AGE: 3 },
    maxLevelByEra: { STONE_AGE: 5, BRONZE_AGE: 10, IRON_AGE: 15 },
    placeCrew: 1,
    placeSeconds: 900,
    effectLane: 'BUILD_TIME_REDUCTION',
    rateAtLevel: (lv) => (lv <= 5 ? 0.0045 : lv <= 10 ? 0.005 : 0.0055),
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
    baseCost: 25,
    mult: 1.12,
    buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 2, IRON_AGE: 2 },
    maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 5, IRON_AGE: 10 },
    placeCrew: 2,
    placeSeconds: 5400,
    effectLane: 'RECRUIT_COST_DISCOUNT',
    rateAtLevel: (lv) => (lv <= 5 ? 0.008 : 0.01),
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
    baseCost: 55,
    mult: 1.22,
    buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 2, IRON_AGE: 2 },
    maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 5, IRON_AGE: 10 },
    placeCrew: 3,
    placeSeconds: 9000,
    effectLane: 'UPGRADE_TIME_REDUCTION',
    rateAtLevel: (lv) => (lv <= 5 ? 0.01 : 0.012),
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
    baseCost: 180,
    mult: 1.24,
    buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 1, IRON_AGE: 1 },
    maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 1, IRON_AGE: 2 },
    placeCrew: 4,
    placeSeconds: 14400,
    effectLane: 'ACTIVE_JOB_SLOTS',
    rateAtLevel: () => 1,
    effects: [{ lane: 'ACTIVE_JOB_SLOTS', isPrimary: true, rateAtLevel: () => 1 }],
  },
  {
    lineId: 'line_aqueduct',
    nameVi: 'Cầu Dẫn Nước',
    unlockEra: 'IRON_AGE',
    footprint: { width: 3, height: 2 },
    baseCost: 160,
    mult: 1.32,
    buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 2 },
    maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 5 },
    placeCrew: 2,
    placeSeconds: 7200,
    effectLane: 'ALL_JOB_TIME_REDUCTION',
    rateAtLevel: () => 0.015,
    effects: [
      {
        lane: 'ALL_JOB_TIME_REDUCTION',
        isPrimary: true,
        rateAtLevel: () => 0.015,
      },
      {
        lane: 'LAND_COST_DISCOUNT',
        isPrimary: false,
        rateAtLevel: () => 0.01,
      },
    ],
  },
  {
    lineId: 'line_guildhouse',
    nameVi: 'Thương Hội Sắt',
    unlockEra: 'IRON_AGE',
    footprint: { width: 3, height: 3 },
    baseCost: 130,
    mult: 1.2,
    buildLimitByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 1 },
    maxLevelByEra: { STONE_AGE: 0, BRONZE_AGE: 0, IRON_AGE: 5 },
    placeCrew: 4,
    placeSeconds: 14400,
    effectLane: 'IRON_HEAVY_UPGRADE_DISCOUNT',
    rateAtLevel: () => 0.02,
    effects: [
      {
        lane: 'IRON_HEAVY_UPGRADE_DISCOUNT',
        isPrimary: true,
        rateAtLevel: () => 0.02,
      },
      {
        lane: 'RECRUIT_COST_DISCOUNT',
        isPrimary: false,
        rateAtLevel: () => 0.016,
      },
    ],
  },
];

export const LANE_CAPS = {
  COIN_BONUS: { STONE_AGE: 1.5, BRONZE_AGE: 2.5, IRON_AGE: 3.5 },
  UPGRADE_COST_DISCOUNT: { building: 0.25, villager: 0.3, combined: 0.45 },
  BUILD_COST_DISCOUNT: { building: 0.2, villager: 0.2, combined: 0.35 },
  LAND_COST_DISCOUNT: { building: 0.25, villager: 0.4, combined: 0.45 },
  RECRUIT_COST_DISCOUNT: { building: 0.2, villager: 0.2, combined: 0.35 },
  BUILD_TIME_REDUCTION: { building: 0.25, villager: 0.2, combined: 0.4 },
  UPGRADE_TIME_REDUCTION: { building: 0.25, villager: 0.2, combined: 0.4 },
  EXPAND_TIME_REDUCTION: { building: 0.25, villager: 0.2, combined: 0.4 },
  ALL_TIME_COMBINED_IRON_CAP: 0.5,
  UPGRADE_COST_COMBINED_IRON_CAP: 0.5,
  ACTIVE_JOB_SLOTS_MAX: 6,
};

function upgradeCost(spec: UnifiedLineSpec, currentLevel: number, slotMult = 1): number {
  return Math.round(spec.baseCost * slotMult * Math.pow(spec.mult, currentLevel));
}

function getStoneRecruitCost(count: number, hasFounder: boolean): number {
  const n = count + (hasFounder ? 1 : 0);
  return Math.round(25 * Math.pow(1.35, n));
}
function getBronzeRecruitCost(count: number): number {
  return Math.round(120 * Math.pow(1.28, count));
}
function getIronRecruitCost(count: number): number {
  return Math.round(200 * Math.pow(1.2, count));
}

function computeUpgradeDuration(currentLevel: number): number {
  if (currentLevel < 5) return 5 * currentLevel * 60; // 5m..20m
  if (currentLevel < 10) return 15 * (currentLevel - 3) * 60; // 30m..90m
  return 20 * (currentLevel - 5) * 60; // 100m..180m
}

interface PlacedSimBuilding {
  lineId: string;
  level: number;
  slotIndex: number;
  slotMult: number;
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

interface VillagerPool {
  stone: ('elder' | 'crafter' | 'woodworker')[];
  bronze: ('smith' | 'merchant' | 'mason')[];
  iron: ('metallurgist' | 'broker' | 'architect')[];
}

export interface SimResult {
  dayEnteredBronze: number | null;
  fracDayEnteredBronze: number | null;
  dayEnteredIron: number | null;
  fracDayEnteredIron: number | null;
  focusAtBronze: number | null;
  focusAtIron: number | null;
  dayMaxedIron: number | null;
  dayReachedBronzeCoinCap: number | null;
  finalEra: EraStage;
  finalLevel: number;
  finalCoins: number;
  totalCoinsEarned: number;
  totalFocusMinutes: number;
  usedCells: number;
  unlockedCells: number;
  chunks: number;
  peakCoinBonus: number;
  peakUpgradeDisc: number;
  peakBuildDisc: number;
  peakLandDisc: number;
  peakRecruitDisc: number;
  peakBuildTimeRed: number;
  peakUpTimeRed: number;
  peakExpTimeRed: number;
  peakActiveJobs: number;
  spentBuildings: number;
  spentLand: number;
  spentVillagers: number;
  spentEraFees: number;
}

export function runSimulation(params: {
  dailySessions: readonly number[];
  mode?: SessionMode;
  preset: PacingPreset;
  lines: readonly UnifiedLineSpec[];
  strategy: StrategyId;
  maxDays?: number;
  o6Mode?: O6Mode;
  stopInvestDaysBeforeGoal?: number;
  questOnlyDailyMinutes?: number;
}): SimResult {
  const rewardEngine = new RewardEngine();
  const mode: SessionMode = params.mode ?? 'COUNTDOWN';
  const maxDays = params.maxDays ?? 260;
  const o6Mode: O6Mode = params.o6Mode ?? 'O6_B_RAW';

  // Hold era in mutable object to avoid TS closure control-flow narrowing (fixes TS2367)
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
  const villagers: VillagerPool = { stone: [], bronze: [], iron: [] };

  const startMs = Date.UTC(2026, 0, 1, 9, 0, 0);
  let questState: QuestState = createInitialQuestState(startMs);

  let dayEnteredBronze: number | null = null;
  let fracDayEnteredBronze: number | null = null;
  let dayEnteredIron: number | null = null;
  let fracDayEnteredIron: number | null = null;
  let focusAtBronze: number | null = null;
  let focusAtIron: number | null = null;
  let dayMaxedIron: number | null = null;
  let dayReachedBronzeCoinCap: number | null = null;

  let peakCoinBonus = 0;
  let peakUpgradeDisc = 0;
  let peakBuildDisc = 0;
  let peakLandDisc = 0;
  let peakRecruitDisc = 0;
  let peakBuildTimeRed = 0;
  let peakUpTimeRed = 0;
  let peakExpTimeRed = 0;
  let peakActiveJobs = 4;

  let spentBuildings = 0;
  let spentLand = 0;
  let spentVillagers = 0;
  let spentEraFees = 0;

  const getLineCap = (spec: UnifiedLineSpec) => spec.buildLimitByEra[simState.era];
  const getLineMaxLv = (spec: UnifiedLineSpec) => spec.maxLevelByEra[simState.era];
  const getPlacedCount = (lineId: string) => buildings.filter((b) => b.lineId === lineId).length;
  const getTotalCrew = () =>
    1 + villagers.stone.length + villagers.bronze.length + villagers.iron.length;

  const getDwellingCapacity = () => {
    const dw = buildings.find((b) => b.lineId === 'line_dwelling' && b.remainingSeconds === 0);
    return dw ? dw.level * 2 : 0;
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

    const perLineAccum = new Map<string, Map<EffectLane, number>>();
    for (const b of buildings) {
      if (b.remainingSeconds > 0) continue;
      const spec = params.lines.find((l) => l.lineId === b.lineId)!;
      const effList: readonly LineEffectSpec[] =
        spec.effects ?? [{ lane: spec.effectLane, isPrimary: true, rateAtLevel: spec.rateAtLevel }];
      let lineMap = perLineAccum.get(spec.lineId);
      if (!lineMap) {
        lineMap = new Map<EffectLane, number>();
        perLineAccum.set(spec.lineId, lineMap);
      }
      for (const eff of effList) {
        if (eff.lane === 'VILLAGER_CAPACITY') continue;
        let sum = 0;
        for (let lv = 1; lv <= b.level; lv += 1) sum += eff.rateAtLevel(lv);
        const prev = lineMap.get(eff.lane) ?? 0;
        const next = eff.lineCap !== undefined ? Math.min(eff.lineCap, prev + sum) : prev + sum;
        lineMap.set(eff.lane, next);
      }
    }

    for (const lineMap of perLineAccum.values()) {
      for (const [lane, sum] of lineMap.entries()) {
        switch (lane) {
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
          case 'BUILD_AND_LAND_COST_DISCOUNT':
            bBuildCost += sum;
            bLandCost += sum;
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
          case 'BUILD_AND_EXPAND_TIME_REDUCTION':
            bBuildTime += sum;
            bExpTime += sum;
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

    const vCrafter = villagers.stone.filter((r) => r === 'crafter').length + 1;
    const vElder = villagers.stone.filter((r) => r === 'elder').length;
    const vWood = villagers.stone.filter((r) => r === 'woodworker').length;
    const hasCompleteTribe = vElder >= 1 && vWood >= 1 && vCrafter >= 1;

    const vMerchant = villagers.bronze.filter((r) => r === 'merchant').length;
    const vSmith = villagers.bronze.filter((r) => r === 'smith').length;
    const vMason = villagers.bronze.filter((r) => r === 'mason').length;
    const hasBronzeGuild = vMerchant >= 1 && vSmith >= 1 && vMason >= 1;

    const vBroker = villagers.iron.filter((r) => r === 'broker').length;
    const vMetal = villagers.iron.filter((r) => r === 'metallurgist').length;
    const vArch = villagers.iron.filter((r) => r === 'architect').length;
    const hasIronGuild = vBroker >= 1 && vMetal >= 1 && vArch >= 1;

    const vCoin =
      Math.min(0.4, vCrafter * 0.05) +
      (hasCompleteTribe ? 0.1 : 0) +
      Math.min(0.2, vMerchant * 0.05) +
      (hasBronzeGuild ? 0.1 : 0) +
      Math.min(0.2, vBroker * 0.05) +
      (hasIronGuild ? 0.1 : 0);

    const coinBonus = Math.min(LANE_CAPS.COIN_BONUS[simState.era], bCoin + vCoin);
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
    const timeCap = simState.era === 'IRON_AGE' && bAllTime > 0 ? LANE_CAPS.ALL_TIME_COMBINED_IRON_CAP : 0.4;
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
    peakUpgradeDisc = Math.max(peakUpgradeDisc, upgradeCostDisc);
    peakBuildDisc = Math.max(peakBuildDisc, buildCostDisc);
    peakLandDisc = Math.max(peakLandDisc, landCostDisc);
    peakRecruitDisc = Math.max(peakRecruitDisc, recruitCostDisc);
    peakBuildTimeRed = Math.max(peakBuildTimeRed, buildTimeRed);
    peakUpTimeRed = Math.max(peakUpTimeRed, upTimeRed);
    peakExpTimeRed = Math.max(peakExpTimeRed, expTimeRed);
    peakActiveJobs = Math.max(peakActiveJobs, maxActiveJobs);

    return {
      coinBonus,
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
      if (dayEnteredIron === null) {
        dayEnteredIron = day;
        fracDayEnteredIron = fracDay;
        focusAtIron = simState.totalFocusMinutes;
      }
      return true;
    }
    return false;
  };

  const tryPurchaseStep = (): boolean => {
    if (params.strategy === 'NO_INVEST') return false;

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
        : 0;
    const daysNeedForFee =
      activeFee > 0 ? Math.max(0, (activeFee - simState.coins) / estDailyIncome) : 999;

    const candidates: { score: number; cost: number; paybackDays: number; exec: () => void }[] = [];

    // 1. Dwelling
    const dwSpec = params.lines.find((l) => l.lineId === 'line_dwelling')!;
    const dw = buildings.find((b) => b.lineId === 'line_dwelling');
    if (params.strategy !== 'COIN_LANE_FIRST' || simState.era !== 'STONE_AGE') {
      if (!dw) {
        const c = applyCostDiscount(dwSpec.baseCost, lanes.buildCostDisc);
        if (simState.usedCells + 9 <= simState.unlockedCells && c <= simState.coins) {
          const score = params.strategy === 'BALANCED' ? 3.5 : 0.4;
          candidates.push({
            score,
            cost: c,
            paybackDays: simState.era === 'STONE_AGE' ? 5.5 : 4,
            exec: () => {
              simState.coins -= c;
              spentBuildings += c;
              simState.usedCells += 9;
              const idx = buildings.length;
              const dur = Math.max(60, Math.round(dwSpec.placeSeconds * (1 - lanes.buildTimeRed)));
              buildings.push({
                lineId: dwSpec.lineId,
                level: 1,
                slotIndex: 1,
                slotMult: 1,
                remainingSeconds: dur,
                upgradingTo: null,
              });
              jobs.push({
                kind: 'place',
                crew: dwSpec.placeCrew,
                remainingSeconds: dur,
                buildingIdx: idx,
              });
            },
          });
        }
      } else if (dw.remainingSeconds === 0 && !dw.upgradingTo && dw.level < getLineMaxLv(dwSpec)) {
        const cap = getDwellingCapacity();
        const totalRecruited =
          villagers.stone.length + villagers.bronze.length + villagers.iron.length;
        if (totalRecruited >= cap - 1) {
          const c = applyCostDiscount(upgradeCost(dwSpec, dw.level), lanes.upgradeCostDisc);
          if (c <= simState.coins && playerLv >= dw.level + 1) {
            const dwIdx = buildings.indexOf(dw);
            candidates.push({
              score: 0.45,
              cost: c,
              paybackDays: 6,
              exec: () => {
                simState.coins -= c;
                spentBuildings += c;
                dw.upgradingTo = dw.level + 1;
                const dur = Math.max(
                  60,
                  Math.round(computeUpgradeDuration(dw.level) * (1 - lanes.upTimeRed))
                );
                jobs.push({
                  kind: 'upgrade',
                  crew: dw.level <= 2 ? 1 : 2,
                  remainingSeconds: dur,
                  buildingIdx: dwIdx,
                  targetLevel: dw.level + 1,
                });
              },
            });
          }
        }
      }
    }

    // 2. Villagers
    const dwCap = getDwellingCapacity();
    const eraCrewLimit = simState.era === 'STONE_AGE' ? 10 : simState.era === 'BRONZE_AGE' ? 20 : 30;
    const totalPaid = villagers.stone.length + villagers.bronze.length + villagers.iron.length;
    if (totalPaid < Math.min(dwCap, eraCrewLimit)) {
      if (villagers.stone.length < 10) {
        const rc = applyCostDiscount(
          getStoneRecruitCost(villagers.stone.length, true),
          lanes.recruitCostDisc
        );
        if (rc <= simState.coins) {
          const role =
            params.strategy === 'DISCOUNT_ONLY_EXPLOIT'
              ? villagers.stone.filter((r) => r === 'elder').length < 5
                ? 'elder'
                : 'woodworker'
              : villagers.stone.filter((r) => r === 'crafter').length < 5
              ? 'crafter'
              : villagers.stone.filter((r) => r === 'elder').length < 4
              ? 'elder'
              : 'woodworker';
          const dailyGain = role === 'crafter' ? 0.05 * dailyBaseFocusC : 0.025 * dailyBaseFocusC;
          const pb = rc / Math.max(0.1, dailyGain);
          const mult = params.strategy === 'COIN_LANE_FIRST' ? 0.55 : 1.0;
          candidates.push({
            score: (1 / pb) * mult,
            cost: rc,
            paybackDays: pb,
            exec: () => {
              simState.coins -= rc;
              spentVillagers += rc;
              villagers.stone.push(role);
            },
          });
        }
      } else if (simState.era !== 'STONE_AGE' && villagers.bronze.length < 10) {
        const rc = applyCostDiscount(
          getBronzeRecruitCost(villagers.bronze.length),
          lanes.recruitCostDisc
        );
        if (rc <= simState.coins) {
          const mCnt = villagers.bronze.filter((r) => r === 'merchant').length;
          const sCnt = villagers.bronze.filter((r) => r === 'smith').length;
          const role =
            params.strategy !== 'DISCOUNT_ONLY_EXPLOIT' && mCnt < 4
              ? 'merchant'
              : sCnt < 3
              ? 'smith'
              : 'mason';
          const dailyGain = role === 'merchant' ? 0.05 * dailyBaseFocusC : 0.015 * dailyBaseFocusC;
          const pb = rc / Math.max(0.1, dailyGain);
          candidates.push({
            score: 1 / pb,
            cost: rc,
            paybackDays: pb,
            exec: () => {
              simState.coins -= rc;
              spentVillagers += rc;
              villagers.bronze.push(role);
            },
          });
        }
      } else if (simState.era === 'IRON_AGE' && villagers.iron.length < 10) {
        const rc = applyCostDiscount(
          getIronRecruitCost(villagers.iron.length),
          lanes.recruitCostDisc
        );
        if (rc <= simState.coins) {
          const bCnt = villagers.iron.filter((r) => r === 'broker').length;
          const metCnt = villagers.iron.filter((r) => r === 'metallurgist').length;
          const role =
            params.strategy !== 'DISCOUNT_ONLY_EXPLOIT' && bCnt < 4
              ? 'broker'
              : metCnt < 3
              ? 'metallurgist'
              : 'architect';
          const dailyGain = role === 'broker' ? 0.05 * dailyBaseFocusC : 0.015 * dailyBaseFocusC;
          const pb = rc / Math.max(0.1, dailyGain);
          candidates.push({
            score: 1 / pb,
            cost: rc,
            paybackDays: pb,
            exec: () => {
              simState.coins -= rc;
              spentVillagers += rc;
              villagers.iron.push(role);
            },
          });
        }
      }
    }

    // 3. Buildings
    for (const spec of params.lines) {
      if (spec.lineId === 'line_dwelling') continue;
      if (params.strategy === 'DISCOUNT_ONLY_EXPLOIT' && spec.effectLane === 'COIN_BONUS') {
        continue;
      }
      if (
        params.strategy === 'COIN_LANE_FIRST' &&
        simState.era !== 'IRON_AGE' &&
        spec.effectLane !== 'COIN_BONUS' &&
        spec.effectLane !== 'UPGRADE_COST_DISCOUNT'
      ) {
        continue;
      }

      const limit = getLineCap(spec);
      const maxLv = getLineMaxLv(spec);
      const area = spec.footprint.width * spec.footprint.height;
      const placed = getPlacedCount(spec.lineId);

      if (limit > 0 && placed < limit && getTotalCrew() >= spec.placeCrew) {
        if (simState.usedCells + area > simState.unlockedCells) {
          canAffordExpandAndQueue();
        }
        if (simState.usedCells + area <= simState.unlockedCells) {
          const nextSlot = placed + 1;
          const slotMult =
            o6Mode === 'O6_B_SLOT_SCALED' && spec.slotCostMult ? spec.slotCostMult(nextSlot) : 1;

          let startLevel = 1;
          let grossBase = Math.round(spec.baseCost * slotMult);
          if (o6Mode === 'O6_C_FLOOR_LV6' && simState.era !== 'STONE_AGE' && spec.unlockEra === 'STONE_AGE') {
            startLevel = 6;
            for (let lv = 1; lv < 6; lv += 1) grossBase += upgradeCost(spec, lv, 1);
          }

          const c = applyCostDiscount(grossBase, lanes.buildCostDisc);
          let gainRate = 0;
          for (let lv = 1; lv <= startLevel; lv += 1) gainRate += spec.rateAtLevel(lv);
          const buildDaysDelay = spec.placeSeconds / Math.max(1, dailyMins * 60);
          const pb =
            spec.effectLane === 'COIN_BONUS'
              ? c / Math.max(0.1, gainRate * dailyBaseFocusC) + buildDaysDelay
              : spec.effectLane === 'UPGRADE_COST_DISCOUNT' ||
                spec.effectLane === 'RECRUIT_COST_DISCOUNT'
              ? Math.max(3, c / 12)
              : simState.era === 'IRON_AGE'
              ? 10
              : 18;

          if (c <= simState.coins) {
            const stratBias =
              spec.effectLane === 'COIN_BONUS'
                ? 1.4
                : params.strategy === 'BALANCED' && spec.effectLane === 'UPGRADE_COST_DISCOUNT'
                ? 1.25
                : 0.7;
            candidates.push({
              score: (1 / Math.max(0.2, pb)) * stratBias,
              cost: c,
              paybackDays: pb,
              exec: () => {
                simState.coins -= c;
                spentBuildings += c;
                simState.usedCells += area;
                const dur =
                  spec.placeSeconds === 0
                    ? 0
                    : Math.max(60, Math.round(spec.placeSeconds * (1 - lanes.buildTimeRed)));
                const idx = buildings.length;
                buildings.push({
                  lineId: spec.lineId,
                  level: startLevel,
                  slotIndex: nextSlot,
                  slotMult,
                  remainingSeconds: dur,
                  upgradingTo: null,
                });
                if (dur > 0) {
                  jobs.push({
                    kind: 'place',
                    crew: spec.placeCrew,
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
          simState.era !== 'IRON_AGE' &&
          spec.effectLane !== 'COIN_BONUS' &&
          spec.effectLane !== 'UPGRADE_COST_DISCOUNT' &&
          b.level >= 3 &&
          params.strategy !== 'DISCOUNT_ONLY_EXPLOIT'
        ) {
          continue;
        }
        const nextLv = b.level + 1;
        const c = applyCostDiscount(upgradeCost(spec, b.level, b.slotMult), lanes.upgradeCostDisc);
        const r = spec.rateAtLevel(nextLv);
        const pb =
          spec.effectLane === 'COIN_BONUS'
            ? c / Math.max(0.1, r * dailyBaseFocusC)
            : spec.effectLane === 'UPGRADE_COST_DISCOUNT'
            ? Math.max(4, c / 10)
            : simState.era === 'IRON_AGE'
            ? 12
            : 25;

        if (c <= simState.coins) {
          const stratBias =
            spec.effectLane === 'COIN_BONUS'
              ? 1.4
              : params.strategy === 'BALANCED' && spec.effectLane === 'UPGRADE_COST_DISCOUNT'
              ? 1.2
              : 0.6;
          candidates.push({
            score: (1 / Math.max(0.2, pb)) * stratBias,
            cost: c,
            paybackDays: pb,
            exec: () => {
              simState.coins -= c;
              spentBuildings += c;
              b.upgradingTo = nextLv;
              const dur = Math.max(
                60,
                Math.round(computeUpgradeDuration(b.level) * (1 - lanes.upTimeRed))
              );
              jobs.push({
                kind: 'upgrade',
                crew: b.level <= 2 ? 1 : 2,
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

    // Payback-horizon check in Stone & Bronze
    const horizonMult =
      params.strategy === 'PAYBACK_GREEDY'
        ? 0.72
        : params.strategy === 'COIN_LANE_FIRST'
        ? 0.78
        : params.strategy === 'BALANCED'
        ? 0.88
        : 999;

    if (simState.era !== 'IRON_AGE' && params.strategy !== 'DISCOUNT_ONLY_EXPLOIT') {
      if (best.paybackDays > daysNeedForFee * horizonMult) {
        return false;
      }
      if (
        params.stopInvestDaysBeforeGoal !== undefined &&
        daysNeedForFee <= params.stopInvestDaysBeforeGoal
      ) {
        return false;
      }
    }

    best.exec();
    return true;
  };

  for (let day = 1; day <= maxDays; day += 1) {
    const dayMs = startMs + (day - 1) * 86_400_000;
    questState = rolloverQuestState(questState, dayMs);

    const sessionsToday =
      params.questOnlyDailyMinutes !== undefined
        ? [params.questOnlyDailyMinutes]
        : params.dailySessions;

    for (let s = 0; s < sessionsToday.length; s += 1) {
      const fracDay = Number((day - 1 + (s + 1) / sessionsToday.length).toFixed(2));

      // Pre-session purchase & construction queuing
      if (params.questOnlyDailyMinutes === undefined) {
        for (let step = 0; step < 15; step += 1) {
          if (tryAdvanceEra(day, fracDay)) continue;
          if (!tryPurchaseStep()) break;
        }
      }

      const mins = sessionsToday[s];
      const lanes = getLanes();
      const rw = rewardEngine.calculateReward({
        mode,
        status: 'COMPLETED',
        targetMinutes: mins,
        actualFocusMinutes: mins,
        coinBonuses: [{ id: 'era2_total', source: 'BUILDING', rate: lanes.coinBonus }],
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
      tryAdvanceEra(day, fracDay);

      if (
        simState.era === 'BRONZE_AGE' &&
        dayReachedBronzeCoinCap === null &&
        getLanes().coinBonus >= LANE_CAPS.COIN_BONUS.BRONZE_AGE - 0.001
      ) {
        dayReachedBronzeCoinCap = day;
      }
    }

    if (simState.era === 'IRON_AGE' && dayMaxedIron === null) {
      const allLinesMaxed = params.lines.every((spec) => {
        const list = buildings.filter((b) => b.lineId === spec.lineId && b.remainingSeconds === 0);
        return (
          list.length === spec.buildLimitByEra.IRON_AGE &&
          list.every((b) => b.level === spec.maxLevelByEra.IRON_AGE)
        );
      });
      if (allLinesMaxed && villagers.iron.length === 10) {
        dayMaxedIron = day;
      }
    }
  }

  return {
    dayEnteredBronze,
    fracDayEnteredBronze,
    dayEnteredIron,
    fracDayEnteredIron,
    focusAtBronze,
    focusAtIron,
    dayMaxedIron,
    dayReachedBronzeCoinCap,
    finalEra: simState.era,
    finalLevel: calculatePlayerLevel(simState.totalXP),
    finalCoins: Math.round(simState.coins),
    totalCoinsEarned: Math.round(simState.totalCoinsEarned),
    totalFocusMinutes: simState.totalFocusMinutes,
    usedCells: simState.usedCells,
    unlockedCells: simState.unlockedCells,
    chunks: simState.chunks,
    peakCoinBonus,
    peakUpgradeDisc,
    peakBuildDisc,
    peakLandDisc,
    peakRecruitDisc,
    peakBuildTimeRed,
    peakUpTimeRed,
    peakExpTimeRed,
    peakActiveJobs,
    spentBuildings,
    spentLand,
    spentVillagers,
    spentEraFees,
  };
}

function summarizeLines(title: string, lines: readonly UnifiedLineSpec[]) {
  console.log(`\n=== ${title} ===`);
  let totalCells = 0;
  let totalPlace = 0;
  let totalUpg = 0;
  for (const spec of lines) {
    const lim = spec.buildLimitByEra.IRON_AGE;
    const maxLv = spec.maxLevelByEra.IRON_AGE;
    const cells = lim * spec.footprint.width * spec.footprint.height;
    totalCells += cells;
    let sumUnits = 0;
    let placeSum = 0;
    for (let u = 1; u <= lim; u += 1) {
      const sm = spec.slotCostMult ? spec.slotCostMult(u) : 1;
      const pCost = Math.round(spec.baseCost * sm);
      placeSum += pCost;
      let uCost = pCost;
      for (let lv = 1; lv < maxLv; lv += 1) uCost += upgradeCost(spec, lv, sm);
      sumUnits += uCost;
    }
    totalPlace += placeSum;
    totalUpg += sumUnits - placeSum;
    console.log(
      `  ${spec.lineId.padEnd(16)} | ${spec.footprint.width}x${spec.footprint.height} | lim=${spec.buildLimitByEra.STONE_AGE}/${spec.buildLimitByEra.BRONZE_AGE}/${lim} | maxLv=${maxLv} | all=${sumUnits}C | cells=${cells}`
    );
  }
  console.log(
    `  TOTAL_CELLS=${totalCells} | PLACE_GROSS=${totalPlace}C | UPGRADE_GROSS=${totalUpg}C | ALL_GROSS=${totalPlace + totalUpg}C`
  );
  return { totalCells, totalPlace, totalUpg };
}

function printB1Strategies() {
  const profiles = [
    { label: '1h/d [60]', sessions: [60] },
    { label: '2h/d [60,60]', sessions: [60, 60] },
    { label: '4h/d [60x4]', sessions: [60, 60, 60, 60] },
  ];
  const strategies: readonly StrategyId[] = [
    'NO_INVEST',
    'PAYBACK_GREEDY',
    'COIN_LANE_FIRST',
    'BALANCED',
    'DISCOUNT_ONLY_EXPLOIT',
  ];

  for (const cfg of [
    {
      title: 'B1 BEFORE (ERA-2b) — Medium: S->B 2,200C/480m, B->I 12,000C/2,100m (+10%/lv Lv1-3 broken curve)',
      preset: ERA2B_PROPOSED_PRESETS[1],
      lines: ERA2B_PROPOSED_LINES,
      o6Mode: 'O6_B_SLOT_SCALED' as O6Mode,
    },
    {
      title: 'B1 AFTER (ERA-2c) — Medium: S->B 2,200C/480m, B->I 12,000C/2,100m (Smooth + Multi-Effect)',
      preset: ERA2B_PROPOSED_PRESETS[1],
      lines: ERA2C_PROPOSED_LINES,
      o6Mode: 'O6_B_SLOT_SCALED' as O6Mode,
    },
  ]) {
    console.log(`\n=== ${cfg.title} ===`);
    for (const p of profiles) {
      console.log(`  Profile ${p.label}:`);
      let noS = 999;
      let noBdur = 999;
      let optS = 999;
      let optStratS = '';
      let optBdur = 999;
      let optStratB = '';
      let optFocusS = 0;
      let optFocusI = 0;
      let optTotalI = 999;

      for (const strat of strategies) {
        const res = runSimulation({
          dailySessions: p.sessions,
          preset: cfg.preset,
          lines: cfg.lines,
          strategy: strat,
          o6Mode: cfg.o6Mode,
        });
        const bDur =
          res.dayEnteredIron && res.dayEnteredBronze
            ? res.dayEnteredIron - res.dayEnteredBronze
            : null;
        if (strat === 'NO_INVEST') {
          noS = res.dayEnteredBronze ?? 999;
          noBdur = bDur ?? 999;
        } else if (strat !== 'DISCOUNT_ONLY_EXPLOIT') {
          if (res.dayEnteredBronze !== null && res.dayEnteredBronze < optS) {
            optS = res.dayEnteredBronze;
            optStratS = strat;
            optFocusS = res.focusAtBronze ?? 0;
          }
          if (bDur !== null && (bDur < optBdur || (bDur === optBdur && (res.dayEnteredIron ?? 999) < optTotalI))) {
            optBdur = bDur;
            optStratB = strat;
            optTotalI = res.dayEnteredIron ?? 999;
            optFocusI = res.focusAtIron ?? 0;
          }
        }
        console.log(
          `    ${strat.padEnd(22)} | S->B: d${res.dayEnteredBronze ?? '-'} (${res.fracDayEnteredBronze ?? '-'}d, ${res.focusAtBronze ?? '-'}m) | B->I: d${res.dayEnteredIron ?? '-'} (dur=${bDur ?? '-'}d, ${res.focusAtIron ?? '-'}m) | IronMax: d${res.dayMaxedIron ?? '-'} | PeakCB=+${(res.peakCoinBonus * 100).toFixed(0)}% | Caps[U${(res.peakUpgradeDisc * 100).toFixed(0)} B${(res.peakBuildDisc * 100).toFixed(0)} L${(res.peakLandDisc * 100).toFixed(0)} R${(res.peakRecruitDisc * 100).toFixed(0)} BT${(res.peakBuildTimeRed * 100).toFixed(0)} UT${(res.peakUpTimeRed * 100).toFixed(0)} ET${(res.peakExpTimeRed * 100).toFixed(0)}]`
        );
      }
      const sGain = (((noS - optS) / noS) * 100).toFixed(1);
      const bGain = (((noBdur - optBdur) / noBdur) * 100).toFixed(1);
      console.log(
        `    => OPTIMAL_S->B = d${optS} (${optStratS}, ${optFocusS}m) vs NO_INVEST d${noS} => ${sGain}% faster`
      );
      console.log(
        `    => OPTIMAL_B->I = d${optTotalI} (Bronze dur=${optBdur}d, ${optStratB}, ${optFocusI}m) vs NO_INVEST dur=${noBdur}d => ${bGain}% faster`
      );
    }
  }
}

function printB2AntiSkip() {
  console.log('\n=== B2 KIEM TRA ANTI-SKIP (QUEST-ONLY / MINIMAL FOCUS HOPPER — ERA-2c 480m/2100m) ===');
  for (const [label, dailyMin] of [
    ['5m/d Countdown + Real Quests', 5],
    ['10m/d Countdown + Real Quests', 10],
    ['15m/d Countdown + Real Quests', 15],
    ['25m/d Countdown + Real Quests', 25],
  ] as const) {
    const res = runSimulation({
      dailySessions: [dailyMin],
      preset: ERA2B_PROPOSED_PRESETS[1],
      lines: ERA2C_PROPOSED_LINES,
      strategy: 'NO_INVEST',
      questOnlyDailyMinutes: dailyMin,
      maxDays: 400,
    });
    console.log(
      `  ${label.padEnd(32)} | ERA-2c (480m/2100m): S->B d${res.dayEnteredBronze ?? '>400'} (${res.focusAtBronze ?? '-'}m), B->I d${res.dayEnteredIron ?? '>400'} (${res.focusAtIron ?? '-'}m)`
    );
  }
  for (const m of [5, 10] as const) {
    const cpd = m * 1.5 + 40 + 150 / 7;
    const daysCoinsS = Math.ceil(2200 / cpd);
    const daysFocusS = Math.ceil(480 / m);
    const daysCoinsI = Math.ceil((2200 + 12000) / cpd);
    const daysFocusI = Math.ceil(2100 / m);
    console.log(
      `  [Worst-Case Max Quest ${cpd.toFixed(1)}C/d @ ${m}m/d]: Coins S->B in d${daysCoinsS} (${daysCoinsS * m}m < 480m => BLOCKED -> d${daysFocusS}); B->I in d${daysCoinsI} (${daysCoinsI * m}m vs 2100m => ${daysCoinsI * m < 2100 ? `BLOCKED -> d${daysFocusI}` : 'focus met'})`
    );
  }
}

function printQ2CurveCheck() {
  console.log('\n=== Q2 KIEM TRA DUONG CONG MUOT & TANG DAN (ERA-2c) ===');
  for (const sp of ERA2C_PROPOSED_LINES) {
    const maxLv = sp.maxLevelByEra.IRON_AGE;
    const effs = sp.effects ?? [{ lane: sp.effectLane, isPrimary: true, rateAtLevel: sp.rateAtLevel }];
    for (const eff of effs) {
      let minR = Infinity;
      let maxR = 0;
      let maxRatio = 1;
      let monotonic = true;
      let hasZero = false;
      const vals: number[] = [];
      for (let lv = 1; lv <= maxLv; lv += 1) {
        const r = eff.rateAtLevel(lv);
        vals.push(r);
        if (r <= 0) hasZero = true;
        minR = Math.min(minR, r);
        maxR = Math.max(maxR, r);
        if (lv > 1) {
          const prev = eff.rateAtLevel(lv - 1);
          if (r < prev - 1e-9) monotonic = false;
          if (prev > 0) maxRatio = Math.max(maxRatio, r / prev);
        }
      }
      const isCount = eff.lane === 'VILLAGER_CAPACITY' || eff.lane === 'ACTIVE_JOB_SLOTS';
      console.log(
        `  ${sp.lineId.padEnd(16)} | ${eff.isPrimary ? 'PRI' : 'SEC'} ${eff.lane.padEnd(28)} | lv1=${isCount ? vals[0] : `${(vals[0] * 100).toFixed(2)}%`} -> lv${maxLv}=${isCount ? vals[maxLv - 1] : `${(vals[maxLv - 1] * 100).toFixed(2)}%`} | mono=${monotonic ? 'YES' : 'NO'} | zero=${hasZero ? 'YES' : 'NO'} | maxStep=${maxRatio.toFixed(2)}x`
      );
    }
  }

  console.log('\n  -- Bang chi tiet line_provisions Lv.1..15 (ERA-2b vs ERA-2c) --');
  let cum2b = 0;
  let cum2c = 0;
  const prov2b = ERA2B_PROPOSED_LINES[0];
  const prov2c = ERA2C_PROPOSED_LINES[0];
  for (let lv = 1; lv <= 15; lv += 1) {
    const r2b = prov2b.rateAtLevel(lv);
    const r2c = prov2c.rateAtLevel(lv);
    cum2b += r2b;
    cum2c += r2c;
    const prev2c = lv > 1 ? prov2c.rateAtLevel(lv - 1) : r2c;
    const cost1 = lv === 1 ? prov2c.baseCost : upgradeCost(prov2c, lv - 1, 1);
    console.log(
      `    Lv.${String(lv).padStart(2)}: 2b=+${(r2b * 100).toFixed(1)}% (cum +${(cum2b * 100).toFixed(1)}%) | 2c=+${(r2c * 100).toFixed(1)}% (cum +${(cum2c * 100).toFixed(1)}%, step=${(r2c / prev2c).toFixed(2)}x, baseCost1=${cost1}C)`
    );
  }
}

function printEra2cMultiEffectAndB3B4Audit() {
  console.log('\n=== B3 + B4 KIEM TOAN GIA TRI TONG HOP NHIEU HIEU UNG (ERA-2c) ===');
  const baseLand5 =
    getExpansionCost(1) + getExpansionCost(2) + getExpansionCost(3) + getExpansionCost(4) + getExpansionCost(5);
  let vBronze = 0;
  let vIron = 0;
  for (let i = 0; i < 10; i += 1) {
    vBronze += getBronzeRecruitCost(i);
    vIron += getIronRecruitCost(i);
  }
  const vRecruitTarget = vBronze + vIron; // 9,826C

  let totalPlace = 0;
  let totalUpg = 0;
  let ironUpg = 0;
  let totalPlaceS = 0;
  let totalUpgS = 0;
  let ironJobsS = 0;
  for (const sp of ERA2C_PROPOSED_LINES) {
    const lim = sp.buildLimitByEra.IRON_AGE;
    const maxLv = sp.maxLevelByEra.IRON_AGE;
    for (let u = 1; u <= lim; u += 1) {
      const sm = sp.slotCostMult ? sp.slotCostMult(u) : 1;
      totalPlace += Math.round(sp.baseCost * sm);
      totalPlaceS += sp.placeSeconds;
      for (let lv = 1; lv < maxLv; lv += 1) {
        const uc = upgradeCost(sp, lv, sm);
        totalUpg += uc;
        const dur = computeUpgradeDuration(lv);
        totalUpgS += dur;
        const inIron =
          (sp.unlockEra === 'STONE_AGE' && lv >= 10) ||
          (sp.unlockEra === 'BRONZE_AGE' && lv >= 5) ||
          sp.unlockEra === 'IRON_AGE';
        if (inIron) {
          ironUpg += uc;
          ironJobsS += dur;
        }
      }
    }
    if (sp.unlockEra === 'IRON_AGE') ironJobsS += sp.placeSeconds * lim;
  }
  const expandTotalS = 5 * 3600; // k=1..5

  console.log(
    `  Targets (all 104 cells): place=${totalPlace}C, upg=${totalUpg}C (IronUpg=${ironUpg}C), land5=${baseLand5}C, recruitB+I=${vRecruitTarget}C`
  );
  console.log(
    `  Time targets: place=${Math.round(totalPlaceS / 60)}m (${(totalPlaceS / 3600).toFixed(1)}h), upg=${Math.round(totalUpgS / 60)}m (${(totalUpgS / 3600).toFixed(1)}h), expand5=${Math.round(expandTotalS / 60)}m, ironJobs=${Math.round(ironJobsS / 3600)}h\n`
  );

  const laneTotals = new Map<EffectLane, number>();
  for (const sp of ERA2C_PROPOSED_LINES) {
    const lim = sp.buildLimitByEra.IRON_AGE;
    const maxLv = sp.maxLevelByEra.IRON_AGE;
    let costAll = 0;
    let costOne = 0;
    for (let u = 1; u <= lim; u += 1) {
      const sm = sp.slotCostMult ? sp.slotCostMult(u) : 1;
      const p = Math.round(sp.baseCost * sm);
      costAll += p;
      if (u === 1) costOne += p;
      for (let lv = 1; lv < maxLv; lv += 1) {
        const uc = upgradeCost(sp, lv, sm);
        costAll += uc;
        if (u === 1) costOne += uc;
      }
    }

    let coinsValueAll = 0;
    let timeSavedMinsAll = 0;
    const effParts: string[] = [];
    for (const eff of sp.effects ?? []) {
      let sumOne = 0;
      for (let lv = 1; lv <= maxLv; lv += 1) sumOne += eff.rateAtLevel(lv);
      const rawAll = sumOne * lim;
      const effAll = eff.lineCap !== undefined ? Math.min(eff.lineCap, rawAll) : rawAll;
      laneTotals.set(eff.lane, (laneTotals.get(eff.lane) ?? 0) + effAll);

      let effCoins = 0;
      let effMins = 0;
      if (eff.lane === 'COIN_BONUS') {
        // Direct income: over 30d @ 2h/d (252 base C/d), capped at +350%
        effCoins = Math.round(252 * 30 * Math.min(3.5, effAll));
      } else if (eff.lane === 'UPGRADE_COST_DISCOUNT') {
        effCoins = Math.round(totalUpg * Math.min(0.25, effAll));
      } else if (eff.lane === 'IRON_HEAVY_UPGRADE_DISCOUNT') {
        effCoins = Math.round(ironUpg * Math.min(0.1, effAll));
      } else if (eff.lane === 'BUILD_COST_DISCOUNT') {
        effCoins = Math.round(totalPlace * Math.min(0.2, effAll));
      } else if (eff.lane === 'LAND_COST_DISCOUNT') {
        effCoins = Math.round(baseLand5 * Math.min(0.25, effAll));
      } else if (eff.lane === 'RECRUIT_COST_DISCOUNT') {
        effCoins = Math.round(vRecruitTarget * Math.min(0.2, effAll));
      } else if (eff.lane === 'BUILD_TIME_REDUCTION') {
        effMins = Math.round((totalPlaceS * Math.min(0.25, effAll)) / 60);
      } else if (eff.lane === 'UPGRADE_TIME_REDUCTION') {
        effMins = Math.round((totalUpgS * Math.min(0.25, effAll)) / 60);
      } else if (eff.lane === 'EXPAND_TIME_REDUCTION') {
        effMins = Math.round((expandTotalS * Math.min(0.25, effAll)) / 60);
      } else if (eff.lane === 'ALL_JOB_TIME_REDUCTION') {
        effMins = Math.round((ironJobsS * effAll) / 60);
      }
      coinsValueAll += effCoins;
      timeSavedMinsAll += effMins;
      const pctStr =
        eff.lane === 'VILLAGER_CAPACITY' || eff.lane === 'ACTIVE_JOB_SLOTS'
          ? `+${effAll}`
          : `${(effAll * 100).toFixed(1)}%`;
      effParts.push(
        `${eff.isPrimary ? '*' : ''}${eff.lane}:${pctStr}(${effCoins > 0 ? `${effCoins}C` : `${effMins}m`})`
      );
    }
    const netAll = coinsValueAll - costAll;
    const buildSelfM = Math.round((sp.placeSeconds * lim) / 60);
    console.log(
      `  ${sp.lineId.padEnd(16)} | 1u=${String(costOne).padStart(5)}C all(${lim}u)=${String(costAll).padStart(5)}C | coinGain=${String(coinsValueAll).padStart(5)}C net=${netAll >= 0 ? '+' : ''}${netAll}C | timeSaved=${timeSavedMinsAll}m (${(timeSavedMinsAll / 60).toFixed(1)} sessions 60m vs self=${buildSelfM}m)`
    );
    console.log(`     -> ${effParts.join(' | ')}`);
  }

  console.log('\n  -- Kiem tra cong don Lane Building Sub-Caps (ERA-2c Max 104 cells) --');
  for (const [lane, rawSum] of laneTotals.entries()) {
    const bCap =
      lane === 'COIN_BONUS'
        ? 3.5
        : lane === 'UPGRADE_COST_DISCOUNT' ||
          lane === 'LAND_COST_DISCOUNT' ||
          lane === 'BUILD_TIME_REDUCTION' ||
          lane === 'UPGRADE_TIME_REDUCTION' ||
          lane === 'EXPAND_TIME_REDUCTION'
        ? 0.25
        : lane === 'BUILD_COST_DISCOUNT' || lane === 'RECRUIT_COST_DISCOUNT'
        ? 0.2
        : lane === 'IRON_HEAVY_UPGRADE_DISCOUNT'
        ? 0.1
        : lane === 'ALL_JOB_TIME_REDUCTION'
        ? 0.15
        : 999;
    const isCount = lane === 'VILLAGER_CAPACITY' || lane === 'ACTIVE_JOB_SLOTS';
    console.log(
      `    ${lane.padEnd(28)}: rawAllLines=${isCount ? rawSum : `${(rawSum * 100).toFixed(1)}%`} | buildingCap=${isCount ? bCap : `${(bCap * 100).toFixed(0)}%`} | clamped=${isCount ? rawSum : `${(Math.min(bCap, rawSum) * 100).toFixed(1)}%`}`
    );
  }
}

function printB5O6Audit() {
  console.log('\n=== B5 KIEM TOAN O6-B SLOT-SCALED TREN ERA-2c ===');
  const p = ERA2C_PROPOSED_LINES[0];
  const raw1 = p.baseCost;
  let raw1to5 = raw1;
  for (let lv = 1; lv < 5; lv += 1) raw1to5 += upgradeCost(p, lv, 1);
  const upg5to6 = upgradeCost(p, 5, 1);
  const stoneGain = PROVISIONS_CURVE.slice(0, 5).reduce((a, b) => a + b, 0) * 100; // +35.5%
  const lv6Gain = PROVISIONS_CURVE[5] * 100; // +7.5%
  console.log(
    `  ERA-2c slot #5 (base=${raw1}C, mult=${p.mult}): raw Lv.1=${raw1}C (+${(PROVISIONS_CURVE[0] * 100).toFixed(1)}%, ${(raw1 / (PROVISIONS_CURVE[0] * 100)).toFixed(2)} C/+1%), Lv.1->5=${raw1to5}C (+${stoneGain.toFixed(1)}%, ${(raw1to5 / stoneGain).toFixed(2)} C/+1%) vs Lv.5->6=${upg5to6}C (+${lv6Gain.toFixed(1)}%, ${(upg5to6 / lv6Gain).toFixed(2)} C/+1%)`
  );
  console.log(
    `  Slot-Scaled #5 (x4 = ${raw1 * 4}C): Lv.1=${raw1 * 4}C (${((raw1 * 4) / (PROVISIONS_CURVE[0] * 100)).toFixed(2)} C/+1%), Lv.1->5=${raw1to5 * 4}C (${((raw1to5 * 4) / stoneGain).toFixed(2)} C/+1%) vs Lv.5->6=${upg5to6}C (${(upg5to6 / lv6Gain).toFixed(2)} C/+1%)`
  );

  for (const mode of ['O6_B_RAW', 'O6_B_SLOT_SCALED', 'O6_C_FLOOR_LV6'] as const) {
    const res = runSimulation({
      dailySessions: [60, 60],
      preset: ERA2B_PROPOSED_PRESETS[1],
      lines: ERA2C_PROPOSED_LINES,
      strategy: 'COIN_LANE_FIRST',
      o6Mode: mode,
    });
    console.log(
      `  2h/d COIN_LANE_FIRST | ${mode.padEnd(18)} | S->B: d${res.dayEnteredBronze} | B->I: d${res.dayEnteredIron} | PeakCB: +${(res.peakCoinBonus * 100).toFixed(0)}% | Cap +250%: ${res.dayReachedBronzeCoinCap ? `d${res.dayReachedBronzeCoinCap}` : 'after B->I'} | IronMax: d${res.dayMaxedIron ?? '-'}`
    );
  }
}

function main() {
  summarizeLines('TONG HOP 10 DONG — ERA-2b (#10 = line_guildhouse 3x3)', ERA2B_PROPOSED_LINES);
  summarizeLines('TONG HOP 10 DONG — ERA-2c (#10 = line_guildhouse 3x3, Multi-Effect)', ERA2C_PROPOSED_LINES);
  printQ2CurveCheck();
  printB1Strategies();
  printB2AntiSkip();
  printEra2cMultiEffectAndB3B4Audit();
  printB5O6Audit();
}

main();

