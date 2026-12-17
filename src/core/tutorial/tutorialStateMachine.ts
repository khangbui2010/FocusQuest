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
import {
  UNIFIED_BUILDING_LINES,
  calculateGrossPlacementCost,
  getBuildingDefinition,
  getPlacementStartLevel,
} from '../civilization/buildingCatalog.ts';
import {
  BuildingInstance,
  CivilizationEra,
  InventoryItemStack,
} from '../civilization/buildingTypes.ts';
import {
  BuildingUnlockFailureReason,
  evaluateBuildingUnlockRequirements,
} from '../civilization/buildingUpgrade.ts';
import { CivilizationState } from '../civilization/civilizationState.ts';
import { GridMap } from '../civilization/gridMap.ts';
import { getOwnershipLimitCheck } from '../civilization/inventoryAndShop.ts';
import { ConstructionJob } from '../civilization/jobs.ts';
import { GridMapSnapshot } from '../civilization/types.ts';
import { applyCostDiscount } from '../civilization/villagerBuffs.ts';
import { calculatePlayerLevel } from '../economy/levelSystem.ts';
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
  TutorialRetryReason,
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

const VALID_RETRY_REASONS: ReadonlySet<TutorialRetryReason> = new Set([
  'give_up',
  'insufficient_coins',
]);

export interface TutorialPurchaseReadinessInput {
  readonly focusCoins: number;
  readonly totalXP?: number;
  readonly playerLevel?: number;
  readonly lifetimeFocusMinutes?: number;
  readonly era?: CivilizationEra;
  readonly buildings?: readonly BuildingInstance[];
  readonly inventory?: readonly InventoryItemStack[];
  readonly jobs?: readonly ConstructionJob[];
  readonly villagers?: readonly { readonly role: string }[];
  readonly founderRole?: string | null;
  readonly founderRetired?: boolean;
  readonly buildCostDiscountRate?: number;
  readonly grid?: GridMapSnapshot | null;
  readonly hasMapSpaceForCampfire?: boolean;
  readonly hasCampfirePlaced?: boolean;
  readonly hasCampfireInInventory?: boolean;
  readonly targetDefId?: string;
}

export interface TutorialPurchaseReadinessResult {
  readonly targetDefId: string;
  readonly unitCost: number;
  readonly canAffordCampfire: boolean;
  readonly canAffordAnyBuilding: boolean;
  readonly hasCampfirePlaced: boolean;
  readonly hasCampfireInInventory: boolean;
  readonly hasMapSpace: boolean;
  readonly unlockReason: BuildingUnlockFailureReason | null;
  readonly limitReached: boolean;
}

/**
 * Pure check whether a grid snapshot contains at least one valid unlocked placement position
 * for the given building footprint. Returns `true` when `grid` is omitted.
 */
export function hasGridPlacementSpace(
  grid: GridMapSnapshot | null | undefined,
  footprint: { readonly width: number; readonly height: number }
): boolean {
  if (!grid) {
    return true;
  }
  try {
    const map = GridMap.fromSnapshot(grid);
    const box = map.getBoundingBox();
    for (let y = box.minY; y <= box.maxY; y += 1) {
      for (let x = box.minX; x <= box.maxX; x += 1) {
        if (map.canPlaceBuilding({ x, y }, footprint).isValid) {
          return true;
        }
      }
    }
    return false;
  } catch {
    return true;
  }
}

/**
 * Pure evaluator checking real game catalog pricing, discounts, unlock gates
 * (`minTotalFocusMinutes`, `minPlayerLevel`, `minEra`, villagers, prerequisites),
 * ownership cap (`buildLimitByEra`), and grid placement space.
 */
export function evaluateTutorialPurchaseReadiness(
  input: TutorialPurchaseReadinessInput
): TutorialPurchaseReadinessResult {
  const targetDefId = input.targetDefId ?? TUTORIAL_CAMPFIRE_DEF_ID;
  const era: CivilizationEra = input.era ?? 'STONE_AGE';
  const safeXP = typeof input.totalXP === 'number' && Number.isFinite(input.totalXP) ? input.totalXP : 0;
  const playerLevel =
    typeof input.playerLevel === 'number' && Number.isFinite(input.playerLevel) && input.playerLevel >= 1
      ? Math.floor(input.playerLevel)
      : calculatePlayerLevel(safeXP);
  const lifetimeFocusMinutes =
    typeof input.lifetimeFocusMinutes === 'number' && Number.isFinite(input.lifetimeFocusMinutes)
      ? Math.max(0, input.lifetimeFocusMinutes)
      : 0;
  const buildings = Array.isArray(input.buildings) ? input.buildings : [];
  const inventory = Array.isArray(input.inventory) ? input.inventory : [];
  const discountRate =
    typeof input.buildCostDiscountRate === 'number' &&
    Number.isFinite(input.buildCostDiscountRate) &&
    input.buildCostDiscountRate > 0
      ? input.buildCostDiscountRate
      : 0;

  const def = getBuildingDefinition(targetDefId) ?? UNIFIED_BUILDING_LINES[0];
  const startLevel = def ? getPlacementStartLevel(def, era) : 1;
  const grossCost = def ? calculateGrossPlacementCost(def, startLevel) : 6;
  const unitCost = applyCostDiscount(grossCost, discountRate);

  const hasCampfirePlaced =
    Boolean(input.hasCampfirePlaced) ||
    buildings.some((b) => b.definitionId === targetDefId);
  const hasCampfireInInventory =
    Boolean(input.hasCampfireInInventory) ||
    inventory.some(
      (i) =>
        i.definitionId === targetDefId &&
        Array.isArray(i.paidUnitCoins) &&
        i.paidUnitCoins.length > 0
    );

  const unlockEval = def
    ? evaluateBuildingUnlockRequirements({
        definition: def,
        playerLevel,
        lifetimeFocusMinutes,
        currentEra: era,
        placedBuildings: buildings,
        jobs: input.jobs,
        villagers: input.villagers,
        founderRole: input.founderRole,
        founderRetired: input.founderRetired,
      })
    : { unlocked: false, reason: 'CIV_REQUIRES_ERA' as const };

  const ownershipLimit = def
    ? getOwnershipLimitCheck(def, buildings, inventory, era)
    : { remaining: 0 };
  const ownershipOk = ownershipLimit.remaining === null || ownershipLimit.remaining > 0;

  const safeCoins =
    typeof input.focusCoins === 'number' && Number.isFinite(input.focusCoins)
      ? input.focusCoins
      : 0;
  const canAffordCampfire =
    safeCoins + 1e-9 >= unitCost && unlockEval.unlocked && ownershipOk;

  const campfireFootprint = def?.footprint ?? { width: 1, height: 1 };
  const hasMapSpace =
    typeof input.hasMapSpaceForCampfire === 'boolean'
      ? input.hasMapSpaceForCampfire
      : hasGridPlacementSpace(input.grid, campfireFootprint);

  let canAffordAnyBuilding = false;
  for (const line of UNIFIED_BUILDING_LINES) {
    const lineUnlock = evaluateBuildingUnlockRequirements({
      definition: line,
      playerLevel,
      lifetimeFocusMinutes,
      currentEra: era,
      placedBuildings: buildings,
      jobs: input.jobs,
      villagers: input.villagers,
      founderRole: input.founderRole,
      founderRetired: input.founderRetired,
    });
    if (!lineUnlock.unlocked) continue;
    const lineOwnership = getOwnershipLimitCheck(line, buildings, inventory, era);
    if (lineOwnership.remaining !== null && lineOwnership.remaining <= 0) continue;
    const lineStart = getPlacementStartLevel(line, era);
    const lineCost = applyCostDiscount(
      calculateGrossPlacementCost(line, lineStart),
      discountRate
    );
    if (safeCoins + 1e-9 >= lineCost) {
      canAffordAnyBuilding = true;
      break;
    }
  }

  return {
    targetDefId,
    unitCost,
    canAffordCampfire,
    canAffordAnyBuilding,
    hasCampfirePlaced,
    hasCampfireInInventory,
    hasMapSpace,
    unlockReason: unlockEval.reason,
    limitReached: !ownershipOk,
  };
}

/**
 * Pure predicate deciding whether the player can afford and legitimately purchase
 * the tutorial target structure (default: Campfire / `line_hearth`) right now.
 */
export function canAffordTutorialPurchase(input: TutorialPurchaseReadinessInput): boolean {
  return evaluateTutorialPurchaseReadiness(input).canAffordCampfire;
}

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
    retryReason: null,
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
  const giveUpRetryNotice = Boolean(obj.giveUpRetryNotice);
  const retryReason: TutorialRetryReason | null =
    typeof obj.retryReason === 'string' && VALID_RETRY_REASONS.has(obj.retryReason as TutorialRetryReason)
      ? (obj.retryReason as TutorialRetryReason)
      : giveUpRetryNotice
      ? 'give_up'
      : null;

  return {
    v: 1,
    status,
    mode,
    stepId,
    updatedAt,
    deferredAtStepId,
    giveUpRetryNotice,
    retryReason,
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
  | 'map_full_no_space'
  | 'session_still_running'
  | 'session_completed_exit'
  | 'session_abandoned_exit'
  | 'no_active_session'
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
  readonly showExitAbandonedCta?: boolean;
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
      retryReason: null,
    };
  }
  return {
    ...state,
    stepId: nextStep,
    updatedAt: nowMs,
    giveUpRetryNotice: false,
    retryReason: null,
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
    retryReason: null,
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
    retryReason: null,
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
    retryReason: null,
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
    retryReason: null,
  };
}

export function startTutorialReplay(nowMs: number = Date.now()): TutorialPersistedState {
  return createDefaultTutorialState('active', 'replay', 'c1_welcome', nowMs);
}

/**
 * Reconciles active tutorial state with real app/extension state.
 * Drives auto-advance when required actions complete, skips steps already
 * satisfied, and safely retreats back to Focus setup whenever Coins/state are insufficient.
 */
export function reconcileTutorialWithSignals(
  state: TutorialPersistedState,
  signals: TutorialRuntimeSignals,
  nowMs: number = Date.now()
): TutorialPersistedState {
  if (state.status !== 'active') {
    return state;
  }

  const readiness = evaluateTutorialPurchaseReadiness(signals);
  const campfireCost = readiness.unitCost;
  const hasCampfirePlaced = signals.hasCampfirePlaced || readiness.hasCampfirePlaced;
  const hasCampfireInInventory =
    signals.hasCampfireInInventory || readiness.hasCampfireInInventory;
  const hasCampfireOnMapOrInv = hasCampfirePlaced || hasCampfireInInventory;
  const canAffordCampfire =
    readiness.canAffordCampfire ||
    (signals.focusCoins + 1e-9 >= campfireCost && !readiness.limitReached && readiness.unlockReason === null);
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
      retryReason: null,
    };
  }

  // Global rule: if a session completed in background while in Ch.2 setup/running -> c2_finish_session
  if (
    sessionCompleted &&
    (state.stepId === 'c2_focus_setup' ||
      state.stepId === 'c2_active_profiles' ||
      state.stepId === 'c2_start_focus' ||
      state.stepId === 'c2_running_overview')
  ) {
    return {
      ...state,
      stepId: 'c2_finish_session',
      updatedAt: nowMs,
      giveUpRetryNotice: false,
      retryReason: null,
    };
  }

  // Global Give-Up rollback during Chapter 2 (onboarding & replay): do not stay at start/running/finish when outcome is ABANDONED
  if (
    sessionAbandoned &&
    (state.stepId === 'c2_start_focus' ||
      state.stepId === 'c2_running_overview' ||
      state.stepId === 'c2_finish_session')
  ) {
    return {
      ...state,
      stepId: 'c2_focus_setup',
      updatedAt: nowMs,
      giveUpRetryNotice: true,
      retryReason: 'give_up',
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
          retryReason: null,
        };
      }
      return state;
    }

    case 'c2_focus_setup':
    case 'c2_start_focus': {
      return state;
    }

    case 'c2_finish_session': {
      // Only RUNNING/PAUSED and COMPLETED belong at step 9; missing/IDLE sessions must retreat
      if (!sessionActive && !sessionCompleted) {
        if (!isReplay && !canAffordCampfire && !hasCampfireOnMapOrInv) {
          return {
            ...state,
            stepId: 'c2_focus_setup',
            updatedAt: nowMs,
            giveUpRetryNotice: sessionAbandoned,
            retryReason: sessionAbandoned ? 'give_up' : 'insufficient_coins',
          };
        }
        return {
          ...state,
          stepId: signals.activeTab === 'focus' ? 'c2_start_focus' : 'c2_focus_setup',
          updatedAt: nowMs,
          giveUpRetryNotice: false,
          retryReason: null,
        };
      }
      return state;
    }

    case 'c2_map_coins': {
      if (!isReplay && !hasCampfireOnMapOrInv && !canAffordCampfire) {
        return {
          ...state,
          stepId: 'c2_focus_setup',
          updatedAt: nowMs,
          giveUpRetryNotice: false,
          retryReason: 'insufficient_coins',
        };
      }
      return state;
    }

    case 'c3_reopen_shop': {
      if (!isReplay && hasCampfirePlaced) {
        return {
          ...state,
          stepId: 'c3_repeat_loop',
          updatedAt: nowMs,
          giveUpRetryNotice: false,
          retryReason: null,
        };
      }
      if (!isReplay && !hasCampfireOnMapOrInv && !canAffordCampfire) {
        return {
          ...state,
          stepId: 'c2_focus_setup',
          updatedAt: nowMs,
          giveUpRetryNotice: false,
          retryReason: 'insufficient_coins',
        };
      }
      if (signals.isCatalogOpen || hasCampfireInInventory || signals.isBuildBarOpen) {
        return {
          ...state,
          stepId: 'c3_buy_campfire',
          updatedAt: nowMs,
          giveUpRetryNotice: false,
          retryReason: null,
        };
      }
      return state;
    }

    case 'c3_buy_campfire': {
      if (!isReplay && hasCampfirePlaced) {
        return {
          ...state,
          stepId: 'c3_repeat_loop',
          updatedAt: nowMs,
          giveUpRetryNotice: false,
          retryReason: null,
        };
      }
      if (!isReplay && !hasCampfireOnMapOrInv && !canAffordCampfire) {
        return {
          ...state,
          stepId: 'c2_focus_setup',
          updatedAt: nowMs,
          giveUpRetryNotice: false,
          retryReason: 'insufficient_coins',
        };
      }
      return state;
    }

    case 'c3_select_campfire': {
      if (
        signals.inspectedBuildingDefId === TUTORIAL_CAMPFIRE_DEF_ID ||
        (isReplay && signals.inspectedBuildingDefId !== null)
      ) {
        return {
          ...state,
          stepId: 'c3_building_actions',
          updatedAt: nowMs,
          giveUpRetryNotice: false,
          retryReason: null,
        };
      }
      if (!isReplay && !hasCampfirePlaced && signals.placedBuildingCount === 0) {
        if (hasCampfireInInventory && readiness.hasMapSpace) {
          return {
            ...state,
            stepId: 'c3_buy_campfire',
            updatedAt: nowMs,
            giveUpRetryNotice: false,
            retryReason: null,
          };
        }
        if (!hasCampfireInInventory) {
          return {
            ...state,
            stepId: canAffordCampfire ? 'c3_buy_campfire' : 'c2_focus_setup',
            updatedAt: nowMs,
            giveUpRetryNotice: false,
            retryReason: canAffordCampfire ? null : 'insufficient_coins',
          };
        }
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
  const dynamicDefaults = getTutorialDynamicValues({
    coinBonusRate: signals.coinBonusRate,
    buildCostDiscountRate: signals.buildCostDiscountRate,
    playerCoins: signals.focusCoins,
    era: signals.era,
  });
  const readiness = evaluateTutorialPurchaseReadiness(signals);
  const campfireCost = signals.buildCostDiscountRate !== undefined || signals.era !== undefined
    ? readiness.unitCost
    : dynamicDefaults.campfireCost;
  const hasCampfirePlaced = signals.hasCampfirePlaced || readiness.hasCampfirePlaced;
  const hasCampfireInInventory =
    signals.hasCampfireInInventory || readiness.hasCampfireInInventory;
  const hasCampfireOnMapOrInv = hasCampfirePlaced || hasCampfireInInventory;
  const canAffordCampfire =
    signals.buildings !== undefined || signals.inventory !== undefined || signals.era !== undefined
      ? readiness.canAffordCampfire
      : signals.focusCoins + 1e-9 >= campfireCost;
  const isReplay = state.mode === 'replay';

  const totalSteps = TUTORIAL_STEPS.length;
  const sessionActive =
    signals.sessionStatus === 'RUNNING' || signals.sessionStatus === 'PAUSED';
  const sessionCompleted = signals.sessionStatus === 'COMPLETED';
  const sessionAbandoned =
    signals.sessionStatus === 'ABANDONED' || signals.sessionStatus === 'INTERRUPTED';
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
      showExitAbandonedCta: false,
    };
  }

  let targetId: TutorialTargetId | null = def.defaultTarget;
  let subPhase: TutorialUiSubPhase = 'default';
  // Whitelist rule: all mandatory steps (def.requiresInteraction === true) default Next=false
  let canClickNext = !def.requiresInteraction;
  let requiresInteraction = def.requiresInteraction;
  let showRetryFocusCta = false;
  let showExitAbandonedCta = false;

  switch (state.stepId) {
    case 'c1_shop_preview': {
      if (!signals.isCatalogOpen && signals.activeTab !== 'map' && !sessionActive) {
        targetId = 'nav-map';
      } else {
        targetId = signals.isCatalogOpen ? 'shop-close-btn' : 'civ-shop-btn';
      }
      canClickNext = signals.isCatalogOpen === true;
      requiresInteraction = !canClickNext;
      break;
    }

    case 'c1_nav_focus': {
      targetId = 'nav-focus';
      canClickNext = signals.activeTab === 'focus';
      requiresInteraction = !canClickNext;
      break;
    }

    case 'c2_focus_setup': {
      if (sessionAbandoned) {
        subPhase = 'session_abandoned_exit';
        targetId = signals.activeTab === 'focus' ? 'focus-outcome-exit-btn' : 'nav-focus';
        canClickNext = false;
        requiresInteraction = true;
        showExitAbandonedCta = true;
      } else if (sessionActive) {
        subPhase = 'session_still_running';
        targetId = 'focus-running-timer';
        canClickNext = false;
        requiresInteraction = true;
      } else if (sessionCompleted) {
        subPhase = 'session_completed_exit';
        targetId = signals.activeTab === 'focus' ? 'focus-outcome-exit-btn' : 'nav-focus';
        canClickNext = false;
        requiresInteraction = true;
      } else {
        if (signals.activeTab !== 'focus') {
          targetId = 'nav-focus';
          showRetryFocusCta = true;
        } else {
          targetId = 'focus-duration-picker';
        }
        canClickNext = true;
        requiresInteraction = false;
      }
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
      // Whitelist: Next unlocks IFF sessionStatus === 'RUNNING' (in BOTH onboarding & replay)
      if (signals.sessionStatus === 'RUNNING') {
        subPhase = 'session_still_running';
        targetId = 'focus-running-timer';
        canClickNext = true;
        requiresInteraction = false;
      } else if (signals.sessionStatus === 'PAUSED') {
        subPhase = 'session_still_running';
        targetId = 'focus-running-timer';
        canClickNext = false;
        requiresInteraction = true;
      } else if (sessionCompleted) {
        subPhase = 'session_completed_exit';
        targetId = signals.activeTab === 'focus' ? 'focus-outcome-exit-btn' : 'nav-focus';
        canClickNext = false;
        requiresInteraction = true;
      } else if (sessionAbandoned) {
        subPhase = 'session_abandoned_exit';
        targetId = signals.activeTab === 'focus' ? 'focus-outcome-exit-btn' : 'nav-focus';
        canClickNext = false;
        requiresInteraction = true;
        showExitAbandonedCta = true;
      } else {
        subPhase = 'default';
        targetId = signals.activeTab !== 'focus' ? 'nav-focus' : 'focus-start-btn';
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
      // Whitelist: Next unlocks IFF sessionStatus === 'COMPLETED' (in BOTH onboarding & replay)
      if (sessionCompleted) {
        targetId = signals.activeTab === 'focus' ? 'focus-outcome-exit-btn' : 'nav-focus';
        subPhase = 'session_completed_exit';
        canClickNext = true;
        requiresInteraction = false;
      } else if (sessionActive) {
        targetId = 'focus-running-timer';
        subPhase = 'session_still_running';
        canClickNext = false;
        requiresInteraction = true;
      } else if (sessionAbandoned) {
        targetId = signals.activeTab === 'focus' ? 'focus-outcome-exit-btn' : 'nav-focus';
        subPhase = 'session_abandoned_exit';
        canClickNext = false;
        requiresInteraction = true;
        showExitAbandonedCta = true;
      } else {
        const missingCoins = !isReplay && !canAffordCampfire && !hasCampfireOnMapOrInv;
        subPhase = 'no_active_session';
        showRetryFocusCta = missingCoins;
        targetId = signals.activeTab === 'focus' ? 'focus-start-btn' : 'nav-focus';
        canClickNext = false;
        requiresInteraction = true;
      }
      break;
    }

    case 'c3_reopen_shop': {
      // Whitelist: Next unlocks IFF Shop is open (opening Shop costs 0 Coins, even in Replay)
      if (signals.isCatalogOpen) {
        targetId = 'shop-close-btn';
        canClickNext = true;
        requiresInteraction = false;
      } else if (!isReplay && !canAffordCampfire && !hasCampfireOnMapOrInv) {
        subPhase = 'missing_coins_recovery';
        targetId = null;
        showRetryFocusCta = true;
        requiresInteraction = false;
        canClickNext = false;
      } else {
        canClickNext = false;
        requiresInteraction = true;
        targetId =
          signals.activeTab !== 'map' && !sessionActive
            ? 'nav-map'
            : 'civ-shop-btn';
      }
      break;
    }

    case 'c3_buy_campfire': {
      // Whitelist: Next unlocks IFF Campfire is already placed OR buying/placing is physically impossible
      if (hasCampfirePlaced) {
        canClickNext = true;
        requiresInteraction = false;
        targetId = signals.isCatalogOpen
          ? 'shop-buy-line_hearth'
          : signals.activeTab !== 'map' && !sessionActive
          ? 'nav-map'
          : 'civ-shop-btn';
      } else if (hasCampfireInInventory) {
        if (!readiness.hasMapSpace) {
          subPhase = 'map_full_no_space';
          targetId = null;
          canClickNext = true;
          requiresInteraction = false;
        } else {
          canClickNext = false;
          requiresInteraction = true;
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
        }
      } else if (!canAffordCampfire && !isReplay) {
        subPhase = 'missing_coins_recovery';
        targetId = null;
        showRetryFocusCta = true;
        requiresInteraction = false;
        canClickNext = false;
      } else if (!canAffordCampfire && isReplay) {
        subPhase = 'replay_no_campfire';
        targetId = null;
        canClickNext = true;
        requiresInteraction = false;
      } else {
        canClickNext = false;
        requiresInteraction = true;
        if (signals.isCatalogOpen) {
          subPhase = 'shop_open_buy_campfire';
          targetId = 'shop-buy-line_hearth';
        } else if (signals.activeTab !== 'map' && !sessionActive) {
          targetId = 'nav-map';
        } else {
          targetId = 'civ-shop-btn';
        }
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
      const inspectedTarget =
        signals.inspectedBuildingDefId === TUTORIAL_CAMPFIRE_DEF_ID ||
        (isReplay && signals.inspectedBuildingDefId !== null);
      if (inspectedTarget) {
        targetId = null;
        canClickNext = true;
        requiresInteraction = false;
      } else if (hasCampfirePlaced || signals.placedBuildingCount > 0) {
        // Always require real tap when a building exists on map (both onboarding & replay)
        canClickNext = false;
        requiresInteraction = true;
        if (signals.activeTab !== 'map' && !sessionActive) {
          targetId = 'nav-map';
        } else {
          targetId = hasCampfirePlaced ? 'map-building-campfire' : 'map-placed-building';
        }
      } else if (isReplay) {
        subPhase = 'replay_no_campfire';
        targetId = null;
        canClickNext = true;
        requiresInteraction = false;
      } else if (hasCampfireInInventory && !readiness.hasMapSpace) {
        subPhase = 'map_full_no_space';
        targetId = null;
        canClickNext = true;
        requiresInteraction = false;
      } else {
        subPhase = !canAffordCampfire ? 'missing_coins_recovery' : 'default';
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
          targetId = hasCampfirePlaced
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
    showExitAbandonedCta,
  };
}
