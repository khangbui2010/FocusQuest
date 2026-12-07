/**
 * [DEPRECATED SINCE ERA-3] Milestone 5C-2b — Legacy Pre-Unified Bronze/Iron Simulator
 *
 * Superseded by the unified multi-era simulators:
 *   - `npx tsx scripts/simulateEra2.ts` (Era 1-3 unified buildings & curves)
 *   - `npx tsx scripts/simulateEra4.ts` (Era 1-3 + villager lifecycle)
 *   - `npx tsx scripts/simulateEra5.ts` (Era 1-6 + Era 1-11 scaling, active in ERA-5c-1)
 *
 * Kept only for historical typecheck/reference; exits cleanly on CLI invocation
 * because legacy IDs (`bronze_longhouse`, etc.) were migrated in ERA-3.
 */

import {
  BRONZE_AGE_BUILDING_DEFINITIONS,
  IRON_AGE_BUILDING_DEFINITIONS,
  STONE_AGE_BUILDING_DEFINITIONS,
  calculateUpgradeCost,
  getBuildingDefinition,
} from '../src/core/civilization/buildingCatalog.ts';
import {
  BuildingDefinition,
  BuildingInstance,
  CivilizationEra,
} from '../src/core/civilization/buildingTypes.ts';
import {
  calculateTotalBuildingCoinsSpent,
  getBuildingCoinBonusRateAtLevel,
  getBuildingPlacementLimit,
  getBuildingUpgradeRequiredPlayerLevel,
} from '../src/core/civilization/buildingUpgrade.ts';
import { extractCivilizationCoinBonuses } from '../src/core/civilization/civilizationBonusHelper.ts';
import {
  BRONZE_AGE_COIN_BONUS_CAP,
  BRONZE_LONGHOUSE_SLOTS_PER_LEVEL,
  BRONZE_VILLAGER_GUILD_COIN_BONUS,
  BRONZE_VILLAGER_MASON_TIME_DISCOUNT_CAP,
  BRONZE_VILLAGER_MASON_TIME_DISCOUNT_RATE,
  BRONZE_VILLAGER_MAX_PER_ROLE,
  BRONZE_VILLAGER_MERCHANT_COIN_BONUS_CAP,
  BRONZE_VILLAGER_MERCHANT_COIN_BONUS_RATE,
  BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_CAP,
  BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_RATE,
  CHUNK_HEIGHT,
  CHUNK_WIDTH,
  INITIAL_CHUNK_COUNT,
  INITIAL_TOTAL_CELLS,
  IRON_AGE_COIN_BONUS_CAP,
  IRON_HALL_SLOTS_PER_LEVEL,
  IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_CAP,
  IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_RATE,
  IRON_VILLAGER_ARCHITECT_MIN_DURATION_SECONDS,
  IRON_VILLAGER_BROKER_COIN_BONUS_CAP,
  IRON_VILLAGER_BROKER_COIN_BONUS_RATE,
  IRON_VILLAGER_GUILD_COIN_BONUS,
  IRON_VILLAGER_MAX_PER_ROLE,
  IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_CAP,
  IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_RATE,
  STONE_AGE_COIN_BONUS_CAP,
  VILLAGER_CAPACITY_PER_CAVE_LEVEL,
  VILLAGER_COMPLETE_TRIBE_COIN_BONUS,
  VILLAGER_CRAFTER_COIN_BONUS_CAP,
  VILLAGER_CRAFTER_COIN_BONUS_RATE,
  VILLAGER_ELDER_UPGRADE_DISCOUNT_CAP,
  VILLAGER_ELDER_UPGRADE_DISCOUNT_RATE,
  VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_CAP,
  VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_RATE,
} from '../src/core/civilization/constants.ts';
import { CURRENT_CIVILIZATION_SCHEMA_VERSION } from '../src/core/civilization/civilizationState.ts';
import {
  BRONZE_TO_IRON_ADVANCE_REQUIREMENTS,
  STONE_TO_BRONZE_ADVANCE_REQUIREMENTS,
  evaluateEraAdvance,
  getEffectiveMaxLevel,
  getEraCoinBonusCap,
} from '../src/core/civilization/eraRules.ts';
import { GridMap } from '../src/core/civilization/gridMap.ts';
import {
  AdvanceableCivilizationState,
  ConstructionJob,
  EXPAND_JOB_SPEC,
  JobSpec,
  advanceJobs,
  assignJobsFifo,
  getClearingOrigins,
  getEffectiveTargetLevel,
  getPlaceJobSpec,
  getTotalVillagerCount,
  getUpgradeJobSpec,
  isBuildingUnderConstruction,
} from '../src/core/civilization/jobs.ts';
import {
  getExpansionCost,
  getExpansionRequiredLevel,
} from '../src/core/civilization/landExpansion.ts';
import { GridCoordinate } from '../src/core/civilization/types.ts';
import {
  Villager,
  evaluateBronzeRecruitment,
  evaluateIronRecruitment,
  evaluateRecruitment,
  findBronzeLonghouse,
  findIronHall,
  findVillageCave,
  getBronzeVillagerCapacity,
  getBronzeVillagerRecruitCost,
  getIronVillagerCapacity,
  getIronVillagerRecruitCost,
  getVillagersForEra,
} from '../src/core/civilization/villager.ts';
import {
  applyCostDiscount,
  applyDurationDiscount,
  getVillagerBuffSummary,
} from '../src/core/civilization/villagerBuffs.ts';
import { aggregateCoinBonus } from '../src/core/economy/coinBonus.ts';
import { calculatePlayerLevel } from '../src/core/economy/levelSystem.ts';
import {
  applyCompletedSession,
  claimQuest,
  createInitialQuestState,
  getActiveQuestDefinitions,
} from '../src/core/quests/questEngine.ts';
import { DEFAULT_REWARD_CONFIG, RewardEngine } from '../src/core/reward/rewardEngine.ts';
import { CoinBonus } from '../src/types/economy.ts';
import {
  BRONZE_VILLAGER_ROLES,
  BronzeVillagerRole,
  IRON_VILLAGER_ROLES,
  IronVillagerRole,
  VILLAGER_ROLES,
  VillagerRole,
} from '../src/ui/components/civilization/spriteRegistry.ts';
import { getLocalizedBuildingName } from '../src/ui/utils/buildingI18n.ts';

if (!process.argv.includes('--legacy-force')) {
  console.warn(
    '[DEPRECATED] scripts/simulateBronzeAge.ts targets pre-ERA-3 legacy building IDs (bronze_longhouse, etc.).\n' +
      'Use `npx tsx scripts/simulateEra2.ts`, `npx tsx scripts/simulateEra4.ts`, or `npx tsx scripts/simulateEra5.ts` instead.'
  );
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Bronze Age Catalog & Rules (Imported directly from src/core/)
// ---------------------------------------------------------------------------

export interface ProposedBronzeBuildingSpec {
  readonly def: BuildingDefinition;
  readonly nameVi: string;
  readonly buildLimit: number;
  readonly placeJob: JobSpec;
  readonly housingSlotsPerLevel?: number;
  readonly floorMinCount: number;
  readonly floorMinLevel: number;
}

// Derived directly from real src/core/ catalog & constants (zero duplication)
export const REAL_BRONZE_GLOBAL_COIN_BONUS_CAP = BRONZE_AGE_COIN_BONUS_CAP;
export const REAL_BRONZE_BUILDING_COIN_BONUS_CAP = BRONZE_AGE_BUILDING_DEFINITIONS.reduce(
  (sum, def) =>
    sum +
    (getBuildingPlacementLimit(def) ?? 1) *
      getBuildingCoinBonusRateAtLevel(def, getEffectiveMaxLevel(def, 'BRONZE_AGE')),
  0
);


// Simulator-only milestone target definitions for reporting "Bronze Floor" days
// (no BRONZE_TO_IRON_ADVANCE_REQUIREMENTS exists in src/core/ yet).
const BRONZE_FLOOR_TARGET_BY_ID: Readonly<
  Record<string, { readonly floorMinCount: number; readonly floorMinLevel: number }>
> = {
  bronze_apiary: { floorMinCount: 1, floorMinLevel: 1 },
  bronze_watchtower: { floorMinCount: 1, floorMinLevel: 1 },
  bronze_longhouse: {
    floorMinCount: 1,
    floorMinLevel: getEffectiveMaxLevel(getBuildingDefinition('bronze_longhouse'), 'BRONZE_AGE'),
  },
  bronze_scribe_hall: { floorMinCount: 1, floorMinLevel: 1 },
  bronze_town_hall: { floorMinCount: 1, floorMinLevel: 1 },
  bronze_market_stall: { floorMinCount: 2, floorMinLevel: 8 },
  bronze_irrigated_field: { floorMinCount: 2, floorMinLevel: 8 },
  bronze_grain_silo: { floorMinCount: 2, floorMinLevel: 8 },
  bronze_craft_workshop: { floorMinCount: 2, floorMinLevel: 8 },
  bronze_forge: { floorMinCount: 2, floorMinLevel: 8 },
};

export const PROPOSED_BRONZE_SPECS: readonly ProposedBronzeBuildingSpec[] =
  BRONZE_AGE_BUILDING_DEFINITIONS.map((def) => {
    const floorTarget = BRONZE_FLOOR_TARGET_BY_ID[def.id] ?? {
      floorMinCount: 1,
      floorMinLevel: 1,
    };
    return {
      def,
      nameVi: getLocalizedBuildingName('vi', def),
      buildLimit: getBuildingPlacementLimit(def) ?? 1,
      placeJob: getPlaceJobSpec(def.id),
      ...(def.id === 'bronze_longhouse'
        ? { housingSlotsPerLevel: BRONZE_LONGHOUSE_SLOTS_PER_LEVEL }
        : {}),
      floorMinCount: floorTarget.floorMinCount,
      floorMinLevel: floorTarget.floorMinLevel,
    };
  });

const BRONZE_SPEC_MAP = new Map(PROPOSED_BRONZE_SPECS.map((s) => [s.def.id, s]));

const LONGHOUSE_SPEC = BRONZE_SPEC_MAP.get('bronze_longhouse')!;
const MAX_BRONZE_VILLAGERS =
  getEffectiveMaxLevel(LONGHOUSE_SPEC.def, 'BRONZE_AGE') * BRONZE_LONGHOUSE_SLOTS_PER_LEVEL;

export const REAL_IRON_GLOBAL_COIN_BONUS_CAP = IRON_AGE_COIN_BONUS_CAP;
export const REAL_IRON_BUILDING_COIN_BONUS_CAP = IRON_AGE_BUILDING_DEFINITIONS.reduce(
  (sum, def) =>
    sum +
    (getBuildingPlacementLimit(def) ?? 1) *
      getBuildingCoinBonusRateAtLevel(def, getEffectiveMaxLevel(def, 'IRON_AGE')),
  0
);

const IRON_FLOOR_TARGET_BY_ID: Readonly<
  Record<string, { readonly floorMinCount: number; readonly floorMinLevel: number }>
> = {
  iron_aqueduct: { floorMinCount: 1, floorMinLevel: 1 },
  iron_milestone_arch: { floorMinCount: 1, floorMinLevel: 1 },
  iron_hall: {
    floorMinCount: 1,
    floorMinLevel: getEffectiveMaxLevel(getBuildingDefinition('iron_hall'), 'IRON_AGE'),
  },
  iron_chronicle_archive: { floorMinCount: 1, floorMinLevel: 1 },
  iron_senate: { floorMinCount: 1, floorMinLevel: 1 },
  iron_watermill: { floorMinCount: 2, floorMinLevel: 10 },
  iron_quarry: { floorMinCount: 2, floorMinLevel: 10 },
  iron_canal_wharf: { floorMinCount: 2, floorMinLevel: 10 },
  iron_foundry: { floorMinCount: 2, floorMinLevel: 10 },
  iron_guildhouse: { floorMinCount: 2, floorMinLevel: 10 },
};

export const PROPOSED_IRON_SPECS: readonly ProposedBronzeBuildingSpec[] =
  IRON_AGE_BUILDING_DEFINITIONS.map((def) => {
    const floorTarget = IRON_FLOOR_TARGET_BY_ID[def.id] ?? {
      floorMinCount: 1,
      floorMinLevel: 1,
    };
    return {
      def,
      nameVi: getLocalizedBuildingName('vi', def),
      buildLimit: getBuildingPlacementLimit(def) ?? 1,
      placeJob: getPlaceJobSpec(def.id),
      ...(def.id === 'iron_hall'
        ? { housingSlotsPerLevel: IRON_HALL_SLOTS_PER_LEVEL }
        : {}),
      floorMinCount: floorTarget.floorMinCount,
      floorMinLevel: floorTarget.floorMinLevel,
    };
  });

const IRON_SPEC_MAP = new Map(PROPOSED_IRON_SPECS.map((s) => [s.def.id, s]));
const IRON_HALL_SPEC = IRON_SPEC_MAP.get('iron_hall')!;
const MAX_IRON_VILLAGERS =
  getEffectiveMaxLevel(IRON_HALL_SPEC.def, 'IRON_AGE') * IRON_HALL_SLOTS_PER_LEVEL;



function findCompactPlacement(
  gridMap: GridMap,
  footprint: { readonly width: number; readonly height: number }
): GridCoordinate | null {
  const bounds = gridMap.getBoundingBox();
  let bestPos: GridCoordinate | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let y = bounds.minY; y <= bounds.maxY - footprint.height + 1; y += 1) {
    for (let x = bounds.minX; x <= bounds.maxX - footprint.width + 1; x += 1) {
      if (!gridMap.canPlaceBuilding({ x, y }, footprint).isValid) continue;
      let adjWallsOrOcc = 0;
      for (let dy = 0; dy < footprint.height; dy += 1) {
        if (!gridMap.isCellUnlocked(x - 1, y + dy) || gridMap.getOccupyingBuilding(x - 1, y + dy)) {
          adjWallsOrOcc += 1;
        }
        if (
          !gridMap.isCellUnlocked(x + footprint.width, y + dy) ||
          gridMap.getOccupyingBuilding(x + footprint.width, y + dy)
        ) {
          adjWallsOrOcc += 1;
        }
      }
      for (let dx = 0; dx < footprint.width; dx += 1) {
        if (!gridMap.isCellUnlocked(x + dx, y - 1) || gridMap.getOccupyingBuilding(x + dx, y - 1)) {
          adjWallsOrOcc += 1;
        }
        if (
          !gridMap.isCellUnlocked(x + dx, y + footprint.height) ||
          gridMap.getOccupyingBuilding(x + dx, y + footprint.height)
        ) {
          adjWallsOrOcc += 1;
        }
      }
      const score = (y - bounds.minY) * 100 + (x - bounds.minX) * 10 - adjWallsOrOcc * 15;
      if (score < bestScore) {
        bestScore = score;
        bestPos = { x, y };
      }
    }
  }
  return bestPos;
}

function findFirstValidPlacement(
  gridMap: GridMap,
  footprint: { readonly width: number; readonly height: number },
  compactPacking = false
): GridCoordinate | null {
  if (compactPacking) {
    return findCompactPlacement(gridMap, footprint);
  }
  const bounds = gridMap.getBoundingBox();
  for (let y = bounds.minY; y <= bounds.maxY - footprint.height + 1; y += 1) {
    for (let x = bounds.minX; x <= bounds.maxX - footprint.width + 1; x += 1) {
      if (gridMap.canPlaceBuilding({ x, y }, footprint).isValid) {
        return { x, y };
      }
    }
  }
  return null;
}

function selectExpansionSlot(gridMap: GridMap, compactPacking: boolean): GridCoordinate | undefined {
  const slots = gridMap.getAvailableExpansionSlots();
  if (!compactPacking || slots.length <= 1) {
    return slots[0];
  }
  return [...slots].sort(
    (a, b) =>
      Math.hypot(a.x + CHUNK_WIDTH / 2 - 4, a.y + CHUNK_HEIGHT / 2 - 4) -
        Math.hypot(b.x + CHUNK_WIDTH / 2 - 4, b.y + CHUNK_HEIGHT / 2 - 4) ||
      a.y - b.y ||
      a.x - b.x
  )[0];
}

// ---------------------------------------------------------------------------
// Extended Simulation State (Reuses src/core pure functions)
// ---------------------------------------------------------------------------


interface SimSummaryRow {
  readonly label: string;
  readonly sessions: readonly number[];
  readonly completionRate: number;
  readonly stoneToBronzeDays: number;
  readonly stoneEntryCoins: number;
  readonly stoneEntryLevel: number;
  readonly stoneEntryBonus: number;
  readonly bronzeFloorDaysAfterAdvance: number;
  readonly bronzeMaxDaysAfterAdvance: number;
  readonly bronzeMaxTotalDays: number;
  readonly bronzeMaxLevel: number;
  readonly bronzeMaxBonus: number;
  readonly bronzeToIronDays: number;
  readonly bronzeEntryCoins: number;
  readonly bronzeEntryLevel: number;
  readonly bronzeEntryBonus: number;
  readonly ironFloorDaysAfterAdvance: number;
  readonly ironMaxDaysAfterAdvance: number;
  readonly ironMaxTotalDays: number;
  readonly ironMaxLevel: number;
  readonly ironMaxBonus: number;
  readonly coinsPerFocusHourBeforeBronze: number;
  readonly coinsPerFocusHourAfterBronze: number;
  readonly coinsPerFocusHourAfterIron: number;
  readonly bronzeTotalJobSeconds: number;
  readonly ironTotalJobSeconds: number;
  readonly stoneJobSeconds: number;
  readonly landExpansionsAtMax: number;
  readonly landExpansionsAtIronMax: number;
  readonly stoneVillagersAtMax: number;
  readonly bronzeVillagersAtMax: number;
  readonly ironVillagersAtMax: number;
  readonly finalCoins: number;
}

const rewardEngine = new RewardEngine(DEFAULT_REWARD_CONFIG);

function runProfileSimulation(
  label: string,
  dailySessionMinutes: readonly number[],
  options: {
    readonly completionRate?: number;
    readonly maxDays?: number;
    readonly founderRole?: VillagerRole;
    readonly includeQuests?: boolean;
    readonly compactExpansion?: boolean;
    readonly targetEndEra?: 'BRONZE_AGE' | 'IRON_AGE';
  } = {}
): SimSummaryRow {
  const completionRate = options.completionRate ?? 1.0;
  const maxDays = options.maxDays ?? 320;
  const founderRole: VillagerRole = options.founderRole ?? 'crafter';
  const includeQuests = options.includeQuests ?? true;
  const compactExpansion = options.compactExpansion ?? false;
  const targetEndEra = options.targetEndEra ?? 'IRON_AGE';

  let coins = 0;
  let totalXP = 0;
  let totalFocusMinutes = 0;
  let nextId = 1;
  let stoneJobSeconds = 0;
  let bronzeJobSeconds = 0;
  let ironJobSeconds = 0;

  let era: CivilizationEra = 'STONE_AGE';
  let stoneAdvanceDay = -1;
  let stoneEntryCoins = 0;
  let stoneEntryLevel = 1;
  let stoneEntryBonus = 0;
  let bronzeFloorDaysAfterAdvance = -1;
  let bronzeMaxDaysAfterAdvance = -1;
  let bronzeMaxTotalDaysSnapshot = -1;
  let bronzeMaxLevelSnapshot = 1;
  let bronzeMaxBonusSnapshot = 0;
  let bronzeLandExpSnapshot = 0;

  let bronzeToIronDays = -1;
  let bronzeEntryCoins = 0;
  let bronzeEntryLevel = 1;
  let bronzeEntryBonus = 0;
  let ironFloorDaysAfterAdvance = -1;
  let ironMaxDaysAfterAdvance = -1;

  let civState: AdvanceableCivilizationState = {
    schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
    era: 'STONE_AGE',
    grid: new GridMap().toSnapshot(),
    buildings: [],
    villagers: [],
    jobs: [],
    founderRole,
    lastUpdated: 0,
  };

  const startUtcMs = Date.UTC(2026, 0, 5, 12, 0, 0);
  let questState = createInitialQuestState(startUtcMs);

  const getStoneVillagers = (): readonly Villager[] =>
    getVillagersForEra(civState.villagers, 'STONE_AGE') as readonly Villager[];

  const getBronzeVillagers = (): readonly Villager[] =>
    getVillagersForEra(civState.villagers, 'BRONZE_AGE') as readonly Villager[];

  const getIronVillagers = (): readonly Villager[] =>
    getVillagersForEra(civState.villagers, 'IRON_AGE') as readonly Villager[];

  const countStoneRole = (role: VillagerRole): number =>
    (civState.founderRole === role ? 1 : 0) +
    getStoneVillagers().filter((v) => v.role === role).length;

  const countBronzeRole = (role: BronzeVillagerRole): number =>
    getBronzeVillagers().filter((v) => v.role === role).length;

  const countIronRole = (role: IronVillagerRole): number =>
    getIronVillagers().filter((v) => v.role === role).length;

  const getTotalCrew = (): number =>
    getTotalVillagerCount(civState.villagers, civState.founderRole, false);

  const getAllCoinBonuses = (): readonly CoinBonus[] =>
    extractCivilizationCoinBonuses(
      civState.buildings,
      civState.villagers,
      civState.jobs ?? [],
      civState.founderRole,
      false
    );

  const getTotalCoinBonusRate = (): number => {
    const cap = era === 'STONE_AGE' ? STONE_AGE_COIN_BONUS_CAP : getEraCoinBonusCap(era);
    return aggregateCoinBonus(getAllCoinBonuses(), cap);
  };

  const isBronzeFloorReached = (): boolean => {
    const activeJobs = civState.jobs ?? [];
    const completedBuildings = civState.buildings.filter(
      (b) => !isBuildingUnderConstruction(b.id, activeJobs)
    );
    for (const spec of PROPOSED_BRONZE_SPECS) {
      const matching = completedBuildings.filter(
        (b) => b.definitionId === spec.def.id && b.level >= spec.floorMinLevel
      );
      if (matching.length < spec.floorMinCount) return false;
    }
    return (
      countBronzeRole('smith') >= 1 &&
      countBronzeRole('merchant') >= 1 &&
      countBronzeRole('mason') >= 1
    );
  };

  const isBronzeMaxReached = (): boolean => {
    const activeJobs = civState.jobs ?? [];
    const completedBuildings = civState.buildings.filter(
      (b) => !isBuildingUnderConstruction(b.id, activeJobs)
    );
    for (const spec of PROPOSED_BRONZE_SPECS) {
      const targetMax = getEffectiveMaxLevel(spec.def, 'BRONZE_AGE');
      const matching = completedBuildings.filter(
        (b) => b.definitionId === spec.def.id && b.level >= targetMax
      );
      if (matching.length < spec.buildLimit) return false;
    }
    return (
      getBronzeVillagers().length >= MAX_BRONZE_VILLAGERS && activeJobs.length === 0
    );
  };

  const isIronFloorReached = (): boolean => {
    const activeJobs = civState.jobs ?? [];
    const completedBuildings = civState.buildings.filter(
      (b) => !isBuildingUnderConstruction(b.id, activeJobs)
    );
    for (const spec of PROPOSED_IRON_SPECS) {
      const matching = completedBuildings.filter(
        (b) => b.definitionId === spec.def.id && b.level >= spec.floorMinLevel
      );
      if (matching.length < spec.floorMinCount) return false;
    }
    return (
      countIronRole('metallurgist') >= 1 &&
      countIronRole('broker') >= 1 &&
      countIronRole('architect') >= 1
    );
  };

  const isIronMaxReached = (): boolean => {
    const activeJobs = civState.jobs ?? [];
    const completedBuildings = civState.buildings.filter(
      (b) => !isBuildingUnderConstruction(b.id, activeJobs)
    );
    for (const spec of PROPOSED_IRON_SPECS) {
      const targetMax = getEffectiveMaxLevel(spec.def, 'IRON_AGE');
      const matching = completedBuildings.filter(
        (b) => b.definitionId === spec.def.id && b.level >= targetMax
      );
      if (matching.length < spec.buildLimit) return false;
    }
    return (
      getIronVillagers().length >= MAX_IRON_VILLAGERS && activeJobs.length === 0
    );
  };

  const spendStoneOptimal = (dayMs: number): void => {
    let bought = true;
    while (bought) {
      bought = false;
      const playerLevel = calculatePlayerLevel(totalXP);
      const buffSummary = getVillagerBuffSummary(civState.villagers, civState.founderRole);
      const activeJobs = civState.jobs ?? [];
      const completedExpansions = Math.max(0, civState.grid.chunks.length - INITIAL_CHUNK_COUNT);
      const totalCrew = getTotalCrew();
      const gridMap = GridMap.fromSnapshot(civState.grid);

      const foragingDef = getBuildingDefinition('stone_age_foraging_post')!;
      const granaryDef = getBuildingDefinition('stone_age_food_cache')!;
      const caveDef = getBuildingDefinition('stone_age_study_cave')!;
      const campfireDef = getBuildingDefinition('stone_age_campfire')!;
      const totemDef = getBuildingDefinition('stone_age_totem')!;
      const elderHutDef = getBuildingDefinition('stone_age_elder_hut')!;

      type Cand = { roi: number; cost: number; apply: () => void };
      const cands: Cand[] = [];

      const enqueuePlace = (def: BuildingDefinition, pos: GridCoordinate, paidCoins: number) => {
        const spec = getPlaceJobSpec(def.id);
        const bId = `b_${nextId++}`;
        gridMap.placeBuilding(bId, pos, def.footprint);
        const inst: BuildingInstance = {
          id: bId,
          definitionId: def.id,
          position: pos,
          level: 1,
          placedAt: dayMs,
        };
        let nextJobs = activeJobs;
        if (spec.durationSeconds > 0) {
          stoneJobSeconds += spec.durationSeconds;
          const j: ConstructionJob = {
            id: `j_${nextId++}`,
            kind: 'place',
            status: 'PENDING',
            definitionId: def.id,
            buildingId: bId,
            crewRequired: spec.crew,
            totalSeconds: spec.durationSeconds,
            remainingSeconds: spec.durationSeconds,
            paidCoins,
            createdAt: dayMs,
          };
          nextJobs = assignJobsFifo([...activeJobs, j], totalCrew).jobs;
        }
        civState = {
          ...civState,
          grid: gridMap.toSnapshot(),
          buildings: [...civState.buildings, inst],
          jobs: nextJobs,
          lastUpdated: dayMs,
        };
      };

      const enqueueUpgrade = (inst: BuildingInstance, nextTarget: number, paidCoins: number) => {
        const upSpec = getUpgradeJobSpec(nextTarget - 1);
        stoneJobSeconds += upSpec.durationSeconds;
        const j: ConstructionJob = {
          id: `j_${nextId++}`,
          kind: 'upgrade',
          status: 'PENDING',
          definitionId: inst.definitionId,
          buildingId: inst.id,
          targetLevel: nextTarget,
          crewRequired: upSpec.crew,
          totalSeconds: upSpec.durationSeconds,
          remainingSeconds: upSpec.durationSeconds,
          paidCoins,
          createdAt: dayMs,
        };
        civState = {
          ...civState,
          jobs: assignJobsFifo([...activeJobs, j], totalCrew).jobs,
          lastUpdated: dayMs,
        };
      };

      const caveAny = civState.buildings.find((b) => b.definitionId === caveDef.id);
      const caveReady = findVillageCave(civState.buildings, activeJobs);
      const forageList = civState.buildings.filter((b) => b.definitionId === foragingDef.id);
      const granaryList = civState.buildings.filter((b) => b.definitionId === granaryDef.id);
      const clearingCount = getClearingOrigins(activeJobs).length;

      // Cave
      const caveMaxLv = getEffectiveMaxLevel(caveDef, 'STONE_AGE');
      if (
        !caveAny &&
        totalCrew >= getPlaceJobSpec(caveDef.id).crew &&
        totalFocusMinutes >= caveDef.unlockRequirements.minTotalFocusMinutes
      ) {
        const pos = findFirstValidPlacement(gridMap, caveDef.footprint, compactExpansion);
        if (pos) {
          cands.push({
            roi: 0.25,
            cost: caveDef.baseCost,
            apply: () => enqueuePlace(caveDef, pos, caveDef.baseCost),
          });
        }
      } else if (caveReady) {
        const effLv = getEffectiveTargetLevel(caveReady, activeJobs);
        if (
          effLv < caveMaxLv &&
          totalCrew >= getUpgradeJobSpec(effLv).crew &&
          playerLevel >= getBuildingUpgradeRequiredPlayerLevel(caveDef, effLv)
        ) {
          const upCost = applyCostDiscount(
            calculateUpgradeCost(caveDef, effLv),
            buffSummary.upgradeDiscountRate
          );
          const needCap =
            getStoneVillagers().length >= effLv * VILLAGER_CAPACITY_PER_CAVE_LEVEL;
          cands.push({
            roi: (needCap ? 0.05 : 0.00002) / upCost,
            cost: upCost,
            apply: () => enqueueUpgrade(caveReady, effLv + 1, upCost),
          });
        }
      }

      // Stone villagers: strategy targets 2 elders, 2 crafters, 1 woodworker for fast Bronze advance
      if (
        caveReady &&
        getStoneVillagers().length < caveReady.level * VILLAGER_CAPACITY_PER_CAVE_LEVEL
      ) {
        const targets: Array<[VillagerRole, number]> = [
          ['elder', 2],
          ['crafter', 2],
          ['woodworker', 1],
        ];
        for (const [role, cap] of targets) {
          if (countStoneRole(role) >= cap) continue;
          const ev = evaluateRecruitment({
            caveBuilding: caveReady,
            villagers: getStoneVillagers(),
            founderRole: civState.founderRole,
            playerCoins: Number.MAX_SAFE_INTEGER,
            role,
          });
          if (!ev.canRecruit) continue;
          const unlockTwo = totalCrew === 1 ? 0.2 : 0;
          const tribe =
            countStoneRole(role) === 0 &&
            VILLAGER_ROLES.filter((r) => r !== role && countStoneRole(r) >= 1).length === 2
              ? VILLAGER_COMPLETE_TRIBE_COIN_BONUS
              : 0;
          const val =
            role === 'elder'
              ? VILLAGER_ELDER_UPGRADE_DISCOUNT_RATE * 1.5
              : role === 'crafter'
              ? VILLAGER_CRAFTER_COIN_BONUS_RATE
              : 0.015;
          cands.push({
            roi: (unlockTwo + val + tribe) / ev.cost,
            cost: ev.cost,
            apply: () => {
              const nv: Villager = { id: `v_${nextId++}`, era: 'STONE_AGE', role, recruitedAt: dayMs };
              const nextV = [...(civState.villagers ?? []), nv];
              const nextCrew = getTotalVillagerCount(nextV, civState.founderRole, false);
              civState = {
                ...civState,
                villagers: nextV,
                jobs: assignJobsFifo(activeJobs, nextCrew).jobs,
                lastUpdated: dayMs,
              };
            },
          });
        }
      }

      // Stone Land expansions required for Bronze Age advance (STONE_TO_BRONZE_ADVANCE_REQUIREMENTS.minLandExpansions)
      if (
        completedExpansions + clearingCount <
          STONE_TO_BRONZE_ADVANCE_REQUIREMENTS.minLandExpansions &&
        totalCrew >= EXPAND_JOB_SPEC.crew
      ) {
        const expIdx = completedExpansions + clearingCount + 1;
        if (playerLevel >= getExpansionRequiredLevel(expIdx)) {
          const queued = new Set(getClearingOrigins(activeJobs).map((o) => `${o.x},${o.y}`));
          const availSlots = gridMap
            .getAvailableExpansionSlots()
            .filter((s) => !queued.has(`${s.x},${s.y}`));
          const slot = compactExpansion
            ? availSlots.sort(
                (a, b) =>
                  Math.hypot(a.x + CHUNK_WIDTH / 2 - 4, a.y + CHUNK_HEIGHT / 2 - 4) -
                  Math.hypot(b.x + CHUNK_WIDTH / 2 - 4, b.y + CHUNK_HEIGHT / 2 - 4)
              )[0]
            : availSlots[0];
          if (slot) {
            const expCost = applyCostDiscount(
              getExpansionCost(expIdx),
              buffSummary.expansionDiscountRate
            );
            cands.push({
              roi: 0.0001 / expCost,
              cost: expCost,
              apply: () => {
                stoneJobSeconds += EXPAND_JOB_SPEC.durationSeconds;
                const j: ConstructionJob = {
                  id: `j_${nextId++}`,
                  kind: 'expand',
                  status: 'PENDING',
                  origin: slot,
                  purchaseIndex: expIdx,
                  crewRequired: EXPAND_JOB_SPEC.crew,
                  totalSeconds: EXPAND_JOB_SPEC.durationSeconds,
                  remainingSeconds: EXPAND_JOB_SPEC.durationSeconds,
                  paidCoins: expCost,
                  createdAt: dayMs,
                };
                civState = {
                  ...civState,
                  jobs: assignJobsFifo([...activeJobs, j], totalCrew).jobs,
                  lastUpdated: dayMs,
                };
              },
            });
          }
        }
      }

      // Stone Economy buildings (placement limit & max level derived from catalog/eraRules)
      for (const [def, list] of [
        [foragingDef, forageList],
        [granaryDef, granaryList],
      ] as const) {
        const limit = getBuildingPlacementLimit(def) ?? 1;
        const maxLv = getEffectiveMaxLevel(def, 'STONE_AGE');
        if (
          list.length < limit &&
          totalCrew >= getPlaceJobSpec(def.id).crew &&
          playerLevel >= def.unlockRequirements.minPlayerLevel &&
          totalFocusMinutes >= def.unlockRequirements.minTotalFocusMinutes
        ) {
          const pos = findFirstValidPlacement(gridMap, def.footprint, compactExpansion);
          if (pos) {
            const r = getBuildingCoinBonusRateAtLevel(def, 1);
            cands.push({
              roi: r / def.baseCost,
              cost: def.baseCost,
              apply: () => enqueuePlace(def, pos, def.baseCost),
            });
          }
        }
        for (const inst of list) {
          if (isBuildingUnderConstruction(inst.id, activeJobs)) continue;
          const eff = getEffectiveTargetLevel(inst, activeJobs);
          if (
            eff < maxLv &&
            totalCrew >= getUpgradeJobSpec(eff).crew &&
            playerLevel >= getBuildingUpgradeRequiredPlayerLevel(def, eff)
          ) {
            const uc = applyCostDiscount(
              calculateUpgradeCost(def, eff),
              buffSummary.upgradeDiscountRate
            );
            const r = getBuildingCoinBonusRateAtLevel(def, 1);
            cands.push({
              roi: r / uc,
              cost: uc,
              apply: () => enqueueUpgrade(inst, eff + 1, uc),
            });
          }
        }
      }

      // Campfire, Totem, Elder's Hut required counts from STONE_TO_BRONZE_ADVANCE_REQUIREMENTS
      for (const def of [campfireDef, totemDef, elderHutDef]) {
        const minReqCount =
          STONE_TO_BRONZE_ADVANCE_REQUIREMENTS.buildingRequirements.find(
            (r) => r.definitionId === def.id
          )?.minCount ?? 1;
        const placedCount = civState.buildings.filter((b) => b.definitionId === def.id).length;
        if (
          placedCount < minReqCount &&
          totalCrew >= getPlaceJobSpec(def.id).crew &&
          playerLevel >= def.unlockRequirements.minPlayerLevel &&
          totalFocusMinutes >= def.unlockRequirements.minTotalFocusMinutes
        ) {
          const pos = findFirstValidPlacement(gridMap, def.footprint, compactExpansion);
          if (pos) {
            cands.push({
              roi: 0.00001 / def.baseCost,
              cost: def.baseCost,
              apply: () => enqueuePlace(def, pos, def.baseCost),
            });
          }
        }
      }

      const aff = cands.filter((c) => c.cost <= coins).sort((a, b) => b.roi - a.roi);
      if (aff.length > 0) {
        coins -= aff[0].cost;
        aff[0].apply();
        bought = true;
      }
    }
  };

  const spendBronzeOptimal = (dayMs: number): void => {
    let bought = true;
    while (bought) {
      bought = false;
      const playerLevel = calculatePlayerLevel(totalXP);
      const buffSummary = getVillagerBuffSummary(
        civState.villagers,
        civState.founderRole,
        false
      );
      const activeJobs = civState.jobs ?? [];
      const totalCrew = getTotalCrew();
      const gridMap = GridMap.fromSnapshot(civState.grid);
      const clearingCount = getClearingOrigins(activeJobs).length;
      const completedExpansions = Math.max(0, civState.grid.chunks.length - INITIAL_CHUNK_COUNT);

      type Cand = { roi: number; cost: number; apply: () => void };
      const cands: Cand[] = [];

      const enqueueBronzePlace = (
        spec: ProposedBronzeBuildingSpec,
        pos: GridCoordinate,
        paidCoins: number
      ) => {
        const bId = `b_${nextId++}`;
        gridMap.placeBuilding(bId, pos, spec.def.footprint);
        const inst: BuildingInstance = {
          id: bId,
          definitionId: spec.def.id,
          position: pos,
          level: 1,
          placedAt: dayMs,
        };
        const dur = applyDurationDiscount(
          spec.placeJob.durationSeconds,
          buffSummary.constructionTimeDiscountRate
        );
        bronzeJobSeconds += dur;
        const j: ConstructionJob = {
          id: `j_${nextId++}`,
          kind: 'place',
          status: 'PENDING',
          definitionId: spec.def.id,
          buildingId: bId,
          crewRequired: spec.placeJob.crew,
          totalSeconds: dur,
          remainingSeconds: dur,
          paidCoins,
          createdAt: dayMs,
        };
        civState = {
          ...civState,
          grid: gridMap.toSnapshot(),
          buildings: [...civState.buildings, inst],
          jobs: assignJobsFifo([...activeJobs, j], totalCrew).jobs,
          lastUpdated: dayMs,
        };
      };

      const enqueueBronzeUpgrade = (
        inst: BuildingInstance,
        nextTarget: number,
        paidCoins: number
      ) => {
        const baseSpec = getUpgradeJobSpec(nextTarget - 1);
        const dur = applyDurationDiscount(
          baseSpec.durationSeconds,
          buffSummary.constructionTimeDiscountRate
        );
        bronzeJobSeconds += dur;
        const j: ConstructionJob = {
          id: `j_${nextId++}`,
          kind: 'upgrade',
          status: 'PENDING',
          definitionId: inst.definitionId,
          buildingId: inst.id,
          targetLevel: nextTarget,
          crewRequired: baseSpec.crew,
          totalSeconds: dur,
          remainingSeconds: dur,
          paidCoins,
          createdAt: dayMs,
        };
        civState = {
          ...civState,
          jobs: assignJobsFifo([...activeJobs, j], totalCrew).jobs,
          lastUpdated: dayMs,
        };
      };

      // A. Recruit remaining Stone villagers up to Cave max (Elders hit upgrade discount cap)
      const caveReady = findVillageCave(civState.buildings, activeJobs);
      if (
        caveReady &&
        getStoneVillagers().length < caveReady.level * VILLAGER_CAPACITY_PER_CAVE_LEVEL
      ) {
        const maxElderForCap = Math.round(
          VILLAGER_ELDER_UPGRADE_DISCOUNT_CAP / VILLAGER_ELDER_UPGRADE_DISCOUNT_RATE
        );
        const maxWoodworkerForCap = Math.round(
          VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_CAP / VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_RATE
        );
        const maxCrafterForCap = Math.round(
          VILLAGER_CRAFTER_COIN_BONUS_CAP / VILLAGER_CRAFTER_COIN_BONUS_RATE
        );
        const targets: Array<[VillagerRole, number]> = [
          ['elder', maxElderForCap],
          ['woodworker', Math.min(4, maxWoodworkerForCap)],
          ['crafter', maxCrafterForCap],
        ];
        for (const [role, cap] of targets) {
          if (countStoneRole(role) >= cap) continue;
          const ev = evaluateRecruitment({
            caveBuilding: caveReady,
            villagers: getStoneVillagers(),
            founderRole: civState.founderRole,
            playerCoins: Number.MAX_SAFE_INTEGER,
            role,
          });
          if (!ev.canRecruit) continue;
          const val =
            role === 'elder' ? 0.04 : role === 'crafter' ? 0.03 : 0.002;
          cands.push({
            roi: val / ev.cost,
            cost: ev.cost,
            apply: () => {
              const nv: Villager = { id: `v_${nextId++}`, era: 'STONE_AGE', role, recruitedAt: dayMs };
              const nextV = [...(civState.villagers ?? []), nv];
              civState = {
                ...civState,
                villagers: nextV,
                jobs: assignJobsFifo(activeJobs, getTotalCrew()).jobs,
                lastUpdated: dayMs,
              };
            },
          });
        }
      }

      // B. Bronze Longhouse upgrades (up to effective max level -> MAX_BRONZE_VILLAGERS slots)
      const longhouseMaxLv = getEffectiveMaxLevel(LONGHOUSE_SPEC.def, 'BRONZE_AGE');
      const longhouseReady = findBronzeLonghouse(civState.buildings, activeJobs);
      if (longhouseReady) {
        const eff = getEffectiveTargetLevel(longhouseReady, activeJobs);
        if (
          eff < longhouseMaxLv &&
          totalCrew >= getUpgradeJobSpec(eff).crew &&
          playerLevel >= getBuildingUpgradeRequiredPlayerLevel(LONGHOUSE_SPEC.def, eff)
        ) {
          const uc = applyCostDiscount(
            calculateUpgradeCost(LONGHOUSE_SPEC.def, eff),
            buffSummary.upgradeDiscountRate
          );
          const currentBronzeCount = getBronzeVillagers().length;
          const needMoreBronzeSlots =
            currentBronzeCount >= eff * BRONZE_LONGHOUSE_SLOTS_PER_LEVEL &&
            currentBronzeCount < MAX_BRONZE_VILLAGERS;
          cands.push({
            roi: (needMoreBronzeSlots ? 0.05 : 0.0005) / uc,
            cost: uc,
            apply: () => enqueueBronzeUpgrade(longhouseReady, eff + 1, uc),
          });
        }
      }

      // C. Recruit Bronze Villagers (4 merchants cap, 3 smiths, 3 masons = 10)
      if (
        longhouseReady &&
        getBronzeVillagers().length < getBronzeVillagerCapacity(longhouseReady)
      ) {
        const maxMerchantsForCap = Math.min(
          BRONZE_VILLAGER_MAX_PER_ROLE,
          Math.round(BRONZE_VILLAGER_MERCHANT_COIN_BONUS_CAP / BRONZE_VILLAGER_MERCHANT_COIN_BONUS_RATE)
        );
        const targets: Array<[BronzeVillagerRole, number]> = [
          ['merchant', maxMerchantsForCap],
          ['smith', Math.min(BRONZE_VILLAGER_MAX_PER_ROLE, 3)],
          ['mason', Math.min(BRONZE_VILLAGER_MAX_PER_ROLE, 3)],
        ];
        for (const [role, cap] of targets) {
          if (countBronzeRole(role) >= cap) continue;
          const ev = evaluateBronzeRecruitment({
            era: 'BRONZE_AGE',
            longhouseBuilding: longhouseReady,
            bronzeVillagers: getBronzeVillagers(),
            playerCoins: Number.MAX_SAFE_INTEGER,
            role,
          });
          if (!ev.canRecruit) continue;
          const completesGuild =
            countBronzeRole(role) === 0 &&
            BRONZE_VILLAGER_ROLES.filter((r) => r !== role && countBronzeRole(r) >= 1).length === 2
              ? BRONZE_VILLAGER_GUILD_COIN_BONUS
              : 0;
          const roleScore =
            role === 'merchant' ? 0.05 : role === 'smith' ? 0.035 : 0.03;
          cands.push({
            roi: (roleScore + completesGuild) / ev.cost,
            cost: ev.cost,
            apply: () => {
              const nbv: Villager = { id: `bv_${nextId++}`, era: 'BRONZE_AGE', role, recruitedAt: dayMs };
              const nextVillagers = [...(civState.villagers ?? []), nbv];
              const nextCrew = getTotalVillagerCount(
                nextVillagers,
                civState.founderRole,
                false
              );
              civState = {
                ...civState,
                villagers: nextVillagers,
                jobs: assignJobsFifo(activeJobs, nextCrew).jobs,
                lastUpdated: dayMs,
              };
            },
          });
        }
      }

      // D. Bronze Buildings (Place & Upgrade)
      let needMoreLand = false;
      const completedIds = new Set(
        civState.buildings
          .filter((b) => !isBuildingUnderConstruction(b.id, activeJobs))
          .map((b) => b.definitionId)
      );

      for (const spec of PROPOSED_BRONZE_SPECS) {
        const instances = civState.buildings.filter((b) => b.definitionId === spec.def.id);
        const reqs = spec.def.unlockRequirements;
        const prereqOk = (reqs.prerequisiteBuildingIds ?? []).every((pid) => completedIds.has(pid));
        const rolesOk = (reqs.requiredRoles ?? []).every((r) =>
          (BRONZE_VILLAGER_ROLES as readonly string[]).includes(r)
            ? countBronzeRole(r as BronzeVillagerRole) >= 1
            : countStoneRole(r as VillagerRole) >= 1
        );
        const villOk = totalCrew >= (reqs.requiredVillagers ?? 0);

        if (
          instances.length < spec.buildLimit &&
          prereqOk &&
          rolesOk &&
          villOk &&
          totalCrew >= spec.placeJob.crew &&
          playerLevel >= spec.def.unlockRequirements.minPlayerLevel &&
          totalFocusMinutes >= spec.def.unlockRequirements.minTotalFocusMinutes
        ) {
          const pos = findFirstValidPlacement(gridMap, spec.def.footprint, compactExpansion);
          if (pos) {
            const pCost = applyCostDiscount(spec.def.baseCost, buffSummary.placeDiscountRate);
            const rate = getBuildingCoinBonusRateAtLevel(spec.def, 1);
            const score =
              spec.def.id === 'bronze_longhouse'
                ? 0.25
                : spec.def.category === 'ECONOMY_EFFECT'
                ? rate / pCost
                : spec.def.category === 'FOCUS_SUPPORT'
                ? 0.0008 / pCost
                : 0.0002 / pCost;
            cands.push({
              roi: score,
              cost: pCost,
              apply: () => enqueueBronzePlace(spec, pos, pCost),
            });
          } else {
            needMoreLand = true;
          }
        }

        if (spec.def.category === 'ECONOMY_EFFECT') {
          const specMaxLv = getEffectiveMaxLevel(spec.def, 'BRONZE_AGE');
          for (const inst of instances) {
            if (isBuildingUnderConstruction(inst.id, activeJobs)) continue;
            const eff = getEffectiveTargetLevel(inst, activeJobs);
            if (
              eff < specMaxLv &&
              totalCrew >= getUpgradeJobSpec(eff).crew &&
              playerLevel >= getBuildingUpgradeRequiredPlayerLevel(spec.def, eff)
            ) {
              const uc = applyCostDiscount(
                calculateUpgradeCost(spec.def, eff),
                buffSummary.upgradeDiscountRate
              );
              const rate = getBuildingCoinBonusRateAtLevel(spec.def, 1);
              cands.push({
                roi: rate / uc,
                cost: uc,
                apply: () => enqueueBronzeUpgrade(inst, eff + 1, uc),
              });
            }
          }
        }
      }

      // E. Expand Land: ensure >= BRONZE_TO_IRON_ADVANCE_REQUIREMENTS.minLandExpansions when targeting Iron,
      // plus room when needed (or 1 chunk buffer when not compact)
      const needMoreExpForIron =
        targetEndEra === 'IRON_AGE' &&
        completedExpansions < BRONZE_TO_IRON_ADVANCE_REQUIREMENTS.minLandExpansions;
      const shouldExpand = compactExpansion
        ? needMoreLand || needMoreExpForIron
        : needMoreLand ||
          needMoreExpForIron ||
          gridMap.getEmptyCellCount() < CHUNK_WIDTH * CHUNK_HEIGHT;
      if (shouldExpand && clearingCount === 0 && totalCrew >= EXPAND_JOB_SPEC.crew) {
        const expIdx = completedExpansions + 1;
        if (playerLevel >= getExpansionRequiredLevel(expIdx)) {
          const slot = selectExpansionSlot(gridMap, compactExpansion);
          if (slot) {
            const expCost = applyCostDiscount(
              getExpansionCost(expIdx),
              buffSummary.expansionDiscountRate
            );
            cands.push({
              roi: needMoreLand ? 0.5 : 0.005,
              cost: expCost,
              apply: () => {
                bronzeJobSeconds += EXPAND_JOB_SPEC.durationSeconds;
                const j: ConstructionJob = {
                  id: `j_${nextId++}`,
                  kind: 'expand',
                  status: 'PENDING',
                  origin: slot,
                  purchaseIndex: expIdx,
                  crewRequired: EXPAND_JOB_SPEC.crew,
                  totalSeconds: EXPAND_JOB_SPEC.durationSeconds,
                  remainingSeconds: EXPAND_JOB_SPEC.durationSeconds,
                  paidCoins: expCost,
                  createdAt: dayMs,
                };
                civState = {
                  ...civState,
                  jobs: assignJobsFifo([...activeJobs, j], totalCrew).jobs,
                  lastUpdated: dayMs,
                };
              },
            });
          }
        }
      }

      const aff = cands.filter((c) => c.cost <= coins).sort((a, b) => b.roi - a.roi);
      if (aff.length > 0) {
        coins -= aff[0].cost;
        aff[0].apply();
        bought = true;
      }
    }
  };

  const spendIronOptimal = (dayMs: number): void => {
    let bought = true;
    while (bought) {
      bought = false;
      const playerLevel = calculatePlayerLevel(totalXP);
      const buffSummary = getVillagerBuffSummary(
        civState.villagers,
        civState.founderRole,
        false
      );
      const activeJobs = civState.jobs ?? [];
      const totalCrew = getTotalCrew();
      const gridMap = GridMap.fromSnapshot(civState.grid);
      const clearingCount = getClearingOrigins(activeJobs).length;
      const completedExpansions = Math.max(0, civState.grid.chunks.length - INITIAL_CHUNK_COUNT);

      type Cand = { roi: number; cost: number; apply: () => void };
      const cands: Cand[] = [];

      const enqueueIronPlace = (
        spec: ProposedBronzeBuildingSpec,
        pos: GridCoordinate,
        paidCoins: number
      ) => {
        const bId = `b_${nextId++}`;
        gridMap.placeBuilding(bId, pos, spec.def.footprint);
        const inst: BuildingInstance = {
          id: bId,
          definitionId: spec.def.id,
          position: pos,
          level: 1,
          placedAt: dayMs,
        };
        const dur = applyDurationDiscount(
          spec.placeJob.durationSeconds,
          buffSummary.constructionTimeDiscountRate
        );
        ironJobSeconds += dur;
        const j: ConstructionJob = {
          id: `j_${nextId++}`,
          kind: 'place',
          status: 'PENDING',
          definitionId: spec.def.id,
          buildingId: bId,
          crewRequired: spec.placeJob.crew,
          totalSeconds: dur,
          remainingSeconds: dur,
          paidCoins,
          createdAt: dayMs,
        };
        civState = {
          ...civState,
          grid: gridMap.toSnapshot(),
          buildings: [...civState.buildings, inst],
          jobs: assignJobsFifo([...activeJobs, j], totalCrew).jobs,
          lastUpdated: dayMs,
        };
      };

      const enqueueIronUpgrade = (
        inst: BuildingInstance,
        nextTarget: number,
        paidCoins: number
      ) => {
        const baseSpec = getUpgradeJobSpec(nextTarget - 1);
        const dur = applyDurationDiscount(
          baseSpec.durationSeconds,
          buffSummary.constructionTimeDiscountRate
        );
        ironJobSeconds += dur;
        const j: ConstructionJob = {
          id: `j_${nextId++}`,
          kind: 'upgrade',
          status: 'PENDING',
          definitionId: inst.definitionId,
          buildingId: inst.id,
          targetLevel: nextTarget,
          crewRequired: baseSpec.crew,
          totalSeconds: dur,
          remainingSeconds: dur,
          paidCoins,
          createdAt: dayMs,
        };
        civState = {
          ...civState,
          jobs: assignJobsFifo([...activeJobs, j], totalCrew).jobs,
          lastUpdated: dayMs,
        };
      };

      // A. Iron Hall upgrades (Lv.1..5 -> MAX_IRON_VILLAGERS slots)
      const ironHallMaxLv = getEffectiveMaxLevel(IRON_HALL_SPEC.def, 'IRON_AGE');
      const ironHallReady = findIronHall(civState.buildings, activeJobs);
      if (ironHallReady) {
        const eff = getEffectiveTargetLevel(ironHallReady, activeJobs);
        if (
          eff < ironHallMaxLv &&
          totalCrew >= getUpgradeJobSpec(eff).crew &&
          playerLevel >= getBuildingUpgradeRequiredPlayerLevel(IRON_HALL_SPEC.def, eff)
        ) {
          const uc = applyCostDiscount(
            calculateUpgradeCost(IRON_HALL_SPEC.def, eff),
            buffSummary.upgradeDiscountRate
          );
          const currentIronCount = getIronVillagers().length;
          const needMoreIronSlots =
            currentIronCount >= eff * IRON_HALL_SLOTS_PER_LEVEL &&
            currentIronCount < MAX_IRON_VILLAGERS;
          cands.push({
            roi: (needMoreIronSlots ? 0.05 : 0.0005) / uc,
            cost: uc,
            apply: () => enqueueIronUpgrade(ironHallReady, eff + 1, uc),
          });
        }
      }

      // B. Recruit Iron Villagers (4 brokers, 3 metallurgists, 3 architects = 10)
      if (
        ironHallReady &&
        getIronVillagers().length < getIronVillagerCapacity(ironHallReady)
      ) {
        const maxBrokersForCap = Math.min(
          IRON_VILLAGER_MAX_PER_ROLE,
          Math.round(IRON_VILLAGER_BROKER_COIN_BONUS_CAP / IRON_VILLAGER_BROKER_COIN_BONUS_RATE)
        );
        const targets: Array<[IronVillagerRole, number]> = [
          ['metallurgist', Math.min(IRON_VILLAGER_MAX_PER_ROLE, 3)],
          ['broker', maxBrokersForCap],
          ['architect', Math.min(IRON_VILLAGER_MAX_PER_ROLE, 3)],
        ];
        for (const [role, cap] of targets) {
          if (countIronRole(role) >= cap) continue;
          const ev = evaluateIronRecruitment({
            era: 'IRON_AGE',
            ironHallBuilding: ironHallReady,
            ironVillagers: getIronVillagers(),
            playerCoins: Number.MAX_SAFE_INTEGER,
            role,
            recruitDiscountRate: buffSummary.recruitDiscountRate,
          });
          if (!ev.canRecruit) continue;
          const completesGuild =
            countIronRole(role) === 0 &&
            IRON_VILLAGER_ROLES.filter((r) => r !== role && countIronRole(r) >= 1).length === 2
              ? IRON_VILLAGER_GUILD_COIN_BONUS
              : 0;
          const roleScore =
            role === 'broker' ? 0.05 : role === 'metallurgist' ? 0.04 : 0.025;
          cands.push({
            roi: (roleScore + completesGuild) / ev.cost,
            cost: ev.cost,
            apply: () => {
              const niv: Villager = { id: `iv_${nextId++}`, era: 'IRON_AGE', role, recruitedAt: dayMs };
              const nextVillagers = [...(civState.villagers ?? []), niv];
              const nextCrew = getTotalVillagerCount(
                nextVillagers,
                civState.founderRole,
                false
              );
              civState = {
                ...civState,
                villagers: nextVillagers,
                jobs: assignJobsFifo(activeJobs, nextCrew).jobs,
                lastUpdated: dayMs,
              };
            },
          });
        }
      }

      // C. Iron Buildings (Place & Upgrade)
      let needMoreLand = false;
      const completedIds = new Set(
        civState.buildings
          .filter((b) => !isBuildingUnderConstruction(b.id, activeJobs))
          .map((b) => b.definitionId)
      );

      for (const spec of PROPOSED_IRON_SPECS) {
        const instances = civState.buildings.filter((b) => b.definitionId === spec.def.id);
        const reqs = spec.def.unlockRequirements;
        const prereqOk = (reqs.prerequisiteBuildingIds ?? []).every((pid) => completedIds.has(pid));
        const rolesOk = (reqs.requiredRoles ?? []).every((r) =>
          (IRON_VILLAGER_ROLES as readonly string[]).includes(r)
            ? countIronRole(r as IronVillagerRole) >= 1
            : (BRONZE_VILLAGER_ROLES as readonly string[]).includes(r)
            ? countBronzeRole(r as BronzeVillagerRole) >= 1
            : countStoneRole(r as VillagerRole) >= 1
        );
        const villOk = totalCrew >= (reqs.requiredVillagers ?? 0);

        if (
          instances.length < spec.buildLimit &&
          prereqOk &&
          rolesOk &&
          villOk &&
          totalCrew >= spec.placeJob.crew &&
          playerLevel >= spec.def.unlockRequirements.minPlayerLevel &&
          totalFocusMinutes >= spec.def.unlockRequirements.minTotalFocusMinutes
        ) {
          const pos = findFirstValidPlacement(gridMap, spec.def.footprint, compactExpansion);
          if (pos) {
            const pCost = applyCostDiscount(spec.def.baseCost, buffSummary.placeDiscountRate);
            const rate = getBuildingCoinBonusRateAtLevel(spec.def, 1);
            const score =
              spec.def.id === 'iron_hall'
                ? 0.25
                : spec.def.category === 'ECONOMY_EFFECT'
                ? rate / pCost
                : spec.def.category === 'FOCUS_SUPPORT'
                ? 0.0008 / pCost
                : 0.0002 / pCost;
            cands.push({
              roi: score,
              cost: pCost,
              apply: () => enqueueIronPlace(spec, pos, pCost),
            });
          } else {
            needMoreLand = true;
          }
        }

        if (spec.def.category === 'ECONOMY_EFFECT') {
          const specMaxLv = getEffectiveMaxLevel(spec.def, 'IRON_AGE');
          for (const inst of instances) {
            if (isBuildingUnderConstruction(inst.id, activeJobs)) continue;
            const eff = getEffectiveTargetLevel(inst, activeJobs);
            if (
              eff < specMaxLv &&
              totalCrew >= getUpgradeJobSpec(eff).crew &&
              playerLevel >= getBuildingUpgradeRequiredPlayerLevel(spec.def, eff)
            ) {
              const uc = applyCostDiscount(
                calculateUpgradeCost(spec.def, eff),
                buffSummary.upgradeDiscountRate
              );
              const rate = getBuildingCoinBonusRateAtLevel(spec.def, 1);
              cands.push({
                roi: rate / uc,
                cost: uc,
                apply: () => enqueueIronUpgrade(inst, eff + 1, uc),
              });
            }
          }
        }
      }

      // D. Expand Land with Architect expandTimeDiscountRate
      const shouldExpand = compactExpansion
        ? needMoreLand
        : needMoreLand || gridMap.getEmptyCellCount() < CHUNK_WIDTH * CHUNK_HEIGHT;
      if (shouldExpand && clearingCount === 0 && totalCrew >= EXPAND_JOB_SPEC.crew) {
        const expIdx = completedExpansions + 1;
        if (playerLevel >= getExpansionRequiredLevel(expIdx)) {
          const slot = selectExpansionSlot(gridMap, compactExpansion);
          if (slot) {
            const expCost = applyCostDiscount(
              getExpansionCost(expIdx),
              buffSummary.expansionDiscountRate
            );
            const expDur = applyDurationDiscount(
              EXPAND_JOB_SPEC.durationSeconds,
              buffSummary.expandTimeDiscountRate,
              IRON_VILLAGER_ARCHITECT_MIN_DURATION_SECONDS
            );
            cands.push({
              roi: needMoreLand ? 0.5 : 0.005,
              cost: expCost,
              apply: () => {
                ironJobSeconds += expDur;
                const j: ConstructionJob = {
                  id: `j_${nextId++}`,
                  kind: 'expand',
                  status: 'PENDING',
                  origin: slot,
                  purchaseIndex: expIdx,
                  crewRequired: EXPAND_JOB_SPEC.crew,
                  totalSeconds: expDur,
                  remainingSeconds: expDur,
                  paidCoins: expCost,
                  createdAt: dayMs,
                };
                civState = {
                  ...civState,
                  jobs: assignJobsFifo([...activeJobs, j], totalCrew).jobs,
                  lastUpdated: dayMs,
                };
              },
            });
          }
        }
      }

      const aff = cands.filter((c) => c.cost <= coins).sort((a, b) => b.roi - a.roi);
      if (aff.length > 0) {
        coins -= aff[0].cost;
        aff[0].apply();
        bought = true;
      }
    }
  };

  for (let day = 1; day <= maxDays; day += 1) {
    const dayMs = startUtcMs + (day - 1) * 24 * 60 * 60 * 1000;
    const d = new Date(dayMs);
    const dateKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
      d.getUTCDate()
    ).padStart(2, '0')}`;

    for (let sIdx = 0; sIdx < dailySessionMinutes.length; sIdx += 1) {
      const mins = dailySessionMinutes[sIdx];
      // Deterministic completion rate model (e.g. 90% means 1 in 10 sessions gives up at 50% time)
      const isCompleted =
        completionRate >= 1.0 || ((day * 7 + sIdx) % 10) < Math.round(completionRate * 10);

      if (isCompleted) {
        const cappedBonus = getTotalCoinBonusRate();
        const res = rewardEngine.calculateReward({
          mode: 'COUNTDOWN',
          status: 'COMPLETED',
          targetMinutes: mins,
          actualFocusMinutes: mins,
          coinBonuses: cappedBonus > 0 ? [{ id: 'sim_cap', source: 'BUILDING', rate: cappedBonus }] : [],
        });

        coins += res.coinsEarned;
        totalXP += res.xpEarned;
        totalFocusMinutes += mins;

        if ((civState.jobs?.length ?? 0) > 0) {
          const advanced = advanceJobs(civState, mins * 60);
          civState = {
            ...civState,
            grid: advanced.grid,
            buildings: advanced.buildings,
            jobs: advanced.jobs,
          };
        }

        questState = applyCompletedSession(
          questState,
          { completedDateKey: dateKey, completedFocusMinutes: mins },
          dayMs
        );
      } else {
        // Abandoned halfway: 0 Coins/XP/Jobs/Quests, half minutes recorded to lifetime stats
        totalFocusMinutes += Math.floor(mins * 0.5);
      }

      if (era === 'STONE_AGE') {
        spendStoneOptimal(dayMs);
      } else if (era === 'BRONZE_AGE') {
        spendBronzeOptimal(dayMs);
      } else {
        spendIronOptimal(dayMs);
      }
    }

    if (includeQuests) {
      for (const qDef of getActiveQuestDefinitions('DAILY', questState)) {
        const claimed = claimQuest(questState, 'DAILY', qDef.id, dayMs);
        questState = claimed.state;
        if (claimed.claimed) {
          coins += claimed.coins;
          totalXP += claimed.xp;
        }
      }
      for (const qDef of getActiveQuestDefinitions('WEEKLY', questState)) {
        const claimed = claimQuest(questState, 'WEEKLY', qDef.id, dayMs);
        questState = claimed.state;
        if (claimed.claimed) {
          coins += claimed.coins;
          totalXP += claimed.xp;
        }
      }
    }

    if (era === 'STONE_AGE') {
      spendStoneOptimal(dayMs);

      const playerLevel = calculatePlayerLevel(totalXP);
      const activeJobs = civState.jobs ?? [];
      const activeBuildingsOnly = civState.buildings.filter(
        (b) => !isBuildingUnderConstruction(b.id, activeJobs)
      );
      const completedExpansions = Math.max(0, civState.grid.chunks.length - INITIAL_CHUNK_COUNT);
      const evalRes = evaluateEraAdvance({
        era: 'STONE_AGE',
        buildings: activeBuildingsOnly,
        villagers: civState.villagers ?? [],
        founderRole: civState.founderRole,
        landExpansions: completedExpansions,
        playerLevel,
        totalFocusMinutes,
        coins,
      });

      if (evalRes.eligible) {
        stoneAdvanceDay = day;
        stoneEntryCoins = coins;
        stoneEntryLevel = playerLevel;
        stoneEntryBonus = getTotalCoinBonusRate();
        coins -= STONE_TO_BRONZE_ADVANCE_REQUIREMENTS.feeCoins;
        era = 'BRONZE_AGE';
        civState = { ...civState, era: 'BRONZE_AGE' };
        spendBronzeOptimal(dayMs);
      }
    } else if (era === 'BRONZE_AGE') {
      spendBronzeOptimal(dayMs);

      if (bronzeFloorDaysAfterAdvance === -1 && isBronzeFloorReached()) {
        bronzeFloorDaysAfterAdvance = day - stoneAdvanceDay;
      }
      if (bronzeMaxDaysAfterAdvance === -1 && isBronzeMaxReached()) {
        bronzeMaxDaysAfterAdvance = day - stoneAdvanceDay;
        bronzeMaxTotalDaysSnapshot = day;
        bronzeMaxLevelSnapshot = calculatePlayerLevel(totalXP);
        bronzeMaxBonusSnapshot = getTotalCoinBonusRate();
        bronzeLandExpSnapshot = Math.max(0, civState.grid.chunks.length - INITIAL_CHUNK_COUNT);
        if (targetEndEra === 'BRONZE_AGE') {
          const baseHourRate =
            DEFAULT_REWARD_CONFIG.countdownBaseCoinPerMinute *
            rewardEngine.calculateReward({
              mode: 'COUNTDOWN',
              status: 'COMPLETED',
              targetMinutes: dailySessionMinutes[0],
              actualFocusMinutes: dailySessionMinutes[0],
            }).multiplier;
          return {
            label,
            sessions: dailySessionMinutes,
            completionRate,
            stoneToBronzeDays: stoneAdvanceDay,
            stoneEntryCoins,
            stoneEntryLevel,
            stoneEntryBonus,
            bronzeFloorDaysAfterAdvance,
            bronzeMaxDaysAfterAdvance,
            bronzeMaxTotalDays: bronzeMaxTotalDaysSnapshot,
            bronzeMaxLevel: bronzeMaxLevelSnapshot,
            bronzeMaxBonus: bronzeMaxBonusSnapshot,
            bronzeToIronDays: -1,
            bronzeEntryCoins: 0,
            bronzeEntryLevel: 1,
            bronzeEntryBonus: 0,
            ironFloorDaysAfterAdvance: -1,
            ironMaxDaysAfterAdvance: -1,
            ironMaxTotalDays: -1,
            ironMaxLevel: 1,
            ironMaxBonus: 0,
            coinsPerFocusHourBeforeBronze: baseHourRate * 60 * (1 + stoneEntryBonus),
            coinsPerFocusHourAfterBronze: baseHourRate * 60 * (1 + bronzeMaxBonusSnapshot),
            coinsPerFocusHourAfterIron: 0,
            bronzeTotalJobSeconds: bronzeJobSeconds,
            ironTotalJobSeconds: 0,
            stoneJobSeconds,
            landExpansionsAtMax: bronzeLandExpSnapshot,
            landExpansionsAtIronMax: bronzeLandExpSnapshot,
            stoneVillagersAtMax: getTotalVillagerCount(getStoneVillagers(), civState.founderRole, false),
            bronzeVillagersAtMax: getBronzeVillagers().length,
            ironVillagersAtMax: 0,
            finalCoins: coins,
          };
        }
      }

      if (targetEndEra === 'IRON_AGE') {
        const playerLevel = calculatePlayerLevel(totalXP);
        const activeJobs = civState.jobs ?? [];
        const activeBuildingsOnly = civState.buildings.filter(
          (b) => !isBuildingUnderConstruction(b.id, activeJobs)
        );
        const completedExpansions = Math.max(0, civState.grid.chunks.length - INITIAL_CHUNK_COUNT);
        const evalIron = evaluateEraAdvance({
          era: 'BRONZE_AGE',
          buildings: activeBuildingsOnly,
          villagers: civState.villagers ?? [],
          founderRole: civState.founderRole,
          landExpansions: completedExpansions,
          playerLevel,
          totalFocusMinutes,
          coins,
        });
        if (evalIron.eligible) {
          bronzeToIronDays = day;
          bronzeEntryCoins = coins;
          bronzeEntryLevel = playerLevel;
          bronzeEntryBonus = getTotalCoinBonusRate();
          coins -= BRONZE_TO_IRON_ADVANCE_REQUIREMENTS.feeCoins;
          era = 'IRON_AGE';
          civState = { ...civState, era: 'IRON_AGE' };
          spendIronOptimal(dayMs);
        }
      }
    } else {
      spendIronOptimal(dayMs);

      if (ironFloorDaysAfterAdvance === -1 && isIronFloorReached()) {
        ironFloorDaysAfterAdvance = day - bronzeToIronDays;
      }
      if (ironMaxDaysAfterAdvance === -1 && isIronMaxReached()) {
        ironMaxDaysAfterAdvance = day - bronzeToIronDays;
        const baseHourRate =
          DEFAULT_REWARD_CONFIG.countdownBaseCoinPerMinute *
          rewardEngine.calculateReward({
            mode: 'COUNTDOWN',
            status: 'COMPLETED',
            targetMinutes: dailySessionMinutes[0],
            actualFocusMinutes: dailySessionMinutes[0],
          }).multiplier;
        const maxIronBonus = getTotalCoinBonusRate();
        return {
          label,
          sessions: dailySessionMinutes,
          completionRate,
          stoneToBronzeDays: stoneAdvanceDay,
          stoneEntryCoins,
          stoneEntryLevel,
          stoneEntryBonus,
          bronzeFloorDaysAfterAdvance,
          bronzeMaxDaysAfterAdvance,
          bronzeMaxTotalDays: bronzeMaxTotalDaysSnapshot,
          bronzeMaxLevel: bronzeMaxLevelSnapshot,
          bronzeMaxBonus: bronzeMaxBonusSnapshot,
          bronzeToIronDays,
          bronzeEntryCoins,
          bronzeEntryLevel,
          bronzeEntryBonus,
          ironFloorDaysAfterAdvance,
          ironMaxDaysAfterAdvance,
          ironMaxTotalDays: day,
          ironMaxLevel: calculatePlayerLevel(totalXP),
          ironMaxBonus: maxIronBonus,
          coinsPerFocusHourBeforeBronze: baseHourRate * 60 * (1 + stoneEntryBonus),
          coinsPerFocusHourAfterBronze: baseHourRate * 60 * (1 + bronzeMaxBonusSnapshot),
          coinsPerFocusHourAfterIron: baseHourRate * 60 * (1 + maxIronBonus),
          bronzeTotalJobSeconds: bronzeJobSeconds,
          ironTotalJobSeconds: ironJobSeconds,
          stoneJobSeconds,
          landExpansionsAtMax: bronzeLandExpSnapshot,
          landExpansionsAtIronMax: Math.max(0, civState.grid.chunks.length - INITIAL_CHUNK_COUNT),
          stoneVillagersAtMax: getTotalVillagerCount(getStoneVillagers(), civState.founderRole, false),
          bronzeVillagersAtMax: getBronzeVillagers().length,
          ironVillagersAtMax: getIronVillagers().length,
          finalCoins: coins,
        };
      }
    }
  }

  const fallbackBonus = getTotalCoinBonusRate();
  const baseMinRate =
    DEFAULT_REWARD_CONFIG.countdownBaseCoinPerMinute *
    rewardEngine.calculateReward({
      mode: 'COUNTDOWN',
      status: 'COMPLETED',
      targetMinutes: dailySessionMinutes[0],
      actualFocusMinutes: dailySessionMinutes[0],
    }).multiplier;

  return {
    label,
    sessions: dailySessionMinutes,
    completionRate,
    stoneToBronzeDays: stoneAdvanceDay,
    stoneEntryCoins,
    stoneEntryLevel,
    stoneEntryBonus,
    bronzeFloorDaysAfterAdvance,
    bronzeMaxDaysAfterAdvance,
    bronzeMaxTotalDays: bronzeMaxTotalDaysSnapshot > 0 ? bronzeMaxTotalDaysSnapshot : maxDays,
    bronzeMaxLevel: bronzeMaxLevelSnapshot > 1 ? bronzeMaxLevelSnapshot : calculatePlayerLevel(totalXP),
    bronzeMaxBonus: bronzeMaxBonusSnapshot > 0 ? bronzeMaxBonusSnapshot : fallbackBonus,
    bronzeToIronDays,
    bronzeEntryCoins,
    bronzeEntryLevel,
    bronzeEntryBonus,
    ironFloorDaysAfterAdvance,
    ironMaxDaysAfterAdvance,
    ironMaxTotalDays: maxDays,
    ironMaxLevel: calculatePlayerLevel(totalXP),
    ironMaxBonus: fallbackBonus,
    coinsPerFocusHourBeforeBronze: baseMinRate * 60 * (1 + stoneEntryBonus),
    coinsPerFocusHourAfterBronze: baseMinRate * 60 * (1 + (bronzeMaxBonusSnapshot || fallbackBonus)),
    coinsPerFocusHourAfterIron: baseMinRate * 60 * (1 + fallbackBonus),
    bronzeTotalJobSeconds: bronzeJobSeconds,
    ironTotalJobSeconds: ironJobSeconds,
    stoneJobSeconds,
    landExpansionsAtMax: bronzeLandExpSnapshot || Math.max(0, civState.grid.chunks.length - INITIAL_CHUNK_COUNT),
    landExpansionsAtIronMax: Math.max(0, civState.grid.chunks.length - INITIAL_CHUNK_COUNT),
    stoneVillagersAtMax: getTotalVillagerCount(getStoneVillagers(), civState.founderRole, false),
    bronzeVillagersAtMax: getBronzeVillagers().length,
    ironVillagersAtMax: getIronVillagers().length,
    finalCoins: coins,
  };
}

// ---------------------------------------------------------------------------
// Print Catalog Summary + Simulation Tables
// ---------------------------------------------------------------------------

function main(): void {
  console.log('=== STONE AGE REFERENCE CHECK (PRODUCT_SPEC.md) ===');
  for (const def of STONE_AGE_BUILDING_DEFINITIONS) {
    const limit = getBuildingPlacementLimit(def) ?? 1;
    const maxL = getEffectiveMaxLevel(def, 'STONE_AGE');
    console.log(
      `  ${def.id.padEnd(26)} | cap=${limit} | maxLv=${maxL} | maxSpend=${calculateTotalBuildingCoinsSpent(
        def,
        maxL
      )}`
    );
  }

  console.log('\n=== BRONZE AGE CATALOG COSTS ===');
  let totalFloorNet = 0;
  let totalMaxNetApprox = 0;
  let totalMaxNetExact = 0;
  let totalMaxGross = 0;
  let totalBonus = 0;
  let totalCells = 0;

  const avgSmithDiscount = Math.min(
    BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_CAP,
    3 * BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_RATE
  );
  const elderDiscountFactor = 1 - VILLAGER_ELDER_UPGRADE_DISCOUNT_CAP;

  for (const spec of PROPOSED_BRONZE_SPECS) {
    const def = spec.def;
    const effMaxLv = getEffectiveMaxLevel(def, 'BRONZE_AGE');
    let grossPerUnit = def.baseCost;
    let upNetPerUnitExact = 0;
    for (let lv = 1; lv < effMaxLv; lv += 1) {
      const uc = calculateUpgradeCost(def, lv);
      grossPerUnit += uc;
      upNetPerUnitExact += applyCostDiscount(uc, VILLAGER_ELDER_UPGRADE_DISCOUNT_CAP);
    }
    const netPerUnit =
      applyCostDiscount(def.baseCost, avgSmithDiscount) +
      (grossPerUnit - def.baseCost) * elderDiscountFactor;
    const netPerUnitExact =
      applyCostDiscount(def.baseCost, avgSmithDiscount) + upNetPerUnitExact;

    let floorPerUnit = def.baseCost;
    for (let lv = 1; lv < spec.floorMinLevel; lv += 1) {
      floorPerUnit += calculateUpgradeCost(def, lv);
    }
    const floorNetPerUnit =
      applyCostDiscount(def.baseCost, avgSmithDiscount) +
      (floorPerUnit - def.baseCost) * elderDiscountFactor;

    totalMaxGross += spec.buildLimit * grossPerUnit;
    totalMaxNetApprox += spec.buildLimit * netPerUnit;
    totalMaxNetExact += spec.buildLimit * netPerUnitExact;
    totalFloorNet += spec.floorMinCount * floorNetPerUnit;
    totalCells += spec.buildLimit * def.footprint.width * def.footprint.height;

    const rateMax = getBuildingCoinBonusRateAtLevel(def, effMaxLv) * spec.buildLimit;
    totalBonus += rateMax;

    console.log(
      `  ${def.id.padEnd(24)} | ${def.category.padEnd(14)} | ${def.footprint.width}x${def.footprint.height} | lim=${spec.buildLimit} | maxLv=${effMaxLv
        .toString()
        .padStart(2)} | base=${def.baseCost.toString().padStart(3)} | x${def.upgradeCostMultiplier.toFixed(
        2
      )} | gross1=${Math.round(grossPerUnit)
        .toString()
        .padStart(5)} | netAll=${Math.round(spec.buildLimit * netPerUnit)
        .toString()
        .padStart(5)} | bonus=${(rateMax * 100).toFixed(1)}%`
    );
  }
  console.log(
    `  TOTALS: cells=${totalCells}, buildingBonusMax=+${(totalBonus * 100).toFixed(
      1
    )}% (REAL_BRONZE_BUILDING_COIN_BONUS_CAP=+${(REAL_BRONZE_BUILDING_COIN_BONUS_CAP * 100).toFixed(
      1
    )}%), floorNet~=${Math.round(totalFloorNet)}, maxGross=${Math.round(
      totalMaxGross
    )}, maxNetExact=${totalMaxNetExact}, maxNet~=${Math.round(totalMaxNetApprox)}`
  );

  console.log(`\n=== BRONZE VILLAGER COSTS (n=0..${MAX_BRONZE_VILLAGERS - 1}) ===`);
  let bvTotal = 0;
  const bvCosts: number[] = [];
  for (let i = 0; i < MAX_BRONZE_VILLAGERS; i += 1) {
    const c = getBronzeVillagerRecruitCost(i);
    bvCosts.push(c);
    bvTotal += c;
  }
  console.log(
    `  Costs: [${bvCosts.join(', ')}] -> Total ${MAX_BRONZE_VILLAGERS} Bronze = ${bvTotal} Coins`
  );

  console.log('\n=== PROGRESSION SIMULATION (100% completion rate, with Daily/Weekly Quests) ===');
  const profiles: Array<readonly [string, readonly number[], number]> = [
    ['1h/d [60]', [60], 220],
    ['1.5h/d [45,45]', [45, 45], 200],
    ['2h/d [60,60]', [60, 60], 180],
    ['2h/d [120]', [120], 180],
    ['3h/d [45,45,45,45]', [45, 45, 45, 45], 160],
    ['3h/d [60,60,60]', [60, 60, 60], 150],
    ['3h/d [180]', [180], 150],
  ];

  const rows100 = profiles.map(([label, sess, maxD]) =>
    runProfileSimulation(label, sess, { completionRate: 1.0, maxDays: maxD })
  );

  for (const r of rows100) {
    const dailyFocusSec = r.sessions.reduce((a, b) => a + b, 0) * 60;
    const jobDaysSeq = r.bronzeTotalJobSeconds / dailyFocusSec;
    const jobDaysPar3 = r.bronzeTotalJobSeconds / (dailyFocusSec * 3.0);
    console.log(
      `${r.label.padEnd(20)} | S->B=${r.stoneToBronzeDays}d (Lv.${r.stoneEntryLevel}, +${Math.round(
        r.stoneEntryBonus * 100
      )}%) | Floor=+${r.bronzeFloorDaysAfterAdvance}d | Max=+${
        r.bronzeMaxDaysAfterAdvance
      }d (Total ${r.bronzeMaxTotalDays}d, Lv.${r.bronzeMaxLevel}, +${Math.round(
        r.bronzeMaxBonus * 100
      )}%) | C/hr: ${r.coinsPerFocusHourBeforeBronze.toFixed(
        0
      )} -> ${r.coinsPerFocusHourAfterBronze.toFixed(0)} | BronzeJobs=${(
        r.bronzeTotalJobSeconds / 3600
      ).toFixed(1)}h (seq=${jobDaysSeq.toFixed(1)}d, 3xCrew=${jobDaysPar3.toFixed(1)}d) | Exp=${
        r.landExpansionsAtMax
      }`
    );
  }

  console.log('\n=== REALISTIC SENSITIVITY CHECK (90% session completion rate, with Quests) ===');
  const rows90 = profiles.map(([label, sess, maxD]) =>
    runProfileSimulation(`${label} @90%`, sess, { completionRate: 0.9, maxDays: maxD })
  );
  for (const r of rows90) {
    console.log(
      `${r.label.padEnd(24)} | S->B=${r.stoneToBronzeDays}d | Floor=+${r.bronzeFloorDaysAfterAdvance}d | Max=+${r.bronzeMaxDaysAfterAdvance}d (Total ${r.bronzeMaxTotalDays}d, Lv.${r.bronzeMaxLevel})`
    );
  }

  console.log('\n=== SENSITIVITY CHECK (100% completion, Focus-only WITHOUT Quests) ===');
  const rowsNoQ = [
    ['1.5h/d [45,45]', [45, 45], 240] as const,
    ['2h/d [60,60]', [60, 60], 200] as const,
    ['3h/d [60,60,60]', [60, 60, 60], 160] as const,
  ].map(([label, sess, maxD]) =>
    runProfileSimulation(`${label} (noQ)`, sess, {
      completionRate: 1.0,
      maxDays: maxD,
      includeQuests: false,
    })
  );
  for (const r of rowsNoQ) {
    console.log(
      `${r.label.padEnd(24)} | S->B=${r.stoneToBronzeDays}d | Floor=+${r.bronzeFloorDaysAfterAdvance}d | Max=+${r.bronzeMaxDaysAfterAdvance}d (Total ${r.bronzeMaxTotalDays}d, Lv.${r.bronzeMaxLevel})`
    );
  }

  console.log('\n=== TABLE (C): COINS / FOCUS HOUR BEFORE VS AFTER BRONZE ===');
  const modes: Array<
    readonly [string, 'COUNTDOWN' | 'STOPWATCH', number]
  > = [
    ['Stopwatch 25m (x1.0)', 'STOPWATCH', 25],
    ['Stopwatch 60m (x1.4)', 'STOPWATCH', 60],
    ['Countdown 25m (x1.0)', 'COUNTDOWN', 25],
    ['Countdown 45m (x1.2)', 'COUNTDOWN', 45],
    ['Countdown 60m (x1.4)', 'COUNTDOWN', 60],
    ['Countdown 120m (x1.8)', 'COUNTDOWN', 120],
    ['Countdown 180m (x2.5)', 'COUNTDOWN', 180],
  ];
  const tiers: Array<readonly [string, number]> = [
    ['StoneBase(0%)', 0.0],
    ['StoneEntry(+120%)', 1.2],
    ['StoneMax(+150%)', 1.5],
    ['BronzeOpt(+235%)', 2.35],
    ['BronzeCap(+250%)', 2.5],
  ];
  for (const [mLabel, mode, mins] of modes) {
    const vals = tiers.map(([, rate]) => {
      const res = rewardEngine.calculateReward({
        mode,
        status: 'COMPLETED',
        targetMinutes: mins,
        actualFocusMinutes: mins,
        coinBonuses: rate > 0 ? [{ id: 'c', source: 'BUILDING', rate }] : [],
      });
      const perHour = (res.coinsEarned / mins) * 60;
      return perHour.toFixed(1).padStart(6);
    });
    const mult = rewardEngine.calculateReward({
      mode,
      status: 'COMPLETED',
      targetMinutes: mins,
      actualFocusMinutes: mins,
    }).multiplier;
    const stoneMaxVal = Number(vals[2]);
    const bronzeOptVal = Number(vals[3]);
    const bronzeCapVal = Number(vals[4]);
    console.log(
      `  ${mLabel.replace(/\(x[0-9.]+\)/, `(x${mult.toFixed(1)})`).padEnd(22)} | ${vals.join(' | ')} | Opt/StoneMax=+${(
        ((bronzeOptVal - stoneMaxVal) / stoneMaxVal) *
        100
      ).toFixed(1)}% | Cap/StoneMax=+${(((bronzeCapVal - stoneMaxVal) / stoneMaxVal) * 100).toFixed(
        1
      )}%`
    );
  }

  console.log('\n=== TABLE (D): CONSTRUCTION FOCUS SECONDS & REAL DAYS BY CREW COUNT ===');
  const buildFullBronzeJobQueue = (masonCount: number, expansionCount: number): ConstructionJob[] => {
    const masonDiscount = Math.min(
      BRONZE_VILLAGER_MASON_TIME_DISCOUNT_CAP,
      masonCount * BRONZE_VILLAGER_MASON_TIME_DISCOUNT_RATE
    );
    const q: ConstructionJob[] = [];
    let idx = 1;
    for (const spec of PROPOSED_BRONZE_SPECS) {
      for (let c = 0; c < spec.buildLimit; c += 1) {
        const pDur = applyDurationDiscount(spec.placeJob.durationSeconds, masonDiscount);
        q.push({
          id: `bq_${idx++}`,
          kind: 'place',
          status: 'PENDING',
          definitionId: spec.def.id,
          buildingId: `bb_${idx}`,
          crewRequired: spec.placeJob.crew,
          totalSeconds: pDur,
          remainingSeconds: pDur,
          paidCoins: 0,
          createdAt: 0,
        });
        for (let lv = 1; lv < spec.def.maxLevel; lv += 1) {
          const uSpec = getUpgradeJobSpec(lv);
          const uDur = applyDurationDiscount(uSpec.durationSeconds, masonDiscount);
          q.push({
            id: `bq_${idx++}`,
            kind: 'upgrade',
            status: 'PENDING',
            definitionId: spec.def.id,
            buildingId: `bb_${idx}`,
            targetLevel: lv + 1,
            crewRequired: uSpec.crew,
            totalSeconds: uDur,
            remainingSeconds: uDur,
            paidCoins: 0,
            createdAt: 0,
          });
        }
      }
    }
    for (let e = 0; e < expansionCount; e += 1) {
      q.push({
        id: `bq_${idx++}`,
        kind: 'expand',
        status: 'PENDING',
        origin: { x: 100 + e * CHUNK_WIDTH, y: 0 },
        purchaseIndex: STONE_TO_BRONZE_ADVANCE_REQUIREMENTS.minLandExpansions + 1 + e,
        crewRequired: EXPAND_JOB_SPEC.crew,
        totalSeconds: EXPAND_JOB_SPEC.durationSeconds,
        remainingSeconds: EXPAND_JOB_SPEC.durationSeconds,
        paidCoins: 0,
        createdAt: 0,
      });
    }
    return q;
  };

  const simulateQueueDrainSeconds = (masonCount: number, crewCount: number, expansionCount: number): {
    totalJobSeconds: number;
    wallFocusSeconds: number;
  } => {
    const rawQueue = buildFullBronzeJobQueue(masonCount, expansionCount);
    const totalJobSeconds = rawQueue.reduce((sum, j) => sum + j.totalSeconds, 0);
    let state: AdvanceableCivilizationState = {
      schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
      era: 'BRONZE_AGE',
      grid: new GridMap().toSnapshot(),
      buildings: [],
      villagers: Array.from({ length: Math.max(0, crewCount - 1) }, (_, i) => ({
        id: `sim_v_${i}`,
        era: 'STONE_AGE' as const,
        role: 'crafter' as VillagerRole,
        recruitedAt: 0,
      })),
      founderRole: 'crafter',
      jobs: assignJobsFifo(rawQueue, crewCount).jobs,
      lastUpdated: 0,
    };
    let wallFocusSeconds = 0;
    while ((state.jobs?.length ?? 0) > 0) {
      const active = (state.jobs ?? []).filter((j) => j.status === 'ACTIVE');
      if (active.length === 0) break;
      const step = Math.min(...active.map((j) => j.remainingSeconds));
      const next = advanceJobs(state, step);
      wallFocusSeconds += step;
      state = {
        ...state,
        grid: next.grid,
        buildings: next.buildings,
        jobs: next.jobs,
      };
    }
    return { totalJobSeconds, wallFocusSeconds };
  };

  for (const [masonLabel, mCount] of [
    ['Mason=0 (0%)', 0],
    ['Mason=3 (-15%)', 3],
    ['Mason=4 (-20%)', 4],
  ] as const) {
    const qBase = buildFullBronzeJobQueue(mCount, 7); // 7 typical Bronze expansions (from 3 to 10)
    const totSec = qBase.reduce((s, j) => s + j.totalSeconds, 0);
    const placeCount = qBase.filter((j) => j.kind === 'place').length;
    const upgradeCount = qBase.filter((j) => j.kind === 'upgrade').length;
    const expandCount = qBase.filter((j) => j.kind === 'expand').length;
    console.log(
      `  ${masonLabel.padEnd(16)} | TotalJobSec=${totSec}s (${(totSec / 3600).toFixed(2)}h, inc. ${placeCount} place + ${upgradeCount} upgrades + ${expandCount} exp)`
    );
    for (const crew of [4, 6, 8, 10, 14, 21]) {
      const res = simulateQueueDrainSeconds(mCount, crew, 7);
      const h = res.wallFocusSeconds / 3600;
      const effPar = res.totalJobSeconds / res.wallFocusSeconds;
      console.log(
        `    Crew=${String(crew).padStart(2)} (max ${Math.min(4, crew)} active) -> WallFocus=${res.wallFocusSeconds}s (${h.toFixed(
          2
        )}h, effPar=${effPar.toFixed(2)}x) | 1h/d=${(h / 1).toFixed(1)}d | 1.5h/d=${(
          h / 1.5
        ).toFixed(1)}d | 2h/d=${(h / 2).toFixed(1)}d | 3h/d=${(h / 3).toFixed(1)}d`
      );
    }
  }

  console.log('\n=== COMPACT EXPANSION SENSITIVITY (minimum practical chunks without <16 early trigger) ===');
  const rowsCompact = profiles.map(([label, sess, maxD]) =>
    runProfileSimulation(label, sess, {
      completionRate: 1.0,
      maxDays: maxD,
      compactExpansion: true,
      targetEndEra: 'BRONZE_AGE',
    })
  );
  for (let i = 0; i < rowsCompact.length; i += 1) {
    const r = rowsCompact[i];
    const b = rows100[i];
    console.log(
      `${r.label.padEnd(20)} | S->B=${r.stoneToBronzeDays}d (d=${r.stoneToBronzeDays - b.stoneToBronzeDays}) | Floor=+${r.bronzeFloorDaysAfterAdvance}d (d=${r.bronzeFloorDaysAfterAdvance - b.bronzeFloorDaysAfterAdvance}) | Max=+${r.bronzeMaxDaysAfterAdvance}d (d=${r.bronzeMaxDaysAfterAdvance - b.bronzeMaxDaysAfterAdvance}) | Exp=${r.landExpansionsAtMax} (vs ${b.landExpansionsAtMax})`
    );
  }

  // =========================================================================
  // IRON AGE DESIGN & FULL 3-ERA PROGRESSION (Stone -> Bronze -> Iron)
  // =========================================================================
  console.log('\n=== IRON AGE CATALOG COSTS & PAYBACK CHECK (at 378 base Coins/day) ===');
  let ironFloorNet = 0;
  let ironMaxGross = 0;
  let ironMaxNetExact = 0;
  let ironBonus = 0;
  let ironCells = 0;
  let ironPlaceSec = 0;
  let ironUpgradeSec = 0;
  const smithDisc20 = Math.min(
    BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_CAP,
    4 * BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_RATE
  );
  const REF_BASE_COINS_PER_DAY = 378;

  for (const spec of PROPOSED_IRON_SPECS) {
    const def = spec.def;
    const effMaxLv = getEffectiveMaxLevel(def, 'IRON_AGE');
    let grossPerUnit = def.baseCost;
    let upNetPerUnitExact = 0;
    let upSecPerUnit = 0;
    for (let lv = 1; lv < effMaxLv; lv += 1) {
      const uc = calculateUpgradeCost(def, lv);
      grossPerUnit += uc;
      upNetPerUnitExact += applyCostDiscount(uc, VILLAGER_ELDER_UPGRADE_DISCOUNT_CAP);
      upSecPerUnit += getUpgradeJobSpec(lv).durationSeconds;
    }
    const netPerUnitExact = applyCostDiscount(def.baseCost, smithDisc20) + upNetPerUnitExact;
    let floorPerUnit = def.baseCost;
    let floorUpNet = 0;
    for (let lv = 1; lv < spec.floorMinLevel; lv += 1) {
      const uc = calculateUpgradeCost(def, lv);
      floorPerUnit += uc;
      floorUpNet += applyCostDiscount(uc, VILLAGER_ELDER_UPGRADE_DISCOUNT_CAP);
    }
    const floorNetPerUnit = applyCostDiscount(def.baseCost, smithDisc20) + floorUpNet;

    ironMaxGross += spec.buildLimit * grossPerUnit;
    ironMaxNetExact += spec.buildLimit * netPerUnitExact;
    ironFloorNet += spec.floorMinCount * floorNetPerUnit;
    ironCells += spec.buildLimit * def.footprint.width * def.footprint.height;
    ironPlaceSec += spec.buildLimit * spec.placeJob.durationSeconds;
    ironUpgradeSec += spec.buildLimit * upSecPerUnit;

    const rateMax = getBuildingCoinBonusRateAtLevel(def, effMaxLv) * spec.buildLimit;
    ironBonus += rateMax;
    const lv1Rate = getBuildingCoinBonusRateAtLevel(def, 1);
    const lv1Payback = lv1Rate > 0 ? def.baseCost / (lv1Rate * REF_BASE_COINS_PER_DAY) : 0;
    const lvMaxCost = effMaxLv > 1 ? calculateUpgradeCost(def, effMaxLv - 1) : def.baseCost;
    const lvMaxPayback = lv1Rate > 0 ? lvMaxCost / (lv1Rate * REF_BASE_COINS_PER_DAY) : 0;

    console.log(
      `  ${def.id.padEnd(24)} | ${def.footprint.width}x${def.footprint.height} | lim=${spec.buildLimit} | maxLv=${String(
        effMaxLv
      ).padStart(2)} | base=${String(def.baseCost).padStart(3)} | x${def.upgradeCostMultiplier.toFixed(
        2
      )} | gross1=${String(grossPerUnit).padStart(5)} | netAll=${String(
        spec.buildLimit * netPerUnitExact
      ).padStart(5)} | bonus=+${(rateMax * 100).toFixed(1)}% | lv1Pay=${lv1Payback.toFixed(
        1
      )}d | lvMaxPay=${lvMaxPayback.toFixed(1)}d`
    );
  }
  console.log(
    `  IRON TOTALS: cells=${ironCells}, buildingBonus=+${(ironBonus * 100).toFixed(
      1
    )}%, floorNet=${ironFloorNet}, maxGross=${ironMaxGross}, maxNetExact=${ironMaxNetExact}, placeSec=${ironPlaceSec}s, upSec=${ironUpgradeSec}s`
  );

  console.log(`\n=== IRON VILLAGER COSTS (n=0..${MAX_IRON_VILLAGERS - 1}) ===`);
  let ivTotalGross = 0;
  let ivTotalNet20 = 0;
  const ivCosts: number[] = [];
  for (let i = 0; i < MAX_IRON_VILLAGERS; i += 1) {
    const c = getIronVillagerRecruitCost(i);
    ivCosts.push(c);
    ivTotalGross += c;
    ivTotalNet20 += applyCostDiscount(c, IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_CAP);
  }
  const broker10Payback = ivCosts[9] / (IRON_VILLAGER_BROKER_COIN_BONUS_RATE * REF_BASE_COINS_PER_DAY);
  console.log(
    `  Costs: [${ivCosts.join(', ')}] -> Gross=${ivTotalGross}, Net@-20%=${ivTotalNet20}, 10th Broker payback=${broker10Payback.toFixed(
      1
    )}d`
  );

  console.log('\n=== 3-ERA GRID PACKING CHECK (Stone + Bronze + Iron) ===');
  const allThreeItems: Array<{ id: string; w: number; h: number; area: number }> = [];
  for (const def of [
    ...STONE_AGE_BUILDING_DEFINITIONS,
    ...BRONZE_AGE_BUILDING_DEFINITIONS,
    ...IRON_AGE_BUILDING_DEFINITIONS,
  ]) {
    const lim = getBuildingPlacementLimit(def) ?? 1;
    for (let i = 0; i < lim; i += 1) {
      allThreeItems.push({
        id: `${def.id}_${i + 1}`,
        w: def.footprint.width,
        h: def.footprint.height,
        area: def.footprint.width * def.footprint.height,
      });
    }
  }
  const total3Cells = allThreeItems.reduce((s, x) => s + x.area, 0);
  const theo3Exp = Math.ceil((total3Cells - INITIAL_TOTAL_CELLS) / (CHUNK_WIDTH * CHUNK_HEIGHT));
  const sorted3 = [...allThreeItems].sort(
    (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.area - a.area || b.h - a.h
  );
  for (let exp = theo3Exp; exp <= theo3Exp + 4; exp += 1) {
    const gm = new GridMap();
    for (let i = 0; i < exp; i += 1) {
      const slots = gm.getAvailableExpansionSlots().sort((a, b) => {
        const aIn = a.x >= 0 && a.x <= 16 && a.y >= 0 && a.y <= 16 ? 0 : 1;
        const bIn = b.x >= 0 && b.x <= 16 && b.y >= 0 && b.y <= 16 ? 0 : 1;
        if (aIn !== bIn) return aIn - bIn;
        return (
          Math.max(Math.abs(a.x - 4), Math.abs(a.y - 4)) -
            Math.max(Math.abs(b.x - 4), Math.abs(b.y - 4)) ||
          a.y - b.y ||
          a.x - b.x
        );
      });
      if (slots.length === 0) break;
      gm.expandChunk(slots[0]);
    }
    let ok = true;
    for (const item of sorted3) {
      const pos = findCompactPlacement(gm, { width: item.w, height: item.h });
      if (!pos) {
        ok = false;
        break;
      }
      gm.placeBuilding(item.id, pos, { width: item.w, height: item.h });
    }
    const empty = gm.getEmptyCellCount();
    const unlocked = gm.getUnlockedCellCount();
    console.log(
      `  Expansions=${exp} (${gm.getUnlockedChunkCount()} chunks, ${unlocked} cells): ok=${ok}, occupied=${total3Cells}, empty=${empty} (${(
        (empty / unlocked) *
        100
      ).toFixed(2)}%)`
    );
  }

  console.log('\n=== STONE -> BRONZE -> IRON PROGRESSION (100% completion, with Quests) ===');
  const ironProfiles: Array<readonly [string, readonly number[], number]> = [
    ['1h/d [60]', [60], 450],
    ['1.5h/d [45,45]', [45, 45], 380],
    ['2h/d [60,60]', [60, 60], 300],
    ['3h/d [60,60,60]', [60, 60, 60], 240],
    ['4h/d [60,60,60,60]', [60, 60, 60, 60], 200],
  ];
  const ironRows100 = ironProfiles.map(([label, sess, maxD]) =>
    runProfileSimulation(label, sess, { completionRate: 1.0, maxDays: maxD, targetEndEra: 'IRON_AGE' })
  );
  for (const r of ironRows100) {
    console.log(
      `${r.label.padEnd(20)} | S->B=${r.stoneToBronzeDays}d | B->I=${r.bronzeToIronDays}d (Lv.${r.bronzeEntryLevel}, +${Math.round(
        r.bronzeEntryBonus * 100
      )}%) | IronFloor=+${r.ironFloorDaysAfterAdvance}d | IronMax=+${r.ironMaxDaysAfterAdvance}d (Total ${
        r.ironMaxTotalDays
      }d, Lv.${r.ironMaxLevel}, +${Math.round(r.ironMaxBonus * 100)}%) | C/hr=${r.coinsPerFocusHourAfterBronze.toFixed(
        0
      )}->${r.coinsPerFocusHourAfterIron.toFixed(0)} | Exp=${r.landExpansionsAtIronMax}`
    );
  }

  console.log('\n=== IRON SENSITIVITY: 90% COMPLETION & NO QUESTS ===');
  const ironRows90 = [
    ['1.5h/d [45,45] @90%', [45, 45], 420] as const,
    ['2h/d [60,60] @90%', [60, 60], 340] as const,
    ['3h/d [60,60,60] @90%', [60, 60, 60], 260] as const,
  ].map(([label, sess, maxD]) =>
    runProfileSimulation(label, sess, { completionRate: 0.9, maxDays: maxD, targetEndEra: 'IRON_AGE' })
  );
  const ironRowsNoQ = [
    ['2h/d [60,60] (noQ)', [60, 60], 340] as const,
    ['3h/d [60,60,60] (noQ)', [60, 60, 60], 260] as const,
  ].map(([label, sess, maxD]) =>
    runProfileSimulation(label, sess, {
      completionRate: 1.0,
      maxDays: maxD,
      includeQuests: false,
      targetEndEra: 'IRON_AGE',
    })
  );
  for (const r of [...ironRows90, ...ironRowsNoQ]) {
    console.log(
      `${r.label.padEnd(24)} | S->B=${r.stoneToBronzeDays}d | B->I=${r.bronzeToIronDays}d | IronFloor=+${r.ironFloorDaysAfterAdvance}d | IronMax=+${r.ironMaxDaysAfterAdvance}d (Total ${r.ironMaxTotalDays}d, Lv.${r.ironMaxLevel})`
    );
  }
}

main();
