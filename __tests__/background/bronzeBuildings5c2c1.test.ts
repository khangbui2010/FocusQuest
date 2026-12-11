import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BRONZE_AGE_BUILDING_DEFINITIONS,
  IRON_AGE_BUILDING_DEFINITIONS,
  STONE_AGE_BUILDING_DEFINITIONS,
  ALL_BUILDING_DEFINITIONS,
  getBuildingDefinition,
  getBuildingDefinitionsByEra,
  calculateUpgradeCost,
} from '../../src/core/civilization/buildingCatalog.ts';
import {
  BRONZE_AGE_COIN_BONUS_CAP,
  ERA_ADVANCE_ENABLED,
  IRON_AGE_COIN_BONUS_CAP,
  MAX_COUNCIL_BUILDINGS,
  MAX_DWELLING_BUILDINGS,
  MAX_HEARTH_BUILDINGS,
  MAX_MONUMENT_BUILDINGS,
  MAX_PROVISIONS_BUILDINGS,
  MAX_SURVEY_BUILDINGS,
  MAX_WISDOM_BUILDINGS,
  MAX_WORKSHOP_BUILDINGS,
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

test('5C-2c-1 Scope Invariants: ERA_ADVANCE_ENABLED stays false, VILLAGER_ROLES stays 3 Stone roles, and unified 14-line catalog matches', () => {
  assert.equal(ERA_ADVANCE_ENABLED, false);
  assert.deepStrictEqual([...VILLAGER_ROLES], ['elder', 'crafter', 'woodworker']);
  assert.equal(STONE_AGE_BUILDING_DEFINITIONS.length, 5);
  assert.equal(BRONZE_AGE_BUILDING_DEFINITIONS.length, 3);
  assert.equal(IRON_AGE_BUILDING_DEFINITIONS.length, 2);
  assert.equal(ALL_BUILDING_DEFINITIONS.length, 16);
  assert.deepStrictEqual(
    getBuildingDefinitionsByEra('BRONZE_AGE').map((d) => d.id),
    ['line_survey', 'line_workshop', 'line_council']
  );

  // Unified Stone lines evolve across Stone (5) -> Bronze (10) -> Iron (15) -> Classical (22) -> Medieval (30) -> Renaissance (39)
  for (const stoneDef of STONE_AGE_BUILDING_DEFINITIONS) {
    assert.equal(getEffectiveMaxLevel(stoneDef, 'STONE_AGE'), 5);
    assert.equal(getEffectiveMaxLevel(stoneDef, 'BRONZE_AGE'), 10);
    assert.equal(getEffectiveMaxLevel(stoneDef, 'IRON_AGE'), 15);
    assert.equal(getEffectiveMaxLevel(stoneDef, 'CLASSICAL'), 22);
    assert.equal(getEffectiveMaxLevel(stoneDef, 'MEDIEVAL'), 30);
    assert.equal(getEffectiveMaxLevel(stoneDef, 'RENAISSANCE'), 39);
  }
});

test('5C-2c-1 Catalog, Specs, Placement Limits & Upgrade Rules: exact match with unified ERA-3a spec (4/4/4)', () => {
  const expectedSpecs = [
    { id: 'line_provisions', era: 'STONE_AGE' as const, w: 2, h: 2, cost: 8, mult: 1.24, maxLv: 39, medievalMaxLv: 30, classicalMaxLv: 22, ironMaxLv: 15, stoneMaxLv: 5, bronzeMaxLv: 10, limit: MAX_PROVISIONS_BUILDINGS, crew: 1, sec: 600, upgradeable: true },
    { id: 'line_dwelling', era: 'STONE_AGE' as const, w: 3, h: 3, cost: 12, mult: 1.32, maxLv: 39, medievalMaxLv: 30, classicalMaxLv: 22, ironMaxLv: 15, stoneMaxLv: 5, bronzeMaxLv: 10, limit: MAX_DWELLING_BUILDINGS, crew: 0, sec: 3600, upgradeable: true },
    { id: 'line_wisdom', era: 'STONE_AGE' as const, w: 2, h: 2, cost: 22, mult: 1.24, maxLv: 39, medievalMaxLv: 30, classicalMaxLv: 22, ironMaxLv: 15, stoneMaxLv: 5, bronzeMaxLv: 10, limit: MAX_WISDOM_BUILDINGS, crew: 2, sec: 7200, upgradeable: true },
    { id: 'line_hearth', era: 'STONE_AGE' as const, w: 1, h: 1, cost: 6, mult: 1.2, maxLv: 39, medievalMaxLv: 30, classicalMaxLv: 22, ironMaxLv: 15, stoneMaxLv: 5, bronzeMaxLv: 10, limit: MAX_HEARTH_BUILDINGS, crew: 0, sec: 0, upgradeable: true },
    { id: 'line_monument', era: 'STONE_AGE' as const, w: 1, h: 1, cost: 10, mult: 1.18, maxLv: 39, medievalMaxLv: 30, classicalMaxLv: 22, ironMaxLv: 15, stoneMaxLv: 5, bronzeMaxLv: 10, limit: MAX_MONUMENT_BUILDINGS, crew: 1, sec: 900, upgradeable: true },
    { id: 'line_survey', era: 'BRONZE_AGE' as const, w: 2, h: 3, cost: 25, mult: 1.12, maxLv: 34, medievalMaxLv: 25, classicalMaxLv: 17, ironMaxLv: 10, stoneMaxLv: 5, bronzeMaxLv: 5, limit: MAX_SURVEY_BUILDINGS, crew: 2, sec: 5400, upgradeable: true },
    { id: 'line_workshop', era: 'BRONZE_AGE' as const, w: 3, h: 2, cost: 55, mult: 1.22, maxLv: 34, medievalMaxLv: 25, classicalMaxLv: 17, ironMaxLv: 10, stoneMaxLv: 5, bronzeMaxLv: 5, limit: MAX_WORKSHOP_BUILDINGS, crew: 3, sec: 9000, upgradeable: true },
    { id: 'line_council', era: 'BRONZE_AGE' as const, w: 4, h: 3, cost: 180, mult: 1.24, maxLv: 5, medievalMaxLv: 4, classicalMaxLv: 3, ironMaxLv: 2, stoneMaxLv: 1, bronzeMaxLv: 1, limit: MAX_COUNCIL_BUILDINGS, crew: 4, sec: 14400, upgradeable: true },
  ] as const;

  assert.equal(isBuildingCategoryUpgradeable('FOCUS_SUPPORT'), false);
  assert.equal(isBuildingCategoryUpgradeable('DECORATIVE'), false);
  assert.equal(isBuildingCategoryUpgradeable('ECONOMY_EFFECT'), true);

  for (const s of expectedSpecs) {
    const def = getBuildingDefinition(s.id);
    assert.ok(def, `Missing definition ${s.id}`);
    assert.equal(def.era, s.era);
    assert.deepStrictEqual(def.footprint, { width: s.w, height: s.h });
    assert.equal(def.baseCost, s.cost);
    assert.equal(def.upgradeCostMultiplier, s.mult);
    assert.equal(def.maxLevel, s.maxLv);
    assert.equal(getEffectiveMaxLevel(def, 'MEDIEVAL'), s.medievalMaxLv);
    assert.equal(getEffectiveMaxLevel(def, 'CLASSICAL'), s.classicalMaxLv);
    assert.equal(getEffectiveMaxLevel(def, 'IRON_AGE'), s.ironMaxLv);
    assert.equal(getBuildingPlacementLimit(def, 'BRONZE_AGE'), s.limit);
    assert.deepStrictEqual(getPlaceJobSpec(def.id), { crew: s.crew, durationSeconds: s.sec });
    assert.equal(isBuildingDefinitionUpgradeable(def), s.upgradeable, `${s.id} upgradeability`);
    assert.equal(getEffectiveMaxLevel(def, 'BRONZE_AGE'), s.bronzeMaxLv);
  }

  // Council Hall upgrade cost Lv.1 -> Lv.2 = Math.round(180 * 1.24) = 223 (requires IRON_AGE)
  const councilDef = getBuildingDefinition('line_council')!;
  assert.equal(calculateUpgradeCost(councilDef, 1), 223);
  const councilBronzeUp = evaluateBuildingUpgrade({
    instance: makeInstance('cn1', 'line_council', 1),
    definition: councilDef,
    currentEra: 'BRONZE_AGE',
    playerLevel: 25,
    playerCoins: 5000,
    totalVillagers: 10,
  });
  assert.equal(councilBronzeUp.canUpgrade, false);
  assert.equal(councilBronzeUp.reason, 'BUILDING_MAX_LEVEL');

  const councilIronUp = evaluateBuildingUpgrade({
    instance: makeInstance('cn1', 'line_council', 1),
    definition: councilDef,
    currentEra: 'IRON_AGE',
    playerLevel: 25,
    playerCoins: 5000,
    totalVillagers: 10,
  });
  assert.equal(councilIronUp.canUpgrade, true);
  assert.equal(councilIronUp.nextLevel, 2);
  assert.equal(councilIronUp.cost, 223);

  // Granary Platform (line_provisions): +35.5% at Lv.5, +74.5% at Lv.10, +116% at Lv.15
  const provDef = getBuildingDefinition('line_provisions')!;
  assert.ok(Math.abs(getBuildingCoinBonusRateAtLevel(provDef, 5) - 0.355) < EPSILON);
  assert.ok(Math.abs(getBuildingCoinBonusRateAtLevel(provDef, 10) - 0.745) < EPSILON);
  assert.ok(Math.abs(getBuildingCoinBonusRateAtLevel(provDef, 15) - 1.16) < EPSILON);

  // Hướng A: line_provisions cap = 4 across Stone/Bronze/Iron
  const fourProvisions = [
    makeInstance('p1', 'line_provisions'),
    makeInstance('p2', 'line_provisions'),
    makeInstance('p3', 'line_provisions'),
    makeInstance('p4', 'line_provisions'),
  ];
  assert.equal(
    canPlaceAnotherBuildingOfCategory(provDef, fourProvisions, 'STONE_AGE').allowed,
    false
  );
  assert.equal(
    canPlaceAnotherBuildingOfCategory(provDef, fourProvisions, 'BRONZE_AGE').allowed,
    false
  );
  assert.equal(
    canPlaceAnotherBuildingOfCategory(provDef, fourProvisions, 'IRON_AGE').allowed,
    false
  );
  assert.equal(
    canPlaceAnotherBuildingOfCategory(provDef, fourProvisions.slice(0, 3), 'BRONZE_AGE').allowed,
    true
  );
});

test('5C-2c-1 Pure Unlock Evaluator: enforces Era and generic Prerequisite, Villager count, and Role gates', () => {
  const surveyDef = getBuildingDefinition('line_survey')!;

  // 1. Stone Age blocks Bronze lines
  const stoneGate = evaluateBuildingUnlockRequirements({
    definition: surveyDef,
    playerLevel: 20,
    lifetimeFocusMinutes: 2000,
    currentEra: 'STONE_AGE',
    placedBuildings: [],
  });
  assert.equal(stoneGate.unlocked, false);
  assert.equal(stoneGate.reason, 'CIV_REQUIRES_ERA');

  // 2. Under-construction prerequisite check (synthetic override testing generic prerequisite engine)
  const syntheticWithPrereq = {
    ...surveyDef,
    unlockRequirements: {
      ...surveyDef.unlockRequirements,
      prerequisiteBuildingIds: ['line_dwelling'],
    },
  };
  const dwellingInst = makeInstance('dw_wip', 'line_dwelling', 1);
  const wipPrereq = evaluateBuildingUnlockRequirements({
    definition: syntheticWithPrereq,
    playerLevel: 15,
    lifetimeFocusMinutes: 1000,
    currentEra: 'BRONZE_AGE',
    placedBuildings: [dwellingInst],
    jobs: [
      {
        id: 'job_dw',
        kind: 'place',
        status: 'ACTIVE',
        definitionId: 'line_dwelling',
        buildingId: 'dw_wip',
        crewRequired: 1,
        totalSeconds: 3600,
        remainingSeconds: 1800,
        paidCoins: 12,
        createdAt: 100,
      },
    ],
  });
  assert.equal(wipPrereq.unlocked, false);
  assert.equal(wipPrereq.reason, 'CIV_REQUIRES_PREREQUISITE_BUILDING');
  assert.deepStrictEqual(wipPrereq.missingPrerequisites, ['line_dwelling']);

  const okPrereq = evaluateBuildingUnlockRequirements({
    definition: syntheticWithPrereq,
    playerLevel: 15,
    lifetimeFocusMinutes: 1000,
    currentEra: 'BRONZE_AGE',
    placedBuildings: [dwellingInst],
    jobs: [],
  });
  assert.equal(okPrereq.unlocked, true);

  // 3. Generic requiredVillagers requirement check
  const syntheticPopGate = {
    ...surveyDef,
    unlockRequirements: {
      ...surveyDef.unlockRequirements,
      requiredVillagers: 11,
    },
  };
  const tenVillagers = Array.from({ length: 9 }, (_, i) => ({ role: i % 2 === 0 ? 'crafter' : 'elder' }));
  const lowPop = evaluateBuildingUnlockRequirements({
    definition: syntheticPopGate,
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
    definition: syntheticPopGate,
    playerLevel: 15,
    lifetimeFocusMinutes: 1200,
    currentEra: 'BRONZE_AGE',
    placedBuildings: [],
    villagers: [...tenVillagers, { role: 'crafter' }],
    founderRole: 'woodworker', // 10 + 1 = 11
  });
  assert.equal(okPop.unlocked, true);

  // 4. Generic requiredRoles check
  const syntheticRoleGate = {
    ...surveyDef,
    unlockRequirements: {
      ...surveyDef.unlockRequirements,
      requiredRoles: ['smith'] as const,
    },
  };
  const missingRole = evaluateBuildingUnlockRequirements({
    definition: syntheticRoleGate,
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

test('5C-2c-1 Global Era CoinBonus Cap: enforces +150% Stone, +250% Bronze, and +350% Iron across helper, Coordinator & SessionCoordinator', async () => {
  assert.equal(STONE_AGE_COIN_BONUS_CAP, 1.5);
  assert.equal(BRONZE_AGE_COIN_BONUS_CAP, 2.5);
  assert.equal(IRON_AGE_COIN_BONUS_CAP, 3.5);
  assert.equal(getEraCoinBonusCap('STONE_AGE'), 1.5);
  assert.equal(getEraCoinBonusCap('BRONZE_AGE'), 2.5);
  assert.equal(getEraCoinBonusCap('IRON_AGE'), 3.5);
  assert.equal(getEraCoinBonusCap('UNKNOWN'), 1.5);

  const stoneFleetLv5: BuildingInstance[] = [
    makeInstance('p1', 'line_provisions', 5),
    makeInstance('p2', 'line_provisions', 5),
    makeInstance('p3', 'line_provisions', 5),
    makeInstance('p4', 'line_provisions', 5), // +142% raw
  ];
  const bronzeFleetLv10: BuildingInstance[] = [
    makeInstance('p1', 'line_provisions', 10),
    makeInstance('p2', 'line_provisions', 10),
    makeInstance('p3', 'line_provisions', 10),
    makeInstance('p4', 'line_provisions', 10), // +298% raw -> clamps at +250% in BRONZE_AGE!
  ];
  const stoneVillagers = [
    ...Array.from({ length: 8 }, (_, i) => ({ id: `vc_${i}`, era: 'STONE_AGE' as const, role: 'crafter' as const, recruitedAt: 1 })), // +40%
    { id: 've_1', era: 'STONE_AGE' as const, role: 'elder' as const, recruitedAt: 2 },
  ];
  const founderRole = 'woodworker' as const; // +10% complete tribe -> villagers = +50%, Stone raw = +192%, Bronze raw = +348%

  const stoneCapped = getCappedCivilizationCoinBonusRate({
    era: 'STONE_AGE',
    buildings: stoneFleetLv5,
    villagers: stoneVillagers,
    founderRole,
  });
  assert.ok(Math.abs(stoneCapped - 1.5) < EPSILON);

  const bronzeRate = getCappedCivilizationCoinBonusRate({
    era: 'BRONZE_AGE',
    buildings: bronzeFleetLv10,
    villagers: stoneVillagers,
    founderRole,
  });
  assert.ok(Math.abs(bronzeRate - 2.5) < EPSILON);

  const cappedArr = extractCappedCivilizationCoinBonuses(
    bronzeFleetLv10,
    stoneVillagers,
    [],
    founderRole,
    'BRONZE_AGE'
  );
  assert.ok(Math.abs(aggregateCoinBonus(cappedArr, getEraCoinBonusCap('BRONZE_AGE')) - 2.5) < EPSILON);

  // Verify Background Coordinator + SessionCoordinator + RewardEngine integration
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const profile = await profileManager.createProfile('BronzeCapTest', []);
  const packedStoneFleet = packBuildingsIntoExpandedGrid([
    makeInstance('cave_cap', 'line_dwelling', 5),
    ...stoneFleetLv5,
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

  // In STONE_AGE, +192% raw is capped to +150% -> 10m Countdown (15 * 2.5 = 37.5 Coins, 50 XP unaffected)
  await sessionCoord.startSession('COUNTDOWN', 10, profile.id);
  const stoneSession = await sessionCoord.completeCountdown();
  assert.ok(stoneSession);
  const stoneEco = await storage.getEconomy();
  assert.ok(Math.abs(stoneEco.focusCoins - 37.5) < EPSILON);
  assert.equal(stoneEco.totalXP, 1_000_050);

  // Switch stored civ to BRONZE_AGE with Lv.10 Provisions fleet -> +348% capped at +250% -> 15 * 3.5 = 52.5 Coins, 50 XP unaffected
  const packedBronzeFleet = packBuildingsIntoExpandedGrid([
    makeInstance('cave_cap', 'line_dwelling', 10),
    ...bronzeFleetLv10,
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
  assert.ok(Math.abs(bronzeEco.focusCoins - (37.5 + 52.5)) < EPSILON);
  assert.equal(bronzeEco.totalXP, 1_000_100);
});

test('5C-2c-1 Coordinator & Simulator Parity: places Bronze unified lines, upgrades Stone Dwelling Lv.5->6 & simulates parity', async () => {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const civCoord = new CivilizationCoordinator(storage);
  const initialPacked = packBuildingsIntoExpandedGrid([
    makeInstance('dw_1', 'line_dwelling', 5, { x: 0, y: 0 }),
    makeInstance('wis_1', 'line_wisdom', 1, { x: 4, y: 0 }),
  ]);

  await adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: {
      ...createInitialCivilizationState(),
      era: 'BRONZE_AGE',
      grid: initialPacked.grid,
      buildings: initialPacked.buildings,
      villagers: [
        { id: 'v1', era: 'STONE_AGE', role: 'crafter', recruitedAt: 1 },
        { id: 'v2', era: 'STONE_AGE', role: 'elder', recruitedAt: 2 },
        { id: 'v3', era: 'STONE_AGE', role: 'woodworker', recruitedAt: 3 },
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

  // 1. Place Bronze Scribe Hall (line_survey, 2x3, 25C, 2 crew, 5400s) -> succeeds & creates construction job
  const placedSurvey = await civCoord.placeBuilding({
    buildingDefinitionId: 'line_survey',
    position: { x: 8, y: 0 },
  });
  assert.equal(placedSurvey.building.definitionId, 'line_survey');
  assert.equal(placedSurvey.civilizationState.jobs?.length, 1);
  assert.equal(placedSurvey.civilizationState.jobs?.[0].crewRequired, 2);
  assert.equal(placedSurvey.civilizationState.jobs?.[0].totalSeconds, 5400);

  // 2. Finish Scribe Hall job directly in state, then upgrade Dwelling Lv.5->6 (Bronze tier evolution, 30m)
  await adapter.setMultiple({
    [STORAGE_KEYS.CIVILIZATION]: {
      ...placedSurvey.civilizationState,
      jobs: [],
    },
  });

  const dwellingUp = await civCoord.upgradeBuilding({
    buildingId: 'dw_1',
    expectedLevel: 5,
  });
  assert.ok(dwellingUp.job);
  assert.equal(dwellingUp.job.targetLevel, 6);
  // 1800s base with line_wisdom Lv.1 (-0.2% UPGRADE_TIME_REDUCTION) -> Math.round(1800 * 0.998) = 1796s
  assert.equal(dwellingUp.job.totalSeconds, 1796);

  // 3. Place Bronze Craft Workshop (line_workshop, 3x2, 55C, 3 crew, 9000s)
  const placedWorkshop = await civCoord.placeBuilding({
    buildingDefinitionId: 'line_workshop',
    position: { x: 8, y: 4 },
  });
  assert.equal(placedWorkshop.building.definitionId, 'line_workshop');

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
      makeInstance('sim_dw', 'line_dwelling', 5, { x: 0, y: 0 }),
    ]);
    seedMockCivilizationForTest(
      {
        ...createInitialCivilizationState(),
        era: 'BRONZE_AGE',
        grid: simPacked.grid,
        buildings: simPacked.buildings,
        villagers: [
          { id: 'sv1', era: 'STONE_AGE', role: 'crafter', recruitedAt: 1 },
          { id: 'sv2', era: 'STONE_AGE', role: 'elder', recruitedAt: 2 },
        ],
        founderRole: 'woodworker',
        jobs: [],
      },
      { focusCoins: 2000, totalXP: 500_000, level: 25 },
      2500
    );

    const simSurvey = await placeBuildingClient({
      buildingDefinitionId: 'line_survey',
      position: { x: 8, y: 4 },
    });
    assert.equal(simSurvey.success, true);

    const simDwellingUp = await upgradeBuildingClient({
      buildingId: 'sim_dw',
      expectedLevel: 5,
    });
    assert.equal(simDwellingUp.success, true);
    assert.equal(simDwellingUp.data?.newLevel, 6);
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
