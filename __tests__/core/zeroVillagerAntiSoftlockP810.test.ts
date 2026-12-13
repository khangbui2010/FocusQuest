import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BASE_VILLAGER_CAPACITY,
  DWELLING_CREW_REQUIRED,
} from '../../src/core/civilization/constants.ts';
import { getBuildingDefinition } from '../../src/core/civilization/buildingCatalog.ts';
import {
  getEffectiveVillagerCapacityForEra,
  getVillagerRecruitCostForEra,
  evaluateVillagerRecruitmentForEra,
  VILLAGER_ERA_REGISTRY,
} from '../../src/core/civilization/villager.ts';
import {
  getEraMatchedPlaceJobSpec,
  getUpgradeJobSpec,
} from '../../src/core/civilization/jobs.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { CivilizationCoordinator } from '../../src/background/civilizationCoordinator.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';

const IMPLEMENTED_ERAS = [
  'STONE_AGE',
  'BRONZE_AGE',
  'IRON_AGE',
  'CLASSICAL',
  'MEDIEVAL',
  'RENAISSANCE',
] as const;

test('P8.10 Chặng F: Zero-villager anti-softlock holds across all Era 1-6 (BASE_VILLAGER_CAPACITY=1 + line_dwelling crew=1)', () => {
  assert.equal(BASE_VILLAGER_CAPACITY, 1);
  assert.equal(DWELLING_CREW_REQUIRED, 1);

  const dwellingDef = getBuildingDefinition('line_dwelling')!;
  assert.ok(dwellingDef);

  for (const era of IMPLEMENTED_ERAS) {
    const spec = VILLAGER_ERA_REGISTRY[era]!;
    assert.ok(spec, `Missing VILLAGER_ERA_REGISTRY for ${era}`);

    // Even with zero buildings & zero villagers, current Era capacity is 1
    assert.equal(getEffectiveVillagerCapacityForEra(undefined, era, era), 1);

    // Non-current Era without Dwelling gets 0 base slots
    if (era !== 'STONE_AGE') {
      assert.equal(getEffectiveVillagerCapacityForEra(undefined, 'STONE_AGE', era), 0);
    }

    const firstRole = spec.roles[0];
    const firstCost = getVillagerRecruitCostForEra(era, 0);
    const evalZeroCoins = evaluateVillagerRecruitmentForEra({
      role: firstRole,
      currentEra: era,
      buildings: [],
      villagers: [],
      founderRole: null,
      playerCoins: 0,
    });
    assert.equal(evalZeroCoins.canRecruit, false);
    assert.equal(evalZeroCoins.reason, 'CIV_VILLAGER_INSUFFICIENT_COINS');
    assert.equal(evalZeroCoins.capacity, 1);

    const evalEnough = evaluateVillagerRecruitmentForEra({
      role: firstRole,
      currentEra: era,
      buildings: [],
      villagers: [],
      founderRole: null,
      playerCoins: firstCost,
    });
    assert.equal(evalEnough.canRecruit, true, `${era} zero-villager recruit should succeed`);
    assert.equal(evalEnough.cost, firstCost);
    assert.equal(evalEnough.capacity, 1);

    // Dwelling placement & upgrades across Lv.1..maxLevel always require exactly 1 crew
    const placeSpec = getEraMatchedPlaceJobSpec(dwellingDef, era);
    assert.equal(placeSpec.crewRequired, 1, `Dwelling place crew must be 1 in ${era}`);
  }

  for (let lv = 1; lv < dwellingDef.maxLevel; lv += 1) {
    const upSpec = getUpgradeJobSpec(lv, dwellingDef);
    assert.equal(upSpec.crew, 1, `Dwelling upgrade crew Lv.${lv}->${lv + 1} must stay 1`);
  }
});

test('P8.10 Chặng F: ADVANCE_ERA refunds 100% of Inventory Coins and deletes fq_build_draft atomically', async () => {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const civCoord = new CivilizationCoordinator(storage, {
    allowEraAdvance: true,
  });

  const initCiv = createInitialCivilizationState();
  await storage.setCivilizationState({
    ...initCiv,
    era: 'STONE_AGE',
    founderRole: 'crafter',
    inventory: [
      {
        definitionId: 'line_provisions',
        purchasedEra: 'STONE_AGE',
        startLevel: 1,
        paidUnitCoins: [100, 100],
        lastPurchasedAt: 1,
      },
    ],
  });
  await storage.setEconomy({ focusCoins: 1400, totalXP: 5000, level: 10 });
  await storage.setDailyStats({
    '2026-12-13': {
      date: '2026-12-13',
      totalFocusMinutes: 500,
      completedFocusMinutes: 500,
      completedSessions: 10,
      abandonedSessions: 0,
      coinsEarned: 1400,
      xpEarned: 5000,
    },
  });
  await adapter.set(STORAGE_KEYS.BUILD_DRAFT, {
    isOpen: true,
    selectedItemKey: 'line_provisions',
    ghosts: [],
    updatedAt: 1,
  });

  const res = await civCoord.advanceEra({ fromEra: 'STONE_AGE', targetEra: 'BRONZE_AGE' });
  assert.equal(res.newEra, 'BRONZE_AGE');
  assert.equal(res.inventoryRefundCoins, 200);
  assert.equal(res.refundedItemCount, 2);
  // 1400 + 200 refund - 1550 fee = 50 Coins
  assert.equal(res.economy.focusCoins, 50);
  assert.deepStrictEqual(res.civilizationState.inventory, []);
  const draftAfter = await adapter.get(STORAGE_KEYS.BUILD_DRAFT);
  assert.equal(draftAfter, undefined);
});
