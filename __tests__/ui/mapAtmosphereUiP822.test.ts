import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { GAME_MINUTE_MS, resolveSkyState } from '../../src/core/visuals/dayNightCycle.ts';
import { MapGridView } from '../../src/ui/components/civilization/MapGridView.tsx';
import { MapAtmosphereOverlay } from '../../src/ui/components/graphics/MapAtmosphereOverlay.tsx';
import { SettingsModal } from '../../src/ui/components/SettingsModal.tsx';
import { DEFAULT_GRAPHICS_SETTINGS } from '../../src/core/graphics/graphicsSettings.ts';

test('P8.22 MapAtmosphereOverlay: off renders 0 canvases; simple/full render pointer-events-none z-[810]', () => {
  const sky = resolveSkyState(22 * 60 * GAME_MINUTE_MS);

  const offHtml = renderToString(
    React.createElement(MapAtmosphereOverlay, {
      skyState: sky,
      level: 'off',
      widthPx: 640,
      heightPx: 480,
      cellSize: 32,
      renderMinX: 0,
      renderMinY: 0,
      renderWidthTiles: 20,
      renderHeightTiles: 15,
      lights: [],
      buildingBoxes: [],
      vegetationAnchors: [],
    })
  );
  assert.equal(offHtml, '');

  const fullHtml = renderToString(
    React.createElement(MapAtmosphereOverlay, {
      skyState: sky,
      level: 'full',
      widthPx: 640,
      heightPx: 480,
      cellSize: 32,
      renderMinX: 0,
      renderMinY: 0,
      renderWidthTiles: 20,
      renderHeightTiles: 15,
      lights: [],
      buildingBoxes: [],
      vegetationAnchors: [],
    })
  );
  assert.ok(fullHtml.includes('data-testid="map-atmosphere-overlay"'));
  assert.ok(fullHtml.includes('data-atmosphere-level="full"'));
  assert.ok(fullHtml.includes('data-atmosphere-backend="canvas2d"'));
  assert.ok(fullHtml.includes('pointer-events-none'));
  assert.ok(fullHtml.includes('z-[810]'));
});

test('P8.22 MapGridView: renders MapAtmosphereOverlay after MapLightingOverlay and leaves off clean', () => {
  const civ = createInitialCivilizationState();
  const nightSky = resolveSkyState(22 * 60 * GAME_MINUTE_MS);

  const onHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(MapGridView, {
        civilizationState: civ,
        placementDef: null,
        onPlaceBuilding: () => {},
        onInspectBuilding: () => {},
        skyState: nightSky,
        mapAtmosphereLevel: 'simple',
      })
    )
  );
  const lightingIdx = onHtml.indexOf('data-testid="map-lighting-canvas"');
  const atmoIdx = onHtml.indexOf('data-testid="map-atmosphere-overlay"');
  assert.ok(lightingIdx >= 0, 'MapLightingOverlay must stay present');
  assert.ok(atmoIdx > lightingIdx, 'MapAtmosphereOverlay must mount after MapLightingOverlay');
  assert.ok(onHtml.includes('data-atmosphere-level="simple"'));

  const offHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(MapGridView, {
        civilizationState: civ,
        placementDef: null,
        onPlaceBuilding: () => {},
        onInspectBuilding: () => {},
        skyState: nightSky,
        mapAtmosphereLevel: 'off',
      })
    )
  );
  assert.equal(offHtml.includes('data-testid="map-atmosphere-overlay"'), false);
  assert.ok(offHtml.includes('data-testid="map-lighting-canvas"'));
});

test('P8.22 SettingsModal: renders mapAtmosphere row and Game time speed selector in EN & VI', () => {
  for (const locale of ['en', 'vi'] as const) {
    const html = renderToString(
      React.createElement(
        I18nProvider,
        { locale },
        React.createElement(SettingsModal, {
          isOpen: true,
          onClose: () => {},
          chimeEnabled: true,
          onToggleChime: () => {},
          graphicsSettings: DEFAULT_GRAPHICS_SETTINGS,
          autoReducedAtmosphereLevel: 'simple',
        })
      )
    );
    assert.ok(html.includes('data-testid="settings-graphics-effect-mapAtmosphere"'));
    assert.ok(html.includes('data-testid="settings-graphics-atmosphere-auto-reduced-notice"'));
    assert.ok(html.includes('data-testid="settings-graphics-clock-speed"'));
    assert.ok(html.includes('data-testid="settings-graphics-clock-speed-0_5-btn"'));
    assert.ok(html.includes('data-testid="settings-graphics-clock-speed-1-btn"'));
    assert.ok(html.includes('data-testid="settings-graphics-clock-speed-2-btn"'));
    assert.ok(html.includes('data-testid="settings-graphics-clock-speed-4-btn"'));
    assert.ok(html.includes('data-testid="settings-graphics-clock-speed-8-btn"'));
    if (locale === 'vi') {
      assert.ok(html.includes('Thời gian trong game'));
      assert.ok(html.includes('Chỉ để ngắm'));
    } else {
      assert.ok(html.includes('Game time'));
      assert.ok(html.includes('Visual only'));
    }
  }
});
