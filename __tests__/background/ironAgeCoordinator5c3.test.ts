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

function buildBronzeReadyState(coins = 10_000) {
  const grid = new GridMap();
  const req = BRONZE_TO_IRON_ADVANCE_REQUIREMENTS;
  for (let i = 0; i < req.minLandExpansions; i += 1) {
    const slot = grid.getAvailableExpansionSlots()[0];
    assert.ok(slot);
    assert.equal(grid.expandChunk(slot).success, true);
  }

  const buildings: BuildingInstance[] = [];
  const caveDef = getBuildingDefinition('stone_age_study_cave')!;
  const cavePos = findEmptyRect(grid.toSnapshot(), caveDef.footprint.width, caveDef.footprint.height);
  assert.equal(grid.placeBuilding('b_ready_cave', cavePos, caveDef.footprint).success, true);
  buildings.push({
    id: 'b_ready_cave',
    definitionId: caveDef.id,
    position: cavePos,
    level: 5,
    placedAt: 1_760_000_000_000,
  });
  let idx = 0;
  for (const bReq of req.buildingRequirements) {
    const def = getBuildingDefinition(bReq.definitionId)!;
    for (let c = 0; c < bReq.minCount; c += 1) {
      idx += 1;
      const bb = grid.getBoundingBox();
      let placed: { x: number; y: number } | null = null;
      outer: for (let y = bb.minY; y <= bb.maxY; y += 1) {
        for (let x = bb.minX; x <= bb.maxX; x += 1) {
          if (grid.canPlaceBuilding({ x, y }, def.footprint).isValid) {
            placed = { x, y };
            break outer;
          }
        }
      }
      assert.ok(placed, `Could not place ${def.id}`);
      const id = `b_ready_${idx}`;
      assert.equal(grid.placeBuilding(id, placed, def.footprint).success, true);
      buildings.push({
        id,
        definitionId: def.id,
        position: placed,
        level: bReq.minLevel,
        placedAt: 1_760_000_000_000,
      });
    }
  }

  const civ = {
    ...createInitialCivilizationState(),
    era: 'BRONZE_AGE' as const,
    grid: grid.toSnapshot(),
    buildings,
    founderRole: 'crafter' as const,
    villagers: [
      { id: 'sv_1', role: 'elder' as const, recruitedAt: 1 },
      { id: 'sv_2', role: 'woodworker' as const, recruitedAt: 2 },
    ],
    bronzeVillagers: [
      { id: 'bv_1', role: 'smith' as const, recruitedAt: 3 },
      { id: 'bv_2', role: 'merchant' as const, recruitedAt: 4 },
      { id: 'bv_3', role: 'mason' as const, recruitedAt: 5 },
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
        totalFocusMinutes: 4000,
        completedSessions: 80,
        abandonedSessions: 0,
        coinsEarned: 10000,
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

  // 1. Advance BRONZE_AGE -> IRON_AGE deducts 2000 Coins
  const advRes = await handler.handleMessage({
    action: 'ADVANCE_ERA',
    payload: { fromEra: 'BRONZE_AGE', targetEra: 'IRON_AGE' },
  });
  assert.equal(advRes.success, true, advRes.error);
  const afterAdvEcon = await storage.getEconomy();
  assert.equal(afterAdvEcon.focusCoins, 18_000);
  const afterAdvCiv = await storage.getCivilizationState();
  assert.equal(afterAdvCiv?.era, 'IRON_AGE');

  // 2. Place completed-later Iron Hall + Iron Watermill -> manually complete jobs to test Iron Hall Lv.5 & Watermill Lv.15
  const hallPos = findEmptyRect(afterAdvCiv!.grid, 4, 2);
  const placeHall = await handler.handleMessage({
    action: 'PLACE_BUILDING',
    payload: { buildingDefinitionId: 'iron_hall', position: hallPos },
  });
  assert.equal(placeHall.success, true, placeHall.error);

  // Set Iron Hall completed Lv.5 and place Rock Shelter so we can test Stone/Bronze/Iron discounts cleanly
  const curCiv = (await storage.getCivilizationState())!;
  const hallInst = curCiv.buildings.find((b) => b.definitionId === 'iron_hall')!;
  const gridWithCave = GridMap.fromSnapshot(curCiv.grid);
  const cavePos = findEmptyRect(curCiv.grid, 3, 3);
  gridWithCave.placeBuilding('cave_iron_test', cavePos, { width: 3, height: 3 });

  const updatedCiv = {
    ...curCiv,
    grid: gridWithCave.toSnapshot(),
    buildings: [
      ...curCiv.buildings.map((b) => (b.id === hallInst.id ? { ...b, level: 5 } : b)),
      { id: 'cave_iron_test', definitionId: 'stone_age_study_cave', position: cavePos, level: 5, placedAt: 10 },
    ],
    jobs: [],
  };
  await adapter.set(STORAGE_KEYS.CIVILIZATION, updatedCiv);

  // 3. Recruit 1 Metallurgist (cost 200), then verify discount reduces Iron (240 -> 228), Bronze, and Stone recruit costs!
  const recMet = await handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'metallurgist' },
  });
  assert.equal(recMet.success, true, recMet.error);
  assert.equal((recMet.data as { cost: number }).cost, 200);

  // 2nd Iron recruit has base 240, 5% Metallurgist discount -> 228 Coins
  const recArch = await handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'architect' },
  });
  assert.equal(recArch.success, true, recArch.error);
  assert.equal((recArch.data as { cost: number }).cost, 228);

  // Stone recruit with Founder + 2 paid villagers (totalForCost=3 -> base round(25*1.35^3)=62, 5% off -> 59)
  const recStone = await handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'crafter' },
  });
  assert.equal(recStone.success, true, recStone.error);
  assert.equal((recStone.data as { cost: number }).cost, 59);

  // Bronze recruit with 3 existing (base round(120*1.28^3)=252, 5% off -> 239)
  const recBronze = await handler.handleMessage({
    action: 'RECRUIT_VILLAGER',
    payload: { role: 'merchant' },
  });
  assert.equal(recBronze.success, true, recBronze.error);
  assert.equal((recBronze.data as { cost: number }).cost, 239);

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

  // 5. Demolishing Iron Hall while Iron villagers live in it fails with CIV_IRON_HALL_HAS_VILLAGERS
  const demolishHall = await handler.handleMessage({
    action: 'REMOVE_BUILDING',
    payload: { buildingInstanceId: hallInst.id },
  });
  assert.equal(demolishHall.success, false);
  assert.equal(demolishHall.errorCode, 'CIV_IRON_HALL_HAS_VILLAGERS');

  // 6. Export/Import via DevBackgroundController preserves ironVillagers and IRON_AGE era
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
  assert.equal(restored?.ironVillagers?.length, 2);

  // 7. Upgrade Iron Watermill up to Lv.15 succeeds cleanly
  const wmPos = findEmptyRect(restored!.grid, 2, 3);
  const gridWm = GridMap.fromSnapshot(restored!.grid);
  gridWm.placeBuilding('wm_lv14', wmPos, { width: 2, height: 3 });
  await adapter.set(STORAGE_KEYS.CIVILIZATION, {
    ...restored!,
    grid: gridWm.toSnapshot(),
    buildings: [
      ...restored!.buildings,
      { id: 'wm_lv14', definitionId: 'iron_watermill', position: wmPos, level: 14, placedAt: 20 },
    ],
    jobs: [],
  });
  const upWm = await handler.handleMessage({
    action: 'UPGRADE_BUILDING',
    payload: { buildingId: 'wm_lv14', expectedLevel: 14 },
  });
  assert.equal(upWm.success, true, upWm.error);
  assert.equal((upWm.data as { newLevel: number }).newLevel, 15);
});

test('5C-3 Simulator parity: extensionClient executes Bronze -> Iron advance, Iron recruitment, Architect expand discount & Iron Hall guard', async () => {
  const seed = buildBronzeReadyState(20_000);
  const previousCiv = createInitialCivilizationState();

  try {
    setMockEraAdvanceEnabledForTest(true);
    seedMockCivilizationForTest(seed.civ, seed.economy);

    // Pre-advance Iron recruit fails with CIV_IRON_VILLAGER_ERA_LOCKED
    const preRecruit = await recruitVillagerClient({ role: 'metallurgist' });
    assert.equal(preRecruit.success, false);
    assert.equal(preRecruit.errorCode, 'CIV_IRON_VILLAGER_ERA_LOCKED');

    // Earn 3600 lifetime focus minutes via 3x1200m simulated sessions, then exercise real Bronze -> Iron advance
    const realDateNow = Date.now;
    let fakeNow = 1_760_000_100_000;
    Date.now = () => fakeNow;
    try {
      for (let s = 0; s < 3; s += 1) {
        await sendExtensionMessage({
          action: 'START_SESSION',
          payload: {
            mode: 'COUNTDOWN',
            targetMinutes: 1200,
            profileId: 'profile-study-research',
          },
        });
        fakeNow += 1201 * 60 * 1000;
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
    assert.equal(advSim.data?.cost, 2000);

    const status = await getEraAdvanceStatusClient();
    assert.equal(status.data?.currentEra, 'IRON_AGE');
    assert.equal(status.data?.nextEra, null);

    // Place Iron Hall -> complete immediately by seeding level 3 & 0 jobs
    const hallPos = findEmptyRect(advSim.data!.civilizationState.grid, 4, 2);
    const placed = await placeBuildingClient({ buildingDefinitionId: 'iron_hall', position: hallPos });
    assert.equal(placed.success, true, placed.error);

    const hallInst = placed.data!.civilizationState.buildings.find((b) => b.definitionId === 'iron_hall')!;
    seedMockCivilizationForTest(
      {
        ...placed.data!.civilizationState,
        buildings: placed.data!.civilizationState.buildings.map((b) =>
          b.id === hallInst.id ? { ...b, level: 3 } : b
        ),
        jobs: [],
      },
      placed.data!.economy
    );

    const recMet = await recruitVillagerClient({ role: 'metallurgist' });
    assert.equal(recMet.success, true, recMet.error);
    assert.equal(recMet.data?.cost, 200);

    const recArch = await recruitVillagerClient({ role: 'architect' });
    assert.equal(recArch.success, true, recArch.error);
    assert.equal(recArch.data?.cost, 228);

    const expandSlot = GridMap.fromSnapshot(recArch.data!.civilizationState.grid).getAvailableExpansionSlots()[0];
    const simExp = await expandLandClient({ origin: expandSlot });
    assert.equal(simExp.success, true, simExp.error);
    assert.equal(simExp.data?.job?.totalSeconds, 3420);

    const remHall = await removeBuildingClient({ buildingInstanceId: hallInst.id });
    assert.equal(remHall.success, false);
    assert.equal(remHall.errorCode, 'CIV_IRON_HALL_HAS_VILLAGERS');

    // Also verify invalid advanceEraClient target rejected cleanly
    const simAdv = await advanceEraClient({ fromEra: 'IRON_AGE', targetEra: 'MEDIEVAL' });
    assert.equal(simAdv.success, false);
  } finally {
    setMockEraAdvanceEnabledForTest(false);
    seedMockCivilizationForTest(previousCiv, { focusCoins: 0, totalXP: 0, level: 1 });
  }
});
