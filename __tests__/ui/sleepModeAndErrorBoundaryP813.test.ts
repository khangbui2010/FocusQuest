import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { TimerView } from '../../src/ui/components/TimerView.tsx';
import { RewardHelpModal } from '../../src/ui/components/RewardHelpModal.tsx';
import { ErrorBoundary } from '../../src/ui/components/ErrorBoundary.tsx';
import { Header } from '../../src/ui/components/Header.tsx';
import { Navbar } from '../../src/ui/components/Navbar.tsx';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { STOPWATCH_AWAY_TOLERANCE_MIN } from '../../src/core/timer/stopwatchSleep.ts';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES } from '../../src/i18n/locales/vi.ts';
import { FocusProfile } from '../../src/types/profiles.ts';
import { SessionSnapshot } from '../../src/types/session.ts';

type TimerViewProps = React.ComponentProps<typeof TimerView>;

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

function makeSleepPausedStopwatchSession(nowMs: number): SessionSnapshot {
  const startedAt = nowMs - 6 * 60 * 60_000;
  const pausedAt = startedAt + 120 * 60_000;
  return {
    id: 'sess-sleep-ui-1',
    mode: 'STOPWATCH',
    status: 'PAUSED',
    targetMinutes: 0,
    startedAt,
    currentPauseStartedAt: pausedAt,
    totalPauseMs: 0,
    pauseCount: 0,
    pauseHistory: [],
    lastHeartbeatAt: nowMs,
    lastCheckpointAt: pausedAt,
    accumulatedFocusMs: 120 * 60_000,
    completedAt: null,
    rewardProcessed: false,
    lockedMultiplier: 1.8,
    profileId: 'profile-study',
    autoPause: {
      reason: 'SLEEP_GAP',
      pausedAtMs: pausedAt,
      creditedGapMinutes: 120,
      awayMinutes: 360,
      detectedAtMs: nowMs,
    },
  };
}

function makeTimerProps(overrides: Partial<TimerViewProps> = {}): TimerViewProps {
  return {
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
    onAdvancePomodoroStage: async () => {},
    onResetSession: async () => {},
    onRefreshSession: async () => {},
    isLoading: false,
    onOpenProfiles: () => {},
    chimeEnabled: true,
    onToggleChime: async () => {},
    ...overrides,
  };
}

test('P8.13 A3: TimerView renders localized SLEEP_GAP banner with frozen clock, hides 5m auto-resume banner, and keeps manual PAUSED unaffected', () => {
  const t0 = 1700000000000;
  const sleepSession = makeSleepPausedStopwatchSession(t0);

  // EN render during SLEEP_GAP
  const enHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(TimerView, makeTimerProps({ session: sleepSession }))
    )
  );
  assert.ok(enHtml.includes('data-testid="stopwatch-sleep-pause-banner"'));
  assert.ok(enHtml.includes('role="status"'));
  assert.ok(!enHtml.includes('data-testid="pause-auto-resume-banner"'));
  assert.ok(enHtml.includes('data-testid="sleep-pause-resume-btn"'));
  assert.ok(enHtml.includes('data-testid="sleep-pause-finish-btn"'));
  assert.ok(enHtml.includes(EN_MESSAGES['timer.sleepPause.title']));
  assert.ok(enHtml.includes('360'));
  assert.ok(enHtml.includes('120'));
  assert.ok(enHtml.includes('>02:00:00<'), 'Stopwatch clock must freeze at credited 02:00:00 despite 6h elapsed');
  assert.ok(!enHtml.includes('NaN'));

  // VI render during SLEEP_GAP
  const viHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'vi' },
      React.createElement(TimerView, makeTimerProps({ session: sleepSession }))
    )
  );
  assert.ok(viHtml.includes('data-testid="stopwatch-sleep-pause-banner"'));
  assert.ok(viHtml.includes(VI_MESSAGES['timer.sleepPause.title']));
  assert.ok(viHtml.includes(VI_MESSAGES['timer.sleepPause.finishShort']));
  assert.ok(viHtml.includes('360') && viHtml.includes('120'));

  // Normal manual PAUSED session must still show pause-auto-resume-banner and NOT sleep banner
  const manualPauseSession: SessionSnapshot = {
    ...sleepSession,
    pauseCount: 1,
    currentPauseStartedAt: Date.now() - 30_000,
    autoPause: undefined,
  };
  const manualHtml = renderToString(
    React.createElement(TimerView, makeTimerProps({ session: manualPauseSession }))
  );
  assert.ok(manualHtml.includes('data-testid="pause-auto-resume-banner"'));
  assert.ok(!manualHtml.includes('data-testid="stopwatch-sleep-pause-banner"'));
});

test('P8.13 A3: RewardHelpModal documents the 120m Stopwatch Sleep Mode rule dynamically in EN & VI', () => {
  const enHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(RewardHelpModal, { isOpen: true, onClose: () => {} })
    )
  );
  const viHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'vi' },
      React.createElement(RewardHelpModal, { isOpen: true, onClose: () => {} })
    )
  );

  const expectedEn = EN_MESSAGES['help.settlementStopwatchSleepRule'].replaceAll(
    '{tolerance}',
    String(STOPWATCH_AWAY_TOLERANCE_MIN)
  );
  const expectedVi = VI_MESSAGES['help.settlementStopwatchSleepRule'].replaceAll(
    '{tolerance}',
    String(STOPWATCH_AWAY_TOLERANCE_MIN)
  );

  assert.ok(enHtml.includes(expectedEn));
  assert.ok(viHtml.includes(expectedVi));
});

test('P8.13 Part B: ErrorBoundary renders children cleanly, catches crashes with fallback UI (EN/VI), recovers via handleRecover, and isolates Header/Navbar from Map crash', () => {
  // 1. Healthy children render normally
  const healthyHtml = renderToString(
    React.createElement(
      ErrorBoundary,
      { scope: 'app', locale: 'en' },
      React.createElement('div', { 'data-testid': 'healthy-child' }, 'OK')
    )
  );
  assert.ok(healthyHtml.includes('data-testid="healthy-child"'));
  assert.ok(!healthyHtml.includes('data-testid="error-boundary-app"'));

  // 2. getDerivedStateFromError & componentDidCatch logging
  const boom = new Error('Simulated render crash');
  const derived = ErrorBoundary.getDerivedStateFromError(boom);
  assert.equal(derived.hasError, true);
  assert.equal(derived.error, boom);

  const loggedErrors: unknown[][] = [];
  const origConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    loggedErrors.push(args);
  };
  try {
    let resetCalls = 0;
    const ebApp = new ErrorBoundary({ scope: 'app', locale: 'en', onReset: () => { resetCalls += 1; } });
    ebApp.componentDidCatch(boom, { componentStack: '\n    at BrokenChild' });
    assert.equal(loggedErrors.length, 1);
    assert.ok(String(loggedErrors[0][0]).includes('[FocusQuest][ErrorBoundary:app]'));

    // Render EN fallback directly via crashed state simulation
    ebApp.state = derived;
    const appFallbackHtml = renderToString(ebApp.render() as React.ReactElement);
    assert.ok(appFallbackHtml.includes('role="alert"'));
    assert.ok(appFallbackHtml.includes('data-testid="error-boundary-app"'));
    assert.ok(appFallbackHtml.includes('data-testid="error-boundary-reset-app"'));
    assert.ok(appFallbackHtml.includes(EN_MESSAGES['errorBoundary.appTitle']));
    assert.ok(appFallbackHtml.includes(EN_MESSAGES['errorBoundary.reloadBtn']));

    // Simulate clicking reset/reload button -> clears state and calls onReset
    let nextStateApplied: unknown = null;
    ebApp.setState = (updater: unknown) => {
      nextStateApplied = updater;
    };
    const internal = ebApp as unknown as { handleRecover: () => void };
    internal.handleRecover();
    assert.equal(resetCalls, 1);
    assert.deepEqual(nextStateApplied, { hasError: false, error: null });

    // VI section fallback
    const ebSec = new ErrorBoundary({ scope: 'section', locale: 'vi' });
    ebSec.state = derived;
    const secFallbackHtml = renderToString(ebSec.render() as React.ReactElement);
    assert.ok(secFallbackHtml.includes('data-testid="error-boundary-section"'));
    assert.ok(secFallbackHtml.includes('data-testid="error-boundary-reset-section"'));
    assert.ok(secFallbackHtml.includes(VI_MESSAGES['errorBoundary.sectionTitle']));
    assert.ok(secFallbackHtml.includes(VI_MESSAGES['errorBoundary.retryBtn']));
  } finally {
    console.error = origConsoleError;
  }

  // 3. Isolation check: Header + Navbar stay intact when section ErrorBoundary catches Map crash
  let brokenMapRendered = false;
  const BrokenMap = () => {
    brokenMapRendered = true;
    throw new Error('Map exploded');
  };
  const CrashedSectionBoundary = () => {
    const eb = new ErrorBoundary({
      scope: 'section',
      locale: 'en',
      children: React.createElement(BrokenMap),
    });
    eb.state = ErrorBoundary.getDerivedStateFromError(new Error('Map exploded'));
    return eb.render() as React.ReactElement;
  };
  const shellWithBrokenSection = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(
        'div',
        null,
        React.createElement(Header, {
          economy: { focusCoins: 100, totalXP: 300, level: 3 },
          activeProfile: makeProfile(),
          onOpenProfiles: () => {},
          onOpenHelp: () => {},
          isBlockingActive: false,
        }),
        React.createElement(CrashedSectionBoundary),
        React.createElement(Navbar, {
          activeTab: 'map',
          onChangeTab: () => {},
          isSessionActive: false,
        })
      )
    )
  );
  assert.equal(brokenMapRendered, false, 'Crashed ErrorBoundary must bypass failing child');
  assert.ok(shellWithBrokenSection.includes('data-testid="help-btn"'), 'Header must survive section error');
  assert.ok(shellWithBrokenSection.includes('data-testid="error-boundary-section"'), 'Section fallback must appear');
  assert.ok(shellWithBrokenSection.includes('data-testid="nav-tab-map"'), 'Navbar must survive section error');
});

test('P8.13 Quality & Isolation Guard: new/changed P8.13 files have no type bypasses and ErrorBoundary touches no storage or external URLs', () => {
  const rootDir = path.resolve(import.meta.dirname, '..', '..');
  const p813Files = [
    'src/core/timer/stopwatchSleep.ts',
    'src/core/timer/timeCalculator.ts',
    'src/background/sessionCoordinator.ts',
    'src/ui/components/ErrorBoundary.tsx',
    'src/ui/components/TimerView.tsx',
    'src/main.tsx',
    'src/App.tsx',
  ];

  for (const rel of p813Files) {
    const content = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    assert.equal(/\bas\s+any\b|:\s*any\b/.test(content), false, `${rel} must not contain 'any'`);
    assert.equal(/@ts-ignore|@ts-nocheck/.test(content), false, `${rel} must not contain ts-ignore/nocheck`);
    assert.equal(/eslint-disable/.test(content), false, `${rel} must not add eslint-disable`);
  }

  const ebSrc = fs.readFileSync(path.join(rootDir, 'src/ui/components/ErrorBoundary.tsx'), 'utf8');
  assert.equal(/chrome\.storage|localStorage|sessionStorage|http:\/\/|https:\/\//.test(ebSrc), false);

  const mainSrc = fs.readFileSync(path.join(rootDir, 'src/main.tsx'), 'utf8');
  assert.ok(mainSrc.includes('<ErrorBoundary scope="app">'));

  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes('<ErrorBoundary scope="section"'));

  const manifestSrc = fs.readFileSync(path.join(rootDir, 'public/manifest.json'), 'utf8');
  assert.equal(manifestSrc.includes('"idle"'), false, 'public/manifest.json must not request chrome.idle permission');
});
