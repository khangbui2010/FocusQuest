import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { TutorialOverlay } from '../../src/ui/components/TutorialOverlay.tsx';
import { ProfileBottomSheet } from '../../src/ui/components/ProfileBottomSheet.tsx';
import {
  TUTORIAL_STEPS,
  getTutorialStepDefinition,
} from '../../src/core/tutorial/tutorialCatalog.ts';
import {
  createDefaultTutorialState,
  reconcileTutorialWithSignals,
  resolveTutorialPresentation,
} from '../../src/core/tutorial/tutorialStateMachine.ts';
import {
  TutorialRuntimeSignals,
  TutorialStepId,
} from '../../src/core/tutorial/tutorialTypes.ts';
import {
  computeScrollDeltaForRect,
  computeTooltipPlacement,
  isScrollableOverflow,
  scrollTargetIntoView,
} from '../../src/ui/utils/tutorialScroll.ts';
import { FocusProfile } from '../../src/types/profiles.ts';

function makeSignals(overrides: Partial<TutorialRuntimeSignals> = {}): TutorialRuntimeSignals {
  return {
    activeTab: 'map',
    sessionStatus: null,
    sessionMode: null,
    focusCoins: 7.5,
    totalXP: 25,
    lifetimeFocusMinutes: 5,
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

function makeProfile(): FocusProfile {
  return {
    id: 'profile-study',
    name: 'Study & Research',
    allowedDomains: ['wikipedia.org'],
    isDefault: true,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  };
}

test('P8.15 A1: Auto-scroll geometry & tooltip placement avoid spotlight overlap inside 400x600 popup', () => {
  assert.equal(isScrollableOverflow('auto'), true);
  assert.equal(isScrollableOverflow('scroll'), true);
  assert.equal(isScrollableOverflow('overlay'), true);
  assert.equal(isScrollableOverflow('hidden'), false);
  assert.equal(isScrollableOverflow('visible'), false);

  // Target below viewport scrolls down; target above viewport scrolls up; visible target stays put
  assert.equal(computeScrollDeltaForRect(520, 580, 50, 450, 16), 146);
  assert.equal(computeScrollDeltaForRect(20, 60, 50, 450, 16), -46);
  assert.equal(computeScrollDeltaForRect(100, 160, 50, 450, 16), 0);
  // Oversized target aligns top within margin
  assert.equal(computeScrollDeltaForRect(120, 600, 50, 350, 16), 54);

  // Placement never overlaps targetRect across top, center, and bottom targets
  const samples = [
    { top: 10, left: 16, width: 368, height: 48 },
    { top: 200, left: 16, width: 368, height: 60 },
    { top: 470, left: 16, width: 368, height: 68 },
  ];
  const cardHeight = 190;
  for (const targetRect of samples) {
    const pos = computeTooltipPlacement({
      targetRect,
      containerWidth: 400,
      containerHeight: 600,
      cardHeight,
    });
    assert.ok(pos.top >= 8, `top ${pos.top} must respect top margin`);
    assert.ok(
      pos.top + cardHeight <= 592,
      `bottom ${pos.top + cardHeight} must fit inside 600px popup`
    );
    const overlapsSpotlight =
      pos.top < targetRect.top + targetRect.height && pos.top + cardHeight > targetRect.top;
    assert.equal(overlapsSpotlight, false, `tooltip overlapped target top=${targetRect.top}`);
  }

  // scrollTargetIntoView honors prefers-reduced-motion ('auto' vs 'smooth')
  const origWindow = (globalThis as { window?: unknown }).window;
  const scrollCalls: Array<{ top?: number; behavior?: ScrollBehavior }> = [];
  (globalThis as { window?: unknown }).window = {
    getComputedStyle: () => ({ overflowY: 'auto' }),
  };
  try {
    const boundary = { id: 'boundary' } as unknown as HTMLElement;
    const ancestor = {
      scrollHeight: 800,
      clientHeight: 300,
      parentElement: boundary,
      getBoundingClientRect: () => ({ top: 100, bottom: 400 }),
      scrollBy(opts: { top?: number; behavior?: ScrollBehavior }) {
        scrollCalls.push(opts);
      },
    } as unknown as HTMLElement;
    const target = {
      parentElement: ancestor,
      getBoundingClientRect: () => ({ top: 450, bottom: 500 }),
    } as unknown as HTMLElement;

    assert.equal(scrollTargetIntoView(target, boundary, true), true);
    assert.equal(scrollCalls[0]?.behavior, 'auto');
    assert.equal(scrollTargetIntoView(target, boundary, false), true);
    assert.equal(scrollCalls[1]?.behavior, 'smooth');
  } finally {
    (globalThis as { window?: unknown }).window = origWindow;
  }
});

test('P8.15 A2: c2_active_profiles is Step 6/19, ProfileBottomSheet fits compact inside popup, and TutorialOverlay avoids scrim lock', () => {
  assert.equal(TUTORIAL_STEPS.length, 19);
  const step6 = getTutorialStepDefinition('c2_active_profiles');
  const step7 = getTutorialStepDefinition('c2_start_focus');
  assert.equal(step6.order, 6);
  assert.equal(step7.order, 7);
  assert.equal(step6.chapter, 2);
  assert.equal(step6.requiresInteraction, false);

  // While on c2_active_profiles with sheet open, overlay stays visible and spotlights sheet
  const state = createDefaultTutorialState('active', 'onboarding', 'c2_active_profiles', 1000);
  const openPres = resolveTutorialPresentation(
    state,
    makeSignals({ activeTab: 'focus', isProfileSheetOpen: true })
  );
  assert.equal(openPres.visible, true);
  assert.equal(openPres.order, 6);
  assert.equal(openPres.totalSteps, 19);
  assert.equal(openPres.targetId, 'profile-sheet-overview');
  assert.equal(openPres.canClickNext, true);

  // If user closes ProfileBottomSheet manually, fallback target is Edit Profiles button
  const closedPres = resolveTutorialPresentation(
    state,
    makeSignals({ activeTab: 'focus', isProfileSheetOpen: false })
  );
  assert.equal(closedPres.visible, true);
  assert.equal(closedPres.targetId, 'focus-edit-profiles-btn');
  assert.equal(closedPres.canClickNext, true);

  // On other steps, open ProfileBottomSheet yields/hides the tutorial overlay
  const setupState = createDefaultTutorialState('active', 'onboarding', 'c2_focus_setup', 1000);
  const hiddenPres = resolveTutorialPresentation(
    setupState,
    makeSignals({ activeTab: 'focus', isProfileSheetOpen: true })
  );
  assert.equal(hiddenPres.visible, false);

  // ProfileBottomSheet compactForTutorial uses absolute inset-0 + h-[390px] + data-tutorial-target
  const sheetHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(ProfileBottomSheet, {
        isOpen: true,
        onClose: () => {},
        profiles: [makeProfile()],
        activeProfile: makeProfile(),
        isSessionActive: false,
        compactForTutorial: true,
        onSwitchProfile: async () => {},
        onCreateProfile: async () => {},
        onRenameProfile: async () => {},
        onDeleteProfile: async () => {},
        onAddDomain: async () => {},
        onRemoveDomain: async () => {},
      })
    )
  );
  assert.ok(sheetHtml.includes('absolute inset-0'));
  assert.ok(!sheetHtml.includes('fixed inset-0'));
  assert.ok(sheetHtml.includes('h-[390px] max-h-[390px]'));
  assert.ok(sheetHtml.includes('data-tutorial-target="profile-sheet-overview"'));

  // TutorialOverlay renders z-[60]/z-[61] above sheet when spotlighting profile-sheet-overview
  const overlayHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'vi' },
      React.createElement(TutorialOverlay, {
        state,
        presentation: openPres,
        playerCoins: 0,
        isCatalogOpen: false,
        onNext: () => {},
        onBack: () => {},
        onSkip: () => {},
        onLater: () => {},
      })
    )
  );
  assert.ok(overlayHtml.includes('z-[60]'));
  assert.ok(overlayHtml.includes('z-[61]'));
  assert.ok(overlayHtml.includes('6/19'));
});

test('P8.15 A3: Mandatory steps strictly disable Next + show hint until real action; info steps unlock Next; Replay never traps', () => {
  const mandatorySteps: readonly TutorialStepId[] = [
    'c1_shop_preview',
    'c1_nav_focus',
    'c2_start_focus',
    'c2_finish_session',
    'c3_reopen_shop',
    'c3_buy_campfire',
    'c3_select_campfire',
  ];

  // 1. Default onboarding signals for each step -> verify 7 mandatory vs 12 info steps
  const defaultOnboardingPresByStep: Record<TutorialStepId, boolean> = {
    c1_welcome: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c1_welcome', 1),
      makeSignals()
    ).canClickNext,
    c1_header_stats: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c1_header_stats', 1),
      makeSignals()
    ).canClickNext,
    c1_shop_preview: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c1_shop_preview', 1),
      makeSignals({ isCatalogOpen: false })
    ).canClickNext,
    c1_nav_focus: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c1_nav_focus', 1),
      makeSignals({ activeTab: 'map' })
    ).canClickNext,
    c2_focus_setup: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c2_focus_setup', 1),
      makeSignals({ activeTab: 'focus' })
    ).canClickNext,
    c2_active_profiles: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c2_active_profiles', 1),
      makeSignals({ activeTab: 'focus', isProfileSheetOpen: true })
    ).canClickNext,
    c2_start_focus: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c2_start_focus', 1),
      makeSignals({ activeTab: 'focus' })
    ).canClickNext,
    c2_running_overview: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c2_running_overview', 1),
      makeSignals({ activeTab: 'focus', sessionStatus: 'RUNNING' })
    ).canClickNext,
    c2_finish_session: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c2_finish_session', 1),
      makeSignals({ activeTab: 'focus', sessionStatus: 'RUNNING' })
    ).canClickNext,
    c2_map_coins: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c2_map_coins', 1),
      makeSignals({ activeTab: 'map' })
    ).canClickNext,
    c3_reopen_shop: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c3_reopen_shop', 1),
      makeSignals({ activeTab: 'map', focusCoins: 7.5 })
    ).canClickNext,
    c3_buy_campfire: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c3_buy_campfire', 1),
      makeSignals({ activeTab: 'map', focusCoins: 7.5, isCatalogOpen: true })
    ).canClickNext,
    c3_repeat_loop: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c3_repeat_loop', 1),
      makeSignals({ activeTab: 'map', hasCampfirePlaced: true })
    ).canClickNext,
    c3_next_goals: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c3_next_goals', 1),
      makeSignals({ activeTab: 'map', hasCampfirePlaced: true })
    ).canClickNext,
    c3_select_campfire: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c3_select_campfire', 1),
      makeSignals({ activeTab: 'map', hasCampfirePlaced: true })
    ).canClickNext,
    c3_building_actions: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c3_building_actions', 1),
      makeSignals({ activeTab: 'map', hasCampfirePlaced: true, inspectedBuildingDefId: 'line_hearth' })
    ).canClickNext,
    c3_upgrade_cost: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c3_upgrade_cost', 1),
      makeSignals({ activeTab: 'map', hasCampfirePlaced: true, inspectedBuildingDefId: 'line_hearth' })
    ).canClickNext,
    c4_quests: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c4_quests', 1),
      makeSignals({ activeTab: 'quests' })
    ).canClickNext,
    c4_awards_settings: resolveTutorialPresentation(
      createDefaultTutorialState('active', 'onboarding', 'c4_awards_settings', 1),
      makeSignals({ activeTab: 'awards' })
    ).canClickNext,
  };

  for (const step of TUTORIAL_STEPS) {
    const isMandatory = mandatorySteps.includes(step.id);
    assert.equal(
      defaultOnboardingPresByStep[step.id],
      !isMandatory,
      `Step ${step.id} expected canClickNext=${!isMandatory}`
    );
  }

  // 2. c1_shop_preview locks Next when closed, unlocks Next once catalog opens
  const shopClosedState = createDefaultTutorialState('active', 'onboarding', 'c1_shop_preview', 1);
  const shopClosedPres = resolveTutorialPresentation(
    shopClosedState,
    makeSignals({ isCatalogOpen: false })
  );
  assert.equal(shopClosedPres.canClickNext, false);
  assert.equal(shopClosedPres.requiresInteraction, true);

  const lockedHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(TutorialOverlay, {
        state: shopClosedState,
        presentation: shopClosedPres,
        playerCoins: 0,
        isCatalogOpen: false,
        onNext: () => {},
        onBack: () => {},
        onSkip: () => {},
        onLater: () => {},
      })
    )
  );
  assert.ok(lockedHtml.includes('data-testid="tutorial-next-btn"'));
  assert.ok(lockedHtml.includes('disabled'));
  assert.ok(lockedHtml.includes('aria-disabled="true"'));
  assert.ok(lockedHtml.includes('data-testid="tutorial-action-hint"'));

  const shopOpenPres = resolveTutorialPresentation(
    shopClosedState,
    makeSignals({ isCatalogOpen: true })
  );
  assert.equal(shopOpenPres.canClickNext, true);
  assert.equal(shopOpenPres.requiresInteraction, false);

  const unlockedHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(TutorialOverlay, {
        state: shopClosedState,
        presentation: shopOpenPres,
        playerCoins: 0,
        isCatalogOpen: true,
        onNext: () => {},
        onBack: () => {},
        onSkip: () => {},
        onLater: () => {},
      })
    )
  );
  assert.ok(unlockedHtml.includes('data-testid="tutorial-next-btn"'));
  assert.ok(unlockedHtml.includes('aria-disabled="false"'));
  assert.ok(!unlockedHtml.includes('data-testid="tutorial-action-hint"'));

  // 3. Switching to Focus from c1_nav_focus automatically advances to c2_focus_setup
  const afterFocusNav = reconcileTutorialWithSignals(
    createDefaultTutorialState('active', 'onboarding', 'c1_nav_focus', 1),
    makeSignals({ activeTab: 'focus' }),
    2
  );
  assert.equal(afterFocusNav.stepId, 'c2_focus_setup');

  // 4. Strict whitelist in Replay too: Next only unlocks when action succeeds OR physical impossibility holds
  const replayNavFocus = resolveTutorialPresentation(
    createDefaultTutorialState('active', 'replay', 'c1_nav_focus', 1),
    makeSignals({ activeTab: 'map' })
  );
  assert.equal(replayNavFocus.canClickNext, false);

  // c2_start_focus locks Next in Replay until sessionStatus === 'RUNNING'
  const replayStartIdle = resolveTutorialPresentation(
    createDefaultTutorialState('active', 'replay', 'c2_start_focus', 1),
    makeSignals({ activeTab: 'focus', sessionStatus: null })
  );
  assert.equal(replayStartIdle.canClickNext, false);
  const replayStartRunning = resolveTutorialPresentation(
    createDefaultTutorialState('active', 'replay', 'c2_start_focus', 1),
    makeSignals({ activeTab: 'focus', sessionStatus: 'RUNNING' })
  );
  assert.equal(replayStartRunning.canClickNext, true);

  // c2_finish_session locks Next when idle/PAUSED/RUNNING/ABANDONED and unlocks only on COMPLETED
  const replayFinishIdle = resolveTutorialPresentation(
    createDefaultTutorialState('active', 'replay', 'c2_finish_session', 1),
    makeSignals({ activeTab: 'map', sessionStatus: null })
  );
  assert.equal(replayFinishIdle.canClickNext, false);
  assert.equal(replayFinishIdle.subPhase, 'no_active_session');

  // c3_reopen_shop is free so it requires opening shop before unlocking Next even in Replay
  const replayReopenClosed = resolveTutorialPresentation(
    createDefaultTutorialState('active', 'replay', 'c3_reopen_shop', 1),
    makeSignals({ activeTab: 'map', focusCoins: 0, isCatalogOpen: false })
  );
  assert.equal(replayReopenClosed.canClickNext, false);
  const replayReopenOpen = resolveTutorialPresentation(
    createDefaultTutorialState('active', 'replay', 'c3_reopen_shop', 1),
    makeSignals({ activeTab: 'map', focusCoins: 0, isCatalogOpen: true })
  );
  assert.equal(replayReopenOpen.canClickNext, true);

  // c3_buy_campfire & c3_select_campfire unlock Next ONLY when genuinely impossible (0C / empty map in Replay)
  for (const stepId of ['c3_buy_campfire', 'c3_select_campfire'] as const) {
    const replayImpossible = resolveTutorialPresentation(
      createDefaultTutorialState('active', 'replay', stepId, 1),
      makeSignals({ activeTab: 'map', focusCoins: 0, placedBuildingCount: 0, sessionStatus: null })
    );
    assert.equal(replayImpossible.canClickNext, true, `Replay impossible ${stepId} must unlock Next`);
  }
  const replaySelectWithBuilding = resolveTutorialPresentation(
    createDefaultTutorialState('active', 'replay', 'c3_select_campfire', 1),
    makeSignals({ activeTab: 'map', focusCoins: 0, placedBuildingCount: 1, inspectedBuildingDefId: null })
  );
  assert.equal(replaySelectWithBuilding.canClickNext, false);

  // P8.15-FIX: c2_finish_session locks Next during RUNNING/PAUSED even in replay, and unlocks on COMPLETED
  const completedOnboardingFinish = resolveTutorialPresentation(
    createDefaultTutorialState('active', 'onboarding', 'c2_finish_session', 1),
    makeSignals({ activeTab: 'focus', sessionStatus: 'COMPLETED' })
  );
  assert.equal(completedOnboardingFinish.canClickNext, true);
  assert.equal(completedOnboardingFinish.subPhase, 'session_completed_exit');

  for (const activeStatus of ['RUNNING', 'PAUSED'] as const) {
    const replayActiveFinish = resolveTutorialPresentation(
      createDefaultTutorialState('active', 'replay', 'c2_finish_session', 1),
      makeSignals({ activeTab: 'focus', sessionStatus: activeStatus })
    );
    assert.equal(replayActiveFinish.canClickNext, false, `Replay c2_finish_session must lock Next while ${activeStatus}`);
    assert.equal(replayActiveFinish.subPhase, 'session_still_running');
  }
});

test('P8.15 static quality gate: tutorialScroll & themeMode contain zero any/@ts-ignore/eslint-disable', () => {
  for (const rel of ['src/ui/utils/tutorialScroll.ts', 'src/core/theme/themeMode.ts']) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.ok(
      !/[:<,\s]any\b|\bas\s+any\b|<any>|any\[\]/.test(content),
      `${rel} must not contain TypeScript 'any'`
    );
    assert.ok(!content.includes('@ts-ignore'), `${rel} must not contain @ts-ignore`);
    assert.ok(!content.includes('@ts-nocheck'), `${rel} must not contain @ts-nocheck`);
    assert.ok(!content.includes('eslint-disable'), `${rel} must not contain eslint-disable`);
  }
});
