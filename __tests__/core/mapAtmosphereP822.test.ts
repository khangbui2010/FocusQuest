import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GAME_MINUTE_MS,
  MAX_SKY_DARKNESS,
  resolveSkyState,
} from '../../src/core/visuals/dayNightCycle.ts';
import {
  MAP_ATMOSPHERE_FULL_FIREFLY_COUNT,
  MAP_ATMOSPHERE_MAX_BUFFER_PIXELS,
  MAP_ATMOSPHERE_SIMPLE_FIREFLY_COUNT,
  computeAtmosphereBufferSize,
  computeBuildingBloomHalos,
  evaluateFireflyAt,
  generateMapFireflies,
  generateMapStars,
  resolveMapAtmosphereCurves,
} from '../../src/core/visuals/mapAtmosphereModel.ts';
import {
  MAP_ATMOSPHERE_MIN_SAMPLES,
  MapAtmospherePerformanceMonitor,
  stepDownMapAtmosphereLevel,
} from '../../src/core/graphics/shader/mapAtmospherePerformanceMonitor.ts';
import {
  SKY_CLOCK_SPEED_OPTIONS,
  DEFAULT_GRAPHICS_SETTINGS,
  applyGraphicsPreset,
  isValidSkyClockSpeed,
  sanitizeGraphicsSettings,
  setSkyClockSpeed,
} from '../../src/core/graphics/graphicsSettings.ts';
import {
  SkyClockController,
  SkyClockRecord,
  SkyClockStorage,
  SKY_CLOCK_RECORD_VERSION,
} from '../../src/core/visuals/skyClock.ts';

function skyAt(hh: number, mm = 0) {
  return resolveSkyState((hh * 60 + mm) * GAME_MINUTE_MS);
}

function createMemorySkyStorage(initial?: SkyClockRecord): SkyClockStorage & { data: SkyClockRecord | undefined } {
  const box: { data: SkyClockRecord | undefined } = { data: initial };
  return {
    get data() {
      return box.data;
    },
    async load() {
      return box.data;
    },
    async save(next: SkyClockRecord) {
      box.data = { ...next };
    },
  };
}

test('P8.22 atmosphere curves: stars/fireflies strictly 0 in daylight, full at night, combined darkness <= MAX_SKY_DARKNESS', () => {
  const sampleHours = [0, 3, 5, 6, 7, 12, 17, 18, 19, 22, 23];
  for (const h of sampleHours) {
    const sky = skyAt(h);
    const curves = resolveMapAtmosphereCurves(sky);
    assert.ok(curves.starIntensity >= 0 && curves.starIntensity <= 1);
    assert.ok(curves.fireflyIntensity >= 0 && curves.fireflyIntensity <= 1);
    assert.ok(
      sky.darkness + curves.colorGrade.alpha <= MAX_SKY_DARKNESS + 1e-6,
      `Combined darkness exceeded cap at ${h}:00 (${sky.darkness} + ${curves.colorGrade.alpha})`
    );
  }

  // Strictly 0 during daylight
  assert.equal(resolveMapAtmosphereCurves(skyAt(7)).starIntensity, 0);
  assert.equal(resolveMapAtmosphereCurves(skyAt(12)).starIntensity, 0);
  assert.equal(resolveMapAtmosphereCurves(skyAt(17)).starIntensity, 0);
  assert.equal(resolveMapAtmosphereCurves(skyAt(7)).fireflyIntensity, 0);
  assert.equal(resolveMapAtmosphereCurves(skyAt(12)).fireflyIntensity, 0);
  assert.equal(resolveMapAtmosphereCurves(skyAt(17)).fireflyIntensity, 0);

  // Full night intensity
  assert.equal(resolveMapAtmosphereCurves(skyAt(22)).starIntensity, 1);
  assert.equal(resolveMapAtmosphereCurves(skyAt(0)).starIntensity, 1);
  assert.equal(resolveMapAtmosphereCurves(skyAt(22)).fireflyIntensity, 1);

  // Dusk transition > 0 and < 1
  const duskCurves = resolveMapAtmosphereCurves(skyAt(19));
  assert.ok(duskCurves.starIntensity > 0 && duskCurves.starIntensity < 1);
  assert.ok(duskCurves.fireflyIntensity > 0 && duskCurves.fireflyIntensity < 1);
  assert.ok(resolveMapAtmosphereCurves(skyAt(17, 30)).hazeAlpha > 0);
});

test('P8.22 stars & fireflies: deterministic seeded output, skips occupied building boxes, clamps lamp bloom', () => {
  const boxes = [{ minX: 2, minY: 2, maxX: 6, maxY: 6 }];
  const s1 = generateMapStars({ minX: 0, minY: 0, width: 16, height: 16, daySeed: 1337, buildingBoxes: boxes });
  const s2 = generateMapStars({ minX: 0, minY: 0, width: 16, height: 16, daySeed: 1337, buildingBoxes: boxes });
  assert.deepEqual(s1, s2);
  assert.ok(s1.length > 0);
  for (const s of s1) {
    const inside =
      s.worldX >= 1.85 && s.worldX <= 6.15 && s.worldY >= 1.85 && s.worldY <= 6.15;
    assert.equal(inside, false, 'Star must not spawn inside occupied building box');
  }

  const anchors = [{ x: 1, y: 1 }, { x: 10, y: 8 }];
  const fSimple = generateMapFireflies({
    minX: 0, minY: 0, width: 16, height: 16, count: MAP_ATMOSPHERE_SIMPLE_FIREFLY_COUNT, seed: 42, anchorTiles: anchors,
  });
  const fFull = generateMapFireflies({
    minX: 0, minY: 0, width: 16, height: 16, count: MAP_ATMOSPHERE_FULL_FIREFLY_COUNT, seed: 42, anchorTiles: anchors,
  });
  assert.equal(fSimple.length, MAP_ATMOSPHERE_SIMPLE_FIREFLY_COUNT);
  assert.equal(fFull.length, MAP_ATMOSPHERE_FULL_FIREFLY_COUNT);
  const posA = evaluateFireflyAt(fFull[0], 1.5, 1);
  const posB = evaluateFireflyAt(fFull[0], 1.5, 1);
  assert.deepEqual(posA, posB);

  // Buffer cap check on huge maps
  const buf = computeAtmosphereBufferSize(4000, 4000, 3);
  assert.ok(buf.width * buf.height <= MAP_ATMOSPHERE_MAX_BUFFER_PIXELS);

  // Bloom clamping check across many lamps
  const manyLights = Array.from({ length: 40 }, (_, i) => ({
    buildingId: `b_${i}`,
    xTiles: i % 8,
    yTiles: Math.floor(i / 8),
    radiusTiles: 2.5,
    intensity: 1,
    color: '#ffa84c',
    kind: 'hearth' as const,
    flicker: true,
  }));
  const halos = computeBuildingBloomHalos(manyLights, 1);
  const totalAlpha = halos.reduce((acc, h) => acc + h.alpha, 0);
  assert.ok(totalAlpha <= 0.5, `Bloom total alpha must be clamped smoothly, got ${totalAlpha}`);
});

test('P8.22 skyClockSpeed: single live multiplication, zero jump on speed change, offline reconcile stays 1x', async () => {
  assert.deepEqual(SKY_CLOCK_SPEED_OPTIONS, [0.5, 1, 2, 4, 8]);
  assert.equal(isValidSkyClockSpeed(2), true);
  assert.equal(isValidSkyClockSpeed(3), false);
  assert.equal(sanitizeGraphicsSettings({ ...DEFAULT_GRAPHICS_SETTINGS, skyClockSpeed: 99 }).skyClockSpeed, 1);
  assert.equal(applyGraphicsPreset(setSkyClockSpeed(DEFAULT_GRAPHICS_SETTINGS, 4), 'low').skyClockSpeed, 4);

  let wallNow = 1_000_000;
  const startAcc = 8 * 60 * GAME_MINUTE_MS;
  const storage = createMemorySkyStorage({
    version: SKY_CLOCK_RECORD_VERSION,
    accumulatedMs: startAcc,
    lastReconciledAt: wallNow,
    lastSeenAt: wallNow,
  });

  const ctrl = new SkyClockController({
    storage,
    now: () => wallNow,
    isVisible: () => true,
    instanceId: 'popup-test',
    clockSpeed: 4,
  });
  await ctrl.init([]);
  assert.equal(ctrl.getAccumulatedMs(), startAcc);

  // Advance 10 real seconds while popup is visible at 4x -> exactly +40s (40,000 ms)
  wallNow += 10_000;
  await ctrl.tick([]);
  assert.equal(ctrl.getAccumulatedMs(), startAcc + 40_000);

  // Switching speed mid-day to 0.5x causes ZERO jump
  const beforeSwitch = ctrl.getAccumulatedMs();
  ctrl.setClockSpeed(0.5);
  assert.equal(ctrl.getAccumulatedMs(), beforeSwitch);

  // Advance 10 real seconds at 0.5x -> exactly +5s (5,000 ms)
  wallNow += 10_000;
  await ctrl.tick([]);
  assert.equal(ctrl.getAccumulatedMs(), beforeSwitch + 5_000);

  // Invalid speed falls back to 1x
  ctrl.setClockSpeed(999);
  assert.equal(ctrl.getClockSpeed(), 1);

  // Offline reconcile with an active session stays strictly 1x
  const offlineStorage = createMemorySkyStorage({
    version: SKY_CLOCK_RECORD_VERSION,
    accumulatedMs: startAcc,
    lastReconciledAt: 100_000,
    lastSeenAt: 100_000,
  });
  const offlineCtrl = new SkyClockController({
    storage: offlineStorage,
    now: () => 160_000, // 60s later
    isVisible: () => false,
    instanceId: 'popup-offline',
    clockSpeed: 8,
  });
  await offlineCtrl.init([
    {
      id: 'sess-1',
      mode: 'COUNTDOWN',
      status: 'RUNNING',
      profileId: 'default',
      targetMinutes: 25,
      startedAt: 100_000,
      lastHeartbeatAt: 160_000,
      pauseHistory: [],
      pauseCount: 0,
      maxPauses: 3,
      accumulatedPausedMs: 0,
      isStrictMode: false,
      expectedEndAt: 100_000 + 25 * 60_000,
      rewardClaimed: false,
    } as never,
  ]);
  assert.equal(offlineCtrl.getAccumulatedMs(), startAcc + 60_000);
});

test('P8.22 MapAtmospherePerformanceMonitor: independent full -> simple -> off step-down', () => {
  const monitor = new MapAtmospherePerformanceMonitor({
    windowSize: 60,
    minSamples: MAP_ATMOSPHERE_MIN_SAMPLES,
    budgetMs: 2,
  });
  assert.equal(stepDownMapAtmosphereLevel('full'), 'simple');
  assert.equal(stepDownMapAtmosphereLevel('simple'), 'off');
  assert.equal(stepDownMapAtmosphereLevel('off'), 'off');

  let steppedTo: string | null = null;
  for (let i = 0; i < MAP_ATMOSPHERE_MIN_SAMPLES; i++) {
    const res = monitor.recordFrame(3.4, 'full', true, 1000 + i * 50);
    if (res.steppedDown) steppedTo = res.nextLevel;
  }
  assert.equal(steppedTo, 'simple');

  steppedTo = null;
  for (let i = 0; i < MAP_ATMOSPHERE_MIN_SAMPLES; i++) {
    const res = monitor.recordFrame(3.1, 'simple', true, 3000 + i * 50);
    if (res.steppedDown) steppedTo = res.nextLevel;
  }
  assert.equal(steppedTo, 'off');

  const snap = monitor.getDiagnosticsSnapshot({
    mapAtmosphereLevel: 'off',
    mapAtmosphereBackend: 'off',
  });
  assert.equal(snap.mapAtmosphereLevel, 'off');
  assert.equal(snap.mapAtmosphereBackend, 'off');
});
