import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES } from '../../src/i18n/locales/vi.ts';
import { TutorialOverlay } from '../../src/ui/components/TutorialOverlay.tsx';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { applyCostDiscount } from '../../src/core/civilization/villagerBuffs.ts';
import { getSessionRewardPreview } from '../../src/core/reward/rewardPreview.ts';
import { RewardEngine } from '../../src/core/reward/rewardEngine.ts';
import {
  TUTORIAL_CAMPFIRE_DEF_ID,
  computeSuggestedTutorialFocusMinutes,
  getTutorialDynamicValues,
} from '../../src/core/tutorial/tutorialCatalog.ts';
import {
  advanceTutorialStep,
  canAffordTutorialPurchase,
  createDefaultTutorialState,
  evaluateTutorialPurchaseReadiness,
  hasGridPlacementSpace,
  reconcileTutorialWithSignals,
  resolveTutorialPresentation,
} from '../../src/core/tutorial/tutorialStateMachine.ts';
import {
  TutorialRuntimeSignals,
  TutorialStepId,
} from '../../src/core/tutorial/tutorialTypes.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import { SessionStatus } from '../../src/types/session.ts';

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

function makeCampfireBuilding(id: string, x: number, y: number): BuildingInstance {
  return {
    id,
    definitionId: TUTORIAL_CAMPFIRE_DEF_ID,
    level: 1,
    position: { x, y },
    placedAt: 1000,
  };
}

test('P8.15-FIX 1: c2_finish_session strictly disables Next while RUNNING/PAUSED (03:53 repro) in both onboarding & replay, unlocking only when COMPLETED', () => {
  for (const mode of ['onboarding', 'replay'] as const) {
    for (const status of ['RUNNING', 'PAUSED'] as const) {
      const state = createDefaultTutorialState('active', mode, 'c2_finish_session', 1000);
      const signals = makeSignals({
        activeTab: 'focus',
        sessionStatus: status,
        sessionMode: 'COUNTDOWN',
      });
      const reconciled = reconcileTutorialWithSignals(state, signals, 1001);
      assert.equal(reconciled.stepId, 'c2_finish_session');

      const pres = resolveTutorialPresentation(reconciled, signals);
      assert.equal(pres.visible, true);
      assert.equal(pres.canClickNext, false, `${mode} ${status} must lock Next`);
      assert.equal(pres.requiresInteraction, true);
      assert.equal(pres.subPhase, 'session_still_running');
      assert.equal(pres.targetId, 'focus-running-timer');

      for (const locale of ['en', 'vi'] as const) {
        const html = renderToString(
          React.createElement(
            I18nProvider,
            { locale },
            React.createElement(TutorialOverlay, {
              state: reconciled,
              presentation: pres,
              playerCoins: 0,
              isCatalogOpen: false,
              onNext: () => {},
              onBack: () => {},
              onSkip: () => {},
              onLater: () => {},
            })
          )
        );
        assert.ok(html.includes('disabled'));
        assert.ok(html.includes('aria-disabled="true"'));
        assert.ok(html.includes('data-testid="tutorial-action-hint"'));
        const expectedHint =
          locale === 'en'
            ? EN_MESSAGES['tutorial.common.finishSessionHint']
            : VI_MESSAGES['tutorial.common.finishSessionHint'];
        assert.ok(html.includes(expectedHint), `Missing finishSessionHint for ${locale}`);
      }
    }
  }

  // Once Countdown completes (7.88C / 25XP), Next unlocks alongside Exit & Return to Map
  const completedSignals = makeSignals({
    activeTab: 'focus',
    sessionStatus: 'COMPLETED',
    sessionMode: 'COUNTDOWN',
    focusCoins: 7.875,
    totalXP: 25,
    lifetimeFocusMinutes: 5,
    coinBonusRate: 0.05,
  });
  const finishState = createDefaultTutorialState('active', 'onboarding', 'c2_finish_session', 1000);
  const completedPres = resolveTutorialPresentation(finishState, completedSignals);
  assert.equal(completedPres.canClickNext, true);
  assert.equal(completedPres.requiresInteraction, false);
  assert.equal(completedPres.subPhase, 'session_completed_exit');
  assert.equal(completedPres.targetId, 'focus-outcome-exit-btn');

  // Clicking Next from COMPLETED advances cleanly to c2_map_coins
  const afterNext = advanceTutorialStep(finishState, 2000);
  assert.equal(afterNext.stepId, 'c2_map_coins');
});

test('P8.15-FIX 2: Give Up, short Stopwatch (< 6C), and post-Focus Coin spending auto-retreat safely to c2_focus_setup', () => {
  // Case A: Give Up from c2_running_overview with 0 Coins -> retreat with retryReason='give_up'
  const runningState = createDefaultTutorialState('active', 'onboarding', 'c2_running_overview', 1000);
  const afterGiveUp = reconcileTutorialWithSignals(
    runningState,
    makeSignals({ activeTab: 'focus', sessionStatus: 'ABANDONED', focusCoins: 0 }),
    1001
  );
  assert.equal(afterGiveUp.stepId, 'c2_focus_setup');
  assert.equal(afterGiveUp.retryReason, 'give_up');
  assert.equal(afterGiveUp.giveUpRetryNotice, true);

  // While ABANDONED outcome is still visible on screen, c2_focus_setup spotlights Exit, locks Next, and offers Exit CTA
  const setupWhileAbandoned = resolveTutorialPresentation(
    afterGiveUp,
    makeSignals({ activeTab: 'focus', sessionStatus: 'ABANDONED', focusCoins: 0 })
  );
  assert.equal(setupWhileAbandoned.targetId, 'focus-outcome-exit-btn');
  assert.equal(setupWhileAbandoned.subPhase, 'session_abandoned_exit');
  assert.equal(setupWhileAbandoned.canClickNext, false);
  assert.equal(setupWhileAbandoned.showExitAbandonedCta, true);

  // Once user clicks Exit (sessionStatus returns to null), c2_focus_setup unlocks Next
  const setupAfterExit = resolveTutorialPresentation(
    afterGiveUp,
    makeSignals({ activeTab: 'focus', sessionStatus: null, focusCoins: 0 })
  );
  assert.equal(setupAfterExit.targetId, 'focus-duration-picker');
  assert.equal(setupAfterExit.canClickNext, true);

  // Case B: Short 5m Stopwatch grants 5 Coins (< 6C Campfire) and exits to Map -> auto-retreats with insufficient_coins
  const finishState = createDefaultTutorialState('active', 'onboarding', 'c2_finish_session', 1000);
  const afterShortStopwatchExit = reconcileTutorialWithSignals(
    finishState,
    makeSignals({
      activeTab: 'map',
      sessionStatus: null,
      focusCoins: 5,
      totalXP: 15,
      lifetimeFocusMinutes: 5,
    }),
    1002
  );
  assert.equal(afterShortStopwatchExit.stepId, 'c2_focus_setup');
  assert.equal(afterShortStopwatchExit.retryReason, 'insufficient_coins');

  // Case C: User spends Coins before buying Campfire during c2_map_coins / c3_reopen_shop / c3_buy_campfire / c3_select_campfire
  for (const stepId of [
    'c2_map_coins',
    'c3_reopen_shop',
    'c3_buy_campfire',
    'c3_select_campfire',
  ] as const) {
    const recovered = reconcileTutorialWithSignals(
      createDefaultTutorialState('active', 'onboarding', stepId, 1000),
      makeSignals({ activeTab: 'map', focusCoins: 2, hasCampfirePlaced: false, hasCampfireInInventory: false }),
      1003
    );
    assert.equal(recovered.stepId, 'c2_focus_setup', `${stepId} with 2C must retreat to c2_focus_setup`);
    assert.equal(recovered.retryReason, 'insufficient_coins');
  }

  // Case D: Onboarding UI displays clear shortfall & suggested focus minutes when retryReason='insufficient_coins'
  const setupInsufficientHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(TutorialOverlay, {
        state: afterShortStopwatchExit,
        presentation: resolveTutorialPresentation(
          afterShortStopwatchExit,
          makeSignals({ activeTab: 'focus', focusCoins: 5 })
        ),
        playerCoins: 5,
        coinBonusRate: 0.05,
        isCatalogOpen: false,
        onNext: () => {},
        onBack: () => {},
        onSkip: () => {},
        onLater: () => {},
      })
    )
  );
  assert.ok(setupInsufficientHtml.includes('5'));
  assert.ok(setupInsufficientHtml.includes('1'));
  assert.ok(setupInsufficientHtml.includes('7.88'));
  assert.ok(setupInsufficientHtml.includes('+5%'));
});

test('P8.15-FIX 3: Catalog/unlock/cap/map-space helpers accurately prevent purchase & placement traps', () => {
  // Real catalog cost with discount
  const discountedCost = applyCostDiscount(6, 0.25);
  assert.ok(discountedCost < 6 && discountedCost >= 1);
  assert.equal(
    canAffordTutorialPurchase({ focusCoins: discountedCost, buildCostDiscountRate: 0.25 }),
    true
  );
  assert.equal(
    canAffordTutorialPurchase({ focusCoins: discountedCost - 0.1, buildCostDiscountRate: 0.25 }),
    false
  );

  // Unlock gate check (Standing Stone requires 25m focus)
  assert.equal(
    canAffordTutorialPurchase({
      targetDefId: 'line_monument',
      focusCoins: 100,
      lifetimeFocusMinutes: 10,
    }),
    false
  );
  assert.equal(
    canAffordTutorialPurchase({
      targetDefId: 'line_monument',
      focusCoins: 100,
      lifetimeFocusMinutes: 25,
    }),
    true
  );

  // Stone Age ownership cap for Campfire (max 3 placed + inventory combined)
  const threeCampfires = [
    makeCampfireBuilding('c1', 0, 0),
    makeCampfireBuilding('c2', 1, 0),
    makeCampfireBuilding('c3', 2, 0),
  ];
  const capped = evaluateTutorialPurchaseReadiness({
    focusCoins: 50,
    buildings: threeCampfires,
  });
  assert.equal(capped.limitReached, true);
  assert.equal(capped.canAffordCampfire, false);

  // Grid space check: empty Stone Age 8x8 has space; filled 8x8 has zero space and transitions cleanly to map_full_no_space
  const fullGrid = new GridMap();
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      fullGrid.placeBuilding(`occ_${x}_${y}`, { x, y }, { width: 1, height: 1 });
    }
  }
  const fullSnapshot = fullGrid.toSnapshot();
  assert.equal(hasGridPlacementSpace(new GridMap().toSnapshot(), { width: 1, height: 1 }), true);
  assert.equal(hasGridPlacementSpace(fullSnapshot, { width: 1, height: 1 }), false);

  const mapFullPres = resolveTutorialPresentation(
    createDefaultTutorialState('active', 'onboarding', 'c3_buy_campfire', 1000),
    makeSignals({
      activeTab: 'map',
      focusCoins: 0,
      hasCampfireInInventory: true,
      grid: fullSnapshot,
    })
  );
  assert.equal(mapFullPres.subPhase, 'map_full_no_space');
  assert.equal(mapFullPres.canClickNext, true);
  assert.equal(mapFullPres.targetId, null);
});

// Combination formula: 13 steps x 4 coinBuckets x 5 sessionStatuses x 3 ownershipStates x 2 mapSpaces x 2 modes = 1,560
test('P8.15-FIX 4: Exhaustive state-machine matrix confirms ZERO terminal dead-ends across critical steps, coins, session statuses, map space, & modes', () => {
  const stepsToCheck: readonly TutorialStepId[] = [
    'c1_shop_preview',
    'c1_nav_focus',
    'c2_focus_setup',
    'c2_active_profiles',
    'c2_start_focus',
    'c2_running_overview',
    'c2_finish_session',
    'c2_map_coins',
    'c3_reopen_shop',
    'c3_buy_campfire',
    'c3_select_campfire',
    'c3_building_actions',
    'c3_upgrade_cost',
  ];
  const coinBuckets = [0, 5, 6, 7.875] as const;
  const sessionStatuses: readonly (SessionStatus | null)[] = [
    null,
    'RUNNING',
    'PAUSED',
    'COMPLETED',
    'ABANDONED',
  ];
  const ownershipStates = ['none', 'inventory', 'placed'] as const;
  const mapSpaces = [true, false] as const;
  const modes = ['onboarding', 'replay'] as const;

  let checkedCombinations = 0;

  for (const mode of modes) {
    for (const stepId of stepsToCheck) {
      for (const focusCoins of coinBuckets) {
        for (const sessionStatus of sessionStatuses) {
          for (const ownership of ownershipStates) {
            for (const hasMapSpaceForCampfire of mapSpaces) {
              const signals = makeSignals({
                activeTab:
                  sessionStatus === 'RUNNING' ||
                  sessionStatus === 'PAUSED' ||
                  sessionStatus === 'COMPLETED'
                    ? 'focus'
                    : stepId.startsWith('c2_') && stepId !== 'c2_map_coins'
                    ? 'focus'
                    : 'map',
                sessionStatus,
                sessionMode: sessionStatus ? 'COUNTDOWN' : null,
                focusCoins,
                hasCampfirePlaced: ownership === 'placed',
                hasCampfireInInventory: ownership === 'inventory',
                placedBuildingCount: ownership === 'placed' ? 1 : 0,
                hasMapSpaceForCampfire,
                inspectedBuildingDefId:
                  stepId === 'c3_building_actions' || stepId === 'c3_upgrade_cost'
                    ? TUTORIAL_CAMPFIRE_DEF_ID
                    : null,
              });

              const initial = createDefaultTutorialState('active', mode, stepId, 1000);
              const reconciled = reconcileTutorialWithSignals(initial, signals, 1001);
              const pres = resolveTutorialPresentation(reconciled, signals);

              const hasEscapeOrAction =
                pres.canClickNext ||
                pres.showRetryFocusCta ||
                (pres.requiresInteraction && pres.targetId !== null);

              assert.equal(
                hasEscapeOrAction,
                true,
                `Dead-end detected at mode=${mode}, initialStep=${stepId}, reconciled=${reconciled.stepId}, coins=${focusCoins}, status=${sessionStatus}, ownership=${ownership}, mapSpace=${hasMapSpaceForCampfire}`
              );
              checkedCombinations += 1;
            }
          }
        }
      }
    }
  }

  assert.equal(checkedCombinations, 13 * 4 * 5 * 3 * 2 * 2);
});

test('P8.15-FIX 5: Dynamic bonus-aware tutorial rewards match live RewardEngine/getSessionRewardPreview (7.88C +5% vs 7.5C 0%)', () => {
  // With Crafter Founder +5% (0.05) matching Chrome QA screenshot: 7.88 Coin (+5%), 25 XP
  const previewWithBonus = getSessionRewardPreview({
    mode: 'COUNTDOWN',
    targetMinutes: 5,
    coinBonusRate: 0.05,
  });
  const rewardWithBonus = new RewardEngine().calculateReward({
    mode: 'COUNTDOWN',
    status: 'COMPLETED',
    targetMinutes: 5,
    actualFocusMinutes: 5,
    coinBonuses: [{ id: 'founder-crafter', source: 'OTHER', rate: 0.05 }],
  });
  const dynamicBonus = getTutorialDynamicValues({
    coinBonusRate: 0.05,
    playerCoins: 7.875,
  });

  assert.equal(previewWithBonus.coins, 7.875);
  assert.equal(rewardWithBonus.coinsEarned, 7.875);
  assert.equal(dynamicBonus.suggestedCoinsReward, previewWithBonus.coins);
  assert.equal(dynamicBonus.suggestedXpReward, previewWithBonus.xp);
  assert.equal(dynamicBonus.coinBonusPercent, 5);
  assert.equal(dynamicBonus.remainingCoinsAfterCampfire, 1.875);
  assert.equal(
    computeSuggestedTutorialFocusMinutes({ targetCoins: 6, currentCoins: 0, coinBonusRate: 0.05 }),
    5
  );
  assert.equal(
    computeSuggestedTutorialFocusMinutes({ targetCoins: 10, currentCoins: 0, coinBonusRate: 0 }),
    10
  );

  // SSR Verification: c2_focus_setup & c3_buy_campfire show 7.88 (+5%) & 1.88 remaining when bonus=0.05
  const setupBonusState = createDefaultTutorialState('active', 'onboarding', 'c2_focus_setup', 1000);
  const setupBonusHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(TutorialOverlay, {
        state: setupBonusState,
        presentation: resolveTutorialPresentation(setupBonusState, makeSignals({ activeTab: 'focus' })),
        playerCoins: 0,
        coinBonusRate: 0.05,
        isCatalogOpen: false,
        onNext: () => {},
        onBack: () => {},
        onSkip: () => {},
        onLater: () => {},
      })
    )
  );
  assert.ok(setupBonusHtml.includes('7.88'));
  assert.ok(setupBonusHtml.includes('+5%'));
  assert.ok(setupBonusHtml.includes('25 XP'));

  const buyBonusState = createDefaultTutorialState('active', 'onboarding', 'c3_buy_campfire', 1000);
  const buyBonusHtmlEn = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(TutorialOverlay, {
        state: buyBonusState,
        presentation: resolveTutorialPresentation(
          buyBonusState,
          makeSignals({ activeTab: 'map', focusCoins: 7.875, isCatalogOpen: true })
        ),
        playerCoins: 7.875,
        coinBonusRate: 0.05,
        isCatalogOpen: true,
        onNext: () => {},
        onBack: () => {},
        onSkip: () => {},
        onLater: () => {},
      })
    )
  );
  assert.ok(buyBonusHtmlEn.includes('6'));
  assert.ok(buyBonusHtmlEn.includes('1.88'));

  // Without bonus: renders exact 7.5 Coins & 1.5 remaining
  const setupBaseHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(TutorialOverlay, {
        state: setupBonusState,
        presentation: resolveTutorialPresentation(setupBonusState, makeSignals({ activeTab: 'focus' })),
        playerCoins: 0,
        coinBonusRate: 0,
        isCatalogOpen: false,
        onNext: () => {},
        onBack: () => {},
        onSkip: () => {},
        onLater: () => {},
      })
    )
  );
  assert.ok(setupBaseHtml.includes('+7.5 Coins, +25 XP'));
  assert.ok(!setupBaseHtml.includes('+5%'));
});

test('P8.15-FIX static quality gate: modified tutorial modules contain zero any/@ts-ignore/eslint-disable/dynamic t()', () => {
  const files = [
    'src/core/tutorial/tutorialTypes.ts',
    'src/core/tutorial/tutorialCatalog.ts',
    'src/core/tutorial/tutorialStateMachine.ts',
    'src/ui/components/TutorialOverlay.tsx',
  ];
  for (const rel of files) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.ok(
      !/[:<,\s]any\b|\bas\s+any\b|<any>|any\[\]/.test(content),
      `${rel} must not contain TypeScript 'any'`
    );
    assert.ok(!content.includes('@ts-ignore'), `${rel} must not contain @ts-ignore`);
    assert.ok(!content.includes('@ts-nocheck'), `${rel} must not contain @ts-nocheck`);
    assert.ok(!content.includes('eslint-disable'), `${rel} must not contain eslint-disable`);
    assert.ok(!/t\(`/.test(content), `${rel} must not contain dynamic template-literal t() keys`);
  }
});

test('P8.15-FIX 6: Exhaustive mandatory-step whitelist (7 steps x 5 sessionStatus x 2 modes) + live sessionStatus copy + ABANDONED step-9 immediate retreat', () => {
  const mandatorySteps: readonly TutorialStepId[] = [
    'c1_shop_preview',
    'c1_nav_focus',
    'c2_start_focus',
    'c2_finish_session',
    'c3_reopen_shop',
    'c3_buy_campfire',
    'c3_select_campfire',
  ];
  const sessionStatuses: readonly (SessionStatus | null)[] = [
    null,
    'RUNNING',
    'PAUSED',
    'COMPLETED',
    'ABANDONED',
  ];
  const modes = ['onboarding', 'replay'] as const;

  let checkedMatrix = 0;

  for (const mode of modes) {
    for (const stepId of mandatorySteps) {
      for (const sessionStatus of sessionStatuses) {
        const state = createDefaultTutorialState('active', mode, stepId, 1000);

        // Negative signals: prerequisite action for each mandatory step is NOT satisfied
        const negativeSignals = makeSignals({
          activeTab:
            stepId === 'c2_start_focus' || stepId === 'c2_finish_session' ? 'focus' : 'map',
          sessionStatus,
          sessionMode: sessionStatus ? 'COUNTDOWN' : null,
          focusCoins: 10,
          isCatalogOpen: false,
          hasCampfirePlaced: stepId === 'c3_select_campfire',
          hasCampfireInInventory: false,
          placedBuildingCount: stepId === 'c3_select_campfire' ? 1 : 0,
          hasMapSpaceForCampfire: true,
          inspectedBuildingDefId: null,
        });
        const negPres = resolveTutorialPresentation(state, negativeSignals);

        if (stepId === 'c2_start_focus') {
          assert.equal(
            negPres.canClickNext,
            sessionStatus === 'RUNNING',
            `c2_start_focus (${mode}, ${sessionStatus}) unlocks Next IFF RUNNING`
          );
        } else if (stepId === 'c2_finish_session') {
          assert.equal(
            negPres.canClickNext,
            sessionStatus === 'COMPLETED',
            `c2_finish_session (${mode}, ${sessionStatus}) unlocks Next IFF COMPLETED`
          );
        } else {
          assert.equal(
            negPres.canClickNext,
            false,
            `${stepId} (${mode}, ${sessionStatus}) must lock Next when negative condition holds`
          );
        }

        // Positive signals: exact success condition for each mandatory step IS satisfied
        const positiveSignals = makeSignals({
          activeTab: 'focus',
          sessionStatus:
            stepId === 'c2_start_focus'
              ? 'RUNNING'
              : stepId === 'c2_finish_session'
              ? 'COMPLETED'
              : sessionStatus,
          sessionMode: 'COUNTDOWN',
          focusCoins: 10,
          isCatalogOpen: stepId === 'c1_shop_preview' || stepId === 'c3_reopen_shop',
          hasCampfirePlaced: stepId === 'c3_buy_campfire' || stepId === 'c3_select_campfire',
          placedBuildingCount: stepId === 'c3_buy_campfire' || stepId === 'c3_select_campfire' ? 1 : 0,
          inspectedBuildingDefId: stepId === 'c3_select_campfire' ? TUTORIAL_CAMPFIRE_DEF_ID : null,
        });
        const posPres = resolveTutorialPresentation(state, positiveSignals);
        assert.equal(
          posPres.canClickNext,
          true,
          `${stepId} (${mode}, ${sessionStatus}) must unlock Next when success condition holds`
        );

        checkedMatrix += 1;
      }
    }
  }
  assert.equal(checkedMatrix, 7 * 5 * 2);

  // c2_finish_session copy must strictly match live sessionStatus (never show "Finish active session" for null/ABANDONED)
  const step9State = createDefaultTutorialState('active', 'onboarding', 'c2_finish_session', 1000);
  for (const locale of ['en', 'vi'] as const) {
    const messages = locale === 'en' ? EN_MESSAGES : VI_MESSAGES;
    const renderStep9 = (status: SessionStatus | null) => {
      const signals = makeSignals({
        activeTab: 'focus',
        sessionStatus: status,
        sessionMode: status ? 'COUNTDOWN' : null,
      });
      return renderToString(
        React.createElement(
          I18nProvider,
          { locale },
          React.createElement(TutorialOverlay, {
            state: step9State,
            presentation: resolveTutorialPresentation(step9State, signals),
            playerCoins: 0,
            isCatalogOpen: false,
            onNext: () => {},
            onBack: () => {},
            onSkip: () => {},
            onLater: () => {},
            onExitAbandonedSession: () => {},
          })
        )
      );
    };

    const normalizeSsr = (html: string) => html.replaceAll('&amp;', '&').replaceAll('&#x27;', "'");

    const htmlNull = normalizeSsr(renderStep9(null));
    assert.ok(htmlNull.includes(messages['tutorial.step.c2_finish_session.bodyNoSession']));
    assert.ok(!htmlNull.includes(messages['tutorial.step.c2_finish_session.bodyRunning']));

    const htmlAbandoned = normalizeSsr(renderStep9('ABANDONED'));
    assert.ok(htmlAbandoned.includes(messages['tutorial.step.c2_focus_setup.bodyAbandonedOutcome']));
    assert.ok(!htmlAbandoned.includes(messages['tutorial.step.c2_finish_session.bodyRunning']));
    assert.ok(htmlAbandoned.includes('data-testid="tutorial-exit-abandoned-btn"'));

    const htmlRunning = normalizeSsr(renderStep9('RUNNING'));
    assert.ok(htmlRunning.includes(messages['tutorial.step.c2_finish_session.bodyRunning']));

    const htmlCompleted = normalizeSsr(renderStep9('COMPLETED'));
    assert.ok(htmlCompleted.includes(messages['tutorial.step.c2_finish_session.bodyCompleted']));
  }

  // ABANDONED on step 7/8/9 immediately retreats to c2_focus_setup (both onboarding & replay, even if player has Coins)
  for (const mode of modes) {
    for (const stepId of ['c2_start_focus', 'c2_running_overview', 'c2_finish_session'] as const) {
      for (const coins of [0, 10]) {
        const reconciled = reconcileTutorialWithSignals(
          createDefaultTutorialState('active', mode, stepId, 1000),
          makeSignals({
            activeTab: 'focus',
            sessionStatus: 'ABANDONED',
            sessionMode: 'COUNTDOWN',
            focusCoins: coins,
          }),
          1001
        );
        assert.equal(reconciled.stepId, 'c2_focus_setup', `${mode} ${stepId} coins=${coins}`);
        assert.equal(reconciled.retryReason, 'give_up');
        assert.equal(reconciled.giveUpRetryNotice, true);

        const pres = resolveTutorialPresentation(
          reconciled,
          makeSignals({ activeTab: 'focus', sessionStatus: 'ABANDONED', focusCoins: coins })
        );
        assert.equal(pres.canClickNext, false);
        assert.equal(pres.targetId, 'focus-outcome-exit-btn');
        assert.equal(pres.subPhase, 'session_abandoned_exit');
        assert.equal(pres.showExitAbandonedCta, true);
      }
    }

    // Null session on c2_finish_session never stays at step 9
    const reconciledNull = reconcileTutorialWithSignals(
      createDefaultTutorialState('active', mode, 'c2_finish_session', 1000),
      makeSignals({ activeTab: 'focus', sessionStatus: null, focusCoins: 10 }),
      1001
    );
    assert.notEqual(reconciledNull.stepId, 'c2_finish_session');
  }
});
