import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BRONZE_LONGHOUSE_SLOTS_PER_LEVEL,
  BRONZE_VILLAGER_BASE_RECRUIT_COST,
  BRONZE_VILLAGER_GUILD_COIN_BONUS,
  BRONZE_VILLAGER_MASON_MIN_DURATION_SECONDS,
  BRONZE_VILLAGER_MASON_TIME_DISCOUNT_CAP,
  BRONZE_VILLAGER_MASON_TIME_DISCOUNT_RATE,
  BRONZE_VILLAGER_MAX_PER_ROLE,
  BRONZE_VILLAGER_MERCHANT_COIN_BONUS_CAP,
  BRONZE_VILLAGER_MERCHANT_COIN_BONUS_RATE,
  BRONZE_VILLAGER_RECRUIT_COST_RATIO,
  BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_CAP,
  BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_RATE,
  ERA_ADVANCE_ENABLED,
  VILLAGER_BASE_RECRUIT_COST,
  VILLAGER_RECRUIT_COST_RATIO,
} from '../../src/core/civilization/constants.ts';
import {
  ALL_VILLAGER_ROLES,
  BRONZE_VILLAGER_ROLES,
  VILLAGER_ROLES,
  getAnyVillagerSheetUrl,
  getBronzeVillagerSheetUrl,
  getVillagerSheetUrl,
  isAnyVillagerRole,
  isBronzeVillagerRole,
  isVillagerRole,
} from '../../src/ui/components/civilization/spriteRegistry.ts';
import {
  Villager,
  applyVillagerRecruitment,
  evaluateBronzeRecruitment,
  evaluateRecruitment,
  findBronzeLonghouse,
  getBronzeVillagerCapacity,
  getBronzeVillagerRecruitCost,
  getEffectiveVillagersForDisplay,
  getVillagerRecruitCost,
} from '../../src/core/civilization/villager.ts';
import {
  applyCostDiscount,
  applyDurationDiscount,
  extractVillagerCoinBonuses,
  getBronzeVillagerRoleCounts,
  getVillagerBuffSummary,
  hasBronzeGuildSynergy,
} from '../../src/core/civilization/villagerBuffs.ts';
import {
  ConstructionJob,
  assignJobsFifo,
  assignVillagersToActiveJobs,
  getTotalVillagerCount,
} from '../../src/core/civilization/jobs.ts';
import { getCappedCivilizationCoinBonusRate } from '../../src/core/civilization/civilizationBonusHelper.ts';
import { aggregateCoinBonus } from '../../src/core/economy/coinBonus.ts';
import {
  createInitialCivilizationState,
  validateCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import { getBuildingDefinition } from '../../src/core/civilization/buildingCatalog.ts';
import { evaluateBuildingUnlockRequirements } from '../../src/core/civilization/buildingUpgrade.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';

const EPSILON = 1e-9;

function makeStoneVillagers(count: number): Villager[] {
  const roles = ['elder', 'crafter', 'woodworker'] as const;
  return Array.from({ length: count }, (_, i) => ({
    id: `sv_${i + 1}`,
    era: 'STONE_AGE',
    role: roles[i % roles.length],
    recruitedAt: 1000 + i,
  }));
}

function makeBronzeVillagers(
  spec: Partial<Record<(typeof BRONZE_VILLAGER_ROLES)[number], number>>,
  startTime = 5000
): Villager[] {
  const result: Villager[] = [];
  let idx = 0;
  for (const role of BRONZE_VILLAGER_ROLES) {
    const count = spec[role] ?? 0;
    for (let i = 0; i < count; i += 1) {
      idx += 1;
      result.push({
        id: `bv_${role}_${idx}`,
        era: 'BRONZE_AGE',
        role,
        recruitedAt: startTime + idx,
      });
    }
  }
  return result;
}

function makeLonghouse(bronzeTierLevel = 1, id = 'lh_1'): BuildingInstance {
  return {
    id,
    definitionId: 'line_dwelling',
    position: { x: 0, y: 0 },
    level: bronzeTierLevel >= 6 ? bronzeTierLevel : bronzeTierLevel + 5,
    placedAt: 1000,
  };
}

test('5C-2c-2 Core Invariants: ERA_ADVANCE_ENABLED enabled (P8.18 beta), Stone VILLAGER_ROLES & Cave curve unchanged, Bronze roles separated', () => {
  assert.strictEqual(ERA_ADVANCE_ENABLED, true);
  assert.deepStrictEqual(VILLAGER_ROLES, ['elder', 'crafter', 'woodworker']);
  assert.deepStrictEqual(BRONZE_VILLAGER_ROLES, ['smith', 'merchant', 'mason']);
  assert.deepStrictEqual(ALL_VILLAGER_ROLES, [
    'elder',
    'crafter',
    'woodworker',
    'smith',
    'merchant',
    'mason',
    'metallurgist',
    'broker',
    'architect',
    'philosopher',
    'orator',
    'legion_engineer',
    'knight',
    'scribe',
    'master_carpenter',
    'banker',
    'humanist',
    'inventor',
    'engineer',
    'foreman',
    'industrialist',
  ]);

  assert.strictEqual(isVillagerRole('smith'), false);
  assert.strictEqual(isBronzeVillagerRole('smith'), true);
  assert.strictEqual(isBronzeVillagerRole('elder'), false);
  assert.strictEqual(isAnyVillagerRole('mason'), true);
  assert.strictEqual(getVillagerSheetUrl('smith'), null);
  assert.strictEqual(getBronzeVillagerSheetUrl('smith'), '/assets/sprites/villagers/smith.png');
  assert.strictEqual(getAnyVillagerSheetUrl('merchant'), '/assets/sprites/villagers/merchant.png');
  assert.strictEqual(getAnyVillagerSheetUrl('mason'), '/assets/sprites/villagers/mason.png');

  // Stone Age Cave cost curve untouched (including Founder exponent +1, 0 Cave slots consumed)
  assert.strictEqual(VILLAGER_BASE_RECRUIT_COST, 25);
  assert.strictEqual(VILLAGER_RECRUIT_COST_RATIO, 1.35);
  const cave = { id: 'cave_1', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 1, placedAt: 10 };
  const stoneEvalWithFounder = evaluateRecruitment({
    caveBuilding: cave,
    villagers: [],
    founderRole: 'elder',
    playerCoins: 100,
    role: 'crafter',
  });
  assert.strictEqual(stoneEvalWithFounder.canRecruit, true);
  assert.strictEqual(stoneEvalWithFounder.cost, getVillagerRecruitCost(1));
  assert.strictEqual(stoneEvalWithFounder.cost, 34);
  assert.strictEqual(stoneEvalWithFounder.currentCount, 0);
  assert.strictEqual(stoneEvalWithFounder.capacity, 2);
});

test('5C-2c-2 Bronze Recruitment: Longhouse capacity (2*Lv), cost curve [60..416] (total 1,897), independent of Stone/Founder, failure priority', () => {
  assert.strictEqual(BRONZE_LONGHOUSE_SLOTS_PER_LEVEL, 2);
  assert.strictEqual(BRONZE_VILLAGER_BASE_RECRUIT_COST, 60);
  assert.strictEqual(BRONZE_VILLAGER_RECRUIT_COST_RATIO, 1.24);

  const expectedCosts = [60, 74, 92, 114, 142, 176, 218, 270, 335, 416];
  let totalCost = 0;
  for (let n = 0; n < expectedCosts.length; n += 1) {
    const cost = getBronzeVillagerRecruitCost(n);
    assert.strictEqual(cost, expectedCosts[n], `Mismatch at slot ${n}`);
    totalCost += cost;
  }
  assert.strictEqual(totalCost, 1897);

  for (let lv = 1; lv <= 5; lv += 1) {
    assert.strictEqual(getBronzeVillagerCapacity(makeLonghouse(lv)), lv * 2);
  }
  assert.strictEqual(getBronzeVillagerCapacity(undefined), 0);

  // Under-construction Longhouse is excluded by findBronzeLonghouse
  const lh = makeLonghouse(1, 'lh_wip');
  const placeJob: ConstructionJob = {
    id: 'job_lh',
    kind: 'place',
    status: 'ACTIVE',
    definitionId: 'line_dwelling',
    buildingId: 'lh_wip',
    crewRequired: 0,
    totalSeconds: 3600,
    remainingSeconds: 100,
    paidCoins: 12,
    createdAt: 10,
  };
  assert.strictEqual(findBronzeLonghouse([lh], [placeJob]), undefined);
  assert.strictEqual(findBronzeLonghouse([lh], [])?.id, lh.id);

  // Strict failure precedence: invalid role -> no Longhouse -> capacity reached -> insufficient coins
  assert.strictEqual(
    evaluateBronzeRecruitment({
      longhouseBuilding: undefined,
      bronzeVillagers: [],
      playerCoins: 0,
      role: 'elder',
    }).reason,
    'CIV_INVALID_VILLAGER_ROLE'
  );
  assert.strictEqual(
    evaluateBronzeRecruitment({
      longhouseBuilding: undefined,
      bronzeVillagers: [],
      playerCoins: 9999,
      role: 'smith',
    }).reason,
    'CIV_NO_BRONZE_LONGHOUSE'
  );
  const fullLv1 = evaluateBronzeRecruitment({
    longhouseBuilding: makeLonghouse(1),
    bronzeVillagers: makeBronzeVillagers({ smith: 1, merchant: 1 }),
    playerCoins: 9999,
    role: 'mason',
  });
  assert.strictEqual(fullLv1.canRecruit, false);
  assert.strictEqual(fullLv1.reason, 'CIV_BRONZE_VILLAGER_CAPACITY_REACHED');
  assert.strictEqual(fullLv1.capacity, 2);
  assert.strictEqual(fullLv1.currentCount, 2);

  const poorRes = evaluateBronzeRecruitment({
    longhouseBuilding: makeLonghouse(2),
    bronzeVillagers: makeBronzeVillagers({ smith: 1 }),
    playerCoins: 50,
    role: 'merchant',
  });
  assert.strictEqual(poorRes.canRecruit, false);
  assert.strictEqual(poorRes.reason, 'CIV_VILLAGER_INSUFFICIENT_COINS');
  assert.strictEqual(poorRes.cost, 74);
  assert.strictEqual(poorRes.shortfallCoins, 24);

  const okRes = evaluateBronzeRecruitment({
    longhouseBuilding: makeLonghouse(2),
    bronzeVillagers: makeBronzeVillagers({ smith: 1 }),
    playerCoins: 74,
    role: 'mason',
    era: 'BRONZE_AGE',
  });
  assert.strictEqual(okRes.canRecruit, true);
  assert.strictEqual(okRes.cost, 74);

  // Era lock check when caller provides STONE_AGE
  const stoneLocked = evaluateBronzeRecruitment({
    longhouseBuilding: makeLonghouse(5),
    bronzeVillagers: [],
    playerCoins: 9999,
    role: 'smith',
    era: 'STONE_AGE',
  });
  assert.strictEqual(stoneLocked.canRecruit, false);
  assert.strictEqual(stoneLocked.reason, 'CIV_BRONZE_VILLAGER_ERA_LOCKED');

  // Per-role cap = 4 check on Lv.5 Longhouse (4/10 capacity free, 4/4 smiths)
  assert.strictEqual(BRONZE_VILLAGER_MAX_PER_ROLE, 4);
  const roleCapped = evaluateBronzeRecruitment({
    longhouseBuilding: makeLonghouse(5),
    bronzeVillagers: makeBronzeVillagers({ smith: 4 }),
    playerCoins: 9999,
    role: 'smith',
    era: 'BRONZE_AGE',
  });
  assert.strictEqual(roleCapped.canRecruit, false);
  assert.strictEqual(roleCapped.reason, 'CIV_BRONZE_VILLAGER_ROLE_CAP_REACHED');
  assert.strictEqual(roleCapped.roleCount, 4);
  assert.strictEqual(roleCapped.roleCap, 4);

  const differentRoleAllowed = evaluateBronzeRecruitment({
    longhouseBuilding: makeLonghouse(5),
    bronzeVillagers: makeBronzeVillagers({ smith: 4 }),
    playerCoins: 9999,
    role: 'merchant',
    era: 'BRONZE_AGE',
  });
  assert.strictEqual(differentRoleAllowed.canRecruit, true);

  // Immutable applier
  const baseList: readonly Villager[] = makeBronzeVillagers({ smith: 1 });
  const nextList = applyVillagerRecruitment(baseList, {
    id: 'bv_new',
    era: 'BRONZE_AGE',
    role: 'merchant',
    recruitedAt: 9999,
  });
  assert.strictEqual(baseList.length, 1);
  assert.strictEqual(nextList.length, 2);
});

test('5C-2c-2 Bronze Villager Buffs: Smith (-5%..20% place), Merchant (+5%..20% CoinBonus), Mason (-5%..20% duration floor 60s), Guild (+10%), caps & unlock gates', () => {
  assert.strictEqual(BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_RATE, 0.05);
  assert.strictEqual(BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_CAP, 0.2);
  assert.strictEqual(BRONZE_VILLAGER_MERCHANT_COIN_BONUS_RATE, 0.05);
  assert.strictEqual(BRONZE_VILLAGER_MERCHANT_COIN_BONUS_CAP, 0.2);
  assert.strictEqual(BRONZE_VILLAGER_MASON_TIME_DISCOUNT_RATE, 0.05);
  assert.strictEqual(BRONZE_VILLAGER_MASON_TIME_DISCOUNT_CAP, 0.2);
  assert.strictEqual(BRONZE_VILLAGER_MASON_MIN_DURATION_SECONDS, 60);
  assert.strictEqual(BRONZE_VILLAGER_GUILD_COIN_BONUS, 0.1);

  assert.deepStrictEqual(getBronzeVillagerRoleCounts(undefined), { smith: 0, merchant: 0, mason: 0, total: 0 });
  assert.strictEqual(hasBronzeGuildSynergy(makeBronzeVillagers({ smith: 2, merchant: 2 })), false);
  assert.strictEqual(hasBronzeGuildSynergy(makeBronzeVillagers({ smith: 1, merchant: 1, mason: 1 })), true);

  // Smith discount scaling 0..5 (caps at 4 => -20%)
  for (let s = 0; s <= 5; s += 1) {
    const summary = getVillagerBuffSummary(makeBronzeVillagers({ smith: s }), null);
    const expected = Math.min(0.2, s * 0.05);
    assert.ok(Math.abs(summary.placeDiscountRate - expected) < EPSILON);
    assert.strictEqual(summary.placeAtCap, s >= 4);
  }
  assert.strictEqual(applyCostDiscount(120, 0.2), 96);
  assert.strictEqual(applyCostDiscount(1, 0.2), 1);

  // Merchant + Bronze Guild CoinBonus extraction
  const guildSummary = getVillagerBuffSummary(
    [
      ...makeStoneVillagers(3), // 1 each + complete tribe -> 5% + 10% = 15%
      ...makeBronzeVillagers({ smith: 1, merchant: 5, mason: 1 }), // merchant capped at 20% + guild 10% = 30%
    ],
    null
  );
  assert.strictEqual(guildSummary.merchantAtCap, true);
  assert.ok(Math.abs(guildSummary.merchantCoinBonus - 0.2) < EPSILON);
  assert.ok(Math.abs(guildSummary.bronzeGuildCoinBonus - 0.1) < EPSILON);
  assert.ok(Math.abs(guildSummary.totalCoinBonus - 0.45) < EPSILON);

  const bonuses = extractVillagerCoinBonuses(makeBronzeVillagers({ smith: 1, merchant: 2, mason: 1 }), null);
  assert.deepStrictEqual(
    bonuses.map((b) => ({ id: b.id, rate: b.rate })),
    [
      { id: 'villager:merchant', rate: 0.1 },
      { id: 'villager:bronzeGuild', rate: 0.1 },
    ]
  );
  assert.ok(Math.abs(aggregateCoinBonus(bonuses) - 0.2) < EPSILON);

  // Mason duration discount: -5% per mason up to -20%, floor 60s, preserves 0s
  assert.strictEqual(applyDurationDiscount(0, 0.2), 0);
  assert.strictEqual(applyDurationDiscount(3600, 0.2), 2880);
  assert.strictEqual(applyDurationDiscount(300, 0.2), 240);
  assert.strictEqual(applyDurationDiscount(70, 0.2), 60); // 56s clamped to floor 60s
  assert.strictEqual(applyDurationDiscount(45, 0.2), 45); // already < 60s stays >= 45s floor

  // Unlock requirements recognize Bronze specialists (`smith`/`merchant`/`mason`) and unified Bronze lines
  const workshopDef = getBuildingDefinition('line_workshop')!;
  const councilDef = getBuildingDefinition('line_council')!;
  const longhouse = makeLonghouse(1, 'lh_done');
  const tenStone = makeStoneVillagers(10);

  assert.strictEqual(
    evaluateBuildingUnlockRequirements({
      definition: workshopDef,
      playerLevel: 20,
      lifetimeFocusMinutes: 3000,
      currentEra: 'BRONZE_AGE',
      placedBuildings: [longhouse],
      villagers: tenStone,
      founderRole: 'elder',
    }).unlocked,
    true
  );

  const syntheticRoleGated = {
    ...councilDef,
    unlockRequirements: {
      ...councilDef.unlockRequirements,
      requiredRoles: ['smith', 'merchant', 'mason'] as const,
      prerequisiteBuildingIds: ['line_dwelling', 'line_survey'] as const,
    },
  };
  assert.strictEqual(
    evaluateBuildingUnlockRequirements({
      definition: syntheticRoleGated,
      playerLevel: 20,
      lifetimeFocusMinutes: 3000,
      currentEra: 'BRONZE_AGE',
      placedBuildings: [longhouse, makeBuildingDefInstance('line_survey')],
      villagers: tenStone,
      founderRole: 'elder',
    }).reason,
    'CIV_REQUIRES_VILLAGER_ROLES'
  );
  assert.strictEqual(
    evaluateBuildingUnlockRequirements({
      definition: syntheticRoleGated,
      playerLevel: 20,
      lifetimeFocusMinutes: 3000,
      currentEra: 'BRONZE_AGE',
      placedBuildings: [longhouse, makeBuildingDefInstance('line_survey')],
      villagers: [...tenStone, ...makeBronzeVillagers({ merchant: 1 })],
      founderRole: 'elder',
    }).unlocked,
    false
  );
  assert.strictEqual(
    evaluateBuildingUnlockRequirements({
      definition: syntheticRoleGated,
      playerLevel: 20,
      lifetimeFocusMinutes: 3000,
      currentEra: 'BRONZE_AGE',
      placedBuildings: [longhouse, makeBuildingDefInstance('line_survey')],
      villagers: [...tenStone, ...makeBronzeVillagers({ smith: 1, merchant: 1, mason: 1 })],
      founderRole: 'elder',
    }).unlocked,
    true
  );
});

function makeBuildingDefInstance(definitionId: string): BuildingInstance {
  return {
    id: `b_${definitionId}`,
    definitionId,
    position: { x: 4, y: 0 },
    level: 1,
    placedAt: 1000,
  };
}

test('5C-2c-2 Crew Pool, CoinBonus Era Caps (+150% Stone / +250% Bronze), and State Validation + Legacy Reject', () => {
  const stone10 = makeStoneVillagers(10);
  const bronze10 = makeBronzeVillagers({ smith: 3, merchant: 4, mason: 3 });
  const combined20 = [...stone10, ...bronze10];

  // Max population = 10 Stone + 1 Founder + 10 Bronze = 21
  assert.strictEqual(getTotalVillagerCount(combined20, 'crafter'), 21);
  assert.strictEqual(getEffectiveVillagersForDisplay(combined20, 'crafter').length, 21);

  // Assign villagers to 4 concurrent jobs requiring up to 11 crew with zero duplication
  const jobs: ConstructionJob[] = [
    { id: 'j1', kind: 'place', status: 'PENDING', crewRequired: 4, totalSeconds: 3600, remainingSeconds: 3600, paidCoins: 100, createdAt: 1 },
    { id: 'j2', kind: 'place', status: 'PENDING', crewRequired: 3, totalSeconds: 3600, remainingSeconds: 3600, paidCoins: 100, createdAt: 2 },
    { id: 'j3', kind: 'place', status: 'PENDING', crewRequired: 2, totalSeconds: 3600, remainingSeconds: 3600, paidCoins: 100, createdAt: 3 },
    { id: 'j4', kind: 'expand', status: 'PENDING', origin: { x: 8, y: 0 }, crewRequired: 2, totalSeconds: 3600, remainingSeconds: 3600, paidCoins: 100, createdAt: 4 },
  ];
  const scheduled = assignJobsFifo(jobs, getTotalVillagerCount(combined20, 'crafter'));
  assert.strictEqual(scheduled.activeCount, 4);
  assert.strictEqual(scheduled.busyCrew, 11);
  assert.strictEqual(scheduled.freeCrew, 10);

  const alloc = assignVillagersToActiveJobs(scheduled.jobs, combined20, 'crafter');
  assert.strictEqual(alloc.assignedVillagerIds.size, 11);
  assert.strictEqual(alloc.idleVillagers.length, 10);
  // First 11 pool entries = Founder + 10 Stone; Bronze remain in pool / assignable when Stone busy
  const allocPlusMore = assignVillagersToActiveJobs(
    [
      { id: 'big1', kind: 'place', status: 'ACTIVE', crewRequired: 12, totalSeconds: 3600, remainingSeconds: 3600, paidCoins: 100, createdAt: 1 },
    ],
    combined20,
    'crafter'
  );
  assert.strictEqual(allocPlusMore.assignedVillagerIds.size, 12);
  assert.ok(allocPlusMore.assignments[0].villagers.some((v) => v.role === 'smith' || v.role === 'merchant' || v.role === 'mason'));

  // CoinBonus cap: +150% in STONE_AGE vs +250% in BRONZE_AGE (even with max Crafter+Merchant+Buildings)
  const grid = new GridMap();
  const maxBuildings: BuildingInstance[] = [0, 2, 4, 6].map((x, i) => ({
    id: `pv_${i}`,
    definitionId: 'line_provisions',
    position: { x, y: 0 },
    level: 10,
    placedAt: 10 + i,
  }));
  const fullCrafters: Villager[] = Array.from({ length: 8 }, (_, i) => ({
    id: `c_${i}`,
    era: 'STONE_AGE' as const,
    role: 'crafter' as const,
    recruitedAt: 100 + i,
  }));
  const allVillagersForCapTest: Villager[] = [
    ...fullCrafters,
    { id: 'e_1', era: 'STONE_AGE', role: 'elder', recruitedAt: 200 },
    { id: 'w_1', era: 'STONE_AGE', role: 'woodworker', recruitedAt: 201 },
    ...bronze10,
  ];
  const stoneCapRate = getCappedCivilizationCoinBonusRate({
    era: 'STONE_AGE',
    buildings: maxBuildings,
    villagers: allVillagersForCapTest,
  });
  const bronzeCapRate = getCappedCivilizationCoinBonusRate({
    era: 'BRONZE_AGE',
    buildings: maxBuildings,
    villagers: allVillagersForCapTest,
  });
  assert.ok(Math.abs(stoneCapRate - 1.5) < EPSILON);
  assert.ok(Math.abs(bronzeCapRate - 2.5) < EPSILON);

  // CivilizationState v5 rejects legacy bronzeVillagers/ironVillagers fields
  const baseInit = createInitialCivilizationState();
  assert.strictEqual(validateCivilizationState(baseInit).isValid, true);
  assert.strictEqual(
    validateCivilizationState({
      ...baseInit,
      bronzeVillagers: [],
    }).isValid,
    false
  );

  // P6.12 BASE_VILLAGER_CAPACITY = 1: 1 Bronze villager without Bronze-tier Dwelling (Lv.6+) allowed; 2 rejected
  grid.placeBuilding('c_1', { x: 0, y: 0 }, { width: 3, height: 3 });
  assert.strictEqual(
    validateCivilizationState({
      ...baseInit,
      era: 'BRONZE_AGE',
      grid: grid.toSnapshot(),
      buildings: [{ id: 'c_1', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 1, placedAt: 1 }],
      villagers: [{ id: 'bv1', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 5 }],
    }).isValid,
    true
  );
  assert.strictEqual(
    validateCivilizationState({
      ...baseInit,
      era: 'BRONZE_AGE',
      grid: grid.toSnapshot(),
      buildings: [{ id: 'c_1', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 1, placedAt: 1 }],
      villagers: [
        { id: 'bv1', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 5 },
        { id: 'bv2', era: 'BRONZE_AGE', role: 'merchant', recruitedAt: 6 },
      ],
    }).isValid,
    false
  );

  // Valid Dwelling Lv.6 with 2 Bronze villagers accepted; 3 Bronze villagers rejected
  const gridLh = new GridMap();
  gridLh.placeBuilding('lh_1', { x: 0, y: 0 }, { width: 3, height: 3 });
  const validLhState = {
    ...baseInit,
    era: 'BRONZE_AGE' as const,
    grid: gridLh.toSnapshot(),
    buildings: [makeLonghouse(1, 'lh_1')],
    villagers: makeBronzeVillagers({ smith: 1, merchant: 1 }),
  };
  assert.strictEqual(validateCivilizationState(validLhState).isValid, true);

  assert.strictEqual(
    validateCivilizationState({
      ...validLhState,
      villagers: makeBronzeVillagers({ smith: 1, merchant: 1, mason: 1 }),
    }).isValid,
    false
  );

  // Rejects mismatched villager era vs role (e.g. elder marked as BRONZE_AGE)
  assert.strictEqual(
    validateCivilizationState({
      ...validLhState,
      villagers: [{ id: 'bv_bad', era: 'BRONZE_AGE', role: 'elder', recruitedAt: 10 }],
    }).isValid,
    false
  );

  // Rejects duplicate id within unified villagers[]
  assert.strictEqual(
    validateCivilizationState({
      ...baseInit,
      era: 'BRONZE_AGE',
      grid: gridLh.toSnapshot(),
      buildings: [
        { id: 'lh_1', definitionId: 'line_dwelling', position: { x: 0, y: 0 }, level: 6, placedAt: 1 },
      ],
      villagers: [
        { id: 'dup_1', era: 'STONE_AGE', role: 'elder', recruitedAt: 10 },
        { id: 'dup_1', era: 'BRONZE_AGE', role: 'smith', recruitedAt: 20 },
      ],
    }).isValid,
    false
  );

  // Rejects >4 Bronze villagers of the same role even when Lv.5 Longhouse (capacity 10) exists
  assert.strictEqual(
    validateCivilizationState({
      ...baseInit,
      era: 'BRONZE_AGE',
      grid: gridLh.toSnapshot(),
      buildings: [makeLonghouse(5, 'lh_1')],
      villagers: makeBronzeVillagers({ smith: 5 }),
    }).isValid,
    false
  );
});
