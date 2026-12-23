import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FOCUS_GROUND_GRID,
  buildGroundCacheKey,
  getFocusGroundPalette,
  hashGroundBitmap,
  renderFocusGroundPixels,
  resolveGroundLightingOverlay,
} from '../../src/core/visuals/focusGroundRenderer.ts';
import {
  clearFocusGroundBitmapCache,
  getCachedFocusGroundBitmap,
  getFocusGroundBitmapCacheSize,
} from '../../src/ui/components/graphics/FocusGroundCanvas.tsx';
import {
  GAME_MINUTE_MS,
  resolveSkyState,
} from '../../src/core/visuals/dayNightCycle.ts';
import { resolveSkyRenderUniforms } from '../../src/core/visuals/skyRenderModel.ts';
import { SKY_FRAGMENT_SHADER } from '../../src/core/graphics/shader/skyShaderSource.ts';

function skyAt(hour: number, minute = 0) {
  return resolveSkyState((hour * 60 + minute) * GAME_MINUTE_MS);
}

test('P8.21b: focusGroundRenderer generates deterministic pixel-art bitmap hashes for camp and work grids', () => {
  const campA = renderFocusGroundPixels({ era: 'STONE_AGE', variant: 'camp', subIndex: 0 });
  const campB = renderFocusGroundPixels({ era: 'STONE_AGE', variant: 'camp', subIndex: 0 });
  assert.strictEqual(campA.width, FOCUS_GROUND_GRID.camp.width);
  assert.strictEqual(campA.height, FOCUS_GROUND_GRID.camp.height);
  assert.strictEqual(campA.pixels.length, campA.width * campA.height * 4);
  assert.strictEqual(hashGroundBitmap(campA.pixels), hashGroundBitmap(campB.pixels));

  const work0 = renderFocusGroundPixels({ era: 'STONE_AGE', variant: 'work', subIndex: 0 });
  const work1 = renderFocusGroundPixels({ era: 'STONE_AGE', variant: 'work', subIndex: 1 });
  assert.strictEqual(work0.width, FOCUS_GROUND_GRID.work.width);
  assert.strictEqual(work0.height, FOCUS_GROUND_GRID.work.height);
  assert.notStrictEqual(
    hashGroundBitmap(work0.pixels),
    hashGroundBitmap(work1.pixels),
    'Different work sub-scene indices must yield distinct deterministic hill profiles'
  );
});

test('P8.21b: upper sky rows stay transparent and bottom row is opaque with no dark grey-olive bar', () => {
  const camp = renderFocusGroundPixels({ era: 'STONE_AGE', variant: 'camp', subIndex: 0 });
  const { width, height, pixels } = camp;

  // Top band (first 30% of rows) must stay completely transparent so sky shows through
  for (let y = 0; y < Math.floor(height * 0.30); y++) {
    for (let x = 0; x < width; x++) {
      assert.strictEqual(pixels[(y * width + x) * 4 + 3], 0, `Sky pixel (${x},${y}) must be transparent`);
    }
  }

  // Bottom row must be fully opaque and natural grass/earth brightness (no dark grey-olive bar)
  let sumLuma = 0;
  let warmEarthPixels = 0;
  const bottomY = height - 1;
  for (let x = 0; x < width; x++) {
    const idx = (bottomY * width + x) * 4;
    const r = pixels[idx];
    const g = pixels[idx + 1];
    const b = pixels[idx + 2];
    const a = pixels[idx + 3];
    assert.strictEqual(a, 255, `Bottom pixel (${x},${bottomY}) must be opaque`);
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    assert.ok(luma > 75, `Bottom pixel (${x},${bottomY}) is too dark (luma=${luma.toFixed(1)}, rgb=${r},${g},${b})`);
    sumLuma += luma;
    if (r > g && g > b) warmEarthPixels += 1;
  }
  const avgLuma = sumLuma / width;
  assert.ok(avgLuma > 105 && avgLuma < 210, `Bottom row avg luminance ${avgLuma.toFixed(1)} should be rich natural meadow/earth`);
  assert.ok(warmEarthPixels > 10, 'Bottom row center must show warm camp earth clearing');
});

test('P8.21b: Era palette fallback and bitmap caching avoid redundant redraws', () => {
  clearFocusGroundBitmapCache();
  assert.strictEqual(getFocusGroundBitmapCacheSize(), 0);

  const stone = getFocusGroundPalette('STONE_AGE');
  const unknown = getFocusGroundPalette('FUTURE_ERA');
  assert.strictEqual(unknown.era, stone.era);
  assert.strictEqual(unknown.hillBack, stone.hillBack);

  const bronze = getFocusGroundPalette('BRONZE_AGE');
  assert.notStrictEqual(bronze.dirtMid, stone.dirtMid);

  const b1 = getCachedFocusGroundBitmap({ era: 'STONE_AGE', variant: 'camp', subIndex: 0 });
  const b2 = getCachedFocusGroundBitmap({ era: 'STONE_AGE', variant: 'camp', subIndex: 0 });
  assert.strictEqual(b1, b2, 'Repeated lookup must return cached bitmap instance');
  assert.strictEqual(getFocusGroundBitmapCacheSize(), 1);

  const kStone = buildGroundCacheKey({ era: 'STONE_AGE', variant: 'camp', subIndex: 0 });
  const kBronze = buildGroundCacheKey({ era: 'BRONZE_AGE', variant: 'camp', subIndex: 0 });
  assert.notStrictEqual(kStone, kBronze);

  const bBronze = getCachedFocusGroundBitmap({ era: 'BRONZE_AGE', variant: 'camp', subIndex: 0 });
  assert.notStrictEqual(b1, bBronze);
  assert.strictEqual(getFocusGroundBitmapCacheSize(), 2);
});

test('P8.21b: ground lighting overlay transitions smoothly across 05/07/12/17/19/22 and preserves moods', () => {
  const s05 = resolveGroundLightingOverlay(skyAt(5, 0), 'working');
  const s06 = resolveGroundLightingOverlay(skyAt(6, 0), 'working');
  const s07 = resolveGroundLightingOverlay(skyAt(7, 0), 'working');
  const s12 = resolveGroundLightingOverlay(skyAt(12, 0), 'working');
  const s17 = resolveGroundLightingOverlay(skyAt(17, 0), 'working');
  const s18 = resolveGroundLightingOverlay(skyAt(18, 0), 'working');
  const s19 = resolveGroundLightingOverlay(skyAt(19, 0), 'working');
  const s22 = resolveGroundLightingOverlay(skyAt(22, 0), 'working');

  // Noon has minimal darkness and zero twilight warmth
  assert.ok(s12.darknessNorm <= 0.10, `Expected noon darknessNorm <= 0.10, got ${s12.darknessNorm}`);
  assert.ok(s12.twilightWarmth < 0.05);
  assert.strictEqual(s12.sunEdgeGradient, 'none');

  // Night (22:00) is darker than noon (12:00) and dusk (19:00)
  assert.ok(s22.darknessNorm > s12.darknessNorm + 0.5);
  assert.ok(s19.darknessNorm > s12.darknessNorm + 0.4);

  // Dawn (06:00) shows sun-side edge glow on east/right (92%); dusk/golden hour (17:00, 18:00) on west/left (8%)
  assert.ok(s06.sunEdgeGradient.includes('92%'), `Expected east edge glow at 06:00, got ${s06.sunEdgeGradient}`);
  assert.ok(s17.twilightWarmth > 0.01, `Expected golden-hour warmth at 17:00, got ${s17.twilightWarmth}`);
  assert.ok(s18.sunEdgeGradient.includes('8%'), `Expected west edge glow at 18:00, got ${s18.sunEdgeGradient}`);
  assert.ok(s05.darknessNorm >= 0 && s07.darknessNorm >= 0);

  // Continuity check around 05:00 -> 07:00 -> 12:00 -> 17:00 -> 19:00 -> 22:00 (1-min step delta)
  for (const hour of [5, 7, 12, 17, 19, 22]) {
    const a = resolveGroundLightingOverlay(skyAt(hour, 0), 'working');
    const b = resolveGroundLightingOverlay(skyAt(hour, 1), 'working');
    assert.ok(
      Math.abs(a.darknessNorm - b.darknessNorm) < 0.05,
      `Darkness jump detected at ${hour}:00`
    );
    assert.ok(
      Math.abs(a.twilightWarmth - b.twilightWarmth) < 0.08,
      `Twilight warmth jump detected at ${hour}:00`
    );
  }

  // Paused and resting moods retain clear visual cues
  const working = resolveGroundLightingOverlay(skyAt(12, 0), 'working');
  const paused = resolveGroundLightingOverlay(skyAt(12, 0), 'paused');
  const resting = resolveGroundLightingOverlay(skyAt(12, 0), 'resting');
  assert.ok(paused.cssFilter.includes('saturate(0.45)'));
  assert.ok(paused.groundOpacity < working.groundOpacity);
  assert.notStrictEqual(resting.tintBackground, working.tintBackground);
});

test('P8.21b: moon fades out symmetrically with rising dawn sun elevation and sunset transition', () => {
  const night = resolveSkyRenderUniforms(skyAt(2, 0), 0);
  const dawnEarly = resolveSkyRenderUniforms(skyAt(5, 10), 0);
  const dawnBright = resolveSkyRenderUniforms(skyAt(6, 0), 0);
  const morning = resolveSkyRenderUniforms(skyAt(7, 30), 0);
  const duskLate = resolveSkyRenderUniforms(skyAt(18, 50), 0);

  assert.ok(night.moon.opacity > 0.8, 'Moon should be bright at 02:00');
  assert.ok(
    dawnBright.moon.opacity < dawnEarly.moon.opacity,
    `Moon should fade as dawn sun climbs (05:10=${dawnEarly.moon.opacity.toFixed(3)}, 06:00=${dawnBright.moon.opacity.toFixed(3)})`
  );
  assert.strictEqual(dawnBright.sun.visible, true);
  assert.strictEqual(morning.moon.opacity, 0, 'Moon must be fully gone once sun is well above horizon at 07:30');
  assert.ok(duskLate.moon.opacity < night.moon.opacity, 'Moon should ramp smoothly at dusk');
});

test('P8.21b: sky fragment shader preserves daytime contrast, tightens sun glow, and attenuates bright Bayer dither', () => {
  assert.ok(SKY_FRAGMENT_SHADER.includes('crispTop'), 'Shader must deepen bright morning top gradient internally');
  assert.ok(SKY_FRAGMENT_SHADER.includes('exp(-sd * 14.0)'), 'Sun glow radius must be tightened in P8.21b');
  assert.ok(SKY_FRAGMENT_SHADER.includes('vec3(1.0, 0.86, 0.30)'), 'Dawn sun core must stay bright golden yellow');
  assert.ok(SKY_FRAGMENT_SHADER.includes('brightFade'), 'Bayer dither amplitude must attenuate in bright regions');
  assert.ok(SKY_FRAGMENT_SHADER.includes('effLevels'), 'Quantization levels must increase in bright sky regions');
  assert.ok(!SKY_FRAGMENT_SHADER.includes('eval('));
});
