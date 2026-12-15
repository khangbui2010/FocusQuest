import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RewardEngine } from '../../src/core/reward/rewardEngine.ts';
import { MultiplierRules } from '../../src/core/reward/multiplierRules.ts';
import { getSessionRewardPreview } from '../../src/core/reward/rewardPreview.ts';

test('AUD-016: MultiplierRules.getSessionMultiplier rejects NaN, Infinity, and negative inputs cleanly', () => {
  assert.strictEqual(MultiplierRules.getSessionMultiplier(NaN), 1.0);
  assert.strictEqual(MultiplierRules.getSessionMultiplier(-10), 1.0);
  assert.strictEqual(MultiplierRules.getSessionMultiplier(-Infinity), 1.0);
  assert.strictEqual(MultiplierRules.getSessionMultiplier(Infinity), 1.0);
});

test('AUD-016: RewardEngine.calculateReward guards NaN, Infinity, negative, and zero-target inputs', () => {
  const engine = new RewardEngine();

  // STOPWATCH with NaN actualFocusMinutes must NOT bypass 5-minute threshold or yield NaN
  const swNaN = engine.calculateReward({
    mode: 'STOPWATCH',
    status: 'COMPLETED',
    targetMinutes: 0,
    actualFocusMinutes: NaN,
  });
  assert.strictEqual(swNaN.isThresholdMet, false);
  assert.strictEqual(swNaN.coinsEarned, 0);
  assert.strictEqual(swNaN.xpEarned, 0);
  assert.ok(Number.isFinite(swNaN.actualFocusMinutes));

  // STOPWATCH with Infinity must NOT award Infinity coins/XP
  const swInf = engine.calculateReward({
    mode: 'STOPWATCH',
    status: 'COMPLETED',
    targetMinutes: 0,
    actualFocusMinutes: Infinity,
  });
  assert.ok(Number.isFinite(swInf.coinsEarned) && swInf.coinsEarned >= 0);
  assert.ok(Number.isFinite(swInf.xpEarned) && swInf.xpEarned >= 0);
  assert.strictEqual(swInf.coinsEarned, 0);
  assert.strictEqual(swInf.xpEarned, 0);

  // COUNTDOWN with targetMinutes <= 0 while RUNNING must NOT auto-complete (0 >= 0)
  const cdZeroRunning = engine.calculateReward({
    mode: 'COUNTDOWN',
    status: 'RUNNING',
    targetMinutes: 0,
    actualFocusMinutes: 0,
  });
  assert.strictEqual(cdZeroRunning.isCompleted, false);
  assert.strictEqual(cdZeroRunning.coinsEarned, 0);

  // COUNTDOWN with negative or NaN targetMinutes must return finite non-negative 0
  const cdNeg = engine.calculateReward({
    mode: 'COUNTDOWN',
    status: 'COMPLETED',
    targetMinutes: -25,
    actualFocusMinutes: 25,
  });
  assert.strictEqual(cdNeg.isCompleted, false);
  assert.strictEqual(cdNeg.coinsEarned, 0);
  assert.strictEqual(cdNeg.xpEarned, 0);

  const cdNaN = engine.calculateReward({
    mode: 'COUNTDOWN',
    status: 'COMPLETED',
    targetMinutes: NaN,
    actualFocusMinutes: NaN,
    lockedMultiplier: NaN,
  });
  assert.strictEqual(cdNaN.isCompleted, false);
  assert.strictEqual(cdNaN.coinsEarned, 0);
  assert.strictEqual(cdNaN.xpEarned, 0);
  assert.ok(Number.isFinite(cdNaN.multiplier));
});

test('AUD-016: RewardEngine Pomodoro & interrupted helpers reject NaN, negative, and zero-target inputs', () => {
  const engine = new RewardEngine();

  const interruptedNaN = engine.calculateInterruptedStopwatchReward(NaN);
  assert.strictEqual(interruptedNaN.actualFocusMinutes, 0);
  assert.strictEqual(interruptedNaN.multiplier, 1.0);
  assert.strictEqual(interruptedNaN.coinsEarned, 0);

  const pomoCumNeg = engine.calculatePomodoroCumulativeReward({
    mode: 'POMODORO_COUNTDOWN',
    totalCompletedFocusMinutes: -30,
  });
  assert.strictEqual(pomoCumNeg.totalCoins, 0);
  assert.strictEqual(pomoCumNeg.totalXp, 0);
  assert.strictEqual(pomoCumNeg.multiplier, 1.0);

  const pomoCumNaN = engine.calculatePomodoroCumulativeReward({
    mode: 'POMODORO_STOPWATCH',
    totalCompletedFocusMinutes: NaN,
  });
  assert.strictEqual(pomoCumNaN.totalCoins, 0);
  assert.strictEqual(pomoCumNaN.totalXp, 0);
  assert.strictEqual(pomoCumNaN.multiplier, 1.0);

  const pomoCdZeroTarget = engine.calculatePomodoroIntervalReward({
    mode: 'POMODORO_COUNTDOWN',
    focusMinutes: 0,
    targetMinutes: 0,
  });
  assert.strictEqual(pomoCdZeroTarget.isCompleted, false);
  assert.strictEqual(pomoCdZeroTarget.coinsEarned, 0);

  const pomoCdNaN = engine.calculatePomodoroIntervalReward({
    mode: 'POMODORO_COUNTDOWN',
    focusMinutes: NaN,
    targetMinutes: NaN,
  });
  assert.strictEqual(pomoCdNaN.isCompleted, false);
  assert.strictEqual(pomoCdNaN.coinsEarned, 0);
  assert.strictEqual(pomoCdNaN.xpEarned, 0);

  const pomoSwNaN = engine.calculatePomodoroIntervalReward({
    mode: 'POMODORO_STOPWATCH',
    focusMinutes: NaN,
    targetMinutes: 0,
  });
  assert.strictEqual(pomoSwNaN.isCompleted, false);
  assert.strictEqual(pomoSwNaN.coinsEarned, 0);
  assert.strictEqual(pomoSwNaN.xpEarned, 0);
});

test('AUD-016: getSessionRewardPreview sanitizes corrupted NaN/negative pomodoroState numbers', () => {
  const runningPreview = getSessionRewardPreview({
    mode: 'POMODORO_STOPWATCH',
    status: 'RUNNING',
    targetMinutes: 25,
    pomodoroState: {
      completedFocusCount: 2,
      totalCompletedFocusMinutes: NaN,
    },
  });
  assert.ok(Number.isFinite(runningPreview.coins));
  assert.ok(Number.isFinite(runningPreview.xp));
  assert.strictEqual(runningPreview.multiplier, 1.0);
  assert.strictEqual(runningPreview.coins, 0);

  const terminalPreview = getSessionRewardPreview({
    mode: 'POMODORO_STOPWATCH',
    status: 'COMPLETED',
    targetMinutes: 25,
    pomodoroState: {
      completedFocusCount: 1,
      totalCompletedFocusMinutes: NaN,
      accumulatedCoins: NaN,
      accumulatedXp: NaN,
    },
  });
  assert.ok(Number.isFinite(terminalPreview.coins));
  assert.ok(Number.isFinite(terminalPreview.xp));
  assert.strictEqual(terminalPreview.multiplier, 1.0);
  assert.strictEqual(terminalPreview.coins, 0);
});
