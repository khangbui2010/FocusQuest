import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TUTORIAL_CAMPFIRE_DEF_ID,
  TUTORIAL_ROCK_SHELTER_DEF_ID,
  TUTORIAL_STANDING_STONE_DEF_ID,
  TUTORIAL_STEP_ORDER,
  TUTORIAL_STEPS,
  getTutorialDynamicValues,
  getTutorialStepDefinition,
} from '../../src/core/tutorial/tutorialCatalog.ts';
import {
  advanceTutorialStep,
  createDefaultTutorialState,
  deferTutorial,
  hasExistingPlayerProgress,
  reconcileTutorialWithSignals,
  resolveInitialTutorialState,
  resolveTutorialPresentation,
  resumeDeferredTutorial,
  retreatTutorialStep,
  sanitizeTutorialState,
  skipTutorial,
  startTutorialReplay,
} from '../../src/core/tutorial/tutorialStateMachine.ts';
import {
  calculateUpgradeCost,
  getBuildingDefinition,
} from '../../src/core/civilization/buildingCatalog.ts';
import { RewardEngine } from '../../src/core/reward/rewardEngine.ts';
import { TutorialRuntimeSignals } from '../../src/core/tutorial/tutorialTypes.ts';

function makeSignals(overrides: Partial<TutorialRuntimeSignals> = {}): TutorialRuntimeSignals {
  return {
    activeTab: 'map',
    sessionStatus: null,
    sessionMode: null,
    focusCoins: 0,
    totalXP: 0,
    lifetimeFocusMinutes: 0,
    hasCampfirePlaced: false,
    hasCampfireInInventory: false,
    placedBuildingCount: 0,
    isCatalogOpen: false,
    isShopBannerPlaceNowVisible: false,
    isBuildBarOpen: false,
    buildBarSelectedItemKey: null,
    buildBarDraftCount: 0,
    inspectedBuildingDefId: null,
    isFounderModalOpen: false,
    isSettingsOpen: false,
    isHelpOpen: false,
    isProfileSheetOpen: false,
    isEraModalOpen: false,
    ...overrides,
  };
}

test('P8.14 A1: Tutorial catalog defines 19 sequential steps across 4 chapters and Option A dynamic values', () => {
  assert.equal(TUTORIAL_STEPS.length, 19);
  assert.equal(TUTORIAL_STEP_ORDER.length, 19);
  TUTORIAL_STEPS.forEach((step, idx) => {
    assert.equal(step.order, idx + 1);
  });

  const dynamic = getTutorialDynamicValues();
  const campfire = getBuildingDefinition(TUTORIAL_CAMPFIRE_DEF_ID);
  const standingStone = getBuildingDefinition(TUTORIAL_STANDING_STONE_DEF_ID);
  const rockShelter = getBuildingDefinition(TUTORIAL_ROCK_SHELTER_DEF_ID);

  assert.ok(campfire);
  assert.ok(standingStone);
  assert.ok(rockShelter);

  assert.equal(dynamic.campfireCost, campfire.baseCost);
  assert.equal(dynamic.campfireCost, 6);
  assert.equal(dynamic.campfireBuildSeconds, campfire.placeJob?.durationSeconds ?? 0);
  assert.equal(dynamic.campfireBuildSeconds, 0);
  assert.equal(dynamic.campfireUpgradeLv1To2Cost, calculateUpgradeCost(campfire, 1));
  assert.equal(dynamic.standingStoneMinutes, standingStone.unlockRequirements.minTotalFocusMinutes);
  assert.equal(dynamic.rockShelterMinutes, rockShelter.unlockRequirements.minTotalFocusMinutes);
  assert.equal(dynamic.suggestedFocusMinutes, 5);

  const reward = new RewardEngine().calculateReward({
    mode: 'COUNTDOWN',
    status: 'COMPLETED',
    targetMinutes: 5,
    actualFocusMinutes: 5,
  });
  assert.equal(dynamic.suggestedCoinsReward, reward.coinsEarned);
  assert.equal(dynamic.suggestedXpReward, reward.xpEarned);
  assert.equal(dynamic.suggestedCoinsReward, 7.5);
  assert.equal(dynamic.suggestedXpReward, 25);
});

test('P8.14 A2: Initial tutorial resolution differentiates brand-new vs veteran users and sanitizes corrupt data', () => {
  const fresh = resolveInitialTutorialState({
    storedRaw: null,
    economy: { focusCoins: 0, totalXP: 0, level: 1 },
    lifetimeFocusMinutes: 0,
    civState: { buildings: [], inventory: [] },
    nowMs: 1000,
  });
  assert.equal(fresh.state.status, 'active');
  assert.equal(fresh.state.stepId, 'c1_welcome');
  assert.equal(fresh.needsPersist, true);

  const veteran = resolveInitialTutorialState({
    storedRaw: null,
    economy: { focusCoins: 15, totalXP: 50, level: 1 },
    lifetimeFocusMinutes: 10,
    civState: { buildings: [], inventory: [] },
    nowMs: 2000,
  });
  assert.equal(veteran.state.status, 'done');
  assert.equal(veteran.needsPersist, true);
  assert.equal(
    hasExistingPlayerProgress({
      economy: { focusCoins: 0, totalXP: 0, level: 1 },
      lifetimeFocusMinutes: 0,
      civState: { buildings: [{ id: 'b1', definitionId: 'line_hearth', level: 1, position: { x: 0, y: 0 }, placedAt: 1 }] },
    }),
    true
  );

  assert.equal(sanitizeTutorialState('corrupt'), null);
  assert.equal(sanitizeTutorialState({ v: 99, status: 'active' }), null);
  const repaired = sanitizeTutorialState({
    v: 1,
    status: 'BOGUS',
    mode: 'BAD',
    stepId: 'nonexistent',
    updatedAt: -5,
  });
  assert.ok(repaired);
  assert.equal(repaired.status, 'active');
  assert.equal(repaired.mode, 'onboarding');
  assert.equal(repaired.stepId, 'c1_welcome');
  assert.equal(repaired.updatedAt, 0);
});

test('P8.14 A3: Action-driven state machine reconciles Focus, Give Up rollback, Shop, Build Bar, and Details Inspection', () => {
  let state = createDefaultTutorialState('active', 'onboarding', 'c1_nav_focus', 1000);

  // Tapping Focus tab opens Ch.2 setup
  state = reconcileTutorialWithSignals(state, makeSignals({ activeTab: 'focus' }), 1001);
  assert.equal(state.stepId, 'c2_focus_setup');

  // Advancing through Active Profiles -> Start Focus -> starting session jumps to c2_running_overview
  state = advanceTutorialStep(state, 1002);
  assert.equal(state.stepId, 'c2_active_profiles');
  state = advanceTutorialStep(state, 1003);
  assert.equal(state.stepId, 'c2_start_focus');
  state = reconcileTutorialWithSignals(
    state,
    makeSignals({ activeTab: 'focus', sessionStatus: 'RUNNING', sessionMode: 'COUNTDOWN' }),
    1004
  );
  assert.equal(state.stepId, 'c2_running_overview');

  // Give Up rollback when Coins < 6 rolls back to c2_focus_setup with retry notice
  const rolledBack = reconcileTutorialWithSignals(
    state,
    makeSignals({ activeTab: 'focus', sessionStatus: 'ABANDONED', focusCoins: 0 }),
    1004
  );
  assert.equal(rolledBack.stepId, 'c2_focus_setup');
  assert.equal(rolledBack.giveUpRetryNotice, true);

  // Reopening popup after session completed -> c2_finish_session -> Exit & Return to Map (7.5 Coins) -> c2_map_coins
  state = reconcileTutorialWithSignals(
    state,
    makeSignals({ activeTab: 'focus', sessionStatus: 'COMPLETED', focusCoins: 7.5 }),
    1005
  );
  assert.equal(state.stepId, 'c2_finish_session');

  // If c2_finish_session ever sees null/idle without a session, reconcile retreats safely instead of jumping ahead
  const retreatedFromNull = reconcileTutorialWithSignals(
    state,
    makeSignals({ activeTab: 'map', sessionStatus: null, focusCoins: 7.5 }),
    1005
  );
  assert.equal(retreatedFromNull.stepId, 'c2_focus_setup');

  // Clicking real Exit & Return to Map on COMPLETED advances to c2_map_coins before resetting sessionStatus
  state = advanceTutorialStep(state, 1006);
  state = reconcileTutorialWithSignals(
    state,
    makeSignals({ activeTab: 'map', sessionStatus: null, focusCoins: 7.5 }),
    1006
  );
  assert.equal(state.stepId, 'c2_map_coins');

  // Chapter 3: Campfire purchase & placement sub-phases
  state = advanceTutorialStep(state, 1007);
  assert.equal(state.stepId, 'c3_reopen_shop');

  state = reconcileTutorialWithSignals(
    state,
    makeSignals({ activeTab: 'map', focusCoins: 7.5, isCatalogOpen: true }),
    1008
  );
  assert.equal(state.stepId, 'c3_buy_campfire');

  const buyPres = resolveTutorialPresentation(
    state,
    makeSignals({ activeTab: 'map', focusCoins: 7.5, isCatalogOpen: true })
  );
  assert.equal(buyPres.targetId, 'shop-buy-line_hearth');
  assert.equal(buyPres.subPhase, 'shop_open_buy_campfire');

  const bannerPres = resolveTutorialPresentation(
    state,
    makeSignals({
      activeTab: 'map',
      focusCoins: 1.5,
      isCatalogOpen: true,
      isShopBannerPlaceNowVisible: true,
      hasCampfireInInventory: true,
    })
  );
  assert.equal(bannerPres.targetId, 'shop-banner-place-now-btn');
  assert.equal(bannerPres.subPhase, 'shop_banner_place_now');

  const buildBarPlacePres = resolveTutorialPresentation(
    state,
    makeSignals({
      activeTab: 'map',
      focusCoins: 1.5,
      isBuildBarOpen: true,
      buildBarSelectedItemKey: 'line_hearth',
      buildBarDraftCount: 0,
      hasCampfireInInventory: true,
    })
  );
  assert.equal(buildBarPlacePres.targetId, 'map-grid-canvas');
  assert.equal(buildBarPlacePres.subPhase, 'build_bar_place_tile');

  const buildBarConfirmPres = resolveTutorialPresentation(
    state,
    makeSignals({
      activeTab: 'map',
      focusCoins: 1.5,
      isBuildBarOpen: true,
      buildBarSelectedItemKey: null,
      buildBarDraftCount: 1,
      hasCampfireInInventory: true,
    })
  );
  assert.equal(buildBarConfirmPres.targetId, 'build-bar-confirm-btn');
  assert.equal(buildBarConfirmPres.subPhase, 'build_bar_confirm');

  // Confirming placement auto-advances to c3_repeat_loop
  state = reconcileTutorialWithSignals(
    state,
    makeSignals({ activeTab: 'map', focusCoins: 1.5, hasCampfirePlaced: true, placedBuildingCount: 1 }),
    1009
  );
  assert.equal(state.stepId, 'c3_repeat_loop');

  // Next goals -> Select Campfire -> Inspect -> Actions -> Upgrade Cost -> Quests -> Awards/Done
  state = advanceTutorialStep(state, 1010);
  assert.equal(state.stepId, 'c3_next_goals');
  state = advanceTutorialStep(state, 1011);
  assert.equal(state.stepId, 'c3_select_campfire');

  state = reconcileTutorialWithSignals(
    state,
    makeSignals({
      activeTab: 'map',
      hasCampfirePlaced: true,
      placedBuildingCount: 1,
      inspectedBuildingDefId: 'line_hearth',
    }),
    1012
  );
  assert.equal(state.stepId, 'c3_building_actions');
  state = advanceTutorialStep(state, 1013);
  assert.equal(state.stepId, 'c3_upgrade_cost');
  state = advanceTutorialStep(state, 1014);
  assert.equal(state.stepId, 'c4_quests');
  state = advanceTutorialStep(state, 1015);
  assert.equal(state.stepId, 'c4_awards_settings');
  state = advanceTutorialStep(state, 1016);
  assert.equal(state.status, 'done');
});

test('P8.14 A4: Defer, Skip, Back, Replay safety, missing-coin edge case, and FounderModal yield work cleanly', () => {
  // Missing Coins recovery edge case on c3_buy_campfire (e.g. bought something else)
  const stuckState = createDefaultTutorialState('active', 'onboarding', 'c3_buy_campfire', 1000);
  const recoveryPres = resolveTutorialPresentation(
    stuckState,
    makeSignals({ focusCoins: 2, hasCampfirePlaced: false, hasCampfireInInventory: false })
  );
  assert.equal(recoveryPres.subPhase, 'missing_coins_recovery');
  assert.equal(recoveryPres.showRetryFocusCta, true);

  // FounderPickerModal yields overlay without losing active step
  const hiddenDuringFounder = resolveTutorialPresentation(
    stuckState,
    makeSignals({ isFounderModalOpen: true })
  );
  assert.equal(hiddenDuringFounder.visible, false);

  // Defer & Resume preserves exact step
  const deferred = deferTutorial(stuckState, 2000);
  assert.equal(deferred.status, 'deferred');
  assert.equal(deferred.deferredAtStepId, 'c3_buy_campfire');
  const resumed = resumeDeferredTutorial(deferred, 2100);
  assert.equal(resumed.status, 'active');
  assert.equal(resumed.stepId, 'c3_buy_campfire');

  // Back & Skip
  const backed = retreatTutorialStep(resumed, 2200);
  assert.equal(backed.stepId, 'c3_reopen_shop');
  const skipped = skipTutorial(backed, 2300);
  assert.equal(skipped.status, 'skipped');

  // Replay mode never traps a player who already spent Coins or finished Focus
  let replay = startTutorialReplay(3000);
  assert.equal(replay.mode, 'replay');
  assert.equal(replay.stepId, 'c1_welcome');
  replay = { ...replay, stepId: 'c3_buy_campfire' };
  const replayPres = resolveTutorialPresentation(
    replay,
    makeSignals({ focusCoins: 0, hasCampfirePlaced: false })
  );
  assert.equal(replayPres.subPhase, 'replay_no_campfire');
  assert.equal(replayPres.canClickNext, true);
  assert.equal(getTutorialStepDefinition('c4_awards_settings').order, 19);
});
