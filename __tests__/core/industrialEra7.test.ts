import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_BUILDING_DEFINITIONS,
  UNIFIED_BUILDING_LINES,
  calculateUpgradeCost,
  getBuildingDefinition,
} from '../../src/core/civilization/buildingCatalog.ts';
import { getBuildingPlacementLimit } from '../../src/core/civilization/buildingUpgrade.ts';
import {
  ERA_ADVANCE_ENABLED,
  ERA_O4_LANE_CAPS,
  INDUSTRIAL_VILLAGER_BASE_RECRUIT_COST,
  INDUSTRIAL_VILLAGER_ENGINEER_TIME_DISCOUNT_CAP,
  INDUSTRIAL_VILLAGER_ENGINEER_TIME_DISCOUNT_RATE,
  INDUSTRIAL_VILLAGER_FOREMAN_RECRUIT_DISCOUNT_CAP,
  INDUSTRIAL_VILLAGER_FOREMAN_RECRUIT_DISCOUNT_RATE,
  INDUSTRIAL_VILLAGER_GUILD_COIN_BONUS,
  INDUSTRIAL_VILLAGER_INDUSTRIALIST_COIN_BONUS_CAP,
  INDUSTRIAL_VILLAGER_INDUSTRIALIST_COIN_BONUS_RATE,
  INDUSTRIAL_VILLAGER_MAX_PER_ROLE,
  INDUSTRIAL_VILLAGER_RECRUIT_COST_RATIO,
  MAX_CONSERVATORY_BUILDINGS,
  MAX_RAIL_DEPOT_BUILDINGS,
  RELEASE_MAX_ERA,
} from '../../src/core/civilization/constants.ts';
import {
  ERA_ADVANCE_FEE_DATA,
  ERA_CONFIG_TABLE,
  ERA_LEVEL_RULES,
  evaluateEraAdvance,
  getEffectiveMaxLevel,
  getEraAdvanceRequirements,
  getEraCoinBonusCap,
  getEraUpgradeCap,
  isEraImplemented,
} from '../../src/core/civilization/eraRules.ts';
import { getPlaceJobSpec, getUpgradeJobSpec } from '../../src/core/civilization/jobs.ts';
import {
  createInitialCivilizationState,
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
} from '../../src/core/civilization/civilizationState.ts';
import {
  VILLAGER_ERA_REGISTRY,
  getVillagerCapacityForEra,
  getVillagerRecruitCostForEra,
} from '../../src/core/civilization/villager.ts';
import {
  extractVillagerCoinBonuses,
  getIndustrialVillagerBuffSummary,
} from '../../src/core/civilization/villagerBuffs.ts';
import {
  ALL_AWARDS_CATALOG,
  INDUSTRIAL_AGE_AWARDS_CATALOG,
} from '../../src/core/awards/awardsCatalog.ts';
import { evaluateAwards } from '../../src/core/awards/awardsEngine.ts';
import { createInitialAwardState } from '../../src/core/awards/awardsState.ts';
import { createInitialQuestState } from '../../src/core/quests/questEngine.ts';
import { CURRENT_SCHEMA_VERSION } from '../../src/storage/migrations/migrationRunner.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import { CivilizationCoordinator } from '../../src/background/civilizationCoordinator.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { MessageHandler } from '../../src/background/messageHandler.ts';
import { IAlarmsAdapter } from '../../src/chrome/alarmsAdapter.ts';
import { INotificationsAdapter } from '../../src/chrome/notificationsAdapter.ts';
import { IBadgeAdapter } from '../../src/chrome/badgeAdapter.ts';
import { IDNRAdapter } from '../../src/chrome/dnrAdapter.ts';
import { ITabsAdapter } from '../../src/chrome/tabsAdapter.ts';
import {
  seedMockCivilizationForTest,
  sendExtensionMessage,
  setMockEraAdvanceEnabledForTest,
} from '../../src/ui/services/extensionClient.ts';
import { INDUSTRIAL_VILLAGER_ROLES } from '../../src/ui/components/civilization/spriteRegistry.ts';

function createSwHarness(options?: { allowEraAdvance?: boolean }) {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const profiles = new ProfileManager(storage);
  const alarms: IAlarmsAdapter = {
    create: async () => undefined,
    clear: async () => true,
    clearAll: async () => true,
    get: async () => undefined,
    onAlarm: () => undefined,
  };
  const notifications: INotificationsAdapter = {
    create: async () => 'n1',
    clear: async () => true,
  };
  const badge: IBadgeAdapter = {
    setBadgeText: async () => undefined,
    setBadgeBackgroundColor: async () => undefined,
    clearBadge: async () => undefined,
  };
  const dnr: IDNRAdapter = {
    getDynamicRules: async () => [],
    updateDynamicRules: async () => undefined,
  };
  const tabs: ITabsAdapter = {
    query: async () => [],
    update: async () => ({} as chrome.tabs.Tab),
  };
  const blocking = new BlockingCoordinator(dnr, tabs);
  const civ = new CivilizationCoordinator(storage, options);
  const session = new SessionCoordinator(storage, profiles, alarms, notifications, badge, blocking);
  const handler = new MessageHandler(session, profiles, storage, civ);
  return { adapter, handler };
}

test('P-Era7-1 Core: 18-line catalog, band continuity, Industrial new lines, and strict cost monotonicity', () => {
  assert.equal(CURRENT_SCHEMA_VERSION, 14);
  assert.equal(CURRENT_CIVILIZATION_SCHEMA_VERSION, 9);
  assert.equal(ERA_ADVANCE_ENABLED, true);
  assert.equal(RELEASE_MAX_ERA, 'RENAISSANCE');

  assert.equal(UNIFIED_BUILDING_LINES.length, 18);
  assert.equal(ALL_BUILDING_DEFINITIONS.length, 18);

  const railDepot = getBuildingDefinition('line_rail_depot')!;
  const conservatory = getBuildingDefinition('line_conservatory')!;
  assert.ok(railDepot, 'line_rail_depot must exist');
  assert.ok(conservatory, 'line_conservatory must exist');

  assert.equal(railDepot.era, 'INDUSTRIAL');
  assert.deepStrictEqual(railDepot.footprint, { width: 3, height: 2 });
  assert.equal(getBuildingPlacementLimit(railDepot, 'RENAISSANCE'), 0);
  assert.equal(getBuildingPlacementLimit(railDepot, 'INDUSTRIAL'), MAX_RAIL_DEPOT_BUILDINGS);
  assert.equal(MAX_RAIL_DEPOT_BUILDINGS, 1);
  assert.equal(getEffectiveMaxLevel(railDepot, 'INDUSTRIAL'), 11);
  assert.deepStrictEqual(getPlaceJobSpec('line_rail_depot'), { crew: 3, durationSeconds: 18000 });

  assert.equal(conservatory.era, 'INDUSTRIAL');
  assert.deepStrictEqual(conservatory.footprint, { width: 2, height: 2 });
  assert.equal(getBuildingPlacementLimit(conservatory, 'RENAISSANCE'), 0);
  assert.equal(getBuildingPlacementLimit(conservatory, 'INDUSTRIAL'), MAX_CONSERVATORY_BUILDINGS);
  assert.equal(MAX_CONSERVATORY_BUILDINGS, 2);
  assert.equal(getEffectiveMaxLevel(conservatory, 'INDUSTRIAL'), 11);
  assert.deepStrictEqual(getPlaceJobSpec('line_conservatory'), { crew: 2, durationSeconds: 16800 });

  for (const def of UNIFIED_BUILDING_LINES) {
    assert.ok(def.skinBands && def.skinBands.length >= 1, `${def.id} missing skinBands`);
    const indBand = def.skinBands.find((b) => b.era === 'INDUSTRIAL');
    assert.ok(indBand, `${def.id} missing INDUSTRIAL skinBand`);
    assert.equal(indBand.maxLevel, def.maxLevel, `${def.id} INDUSTRIAL band maxLevel != line maxLevel`);

    for (let i = 1; i < def.skinBands.length; i += 1) {
      assert.equal(
        def.skinBands[i].minLevel,
        def.skinBands[i - 1].maxLevel + 1,
        `${def.id} skinBand gap between ${def.skinBands[i - 1].era} and ${def.skinBands[i].era}`
      );
    }

    let prevCost = -1;
    for (let lv = 1; lv < def.maxLevel; lv += 1) {
      const cost = calculateUpgradeCost(def, lv);
      assert.ok(Number.isFinite(cost) && cost > 0, `${def.id} lv ${lv} invalid cost ${cost}`);
      assert.ok(cost >= prevCost, `${def.id} cost drop at lv ${lv}: ${cost} < ${prevCost}`);
      prevCost = cost;
    }
    assert.equal(calculateUpgradeCost(def, def.maxLevel), 0, `${def.id} at maxLevel must cost 0`);

    const indMax = getEffectiveMaxLevel(def, 'INDUSTRIAL');
    const upSpec = getUpgradeJobSpec(indMax, def);
    assert.ok(upSpec.crew >= 1 && upSpec.durationSeconds > 0 && upSpec.durationSeconds <= 360 * 60);
  }
});

test('P-Era7-1 Core: eraRules, Industrial villagers (engineer/foreman/industrialist), guild +25%, and awards', () => {
  assert.equal(isEraImplemented('INDUSTRIAL'), true);
  assert.equal(isEraImplemented('ELECTRIC'), false);
  assert.equal(ERA_CONFIG_TABLE.INDUSTRIAL.implemented, true);
  assert.equal(ERA_LEVEL_RULES.INDUSTRIAL.provisional, false);
  assert.equal(getEraUpgradeCap('INDUSTRIAL'), 50);
  assert.equal(getEraCoinBonusCap('INDUSTRIAL'), 10.0);
  assert.ok(ERA_O4_LANE_CAPS.INDUSTRIAL);

  const renReq = getEraAdvanceRequirements('RENAISSANCE');
  assert.ok(renReq);
  assert.equal(renReq.nextEra, 'INDUSTRIAL');
  assert.equal(renReq.feeCoins, ERA_ADVANCE_FEE_DATA.RENAISSANCE!.feeCoins);
  assert.equal(renReq.minTotalFocusMinutes, ERA_ADVANCE_FEE_DATA.RENAISSANCE!.minTotalFocusMinutes);
  assert.equal(getEraAdvanceRequirements('INDUSTRIAL'), null);

  const evalReady = evaluateEraAdvance({
    era: 'RENAISSANCE',
    buildings: [],
    villagers: [],
    landExpansions: 0,
    playerLevel: 50,
    totalFocusMinutes: 12000,
    coins: 80000,
  });
  assert.equal(evalReady.eligible, true);
  assert.equal(evalReady.nextEra, 'INDUSTRIAL');

  // Villager roles & approved naming (Q5: engineer, foreman, industrialist — NOT machinist)
  assert.deepStrictEqual([...INDUSTRIAL_VILLAGER_ROLES], ['engineer', 'foreman', 'industrialist']);
  const indRegistry = VILLAGER_ERA_REGISTRY.INDUSTRIAL!;
  assert.ok(indRegistry);
  assert.equal(indRegistry.maxPerRole, INDUSTRIAL_VILLAGER_MAX_PER_ROLE);
  assert.equal(INDUSTRIAL_VILLAGER_MAX_PER_ROLE, 4);
  assert.equal(indRegistry.dwellingMinLevel, 40);
  assert.equal(indRegistry.dwellingMaxLevel, 50);
  assert.equal(getVillagerCapacityForEra({ definitionId: 'line_dwelling', level: 50 }, 'INDUSTRIAL'), 12);
  assert.equal(getVillagerRecruitCostForEra('INDUSTRIAL', 0), INDUSTRIAL_VILLAGER_BASE_RECRUIT_COST);
  assert.equal(
    getVillagerRecruitCostForEra('INDUSTRIAL', 3),
    Math.round(INDUSTRIAL_VILLAGER_BASE_RECRUIT_COST * Math.pow(INDUSTRIAL_VILLAGER_RECRUIT_COST_RATIO, 3))
  );

  // Buff summary & Guild synergy (+25%)
  const guildSummary = getIndustrialVillagerBuffSummary([
    { era: 'INDUSTRIAL', role: 'engineer' },
    { era: 'INDUSTRIAL', role: 'foreman' },
    { era: 'INDUSTRIAL', role: 'industrialist' },
  ]);
  assert.equal(guildSummary.hasIndustrialGuild, true);
  assert.equal(guildSummary.industrialGuildCoinBonus, INDUSTRIAL_VILLAGER_GUILD_COIN_BONUS);
  assert.equal(guildSummary.industrialistCoinBonus, INDUSTRIAL_VILLAGER_INDUSTRIALIST_COIN_BONUS_RATE);
  assert.equal(guildSummary.foremanRecruitDiscountRate, INDUSTRIAL_VILLAGER_FOREMAN_RECRUIT_DISCOUNT_RATE);
  assert.equal(guildSummary.engineerAllJobTimeDiscountRate, INDUSTRIAL_VILLAGER_ENGINEER_TIME_DISCOUNT_RATE);

  const cappedSummary = getIndustrialVillagerBuffSummary([
    { era: 'INDUSTRIAL', role: 'engineer' },
    { era: 'INDUSTRIAL', role: 'engineer' },
    { era: 'INDUSTRIAL', role: 'engineer' },
    { era: 'INDUSTRIAL', role: 'engineer' },
    { era: 'INDUSTRIAL', role: 'foreman' },
    { era: 'INDUSTRIAL', role: 'foreman' },
    { era: 'INDUSTRIAL', role: 'foreman' },
    { era: 'INDUSTRIAL', role: 'foreman' },
    { era: 'INDUSTRIAL', role: 'industrialist' },
    { era: 'INDUSTRIAL', role: 'industrialist' },
    { era: 'INDUSTRIAL', role: 'industrialist' },
    { era: 'INDUSTRIAL', role: 'industrialist' },
  ]);
  assert.equal(cappedSummary.industrialistCoinBonus, INDUSTRIAL_VILLAGER_INDUSTRIALIST_COIN_BONUS_CAP);
  assert.equal(cappedSummary.foremanRecruitDiscountRate, INDUSTRIAL_VILLAGER_FOREMAN_RECRUIT_DISCOUNT_CAP);
  assert.equal(cappedSummary.engineerAllJobTimeDiscountRate, INDUSTRIAL_VILLAGER_ENGINEER_TIME_DISCOUNT_CAP);
  assert.equal(cappedSummary.totalCoinBonus, 0.45);

  const bonuses = extractVillagerCoinBonuses([
    { era: 'RENAISSANCE', role: 'banker' },
    { era: 'INDUSTRIAL', role: 'industrialist' },
    { era: 'INDUSTRIAL', role: 'engineer' },
    { era: 'INDUSTRIAL', role: 'foreman' },
  ]);
  const totalRate = bonuses.reduce((sum, b) => sum + b.rate, 0);
  assert.ok(totalRate >= 0.3, `Expected multi-era villager coin bonus stacking >= 0.3, got ${totalRate}`);

  // Awards catalog (26 total, 2 Industrial)
  assert.equal(INDUSTRIAL_AGE_AWARDS_CATALOG.length, 2);
  assert.equal(ALL_AWARDS_CATALOG.length, 26);
  const evalAwards = evaluateAwards(
    createInitialAwardState(),
    {
      economy: { focusCoins: 100000, totalXP: 900000, level: 70 },
      dailyStats: {
        '2026-12-01': {
          date: '2026-12-01',
          totalFocusMinutes: 36000,
          completedFocusMinutes: 36000,
          completedSessions: 600,
          abandonedSessions: 0,
          coinsEarned: 100000,
          xpEarned: 900000,
        },
      },
      quests: createInitialQuestState(1_760_000_000_000),
      civilization: {
        ...createInitialCivilizationState(),
        era: 'INDUSTRIAL',
        buildings: [
          {
            id: 'b_rail',
            definitionId: 'line_rail_depot',
            position: { x: 0, y: 0 },
            level: 1,
            placedAt: 1000,
          },
          {
            id: 'b_cons',
            definitionId: 'line_conservatory',
            position: { x: 4, y: 0 },
            level: 1,
            placedAt: 1000,
          },
        ],
        villagers: [
          { id: 'e1', era: 'INDUSTRIAL', role: 'engineer', recruitedAt: 1000 },
          { id: 'f1', era: 'INDUSTRIAL', role: 'foreman', recruitedAt: 1000 },
          { id: 'i1', era: 'INDUSTRIAL', role: 'industrialist', recruitedAt: 1000 },
        ],
      },
      todayDateKey: '2026-12-01',
      nowMs: 1_760_000_000_000,
    },
    { catalog: ALL_AWARDS_CATALOG }
  );
  assert.equal(evalAwards.levels['industrial_magnate']?.level, 1);
  assert.equal(evalAwards.levels['industrial_titan']?.level, 2);
});

test('P-Era7-1 Headless SW & Mock: production blocks Era 7; QA uncapped advances Era 1->7 cleanly', async () => {
  const prod = createSwHarness();
  await prod.adapter.set(STORAGE_KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION);
  await prod.adapter.set(STORAGE_KEYS.CIVILIZATION, {
    ...createInitialCivilizationState(),
    era: 'RENAISSANCE',
  });
  await prod.adapter.set(STORAGE_KEYS.ECONOMY, { focusCoins: 250_000, totalXP: 900_000, level: 70 });
  await prod.adapter.set(STORAGE_KEYS.DAILY_STATS, {
    '2026-12-01': {
      date: '2026-12-01',
      totalFocusMinutes: 25_000,
      completedFocusMinutes: 25_000,
      completedSessions: 400,
      abandonedSessions: 0,
      coinsEarned: 250_000,
      xpEarned: 900_000,
    },
  });

  const prodStatus = await prod.handler.handleMessage({ action: 'GET_ERA_ADVANCE_STATUS' });
  assert.equal(prodStatus.success, true);
  assert.equal((prodStatus.data as { nextEra: string }).nextEra, 'INDUSTRIAL');
  assert.equal((prodStatus.data as { cappedByRelease: boolean }).cappedByRelease, true);

  const prodBlocked = await prod.handler.handleMessage({
    action: 'ADVANCE_ERA',
    payload: { fromEra: 'RENAISSANCE', targetEra: 'INDUSTRIAL' },
  });
  assert.equal(prodBlocked.success, false);
  assert.equal(prodBlocked.errorCode, 'ERA_NOT_AVAILABLE_YET');

  const qa = createSwHarness({ allowEraAdvance: true });
  await qa.adapter.set(STORAGE_KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION);
  await qa.adapter.set(STORAGE_KEYS.CIVILIZATION, createInitialCivilizationState());
  await qa.adapter.set(STORAGE_KEYS.ECONOMY, { focusCoins: 300_000, totalXP: 900_000, level: 70 });
  await qa.adapter.set(STORAGE_KEYS.DAILY_STATS, {
    '2026-12-01': {
      date: '2026-12-01',
      totalFocusMinutes: 25_000,
      completedFocusMinutes: 25_000,
      completedSessions: 400,
      abandonedSessions: 0,
      coinsEarned: 300_000,
      xpEarned: 900_000,
    },
  });

  for (const [fromEra, targetEra] of [
    ['STONE_AGE', 'BRONZE_AGE'],
    ['BRONZE_AGE', 'IRON_AGE'],
    ['IRON_AGE', 'CLASSICAL'],
    ['CLASSICAL', 'MEDIEVAL'],
    ['MEDIEVAL', 'RENAISSANCE'],
    ['RENAISSANCE', 'INDUSTRIAL'],
  ] as const) {
    const res = await qa.handler.handleMessage({
      action: 'ADVANCE_ERA',
      payload: { fromEra, targetEra },
    });
    assert.equal(res.success, true, `QA SW ${fromEra} -> ${targetEra} failed: ${res.error}`);
  }

  setMockEraAdvanceEnabledForTest(true);
  try {
    seedMockCivilizationForTest(
      { ...createInitialCivilizationState(), era: 'RENAISSANCE' },
      { focusCoins: 300_000, totalXP: 900_000, level: 70 },
      25_000
    );
    const mockAdv = await sendExtensionMessage({
      action: 'ADVANCE_ERA',
      payload: { fromEra: 'RENAISSANCE', targetEra: 'INDUSTRIAL' },
    });
    assert.equal(mockAdv.success, true);
  } finally {
    setMockEraAdvanceEnabledForTest(null);
  }
});
