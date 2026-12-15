import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RewardEngine } from '../../src/core/reward/rewardEngine.ts';
import { MultiplierRules } from '../../src/core/reward/multiplierRules.ts';
import { getSessionRewardPreview } from '../../src/core/reward/rewardPreview.ts';
import { LevelSystem, calculatePlayerLevel } from '../../src/core/economy/levelSystem.ts';
import { getCoinBonusMultiplier } from '../../src/core/economy/coinBonus.ts';
import {
  applyCompletedSession,
  claimQuest,
  createInitialQuestState,
  getActiveQuestDefinitions,
} from '../../src/core/quests/questEngine.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { CivilizationCoordinator } from '../../src/background/civilizationCoordinator.ts';
import {
  createInitialCivilizationState,
  validateCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import {
  PATH_ITEM_ID,
  CIVILIZATION_ERAS,
  CivilizationEra,
  InventoryItemStack,
} from '../../src/core/civilization/buildingTypes.ts';
import { getAllBuildingDefinitions } from '../../src/core/civilization/buildingCatalog.ts';
import { CHUNK_WIDTH, CHUNK_HEIGHT } from '../../src/core/civilization/constants.ts';
import { AppError } from '../../src/types/errors.ts';
import type { PlayerEconomy, CoinBonus } from '../../src/types/economy.ts';
import type { SessionMode, SessionStatus } from '../../src/types/session.ts';
import { VILLAGER_ROLES } from '../../src/ui/components/civilization/spriteRegistry.ts';

function formatDateKey(nowMs: number): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]!;
}

function assertNoNonFiniteDeep(value: unknown, path = 'root'): void {
  if (typeof value === 'number') {
    assert.ok(Number.isFinite(value), `Non-finite number at ${path}: ${String(value)}`);
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertNoNonFiniteDeep(value[i], `${path}[${i}]`);
    }
    return;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      assertNoNonFiniteDeep(v, `${path}.${k}`);
    }
  }
}

test('P8.11 Seeded Fuzz: RewardEngine, MultiplierRules, LevelSystem, and QuestEngine preserve finite & monotonic invariants (1,500 trials)', () => {
  const rng = createMulberry32(0x5f3759df);
  const rewardEngine = new RewardEngine();
  const levelSystem = new LevelSystem();

  const modes: readonly SessionMode[] = ['COUNTDOWN', 'STOPWATCH'];
  const statuses: readonly SessionStatus[] = ['IDLE', 'RUNNING', 'PAUSED', 'COMPLETED', 'ABANDONED', 'INTERRUPTED'];
  const weirdNumbers = [0, -1, -25, 4, 5, 29.9, 30, 59.5, 60, 180, 240, NaN, Infinity, -Infinity];

  for (let i = 0; i < 1000; i++) {
    const mode = pick(rng, modes);
    const status = pick(rng, statuses);
    const targetMinutes = rng() < 0.25 ? pick(rng, weirdNumbers) : rng() * 240;
    const actualFocusMinutes = rng() < 0.25 ? pick(rng, weirdNumbers) : rng() * 240;
    const lockedMultiplier =
      rng() < 0.2 ? pick(rng, weirdNumbers) : rng() < 0.5 ? 1.0 + rng() * 1.5 : undefined;
    const coinBonuses: CoinBonus[] =
      rng() < 0.3
        ? [{ id: 'b1', source: 'BUILDING', rate: rng() < 0.2 ? NaN : rng() * 0.5 }]
        : [];

    const mult = MultiplierRules.getSessionMultiplier(actualFocusMinutes);
    assert.ok(Number.isFinite(mult) && mult >= 1.0 && mult <= 2.5);

    const reward = rewardEngine.calculateReward({
      mode,
      status,
      targetMinutes,
      actualFocusMinutes,
      lockedMultiplier,
      coinBonuses,
    });
    assertNoNonFiniteDeep(reward, `reward[${i}]`);
    assert.ok(reward.coinsEarned >= 0);
    assert.ok(reward.xpEarned >= 0);
    assert.ok(reward.eligibleMinutes >= 0);
    assert.ok(reward.actualFocusMinutes >= 0);
    assert.ok(reward.multiplier >= 1.0);
    assert.ok((reward.coinBonusMultiplier ?? 1) >= 1.0);

    const pomoCum = rewardEngine.calculatePomodoroCumulativeReward({
      mode: rng() < 0.5 ? 'POMODORO_COUNTDOWN' : 'POMODORO_STOPWATCH',
      totalCompletedFocusMinutes: actualFocusMinutes,
      coinBonuses,
    });
    assertNoNonFiniteDeep(pomoCum, `pomoCum[${i}]`);
    assert.ok(pomoCum.totalCoins >= 0 && pomoCum.totalXp >= 0);

    const pomoInt = rewardEngine.calculatePomodoroIntervalReward({
      mode: rng() < 0.5 ? 'POMODORO_COUNTDOWN' : 'POMODORO_STOPWATCH',
      focusMinutes: actualFocusMinutes,
      targetMinutes,
      lockedMultiplier,
      coinBonuses,
    });
    assertNoNonFiniteDeep(pomoInt, `pomoInt[${i}]`);
    assert.ok(pomoInt.coinsEarned >= 0 && pomoInt.xpEarned >= 0);

    const preview = getSessionRewardPreview({
      mode: rng() < 0.5 ? mode : rng() < 0.5 ? 'POMODORO_COUNTDOWN' : 'POMODORO_STOPWATCH',
      status,
      targetMinutes,
      actualFocusMinutes,
      lockedMultiplier,
      coinBonusRate: rng() < 0.2 ? NaN : rng() * 0.5,
      pomodoroState: {
        completedFocusCount: rng() < 0.2 ? NaN : randInt(rng, 0, 5),
        totalCompletedFocusMinutes: rng() < 0.2 ? NaN : rng() * 200,
        accumulatedCoins: rng() < 0.2 ? NaN : rng() * 500,
        accumulatedXp: rng() < 0.2 ? NaN : rng() * 1500,
      },
    });
    assertNoNonFiniteDeep(preview, `preview[${i}]`);
    assert.ok(preview.coins >= 0 && preview.xp >= 0);
  }

  // Monotonic LevelSystem check across 500 XP samples including adversarial numbers
  let prevLevel = 1;
  for (let i = 0; i < 500; i++) {
    const xp = i * 37.5 + rng() * 50;
    const progress = levelSystem.calculateLevel(xp);
    assertNoNonFiniteDeep(progress, `level[${i}]`);
    assert.ok(progress.level >= prevLevel, `Level regressed at xp=${xp}`);
    assert.ok(progress.progressPercentage >= 0 && progress.progressPercentage <= 100);
    assert.ok(progress.currentLevelXP >= 0 && progress.currentLevelXP < progress.xpForNextLevel);
    prevLevel = progress.level;
  }
  assert.strictEqual(levelSystem.calculateLevel(NaN).level, 1);
  assert.strictEqual(levelSystem.calculateLevel(-500).level, 1);
  assert.strictEqual(levelSystem.calculateLevel(Infinity).level, 1);
  assert.strictEqual(getCoinBonusMultiplier([{ id: 'x', source: 'BUILDING', rate: NaN }]), 1);

  // QuestEngine seeded session & claim fuzz
  const baseMs = Date.UTC(2026, 6, 15, 10, 0, 0);
  let questState = createInitialQuestState(baseMs, { salt: 'fuzz-salt' });
  for (let step = 0; step < 120; step++) {
    const nowMs = baseMs + step * 4 * 3600 * 1000;
    const dateKey = formatDateKey(nowMs);
    questState = applyCompletedSession(
      questState,
      {
        completedDateKey: dateKey,
        completedFocusMinutes: randInt(rng, 5, 90),
      },
      nowMs
    );
    for (const kind of ['DAILY', 'WEEKLY'] as const) {
      const defs = getActiveQuestDefinitions(kind, questState);
      for (const def of defs) {
        const res = claimQuest(questState, kind, def.id, nowMs);
        questState = res.state;
        assert.ok(Number.isFinite(res.coins) && res.coins >= 0);
        assert.ok(Number.isFinite(res.xp) && res.xp >= 0);
        const replay = claimQuest(questState, kind, def.id, nowMs);
        assert.strictEqual(replay.claimed, false);
        assert.strictEqual(replay.coins, 0);
      }
    }
    assertNoNonFiniteDeep(questState, `questState[${step}]`);
  }
});

test('P8.11 Seeded Fuzz: CivilizationCoordinator preserves grid validity, Coin conservation, and XP/Level invariants (300 randomized transactions)', async () => {
  const rng = createMulberry32(0xdeadbeef);
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);

  const initialCoins = 150_000;
  let expectedCoins = initialCoins;
  let currentNow = Date.UTC(2026, 6, 15, 12, 0, 0);

  await adapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: 14,
    [STORAGE_KEYS.ECONOMY]: {
      focusCoins: initialCoins,
      totalXP: 0,
      level: 1,
    } satisfies PlayerEconomy,
    [STORAGE_KEYS.CIVILIZATION]: createInitialCivilizationState(),
  });

  const coordinator = new CivilizationCoordinator(storage, { allowEraAdvance: true });
  await coordinator.ensureInitialized();

  const allDefs = getAllBuildingDefinitions();
  const validIds = allDefs.map((d) => d.id);
  const purchasableIds = [...validIds, PATH_ITEM_ID, 'non_existent_building'];

  // Step 0: Select founder first
  await coordinator.selectFounder({ role: 'crafter' });

  for (let step = 0; step < 300; step++) {
    const civ = await coordinator.getCivilizationState();
    const econBefore = await storage.getEconomy();
    const roll = rng();

    try {
      if (roll < 0.14) {
        // Focus time progression + reward injection via storage commit (atomic Coin+XP+DailyStats+CivJobs)
        const focusMins = randInt(rng, 10, 600);
        const bonusCoins = 1000;
        const bonusXp = 500;
        currentNow += 60_000;
        const dateKey = formatDateKey(currentNow);
        await storage.commitSessionOutcome({
          session: {
            id: `fuzz-sess-${step}`,
            mode: 'COUNTDOWN',
            profileId: 'p1',
            status: 'COMPLETED',
            targetMinutes: focusMins,
            lockedMultiplier: 1.0,
            startedAt: currentNow - focusMins * 60_000,
            currentPauseStartedAt: null,
            pauseCount: 0,
            totalPauseMs: 0,
            pauseHistory: [],
            lastHeartbeatAt: currentNow,
            completedAt: currentNow,
            rewardProcessed: true,
          },
          economyDelta: {
            coins: bonusCoins,
            xp: bonusXp,
          },
          dailyStatDelta: {
            date: dateKey,
            focusMinutes: focusMins,
            completedFocusMinutes: focusMins,
            isCompleted: true,
            isAbandoned: false,
            coins: bonusCoins,
            xp: bonusXp,
          },
          advanceCivilizationJobsSeconds: focusMins * 60,
        });
        expectedCoins += bonusCoins;
      } else if (roll < 0.34) {
        // Purchase building or path
        const defId = pick(rng, purchasableIds);
        const qty = defId === PATH_ITEM_ID ? randInt(rng, 1, 10) : randInt(rng, 1, 2);
        const purchase = await coordinator.purchaseBuildings({
          definitionId: defId,
          quantity: qty,
          expectedEra: civ.era,
          clientTxId: `fuzz-buy-${step}`,
        });
        expectedCoins -= purchase.totalCoinsSpent;
      } else if (roll < 0.56) {
        // Confirm placements from inventory
        const items: readonly InventoryItemStack[] = civ.inventory ?? [];
        if (items.length > 0) {
          const stack = pick(rng, items);
          const chunk = pick(rng, civ.grid.chunks);
          const x = chunk.origin.x + randInt(rng, -1, CHUNK_WIDTH);
          const y = chunk.origin.y + randInt(rng, -1, CHUNK_HEIGHT);
          const txId = `fuzz-place-${step}`;
          if (stack.definitionId === PATH_ITEM_ID) {
            await coordinator.confirmPlacements({
              clientTxId: txId,
              expectedEra: civ.era,
              placements: [],
              paths: [
                { x, y, conn: 0 },
                { x: x + 1, y, conn: 0 },
              ],
            });
          } else {
            await coordinator.confirmPlacements({
              clientTxId: txId,
              expectedEra: civ.era,
              placements: [{ definitionId: stack.definitionId, position: { x, y } }],
            });
          }
        }
      } else if (roll < 0.64) {
        // Remove paths (refunds back to inventory, 0 Coins)
        const paths = civ.paths ?? [];
        if (paths.length > 0) {
          const target = pick(rng, paths);
          await coordinator.removePaths({
            coords: [{ x: target.x, y: target.y }],
            expectedEra: civ.era,
            clientTxId: `fuzz-rmpath-${step}`,
          });
        }
      } else if (roll < 0.74) {
        // Single-level upgrade
        if (civ.buildings.length > 0) {
          const b = pick(rng, civ.buildings);
          const upg = await coordinator.upgradeBuilding({
            buildingId: b.id,
            expectedLevel: b.level,
          });
          expectedCoins -= upg.cost;
        }
      } else if (roll < 0.80) {
        // Multi-level upgrade
        if (civ.buildings.length > 0) {
          const b = pick(rng, civ.buildings);
          const upgMulti = await coordinator.upgradeBuildingToLevel({
            buildingId: b.id,
            targetLevel: b.level + randInt(rng, 1, 3),
            expectedLevel: b.level,
          });
          expectedCoins -= upgMulti.totalCost;
        }
      } else if (roll < 0.85) {
        // Cancel construction job
        const jobs = civ.jobs ?? [];
        if (jobs.length > 0) {
          const job = pick(rng, jobs);
          const cancelRes = await coordinator.cancelConstructionJob({ jobId: job.id });
          expectedCoins += cancelRes.refundedCoins;
        }
      } else if (roll < 0.89) {
        // Remove building
        if (civ.buildings.length > 0) {
          const b = pick(rng, civ.buildings);
          const rem = await coordinator.removeBuilding({ buildingInstanceId: b.id });
          expectedCoins += rem.refundedCoins ?? 0;
        }
      } else if (roll < 0.93) {
        // Expand land on chunk-aligned coordinates
        const originX = randInt(rng, -1, 3) * CHUNK_WIDTH;
        const originY = randInt(rng, -1, 3) * CHUNK_HEIGHT;
        const exp = await coordinator.expandLand({ origin: { x: originX, y: originY } });
        expectedCoins -= exp.cost;
      } else if (roll < 0.97) {
        // Recruit villager
        const role = pick(rng, VILLAGER_ROLES);
        const rec = await coordinator.recruitVillager({ role });
        expectedCoins -= rec.cost;
      } else {
        // Advance Era (when eligible)
        const nextEraIdx = Math.min(CIVILIZATION_ERAS.length - 1, CIVILIZATION_ERAS.indexOf(civ.era) + 1);
        const targetEra: CivilizationEra = CIVILIZATION_ERAS[nextEraIdx]!;
        const adv = await coordinator.advanceEra({
          fromEra: civ.era,
          targetEra,
        });
        expectedCoins = adv.economy.focusCoins;
        const expectedFromFormula =
          econBefore.focusCoins - adv.cost + (adv.inventoryRefundCoins ?? 0);
        assert.ok(
          Math.abs(adv.economy.focusCoins - expectedFromFormula) < 1e-6,
          `Era advance coins mismatch: got ${adv.economy.focusCoins}, expected ${expectedFromFormula}`
        );
      }
    } catch (err) {
      assert.ok(
        err instanceof AppError,
        `Unexpected non-AppError crash at step ${step}: ${err instanceof Error ? err.stack : String(err)}`
      );
    }

    // Universal post-transaction invariants (must hold even after rejected ops)
    const afterCiv = await coordinator.getCivilizationState();
    const afterEcon = await storage.getEconomy();

    assertNoNonFiniteDeep(afterEcon, `afterEcon[${step}]`);
    assertNoNonFiniteDeep(afterCiv, `afterCiv[${step}]`);

    assert.ok(afterEcon.focusCoins >= 0, `Negative coins at step ${step}: ${afterEcon.focusCoins}`);
    assert.ok(afterEcon.totalXP >= 0, `Negative XP at step ${step}: ${afterEcon.totalXP}`);
    assert.strictEqual(
      afterEcon.level,
      calculatePlayerLevel(afterEcon.totalXP),
      `Level out of sync at step ${step}`
    );
    assert.ok(
      Math.abs(afterEcon.focusCoins - expectedCoins) < 1e-6,
      `Coin conservation violated at step ${step}: actual=${afterEcon.focusCoins} expected=${expectedCoins}`
    );

    const validation = validateCivilizationState(afterCiv);
    assert.strictEqual(
      validation.isValid,
      true,
      `Invalid civilization state at step ${step}: ${validation.errors.join('; ')}`
    );
  }
});
