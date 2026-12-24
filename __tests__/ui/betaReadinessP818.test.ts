import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { BackupPage } from '../../src/backup/BackupPage.tsx';
import { SettingsModal, getExtensionVersion } from '../../src/ui/components/SettingsModal.tsx';
import {
  MAX_DIAGNOSTIC_ERRORS,
  buildDiagnosticReportText,
  clearDiagnosticErrors,
  getRecentDiagnosticErrors,
  recordDiagnosticError,
} from '../../src/core/diagnostics/errorRingBuffer.ts';
import {
  deriveExtensionIdFromDerPublicKey,
  generateExtensionKeyPair,
} from '../../scripts/generate-extension-key.mjs';
import { scanDistForForbiddenArtifacts } from '../../scripts/package-beta.mjs';

test('P8.18 Part B UI: BackupPage renders EN/VI privacy warning, active-session notice, and undo section', () => {
  for (const locale of ['en', 'vi'] as const) {
    const html = renderToStaticMarkup(
      React.createElement(
        I18nProvider,
        { locale },
        React.createElement(BackupPage, {
          initialInfo: {
            hasActiveSession: true,
            hasUndoSnapshot: true,
            undoSavedAt: '2026-12-19T00:00:00.000Z',
            schemaVersion: 14,
            civilizationSchemaVersion: 9,
            era: 'CLASSICAL',
            buildingCount: 5,
            villagerCount: 3,
            storageBytesUsed: 4096,
            exportableKeys: ['fq_economy'],
            excludedKeys: ['fq_current_session'],
          },
        })
      )
    );
    assert.ok(html.includes('data-testid="backup-page"'));
    assert.ok(html.includes('data-testid="backup-privacy-warning"'));
    assert.ok(html.includes('data-testid="backup-session-active-warning"'));
    assert.ok(html.includes('data-testid="backup-export-btn"'));
    assert.ok(html.includes('data-testid="backup-undo-section"'));
  }
});

test('P8.18 Part C: extension key generator produces valid RSA-2048 DER key & 32-char a-p Chrome ID; gitignore protects keys and release', () => {
  const { publicKeyBase64, extensionId, pkcs8Pem } = generateExtensionKeyPair();
  assert.ok(publicKeyBase64.length > 200);
  assert.match(extensionId, /^[a-p]{32}$/);
  assert.ok(pkcs8Pem.includes('BEGIN PRIVATE KEY'));

  const rederived = deriveExtensionIdFromDerPublicKey(Buffer.from(publicKeyBase64, 'base64'));
  assert.equal(rederived, extensionId);

  const gitignore = fs.readFileSync(path.resolve(process.cwd(), '.gitignore'), 'utf8');
  assert.ok(gitignore.includes('keys/'));
  assert.ok(gitignore.includes('*.pem'));
  assert.ok(gitignore.includes('release/'));
});

test('P8.18 Part D: manifest has version_name beta label and SettingsModal renders Backup + Diagnostics + version_name', () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/manifest.json'), 'utf8')
  ) as { version: string; version_name?: string; permissions: string[]; host_permissions: string[] };

  assert.equal(manifest.version, '1.0.0');
  assert.equal(manifest.version_name, '1.0.0-beta.2');
  assert.deepEqual(manifest.permissions, [
    'storage',
    'alarms',
    'notifications',
    'declarativeNetRequest',
    'offscreen',
  ]);
  assert.deepEqual(manifest.host_permissions, ['http://*/*', 'https://*/*']);

  const prevChrome = (globalThis as { chrome?: unknown }).chrome;
  try {
    (globalThis as { chrome?: unknown }).chrome = {
      runtime: {
        getManifest: () => ({ version: manifest.version, version_name: manifest.version_name }),
      },
    };
    assert.equal(getExtensionVersion(), '1.0.0-beta.2');
  } finally {
    (globalThis as { chrome?: unknown }).chrome = prevChrome;
  }

  const html = renderToStaticMarkup(
    React.createElement(
      I18nProvider,
      { locale: 'vi' },
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => undefined,
        chimeEnabled: true,
        onToggleChime: () => undefined,
      })
    )
  );
  assert.ok(html.includes('data-testid="settings-backup-open-btn"'));
  assert.ok(html.includes('data-testid="settings-copy-diagnostics-btn"'));
  assert.ok(html.includes('data-testid="settings-version-footer"'));
});

test('P8.18 Part D: diagnostic error ring buffer caps at 20 and report leaks zero allowlist/URLs/profile names', () => {
  clearDiagnosticErrors();
  for (let i = 1; i <= 25; i += 1) {
    recordDiagnosticError(`ERR_CODE_${i}`, 'test');
  }
  const errors = getRecentDiagnosticErrors();
  assert.equal(errors.length, MAX_DIAGNOSTIC_ERRORS);
  assert.equal(errors[0].code, 'ERR_CODE_6');
  assert.equal(errors[errors.length - 1].code, 'ERR_CODE_25');

  const report = buildDiagnosticReportText({
    appVersion: '1.0.0-beta.1',
    buildMode: 'production',
    schemaVersion: 14,
    civilizationSchemaVersion: 9,
    era: 'CLASSICAL',
    buildingCount: 7,
    villagerCount: 4,
    storageBytesUsed: 12345,
    userAgent: 'TestAgent/1.0',
    recentErrors: errors,
  });

  assert.ok(report.includes('1.0.0-beta.1'));
  assert.ok(report.includes('Build Mode: production'));
  assert.ok(report.includes('Schema: v14 (civilization v9)'));
  assert.ok(report.includes('Era: CLASSICAL'));
  assert.ok(!report.includes('wikipedia.org'));
  assert.ok(!report.includes('https://'));
  assert.ok(!report.includes('allowedDomains'));
  assert.ok(!report.includes('profileName'));
  assert.ok(!report.includes('Study & Research'));
  clearDiagnosticErrors();
});

test('P8.18 Part D: packager scanner detects .map, .pem, and dev markers', () => {
  const tmpDir = fs.mkdtempSync(path.join(process.cwd(), 'tmp-scan-p818-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'bad.js.map'), '{}');
    fs.writeFileSync(path.join(tmpDir, 'secret.pem'), 'BEGIN PRIVATE KEY');
    fs.writeFileSync(path.join(tmpDir, 'leak.js'), 'const x = "GOD MODE"; const y = "DEV_SET_ERA";');
    const violations = scanDistForForbiddenArtifacts(tmpDir);
    assert.ok(violations.some((v) => v.includes('bad.js.map')));
    assert.ok(violations.some((v) => v.includes('secret.pem')));
    assert.ok(violations.some((v) => v.includes('GOD MODE')));
    assert.ok(violations.some((v) => v.includes('DEV_')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
