import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';

import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { MigrationRunner, CURRENT_SCHEMA_VERSION } from '../../src/storage/migrations/migrationRunner.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { CivilizationCoordinator } from '../../src/background/civilizationCoordinator.ts';
import { QuestCoordinator } from '../../src/background/questCoordinator.ts';
import { AwardsCoordinator } from '../../src/background/awardsCoordinator.ts';
import { MessageHandler } from '../../src/background/messageHandler.ts';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
} from '../mocks/chromeMock.ts';
import {
  CivilizationState,
  createInitialCivilizationState,
  sanitizeCivilizationState,
  validateCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { createInitialQuestState } from '../../src/core/quests/questEngine.ts';
import { aggregateCoinBonus } from '../../src/core/economy/coinBonus.ts';
import { getCappedCivilizationCoinBonusRate } from '../../src/core/civilization/civilizationBonusHelper.ts';
import { aggregateDayStats } from '../../src/core/stats/statsAggregator.ts';
import { getLocalDateKey } from '../../src/core/utils/dateUtils.ts';
import { formatRewardAmount } from '../../src/ui/utils/formatters.ts';
import { TimerView } from '../../src/ui/components/TimerView.tsx';
import { FocusProfile } from '../../src/types/profiles.ts';
import { SessionSnapshot } from '../../src/types/session.ts';
import { EraAdvanceStatusResponseData } from '../../src/types/messages.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { ConstructionJob } from '../../src/core/civilization/jobs.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';

function stripHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function createHarness() {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const alarms = new MockAlarmsAdapter();
  const notifications = new MockNotificationsAdapter();
  const badge = new MockBadgeAdapter();
  const blocking = new BlockingCoordinator(new MockDNRAdapter());
  const civCoordinator = new CivilizationCoordinator(storage);
  const questCoordinator = new QuestCoordinator(storage);
  const awardsCoordinator = new AwardsCoordinator(storage);

  const sessionCoordinator = new SessionCoordinator(
    storage,
    profileManager,
    alarms,
    notifications,
    badge,
    blocking,
    () => civCoordinator.getActiveCoinBonuses(),
    undefined,
    undefined,
    (civState) => {
      civCoordinator.refreshCachedBonuses(civState);
    }
  );

  const handler = new MessageHandler(
    sessionCoordinator,
    profileManager,
    storage,
    civCoordinator,
    undefined,
    questCoordinator,
    awardsCoordinator
  );

  return {
    adapter,
    storage,
    profileManager,
    civCoordinator,
    sessionCoordinator,
    handler,
    notifications,
  };
}

function makeProfile(id = 'profile-default'): FocusProfile {
  return {
    id,
    name: 'Focus',
    allowedDomains: ['github.com'],
    isDefault: true,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  };
}

function renderOutcomeTimer(session: SessionSnapshot, activeBonusRate: number): string {
  const html = renderToString(
    React.createElement(TimerView, {
      session,
      activeProfile: makeProfile(session.profileId),
      era: 'BRONZE_AGE',
      activeBonusRate,
      isBonusLoading: false,
      onStartSession: async () => {},
      onPauseSession: async () => {},
      onResumeSession: async () => {},
      onGiveUpSession: async () => {},
      onFinishStopwatch: async () => {},
      onSkipBreak: async () => {},
      onAdvancePomodoroStage: async () => {},
      onResetSession: async () => {},
      onRefreshSession: async () => {},
      isLoading: false,
      onOpenProfiles: () => {},
      chimeEnabled: true,
      onToggleChime: async () => {},
    })
  );
  return stripHtml(html);
}

// ============================================================================
// LỖI 1 (P1): Give Up minutes must NOT count toward Era advance / unlocks
// ============================================================================

test('LOI-1 Repro: Give Up 2m in empty fq_daily_stats keeps Era total_focus_minutes.current = 0 and blocks unlock', async () => {
  const h = createHarness();
  await h.adapter.set(STORAGE_KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION);
  const profile = await h.profileManager.createProfile('Work', []);
  await h.profileManager.setActiveProfile(profile.id);
  await h.storage.setEconomy({ focusCoins: 500, totalXP: 1000, level: 5 });
  await h.storage.setDailyStats({});
  await h.storage.setQuests(createInitialQuestState(Date.now()));
  const initCiv = createInitialCivilizationState();
  await h.storage.setCivilizationState({
    ...initCiv,
    founderRole: 'woodworker',
  });
  await h.civCoordinator.ensureInitialized();

  const startRes = await h.handler.handleMessage({
    action: 'START_SESSION',
    payload: { mode: 'COUNTDOWN', targetMinutes: 5, profileId: profile.id },
  });
  assert.equal(startRes.success, true);

  // Rewind startedAt by 2 minutes + buffer
  const currentSession = await h.storage.getCurrentSession();
  assert.ok(currentSession);
  const twoMinsAgo = Date.now() - 2 * 60 * 1000 - 1500;
  await h.storage.setCurrentSession({
    ...currentSession,
    startedAt: twoMinsAgo,
    lastHeartbeatAt: Date.now(),
  });

  const giveUpRes = await h.handler.handleMessage({ action: 'GIVE_UP_SESSION' });
  assert.equal(giveUpRes.success, true);

  const today = getLocalDateKey();
  const stats = await h.storage.getDailyStats();
  assert.equal(stats[today]?.totalFocusMinutes, 2, 'Stats totalFocusMinutes keeps worked minutes');
  assert.equal(stats[today]?.abandonedSessions, 1, 'abandonedSessions increments to 1');

  const eraRes = await h.handler.handleMessage({ action: 'GET_ERA_ADVANCE_STATUS' });
  assert.equal(eraRes.success, true);
  const eraData = eraRes.data as EraAdvanceStatusResponseData;
  const focusCheck = eraData.checks.find((c) => c.id === 'total_focus_minutes');
  assert.ok(focusCheck);
  assert.equal(
    focusCheck.current,
    0,
    'Give Up 2m MUST NOT be counted into Era advance total_focus_minutes.current'
  );

  // Give Up 50m more -> still must not unlock line_dwelling (requires 50 completed focus minutes)
  await h.handler.handleMessage({ action: 'RESET_SESSION' });
  await h.handler.handleMessage({
    action: 'START_SESSION',
    payload: { mode: 'COUNTDOWN', targetMinutes: 60, profileId: profile.id },
  });
  const s2 = await h.storage.getCurrentSession();
  assert.ok(s2);
  await h.storage.setCurrentSession({
    ...s2,
    startedAt: Date.now() - 50 * 60 * 1000 - 1500,
    lastHeartbeatAt: Date.now(),
  });
  await h.handler.handleMessage({ action: 'GIVE_UP_SESSION' });

  const placeRes = await h.handler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: { buildingDefinitionId: 'line_dwelling', position: { x: 0, y: 0 } },
  });
  assert.equal(placeRes.success, false, 'Give Up minutes MUST NOT unlock buildings');
  assert.equal(placeRes.errorCode, 'CIV_REQUIRES_FOCUS_MINUTES');
});

test('LOI-1 Completed vs Mixed Give Up + Stats consistency + Era thresholds 480/2100', async () => {
  const h = createHarness();
  await h.adapter.set(STORAGE_KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION);
  const profile = await h.profileManager.createProfile('Work', []);
  await h.profileManager.setActiveProfile(profile.id);
  await h.storage.setEconomy({ focusCoins: 0, totalXP: 0, level: 1 });
  await h.storage.setDailyStats({});
  await h.storage.setQuests(createInitialQuestState(Date.now()));
  await h.civCoordinator.ensureInitialized();

  // 1. Complete a 5m Countdown
  await h.sessionCoordinator.startSession('COUNTDOWN', 5, profile.id);
  await h.sessionCoordinator.completeCountdown();

  let eraRes = await h.handler.handleMessage({ action: 'GET_ERA_ADVANCE_STATUS' });
  let focusCheck = (eraRes.data as EraAdvanceStatusResponseData).checks.find(
    (c) => c.id === 'total_focus_minutes'
  );
  assert.equal(focusCheck?.current, 5, 'Completed 5m session counts as 5');

  // 2. Mix in a 2m Give Up -> Era stays 5 while Stats day view shows 7
  await h.sessionCoordinator.resetSession();
  await h.sessionCoordinator.startSession('COUNTDOWN', 5, profile.id);
  const s2 = await h.storage.getCurrentSession();
  assert.ok(s2);
  await h.storage.setCurrentSession({
    ...s2,
    startedAt: Date.now() - 2 * 60 * 1000 - 1500,
    lastHeartbeatAt: Date.now(),
  });
  await h.sessionCoordinator.giveUpCountdown();

  eraRes = await h.handler.handleMessage({ action: 'GET_ERA_ADVANCE_STATUS' });
  focusCheck = (eraRes.data as EraAdvanceStatusResponseData).checks.find(
    (c) => c.id === 'total_focus_minutes'
  );
  assert.equal(focusCheck?.current, 5, 'Mixed 5m completed + 2m Give Up counts only 5m for Era');

  const today = getLocalDateKey();
  const dailyStats = await h.storage.getDailyStats();
  const daySummary = aggregateDayStats(dailyStats, today);
  assert.equal(daySummary.focusMinutes, 7, 'StatsView aggregateDayStats preserves all 7 worked minutes');
  assert.equal(daySummary.completed, 1);
  assert.equal(daySummary.abandoned, 1);

  // 3. Stone -> Bronze threshold check (480m)
  await h.storage.setDailyStats({
    '2026-03-01': {
      date: '2026-03-01',
      totalFocusMinutes: 480,
      completedFocusMinutes: 478,
      completedSessions: 10,
      abandonedSessions: 1,
      coinsEarned: 500,
      xpEarned: 1500,
    },
  });
  eraRes = await h.handler.handleMessage({ action: 'GET_ERA_ADVANCE_STATUS' });
  focusCheck = (eraRes.data as EraAdvanceStatusResponseData).checks.find(
    (c) => c.id === 'total_focus_minutes'
  );
  assert.equal(focusCheck?.required, 480);
  assert.equal(focusCheck?.current, 478);
  assert.equal(focusCheck?.met, false, '478 completed + 2 abandoned MUST NOT satisfy 480');

  await h.storage.setDailyStats({
    '2026-03-01': {
      date: '2026-03-01',
      totalFocusMinutes: 482,
      completedFocusMinutes: 480,
      completedSessions: 11,
      abandonedSessions: 1,
      coinsEarned: 500,
      xpEarned: 1500,
    },
  });
  eraRes = await h.handler.handleMessage({ action: 'GET_ERA_ADVANCE_STATUS' });
  focusCheck = (eraRes.data as EraAdvanceStatusResponseData).checks.find(
    (c) => c.id === 'total_focus_minutes'
  );
  assert.equal(focusCheck?.current, 480);
  assert.equal(focusCheck?.met, true, '480 completed satisfies Stone -> Bronze threshold');

  // 4. Bronze -> Iron threshold check (2100m) + legacy record compat
  const bronzeCiv = {
    ...createInitialCivilizationState(),
    era: 'BRONZE_AGE' as const,
  };
  await h.storage.setCivilizationState(bronzeCiv);
  await h.storage.setDailyStats({
    // Legacy completed record without completedFocusMinutes: 1378m
    '2026-03-01': {
      date: '2026-03-01',
      totalFocusMinutes: 1378,
      completedSessions: 40,
      abandonedSessions: 0,
      coinsEarned: 3000,
      xpEarned: 9000,
    },
    // Legacy abandoned-only record without completedFocusMinutes: 2m, 0 completed, 0 rewards
    '2026-03-02': {
      date: '2026-03-02',
      totalFocusMinutes: 2,
      completedSessions: 0,
      abandonedSessions: 1,
      coinsEarned: 0,
      xpEarned: 0,
    },
  });
  eraRes = await h.handler.handleMessage({ action: 'GET_ERA_ADVANCE_STATUS' });
  focusCheck = (eraRes.data as EraAdvanceStatusResponseData).checks.find(
    (c) => c.id === 'total_focus_minutes'
  );
  assert.equal(focusCheck?.required, 1380);
  assert.equal(focusCheck?.current, 1378);
  assert.equal(focusCheck?.met, false, '1378 legacy completed + 2 legacy abandoned MUST NOT meet 1380');

  await h.storage.setDailyStats({
    '2026-03-01': {
      date: '2026-03-01',
      totalFocusMinutes: 1380,
      completedSessions: 41,
      abandonedSessions: 0,
      coinsEarned: 3100,
      xpEarned: 9300,
    },
  });
  eraRes = await h.handler.handleMessage({ action: 'GET_ERA_ADVANCE_STATUS' });
  focusCheck = (eraRes.data as EraAdvanceStatusResponseData).checks.find(
    (c) => c.id === 'total_focus_minutes'
  );
  assert.equal(focusCheck?.current, 1380);
  assert.equal(focusCheck?.met, true, '1380 completed satisfies Bronze -> Iron threshold');
});

// ============================================================================
// LỖI 2 (P2): Outcome screen shows settled Coin and % bonus (not post-job)
// ============================================================================

function seedProvisionsWithUpgradeJobCiv(): CivilizationState {
  const init = createInitialCivilizationState();
  const grid = GridMap.fromSnapshot(init.grid);

  // 4 line_provisions (2x2 each) at levels 6, 5, 5, 2 => 0.430 + 0.355 + 0.355 + 0.135 = 1.275 (+127.5%)
  const buildings: BuildingInstance[] = [
    {
      id: 'b-prov-1',
      definitionId: 'line_provisions',
      level: 6,
      position: { x: 0, y: 0 },
      placedAt: 1700000000000,
    },
    {
      id: 'b-prov-2',
      definitionId: 'line_provisions',
      level: 5,
      position: { x: 2, y: 0 },
      placedAt: 1700000000000,
    },
    {
      id: 'b-prov-3',
      definitionId: 'line_provisions',
      level: 5,
      position: { x: 4, y: 0 },
      placedAt: 1700000000000,
    },
    {
      id: 'b-prov-4',
      definitionId: 'line_provisions',
      level: 2,
      position: { x: 6, y: 0 },
      placedAt: 1700000000000,
    },
  ];
  for (const b of buildings) {
    const placed = grid.placeBuilding(b.id, b.position, { width: 2, height: 2 });
    assert.equal(placed.success, true);
  }

  const upgradeJob: ConstructionJob = {
    id: 'job-upgrade-prov-4',
    kind: 'upgrade',
    status: 'ACTIVE',
    buildingId: 'b-prov-4',
    definitionId: 'line_provisions',
    targetLevel: 3,
    crewRequired: 1,
    remainingSeconds: 300,
    totalSeconds: 300,
    paidCoins: 10,
    createdAt: 1700000000000,
  };

  const civ: CivilizationState = {
    ...init,
    era: 'BRONZE_AGE',
    grid: grid.toSnapshot(),
    buildings,
    founderRole: 'woodworker',
    villagers: [],
    jobs: [upgradeJob],
    lastUpdated: 1700000000000,
  };
  const check = validateCivilizationState(civ);
  assert.equal(check.isValid, true, `Seed civ invalid: ${check.errors.join(', ')}`);
  return civ;
}

test('LOI-2 Repro: Outcome view displays settled Coin (+17.06) and % bonus (+127.5%) when job finishes mid-session', async () => {
  const h = createHarness();
  await h.adapter.set(STORAGE_KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION);
  const profile = await h.profileManager.createProfile('Work', []);
  await h.profileManager.setActiveProfile(profile.id);
  await h.storage.setEconomy({ focusCoins: 100, totalXP: 500, level: 3 });
  await h.storage.setDailyStats({});
  await h.storage.setQuests(createInitialQuestState(Date.now()));

  const seededCiv = seedProvisionsWithUpgradeJobCiv();
  await h.storage.setCivilizationState(seededCiv);
  await h.civCoordinator.ensureInitialized();

  // Confirm pre-job bonus is +127.5%
  const preRate = aggregateCoinBonus(h.civCoordinator.getActiveCoinBonuses());
  assert.ok(Math.abs(preRate - 1.275) < 1e-9, `Expected pre-job bonus 1.275, got ${preRate}`);

  // Start & complete 5m Countdown (advances job 300s -> b-prov-4 becomes Lv.3)
  await h.sessionCoordinator.startSession('COUNTDOWN', 5, profile.id);
  const completedSession = await h.sessionCoordinator.completeCountdown();
  assert.ok(completedSession);
  assert.equal(completedSession.status, 'COMPLETED');

  // Wallet gained exact 5 * 1.5 * 1.0 * 2.275 = +17.0625
  const economyAfter = await h.storage.getEconomy();
  assert.ok(
    Math.abs((economyAfter.focusCoins - 100) - 17.0625) < 1e-9,
    `Expected +17.0625 wallet delta, got ${economyAfter.focusCoins - 100}`
  );

  // Civilization job finished, so post-job bonus is now 134.5% (1.345)
  const civAfter = await h.storage.getCivilizationState();
  assert.equal(civAfter.jobs?.length ?? 0, 0, 'Upgrade job should be completed');
  const postRate = getCappedCivilizationCoinBonusRate(civAfter);
  assert.ok(Math.abs(postRate - 1.345) < 1e-9, `Expected post-job bonus 1.345, got ${postRate}`);

  // Outcome UI rendered with post-job activeBonusRate MUST still display settled +17.06 & +127.5%
  const text = renderOutcomeTimer(completedSession, postRate);
  assert.ok(text.includes('+17.06'), `Expected '+17.06' in outcome view, got: ${text}`);
  assert.ok(text.includes('+127.5%'), `Expected '+127.5%' in outcome view, got: ${text}`);
  assert.equal(text.includes('17.59'), false, `Must NOT show wrong post-job '+17.59': ${text}`);
  assert.equal(text.includes('134.5%'), false, `Must NOT show wrong post-job '+134.5%': ${text}`);
  assert.ok(
    Math.abs((completedSession.coinBonusRateApplied ?? -1) - 1.275) < 1e-9,
    `SessionSnapshot should persist coinBonusRateApplied=1.275, got ${completedSession.coinBonusRateApplied}`
  );

  // Also check notification message contains settled 17.06
  const sentNotif = Array.from(h.notifications.notifications.values())[0];
  assert.ok(sentNotif, 'Completion notification should be sent');
  assert.ok(
    sentNotif.message.includes('17.06'),
    `Notification should report 17.06 Coins, got: ${sentNotif.message}`
  );
});

test('LOI-2 Without mid-session job, Stopwatch mid-session job, and legacy undefined fallback', async () => {
  const h = createHarness();
  await h.adapter.set(STORAGE_KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION);
  const profile = await h.profileManager.createProfile('Work', []);
  await h.profileManager.setActiveProfile(profile.id);
  await h.storage.setEconomy({ focusCoins: 100, totalXP: 500, level: 3 });
  await h.storage.setDailyStats({});
  await h.storage.setQuests(createInitialQuestState(Date.now()));

  // 1. Stopwatch 5m finishing upgrade job at finishStopwatch
  const seededCiv = seedProvisionsWithUpgradeJobCiv();
  await h.storage.setCivilizationState(seededCiv);
  await h.civCoordinator.ensureInitialized();

  await h.sessionCoordinator.startSession('STOPWATCH', 0, profile.id);
  const swRunning = await h.storage.getCurrentSession();
  assert.ok(swRunning);
  await h.storage.setCurrentSession({
    ...swRunning,
    startedAt: Date.now() - 5 * 60 * 1000 - 1500,
    lastHeartbeatAt: Date.now(),
  });
  const swFinish = await h.sessionCoordinator.finishStopwatch();
  // Stopwatch 5m: 5 * 1.0 * 1.0 * 2.275 = 11.375 -> displays +11.38
  const civAfterSw = await h.storage.getCivilizationState();
  const postRateSw = getCappedCivilizationCoinBonusRate(civAfterSw);
  assert.ok(Math.abs(postRateSw - 1.345) < 1e-9);
  const swText = renderOutcomeTimer(swFinish.session, postRateSw);
  assert.ok(swText.includes('+11.38'), `Expected '+11.38' for stopwatch, got: ${swText}`);
  assert.ok(swText.includes('+127.5%'), `Expected '+127.5%' for stopwatch, got: ${swText}`);
  assert.equal(swText.includes('134.5%'), false);

  // 2. Countdown WITHOUT any job -> still displays settled +17.06 & +134.5% cleanly
  await h.sessionCoordinator.resetSession();
  await h.sessionCoordinator.startSession('COUNTDOWN', 5, profile.id);
  const cdNoJob = await h.sessionCoordinator.completeCountdown();
  assert.ok(cdNoJob);
  const cdNoJobText = renderOutcomeTimer(cdNoJob, postRateSw);
  assert.ok(cdNoJobText.includes('+17.59'), `Without job at 134.5%, expected +17.59: ${cdNoJobText}`);
  assert.ok(cdNoJobText.includes('+134.5%'), `Without job at 134.5%, expected +134.5%: ${cdNoJobText}`);

  // 3. Legacy terminal snapshot without coinBonusRateApplied -> falls back without crashing
  const legacySession: SessionSnapshot = {
    ...cdNoJob,
    coinBonusRateApplied: undefined,
  };
  const legacyText = renderOutcomeTimer(legacySession, postRateSw);
  assert.ok(legacyText.includes('+17.59'));
  assert.ok(legacyText.includes('+134.5%'));

  // 4. Stopwatch < 5m -> 0 completed focus minutes toward Era advance
  await h.sessionCoordinator.resetSession();
  await h.storage.setDailyStats({});
  await h.sessionCoordinator.startSession('STOPWATCH', 0, profile.id);
  const swShort = await h.storage.getCurrentSession();
  assert.ok(swShort);
  await h.storage.setCurrentSession({
    ...swShort,
    startedAt: Date.now() - 3 * 60 * 1000 - 1500,
    lastHeartbeatAt: Date.now(),
  });
  await h.sessionCoordinator.finishStopwatch();
  const eraAfterShortSw = (await h.handler.handleMessage({
    action: 'GET_ERA_ADVANCE_STATUS',
  })) as { data: EraAdvanceStatusResponseData };
  const shortSwCheck = eraAfterShortSw.data.checks.find((c) => c.id === 'total_focus_minutes');
  assert.equal(shortSwCheck?.current, 0, 'Stopwatch < 5m must NOT count toward Era advance');

  // 5. POMODORO_COUNTDOWN completing 1x2x5m intervals while upgrade job finishes mid-session
  await h.sessionCoordinator.resetSession();
  const pomoSeedCiv = seedProvisionsWithUpgradeJobCiv();
  await h.storage.setCivilizationState(pomoSeedCiv);
  h.civCoordinator.refreshCachedBonuses(pomoSeedCiv);
  await h.sessionCoordinator.startSession('POMODORO_COUNTDOWN', 10, profile.id, {
    focusDurationMinutes: 5,
    focusIntervalDurationMinutes: 5,
    shortBreakDurationMinutes: 1,
    longBreakDurationMinutes: 5,
    targetFocusSessions: 2,
    focusIntervalsPerCycle: 2,
    numberOfCycles: 1,
  });
  let pomoDone = await h.sessionCoordinator.advancePomodoroStage(); // Focus 1 -> Short Break
  pomoDone = await h.sessionCoordinator.advancePomodoroStage(); // Short Break -> Focus 2
  pomoDone = await h.sessionCoordinator.advancePomodoroStage(); // Focus 2 -> COMPLETED
  assert.ok(pomoDone);
  assert.equal(pomoDone.status, 'COMPLETED');
  assert.ok(Math.abs((pomoDone.coinBonusRateApplied ?? -1) - 1.275) < 1e-9);
  const civAfterPomo = await h.storage.getCivilizationState();
  const postRatePomo = getCappedCivilizationCoinBonusRate(civAfterPomo);
  assert.ok(Math.abs(postRatePomo - 1.345) < 1e-9);
  const expectedPomoCoinsStr = `+${formatRewardAmount(pomoDone.pomodoroState!.accumulatedCoins)}`;
  const pomoText = renderOutcomeTimer(pomoDone, postRatePomo);
  assert.ok(
    pomoText.includes(expectedPomoCoinsStr),
    `POMODORO_COUNTDOWN outcome must show settled ${expectedPomoCoinsStr}, got: ${pomoText}`
  );
  assert.ok(pomoText.includes('+127.5%'), `POMODORO_COUNTDOWN outcome must show +127.5%, got: ${pomoText}`);
  assert.equal(pomoText.includes('134.5%'), false);
});

// ============================================================================
// R1 & R2 Safeguards
// ============================================================================

test('R1 Regression: legacy v7 civilization fails direct sanitize until MigrationRunner v8 runs first', async () => {
  const adapter = new MemoryStorageAdapter();
  const v7Grid = new GridMap();
  v7Grid.placeBuilding('b-old-foraging', { x: 0, y: 0 }, { width: 2, height: 2 });
  const rawLegacyV7Civ = {
    schemaVersion: 2,
    era: 'STONE_AGE',
    grid: v7Grid.toSnapshot(),
    buildings: [
      {
        id: 'b-old-foraging',
        definitionId: 'stone_age_foraging_post',
        level: 2,
        position: { x: 0, y: 0 },
        constructedAt: 1700000000000,
      },
    ],
    villagers: [],
    jobs: [],
    lastUpdated: 1700000000000,
  };

  // Direct sanitize BEFORE migration rejects legacy 'stone_age_foraging_post' definitionId
  assert.equal(sanitizeCivilizationState(rawLegacyV7Civ), null);

  // Running MigrationRunner FIRST converts 'stone_age_foraging_post' -> 'line_provisions', preserving save
  await adapter.set(STORAGE_KEYS.SCHEMA_VERSION, 7);
  await adapter.set(STORAGE_KEYS.CIVILIZATION, rawLegacyV7Civ);
  const runner = new MigrationRunner(adapter);
  await runner.runMigrations();
  const migratedCiv = await adapter.get<CivilizationState>(STORAGE_KEYS.CIVILIZATION);
  const sanitized = sanitizeCivilizationState(migratedCiv);
  assert.ok(sanitized, 'Sanitize succeeds after MigrationRunner v8 runs');
  assert.equal(sanitized.buildings[0]?.definitionId, 'line_provisions');
});

test('R2 Safeguard: Corrupt fq_civilization backup to fq_civilization_backup + 1-line console.warn', async () => {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  await storage.setEconomy({ focusCoins: 100, totalXP: 100, level: 2 });
  const corruptRaw = { era: 'CORRUPTED_ERA', buildings: 'broken', schemaVersion: 999 };
  await adapter.set(STORAGE_KEYS.CIVILIZATION, corruptRaw);

  const warnMessages: string[] = [];
  const origWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    warnMessages.push(args.map((a) => String(a)).join(' '));
  };
  try {
    await storage.executeCivilizationTransaction(({ civilization }) => ({
      result: civilization.era,
      deductCoins: 0,
    }));
  } finally {
    console.warn = origWarn;
  }

  const healed = await storage.getCivilizationState();
  assert.equal(healed.era, 'STONE_AGE');
  assert.equal(healed.buildings.length, 0);

  const backupKey = (STORAGE_KEYS as Record<string, string>).CIVILIZATION_BACKUP;
  assert.ok(backupKey, 'STORAGE_KEYS.CIVILIZATION_BACKUP must be defined');
  const backup = await adapter.get<{ backedUpAt: number; rawState: unknown }>(backupKey);
  assert.ok(backup, 'Raw corrupt state must be backed up before resetting');
  assert.deepEqual(backup.rawState, corruptRaw);
  assert.equal(
    warnMessages.some((m) => !m.includes('\n') && m.toLowerCase().includes('backup')),
    true,
    `Expected single-line console.warn about corrupt civilization backup, got: ${JSON.stringify(warnMessages)}`
  );
});
