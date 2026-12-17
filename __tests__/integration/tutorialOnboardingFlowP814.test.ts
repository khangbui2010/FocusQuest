import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RewardEngine } from '../../src/core/reward/rewardEngine.ts';
import { getBuildingDefinition } from '../../src/core/civilization/buildingCatalog.ts';
import {
  addItemsToInventory,
  popUnitCostFromInventory,
} from '../../src/core/civilization/inventoryAndShop.ts';
import { evaluateBuildingUpgrade } from '../../src/core/civilization/buildingUpgrade.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import {
  advanceTutorialStep,
  reconcileTutorialWithSignals,
  resolveInitialTutorialState,
} from '../../src/core/tutorial/tutorialStateMachine.ts';
import { TUTORIAL_CAMPFIRE_DEF_ID } from '../../src/core/tutorial/tutorialCatalog.ts';

test('P8.14 C1: Fresh install Option A flow (5m focus -> 7.5C/25XP -> buy & place 6C Campfire -> 1.5C left, zero freebies)', () => {
  // 1. Fresh user state (0 Coins, 0 XP, 0 Focus minutes, 0 buildings)
  let coins = 0;
  let totalXP = 0;
  let lifetimeFocusMinutes = 0;
  let civState = createInitialCivilizationState();
  civState = { ...civState, founderRole: 'crafter' };

  const init = resolveInitialTutorialState({
    storedRaw: null,
    economy: { focusCoins: coins, totalXP, level: 1 },
    lifetimeFocusMinutes,
    civState,
    nowMs: 1000,
  });
  let tutorial = init.state;
  assert.equal(tutorial.status, 'active');
  assert.equal(tutorial.stepId, 'c1_welcome');

  // Tutorial never grants free Coins or buildings at start
  assert.equal(coins, 0);
  assert.equal(civState.buildings.length, 0);

  // 2. Walk Ch.1 -> Ch.2 Focus Setup (5m Countdown)
  tutorial = advanceTutorialStep(tutorial, 1010); // c1_header_stats
  tutorial = advanceTutorialStep(tutorial, 1020); // c1_shop_preview
  tutorial = advanceTutorialStep(tutorial, 1030); // c1_nav_focus
  tutorial = reconcileTutorialWithSignals(
    tutorial,
    {
      activeTab: 'focus',
      sessionStatus: null,
      sessionMode: null,
      focusCoins: coins,
      totalXP,
      lifetimeFocusMinutes,
      hasCampfirePlaced: false,
      hasCampfireInInventory: false,
      placedBuildingCount: 0,
      isCatalogOpen: false,
      isBuildBarOpen: false,
      buildBarSelectedItemKey: null,
      buildBarDraftCount: 0,
      inspectedBuildingDefId: null,
      isFounderModalOpen: false,
      isSettingsOpen: false,
      isHelpOpen: false,
      isProfileSheetOpen: false,
    },
    1040
  );
  assert.equal(tutorial.stepId, 'c2_focus_setup');

  // 3. Complete real 5-minute Countdown session via RewardEngine
  const reward = new RewardEngine().calculateReward({
    mode: 'COUNTDOWN',
    status: 'COMPLETED',
    targetMinutes: 5,
    actualFocusMinutes: 5,
  });
  assert.equal(reward.coinsEarned, 7.5);
  assert.equal(reward.xpEarned, 25);
  coins += reward.coinsEarned;
  totalXP += reward.xpEarned;
  lifetimeFocusMinutes += 5;

  tutorial = advanceTutorialStep(tutorial, 1050); // c2_active_profiles
  tutorial = advanceTutorialStep(tutorial, 1055); // c2_start_focus
  tutorial = reconcileTutorialWithSignals(
    tutorial,
    {
      activeTab: 'focus',
      sessionStatus: 'COMPLETED',
      sessionMode: 'COUNTDOWN',
      focusCoins: coins,
      totalXP,
      lifetimeFocusMinutes,
      hasCampfirePlaced: false,
      hasCampfireInInventory: false,
      placedBuildingCount: 0,
      isCatalogOpen: false,
      isBuildBarOpen: false,
      buildBarSelectedItemKey: null,
      buildBarDraftCount: 0,
      inspectedBuildingDefId: null,
      isFounderModalOpen: false,
      isSettingsOpen: false,
      isHelpOpen: false,
      isProfileSheetOpen: false,
    },
    1060
  );
  assert.equal(tutorial.stepId, 'c2_finish_session');

  // 4. Exit outcome (on COMPLETED) -> advances c2_finish_session to c2_map_coins before RESET_SESSION clears sessionStatus -> Map -> Chapter 3
  tutorial = advanceTutorialStep(tutorial, 1065);
  tutorial = reconcileTutorialWithSignals(
    tutorial,
    {
      activeTab: 'map',
      sessionStatus: null,
      sessionMode: null,
      focusCoins: coins,
      totalXP,
      lifetimeFocusMinutes,
      hasCampfirePlaced: false,
      hasCampfireInInventory: false,
      placedBuildingCount: 0,
      isCatalogOpen: false,
      isBuildBarOpen: false,
      buildBarSelectedItemKey: null,
      buildBarDraftCount: 0,
      inspectedBuildingDefId: null,
      isFounderModalOpen: false,
      isSettingsOpen: false,
      isHelpOpen: false,
      isProfileSheetOpen: false,
    },
    1070
  );
  assert.equal(tutorial.stepId, 'c2_map_coins');

  const campfireDef = getBuildingDefinition(TUTORIAL_CAMPFIRE_DEF_ID);
  assert.ok(campfireDef);
  assert.equal(campfireDef.baseCost, 6);
  assert.equal(campfireDef.unlockRequirements.minTotalFocusMinutes, 0);

  // Purchase Campfire into inventory for 6 Coins -> 1.5 Coins remaining
  coins -= campfireDef.baseCost;
  assert.equal(coins, 1.5);
  civState = {
    ...civState,
    inventory: addItemsToInventory(civState.inventory, {
      definitionId: campfireDef.id,
      era: 'STONE_AGE',
      startLevel: 1,
      unitCoins: [campfireDef.baseCost],
      now: 1080,
    }),
  };

  // Place Campfire onto grid (pop from inventory, instant 0s build)
  const popped = popUnitCostFromInventory(civState.inventory, campfireDef.id);
  assert.ok(popped);
  civState = {
    ...civState,
    inventory: popped.nextInventory,
    buildings: [
      {
        id: 'campfire-inst-1',
        definitionId: campfireDef.id,
        level: 1,
        position: { x: 4, y: 4 },
        placedAt: 1090,
      },
    ],
  };

  tutorial = advanceTutorialStep(tutorial, 1090); // c3_reopen_shop
  tutorial = reconcileTutorialWithSignals(
    tutorial,
    {
      activeTab: 'map',
      sessionStatus: null,
      sessionMode: null,
      focusCoins: coins,
      totalXP,
      lifetimeFocusMinutes,
      hasCampfirePlaced: true,
      hasCampfireInInventory: false,
      placedBuildingCount: 1,
      isCatalogOpen: false,
      isBuildBarOpen: false,
      buildBarSelectedItemKey: null,
      buildBarDraftCount: 0,
      inspectedBuildingDefId: null,
      isFounderModalOpen: false,
      isSettingsOpen: false,
      isHelpOpen: false,
      isProfileSheetOpen: false,
    },
    1100
  );
  assert.equal(tutorial.stepId, 'c3_repeat_loop');

  // Step 16 checks real upgrade cost for Campfire Lv.1 -> Lv.2 (cannot be afforded with 1.5C, motivating more focus)
  // Step 16 checks real upgrade cost & requirements for Campfire Lv.1 -> Lv.2
  const upgradeAtLv1 = evaluateBuildingUpgrade({
    instance: civState.buildings[0],
    definition: campfireDef,
    currentEra: 'STONE_AGE',
    playerLevel: 1,
    playerCoins: coins,
  });
  assert.equal(upgradeAtLv1.canUpgrade, false);
  assert.equal(upgradeAtLv1.reason, 'PLAYER_LEVEL_REQUIRED');
  assert.equal(upgradeAtLv1.requiredPlayerLevel, 2);
  assert.equal(upgradeAtLv1.cost, 7);

  const upgradeAtLv2 = evaluateBuildingUpgrade({
    instance: civState.buildings[0],
    definition: campfireDef,
    currentEra: 'STONE_AGE',
    playerLevel: 2,
    playerCoins: coins,
  });
  assert.equal(upgradeAtLv2.canUpgrade, false);
  assert.equal(upgradeAtLv2.reason, 'INSUFFICIENT_COINS');
  assert.equal(upgradeAtLv2.cost, 7);
  assert.equal(upgradeAtLv2.shortfallCoins, 5.5);
});
