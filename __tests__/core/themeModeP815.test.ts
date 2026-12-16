import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DARK_THEME_COLOR,
  DEFAULT_THEME_MODE,
  LIGHT_THEME_COLOR,
  THEME_MODE_STORAGE_KEY,
  applyThemeToDocument,
  isValidThemeMode,
  resolveEffectiveTheme,
  sanitizeThemeMode,
} from '../../src/core/theme/themeMode.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { CURRENT_SCHEMA_VERSION } from '../../src/storage/migrations/migrationRunner.ts';
import { CURRENT_CIVILIZATION_SCHEMA_VERSION } from '../../src/core/civilization/civilizationState.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { MessageHandler } from '../../src/background/messageHandler.ts';
import { sendExtensionMessage } from '../../src/ui/services/extensionClient.ts';
import { localizeErrorMessage } from '../../src/i18n/errorTranslator.ts';
import { BlockedStorageLike, initBlockedPage } from '../../src/blocked/blocked.ts';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
} from '../mocks/chromeMock.ts';

function createMockDocument(initialDark = false) {
  const classSet = new Set<string>(initialDark ? ['dark'] : []);
  const attributes = new Map<string, string>();
  const metaAttrs = new Map<string, string>([['content', LIGHT_THEME_COLOR]]);
  const elements: Record<
    string,
    { textContent: string; attrs: Record<string, string>; setAttribute: (k: string, v: string) => void }
  > = {
    'blocked-card': {
      textContent: '',
      attrs: {},
      setAttribute(k: string, v: string) {
        this.attrs[k] = v;
      },
    },
    'blocked-title': { textContent: '', attrs: {}, setAttribute() {} },
    'blocked-desc': { textContent: '', attrs: {}, setAttribute() {} },
    'blocked-badge': { textContent: '', attrs: {}, setAttribute() {} },
  };

  const themeMeta = {
    setAttribute(k: string, v: string) {
      metaAttrs.set(k, v);
    },
    getAttribute(k: string) {
      return metaAttrs.get(k) ?? null;
    },
  };

  const doc = {
    title: '',
    documentElement: {
      lang: 'en',
      style: { colorScheme: '' },
      classList: {
        toggle(cls: string, force?: boolean) {
          if (force === undefined) {
            if (classSet.has(cls)) classSet.delete(cls);
            else classSet.add(cls);
          } else if (force) {
            classSet.add(cls);
          } else {
            classSet.delete(cls);
          }
          return classSet.has(cls);
        },
        contains(cls: string) {
          return classSet.has(cls);
        },
      },
      setAttribute(k: string, v: string) {
        attributes.set(k, v);
      },
      getAttribute(k: string) {
        return attributes.get(k) ?? null;
      },
    },
    querySelector(selector: string) {
      if (selector === 'meta[name="theme-color"]') {
        return themeMeta;
      }
      return null;
    },
    getElementById(id: string) {
      return elements[id] ?? null;
    },
  } as unknown as Document;

  return { doc, classSet, attributes, metaAttrs, elements };
}

test('P8.15 B1: Theme mode defaults, sanitization, resolution matrix, and document DOM application', () => {
  assert.equal(DEFAULT_THEME_MODE, 'system');
  assert.equal(THEME_MODE_STORAGE_KEY, 'fq_theme_mode');
  assert.equal(isValidThemeMode('system'), true);
  assert.equal(isValidThemeMode('light'), true);
  assert.equal(isValidThemeMode('dark'), true);
  assert.equal(isValidThemeMode('bogus'), false);
  assert.equal(isValidThemeMode(null), false);

  assert.equal(sanitizeThemeMode('bogus'), 'system');
  assert.equal(sanitizeThemeMode(123), 'system');
  assert.equal(sanitizeThemeMode(null), 'system');
  assert.equal(sanitizeThemeMode(undefined), 'system');
  assert.equal(sanitizeThemeMode('dark'), 'dark');
  assert.equal(sanitizeThemeMode('light'), 'light');

  assert.equal(resolveEffectiveTheme('system', false), 'light');
  assert.equal(resolveEffectiveTheme('system', true), 'dark');
  assert.equal(resolveEffectiveTheme('light', false), 'light');
  assert.equal(resolveEffectiveTheme('light', true), 'light');
  assert.equal(resolveEffectiveTheme('dark', false), 'dark');
  assert.equal(resolveEffectiveTheme('dark', true), 'dark');

  const { doc, classSet, attributes, metaAttrs } = createMockDocument();

  assert.equal(applyThemeToDocument('system', doc, true), 'dark');
  assert.equal(classSet.has('dark'), true);
  assert.equal(attributes.get('data-theme-mode'), 'system');
  assert.equal(attributes.get('data-resolved-theme'), 'dark');
  assert.equal(doc.documentElement.style.colorScheme, 'dark');
  assert.equal(metaAttrs.get('content'), DARK_THEME_COLOR);

  assert.equal(applyThemeToDocument('light', doc, true), 'light');
  assert.equal(classSet.has('dark'), false);
  assert.equal(attributes.get('data-theme-mode'), 'light');
  assert.equal(attributes.get('data-resolved-theme'), 'light');
  assert.equal(doc.documentElement.style.colorScheme, 'light');
  assert.equal(metaAttrs.get('content'), LIGHT_THEME_COLOR);
});

test('P8.15 B2: StorageManager persists optional themeMode cleanly without schema bump and strips corrupt values', async () => {
  assert.equal(CURRENT_SCHEMA_VERSION, 14);
  assert.equal(CURRENT_CIVILIZATION_SCHEMA_VERSION, 9);

  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);

  const initial = await storage.getSettings();
  assert.equal(initial.themeMode, undefined);

  const savedDark = await storage.updateSettings({ themeMode: 'dark' });
  assert.equal(savedDark.themeMode, 'dark');

  const loaded = await storage.getSettings();
  assert.equal(loaded.themeMode, 'dark');

  // Corrupt themeMode in storage should be stripped so callers safely fall back to default 'system'
  await adapter.set(STORAGE_KEYS.SETTINGS, {
    soundEnabled: false,
    notificationsEnabled: true,
    themeMode: 'neon-invalid',
  });
  const sanitizedLoaded = await storage.getSettings();
  assert.equal(sanitizedLoaded.themeMode, undefined);
  assert.equal(sanitizeThemeMode(sanitizedLoaded.themeMode), 'system');
});

test('P8.15 B3: MessageHandler & extensionClient handle SET_THEME_MODE with INVALID_THEME_MODE parity', async () => {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const alarms = new MockAlarmsAdapter();
  const notifications = new MockNotificationsAdapter();
  const badge = new MockBadgeAdapter();
  const dnr = new MockDNRAdapter();
  const blocking = new BlockingCoordinator(dnr);
  const sessionCoordinator = new SessionCoordinator(
    storage,
    profileManager,
    alarms,
    notifications,
    badge,
    blocking
  );
  const handler = new MessageHandler(sessionCoordinator, profileManager, storage);

  const okRes = await handler.handleMessage({
    action: 'SET_THEME_MODE',
    payload: { themeMode: 'dark' },
  });
  assert.equal(okRes.success, true);
  assert.equal((okRes.data as { themeMode?: string }).themeMode, 'dark');

  const badRes = await handler.handleMessage({
    action: 'SET_THEME_MODE',
    payload: { themeMode: 'invalid-mode' },
  });
  assert.equal(badRes.success, false);
  assert.equal(badRes.errorCode, 'INVALID_THEME_MODE');
  assert.ok(localizeErrorMessage('vi', badRes.error || '', badRes.errorCode).includes('Chế độ giao diện'));
  assert.ok(localizeErrorMessage('en', badRes.error || '', badRes.errorCode).includes('themeMode'));

  const clientOk = await sendExtensionMessage<{ themeMode?: string }>({
    action: 'SET_THEME_MODE',
    payload: { themeMode: 'light' },
  });
  assert.equal(clientOk.success, true);
  assert.equal(clientOk.data?.themeMode, 'light');

  const clientBad = await sendExtensionMessage({
    action: 'SET_THEME_MODE',
    payload: { themeMode: 'aurora' as unknown as 'system' },
  });
  assert.equal(clientBad.success, false);
  assert.equal(clientBad.errorCode, 'INVALID_THEME_MODE');
});

test('P8.15 B4: initBlockedPage tracks settings.themeMode, storage.onChanged, and live matchMedia in system mode', () => {
  const origWindow = (globalThis as { window?: unknown }).window;
  const mediaListeners: Array<(e: MediaQueryListEvent) => void> = [];
  let osPrefersDark = false;

  (globalThis as { window?: unknown }).window = {
    matchMedia: (query: string) => {
      assert.equal(query, '(prefers-color-scheme: dark)');
      return {
        get matches() {
          return osPrefersDark;
        },
        addEventListener(_type: string, cb: (e: MediaQueryListEvent) => void) {
          mediaListeners.push(cb);
        },
        removeEventListener(_type: string, cb: (e: MediaQueryListEvent) => void) {
          const idx = mediaListeners.indexOf(cb);
          if (idx !== -1) mediaListeners.splice(idx, 1);
        },
      };
    },
  };

  try {
    const { doc, classSet, attributes } = createMockDocument();
    const changeListeners: Array<
      (changes: Record<string, { newValue?: unknown }>, areaName: string) => void
    > = [];
    const mockStorage: BlockedStorageLike = {
      local: {
        get(_keys, cb) {
          const data = { [STORAGE_KEYS.SETTINGS]: { language: 'vi', themeMode: 'dark' } };
          if (cb) cb(data);
          return Promise.resolve(data);
        },
      },
      onChanged: {
        addListener(cb) {
          changeListeners.push(cb);
        },
        removeListener(cb) {
          const idx = changeListeners.indexOf(cb);
          if (idx !== -1) changeListeners.splice(idx, 1);
        },
      },
    };

    const cleanup = initBlockedPage(doc, mockStorage);
    assert.equal(classSet.has('dark'), true);
    assert.equal(attributes.get('data-theme-mode'), 'dark');
    assert.equal(attributes.get('data-resolved-theme'), 'dark');

    // Switch to 'system' while OS is light
    changeListeners[0](
      { [STORAGE_KEYS.SETTINGS]: { newValue: { language: 'vi', themeMode: 'system' } } },
      'local'
    );
    assert.equal(attributes.get('data-theme-mode'), 'system');
    assert.equal(classSet.has('dark'), false);

    // OS switches to dark live -> system mode tracks it immediately
    osPrefersDark = true;
    mediaListeners.forEach((cb) => cb({ matches: true } as MediaQueryListEvent));
    assert.equal(classSet.has('dark'), true);
    assert.equal(attributes.get('data-resolved-theme'), 'dark');

    // Switch explicitly to light -> OS dark no longer forces dark class
    changeListeners[0](
      { [STORAGE_KEYS.SETTINGS]: { newValue: { language: 'en', themeMode: 'light' } } },
      'local'
    );
    assert.equal(classSet.has('dark'), false);
    assert.equal(attributes.get('data-resolved-theme'), 'light');

    cleanup();
    assert.equal(mediaListeners.length, 0);
    assert.equal(changeListeners.length, 0);
  } finally {
    (globalThis as { window?: unknown }).window = origWindow;
  }
});

test('P8.15 B5: HTML entry points & manifest.json stay MV3 CSP compliant without permission changes', () => {
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const blockedHtml = fs.readFileSync(path.resolve(process.cwd(), 'public/blocked.html'), 'utf8');
  const themeInitJs = fs.readFileSync(
    path.resolve(process.cwd(), 'public/assets/theme-init.js'),
    'utf8'
  );
  const manifest = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/manifest.json'), 'utf8')
  ) as {
    manifest_version: number;
    permissions: string[];
    web_accessible_resources?: Array<{ resources: string[] }>;
    content_security_policy?: { extension_pages?: string };
  };

  assert.ok(indexHtml.includes('<script src="/assets/theme-init.js"></script>'));
  assert.ok(indexHtml.includes('<meta name="theme-color" content="#f8fafc"'));
  assert.ok(blockedHtml.includes('<script src="assets/theme-init.js"></script>'));
  assert.ok(blockedHtml.includes('html.dark body'));
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(indexHtml), 'index.html must not contain inline scripts');
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(blockedHtml), 'blocked.html must not contain inline scripts');
  assert.ok(themeInitJs.includes(THEME_MODE_STORAGE_KEY));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, [
    'storage',
    'alarms',
    'notifications',
    'declarativeNetRequest',
    'offscreen',
  ]);
  const warResources = manifest.web_accessible_resources?.[0]?.resources ?? [];
  assert.ok(warResources.includes('assets/*'));
  assert.ok(warResources.includes('blocked.html'));
  assert.equal(manifest.content_security_policy, undefined);
});
