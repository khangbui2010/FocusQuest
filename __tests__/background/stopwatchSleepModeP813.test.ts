import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import {
  evaluateRunningStopwatchGap,
  STOPWATCH_AWAY_TOLERANCE_MIN,
  STOPWATCH_AWAY_TOLERANCE_MS,
  STOPWATCH_HEARTBEAT_GAP_THRESHOLD_MS,
  STOPWATCH_HEARTBEAT_PERIOD_MIN,
} from '../../src/core/timer/stopwatchSleep.ts';
import { TimeCalculator } from '../../src/core/timer/timeCalculator.ts';
import { toQuestOutcomeDelta } from '../../src/core/quests/questEngine.ts';
import { calculateCompletedLifetimeFocusMinutes } from '../../src/core/stats/statsAggregator.ts';
import { getLocalDateKey } from '../../src/core/utils/dateUtils.ts';
import { extractActiveSessionIntervals, sumIntervalsDuration } from '../../src/core/visuals/skyClock.ts';
import { computeLiveSessionElapsedFocusSeconds } from '../../src/ui/components/civilization/jobProjection.ts';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
  MockTabsAdapter,
} from '../mocks/chromeMock.ts';
import { sendExtensionMessage } from '../../src/ui/services/extensionClient.ts';
import { SessionSnapshot } from '../../src/types/session.ts';

async function withMockedNow<T>(nowMs: number, fn: () => Promise<T>): Promise<T> {
  const realNow = Date.now;
  Date.now = () => nowMs;
  try {
    return await fn();
  } finally {
    Date.now = realNow;
  }
}

async function setupHarness() {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const alarms = new MockAlarmsAdapter();
  const notifications = new MockNotificationsAdapter();
  const badge = new MockBadgeAdapter();
  const dnr = new MockDNRAdapter();
  const tabs = new MockTabsAdapter([]);
  const blocking = new BlockingCoordinator(dnr, tabs);
  const syncEvents: Array<{ status: string; reason: string; autoPauseReason?: string }> = [];
  const sc = new SessionCoordinator(
    storage,
    profileManager,
    alarms,
    notifications,
    badge,
    blocking,
    () => [],
    undefined,
    (snapshot, reason) => {
      syncEvents.push({
        status: snapshot?.status ?? 'NULL',
        reason: reason ?? '',
        autoPauseReason: snapshot?.autoPause?.reason,
      });
    }
  );
  const profile = await profileManager.createProfile('Sleep Mode Profile', ['wikipedia.org']);
  return { adapter, storage, profileManager, alarms, badge, dnr, sc, profile, syncEvents };
}

test('P8.13 A1: evaluateRunningStopwatchGap boundary cases (-30m, 0m, 1m, 4m, 90m, 120m exact, 120m+1ms, 9h)', () => {
  assert.equal(STOPWATCH_AWAY_TOLERANCE_MIN, 120);
  assert.equal(STOPWATCH_AWAY_TOLERANCE_MS, 120 * 60_000);
  assert.equal(STOPWATCH_HEARTBEAT_PERIOD_MIN, 1);
  assert.equal(STOPWATCH_HEARTBEAT_GAP_THRESHOLD_MS, 3 * 60_000);

  const t0 = new Date(2026, 11, 15, 9, 0, 0, 0).getTime();
  const baseSession = {
    mode: 'STOPWATCH' as const,
    status: 'RUNNING' as const,
    startedAt: t0,
    lastHeartbeatAt: t0 + 10 * 60_000,
    lastCheckpointAt: t0 + 10 * 60_000,
  };
  const anchor = baseSession.lastHeartbeatAt;

  // Clock rollback (-30m)
  const back = evaluateRunningStopwatchGap(baseSession, anchor - 30 * 60_000);
  assert.equal(back.action, 'NONE');
  assert.equal(back.deltaSinceCheckpointMs, 0);

  // 0m & 1m normal heartbeat
  const zero = evaluateRunningStopwatchGap(baseSession, anchor);
  assert.equal(zero.action, 'CREDIT_GAP');
  if (zero.action === 'CREDIT_GAP') {
    assert.equal(zero.isNotableGap, false);
    assert.equal(zero.deltaSinceCheckpointMs, 0);
  }
  const oneMin = evaluateRunningStopwatchGap(baseSession, anchor + 60_000);
  assert.equal(oneMin.action, 'CREDIT_GAP');
  if (oneMin.action === 'CREDIT_GAP') {
    assert.equal(oneMin.isNotableGap, false);
    assert.equal(oneMin.deltaSinceCheckpointMs, 60_000);
  }

  // 4m (> 3m threshold) -> notable gap but still credited
  const fourMin = evaluateRunningStopwatchGap(baseSession, anchor + 4 * 60_000);
  assert.equal(fourMin.action, 'CREDIT_GAP');
  if (fourMin.action === 'CREDIT_GAP') {
    assert.equal(fourMin.isNotableGap, true);
    assert.equal(fourMin.deltaSinceCheckpointMs, 4 * 60_000);
  }

  // 90m -> still within 120m tolerance
  const ninetyMin = evaluateRunningStopwatchGap(baseSession, anchor + 90 * 60_000);
  assert.equal(ninetyMin.action, 'CREDIT_GAP');

  // 120m exact (<= STOPWATCH_AWAY_TOLERANCE_MS) -> still CREDIT_GAP
  const exact120 = evaluateRunningStopwatchGap(baseSession, anchor + 120 * 60_000);
  assert.equal(exact120.action, 'CREDIT_GAP');
  if (exact120.action === 'CREDIT_GAP') {
    assert.equal(exact120.deltaSinceCheckpointMs, 120 * 60_000);
  }

  // 120m + 1ms (> STOPWATCH_AWAY_TOLERANCE_MS) -> AUTO_PAUSE
  const over1ms = evaluateRunningStopwatchGap(baseSession, anchor + 120 * 60_000 + 1);
  assert.equal(over1ms.action, 'AUTO_PAUSE');
  if (over1ms.action === 'AUTO_PAUSE') {
    assert.equal(over1ms.pausedAtMs, anchor + 120 * 60_000);
    assert.equal(over1ms.creditedGapMinutes, 120);
    assert.equal(over1ms.awayMinutes, 121);
    assert.equal(over1ms.deltaUpToPauseMs, 120 * 60_000);
  }

  // 9h -> AUTO_PAUSE capped at anchor + 120m
  const nineH = evaluateRunningStopwatchGap(baseSession, anchor + 9 * 60 * 60_000);
  assert.equal(nineH.action, 'AUTO_PAUSE');
  if (nineH.action === 'AUTO_PAUSE') {
    assert.equal(nineH.pausedAtMs, anchor + 120 * 60_000);
    assert.equal(nineH.creditedGapMinutes, 120);
    assert.equal(nineH.awayMinutes, 540);
    assert.equal(nineH.deltaUpToPauseMs, 120 * 60_000);
  }
});

test('P8.13 A1-A2: Stopwatch <=120m away gap stays RUNNING and credits full gap; >120m (121m / 9h) auto-pauses cleanly with SLEEP_GAP and clears DNR', async () => {
  const t0 = new Date(2026, 11, 15, 8, 0, 0, 0).getTime();

  // 1. 90m gap -> remains RUNNING, credits 90m
  {
    const { storage, sc, dnr, profile } = await setupHarness();
    await withMockedNow(t0, () => sc.startSession('STOPWATCH', 0, profile.id));
    await withMockedNow(t0 + 90 * 60_000, () => sc.processHeartbeat());
    const mid = await storage.getCurrentSession();
    assert.equal(mid?.status, 'RUNNING');
    assert.equal(mid?.autoPause, undefined);
    assert.equal((await dnr.getDynamicRules()).length, 1);

    const res = await withMockedNow(t0 + 90 * 60_000, () => sc.finishStopwatch());
    assert.equal(res.session.finalFocusMinutes, 90);
    // 90m * 1.0 * 1.6 = 144C / 432XP
    assert.equal(res.coinsEarned, 144);
    assert.equal(res.xpEarned, 432);
  }

  // 2. 120m exact gap -> still RUNNING, credits 120m
  {
    const { storage, sc, profile } = await setupHarness();
    await withMockedNow(t0, () => sc.startSession('STOPWATCH', 0, profile.id));
    await withMockedNow(t0 + 120 * 60_000, () => sc.processHeartbeat());
    const mid = await storage.getCurrentSession();
    assert.equal(mid?.status, 'RUNNING');
    const res = await withMockedNow(t0 + 120 * 60_000, () => sc.finishStopwatch());
    assert.equal(res.session.finalFocusMinutes, 120);
    // 120m * 1.0 * 1.8 = 216C / 648XP
    assert.equal(res.coinsEarned, 216);
    assert.equal(res.xpEarned, 648);
  }

  // 3. 121m gap after 10m normal focus -> auto-PAUSED at t0 + 130m, awayMinutes=121, creditedGap=120, DNR off, badge='PAUSE', pauseCount preserved
  {
    const { storage, sc, dnr, badge, profile, syncEvents } = await setupHarness();
    await withMockedNow(t0, () => sc.startSession('STOPWATCH', 0, profile.id));
    await withMockedNow(t0 + 10 * 60_000, () => sc.processHeartbeat());
    await withMockedNow(t0 + 131 * 60_000, () => sc.processHeartbeat());

    const paused = await storage.getCurrentSession();
    assert.equal(paused?.status, 'PAUSED');
    assert.equal(paused?.pauseCount, 0);
    assert.equal(paused?.currentPauseStartedAt, t0 + 130 * 60_000);
    assert.equal(paused?.pauseExpiresAt, null);
    assert.equal(paused?.autoPause?.reason, 'SLEEP_GAP');
    assert.equal(paused?.autoPause?.creditedGapMinutes, 120);
    assert.equal(paused?.autoPause?.awayMinutes, 121);
    assert.equal(paused?.autoPause?.pausedAtMs, t0 + 130 * 60_000);
    assert.equal((await dnr.getDynamicRules()).length, 0);
    assert.equal(badge.text, 'PAUSE');
    assert.ok(syncEvents.some((e) => e.reason === 'AUTO_PAUSED' && e.autoPauseReason === 'SLEEP_GAP'));

    // Waiting 2 more hours in PAUSED must NEVER trigger 5-min manual auto-resume
    await withMockedNow(t0 + 251 * 60_000, () => sc.processHeartbeat());
    await withMockedNow(t0 + 251 * 60_000, () => sc.resumeSession(true));
    const stillPaused = await storage.getCurrentSession();
    assert.equal(stillPaused?.status, 'PAUSED');
    assert.equal(stillPaused?.autoPause?.reason, 'SLEEP_GAP');

    // Finish directly while in SLEEP_GAP -> credits exactly 130m (10m + 120m tolerance), uncapped sleep pause excluded
    const finishMs = t0 + 251 * 60_000;
    const res = await withMockedNow(finishMs, () => sc.finishStopwatch());
    assert.equal(res.session.finalFocusMinutes, 130);
    assert.equal(res.coinsEarned, 234);
    assert.equal(res.xpEarned, 702);

    const todayKey = getLocalDateKey(finishMs);
    assert.equal(toQuestOutcomeDelta(res.session, todayKey)?.completedFocusMinutes, 130);
    const allDailyStats = await storage.getDailyStats();
    const dailyStats = allDailyStats[todayKey];
    assert.equal(dailyStats?.totalFocusMinutes, 130);
    assert.equal(dailyStats?.completedFocusMinutes, 130);
    assert.equal(calculateCompletedLifetimeFocusMinutes(allDailyStats), 130);
  }

  // 4. 9h overnight sleep from start -> auto-paused on getFullState / wake / pauseSession -> credits 120m (216C / 648XP)
  {
    const { storage, sc, dnr, profile } = await setupHarness();
    await withMockedNow(t0, () => sc.startSession('STOPWATCH', 0, profile.id));
    const state = await withMockedNow(t0 + 9 * 60 * 60_000, () => sc.getFullState());
    assert.equal(state.currentSession?.status, 'PAUSED');
    assert.equal(state.currentSession?.autoPause?.reason, 'SLEEP_GAP');
    assert.equal(state.currentSession?.autoPause?.awayMinutes, 540);
    assert.equal(state.isBlockingActive, false);
    assert.equal((await dnr.getDynamicRules()).length, 0);

    const finishMs = t0 + 10 * 60 * 60_000;
    const res = await withMockedNow(finishMs, () => sc.finishStopwatch());
    assert.equal(res.session.finalFocusMinutes, 120);
    assert.equal(res.coinsEarned, 216);
    assert.equal(res.xpEarned, 648);
    assert.equal((await storage.getEconomy()).focusCoins, 216);

    const todayKey = getLocalDateKey(finishMs);
    assert.equal(toQuestOutcomeDelta(res.session, todayKey)?.completedFocusMinutes, 120);
    assert.equal(calculateCompletedLifetimeFocusMinutes(await storage.getDailyStats()), 120);
  }
});

test('P8.13 A1: continuous 3h (180m) Stopwatch with active 1m heartbeats stays RUNNING and awards full 180m (450C / 1350XP)', async () => {
  const t0 = new Date(2026, 11, 15, 9, 0, 0, 0).getTime();
  const { storage, sc, dnr, profile } = await setupHarness();

  await withMockedNow(t0, () => sc.startSession('STOPWATCH', 0, profile.id));
  for (let m = 1; m <= 180; m += 1) {
    await withMockedNow(t0 + m * 60_000, () => sc.processHeartbeat());
  }

  const running = await storage.getCurrentSession();
  assert.equal(running?.status, 'RUNNING');
  assert.equal(running?.autoPause, undefined);
  assert.equal((await dnr.getDynamicRules()).length, 1);

  const res = await withMockedNow(t0 + 180 * 60_000, () => sc.finishStopwatch());
  assert.equal(res.session.finalFocusMinutes, 180);
  // 180m * 1.0 * 2.5 = 450C / 1350XP
  assert.equal(res.coinsEarned, 450);
  assert.equal(res.xpEarned, 1350);
});

test('P8.13 A1-A2: manual pauses + sleep gap + manual Resume (uncapped pause recorded, DNR restored) + second sleep gap never leaks away time', async () => {
  const t0 = new Date(2026, 11, 15, 7, 0, 0, 0).getTime();
  const { storage, sc, dnr, profile } = await setupHarness();

  await withMockedNow(t0, () => sc.startSession('STOPWATCH', 0, profile.id));
  await withMockedNow(t0 + 10 * 60_000, () => sc.processHeartbeat());

  // Use both manual pauses (2x 2m)
  await withMockedNow(t0 + 10 * 60_000, () => sc.pauseSession());
  await withMockedNow(t0 + 12 * 60_000, () => sc.resumeSession(false));
  await withMockedNow(t0 + 15 * 60_000, () => sc.pauseSession());
  await withMockedNow(t0 + 17 * 60_000, () => sc.resumeSession(false));

  // Verify pauseCount === 2, now let machine sleep 5h from t0 + 17m -> t0 + 317m
  await withMockedNow(t0 + 317 * 60_000, () => sc.processHeartbeat());
  const firstSleep = await storage.getCurrentSession();
  assert.equal(firstSleep?.status, 'PAUSED');
  assert.equal(firstSleep?.pauseCount, 2, 'SLEEP_GAP must work even when pauseCount === 2 and must not increment pauseCount');
  assert.equal(firstSleep?.autoPause?.reason, 'SLEEP_GAP');
  assert.equal(firstSleep?.currentPauseStartedAt, t0 + 137 * 60_000);
  assert.equal((await dnr.getDynamicRules()).length, 0);

  // User manually resumes at t0 + 317m (3h sleep pause = 180m recorded UNCAPPED)
  const resumed = await withMockedNow(t0 + 317 * 60_000, () => sc.resumeSession(false));
  assert.equal(resumed.status, 'RUNNING');
  assert.equal(resumed.autoPause, undefined);
  assert.equal((await dnr.getDynamicRules()).length, 1);
  // Total pause so far = 2m + 2m + 180m = 184m
  assert.equal(resumed.totalPauseMs, 184 * 60_000);

  // Focus 10m more (t0 + 317m -> t0 + 327m), then trigger a SECOND >120m sleep gap at t0 + 500m (183m away)
  await withMockedNow(t0 + 327 * 60_000, () => sc.processHeartbeat());
  await withMockedNow(t0 + 500 * 60_000, () =>
    sc.handleLifecycleEvent({ reason: 'SERVICE_WORKER_WAKE', isBrowserStartup: false })
  );
  const secondSleep = await storage.getCurrentSession();
  assert.equal(secondSleep?.status, 'PAUSED');
  assert.equal(secondSleep?.autoPause?.reason, 'SLEEP_GAP');
  assert.equal(secondSleep?.currentPauseStartedAt, t0 + 447 * 60_000);

  // Finish at t0 + 520m: focus should be 10m + 3m + 120m + 10m + 120m = 263m (NEVER 520m)
  const finished = await withMockedNow(t0 + 520 * 60_000, () => sc.finishStopwatch());
  assert.equal(finished.session.finalFocusMinutes, 263);
  // 263 * 1.0 * 2.5 = 657.5C / 263 * 3.0 * 2.5 = 1972.5XP
  assert.equal(finished.coinsEarned, 657.5);
  assert.equal(finished.xpEarned, 1972.5);
});

test('P8.13 A1-A2: pauseSession() during undetected >120m gap enters SLEEP_GAP instead of burning manual pauseCount', async () => {
  const t0 = new Date(2026, 11, 15, 10, 0, 0, 0).getTime();
  const { sc, dnr, profile } = await setupHarness();

  await withMockedNow(t0, () => sc.startSession('STOPWATCH', 0, profile.id));
  const paused = await withMockedNow(t0 + 180 * 60_000, () => sc.pauseSession());
  assert.equal(paused.status, 'PAUSED');
  assert.equal(paused.autoPause?.reason, 'SLEEP_GAP');
  assert.equal(paused.pauseCount, 0);
  assert.equal((await dnr.getDynamicRules()).length, 0);
});

test('P8.13 A2: TimeCalculator uncappedPause & finalizePause + skyClock & jobProjection freeze cleanly during SLEEP_GAP', () => {
  const t0 = new Date(2026, 11, 15, 8, 0, 0, 0).getTime();
  const pausedAt = t0 + 120 * 60_000;
  const nowHoursLater = pausedAt + 5 * 60 * 60_000;

  // Standard PAUSED caps pause at 5m unless uncappedPause=true
  const standardCalc = TimeCalculator.calculateElapsedTime({
    startedAt: t0,
    currentTime: nowHoursLater,
    status: 'PAUSED',
    currentPauseStartedAt: pausedAt,
    totalCompletedPauseMs: 0,
  });
  assert.equal(standardCalc.isAutoResumeDue, true);
  assert.equal(standardCalc.activePauseMs, 5 * 60_000);

  const sleepCalc = TimeCalculator.calculateElapsedTime({
    startedAt: t0,
    currentTime: nowHoursLater,
    status: 'PAUSED',
    currentPauseStartedAt: pausedAt,
    totalCompletedPauseMs: 0,
    uncappedPause: true,
  });
  assert.equal(sleepCalc.isAutoResumeDue, false);
  assert.equal(sleepCalc.actualFocusMinutes, 120);
  assert.equal(sleepCalc.activePauseMs, 5 * 60 * 60_000);

  // finalizePause preserves default 5m cap and supports uncapped=true
  assert.equal(TimeCalculator.finalizePause(pausedAt, nowHoursLater).durationMs, 5 * 60_000);
  assert.equal(
    TimeCalculator.finalizePause(pausedAt, nowHoursLater, true).durationMs,
    5 * 60 * 60_000
  );

  // skyClock and jobProjection freeze cleanly at currentPauseStartedAt during SLEEP_GAP
  const sleepSession: SessionSnapshot = {
    id: 'sleep-proj-1',
    mode: 'STOPWATCH',
    status: 'PAUSED',
    targetMinutes: 0,
    startedAt: t0,
    currentPauseStartedAt: pausedAt,
    totalPauseMs: 0,
    pauseCount: 0,
    pauseHistory: [],
    lastHeartbeatAt: nowHoursLater,
    lastCheckpointAt: pausedAt,
    accumulatedFocusMs: 120 * 60_000,
    completedAt: null,
    rewardProcessed: false,
    lockedMultiplier: 1.8,
    profileId: 'p1',
    autoPause: {
      reason: 'SLEEP_GAP',
      pausedAtMs: pausedAt,
      creditedGapMinutes: 120,
      awayMinutes: 420,
      detectedAtMs: nowHoursLater,
    },
  };

  assert.equal(computeLiveSessionElapsedFocusSeconds(sleepSession, nowHoursLater), 120 * 60);
  const skyIntervals = extractActiveSessionIntervals(sleepSession, nowHoursLater);
  assert.equal(sumIntervalsDuration(skyIntervals), 120 * 60_000);
});

test('P8.13 A1: extensionClient simulator enforces 120m Stopwatch sleep gap consistently', async () => {
  const t0 = new Date(2026, 11, 15, 9, 0, 0, 0).getTime();
  const realDateNow = Date.now;
  let mockNow = t0;
  Date.now = () => mockNow;
  try {
    const startRes = await sendExtensionMessage<SessionSnapshot>({
      action: 'START_SESSION',
      payload: {
        mode: 'STOPWATCH',
        targetMinutes: 0,
        profileId: 'profile-study-research',
      },
    });
    assert.equal(startRes.success, true);

    mockNow = t0 + 300 * 60_000; // +5h jump
    const stateRes = await sendExtensionMessage<{ currentSession: SessionSnapshot | null }>({
      action: 'GET_SESSION_STATE',
    });
    assert.equal(stateRes.success, true);
    assert.equal(stateRes.data?.currentSession?.status, 'PAUSED');
    assert.equal(stateRes.data?.currentSession?.autoPause?.reason, 'SLEEP_GAP');
    assert.equal(stateRes.data?.currentSession?.autoPause?.creditedGapMinutes, 120);

    const finishRes = await sendExtensionMessage<{
      session: SessionSnapshot;
      coinsEarned: number;
      xpEarned: number;
    }>({
      action: 'FINISH_STOPWATCH',
    });
    assert.equal(finishRes.success, true);
    assert.equal(finishRes.data?.session.finalFocusMinutes, 120);
    await sendExtensionMessage({ action: 'RESET_SESSION' });
  } finally {
    Date.now = realDateNow;
  }
});
