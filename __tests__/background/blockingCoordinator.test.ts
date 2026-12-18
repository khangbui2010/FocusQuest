import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BlockingCoordinator, FOCUS_BLOCK_RULE_BASE_ID, BLOCKED_PAGE_PATH } from '../../src/background/blockingCoordinator.ts';
import { MockDNRAdapter } from '../mocks/chromeMock.ts';
import { FocusProfile } from '../../src/types/profiles.ts';
import { SessionSnapshot } from '../../src/types/session.ts';

test('BlockingCoordinator: empty allowlist creates rule blocking all external web pages', async () => {
  const dnr = new MockDNRAdapter();
  const coordinator = new BlockingCoordinator(dnr);

  const emptyProfile: FocusProfile = {
    id: 'p1',
    name: 'Empty Profile',
    allowedDomains: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  await coordinator.applyAllowlistRules(emptyProfile);

  const rules = await dnr.getDynamicRules();
  assert.strictEqual(rules.length, 1);
  assert.strictEqual(rules[0].id, FOCUS_BLOCK_RULE_BASE_ID);
  assert.strictEqual(rules[0].action.redirect?.extensionPath, BLOCKED_PAGE_PATH);
  assert.strictEqual(rules[0].condition.excludedRequestDomains, undefined, 'No domains excluded when allowlist is empty');
});

test('BlockingCoordinator: allowlist with domains populates excludedRequestDomains properly', async () => {
  const dnr = new MockDNRAdapter();
  const coordinator = new BlockingCoordinator(dnr);

  const studyProfile: FocusProfile = {
    id: 'p2',
    name: 'Study',
    allowedDomains: ['wikipedia.org', '*.github.com', 'coursera.org'],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  await coordinator.applyAllowlistRules(studyProfile);

  const rules = await dnr.getDynamicRules();
  assert.strictEqual(rules.length, 1);
  const excluded = rules[0].condition.excludedRequestDomains;
  assert.ok(Array.isArray(excluded));
  assert.deepStrictEqual(excluded, ['wikipedia.org', 'github.com', 'coursera.org']);
});

test('BlockingCoordinator: clearBlockingRules removes all active DNR rules', async () => {
  const dnr = new MockDNRAdapter();
  const coordinator = new BlockingCoordinator(dnr);

  const profile: FocusProfile = {
    id: 'p3',
    name: 'Test',
    allowedDomains: ['wikipedia.org'],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  await coordinator.applyAllowlistRules(profile);
  assert.strictEqual((await dnr.getDynamicRules()).length, 1);

  await coordinator.clearBlockingRules();
  assert.strictEqual((await dnr.getDynamicRules()).length, 0);
});

test('BlockingCoordinator: reconcile activates rules for RUNNING and clears for PAUSED/idle/completed', async () => {
  const dnr = new MockDNRAdapter();
  const coordinator = new BlockingCoordinator(dnr);

  const profile: FocusProfile = {
    id: 'p4',
    name: 'Test',
    allowedDomains: ['stackoverflow.com'],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  // When RUNNING -> rules applied
  await coordinator.reconcile('RUNNING', profile);
  assert.strictEqual((await dnr.getDynamicRules()).length, 1);

  // When PAUSED -> rules cleared (pause allows full website access)
  await coordinator.reconcile('PAUSED', profile);
  assert.strictEqual((await dnr.getDynamicRules()).length, 0);

  // When COMPLETED -> rules cleared
  await coordinator.reconcile('COMPLETED', profile);
  assert.strictEqual((await dnr.getDynamicRules()).length, 0);

  // When null / IDLE -> rules cleared
  await coordinator.reconcile(null, profile);
  assert.strictEqual((await dnr.getDynamicRules()).length, 0);
});

import { MockTabsAdapter } from '../mocks/chromeMock.ts';

test('BlockingCoordinator: redirectAlreadyOpenBlockedTabs redirects non-allowlisted tabs and leaves allowlisted tabs alone', async () => {
  const dnr = new MockDNRAdapter();
  const tabs = new MockTabsAdapter([
    { id: 1, url: 'https://en.wikipedia.org/wiki/Science' }, // Allowlisted
    { id: 2, url: 'https://www.youtube.com/watch?v=123' },   // Blocked
    { id: 3, url: 'https://reddit.com/r/programming' },      // Blocked
    { id: 4, url: 'chrome://extensions' },                   // Internal Chrome page -> MUST NOT TOUCH
    { id: 5, url: 'about:blank' },                           // Internal page -> MUST NOT TOUCH
  ]);
  const coordinator = new BlockingCoordinator(dnr, tabs);

  const profile: FocusProfile = {
    id: 'p-study',
    name: 'Study',
    allowedDomains: ['wikipedia.org'],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const redirectedCount = await coordinator.redirectAlreadyOpenBlockedTabs(profile);

  // Exactly 2 tabs (youtube, reddit) should be redirected
  assert.strictEqual(redirectedCount, 2);
  assert.strictEqual(tabs.updateHistory.length, 2);
  assert.deepStrictEqual(tabs.updateHistory.map((u) => u.tabId), [2, 3]);

  // Tab 1 remains on wikipedia
  assert.strictEqual(tabs.tabs.find((t) => t.id === 1)?.url, 'https://en.wikipedia.org/wiki/Science');
  // Tab 2 and Tab 3 redirected to blocked.html
  assert.strictEqual(tabs.tabs.find((t) => t.id === 2)?.url, BLOCKED_PAGE_PATH);
  assert.strictEqual(tabs.tabs.find((t) => t.id === 3)?.url, BLOCKED_PAGE_PATH);
  // Tab 4 and 5 remain unchanged
  assert.strictEqual(tabs.tabs.find((t) => t.id === 4)?.url, 'chrome://extensions');
  assert.strictEqual(tabs.tabs.find((t) => t.id === 5)?.url, 'about:blank');
});

test('BlockingCoordinator: redirectAlreadyOpenBlockedTabs handles empty allowlist by redirecting all external tabs', async () => {
  const dnr = new MockDNRAdapter();
  const tabs = new MockTabsAdapter([
    { id: 10, url: 'https://github.com' },
    { id: 11, url: 'https://news.ycombinator.com' },
    { id: 12, url: 'chrome://settings' },
  ]);
  const coordinator = new BlockingCoordinator(dnr, tabs);

  const emptyProfile: FocusProfile = {
    id: 'p-strict',
    name: 'Strict Block',
    allowedDomains: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const count = await coordinator.redirectAlreadyOpenBlockedTabs(emptyProfile);
  assert.strictEqual(count, 2);
  assert.strictEqual(tabs.tabs.find((t) => t.id === 10)?.url, BLOCKED_PAGE_PATH);
  assert.strictEqual(tabs.tabs.find((t) => t.id === 11)?.url, BLOCKED_PAGE_PATH);
  assert.strictEqual(tabs.tabs.find((t) => t.id === 12)?.url, 'chrome://settings');
});

test('BlockingCoordinator: DNR rule condition specifies strictly main_frame, preserving embedded content (iframes, audio, media, CDN)', async () => {
  const dnr = new MockDNRAdapter();
  const coordinator = new BlockingCoordinator(dnr);
  const profile: FocusProfile = {
    id: 'p-main-frame-only',
    name: 'Main Frame Only',
    allowedDomains: ['perplexity.ai'],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  await coordinator.applyAllowlistRules(profile);
  const rules = await dnr.getDynamicRules();
  assert.strictEqual(rules.length, 1);
  // Strictly main_frame only: does NOT block sub_frame, media, audio, images, or CDNs
  assert.deepStrictEqual(rules[0].condition.resourceTypes, ['main_frame']);
  assert.strictEqual(rules[0].condition.resourceTypes.includes('sub_frame' as any), false, 'sub_frame must NOT be blocked by DNR');
});

test('BlockingCoordinator: handleTabUpdate redirects non-allowlisted tab and preserves allowlisted and internal tabs', async () => {
  const dnr = new MockDNRAdapter();
  const tabs = new MockTabsAdapter([
    { id: 20, url: 'https://www.perplexity.ai' },
    { id: 21, url: 'https://www.facebook.com' },
    { id: 22, url: 'chrome://extensions' },
  ]);
  const coordinator = new BlockingCoordinator(dnr, tabs);

  const profile: FocusProfile = {
    id: 'p-research',
    name: 'Research Profile',
    allowedDomains: ['perplexity.ai'],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  // Case 1: Tab navigates to Facebook (from Perplexity search link) -> MUST REDIRECT
  const redirected1 = await coordinator.handleTabUpdate(
    21,
    { status: 'loading', url: 'https://www.facebook.com/watch' },
    tabs.tabs.find((t) => t.id === 21)!,
    profile
  );
  assert.strictEqual(redirected1, true);
  assert.strictEqual(tabs.tabs.find((t) => t.id === 21)?.url, BLOCKED_PAGE_PATH);

  // Case 2: Tab navigates to another page on Perplexity (allowlisted) -> MUST NOT REDIRECT
  const redirected2 = await coordinator.handleTabUpdate(
    20,
    { status: 'loading', url: 'https://www.perplexity.ai/search?q=quantum' },
    tabs.tabs.find((t) => t.id === 20)!,
    profile
  );
  assert.strictEqual(redirected2, false);
  assert.strictEqual(tabs.tabs.find((t) => t.id === 20)?.url, 'https://www.perplexity.ai');

  // Case 3: Tab navigates to internal page chrome:// -> MUST NOT REDIRECT
  const redirected3 = await coordinator.handleTabUpdate(
    22,
    { status: 'loading', url: 'chrome://extensions' },
    tabs.tabs.find((t) => t.id === 22)!,
    profile
  );
  assert.strictEqual(redirected3, false);
  assert.strictEqual(tabs.tabs.find((t) => t.id === 22)?.url, 'chrome://extensions');

  // Case 4: Tab navigates to YouTube (not in allowlist) -> MUST REDIRECT
  tabs.tabs.push({ id: 23, url: 'about:blank' });
  const redirected4 = await coordinator.handleTabUpdate(
    23,
    { status: 'loading', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
    tabs.tabs.find((t) => t.id === 23)!,
    profile
  );
  assert.strictEqual(redirected4, true);
  assert.strictEqual(tabs.tabs.find((t) => t.id === 23)?.url, BLOCKED_PAGE_PATH);

  // Case 5: Tab is already on blocked page -> MUST NOT REDIRECT AGAIN (no redirect loop)
  const redirected5 = await coordinator.handleTabUpdate(
    23,
    { status: 'complete', url: BLOCKED_PAGE_PATH },
    tabs.tabs.find((t) => t.id === 23)!,
    profile
  );
  assert.strictEqual(redirected5, false);
});

test('BlockingCoordinator: Embedded content preservation guarantees', async () => {
  const dnr = new MockDNRAdapter();
  const coordinator = new BlockingCoordinator(dnr);

  const profile: FocusProfile = {
    id: 'p-study-media',
    name: 'Study with Media',
    allowedDomains: ['studyhub.io', 'perplexity.ai'],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  await coordinator.applyAllowlistRules(profile);
  const rules = await dnr.getDynamicRules();
  assert.strictEqual(rules.length, 1);
  const rule = rules[0];

  // 1. Condition only intercepts main_frame standalone page loads
  assert.deepStrictEqual(rule.condition.resourceTypes, ['main_frame']);

  // 2. Embedded iframe (sub_frame) like a YouTube embed on studyhub.io is NOT targeted
  assert.strictEqual(rule.condition.resourceTypes.includes('sub_frame' as any), false);

  // 3. External media/audio (e.g. lofi music audio stream or CDN images) is NOT targeted
  assert.strictEqual(rule.condition.resourceTypes.includes('media' as any), false);
  assert.strictEqual(rule.condition.resourceTypes.includes('image' as any), false);
  assert.strictEqual(rule.condition.resourceTypes.includes('stylesheet' as any), false);
  assert.strictEqual(rule.condition.resourceTypes.includes('script' as any), false);
});

test('BlockingCoordinator: exempts all 9 protected schemes case-insensitively & leaves non-HTTP schemes (including data:) untouched while blocking non-allowlisted http/https', async () => {
  const dnr = new MockDNRAdapter();
  const exemptUrls = [
    'FILE:///Users/student/notes.pdf',
    'ViEw-SoUrCe:https://www.youtube.com',
    'DevTools://devtools/bundled/inspector.html',
    'CHROME-SEARCH://local-ntp/local-ntp.html',
    'ChRoMe://extensions',
    'Chrome-Extension://abcdefghijklmnop/popup.html',
    'AbOuT:blank',
    'EDGE://settings/privacy',
    'BlOb:https://www.youtube.com/42f8c7a0-1234',
  ];

  const nonHttpUrls = [
    'data:text/html,<h1>distraction</h1>',
    '  DATA:text/html;charset=utf-8,<script>1</script>',
    'data://wikipedia.org/fake-host-spoof',
  ];

  const initialTabs = [
    ...exemptUrls.map((url, idx) => ({ id: idx + 1, url })),
    ...nonHttpUrls.map((url, idx) => ({ id: 50 + idx, url })),
    { id: 60, url: 'https://en.wikipedia.org/wiki/Focus' },
    { id: 61, url: 'https://www.youtube.com/watch?v=999' },
  ];

  const capturedQueries: { url?: string | string[] }[] = [];
  class SpyTabsAdapter extends MockTabsAdapter {
    override async query(queryInfo: { url?: string | string[] }) {
      capturedQueries.push(queryInfo);
      return super.query(queryInfo);
    }
  }

  const tabs = new SpyTabsAdapter(initialTabs);
  const coordinator = new BlockingCoordinator(dnr, tabs);
  const profile: FocusProfile = {
    id: 'p-schemes',
    name: 'Scheme Test',
    allowedDomains: ['wikipedia.org'],
    createdAt: 1,
    updatedAt: 1,
  };

  // 1. Open-tab sweep: only non-allowlisted http/https tabs are redirected (youtube), exempt & non-HTTP schemes stay untouched
  const redirectedCount = await coordinator.redirectAlreadyOpenBlockedTabs(profile);
  assert.strictEqual(capturedQueries.length, 1);
  assert.strictEqual(capturedQueries[0].url, undefined);
  assert.strictEqual(redirectedCount, 1);

  for (let i = 0; i < exemptUrls.length; i++) {
    assert.strictEqual(
      tabs.tabs.find((t) => t.id === i + 1)?.url,
      exemptUrls[i],
      `Exempt scheme tab must remain untouched: ${exemptUrls[i]}`
    );
  }
  for (let i = 0; i < nonHttpUrls.length; i++) {
    assert.strictEqual(
      tabs.tabs.find((t) => t.id === 50 + i)?.url,
      nonHttpUrls[i],
      `Non-HTTP tab outside host_permissions must remain untouched: ${nonHttpUrls[i]}`
    );
  }
  assert.strictEqual(tabs.tabs.find((t) => t.id === 60)?.url, 'https://en.wikipedia.org/wiki/Focus');
  assert.strictEqual(tabs.tabs.find((t) => t.id === 61)?.url, BLOCKED_PAGE_PATH);

  // 2. Dynamic handleTabUpdate during RUNNING FOCUS session
  const focusSession: SessionSnapshot = {
    id: 's-focus',
    mode: 'POMODORO_COUNTDOWN',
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
    pomodoroState: {
      currentPhase: 'FOCUS',
      currentInterval: 1,
      currentCycle: 1,
      completedFocusCount: 0,
      phaseStartedAt: 1000,
      phaseTargetDurationMinutes: 25,
      phaseTotalPauseMs: 0,
      totalCompletedFocusMinutes: 0,
      accumulatedCoins: 0,
      accumulatedXp: 0,
    },
  };

  for (const [idx, exemptUrl] of exemptUrls.entries()) {
    const res = await coordinator.handleTabUpdate(
      100 + idx,
      { status: 'loading', url: exemptUrl },
      { id: 100 + idx, url: exemptUrl },
      profile,
      focusSession
    );
    assert.strictEqual(res, false, `handleTabUpdate must spare exempt scheme: ${exemptUrl}`);
  }

  for (const [idx, dataUrl] of nonHttpUrls.entries()) {
    const res = await coordinator.handleTabUpdate(
      200 + idx,
      { status: 'loading', url: dataUrl },
      { id: 200 + idx, url: dataUrl },
      profile,
      focusSession
    );
    assert.strictEqual(
      res,
      false,
      `Non-HTTP URL without tabs permission must not be mutated: ${dataUrl}`
    );
  }

  // Non-allowlisted HTTP/HTTPS navigation during FOCUS IS redirected
  assert.strictEqual(
    await coordinator.handleTabUpdate(
      250,
      { status: 'loading', url: 'https://www.youtube.com/watch?v=blocked' },
      { id: 250, url: 'https://www.youtube.com/watch?v=blocked' },
      profile,
      focusSession
    ),
    true
  );

  // Allowlisted-domain blob URL is also spared
  assert.strictEqual(
    await coordinator.handleTabUpdate(
      299,
      { status: 'loading', url: 'blob:https://wikipedia.org/0000-1111' },
      { id: 299, url: 'blob:https://wikipedia.org/0000-1111' },
      profile,
      focusSession
    ),
    false
  );

  // 3. During no session (null / IDLE), break (SHORT_BREAK / LONG_BREAK), or pause, even non-allowlisted HTTP URLs are NOT redirected
  assert.strictEqual(
    await coordinator.handleTabUpdate(
      297,
      { status: 'loading', url: 'https://www.youtube.com/' },
      { id: 297, url: 'https://www.youtube.com/' },
      profile,
      null
    ),
    false
  );
  assert.strictEqual(
    await coordinator.handleTabUpdate(
      298,
      { status: 'loading', url: 'https://www.youtube.com/' },
      { id: 298, url: 'https://www.youtube.com/' },
      profile,
      { ...focusSession, status: 'IDLE' }
    ),
    false
  );

  const breakSession: SessionSnapshot = {
    ...focusSession,
    pomodoroState: {
      ...focusSession.pomodoroState!,
      currentPhase: 'SHORT_BREAK',
    },
  };
  assert.strictEqual(
    await coordinator.handleTabUpdate(
      300,
      { status: 'loading', url: 'https://www.youtube.com/' },
      { id: 300, url: 'https://www.youtube.com/' },
      profile,
      breakSession
    ),
    false
  );

  const longBreakSession: SessionSnapshot = {
    ...focusSession,
    pomodoroState: {
      ...focusSession.pomodoroState!,
      currentPhase: 'LONG_BREAK',
    },
  };
  assert.strictEqual(
    await coordinator.handleTabUpdate(
      302,
      { status: 'loading', url: 'https://www.youtube.com/' },
      { id: 302, url: 'https://www.youtube.com/' },
      profile,
      longBreakSession
    ),
    false
  );

  const pausedSession = {
    ...focusSession,
    status: 'PAUSED' as const,
  };
  assert.strictEqual(
    await coordinator.handleTabUpdate(
      301,
      { status: 'loading', url: 'https://www.youtube.com/' },
      { id: 301, url: 'https://www.youtube.com/' },
      profile,
      pausedSession
    ),
    false
  );

  // 4. DNR rule structure remains strictly main_frame HTTP/HTTPS only (sub_frame untouched)
  await coordinator.applyAllowlistRules(profile);
  const rules = await dnr.getDynamicRules();
  assert.strictEqual(rules.length, 1);
  assert.strictEqual(rules[0].condition.urlFilter, '|http*');
  assert.deepStrictEqual(rules[0].condition.resourceTypes, ['main_frame']);
});

test('BlockingCoordinator: localhost allowlist permits localhost with any port and blocks 127.0.0.1 and non-allowlisted http/https', async () => {
  const dnr = new MockDNRAdapter();
  const tabs = new MockTabsAdapter([
    { id: 1, url: 'http://localhost:5173/dashboard' },
    { id: 2, url: 'http://127.0.0.1:5173/dashboard' },
    { id: 3, url: 'https://www.youtube.com' },
  ]);
  const coordinator = new BlockingCoordinator(dnr, tabs);
  const profile: FocusProfile = {
    id: 'p-local',
    name: 'Local Dev',
    allowedDomains: ['localhost'],
    createdAt: 1,
    updatedAt: 1,
  };

  await coordinator.applyAllowlistRules(profile);
  const rules = await dnr.getDynamicRules();
  assert.deepStrictEqual(rules[0].condition.excludedRequestDomains, ['localhost']);

  const count = await coordinator.redirectAlreadyOpenBlockedTabs(profile);
  assert.strictEqual(count, 2);
  assert.strictEqual(tabs.tabs.find((t) => t.id === 1)?.url, 'http://localhost:5173/dashboard');
  assert.strictEqual(tabs.tabs.find((t) => t.id === 2)?.url, BLOCKED_PAGE_PATH);
  assert.strictEqual(tabs.tabs.find((t) => t.id === 3)?.url, BLOCKED_PAGE_PATH);
});

test('BlockingCoordinator (B3): normalizes legacy unnormalized allowlist patterns (uppercase, scheme/port/slash, raw Unicode) into DNR excludedRequestDomains', async () => {
  const dnr = new MockDNRAdapter();
  const coordinator = new BlockingCoordinator(dnr, new MockTabsAdapter([]));
  const profile: FocusProfile = {
    id: 'p-legacy',
    name: 'Legacy Patterns',
    allowedDomains: [
      'WIKIPEDIA.ORG',
      'https://WWW.GITHUB.COM:8443/org/',
      'münchen.de',
      'user:pass@localhost:5173',
    ],
    createdAt: 1,
    updatedAt: 1,
  };

  await coordinator.applyAllowlistRules(profile);
  const rules = await dnr.getDynamicRules();
  assert.strictEqual(rules.length, 1);
  assert.deepStrictEqual(rules[0].condition.excludedRequestDomains, [
    'wikipedia.org',
    'www.github.com',
    'xn--mnchen-3ya.de',
    'localhost',
  ]);
});


