import { test } from 'node:test';
import assert from 'node:assert/strict';

import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { CivilizationCoordinator } from '../../src/background/civilizationCoordinator.ts';
import { MessageHandler } from '../../src/background/messageHandler.ts';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
} from '../mocks/chromeMock.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { BRONZE_TO_IRON_ADVANCE_REQUIREMENTS } from '../../src/core/civilization/eraRules.ts';
import { getBuildingDefinition } from '../../src/core/civilization/buildingCatalog.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import { DevExportBundle } from '../../src/dev/devTypes.ts';
import { createDevBackgroundController } from '../../src/dev/devBackgroundService.ts';
import { QuestCoordinator } from '../../src/background/questCoordinator.ts';
import {
  advanceEraClient,
  expandLandClient,
  getEraAdvanceStatusClient,
  placeBuildingClient,
  recruitVillagerClient,
  removeBuildingClient,
  seedMockCivilizationForTest,
  sendExtensionMessage,
  setMockEraAdvanceEnabledForTest,
} from '../../src/ui/services/extensionClient.ts';
import { calculatePlayerLevel } from '../../src/core/economy/levelSystem.ts';

function xpForLevel(level: number): number {
  let lo = 0;
  let hi = 5_000_000;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (calculatePlayerLevel(mid) >= level) {
      hi = mid;
    } else {
      lo = mid + 1;
    }
  }
  return lo;
}

function buildBronzeReadyState(coins = 20_000) {
  const grid = new GridMap();
  for (let i = 0; i < 6; i += 1) {
    const slot = grid.getAvailableExpansionSlots()[0];
    assert.ok(slot);
    assert.equal(grid.expandChunk(slot).success, true);
  }

  const dwellingDef = getBuildingDefinition('line_dwelling')!;
  const dwellingPos = findEmptyRect(grid.toSnapshot(), dwellingDef.footprint.width, dwellingDef.footprint.height);
  assert.equal(grid.placeBuilding('b_ready_dwelling', dwellingPos, dwellingDef.footprint).success, true);

  const buildings: BuildingInstance[] = [
    {
      id: 'b_ready_dwelling',
      definitionId: dwellingDef.id,
      position: dwellingPos,
      level: 10,
      placedAt: 1_760_000_000_000,
    },
  ];

  const civ = {
    ...createInitialCivilizationState(),
    era: 'BRONZE_AGE' as const,
    grid: grid.toSnapshot(),
    buildings,
    founderRole: 'crafter' as const,
    villagers: [
      { id: 'sv_1', era: 'STONE_AGE' as const, role: 'elder' as const, recruitedAt: 1 },
      { id: 'sv_2', era: 'STONE_AGE' as const, role: 'woodworker' as const, recruitedAt: 2 },
      { id: 'bv_1', era: 'BRONZE_AGE' as const, role: 'smith' as const, recruitedAt: 3 },
      { id: 'bv_2', era: 'BRONZE_AGE' as const, role: 'merchant' as const, recruitedAt: 4 },
      { id: 'bv_3', era: 'BRONZE_AGE' as const, role: 'mason' as const, recruitedAt: 5 },
    ],
  };

  return {
    civ,
    economy: {
      focusCoins: coins,
      totalXP: xpForLevel(40),
      level: 40,
    },
    dailyStats: {
      '2026-10-01': {
        date: '2026-10-01',
        totalFocusMinutes: Math.max(2500, BRONZE_TO_IRON_ADVANCE_REQUIREMENTS.minTotalFocusMinutes),
        completedSessions: 80,
        abandonedSessions: 0,
        coinsEarned: 20000,
        xpEarned: 10000,
      },
    },
  };
}

function findEmptyRect(gridSnap: ReturnType<GridMap['toSnapshot']>, w: number, h: number) {
  const map = GridMap.fromSnapshot(gridSnap);
  const bb = map.getBoundingBox();
  for (let y = bb.minY; y <= bb.maxY - h + 1; y += 1) {
    for (let x = bb.minX; x <= bb.maxX - w + 1; x += 1) {
      if (map.canPlaceBuilding({ x, y }, { width: w, height: h }).isValid) {
        return { x, y };
      }
    }
  }
  throw new Error(`No empty ${w}x${h} spot found`);
}

function createHarness(adapter: MemoryStorageAdapter, allowEraAdvance = true) {
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const blocking = new BlockingCoordinator(new MockDNRAdapter());
  const sessionCoordinator = new SessionCoordinator(
    storage,
    profileManager,
    new MockAlarmsAdapter(),
    new MockNotificationsAdapter(),
    new MockBadgeAdapter(),
    blocking
  );
  const civCoordinator = new CivilizationCoordinator(storage, { allowEraAdvance });
  const questCoordinator = new QuestCoordinator(storage);
  const handler = new MessageHandler(sessionCoordinator, profileManager, storage, civCoordinator);
  const devService = createDevBackgroundController({
    storageManager: storage,
    sessionCoordinator,
    civilizationCoordinator: civCoordinator,
    questCoordinator,
  });
  return { storage, civCoordinator, handler, devService };
}

test('5C-3 Coordinator: Bronze -> Iron advance, Iron Hall placement/upgrade, Metallurgist discount, Architect expand discount, and Demolish guard', async () => {
  const adapter = new MemoryStorageAdapter();
  const { storage, handler, devService } = createHarness(adapter, true);
  const seed = buildBronzeReadyState(20_000);

  await adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: seed.civ,
    [STORAGE_KEYS.ECONOMY]: seed.economy,
    [STORAGE_KEYS.DAILY_STATS]: seed.dailyStats,
  });

  // 1. Advance BRONZE_AGE -> IRON_AGE deducts 4700 Coins
  const advRes = await handler.handleMessage({
    action: 'ADVANCE_ERA',
    payload: { fromEra: 'BRONZE_AGE', targetEra: 'IRON_AGE' },
  });
  assert.equal(advRes.success, true, advRes.error);
  const afterAdvEcon = await storage.getEconomy();
  assert.equal(afterAdvEcon.focusCoins, 15_300);
  const afterAdvCiv = await storage.getCivilizationState();
  assert.equal(afterAdvCiv?.era, 'IRON_AGE');

  // 2. Elevate unified Dwelling to Lv.15 (Iron Hall tier) so Iron recruitment & demolish guard test cleanly
  const dwellingInst = afterAdvCiv!.buildings.find((b) => b.definitionId === 'line_dwelling')!;
  const updatedCiv = {
    ...afterAdvCiv!,
    buildings: afterAdvCiv!.buildings.map((b) =>
      b.id === dwellingInst.id ? { ...b, level: 15 } : b
    ),
    jobs: [],
  };
  await adapter.set(STORAGE_KEYS.CIVILIZATION, updatedCiv);

  // 3. Recruit 1 Metallurgist (cost 100), then verify discount reduces Iron (120 -> 114), while Stone & Bronze recruits are Era-locked in IRON_AGE!
  const recMet = await handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'metallurgist' },
  });
  assert.equal(recMet.success, true, recMet.error);
  assert.equal((recMet.data as { cost: number }).cost, 100);

  // 2nd Iron recruit has base 120, 5% Metallurgist discount -> 114 Coins
  const recArch = await handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'architect' },
  });
  assert.equal(recArch.success, true, recArch.error);
  assert.equal((recArch.data as { cost: number }).cost, 114);

  const recStone = await handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'crafter' },
  });
  assert.equal(recStone.success, false);
  assert.equal(recStone.errorCode, 'CIV_VILLAGER_ERA_LOCKED');

  const recBronze = await handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'merchant' },
  });
  assert.equal(recBronze.success, false);
  assert.equal(recBronze.errorCode, 'CIV_VILLAGER_ERA_LOCKED');

  // 4. Architect (1 recruited -> -5% expand time) reduces expand job totalSeconds 3600 -> 3420
  const postRecCiv = (await storage.getCivilizationState())!;
  const expandSlot = GridMap.fromSnapshot(postRecCiv.grid).getAvailableExpansionSlots()[0];
  const expRes = await handler.handleMessage({
    action: 'EXPAND_LAND',
    payload: { origin: expandSlot },
  });
  assert.equal(expRes.success, true, expRes.error);
  const expJob = (expRes.data as { job: { totalSeconds: number } }).job;
  assert.equal(expJob.totalSeconds, 3420);

  // 5. ERA-4b Elder Quarters: demolishing unified Dwelling in IRON_AGE ignores Stone/Bronze elders and checks Iron villagers (CIV_DWELLING_HAS_VILLAGERS)
  const demolishWithPriorEras = await handler.handleMessage({
    action: 'REMOVE_BUILDING',
    payload: { buildingInstanceId: dwellingInst.id },
  });
  assert.equal(demolishWithPriorEras.success, false);
  assert.equal(demolishWithPriorEras.errorCode, 'CIV_DWELLING_HAS_VILLAGERS');

  const preGuardCiv = (await storage.getCivilizationState())!;
  await adapter.set(STORAGE_KEYS.CIVILIZATION, {
    ...preGuardCiv,
    villagers: (preGuardCiv.villagers ?? []).filter((v) => v.era === 'IRON_AGE'),
  });
  const demolishDwelling = await handler.handleMessage({
    action: 'REMOVE_BUILDING',
    payload: { buildingInstanceId: dwellingInst.id },
  });
  assert.equal(demolishDwelling.success, false);
  assert.equal(demolishDwelling.errorCode, 'CIV_DWELLING_HAS_VILLAGERS');
  await adapter.set(STORAGE_KEYS.CIVILIZATION, preGuardCiv);

  // 6. Export/Import via DevBackgroundController preserves Iron villagers and IRON_AGE era
  const exported = await devService.handleMessage({ action: 'DEV_EXPORT_STATE' });
  assert.ok(exported);
  assert.equal(exported.success, true);
  const bundle = exported.data as DevExportBundle;
  await adapter.set(STORAGE_KEYS.CIVILIZATION, createInitialCivilizationState());
  const imported = await devService.handleMessage({
    action: 'DEV_IMPORT_STATE',
    payload: { bundle },
  });
  assert.ok(imported);
  assert.equal(imported.success, true, imported.error);
  const restored = await storage.getCivilizationState();
  assert.equal(restored?.era, 'IRON_AGE');
  assert.equal((restored?.villagers ?? []).filter((v) => v.era === 'IRON_AGE').length, 2);

  // 7. Upgrade unified Provisions up to Lv.15 succeeds cleanly
  const pvPos = findEmptyRect(restored!.grid, 2, 2);
  const gridPv = GridMap.fromSnapshot(restored!.grid);
  gridPv.placeBuilding('pv_lv14', pvPos, { width: 2, height: 2 });
  await adapter.set(STORAGE_KEYS.CIVILIZATION, {
    ...restored!,
    grid: gridPv.toSnapshot(),
    buildings: [
      ...restored!.buildings,
      { id: 'pv_lv14', definitionId: 'line_provisions', position: pvPos, level: 14, placedAt: 20 },
    ],
    jobs: [],
  });
  const upPv = await handler.handleMessage({
    action: 'UPGRADE_BUILDING',
    payload: { buildingId: 'pv_lv14', expectedLevel: 14 },
  });
  assert.equal(upPv.success, true, upPv.error);
  assert.equal((upPv.data as { newLevel: number }).newLevel, 15);
});

test('5C-3 Simulator parity: extensionClient executes Bronze -> Iron advance, Iron recruitment, Architect expand discount & Iron Hall guard', async () => {
  const seed = buildBronzeReadyState(20_000);
  const previousCiv = createInitialCivilizationState();

  try {
    setMockEraAdvanceEnabledForTest(true);
    seedMockCivilizationForTest(seed.civ, seed.economy);

    // Pre-advance Iron recruit fails with CIV_VILLAGER_ERA_LOCKED
    const preRecruit = await recruitVillagerClient({ role: 'metallurgist' });
    assert.equal(preRecruit.success, false);
    assert.equal(preRecruit.errorCode, 'CIV_VILLAGER_ERA_LOCKED');

    // Earn >= 2100 lifetime focus minutes via 2x1100m simulated sessions, then exercise real Bronze -> Iron advance
    const realDateNow = Date.now;
    let fakeNow = 1_760_000_100_000;
    Date.now = () => fakeNow;
    try {
      for (let s = 0; s < 2; s += 1) {
        await sendExtensionMessage({
          action: 'START_SESSION',
          payload: {
            mode: 'COUNTDOWN',
            targetMinutes: 1100,
            profileId: 'profile-study-research',
          },
        });
        fakeNow += 1101 * 60 * 1000;
        await sendExtensionMessage({ action: 'GET_SESSION_STATE' });
        await sendExtensionMessage({ action: 'RESET_SESSION' });
      }
    } finally {
      Date.now = realDateNow;
    }

    seedMockCivilizationForTest(seed.civ, seed.economy);
    const advSim = await advanceEraClient({ fromEra: 'BRONZE_AGE', targetEra: 'IRON_AGE' });
    assert.equal(advSim.success, true, advSim.error);
    assert.equal(advSim.data?.previousEra, 'BRONZE_AGE');
    assert.equal(advSim.data?.newEra, 'IRON_AGE');
    assert.equal(advSim.data?.cost, 4700);

    const status = await getEraAdvanceStatusClient();
    assert.equal(status.data?.currentEra, 'IRON_AGE');
    assert.equal(status.data?.nextEra, 'CLASSICAL');

    // Elevate Dwelling to Lv.13 (Iron Hall tier) & place Iron Aqueduct via client
    const aqPos = findEmptyRect(advSim.data!.civilizationState.grid, 3, 2);
    const placedAq = await placeBuildingClient({ buildingDefinitionId: 'line_aqueduct', position: aqPos });
    assert.equal(placedAq.success, true, placedAq.error);

    const dwellingInst = placedAq.data!.civilizationState.buildings.find((b) => b.definitionId === 'line_dwelling')!;
    seedMockCivilizationForTest(
      {
        ...placedAq.data!.civilizationState,
        buildings: placedAq.data!.civilizationState.buildings.map((b) =>
          b.id === dwellingInst.id ? { ...b, level: 13 } : b
        ),
        jobs: [],
      },
      placedAq.data!.economy
    );

    const recMet = await recruitVillagerClient({ role: 'metallurgist' });
    assert.equal(recMet.success, true, recMet.error);
    assert.equal(recMet.data?.cost, 100);

    const recArch = await recruitVillagerClient({ role: 'architect' });
    assert.equal(recArch.success, true, recArch.error);
    assert.equal(recArch.data?.cost, 114);

    // With completed Aqueduct Lv.1 (-1.5% ALL_JOB_TIME_REDUCTION) + 1 Architect (-5% EXPAND_TIME_REDUCTION) -> -6.5% = 3366s
    const expandSlot = GridMap.fromSnapshot(recArch.data!.civilizationState.grid).getAvailableExpansionSlots()[0];
    const simExp = await expandLandClient({ origin: expandSlot });
    assert.equal(simExp.success, true, simExp.error);
    assert.equal(simExp.data?.job?.totalSeconds, 3366);

    // Clear Stone+Bronze villagers so unified Dwelling demolish guard verifies CIV_DWELLING_HAS_VILLAGERS
    seedMockCivilizationForTest(
      {
        ...simExp.data!.civilizationState,
        villagers: (simExp.data!.civilizationState.villagers ?? []).filter((v) => v.era === 'IRON_AGE'),
      },
      simExp.data!.economy
    );
    const remDwelling = await removeBuildingClient({ buildingInstanceId: dwellingInst.id });
    assert.equal(remDwelling.success, false);
    assert.equal(remDwelling.errorCode, 'CIV_DWELLING_HAS_VILLAGERS');

    // Also verify invalid advanceEraClient target rejected cleanly
    const simAdv = await advanceEraClient({ fromEra: 'IRON_AGE', targetEra: 'MEDIEVAL' });
    assert.equal(simAdv.success, false);
  } finally {
    setMockEraAdvanceEnabledForTest(false);
    seedMockCivilizationForTest(previousCiv, { focusCoins: 0, totalXP: 0, level: 1 });
  }
});
