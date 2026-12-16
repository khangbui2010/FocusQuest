import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { QuestCoordinator } from '../../src/background/questCoordinator.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import { TimeCalculator } from '../../src/core/timer/timeCalculator.ts';
import { getLocalDateKey } from '../../src/core/utils/dateUtils.ts';
import { calculateFocusStreak } from '../../src/core/stats/statsAggregator.ts';
import { getResetCountdown } from '../../src/core/quests/questDates.ts';
import { rolloverQuestState } from '../../src/core/quests/questEngine.ts';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
  MockTabsAdapter,
} from '../mocks/chromeMock.ts';
import { PomodoroConfig } from '../../src/types/session.ts';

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
  const sc = new SessionCoordinator(storage, profileManager, alarms, notifications, badge, blocking);
  const qc = new QuestCoordinator(storage);
  const profile = await profileManager.createProfile('B4 Profile', ['wikipedia.org']);
  return { adapter, storage, profileManager, alarms, dnr, sc, qc, profile };
}

const POMO_25_5: PomodoroConfig = {
  focusDurationMinutes: 25,
  focusIntervalDurationMinutes: 25,
  shortBreakDurationMinutes: 5,
  longBreakDurationMinutes: 15,
  focusIntervalsPerCycle: 2,
  targetFocusSessions: 2,
  numberOfCycles: 1,
};

test('B4 (a): 2h sleep / forward jump caps Countdown to targetMinutes and Pomodoro to 1 phase while Stopwatch measures wall-clock elapsed', async () => {
  const t0 = new Date(2026, 11, 14, 10, 0, 0, 0).getTime();

  // 1. Countdown (25m target): +2h sleep -> locked to 25m = 37.5C / 125XP
  {
    const { storage, sc, profile } = await setupHarness();
    await withMockedNow(t0, () => sc.startSession('COUNTDOWN', 25, profile.id));
    await withMockedNow(t0 + 120 * 60_000, () =>
      sc.handleLifecycleEvent({ reason: 'SERVICE_WORKER_WAKE', isBrowserStartup: false })
    );
    const session = await storage.getCurrentSession();
    const econ = await storage.getEconomy();
    assert.equal(session?.status, 'COMPLETED');
    assert.equal(session?.finalFocusMinutes, 25);
    assert.equal(econ.focusCoins, 37.5);
    assert.equal(econ.totalXP, 125);
  }

  // 2. Stopwatch: 10m normal heartbeat + 2h sleep/jump -> wall-clock sums 130m = 130 * 1.0 * 1.8 = 234C / 702XP
  {
    const { storage, sc, profile } = await setupHarness();
    await withMockedNow(t0, () => sc.startSession('STOPWATCH', 0, profile.id));
    await withMockedNow(t0 + 10 * 60_000, () => sc.processHeartbeat());
    await withMockedNow(t0 + 130 * 60_000, () => sc.processHeartbeat());
    const finishRes = await withMockedNow(t0 + 130 * 60_000, () => sc.finishStopwatch());
    const econ = await storage.getEconomy();
    assert.equal(finishRes.session.finalFocusMinutes, 130);
    assert.equal(finishRes.coinsEarned, 234);
    assert.equal(finishRes.xpEarned, 702);
    assert.equal(econ.focusCoins, 234);
  }

  // 3. Pomodoro Countdown (FOCUS): +2h sleep advances strictly ONCE (+1 interval = 25m -> SHORT_BREAK, 0 wallet payout)
  {
    const { storage, sc, dnr, profile } = await setupHarness();
    await withMockedNow(t0, () =>
      sc.startSession('POMODORO_COUNTDOWN', 25, profile.id, POMO_25_5)
    );
    await withMockedNow(t0 + 120 * 60_000, () =>
      sc.handleLifecycleEvent({ reason: 'SERVICE_WORKER_WAKE', isBrowserStartup: false })
    );
    const session = await storage.getCurrentSession();
    const econ = await storage.getEconomy();
    assert.equal(session?.status, 'RUNNING');
    assert.equal(session?.pomodoroState?.currentPhase, 'SHORT_BREAK');
    assert.equal(session?.pomodoroState?.completedFocusCount, 1);
    assert.equal(session?.pomodoroState?.totalCompletedFocusMinutes, 25);
    assert.equal(econ.focusCoins, 0);
    assert.equal((await dnr.getDynamicRules()).length, 0);
  }

  // 4. Pomodoro Stopwatch (BREAK -> FOCUS): +2h sleep during BREAK advances strictly ONCE to interval 2 FOCUS
  {
    const { storage, sc, profile } = await setupHarness();
    await withMockedNow(t0, () =>
      sc.startSession('POMODORO_STOPWATCH', 25, profile.id, POMO_25_5)
    );
    // Complete interval 1 -> enters SHORT_BREAK
    await withMockedNow(t0 + 25 * 60_000, () => sc.processHeartbeat());
    const inBreak = await storage.getCurrentSession();
    assert.equal(inBreak?.pomodoroState?.currentPhase, 'SHORT_BREAK');

    // +2h sleep while in SHORT_BREAK -> advances once into interval 2 FOCUS
    await withMockedNow(t0 + 145 * 60_000, () =>
      sc.handleLifecycleEvent({ reason: 'SERVICE_WORKER_WAKE', isBrowserStartup: false })
    );
    const afterBreak = await storage.getCurrentSession();
    assert.equal(afterBreak?.pomodoroState?.currentPhase, 'FOCUS');
    assert.equal(afterBreak?.pomodoroState?.currentInterval, 2);
    assert.equal(afterBreak?.pomodoroState?.completedFocusCount, 1);
    assert.equal(afterBreak?.pomodoroState?.totalCompletedFocusMinutes, 25);
  }
});

test('B4 (b): +1 day (+1440m) forward jump keeps Countdown fixed at target, Pomodoro at 1 interval, and caps Stopwatch away gap at 120m (P8.13)', async () => {
  const t0 = new Date(2026, 11, 14, 10, 0, 0, 0).getTime();
  const oneDayMs = 24 * 60 * 60_000;

  // Countdown (30m target): credits exact 30m (30 * 1.5 * 1.2 = 54C / 180XP) on tomorrow's local dateKey
  {
    const { storage, sc, profile } = await setupHarness();
    await withMockedNow(t0, () => sc.startSession('COUNTDOWN', 30, profile.id));
    await withMockedNow(t0 + oneDayMs, () => sc.processHeartbeat());
    const session = await storage.getCurrentSession();
    const econ = await storage.getEconomy();
    const stats = await storage.getDailyStats();
    assert.equal(session?.status, 'COMPLETED');
    assert.equal(session?.finalFocusMinutes, 30);
    assert.equal(econ.focusCoins, 54);
    assert.equal(econ.totalXP, 180);
    assert.equal(stats[getLocalDateKey(t0 + oneDayMs)]?.completedFocusMinutes, 30);
  }

  // Stopwatch (+1 day without heartbeats): P8.13 caps uninterrupted away gap at 120m (1.8x = 216C / 648XP)
  {
    const { sc, profile } = await setupHarness();
    await withMockedNow(t0, () => sc.startSession('STOPWATCH', 0, profile.id));
    const finishRes = await withMockedNow(t0 + oneDayMs, () => sc.finishStopwatch());
    assert.equal(finishRes.session.finalFocusMinutes, 120);
    assert.equal(finishRes.coinsEarned, 216);
    assert.equal(finishRes.xpEarned, 648);
  }

  // Pomodoro Stopwatch (+1 day during FOCUS): direct finish counts strictly 1 completed interval (25m = 25C / 75XP)
  {
    const { sc, profile } = await setupHarness();
    await withMockedNow(t0, () =>
      sc.startSession('POMODORO_STOPWATCH', 25, profile.id, POMO_25_5)
    );
    const finishRes = await withMockedNow(t0 + oneDayMs, () => sc.finishStopwatch());
    assert.equal(finishRes.session.finalFocusMinutes, 25);
    assert.equal(finishRes.coinsEarned, 25);
    assert.equal(finishRes.xpEarned, 75);
  }
});

test('B4 (c): clock rollback (-30m) then jump back (+30m / real-time recovery) avoids double counting across all modes', async () => {
  const t0 = new Date(2026, 11, 14, 14, 0, 0, 0).getTime();

  // Stopwatch: +10m -> jump back -30m (t0 - 20m) -> advance +30m (t0 + 10m):
  // Only 10m elapsed; AUD-008 keeps lastCheckpointAt = t0 + 10m so total = 10m (NOT 40m).
  {
    const { storage, sc, profile } = await setupHarness();
    await withMockedNow(t0, () => sc.startSession('STOPWATCH', 0, profile.id));
    await withMockedNow(t0 + 10 * 60_000, () => sc.processHeartbeat());
    await withMockedNow(t0 - 20 * 60_000, () => sc.processHeartbeat());

    const mid = await storage.getCurrentSession();
    assert.equal(mid?.accumulatedFocusMs, 10 * 60_000);
    assert.equal(mid?.lastCheckpointAt, t0 + 10 * 60_000);

    // Jump back +30m from t0 - 20m (= t0 + 10m)
    await withMockedNow(t0 + 10 * 60_000, () => sc.processHeartbeat());
    const finishAtSameReal = await withMockedNow(t0 + 10 * 60_000, () => sc.finishStopwatch());
    assert.equal(finishAtSameReal.session.finalFocusMinutes, 10);
    assert.equal(finishAtSameReal.coinsEarned, 10);
    assert.equal(finishAtSameReal.xpEarned, 30);
  }

  // Countdown + Pomodoro: clock -30m does not complete early nor yield negative elapsed; restoring completes normally
  {
    const { storage, sc, profile } = await setupHarness();
    await withMockedNow(t0, () => sc.startSession('COUNTDOWN', 25, profile.id));
    await withMockedNow(t0 + 10 * 60_000, () => sc.processHeartbeat());
    await withMockedNow(t0 - 20 * 60_000, () => sc.processHeartbeat());
    const stillRunning = await storage.getCurrentSession();
    assert.equal(stillRunning?.status, 'RUNNING');

    const backElapsed = TimeCalculator.calculateElapsedTime({
      startedAt: t0,
      currentTime: t0 - 20 * 60_000,
      status: 'RUNNING',
      currentPauseStartedAt: null,
      totalCompletedPauseMs: 0,
    });
    assert.equal(backElapsed.actualFocusMinutes, 0);

    // Completing after clock reaches t0 + 40m
    await withMockedNow(t0 + 40 * 60_000, () => sc.processHeartbeat());
    const done = await storage.getCurrentSession();
    assert.equal(done?.status, 'COMPLETED');
    assert.equal(done?.finalFocusMinutes, 25);
  }
});

test('B4 (d): DST transition & timezone offset change preserves epoch-ms timer duration while local reset countdown stays accurate', async () => {
  const prevTz = process.env.TZ;
  try {
    // US Spring Forward DST in 2026: 2026-03-08 02:00 -> 03:00 in America/New_York
    process.env.TZ = 'America/New_York';
    // 2026-03-08 01:50 EST (UTC 06:50) -> +25 real minutes is 03:15 EDT (UTC 07:15)
    const startUtc = Date.UTC(2026, 2, 8, 6, 50, 0, 0);
    const finishUtc = startUtc + 25 * 60_000;

    const { storage, sc, profile } = await setupHarness();
    await withMockedNow(startUtc, () => sc.startSession('COUNTDOWN', 25, profile.id));
    await withMockedNow(finishUtc, () => sc.processHeartbeat());
    const done = await storage.getCurrentSession();
    assert.equal(done?.status, 'COMPLETED');
    assert.equal(done?.finalFocusMinutes, 25);

    // Local day 2026-03-08 is 23 hours long -> reset countdown at 00:00 local equals 23h in ms
    const midnightSpringForward = new Date(2026, 2, 8, 0, 0, 0, 0).getTime();
    const countdown = getResetCountdown(midnightSpringForward);
    assert.equal(countdown.nextDailyDateKey, '2026-03-09');
    assert.equal(countdown.dailyResetInMs, 23 * 60 * 60_000);

    // Rollover quest state protects against timezone shift backward (nowDateKey < dailyDateKey)
    const { qc } = await setupHarness();
    const aheadDay = await qc.getQuestState(Date.UTC(2026, 2, 9, 5, 0, 0, 0));
    const rolledBack = rolloverQuestState(
      aheadDay.questState,
      Date.UTC(2026, 2, 8, 22, 0, 0, 0)
    );
    assert.equal(rolledBack.dailyDateKey, aheadDay.questState.dailyDateKey);
  } finally {
    if (prevTz === undefined) delete process.env.TZ;
    else process.env.TZ = prevTz;
  }
});

test('B4 (e): midnight rollover (Sunday 23:55 -> Monday 00:05) credits DailyStats, Streak, and newly rolled Daily/Weekly Quests on completion day', async () => {
  // Use Sunday 2026-12-13 23:55 -> Monday 2026-12-14 00:05 local time
  const tStart = new Date(2026, 11, 13, 23, 55, 0, 0).getTime();
  const tFinish = new Date(2026, 11, 14, 0, 5, 0, 0).getTime();
  const sundayKey = getLocalDateKey(tStart);
  const mondayKey = getLocalDateKey(tFinish);
  assert.notEqual(sundayKey, mondayKey);

  const { storage, sc, qc, profile } = await setupHarness();

  // Record a session on Sunday first so Sunday daily quest has progress and is NOT yet Tuesday
  await withMockedNow(tStart - 30 * 60_000, () => sc.startSession('COUNTDOWN', 10, profile.id));
  await withMockedNow(tStart - 20 * 60_000, () => sc.completeCountdown());
  await withMockedNow(tStart - 19 * 60_000, () => sc.resetSession());

  // Start second 10m session at Sunday 23:55, complete at Monday 00:05
  await withMockedNow(tStart, () => sc.startSession('COUNTDOWN', 10, profile.id));
  await withMockedNow(tFinish, () => sc.completeCountdown());

  const stats = await storage.getDailyStats();
  // Cross-midnight 10m goes 100% to Monday's record (Sunday keeps only its 10m earlier session)
  assert.equal(stats[sundayKey]?.completedFocusMinutes, 10);
  assert.equal(stats[mondayKey]?.completedFocusMinutes, 10);

  const streak = calculateFocusStreak(stats, mondayKey);
  assert.equal(streak.current, 2);

  // Quest state rolled cleanly from Sunday (Week 1) into Monday (Week 2) and credited Monday's 10m
  const quests = await qc.getQuestState(tFinish);
  assert.equal(quests.questState.dailyDateKey, mondayKey);
  assert.equal(quests.questState.weeklyStartKey, mondayKey);
  assert.equal(quests.questState.streak.currentDays, 2);
  assert.equal(quests.questState.weeklyActiveDateKeys.includes(mondayKey), true);
  assert.equal(quests.questState.weeklyDailyMinutes?.[mondayKey], 10);
});

test('B4 (f): SW kill & wake after 3h (browser open) completes Countdown, unblocks Pomodoro BREAK, and auto-pauses Stopwatch at 120m (P8.13)', async () => {
  const t0 = new Date(2026, 11, 14, 9, 0, 0, 0).getTime();
  const threeHoursMs = 3 * 60 * 60_000;

  // 1. Countdown 25m -> SW killed -> wakes 3h later: completed with exact 25m (37.5C / 125XP)
  {
    const { storage, sc, dnr, profile } = await setupHarness();
    await withMockedNow(t0, () => sc.startSession('COUNTDOWN', 25, profile.id));
    await withMockedNow(t0 + threeHoursMs, () =>
      sc.handleLifecycleEvent({ reason: 'SERVICE_WORKER_WAKE', isBrowserStartup: false })
    );
    const s = await storage.getCurrentSession();
    const econ = await storage.getEconomy();
    assert.equal(s?.status, 'COMPLETED');
    assert.equal(s?.finalFocusMinutes, 25);
    assert.equal(econ.focusCoins, 37.5);
    assert.equal((await dnr.getDynamicRules()).length, 0);
  }

  // 2. Countdown paused at +10m -> SW wakes 3h later: auto-resumes (capped 5m pause) & immediately completes 25m
  {
    const { storage, sc, profile } = await setupHarness();
    await withMockedNow(t0, () => sc.startSession('COUNTDOWN', 25, profile.id));
    await withMockedNow(t0 + 10 * 60_000, () => sc.pauseSession());
    await withMockedNow(t0 + threeHoursMs, () =>
      sc.handleLifecycleEvent({ reason: 'SERVICE_WORKER_WAKE', isBrowserStartup: false })
    );
    const s = await storage.getCurrentSession();
    assert.equal(s?.status, 'COMPLETED');
    assert.equal(s?.totalPauseMs, 5 * 60_000);
    assert.equal(s?.finalFocusMinutes, 25);
  }

  // 3. Stopwatch -> SW wakes 3h later without heartbeats: P8.13 auto-pauses at 120m (SLEEP_GAP) and clears DNR; finish yields 120m (216C / 648XP)
  {
    const { storage, sc, dnr, profile } = await setupHarness();
    await withMockedNow(t0, () => sc.startSession('STOPWATCH', 0, profile.id));
    await withMockedNow(t0 + threeHoursMs, () =>
      sc.handleLifecycleEvent({ reason: 'SERVICE_WORKER_WAKE', isBrowserStartup: false })
    );
    const mid = await storage.getCurrentSession();
    assert.equal(mid?.status, 'PAUSED');
    assert.equal(mid?.autoPause?.reason, 'SLEEP_GAP');
    assert.equal(mid?.autoPause?.creditedGapMinutes, 120);
    assert.equal((await dnr.getDynamicRules()).length, 0);

    const finished = await withMockedNow(t0 + threeHoursMs, () => sc.finishStopwatch());
    assert.equal(finished.session.finalFocusMinutes, 120);
    assert.equal(finished.coinsEarned, 216);
    assert.equal(finished.xpEarned, 648);
  }

  // 4. Pomodoro Countdown in FOCUS -> SW wakes 3h later: completes strictly 1 interval -> SHORT_BREAK, DNR cleared
  {
    const { storage, sc, dnr, profile } = await setupHarness();
    await withMockedNow(t0, () =>
      sc.startSession('POMODORO_COUNTDOWN', 25, profile.id, POMO_25_5)
    );
    await withMockedNow(t0 + threeHoursMs, () =>
      sc.handleLifecycleEvent({ reason: 'SERVICE_WORKER_WAKE', isBrowserStartup: false })
    );
    const s = await storage.getCurrentSession();
    assert.equal(s?.pomodoroState?.currentPhase, 'SHORT_BREAK');
    assert.equal(s?.pomodoroState?.completedFocusCount, 1);
    assert.equal((await dnr.getDynamicRules()).length, 0);
  }
});
