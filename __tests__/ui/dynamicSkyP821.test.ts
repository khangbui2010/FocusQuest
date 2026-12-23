import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import {
  DAY_CYCLE_DURATION_MS,
  GAME_MINUTES_PER_DAY,
  resolveSkyState,
} from '../../src/core/visuals/dayNightCycle.ts';
import { FocusSceneArea } from '../../src/ui/components/FocusSceneArea.tsx';
import { DynamicSkyBackdrop } from '../../src/ui/components/graphics/DynamicSkyBackdrop.tsx';
import { SettingsModal } from '../../src/ui/components/SettingsModal.tsx';
import {
  DEFAULT_GRAPHICS_SETTINGS,
  applyGraphicsPreset,
} from '../../src/core/graphics/graphicsSettings.ts';

function skyAt(minutes: number) {
  return resolveSkyState((minutes / GAME_MINUTES_PER_DAY) * DAY_CYCLE_DURATION_MS);
}

test('P8.21 FocusSceneArea: sky=off renders 0 canvases and preserves CSS gradient + static SVG sun', () => {
  const html = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(FocusSceneArea, {
        era: 'STONE_AGE',
        sceneState: 'working',
        statusLabel: 'FOCUSING',
        chimeEnabled: true,
        onToggleChime: () => {},
        chimeAriaLabel: 'Toggle chime',
        chimeTitle: 'Chime',
        skyState: skyAt(23 * 60),
        skyLevel: 'off',
      })
    )
  );
  assert.equal(html.includes('data-testid="focus-scene-sky-canvas"'), false, 'sky=off must create 0 sky shader canvas elements');
  assert.ok(html.includes('data-testid="focus-scene-ground"'), 'sky=off still renders static P8.21b pixel-art ground');
  assert.ok(html.includes('data-sky-level="off"'));
  assert.ok(html.includes('data-sky-backend="css"'));
  assert.ok(html.includes('data-testid="focus-scene-sky-backdrop"'));
  assert.ok(html.includes('data-testid="focus-scene-sky-scrim"'));
  assert.ok(html.includes('data-testid="focus-scene-status-chip"'));
  assert.ok(html.includes('cx="272"'), 'Static SVG sun stays when sky=off');
});

test('P8.21 FocusSceneArea: sky=simple renders Canvas 2D fallback and hides duplicate static sun/clouds', () => {
  const html = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'vi' },
      React.createElement(FocusSceneArea, {
        era: 'STONE_AGE',
        sceneState: 'working',
        statusLabel: 'TẬP TRUNG',
        chimeEnabled: true,
        onToggleChime: () => {},
        chimeAriaLabel: 'Toggle chime',
        chimeTitle: 'Chime',
        skyState: skyAt(12 * 60),
        skyLevel: 'simple',
      })
    )
  );
  assert.ok(html.includes('<canvas'));
  assert.ok(html.includes('data-sky-level="simple"'));
  assert.ok(html.includes('data-sky-backend="canvas2d"'));
  assert.equal(html.includes('cx="272"'), false, 'Duplicate SVG sun hidden when Canvas 2D sky is active');
  assert.ok(html.includes('data-testid="focus-scene-ground"'), 'P8.21b pixel-art ground stays intact');
  assert.ok(html.includes('z-10 flex items-center justify-between'), 'Overlay chips stay at z-10');
});

test('P8.21 FocusSceneArea: sky=full renders WebGL2 overlay cleanly in SSR with reducedMotion and paused/resting states', () => {
  for (const sceneState of ['working', 'paused', 'resting'] as const) {
    const html = renderToString(
      React.createElement(
        I18nProvider,
        { locale: 'en' },
        React.createElement(FocusSceneArea, {
          era: 'STONE_AGE',
          sceneState,
          statusLabel: sceneState.toUpperCase(),
          chimeEnabled: false,
          onToggleChime: () => {},
          chimeAriaLabel: 'Chime',
          chimeTitle: 'Chime',
          skyState: skyAt(18 * 60),
          skyLevel: 'full',
          reducedMotion: sceneState === 'paused',
        })
      )
    );
    assert.ok(html.includes('data-testid="focus-scene-sky-canvas"'));
    assert.ok(html.includes('data-sky-backend="webgl2"'));
    assert.ok(html.includes(`data-scene-state="${sceneState}"`));
    assert.ok(html.includes('image-rendering:pixelated'));
    assert.ok(html.includes('data-testid="focus-scene-sky-backdrop"'));
  }
});

test('P8.21 DynamicSkyBackdrop: strictly maps off -> 0 canvas, simple -> canvas2d, full -> webgl2', () => {
  const sky = skyAt(12 * 60);
  const offHtml = renderToString(
    React.createElement(DynamicSkyBackdrop, { skyLevel: 'off', skyState: sky, sceneMood: 'working' })
  );
  assert.equal(offHtml, '');

  const simpleHtml = renderToString(
    React.createElement(DynamicSkyBackdrop, { skyLevel: 'simple', skyState: sky, sceneMood: 'working' })
  );
  assert.ok(simpleHtml.includes('data-sky-backend="canvas2d"'));

  const fullHtml = renderToString(
    React.createElement(DynamicSkyBackdrop, { skyLevel: 'full', skyState: sky, sceneMood: 'working' })
  );
  assert.ok(fullHtml.includes('data-sky-backend="webgl2"'));
});

test('P8.21 SettingsModal: renders sky effect row from GRAPHICS_EFFECTS registry and independent auto-reduced notice', () => {
  const html = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => {},
        chimeEnabled: true,
        onToggleChime: () => {},
        graphicsSettings: applyGraphicsPreset(DEFAULT_GRAPHICS_SETTINGS, 'medium'),
        autoReducedSkyLevel: 'simple',
        onRestoreAutoReducedSky: () => {},
      })
    )
  );
  assert.ok(html.includes('data-testid="settings-graphics-effect-shadows"'));
  assert.ok(html.includes('data-testid="settings-graphics-effect-sky"'));
  assert.ok(html.includes('data-testid="settings-graphics-sky-off-btn"'));
  assert.ok(html.includes('data-testid="settings-graphics-sky-simple-btn"'));
  assert.ok(html.includes('data-testid="settings-graphics-sky-full-btn"'));
  assert.ok(html.includes('data-testid="settings-graphics-sky-auto-reduced-notice"'));
  assert.ok(html.includes('data-testid="settings-graphics-sky-restore-btn"'));
});

test('P8.21 invariants: FocusSceneArea has zero Date.now(), map lighting/shadows untouched', () => {
  const focusSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/components/FocusSceneArea.tsx'),
    'utf8'
  );
  assert.equal(focusSrc.includes('Date.now'), false);

  const mapLightingSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/components/civilization/MapLightingOverlay.tsx'),
    'utf8'
  );
  const mapShadowsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/components/civilization/MapShadowsCanvas.tsx'),
    'utf8'
  );
  assert.equal(mapLightingSrc.includes('ShaderOverlay'), false);
  assert.equal(mapShadowsSrc.includes('ShaderOverlay'), false);
  assert.equal(mapLightingSrc.includes('DynamicSkyBackdrop'), false);
  assert.equal(mapShadowsSrc.includes('DynamicSkyBackdrop'), false);
});
