import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DAY_CYCLE_DURATION_MS,
  GAME_MINUTES_PER_DAY,
  resolveSkyState,
} from '../../src/core/visuals/dayNightCycle.ts';
import {
  CELL_BODY_X_OFFSETS,
  SKY_RENDER_TUNING,
  computeCellSkySeed,
  computeSkyBufferSize,
  computeSkyCellViewports,
  computeWorkGridTopology,
  getSkyUniformQuantizedKey,
  resolveCellSkyUniforms,
  resolveSkyRenderUniforms,
} from '../../src/core/visuals/skyRenderModel.ts';
import { SKY_FRAGMENT_SHADER, SKY_UNIFORM_NAMES } from '../../src/core/graphics/shader/skyShaderSource.ts';
import { getWorkSceneGridClass } from '../../src/ui/utils/focusWorkSceneModel.ts';

function skyAt(minutes: number) {
  return resolveSkyState((minutes / GAME_MINUTES_PER_DAY) * DAY_CYCLE_DURATION_MS);
}

test('P8.23b skyRenderModel: single-cell scene preserves exact P8.21b/P8.23 uniforms & seed', () => {
  const base = resolveSkyRenderUniforms(skyAt(12 * 60), 12.5, {
    sceneMood: 'working',
    daySeed: 7,
  });
  const single = resolveCellSkyUniforms(base, 0, 1, 2.0);
  assert.equal(single, base, '1-cell path must return base uniforms verbatim');
  assert.equal(computeCellSkySeed(7, 0, 1), 7);
  assert.equal(computeCellSkySeed(7, 2, 1), 7);
  assert.equal(getSkyUniformQuantizedKey(single), getSkyUniformQuantizedKey(base));
});

test('P8.23b skyRenderModel: multi-cell skies share time-of-day colors while diverging deterministically per cell', () => {
  const base = resolveSkyRenderUniforms(skyAt(12 * 60), 5, {
    sceneMood: 'working',
    daySeed: 4,
  });
  const cells = [0, 1, 2, 3].map((idx) => resolveCellSkyUniforms(base, idx, 4, 2.0));

  const seeds = new Set(cells.map((c) => c.daySeed));
  const sunXs = new Set(cells.map((c) => c.sun.x.toFixed(4)));
  const densities = new Set(cells.map((c) => c.cloudDensity.toFixed(4)));

  assert.equal(seeds.size, 4, 'All 4 cells must have distinct cloud/star seeds');
  assert.equal(sunXs.size, 4, 'All 4 cells must frame the sun at distinct horizontal offsets');
  assert.equal(densities.size, 4, 'All 4 cells should vary cloud density slightly');

  for (const c of cells) {
    // Physical time-of-day colors & mood remain strictly consistent across all cells
    assert.deepEqual(c.topColor, base.topColor);
    assert.deepEqual(c.bottomColor, base.bottomColor);
    assert.deepEqual(c.tintColor, base.tintColor);
    assert.equal(c.darknessNorm, base.darknessNorm);
    assert.equal(c.starIntensity, base.starIntensity);
    assert.equal(c.sun.y, base.sun.y);
    assert.equal(c.moon.y, base.moon.y);
    assert.equal(c.desaturate, base.desaturate);
    assert.equal(c.moodTintStrength, base.moodTintStrength);
    assert.ok(c.cloudDensity >= 0.30 && c.cloudDensity <= 0.74);
  }

  // Deterministic repeatability
  const repeat = resolveCellSkyUniforms(base, 2, 4, 2.0);
  assert.deepEqual(repeat, cells[2]);

  // All offset magnitudes stay inside [0.08, 0.15]
  for (const off of CELL_BODY_X_OFFSETS) {
    assert.ok(Math.abs(off) >= 0.08 && Math.abs(off) <= 0.15);
  }
});

test('P8.23b skyRenderModel: East->West trajectory and safe margin bounds hold even in narrow 3x1 cells', () => {
  const morning = resolveSkyRenderUniforms(skyAt(5 * 60 + 25), 0);
  const noon = resolveSkyRenderUniforms(skyAt(12 * 60), 0);
  const evening = resolveSkyRenderUniforms(skyAt(18 * 60 + 35), 0);

  for (const cellCount of [2, 3, 4]) {
    const aspect = cellCount === 3 ? 0.66 : cellCount === 2 ? 1.0 : 2.0;
    const minSafe = Math.max(0.10, Math.min(0.20, 0.09 / Math.max(0.5, aspect)));
    for (let idx = 0; idx < cellCount; idx++) {
      const m = resolveCellSkyUniforms(morning, idx, cellCount, aspect);
      const n = resolveCellSkyUniforms(noon, idx, cellCount, aspect);
      const e = resolveCellSkyUniforms(evening, idx, cellCount, aspect);

      assert.ok(m.sun.x >= minSafe - 1e-6 && m.sun.x <= 1 - minSafe + 1e-6);
      assert.ok(n.sun.x >= minSafe - 1e-6 && n.sun.x <= 1 - minSafe + 1e-6);
      assert.ok(e.sun.x >= minSafe - 1e-6 && e.sun.x <= 1 - minSafe + 1e-6);
      // Strictly non-increasing East->West direction
      assert.ok(m.sun.x >= n.sun.x && n.sun.x >= e.sun.x, `cell ${idx} of ${cellCount} broke E->W order`);
    }
  }
});

test('P8.23b viewport math: honors gap, flips Y for WebGL2 bottom-left, stays <= 400k total px', () => {
  const sized = computeSkyBufferSize(360, 180, 2);
  assert.ok(sized.width * sized.height <= SKY_RENDER_TUNING.MAX_INTERNAL_PIXELS);

  // 2x2 WebGL2 bottom-left origin
  const glVps = computeSkyCellViewports({
    bufferWidth: 240,
    bufferHeight: 120,
    cssWidth: 360,
    cssHeight: 180,
    cellCount: 4,
    origin: 'bottom-left',
    gapCssPx: 2,
  });
  assert.equal(glVps.length, 4);
  // Row 0 (top visually) must have larger GL y than row 1 (bottom visually)
  assert.ok(glVps[0].y > glVps[2].y);
  assert.ok(glVps[1].y > glVps[3].y);
  // Col 0 must be left of col 1 without overlap
  assert.ok(glVps[0].x + glVps[0].width <= glVps[1].x);
  assert.ok(glVps[2].x + glVps[2].width <= glVps[3].x);

  const totalArea = glVps.reduce((sum, v) => sum + v.width * v.height, 0);
  assert.ok(totalArea <= 240 * 120, 'Per-cell viewports never exceed shared buffer area');

  // 2x2 Canvas 2D top-left origin
  const ctxVps = computeSkyCellViewports({
    bufferWidth: 240,
    bufferHeight: 120,
    cssWidth: 360,
    cssHeight: 180,
    cellCount: 4,
    origin: 'top-left',
    gapCssPx: 2,
  });
  assert.ok(ctxVps[0].y < ctxVps[2].y);

  // Measured rects honored when length matches
  const measured = [
    { x: 0, y: 0, width: 0.49, height: 1, subIndex: 0 },
    { x: 0.51, y: 0, width: 0.49, height: 1, subIndex: 1 },
  ];
  const customVps = computeSkyCellViewports({
    bufferWidth: 200,
    bufferHeight: 100,
    cssWidth: 360,
    cssHeight: 180,
    cellCount: 2,
    origin: 'bottom-left',
    measuredRects: measured,
  });
  assert.equal(customVps[0].width, 98);
  assert.equal(customVps[1].x, 102);

  // Topology matches CSS grid helper
  for (const count of [1, 2, 3, 4, 5, 6]) {
    const topo = computeWorkGridTopology(count);
    const cls = getWorkSceneGridClass(count);
    assert.ok(cls.includes(`grid-cols-${topo.cols}`), `cols mismatch for ${count}: ${cls}`);
    assert.ok(cls.includes(`grid-rows-${topo.rows}`), `rows mismatch for ${count}: ${cls}`);
  }
});

test('P8.23b shader: night Bayer dithering softens dark sky without breaking uniform list or bright sky', () => {
  assert.ok(SKY_FRAGMENT_SHADER.includes('darkFade'));
  assert.ok(SKY_FRAGMENT_SHADER.includes('brightFade'));
  assert.ok(SKY_FRAGMENT_SHADER.includes('effLevels = mix(effLevels, max(levels * 3.0, 24.0), darkFade);'));
  assert.ok(SKY_FRAGMENT_SHADER.includes('ditherAmp = mix(ditherAmp, 0.14, darkFade);'));
  for (const u of SKY_UNIFORM_NAMES) {
    assert.ok(SKY_FRAGMENT_SHADER.includes(u), `Missing uniform ${u}`);
  }

  const modelSrc = fs
    .readFileSync(path.resolve(process.cwd(), 'src/core/visuals/skyRenderModel.ts'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  assert.equal(modelSrc.includes('Date.now'), false);
  assert.equal(modelSrc.includes('Math.random'), false);
});
