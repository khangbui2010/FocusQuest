import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_CYCLE_DURATION_MS,
  MAX_SKY_DARKNESS,
  PHASE_TRANSITION_WINDOW_MS,
  SKY_PHASES,
  getTimeOfDay,
  resolveSkyState,
} from '../../src/core/visuals/dayNightCycle.ts';

test('P8.1 Day/Night Config: 6 phases sum to exact 24 real minutes (1,440,000 ms) with capped darkness', () => {
  assert.equal(DAY_CYCLE_DURATION_MS, 24 * 60 * 1000);
  assert.equal(SKY_PHASES.length, 6);

  const ids = SKY_PHASES.map((p) => p.id);
  assert.deepEqual(ids, ['morning', 'afternoon', 'dusk', 'evening', 'night', 'dawn']);

  const totalMs = SKY_PHASES.reduce((sum, p) => sum + p.durationMs, 0);
  assert.equal(totalMs, DAY_CYCLE_DURATION_MS);

  for (const phase of SKY_PHASES) {
    assert.ok(phase.durationMs > PHASE_TRANSITION_WINDOW_MS);
    assert.ok(phase.darkness >= 0 && phase.darkness <= MAX_SKY_DARKNESS);
  }
  assert.equal(MAX_SKY_DARKNESS, 0.6);
});

test('P8.1 getTimeOfDay: starts at morning (bright daytime) and handles edge/corrupt inputs safely', () => {
  const start = getTimeOfDay(0);
  assert.equal(start.phase, 'morning');
  assert.equal(start.nextPhase, 'afternoon');
  assert.equal(start.darkness, 0);
  assert.equal(start.lightFactor, 0);
  assert.equal(start.progress, 0);

  for (const bad of [NaN, Infinity, -Infinity, -5000]) {
    const res = getTimeOfDay(bad);
    assert.equal(res.phase, 'morning');
    assert.equal(res.darkness, 0);
    assert.ok(Number.isFinite(res.progress));
  }

  // Exact modulo wrap across multiple days
  const dayPlus10m = getTimeOfDay(DAY_CYCLE_DURATION_MS * 3 + 600_000);
  const base10m = getTimeOfDay(600_000);
  assert.equal(dayPlus10m.phase, base10m.phase);
  assert.ok(Math.abs(dayPlus10m.darkness - base10m.darkness) < 1e-9);
});

test('P8.1 getTimeOfDay: resolves all 6 phase boundaries accurately', () => {
  assert.equal(getTimeOfDay(0).phase, 'morning');
  assert.equal(getTimeOfDay(287_999).phase, 'morning');

  assert.equal(getTimeOfDay(288_000).phase, 'afternoon');
  assert.equal(getTimeOfDay(575_999).phase, 'afternoon');

  assert.equal(getTimeOfDay(576_000).phase, 'dusk');
  assert.equal(getTimeOfDay(719_999).phase, 'dusk');

  assert.equal(getTimeOfDay(720_000).phase, 'evening');
  assert.equal(getTimeOfDay(911_999).phase, 'evening');

  assert.equal(getTimeOfDay(912_000).phase, 'night');
  assert.equal(getTimeOfDay(1_295_999).phase, 'night');

  assert.equal(getTimeOfDay(1_296_000).phase, 'dawn');
  assert.equal(getTimeOfDay(1_439_999).phase, 'dawn');

  assert.equal(getTimeOfDay(1_440_000).phase, 'morning');
});

test('P8.1 getTimeOfDay: smoothly interpolates darkness and lightFactor in last 18s of each phase', () => {
  // Morning is 0..288_000 -> plateau before 270_000, transition in [270_000..288_000)
  const morningPlateau = getTimeOfDay(200_000);
  assert.equal(morningPlateau.darkness, 0);

  const morningToAfternoonMid = getTimeOfDay(288_000 - PHASE_TRANSITION_WINDOW_MS / 2);
  assert.ok(morningToAfternoonMid.darkness > 0 && morningToAfternoonMid.darkness < 0.05);

  // Night (0.58) fading down toward Dawn (0.25) in final 18s before 1_296_000
  const nightSteady = getTimeOfDay(1_100_000);
  const nightEnding = getTimeOfDay(1_296_000 - 4_500);
  assert.ok(nightSteady.darkness <= 0.6);
  assert.ok(nightEnding.darkness < nightSteady.darkness);
  assert.ok(nightEnding.darkness > 0.25);

  // Dawn (0.25) fading cleanly down toward Morning (0.00) before wrap at 1_440_000
  const dawnEnding = getTimeOfDay(1_440_000 - 3_000);
  assert.ok(dawnEnding.darkness > 0 && dawnEnding.darkness < 0.25);
});

test('P8.1 resolveSkyState: always_day overrides clock to bright morning while clock preserves phase', () => {
  const nightClock = resolveSkyState(1_050_000, 'clock');
  assert.equal(nightClock.phase, 'night');
  assert.equal(nightClock.isAlwaysDay, false);
  assert.ok(nightClock.darkness > 0.4);
  assert.equal(nightClock.lightFactor, 1);

  const alwaysDay = resolveSkyState(1_050_000, 'always_day');
  assert.equal(alwaysDay.phase, 'morning');
  assert.equal(alwaysDay.isAlwaysDay, true);
  assert.equal(alwaysDay.darkness, 0);
  assert.equal(alwaysDay.lightFactor, 0);
});
