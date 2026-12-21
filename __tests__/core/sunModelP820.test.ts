import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SUN_SCHEDULE,
  SUN_TUNING,
  clampShadowLengthForHeight,
  computeShadowAffineMatrix,
  computeVillagerShadowCssVars,
  getFractionalGameMinutesFromSkyState,
  getSunScheduleFromSkySchedule,
  getSunState,
  hasSunChangedSignificantly,
} from '../../src/core/visuals/sunModel.ts';
import { SKY_PHASE_SCHEDULE, getTimeOfDay } from '../../src/core/visuals/dayNightCycle.ts';

test('P8.20 sunModel: schedule derives directly from SKY_PHASE_SCHEDULE (05:00 -> 19:00)', () => {
  const schedule = getSunScheduleFromSkySchedule(SKY_PHASE_SCHEDULE);
  assert.equal(schedule.sunriseMinutes, 300); // dawn start 05:00
  assert.equal(schedule.sunsetMinutes, 1140); // dusk end 19:00
  assert.deepEqual(schedule, DEFAULT_SUN_SCHEDULE);
});

test('P8.20 sunModel: sunrise/noon/sunset shadow directions match north-up east-right compass', () => {
  // Morning just after sunrise (05:30 = 330m): sun in east (+x) -> shadow points west/left (-x)
  const morning = getSunState(330);
  assert.equal(morning.daylight, true);
  assert.ok(morning.shadowDir.x < -0.9, `expected morning shadow left, got ${morning.shadowDir.x}`);
  assert.ok(morning.shadowDir.y < 0, 'expected slight north component during daytime');

  // Solar noon (12:00 = 720m): f = 0.5 -> sun directly south (+y) -> shadow points straight north (0, -1)
  const noon = getSunState(720);
  assert.equal(noon.daylight, true);
  assert.ok(Math.abs(noon.dayProgress - 0.5) < 1e-6);
  assert.ok(Math.abs(noon.shadowDir.x) < 1e-6, `expected noon dx ~ 0, got ${noon.shadowDir.x}`);
  assert.ok(noon.shadowDir.y < -0.999, `expected noon dy ~ -1, got ${noon.shadowDir.y}`);
  assert.ok(Math.abs(noon.elevationDeg - SUN_TUNING.E_MAX_DEG) < 1e-6);
  assert.ok(noon.length < morning.length, 'noon shadow must be shorter than morning shadow');

  // Afternoon just before sunset (18:30 = 1110m): sun in west (-x) -> shadow points east/right (+x)
  const afternoon = getSunState(1110);
  assert.equal(afternoon.daylight, true);
  assert.ok(afternoon.shadowDir.x > 0.9, `expected afternoon shadow right, got ${afternoon.shadowDir.x}`);
  assert.ok(afternoon.length > noon.length, 'afternoon shadow must lengthen again');
});

test('P8.20 sunModel: continuous smooth motion with zero jumps across entire 24h cycle', () => {
  let prev = getSunState(0);
  for (let m = 0.5; m <= 1440; m += 0.5) {
    const curr = getSunState(m);
    assert.ok(
      Math.abs(curr.intensity - prev.intensity) < 0.02,
      `intensity jump at ${m}m: ${prev.intensity} -> ${curr.intensity}`
    );
    assert.ok(
      Math.abs(curr.elevationDeg - prev.elevationDeg) < 0.5,
      `elevation jump at ${m}m: ${prev.elevationDeg} -> ${curr.elevationDeg}`
    );
    if (curr.daylight && prev.daylight) {
      assert.ok(
        Math.abs(curr.length - prev.length) < 0.05,
        `length jump at ${m}m: ${prev.length} -> ${curr.length}`
      );
      assert.ok(
        Math.abs(curr.shadowDir.x - prev.shadowDir.x) < 0.02 &&
          Math.abs(curr.shadowDir.y - prev.shadowDir.y) < 0.02,
        `shadowDir jump at ${m}m`
      );
    }
    prev = curr;
  }
});

test('P8.20 sunModel: night & exact sunrise/sunset have intensity 0; length respects L_MAX and 96px cap', () => {
  for (const nightMin of [0, 120, 299.9, 300, 1140, 1140.1, 1320, 1439]) {
    const s = getSunState(nightMin);
    assert.equal(s.daylight, false, `expected night at ${nightMin}m`);
    assert.equal(s.intensity, 0, `expected intensity 0 at ${nightMin}m`);
  }

  // Low sun near sunrise clamps length to L_MAX
  const lowSun = getSunState(301);
  assert.equal(lowSun.length, SUN_TUNING.L_MAX);
  assert.ok(lowSun.intensity > 0 && lowSun.intensity < SUN_TUNING.BASE_ALPHA);

  // Tall sprite (80px) gets capped so shadow span <= 96px
  const capped = clampShadowLengthForHeight(SUN_TUNING.L_MAX, 80, SUN_TUNING.MAX_SHADOW_SPAN_PX);
  assert.ok(capped * 80 <= SUN_TUNING.MAX_SHADOW_SPAN_PX + 1e-6);

  // Custom schedule support
  const custom = getSunState(600, { sunriseMinutes: 360, sunsetMinutes: 840 });
  assert.equal(custom.daylight, true);
  assert.ok(Math.abs(custom.dayProgress - 0.5) < 1e-6);
});

test('P8.20 sunModel: fractional minutes from SkyState, affine matrix mapping, and villager CSS vars', () => {
  const skyA = getTimeOfDay(480_000);
  const skyB = getTimeOfDay(480_500);
  const minA = getFractionalGameMinutesFromSkyState(skyA);
  const minB = getFractionalGameMinutesFromSkyState(skyB);
  assert.ok(minB > minA && Math.abs(minB - minA - 0.5) < 1e-6);

  const mat = computeShadowAffineMatrix({
    originX: 100,
    originY: 40,
    yBase: 30,
    length: 1.5,
    dirX: -0.8,
    dirY: -0.6,
    depthOffsetK: 16,
  });
  // Verify top-left sprite pixel (u=0, v=0) transforms to exact analytical point
  const xPrime = mat.a * 0 + mat.c * 0 + mat.e;
  const yPrime = mat.b * 0 + mat.d * 0 + mat.f;
  assert.ok(Math.abs(xPrime - (100 + 0 + 1.5 * -0.8 * 30)) < 1e-6);
  assert.ok(Math.abs(yPrime - (40 + 30 + 1.5 * -0.6 * 30 - 16)) < 1e-6);

  const noon = getSunState(720);
  const night = getSunState(60);
  const vOn = computeVillagerShadowCssVars(noon, true);
  const vOff = computeVillagerShadowCssVars(noon, false);
  const vNight = computeVillagerShadowCssVars(night, true);
  assert.equal(vOn.visible, true);
  assert.ok(Number(vOn['--shadow-alpha']) > 0);
  assert.ok(Number(vOn['--shadow-alpha']) < noon.intensity, 'villager shadow lighter than building');
  assert.equal(vOff.visible, false);
  assert.equal(vOff['--shadow-alpha'], '0');
  assert.equal(vNight.visible, false);

  assert.equal(hasSunChangedSignificantly(noon, noon), false);
  assert.equal(hasSunChangedSignificantly(noon, night), true);
  assert.equal(hasSunChangedSignificantly(night, getSunState(61)), false);
});
