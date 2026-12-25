import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ERA_ADVANCE_ENABLED,
  RELEASE_MAX_ERA,
} from '../../src/core/civilization/constants.ts';
import { ALL_BUILDING_DEFINITIONS } from '../../src/core/civilization/buildingCatalog.ts';
import {
  createInitialCivilizationState,
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  sanitizeCivilizationState,
  validateCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { CURRENT_SCHEMA_VERSION } from '../../src/storage/migrations/migrationRunner.ts';
import { CivilizationCoordinator } from '../../src/background/civilizationCoordinator.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { MessageHandler } from '../../src/background/messageHandler.ts';
import { BackupCoordinator } from '../../src/background/backupCoordinator.ts';
import { IAlarmsAdapter } from '../../src/chrome/alarmsAdapter.ts';
import { INotificationsAdapter } from '../../src/chrome/notificationsAdapter.ts';
import { IBadgeAdapter } from '../../src/chrome/badgeAdapter.ts';
import { IDNRAdapter } from '../../src/chrome/dnrAdapter.ts';
import { ITabsAdapter } from '../../src/chrome/tabsAdapter.ts';
import {
  seedMockCivilizationForTest,
  sendExtensionMessage,
  setMockEraAdvanceEnabledForTest,
} from '../../src/ui/services/extensionClient.ts';
import { getAllBuildingSpritesForLine } from '../../src/ui/components/civilization/spriteRegistry.ts';
import { sanitizeGraphicsSettings } from '../../src/core/graphics/graphicsSettings.ts';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { EraAdvanceModal } from '../../src/ui/components/civilization/EraAdvanceModal.tsx';
import { localizeErrorMessage } from '../../src/i18n/errorTranslator.ts';

function createSwHarness(options?: { allowEraAdvance?: boolean }) {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const profiles = new ProfileManager(storage);
  const alarms: IAlarmsAdapter = {
    create: async () => undefined,
    clear: async () => true,
    clearAll: async () => true,
    get: async () => undefined,
    onAlarm: () => undefined,
  };
  const notifications: INotificationsAdapter = {
    create: async () => 'n1',
    clear: async () => true,
  };
  const badge: IBadgeAdapter = {
    setBadgeText: async () => undefined,
    setBadgeBackgroundColor: async () => undefined,
    clearBadge: async () => undefined,
  };
  const dnr: IDNRAdapter = {
    getDynamicRules: async () => [],
    updateDynamicRules: async () => undefined,
  };
  const tabs: ITabsAdapter = {
    query: async () => [],
    update: async () => ({} as chrome.tabs.Tab),
  };
  const blocking = new BlockingCoordinator(dnr, tabs);
  const civ = new CivilizationCoordinator(storage, options);
  const session = new SessionCoordinator(storage, profiles, alarms, notifications, badge, blocking);
  const handler = new MessageHandler(session, profiles, storage, civ);
  return { adapter, storage, civ, handler };
}

test('P8.24: SW Era 1->6 smoke preserves state, blocks Era 7 with maxEra=RENAISSANCE, and returns zero NaN or unknown ErrorCodes', async () => {
  assert.equal(ERA_ADVANCE_ENABLED, true);
  assert.equal(RELEASE_MAX_ERA, 'RENAISSANCE');

  const { adapter, handler } = createSwHarness();
  const initialCiv = createInitialCivilizationState();
  await adapter.set(STORAGE_KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION);
  await adapter.set(STORAGE_KEYS.CIVILIZATION, initialCiv);
  const founderRes = await handler.handleMessage({
    action: 'SELECT_FOUNDER',
    payload: { role: 'crafter' },
  });
  assert.equal(founderRes.success, true);
  await adapter.set(STORAGE_KEYS.ECONOMY, { focusCoins: 200_000, totalXP: 600_000, level: 55 });
  await adapter.set(STORAGE_KEYS.DAILY_STATS, {
    '2026-12-01': {
      date: '2026-12-01',
      totalFocusMinutes: 15_000,
      completedFocusMinutes: 15_000,
      completedSessions: 250,
      abandonedSessions: 0,
      coinsEarned: 200_000,
      xpEarned: 600_000,
    },
  });

  const transitions = [
    ['STONE_AGE', 'BRONZE_AGE', 1550],
    ['BRONZE_AGE', 'IRON_AGE', 4700],
    ['IRON_AGE', 'CLASSICAL', 10400],
    ['CLASSICAL', 'MEDIEVAL', 18500],
    ['MEDIEVAL', 'RENAISSANCE', 32000],
  ] as const;

  let expectedCoins = 200_000;
  for (const [fromEra, targetEra, fee] of transitions) {
    const res = await handler.handleMessage({
      action: 'ADVANCE_ERA',
      payload: { fromEra, targetEra },
    });
    assert.equal(res.success, true, `SW ${fromEra} -> ${targetEra} failed: ${res.error}`);
    expectedCoins -= fee;

    const econ = await adapter.get<{ focusCoins: number; totalXP: number; level: number }>(
      STORAGE_KEYS.ECONOMY
    );
    assert.ok(econ);
    assert.equal(econ.focusCoins, expectedCoins);
    assert.equal(Number.isFinite(econ.focusCoins) && econ.focusCoins >= 0, true);
    assert.equal(Number.isFinite(econ.totalXP) && econ.totalXP >= 0, true);

    const civRes = await handler.handleMessage({ action: 'GET_CIVILIZATION_STATE' });
    assert.equal(civRes.success, true);
    const civData = civRes.data as { era: string; founderRole: string | null; buildings: unknown[] };
    assert.equal(civData.era, targetEra);
    assert.equal(civData.founderRole, 'crafter');
  }

  // Block Era 7 (INDUSTRIAL)
  const blocked = await handler.handleMessage({
    action: 'ADVANCE_ERA',
    payload: { fromEra: 'RENAISSANCE', targetEra: 'INDUSTRIAL' },
  });
  assert.equal(blocked.success, false);
  assert.equal(blocked.errorCode, 'ERA_NOT_AVAILABLE_YET');
  assert.match(localizeErrorMessage('en', '', 'ERA_NOT_AVAILABLE_YET', blocked.errorParams), /beta/i);
  assert.match(localizeErrorMessage('vi', '', 'ERA_NOT_AVAILABLE_YET', blocked.errorParams), /beta/i);
  assert.deepEqual(blocked.errorParams, { targetEra: 'INDUSTRIAL', maxEra: 'RENAISSANCE' });

  const econAfter = await adapter.get<{ focusCoins: number }>(STORAGE_KEYS.ECONOMY);
  assert.equal(econAfter?.focusCoins, expectedCoins);
});

test('P8.24: extensionClient mock matches SW cap behavior for Era 1->6 pass and Era 7 block', async () => {
  setMockEraAdvanceEnabledForTest(null);
  try {
    seedMockCivilizationForTest(
      createInitialCivilizationState(),
      { focusCoins: 200_000, totalXP: 600_000, level: 55 },
      15_000
    );

    const transitions = [
      ['STONE_AGE', 'BRONZE_AGE'],
      ['BRONZE_AGE', 'IRON_AGE'],
      ['IRON_AGE', 'CLASSICAL'],
      ['CLASSICAL', 'MEDIEVAL'],
      ['MEDIEVAL', 'RENAISSANCE'],
    ] as const;

    for (const [fromEra, targetEra] of transitions) {
      const res = await sendExtensionMessage({
        action: 'ADVANCE_ERA',
        payload: { fromEra, targetEra },
      });
      assert.equal(res.success, true, `Mock ${fromEra} -> ${targetEra} failed: ${res.error}`);
    }

    const statusRes = await sendExtensionMessage<{
      currentEra: string;
      nextEra: string | null;
      cappedByRelease?: boolean;
      releaseMaxEra?: string;
      eligible: boolean;
      feeCoins: number;
    }>({ action: 'GET_ERA_ADVANCE_STATUS' });
    assert.equal(statusRes.success, true);
    assert.equal(statusRes.data?.currentEra, 'RENAISSANCE');
    // INDUSTRIAL is implemented in P-Era7-1 while RELEASE_MAX_ERA stays 'RENAISSANCE'
    assert.equal(statusRes.data?.nextEra, 'INDUSTRIAL');
    assert.equal(statusRes.data?.cappedByRelease, true);
    assert.equal(statusRes.data?.releaseMaxEra, 'RENAISSANCE');
    assert.equal(statusRes.data?.eligible, false);
    assert.equal(statusRes.data?.feeCoins, 0);

    const blocked = await sendExtensionMessage({
      action: 'ADVANCE_ERA',
      payload: { fromEra: 'RENAISSANCE', targetEra: 'INDUSTRIAL' },
    });
    assert.equal(blocked.success, false);
    assert.equal(blocked.errorCode, 'ERA_NOT_AVAILABLE_YET');
    assert.deepEqual(blocked.errorParams, { targetEra: 'INDUSTRIAL', maxEra: 'RENAISSANCE' });

    // Confirm uncapped mock override bypasses release cap (advances to INDUSTRIAL; ELECTRIC hits unimplemented check)
    setMockEraAdvanceEnabledForTest(true);
    const uncappedRes = await sendExtensionMessage({
      action: 'ADVANCE_ERA',
      payload: { fromEra: 'RENAISSANCE', targetEra: 'INDUSTRIAL' },
    });
    assert.equal(uncappedRes.success, true);

    const elecBlocked = await sendExtensionMessage({
      action: 'ADVANCE_ERA',
      payload: { fromEra: 'INDUSTRIAL', targetEra: 'ELECTRIC' },
    });
    assert.equal(elecBlocked.success, false);
    assert.notEqual(elecBlocked.errorCode, 'ERA_NOT_AVAILABLE_YET');
    assert.equal(elecBlocked.errorCode, 'ERA_TARGET_INVALID');
  } finally {
    setMockEraAdvanceEnabledForTest(null);
  }
});

test('P8.24: sprite lookup resolves real non-placeholder Stardew V2 sprites for all 65 Era 1-6 bands', () => {
  let totalBands = 0;
  let placeholderCount = 0;
  let missingSpriteCount = 0;
  for (const def of ALL_BUILDING_DEFINITIONS) {
    const resolved = getAllBuildingSpritesForLine(def.id);
    totalBands += resolved.length;
    for (const band of resolved) {
      if (band.isPlaceholder) placeholderCount += 1;
      if (!band.sprite) missingSpriteCount += 1;
    }
  }
  assert.equal(totalBands, 83);
  assert.equal(totalBands - placeholderCount, 65);
  assert.equal(placeholderCount, 18);
  assert.equal(missingSpriteCount, 0);
});

test('P8.24: Era 6 backup export -> clear -> import round-trips graphics settings and pre-P8.20 saves default cleanly', async () => {
  const sourceAdapter = new MemoryStorageAdapter();
  const renaissanceCiv = {
    ...createInitialCivilizationState(),
    era: 'RENAISSANCE' as const,
  };
  await sourceAdapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: CURRENT_SCHEMA_VERSION,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 12345.5, totalXP: 99000, level: 30 },
    [STORAGE_KEYS.PROFILES]: [
      {
        id: 'p1',
        name: 'Default',
        allowedDomains: ['wikipedia.org'],
        isDefault: true,
        createdAt: 1000,
        updatedAt: 1000,
      },
    ],
    [STORAGE_KEYS.ACTIVE_PROFILE_ID]: 'p1',
    [STORAGE_KEYS.DAILY_STATS]: {},
    [STORAGE_KEYS.SETTINGS]: {
      soundEnabled: false,
      notificationsEnabled: true,
      language: 'vi',
      chimeEnabled: true,
      themeMode: 'dark',
      graphics: {
        preset: 'custom',
        effects: {
          shadows: 'simple',
          sky: 'full',
          mapAtmosphere: 'simple',
          buildingAnimation: 'full',
        },
        autoQuality: false,
        skyClockSpeed: 4,
      },
    },
    [STORAGE_KEYS.CIVILIZATION]: renaissanceCiv,
    [STORAGE_KEYS.QUESTS]: {
      schemaVersion: 2,
      salt: 's1',
      dailyPeriodKey: '2026-12-23',
      weeklyPeriodKey: '2026-W52',
      dailyQuests: [],
      weeklyQuests: [],
    },
    [STORAGE_KEYS.AWARDS]: {
      schemaVersion: 1,
      unlocked: {},
      seen: {},
      counters: {
        sessionsCompleted: 10,
        buildingsBuilt: 5,
        villagersRecruited: 3,
        perfectDays: 2,
        longestStreakDays: 7,
      },
    },
    [STORAGE_KEYS.SKY_CLOCK]: {
      version: 2,
      accumulatedMs: 720_000,
      lastReconciledAt: 5000,
      lastSeenAt: 5000,
    },
    [STORAGE_KEYS.TUTORIAL]: {
      v: 1,
      status: 'done',
      mode: 'onboarding',
      stepId: 'c4_awards_settings',
      updatedAt: 5000,
    },
  });

  const sourceBackup = new BackupCoordinator(new StorageManager(sourceAdapter), {
    getAppVersion: () => '1.0.0-beta.2',
    onPostRestoreReinit: async () => undefined,
  });
  const exported = await sourceBackup.exportSave(new Date('2026-12-23T12:00:00Z'));

  // Import into a clean cleared storage
  const targetAdapter = new MemoryStorageAdapter();
  const targetBackup = new BackupCoordinator(new StorageManager(targetAdapter), {
    getAppVersion: () => '1.0.0-beta.2',
    onPostRestoreReinit: async () => undefined,
  });
  const importRes = await targetBackup.importSave(exported.json);
  assert.equal(importRes.currentSchemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(importRes.hasUndoSnapshot, true);
  const restoredCiv = await targetAdapter.get<{ era: string }>(STORAGE_KEYS.CIVILIZATION);
  const restoredSettings = await targetAdapter.get<{
    graphics?: {
      preset: string;
      skyClockSpeed?: number;
      effects: Record<string, string>;
      autoQuality: boolean;
    };
  }>(STORAGE_KEYS.SETTINGS);
  const restoredSky = await targetAdapter.get<{ version: number; accumulatedMs: number }>(
    STORAGE_KEYS.SKY_CLOCK
  );
  assert.equal(restoredCiv?.era, 'RENAISSANCE');
  assert.equal(restoredSky?.version, 2);
  assert.equal(restoredSky?.accumulatedMs, 720_000);
  assert.equal(restoredSettings?.graphics?.skyClockSpeed, 4);
  assert.equal(restoredSettings?.graphics?.effects.buildingAnimation, 'full');
  assert.equal(restoredSettings?.graphics?.effects.mapAtmosphere, 'simple');
  assert.equal(restoredSettings?.graphics?.autoQuality, false);

  // Verify pre-P8.20 save (missing graphics) defaults safely with zero schema bump
  const legacyGraphics = sanitizeGraphicsSettings(undefined);
  assert.equal(legacyGraphics.preset, 'medium');
  assert.equal(legacyGraphics.skyClockSpeed, 1);
  assert.equal(legacyGraphics.effects.buildingAnimation, 'full');
  assert.equal(legacyGraphics.effects.mapAtmosphere, 'full');

  const validated = validateCivilizationState(sanitizeCivilizationState(renaissanceCiv)!);
  assert.equal(validated.isValid, true);
});

test('P8.24: EraAdvanceModal transitions copy cleanly for CLASSICAL (unlocked) and RENAISSANCE (capped)', () => {
  const classicalSuccess = renderToStaticMarkup(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'CLASSICAL',
        status: {
          enabled: true,
          currentEra: 'CLASSICAL',
          nextEra: 'MEDIEVAL',
          eligible: false,
          feeCoins: 18500,
          cappedByRelease: false,
          releaseMaxEra: 'RENAISSANCE',
          checks: [
            { id: 'total_focus_minutes', current: 2500, required: 4200, met: false },
          ],
        },
        onClose: () => undefined,
        onAdvanceEra: async () => undefined,
      })
    )
  );
  assert.ok(!classicalSuccess.includes('data-testid="era-beta-cap-view"'));
  assert.ok(classicalSuccess.includes('data-testid="era-advance-step1-btn"'));

  const renaissanceStatusView = renderToStaticMarkup(
    React.createElement(
      I18nProvider,
      { locale: 'vi' },
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'RENAISSANCE',
        status: {
          enabled: true,
          currentEra: 'RENAISSANCE',
          nextEra: null,
          eligible: false,
          feeCoins: 0,
          cappedByRelease: false,
          releaseMaxEra: 'RENAISSANCE',
          checks: [],
        },
        onClose: () => undefined,
        onAdvanceEra: async () => undefined,
      })
    )
  );
  assert.ok(renaissanceStatusView.includes('data-testid="era-already-advanced-view"'));
  assert.ok(!renaissanceStatusView.includes('data-testid="era-advance-confirm-btn"'));
  assert.ok(!renaissanceStatusView.includes('58.000'));
  assert.match(renaissanceStatusView, /Phục Hưng/i);
});
