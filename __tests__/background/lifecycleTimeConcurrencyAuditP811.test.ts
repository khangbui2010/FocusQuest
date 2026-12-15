import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { IStorageAdapter } from '../../src/storage/storageInterface.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { CURRENT_SCHEMA_VERSION, MigrationRunner } from '../../src/storage/migrations/migrationRunner.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
  MockTabsAdapter,
} from '../mocks/chromeMock.ts';
import { SessionSnapshot } from '../../src/types/session.ts';

function withMockedNow<T>(nowMs: number, fn: () => Promise<T>): Promise<T> {
  const realNow = Date.now;
  Date.now = () => nowMs;
  return fn().finally(() => {
    Date.now = realNow;
  });
}

function createHarness(overrides?: {
  alarms?: MockAlarmsAdapter;
  dnr?: MockDNRAdapter;
  adapter?: IStorageAdapter;
}) {
  const adapter = overrides?.adapter ?? new MemoryStorageAdapter();
  const sessionAdapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter, sessionAdapter);
  const profileManager = new ProfileManager(storage);
  const alarms = overrides?.alarms ?? new MockAlarmsAdapter();
  const notifications = new MockNotificationsAdapter();
  const badge = new MockBadgeAdapter();
  const dnr = overrides?.dnr ?? new MockDNRAdapter();
  const tabs = new MockTabsAdapter();
  const blockingCoordinator = new BlockingCoordinator(dnr, tabs);
  const coordinator = new SessionCoordinator(
    storage,
    profileManager,
    alarms,
    notifications,
    badge,
    blockingCoordinator
  );

  return { adapter, sessionAdapter, storage, profileManager, alarms, notifications, badge, dnr, tabs, blockingCoordinator, coordinator };
}

test('AUD-006: finishStopwatch while PAUSED does NOT count pause duration toward focus minutes or threshold', async () => {
  const h = createHarness();
  const profile = await h.profileManager.createProfile('Audit Stopwatch', ['example.com']);
  const t0 = 1_770_000_000_000;

  await withMockedNow(t0, () => h.coordinator.startSession('STOPWATCH', 0, profile.id));

  // Focus for 1 minute (< 5m threshold) and pause
  const tPause = t0 + 60_000;
  await withMockedNow(tPause, () => h.coordinator.pauseSession());

  // Stay paused for 4 minutes (wall clock now = t0 + 5m, but actual focus = 1m), then Finish
  const tFinish = tPause + 4 * 60_000;
  const result = await withMockedNow(tFinish, () => h.coordinator.finishStopwatch());

  assert.equal(result.session.status, 'COMPLETED');
  assert.equal(result.session.finalFocusMinutes, 1, 'Pause time must never be counted as focus time');
  assert.equal(result.coinsEarned, 0, '1m focus + 4m pause must NOT satisfy 5m threshold');
  assert.equal(result.xpEarned, 0);
});

test('AUD-007: completeCountdown ignores PAUSED sessions and never grants premature completion rewards', async () => {
  const h = createHarness();
  const profile = await h.profileManager.createProfile('Audit Countdown', ['example.com']);
  const t0 = 1_770_000_000_000;

  await withMockedNow(t0, () => h.coordinator.startSession('COUNTDOWN', 25, profile.id));
  await withMockedNow(t0 + 60_000, () => h.coordinator.pauseSession());

  const res = await withMockedNow(t0 + 2 * 60_000, () => h.coordinator.completeCountdown());
  assert.equal(res?.status, 'PAUSED', 'Paused countdown must remain PAUSED when completeCountdown fires');
  assert.equal(res?.rewardProcessed, false);

  const economy = await h.storage.getEconomy();
  assert.equal(economy.focusCoins, 0);
  assert.equal(economy.totalXP, 0);
});

test('AUD-008: processHeartbeat and updateHeartbeat keep lastCheckpointAt monotonic under temporary clock rollback', async () => {
  const h = createHarness();
  const profile = await h.profileManager.createProfile('Audit Clock', ['example.com']);
  const t0 = 1_770_000_000_000;

  await withMockedNow(t0, () => h.coordinator.startSession('STOPWATCH', 0, profile.id));

  // Advance normally by 3 minutes and checkpoint
  await withMockedNow(t0 + 3 * 60_000, () => h.coordinator.processHeartbeat());
  const after3m = await h.storage.getCurrentSession();
  assert.equal(after3m?.accumulatedFocusMs, 3 * 60_000);
  assert.equal(after3m?.lastCheckpointAt, t0 + 3 * 60_000);

  // Clock temporarily rolls back 2 minutes (to t0 + 1m), heartbeat fires
  await withMockedNow(t0 + 1 * 60_000, () => h.coordinator.processHeartbeat());
  const afterRollback = await h.storage.getCurrentSession();
  assert.equal(afterRollback?.accumulatedFocusMs, 3 * 60_000);
  assert.equal(
    afterRollback?.lastCheckpointAt,
    t0 + 3 * 60_000,
    'lastCheckpointAt must never move backward during clock rollback'
  );

  // Clock restores forward to t0 + 4m -> only 1 additional minute (t0+3m -> t0+4m), NOT 3m!
  await withMockedNow(t0 + 4 * 60_000, () => h.coordinator.processHeartbeat());
  const afterRestore = await h.storage.getCurrentSession();
  assert.equal(afterRestore?.accumulatedFocusMs, 4 * 60_000);
});

test('AUD-009: MigrationRunner heals corrupted fq_schema_version while preserving future version safety', async () => {
  for (const corrupt of ['corrupt', Number.NaN, -3, 1.5, [14]]) {
    const adapter = new MemoryStorageAdapter();
    await adapter.set(STORAGE_KEYS.SCHEMA_VERSION, corrupt);
    await adapter.set(STORAGE_KEYS.ECONOMY, { focusCoins: 77, totalXP: 250, level: 2 });

    const res = await new MigrationRunner(adapter).runMigrations();
    assert.equal(res.currentVersion, CURRENT_SCHEMA_VERSION, `Expected heal for ${String(corrupt)}`);
    assert.equal(await adapter.get<number>(STORAGE_KEYS.SCHEMA_VERSION), CURRENT_SCHEMA_VERSION);
    const econ = await adapter.get<{ focusCoins: number }>(STORAGE_KEYS.ECONOMY);
    assert.equal(econ?.focusCoins, 77);
  }

  // Future schema version (> CURRENT_SCHEMA_VERSION) remains untouched (forward-compatible no-op)
  const futureAdapter = new MemoryStorageAdapter();
  await futureAdapter.set(STORAGE_KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION + 5);
  const futureRes = await new MigrationRunner(futureAdapter).runMigrations();
  assert.equal(futureRes.previousVersion, CURRENT_SCHEMA_VERSION + 5);
  assert.equal(futureRes.currentVersion, CURRENT_SCHEMA_VERSION + 5);
});

test('AUD-010: startSession rolls back session, marker, and activeProfileId if infrastructure setup throws', async () => {
  class FailingAlarmsAdapter extends MockAlarmsAdapter {
    override async create(): Promise<void> {
      throw new Error('Alarms API unavailable');
    }
  }
  const h = createHarness({ alarms: new FailingAlarmsAdapter() });
  const p1 = await h.profileManager.createProfile('Default', []);
  const p2 = await h.profileManager.createProfile('Work', ['youtube.com']);
  await h.storage.setActiveProfileId(p1.id);

  await assert.rejects(
    () => h.coordinator.startSession('COUNTDOWN', 25, p2.id),
    /Alarms API unavailable/
  );

  assert.equal(await h.storage.getCurrentSession(), null, 'No zombie RUNNING session after failed start');
  assert.equal(await h.storage.getSessionLifecycleMarker(), null, 'No dangling lifecycle marker');
  assert.equal(await h.storage.getActiveProfileId(), p1.id, 'Active profile must roll back');
  assert.equal((await h.dnr.getDynamicRules()).length, 0);
});

test('AUD-011 & Storage Quota: commitSessionOutcome rejects NaN delta & rolls back cleanly on quota error', async () => {
  const base = new MemoryStorageAdapter();
  let failWrite = false;
  const quotaAdapter: IStorageAdapter = {
    get: (k) => base.get(k),
    getMultiple: (ks) => base.getMultiple(ks),
    set: async (k, v) => {
      if (failWrite) throw new Error('QUOTA_BYTES quota exceeded');
      await base.set(k, v);
    },
    setMultiple: async (items) => {
      if (failWrite) throw new Error('QUOTA_BYTES quota exceeded');
      await base.setMultiple(items);
    },
    remove: (k) => base.remove(k),
    clear: () => base.clear(),
  };

  const storage = new StorageManager(quotaAdapter);
  await storage.setEconomy({ focusCoins: 50, totalXP: 100, level: 2 });

  const session: SessionSnapshot = {
    id: 'quota-test-1',
    mode: 'COUNTDOWN',
    profileId: 'p1',
    status: 'COMPLETED',
    targetMinutes: 25,
    lockedMultiplier: 1.0,
    startedAt: 1_000_000,
    currentPauseStartedAt: null,
    pauseCount: 0,
    totalPauseMs: 0,
    pauseHistory: [],
    lastHeartbeatAt: 2_500_000,
    completedAt: 2_500_000,
    rewardProcessed: true,
  };

  await assert.rejects(
    () =>
      storage.commitSessionOutcome({
        session,
        economyDelta: { coins: Number.NaN, xp: 10 },
      }),
    /Invalid economy delta/
  );
  assert.equal((await storage.getEconomy()).focusCoins, 50);

  failWrite = true;
  await assert.rejects(
    () =>
      storage.commitSessionOutcome({
        session,
        economyDelta: { coins: 37.5, xp: 125 },
        dailyStatDelta: {
          date: '2026-12-13',
          focusMinutes: 25,
          isCompleted: true,
          isAbandoned: false,
          coins: 37.5,
          xp: 125,
        },
      }),
    /QUOTA_BYTES/
  );
  failWrite = false;
  assert.equal((await storage.getEconomy()).focusCoins, 50);
  assert.equal(await storage.getCurrentSession(), null);
  assert.deepStrictEqual(await storage.getDailyStats(), {});
});

test('Full v1 -> v14 legacy migration chain preserves Economy, Profiles, DailyStats and initializes v14 Stores', async () => {
  const adapter = new MemoryStorageAdapter();
  await adapter.setMultiple({
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 345.5, totalXP: 1200, level: 5 },
    [STORAGE_KEYS.DAILY_STATS]: {
      '2025-01-10': {
        date: '2025-01-10',
        totalFocusMinutes: 90,
        completedSessions: 2,
        abandonedSessions: 0,
        coinsEarned: 150,
        xpEarned: 450,
      },
    },
    [STORAGE_KEYS.PROFILES]: [
      {
        id: 'p_custom',
        name: 'Custom Study',
        allowedDomains: ['docs.python.org'],
        isDefault: true,
        createdAt: 1000,
        updatedAt: 1000,
      },
    ],
    [STORAGE_KEYS.ACTIVE_PROFILE_ID]: 'p_custom',
  });

  const res = await new MigrationRunner(adapter).runMigrations();
  assert.equal(res.previousVersion, 0);
  assert.equal(res.currentVersion, 14);
  assert.equal(CURRENT_SCHEMA_VERSION, 14);

  const storage = new StorageManager(adapter);
  const economy = await storage.getEconomy();
  assert.equal(economy.focusCoins, 345.5);
  assert.equal(economy.totalXP, 1200);

  const profiles = await storage.getProfiles();
  assert.equal(profiles.length, 1);
  assert.equal(profiles[0].id, 'p_custom');

  const civ = await storage.getCivilizationState();
  assert.equal(civ.schemaVersion, 9);
  assert.equal(civ.era, 'STONE_AGE');
  assert.deepStrictEqual(civ.inventory, []);
  assert.deepStrictEqual(civ.paths, []);

  const quests = await storage.getQuests();
  assert.ok(quests);
  assert.equal(Object.keys(quests.daily).length, 3);
  assert.equal(Object.keys(quests.weekly).length, 3);
});
