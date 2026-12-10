import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { MessageHandler } from '../../src/background/messageHandler.ts';
import { CURRENT_SCHEMA_VERSION } from '../../src/storage/migrations/migrationRunner.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { FocusSceneArea } from '../../src/ui/components/FocusSceneArea.tsx';
import { MapGridView } from '../../src/ui/components/civilization/MapGridView.tsx';
import { computeLightingRenderSignature } from '../../src/ui/components/civilization/MapLightingOverlay.tsx';
import { SettingsModal } from '../../src/ui/components/SettingsModal.tsx';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import {
  DEFAULT_SKY_CLOCK_MS,
  gameMinutesToMs,
  resolveSkyState,
} from '../../src/core/visuals/dayNightCycle.ts';
import App from '../../src/App.tsx';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
} from '../mocks/chromeMock.ts';

test('P8.1b Legacy Settings & Schema: legacy skyMode is ignored cleanly without bumping schemaVersion (12)', async () => {
  const adapter = new MemoryStorageAdapter();
  await adapter.set(STORAGE_KEYS.SETTINGS, {
    soundEnabled: false,
    notificationsEnabled: true,
    skyMode: 'always_day',
  });
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const handler = new MessageHandler(
    new SessionCoordinator(
      storage,
      profileManager,
      new MockAlarmsAdapter(),
      new MockNotificationsAdapter(),
      new MockBadgeAdapter(),
      new BlockingCoordinator(new MockDNRAdapter())
    ),
    profileManager,
    storage
  );

  assert.equal(CURRENT_SCHEMA_VERSION, 12);

  const initialRes = await handler.handleMessage({ action: 'GET_SESSION_STATE' });
  assert.equal(initialRes.success, true);
  const settings = (initialRes.data as { settings?: Record<string, unknown> }).settings;
  assert.equal(settings?.skyMode, undefined);
});

test('P8.1b MapGridView: renders 24h HH:MM HUD without seconds or phase word and always renders lighting overlay', () => {
  const civ = createInitialCivilizationState();
  const litCiv = {
    ...civ,
    buildings: [
      { id: 'b-hearth', definitionId: 'line_hearth', position: { x: 2, y: 2 }, level: 2, placedAt: 100 },
    ],
    villagers: [
      { id: 'v-near', era: 'STONE_AGE' as const, role: 'elder' as const, recruitedAt: 100 },
    ],
  };

  // Default 08:00 daytime
  const daySky = resolveSkyState(DEFAULT_SKY_CLOCK_MS);
  const enDayHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(MapGridView, {
        civilizationState: litCiv,
        placementDef: null,
        onPlaceBuilding: () => {},
        onInspectBuilding: () => {},
        skyState: daySky,
      })
    )
  );
  assert.ok(enDayHtml.includes('data-testid="map-sky-hud"'));
  assert.ok(enDayHtml.includes('08:00'));
  assert.equal(enDayHtml.includes(EN_MESSAGES['sky.phase.morning']), false);
  assert.equal(/\d{2}:\d{2}:\d{2}/.test(enDayHtml), false);

  // Night 23:30
  const nightSky = resolveSkyState(gameMinutesToMs(23 * 60 + 30));
  const enNightHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(MapGridView, {
        civilizationState: litCiv,
        placementDef: null,
        onPlaceBuilding: () => {},
        onInspectBuilding: () => {},
        skyState: nightSky,
      })
    )
  );
  assert.ok(enNightHtml.includes('data-testid="map-sky-hud"'));
  assert.ok(enNightHtml.includes('23:30'));
  assert.equal(enNightHtml.includes(EN_MESSAGES['sky.phase.night']), false);
  assert.ok(enNightHtml.includes('data-testid="map-lighting-canvas"'));
  assert.equal(enNightHtml.includes('data-sky-mode'), false);
});

test('P8.1b Lighting Redraw Signature: stays stable inside plateau across midnight 23:59 -> 00:00', () => {
  const s1 = resolveSkyState(gameMinutesToMs(23 * 60 + 59));
  const s2 = resolveSkyState(gameMinutesToMs(0));
  const lights = [
    {
      buildingId: 'h1',
      xTiles: 2,
      yTiles: 2,
      radiusTiles: 2.8,
      color: '#ff9238',
      intensity: 0.92,
      flicker: true,
      kind: 'hearth' as const,
    },
  ];
  const sig1 = computeLightingRenderSignature({
    skyState: s1,
    widthPx: 384,
    heightPx: 384,
    lights,
  });
  const sig2 = computeLightingRenderSignature({
    skyState: s2,
    widthPx: 384,
    heightPx: 384,
    lights,
  });
  assert.equal(sig1, sig2);
});

test('P8.1b FocusSceneArea, SettingsModal & App: always day/night without always_day toggles', () => {
  const nightSky = resolveSkyState(gameMinutesToMs(23 * 60 + 30));
  const focusNightHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'vi' },
      React.createElement(FocusSceneArea, {
        era: 'STONE_AGE',
        sceneState: 'working',
        statusLabel: 'TẬP TRUNG',
        chimeEnabled: true,
        onToggleChime: () => {},
        chimeAriaLabel: 'Chime',
        chimeTitle: 'Chime',
        skyState: nightSky,
        civilizationState: {
          era: 'STONE_AGE',
          buildings: [
            { id: 'h1', definitionId: 'line_hearth', position: { x: 1, y: 1 }, level: 1, placedAt: 10 },
          ],
          villagers: [{ id: 'e1', era: 'STONE_AGE', role: 'elder', recruitedAt: 100 }],
        },
      })
    )
  );
  assert.ok(focusNightHtml.includes('data-sky-phase="night"'));
  assert.ok(focusNightHtml.includes('data-testid="focus-scene-sky-backdrop"'));
  assert.equal(focusNightHtml.includes('data-sky-mode'), false);

  const settingsHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => {},
        chimeEnabled: true,
        onToggleChime: () => {},
      })
    )
  );
  assert.equal(settingsHtml.includes('settings-sky-clock-btn'), false);
  assert.equal(settingsHtml.includes('settings-sky-always-day-btn'), false);

  const appHtml = renderToString(React.createElement(App));
  assert.equal(appHtml.includes('data-testid="sky-mode-toggle-btn"'), false);
  assert.ok(appHtml.includes('data-testid="settings-btn"'));
});
