import {
  CivilizationState,
  createInitialCivilizationState,
  validateCivilizationState,
  sanitizeCivilizationState,
} from '../core/civilization/civilizationState.ts';
import { GridMap } from '../core/civilization/gridMap.ts';
import { getBuildingDefinition, getPlacementStartLevel } from '../core/civilization/buildingCatalog.ts';
import { BuildingInstance, CivilizationEra } from '../core/civilization/buildingTypes.ts';
import { canPlaceAnotherBuildingOfCategory } from '../core/civilization/buildingUpgrade.ts';
import {
  BRONZE_TO_IRON_ADVANCE_REQUIREMENTS,
  STONE_TO_BRONZE_ADVANCE_REQUIREMENTS,
  evaluateEraAdvance,
  getEffectiveMaxLevel,
  getEraAdvanceRequirements,
  isEraImplemented,
} from '../core/civilization/eraRules.ts';
import {
  INITIAL_CHUNK_COUNT,
} from '../core/civilization/constants.ts';
import {
  ConstructionJob,
  assignJobsFifo,
  getTotalVillagerCount,
} from '../core/civilization/jobs.ts';
import { GridCoordinate, BuildingFootprint } from '../core/civilization/types.ts';
import {
  VILLAGE_CAVE_DEFINITION_ID,
  VILLAGE_DWELLING_DEFINITION_ID,
  VILLAGER_ERA_REGISTRY,
  Villager,
  assignStaggeredGraceOnEraAdvance,
  findDwellingForEra,
  getVillagerCapacityForEra,
  getVillagersForEra,
  normalizeRecruitedHistory,
  triggerDwellingElderTransitionIfReady,
} from '../core/civilization/villager.ts';
import {
  AnyVillagerRole,
  BRONZE_VILLAGER_ROLES,
  CLASSICAL_VILLAGER_ROLES,
  IRON_VILLAGER_ROLES,
  MEDIEVAL_VILLAGER_ROLES,
  RENAISSANCE_VILLAGER_ROLES,
  INDUSTRIAL_VILLAGER_ROLES,
  VILLAGER_ROLES,
  VILLAGER_ROLES_BY_ERA,
  VillagerRole,
  getVillagerRoleEra,
  isAnyVillagerRole,
} from '../ui/components/civilization/spriteRegistry.ts';
import { calculatePlayerLevel } from '../core/economy/levelSystem.ts';
import { PlayerEconomy } from '../types/economy.ts';
import { DailyStatRecord } from '../types/storageSchema.ts';
import { QuestPeriod, QuestProgress, QuestState } from '../types/quests.ts';
import {
  createInitialQuestState,
  deriveDeterministicSalt,
  getActiveQuestDefinitions,
  rolloverQuestState,
  sanitizeQuestState,
  selectQuestsForPeriod,
} from '../core/quests/questEngine.ts';
import {
  addDaysToDateKey,
  calculateCompletedLifetimeFocusMinutes,
  isValidDateKey,
  resolveRecordCompletedFocusMinutes,
} from '../core/stats/statsAggregator.ts';
import { getLocalDateKey } from '../core/utils/dateUtils.ts';
import { getLocalWeekStartKeyFromDateKey } from '../core/quests/questDates.ts';
import { FocusProfile } from '../types/profiles.ts';
import { UserSettings } from '../types/storageSchema.ts';
import { AwardState } from '../types/awards.ts';
import { ALL_AWARDS_CATALOG } from '../core/awards/awardsCatalog.ts';
import { sanitizeAwardState } from '../core/awards/awardsState.ts';
import { isEraUnlocked } from '../core/civilization/buildingTypes.ts';
import {
  DEV_PRESET_IDS,
  DevExportBundle,
  DevPresetId,
  DevTimeSpeed,
} from './devTypes.ts';

export function isStrictFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function isValidDevTimeSpeed(value: unknown): value is DevTimeSpeed {
  return value === 1 || value === 10 || value === 60 || value === 600;
}

export function isValidDevPresetId(value: unknown): value is DevPresetId {
  return typeof value === 'string' && (DEV_PRESET_IDS as readonly string[]).includes(value);
}

export function getMinimumXpForLevel(level: number): number {
  if (!isStrictFiniteNumber(level) || level < 1) {
    throw new Error('Invalid Player Level: expected finite number >= 1.');
  }
  const clamped = Math.max(1, Math.min(9999, Math.floor(level)));
  return ((clamped - 1) * clamped) / 2 * 100;
}

export function applyDevSetCoins(economy: PlayerEconomy, amount: number): PlayerEconomy {
  if (!isStrictFiniteNumber(amount) || amount < 0) {
    throw new Error('Invalid Coins amount: expected finite non-negative number.');
  }
  const safeAmount = Math.max(0, Math.min(999_999_999, Math.round(amount * 100) / 100));
  return {
    ...economy,
    focusCoins: safeAmount,
  };
}

export function applyDevSetLevel(economy: PlayerEconomy, level: number): PlayerEconomy {
  if (!isStrictFiniteNumber(level) || level < 1) {
    throw new Error('Invalid Player Level: expected finite number >= 1.');
  }
  const totalXP = getMinimumXpForLevel(level);
  return {
    ...economy,
    totalXP,
    level: calculatePlayerLevel(totalXP),
  };
}

export function applyDevSetTodayFocusMinutes(
  dailyStats: Record<string, DailyStatRecord>,
  minutes: number,
  nowMs: number = Date.now()
): Record<string, DailyStatRecord> {
  if (!isStrictFiniteNumber(minutes) || minutes < 0) {
    throw new Error('Invalid focus minutes: expected finite non-negative number.');
  }
  const safeNow = isStrictFiniteNumber(nowMs) ? nowMs : Date.now();
  const todayKey = getLocalDateKey(safeNow);
  const safeMinutes = Math.max(0, Math.min(1440, Math.floor(minutes)));
  const existing = dailyStats[todayKey] ?? {
    date: todayKey,
    totalFocusMinutes: 0,
    completedSessions: 0,
    abandonedSessions: 0,
    coinsEarned: 0,
    xpEarned: 0,
  };
  return {
    ...dailyStats,
    [todayKey]: {
      ...existing,
      date: todayKey,
      totalFocusMinutes: safeMinutes,
      completedFocusMinutes: safeMinutes,
      completedSessions:
        safeMinutes > 0 ? Math.max(1, existing.completedSessions) : existing.completedSessions,
    },
  };
}

export function applyDevAddCompletedFocusMinutes(
  dailyStats: Record<string, DailyStatRecord>,
  deltaMinutes: number,
  nowMs: number = Date.now()
): Record<string, DailyStatRecord> {
  if (!isStrictFiniteNumber(deltaMinutes) || deltaMinutes < 0) {
    throw new Error('Invalid focus minutes delta: expected finite non-negative number.');
  }
  const safeNow = isStrictFiniteNumber(nowMs) ? nowMs : Date.now();
  const todayKey = getLocalDateKey(safeNow);
  let remaining = Math.floor(deltaMinutes);
  const nextStats: Record<string, DailyStatRecord> = { ...dailyStats };

  for (let offset = 0; remaining > 0 && offset < 365; offset += 1) {
    const targetKey = offset === 0 ? todayKey : addDaysToDateKey(todayKey, -offset);
    if (!targetKey) break;
    const existing = nextStats[targetKey] ?? {
      date: targetKey,
      totalFocusMinutes: 0,
      completedFocusMinutes: 0,
      completedSessions: 0,
      abandonedSessions: 0,
      coinsEarned: 0,
      xpEarned: 0,
    };
    const existingCompleted = resolveRecordCompletedFocusMinutes(existing);
    const headroom = Math.max(0, 1440 - existingCompleted);
    if (headroom <= 0) continue;
    const addHere = Math.min(remaining, headroom);
    const nextCompleted = existingCompleted + addHere;
    nextStats[targetKey] = {
      ...existing,
      date: targetKey,
      totalFocusMinutes: Math.min(1440, Math.max(existing.totalFocusMinutes, nextCompleted)),
      completedFocusMinutes: nextCompleted,
      completedSessions: Math.max(1, existing.completedSessions),
    };
    remaining -= addHere;
  }

  return nextStats;
}

export function findFirstFreeFootprintSlot(
  gridMap: GridMap,
  footprint: BuildingFootprint
): GridCoordinate | null {
  const box = gridMap.getBoundingBox();
  for (let y = box.minY; y <= box.maxY - footprint.height + 1; y += 1) {
    for (let x = box.minX; x <= box.maxX - footprint.width + 1; x += 1) {
      if (gridMap.canPlaceBuilding({ x, y }, footprint).isValid) {
        return { x, y };
      }
    }
  }
  return null;
}

function removeExpandJobAtOrigin(
  jobs: readonly ConstructionJob[],
  origin: GridCoordinate
): ConstructionJob[] {
  return jobs.filter(
    (j) => !(j.kind === 'expand' && j.origin && j.origin.x === origin.x && j.origin.y === origin.y)
  );
}

function finalizeBuildingsAndJobs(
  civState: CivilizationState,
  gridMap: GridMap,
  buildings: BuildingInstance[],
  rawJobs: readonly ConstructionJob[],
  villagers: readonly Villager[],
  founderRole: VillagerRole | null | undefined,
  nowMs: number
): CivilizationState {
  const totalCrew = getTotalVillagerCount(villagers, founderRole);
  const scheduled = assignJobsFifo(rawJobs, totalCrew).jobs;
  const candidate: CivilizationState = {
    ...civState,
    grid: gridMap.toSnapshot(),
    buildings,
    villagers,
    founderRole: founderRole ?? null,
    jobs: scheduled,
    lastUpdated: nowMs,
  };
  const check = validateCivilizationState(candidate);
  if (!check.isValid) {
    throw new Error(`Invalid dev civilization transition: ${check.errors.join('; ')}`);
  }
  return candidate;
}

export function applyDevCompleteAllJobs(
  civState: CivilizationState,
  nowMs: number = Date.now()
): CivilizationState {
  const initialJobs = Array.isArray(civState.jobs) ? civState.jobs : [];
  if (initialJobs.length === 0) {
    return civState;
  }

  const gridMap = GridMap.fromSnapshot(civState.grid);
  const buildings = civState.buildings.map((b) => ({ ...b }));
  const era: CivilizationEra = civState.era;

  // Apply upgrades sequentially by targetLevel
  const upgradeJobs = initialJobs
    .filter((j) => j.kind === 'upgrade' && j.buildingId && typeof j.targetLevel === 'number')
    .sort((a, b) => (a.targetLevel ?? 0) - (b.targetLevel ?? 0));

  for (const job of upgradeJobs) {
    const idx = buildings.findIndex((b) => b.id === job.buildingId);
    if (idx !== -1 && typeof job.targetLevel === 'number') {
      const def = getBuildingDefinition(buildings[idx].definitionId);
      const maxLv = getEffectiveMaxLevel(def, era);
      buildings[idx] = {
        ...buildings[idx],
        level: Math.min(maxLv, Math.max(buildings[idx].level, job.targetLevel)),
      };
    }
  }

  // Apply expand jobs in dependency order (repeated passes for chained expansions)
  let pendingExpands = initialJobs.filter((j) => j.kind === 'expand' && j.origin);
  while (pendingExpands.length > 0) {
    let madeProgress = false;
    const nextPending: ConstructionJob[] = [];
    for (const job of pendingExpands) {
      if (job.origin && !gridMap.hasChunkAt(job.origin.x, job.origin.y)) {
        const res = gridMap.expandChunk(job.origin);
        if (res.success) {
          madeProgress = true;
          continue;
        }
      }
      if (job.origin && !gridMap.hasChunkAt(job.origin.x, job.origin.y)) {
        nextPending.push(job);
      }
    }
    pendingExpands = nextPending;
    if (!madeProgress) {
      break;
    }
  }

  // Place jobs simply clear from queue so existing level-1 buildings become active immediately.
  return finalizeBuildingsAndJobs(
    civState,
    gridMap,
    buildings,
    [],
    civState.villagers ?? [],
    civState.founderRole,
    nowMs
  );
}

export function applyDevUnlockLand(
  civState: CivilizationState,
  chunksToUnlock: number,
  nowMs: number = Date.now()
): CivilizationState {
  if (!isStrictFiniteNumber(chunksToUnlock) || chunksToUnlock < 1) {
    throw new Error('Invalid chunk count: expected finite number >= 1.');
  }
  const count = Math.max(1, Math.min(10, Math.floor(chunksToUnlock)));
  const gridMap = GridMap.fromSnapshot(civState.grid);
  let jobs = [...(civState.jobs ?? [])];

  for (let i = 0; i < count; i += 1) {
    const slots = gridMap.getAvailableExpansionSlots();
    if (slots.length === 0) break;
    const target = slots[0];
    const expanded = gridMap.expandChunk(target);
    if (expanded.success) {
      jobs = removeExpandJobAtOrigin(jobs, target);
    }
  }

  return finalizeBuildingsAndJobs(
    civState,
    gridMap,
    civState.buildings.map((b) => ({ ...b })),
    jobs,
    civState.villagers ?? [],
    civState.founderRole,
    nowMs
  );
}

function createUniqueBuildingId(buildings: readonly BuildingInstance[], definitionId: string, nowMs: number): string {
  let seq = buildings.length + 1;
  let candidate = `bld_dev_${definitionId}_${nowMs}_${seq}`;
  const used = new Set(buildings.map((b) => b.id));
  while (used.has(candidate)) {
    seq += 1;
    candidate = `bld_dev_${definitionId}_${nowMs}_${seq}`;
  }
  return candidate;
}

export function applyDevPlaceFreeBuilding(
  civState: CivilizationState,
  definitionId: string,
  nowMs: number = Date.now()
): CivilizationState {
  const def = getBuildingDefinition(definitionId);
  if (!def) {
    throw new Error(`Unknown building definition "${definitionId}".`);
  }

  const limitCheck = canPlaceAnotherBuildingOfCategory(def, civState.buildings, civState.era);
  if (!limitCheck.allowed) {
    throw new Error(
      `Build limit reached for ${def.name} (${limitCheck.currentCount}/${limitCheck.limit ?? '∞'}).`
    );
  }

  const gridMap = GridMap.fromSnapshot(civState.grid);
  let jobs = [...(civState.jobs ?? [])];
  let slot = findFirstFreeFootprintSlot(gridMap, def.footprint);

  for (let attempt = 0; attempt < 4 && !slot; attempt += 1) {
    const expSlots = gridMap.getAvailableExpansionSlots();
    if (expSlots.length === 0) break;
    const chosen = expSlots[0];
    if (gridMap.expandChunk(chosen).success) {
      jobs = removeExpandJobAtOrigin(jobs, chosen);
      slot = findFirstFreeFootprintSlot(gridMap, def.footprint);
    }
  }

  if (!slot) {
    throw new Error(`No free grid space available for ${def.name}.`);
  }

  const buildingId = createUniqueBuildingId(civState.buildings, def.id, nowMs);
  const placed = gridMap.placeBuilding(buildingId, slot, def.footprint);
  if (!placed.success) {
    throw new Error(`Failed to place ${def.name}: ${placed.reason ?? 'unknown error'}`);
  }

  const startLevel = getPlacementStartLevel(def, civState.era);
  const nextBuildings: BuildingInstance[] = [
    ...civState.buildings.map((b) => ({ ...b })),
    {
      id: buildingId,
      definitionId: def.id,
      position: slot,
      level: startLevel,
      placedAt: nowMs,
    },
  ];

  return finalizeBuildingsAndJobs(
    civState,
    gridMap,
    nextBuildings,
    jobs,
    civState.villagers ?? [],
    civState.founderRole,
    nowMs
  );
}

export function applyDevMaxBuildings(
  civState: CivilizationState,
  nowMs: number = Date.now()
): CivilizationState {
  const gridMap = GridMap.fromSnapshot(civState.grid);
  const nextBuildings = civState.buildings.map((b) => {
    const def = getBuildingDefinition(b.definitionId);
    const maxLevel = getEffectiveMaxLevel(def, civState.era);
    return {
      ...b,
      level: maxLevel,
    };
  });
  // Clear place & upgrade jobs so building levels & under-construction invariants remain valid
  const remainingExpandJobs = (civState.jobs ?? []).filter((j) => j.kind === 'expand');

  return finalizeBuildingsAndJobs(
    civState,
    gridMap,
    nextBuildings,
    remainingExpandJobs,
    civState.villagers ?? [],
    civState.founderRole,
    nowMs
  );
}

function resolveNeededDwellingLevelForEra(
  era: CivilizationEra,
  minCapacity: number,
  maxBuildingLevel: number
): number {
  const spec = VILLAGER_ERA_REGISTRY[era] ?? VILLAGER_ERA_REGISTRY.STONE_AGE!;
  const maxCheck = Math.min(maxBuildingLevel, spec.dwellingMaxLevel);
  for (let lv = spec.dwellingMinLevel; lv <= maxCheck; lv += 1) {
    if (getVillagerCapacityForEra({ definitionId: VILLAGE_DWELLING_DEFINITION_ID, level: lv }, era) >= minCapacity) {
      return lv;
    }
  }
  return maxCheck;
}

function ensureHousingBuildingWithCapacity(
  civState: CivilizationState,
  definitionId: string,
  minLevelNeeded: number,
  nowMs: number
): CivilizationState {
  const def = getBuildingDefinition(definitionId)!;
  const maxBuildingLevel = getEffectiveMaxLevel(def, civState.era);
  const neededLevel = Math.min(maxBuildingLevel, Math.max(1, minLevelNeeded));

  let working = civState;
  let existing = working.buildings.find((b) => b.definitionId === definitionId);
  if (!existing) {
    working = applyDevPlaceFreeBuilding(working, definitionId, nowMs);
    existing = working.buildings.find((b) => b.definitionId === definitionId)!;
  }

  const gridMap = GridMap.fromSnapshot(working.grid);
  const targetLevel = Math.min(maxBuildingLevel, Math.max(existing.level, neededLevel));
  const nextBuildings = working.buildings.map((b) =>
    b.id === existing!.id ? { ...b, level: targetLevel } : { ...b }
  );
  const nextJobs = (working.jobs ?? []).filter((j) => {
    if (j.buildingId !== existing!.id) return true;
    if (j.kind === 'place') return false;
    if (j.kind === 'upgrade' && typeof j.targetLevel === 'number' && j.targetLevel <= targetLevel) {
      return false;
    }
    return true;
  });

  return finalizeBuildingsAndJobs(
    working,
    gridMap,
    nextBuildings,
    nextJobs,
    working.villagers ?? [],
    working.founderRole,
    nowMs
  );
}

function ensureHousingBuildingForEra(
  civState: CivilizationState,
  era: CivilizationEra,
  minCapacity: number,
  nowMs: number
): CivilizationState {
  const def = getBuildingDefinition(VILLAGE_DWELLING_DEFINITION_ID)!;
  const maxBuildingLevel = getEffectiveMaxLevel(def, civState.era);
  const minLevelNeeded = resolveNeededDwellingLevelForEra(era, minCapacity, maxBuildingLevel);
  return ensureHousingBuildingWithCapacity(
    civState,
    VILLAGE_DWELLING_DEFINITION_ID,
    minLevelNeeded,
    nowMs
  );
}

export function applyDevRecruitFree(
  civState: CivilizationState,
  role: AnyVillagerRole,
  nowMs: number = Date.now()
): CivilizationState {
  const targetEra = getVillagerRoleEra(role);
  const spec = targetEra ? VILLAGER_ERA_REGISTRY[targetEra] : undefined;
  if (!isAnyVillagerRole(role) || !targetEra || !spec) {
    throw new Error(`Invalid villager role "${String(role)}".`);
  }
  if (!isEraUnlocked(civState.era, targetEra)) {
    throw new Error(`${targetEra} villagers require ${targetEra} or higher.`);
  }

  const allVillagers = [...(civState.villagers ?? [])];
  const eraVillagers = getVillagersForEra(allVillagers, targetEra);
  const maxEraCapacity = getVillagerCapacityForEra(
    { definitionId: VILLAGE_DWELLING_DEFINITION_ID, level: spec.dwellingMaxLevel },
    targetEra
  );
  if (eraVillagers.length >= maxEraCapacity) {
    throw new Error(`Max ${targetEra} dwelling capacity (${maxEraCapacity}) already reached.`);
  }
  if (spec.maxPerRole !== null) {
    const roleCount = eraVillagers.filter((v) => v.role === role).length;
    if (roleCount >= spec.maxPerRole) {
      throw new Error(`Max ${targetEra} role cap (${spec.maxPerRole}) already reached for ${role}.`);
    }
  }

  const dwelling = findDwellingForEra(civState.buildings, targetEra, civState.jobs);
  const needCap = eraVillagers.length + 1;
  const prepared =
    !dwelling || getVillagerCapacityForEra(dwelling, targetEra) < needCap
      ? ensureHousingBuildingForEra(civState, targetEra, needCap, nowMs)
      : civState;

  const idPrefix =
    targetEra === 'STONE_AGE'
      ? 'v_dev'
      : targetEra === 'BRONZE_AGE'
      ? 'bv_dev'
      : targetEra === 'IRON_AGE'
      ? 'iv_dev'
      : targetEra === 'CLASSICAL'
      ? 'cv_dev'
      : targetEra === 'MEDIEVAL'
      ? 'mv_dev'
      : 'rv_dev';
  const idSet = new Set(allVillagers.map((v) => v.id));
  let seq = eraVillagers.length + 1;
  let vId = `${idPrefix}_${nowMs}_${seq}`;
  while (idSet.has(vId)) {
    seq += 1;
    vId = `${idPrefix}_${nowMs}_${seq}`;
  }

  const nextVillagers: Villager[] = [
    ...allVillagers,
    {
      id: vId,
      era: targetEra,
      role,
      recruitedAt: nowMs,
    },
  ];

  const prevHistory = normalizeRecruitedHistory(prepared.recruitedHistory);
  const nextCivWithHistory: CivilizationState = {
    ...prepared,
    recruitedHistory: {
      ...prevHistory,
      [targetEra]: Math.max(prevHistory[targetEra] ?? 0, eraVillagers.length + 1),
    },
  };

  return finalizeBuildingsAndJobs(
    nextCivWithHistory,
    GridMap.fromSnapshot(prepared.grid),
    prepared.buildings.map((b) => ({ ...b })),
    prepared.jobs ?? [],
    nextVillagers,
    prepared.founderRole,
    nowMs
  );
}

export function applyDevFillAllRoles(
  civState: CivilizationState,
  nowMs: number = Date.now()
): CivilizationState {
  let working: CivilizationState = {
    ...civState,
    founderRole: civState.founderRole ?? 'crafter',
  };

  for (const role of VILLAGER_ROLES) {
    const stoneVillagers = getVillagersForEra(working.villagers, 'STONE_AGE');
    const hasRole =
      working.founderRole === role ||
      stoneVillagers.some((v) => v.role === role);
    if (!hasRole) {
      working = applyDevRecruitFree(working, role, nowMs);
    }
  }

  const otherEras = (Object.keys(VILLAGER_ROLES_BY_ERA) as CivilizationEra[]).filter(
    (era) => era !== 'STONE_AGE' && VILLAGER_ROLES_BY_ERA[era].length > 0
  );
  otherEras.forEach((era, idx) => {
    if (!isEraUnlocked(working.era, era)) return;
    for (const role of VILLAGER_ROLES_BY_ERA[era]) {
      const eraVillagers = getVillagersForEra(working.villagers, era);
      if (!eraVillagers.some((v) => v.role === role)) {
        working = applyDevRecruitFree(working, role, nowMs + (idx + 1) * 10);
      }
    }
  });

  return working;
}

export function applyDevMeetEraRequirements(params: {
  civ: CivilizationState;
  economy: PlayerEconomy;
  dailyStats: Record<string, DailyStatRecord>;
  targetEra?: 'BRONZE_AGE' | 'IRON_AGE' | 'CLASSICAL' | 'MEDIEVAL' | 'RENAISSANCE' | 'INDUSTRIAL';
  nowMs?: number;
}): {
  civ: CivilizationState;
  economy: PlayerEconomy;
  dailyStats: Record<string, DailyStatRecord>;
} {
  const nowMs = params.nowMs ?? Date.now();
  const targetEra = params.targetEra ?? 'BRONZE_AGE';
  const stayEra: CivilizationEra =
    targetEra === 'INDUSTRIAL'
      ? 'RENAISSANCE'
      : targetEra === 'RENAISSANCE'
      ? 'MEDIEVAL'
      : targetEra === 'MEDIEVAL'
      ? 'CLASSICAL'
      : targetEra === 'CLASSICAL'
      ? 'IRON_AGE'
      : targetEra === 'IRON_AGE'
      ? 'BRONZE_AGE'
      : 'STONE_AGE';
  const reqs =
    getEraAdvanceRequirements(stayEra) ??
    (targetEra === 'IRON_AGE'
      ? BRONZE_TO_IRON_ADVANCE_REQUIREMENTS
      : STONE_TO_BRONZE_ADVANCE_REQUIREMENTS);

  let working = applyDevCompleteAllJobs(
    {
      ...params.civ,
      era: stayEra,
    },
    nowMs
  );

  // 1. Ensure required land expansions (when applicable)
  if (reqs.minLandExpansions > 0) {
    const requiredChunks = INITIAL_CHUNK_COUNT + reqs.minLandExpansions;
    if (working.grid.chunks.length < requiredChunks) {
      working = applyDevUnlockLand(
        working,
        requiredChunks - working.grid.chunks.length,
        nowMs
      );
    }
  }

  // Ensure Stone Rock Shelter exists when meeting villager requirements in Bronze -> Iron
  if (
    targetEra === 'IRON_AGE' &&
    reqs.villagerRequirements.length > 0 &&
    !working.buildings.some((b) => b.definitionId === VILLAGE_CAVE_DEFINITION_ID)
  ) {
    working = applyDevPlaceFreeBuilding(working, VILLAGE_CAVE_DEFINITION_ID, nowMs);
  }

  // 2. Ensure all required buildings exist and meet minLevel floors
  for (const bReq of reqs.buildingRequirements) {
    let currentCount = working.buildings.filter(
      (b) => b.definitionId === bReq.definitionId
    ).length;
    while (currentCount < bReq.minCount) {
      working = applyDevPlaceFreeBuilding(working, bReq.definitionId, nowMs);
      currentCount += 1;
    }
    const gridMap = GridMap.fromSnapshot(working.grid);
    const updatedBuildings = working.buildings.map((b) => {
      if (b.definitionId !== bReq.definitionId) return { ...b };
      const def = getBuildingDefinition(b.definitionId);
      const maxLv = getEffectiveMaxLevel(def, working.era);
      return {
        ...b,
        level: Math.min(maxLv, Math.max(b.level, bReq.minLevel)),
      };
    });
    working = finalizeBuildingsAndJobs(
      working,
      gridMap,
      updatedBuildings,
      working.jobs ?? [],
      working.villagers ?? [],
      working.founderRole,
      nowMs
    );
  }

  // 3. Ensure all required villager roles exist (when required by Era rules)
  if (reqs.villagerRequirements.length > 0) {
    working = applyDevFillAllRoles(working, nowMs);
  }

  // 4. Ensure Player Level & Coins requirements
  const nextTotalXp =
    reqs.minPlayerLevel > 1
      ? Math.max(params.economy.totalXP, getMinimumXpForLevel(reqs.minPlayerLevel))
      : params.economy.totalXP;
  const nextEconomy: PlayerEconomy = {
    ...params.economy,
    focusCoins: Math.max(params.economy.focusCoins, reqs.feeCoins),
    totalXP: nextTotalXp,
    level: calculatePlayerLevel(nextTotalXp),
  };

  // 5. Ensure Lifetime Focus Minutes requirement
  let nextDailyStats = { ...params.dailyStats };
  const currentLifetime = calculateCompletedLifetimeFocusMinutes(nextDailyStats);
  if (currentLifetime < reqs.minTotalFocusMinutes) {
    const deficit = reqs.minTotalFocusMinutes - currentLifetime;
    const todayKey = getLocalDateKey(nowMs);
    const existing = nextDailyStats[todayKey] ?? {
      date: todayKey,
      totalFocusMinutes: 0,
      completedFocusMinutes: 0,
      completedSessions: 0,
      abandonedSessions: 0,
      coinsEarned: 0,
      xpEarned: 0,
    };
    nextDailyStats[todayKey] = {
      ...existing,
      date: todayKey,
      totalFocusMinutes: existing.totalFocusMinutes + deficit,
      completedFocusMinutes: resolveRecordCompletedFocusMinutes(existing) + deficit,
      completedSessions: Math.max(1, existing.completedSessions),
    };
  }

  return {
    civ: working,
    economy: nextEconomy,
    dailyStats: nextDailyStats,
  };
}

export function buildEraEvaluationSummary(
  civ: CivilizationState,
  economy: PlayerEconomy,
  dailyStats: Record<string, DailyStatRecord>
) {
  return evaluateEraAdvance({
    era: civ.era,
    buildings: civ.buildings,
    villagers: civ.villagers,
    jobs: civ.jobs,
    founderRole: civ.founderRole,
    landExpansions: Math.max(0, civ.grid.chunks.length - INITIAL_CHUNK_COUNT),
    playerLevel: calculatePlayerLevel(economy.totalXP),
    totalFocusMinutes: calculateCompletedLifetimeFocusMinutes(dailyStats),
    coins: economy.focusCoins,
  });
}

export function applyDevCompleteAllQuests(
  questState: QuestState,
  nowMs: number = Date.now()
): QuestState {
  const rolled = rolloverQuestState(questState, nowMs);

  const daily: Record<string, QuestProgress> = {};
  for (const def of getActiveQuestDefinitions('DAILY', rolled)) {
    const prev = rolled.daily[def.id];
    daily[def.id] = {
      questId: def.id,
      period: 'DAILY',
      progress: def.target,
      target: def.target,
      completed: true,
      claimed: prev?.claimed ?? false,
      claimedAt: prev?.claimedAt ?? null,
    };
  }

  const weekly: Record<string, QuestProgress> = {};
  for (const def of getActiveQuestDefinitions('WEEKLY', rolled)) {
    const prev = rolled.weekly[def.id];
    weekly[def.id] = {
      questId: def.id,
      period: 'WEEKLY',
      progress: def.target,
      target: def.target,
      completed: true,
      claimed: prev?.claimed ?? false,
      claimedAt: prev?.claimedAt ?? null,
    };
  }

  return {
    ...rolled,
    daily,
    weekly,
  };
}

export function applyDevRolloverQuests(
  questState: QuestState,
  period: QuestPeriod,
  nowMs: number = Date.now()
): QuestState {
  const rolled = rolloverQuestState(questState, nowMs);
  const nextSalt = deriveDeterministicSalt(`${rolled.salt}:dev:${nowMs}:${period}`);

  if (period === 'DAILY') {
    const prevIds = Object.keys(rolled.daily);
    const chosen = selectQuestsForPeriod('DAILY', rolled.dailyDateKey, nextSalt, prevIds);
    const daily: Record<string, QuestProgress> = {};
    for (const def of chosen) {
      daily[def.id] = {
        questId: def.id,
        period: 'DAILY',
        progress: 0,
        target: def.target,
        completed: false,
        claimed: false,
        claimedAt: null,
      };
    }
    return {
      ...rolled,
      salt: nextSalt,
      daily,
      dailyPreviousSelection: prevIds,
    };
  }

  const prevIds = Object.keys(rolled.weekly);
  const chosen = selectQuestsForPeriod('WEEKLY', rolled.weeklyStartKey, nextSalt, prevIds);
  const weekly: Record<string, QuestProgress> = {};
  for (const def of chosen) {
    weekly[def.id] = {
      questId: def.id,
      period: 'WEEKLY',
      progress: 0,
      target: def.target,
      completed: false,
      claimed: false,
      claimedAt: null,
    };
  }
  return {
    ...rolled,
    salt: nextSalt,
    weekly,
    weeklyPreviousSelection: prevIds,
    weeklyActiveDateKeys: [],
    weeklyDailyMinutes: {},
  };
}

export function applyDevFastForwardDays(params: {
  questState: QuestState;
  dailyStats: Record<string, DailyStatRecord>;
  days?: number;
  nowMs?: number;
}): {
  questState: QuestState;
  dailyStats: Record<string, DailyStatRecord>;
} {
  if (params.days !== undefined && (!isStrictFiniteNumber(params.days) || params.days < 1)) {
    throw new Error('Invalid fast-forward days: expected finite number >= 1.');
  }
  const days = Math.max(1, Math.min(30, Math.floor(params.days ?? 1)));
  const nowMs = isStrictFiniteNumber(params.nowMs) ? params.nowMs : Date.now();
  const baseQuests = sanitizeQuestState(params.questState, nowMs);

  const shiftedDailyKey =
    addDaysToDateKey(baseQuests.dailyDateKey, -days) ?? baseQuests.dailyDateKey;
  const shiftedWeeklyKey =
    addDaysToDateKey(baseQuests.weeklyStartKey, -days) ?? baseQuests.weeklyStartKey;
  const normalizedWeeklyKey = getLocalWeekStartKeyFromDateKey(shiftedWeeklyKey);

  const shiftedLastCompleted = baseQuests.streak.lastCompletedDateKey
    ? addDaysToDateKey(baseQuests.streak.lastCompletedDateKey, -days)
    : null;

  const shiftedWeeklyMinutes: Record<string, number> = {};
  for (const [k, v] of Object.entries(baseQuests.weeklyDailyMinutes ?? {})) {
    const shifted = addDaysToDateKey(k, -days);
    if (shifted && getLocalWeekStartKeyFromDateKey(shifted) === normalizedWeeklyKey) {
      shiftedWeeklyMinutes[shifted] = v;
    }
  }

  const shiftedActiveDateKeys = baseQuests.weeklyActiveDateKeys
    .map((k) => addDaysToDateKey(k, -days))
    .filter((k): k is string => Boolean(k && getLocalWeekStartKeyFromDateKey(k) === normalizedWeeklyKey));

  const shiftedState: QuestState = {
    ...baseQuests,
    dailyDateKey: shiftedDailyKey,
    weeklyStartKey: normalizedWeeklyKey,
    weeklyActiveDateKeys: shiftedActiveDateKeys,
    weeklyDailyMinutes: shiftedWeeklyMinutes,
    streak: {
      ...baseQuests.streak,
      lastCompletedDateKey: shiftedLastCompleted,
    },
  };

  const rolledQuests = rolloverQuestState(shiftedState, nowMs);

  const shiftedStats: Record<string, DailyStatRecord> = {};
  for (const [dateKey, rec] of Object.entries(params.dailyStats)) {
    if (!isValidDateKey(dateKey)) continue;
    const movedKey = addDaysToDateKey(dateKey, -days);
    if (movedKey) {
      shiftedStats[movedKey] = {
        ...rec,
        date: movedKey,
      };
    }
  }

  return {
    questState: rolledQuests,
    dailyStats: shiftedStats,
  };
}

export function buildDevSeedDemoState(nowMs: number = Date.now()): {
  economy: PlayerEconomy;
  civ: CivilizationState;
  questState: QuestState;
  dailyStats: Record<string, DailyStatRecord>;
} {
  let civ = createInitialCivilizationState();
  civ = applyDevUnlockLand(civ, 2, nowMs);
  civ = { ...civ, founderRole: 'crafter' };
  civ = applyDevPlaceFreeBuilding(civ, 'line_dwelling', nowMs);
  civ = applyDevRecruitFree(civ, 'elder', nowMs);
  civ = applyDevRecruitFree(civ, 'woodworker', nowMs);
  civ = applyDevRecruitFree(civ, 'crafter', nowMs);
  civ = applyDevPlaceFreeBuilding(civ, 'line_hearth', nowMs);
  civ = applyDevPlaceFreeBuilding(civ, 'line_wisdom', nowMs);
  civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', nowMs);
  civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', nowMs);

  // Add 1 active construction job so FocusSceneArea & Map both showcase live crew work
  const gridMap = GridMap.fromSnapshot(civ.grid);
  const monumentDef = getBuildingDefinition('line_monument')!;
  const monumentSlot = findFirstFreeFootprintSlot(gridMap, monumentDef.footprint);
  let upgradedFirstProvision = false;
  const demoBuildings = civ.buildings.map((b) => {
    if (b.definitionId === 'line_provisions' && !upgradedFirstProvision) {
      upgradedFirstProvision = true;
      return { ...b, level: 2 };
    }
    return { ...b };
  });
  const demoJobs: ConstructionJob[] = [];
  if (monumentSlot) {
    const monumentId = `bld_demo_monument_${nowMs}`;
    if (gridMap.placeBuilding(monumentId, monumentSlot, monumentDef.footprint).success) {
      demoBuildings.push({
        id: monumentId,
        definitionId: monumentDef.id,
        position: monumentSlot,
        level: 1,
        placedAt: nowMs,
      });
      demoJobs.push({
        id: `job_demo_place_${nowMs}`,
        kind: 'place',
        status: 'ACTIVE',
        definitionId: monumentDef.id,
        buildingId: monumentId,
        crewRequired: 1,
        totalSeconds: 1800,
        remainingSeconds: 1200,
        paidCoins: monumentDef.baseCost,
        createdAt: nowMs,
      });
    }
  }
  const wisdom = demoBuildings.find((b) => b.definitionId === 'line_wisdom');
  if (wisdom) {
    demoJobs.push({
      id: `job_demo_upgrade_${nowMs}`,
      kind: 'upgrade',
      status: 'ACTIVE',
      definitionId: wisdom.definitionId,
      buildingId: wisdom.id,
      targetLevel: 2,
      crewRequired: 1,
      totalSeconds: 600,
      remainingSeconds: 420,
      paidCoins: 36,
      createdAt: nowMs + 1,
    });
  }

  civ = finalizeBuildingsAndJobs(
    civ,
    gridMap,
    demoBuildings,
    demoJobs,
    civ.villagers ?? [],
    civ.founderRole,
    nowMs
  );

  const totalXP = 1600;
  const economy: PlayerEconomy = {
    focusCoins: 1850,
    totalXP,
    level: calculatePlayerLevel(totalXP),
  };

  const todayKey = getLocalDateKey(nowMs);
  const dailyStats: Record<string, DailyStatRecord> = {};
  for (let offset = -13; offset <= 0; offset += 1) {
    const key = addDaysToDateKey(todayKey, offset);
    if (!key) continue;
    const mins = offset === 0 ? 65 : 25 + (Math.abs(offset) % 4) * 15;
    dailyStats[key] = {
      date: key,
      totalFocusMinutes: mins,
      completedSessions: Math.max(1, Math.floor(mins / 25)),
      abandonedSessions: 0,
      coinsEarned: mins * 2,
      xpEarned: mins * 5,
    };
  }

  const baseQuests = createInitialQuestState(nowMs);
  const dailyEntries = { ...baseQuests.daily };
  const firstDailyId = Object.keys(dailyEntries)[0];
  if (firstDailyId) {
    dailyEntries[firstDailyId] = {
      ...dailyEntries[firstDailyId],
      progress: dailyEntries[firstDailyId].target,
      completed: true,
      claimed: false,
      claimedAt: null,
    };
  }

  const questState: QuestState = {
    ...baseQuests,
    daily: dailyEntries,
    streak: {
      currentDays: 4,
      longestDays: 4,
      lastCompletedDateKey: addDaysToDateKey(todayKey, -1) ?? todayKey,
    },
  };

  return {
    economy,
    civ: sanitizeCivilizationState(civ) ?? createInitialCivilizationState(),
    questState,
    dailyStats,
  };
}

export function applyDevUnlockAllAwards(
  current: AwardState | null | undefined,
  nowMs: number = Date.now(),
  era: CivilizationEra = 'STONE_AGE'
): AwardState {
  const safeNow = isStrictFiniteNumber(nowMs) && nowMs >= 0 ? Math.floor(nowMs) : Date.now();
  const base = sanitizeAwardState(current);
  const unlocked: AwardState['unlocked'] = {};
  for (const [awardId, tiers] of Object.entries(base.unlocked)) {
    unlocked[awardId] = { ...tiers };
  }

  for (const def of ALL_AWARDS_CATALOG) {
    if (!isEraUnlocked(era, def.availableFrom)) continue;
    if (!unlocked[def.id]) {
      unlocked[def.id] = {};
    }
    for (const tierSpec of def.tiers) {
      if (!isEraUnlocked(era, tierSpec.availableFrom)) continue;
      if (!unlocked[def.id][tierSpec.tier]) {
        unlocked[def.id][tierSpec.tier] = {
          unlockedAt: safeNow,
          seen: false,
        };
      }
    }
  }

  return {
    ...base,
    unlocked,
  };
}

export interface SanitizedImportPayload {
  readonly economy: PlayerEconomy;
  readonly civ: CivilizationState;
  readonly quests: QuestState;
  readonly awards?: AwardState;
  readonly dailyStats: Record<string, DailyStatRecord>;
  readonly profiles?: FocusProfile[];
  readonly activeProfileId?: string;
  readonly settings?: UserSettings;
}

function toSafeFiniteNonNegInt(raw: unknown): number {
  return isStrictFiniteNumber(raw) && raw >= 0 ? Math.floor(raw) : 0;
}

function toSafeFiniteNonNegNumber(raw: unknown): number {
  return isStrictFiniteNumber(raw) && raw >= 0 ? raw : 0;
}

export function sanitizeImportedBundle(
  rawInput: unknown,
  nowMs: number = Date.now()
): SanitizedImportPayload {
  const safeNow = isStrictFiniteNumber(nowMs) ? nowMs : Date.now();
  let parsed: unknown;
  if (typeof rawInput === 'string') {
    try {
      parsed = JSON.parse(rawInput);
    } catch {
      throw new Error('Invalid JSON syntax in import bundle.');
    }
  } else {
    parsed = rawInput;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid import bundle JSON.');
  }

  const rec = parsed as Partial<DevExportBundle>;

  const rawCiv = sanitizeCivilizationState(rec.civilization) ?? createInitialCivilizationState();
  const sanitizedCiv: CivilizationState = {
    ...rawCiv,
    era: isEraImplemented(rawCiv.era) ? rawCiv.era : 'STONE_AGE',
  };

  const sanitizedQuests = sanitizeQuestState(rec.quests, safeNow);

  const rawCoins = rec.economy?.focusCoins;
  const rawXp = rec.economy?.totalXP;
  const totalXP = toSafeFiniteNonNegNumber(rawXp);
  const economy: PlayerEconomy = {
    focusCoins: Math.min(999_999_999, toSafeFiniteNonNegNumber(rawCoins)),
    totalXP,
    level: calculatePlayerLevel(totalXP),
  };

  const cleanStats: Record<string, DailyStatRecord> = {};
  if (rec.dailyStats && typeof rec.dailyStats === 'object' && !Array.isArray(rec.dailyStats)) {
    for (const [k, v] of Object.entries(rec.dailyStats)) {
      if (!isValidDateKey(k) || !v || typeof v !== 'object' || Array.isArray(v)) continue;
      const statRec = v as Partial<DailyStatRecord>;
      cleanStats[k] = {
        date: k,
        totalFocusMinutes: Math.min(1440, toSafeFiniteNonNegInt(statRec.totalFocusMinutes)),
        ...(statRec.completedFocusMinutes !== undefined
          ? {
              completedFocusMinutes: Math.min(
                1440,
                toSafeFiniteNonNegInt(statRec.completedFocusMinutes)
              ),
            }
          : {}),
        completedSessions: toSafeFiniteNonNegInt(statRec.completedSessions),
        abandonedSessions: toSafeFiniteNonNegInt(statRec.abandonedSessions),
        coinsEarned: toSafeFiniteNonNegNumber(statRec.coinsEarned),
        xpEarned: toSafeFiniteNonNegNumber(statRec.xpEarned),
      };
    }
  }

  let cleanProfiles: FocusProfile[] | undefined;
  if (Array.isArray(rec.profiles)) {
    const seenIds = new Set<string>();
    const valid: FocusProfile[] = [];
    for (const item of rec.profiles) {
      if (!item || typeof item !== 'object') continue;
      const p = item as Partial<FocusProfile>;
      if (typeof p.id !== 'string' || p.id.trim().length === 0 || seenIds.has(p.id)) continue;
      seenIds.add(p.id);
      const name = typeof p.name === 'string' && p.name.trim().length > 0 ? p.name.trim() : p.id;
      const allowedDomains = Array.isArray(p.allowedDomains)
        ? p.allowedDomains.filter((d): d is string => typeof d === 'string' && d.trim().length > 0)
        : [];
      valid.push({
        id: p.id.trim(),
        name,
        allowedDomains,
        isDefault: Boolean(p.isDefault),
        createdAt: isStrictFiniteNumber(p.createdAt) ? p.createdAt : safeNow,
        updatedAt: isStrictFiniteNumber(p.updatedAt) ? p.updatedAt : safeNow,
      });
    }
    if (valid.length > 0) {
      cleanProfiles = valid;
    }
  }

  let cleanActiveProfileId: string | undefined;
  if (cleanProfiles && cleanProfiles.length > 0) {
    const wanted = typeof rec.activeProfileId === 'string' ? rec.activeProfileId.trim() : '';
    cleanActiveProfileId = cleanProfiles.some((p) => p.id === wanted)
      ? wanted
      : cleanProfiles[0].id;
  } else if (typeof rec.activeProfileId === 'string' && rec.activeProfileId.trim().length > 0) {
    cleanActiveProfileId = rec.activeProfileId.trim();
  }

  let cleanSettings: UserSettings | undefined;
  if (rec.settings && typeof rec.settings === 'object' && !Array.isArray(rec.settings)) {
    const s = rec.settings as Partial<UserSettings>;
    cleanSettings = {
      soundEnabled: false,
      notificationsEnabled:
        typeof s.notificationsEnabled === 'boolean' ? s.notificationsEnabled : true,
      ...(s.language === 'en' || s.language === 'vi' ? { language: s.language } : {}),
      ...(typeof s.chimeEnabled === 'boolean' ? { chimeEnabled: s.chimeEnabled } : {}),
      ...(typeof s.musicPlayerExpanded === 'boolean'
        ? { musicPlayerExpanded: s.musicPlayerExpanded }
        : {}),
    };
  }

  const sanitizedAwards =
    rec.awards !== undefined ? sanitizeAwardState(rec.awards) : undefined;

  return {
    economy,
    civ: sanitizedCiv,
    quests: sanitizedQuests,
    awards: sanitizedAwards,
    dailyStats: cleanStats,
    profiles: cleanProfiles,
    activeProfileId: cleanActiveProfileId,
    settings: cleanSettings,
  };
}

function buildDailyStatsSeries(
  nowMs: number,
  daysCount: number,
  minutesForOffset: (offset: number) => number
): Record<string, DailyStatRecord> {
  const todayKey = getLocalDateKey(nowMs);
  const dailyStats: Record<string, DailyStatRecord> = {};
  for (let offset = -(daysCount - 1); offset <= 0; offset += 1) {
    const key = addDaysToDateKey(todayKey, offset);
    if (!key) continue;
    const mins = Math.max(0, Math.floor(minutesForOffset(offset)));
    if (mins === 0) continue;
    dailyStats[key] = {
      date: key,
      totalFocusMinutes: mins,
      completedFocusMinutes: mins,
      completedSessions: Math.max(1, Math.floor(mins / 25)),
      abandonedSessions: 0,
      coinsEarned: Math.round(mins * 2),
      xpEarned: Math.round(mins * 5),
    };
  }
  return dailyStats;
}

export function buildDevPresetState(
  presetId: DevPresetId,
  nowMs: number = Date.now()
): {
  economy: PlayerEconomy;
  civ: CivilizationState;
  questState: QuestState;
  dailyStats: Record<string, DailyStatRecord>;
} {
  const safeNow = isStrictFiniteNumber(nowMs) ? nowMs : Date.now();
  const todayKey = getLocalDateKey(safeNow);

  if (presetId === 'newcomer') {
    return {
      economy: { focusCoins: 0, totalXP: 0, level: 1 },
      civ: createInitialCivilizationState(),
      questState: createInitialQuestState(safeNow),
      dailyStats: {},
    };
  }

  if (presetId === 'mid_stone') {
    let civ = createInitialCivilizationState();
    civ = applyDevUnlockLand(civ, 1, safeNow);
    civ = { ...civ, founderRole: 'crafter' };
    civ = applyDevPlaceFreeBuilding(civ, 'line_dwelling', safeNow);
    civ = applyDevRecruitFree(civ, 'elder', safeNow);
    civ = applyDevRecruitFree(civ, 'woodworker', safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_hearth', safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_wisdom', safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow);

    const gridMap = GridMap.fromSnapshot(civ.grid);
    const buildings = civ.buildings.map((b) =>
      b.definitionId === 'line_dwelling' ? { ...b, level: 2 } : { ...b }
    );
    const provisions = buildings.filter((b) => b.definitionId === 'line_provisions');
    const jobs: ConstructionJob[] = [];
    if (provisions[0]) {
      jobs.push({
        id: `job_preset_mid_up1_${safeNow}`,
        kind: 'upgrade',
        status: 'ACTIVE',
        definitionId: provisions[0].definitionId,
        buildingId: provisions[0].id,
        targetLevel: 2,
        crewRequired: 1,
        totalSeconds: 300,
        remainingSeconds: 180,
        paidCoins: 24,
        createdAt: safeNow,
      });
    }
    const expSlots = gridMap.getAvailableExpansionSlots();
    if (expSlots[0]) {
      jobs.push({
        id: `job_preset_mid_exp_${safeNow}`,
        kind: 'expand',
        status: 'PENDING',
        origin: expSlots[0],
        crewRequired: 2,
        totalSeconds: 3600,
        remainingSeconds: 3600,
        paidCoins: 30,
        createdAt: safeNow + 1,
      });
    }
    civ = finalizeBuildingsAndJobs(
      civ,
      gridMap,
      buildings,
      jobs,
      civ.villagers ?? [],
      civ.founderRole,
      safeNow
    );

    const totalXP = getMinimumXpForLevel(5);
    const dailyStats = buildDailyStatsSeries(safeNow, 7, (offset) =>
      offset === 0 ? 45 : 30 + (Math.abs(offset) % 3) * 15
    );
    const questState = createInitialQuestState(safeNow);
    return {
      economy: { focusCoins: 480, totalXP, level: calculatePlayerLevel(totalXP) },
      civ,
      questState,
      dailyStats,
    };
  }

  if (presetId === 'era_ready') {
    const dailyStats = buildDailyStatsSeries(safeNow, 14, (offset) =>
      offset === 0 ? 90 : 40 + (Math.abs(offset) % 3) * 15
    );
    let baseCiv = createInitialCivilizationState();
    baseCiv = applyDevUnlockLand(baseCiv, 1, safeNow);
    baseCiv = { ...baseCiv, founderRole: 'crafter' };
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_dwelling', safeNow);
    baseCiv = applyDevRecruitFree(baseCiv, 'elder', safeNow + 1);
    baseCiv = applyDevRecruitFree(baseCiv, 'woodworker', safeNow + 2);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_hearth', safeNow + 3);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_provisions', safeNow + 4);
    const eraResult = applyDevMeetEraRequirements({
      civ: baseCiv,
      economy: {
        focusCoins: 2500,
        totalXP: getMinimumXpForLevel(10),
        level: 10,
      },
      dailyStats,
      nowMs: safeNow,
    });
    const questState = applyDevCompleteAllQuests(createInitialQuestState(safeNow), safeNow);
    return {
      economy: eraResult.economy,
      civ: eraResult.civ,
      questState,
      dailyStats: eraResult.dailyStats,
    };
  }

  if (presetId === 'bronze_started') {
    const dailyStats = buildDailyStatsSeries(safeNow, 20, (offset) =>
      offset === 0 ? 100 : 65 + (Math.abs(offset) % 3) * 15
    );
    const lifetimeFocusMinutes = calculateCompletedLifetimeFocusMinutes(dailyStats);
    const graceAnchorMinutes = Math.max(0, lifetimeFocusMinutes - 180);

    let civ: CivilizationState = {
      ...createInitialCivilizationState(),
      era: 'STONE_AGE',
    };
    civ = applyDevUnlockLand(civ, 4, safeNow);
    civ = {
      ...civ,
      founderRole: 'crafter',
      founderRetired: false,
      founderLifecycle: { recruitedAtFocusMinutes: 0 },
    };
    civ = applyDevPlaceFreeBuilding(civ, 'line_dwelling', safeNow);
    const stoneRoles: VillagerRole[] = ['elder', 'woodworker', 'crafter', 'elder'];
    for (let i = 0; i < stoneRoles.length; i += 1) {
      civ = applyDevRecruitFree(civ, stoneRoles[i], safeNow + i);
    }
    civ = applyDevPlaceFreeBuilding(civ, 'line_hearth', safeNow + 10);
    civ = applyDevPlaceFreeBuilding(civ, 'line_wisdom', safeNow + 11);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow + 12);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow + 13);

    // Advance cleanly into BRONZE_AGE so Stone cohort + Founder sit in Elder Quarters (60..140m left)
    civ = assignStaggeredGraceOnEraAdvance(
      { ...civ, era: 'BRONZE_AGE' },
      'BRONZE_AGE',
      graceAnchorMinutes
    );

    civ = applyDevPlaceFreeBuilding(civ, 'line_survey', safeNow + 14);
    civ = applyDevPlaceFreeBuilding(civ, 'line_workshop', safeNow + 15);

    const gridMap = GridMap.fromSnapshot(civ.grid);
    const upgradedBuildings = civ.buildings.map((b) => {
      if (b.definitionId === 'line_dwelling') {
        return { ...b, level: 7 };
      }
      if (b.definitionId === 'line_provisions' || b.definitionId === 'line_wisdom') {
        return { ...b, level: 6 };
      }
      if (b.definitionId === 'line_hearth' || b.definitionId === 'line_workshop') {
        return { ...b, level: 2 };
      }
      return { ...b };
    });

    const bronzeVillagers: Villager[] = [
      { id: `bv_dev_smith_${safeNow}`, era: 'BRONZE_AGE', role: 'smith', recruitedAt: safeNow + 20, recruitedAtFocusMinutes: graceAnchorMinutes + 30 },
      { id: `bv_dev_merchant_${safeNow}`, era: 'BRONZE_AGE', role: 'merchant', recruitedAt: safeNow + 21, recruitedAtFocusMinutes: graceAnchorMinutes + 60 },
      { id: `bv_dev_mason_${safeNow}`, era: 'BRONZE_AGE', role: 'mason', recruitedAt: safeNow + 22, recruitedAtFocusMinutes: graceAnchorMinutes + 90 },
    ];

    const withBronze: CivilizationState = {
      ...civ,
      era: 'BRONZE_AGE',
      villagers: [...(civ.villagers ?? []), ...bronzeVillagers],
      recruitedHistory: {
        STONE_AGE: stoneRoles.length,
        BRONZE_AGE: bronzeVillagers.length,
        IRON_AGE: 0,
      },
    };

    const finalized = triggerDwellingElderTransitionIfReady(
      finalizeBuildingsAndJobs(
        withBronze,
        gridMap,
        upgradedBuildings,
        [],
        withBronze.villagers ?? [],
        withBronze.founderRole,
        safeNow
      ),
      graceAnchorMinutes
    ).state;

    const totalXP = getMinimumXpForLevel(15);
    return {
      economy: { focusCoins: 3500, totalXP, level: calculatePlayerLevel(totalXP) },
      civ: finalized,
      questState: createInitialQuestState(safeNow),
      dailyStats,
    };
  }

  if (presetId === 'iron_ready') {
    const dailyStats = buildDailyStatsSeries(safeNow, 30, (offset) =>
      offset === 0 ? 150 : 120 + (Math.abs(offset) % 3) * 15
    );
    let baseCiv: CivilizationState = {
      ...createInitialCivilizationState(),
      era: 'BRONZE_AGE',
      founderRole: 'crafter',
      founderRetired: true,
      founderLifecycle: {
        recruitedAtFocusMinutes: 0,
        graceStartedAtFocusMinutes: 480,
        retiresAtFocusMinutes: 900,
      },
      recruitedHistory: { STONE_AGE: 4, BRONZE_AGE: 3, IRON_AGE: 0 },
      eraAdvancedAtMinutes: { BRONZE_AGE: 480 },
    };
    baseCiv = applyDevUnlockLand(baseCiv, 3, safeNow);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_dwelling', safeNow);
    baseCiv = {
      ...baseCiv,
      buildings: baseCiv.buildings.map((b) =>
        b.definitionId === 'line_dwelling' ? { ...b, level: 7 } : b
      ),
    };
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_provisions', safeNow + 1);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_workshop', safeNow + 2);
    for (let i = 0; i < BRONZE_VILLAGER_ROLES.length; i += 1) {
      baseCiv = applyDevRecruitFree(baseCiv, BRONZE_VILLAGER_ROLES[i], safeNow + 10 + i);
    }
    const eraResult = applyDevMeetEraRequirements({
      civ: baseCiv,
      economy: {
        focusCoins: 12500,
        totalXP: getMinimumXpForLevel(28),
        level: 28,
      },
      dailyStats,
      targetEra: 'IRON_AGE',
      nowMs: safeNow,
    });
    const questState = applyDevCompleteAllQuests(createInitialQuestState(safeNow), safeNow);
    return {
      economy: eraResult.economy,
      civ: eraResult.civ,
      questState,
      dailyStats: eraResult.dailyStats,
    };
  }

  if (presetId === 'iron_started') {
    const dailyStats = buildDailyStatsSeries(safeNow, 30, (offset) =>
      offset === 0 ? 150 : 120 + (Math.abs(offset) % 3) * 15
    );
    const lifetimeFocusMinutes = calculateCompletedLifetimeFocusMinutes(dailyStats);
    const ironGraceAnchor = Math.max(0, lifetimeFocusMinutes - 180);

    let civ: CivilizationState = {
      ...createInitialCivilizationState(),
      era: 'BRONZE_AGE',
      founderRole: 'crafter',
      founderRetired: true,
      founderLifecycle: {
        recruitedAtFocusMinutes: 0,
        graceStartedAtFocusMinutes: 480,
        retiresAtFocusMinutes: 900,
      },
      eraAdvancedAtMinutes: { BRONZE_AGE: 480 },
    };
    civ = applyDevUnlockLand(civ, 10, safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_dwelling', safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_hearth', safeNow + 10);
    civ = applyDevPlaceFreeBuilding(civ, 'line_wisdom', safeNow + 11);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow + 12);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow + 13);
    civ = applyDevPlaceFreeBuilding(civ, 'line_survey', safeNow + 15);
    civ = applyDevPlaceFreeBuilding(civ, 'line_council', safeNow + 16);
    civ = applyDevPlaceFreeBuilding(civ, 'line_workshop', safeNow + 17);

    // Elevate line_dwelling to Lv.10 (max Bronze Age) so all 3 Bronze villagers fit cleanly before advancing to IRON_AGE
    civ = {
      ...civ,
      buildings: civ.buildings.map((b) =>
        b.definitionId === 'line_dwelling' ? { ...b, level: 10 } : b
      ),
    };

    const bronzeRoles = BRONZE_VILLAGER_ROLES;
    for (let i = 0; i < bronzeRoles.length; i += 1) {
      civ = applyDevRecruitFree(civ, bronzeRoles[i], safeNow + 20 + i);
    }

    // Advance cleanly into IRON_AGE so Bronze cohort sits in Elder Quarters (60..100m left)
    civ = assignStaggeredGraceOnEraAdvance(
      { ...civ, era: 'IRON_AGE' },
      'IRON_AGE',
      ironGraceAnchor
    );

    civ = applyDevPlaceFreeBuilding(civ, 'line_aqueduct', safeNow + 32);
    civ = applyDevPlaceFreeBuilding(civ, 'line_guildhouse', safeNow + 33);

    const gridMap = GridMap.fromSnapshot(civ.grid);
    const upgradedBuildings = civ.buildings.map((b) => {
      if (b.definitionId === 'line_dwelling') {
        return { ...b, level: 12 };
      }
      if (b.definitionId === 'line_provisions') {
        return { ...b, level: 11 };
      }
      if (b.definitionId === 'line_wisdom') {
        return { ...b, level: 11 };
      }
      if (b.definitionId === 'line_council') {
        return { ...b, level: 2 };
      }
      if (b.definitionId === 'line_workshop' || b.definitionId === 'line_aqueduct') {
        return { ...b, level: 2 };
      }
      return { ...b };
    });

    const ironVillagers: Villager[] = [
      { id: `iv_dev_metallurgist_${safeNow}`, era: 'IRON_AGE', role: 'metallurgist', recruitedAt: safeNow + 40, recruitedAtFocusMinutes: ironGraceAnchor + 30 },
      { id: `iv_dev_broker_${safeNow}`, era: 'IRON_AGE', role: 'broker', recruitedAt: safeNow + 41, recruitedAtFocusMinutes: ironGraceAnchor + 60 },
      { id: `iv_dev_architect_${safeNow}`, era: 'IRON_AGE', role: 'architect', recruitedAt: safeNow + 42, recruitedAtFocusMinutes: ironGraceAnchor + 90 },
    ];

    const withIron: CivilizationState = {
      ...civ,
      era: 'IRON_AGE',
      villagers: [...(civ.villagers ?? []), ...ironVillagers],
      recruitedHistory: {
        STONE_AGE: 4,
        BRONZE_AGE: bronzeRoles.length,
        IRON_AGE: ironVillagers.length,
      },
    };

    const finalized = triggerDwellingElderTransitionIfReady(
      finalizeBuildingsAndJobs(
        withIron,
        gridMap,
        upgradedBuildings,
        [],
        withIron.villagers ?? [],
        withIron.founderRole,
        safeNow
      ),
      ironGraceAnchor
    ).state;

    const totalXP = getMinimumXpForLevel(32);
    return {
      economy: { focusCoins: 14000, totalXP, level: calculatePlayerLevel(totalXP) },
      civ: finalized,
      questState: createInitialQuestState(safeNow),
      dailyStats,
    };
  }

  if (presetId === 'classical_ready') {
    const dailyStats = buildDailyStatsSeries(safeNow, 35, (offset) =>
      offset === 0 ? 150 : 120 + (Math.abs(offset) % 4) * 15
    );
    let baseCiv: CivilizationState = {
      ...createInitialCivilizationState(),
      era: 'IRON_AGE',
      founderRole: 'crafter',
      founderRetired: true,
      founderLifecycle: {
        recruitedAtFocusMinutes: 0,
        graceStartedAtFocusMinutes: 480,
        retiresAtFocusMinutes: 900,
      },
      recruitedHistory: { STONE_AGE: 4, BRONZE_AGE: 3, IRON_AGE: 3, CLASSICAL: 0 },
      eraAdvancedAtMinutes: { BRONZE_AGE: 480, IRON_AGE: 2100 },
    };
    baseCiv = applyDevUnlockLand(baseCiv, 10, safeNow);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_dwelling', safeNow);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_hearth', safeNow + 1);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_wisdom', safeNow + 2);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_provisions', safeNow + 3);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_workshop', safeNow + 4);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_aqueduct', safeNow + 5);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_guildhouse', safeNow + 6);
    baseCiv = {
      ...baseCiv,
      buildings: baseCiv.buildings.map((b) =>
        b.definitionId === 'line_dwelling' ? { ...b, level: 15 } : b
      ),
    };
    for (let i = 0; i < IRON_VILLAGER_ROLES.length; i += 1) {
      baseCiv = applyDevRecruitFree(baseCiv, IRON_VILLAGER_ROLES[i], safeNow + 10 + i);
    }
    const eraResult = applyDevMeetEraRequirements({
      civ: baseCiv,
      economy: {
        focusCoins: 15000,
        totalXP: getMinimumXpForLevel(38),
        level: 38,
      },
      dailyStats,
      targetEra: 'CLASSICAL',
      nowMs: safeNow,
    });
    const questState = applyDevCompleteAllQuests(createInitialQuestState(safeNow), safeNow);
    return {
      economy: eraResult.economy,
      civ: eraResult.civ,
      questState,
      dailyStats: eraResult.dailyStats,
    };
  }

  if (presetId === 'classical_started') {
    const dailyStats = buildDailyStatsSeries(safeNow, 40, (offset) =>
      offset === 0 ? 150 : 95 + (Math.abs(offset) % 5) * 20
    );
    const lifetimeFocusMinutes = calculateCompletedLifetimeFocusMinutes(dailyStats);
    const classicalGraceAnchor = Math.max(0, lifetimeFocusMinutes - 180);

    let civ: CivilizationState = {
      ...createInitialCivilizationState(),
      era: 'IRON_AGE',
      founderRole: 'crafter',
      founderRetired: true,
      founderLifecycle: {
        recruitedAtFocusMinutes: 0,
        graceStartedAtFocusMinutes: 480,
        retiresAtFocusMinutes: 900,
      },
      eraAdvancedAtMinutes: { BRONZE_AGE: 480, IRON_AGE: 2100 },
    };
    civ = applyDevUnlockLand(civ, 12, safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_dwelling', safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_hearth', safeNow + 10);
    civ = applyDevPlaceFreeBuilding(civ, 'line_wisdom', safeNow + 11);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow + 12);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow + 13);
    civ = applyDevPlaceFreeBuilding(civ, 'line_survey', safeNow + 15);
    civ = applyDevPlaceFreeBuilding(civ, 'line_council', safeNow + 16);
    civ = applyDevPlaceFreeBuilding(civ, 'line_workshop', safeNow + 17);
    civ = applyDevPlaceFreeBuilding(civ, 'line_aqueduct', safeNow + 18);
    civ = applyDevPlaceFreeBuilding(civ, 'line_guildhouse', safeNow + 19);

    civ = {
      ...civ,
      buildings: civ.buildings.map((b) =>
        b.definitionId === 'line_dwelling' ? { ...b, level: 15 } : b
      ),
    };

    const ironRoles = IRON_VILLAGER_ROLES;
    for (let i = 0; i < ironRoles.length; i += 1) {
      civ = applyDevRecruitFree(civ, ironRoles[i], safeNow + 20 + i);
    }

    // Advance cleanly into CLASSICAL so Iron cohort sits in Elder Quarters (grace window active)
    civ = assignStaggeredGraceOnEraAdvance(
      { ...civ, era: 'CLASSICAL' },
      'CLASSICAL',
      classicalGraceAnchor
    );

    civ = applyDevPlaceFreeBuilding(civ, 'line_amphitheater', safeNow + 32);
    civ = applyDevPlaceFreeBuilding(civ, 'line_academy', safeNow + 33);

    const gridMap = GridMap.fromSnapshot(civ.grid);
    const upgradedBuildings = civ.buildings.map((b) => {
      if (b.definitionId === 'line_dwelling') {
        return { ...b, level: 19 };
      }
      if (b.definitionId === 'line_provisions' || b.definitionId === 'line_wisdom') {
        return { ...b, level: 17 };
      }
      if (b.definitionId === 'line_hearth') {
        return { ...b, level: 16 };
      }
      if (b.definitionId === 'line_workshop') {
        return { ...b, level: 12 };
      }
      if (b.definitionId === 'line_aqueduct') {
        return { ...b, level: 7 };
      }
      if (b.definitionId === 'line_amphitheater' || b.definitionId === 'line_academy') {
        return { ...b, level: 2 };
      }
      return { ...b };
    });

    const classicalVillagers: Villager[] = [
      { id: `cv_dev_philosopher_${safeNow}`, era: 'CLASSICAL', role: 'philosopher', recruitedAt: safeNow + 40, recruitedAtFocusMinutes: classicalGraceAnchor + 30 },
      { id: `cv_dev_orator_${safeNow}`, era: 'CLASSICAL', role: 'orator', recruitedAt: safeNow + 41, recruitedAtFocusMinutes: classicalGraceAnchor + 60 },
      { id: `cv_dev_legion_engineer_${safeNow}`, era: 'CLASSICAL', role: 'legion_engineer', recruitedAt: safeNow + 42, recruitedAtFocusMinutes: classicalGraceAnchor + 90 },
    ];

    const withClassical: CivilizationState = {
      ...civ,
      era: 'CLASSICAL',
      villagers: [...(civ.villagers ?? []), ...classicalVillagers],
      recruitedHistory: {
        STONE_AGE: 4,
        BRONZE_AGE: 3,
        IRON_AGE: ironRoles.length,
        CLASSICAL: classicalVillagers.length,
      },
      eraAdvancedAtMinutes: {
        ...(civ.eraAdvancedAtMinutes ?? {}),
        BRONZE_AGE: 480,
        IRON_AGE: 2100,
        CLASSICAL: classicalGraceAnchor,
      },
    };

    const finalized = triggerDwellingElderTransitionIfReady(
      finalizeBuildingsAndJobs(
        withClassical,
        gridMap,
        upgradedBuildings,
        [],
        withClassical.villagers ?? [],
        withClassical.founderRole,
        safeNow
      ),
      classicalGraceAnchor
    ).state;

    const totalXP = getMinimumXpForLevel(42);
    return {
      economy: { focusCoins: 18000, totalXP, level: calculatePlayerLevel(totalXP) },
      civ: finalized,
      questState: createInitialQuestState(safeNow),
      dailyStats,
    };
  }

  if (presetId === 'medieval_ready') {
    const dailyStats = buildDailyStatsSeries(safeNow, 48, (offset) =>
      offset === 0 ? 150 : 120 + (Math.abs(offset) % 4) * 15
    );
    let baseCiv: CivilizationState = {
      ...createInitialCivilizationState(),
      era: 'CLASSICAL',
      founderRole: 'crafter',
      founderRetired: true,
      founderLifecycle: {
        recruitedAtFocusMinutes: 0,
        graceStartedAtFocusMinutes: 480,
        retiresAtFocusMinutes: 900,
      },
      recruitedHistory: {
        STONE_AGE: 4,
        BRONZE_AGE: 3,
        IRON_AGE: 3,
        CLASSICAL: 3,
        MEDIEVAL: 0,
      },
      eraAdvancedAtMinutes: { BRONZE_AGE: 480, IRON_AGE: 2100, CLASSICAL: 3600 },
    };
    baseCiv = applyDevUnlockLand(baseCiv, 14, safeNow);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_dwelling', safeNow);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_hearth', safeNow + 1);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_wisdom', safeNow + 2);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_provisions', safeNow + 3);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_workshop', safeNow + 4);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_aqueduct', safeNow + 5);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_guildhouse', safeNow + 6);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_amphitheater', safeNow + 7);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_academy', safeNow + 8);
    baseCiv = {
      ...baseCiv,
      buildings: baseCiv.buildings.map((b) =>
        b.definitionId === 'line_dwelling' ? { ...b, level: 22 } : b
      ),
    };
    for (let i = 0; i < CLASSICAL_VILLAGER_ROLES.length; i += 1) {
      baseCiv = applyDevRecruitFree(baseCiv, CLASSICAL_VILLAGER_ROLES[i], safeNow + 10 + i);
    }
    const eraResult = applyDevMeetEraRequirements({
      civ: baseCiv,
      economy: {
        focusCoins: 28000,
        totalXP: getMinimumXpForLevel(52),
        level: 52,
      },
      dailyStats,
      targetEra: 'MEDIEVAL',
      nowMs: safeNow,
    });
    const questState = applyDevCompleteAllQuests(createInitialQuestState(safeNow), safeNow);
    return {
      economy: eraResult.economy,
      civ: eraResult.civ,
      questState,
      dailyStats: eraResult.dailyStats,
    };
  }

  if (presetId === 'medieval_started') {
    const dailyStats = buildDailyStatsSeries(safeNow, 56, (offset) =>
      offset === 0 ? 150 : 105 + (Math.abs(offset) % 5) * 20
    );
    const lifetimeFocusMinutes = calculateCompletedLifetimeFocusMinutes(dailyStats);
    const medievalGraceAnchor = Math.max(0, lifetimeFocusMinutes - 180);

    let civ: CivilizationState = {
      ...createInitialCivilizationState(),
      era: 'CLASSICAL',
      founderRole: 'crafter',
      founderRetired: true,
      founderLifecycle: {
        recruitedAtFocusMinutes: 0,
        graceStartedAtFocusMinutes: 480,
        retiresAtFocusMinutes: 900,
      },
      eraAdvancedAtMinutes: { BRONZE_AGE: 480, IRON_AGE: 2100, CLASSICAL: 3600 },
    };
    civ = applyDevUnlockLand(civ, 16, safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_dwelling', safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_hearth', safeNow + 10);
    civ = applyDevPlaceFreeBuilding(civ, 'line_wisdom', safeNow + 11);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow + 12);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow + 13);
    civ = applyDevPlaceFreeBuilding(civ, 'line_survey', safeNow + 15);
    civ = applyDevPlaceFreeBuilding(civ, 'line_council', safeNow + 16);
    civ = applyDevPlaceFreeBuilding(civ, 'line_workshop', safeNow + 17);
    civ = applyDevPlaceFreeBuilding(civ, 'line_aqueduct', safeNow + 18);
    civ = applyDevPlaceFreeBuilding(civ, 'line_guildhouse', safeNow + 19);
    civ = applyDevPlaceFreeBuilding(civ, 'line_amphitheater', safeNow + 20);
    civ = applyDevPlaceFreeBuilding(civ, 'line_academy', safeNow + 21);

    civ = {
      ...civ,
      buildings: civ.buildings.map((b) =>
        b.definitionId === 'line_dwelling' ? { ...b, level: 22 } : b
      ),
    };

    for (let i = 0; i < CLASSICAL_VILLAGER_ROLES.length; i += 1) {
      civ = applyDevRecruitFree(civ, CLASSICAL_VILLAGER_ROLES[i], safeNow + 25 + i);
    }

    // Advance cleanly into MEDIEVAL so Classical cohort sits in Elder Quarters (grace window active)
    civ = assignStaggeredGraceOnEraAdvance(
      { ...civ, era: 'MEDIEVAL' },
      'MEDIEVAL',
      medievalGraceAnchor
    );

    civ = applyDevPlaceFreeBuilding(civ, 'line_windmill', safeNow + 32);
    civ = applyDevPlaceFreeBuilding(civ, 'line_keep', safeNow + 33);

    const gridMap = GridMap.fromSnapshot(civ.grid);
    const upgradedBuildings = civ.buildings.map((b) => {
      if (b.definitionId === 'line_dwelling') {
        return { ...b, level: 25 };
      }
      if (b.definitionId === 'line_provisions' || b.definitionId === 'line_wisdom') {
        return { ...b, level: 24 };
      }
      if (b.definitionId === 'line_hearth') {
        return { ...b, level: 23 };
      }
      if (b.definitionId === 'line_workshop') {
        return { ...b, level: 18 };
      }
      if (b.definitionId === 'line_aqueduct') {
        return { ...b, level: 12 };
      }
      if (b.definitionId === 'line_amphitheater' || b.definitionId === 'line_academy') {
        return { ...b, level: 9 };
      }
      if (b.definitionId === 'line_windmill' || b.definitionId === 'line_keep') {
        return { ...b, level: 2 };
      }
      return { ...b };
    });

    const medievalVillagers: Villager[] = MEDIEVAL_VILLAGER_ROLES.map((role, idx) => ({
      id: `mv_dev_${role}_${safeNow}`,
      era: 'MEDIEVAL',
      role,
      recruitedAt: safeNow + 40 + idx,
      recruitedAtFocusMinutes: medievalGraceAnchor + (idx + 1) * 30,
    }));

    const withMedieval: CivilizationState = {
      ...civ,
      era: 'MEDIEVAL',
      villagers: [...(civ.villagers ?? []), ...medievalVillagers],
      recruitedHistory: {
        STONE_AGE: 4,
        BRONZE_AGE: 3,
        IRON_AGE: 3,
        CLASSICAL: CLASSICAL_VILLAGER_ROLES.length,
        MEDIEVAL: medievalVillagers.length,
      },
      eraAdvancedAtMinutes: {
        ...(civ.eraAdvancedAtMinutes ?? {}),
        BRONZE_AGE: 480,
        IRON_AGE: 2100,
        CLASSICAL: 3600,
        MEDIEVAL: medievalGraceAnchor,
      },
    };

    const finalized = triggerDwellingElderTransitionIfReady(
      finalizeBuildingsAndJobs(
        withMedieval,
        gridMap,
        upgradedBuildings,
        [],
        withMedieval.villagers ?? [],
        withMedieval.founderRole,
        safeNow
      ),
      medievalGraceAnchor
    ).state;

    const totalXP = getMinimumXpForLevel(56);
    return {
      economy: { focusCoins: 32000, totalXP, level: calculatePlayerLevel(totalXP) },
      civ: finalized,
      questState: createInitialQuestState(safeNow),
      dailyStats,
    };
  }

  if (presetId === 'renaissance_ready') {
    const dailyStats = buildDailyStatsSeries(safeNow, 66, (offset) =>
      offset === 0 ? 150 : 120 + (Math.abs(offset) % 4) * 15
    );
    let baseCiv: CivilizationState = {
      ...createInitialCivilizationState(),
      era: 'MEDIEVAL',
      founderRole: 'crafter',
      founderRetired: true,
      founderLifecycle: {
        recruitedAtFocusMinutes: 0,
        graceStartedAtFocusMinutes: 480,
        retiresAtFocusMinutes: 900,
      },
      recruitedHistory: {
        STONE_AGE: 4,
        BRONZE_AGE: 3,
        IRON_AGE: 3,
        CLASSICAL: 3,
        MEDIEVAL: 3,
        RENAISSANCE: 0,
      },
      eraAdvancedAtMinutes: { BRONZE_AGE: 480, IRON_AGE: 2100, CLASSICAL: 3600, MEDIEVAL: 5400 },
    };
    baseCiv = applyDevUnlockLand(baseCiv, 16, safeNow);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_dwelling', safeNow);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_hearth', safeNow + 1);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_wisdom', safeNow + 2);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_provisions', safeNow + 3);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_workshop', safeNow + 4);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_aqueduct', safeNow + 5);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_guildhouse', safeNow + 6);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_amphitheater', safeNow + 7);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_academy', safeNow + 8);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_windmill', safeNow + 9);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_keep', safeNow + 10);
    baseCiv = {
      ...baseCiv,
      buildings: baseCiv.buildings.map((b) =>
        b.definitionId === 'line_dwelling' ? { ...b, level: 30 } : b
      ),
    };
    for (let i = 0; i < MEDIEVAL_VILLAGER_ROLES.length; i += 1) {
      baseCiv = applyDevRecruitFree(baseCiv, MEDIEVAL_VILLAGER_ROLES[i], safeNow + 15 + i);
    }
    const eraResult = applyDevMeetEraRequirements({
      civ: baseCiv,
      economy: {
        focusCoins: 42000,
        totalXP: getMinimumXpForLevel(65),
        level: 65,
      },
      dailyStats,
      targetEra: 'RENAISSANCE',
      nowMs: safeNow,
    });
    const questState = applyDevCompleteAllQuests(createInitialQuestState(safeNow), safeNow);
    return {
      economy: eraResult.economy,
      civ: eraResult.civ,
      questState,
      dailyStats: eraResult.dailyStats,
    };
  }

  if (presetId === 'renaissance_started') {
    const dailyStats = buildDailyStatsSeries(safeNow, 72, (offset) =>
      offset === 0 ? 150 : 110 + (Math.abs(offset) % 5) * 20
    );
    const lifetimeFocusMinutes = calculateCompletedLifetimeFocusMinutes(dailyStats);
    const renaissanceGraceAnchor = Math.max(0, lifetimeFocusMinutes - 180);

    let civ: CivilizationState = {
      ...createInitialCivilizationState(),
      era: 'MEDIEVAL',
      founderRole: 'crafter',
      founderRetired: true,
      founderLifecycle: {
        recruitedAtFocusMinutes: 0,
        graceStartedAtFocusMinutes: 480,
        retiresAtFocusMinutes: 900,
      },
      eraAdvancedAtMinutes: { BRONZE_AGE: 480, IRON_AGE: 2100, CLASSICAL: 3600, MEDIEVAL: 5400 },
    };
    civ = applyDevUnlockLand(civ, 18, safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_dwelling', safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_hearth', safeNow + 10);
    civ = applyDevPlaceFreeBuilding(civ, 'line_wisdom', safeNow + 11);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow + 12);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow + 13);
    civ = applyDevPlaceFreeBuilding(civ, 'line_survey', safeNow + 15);
    civ = applyDevPlaceFreeBuilding(civ, 'line_council', safeNow + 16);
    civ = applyDevPlaceFreeBuilding(civ, 'line_workshop', safeNow + 17);
    civ = applyDevPlaceFreeBuilding(civ, 'line_aqueduct', safeNow + 18);
    civ = applyDevPlaceFreeBuilding(civ, 'line_guildhouse', safeNow + 19);
    civ = applyDevPlaceFreeBuilding(civ, 'line_amphitheater', safeNow + 20);
    civ = applyDevPlaceFreeBuilding(civ, 'line_academy', safeNow + 21);
    civ = applyDevPlaceFreeBuilding(civ, 'line_windmill', safeNow + 22);
    civ = applyDevPlaceFreeBuilding(civ, 'line_keep', safeNow + 23);

    civ = {
      ...civ,
      buildings: civ.buildings.map((b) =>
        b.definitionId === 'line_dwelling' ? { ...b, level: 30 } : b
      ),
    };

    for (let i = 0; i < MEDIEVAL_VILLAGER_ROLES.length; i += 1) {
      civ = applyDevRecruitFree(civ, MEDIEVAL_VILLAGER_ROLES[i], safeNow + 25 + i);
    }

    civ = assignStaggeredGraceOnEraAdvance(
      { ...civ, era: 'RENAISSANCE' },
      'RENAISSANCE',
      renaissanceGraceAnchor
    );

    civ = applyDevPlaceFreeBuilding(civ, 'line_printing_press', safeNow + 32);
    civ = applyDevPlaceFreeBuilding(civ, 'line_observatory', safeNow + 33);

    const gridMap = GridMap.fromSnapshot(civ.grid);
    const upgradedBuildings = civ.buildings.map((b) => {
      if (b.definitionId === 'line_dwelling') {
        return { ...b, level: 34 };
      }
      if (b.definitionId === 'line_provisions' || b.definitionId === 'line_wisdom') {
        return { ...b, level: 32 };
      }
      if (b.definitionId === 'line_hearth') {
        return { ...b, level: 31 };
      }
      if (b.definitionId === 'line_workshop' || b.definitionId === 'line_aqueduct') {
        return { ...b, level: 24 };
      }
      if (b.definitionId === 'line_amphitheater' || b.definitionId === 'line_academy') {
        return { ...b, level: 16 };
      }
      if (b.definitionId === 'line_windmill' || b.definitionId === 'line_keep') {
        return { ...b, level: 9 };
      }
      if (b.definitionId === 'line_printing_press' || b.definitionId === 'line_observatory') {
        return { ...b, level: 2 };
      }
      return { ...b };
    });

    const renaissanceVillagers: Villager[] = RENAISSANCE_VILLAGER_ROLES.map((role, idx) => ({
      id: `rv_dev_${role}_${safeNow}`,
      era: 'RENAISSANCE',
      role,
      recruitedAt: safeNow + 40 + idx,
      recruitedAtFocusMinutes: renaissanceGraceAnchor + (idx + 1) * 30,
    }));

    const withRenaissance: CivilizationState = {
      ...civ,
      era: 'RENAISSANCE',
      villagers: [...(civ.villagers ?? []), ...renaissanceVillagers],
      recruitedHistory: {
        STONE_AGE: 4,
        BRONZE_AGE: 3,
        IRON_AGE: 3,
        CLASSICAL: 3,
        MEDIEVAL: MEDIEVAL_VILLAGER_ROLES.length,
        RENAISSANCE: renaissanceVillagers.length,
      },
      eraAdvancedAtMinutes: {
        ...(civ.eraAdvancedAtMinutes ?? {}),
        BRONZE_AGE: 480,
        IRON_AGE: 2100,
        CLASSICAL: 3600,
        MEDIEVAL: 5400,
        RENAISSANCE: renaissanceGraceAnchor,
      },
    };

    const finalized = triggerDwellingElderTransitionIfReady(
      finalizeBuildingsAndJobs(
        withRenaissance,
        gridMap,
        upgradedBuildings,
        [],
        withRenaissance.villagers ?? [],
        withRenaissance.founderRole,
        safeNow
      ),
      renaissanceGraceAnchor
    ).state;

    const totalXP = getMinimumXpForLevel(70);
    return {
      economy: { focusCoins: 52000, totalXP, level: calculatePlayerLevel(totalXP) },
      civ: finalized,
      questState: createInitialQuestState(safeNow),
      dailyStats,
    };
  }

  if (presetId === 'industrial_ready') {
    const dailyStats = buildDailyStatsSeries(safeNow, 92, (offset) =>
      offset === 0 ? 150 : 120 + (Math.abs(offset) % 4) * 15
    );
    let baseCiv: CivilizationState = {
      ...createInitialCivilizationState(),
      era: 'RENAISSANCE',
      founderRole: 'crafter',
      founderRetired: true,
      founderLifecycle: {
        recruitedAtFocusMinutes: 0,
        graceStartedAtFocusMinutes: 480,
        retiresAtFocusMinutes: 900,
      },
      recruitedHistory: {
        STONE_AGE: 4,
        BRONZE_AGE: 3,
        IRON_AGE: 3,
        CLASSICAL: 3,
        MEDIEVAL: 3,
        RENAISSANCE: 3,
        INDUSTRIAL: 0,
      },
      eraAdvancedAtMinutes: {
        BRONZE_AGE: 480,
        IRON_AGE: 2100,
        CLASSICAL: 3600,
        MEDIEVAL: 5400,
        RENAISSANCE: 7500,
      },
    };
    baseCiv = applyDevUnlockLand(baseCiv, 20, safeNow);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_dwelling', safeNow);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_hearth', safeNow + 1);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_wisdom', safeNow + 2);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_provisions', safeNow + 3);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_workshop', safeNow + 4);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_aqueduct', safeNow + 5);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_guildhouse', safeNow + 6);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_amphitheater', safeNow + 7);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_academy', safeNow + 8);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_windmill', safeNow + 9);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_keep', safeNow + 10);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_printing_press', safeNow + 11);
    baseCiv = applyDevPlaceFreeBuilding(baseCiv, 'line_observatory', safeNow + 12);
    baseCiv = {
      ...baseCiv,
      buildings: baseCiv.buildings.map((b) =>
        b.definitionId === 'line_dwelling' ? { ...b, level: 39 } : b
      ),
    };
    for (let i = 0; i < RENAISSANCE_VILLAGER_ROLES.length; i += 1) {
      baseCiv = applyDevRecruitFree(baseCiv, RENAISSANCE_VILLAGER_ROLES[i], safeNow + 15 + i);
    }
    const eraResult = applyDevMeetEraRequirements({
      civ: baseCiv,
      economy: {
        focusCoins: 60000,
        totalXP: getMinimumXpForLevel(80),
        level: 80,
      },
      dailyStats,
      targetEra: 'INDUSTRIAL',
      nowMs: safeNow,
    });
    const questState = applyDevCompleteAllQuests(createInitialQuestState(safeNow), safeNow);
    return {
      economy: eraResult.economy,
      civ: eraResult.civ,
      questState,
      dailyStats: eraResult.dailyStats,
    };
  }

  if (presetId === 'industrial_started') {
    const dailyStats = buildDailyStatsSeries(safeNow, 98, (offset) =>
      offset === 0 ? 150 : 115 + (Math.abs(offset) % 5) * 20
    );
    const lifetimeFocusMinutes = calculateCompletedLifetimeFocusMinutes(dailyStats);
    const industrialGraceAnchor = Math.max(0, lifetimeFocusMinutes - 180);

    let civ: CivilizationState = {
      ...createInitialCivilizationState(),
      era: 'RENAISSANCE',
      founderRole: 'crafter',
      founderRetired: true,
      founderLifecycle: {
        recruitedAtFocusMinutes: 0,
        graceStartedAtFocusMinutes: 480,
        retiresAtFocusMinutes: 900,
      },
      eraAdvancedAtMinutes: {
        BRONZE_AGE: 480,
        IRON_AGE: 2100,
        CLASSICAL: 3600,
        MEDIEVAL: 5400,
        RENAISSANCE: 7500,
      },
    };
    civ = applyDevUnlockLand(civ, 22, safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_dwelling', safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_hearth', safeNow + 10);
    civ = applyDevPlaceFreeBuilding(civ, 'line_wisdom', safeNow + 11);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow + 12);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow + 13);
    civ = applyDevPlaceFreeBuilding(civ, 'line_survey', safeNow + 15);
    civ = applyDevPlaceFreeBuilding(civ, 'line_council', safeNow + 16);
    civ = applyDevPlaceFreeBuilding(civ, 'line_workshop', safeNow + 17);
    civ = applyDevPlaceFreeBuilding(civ, 'line_aqueduct', safeNow + 18);
    civ = applyDevPlaceFreeBuilding(civ, 'line_guildhouse', safeNow + 19);
    civ = applyDevPlaceFreeBuilding(civ, 'line_amphitheater', safeNow + 20);
    civ = applyDevPlaceFreeBuilding(civ, 'line_academy', safeNow + 21);
    civ = applyDevPlaceFreeBuilding(civ, 'line_windmill', safeNow + 22);
    civ = applyDevPlaceFreeBuilding(civ, 'line_keep', safeNow + 23);
    civ = applyDevPlaceFreeBuilding(civ, 'line_printing_press', safeNow + 24);
    civ = applyDevPlaceFreeBuilding(civ, 'line_observatory', safeNow + 25);

    civ = {
      ...civ,
      buildings: civ.buildings.map((b) =>
        b.definitionId === 'line_dwelling' ? { ...b, level: 39 } : b
      ),
    };

    for (let i = 0; i < RENAISSANCE_VILLAGER_ROLES.length; i += 1) {
      civ = applyDevRecruitFree(civ, RENAISSANCE_VILLAGER_ROLES[i], safeNow + 26 + i);
    }

    civ = assignStaggeredGraceOnEraAdvance(
      { ...civ, era: 'INDUSTRIAL' },
      'INDUSTRIAL',
      industrialGraceAnchor
    );

    civ = applyDevPlaceFreeBuilding(civ, 'line_rail_depot', safeNow + 32);
    civ = applyDevPlaceFreeBuilding(civ, 'line_conservatory', safeNow + 33);

    const gridMap = GridMap.fromSnapshot(civ.grid);
    const upgradedBuildings = civ.buildings.map((b) => {
      if (b.definitionId === 'line_dwelling') {
        return { ...b, level: 42 };
      }
      if (b.definitionId === 'line_provisions' || b.definitionId === 'line_wisdom') {
        return { ...b, level: 41 };
      }
      if (b.definitionId === 'line_hearth') {
        return { ...b, level: 40 };
      }
      if (b.definitionId === 'line_workshop' || b.definitionId === 'line_aqueduct') {
        return { ...b, level: 35 };
      }
      if (b.definitionId === 'line_amphitheater' || b.definitionId === 'line_academy') {
        return { ...b, level: 25 };
      }
      if (b.definitionId === 'line_windmill' || b.definitionId === 'line_keep') {
        return { ...b, level: 18 };
      }
      if (b.definitionId === 'line_printing_press' || b.definitionId === 'line_observatory') {
        return { ...b, level: 10 };
      }
      if (b.definitionId === 'line_rail_depot' || b.definitionId === 'line_conservatory') {
        return { ...b, level: 2 };
      }
      return { ...b };
    });

    const industrialVillagers: Villager[] = INDUSTRIAL_VILLAGER_ROLES.map((role, idx) => ({
      id: `iv_dev_${role}_${safeNow}`,
      era: 'INDUSTRIAL',
      role,
      recruitedAt: safeNow + 40 + idx,
      recruitedAtFocusMinutes: industrialGraceAnchor + (idx + 1) * 30,
    }));

    const withIndustrial: CivilizationState = {
      ...civ,
      era: 'INDUSTRIAL',
      villagers: [...(civ.villagers ?? []), ...industrialVillagers],
      recruitedHistory: {
        STONE_AGE: 4,
        BRONZE_AGE: 3,
        IRON_AGE: 3,
        CLASSICAL: 3,
        MEDIEVAL: 3,
        RENAISSANCE: RENAISSANCE_VILLAGER_ROLES.length,
        INDUSTRIAL: industrialVillagers.length,
      },
      eraAdvancedAtMinutes: {
        ...(civ.eraAdvancedAtMinutes ?? {}),
        BRONZE_AGE: 480,
        IRON_AGE: 2100,
        CLASSICAL: 3600,
        MEDIEVAL: 5400,
        RENAISSANCE: 7500,
        INDUSTRIAL: industrialGraceAnchor,
      },
    };

    const finalized = triggerDwellingElderTransitionIfReady(
      finalizeBuildingsAndJobs(
        withIndustrial,
        gridMap,
        upgradedBuildings,
        [],
        withIndustrial.villagers ?? [],
        withIndustrial.founderRole,
        safeNow
      ),
      industrialGraceAnchor
    ).state;

    const totalXP = getMinimumXpForLevel(85);
    return {
      economy: { focusCoins: 75000, totalXP, level: calculatePlayerLevel(totalXP) },
      civ: finalized,
      questState: createInitialQuestState(safeNow),
      dailyStats,
    };
  }

  if (presetId === 'full_jobs') {
    let civ = createInitialCivilizationState();
    civ = applyDevUnlockLand(civ, 3, safeNow);
    civ = { ...civ, founderRole: 'crafter' };
    civ = applyDevPlaceFreeBuilding(civ, 'line_dwelling', safeNow);
    const roles: VillagerRole[] = [
      'elder',
      'woodworker',
      'crafter',
      'elder',
      'woodworker',
      'crafter',
      'elder',
      'woodworker',
      'crafter',
    ];
    for (let i = 0; i < roles.length; i += 1) {
      civ = applyDevRecruitFree(civ, roles[i], safeNow + i);
    }
    civ = applyDevPlaceFreeBuilding(civ, 'line_hearth', safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_wisdom', safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow);
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow);

    const gridMap = GridMap.fromSnapshot(civ.grid);
    const buildings = civ.buildings.map((b) => ({ ...b }));
    const jobs: ConstructionJob[] = [];

    // 1) ACTIVE place: Standing Stone (line_monument)
    const monumentDef = getBuildingDefinition('line_monument')!;
    const monumentSlot = findFirstFreeFootprintSlot(gridMap, monumentDef.footprint);
    if (monumentSlot) {
      const monumentId = `bld_preset_monument_${safeNow}`;
      if (gridMap.placeBuilding(monumentId, monumentSlot, monumentDef.footprint).success) {
        buildings.push({
          id: monumentId,
          definitionId: monumentDef.id,
          position: monumentSlot,
          level: 1,
          placedAt: safeNow,
        });
        jobs.push({
          id: `job_preset_full_1_place_${safeNow}`,
          kind: 'place',
          status: 'ACTIVE',
          definitionId: monumentDef.id,
          buildingId: monumentId,
          crewRequired: 1,
          totalSeconds: 3600,
          remainingSeconds: 2400,
          paidCoins: monumentDef.baseCost,
          createdAt: safeNow + 1,
        });
      }
    }

    // 2) ACTIVE upgrade: Granary Platform #1
    const provisions = buildings.filter((b) => b.definitionId === 'line_provisions');
    if (provisions[0]) {
      jobs.push({
        id: `job_preset_full_2_up_${safeNow}`,
        kind: 'upgrade',
        status: 'ACTIVE',
        definitionId: provisions[0].definitionId,
        buildingId: provisions[0].id,
        targetLevel: 2,
        crewRequired: 1,
        totalSeconds: 300,
        remainingSeconds: 180,
        paidCoins: 24,
        createdAt: safeNow + 2,
      });
    }

    // 3) ACTIVE upgrade: Granary Platform #2
    if (provisions[1]) {
      jobs.push({
        id: `job_preset_full_3_up_${safeNow}`,
        kind: 'upgrade',
        status: 'ACTIVE',
        definitionId: provisions[1].definitionId,
        buildingId: provisions[1].id,
        targetLevel: 2,
        crewRequired: 1,
        totalSeconds: 300,
        remainingSeconds: 210,
        paidCoins: 48,
        createdAt: safeNow + 3,
      });
    }

    // 4) ACTIVE expand chunk #1
    const expSlots = gridMap.getAvailableExpansionSlots();
    if (expSlots[0]) {
      jobs.push({
        id: `job_preset_full_4_exp_${safeNow}`,
        kind: 'expand',
        status: 'ACTIVE',
        origin: expSlots[0],
        crewRequired: 2,
        totalSeconds: 3600,
        remainingSeconds: 2700,
        paidCoins: 40,
        createdAt: safeNow + 4,
      });
    }

    // 5) PENDING upgrade: Granary Platform #3
    if (provisions[2]) {
      jobs.push({
        id: `job_preset_full_5_up_${safeNow}`,
        kind: 'upgrade',
        status: 'PENDING',
        definitionId: provisions[2].definitionId,
        buildingId: provisions[2].id,
        targetLevel: 2,
        crewRequired: 1,
        totalSeconds: 300,
        remainingSeconds: 300,
        paidCoins: 24,
        createdAt: safeNow + 5,
      });
    }

    // 6) PENDING expand chunk #2
    if (expSlots[1]) {
      jobs.push({
        id: `job_preset_full_6_exp_${safeNow}`,
        kind: 'expand',
        status: 'PENDING',
        origin: expSlots[1],
        crewRequired: 2,
        totalSeconds: 3600,
        remainingSeconds: 3600,
        paidCoins: 45,
        createdAt: safeNow + 6,
      });
    }

    civ = finalizeBuildingsAndJobs(
      civ,
      gridMap,
      buildings,
      jobs,
      civ.villagers ?? [],
      civ.founderRole,
      safeNow
    );

    const totalXP = getMinimumXpForLevel(8);
    const dailyStats = buildDailyStatsSeries(safeNow, 10, (offset) =>
      offset === 0 ? 50 : 35 + (Math.abs(offset) % 3) * 15
    );
    return {
      economy: { focusCoins: 1200, totalXP, level: calculatePlayerLevel(totalXP) },
      civ,
      questState: createInitialQuestState(safeNow),
      dailyStats,
    };
  }

  // 'late_stone': fully upgraded Stone Age village, 11 total crew, all max Lv.5 buildings, rich stats
  let civ = createInitialCivilizationState();
  civ = applyDevUnlockLand(civ, 4, safeNow);
  civ = { ...civ, founderRole: 'crafter' };
  civ = applyDevPlaceFreeBuilding(civ, 'line_dwelling', safeNow);
  const lateRoles: VillagerRole[] = [
    'crafter',
    'crafter',
    'crafter',
    'elder',
    'elder',
    'elder',
    'woodworker',
    'woodworker',
    'woodworker',
    'crafter',
  ];
  for (let i = 0; i < lateRoles.length; i += 1) {
    civ = applyDevRecruitFree(civ, lateRoles[i], safeNow + i);
  }
  civ = applyDevPlaceFreeBuilding(civ, 'line_hearth', safeNow);
  civ = applyDevPlaceFreeBuilding(civ, 'line_monument', safeNow);
  civ = applyDevPlaceFreeBuilding(civ, 'line_wisdom', safeNow);
  for (let i = 0; i < 4; i += 1) {
    civ = applyDevPlaceFreeBuilding(civ, 'line_provisions', safeNow + 20 + i);
  }
  civ = applyDevMaxBuildings(civ, safeNow);

  const totalXP = getMinimumXpForLevel(15);
  const dailyStats = buildDailyStatsSeries(safeNow, 21, (offset) =>
    offset === 0 ? 120 : 45 + (Math.abs(offset) % 4) * 20
  );
  const baseQuests = applyDevCompleteAllQuests(createInitialQuestState(safeNow), safeNow);
  const questState: QuestState = {
    ...baseQuests,
    streak: {
      currentDays: 7,
      longestDays: 10,
      lastCompletedDateKey: addDaysToDateKey(todayKey, -1) ?? todayKey,
    },
  };
  return {
    economy: { focusCoins: 5000, totalXP, level: calculatePlayerLevel(totalXP) },
    civ: { ...civ, era: 'STONE_AGE' },
    questState,
    dailyStats,
  };
}
