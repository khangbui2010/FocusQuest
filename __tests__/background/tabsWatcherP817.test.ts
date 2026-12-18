import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTabsUpdatedHandler } from '../../src/background/tabUpdateWatcher.ts';
import { BlockingCoordinator, BLOCKED_PAGE_PATH } from '../../src/background/blockingCoordinator.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { MockDNRAdapter, MockTabsAdapter } from '../mocks/chromeMock.ts';
import { SessionSnapshot } from '../../src/types/session.ts';

function makeRunningFocusSession(profileId: string): SessionSnapshot {
  return {
    id: 'sess-p817',
    mode: 'COUNTDOWN',
    profileId,
    status: 'RUNNING',
    targetMinutes: 25,
    lockedMultiplier: 1,
    startedAt: 1_000_000,
    currentPauseStartedAt: null,
    pauseCount: 0,
    totalPauseMs: 0,
    pauseHistory: [],
    lastHeartbeatAt: 1_000_000,
    completedAt: null,
    rewardProcessed: false,
  };
}

test('QA-002: tabs.onUpdated exits quietly with 0 profile reads and 0 warnings when storage is empty & session is IDLE/null', async () => {
  const storage = new StorageManager(new MemoryStorageAdapter());
  const profileManager = new ProfileManager(storage);
  const dnr = new MockDNRAdapter();
  const tabs = new MockTabsAdapter([{ id: 1, url: 'https://youtube.com' }]);
  const blocking = new BlockingCoordinator(dnr, tabs);

  let getActiveCalls = 0;
  const spiedProfileManager = {
    async getActiveProfile() {
      getActiveCalls += 1;
      return profileManager.getActiveProfile();
    },
  };

  const warns: unknown[][] = [];
  const origWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    warns.push(args);
  };

  try {
    const handler = createTabsUpdatedHandler({
      storageManager: storage,
      profileManager: spiedProfileManager,
      blockingCoordinator: blocking,
    });

    for (let i = 0; i < 5; i += 1) {
      const redirected = await handler(
        1,
        { status: 'complete', url: 'https://youtube.com' },
        { id: 1, url: 'https://youtube.com' }
      );
      assert.equal(redirected, false);
    }

    assert.equal(getActiveCalls, 0);
    assert.equal(warns.length, 0);
    assert.equal(tabs.updateHistory.length, 0);
  } finally {
    console.warn = origWarn;
  }
});

test('QA-002: tabs.onUpdated with empty profiles during RUNNING session catches NO_PROFILES_IN_STORAGE, never throws, and warns max once per SW lifetime', async () => {
  const storage = new StorageManager(new MemoryStorageAdapter());
  const profileManager = new ProfileManager(storage);
  const dnr = new MockDNRAdapter();
  const tabs = new MockTabsAdapter([{ id: 2, url: 'https://reddit.com' }]);
  const blocking = new BlockingCoordinator(dnr, tabs);

  await storage.setCurrentSession(makeRunningFocusSession('missing-profile'));

  const warns: unknown[][] = [];
  const origWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    warns.push(args);
  };

  try {
    const handler = createTabsUpdatedHandler({
      storageManager: storage,
      profileManager,
      blockingCoordinator: blocking,
    });

    for (let i = 0; i < 4; i += 1) {
      const redirected = await handler(
        2,
        { status: 'loading', url: 'https://reddit.com/r/all' },
        { id: 2, url: 'https://reddit.com/r/all' }
      );
      assert.equal(redirected, false);
    }

    assert.equal(warns.length, 1);
    assert.equal(tabs.updateHistory.length, 0);
  } finally {
    console.warn = origWarn;
  }
});

test('QA-002: tabs.onUpdated blocks non-allowlisted HTTP/HTTPS tabs and spares allowlisted tabs during active RUNNING session with valid profile', async () => {
  const storage = new StorageManager(new MemoryStorageAdapter());
  const profileManager = new ProfileManager(storage);
  const profile = await profileManager.createProfile('Work', ['wikipedia.org']);
  await storage.setCurrentSession(makeRunningFocusSession(profile.id));

  const dnr = new MockDNRAdapter();
  const tabs = new MockTabsAdapter([
    { id: 10, url: 'https://en.wikipedia.org/wiki/Focus' },
    { id: 11, url: 'https://www.youtube.com/watch?v=123' },
  ]);
  const blocking = new BlockingCoordinator(dnr, tabs);

  const warns: unknown[][] = [];
  const origWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    warns.push(args);
  };

  try {
    const handler = createTabsUpdatedHandler({
      storageManager: storage,
      profileManager,
      blockingCoordinator: blocking,
    });

    const allowedRedirect = await handler(
      10,
      { status: 'loading', url: 'https://en.wikipedia.org/wiki/Focus' },
      { id: 10, url: 'https://en.wikipedia.org/wiki/Focus' }
    );
    assert.equal(allowedRedirect, false);

    const blockedRedirect = await handler(
      11,
      { status: 'loading', url: 'https://www.youtube.com/watch?v=123' },
      { id: 11, url: 'https://www.youtube.com/watch?v=123' }
    );
    assert.equal(blockedRedirect, true);
    assert.equal(tabs.tabs.find((t) => t.id === 11)?.url, BLOCKED_PAGE_PATH);
    assert.equal(warns.length, 0);
  } finally {
    console.warn = origWarn;
  }
});
