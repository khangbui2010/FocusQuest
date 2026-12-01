import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LEVEL_CONFIG,
  LevelSystem,
  calculateLevelProgress,
  calculatePlayerLevel,
} from '../../src/core/economy/levelSystem.ts';

test('LevelSystem: default config and exact level boundaries (Lv.1 -> Lv.5)', () => {
  assert.equal(DEFAULT_LEVEL_CONFIG.xpPerLevelBase, 100);

  // Level 1: 0 .. 99 XP (needs 100 XP)
  assert.deepStrictEqual(calculateLevelProgress(0), {
    level: 1,
    currentLevelXP: 0,
    xpForNextLevel: 100,
    progressPercentage: 0,
  });
  assert.deepStrictEqual(calculateLevelProgress(50), {
    level: 1,
    currentLevelXP: 50,
    xpForNextLevel: 100,
    progressPercentage: 50,
  });
  assert.deepStrictEqual(calculateLevelProgress(99), {
    level: 1,
    currentLevelXP: 99,
    xpForNextLevel: 100,
    progressPercentage: 99,
  });

  // Level 2: 100 .. 299 XP (needs 200 XP)
  assert.deepStrictEqual(calculateLevelProgress(100), {
    level: 2,
    currentLevelXP: 0,
    xpForNextLevel: 200,
    progressPercentage: 0,
  });
  assert.deepStrictEqual(calculateLevelProgress(200), {
    level: 2,
    currentLevelXP: 100,
    xpForNextLevel: 200,
    progressPercentage: 50,
  });
  assert.deepStrictEqual(calculateLevelProgress(299), {
    level: 2,
    currentLevelXP: 199,
    xpForNextLevel: 200,
    progressPercentage: 99,
  });

  // Level 3: 300 .. 599 XP (needs 300 XP)
  assert.equal(calculatePlayerLevel(300), 3);
  assert.equal(calculatePlayerLevel(599), 3);

  // Level 4: 600 .. 999 XP (needs 400 XP)
  assert.equal(calculatePlayerLevel(600), 4);
  assert.equal(calculatePlayerLevel(999), 4);

  // Level 5: 1000+ XP (needs 500 XP)
  assert.deepStrictEqual(calculateLevelProgress(1000), {
    level: 5,
    currentLevelXP: 0,
    xpForNextLevel: 500,
    progressPercentage: 0,
  });
});

test('LevelSystem: clamps negative XP to 0 and floors fractional XP cleanly', () => {
  assert.deepStrictEqual(calculateLevelProgress(-100), {
    level: 1,
    currentLevelXP: 0,
    xpForNextLevel: 100,
    progressPercentage: 0,
  });
  assert.deepStrictEqual(calculateLevelProgress(-0.5), {
    level: 1,
    currentLevelXP: 0,
    xpForNextLevel: 100,
    progressPercentage: 0,
  });
  assert.equal(calculatePlayerLevel(99.9), 1);
  assert.equal(calculatePlayerLevel(100.1), 2);
});

test('LevelSystem: custom xpPerLevelBase scales step costs deterministically', () => {
  const halfStepSystem = new LevelSystem({ xpPerLevelBase: 50 });
  assert.deepStrictEqual(halfStepSystem.calculateLevel(0), {
    level: 1,
    currentLevelXP: 0,
    xpForNextLevel: 50,
    progressPercentage: 0,
  });
  assert.deepStrictEqual(halfStepSystem.calculateLevel(50), {
    level: 2,
    currentLevelXP: 0,
    xpForNextLevel: 100,
    progressPercentage: 0,
  });
  assert.deepStrictEqual(halfStepSystem.calculateLevel(150), {
    level: 3,
    currentLevelXP: 0,
    xpForNextLevel: 150,
    progressPercentage: 0,
  });

  const doubleStepSystem = new LevelSystem({ xpPerLevelBase: 200 });
  assert.equal(doubleStepSystem.calculateLevel(199).level, 1);
  assert.equal(doubleStepSystem.calculateLevel(200).level, 2);
  assert.equal(doubleStepSystem.calculateLevel(600).level, 3);
});

test('LevelSystem: cumulative formula ((L-1)*L/2)*100 holds across Era milestones Lv.1..Lv.25', () => {
  for (let level = 1; level <= 25; level += 1) {
    const exactThresholdXP = ((level - 1) * level) / 2 * 100;
    const progressAtExact = calculateLevelProgress(exactThresholdXP);
    assert.equal(progressAtExact.level, level);
    assert.equal(progressAtExact.currentLevelXP, 0);
    assert.equal(progressAtExact.xpForNextLevel, level * 100);
    assert.equal(progressAtExact.progressPercentage, 0);
    assert.equal(calculatePlayerLevel(exactThresholdXP), level);

    if (level > 1) {
      assert.equal(calculatePlayerLevel(exactThresholdXP - 1), level - 1);
    }
  }
});

test('LevelSystem: handles NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER, and invalid xpPerLevelBase without hanging', () => {
  const baselineLv1 = {
    level: 1,
    currentLevelXP: 0,
    xpForNextLevel: 100,
    progressPercentage: 0,
  };

  assert.deepStrictEqual(calculateLevelProgress(Number.NaN), baselineLv1);
  assert.deepStrictEqual(calculateLevelProgress(Number.POSITIVE_INFINITY), baselineLv1);
  assert.deepStrictEqual(calculateLevelProgress(Number.NEGATIVE_INFINITY), baselineLv1);
  assert.equal(calculatePlayerLevel(Number.NaN), 1);

  const maxSafe = calculateLevelProgress(Number.MAX_SAFE_INTEGER);
  assert.ok(Number.isSafeInteger(maxSafe.level) && maxSafe.level > 1000);
  assert.ok(Number.isFinite(maxSafe.currentLevelXP) && maxSafe.currentLevelXP >= 0);
  assert.ok(maxSafe.progressPercentage >= 0 && maxSafe.progressPercentage <= 100);

  const invalidBaseZero = new LevelSystem({ xpPerLevelBase: 0 });
  assert.deepStrictEqual(invalidBaseZero.calculateLevel(150), {
    level: 2,
    currentLevelXP: 50,
    xpForNextLevel: 200,
    progressPercentage: 25,
  });

  const invalidBaseNaN = new LevelSystem({ xpPerLevelBase: Number.NaN });
  assert.equal(invalidBaseNaN.calculateLevel(300).level, 3);
});

