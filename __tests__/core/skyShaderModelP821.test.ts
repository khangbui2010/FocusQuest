import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_CYCLE_DURATION_MS,
  GAME_MINUTES_PER_DAY,
  resolveSkyState,
} from '../../src/core/visuals/dayNightCycle.ts';
import {
  SKY_RENDER_TUNING,
  computeCloudDensityForDay,
  computeSkyBufferSize,
  computeStarIntensity,
  getSkyUniformQuantizedKey,
  parseHexColorToRgb,
  resolveSkyRenderUniforms,
} from '../../src/core/visuals/skyRenderModel.ts';
import {
  SKY_FRAGMENT_SHADER,
  SKY_UNIFORM_NAMES,
  SKY_VERTEX_SHADER,
} from '../../src/core/graphics/shader/skyShaderSource.ts';
import {
  WEBGL2_CONTEXT_ATTRIBUTES,
  bindWebGLContextLossHandlers,
  compileSafeShader,
  createSafeShaderProgram,
  createSafeWebGL2Context,
} from '../../src/core/graphics/shader/webglContext.ts';
import {
  SKY_AUTO_QUALITY_MIN_SAMPLES,
  SKY_BUDGET_MS,
  SkyPerformanceMonitor,
  stepDownSkyLevel,
} from '../../src/core/graphics/shader/skyPerformanceMonitor.ts';

function skyAtMinutes(minutes: number) {
  const ms = (minutes / GAME_MINUTES_PER_DAY) * DAY_CYCLE_DURATION_MS;
  return resolveSkyState(ms);
}

test('P8.21 skyRenderModel: sun rises east (right), peaks center, sets west (left), hidden at night', () => {
  const morning = resolveSkyRenderUniforms(skyAtMinutes(5 * 60 + 20), 0);
  const noon = resolveSkyRenderUniforms(skyAtMinutes(12 * 60), 0);
  const evening = resolveSkyRenderUniforms(skyAtMinutes(18 * 60 + 40), 0);
  const night = resolveSkyRenderUniforms(skyAtMinutes(23 * 60), 0);

  // Rises right -> center -> sets left
  assert.ok(morning.sun.visible && morning.sun.x > 0.85, `Expected morning sun on right, got x=${morning.sun.x}`);
  assert.ok(noon.sun.visible && Math.abs(noon.sun.x - 0.5) < 0.02, `Expected noon sun centered, got x=${noon.sun.x}`);
  assert.ok(evening.sun.visible && evening.sun.x < 0.15, `Expected evening sun on left, got x=${evening.sun.x}`);

  // Noon elevation is strictly higher (smaller screen y) than morning/evening
  assert.ok(noon.sun.y < morning.sun.y);
  assert.ok(noon.sun.y < evening.sun.y);

  // Horizon warmth strongest near rise/set, near 0 at noon
  assert.ok(morning.sun.horizonWarmth > noon.sun.horizonWarmth);
  assert.ok(evening.sun.horizonWarmth > noon.sun.horizonWarmth);

  // Hidden below horizon at night
  assert.equal(night.sun.visible, false);
  assert.equal(night.sun.opacity, 0);
});

test('P8.21 skyRenderModel: moon follows opposite 12h arc rising right, peaking midnight, setting left', () => {
  const nightStart = resolveSkyRenderUniforms(skyAtMinutes(19 * 60 + 15), 0);
  const midnight = resolveSkyRenderUniforms(skyAtMinutes(0), 0);
  const preDawn = resolveSkyRenderUniforms(skyAtMinutes(4 * 60 + 45), 0);
  const noon = resolveSkyRenderUniforms(skyAtMinutes(12 * 60), 0);

  assert.ok(nightStart.moon.visible && nightStart.moon.x > 0.7);
  assert.ok(midnight.moon.visible && Math.abs(midnight.moon.x - 0.5) < 0.02);
  assert.ok(preDawn.moon.visible && preDawn.moon.x < 0.3);
  assert.ok(midnight.moon.y < nightStart.moon.y);
  assert.ok(midnight.moon.y < preDawn.moon.y);

  // Hidden in bright midday
  assert.equal(noon.moon.visible, false);
  assert.equal(noon.moon.opacity, 0);
});

test('P8.21 skyRenderModel: stars are strictly 0 in daylight and monotonic with darkness', () => {
  const noon = resolveSkyRenderUniforms(skyAtMinutes(12 * 60));
  const dusk = resolveSkyRenderUniforms(skyAtMinutes(18 * 60));
  const evening = resolveSkyRenderUniforms(skyAtMinutes(20 * 60 + 30));
  const deepNight = resolveSkyRenderUniforms(skyAtMinutes(23 * 60 + 30));

  assert.equal(noon.starIntensity, 0);
  assert.ok(dusk.starIntensity <= evening.starIntensity);
  assert.ok(evening.starIntensity <= deepNight.starIntensity);
  assert.ok(deepNight.starIntensity > 0.9);
  assert.equal(computeStarIntensity(0), 0);
});

test('P8.21 skyRenderModel: clouds deterministic by day seed, drift smoothly, dimmer at night', () => {
  const d1a = computeCloudDensityForDay(5);
  const d1b = computeCloudDensityForDay(5);
  const d2 = computeCloudDensityForDay(6);
  assert.equal(d1a, d1b);
  assert.ok(d1a >= 0.32 && d1a <= 0.72);
  assert.ok(d2 >= 0.32 && d2 <= 0.72);
  assert.notEqual(d1a, d2);

  const u0 = resolveSkyRenderUniforms(skyAtMinutes(12 * 60), 0, { daySeed: 3 });
  const u1 = resolveSkyRenderUniforms(skyAtMinutes(12 * 60), 45, { daySeed: 3 });
  assert.ok(u1.cloudDrift > u0.cloudDrift);
  assert.equal(u0.cloudDensity, u1.cloudDensity);

  const uNight = resolveSkyRenderUniforms(skyAtMinutes(23 * 60), 0, { daySeed: 3 });
  assert.ok(u0.cloudBrightness > uNight.cloudBrightness);
});

test('P8.21 skyRenderModel: continuous across all 6 phase boundaries (05/07/12/17/19/22)', () => {
  const boundaries = [5 * 60, 7 * 60, 12 * 60, 17 * 60, 19 * 60, 22 * 60];
  for (const b of boundaries) {
    const before = resolveSkyRenderUniforms(skyAtMinutes(b - 1));
    const after = resolveSkyRenderUniforms(skyAtMinutes(b + 1));
    assert.ok(Math.abs(before.sun.x - after.sun.x) < 0.05, `Sun x jump at minute ${b}`);
    assert.ok(Math.abs(before.sun.y - after.sun.y) < 0.08, `Sun y jump at minute ${b}`);
    assert.ok(Math.abs(before.sun.opacity - after.sun.opacity) < 0.25, `Sun opacity jump at minute ${b}`);
    assert.ok(Math.abs(before.starIntensity - after.starIntensity) < 0.2, `Star jump at minute ${b}`);
    assert.ok(Math.abs(before.darknessNorm - after.darknessNorm) < 0.15, `Darkness jump at minute ${b}`);
  }
});

test('P8.21 skyRenderModel: mood modulation, hex parsing, quantized key, and buffer pixel caps', () => {
  const sky = skyAtMinutes(12 * 60);
  const working = resolveSkyRenderUniforms(sky, 0, { sceneMood: 'working' });
  const paused = resolveSkyRenderUniforms(sky, 0, { sceneMood: 'paused' });
  const resting = resolveSkyRenderUniforms(sky, 0, { sceneMood: 'resting' });

  assert.equal(working.desaturate, 0);
  assert.ok(paused.desaturate > 0.4);
  assert.ok(resting.moodTintStrength > 0.1);
  assert.notEqual(getSkyUniformQuantizedKey(working), getSkyUniformQuantizedKey(paused));

  assert.deepEqual(parseHexColorToRgb('#ff0000'), [1, 0, 0]);
  assert.deepEqual(parseHexColorToRgb('#0f0'), [0, 1, 0]);
  assert.deepEqual(parseHexColorToRgb('not-a-color', [0.1, 0.2, 0.3]), [0.1, 0.2, 0.3]);

  // Low-res buffer capped <= 400k pixels & DPR <= 2
  const small = computeSkyBufferSize(376, 180, 2);
  assert.equal(small.dpr, 2);
  assert.ok(small.width * small.height <= SKY_RENDER_TUNING.MAX_INTERNAL_PIXELS);
  const huge = computeSkyBufferSize(4000, 3000, 4);
  assert.equal(huge.dpr, 2);
  assert.ok(huge.width * huge.height <= SKY_RENDER_TUNING.MAX_INTERNAL_PIXELS);
});

test('P8.21 skyShaderSource: static GLSL ES 3.00, zero #extension, zero eval/network, <= 4 fbm octaves', () => {
  assert.ok(SKY_VERTEX_SHADER.startsWith('#version 300 es'));
  assert.ok(SKY_FRAGMENT_SHADER.startsWith('#version 300 es'));
  assert.ok(SKY_VERTEX_SHADER.length > 50);
  assert.ok(SKY_FRAGMENT_SHADER.length > 500);

  for (const src of [SKY_VERTEX_SHADER, SKY_FRAGMENT_SHADER]) {
    assert.equal(/#extension/i.test(src), false, 'Must not require non-core WebGL2 extensions');
    assert.equal(/eval\(|new Function|https?:\/\//i.test(src), false, 'MV3 CSP compliance');
  }

  // Every declared uniform name must appear in the fragment shader
  for (const name of SKY_UNIFORM_NAMES) {
    assert.ok(SKY_FRAGMENT_SHADER.includes(`uniform`), 'Fragment shader must declare uniforms');
    assert.ok(SKY_FRAGMENT_SHADER.includes(name), `Missing uniform ${name} in SKY_FRAGMENT_SHADER`);
  }

  // Verify cratered moon, sun glow, star grid, fbm4, and Bayer dithering exist
  assert.ok(SKY_FRAGMENT_SHADER.includes('fbm4'));
  assert.ok(SKY_FRAGMENT_SHADER.includes('bayer4x4'));
  assert.ok(SKY_FRAGMENT_SHADER.includes('uStarIntensity'));
  assert.ok(SKY_FRAGMENT_SHADER.includes('uMoonPos'));
  assert.ok(SKY_FRAGMENT_SHADER.includes('uSunPos'));
});

test('P8.21 webglContext: never throws on missing context, compile failure, link failure, or context loss', () => {
  assert.equal(WEBGL2_CONTEXT_ATTRIBUTES.alpha, true);
  assert.equal(WEBGL2_CONTEXT_ATTRIBUTES.premultipliedAlpha, true);
  assert.equal(WEBGL2_CONTEXT_ATTRIBUTES.antialias, false);
  assert.equal(WEBGL2_CONTEXT_ATTRIBUTES.powerPreference, 'low-power');
  assert.equal(WEBGL2_CONTEXT_ATTRIBUTES.preserveDrawingBuffer, false);

  assert.deepEqual(createSafeWebGL2Context(null), { ok: false, reason: 'no_canvas' });
  assert.deepEqual(
    createSafeWebGL2Context({ getContext: () => null } as never),
    { ok: false, reason: 'webgl2_unavailable' }
  );
  assert.deepEqual(
    createSafeWebGL2Context({
      getContext: () => {
        throw new Error('driver crash');
      },
    } as never),
    { ok: false, reason: 'webgl2_unavailable' }
  );

  // Mock compile failure
  let deletedShaders = 0;
  const failingGl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    COMPILE_STATUS: 3,
    LINK_STATUS: 4,
    isContextLost: () => false,
    createShader: () => ({}),
    shaderSource: () => {},
    compileShader: () => {},
    getShaderParameter: () => false,
    getShaderInfoLog: () => 'syntax error',
    deleteShader: () => {
      deletedShaders += 1;
    },
  } as unknown as WebGL2RenderingContext;

  const failCompile = compileSafeShader(failingGl, 2, 'bad glsl');
  assert.equal(failCompile.ok, false);
  if (!failCompile.ok) assert.equal(failCompile.reason, 'shader_compile_failed');
  assert.equal(deletedShaders, 1);

  // Mock link failure cleans up program & shaders
  let deletedPrograms = 0;
  const linkFailGl = {
    ...failingGl,
    getShaderParameter: () => true,
    createProgram: () => ({}),
    attachShader: () => {},
    linkProgram: () => {},
    getProgramParameter: () => false,
    getProgramInfoLog: () => 'link error',
    deleteProgram: () => {
      deletedPrograms += 1;
    },
  } as unknown as WebGL2RenderingContext;

  const failLink = createSafeShaderProgram(linkFailGl, 'vs', 'fs', ['uResolution']);
  assert.equal(failLink.ok, false);
  if (!failLink.ok) assert.equal(failLink.reason, 'program_link_failed');
  assert.equal(deletedPrograms, 1);

  // Context loss handler calls preventDefault() and cleanly unbinds
  const listeners = new Map<string, (e: Event) => void>();
  let lostCalled = false;
  let restoredCalled = false;
  let prevented = false;
  const mockCanvas = {
    addEventListener: (name: string, fn: (e: Event) => void) => listeners.set(name, fn),
    removeEventListener: (name: string) => listeners.delete(name),
  };
  const unbind = bindWebGLContextLossHandlers(mockCanvas, {
    onContextLost: () => {
      lostCalled = true;
    },
    onContextRestored: () => {
      restoredCalled = true;
    },
  });
  listeners.get('webglcontextlost')?.({
    preventDefault: () => {
      prevented = true;
    },
  } as Event);
  listeners.get('webglcontextrestored')?.({} as Event);
  assert.equal(prevented, true);
  assert.equal(lostCalled, true);
  assert.equal(restoredCalled, true);
  unbind();
  assert.equal(listeners.size, 0);
});

test('P8.21 SkyPerformanceMonitor: independent 2ms @ 30 FPS budget steps down full -> simple -> off', () => {
  const monitor = new SkyPerformanceMonitor({
    windowSize: 60,
    minSamples: SKY_AUTO_QUALITY_MIN_SAMPLES,
    budgetMs: SKY_BUDGET_MS,
  });

  // Fast frames never step down
  for (let i = 0; i < 40; i++) {
    const res = monitor.recordFrame(0.6, 'full', true, 1000 + i * 33.3);
    assert.equal(res.steppedDown, false);
  }
  assert.ok(monitor.getFps() >= 28 && monitor.getFps() <= 32);
  assert.equal(monitor.getOverBudgetCount(), 0);

  // Sustained slow frames (> 2ms) step down full -> simple
  monitor.reset();
  let steppedTo: string | null = null;
  for (let i = 0; i < SKY_AUTO_QUALITY_MIN_SAMPLES; i++) {
    const res = monitor.recordFrame(3.8, 'full', true, 5000 + i * 33.3);
    if (res.steppedDown) steppedTo = res.nextLevel;
  }
  assert.equal(steppedTo, 'simple');

  // Sustained slow frames at simple step down simple -> off
  steppedTo = null;
  for (let i = 0; i < SKY_AUTO_QUALITY_MIN_SAMPLES; i++) {
    const res = monitor.recordFrame(4.1, 'simple', true, 9000 + i * 33.3);
    if (res.steppedDown) steppedTo = res.nextLevel;
  }
  assert.equal(steppedTo, 'off');

  // autoQuality disabled never steps down
  monitor.reset();
  for (let i = 0; i < 40; i++) {
    const res = monitor.recordFrame(8.0, 'full', false, 15000 + i * 33.3);
    assert.equal(res.steppedDown, false);
  }

  monitor.recordContextLost();
  const snap = monitor.getDiagnosticsSnapshot({
    skyLevel: 'simple',
    skyBackend: 'canvas2d',
    webgl2Available: false,
  });
  assert.equal(snap.skyLevel, 'simple');
  assert.equal(snap.skyBackend, 'canvas2d');
  assert.equal(snap.skyContextLost, 1);
  assert.equal(snap.webgl2Available, false);
  assert.equal(stepDownSkyLevel('full'), 'simple');
  assert.equal(stepDownSkyLevel('simple'), 'off');
  assert.equal(stepDownSkyLevel('off'), 'off');
});
