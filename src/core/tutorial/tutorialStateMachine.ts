/**
 * Pure state machine & edge-case reconciliation for Focus Quest P8.14 Guided Tutorial.
 *
 * Guarantees:
 * - Zero mutations to economy, buildings, XP, quests, or storage schemas.
 * - Safe sanitization for corrupt/unknown `fq_tutorial` payloads.
 * - Automatic skip-if-satisfied for steps already completed via real actions.
 * - Safe Give Up rollback to Focus setup when Coins remain below Campfire cost.
 * - Non-trapping Replay mode in Settings (user is never blocked by lack of Coins or finished timers).
 */

import { PlayerEconomy } from '../../types/economy.ts';
import { CivilizationState } from '../civilization/civilizationState.ts';
import {
  TUTORIAL_CAMPFIRE_DEF_ID,
  TUTORIAL_STEPS,
  getNextTutorialStepId,
  getPreviousTutorialStepId,
  getTutorialDynamicValues,
  getTutorialStepDefinition,
  isValidTutorialStepId,
} from './tutorialCatalog.ts';
import {
  TutorialMode,
  TutorialPersistedState,
  TutorialRuntimeSignals,
  TutorialStatus,
  TutorialStepId,
  TutorialTargetId,
} from './tutorialTypes.ts';

const VALID_STATUSES: ReadonlySet<TutorialStatus> = new Set([
  'idle',
  'active',
  'done',
  'skipped',
  'deferred',
]);

const VALID_MODES: ReadonlySet<TutorialMode> = new Set(['onboarding', 'replay']);

export function createDefaultTutorialState(
  status: TutorialStatus = 'active',
  mode: TutorialMode = 'onboarding',
  stepId: TutorialStepId = 'c1_welcome',
  nowMs: number = Date.now()
): TutorialPersistedState {
  return {
    v: 1,
    status,
    mode,
    stepId,
    updatedAt: Number.isFinite(nowMs) && nowMs >= 0 ? nowMs : Date.now(),
    deferredAtStepId: status === 'deferred' ? stepId : null,
    giveUpRetryNotice: false,
  };
}

/**
 * Sanitizes persisted `fq_tutorial` payloads safely. Corrupt or unrecognized
 * input returns null so callers can initialize a fresh state cleanly.
 */
export function sanitizeTutorialState(raw: unknown): TutorialPersistedState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Partial<TutorialPersistedState>;
  if (obj.v !== 1) {
    return null;
  }
  const status: TutorialStatus =
    typeof obj.status === 'string' && VALID_STATUSES.has(obj.status as TutorialStatus)
      ? (obj.status as TutorialStatus)
      : 'active';
  const mode: TutorialMode =
    typeof obj.mode === 'string' && VALID_MODES.has(obj.mode as TutorialMode)
      ? (obj.mode as TutorialMode)
      : 'onboarding';
  const stepId: TutorialStepId = isValidTutorialStepId(obj.stepId) ? obj.stepId : 'c1_welcome';
  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) && obj.updatedAt >= 0
      ? obj.updatedAt
      : 0;
  const deferredAtStepId = isValidTutorialStepId(obj.deferredAtStepId)
    ? obj.deferredAtStepId
    : null;

  return {
    v: 1,
    status,
    mode,
    stepId,
    updatedAt,
    deferredAtStepId,
    giveUpRetryNotice: Boolean(obj.giveUpRetryNotice),
  };
}

/**
 * Detects whether an existing player already has progression prior to P8.14.
 * Existing accounts upgrade cleanly with `status: 'done'` instead of forcing onboarding.
 */
export function hasExistingPlayerProgress(params: {
  readonly economy?: Partial<PlayerEconomy> | null;
  readonly lifetimeFocusMinutes?: number | null;
  readonly civState?: Partial<CivilizationState> | null;
}): boolean {
  const coins = Number(params.economy?.focusCoins ?? 0);
  const xp = Number(params.economy?.totalXP ?? 0);
  const mins = Number(params.lifetimeFocusMinutes ?? 0);
  const buildingsCount = Array.isArray(params.civState?.buildings)
    ? params.civState.buildings.length
    : 0;
  const inventoryCount = Array.isArray(params.civState?.inventory)
    ? params.civState.inventory.length
    : 0;

  return coins > 0 || xp > 0 || mins > 0 || buildingsCount > 0 || inventoryCount > 0;
}

export function resolveInitialTutorialState(params: {
  readonly storedRaw: unknown;
  readonly economy?: Partial<PlayerEconomy> | null;
  readonly lifetimeFocusMinutes?: number | null;
  readonly civState?: Partial<CivilizationState> | null;
  readonly nowMs?: number;
}): { readonly state: TutorialPersistedState; readonly needsPersist: boolean } {
  const nowMs = params.nowMs ?? Date.now();
  const sanitized = sanitizeTutorialState(params.storedRaw);
  if (sanitized) {
    return { state: sanitized, needsPersist: false };
  }

  if (
    hasExistingPlayerProgress({
      economy: params.economy,
      lifetimeFocusMinutes: params.lifetimeFocusMinutes,
      civState: params.civState,
    })
  ) {
    return {
      state: createDefaultTutorialState('done', 'onboarding', 'c4_awards_settings', nowMs),
      needsPersist: true,
    };
  }

  return {
    state: createDefaultTutorialState('active', 'onboarding', 'c1_welcome', nowMs),
    needsPersist: true,
  };
}

export type TutorialUiSubPhase =
  | 'default'
  | 'shop_open_buy_campfire'
  | 'shop_banner_place_now'
  | 'map_open_build_bar'
  | 'build_bar_select_campfire'
  | 'build_bar_place_tile'
  | 'build_bar_confirm'
  | 'missing_coins_recovery'
  | 'session_still_running'
  | 'session_completed_exit'
  | 'replay_no_campfire'
  | 'modal_closed_reopen';

export interface ResolvedTutorialPresentation {
  readonly visible: boolean;
  readonly stepId: TutorialStepId;
  readonly order: number;
  readonly totalSteps: number;
  readonly targetId: TutorialTargetId | null;
  readonly subPhase: TutorialUiSubPhase;
  readonly canGoBack: boolean;
  readonly canClickNext: boolean;
  readonly requiresInteraction: boolean;
  readonly showRetryFocusCta: boolean;
}

/**
 * Pure transition: user explicitly clicks "Next".
 */
export function advanceTutorialStep(
  state: TutorialPersistedState,
  nowMs: number = Date.now()
): TutorialPersistedState {
  if (state.status !== 'active') return state;
  const nextStep = getNextTutorialStepId(state.stepId);
  if (!nextStep) {
    return {
      ...state,
      status: 'done',
      updatedAt: nowMs,
      deferredAtStepId: null,
      giveUpRetryNotice: false,
    };
  }
  return {
    ...state,
    stepId: nextStep,
    updatedAt: nowMs,
    giveUpRetryNotice: false,
  };
}

/**
 * Pure transition: user clicks "Back".
 */
export function retreatTutorialStep(
  state: TutorialPersistedState,
  nowMs: number = Date.now()
): TutorialPersistedState {
  if (state.status !== 'active') return state;
  const prevStep = getPreviousTutorialStepId(state.stepId);
  if (!prevStep) return state;
  return {
    ...state,
    stepId: prevStep,
    updatedAt: nowMs,
    giveUpRetryNotice: false,
  };
}

export function skipTutorial(
  state: TutorialPersistedState,
  nowMs: number = Date.now()
): TutorialPersistedState {
  return {
    ...state,
    status: 'skipped',
    updatedAt: nowMs,
    deferredAtStepId: null,
    giveUpRetryNotice: false,
  };
}

export function deferTutorial(
  state: TutorialPersistedState,
  nowMs: number = Date.now()
): TutorialPersistedState {
  return {
    ...state,
    status: 'deferred',
    deferredAtStepId: state.stepId,
    updatedAt: nowMs,
    giveUpRetryNotice: false,
  };
}

export function resumeDeferredTutorial(
  state: TutorialPersistedState,
  nowMs: number = Date.now()
): TutorialPersistedState {
  const stepId = state.deferredAtStepId ?? state.stepId ?? 'c1_welcome';
  return {
    ...state,
    status: 'active',
    stepId,
    deferredAtStepId: null,
    updatedAt: nowMs,
    giveUpRetryNotice: false,
  };
}

export function startTutorialReplay(nowMs: number = Date.now()): TutorialPersistedState {
  return createDefaultTutorialState('active', 'replay', 'c1_welcome', nowMs);
}

/**
 * Reconciles active tutorial state with real app/extension state.
 * Drives auto-advance when required actions complete, skips steps already
 * satisfied, and rolls back cleanly if a first-time user gives up on Focus.
 */
export function reconcileTutorialWithSignals(
  state: TutorialPersistedState,
  signals: TutorialRuntimeSignals,
  nowMs: number = Date.now()
): TutorialPersistedState {
  if (state.status !== 'active') {
    return state;
  }

  const { campfireCost } = getTutorialDynamicValues();
  const isReplay = state.mode === 'replay';
  const sessionActive = signals.sessionStatus === 'RUNNING' || signals.sessionStatus === 'PAUSED';
  const sessionCompleted = signals.sessionStatus === 'COMPLETED';
  const sessionAbandoned =
    signals.sessionStatus === 'ABANDONED' || signals.sessionStatus === 'INTERRUPTED';

  // Global rule: if user started a real session during Chapter 1 / early Chapter 2, jump to running overview
  if (
    sessionActive &&
    (state.stepId === 'c1_welcome' ||
      state.stepId === 'c1_header_stats' ||
      state.stepId === 'c1_shop_preview' ||
      state.stepId === 'c1_nav_focus' ||
      state.stepId === 'c2_focus_setup' ||
      state.stepId === 'c2_active_profiles' ||
      state.stepId === 'c2_start_focus')
  ) {
    return {
      ...state,
      stepId: 'c2_running_overview',
      updatedAt: nowMs,
      giveUpRetryNotice: false,
    };
  }

  // Global Give-Up rollback during Chapter 2 onboarding if player hasn't earned Campfire Coins yet
  if (
    !isReplay &&
    sessionAbandoned &&
    (state.stepId === 'c2_running_overview' || state.stepId === 'c2_finish_session') &&
    signals.focusCoins < campfireCost &&
    !signals.hasCampfireInInventory &&
    !signals.hasCampfirePlaced
  ) {
    return {
      ...state,
      stepId: 'c2_focus_setup',
      updatedAt: nowMs,
      giveUpRetryNotice: true,
    };
  }

  // Popup reopened after Countdown completed while still in c2_running_overview
  if (sessionCompleted && state.stepId === 'c2_running_overview') {
    return {
      ...state,
      stepId: 'c2_finish_session',
      updatedAt: nowMs,
      giveUpRetryNotice: false,
    };
  }

  switch (state.stepId) {
    case 'c1_nav_focus': {
      if (signals.activeTab === 'focus') {
        return {
          ...state,
          stepId: sessionActive
            ? 'c2_running_overview'
            : sessionCompleted
            ? 'c2_finish_session'
            : 'c2_focus_setup',
          updatedAt: nowMs,
          giveUpRetryNotice: false,
        };
      }
      return state;
    }

    case 'c2_focus_setup': {
      if (sessionActive) {
        return { ...state, stepId: 'c2_running_overview', updatedAt: nowMs, giveUpRetryNotice: false };
      }
      if (sessionCompleted) {
        return { ...state, stepId: 'c2_finish_session', updatedAt: nowMs, giveUpRetryNotice: false };
      }
      return state;
    }

    case 'c2_start_focus': {
      if (sessionActive) {
        return { ...state, stepId: 'c2_running_overview', updatedAt: nowMs, giveUpRetryNotice: false };
      }
      if (sessionCompleted) {
        return { ...state, stepId: 'c2_finish_session', updatedAt: nowMs, giveUpRetryNotice: false };
      }
      return state;
    }

    case 'c2_finish_session': {
      // Once user exits outcome (or returns to map with no active/completed session)
      if (
        signals.activeTab === 'map' &&
        !sessionActive &&
        !sessionCompleted &&
        (isReplay ||
          signals.focusCoins >= campfireCost ||
          signals.hasCampfireInInventory ||
          signals.hasCampfirePlaced)
      ) {
        return {
          ...state,
          stepId: 'c2_map_coins',
          updatedAt: nowMs,
          giveUpRetryNotice: false,
        };
      }
      if (!isReplay && sessionAbandoned && signals.focusCoins < campfireCost) {
        return {
          ...state,
          stepId: 'c2_focus_setup',
          updatedAt: nowMs,
          giveUpRetryNotice: true,
        };
      }
      return state;
    }

    case 'c3_reopen_shop': {
      if (!isReplay && signals.hasCampfirePlaced) {
        return { ...state, stepId: 'c3_repeat_loop', updatedAt: nowMs };
      }
      if (signals.isCatalogOpen || signals.hasCampfireInInventory || signals.isBuildBarOpen) {
        return { ...state, stepId: 'c3_buy_campfire', updatedAt: nowMs };
      }
      return state;
    }

    case 'c3_buy_campfire': {
      if (!isReplay && signals.hasCampfirePlaced) {
        return { ...state, stepId: 'c3_repeat_loop', updatedAt: nowMs };
      }
      return state;
    }

    case 'c3_select_campfire': {
      if (
        signals.inspectedBuildingDefId === TUTORIAL_CAMPFIRE_DEF_ID ||
        (isReplay && signals.inspectedBuildingDefId !== null)
      ) {
        return { ...state, stepId: 'c3_building_actions', updatedAt: nowMs };
      }
      return state;
    }

    default:
      return state;
  }
}

/**
 * Resolves exact presentation details (visibility, target highlight, sub-phase, button enablement)
 * for the current step inside PopupShell.
 */
export function resolveTutorialPresentation(
  state: TutorialPersistedState,
  signals: TutorialRuntimeSignals
): ResolvedTutorialPresentation {
  const def = getTutorialStepDefinition(state.stepId);
  const { campfireCost } = getTutorialDynamicValues();
  const isReplay = state.mode === 'replay';

  const totalSteps = TUTORIAL_STEPS.length;
  const sessionActive =
    signals.sessionStatus === 'RUNNING' || signals.sessionStatus === 'PAUSED';
  const profileSheetBlocksOverlay =
    signals.isProfileSheetOpen && state.stepId !== 'c2_active_profiles';

  const modalBlockingOverlay =
    signals.isFounderModalOpen ||
    signals.isSettingsOpen ||
    signals.isHelpOpen ||
    profileSheetBlocksOverlay ||
    Boolean(signals.isEraModalOpen);

  if (state.status !== 'active' || modalBlockingOverlay) {
    return {
      visible: false,
      stepId: state.stepId,
      order: def.order,
      totalSteps,
      targetId: def.defaultTarget,
      subPhase: 'default',
      canGoBack: false,
      canClickNext: false,
      requiresInteraction: def.requiresInteraction,
      showRetryFocusCta: false,
    };
  }

  let targetId: TutorialTargetId | null = def.defaultTarget;
  let subPhase: TutorialUiSubPhase = 'default';
  let canClickNext = !def.requiresInteraction;
  let requiresInteraction = def.requiresInteraction;
  let showRetryFocusCta = false;

  switch (state.stepId) {
    case 'c1_shop_preview': {
      if (!signals.isCatalogOpen && signals.activeTab !== 'map' && !sessionActive) {
        targetId = 'nav-map';
      } else {
        targetId = signals.isCatalogOpen ? 'shop-close-btn' : 'civ-shop-btn';
      }
      canClickNext = signals.isCatalogOpen;
      requiresInteraction = !signals.isCatalogOpen;
      break;
    }

    case 'c1_nav_focus': {
      targetId = 'nav-focus';
      canClickNext = false;
      requiresInteraction = true;
      break;
    }

    case 'c2_focus_setup': {
      targetId =
        signals.activeTab !== 'focus' && !sessionActive ? 'nav-focus' : 'focus-duration-picker';
      canClickNext = true;
      requiresInteraction = false;
      break;
    }

    case 'c2_active_profiles': {
      if (signals.activeTab !== 'focus' && !sessionActive) {
        targetId = 'nav-focus';
      } else {
        targetId = signals.isProfileSheetOpen
          ? 'profile-sheet-overview'
          : 'focus-edit-profiles-btn';
      }
      canClickNext = true;
      requiresInteraction = false;
      break;
    }

    case 'c2_start_focus': {
      targetId =
        signals.activeTab !== 'focus' && !sessionActive ? 'nav-focus' : 'focus-start-btn';
      if (isReplay) {
        canClickNext = true;
        requiresInteraction = false;
      } else {
        canClickNext = false;
        requiresInteraction = true;
      }
      break;
    }

    case 'c2_running_overview': {
      // Do not trap user inside an overlay while a live timer is running
      canClickNext = true;
      requiresInteraction = false;
      targetId = 'focus-running-timer';
      break;
    }

    case 'c2_finish_session': {
      if (signals.sessionStatus === 'COMPLETED') {
        targetId = 'focus-outcome-exit-btn';
        subPhase = 'session_completed_exit';
        canClickNext = isReplay;
        requiresInteraction = !isReplay;
      } else if (sessionActive) {
        targetId = 'focus-running-timer';
        subPhase = 'session_still_running';
        canClickNext = isReplay;
        requiresInteraction = !isReplay;
      } else {
        targetId = null;
        canClickNext = true;
        requiresInteraction = false;
      }
      break;
    }

    case 'c3_reopen_shop': {
      if (
        !isReplay &&
        signals.focusCoins < campfireCost &&
        !signals.hasCampfireInInventory &&
        !signals.hasCampfirePlaced
      ) {
        subPhase = 'missing_coins_recovery';
        targetId = null;
        showRetryFocusCta = true;
        requiresInteraction = false;
        canClickNext = false;
      } else if (
        isReplay &&
        (signals.hasCampfirePlaced || signals.focusCoins < campfireCost || sessionActive)
      ) {
        canClickNext = true;
        requiresInteraction = false;
        targetId =
          !signals.isCatalogOpen && signals.activeTab !== 'map' && !sessionActive
            ? 'nav-map'
            : 'civ-shop-btn';
      } else {
        canClickNext = false;
        requiresInteraction = true;
        targetId =
          !signals.isCatalogOpen && signals.activeTab !== 'map' && !sessionActive
            ? 'nav-map'
            : 'civ-shop-btn';
      }
      break;
    }

    case 'c3_buy_campfire': {
      if (signals.hasCampfirePlaced && isReplay) {
        // Replay already has Campfire placed -> let user step cleanly or place another
        canClickNext = true;
        requiresInteraction = false;
        targetId = signals.isCatalogOpen
          ? 'shop-buy-line_hearth'
          : signals.activeTab !== 'map' && !sessionActive
          ? 'nav-map'
          : 'civ-shop-btn';
      } else if (signals.hasCampfireInInventory) {
        if (signals.isCatalogOpen) {
          if (signals.isShopBannerPlaceNowVisible) {
            subPhase = 'shop_banner_place_now';
            targetId = 'shop-banner-place-now-btn';
          } else {
            subPhase = 'map_open_build_bar';
            targetId = 'shop-close-btn';
          }
        } else if (signals.activeTab !== 'map' && !sessionActive) {
          subPhase = 'map_open_build_bar';
          targetId = 'nav-map';
        } else if (signals.isBuildBarOpen) {
          if (signals.buildBarDraftCount > 0) {
            subPhase = 'build_bar_confirm';
            targetId = 'build-bar-confirm-btn';
          } else if (signals.buildBarSelectedItemKey === TUTORIAL_CAMPFIRE_DEF_ID) {
            subPhase = 'build_bar_place_tile';
            targetId = 'map-grid-canvas';
          } else {
            subPhase = 'build_bar_select_campfire';
            targetId = 'build-bar-item-line_hearth';
          }
        } else {
          subPhase = 'map_open_build_bar';
          targetId = 'open-build-bar-btn';
        }
      } else if (signals.focusCoins < campfireCost && !isReplay) {
        // Edge case: user bought a different item or spent Coins before buying Campfire
        subPhase = 'missing_coins_recovery';
        targetId = null;
        showRetryFocusCta = true;
        requiresInteraction = false;
        canClickNext = false;
      } else if (signals.focusCoins < campfireCost && isReplay) {
        subPhase = 'replay_no_campfire';
        targetId = null;
        canClickNext = true;
        requiresInteraction = false;
      } else if (signals.isCatalogOpen) {
        subPhase = 'shop_open_buy_campfire';
        targetId = 'shop-buy-line_hearth';
      } else if (signals.activeTab !== 'map' && !sessionActive) {
        targetId = 'nav-map';
      } else {
        targetId = 'civ-shop-btn';
      }
      break;
    }

    case 'c3_repeat_loop': {
      targetId =
        signals.activeTab !== 'map' && !sessionActive ? 'nav-map' : 'civ-era-badge-btn';
      break;
    }

    case 'c3_next_goals': {
      targetId = signals.isCatalogOpen ? 'shop-card-line_monument' : null;
      break;
    }

    case 'c3_select_campfire': {
      if (
        signals.activeTab !== 'map' &&
        !sessionActive &&
        (signals.hasCampfirePlaced || signals.placedBuildingCount > 0)
      ) {
        targetId = 'nav-map';
        canClickNext = isReplay;
        requiresInteraction = !isReplay;
      } else if (signals.hasCampfirePlaced) {
        targetId = 'map-building-campfire';
        canClickNext = isReplay;
        requiresInteraction = !isReplay;
      } else if (signals.placedBuildingCount > 0) {
        targetId = 'map-placed-building';
        canClickNext = isReplay;
        requiresInteraction = !isReplay;
      } else if (isReplay) {
        subPhase = 'replay_no_campfire';
        targetId = null;
        canClickNext = true;
        requiresInteraction = false;
      } else {
        targetId = null;
        showRetryFocusCta = true;
        requiresInteraction = false;
        canClickNext = false;
      }
      break;
    }

    case 'c3_building_actions':
    case 'c3_upgrade_cost': {
      if (!signals.inspectedBuildingDefId) {
        subPhase = 'modal_closed_reopen';
        if (signals.activeTab !== 'map' && !sessionActive) {
          targetId = 'nav-map';
        } else {
          targetId = signals.hasCampfirePlaced
            ? 'map-building-campfire'
            : signals.placedBuildingCount > 0
            ? 'map-placed-building'
            : null;
        }
      }
      break;
    }

    case 'c4_quests': {
      targetId = signals.activeTab === 'quests' ? 'quests-view-root' : 'nav-quests';
      break;
    }

    case 'c4_awards_settings': {
      targetId = signals.activeTab === 'awards' ? 'header-settings-btn' : 'nav-awards';
      break;
    }

    default:
      break;
  }

  return {
    visible: true,
    stepId: state.stepId,
    order: def.order,
    totalSteps,
    targetId,
    subPhase,
    canGoBack: def.order > 1,
    canClickNext,
    requiresInteraction,
    showRetryFocusCta,
  };
}
