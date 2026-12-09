import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_CYCLE_DURATION_MS,
  DEFAULT_GAME_TIME_MINUTES,
  DEFAULT_SKY_CLOCK_MS,
  GAME_MINUTES_PER_DAY,
  GAME_MINUTE_MS,
  MAX_SKY_DARKNESS,
  PHASE_TRANSITION_WINDOW_MS,
  SKY_PHASE_ORDER,
  SKY_PHASE_SCHEDULE,
  formatGameTimeHHMM,
  gameMinutesToMs,
  getTimeOfDay,
  migrateV1AccumulatedMsToV2,
  msToGameMinutes,
  parseHHMMToMinutes,
  resolveSkyState,
} from '../../src/core/visuals/dayNightCycle.ts';

test('P8.1b Day/Night Config: 24h schedule sums to 1,440 game minutes (24 real mins = 1,440,000 ms) with capped darkness', () => {
  assert.equal(GAME_MINUTES_PER_DAY, 1440);
  assert.equal(GAME_MINUTE_MS, 1000);
  assert.equal(DAY_CYCLE_DURATION_MS, 24 * 60 * 1000);
  assert.equal(DEFAULT_GAME_TIME_MINUTES, 480); // 08:00
  assert.equal(DEFAULT_SKY_CLOCK_MS, 480_000);
  assert.equal(SKY_PHASE_SCHEDULE.length, 6);
  assert.deepEqual(
    SKY_PHASE_SCHEDULE.map((p) => p.id),
    SKY_PHASE_ORDER
  );

  const totalMs = SKY_PHASE_SCHEDULE.reduce((sum, p) => sum + p.durationMs, 0);
  assert.equal(totalMs, DAY_CYCLE_DURATION_MS);

  for (const phase of SKY_PHASE_SCHEDULE) {
    assert.ok(phase.durationMs > PHASE_TRANSITION_WINDOW_MS);
    assert.ok(phase.darkness >= 0 && phase.darkness <= MAX_SKY_DARKNESS);
  }
  assert.equal(MAX_SKY_DARKNESS, 0.6);
});

test('P8.1b Helpers: parseHHMMToMinutes and formatGameTimeHHMM handle boundaries & invalid values cleanly', () => {
  assert.equal(parseHHMMToMinutes('00:00'), 0);
  assert.equal(parseHHMMToMinutes('08:00'), 480);
  assert.equal(parseHHMMToMinutes('23:59'), 1439);
  assert.equal(parseHHMMToMinutes('24:00'), null);
  assert.equal(parseHHMMToMinutes('12:60'), null);
  assert.equal(parseHHMMToMinutes('8:00'), null);
  assert.equal(parseHHMMToMinutes('bad'), null);

  assert.equal(formatGameTimeHHMM(0), '00:00');
  assert.equal(formatGameTimeHHMM(480), '08:00');
  assert.equal(formatGameTimeHHMM(1439), '23:59');
  assert.equal(formatGameTimeHHMM(1440), '00:00');
  assert.equal(formatGameTimeHHMM(NaN), '08:00');

  assert.equal(msToGameMinutes(DEFAULT_SKY_CLOCK_MS), 480);
  assert.equal(gameMinutesToMs(1380), 1_380_000); // 23:00
});

test('P8.1b getTimeOfDay: defaults corrupt inputs to 08:00 morning and resolves 24h midnight wrap seamlessly', () => {
  const defaultState = getTimeOfDay(DEFAULT_SKY_CLOCK_MS);
  assert.equal(defaultState.phase, 'morning');
  assert.equal(defaultState.formattedTime, '08:00');
  assert.equal(defaultState.darkness, 0);
  assert.equal(defaultState.lightFactor, 0);

  for (const bad of [NaN, Infinity, -Infinity, -5000]) {
    const res = getTimeOfDay(bad);
    assert.equal(res.phase, 'morning');
    assert.equal(res.formattedTime, '08:00');
    assert.equal(res.darkness, 0);
    assert.ok(Number.isFinite(res.progress));
  }

  // Exact phase schedule across 24h clock
  assert.equal(getTimeOfDay(gameMinutesToMs(0)).phase, 'night');     // 00:00
  assert.equal(getTimeOfDay(gameMinutesToMs(299)).phase, 'night');   // 04:59
  assert.equal(getTimeOfDay(gameMinutesToMs(300)).phase, 'dawn');    // 05:00
  assert.equal(getTimeOfDay(gameMinutesToMs(420)).phase, 'morning'); // 07:00
  assert.equal(getTimeOfDay(gameMinutesToMs(720)).phase, 'afternoon'); // 12:00
  assert.equal(getTimeOfDay(gameMinutesToMs(1020)).phase, 'dusk');   // 17:00
  assert.equal(getTimeOfDay(gameMinutesToMs(1140)).phase, 'evening'); // 19:00
  assert.equal(getTimeOfDay(gameMinutesToMs(1320)).phase, 'night');  // 22:00

  // Continuous wrap across 23:59 -> 00:00 -> 00:01 (no discontinuity or darkness flicker)
  const preMidnight = getTimeOfDay(gameMinutesToMs(1439));
  const midnight = getTimeOfDay(gameMinutesToMs(0));
  const postMidnight = getTimeOfDay(gameMinutesToMs(1));
  assert.equal(preMidnight.phase, 'night');
  assert.equal(midnight.phase, 'night');
  assert.equal(postMidnight.phase, 'night');
  assert.equal(preMidnight.darkness, 0.58);
  assert.equal(midnight.darkness, 0.58);
  assert.equal(postMidnight.darkness, 0.58);
});

test('P8.1b getTimeOfDay: smoothly interpolates darkness across boundaries including night -> dawn (05:00)', () => {
  // Morning 07:00..12:00 plateau before transition window
  const morningPlateau = getTimeOfDay(gameMinutesToMs(540)); // 09:00
  assert.equal(morningPlateau.darkness, 0);

  // Night (0.58) fading down toward Dawn (0.25) in final 18s before 05:00 (300_000ms)
  const nightSteady = getTimeOfDay(gameMinutesToMs(180)); // 03:00
  const nightEnding = getTimeOfDay(300_000 - PHASE_TRANSITION_WINDOW_MS / 2); // ~04:51
  assert.equal(nightSteady.darkness, 0.58);
  assert.ok(nightEnding.darkness < nightSteady.darkness);
  assert.ok(nightEnding.darkness > 0.25);

  // Dawn (0.25) fading cleanly down toward Morning (0.00) before 07:00 (420_000ms)
  const dawnEnding = getTimeOfDay(420_000 - PHASE_TRANSITION_WINDOW_MS / 2);
  assert.ok(dawnEnding.darkness > 0 && dawnEnding.darkness < 0.25);

  // Evening (0.34) transitioning smoothly toward Night (0.58) before 22:00 (1_320_000ms)
  const eveningEnding = getTimeOfDay(1_320_000 - PHASE_TRANSITION_WINDOW_MS / 2);
  assert.ok(eveningEnding.darkness > 0.34 && eveningEnding.darkness < 0.58);
});

test('P8.1b migrateV1AccumulatedMsToV2 & resolveSkyState: preserves phases cleanly without always_day', () => {
  // v1 mid-morning (100_000ms) -> v2 morning (~07:00..12:00)
  const v2Morning = migrateV1AccumulatedMsToV2(100_000);
  assert.equal(resolveSkyState(v2Morning).phase, 'morning');

  // v1 mid-night (1_100_000ms) -> v2 night (~22:00..05:00)
  const v2Night = migrateV1AccumulatedMsToV2(1_100_000);
  const nightState = resolveSkyState(v2Night);
  assert.equal(nightState.phase, 'night');
  assert.ok(nightState.darkness > 0.4);
  assert.equal(nightState.lightFactor, 1);
  assert.equal('isAlwaysDay' in nightState, false);

  // Forced phase snaps cleanly to representative HH:MM of that phase
  const forcedNight = resolveSkyState(DEFAULT_SKY_CLOCK_MS, 'night');
  assert.equal(forcedNight.phase, 'night');
  assert.equal(forcedNight.formattedTime, '00:27');
});

test('P8.1b Benchmark: 10,000 resolveSkyState ticks run well under 0.05 ms/tick', () => {
  const start = performance.now();
  let sink = 0;
  for (let i = 0; i < 10_000; i += 1) {
    const st = resolveSkyState(DEFAULT_SKY_CLOCK_MS + i * 1000);
    sink += st.darkness;
  }
  const elapsedMs = performance.now() - start;
  const perTickMs = elapsedMs / 10_000;
  assert.ok(sink >= 0);
  assert.ok(perTickMs < 0.05, `Expected < 0.05 ms/tick, got ${perTickMs.toFixed(5)} ms/tick`);
});
