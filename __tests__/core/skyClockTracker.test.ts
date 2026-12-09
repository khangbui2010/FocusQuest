import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_SKY_CLOCK_MS,
  gameMinutesToMs,
  resolveSkyState,
} from '../../src/core/visuals/dayNightCycle.ts';
import {
  SKY_CLOCK_RECORD_VERSION,
  SkyClockController,
  SkyClockRecord,
  SkyClockStorage,
  computeUnionElapsedMs,
  reconcileSkyClockRecord,
  sanitizeSkyClockRecord,
} from '../../src/core/visuals/skyClock.ts';
import { SessionSnapshot } from '../../src/types/session.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
} from '../mocks/chromeMock.ts';

function createMemorySkyStorage(initial?: unknown): SkyClockStorage & {
  writes: number;
  raw: unknown;
} {
  let raw: unknown = initial;
  const storage = {
    writes: 0,
    get raw() {
      return raw;
    },
    set raw(val: unknown) {
      raw = val;
    },
    async load(): Promise<unknown> {
      return raw;
    },
    async save(next: SkyClockRecord): Promise<void> {
      storage.writes += 1;
      raw = next;
    },
  };
  return storage;
}

function makeSession(overrides: Partial<SessionSnapshot> = {}): SessionSnapshot {
  return {
    id: 'sess-1',
    mode: 'COUNTDOWN',
    status: 'RUNNING',
    targetMinutes: 25,
    profileId: 'prof-1',
    startedAt: 100_000,
    currentPauseStartedAt: null,
    pauseExpiresAt: null,
    totalPauseMs: 0,
    pauseCount: 0,
    pauseHistory: [],
    lockedMultiplier: 1,
    rewardProcessed: false,
    notificationSent: false,
    completedAt: null,
    lastHeartbeatAt: 100_000,
    ...overrides,
  };
}

test('P8.1b SkyClock: initializes at 08:00 (480,000ms), migrates v1->v2 cleanly, and recovers corrupt records', async () => {
  const fresh = sanitizeSkyClockRecord(undefined);
  assert.equal(fresh.version, SKY_CLOCK_RECORD_VERSION);
  assert.equal(fresh.accumulatedMs, DEFAULT_SKY_CLOCK_MS);
  assert.equal(sanitizeSkyClockRecord({ accumulatedMs: -999, lastSeenAt: NaN }).accumulatedMs, DEFAULT_SKY_CLOCK_MS);
  assert.equal(sanitizeSkyClockRecord('corrupt-json').accumulatedMs, DEFAULT_SKY_CLOCK_MS);

  // Smooth v1 -> v2 migration preserves Night phase into 24h night window
  const migratedNight = sanitizeSkyClockRecord({ accumulatedMs: 1_100_000, lastSeenAt: 50_000 });
  assert.equal(migratedNight.version, 2);
  assert.equal(resolveSkyState(migratedNight.accumulatedMs).phase, 'night');

  const storage = createMemorySkyStorage({ accumulatedMs: 'bad', lastSeenAt: null });
  const ctrl = new SkyClockController({
    storage,
    now: () => 1_000_000,
    isVisible: () => true,
    instanceId: 'popup-a',
  });
  await ctrl.init();
  assert.equal(ctrl.getAccumulatedMs(), DEFAULT_SKY_CLOCK_MS);
  assert.equal(ctrl.getFormattedTime(), '08:00');
  ctrl.dispose();
});

test('P8.1b SkyClock: counts while popup visible, pauses when hidden (with no active session), and resumes from same HH:MM', async () => {
  const storage = createMemorySkyStorage(undefined);
  let now = 10_000;
  let visible = true;
  const ctrl = new SkyClockController({
    storage,
    now: () => now,
    isVisible: () => visible,
    instanceId: 'popup-a',
  });

  await ctrl.init();
  now += 5_000;
  await ctrl.tick();
  assert.equal(ctrl.getAccumulatedMs(), DEFAULT_SKY_CLOCK_MS + 5_000);

  // Popup hidden for 2 real hours with no active session -> must pause completely
  visible = false;
  await ctrl.handleVisibilityChange();
  now += 2 * 60 * 60 * 1000;
  await ctrl.tick();
  assert.equal(ctrl.getAccumulatedMs(), DEFAULT_SKY_CLOCK_MS + 5_000);

  visible = true;
  await ctrl.handleVisibilityChange();
  assert.equal(ctrl.getAccumulatedMs(), DEFAULT_SKY_CLOCK_MS + 5_000);

  now += 4_000;
  await ctrl.tick();
  await ctrl.flush(true);
  assert.equal(ctrl.getAccumulatedMs(), DEFAULT_SKY_CLOCK_MS + 9_000);
  ctrl.dispose();
});

test('P8.1b SkyClock Union Rule: session running with popup closed advances clock; overlap with open popup counts strictly 1x', async () => {
  // 1. Session running while popup CLOSED (0..120s), including a 30s pause in [40s..70s] -> net 90s = +90 game minutes
  const baseTime = 1_000_000;
  const session = makeSession({
    mode: 'POMODORO_COUNTDOWN',
    status: 'RUNNING',
    startedAt: baseTime,
    pauseHistory: [{ pausedAt: baseTime + 40_000, resumedAt: baseTime + 70_000, durationMs: 30_000 }],
    pomodoroState: {
      currentPhase: 'SHORT_BREAK',
      currentInterval: 1,
      completedFocusCount: 1,
      currentCycle: 1,
      phaseStartedAt: baseTime + 100_000,
      phaseTargetDurationMinutes: 5,
      phaseTotalPauseMs: 0,
      totalCompletedFocusMinutes: 25,
      accumulatedCoins: 10,
      accumulatedXp: 10,
    },
  });

  const initialRecord: SkyClockRecord = {
    version: 2,
    accumulatedMs: DEFAULT_SKY_CLOCK_MS, // 08:00
    lastReconciledAt: baseTime,
    lastSeenAt: baseTime,
  };

  // Reconcile after 120s (includes active SHORT_BREAK, excludes 30s pause)
  const step1 = reconcileSkyClockRecord(initialRecord, session, baseTime + 120_000);
  assert.equal(step1.deltaMs, 90_000);
  assert.equal(step1.record.accumulatedMs, DEFAULT_SKY_CLOCK_MS + 90_000);

  // Calling reconcile again at exact same timestamp is 100% idempotent
  const repeat = reconcileSkyClockRecord(step1.record, session, baseTime + 120_000);
  assert.equal(repeat.deltaMs, 0);
  assert.equal(repeat.record.accumulatedMs, step1.record.accumulatedMs);

  // Overlapping popup visible interval [baseTime+80s..baseTime+150s] ∪ running session [baseTime..baseTime+150s]
  const unionMs = computeUnionElapsedMs({
    windowStartMs: baseTime,
    windowEndMs: baseTime + 150_000,
    popupVisibleIntervals: [{ startMs: baseTime + 80_000, endMs: baseTime + 150_000 }],
    sessions: [session],
  });
  // Active session excludes [40s..70s] pause (120s active), popup doesn't touch [40s..70s] -> union = 120s (never 120s + 70s)
  assert.equal(unionMs, 120_000);
});

test('P8.1b SkyClock: terminal session stops advancing clock once COMPLETED/ABANDONED when popup stays closed', () => {
  const t0 = 500_000;
  const completedSession = makeSession({
    status: 'COMPLETED',
    startedAt: t0,
    completedAt: t0 + 60_000,
  });

  const baseRecord: SkyClockRecord = {
    version: 2,
    accumulatedMs: DEFAULT_SKY_CLOCK_MS,
    lastReconciledAt: t0,
    lastSeenAt: t0,
  };

  // Reconcile 5 real hours later -> only the 60s active run is counted!
  const rec = reconcileSkyClockRecord(baseRecord, completedSession, t0 + 5 * 60 * 60 * 1000);
  assert.equal(rec.deltaMs, 60_000);
  assert.equal(rec.record.accumulatedMs, DEFAULT_SKY_CLOCK_MS + 60_000);
});

test('P8.1b SkyClock: open popup + running session ticks 1x, two popups tick 1x, and setGameTimeHHMM jumps cleanly', async () => {
  const storage = createMemorySkyStorage(undefined);
  let now = 50_000;
  const activeSession = makeSession({ status: 'RUNNING', startedAt: now });

  const popupA = new SkyClockController({
    storage,
    now: () => now,
    isVisible: () => true,
    getSession: () => activeSession,
    instanceId: 'popup-A',
    saveIntervalMs: 1_000,
  });
  const popupB = new SkyClockController({
    storage,
    now: () => now,
    isVisible: () => true,
    getSession: () => activeSession,
    instanceId: 'popup-B',
    saveIntervalMs: 1_000,
  });

  await popupA.init();
  await popupB.init();

  for (let i = 0; i < 10; i += 1) {
    now += 1_000;
    await popupA.tick();
    await popupB.tick();
    await popupB.syncFromStorage();
    await popupA.syncFromStorage();
  }

  await popupA.flush(true);
  await popupB.flush(true);

  const stored = storage.raw as SkyClockRecord;
  assert.equal(stored.accumulatedMs, DEFAULT_SKY_CLOCK_MS + 10_000);

  const jumped = await popupA.setGameTimeHHMM('23:30');
  assert.equal(jumped, gameMinutesToMs(23 * 60 + 30));
  assert.equal(popupA.getFormattedTime(), '23:30');

  popupA.dispose();
  popupB.dispose();
});

test('P8.1b SessionCoordinator Integration: closed-popup session heartbeats & completion reconcile fq_sky_clock cleanly', async () => {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const prof = await profileManager.createProfile('Focus Test');
  const coord = new SessionCoordinator(
    storage,
    profileManager,
    new MockAlarmsAdapter(),
    new MockNotificationsAdapter(),
    new MockBadgeAdapter(),
    new BlockingCoordinator(new MockDNRAdapter())
  );

  const started = await coord.startSession('STOPWATCH', 0, prof.id);
  const rawAfterStart = sanitizeSkyClockRecord(await storage.getSkyClockRaw());
  assert.equal(rawAfterStart.accumulatedMs, DEFAULT_SKY_CLOCK_MS);

  // Simulate 2 real minutes elapsing with popup closed -> reconciles to 10:00
  const reconciled = await storage.reconcileSkyClockWithSession(started, started.startedAt + 120_000);
  assert.equal(reconciled.accumulatedMs, DEFAULT_SKY_CLOCK_MS + 120_000);
  assert.equal(resolveSkyState(reconciled.accumulatedMs).formattedTime, '10:00');
});

test('P8.1b MV3 Compliance: background service worker has zero setInterval timers for sky clock', () => {
  const bgIndex = fs.readFileSync(
    path.resolve(import.meta.dirname, '../../src/background/index.ts'),
    'utf8'
  );
  assert.equal(bgIndex.includes('setInterval'), false);
});
