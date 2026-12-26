import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { applyBlockedTranslations, resolveBlockedReturnHost } from '../../src/blocked/blocked.ts';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES } from '../../src/i18n/locales/vi.ts';
import { buildDiagnosticReportText } from '../../src/core/diagnostics/errorRingBuffer.ts';
import { buildBlockedPageUrl } from '../../src/core/blocking/blockedReturn.ts';
import { CURRENT_SCHEMA_VERSION } from '../../src/storage/migrations/migrationRunner.ts';
import { CURRENT_CIVILIZATION_SCHEMA_VERSION } from '../../src/core/civilization/civilizationState.ts';
import { AMBIENCE_KINDS } from '../../src/types/ambience.ts';

const EXT_ID = 'abcdefghijklmnopabcdefghijklmnop';

function makeFakeDoc() {
  const attrs = new Map<string, string>();
  const makeEl = () => ({
    textContent: '',
    hidden: true,
    innerHTML: '',
    setAttribute(k: string, v: string) {
      attrs.set(k, v);
    },
    removeAttribute(k: string) {
      attrs.delete(k);
    },
  });
  const els: Record<string, ReturnType<typeof makeEl>> = {
    'blocked-title': makeEl(),
    'blocked-desc': makeEl(),
    'blocked-badge': makeEl(),
    'blocked-return-host': makeEl(),
  };
  const doc = {
    title: '',
    documentElement: { lang: '' },
    getElementById(id: string) {
      return els[id] ?? null;
    },
  } as unknown as Document;
  return { doc, els };
}

test('P10.1 blocked page: displays hostname only in EN/VI and hides line when ?u= is absent or invalid', () => {
  const withUrl = buildBlockedPageUrl(EXT_ID, 'https://sub.example.com/private/path?token=secret#frag');
  assert.strictEqual(resolveBlockedReturnHost(withUrl, EXT_ID), 'sub.example.com');

  const enDoc = makeFakeDoc();
  applyBlockedTranslations('en', enDoc.doc, withUrl, EXT_ID);
  assert.strictEqual(enDoc.els['blocked-return-host'].hidden, false);
  assert.strictEqual(enDoc.els['blocked-return-host'].textContent, 'Site you tried to open: sub.example.com');
  assert.ok(!enDoc.els['blocked-return-host'].textContent.includes('secret'));
  assert.ok(!enDoc.els['blocked-return-host'].textContent.includes('/private'));

  const viDoc = makeFakeDoc();
  applyBlockedTranslations('vi', viDoc.doc, withUrl, EXT_ID);
  assert.strictEqual(viDoc.els['blocked-return-host'].hidden, false);
  assert.strictEqual(viDoc.els['blocked-return-host'].textContent, 'Trang bạn định mở: sub.example.com');

  const emptyDoc = makeFakeDoc();
  applyBlockedTranslations('en', emptyDoc.doc, `chrome-extension://${EXT_ID}/blocked.html`, EXT_ID);
  assert.strictEqual(emptyDoc.els['blocked-return-host'].hidden, true);
  assert.strictEqual(emptyDoc.els['blocked-return-host'].textContent, '');

  const badDoc = makeFakeDoc();
  applyBlockedTranslations(
    'en',
    badDoc.doc,
    `chrome-extension://${EXT_ID}/blocked.html?u=javascript:alert(1)`,
    EXT_ID
  );
  assert.strictEqual(badDoc.els['blocked-return-host'].hidden, true);
  assert.strictEqual(badDoc.els['blocked-return-host'].textContent, '');
});

test('P10.1 blocked page: XSS payload uses textContent only and never sets innerHTML', () => {
  const xssHref = `chrome-extension://${EXT_ID}/blocked.html?u=https://a.com/"><script>alert(1)</script>`;
  const fake = makeFakeDoc();
  applyBlockedTranslations('en', fake.doc, xssHref, EXT_ID);
  assert.strictEqual(fake.els['blocked-return-host'].hidden, false);
  assert.strictEqual(fake.els['blocked-return-host'].textContent, 'Site you tried to open: a.com');
  assert.strictEqual(fake.els['blocked-return-host'].innerHTML, '');
});

test('P10.1 constraints: EN/VI key parity, manifest 5 permissions unchanged, schema & ambience unchanged', () => {
  assert.strictEqual(typeof EN_MESSAGES['blocked.attemptedHost'], 'string');
  assert.strictEqual(typeof VI_MESSAGES['blocked.attemptedHost'], 'string');
  assert.ok(EN_MESSAGES['blocked.attemptedHost'].includes('{host}'));
  assert.ok(VI_MESSAGES['blocked.attemptedHost'].includes('{host}'));

  const manifest = JSON.parse(fs.readFileSync(path.resolve('public/manifest.json'), 'utf8'));
  assert.strictEqual(manifest.version, '1.0.0');
  assert.deepStrictEqual(manifest.permissions, [
    'storage',
    'alarms',
    'notifications',
    'declarativeNetRequest',
    'offscreen',
  ]);
  for (const forbidden of ['tabs', 'webNavigation', 'webRequest', 'history', 'declarativeNetRequestFeedback']) {
    assert.ok(!manifest.permissions.includes(forbidden), `Forbidden permission present: ${forbidden}`);
  }

  assert.strictEqual(CURRENT_SCHEMA_VERSION, 14);
  assert.strictEqual(CURRENT_CIVILIZATION_SCHEMA_VERSION, 9);
  assert.deepStrictEqual(AMBIENCE_KINDS, [
    'white',
    'pink',
    'brown',
    'rain',
    'wind',
    'ocean',
    'campfire',
    'fan',
  ]);
});

test('P10.1 diagnostics: includes blocking enum & counts only (never URLs or hostnames)', () => {
  const report = buildDiagnosticReportText({
    appVersion: '1.0.0',
    buildMode: 'production',
    schemaVersion: CURRENT_SCHEMA_VERSION,
    civilizationSchemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
    era: 'STONE_AGE',
    buildingCount: 0,
    villagerCount: 0,
    storageBytesUsed: 1024,
    userAgent: 'TestAgent/1.0',
    recentErrors: [],
    blocking: {
      redirectMode: 'regex_substitution',
      lastRestore: { restored: 2, skipped: 1, failed: 0 },
      lastRestoreAt: 1700000000000,
    },
  });

  assert.match(report, /redirectMode: regex_substitution/);
  assert.match(report, /lastRestore: restored=2 skipped=1 failed=0/);
  assert.match(report, /lastRestoreAt: 1700000000000/);
  assert.ok(!/https?:\/\//i.test(report));
});
