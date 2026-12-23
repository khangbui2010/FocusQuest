import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_QUALITY_MIN_SAMPLES,
  DEFAULT_GRAPHICS_SETTINGS,
  GRAPHICS_EFFECTS,
  GRAPHICS_EFFECT_IDS,
  GRAPHICS_PRESETS,
  SHADOW_BUDGET_MS,
  ShadowPerformanceMonitor,
  applyGraphicsEffectOverride,
  applyGraphicsPreset,
  isValidGraphicsSettings,
  sanitizeGraphicsSettings,
  setGraphicsAutoQuality,
  stepDownShadowLevel,
} from '../../src/core/graphics/graphicsSettings.ts';
import {
  createBackupEnvelope,
  validateAndPrepareBackupImport,
} from '../../src/core/backup/saveBackup.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { CURRENT_SCHEMA_VERSION } from '../../src/storage/migrations/migrationRunner.ts';
import { CURRENT_CIVILIZATION_SCHEMA_VERSION } from '../../src/core/civilization/civilizationState.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import { MessageHandler } from '../../src/background/messageHandler.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { sendExtensionMessage } from '../../src/ui/services/extensionClient.ts';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
} from '../mocks/chromeMock.ts';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES } from '../../src/i18n/locales/vi.ts';
import { buildDiagnosticReportText } from '../../src/core/diagnostics/errorRingBuffer.ts';

test('P8.20 graphicsSettings: registry only contains implemented effects; default is medium', () => {
  assert.deepEqual(GRAPHICS_EFFECT_IDS, ['shadows', 'sky', 'mapAtmosphere', 'buildingAnimation']);
  assert.deepEqual(GRAPHICS_EFFECTS.shadows.levels, ['off', 'simple', 'full']);
  assert.deepEqual(GRAPHICS_EFFECTS.sky.levels, ['off', 'simple', 'full']);
  assert.deepEqual(GRAPHICS_EFFECTS.mapAtmosphere.levels, ['off', 'simple', 'full']);
  assert.deepEqual(GRAPHICS_EFFECTS.buildingAnimation.levels, ['off', 'simple', 'full']);
  assert.equal(DEFAULT_GRAPHICS_SETTINGS.preset, 'medium');
  assert.equal(DEFAULT_GRAPHICS_SETTINGS.effects.shadows, 'full');
  assert.equal(DEFAULT_GRAPHICS_SETTINGS.effects.sky, 'full');
  assert.equal(DEFAULT_GRAPHICS_SETTINGS.effects.mapAtmosphere, 'full');
  assert.equal(DEFAULT_GRAPHICS_SETTINGS.effects.buildingAnimation, 'full');
  assert.equal(DEFAULT_GRAPHICS_SETTINGS.autoQuality, true);
  assert.equal(DEFAULT_GRAPHICS_SETTINGS.skyClockSpeed, 1);
  assert.equal(GRAPHICS_PRESETS.off.shadows, 'off');
  assert.equal(GRAPHICS_PRESETS.low.shadows, 'simple');
  assert.equal(GRAPHICS_PRESETS.medium.shadows, 'full');
  assert.equal(GRAPHICS_PRESETS.high.shadows, 'full');
  assert.equal(GRAPHICS_PRESETS.off.sky, 'off');
  assert.equal(GRAPHICS_PRESETS.low.sky, 'simple');
  assert.equal(GRAPHICS_PRESETS.medium.sky, 'full');
  assert.equal(GRAPHICS_PRESETS.high.sky, 'full');
  assert.equal(GRAPHICS_PRESETS.off.mapAtmosphere, 'off');
  assert.equal(GRAPHICS_PRESETS.low.mapAtmosphere, 'simple');
  assert.equal(GRAPHICS_PRESETS.medium.mapAtmosphere, 'full');
  assert.equal(GRAPHICS_PRESETS.high.mapAtmosphere, 'full');
  assert.equal(GRAPHICS_PRESETS.off.buildingAnimation, 'off');
  assert.equal(GRAPHICS_PRESETS.low.buildingAnimation, 'simple');
  assert.equal(GRAPHICS_PRESETS.medium.buildingAnimation, 'full');
  assert.equal(GRAPHICS_PRESETS.high.buildingAnimation, 'full');
});

test('P8.20 graphicsSettings: preset <-> effect override <-> custom transitions', () => {
  const start = DEFAULT_GRAPHICS_SETTINGS;
  const low = applyGraphicsPreset(start, 'low');
  assert.equal(low.preset, 'low');
  assert.equal(low.effects.shadows, 'simple');
  assert.equal(low.effects.sky, 'simple');

  const off = applyGraphicsPreset(low, 'off');
  assert.equal(off.preset, 'off');
  assert.equal(off.effects.shadows, 'off');
  assert.equal(off.effects.sky, 'off');

  const custom = applyGraphicsEffectOverride(off, 'shadows', 'full');
  assert.equal(custom.preset, 'custom');
  assert.equal(custom.effects.shadows, 'full');
  assert.equal(custom.effects.sky, 'off');

  const customSky = applyGraphicsEffectOverride(custom, 'sky', 'simple');
  assert.equal(customSky.preset, 'custom');
  assert.equal(customSky.effects.shadows, 'full');
  assert.equal(customSky.effects.sky, 'simple');

  const autoOff = setGraphicsAutoQuality(customSky, false);
  assert.equal(autoOff.autoQuality, false);
  assert.equal(autoOff.preset, 'custom');
});

test('P8.20 graphicsSettings: missing/corrupt data defaults cleanly to medium and old saves missing sky sanitize cleanly', () => {
  assert.deepEqual(sanitizeGraphicsSettings(undefined), DEFAULT_GRAPHICS_SETTINGS);
  assert.deepEqual(sanitizeGraphicsSettings(null), DEFAULT_GRAPHICS_SETTINGS);
  assert.deepEqual(sanitizeGraphicsSettings('bad'), DEFAULT_GRAPHICS_SETTINGS);
  assert.deepEqual(
    sanitizeGraphicsSettings({ preset: 'ultra', effects: { shadows: 'raytraced', sky: 'hdr' }, autoQuality: 'yes' }),
    DEFAULT_GRAPHICS_SETTINGS
  );
  // Old P8.20/P8.21 saves missing `effects.sky`, `effects.mapAtmosphere`, or `skyClockSpeed` fall back cleanly
  const oldLow = sanitizeGraphicsSettings({ preset: 'low', effects: { shadows: 'simple' }, autoQuality: true });
  assert.equal(oldLow.effects.sky, 'simple');
  assert.equal(oldLow.effects.mapAtmosphere, 'simple');
  assert.equal(oldLow.effects.buildingAnimation, 'simple');
  assert.equal(oldLow.skyClockSpeed, 1);
  const oldOff = sanitizeGraphicsSettings({ preset: 'off', effects: { shadows: 'off' }, autoQuality: true });
  assert.equal(oldOff.effects.sky, 'off');
  assert.equal(oldOff.effects.mapAtmosphere, 'off');
  assert.equal(oldOff.effects.buildingAnimation, 'off');
  const oldCustom = sanitizeGraphicsSettings({ preset: 'custom', effects: { shadows: 'simple' }, autoQuality: false });
  assert.equal(oldCustom.effects.shadows, 'simple');
  assert.equal(oldCustom.effects.sky, 'full');
  assert.equal(oldCustom.effects.mapAtmosphere, 'full');
  assert.equal(oldCustom.effects.buildingAnimation, 'full');
  assert.equal(isValidGraphicsSettings({ preset: 'ultra', effects: { shadows: 'full', sky: 'full', mapAtmosphere: 'full', buildingAnimation: 'full' }, autoQuality: true }), false);
  assert.equal(isValidGraphicsSettings({ preset: 'medium', effects: { shadows: 'full', sky: 'raytraced', mapAtmosphere: 'full', buildingAnimation: 'full' }, autoQuality: true }), false);
  assert.equal(isValidGraphicsSettings({ preset: 'medium', effects: { shadows: 'full', sky: 'full', mapAtmosphere: 'volumetric', buildingAnimation: 'full' }, autoQuality: true }), false);
  assert.equal(isValidGraphicsSettings({ preset: 'medium', effects: { shadows: 'full', sky: 'full', mapAtmosphere: 'full', buildingAnimation: 'fluid' }, autoQuality: true }), false);
  assert.equal(isValidGraphicsSettings({ preset: 'medium', effects: { shadows: 'full', sky: 'full', mapAtmosphere: 'full' }, autoQuality: true }), false);
  assert.equal(isValidGraphicsSettings({ ...DEFAULT_GRAPHICS_SETTINGS, skyClockSpeed: 99 as never }), false);
  assert.equal(isValidGraphicsSettings(DEFAULT_GRAPHICS_SETTINGS), true);
});

test('P8.20 graphicsSettings: ShadowPerformanceMonitor steps down full -> simple -> off when median > 4ms', () => {
  const monitor = new ShadowPerformanceMonitor({
    windowSize: 60,
    minSamples: AUTO_QUALITY_MIN_SAMPLES,
    budgetMs: SHADOW_BUDGET_MS,
  });

  // Fast frames never step down
  for (let i = 0; i < 60; i++) {
    const res = monitor.record(1.2, 'full', true);
    assert.equal(res.steppedDown, false);
  }
  assert.ok(monitor.getMedianMs() < SHADOW_BUDGET_MS);

  // Slow frames sustained above budget step down full -> simple
  monitor.reset();
  let steppedTo: string | null = null;
  for (let i = 0; i < AUTO_QUALITY_MIN_SAMPLES; i++) {
    const res = monitor.record(6.5, 'full', true);
    if (res.steppedDown) steppedTo = res.nextLevel;
  }
  assert.equal(steppedTo, 'simple');

  // Slow frames at simple step down simple -> off
  steppedTo = null;
  for (let i = 0; i < AUTO_QUALITY_MIN_SAMPLES; i++) {
    const res = monitor.record(7.2, 'simple', true);
    if (res.steppedDown) steppedTo = res.nextLevel;
  }
  assert.equal(steppedTo, 'off');

  // Auto-quality disabled never steps down
  monitor.reset();
  for (let i = 0; i < 30; i++) {
    const res = monitor.record(12.0, 'full', false);
    assert.equal(res.steppedDown, false);
  }

  assert.equal(stepDownShadowLevel('full'), 'simple');
  assert.equal(stepDownShadowLevel('simple'), 'off');
  assert.equal(stepDownShadowLevel('off'), 'off');
});

test('P8.20 graphicsSettings: backup export/import round-trip and old saves default to medium', async () => {
  const customSettings = applyGraphicsEffectOverride(DEFAULT_GRAPHICS_SETTINGS, 'shadows', 'simple');
  const envelope = await createBackupEnvelope(
    {
      [STORAGE_KEYS.SCHEMA_VERSION]: CURRENT_SCHEMA_VERSION,
      [STORAGE_KEYS.SETTINGS]: {
        soundEnabled: false,
        notificationsEnabled: true,
        graphics: customSettings,
      },
    },
    '1.0.0-beta.1'
  );
  const imported = await validateAndPrepareBackupImport(JSON.stringify(envelope));
  const importedSettings = imported.data[STORAGE_KEYS.SETTINGS] as { graphics?: typeof customSettings };
  assert.deepEqual(importedSettings.graphics, customSettings);

  // Old save without `graphics` key imports cleanly and sanitizes to medium default
  const oldEnvelope = await createBackupEnvelope(
    {
      [STORAGE_KEYS.SCHEMA_VERSION]: CURRENT_SCHEMA_VERSION,
      [STORAGE_KEYS.SETTINGS]: {
        soundEnabled: false,
        notificationsEnabled: true,
      },
    },
    '1.0.0-beta.1'
  );
  const oldImported = await validateAndPrepareBackupImport(JSON.stringify(oldEnvelope));
  const oldSettings = oldImported.data[STORAGE_KEYS.SETTINGS] as { graphics?: unknown };
  assert.deepEqual(sanitizeGraphicsSettings(oldSettings.graphics), DEFAULT_GRAPHICS_SETTINGS);
});

test('P8.20 graphicsSettings: schema stays v14 / civ v9; MessageHandler & extensionClient parity', async () => {
  assert.equal(CURRENT_SCHEMA_VERSION, 14);
  assert.equal(CURRENT_CIVILIZATION_SCHEMA_VERSION, 9);

  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const blocking = new BlockingCoordinator(new MockDNRAdapter());
  const sessions = new SessionCoordinator(
    storage,
    profileManager,
    new MockAlarmsAdapter(),
    new MockNotificationsAdapter(),
    new MockBadgeAdapter(),
    blocking
  );
  const handler = new MessageHandler(sessions, profileManager, storage);

  const badRes = await handler.handleMessage({
    action: 'SET_GRAPHICS_SETTINGS',
    payload: { graphics: { preset: 'bad' } as never },
  });
  assert.equal(badRes.success, false);
  assert.equal(badRes.errorCode, 'INVALID_GRAPHICS_SETTINGS');

  const badSkyRes = await handler.handleMessage({
    action: 'SET_GRAPHICS_SETTINGS',
    payload: {
      graphics: { preset: 'custom', effects: { shadows: 'full', sky: 'ultra' }, autoQuality: true } as never,
    },
  });
  assert.equal(badSkyRes.success, false);
  assert.equal(badSkyRes.errorCode, 'INVALID_GRAPHICS_SETTINGS');

  const okSettings = applyGraphicsPreset(DEFAULT_GRAPHICS_SETTINGS, 'low');
  const okRes = await handler.handleMessage({
    action: 'SET_GRAPHICS_SETTINGS',
    payload: { graphics: okSettings },
  });
  assert.equal(okRes.success, true);
  assert.deepEqual((await storage.getSettings()).graphics, okSettings);

  const clientBad = await sendExtensionMessage({
    action: 'SET_GRAPHICS_SETTINGS',
    payload: { graphics: { preset: 'invalid' } as never },
  });
  assert.equal(clientBad.success, false);
  assert.equal(clientBad.errorCode, 'INVALID_GRAPHICS_SETTINGS');

  const clientOk = await sendExtensionMessage({
    action: 'SET_GRAPHICS_SETTINGS',
    payload: { graphics: okSettings },
  });
  assert.equal(clientOk.success, true);
});

test('P8.20 graphicsSettings: EN/VI i18n parity for all settings.graphics.* keys', () => {
  const enKeys = Object.keys(EN_MESSAGES).filter((k) => k.startsWith('settings.graphics.')).sort();
  const viKeys = Object.keys(VI_MESSAGES).filter((k) => k.startsWith('settings.graphics.')).sort();
  assert.ok(enKeys.length >= 15);
  assert.deepEqual(enKeys, viKeys);
});

test('P8.20b telemetry: combined building+tree cost drives 4ms budget, 60-sample medians, redraws/min, and longtasks', () => {
  const monitor = new ShadowPerformanceMonitor({
    windowSize: 60,
    minSamples: AUTO_QUALITY_MIN_SAMPLES,
    budgetMs: SHADOW_BUDGET_MS,
  });

  // Neither pass alone exceeds 4 ms (2.6 + 2.1 = 4.7 > 4.0) -> MUST step down!
  let steppedTo: string | null = null;
  for (let i = 0; i < AUTO_QUALITY_MIN_SAMPLES; i++) {
    const res = monitor.recordBreakdown(
      { buildingMs: 2.6, treeMs: 2.1, atMs: 100_000 + i * 500 },
      'full',
      true
    );
    if (res.steppedDown) {
      steppedTo = res.nextLevel;
      assert.equal(res.buildingMedianMs, 2.6);
      assert.equal(res.treeMedianMs, 2.1);
      assert.equal(res.totalMedianMs, 4.7);
    }
  }
  assert.equal(steppedTo, 'simple');

  // Verify 60s rolling redraws/min window prunes old entries
  monitor.recordBreakdown({ buildingMs: 0.4, treeMs: 0.2, atMs: 200_000 }, 'simple', true);
  assert.equal(monitor.getRedrawsPerMinute(200_000), 1);

  monitor.recordLongTask();
  monitor.recordLongTask();
  const snap = monitor.getDiagnosticsSnapshot({
    shadowLevel: 'simple',
    autoQuality: true,
    autoReduced: true,
    nowMs: 200_000,
  });
  assert.deepEqual(snap, {
    shadowLevel: 'simple',
    autoQuality: true,
    autoReduced: true,
    budgetMs: 4,
    sampleCount: 1,
    buildingMedianMs: 0.4,
    treeMedianMs: 0.2,
    totalMedianMs: 0.6,
    redrawsPerMin: 1,
    longTaskCount: 2,
  });
});

test('P8.20b diagnostics: graphics block contains strictly numbers/booleans/enums (zero URLs/allowlist/PII)', () => {
  const report = buildDiagnosticReportText({
    appVersion: '1.0.0-beta.1',
    buildMode: 'production',
    schemaVersion: CURRENT_SCHEMA_VERSION,
    civilizationSchemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
    era: 'CLASSICAL_AGE',
    buildingCount: 12,
    villagerCount: 6,
    storageBytesUsed: 4096,
    userAgent: 'TestAgent',
    recentErrors: [],
    graphics: {
      shadowLevel: 'full',
      autoQuality: true,
      autoReduced: false,
      budgetMs: 4,
      sampleCount: 30,
      buildingMedianMs: 0.42,
      treeMedianMs: 0.18,
      totalMedianMs: 0.6,
      redrawsPerMin: 24,
      longTaskCount: 0,
      skyLevel: 'full',
      skyBackend: 'webgl2',
      skyAvgMs: 0.35,
      skyFps: 30,
      skyContextLost: 0,
      webgl2Available: true,
      mapAtmosphereLevel: 'full',
      mapAtmosphereBackend: 'canvas2d',
      mapAtmosphereAvgMs: 0.48,
      mapAtmosphereFps: 20,
      skyClockSpeed: 2,
      buildingAnimationLevel: 'full',
      buildingAnimationFps: 8,
      buildingAnimationAvgMs: 0.12,
      buildingAnimationActiveCount: 7,
    },
  });

  const blockStart = report.indexOf('graphics:');
  const blockEnd = report.indexOf('Recent Errors');
  assert.ok(blockStart > 0 && blockEnd > blockStart);
  const blockLines = report
    .slice(blockStart, blockEnd)
    .trim()
    .split('\n')
    .slice(1);
  assert.equal(blockLines.length, 25);

  for (const line of blockLines) {
    const m = line.match(/^\s+([A-Za-z0-9]+):\s+(.+)$/);
    assert.ok(m, `Unexpected graphics diagnostic line: ${line}`);
    const [, key, rawValue] = m;
    if (
      key === 'shadowLevel' ||
      key === 'sky' ||
      key === 'mapAtmosphere' ||
      key === 'buildingAnimation'
    ) {
      assert.ok(['off', 'simple', 'full'].includes(rawValue));
    } else if (key === 'skyBackend') {
      assert.ok(['webgl2', 'canvas2d', 'css'].includes(rawValue));
    } else if (key === 'mapAtmosphereBackend') {
      assert.ok(['canvas2d', 'off'].includes(rawValue));
    } else if (key === 'autoQuality' || key === 'autoReduced') {
      assert.ok(rawValue === 'true' || rawValue === 'false');
    } else if (key === 'webgl2Available') {
      assert.ok(rawValue === 'yes' || rawValue === 'no');
    } else {
      assert.match(rawValue, /^\d+(\.\d+)?$/, `${key} must be plain non-negative number`);
    }
  }
  assert.ok(!/https?:\/\/|allowlist|profile|gmail|renderer|nvidia|amd|intel|@/i.test(report.slice(blockStart, blockEnd)));
});
