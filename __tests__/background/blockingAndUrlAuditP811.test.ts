import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DomainNormalizer } from '../../src/core/profiles/domainNormalizer.ts';
import {
  BlockingCoordinator,
  BLOCKED_PAGE_PATH,
} from '../../src/background/blockingCoordinator.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
  MockTabsAdapter,
} from '../mocks/chromeMock.ts';
import { FocusProfile } from '../../src/types/profiles.ts';
import { SessionSnapshot } from '../../src/types/session.ts';

function withMockedNow<T>(nowMs: number, fn: () => Promise<T>): Promise<T> {
  const realNow = Date.now;
  Date.now = () => nowMs;
  return fn().finally(() => {
    Date.now = realNow;
  });
}

test('AUD-012: DomainNormalizer prevents @ allowlist bypass in path, query, or hash while preserving userinfo stripping', () => {
  const allowlist = ['wikipedia.org', 'github.com'];

  // Attack vectors using '@' after path/query/hash delimiter
  assert.equal(DomainNormalizer.normalizeHostname('https://www.youtube.com/@wikipedia.org'), 'www.youtube.com');
  assert.equal(DomainNormalizer.isUrlAllowed('https://www.youtube.com/@wikipedia.org', allowlist), false);

  assert.equal(DomainNormalizer.normalizeHostname('https://evil.com/login?next=user@wikipedia.org'), 'evil.com');
  assert.equal(DomainNormalizer.isUrlAllowed('https://evil.com/login?next=user@wikipedia.org', allowlist), false);

  assert.equal(DomainNormalizer.normalizeHostname('https://reddit.com/#@github.com'), 'reddit.com');
  assert.equal(DomainNormalizer.isUrlAllowed('https://reddit.com/#@github.com', allowlist), false);

  // Legitimate authority userinfo before '/' still strips cleanly
  assert.equal(DomainNormalizer.normalizeHostname('https://user:pass@en.wikipedia.org:8443/wiki/Test'), 'en.wikipedia.org');
  assert.equal(DomainNormalizer.isUrlAllowed('https://user:pass@en.wikipedia.org:8443/wiki/Test', allowlist), true);

  // IPv6 host preserves literal without truncating at first ':'
  assert.equal(DomainNormalizer.normalizeHostname('http://[::1]:3000/test'), '[::1]');

  // Unicode IDN converts to Punycode to match Punycode allowlist entries
  assert.equal(DomainNormalizer.normalizeHostname('https://münchen.de/rathaus'), 'xn--mnchen-3ya.de');
  assert.equal(DomainNormalizer.isUrlAllowed('https://münchen.de/rathaus', ['xn--mnchen-3ya.de']), true);
});

test('AUD-013: BlockingCoordinator blocks bypasses via chromewebstore/blocked.html substrings & top-level data: URLs while sparing exempt schemes', async () => {
  const dnr = new MockDNRAdapter();
  const tabs = new MockTabsAdapter([
    { id: 1, url: 'https://www.youtube.com/?ref=chromewebstore.google.com' },
    { id: 2, url: 'https://chromewebstore.google.com/detail/focus' },
    { id: 3, url: 'https://reddit.com/blocked.html' },
    { id: 4, url: 'file:///Users/me/lecture.pdf' },
    { id: 5, url: 'devtools://devtools/bundled/inspector.html' },
    { id: 6, url: 'chrome-search://local-ntp/local-ntp.html' },
    { id: 7, url: 'CHROME://settings' },
    { id: 8, url: 'data:text/html,<h1>notes</h1>' },
    { id: 9, url: 'blob:https://youtube.com/1234-5678' },
  ]);
  const coordinator = new BlockingCoordinator(dnr, tabs);
  const profile: FocusProfile = {
    id: 'p-audit',
    name: 'Strict Study',
    allowedDomains: ['wikipedia.org'],
    createdAt: 1,
    updatedAt: 1,
  };
  const runningSession: SessionSnapshot = {
    id: 's1',
    mode: 'COUNTDOWN',
    profileId: profile.id,
    status: 'RUNNING',
    targetMinutes: 25,
    lockedMultiplier: 1,
    startedAt: 1000,
    currentPauseStartedAt: null,
    pauseCount: 0,
    totalPauseMs: 0,
    pauseHistory: [],
    lastHeartbeatAt: 1000,
    completedAt: null,
    rewardProcessed: false,
  };

  // Substring spoof & top-level data: in open-tab sweep MUST be redirected; Chrome Web Store & exempt schemes stay untouched
  const openRedirected = await coordinator.redirectAlreadyOpenBlockedTabs(profile);
  assert.equal(openRedirected, 3, 'Youtube spoof, reddit spoof, and top-level data: tab should redirect');
  assert.equal(tabs.tabs.find((t) => t.id === 1)?.url, BLOCKED_PAGE_PATH);
  assert.equal(tabs.tabs.find((t) => t.id === 2)?.url, 'https://chromewebstore.google.com/detail/focus');
  assert.equal(tabs.tabs.find((t) => t.id === 3)?.url, BLOCKED_PAGE_PATH);
  assert.equal(tabs.tabs.find((t) => t.id === 8)?.url, BLOCKED_PAGE_PATH);
  assert.equal(tabs.tabs.find((t) => t.id === 9)?.url, 'blob:https://youtube.com/1234-5678');

  // Dynamic handleTabUpdate: path/query bypass attempts & top-level data: MUST be redirected
  assert.equal(
    await coordinator.handleTabUpdate(
      10,
      { status: 'loading', url: 'https://www.youtube.com/watch?next=chromewebstore.google.com' },
      { id: 10, url: 'https://www.youtube.com/watch?next=chromewebstore.google.com' },
      profile,
      runningSession
    ),
    true
  );
  assert.equal(
    await coordinator.handleTabUpdate(
      11,
      { status: 'loading', url: 'https://reddit.com/r/blocked.html' },
      { id: 11, url: 'https://reddit.com/r/blocked.html' },
      profile,
      runningSession
    ),
    true
  );
  assert.equal(
    await coordinator.handleTabUpdate(
      12,
      { status: 'loading', url: 'data:text/html,ok' },
      { id: 12, url: 'data:text/html,ok' },
      profile,
      runningSession
    ),
    true
  );

  // Legitimate Chrome Web Store & exempt internal/local schemes MUST NOT be redirected
  for (const [idx, safeUrl] of [
    'https://chromewebstore.google.com/',
    'file:///Users/me/lecture.pdf',
    'devtools://devtools/bundled/inspector.html',
    'chrome-search://local-ntp/',
    'CHROME://settings',
    'view-source:https://wikipedia.org',
    'blob:https://wikipedia.org/uuid',
    BLOCKED_PAGE_PATH,
  ].entries()) {
    const redirected = await coordinator.handleTabUpdate(
      20 + idx,
      { status: 'loading', url: safeUrl },
      { id: 20 + idx, url: safeUrl },
      profile,
      runningSession
    );
    assert.equal(redirected, false, `Must NOT redirect safe/internal URL: ${safeUrl}`);
  }
});

test('AUD-014: Reconciling an expired Pomodoro FOCUS session on SW wake does not re-enable DNR or hijack open tabs before entering Break', async () => {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const alarms = new MockAlarmsAdapter();
  const notifications = new MockNotificationsAdapter();
  const badge = new MockBadgeAdapter();
  const dnr = new MockDNRAdapter();
  const tabs = new MockTabsAdapter([
    { id: 50, url: 'https://youtube.com/watch?v=break' },
  ]);
  const blocking = new BlockingCoordinator(dnr, tabs);
  const sc = new SessionCoordinator(storage, profileManager, alarms, notifications, badge, blocking);

  const profile = await profileManager.createProfile('Pomo', ['wikipedia.org']);
  const t0 = 1_770_000_000_000;
  await withMockedNow(t0, () =>
    sc.startSession('POMODORO_STOPWATCH', 1, profile.id, {
      focusDurationMinutes: 1,
      focusIntervalDurationMinutes: 1,
      shortBreakDurationMinutes: 5,
      longBreakDurationMinutes: 15,
      focusIntervalsPerCycle: 2,
      targetFocusSessions: 2,
      numberOfCycles: 1,
    })
  );

  // Simulate SW sleep: clear tabs history, clear DNR check later, wake after 1m focus ended
  tabs.updateHistory.length = 0;
  await withMockedNow(t0 + 65_000, () =>
    sc.handleLifecycleEvent({ reason: 'SERVICE_WORKER_WAKE', isBrowserStartup: false })
  );

  const after = await storage.getCurrentSession();
  assert.equal(after?.pomodoroState?.currentPhase, 'SHORT_BREAK');
  assert.equal((await dnr.getDynamicRules()).length, 0);
  assert.equal(
    tabs.updateHistory.length,
    0,
    'Expired FOCUS interval waking into SHORT_BREAK must never hijack open non-allowlisted tabs'
  );
});
