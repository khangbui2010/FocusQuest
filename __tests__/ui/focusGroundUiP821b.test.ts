import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { FocusSceneArea } from '../../src/ui/components/FocusSceneArea.tsx';
import { GAME_MINUTE_MS, resolveSkyState } from '../../src/core/visuals/dayNightCycle.ts';
import type { CivilizationState } from '../../src/core/civilization/civilizationState.ts';

function makeWorkCiv(jobCount: number): Partial<CivilizationState> {
  const villagers = Array.from({ length: Math.max(1, jobCount) }, (_, idx) => ({
    id: `v-work-${idx}`,
    era: 'STONE_AGE' as const,
    role: idx % 2 === 0 ? ('woodworker' as const) : ('crafter' as const),
    recruitedAt: 100 + idx,
  }));

  const buildings =
    jobCount === 0
      ? [
          {
            id: 'b-camp',
            definitionId: 'stone_age_campfire',
            position: { x: 2, y: 2 },
            level: 1,
            placedAt: 100,
          },
        ]
      : [];

  const jobs = Array.from({ length: jobCount }, (_, idx) => ({
    id: `job-${idx}`,
    kind: 'expand' as const,
    status: 'ACTIVE' as const,
    origin: { x: 8 + idx, y: 0 },
    purchaseIndex: idx + 1,
    crewRequired: 1,
    totalSeconds: 3600,
    remainingSeconds: 1800 + idx * 60,
    paidCoins: 30,
    createdAt: 10 + idx,
  }));

  return {
    era: 'STONE_AGE',
    founderRole: 'woodworker',
    buildings,
    villagers,
    jobs,
  } as unknown as Partial<CivilizationState>;
}

test('P8.21b: FocusSceneArea renders pixel-art ground across 0-4 work scenes x 3 moods x 3 sky levels', () => {
  const noonSky = resolveSkyState(12 * 60 * GAME_MINUTE_MS);

  for (const jobCount of [0, 1, 2, 3, 4]) {
    const civ = makeWorkCiv(jobCount);
    for (const sceneState of ['working', 'paused', 'resting'] as const) {
      for (const skyLevel of ['off', 'simple', 'full'] as const) {
        const html = renderToString(
          React.createElement(FocusSceneArea, {
            era: 'STONE_AGE',
            sceneState,
            statusLabel: sceneState.toUpperCase(),
            chimeEnabled: true,
            onToggleChime: () => {},
            chimeAriaLabel: 'Toggle chime',
            chimeTitle: 'Chime',
            civilizationState: civ,
            skyState: noonSky,
            skyLevel,
          })
        );

        assert.ok(html.includes(`data-work-scenes="${jobCount}"`));
        assert.ok(html.includes(`data-scene-state="${sceneState}"`));
        assert.ok(html.includes(`data-sky-level="${skyLevel}"`));
        assert.ok(html.includes('data-testid="focus-scene-status-chip"'));
        assert.ok(html.includes('data-testid="chime-toggle-btn"'));

        if (jobCount === 0) {
          assert.ok(html.includes('data-testid="focus-scene-ground"'));
          assert.ok(html.includes('data-ground-grid="120x74"'));
          assert.ok(html.includes('data-testid="focus-scene-stage"'));
          // Exact building/villager positioning unchanged
          assert.ok(html.includes('data-testid="scene-building-stone_age_campfire"'));
          assert.ok(html.includes('data-testid="scene-villager-v-work-0"'));
        } else {
          assert.ok(html.includes('data-testid="focus-work-grid"'));
          assert.ok(html.includes(`data-work-count="${jobCount}"`));
          assert.ok(html.includes('data-ground-grid="90x55"'));
          for (let i = 0; i < jobCount; i++) {
            assert.ok(html.includes(`data-testid="focus-work-ground-job-${i}"`));
            assert.ok(html.includes(`data-testid="focus-work-subscene-job-${i}"`));
          }
        }

        // sky='off' still renders NO sky shader canvas, only pixel-art ground canvas
        if (skyLevel === 'off') {
          assert.ok(!html.includes('data-testid="focus-scene-sky-canvas"'));
        } else {
          assert.ok(html.includes('data-testid="focus-scene-sky-canvas"'));
        }
      }
    }
  }
});

test('P8.21b: forceSvgGroundFallback renders legacy SVG hills cleanly for 0-job and work subscenes', () => {
  const zeroHtml = renderToString(
    React.createElement(FocusSceneArea, {
      era: 'STONE_AGE',
      sceneState: 'working',
      statusLabel: 'FOCUSING',
      chimeEnabled: true,
      onToggleChime: () => {},
      chimeAriaLabel: 'Toggle chime',
      chimeTitle: 'Chime',
      civilizationState: makeWorkCiv(0),
      forceSvgGroundFallback: true,
    })
  );
  assert.ok(zeroHtml.includes('data-testid="focus-scene-ground-fallback"'));
  assert.ok(zeroHtml.includes('viewBox="0 0 360 220"'));
  assert.ok(!zeroHtml.includes('data-testid="focus-scene-ground"'));

  const workHtml = renderToString(
    React.createElement(FocusSceneArea, {
      era: 'STONE_AGE',
      sceneState: 'working',
      statusLabel: 'FOCUSING',
      chimeEnabled: true,
      onToggleChime: () => {},
      chimeAriaLabel: 'Toggle chime',
      chimeTitle: 'Chime',
      civilizationState: makeWorkCiv(2),
      forceSvgGroundFallback: true,
    })
  );
  assert.ok(workHtml.includes('data-testid="focus-work-ground-fallback-job-0"'));
  assert.ok(workHtml.includes('data-testid="focus-work-ground-fallback-job-1"'));
  assert.ok(workHtml.includes('viewBox="0 0 180 110"'));
});

test('P8.21b: ShaderOverlay, SkyFallbackCanvas, and FocusSceneArea enforce lifecycle hygiene and zero Date.now', () => {
  const shaderOverlaySrc = fs.readFileSync(
    path.resolve('src/ui/components/graphics/ShaderOverlay.tsx'),
    'utf8'
  );
  const fallbackSrc = fs.readFileSync(
    path.resolve('src/ui/components/graphics/SkyFallbackCanvas.tsx'),
    'utf8'
  );
  const focusSceneSrc = fs.readFileSync(
    path.resolve('src/ui/components/FocusSceneArea.tsx'),
    'utf8'
  );

  assert.ok(shaderOverlaySrc.includes('getSharedSkyTimeSeconds'), 'ShaderOverlay must use shared monotonic clock');
  assert.ok(shaderOverlaySrc.includes("WEBGL_lose_context"), 'ShaderOverlay must lose context on unmount');
  assert.ok(shaderOverlaySrc.includes('WEBGL_CONTEXT_RESTORE_GRACE_MS'), 'ShaderOverlay must delay fallback for restore recovery');
  assert.ok(shaderOverlaySrc.includes('catchUpTimer'), 'ShaderOverlay must schedule trailing catch-up draw in reducedMotion');

  assert.ok(fallbackSrc.includes('getSharedSkyTimeSeconds'), 'SkyFallbackCanvas must share monotonic clock');
  assert.ok(fallbackSrc.includes('catchUpTimer'), 'SkyFallbackCanvas must schedule trailing catch-up draw in reducedMotion');

  assert.ok(!focusSceneSrc.includes('Date.now'), 'FocusSceneArea must not call Date.now()');
  assert.ok(focusSceneSrc.includes('imageRendering') || fs.readFileSync(path.resolve('src/ui/components/graphics/FocusGroundCanvas.tsx'), 'utf8').includes("imageRendering: 'pixelated'"));
});
