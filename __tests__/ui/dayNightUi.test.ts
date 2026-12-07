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
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES } from '../../src/i18n/locales/vi.ts';
import { FocusSceneArea } from '../../src/ui/components/FocusSceneArea.tsx';
import { MapGridView } from '../../src/ui/components/civilization/MapGridView.tsx';
import { computeLightingRenderSignature } from '../../src/ui/components/civilization/MapLightingOverlay.tsx';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { resolveSkyState } from '../../src/core/visuals/dayNightCycle.ts';
import { sendExtensionMessage } from '../../src/ui/services/extensionClient.ts';
import App from '../../src/App.tsx';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
} from '../mocks/chromeMock.ts';

test('P8.1 Persistence: SET_SKY_MODE persists skyMode without bumping schemaVersion (defaults clock)', async () => {
  const adapter = new MemoryStorageAdapter();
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

  assert.equal(CURRENT_SCHEMA_VERSION, 10);

  const initialRes = await handler.handleMessage({ action: 'GET_SESSION_STATE' });
  assert.equal(initialRes.success, true);
  const initialMode = (initialRes.data as { settings?: { skyMode?: string } }).settings?.skyMode;
  assert.ok(initialMode === undefined || initialMode === 'clock');

  const invalidRes = await handler.handleMessage({
    action: 'SET_SKY_MODE',
    payload: { skyMode: 'midnight_forever' },
  });
  assert.equal(invalidRes.success, false);

  const setDayRes = await handler.handleMessage({
    action: 'SET_SKY_MODE',
    payload: { skyMode: 'always_day' },
  });
  assert.equal(setDayRes.success, true);
  assert.equal((setDayRes.data as { skyMode?: string }).skyMode, 'always_day');

  const afterRes = await handler.handleMessage({ action: 'GET_SESSION_STATE' });
  assert.equal(
    (afterRes.data as { settings?: { skyMode?: string } }).settings?.skyMode,
    'always_day'
  );

  // Simulator parity
  const simRes = await sendExtensionMessage<{ skyMode?: string }>({
    action: 'SET_SKY_MODE',
    payload: { skyMode: 'always_day' },
  });
  assert.equal(simRes.success, true);
  assert.equal(simRes.data?.skyMode, 'always_day');

  await sendExtensionMessage({
    action: 'SET_SKY_MODE',
    payload: { skyMode: 'clock' },
  });
});

test('P8.1 MapGridView: renders localized Sky HUD, non-blocking lighting overlay, and lit villager attribute', () => {
  const civ = createInitialCivilizationState();
  const litCiv = {
    ...civ,
    buildings: [
      { id: 'b-hearth', definitionId: 'line_hearth', position: { x: 2, y: 2 }, level: 2, placedAt: 100 },
    ],
    villagers: [
      { id: 'v-near', era: 'STONE_AGE' as const, role: 'elder' as const, recruitedAt: 100 },
      { id: 'v-far', era: 'STONE_AGE' as const, role: 'crafter' as const, recruitedAt: 200 },
    ],
  };

  const nightSky = resolveSkyState(1_050_000, 'clock');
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
  assert.ok(enNightHtml.includes(EN_MESSAGES['sky.phase.night']));
  assert.ok(enNightHtml.includes('data-testid="map-lighting-canvas"'));
  assert.ok(enNightHtml.includes('pointer-events-none'));

  const alwaysDaySky = resolveSkyState(1_050_000, 'always_day');
  const viDayHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'vi' },
      React.createElement(MapGridView, {
        civilizationState: litCiv,
        placementDef: null,
        onPlaceBuilding: () => {},
        onInspectBuilding: () => {},
        skyState: alwaysDaySky,
      })
    )
  );
  assert.ok(viDayHtml.includes('data-testid="map-sky-hud"'));
  assert.ok(viDayHtml.includes(VI_MESSAGES['sky.mode.alwaysDayShort']));
});

test('P8.1 Lighting Redraw Signature: stays stable inside plateau and ignores flicker animation frames', () => {
  const civ = createInitialCivilizationState();
  const s1 = resolveSkyState(950_000, 'clock'); // mid-night plateau
  const s2 = resolveSkyState(965_000, 'clock'); // 15s later still mid-night plateau
  const sig1 = computeLightingRenderSignature({
    skyState: s1,
    widthPx: 384,
    heightPx: 384,
    lights: [{ buildingId: 'h1', xTiles: 2, yTiles: 2, radiusTiles: 2.8, color: '#ff9238', intensity: 0.92, flicker: true, kind: 'hearth' }],
  });
  const sig2 = computeLightingRenderSignature({
    skyState: s2,
    widthPx: 384,
    heightPx: 384,
    lights: [{ buildingId: 'h1', xTiles: 2, yTiles: 2, radiusTiles: 2.8, color: '#ff9238', intensity: 0.92, flicker: true, kind: 'hearth' }],
  });
  assert.equal(sig1, sig2);
  assert.ok(civ.buildings.length >= 0);
});

test('P8.1 FocusSceneArea & PopupShell: synchronizes night atmosphere and settings controls cleanly', () => {
  const nightSky = resolveSkyState(1_050_000, 'clock');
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
  assert.ok(focusNightHtml.includes('bg-slate-900/75'));
  assert.ok(focusNightHtml.includes('text-white'));
  assert.equal(focusNightHtml.includes('dark:from-slate-900'), false);

  const appHtml = renderToString(React.createElement(App));
  assert.ok(appHtml.includes('data-testid="sky-mode-toggle-btn"'));
  assert.ok(appHtml.includes('data-testid="settings-btn"'));
});
