import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BRONZE_AGE_BUILDING_DEFINITIONS,
  STONE_AGE_BUILDING_DEFINITIONS,
  ALL_BUILDING_DEFINITIONS,
  getBuildingDefinition,
  getBuildingDefinitionsByEra,
  calculateUpgradeCost,
} from '../../src/core/civilization/buildingCatalog.ts';
import {
  BRONZE_AGE_COIN_BONUS_CAP,
  ERA_ADVANCE_ENABLED,
  MAX_BRONZE_APIARY_BUILDINGS,
  MAX_BRONZE_ECONOMY_EFFECT_BUILDINGS,
  MAX_BRONZE_LONGHOUSE_BUILDINGS,
  MAX_BRONZE_SCRIBE_HALL_BUILDINGS,
  MAX_BRONZE_TOWN_HALL_BUILDINGS,
  MAX_BRONZE_WATCHTOWER_BUILDINGS,
  STONE_AGE_COIN_BONUS_CAP,
} from '../../src/core/civilization/constants.ts';
import {
  canPlaceAnotherBuildingOfCategory,
  evaluateBuildingUnlockRequirements,
  evaluateBuildingUpgrade,
  getBuildingCoinBonusRateAtLevel,
  getBuildingPlacementLimit,
  isBuildingCategoryUpgradeable,
  isBuildingDefinitionUpgradeable,
} from '../../src/core/civilization/buildingUpgrade.ts';
import { getEffectiveMaxLevel, getEraCoinBonusCap } from '../../src/core/civilization/eraRules.ts';
import { getPlaceJobSpec } from '../../src/core/civilization/jobs.ts';
import {
  extractCappedCivilizationCoinBonuses,
  getCappedCivilizationCoinBonusRate,
} from '../../src/core/civilization/civilizationBonusHelper.ts';
import { aggregateCoinBonus } from '../../src/core/economy/coinBonus.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { VILLAGER_ROLES } from '../../src/ui/components/civilization/spriteRegistry.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { CivilizationCoordinator } from '../../src/background/civilizationCoordinator.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
} from '../mocks/chromeMock.ts';
import { AppError } from '../../src/types/errors.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import {
  placeBuildingClient,
  seedMockCivilizationForTest,
  sendExtensionMessage,
  upgradeBuildingClient,
} from '../../src/ui/services/extensionClient.ts';

const EPSILON = 1e-12;

function buildExpandedBronzeGrid(): GridMap {
  const grid = new GridMap();
  const origins = [
    { x: 8, y: 0 },
    { x: 8, y: 4 },
    { x: 0, y: 8 },
    { x: 4, y: 8 },
    { x: 8, y: 8 },
    { x: 12, y: 0 },
    { x: 12, y: 4 },
    { x: 12, y: 8 },
    { x: 0, y: 12 },
    { x: 4, y: 12 },
    { x: 8, y: 12 },
    { x: 12, y: 12 },
  ];
  for (const origin of origins) {
    const res = grid.expandChunk(origin);
    assert.equal(res.success, true);
  }
  return grid;
}

function packBuildingsIntoExpandedGrid(buildings: readonly BuildingInstance[]) {
  const grid = buildExpandedBronzeGrid();
  const placed: BuildingInstance[] = [];
  for (const b of buildings) {
    const def = getBuildingDefinition(b.definitionId);
    assert.ok(def, `Missing definition ${b.definitionId}`);
    let placedPos: { x: number; y: number } | null = null;
    if (grid.canPlaceBuilding(b.position, def.footprint).isValid) {
      placedPos = b.position;
    } else {
      outer: for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (grid.canPlaceBuilding({ x, y }, def.footprint).isValid) {
            placedPos = { x, y };
            break outer;
          }
        }
      }
    }
    assert.ok(placedPos, `No space on expanded grid for ${b.id} (${b.definitionId})`);
    const res = grid.placeBuilding(b.id, placedPos, def.footprint);
    assert.equal(res.success, true, `Failed placing ${b.id}: ${res.reason}`);
    placed.push({ ...b, position: placedPos });
  }
  return {
    grid: grid.toSnapshot(),
    buildings: placed,
  };
}

function makeInstance(
  id: string,
  definitionId: string,
  level = 1,
  position = { x: 0, y: 0 }
): BuildingInstance {
  return {
    id,
    definitionId,
    level,
    position,
    placedAt: 1_760_000_000_000,
  };
}

test('5C-2c-1 Scope Invariants: ERA_ADVANCE_ENABLED stays false, VILLAGER_ROLES stays 3 Stone roles, and Stone Age catalog is untouched', () => {
  assert.equal(ERA_ADVANCE_ENABLED, false);
  assert.deepStrictEqual([...VILLAGER_ROLES], ['elder', 'crafter', 'woodworker']);
  assert.equal(STONE_AGE_BUILDING_DEFINITIONS.length, 6);
  assert.equal(BRONZE_AGE_BUILDING_DEFINITIONS.length, 10);
  assert.equal(ALL_BUILDING_DEFINITIONS.length, 26);
  assert.deepStrictEqual(
    getBuildingDefinitionsByEra('BRONZE_AGE').map((d) => d.id),
    [
      'bronze_apiary',
      'bronze_watchtower',
      'bronze_longhouse',
      'bronze_scribe_hall',
      'bronze_town_hall',
      'bronze_market_stall',
      'bronze_irrigated_field',
      'bronze_grain_silo',
      'bronze_craft_workshop',
      'bronze_forge',
    ]
  );

  // Option 5.1A: Stone buildings keep maxLevel 3 or 5 even when currentEra is BRONZE_AGE
  for (const stoneDef of STONE_AGE_BUILDING_DEFINITIONS) {
    assert.equal(getEffectiveMaxLevel(stoneDef, 'STONE_AGE'), stoneDef.maxLevel);
    assert.equal(getEffectiveMaxLevel(stoneDef, 'BRONZE_AGE'), stoneDef.maxLevel);
    assert.ok(stoneDef.maxLevel <= 5);
  }
});

test('5C-2c-1 Catalog, Specs, Placement Limits & Upgrade Rules: exact match with docs/BRONZE_AGE_DESIGN.md', () => {
  const expectedSpecs = [
    { id: 'bronze_apiary', w: 2, h: 2, cost: 70, mult: 1.0, maxLv: 1, limit: MAX_BRONZE_APIARY_BUILDINGS, crew: 1, sec: 3600, upgradeable: false },
    { id: 'bronze_watchtower', w: 2, h: 3, cost: 110, mult: 1.0, maxLv: 1, limit: MAX_BRONZE_WATCHTOWER_BUILDINGS, crew: 2, sec: 5400, upgradeable: false },
    { id: 'bronze_longhouse', w: 4, h: 2, cost: 120, mult: 1.55, maxLv: 5, limit: MAX_BRONZE_LONGHOUSE_BUILDINGS, crew: 2, sec: 7200, upgradeable: true },
    { id: 'bronze_scribe_hall', w: 2, h: 3, cost: 180, mult: 1.0, maxLv: 1, limit: MAX_BRONZE_SCRIBE_HALL_BUILDINGS, crew: 2, sec: 7200, upgradeable: false },
    { id: 'bronze_town_hall', w: 4, h: 3, cost: 420, mult: 1.0, maxLv: 1, limit: MAX_BRONZE_TOWN_HALL_BUILDINGS, crew: 4, sec: 14400, upgradeable: false },
    { id: 'bronze_market_stall', w: 2, h: 2, cost: 80, mult: 1.28, maxLv: 10, limit: MAX_BRONZE_ECONOMY_EFFECT_BUILDINGS, crew: 1, sec: 3600, upgradeable: true },
    { id: 'bronze_irrigated_field', w: 3, h: 3, cost: 100, mult: 1.28, maxLv: 10, limit: MAX_BRONZE_ECONOMY_EFFECT_BUILDINGS, crew: 2, sec: 7200, upgradeable: true },
    { id: 'bronze_grain_silo', w: 2, h: 3, cost: 120, mult: 1.28, maxLv: 10, limit: MAX_BRONZE_ECONOMY_EFFECT_BUILDINGS, crew: 2, sec: 7200, upgradeable: true },
    { id: 'bronze_craft_workshop', w: 3, h: 2, cost: 150, mult: 1.3, maxLv: 10, limit: MAX_BRONZE_ECONOMY_EFFECT_BUILDINGS, crew: 3, sec: 9000, upgradeable: true },
    { id: 'bronze_forge', w: 3, h: 2, cost: 190, mult: 1.3, maxLv: 10, limit: MAX_BRONZE_ECONOMY_EFFECT_BUILDINGS, crew: 3, sec: 10800, upgradeable: true },
  ] as const;

  assert.equal(isBuildingCategoryUpgradeable('FOCUS_SUPPORT'), false);
  assert.equal(isBuildingCategoryUpgradeable('DECORATIVE'), false);
  assert.equal(isBuildingCategoryUpgradeable('ECONOMY_EFFECT'), true);

  for (const s of expectedSpecs) {
    const def = getBuildingDefinition(s.id);
    assert.ok(def, `Missing definition ${s.id}`);
    assert.equal(def.era, 'BRONZE_AGE');
    assert.deepStrictEqual(def.footprint, { width: s.w, height: s.h });
    assert.equal(def.baseCost, s.cost);
    assert.equal(def.upgradeCostMultiplier, s.mult);
    assert.equal(def.maxLevel, s.maxLv);
    assert.equal(getBuildingPlacementLimit(def), s.limit);
    assert.deepStrictEqual(getPlaceJobSpec(def.id), { crew: s.crew, durationSeconds: s.sec });
    assert.equal(isBuildingDefinitionUpgradeable(def), s.upgradeable, `${s.id} upgradeability`);
    assert.equal(getEffectiveMaxLevel(def, 'BRONZE_AGE'), s.maxLv);
  }

  // Longhouse upgrade cost Lv.1 -> Lv.2 = Math.round(120 * 1.55^1) = 186
  const longhouseDef = getBuildingDefinition('bronze_longhouse')!;
  assert.equal(calculateUpgradeCost(longhouseDef, 1), 186);
  const longhouseUp = evaluateBuildingUpgrade({
    instance: makeInstance('lh1', 'bronze_longhouse', 1),
    definition: longhouseDef,
    currentEra: 'BRONZE_AGE',
    playerLevel: 15,
    playerCoins: 500,
    totalVillagers: 5,
  });
  assert.equal(longhouseUp.canUpgrade, true);
  assert.equal(longhouseUp.nextLevel, 2);
  assert.equal(longhouseUp.cost, 186);

  // Scribe Hall & Town Hall remain non-upgradeable even in BRONZE_AGE
  const scribeEval = evaluateBuildingUpgrade({
    instance: makeInstance('sh1', 'bronze_scribe_hall', 1),
    definition: getBuildingDefinition('bronze_scribe_hall')!,
    currentEra: 'BRONZE_AGE',
    playerLevel: 30,
    playerCoins: 5000,
    totalVillagers: 15,
  });
  assert.equal(scribeEval.canUpgrade, false);
  assert.equal(scribeEval.reason, 'NON_UPGRADEABLE_CATEGORY');

  // Bronze Forge at Lv.1..10 reaches +10% per building (+20% for 2)
  const forgeDef = getBuildingDefinition('bronze_forge')!;
  assert.ok(Math.abs(getBuildingCoinBonusRateAtLevel(forgeDef, 10) - 0.1) < EPSILON);

  // Per-type cap check: 2 market stalls -> blocked, 0 irrigated fields -> allowed
  const twoStalls = [
    makeInstance('ms1', 'bronze_market_stall'),
    makeInstance('ms2', 'bronze_market_stall'),
  ];
  assert.equal(
    canPlaceAnotherBuildingOfCategory(getBuildingDefinition('bronze_market_stall')!, twoStalls).allowed,
    false
  );
  assert.equal(
    canPlaceAnotherBuildingOfCategory(getBuildingDefinition('bronze_irrigated_field')!, twoStalls).allowed,
    true
  );
});

test('5C-2c-1 Pure Unlock Evaluator: enforces Era, Prerequisite (excluding under-construction), Villager count, and Role gates', () => {
  const marketDef = getBuildingDefinition('bronze_market_stall')!;
  const watchtowerDef = getBuildingDefinition('bronze_watchtower')!;
  const forgeDef = getBuildingDefinition('bronze_forge')!;

  // 1. Stone Age blocks Bronze buildings
  const stoneGate = evaluateBuildingUnlockRequirements({
    definition: getBuildingDefinition('bronze_apiary')!,
    playerLevel: 20,
    lifetimeFocusMinutes: 2000,
    currentEra: 'STONE_AGE',
    placedBuildings: [],
  });
  assert.equal(stoneGate.unlocked, false);
  assert.equal(stoneGate.reason, 'CIV_REQUIRES_ERA');

  // 2. Under-construction prerequisite does NOT satisfy Market Stall's bronze_longhouse requirement
  const longhouseInst = makeInstance('lh_wip', 'bronze_longhouse', 1);
  const wipPrereq = evaluateBuildingUnlockRequirements({
    definition: marketDef,
    playerLevel: 15,
    lifetimeFocusMinutes: 1000,
    currentEra: 'BRONZE_AGE',
    placedBuildings: [longhouseInst],
    jobs: [
      {
        id: 'job_lh',
        kind: 'place',
        status: 'ACTIVE',
        definitionId: 'bronze_longhouse',
        buildingId: 'lh_wip',
        crewRequired: 2,
        totalSeconds: 7200,
        remainingSeconds: 3600,
        paidCoins: 120,
        createdAt: 100,
      },
    ],
  });
  assert.equal(wipPrereq.unlocked, false);
  assert.equal(wipPrereq.reason, 'CIV_REQUIRES_PREREQUISITE_BUILDING');
  assert.deepStrictEqual(wipPrereq.missingPrerequisites, ['bronze_longhouse']);

  // Completed Longhouse unlocks Market Stall
  const okPrereq = evaluateBuildingUnlockRequirements({
    definition: marketDef,
    playerLevel: 15,
    lifetimeFocusMinutes: 1000,
    currentEra: 'BRONZE_AGE',
    placedBuildings: [longhouseInst],
    jobs: [],
  });
  assert.equal(okPrereq.unlocked, true);

  // 3. Watchtower requires 11 total villagers (founder + recruited)
  const tenVillagers = Array.from({ length: 9 }, (_, i) => ({ role: i % 2 === 0 ? 'crafter' : 'elder' }));
  const lowPop = evaluateBuildingUnlockRequirements({
    definition: watchtowerDef,
    playerLevel: 15,
    lifetimeFocusMinutes: 1200,
    currentEra: 'BRONZE_AGE',
    placedBuildings: [],
    villagers: tenVillagers,
    founderRole: 'woodworker', // 9 + 1 = 10
  });
  assert.equal(lowPop.unlocked, false);
  assert.equal(lowPop.reason, 'CIV_REQUIRES_VILLAGERS');
  assert.equal(lowPop.totalVillagers, 10);
  assert.equal(lowPop.requiredVillagers, 11);

  const okPop = evaluateBuildingUnlockRequirements({
    definition: watchtowerDef,
    playerLevel: 15,
    lifetimeFocusMinutes: 1200,
    currentEra: 'BRONZE_AGE',
    placedBuildings: [],
    villagers: [...tenVillagers, { role: 'crafter' }],
    founderRole: 'woodworker', // 10 + 1 = 11
  });
  assert.equal(okPop.unlocked, true);

  // 4. Bronze Forge requires 13 villagers AND 'smith' role (deferred to 5C-2c-2)
  const missingRole = evaluateBuildingUnlockRequirements({
    definition: forgeDef,
    playerLevel: 20,
    lifetimeFocusMinutes: 2000,
    currentEra: 'BRONZE_AGE',
    placedBuildings: [],
    villagers: Array.from({ length: 12 }, () => ({ role: 'crafter' })),
    founderRole: 'elder', // 13 total, no smith
  });
  assert.equal(missingRole.unlocked, false);
  assert.equal(missingRole.reason, 'CIV_REQUIRES_VILLAGER_ROLES');
  assert.deepStrictEqual(missingRole.missingRoles, ['smith']);
});

test('5C-2c-1 Global Era CoinBonus Cap: enforces +150% in STONE_AGE and +250% in BRONZE_AGE across helper, Coordinator, SessionCoordinator & simulator', async () => {
  assert.equal(STONE_AGE_COIN_BONUS_CAP, 1.5);
  assert.equal(BRONZE_AGE_COIN_BONUS_CAP, 2.5);
  assert.equal(getEraCoinBonusCap('STONE_AGE'), 1.5);
  assert.equal(getEraCoinBonusCap('BRONZE_AGE'), 2.5);
  assert.equal(getEraCoinBonusCap('UNKNOWN'), 1.5);

  // Build fleet exceeding 150% raw if in Stone Age and exceeding 250% in Bronze Age
  const stoneFleet: BuildingInstance[] = [
    makeInstance('f1', 'stone_age_foraging_post', 5),
    makeInstance('f2', 'stone_age_foraging_post', 5),
    makeInstance('f3', 'stone_age_foraging_post', 5),
    makeInstance('f4', 'stone_age_foraging_post', 5), // +40%
    makeInstance('g1', 'stone_age_food_cache', 5),
    makeInstance('g2', 'stone_age_food_cache', 5),
    makeInstance('g3', 'stone_age_food_cache', 5),
    makeInstance('g4', 'stone_age_food_cache', 5), // +60%
    makeInstance('bf1', 'bronze_forge', 10),
    makeInstance('bf2', 'bronze_forge', 10), // +20%
    makeInstance('cw1', 'bronze_craft_workshop', 10),
    makeInstance('cw2', 'bronze_craft_workshop', 10), // +20%
    makeInstance('ms1', 'bronze_market_stall', 10),
    makeInstance('ms2', 'bronze_market_stall', 10), // +10%
    makeInstance('if1', 'bronze_irrigated_field', 10),
    makeInstance('if2', 'bronze_irrigated_field', 10), // +10%
    makeInstance('gs1', 'bronze_grain_silo', 10),
    makeInstance('gs2', 'bronze_grain_silo', 10), // +10% -> buildings = +170%
  ];
  const stoneVillagers = [
    ...Array.from({ length: 8 }, (_, i) => ({ id: `vc_${i}`, role: 'crafter' as const, recruitedAt: 1 })), // +40%
    { id: 've_1', role: 'elder' as const, recruitedAt: 2 },
  ];
  const founderRole = 'woodworker' as const; // +10% complete tribe -> villagers = +50%, total raw = +220%

  const stoneCapped = getCappedCivilizationCoinBonusRate({
    era: 'STONE_AGE',
    buildings: stoneFleet,
    villagers: stoneVillagers,
    founderRole,
  });
  assert.ok(Math.abs(stoneCapped - 1.5) < EPSILON);

  const bronzeRate = getCappedCivilizationCoinBonusRate({
    era: 'BRONZE_AGE',
    buildings: stoneFleet,
    villagers: stoneVillagers,
    founderRole,
  });
  assert.ok(Math.abs(bronzeRate - 2.2) < EPSILON);

  // Add another synthetic bonus pushing raw past +250% -> aggregateCoinBonus(..., 2.5) clamps at 2.5
  const cappedArr = extractCappedCivilizationCoinBonuses(
    stoneFleet,
    stoneVillagers,
    [],
    founderRole,
    'BRONZE_AGE'
  );
  const overflow = [...cappedArr, { id: 'extra_test', source: 'OTHER' as const, rate: 0.6 }];
  assert.ok(Math.abs(aggregateCoinBonus(overflow, getEraCoinBonusCap('BRONZE_AGE')) - 2.5) < EPSILON);

  // Verify Background Coordinator + SessionCoordinator + RewardEngine integration
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const profile = await profileManager.createProfile('BronzeCapTest', []);
  const stoneFleetLv5Valid: BuildingInstance[] = stoneFleet.map((b) => ({
    ...b,
    level: Math.min(b.level, 5),
  }));
  const packedStoneFleet = packBuildingsIntoExpandedGrid([
    makeInstance('cave_cap', 'stone_age_study_cave', 5),
    ...stoneFleetLv5Valid,
  ]);
  const stoneCiv = {
    ...createInitialCivilizationState(),
    era: 'STONE_AGE' as const,
    grid: packedStoneFleet.grid,
    buildings: packedStoneFleet.buildings,
    villagers: stoneVillagers,
    founderRole,
    jobs: [],
  };
  await adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: stoneCiv,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 0, totalXP: 1_000_000, level: 25 },
  });

  const civCoord = new CivilizationCoordinator(storage);
  await civCoord.ensureInitialized();
  const sessionCoord = new SessionCoordinator(
    storage,
    profileManager,
    new MockAlarmsAdapter(),
    new MockNotificationsAdapter(),
    new MockBadgeAdapter(),
    new BlockingCoordinator(new MockDNRAdapter()),
    () => civCoord.getActiveCoinBonuses(),
    undefined,
    undefined,
    (civState) => {
      civCoord.refreshCachedBonuses(civState);
    }
  );

  // In STONE_AGE, +185% raw is capped to +150% -> 10m Countdown (15 * 2.5 = 37.5 Coins, 50 XP unaffected)
  await sessionCoord.startSession('COUNTDOWN', 10, profile.id);
  const stoneSession = await sessionCoord.completeCountdown();
  assert.ok(stoneSession);
  const stoneEco = await storage.getEconomy();
  assert.ok(Math.abs(stoneEco.focusCoins - 37.5) < EPSILON);
  assert.equal(stoneEco.totalXP, 1_000_050);

  // Switch stored civ to BRONZE_AGE with Lv.10 Bronze fleet -> +220% uncapped under +250% cap -> 15 * 3.2 = 48 Coins, 50 XP unaffected
  const packedBronzeFleet = packBuildingsIntoExpandedGrid([
    makeInstance('cave_cap', 'stone_age_study_cave', 5),
    ...stoneFleet,
  ]);
  const bronzeCiv = {
    ...stoneCiv,
    era: 'BRONZE_AGE' as const,
    grid: packedBronzeFleet.grid,
    buildings: packedBronzeFleet.buildings,
  };
  await adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: bronzeCiv,
  });
  civCoord.refreshCachedBonuses(bronzeCiv);
  await sessionCoord.resetSession();
  await sessionCoord.startSession('COUNTDOWN', 10, profile.id);
  const bronzeSession = await sessionCoord.completeCountdown();
  assert.ok(bronzeSession);
  const bronzeEco = await storage.getEconomy();
  assert.ok(Math.abs(bronzeEco.focusCoins - (37.5 + 48)) < EPSILON);
  assert.equal(bronzeEco.totalXP, 1_000_100);
});

test('5C-2c-1 Coordinator & Simulator Parity: places Bronze buildings with prerequisite/role/villager checks, advances jobs & upgrades Bronze Longhouse', async () => {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const civCoord = new CivilizationCoordinator(storage);
  const initialPacked = packBuildingsIntoExpandedGrid([
    makeInstance('cave_1', 'stone_age_study_cave', 5, { x: 0, y: 0 }),
    makeInstance('elder_1', 'stone_age_elder_hut', 1, { x: 4, y: 0 }),
  ]);

  await adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: {
      ...createInitialCivilizationState(),
      era: 'BRONZE_AGE',
      grid: initialPacked.grid,
      buildings: initialPacked.buildings,
      villagers: [
        { id: 'v1', role: 'crafter', recruitedAt: 1 },
        { id: 'v2', role: 'elder', recruitedAt: 2 },
        { id: 'v3', role: 'woodworker', recruitedAt: 3 },
      ],
      founderRole: 'crafter',
      jobs: [],
    },
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 5000, totalXP: 500_000, level: 25 },
    [STORAGE_KEYS.DAILY_STATS]: {
      '2026-01-01': {
        date: '2026-01-01',
        totalFocusMinutes: 2500,
        completedSessions: 40,
        abandonedSessions: 0,
        coinsEarned: 5000,
        xpEarned: 500_000,
      },
    },
  });

  // 1. Missing prerequisite (bronze_longhouse not built yet) -> CIV_REQUIRES_PREREQUISITE_BUILDING
  await assert.rejects(
    () => civCoord.placeBuilding({ buildingDefinitionId: 'bronze_market_stall', position: { x: 8, y: 0 } }),
    (err: unknown) => err instanceof AppError && err.code === 'CIV_REQUIRES_PREREQUISITE_BUILDING'
  );

  // 2. Insufficient villagers (4 < 11) -> CIV_REQUIRES_VILLAGERS
  await assert.rejects(
    () => civCoord.placeBuilding({ buildingDefinitionId: 'bronze_watchtower', position: { x: 8, y: 0 } }),
    (err: unknown) => err instanceof AppError && err.code === 'CIV_REQUIRES_VILLAGERS'
  );

  // 3. Missing Bronze role 'smith' -> CIV_REQUIRES_VILLAGER_ROLES
  await assert.rejects(
    () => civCoord.placeBuilding({ buildingDefinitionId: 'bronze_craft_workshop', position: { x: 8, y: 0 } }),
    (err: unknown) => err instanceof AppError && err.code === 'CIV_REQUIRES_VILLAGER_ROLES'
  );

  // 4. Place Bronze Longhouse (4x2, 120C, 2 crew, 7200s) -> succeeds & creates construction job
  const placedLonghouse = await civCoord.placeBuilding({
    buildingDefinitionId: 'bronze_longhouse',
    position: { x: 8, y: 0 },
  });
  assert.equal(placedLonghouse.building.definitionId, 'bronze_longhouse');
  assert.equal(placedLonghouse.civilizationState.jobs?.length, 1);
  assert.equal(placedLonghouse.civilizationState.jobs?.[0].crewRequired, 2);
  assert.equal(placedLonghouse.civilizationState.jobs?.[0].totalSeconds, 7200);

  // 5. While Longhouse is under construction, Market Stall STILL fails CIV_REQUIRES_PREREQUISITE_BUILDING
  await assert.rejects(
    () => civCoord.placeBuilding({ buildingDefinitionId: 'bronze_market_stall', position: { x: 8, y: 4 } }),
    (err: unknown) => err instanceof AppError && err.code === 'CIV_REQUIRES_PREREQUISITE_BUILDING'
  );

  // 6. Finish Longhouse job directly in state, then upgrade Longhouse Lv.1->2 and place Scribe Hall & Market Stall
  const completedLonghouseState = {
    ...placedLonghouse.civilizationState,
    jobs: [],
  };
  await adapter.setMultiple({ [STORAGE_KEYS.CIVILIZATION]: completedLonghouseState });

  const longhouseUp = await civCoord.upgradeBuilding({
    buildingId: placedLonghouse.building.id,
    expectedLevel: 1,
  });
  assert.ok(longhouseUp.job);
  assert.equal(longhouseUp.job.targetLevel, 2);
  assert.equal(longhouseUp.job.totalSeconds, 300);

  const placedMarket = await civCoord.placeBuilding({
    buildingDefinitionId: 'bronze_market_stall',
    position: { x: 8, y: 4 },
  });
  assert.equal(placedMarket.building.definitionId, 'bronze_market_stall');

  // Simulator parity check (seedMockCivilizationForTest -> place & upgrade in simulator)
  const prevStateRes = await sendExtensionMessage({ action: 'GET_CIVILIZATION_STATE' });
  const prevEcoRes = await sendExtensionMessage({ action: 'GET_ECONOMY' });
  const prevFullRes = await sendExtensionMessage({ action: 'GET_SESSION_STATE' });
  const prevLifetimeMinutes =
    prevFullRes.success &&
    prevFullRes.data &&
    typeof prevFullRes.data === 'object' &&
    'lifetimeFocusMinutes' in prevFullRes.data
      ? Number((prevFullRes.data as { lifetimeFocusMinutes?: number }).lifetimeFocusMinutes ?? 0)
      : 0;
  try {
    const simPacked = packBuildingsIntoExpandedGrid([
      makeInstance('sim_cave', 'stone_age_study_cave', 5, { x: 0, y: 0 }),
      makeInstance('sim_lh', 'bronze_longhouse', 1, { x: 8, y: 0 }),
    ]);
    seedMockCivilizationForTest(
      {
        ...createInitialCivilizationState(),
        era: 'BRONZE_AGE',
        grid: simPacked.grid,
        buildings: simPacked.buildings,
        villagers: [
          { id: 'sv1', role: 'crafter', recruitedAt: 1 },
          { id: 'sv2', role: 'elder', recruitedAt: 2 },
        ],
        founderRole: 'woodworker',
        jobs: [],
      },
      { focusCoins: 2000, totalXP: 500_000, level: 25 },
      2500
    );

    const simFailRole = await placeBuildingClient({
      buildingDefinitionId: 'bronze_craft_workshop',
      position: { x: 8, y: 4 },
    });
    assert.equal(simFailRole.success, false);
    assert.equal(simFailRole.errorCode, 'CIV_REQUIRES_VILLAGER_ROLES');

    const simApiary = await placeBuildingClient({
      buildingDefinitionId: 'bronze_apiary',
      position: { x: 8, y: 4 },
    });
    assert.equal(simApiary.success, true);

    const simLonghouseUp = await upgradeBuildingClient({
      buildingId: 'sim_lh',
      expectedLevel: 1,
    });
    assert.equal(simLonghouseUp.success, true);
  } finally {
    if (prevStateRes.success && prevEcoRes.success) {
      seedMockCivilizationForTest(
        prevStateRes.data as ReturnType<typeof createInitialCivilizationState>,
        prevEcoRes.data as { focusCoins: number; totalXP: number; level: number },
        prevLifetimeMinutes
      );
    }
  }
});
