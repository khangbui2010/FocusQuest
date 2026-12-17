/**
 * Core types for Focus Quest P8.14 Guided Tutorial.
 */

import {
  BuildingInstance,
  CivilizationEra,
  InventoryItemStack,
} from '../civilization/buildingTypes.ts';
import { ConstructionJob } from '../civilization/jobs.ts';
import { GridMapSnapshot } from '../civilization/types.ts';

export type TutorialStatus = 'idle' | 'active' | 'done' | 'skipped' | 'deferred';

export type TutorialMode = 'onboarding' | 'replay';

export type TutorialChapterId = 1 | 2 | 3 | 4;

export type TutorialRetryReason = 'give_up' | 'insufficient_coins';

export type TutorialStepId =
  | 'c1_welcome'
  | 'c1_header_stats'
  | 'c1_shop_preview'
  | 'c1_nav_focus'
  | 'c2_focus_setup'
  | 'c2_active_profiles'
  | 'c2_start_focus'
  | 'c2_running_overview'
  | 'c2_finish_session'
  | 'c2_map_coins'
  | 'c3_reopen_shop'
  | 'c3_buy_campfire'
  | 'c3_repeat_loop'
  | 'c3_next_goals'
  | 'c3_select_campfire'
  | 'c3_building_actions'
  | 'c3_upgrade_cost'
  | 'c4_quests'
  | 'c4_awards_settings';

export type TutorialTargetId =
  | 'header-stats-row'
  | 'header-coin-chip'
  | 'header-settings-btn'
  | 'civ-shop-btn'
  | 'shop-close-btn'
  | 'shop-buy-line_hearth'
  | 'shop-banner-place-now-btn'
  | 'shop-card-line_monument'
  | 'shop-card-line_dwelling'
  | 'open-build-bar-btn'
  | 'build-bar-item-line_hearth'
  | 'map-grid-canvas'
  | 'build-bar-confirm-btn'
  | 'map-building-campfire'
  | 'map-placed-building'
  | 'building-details-actions'
  | 'building-details-upgrade'
  | 'building-details-close'
  | 'nav-map'
  | 'nav-focus'
  | 'nav-quests'
  | 'nav-awards'
  | 'quests-view-root'
  | 'focus-duration-picker'
  | 'focus-edit-profiles-btn'
  | 'profile-sheet-overview'
  | 'focus-start-btn'
  | 'focus-running-timer'
  | 'focus-outcome-exit-btn'
  | 'civ-era-badge-btn';

export interface TutorialStepDefinition {
  readonly id: TutorialStepId;
  readonly order: number; // 1..19
  readonly chapter: TutorialChapterId;
  readonly defaultTarget: TutorialTargetId | null;
  readonly requiresInteraction: boolean;
  readonly preferredTab?: 'map' | 'focus' | 'quests' | 'awards' | 'stats';
}

export interface TutorialPersistedState {
  readonly v: 1;
  readonly status: TutorialStatus;
  readonly mode: TutorialMode;
  readonly stepId: TutorialStepId;
  readonly updatedAt: number;
  readonly deferredAtStepId?: TutorialStepId | null;
  readonly giveUpRetryNotice?: boolean;
  readonly retryReason?: TutorialRetryReason | null;
}

export interface TutorialRuntimeSignals {
  readonly activeTab: 'quests' | 'focus' | 'map' | 'awards' | 'stats';
  readonly sessionStatus:
    | 'IDLE'
    | 'RUNNING'
    | 'PAUSED'
    | 'COMPLETED'
    | 'ABANDONED'
    | 'INTERRUPTED'
    | null;
  readonly sessionMode:
    | 'COUNTDOWN'
    | 'STOPWATCH'
    | 'POMODORO_COUNTDOWN'
    | 'POMODORO_STOPWATCH'
    | null;
  readonly focusCoins: number;
  readonly totalXP: number;
  readonly lifetimeFocusMinutes: number;
  readonly coinBonusRate?: number;
  readonly buildCostDiscountRate?: number;
  readonly playerLevel?: number;
  readonly era?: CivilizationEra;
  readonly buildings?: readonly BuildingInstance[];
  readonly inventory?: readonly InventoryItemStack[];
  readonly jobs?: readonly ConstructionJob[];
  readonly villagers?: readonly { readonly role: string }[];
  readonly founderRole?: string | null;
  readonly founderRetired?: boolean;
  readonly grid?: GridMapSnapshot | null;
  readonly hasMapSpaceForCampfire?: boolean;
  readonly hasCampfirePlaced: boolean;
  readonly hasCampfireInInventory: boolean;
  readonly placedBuildingCount: number;
  readonly isCatalogOpen: boolean;
  readonly isShopBannerPlaceNowVisible?: boolean;
  readonly isBuildBarOpen: boolean;
  readonly buildBarSelectedItemKey: string | null;
  readonly buildBarDraftCount: number;
  readonly inspectedBuildingDefId: string | null;
  readonly isFounderModalOpen: boolean;
  readonly isSettingsOpen: boolean;
  readonly isHelpOpen: boolean;
  readonly isProfileSheetOpen: boolean;
  readonly isEraModalOpen?: boolean;
}

export interface TutorialDynamicValues {
  readonly campfireCost: number;
  readonly campfireBuildSeconds: number;
  readonly campfireUpgradeLv1To2Cost: number;
  readonly suggestedFocusMinutes: number;
  readonly suggestedCoinsReward: number;
  readonly suggestedXpReward: number;
  readonly coinBonusRate: number;
  readonly coinBonusPercent: number;
  readonly remainingCoinsAfterCampfire: number;
  readonly shortfallToCampfire: number;
  readonly standingStoneMinutes: number;
  readonly rockShelterMinutes: number;
}
