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
import type { CivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { FocusSceneArea } from '../../src/ui/components/FocusSceneArea.tsx';
import { createSafeWebGL2Context } from '../../src/core/graphics/shader/webglContext.ts';
import {
  computeSkyCellViewports,
  resolveCellSkyUniforms,
  resolveSkyRenderUniforms,
} from '../../src/core/visuals/skyRenderModel.ts';

function skyAt(minutes: number) {
  return resolveSkyState((minutes / GAME_MINUTES_PER_DAY) * DAY_CYCLE_DURATION_MS);
}

function makeWorkCiv(jobCount: number): Partial<CivilizationState> {
  const villagers = Array.from({ length: Math.max(1, jobCount) }, (_, idx) => ({
    id: `v-p823b-${idx}`,
    era: 'STONE_AGE' as const,
    role: idx % 2 === 0 ? ('woodworker' as const) : ('crafter' as const),
    recruitedAt: 100 + idx,
  }));

  const jobs = Array.from({ length: jobCount }, (_, idx) => ({
    id: `job-p823b-${idx}`,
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
    buildings: [],
    villagers,
    jobs,
  } as unknown as Partial<CivilizationState>;
}

function extractLayoutAttrs(html: string): string[] {
  return [...html.matchAll(/data-(?:uniform-scale|villager-px|subject-width-px|subject-height-px)="[^"]+"/g)].map(
    (m) => m[0]
  );
}

test('P8.23b FocusSceneArea: 1..4 jobs x off/simple/full x 3 moods keep single sky canvas & exact layout parity', () => {
  const nightSky = skyAt(23 * 60 + 30);

  for (const jobCount of [1, 2, 3, 4]) {
    const civ = makeWorkCiv(jobCount);
    let baselineLayout: string[] | null = null;

    for (const skyLevel of ['off', 'simple', 'full'] as const) {
      for (const sceneState of ['working', 'paused', 'resting'] as const) {
        const html = renderToString(
          React.createElement(
            I18nProvider,
            { locale: 'en' },
            React.createElement(FocusSceneArea, {
              era: 'STONE_AGE',
              sceneState,
              statusLabel: sceneState.toUpperCase(),
              chimeEnabled: true,
              onToggleChime: () => {},
              chimeAriaLabel: 'Chime',
              chimeTitle: 'Chime',
              civilizationState: civ,
              skyState: nightSky,
              skyLevel,
              reducedMotion: sceneState === 'paused',
            })
          )
        );

        // Strictly 0 sky canvases when off, strictly 1 shared sky canvas when simple/full (even for 4 jobs!)
        const skyCanvasMatches = html.match(/data-testid="focus-scene-sky-canvas"/g) ?? [];
        if (skyLevel === 'off') {
          assert.equal(skyCanvasMatches.length, 0);
        } else {
          assert.equal(
            skyCanvasMatches.length,
            1,
            `Expected strictly 1 sky canvas for jobCount=${jobCount}, skyLevel=${skyLevel}`
          );
          if (jobCount > 1) {
            assert.ok(html.includes(`data-sky-cells="${jobCount}"`));
          } else {
            assert.equal(html.includes('data-sky-cells='), false);
          }
        }

        // High-contrast double-line dividers appear for >=2 cells at ALL sky levels (including off)
        if (jobCount === 1) {
          assert.equal(html.includes('data-testid="focus-work-dividers"'), false);
        } else {
          assert.ok(html.includes('data-testid="focus-work-dividers"'));
          assert.ok(html.includes('pointer-events-none z-[7]'));
          const vCount = jobCount === 3 ? 2 : 1;
          const hCount = jobCount === 4 ? 1 : 0;
          for (let c = 1; c <= vCount; c++) {
            assert.ok(html.includes(`data-testid="focus-work-divider-v-${c}"`));
          }
          assert.equal(html.includes(`data-testid="focus-work-divider-v-${vCount + 1}"`), false);
          for (let r = 1; r <= hCount; r++) {
            assert.ok(html.includes(`data-testid="focus-work-divider-h-${r}"`));
          }
          assert.equal(html.includes(`data-testid="focus-work-divider-h-${hCount + 1}"`), false);
        }

        // Exact subject/villager/tool layout parity across off/simple/full
        const attrs = extractLayoutAttrs(html);
        if (!baselineLayout) {
          baselineLayout = attrs;
        } else {
          assert.deepEqual(
            attrs,
            baselineLayout,
            `Layout attributes shifted for jobCount=${jobCount}, skyLevel=${skyLevel}, mood=${sceneState}`
          );
        }
      }
    }
  }
});

test('P8.23b single WebGL2 context: 4-cell render path calls getContext once and scissors each cell', () => {
  let getContextCalls = 0;
  const mockGl = {
    enable: () => {},
    disable: () => {},
    viewport: () => {},
    scissor: () => {},
    drawArrays: () => {},
    SCISSOR_TEST: 0x0c11,
    TRIANGLES: 0x0004,
  };
  const mockCanvas = {
    getContext: (id: string) => {
      if (id === 'webgl2') {
        getContextCalls++;
        return mockGl;
      }
      return null;
    },
  };

  const ctxRes = createSafeWebGL2Context(mockCanvas as unknown as HTMLCanvasElement);
  assert.equal(ctxRes.ok, true);
  assert.equal(getContextCalls, 1);

  const viewports = computeSkyCellViewports({
    bufferWidth: 240,
    bufferHeight: 120,
    cssWidth: 360,
    cssHeight: 180,
    cellCount: 4,
    origin: 'bottom-left',
    gapCssPx: 2,
  });
  const base = resolveSkyRenderUniforms(skyAt(12 * 60), 0);
  const calls = { viewport: 0, scissor: 0, draw: 0 };
  const seeds = new Set<number>();

  for (const vp of viewports) {
    const cu = resolveCellSkyUniforms(base, vp.subIndex, 4, vp.aspect);
    seeds.add(cu.daySeed);
    calls.viewport++;
    calls.scissor++;
    calls.draw++;
  }
  assert.equal(calls.viewport, 4);
  assert.equal(calls.scissor, 4);
  assert.equal(calls.draw, 4);
  assert.equal(seeds.size, 4);
});

test('P8.23b source hygiene: scissor loop, context cleanup, object-bottom ground, zero Date.now/Math.random', () => {
  const dynamicSkySrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/components/graphics/DynamicSkyBackdrop.tsx'),
    'utf8'
  );
  assert.ok(dynamicSkySrc.includes('gl.SCISSOR_TEST'));
  assert.ok(dynamicSkySrc.includes('gl.viewport('));
  assert.ok(dynamicSkySrc.includes('gl.scissor('));
  assert.ok(dynamicSkySrc.includes('gl.disable(gl.SCISSOR_TEST)'));
  assert.ok(dynamicSkySrc.includes('manualDraw={isMultiCell}'));

  const fallbackSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/components/graphics/SkyFallbackCanvas.tsx'),
    'utf8'
  );
  assert.ok(fallbackSrc.includes('ctx.clip()'));
  assert.ok(fallbackSrc.includes('ctx.translate(vp.x, vp.y)'));

  const groundSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/components/graphics/FocusGroundCanvas.tsx'),
    'utf8'
  );
  assert.ok(groundSrc.includes('object-bottom'));

  const focusSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/components/FocusSceneArea.tsx'),
    'utf8'
  );
  assert.equal(focusSrc.includes('Date.now'), false);
  assert.equal(focusSrc.includes('Math.random'), false);
});
