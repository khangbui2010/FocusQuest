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
import { SettingsModal } from '../../src/ui/components/SettingsModal.tsx';
import { TimerView } from '../../src/ui/components/TimerView.tsx';
import {
  createDefaultTutorialState,
  resolveTutorialPresentation,
} from '../../src/core/tutorial/tutorialStateMachine.ts';
import { TutorialRuntimeSignals } from '../../src/core/tutorial/tutorialTypes.ts';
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
    allowedDomains: [],
    isDefault: true,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  };
}

test('P8.14 B1: TutorialOverlay renders Option A steps accurately in EN & VI with Skip, Later, and Next/Back controls', () => {
  const welcomeState = createDefaultTutorialState('active', 'onboarding', 'c1_welcome', 1000);
  const welcomePres = resolveTutorialPresentation(welcomeState, makeSignals());

  const enWelcomeHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(TutorialOverlay, {
        state: welcomeState,
        presentation: welcomePres,
        playerCoins: 0,
        isCatalogOpen: false,
        onNext: () => {},
        onBack: () => {},
        onSkip: () => {},
        onLater: () => {},
      })
    )
  );
  assert.ok(enWelcomeHtml.includes('data-testid="tutorial-overlay"'));
  assert.ok(enWelcomeHtml.includes('data-testid="tutorial-tooltip-card"'));
  assert.ok(enWelcomeHtml.includes('data-testid="tutorial-skip-btn"'));
  assert.ok(enWelcomeHtml.includes('data-testid="tutorial-later-btn"'));
  assert.ok(enWelcomeHtml.includes('data-testid="tutorial-next-btn"'));
  assert.ok(enWelcomeHtml.includes(EN_MESSAGES['tutorial.step.c1_welcome.title']));
  assert.ok(enWelcomeHtml.includes('Step 1/19'));

  // Step 11 (Campfire 6C, 0s), Step 13 (Standing Stone 25m & Rock Shelter 50m), Step 16 (Campfire Lv.1->2 4C)
  const step11State = createDefaultTutorialState('active', 'onboarding', 'c3_buy_campfire', 1000);
  const step11Pres = resolveTutorialPresentation(
    step11State,
    makeSignals({ isCatalogOpen: true })
  );
  const viStep11Html = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'vi' },
      React.createElement(TutorialOverlay, {
        state: step11State,
        presentation: step11Pres,
        playerCoins: 7.5,
        isCatalogOpen: true,
        onNext: () => {},
        onBack: () => {},
        onSkip: () => {},
        onLater: () => {},
      })
    )
  );
  assert.ok(viStep11Html.includes('Lửa trại'));
  assert.ok(viStep11Html.includes('0 giây'));
  assert.ok(!viStep11Html.includes('Hang đá') || !viStep11Html.includes('60 phút'));

  const step13State = createDefaultTutorialState('active', 'onboarding', 'c3_next_goals', 1000);
  const step13Pres = resolveTutorialPresentation(step13State, makeSignals({ hasCampfirePlaced: true }));
  const enStep13Html = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(TutorialOverlay, {
        state: step13State,
        presentation: step13Pres,
        playerCoins: 1.5,
        isCatalogOpen: false,
        onNext: () => {},
        onBack: () => {},
        onSkip: () => {},
        onLater: () => {},
      })
    )
  );
  assert.ok(enStep13Html.includes('25m'));
  assert.ok(enStep13Html.includes('50m'));
  assert.ok(enStep13Html.includes('Standing Stone'));
  assert.ok(enStep13Html.includes('Rock Shelter'));

  const step16State = createDefaultTutorialState('active', 'onboarding', 'c3_upgrade_cost', 1000);
  const step16Pres = resolveTutorialPresentation(
    step16State,
    makeSignals({ hasCampfirePlaced: true, inspectedBuildingDefId: 'line_hearth' })
  );
  const enStep16Html = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(TutorialOverlay, {
        state: step16State,
        presentation: step16Pres,
        playerCoins: 1.5,
        isCatalogOpen: false,
        onNext: () => {},
        onBack: () => {},
        onSkip: () => {},
        onLater: () => {},
      })
    )
  );
  assert.ok(enStep16Html.includes('7 Coins'));
  assert.ok(enStep16Html.includes('Campfire'));
});

test('P8.14 B2: SettingsModal exposes Replay/Resume Tutorial cleanly with NO Reset Data button', () => {
  const html = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => {},
        chimeEnabled: true,
        onToggleChime: () => {},
        tutorialStatus: 'deferred',
        onReplayTutorial: () => {},
        onResumeTutorial: () => {},
      })
    )
  );
  assert.ok(html.includes('data-testid="settings-tutorial-section"'));
  assert.ok(html.includes('data-testid="settings-replay-tutorial-btn"'));
  assert.ok(html.includes('data-testid="settings-resume-tutorial-btn"'));
  assert.ok(!html.toLowerCase().includes('reset all data'));
  assert.ok(!html.includes('settings-reset-data-btn'));
});

test('P8.14 B3: TimerView pre-fills suggestedTargetMinutes=5 while leaving duration picker controls interactive', () => {
  const html = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(TimerView, {
        session: null,
        activeProfile: makeProfile(),
        era: 'STONE_AGE',
        activeBonusRate: 0,
        isBonusLoading: false,
        onStartSession: async () => {},
        onPauseSession: async () => {},
        onResumeSession: async () => {},
        onGiveUpSession: async () => {},
        onFinishStopwatch: async () => {},
        onResetSession: async () => {},
        onRefreshSession: async () => {},
        isLoading: false,
        onOpenProfiles: () => {},
        suggestedTargetMinutes: 5,
      })
    )
  );
  const normalizedHtml = html.replace(/<!--.*?-->/g, '');
  assert.ok(normalizedHtml.includes('data-tutorial-target="focus-duration-picker"'));
  assert.ok(normalizedHtml.includes('data-tutorial-target="focus-start-btn"'));
  assert.ok(normalizedHtml.includes('>05<'));
  assert.ok(normalizedHtml.includes('+7.5'));
  assert.ok(normalizedHtml.includes('+25'));
});

test('P8.14 B4: EN/VI i18n parity and strict static code quality gates (zero any/@ts-ignore/eslint-disable/dynamic keys)', () => {
  const enKeys = Object.keys(EN_MESSAGES).sort();
  const viKeys = Object.keys(VI_MESSAGES).sort();
  assert.deepEqual(enKeys, viKeys);

  for (const key of enKeys) {
    if (key.startsWith('tutorial.') || key.startsWith('settings.tutorial.')) {
      const enVal = EN_MESSAGES[key as keyof typeof EN_MESSAGES];
      const viVal = VI_MESSAGES[key as keyof typeof VI_MESSAGES];
      assert.ok(typeof enVal === 'string' && enVal.trim().length > 0, `Empty EN value for ${key}`);
      assert.ok(typeof viVal === 'string' && viVal.trim().length > 0, `Empty VI value for ${key}`);
    }
  }

  const filesToCheck = [
    'src/core/tutorial/tutorialTypes.ts',
    'src/core/tutorial/tutorialCatalog.ts',
    'src/core/tutorial/tutorialStateMachine.ts',
    'src/storage/tutorialStorage.ts',
    'src/ui/components/TutorialOverlay.tsx',
  ];

  for (const rel of filesToCheck) {
    const abs = path.resolve(process.cwd(), rel);
    const content = fs.readFileSync(abs, 'utf8');
    assert.ok(
      !/[:<,\s]any\b|\bas\s+any\b|<any>|any\[\]/.test(content),
      `${rel} must not contain TypeScript 'any'`
    );
    assert.ok(!content.includes('@ts-ignore'), `${rel} must not contain @ts-ignore`);
    assert.ok(!content.includes('@ts-nocheck'), `${rel} must not contain @ts-nocheck`);
    assert.ok(!content.includes('eslint-disable'), `${rel} must not contain eslint-disable`);
    assert.ok(!/t\(`/.test(content), `${rel} must not use dynamic template literal t() calls`);
  }
});
