import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOCKED_PAGE_PATH,
  BlockingCoordinator,
  FOCUS_BLOCK_RULE_BASE_ID,
  MAX_RESTORE_TABS_PER_PASS,
  RESTORE_STAGGER_MS,
} from '../../src/background/blockingCoordinator.ts';
import {
  SessionCoordinator,
  buildPomodoroStageAlarmName,
} from '../../src/background/sessionCoordinator.ts';
import {
  BLOCKED_REDIRECT_REGEX_FILTER,
  buildBlockedPageUrl,
} from '../../src/core/blocking/blockedReturn.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import { FocusProfile } from '../../src/types/profiles.ts';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
  MockTabsAdapter,
} from '../mocks/chromeMock.ts';
import { DNRRule, IDNRAdapter } from '../../src/chrome/dnrAdapter.ts';
import { ChromeTab, ITabsAdapter } from '../../src/chrome/tabsAdapter.ts';

const EXT_ID = 'abcdefghijklmnopabcdefghijklmnop';

const STUDY_PROFILE: FocusProfile = {
  id: 'p-study',
  name: 'Study',
  allowedDomains: ['wikipedia.org', '*.github.com'],
  createdAt: 1000,
  updatedAt: 1000,
};

const POMODORO_CONFIG = {
  focusDurationMinutes: 1,
  focusIntervalDurationMinutes: 1,
  shortBreakDurationMinutes: 1,
  longBreakDurationMinutes: 1,
  focusIntervalsPerCycle: 2,
  targetFocusSessions: 2,
  numberOfCycles: 2,
};

test('P10.1 DNR: with extensionId uses regexSubstitution ending in ?u=\\0 and preserves condition metadata', async () => {
  const dnr = new MockDNRAdapter();
  const coordinator = new BlockingCoordinator(dnr, undefined, { extensionId: EXT_ID });

  await coordinator.applyAllowlistRules(STUDY_PROFILE);

  const rules = await dnr.getDynamicRules();
  assert.strictEqual(rules.length, 1);
  assert.strictEqual(rules[0].id, FOCUS_BLOCK_RULE_BASE_ID);
  assert.strictEqual(rules[0].priority, 1);
  assert.strictEqual(rules[0].action.type, 'redirect');
  assert.strictEqual(
    rules[0].action.redirect?.regexSubstitution,
    `chrome-extension://${EXT_ID}/blocked.html?u=\\0`
  );
  assert.strictEqual(rules[0].action.redirect?.extensionPath, undefined);
  assert.strictEqual(rules[0].condition.regexFilter, BLOCKED_REDIRECT_REGEX_FILTER);
  assert.strictEqual(rules[0].condition.urlFilter, undefined);
  assert.deepStrictEqual(rules[0].condition.resourceTypes, ['main_frame']);
  assert.deepStrictEqual(rules[0].condition.excludedRequestDomains, ['wikipedia.org', 'github.com']);
  assert.strictEqual(coordinator.getDiagnostics().redirectMode, 'regex_substitution');
});

test('P10.1 DNR: without extensionId or useRegexSubstitution=false uses legacy extensionPath rule', async () => {
  const dnr1 = new MockDNRAdapter();
  const legacyNoId = new BlockingCoordinator(dnr1);
  await legacyNoId.applyAllowlistRules(STUDY_PROFILE);
  const rules1 = await dnr1.getDynamicRules();
  assert.strictEqual(rules1[0].action.redirect?.extensionPath, BLOCKED_PAGE_PATH);
  assert.strictEqual(rules1[0].action.redirect?.regexSubstitution, undefined);
  assert.strictEqual(rules1[0].condition.urlFilter, '|http*');
  assert.strictEqual(legacyNoId.getDiagnostics().redirectMode, 'extension_path');

  const dnr2 = new MockDNRAdapter();
  const legacyFlagOff = new BlockingCoordinator(dnr2, undefined, {
    extensionId: EXT_ID,
    useRegexSubstitution: false,
  });
  await legacyFlagOff.applyAllowlistRules(STUDY_PROFILE);
  const rules2 = await dnr2.getDynamicRules();
  assert.strictEqual(rules2[0].action.redirect?.extensionPath, BLOCKED_PAGE_PATH);
  assert.strictEqual(legacyFlagOff.getDiagnostics().redirectMode, 'extension_path');
});

test('P10.1 DNR: falls back immediately to extensionPath when updateDynamicRules rejects regexSubstitution', async () => {
  let savedRules: DNRRule[] = [];
  let calls = 0;
  const flakyDnr: IDNRAdapter = {
    async getDynamicRules() {
      return [...savedRules];
    },
    async updateDynamicRules(options) {
      calls++;
      if (calls === 1) {
        throw new Error('regexSubstitution not supported');
      }
      savedRules = options.addRules ? [...options.addRules] : [];
    },
  };

  const coordinator = new BlockingCoordinator(flakyDnr, undefined, { extensionId: EXT_ID });
  await coordinator.applyAllowlistRules(STUDY_PROFILE);

  assert.strictEqual(calls, 2);
  assert.strictEqual(savedRules.length, 1);
  assert.strictEqual(savedRules[0].action.redirect?.extensionPath, BLOCKED_PAGE_PATH);
  assert.strictEqual(savedRules[0].condition.urlFilter, '|http*');
  assert.strictEqual(coordinator.getDiagnostics().redirectMode, 'extension_path');
});

test('P10.1 redirectAlreadyOpenBlockedTabs: carries ?u=<url> and leaves allowlisted/exempt tabs untouched', async () => {
  const dnr = new MockDNRAdapter();
  const tabs = new MockTabsAdapter([
    { id: 1, url: 'https://en.wikipedia.org/wiki/Focus' },
    { id: 2, url: 'https://example.com/article?a=1&b=2#top' },
    { id: 3, url: 'chrome://settings' },
    { id: 4, url: 'https://chromewebstore.google.com/detail/xyz' },
    { id: 5, url: 'about:blank' },
    { id: 6, url: 'data:text/html,hi' },
  ]);
  const coordinator = new BlockingCoordinator(dnr, tabs, { extensionId: EXT_ID });

  const count = await coordinator.redirectAlreadyOpenBlockedTabs(STUDY_PROFILE);
  assert.strictEqual(count, 1);
  assert.strictEqual(tabs.updateHistory.length, 1);
  assert.strictEqual(tabs.updateHistory[0].tabId, 2);
  assert.strictEqual(
    tabs.updateHistory[0].newUrl,
    buildBlockedPageUrl(EXT_ID, 'https://example.com/article?a=1&b=2#top')
  );
});

test('P10.1 restoreBlockedTabs: restores valid ?u=, skips invalid/missing, ignores normal tabs, idempotent', async () => {
  const dnr = new MockDNRAdapter();
  const validTarget = 'https://example.com/docs?u=1&b=2#frag';
  const tabs = new MockTabsAdapter([
    { id: 1, url: buildBlockedPageUrl(EXT_ID, validTarget) },
    { id: 2, url: `chrome-extension://${EXT_ID}/blocked.html` },
    { id: 3, url: `chrome-extension://${EXT_ID}/blocked.html?u=javascript:alert(1)` },
    { id: 4, url: `chrome-extension://${EXT_ID}/blocked.html?u=chrome://settings` },
    { id: 5, url: 'https://en.wikipedia.org/wiki/Main_Page' },
    { id: 6, url: 'chrome-extension://otherextensionidotherextensionid/blocked.html?u=https://example.org' },
  ]);
  const sleeps: number[] = [];
  let now = 50000;
  const coordinator = new BlockingCoordinator(dnr, tabs, {
    extensionId: EXT_ID,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    nowFn: () => now,
  });

  const first = await coordinator.restoreBlockedTabs();
  assert.deepStrictEqual(first, { restored: 1, skipped: 3, failed: 0 });
  assert.strictEqual(tabs.updateHistory.length, 1);
  assert.strictEqual(tabs.updateHistory[0].tabId, 1);
  assert.strictEqual(tabs.updateHistory[0].newUrl, new URL(validTarget).href);
  assert.deepStrictEqual(sleeps, []);
  assert.deepStrictEqual(coordinator.getDiagnostics().lastRestore, {
    restored: 1,
    skipped: 3,
    failed: 0,
  });
  assert.strictEqual(coordinator.getDiagnostics().lastRestoreAt, 50000);

  // Second call when no blocked tabs remain is a no-op and preserves last non-zero stats
  tabs.tabs = [{ id: 1, url: new URL(validTarget).href }];
  tabs.updateHistory = [];
  now = 60000;
  const second = await coordinator.restoreBlockedTabs();
  assert.deepStrictEqual(second, { restored: 0, skipped: 0, failed: 0 });
  assert.strictEqual(tabs.updateHistory.length, 0);
  assert.deepStrictEqual(coordinator.getDiagnostics().lastRestore, {
    restored: 1,
    skipped: 3,
    failed: 0,
  });
  assert.strictEqual(coordinator.getDiagnostics().lastRestoreAt, 50000);
});

test('P10.1 restoreBlockedTabs: staggers by RESTORE_STAGGER_MS, caps at MAX_RESTORE_TABS_PER_PASS, survives failures', async () => {
  const initialTabs: ChromeTab[] = Array.from({ length: MAX_RESTORE_TABS_PER_PASS + 10 }, (_, idx) => ({
    id: idx + 1,
    url: buildBlockedPageUrl(EXT_ID, `https://example.com/page-${idx + 1}`),
  }));
  const updated: Array<{ tabId: number; url: string }> = [];
  const tabsAdapter: ITabsAdapter = {
    async query() {
      return initialTabs;
    },
    async update(tabId, props) {
      if (tabId === 3) {
        throw new Error('tab closed');
      }
      if (props.url) {
        updated.push({ tabId, url: props.url });
      }
      return { id: tabId, url: props.url };
    },
  };
  const sleeps: number[] = [];
  const coordinator = new BlockingCoordinator(new MockDNRAdapter(), tabsAdapter, {
    extensionId: EXT_ID,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
  });

  const res = await coordinator.restoreBlockedTabs();
  assert.deepStrictEqual(res, {
    restored: MAX_RESTORE_TABS_PER_PASS - 1,
    skipped: 0,
    failed: 1,
  });
  assert.strictEqual(updated.length, MAX_RESTORE_TABS_PER_PASS - 1);
  assert.strictEqual(sleeps.length, MAX_RESTORE_TABS_PER_PASS - 1);
  assert.ok(sleeps.every((ms) => ms === RESTORE_STAGGER_MS));
});

test('P10.1 restoreBlockedTabs: stops immediately mid-pass when a newer blocking intent supersedes it', async () => {
  const tabs = new MockTabsAdapter([
    { id: 1, url: buildBlockedPageUrl(EXT_ID, 'https://example.com/1') },
    { id: 2, url: buildBlockedPageUrl(EXT_ID, 'https://example.com/2') },
    { id: 3, url: buildBlockedPageUrl(EXT_ID, 'https://example.com/3') },
  ]);
  let coordinator!: BlockingCoordinator;
  let triggeredNewBlock = false;
  coordinator = new BlockingCoordinator(new MockDNRAdapter(), tabs, {
    extensionId: EXT_ID,
    sleep: async () => {
      if (!triggeredNewBlock) {
        triggeredNewBlock = true;
        void coordinator.syncBlocking(true, STUDY_PROFILE);
      }
    },
  });

  await coordinator.syncBlocking(false, null);
  assert.strictEqual(triggeredNewBlock, true);
  // Only tab 1 was restored before syncBlocking(true) flipped desiredBlocking mid-sleep
  assert.strictEqual(tabs.updateHistory.filter((u) => u.newUrl === 'https://example.com/2').length, 0);
  assert.strictEqual(tabs.updateHistory.filter((u) => u.newUrl === 'https://example.com/3').length, 0);
});

test('P10.1 ordering: syncBlocking(false, null) strictly clears DNR rules BEFORE restoring tabs', async () => {
  const callOrder: string[] = [];
  let savedRules: DNRRule[] = [
    {
      id: FOCUS_BLOCK_RULE_BASE_ID,
      priority: 1,
      action: { type: 'redirect', redirect: { extensionPath: BLOCKED_PAGE_PATH } },
      condition: { urlFilter: '|http*', resourceTypes: ['main_frame'] },
    },
  ];
  const dnr: IDNRAdapter = {
    async getDynamicRules() {
      return [...savedRules];
    },
    async updateDynamicRules(options) {
      if (options.removeRuleIds?.length && !options.addRules?.length) {
        callOrder.push('clearRules');
        savedRules = [];
      }
    },
  };
  const tabs: ITabsAdapter = {
    async query() {
      callOrder.push('queryTabs');
      return [{ id: 1, url: buildBlockedPageUrl(EXT_ID, 'https://example.com/a') }];
    },
    async update(tabId, props) {
      callOrder.push(`updateTab:${tabId}`);
      return { id: tabId, url: props.url };
    },
  };

  const coordinator = new BlockingCoordinator(dnr, tabs, { extensionId: EXT_ID });
  await coordinator.syncBlocking(false, null);

  assert.deepStrictEqual(callOrder, ['clearRules', 'queryTabs', 'updateTab:1']);
});

test('P10.1 SessionCoordinator integration: pause, break, focus re-block, complete, abandon, startup no-session restore tabs', async () => {
  const createHarness = (initialTabs: ChromeTab[]) => {
    const adapter = new MemoryStorageAdapter();
    const storage = new StorageManager(adapter);
    const profileManager = new ProfileManager(storage);
    const alarms = new MockAlarmsAdapter();
    const notifications = new MockNotificationsAdapter();
    const badge = new MockBadgeAdapter();
    const dnr = new MockDNRAdapter();
    const tabs = new MockTabsAdapter(initialTabs);
    const blockingCoordinator = new BlockingCoordinator(dnr, tabs, {
      extensionId: EXT_ID,
      sleep: async () => {},
    });
    const coordinator = new SessionCoordinator(
      storage,
      profileManager,
      alarms,
      notifications,
      badge,
      blockingCoordinator
    );
    return { storage, profileManager, dnr, tabs, blockingCoordinator, coordinator };
  };

  // 1. FOCUS -> PAUSE -> RESUME -> ABANDON
  const h1 = createHarness([{ id: 10, url: 'https://example.com/work?a=1' }]);
  const profile = await h1.profileManager.createProfile('Work', ['wikipedia.org']);
  await h1.coordinator.startSession('COUNTDOWN', 10, profile.id);
  const blockedUrl = buildBlockedPageUrl(EXT_ID, 'https://example.com/work?a=1');
  assert.strictEqual(h1.tabs.tabs[0].url, blockedUrl);

  await h1.coordinator.pauseSession();
  assert.strictEqual((await h1.dnr.getDynamicRules()).length, 0);
  assert.strictEqual(h1.tabs.tabs[0].url, 'https://example.com/work?a=1');

  await h1.coordinator.resumeSession();
  assert.strictEqual((await h1.dnr.getDynamicRules()).length, 1);
  assert.strictEqual(h1.tabs.tabs[0].url, blockedUrl);

  await h1.coordinator.giveUpCountdown();
  assert.strictEqual((await h1.dnr.getDynamicRules()).length, 0);
  assert.strictEqual(h1.tabs.tabs[0].url, 'https://example.com/work?a=1');

  // 1b. FOCUS -> COMPLETED restores tabs
  const h1b = createHarness([{ id: 11, url: 'https://example.com/done?ok=1' }]);
  const p1b = await h1b.profileManager.createProfile('Complete', ['wikipedia.org']);
  await h1b.coordinator.startSession('COUNTDOWN', 1, p1b.id);
  assert.strictEqual(
    h1b.tabs.tabs[0].url,
    buildBlockedPageUrl(EXT_ID, 'https://example.com/done?ok=1')
  );
  await h1b.coordinator.completeCountdown();
  assert.strictEqual((await h1b.dnr.getDynamicRules()).length, 0);
  assert.strictEqual(h1b.tabs.tabs[0].url, 'https://example.com/done?ok=1');

  // 2. Pomodoro FOCUS -> SHORT_BREAK -> FOCUS
  const h2 = createHarness([{ id: 20, url: 'https://example.org/read#h1' }]);
  const p2 = await h2.profileManager.createProfile('Pomo', ['wikipedia.org']);
  const started = await h2.coordinator.startSession('POMODORO_STOPWATCH', 1, p2.id, POMODORO_CONFIG);
  assert.strictEqual(h2.tabs.tabs[0].url, buildBlockedPageUrl(EXT_ID, 'https://example.org/read#h1'));

  const ps = started.pomodoroState!;
  const shortBreak = await h2.coordinator.advancePomodoroStage(
    buildPomodoroStageAlarmName(started.id, ps.currentInterval, 'FOCUS', ps.phaseStartedAt)
  );
  assert.strictEqual(shortBreak?.pomodoroState?.currentPhase, 'SHORT_BREAK');
  assert.strictEqual((await h2.dnr.getDynamicRules()).length, 0);
  assert.strictEqual(h2.tabs.tabs[0].url, 'https://example.org/read#h1');

  const bps = shortBreak!.pomodoroState!;
  await h2.coordinator.advancePomodoroStage(
    buildPomodoroStageAlarmName(shortBreak!.id, bps.currentInterval, bps.currentPhase, bps.phaseStartedAt)
  );
  assert.strictEqual((await h2.dnr.getDynamicRules()).length, 1);
  assert.strictEqual(h2.tabs.tabs[0].url, buildBlockedPageUrl(EXT_ID, 'https://example.org/read#h1'));

  // 3. Startup recovery with NO active session restores lingering blocked tabs
  const h3 = createHarness([
    { id: 30, url: buildBlockedPageUrl(EXT_ID, 'https://example.net/lingering?x=2') },
  ]);
  await h3.coordinator.handleLifecycleEvent({ reason: 'BROWSER_STARTUP', isBrowserStartup: true });
  assert.strictEqual((await h3.dnr.getDynamicRules()).length, 0);
  assert.strictEqual(h3.tabs.tabs[0].url, 'https://example.net/lingering?x=2');
});
