/**
 * Guided Tutorial Step Catalog & Dynamic Economy Helpers (P8.14 — Option A).
 *
 * Strictly reads all costs, unlock thresholds, upgrade costs, and rewards from
 * real Focus Quest game catalogs/engines (zero hardcoded duplicates).
 */

import {
  calculateGrossPlacementCost,
  calculateUpgradeCost,
  getBuildingDefinition,
  getPlacementStartLevel,
} from '../civilization/buildingCatalog.ts';
import { CivilizationEra } from '../civilization/buildingTypes.ts';
import { applyCostDiscount } from '../civilization/villagerBuffs.ts';
import { RewardEngine } from '../reward/rewardEngine.ts';
import {
  TutorialDynamicValues,
  TutorialStepDefinition,
  TutorialStepId,
} from './tutorialTypes.ts';

export const TUTORIAL_CAMPFIRE_DEF_ID = 'line_hearth';
export const TUTORIAL_STANDING_STONE_DEF_ID = 'line_monument';
export const TUTORIAL_ROCK_SHELTER_DEF_ID = 'line_dwelling';
export const TUTORIAL_SUGGESTED_FOCUS_MINUTES = 5;

export const TUTORIAL_STEPS: readonly TutorialStepDefinition[] = Object.freeze([
  // Chapter 1: Welcome & Overview
  {
    id: 'c1_welcome',
    order: 1,
    chapter: 1,
    defaultTarget: null,
    requiresInteraction: false,
    preferredTab: 'map',
  },
  {
    id: 'c1_header_stats',
    order: 2,
    chapter: 1,
    defaultTarget: 'header-stats-row',
    requiresInteraction: false,
    preferredTab: 'map',
  },
  {
    id: 'c1_shop_preview',
    order: 3,
    chapter: 1,
    defaultTarget: 'civ-shop-btn',
    requiresInteraction: true,
    preferredTab: 'map',
  },
  {
    id: 'c1_nav_focus',
    order: 4,
    chapter: 1,
    defaultTarget: 'nav-focus',
    requiresInteraction: true,
    preferredTab: 'map',
  },

  // Chapter 2: First Focus Session
  {
    id: 'c2_focus_setup',
    order: 5,
    chapter: 2,
    defaultTarget: 'focus-duration-picker',
    requiresInteraction: false,
    preferredTab: 'focus',
  },
  {
    id: 'c2_active_profiles',
    order: 6,
    chapter: 2,
    defaultTarget: 'profile-sheet-overview',
    requiresInteraction: false,
    preferredTab: 'focus',
  },
  {
    id: 'c2_start_focus',
    order: 7,
    chapter: 2,
    defaultTarget: 'focus-start-btn',
    requiresInteraction: true,
    preferredTab: 'focus',
  },
  {
    id: 'c2_running_overview',
    order: 8,
    chapter: 2,
    defaultTarget: 'focus-running-timer',
    requiresInteraction: false,
    preferredTab: 'focus',
  },
  {
    id: 'c2_finish_session',
    order: 9,
    chapter: 2,
    defaultTarget: 'focus-outcome-exit-btn',
    requiresInteraction: true,
    preferredTab: 'focus',
  },
  {
    id: 'c2_map_coins',
    order: 10,
    chapter: 2,
    defaultTarget: 'header-coin-chip',
    requiresInteraction: false,
    preferredTab: 'map',
  },

  // Chapter 3: Build & Upgrade (Campfire + Next Goals)
  {
    id: 'c3_reopen_shop',
    order: 11,
    chapter: 3,
    defaultTarget: 'civ-shop-btn',
    requiresInteraction: true,
    preferredTab: 'map',
  },
  {
    id: 'c3_buy_campfire',
    order: 12,
    chapter: 3,
    defaultTarget: 'shop-buy-line_hearth',
    requiresInteraction: true,
    preferredTab: 'map',
  },
  {
    id: 'c3_repeat_loop',
    order: 13,
    chapter: 3,
    defaultTarget: 'civ-era-badge-btn',
    requiresInteraction: false,
    preferredTab: 'map',
  },
  {
    id: 'c3_next_goals',
    order: 14,
    chapter: 3,
    defaultTarget: null,
    requiresInteraction: false,
    preferredTab: 'map',
  },
  {
    id: 'c3_select_campfire',
    order: 15,
    chapter: 3,
    defaultTarget: 'map-building-campfire',
    requiresInteraction: true,
    preferredTab: 'map',
  },
  {
    id: 'c3_building_actions',
    order: 16,
    chapter: 3,
    defaultTarget: 'building-details-actions',
    requiresInteraction: false,
    preferredTab: 'map',
  },
  {
    id: 'c3_upgrade_cost',
    order: 17,
    chapter: 3,
    defaultTarget: 'building-details-upgrade',
    requiresInteraction: false,
    preferredTab: 'map',
  },

  // Chapter 4: Quests, Awards & Settings
  {
    id: 'c4_quests',
    order: 18,
    chapter: 4,
    defaultTarget: 'nav-quests',
    requiresInteraction: false,
    preferredTab: 'quests',
  },
  {
    id: 'c4_awards_settings',
    order: 19,
    chapter: 4,
    defaultTarget: 'nav-awards',
    requiresInteraction: false,
  },
]);

export const TUTORIAL_STEP_ORDER: readonly TutorialStepId[] = Object.freeze(
  TUTORIAL_STEPS.map((s) => s.id)
);

const STEP_MAP: ReadonlyMap<TutorialStepId, TutorialStepDefinition> = new Map(
  TUTORIAL_STEPS.map((step) => [step.id, step])
);

export function getTutorialStepDefinition(stepId: TutorialStepId): TutorialStepDefinition {
  return STEP_MAP.get(stepId) ?? TUTORIAL_STEPS[0];
}

export function isValidTutorialStepId(value: unknown): value is TutorialStepId {
  return typeof value === 'string' && STEP_MAP.has(value as TutorialStepId);
}

export function getNextTutorialStepId(stepId: TutorialStepId): TutorialStepId | null {
  const idx = TUTORIAL_STEP_ORDER.indexOf(stepId);
  if (idx < 0 || idx >= TUTORIAL_STEP_ORDER.length - 1) return null;
  return TUTORIAL_STEP_ORDER[idx + 1];
}

export function getPreviousTutorialStepId(stepId: TutorialStepId): TutorialStepId | null {
  const idx = TUTORIAL_STEP_ORDER.indexOf(stepId);
  if (idx <= 0) return null;
  return TUTORIAL_STEP_ORDER[idx - 1];
}

export interface TutorialDynamicValuesOptions {
  readonly coinBonusRate?: number;
  readonly buildCostDiscountRate?: number;
  readonly playerCoins?: number;
  readonly era?: CivilizationEra;
}

/**
 * Computes the minimum Countdown session duration (in 5m steps starting from 5m)
 * needed so earned Coins + currentCoins reaches targetCoins under real RewardEngine rules.
 */
export function computeSuggestedTutorialFocusMinutes(params: {
  readonly targetCoins: number;
  readonly currentCoins: number;
  readonly coinBonusRate?: number;
}): number {
  const safeTarget =
    typeof params.targetCoins === 'number' && Number.isFinite(params.targetCoins)
      ? Math.max(0, params.targetCoins)
      : 6;
  const safeCurrent =
    typeof params.currentCoins === 'number' && Number.isFinite(params.currentCoins)
      ? Math.max(0, params.currentCoins)
      : 0;
  const shortfall = Math.max(0, safeTarget - safeCurrent);
  if (shortfall <= 0) {
    return TUTORIAL_SUGGESTED_FOCUS_MINUTES;
  }

  const safeBonus =
    typeof params.coinBonusRate === 'number' &&
    Number.isFinite(params.coinBonusRate) &&
    params.coinBonusRate > 0
      ? params.coinBonusRate
      : 0;
  const coinBonuses =
    safeBonus > 0
      ? [{ id: 'tutorial-civ-bonus', source: 'OTHER' as const, rate: safeBonus }]
      : undefined;
  const rewardEngine = new RewardEngine();

  for (let minutes = TUTORIAL_SUGGESTED_FOCUS_MINUTES; minutes <= 180; minutes += 5) {
    const reward = rewardEngine.calculateReward({
      mode: 'COUNTDOWN',
      status: 'COMPLETED',
      targetMinutes: minutes,
      actualFocusMinutes: minutes,
      coinBonuses,
    });
    if (reward.coinsEarned + 1e-9 >= shortfall) {
      return minutes;
    }
  }
  return 180;
}

/**
 * Dynamically computes exact tutorial display values directly from buildingCatalog,
 * active civilization bonuses/discounts, and RewardEngine so tutorial numbers always
 * match the live Timer / Outcome / Shop screens.
 */
export function getTutorialDynamicValues(
  options: TutorialDynamicValuesOptions = {}
): TutorialDynamicValues {
  const campfire = getBuildingDefinition(TUTORIAL_CAMPFIRE_DEF_ID);
  const standingStone = getBuildingDefinition(TUTORIAL_STANDING_STONE_DEF_ID);
  const rockShelter = getBuildingDefinition(TUTORIAL_ROCK_SHELTER_DEF_ID);

  const coinBonusRate =
    typeof options.coinBonusRate === 'number' &&
    Number.isFinite(options.coinBonusRate) &&
    options.coinBonusRate > 0
      ? options.coinBonusRate
      : 0;
  const buildCostDiscountRate =
    typeof options.buildCostDiscountRate === 'number' &&
    Number.isFinite(options.buildCostDiscountRate) &&
    options.buildCostDiscountRate > 0
      ? options.buildCostDiscountRate
      : 0;
  const hasExplicitCoins =
    typeof options.playerCoins === 'number' && Number.isFinite(options.playerCoins);
  const safePlayerCoins = hasExplicitCoins ? Math.max(0, options.playerCoins!) : 0;
  const era: CivilizationEra = options.era ?? 'STONE_AGE';

  const startLevel = campfire ? getPlacementStartLevel(campfire, era) : 1;
  const grossCampfireCost = campfire ? calculateGrossPlacementCost(campfire, startLevel) : 6;
  const campfireCost = campfire
    ? applyCostDiscount(grossCampfireCost, buildCostDiscountRate)
    : 6;
  const campfireBuildSeconds = campfire?.placeJob?.durationSeconds ?? 0;
  const rawUpgradeCost = campfire ? calculateUpgradeCost(campfire, 1) : 7;
  const campfireUpgradeLv1To2Cost = applyCostDiscount(rawUpgradeCost, buildCostDiscountRate);

  const suggestedFocusMinutes = computeSuggestedTutorialFocusMinutes({
    targetCoins: campfireCost,
    currentCoins: safePlayerCoins,
    coinBonusRate,
  });

  const coinBonuses =
    coinBonusRate > 0
      ? [{ id: 'tutorial-civ-bonus', source: 'OTHER' as const, rate: coinBonusRate }]
      : undefined;
  const rewardEngine = new RewardEngine();
  const sampleReward = rewardEngine.calculateReward({
    mode: 'COUNTDOWN',
    status: 'COMPLETED',
    targetMinutes: suggestedFocusMinutes,
    actualFocusMinutes: suggestedFocusMinutes,
    coinBonuses,
  });

  const coinBonusPercent = Math.round(coinBonusRate * 1000) / 10;
  const baselineCoinsForRemaining =
    hasExplicitCoins && safePlayerCoins + 1e-9 >= campfireCost
      ? safePlayerCoins
      : safePlayerCoins + sampleReward.coinsEarned;
  const remainingCoinsAfterCampfire = Math.max(0, baselineCoinsForRemaining - campfireCost);
  const shortfallToCampfire = Math.max(0, campfireCost - safePlayerCoins);

  return {
    campfireCost,
    campfireBuildSeconds,
    campfireUpgradeLv1To2Cost,
    suggestedFocusMinutes,
    suggestedCoinsReward: sampleReward.coinsEarned,
    suggestedXpReward: sampleReward.xpEarned,
    coinBonusRate,
    coinBonusPercent,
    remainingCoinsAfterCampfire,
    shortfallToCampfire,
    standingStoneMinutes: standingStone?.unlockRequirements.minTotalFocusMinutes ?? 25,
    rockShelterMinutes: rockShelter?.unlockRequirements.minTotalFocusMinutes ?? 50,
  };
}
