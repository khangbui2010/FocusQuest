import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ERA_ADVANCE_ENABLED,
  ERA_ADVANCE_UNCAPPED,
  RELEASE_MAX_ERA,
} from '../../src/core/civilization/constants.ts';
import {
  ERA_ADVANCE_FEE_DATA,
  isEraImplemented,
} from '../../src/core/civilization/eraRules.ts';
import {
  createInitialCivilizationState,
  sanitizeCivilizationState,
  validateCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { CivilizationCoordinator } from '../../src/background/civilizationCoordinator.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { MessageHandler } from '../../src/background/messageHandler.ts';
import { IAlarmsAdapter } from '../../src/chrome/alarmsAdapter.ts';
import { INotificationsAdapter } from '../../src/chrome/notificationsAdapter.ts';
import { IBadgeAdapter } from '../../src/chrome/badgeAdapter.ts';
import { IDNRAdapter } from '../../src/chrome/dnrAdapter.ts';
import { ITabsAdapter } from '../../src/chrome/tabsAdapter.ts';
import { CURRENT_SCHEMA_VERSION } from '../../src/storage/migrations/migrationRunner.ts';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { EraAdvanceModal } from '../../src/ui/components/civilization/EraAdvanceModal.tsx';
import { localizeErrorMessage } from '../../src/i18n/errorTranslator.ts';

function createMessageHarness(options?: { allowEraAdvance?: boolean }) {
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

test('P8.18 Part A (updated P8.24): production enables Era advance capped at RENAISSANCE with unchanged fee/minute tables', () => {
  assert.equal(ERA_ADVANCE_ENABLED, true);
  assert.equal(RELEASE_MAX_ERA, 'RENAISSANCE');
  assert.equal(ERA_ADVANCE_UNCAPPED, process.env.VITE_ERA_ADVANCE === 'true');

  assert.equal(ERA_ADVANCE_FEE_DATA.STONE_AGE?.feeCoins, 1550);
  assert.equal(ERA_ADVANCE_FEE_DATA.STONE_AGE?.minTotalFocusMinutes, 420);
  assert.equal(ERA_ADVANCE_FEE_DATA.BRONZE_AGE?.feeCoins, 4700);
  assert.equal(ERA_ADVANCE_FEE_DATA.BRONZE_AGE?.minTotalFocusMinutes, 1140);
  assert.equal(ERA_ADVANCE_FEE_DATA.IRON_AGE?.feeCoins, 10400);
  assert.equal(ERA_ADVANCE_FEE_DATA.IRON_AGE?.minTotalFocusMinutes, 2340);
  assert.equal(ERA_ADVANCE_FEE_DATA.CLASSICAL?.feeCoins, 18500);
  assert.equal(ERA_ADVANCE_FEE_DATA.CLASSICAL?.minTotalFocusMinutes, 4200);
  assert.equal(ERA_ADVANCE_FEE_DATA.MEDIEVAL?.feeCoins, 32000);
  assert.equal(ERA_ADVANCE_FEE_DATA.MEDIEVAL?.minTotalFocusMinutes, 6780);
  assert.equal(ERA_ADVANCE_FEE_DATA.RENAISSANCE?.feeCoins, 58000);
  assert.equal(ERA_ADVANCE_FEE_DATA.RENAISSANCE?.minTotalFocusMinutes, 10200);
});

test('P8.18 Part A (updated P8.24): production allows Stone -> ... -> Renaissance and rejects Renaissance -> Industrial via SW', async () => {
  const { adapter, handler } = createMessageHarness();
  await adapter.set(STORAGE_KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION);
  await adapter.set(STORAGE_KEYS.CIVILIZATION, createInitialCivilizationState());
  await adapter.set(STORAGE_KEYS.ECONOMY, { focusCoins: 200_000, totalXP: 500_000, level: 50 });
  await adapter.set(STORAGE_KEYS.DAILY_STATS, {
    '2026-12-01': {
      date: '2026-12-01',
      totalFocusMinutes: 20_000,
      completedFocusMinutes: 20_000,
      completedSessions: 300,
      abandonedSessions: 0,
      coinsEarned: 200_000,
      xpEarned: 500_000,
    },
  });

  for (const [fromEra, targetEra] of [
    ['STONE_AGE', 'BRONZE_AGE'],
    ['BRONZE_AGE', 'IRON_AGE'],
    ['IRON_AGE', 'CLASSICAL'],
    ['CLASSICAL', 'MEDIEVAL'],
    ['MEDIEVAL', 'RENAISSANCE'],
  ] as const) {
    const res = await handler.handleMessage({
      action: 'ADVANCE_ERA',
      payload: { fromEra, targetEra },
    });
    assert.equal(res.success, true, `Expected ${fromEra} -> ${targetEra} to succeed`);
  }

  const economyBeforeReject = await adapter.get<{ focusCoins: number }>(STORAGE_KEYS.ECONOMY);
  const statusRes = await handler.handleMessage({ action: 'GET_ERA_ADVANCE_STATUS' });
  assert.equal(statusRes.success, true);
  const status = statusRes.data as {
    currentEra: string;
    nextEra: string | null;
    eligible: boolean;
    feeCoins: number;
    cappedByRelease?: boolean;
    releaseMaxEra?: string;
    checks: readonly { id: string }[];
  };
  assert.equal(status.currentEra, 'RENAISSANCE');
  // INDUSTRIAL is implemented in P-Era7-1 while RELEASE_MAX_ERA stays 'RENAISSANCE',
  // so status reports nextEra: 'INDUSTRIAL' with cappedByRelease: true and ADVANCE_ERA stays blocked.
  assert.equal(status.nextEra, 'INDUSTRIAL');
  assert.equal(status.cappedByRelease, true);
  assert.equal(status.releaseMaxEra, 'RENAISSANCE');
  assert.equal(status.eligible, false);
  assert.equal(status.feeCoins, 0);
  assert.equal(
    status.checks.some((c) => c.id === 'fee_coins'),
    false,
    'fee_coins check must be omitted at RENAISSANCE'
  );

  // Direct SW ADVANCE_ERA call beyond RENAISSANCE must be rejected with zero mutation
  const blockedRes = await handler.handleMessage({
    action: 'ADVANCE_ERA',
    payload: { fromEra: 'RENAISSANCE', targetEra: 'INDUSTRIAL' },
  });
  assert.equal(blockedRes.success, false);
  assert.equal(blockedRes.errorCode, 'ERA_NOT_AVAILABLE_YET');
  assert.deepEqual(blockedRes.errorParams, { targetEra: 'INDUSTRIAL', maxEra: 'RENAISSANCE' });

  const economyAfterReject = await adapter.get<{ focusCoins: number }>(STORAGE_KEYS.ECONOMY);
  const civAfterReject = await adapter.get<{ era: string }>(STORAGE_KEYS.CIVILIZATION);
  assert.equal(economyAfterReject?.focusCoins, economyBeforeReject?.focusCoins);
  assert.equal(civAfterReject?.era, 'RENAISSANCE');

  // Verify EN/VI localized error strings exist
  assert.match(
    localizeErrorMessage('en', '', 'ERA_NOT_AVAILABLE_YET', { targetEra: 'INDUSTRIAL' }),
    /beta/i
  );
  assert.match(
    localizeErrorMessage('vi', '', 'ERA_NOT_AVAILABLE_YET', { targetEra: 'INDUSTRIAL' }),
    /beta/i
  );
});

test('P8.18 Part A (updated P8.24): QA uncapped mode (allowEraAdvance: true) bypasses release cap (reaches unimplemented check for INDUSTRIAL)', async () => {
  const { adapter, handler } = createMessageHarness({ allowEraAdvance: true });
  await adapter.set(STORAGE_KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION);
  await adapter.set(STORAGE_KEYS.CIVILIZATION, {
    ...createInitialCivilizationState(),
    era: 'CLASSICAL',
  });
  await adapter.set(STORAGE_KEYS.ECONOMY, { focusCoins: 200_000, totalXP: 500_000, level: 50 });
  await adapter.set(STORAGE_KEYS.DAILY_STATS, {
    '2026-12-01': {
      date: '2026-12-01',
      totalFocusMinutes: 20_000,
      completedFocusMinutes: 20_000,
      completedSessions: 300,
      abandonedSessions: 0,
      coinsEarned: 200_000,
      xpEarned: 500_000,
    },
  });

  const advMedieval = await handler.handleMessage({
    action: 'ADVANCE_ERA',
    payload: { fromEra: 'CLASSICAL', targetEra: 'MEDIEVAL' },
  });
  assert.equal(advMedieval.success, true);

  const advRen = await handler.handleMessage({
    action: 'ADVANCE_ERA',
    payload: { fromEra: 'MEDIEVAL', targetEra: 'RENAISSANCE' },
  });
  assert.equal(advRen.success, true);

  // Beyond RENAISSANCE in uncapped mode, release cap is bypassed and INDUSTRIAL succeeds;
  // ELECTRIC remains unimplemented and is blocked by ERA_TARGET_INVALID.
  const advInd = await handler.handleMessage({
    action: 'ADVANCE_ERA',
    payload: { fromEra: 'RENAISSANCE', targetEra: 'INDUSTRIAL' },
  });
  assert.equal(advInd.success, true);

  const advElec = await handler.handleMessage({
    action: 'ADVANCE_ERA',
    payload: { fromEra: 'INDUSTRIAL', targetEra: 'ELECTRIC' },
  });
  assert.equal(advElec.success, false);
  assert.notEqual(advElec.errorCode, 'ERA_NOT_AVAILABLE_YET');
  assert.equal(advElec.errorCode, 'ERA_TARGET_INVALID');
});

test('P8.18 Part A: existing Medieval/Renaissance saves remain playable in production build', async () => {
  assert.equal(isEraImplemented('MEDIEVAL'), true);
  assert.equal(isEraImplemented('RENAISSANCE'), true);

  const renaissanceState = {
    ...createInitialCivilizationState(),
    era: 'RENAISSANCE' as const,
  };
  const sanitized = sanitizeCivilizationState(renaissanceState);
  assert.ok(sanitized);
  assert.equal(sanitized.era, 'RENAISSANCE');
  assert.equal(validateCivilizationState(sanitized).isValid, true);

  const { adapter, handler } = createMessageHarness();
  await adapter.set(STORAGE_KEYS.CIVILIZATION, renaissanceState);
  const civRes = await handler.handleMessage({ action: 'GET_CIVILIZATION_STATE' });
  assert.equal(civRes.success, true);
  assert.equal((civRes.data as { era: string }).era, 'RENAISSANCE');
});

test('P8.18 Part A (updated P8.24): EraAdvanceModal EN/VI at Renaissance capped shows beta limit without confirm button or fee numbers', () => {
  for (const locale of ['en', 'vi'] as const) {
    const html = renderToStaticMarkup(
      React.createElement(
        I18nProvider,
        { locale },
        React.createElement(EraAdvanceModal, {
          isOpen: true,
          currentEra: 'RENAISSANCE',
          status: {
            enabled: true,
            currentEra: 'RENAISSANCE',
            nextEra: 'INDUSTRIAL',
            eligible: false,
            feeCoins: 0,
            cappedByRelease: true,
            releaseMaxEra: 'RENAISSANCE',
            checks: [
              { id: 'total_focus_minutes', current: 8000, required: 10200, met: false },
            ],
          },
          onClose: () => undefined,
          onAdvanceEra: async () => undefined,
        })
      )
    );
    assert.ok(html.includes('data-testid="era-beta-cap-view"'));
    assert.ok(!html.includes('data-testid="era-advance-step1-btn"'));
    assert.ok(!html.includes('data-testid="era-advance-confirm-btn"'));
    assert.ok(!html.includes('58,000'));
    assert.ok(!html.includes('58.000'));
    assert.match(html, locale === 'en' ? /Renaissance/i : /Phục Hưng/i);
    assert.match(html, /beta/i);
  }
});
