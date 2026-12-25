/**
 * Pure Civilization Construction Job & Auto-Crew Scheduling Engine.
 * Milestone 5E-1 (Stage A):
 * - Three Focus-based construction jobs: 'place', 'upgrade', 'expand'.
 * - Single centralized table of crew requirements and Focus second durations.
 * - Automatic FIFO crew scheduling (max 4 concurrent ACTIVE jobs).
 * - Continuous event-step simulation (`advanceJobs` / `projectJobs`) carrying leftover
 *   Focus seconds from completed jobs to newly freed / queued jobs within the same session.
 * - Strictly pure & deterministic: zero Date.now(), zero Math.random(), zero I/O.
 */

import {
  BASE_ACTIVE_CONSTRUCTION_JOBS,
  DWELLING_CREW_REQUIRED,
  MAX_ACTIVE_CONSTRUCTION_JOBS_CAP,
  MAX_ERA_MATCHED_PLACE_JOB_MINUTES,
  MAX_SINGLE_UPGRADE_JOB_MINUTES,
  MIN_CONSTRUCTION_DURATION_SECONDS,
} from './constants.ts';
import { GridMap } from './gridMap.ts';
import { GridCoordinate, GridMapSnapshot } from './types.ts';
import {
  BuildingDefinition,
  BuildingInstance,
  CIVILIZATION_ERAS,
  CivilizationEra,
  getEraIndex,
  isEraAtLeast,
  isEraUnlocked,
} from './buildingTypes.ts';
import { resolveVillagerEra, type AnyVillager, type VillagerLike } from './villager.ts';
import {
  VillagerRole,
  isVillagerRole,
} from '../../ui/components/civilization/spriteRegistry.ts';

export type ConstructionJobKind = 'place' | 'upgrade' | 'expand';
export type ConstructionJobStatus = 'ACTIVE' | 'PENDING';

export interface ConstructionJob {
  readonly id: string;
  readonly kind: ConstructionJobKind;
  readonly status: ConstructionJobStatus;
  readonly definitionId?: string;
  readonly buildingId?: string;
  readonly targetLevel?: number;
  readonly origin?: GridCoordinate;
  readonly purchaseIndex?: number;
  readonly crewRequired: number;
  readonly totalSeconds: number;
  readonly remainingSeconds: number;
  readonly paidCoins: number;
  readonly createdAt: number;
}

export interface JobSpec {
  readonly crew: number;
  readonly durationSeconds: number;
}

export const MAX_ACTIVE_CONSTRUCTION_JOBS = BASE_ACTIVE_CONSTRUCTION_JOBS;
export const COUNCIL_BUILDING_DEFINITION_ID = 'line_council';

/**
 * Single centralized design table for placing the 10 unified building lines.
 * All durations are integer Focus seconds.
 */
export const CONSTRUCTION_PLACE_SPEC: Readonly<Record<string, JobSpec>> = Object.freeze({
  line_hearth: Object.freeze({ crew: 0, durationSeconds: 0 }),
  line_monument: Object.freeze({ crew: 1, durationSeconds: 900 }),
  line_dwelling: Object.freeze({ crew: DWELLING_CREW_REQUIRED, durationSeconds: 3600 }),
  line_provisions: Object.freeze({ crew: 1, durationSeconds: 600 }),
  line_wisdom: Object.freeze({ crew: 2, durationSeconds: 7200 }),
  line_survey: Object.freeze({ crew: 2, durationSeconds: 5400 }),
  line_workshop: Object.freeze({ crew: 3, durationSeconds: 9000 }),
  line_council: Object.freeze({ crew: 4, durationSeconds: 14400 }),
  line_aqueduct: Object.freeze({ crew: 2, durationSeconds: 7200 }),
  line_guildhouse: Object.freeze({ crew: 4, durationSeconds: 14400 }),
  line_amphitheater: Object.freeze({ crew: 2, durationSeconds: 10800 }),
  line_academy: Object.freeze({ crew: 2, durationSeconds: 10800 }),
  line_windmill: Object.freeze({ crew: 2, durationSeconds: 14400 }),
  line_keep: Object.freeze({ crew: 3, durationSeconds: 14400 }),
  line_printing_press: Object.freeze({ crew: 2, durationSeconds: 16800 }),
  line_observatory: Object.freeze({ crew: 3, durationSeconds: 18000 }),
  line_rail_depot: Object.freeze({ crew: 3, durationSeconds: 18000 }),
  line_conservatory: Object.freeze({ crew: 2, durationSeconds: 16800 }),
});

/**
 * Single centralized design spec for clearing & expanding a 4x4 land chunk (Section A2).
 */
export const EXPAND_JOB_SPEC: JobSpec = Object.freeze({
  crew: 2,
  durationSeconds: 3600,
});

/**
 * Returns crew requirement & Focus second duration for placing `definitionId`.
 */
export function getPlaceJobSpec(definitionId: string): JobSpec {
  return CONSTRUCTION_PLACE_SPEC[definitionId] ?? { crew: 1, durationSeconds: 3600 };
}

export interface UpgradeJobBandRule {
  readonly era: CivilizationEra;
  readonly baseDurationMinutes: number;
  readonly stepMinutes: number;
  readonly maxDurationMinutes?: number;
}

const UPGRADE_JOB_BAND_ORDER: readonly CivilizationEra[] = CIVILIZATION_ERAS;

/**
 * Era-band table for upgrade job duration calculation using `(targetBandEra, targetLevelInBand)`.
 * - Era 1–3 (`STONE_AGE`, `BRONZE_AGE`, `IRON_AGE`) preserve exact legacy values (15..300m).
 * - Era 4+ (`CLASSICAL`..`INTERPLANETARY`) enforce `MAX_SINGLE_UPGRADE_JOB_MINUTES = 360` (6h).
 */
export const UPGRADE_JOB_BAND_RULES: Readonly<Record<CivilizationEra, UpgradeJobBandRule>> =
  Object.freeze({
    STONE_AGE: Object.freeze({ era: 'STONE_AGE', baseDurationMinutes: 0, stepMinutes: 5 }),
    BRONZE_AGE: Object.freeze({ era: 'BRONZE_AGE', baseDurationMinutes: 30, stepMinutes: 15 }),
    IRON_AGE: Object.freeze({ era: 'IRON_AGE', baseDurationMinutes: 100, stepMinutes: 20 }),
    CLASSICAL: Object.freeze({
      era: 'CLASSICAL',
      baseDurationMinutes: 180,
      stepMinutes: 15,
      maxDurationMinutes: MAX_SINGLE_UPGRADE_JOB_MINUTES,
    }),
    MEDIEVAL: Object.freeze({
      era: 'MEDIEVAL',
      baseDurationMinutes: 240,
      stepMinutes: 15,
      maxDurationMinutes: MAX_SINGLE_UPGRADE_JOB_MINUTES,
    }),
    RENAISSANCE: Object.freeze({
      era: 'RENAISSANCE',
      baseDurationMinutes: 280,
      stepMinutes: 10,
      maxDurationMinutes: MAX_SINGLE_UPGRADE_JOB_MINUTES,
    }),
    INDUSTRIAL: Object.freeze({
      era: 'INDUSTRIAL',
      baseDurationMinutes: 280,
      stepMinutes: 10,
      maxDurationMinutes: MAX_SINGLE_UPGRADE_JOB_MINUTES,
    }),
    ELECTRIC: Object.freeze({
      era: 'ELECTRIC',
      baseDurationMinutes: 280,
      stepMinutes: 10,
      maxDurationMinutes: MAX_SINGLE_UPGRADE_JOB_MINUTES,
    }),
    MODERN: Object.freeze({
      era: 'MODERN',
      baseDurationMinutes: 280,
      stepMinutes: 10,
      maxDurationMinutes: MAX_SINGLE_UPGRADE_JOB_MINUTES,
    }),
    FUTURISTIC: Object.freeze({
      era: 'FUTURISTIC',
      baseDurationMinutes: 280,
      stepMinutes: 10,
      maxDurationMinutes: MAX_SINGLE_UPGRADE_JOB_MINUTES,
    }),
    INTERPLANETARY: Object.freeze({
      era: 'INTERPLANETARY',
      baseDurationMinutes: 280,
      stepMinutes: 10,
      maxDurationMinutes: MAX_SINGLE_UPGRADE_JOB_MINUTES,
    }),
  });

export const DEFAULT_UPGRADE_LEVELS_PER_BAND = 5;

function resolveBandAtTargetLevel(
  definition: Pick<BuildingDefinition, 'skinBands'> | undefined,
  targetLevel: number
): { readonly bandEra: CivilizationEra; readonly levelInBand: number } | undefined {
  const bands = definition?.skinBands;
  if (!Array.isArray(bands) || bands.length === 0) {
    return undefined;
  }
  for (const band of bands) {
    if (targetLevel >= band.minLevel && targetLevel <= band.maxLevel) {
      return {
        bandEra: band.era,
        levelInBand: Math.max(1, targetLevel - band.minLevel + 1),
      };
    }
  }
  if (targetLevel < bands[0].minLevel) {
    return { bandEra: bands[0].era, levelInBand: 1 };
  }
  const last = bands[bands.length - 1];
  return {
    bandEra: last.era,
    levelInBand: Math.max(1, last.maxLevel - last.minLevel + 1),
  };
}

/**
 * Maps current building level `L` (upgrading `L -> L + 1`) to target `(bandEra, targetLevelInBand)`.
 */
export function resolveUpgradeJobBand(
  currentLevel: number,
  definitionOrLevelsPerBand?:
    | number
    | Pick<BuildingDefinition, 'id' | 'skinBands'>
): { readonly bandEra: CivilizationEra; readonly levelInBand: number } {
  const safeLevel =
    typeof currentLevel === 'number' && Number.isInteger(currentLevel) && currentLevel >= 1
      ? currentLevel
      : 1;
  const targetLevel = safeLevel + 1;

  if (
    definitionOrLevelsPerBand &&
    typeof definitionOrLevelsPerBand === 'object'
  ) {
    const resolved = resolveBandAtTargetLevel(definitionOrLevelsPerBand, targetLevel);
    if (resolved) {
      return resolved;
    }
  }

  const bandSize =
    typeof definitionOrLevelsPerBand === 'number' &&
    Number.isInteger(definitionOrLevelsPerBand) &&
    definitionOrLevelsPerBand >= 1
      ? definitionOrLevelsPerBand
      : DEFAULT_UPGRADE_LEVELS_PER_BAND;
  const bandIndex = Math.min(
    UPGRADE_JOB_BAND_ORDER.length - 1,
    Math.floor((targetLevel - 1) / bandSize)
  );
  const levelInBand = targetLevel - bandIndex * bandSize;
  return {
    bandEra: UPGRADE_JOB_BAND_ORDER[bandIndex],
    levelInBand,
  };
}

/**
 * Computes upgrade job crew & Focus seconds directly from `(targetBandEra, targetLevelInBand)`.
 * Enforces `MAX_SINGLE_UPGRADE_JOB_MINUTES = 360` for Era 4+ while keeping Era 1–3 identical.
 */
export function getUpgradeJobSpecForBand(
  bandEra: CivilizationEra,
  levelInBand: number,
  definitionId?: string
): JobSpec {
  const rule = UPGRADE_JOB_BAND_RULES[bandEra] ?? UPGRADE_JOB_BAND_RULES.STONE_AGE;
  const safeLvInBand =
    typeof levelInBand === 'number' && Number.isFinite(levelInBand) && levelInBand >= 1
      ? Math.floor(levelInBand)
      : 1;
  const rawMinutes =
    rule.baseDurationMinutes + rule.stepMinutes * Math.max(0, safeLvInBand - 1);
  const durationMinutes =
    typeof rule.maxDurationMinutes === 'number'
      ? Math.min(rule.maxDurationMinutes, rawMinutes)
      : rawMinutes;
  const isEarlyStoneCrew = bandEra === 'STONE_AGE' && safeLvInBand <= 3;
  return {
    crew: definitionId === 'line_dwelling' ? DWELLING_CREW_REQUIRED : isEarlyStoneCrew ? 1 : 2,
    durationSeconds: Math.max(60, durationMinutes * 60),
  };
}

/**
 * Single centralized design rule for upgrading L -> L+1 (ERA-3 + ERA-4b + ERA-5b band-aware).
 */
export function getUpgradeJobSpec(
  currentLevel: number,
  definition?: Pick<BuildingDefinition, 'id' | 'skinBands'>
): JobSpec {
  const { bandEra, levelInBand } = resolveUpgradeJobBand(currentLevel, definition);
  return getUpgradeJobSpecForBand(bandEra, levelInBand, definition?.id);
}

export interface EraMatchedPlaceJobSpec {
  readonly crewRequired: number;
  readonly durationSeconds: number;
  readonly startLevel: number;
}

/**
 * Computes crewRequired, base Focus seconds, and startLevel when placing a NEW building
 * in `currentEra` (ERA-4b + ERA-5b era-matched placement).
 * - Era 1–3 preserve exact 0.75 * totalSeconds behavior.
 * - Era 4+ (`CLASSICAL`+) cap discounted minutes at `MAX_ERA_MATCHED_PLACE_JOB_MINUTES = 480` (8h).
 * - `line_dwelling` always requires `DWELLING_CREW_REQUIRED` (1) crew across all Eras.
 */
export function getEraMatchedPlaceJobSpec(
  definition: Pick<BuildingDefinition, 'id' | 'unlockEra' | 'era' | 'maxLevel' | 'skinBands'>,
  currentEra: CivilizationEra
): EraMatchedPlaceJobSpec {
  const baseSpec = getPlaceJobSpec(definition.id);
  const unlockEra = definition.unlockEra ?? definition.era;
  let startLevel = 1;
  let matchedBandIndex = 0;
  if (isEraUnlocked(currentEra, unlockEra) && Array.isArray(definition.skinBands) && definition.skinBands.length > 0) {
    const byEraIdx = definition.skinBands.findIndex((b) => b.era === currentEra);
    if (byEraIdx !== -1) {
      startLevel = Math.max(1, Math.min(definition.maxLevel, definition.skinBands[byEraIdx].minLevel));
      matchedBandIndex = byEraIdx;
    } else {
      const lastIdx = definition.skinBands.length - 1;
      const last = definition.skinBands[lastIdx];
      startLevel = Math.max(1, Math.min(definition.maxLevel, last.minLevel));
      matchedBandIndex = Math.max(0, lastIdx);
    }
  }

  if (startLevel <= 1) {
    return {
      crewRequired: definition.id === 'line_dwelling' ? DWELLING_CREW_REQUIRED : baseSpec.crew,
      durationSeconds: baseSpec.durationSeconds,
      startLevel: 1,
    };
  }

  let totalSeconds = baseSpec.durationSeconds;
  for (let lv = 1; lv < startLevel; lv += 1) {
    totalSeconds += getUpgradeJobSpec(lv, definition).durationSeconds;
  }
  const rawDiscountedMinutes = Math.round((totalSeconds * 0.75) / 60);
  const cappedMinutes = isEraAtLeast(currentEra, 'CLASSICAL')
    ? Math.min(MAX_ERA_MATCHED_PLACE_JOB_MINUTES, rawDiscountedMinutes)
    : rawDiscountedMinutes;
  const durationSeconds = Math.max(MIN_CONSTRUCTION_DURATION_SECONDS, cappedMinutes * 60);
  const tierCrew =
    startLevel >= 11 || matchedBandIndex >= 2
      ? 3
      : startLevel >= 6 || matchedBandIndex >= 1
        ? 2
        : 0;
  const crewRequired =
    definition.id === 'line_dwelling' ? DWELLING_CREW_REQUIRED : Math.max(baseSpec.crew, tierCrew);

  return {
    crewRequired,
    durationSeconds,
    startLevel,
  };
}

/**
 * Computes additional concurrent ACTIVE job slots granted by completed Council Hall (`line_council`).
 * Scales dynamically across Eras (+1 slot per level, up to MAX_ACTIVE_CONSTRUCTION_JOBS_CAP = 14).
 */
export function getActiveCouncilJobSlots(
  buildings?: readonly Pick<BuildingInstance, 'id' | 'definitionId' | 'level'>[] | null,
  jobs?: readonly ConstructionJob[] | null
): number {
  if (!Array.isArray(buildings) || buildings.length === 0) {
    return 0;
  }
  const maxBonus = Math.max(
    0,
    MAX_ACTIVE_CONSTRUCTION_JOBS_CAP - BASE_ACTIVE_CONSTRUCTION_JOBS
  );
  let bonus = 0;
  for (const building of buildings) {
    if (!building || building.definitionId !== COUNCIL_BUILDING_DEFINITION_ID) {
      continue;
    }
    if (isBuildingUnderConstruction(building.id, jobs)) {
      continue;
    }
    const level =
      typeof building.level === 'number' && Number.isInteger(building.level) && building.level >= 1
        ? building.level
        : 1;
    bonus += level;
  }
  return Math.min(maxBonus, Math.max(0, bonus));
}

/**
 * Computes effective max concurrent ACTIVE job slots (4 baseline, +1 per Council level up to 14).
 */
export function getEffectiveMaxActiveJobs(
  buildings?: readonly Pick<BuildingInstance, 'id' | 'definitionId' | 'level'>[] | null,
  jobs?: readonly ConstructionJob[] | null
): number {
  return Math.min(
    MAX_ACTIVE_CONSTRUCTION_JOBS_CAP,
    BASE_ACTIVE_CONSTRUCTION_JOBS + getActiveCouncilJobSlots(buildings, jobs)
  );
}

function clampMaxActiveJobs(maxActiveJobs?: number): number {
  if (typeof maxActiveJobs === 'number' && Number.isFinite(maxActiveJobs) && maxActiveJobs >= 1) {
    return Math.min(MAX_ACTIVE_CONSTRUCTION_JOBS_CAP, Math.floor(maxActiveJobs));
  }
  return BASE_ACTIVE_CONSTRUCTION_JOBS;
}

/**
 * Computes total available villagers including permanent Founder villager (if chosen)
 * across all Eras in the unified `villagers[]` array.
 */
export function getTotalVillagerCount(
  villagers?: readonly Pick<VillagerLike, 'role'>[] | null,
  founderRole?: VillagerRole | null,
  founderRetired?: boolean | null
): number {
  const recruitedCount = Array.isArray(villagers) ? villagers.length : 0;
  const founderCount =
    !founderRetired && founderRole && isVillagerRole(founderRole) ? 1 : 0;
  return recruitedCount + founderCount;
}

/**
 * Checks whether a placed building instance currently has a pending/active 'place' job
 * (i.e. it is UNDER_CONSTRUCTION and gives 0 effect).
 */
export function isBuildingUnderConstruction(
  buildingId: string,
  jobs?: readonly ConstructionJob[] | null
): boolean {
  if (!Array.isArray(jobs) || !buildingId) {
    return false;
  }
  return jobs.some((job) => job.kind === 'place' && job.buildingId === buildingId);
}

/**
 * Retrieves the 'place' job for a building if it is currently under construction.
 */
export function getPlaceJobForBuilding(
  buildingId: string,
  jobs?: readonly ConstructionJob[] | null
): ConstructionJob | undefined {
  if (!Array.isArray(jobs) || !buildingId) {
    return undefined;
  }
  return jobs.find((job) => job.kind === 'place' && job.buildingId === buildingId);
}

/**
 * Retrieves all queued ('ACTIVE' | 'PENDING') upgrade jobs targeting `buildingId`,
 * sorted by ascending `targetLevel`.
 */
export function getUpgradeJobsForBuilding(
  buildingId: string,
  jobs?: readonly ConstructionJob[] | null
): readonly ConstructionJob[] {
  if (!Array.isArray(jobs) || !buildingId) {
    return [];
  }
  return jobs
    .filter((job) => job.kind === 'upgrade' && job.buildingId === buildingId)
    .sort((a, b) => (a.targetLevel ?? 0) - (b.targetLevel ?? 0));
}

/**
 * Returns the highest queued targetLevel for `instance`, or `instance.level` if none.
 */
export function getEffectiveTargetLevel(
  instance: Pick<BuildingInstance, 'id' | 'level'>,
  jobs?: readonly ConstructionJob[] | null
): number {
  let maxTarget = instance.level;
  if (!Array.isArray(jobs)) {
    return maxTarget;
  }
  for (const job of jobs) {
    if (
      job.kind === 'upgrade' &&
      job.buildingId === instance.id &&
      typeof job.targetLevel === 'number' &&
      Number.isInteger(job.targetLevel) &&
      job.targetLevel > maxTarget
    ) {
      maxTarget = job.targetLevel;
    }
  }
  return maxTarget;
}

/**
 * Checks whether a 4x4 chunk origin currently has a pending/active 'expand' clearing job.
 */
export function isChunkClearing(
  origin: GridCoordinate,
  jobs?: readonly ConstructionJob[] | null
): boolean {
  return getExpandJobAtOrigin(origin, jobs) !== undefined;
}

/**
 * Returns the 'expand' clearing job matching `origin`, if any.
 */
export function getExpandJobAtOrigin(
  origin: GridCoordinate,
  jobs?: readonly ConstructionJob[] | null
): ConstructionJob | undefined {
  if (!Array.isArray(jobs)) {
    return undefined;
  }
  return jobs.find(
    (job) =>
      job.kind === 'expand' &&
      job.origin !== undefined &&
      job.origin.x === origin.x &&
      job.origin.y === origin.y
  );
}

/**
 * Lists all chunk origins currently being cleared ('expand' jobs).
 */
export function getClearingOrigins(
  jobs?: readonly ConstructionJob[] | null
): readonly GridCoordinate[] {
  if (!Array.isArray(jobs)) {
    return [];
  }
  const origins: GridCoordinate[] = [];
  for (const job of jobs) {
    if (job.kind === 'expand' && job.origin) {
      origins.push({ x: job.origin.x, y: job.origin.y });
    }
  }
  return origins;
}

export interface CrewSummary {
  readonly totalCrew: number;
  readonly busyCrew: number;
  readonly freeCrew: number;
  readonly activeCount: number;
  readonly pendingCount: number;
}

/**
 * Computes current active/pending job counts and crew usage.
 */
export function getCrewSummary(
  jobs?: readonly ConstructionJob[] | null,
  villagers?: readonly Pick<VillagerLike, 'role'>[] | null,
  founderRole?: VillagerRole | null,
  founderRetired?: boolean | null
): CrewSummary {
  const totalCrew = getTotalVillagerCount(villagers, founderRole, founderRetired);
  let busyCrew = 0;
  let activeCount = 0;
  let pendingCount = 0;

  if (Array.isArray(jobs)) {
    for (const job of jobs) {
      if (job.status === 'ACTIVE') {
        activeCount += 1;
        busyCrew += Math.max(0, job.crewRequired);
      } else {
        pendingCount += 1;
      }
    }
  }

  return {
    totalCrew,
    busyCrew,
    freeCrew: Math.max(0, totalCrew - busyCrew),
    activeCount,
    pendingCount,
  };
}

export interface AssignJobsFifoResult {
  readonly jobs: readonly ConstructionJob[];
  readonly totalCrew: number;
  readonly busyCrew: number;
  readonly freeCrew: number;
  readonly activeCount: number;
}

/**
 * Determines the lowest remaining upgrade targetLevel per buildingId among incomplete upgrade jobs.
 * Ensures sequential serialization of queued upgrades targeting the same building.
 */
function buildLowestUpgradeTargetMap(jobs: readonly ConstructionJob[]): Map<string, number> {
  const lowestByBuilding = new Map<string, number>();
  for (const job of jobs) {
    if (job.kind === 'upgrade' && job.buildingId && typeof job.targetLevel === 'number') {
      const existing = lowestByBuilding.get(job.buildingId);
      if (existing === undefined || job.targetLevel < existing) {
        lowestByBuilding.set(job.buildingId, job.targetLevel);
      }
    }
  }
  return lowestByBuilding;
}

export interface JobScheduleOptions {
  readonly priorityJobIds?: readonly string[];
  readonly autoContinue?: boolean;
  readonly maxActiveJobs?: number;
  readonly buildings?: readonly Pick<BuildingInstance, 'id' | 'definitionId' | 'level'>[] | null;
}

/**
 * Pure FIFO auto-crew scheduler (Section A5 + ERA-3 Council slots):
 * - Maximum `maxActiveJobs` (4 baseline, 5 at Council Lv.1, 6 at Council Lv.2) concurrent ACTIVE jobs.
 * - Sum of ACTIVE crewRequired <= totalVillagers.
 * - Same-building 'upgrade' jobs run strictly sequentially in ascending targetLevel order.
 * - Preserves already-ACTIVE valid jobs; promotes PENDING jobs in FIFO array order
 *   whenever active slots (<maxActiveJobs) and free crew allow.
 */
export function assignJobsFifo(
  jobs: readonly ConstructionJob[],
  totalVillagers: number,
  maxActiveJobs: number = BASE_ACTIVE_CONSTRUCTION_JOBS
): AssignJobsFifoResult {
  const effectiveMaxActiveJobs = clampMaxActiveJobs(maxActiveJobs);
  const totalCrew =
    typeof totalVillagers === 'number' && Number.isFinite(totalVillagers) && totalVillagers > 0
      ? Math.floor(totalVillagers)
      : 0;

  if (!Array.isArray(jobs) || jobs.length === 0) {
    return {
      jobs: [],
      totalCrew,
      busyCrew: 0,
      freeCrew: totalCrew,
      activeCount: 0,
    };
  }

  const lowestUpgradeTarget = buildLowestUpgradeTargetMap(jobs);
  const assignedStatuses: ConstructionJobStatus[] = jobs.map(() => 'PENDING');
  const activeUpgradeBuildingIds = new Set<string>();

  let activeCount = 0;
  let busyCrew = 0;

  // Pass 1: Keep already-ACTIVE jobs (even if elders retired mid-job and totalCrew shrank!)
  for (let i = 0; i < jobs.length; i += 1) {
    const job = jobs[i];
    if (job.status !== 'ACTIVE') {
      continue;
    }
    if (activeCount >= effectiveMaxActiveJobs) {
      continue;
    }
    if (job.kind === 'upgrade' && job.buildingId) {
      const lowestTarget = lowestUpgradeTarget.get(job.buildingId);
      if (
        lowestTarget !== job.targetLevel ||
        activeUpgradeBuildingIds.has(job.buildingId)
      ) {
        continue;
      }
      activeUpgradeBuildingIds.add(job.buildingId);
    }
    assignedStatuses[i] = 'ACTIVE';
    activeCount += 1;
    busyCrew += job.crewRequired;
  }

  // Pass 2: Promote PENDING (and any demoted) jobs in strict FIFO order
  for (let i = 0; i < jobs.length; i += 1) {
    if (assignedStatuses[i] === 'ACTIVE') {
      continue;
    }
    if (activeCount >= effectiveMaxActiveJobs) {
      break;
    }
    const job = jobs[i];
    if (busyCrew + job.crewRequired > totalCrew) {
      continue;
    }
    if (job.kind === 'upgrade' && job.buildingId) {
      const lowestTarget = lowestUpgradeTarget.get(job.buildingId);
      if (
        lowestTarget !== job.targetLevel ||
        activeUpgradeBuildingIds.has(job.buildingId)
      ) {
        continue;
      }
      activeUpgradeBuildingIds.add(job.buildingId);
    }
    assignedStatuses[i] = 'ACTIVE';
    activeCount += 1;
    busyCrew += job.crewRequired;
  }

  const nextJobs = jobs.map((job, idx) =>
    job.status === assignedStatuses[idx]
      ? job
      : { ...job, status: assignedStatuses[idx] }
  );

  return {
    jobs: nextJobs,
    totalCrew,
    busyCrew,
    freeCrew: Math.max(0, totalCrew - busyCrew),
    activeCount,
  };
}

/**
 * Schedules construction jobs honoring optional pre-session priority ordering,
 * dynamic `maxActiveJobs` (4..6), and `autoContinue` flag.
 */
export function assignJobsWithSchedule(
  jobs: readonly ConstructionJob[],
  totalVillagers: number,
  options?: JobScheduleOptions
): AssignJobsFifoResult {
  const effectiveMaxActiveJobs =
    options?.maxActiveJobs !== undefined
      ? clampMaxActiveJobs(options.maxActiveJobs)
      : options?.buildings
        ? getEffectiveMaxActiveJobs(options.buildings, jobs)
        : BASE_ACTIVE_CONSTRUCTION_JOBS;

  if (
    !options ||
    (options.priorityJobIds === undefined && options.autoContinue !== false)
  ) {
    return assignJobsFifo(jobs, totalVillagers, effectiveMaxActiveJobs);
  }

  const totalCrew =
    typeof totalVillagers === 'number' && Number.isFinite(totalVillagers) && totalVillagers > 0
      ? Math.floor(totalVillagers)
      : 0;

  if (!Array.isArray(jobs) || jobs.length === 0) {
    return {
      jobs: [],
      totalCrew,
      busyCrew: 0,
      freeCrew: totalCrew,
      activeCount: 0,
    };
  }

  const autoContinue = options.autoContinue !== false;
  const lowestUpgradeTarget = buildLowestUpgradeTargetMap(jobs);
  const assignedStatuses: ConstructionJobStatus[] = jobs.map(() => 'PENDING');
  const activeUpgradeBuildingIds = new Set<string>();

  let activeCount = 0;
  let busyCrew = 0;

  const tryActivateAt = (idx: number): void => {
    if (idx < 0 || idx >= jobs.length || assignedStatuses[idx] === 'ACTIVE') {
      return;
    }
    if (activeCount >= effectiveMaxActiveJobs) {
      return;
    }
    const job = jobs[idx];
    if (busyCrew + job.crewRequired > totalCrew) {
      return;
    }
    if (job.kind === 'upgrade' && job.buildingId) {
      const lowestTarget = lowestUpgradeTarget.get(job.buildingId);
      if (
        lowestTarget !== job.targetLevel ||
        activeUpgradeBuildingIds.has(job.buildingId)
      ) {
        return;
      }
      activeUpgradeBuildingIds.add(job.buildingId);
    }
    assignedStatuses[idx] = 'ACTIVE';
    activeCount += 1;
    busyCrew += job.crewRequired;
  };

  if (options.priorityJobIds !== undefined) {
    const indexById = new Map<string, number>();
    jobs.forEach((job, idx) => indexById.set(job.id, idx));

    for (const rawId of options.priorityJobIds) {
      if (typeof rawId !== 'string') continue;
      const idx = indexById.get(rawId);
      if (idx !== undefined) {
        tryActivateAt(idx);
      }
    }

    if (autoContinue) {
      for (let i = 0; i < jobs.length; i += 1) {
        if (activeCount >= effectiveMaxActiveJobs) {
          break;
        }
        tryActivateAt(i);
      }
    }
  } else {
    // autoContinue === false without explicit priorityJobIds: preserve currently ACTIVE valid jobs only
    for (let i = 0; i < jobs.length; i += 1) {
      if (jobs[i].status === 'ACTIVE') {
        tryActivateAt(i);
      }
    }
  }

  const nextJobs = jobs.map((job, idx) =>
    job.status === assignedStatuses[idx]
      ? job
      : { ...job, status: assignedStatuses[idx] }
  );

  return {
    jobs: nextJobs,
    totalCrew,
    busyCrew,
    freeCrew: Math.max(0, totalCrew - busyCrew),
    activeCount,
  };
}

export type SessionJobAssignmentErrorCode =
  | 'SESSION_INVALID_JOB_ASSIGNMENT'
  | 'SESSION_JOB_NOT_FOUND'
  | 'SESSION_JOB_DUPLICATE'
  | 'SESSION_JOB_TOO_MANY'
  | 'SESSION_JOB_INSUFFICIENT_CREW'
  | 'SESSION_JOB_UPGRADE_ORDER';

export interface SessionJobAssignmentValidationResult {
  readonly valid: boolean;
  readonly errorCode?: SessionJobAssignmentErrorCode;
  readonly errorMessage?: string;
  readonly errorParams?: Record<string, string | number>;
  readonly totalAssignedCrew: number;
  readonly totalCrew: number;
}

/**
 * Validates explicit pre-session `assignedJobIds` selection against the live CivilizationState.
 * Used atomically inside `SessionCoordinator.startSession` under mutex lock and in simulator.
 */
export function validateSessionJobAssignment(params: {
  readonly jobs?: readonly ConstructionJob[] | null;
  readonly buildings?: readonly Pick<BuildingInstance, 'id' | 'definitionId' | 'level'>[] | null;
  readonly maxActiveJobs?: number;
  readonly villagers?: readonly Pick<VillagerLike, 'role'>[] | null;
  readonly founderRole?: VillagerRole | null;
  readonly founderRetired?: boolean | null;
  readonly assignedJobIds?: readonly string[];
}): SessionJobAssignmentValidationResult {
  const jobs = Array.isArray(params.jobs) ? params.jobs : [];
  const effectiveMaxActiveJobs =
    params.maxActiveJobs !== undefined
      ? clampMaxActiveJobs(params.maxActiveJobs)
      : params.buildings
        ? getEffectiveMaxActiveJobs(params.buildings, jobs)
        : BASE_ACTIVE_CONSTRUCTION_JOBS;
  const totalCrew = getTotalVillagerCount(
    params.villagers,
    params.founderRole,
    params.founderRetired
  );

  if (params.assignedJobIds === undefined) {
    return { valid: true, totalAssignedCrew: 0, totalCrew };
  }

  if (!Array.isArray(params.assignedJobIds)) {
    return {
      valid: false,
      errorCode: 'SESSION_INVALID_JOB_ASSIGNMENT',
      errorMessage: 'assignedJobIds must be an array of job IDs.',
      totalAssignedCrew: 0,
      totalCrew,
    };
  }

  if (params.assignedJobIds.length > effectiveMaxActiveJobs) {
    return {
      valid: false,
      errorCode: 'SESSION_JOB_TOO_MANY',
      errorMessage: `At most ${effectiveMaxActiveJobs} concurrent jobs can be assigned.`,
      errorParams: { max: effectiveMaxActiveJobs, selected: params.assignedJobIds.length },
      totalAssignedCrew: 0,
      totalCrew,
    };
  }

  const jobById = new Map<string, ConstructionJob>();
  for (const job of jobs) {
    jobById.set(job.id, job);
  }

  const lowestUpgradeTarget = buildLowestUpgradeTargetMap(jobs);
  const seenIds = new Set<string>();
  const seenUpgradeBuildings = new Set<string>();
  let totalAssignedCrew = 0;

  for (const rawId of params.assignedJobIds) {
    if (typeof rawId !== 'string' || rawId.trim().length === 0) {
      return {
        valid: false,
        errorCode: 'SESSION_INVALID_JOB_ASSIGNMENT',
        errorMessage: 'Job ID must be a non-empty string.',
        totalAssignedCrew,
        totalCrew,
      };
    }

    if (seenIds.has(rawId)) {
      return {
        valid: false,
        errorCode: 'SESSION_JOB_DUPLICATE',
        errorMessage: `Duplicate job ID '${rawId}' in session job assignment.`,
        errorParams: { jobId: rawId },
        totalAssignedCrew,
        totalCrew,
      };
    }
    seenIds.add(rawId);

    const job = jobById.get(rawId);
    if (!job) {
      return {
        valid: false,
        errorCode: 'SESSION_JOB_NOT_FOUND',
        errorMessage: `Assigned job '${rawId}' no longer exists.`,
        errorParams: { jobId: rawId },
        totalAssignedCrew,
        totalCrew,
      };
    }

    if (job.kind === 'upgrade' && job.buildingId) {
      const lowestTarget = lowestUpgradeTarget.get(job.buildingId);
      if (
        seenUpgradeBuildings.has(job.buildingId) ||
        (lowestTarget !== undefined && job.targetLevel !== lowestTarget)
      ) {
        return {
          valid: false,
          errorCode: 'SESSION_JOB_UPGRADE_ORDER',
          errorMessage: `Upgrade job '${rawId}' must wait for lower-level upgrade on the same building.`,
          errorParams: { jobId: rawId, buildingId: job.buildingId },
          totalAssignedCrew,
          totalCrew,
        };
      }
      seenUpgradeBuildings.add(job.buildingId);
    }

    totalAssignedCrew += Math.max(0, job.crewRequired);
  }

  if (totalAssignedCrew > totalCrew) {
    return {
      valid: false,
      errorCode: 'SESSION_JOB_INSUFFICIENT_CREW',
      errorMessage: `Selected jobs require ${totalAssignedCrew} villagers, but only ${totalCrew} available.`,
      errorParams: { required: totalAssignedCrew, available: totalCrew },
      totalAssignedCrew,
      totalCrew,
    };
  }

  return {
    valid: true,
    totalAssignedCrew,
    totalCrew,
  };
}

export interface ActiveJobCrewAssignment {
  readonly job: ConstructionJob;
  readonly villagers: readonly AnyVillager[];
}

export interface AssignVillagersToJobsResult {
  readonly assignments: readonly ActiveJobCrewAssignment[];
  readonly assignedVillagerIds: ReadonlySet<string>;
  readonly idleVillagers: readonly AnyVillager[];
}

const FOUNDER_POOL_ID = 'founder_villager';

/**
 * Deterministically maps real villagers (Founder first if present, then recruited Stone + Bronze + Iron villagers
 * ordered by `(recruitedAt, id)`) onto currently ACTIVE jobs (`<= 6`), giving each job
 * `job.crewRequired` distinct villagers without duplicating any villager across scenes.
 */
export function assignVillagersToActiveJobs(
  jobs?: readonly ConstructionJob[] | null,
  villagers?: readonly VillagerLike[] | null,
  founderRole?: VillagerRole | null,
  maxActiveJobs: number = MAX_ACTIVE_CONSTRUCTION_JOBS_CAP,
  founderRetired?: boolean | null
): AssignVillagersToJobsResult {
  const normalized: AnyVillager[] = Array.isArray(villagers)
    ? villagers.map((v) => ({
        ...v,
        era: resolveVillagerEra(v),
      }))
    : [];
  const recruited = [...normalized].sort(
    (a, b) => a.recruitedAt - b.recruitedAt || a.id.localeCompare(b.id)
  );

  const pool: AnyVillager[] = [];
  if (
    !founderRetired &&
    founderRole &&
    isVillagerRole(founderRole) &&
    !recruited.some((v) => v.id === FOUNDER_POOL_ID)
  ) {
    pool.push({ id: FOUNDER_POOL_ID, era: 'STONE_AGE', role: founderRole, recruitedAt: 0 });
  }
  pool.push(...recruited);

  const effectiveLimit = clampMaxActiveJobs(maxActiveJobs);
  const activeJobs = Array.isArray(jobs)
    ? jobs.filter((job) => job.status === 'ACTIVE').slice(0, effectiveLimit)
    : [];

  const assignments: ActiveJobCrewAssignment[] = [];
  const assignedVillagerIds = new Set<string>();
  let cursor = 0;

  for (const job of activeJobs) {
    const need = Math.max(0, Math.floor(job.crewRequired));
    const allocated: AnyVillager[] = [];
    for (let k = 0; k < need && cursor < pool.length; k += 1) {
      const villager = pool[cursor];
      cursor += 1;
      allocated.push(villager);
      assignedVillagerIds.add(villager.id);
    }
    assignments.push({ job, villagers: allocated });
  }

  const idleVillagers = pool.filter((v) => !assignedVillagerIds.has(v.id));

  return {
    assignments,
    assignedVillagerIds,
    idleVillagers,
  };
}

export interface AdvanceableCivilizationState {
  readonly schemaVersion: number;
  readonly era: CivilizationEra;
  readonly grid: GridMapSnapshot;
  readonly buildings: readonly BuildingInstance[];
  readonly villagers?: readonly VillagerLike[];
  readonly jobs?: readonly ConstructionJob[];
  readonly founderRole?: VillagerRole | null;
  readonly founderRetired?: boolean;
  readonly lastUpdated: number;
}

/**
 * Pure continuous event-step job simulation (Section A5 / A7 + Milestone 5E-2 + ERA-3 Council slots):
 * Advances all ACTIVE jobs by `validSeconds` integer Focus seconds.
 * When any job finishes mid-session (`dt < timeLeft`), applies its completion effects
 * (`place` lifts construction state, `upgrade` applies `targetLevel`, `expand` unlocks chunk),
 * recalculates active Council job slots, immediately runs `assignJobsWithSchedule`, and
 * carries remaining Focus seconds forward if `autoContinue !== false`.
 */
export function advanceJobs<T extends AdvanceableCivilizationState>(
  civState: T,
  validSeconds: number,
  options?: JobScheduleOptions
): T {
  const initialJobs = Array.isArray(civState.jobs) ? civState.jobs : [];
  if (initialJobs.length === 0) {
    return civState;
  }

  const totalCrew = getTotalVillagerCount(
    civState.villagers,
    civState.founderRole,
    civState.founderRetired
  );
  let timeLeft =
    typeof validSeconds === 'number' && Number.isFinite(validSeconds) && validSeconds > 0
      ? Math.floor(validSeconds)
      : 0;

  let workingBuildings: BuildingInstance[] = civState.buildings.map((b) => ({ ...b }));
  const computeStepOptions = (jobsSnapshot: readonly ConstructionJob[]): JobScheduleOptions => ({
    ...options,
    buildings: options?.buildings ?? workingBuildings,
    maxActiveJobs:
      options?.maxActiveJobs ??
      getEffectiveMaxActiveJobs(options?.buildings ?? workingBuildings, jobsSnapshot),
  });

  let workingJobs: readonly ConstructionJob[] = assignJobsWithSchedule(
    initialJobs,
    totalCrew,
    computeStepOptions(initialJobs)
  ).jobs;
  if (timeLeft <= 0) {
    const unchanged =
      workingJobs.length === initialJobs.length &&
      workingJobs.every((j, i) => j === initialJobs[i]);
    return unchanged
      ? civState
      : {
          ...civState,
          jobs: workingJobs,
        };
  }

  const gridMap = GridMap.fromSnapshot(civState.grid);
  let gridModified = false;
  let buildingsModified = false;

  while (timeLeft > 0) {
    let minActiveRemaining = Number.POSITIVE_INFINITY;
    for (const job of workingJobs) {
      if (job.status === 'ACTIVE' && job.remainingSeconds > 0 && job.remainingSeconds < minActiveRemaining) {
        minActiveRemaining = job.remainingSeconds;
      }
    }

    if (!Number.isFinite(minActiveRemaining)) {
      break;
    }

    const dt = Math.min(timeLeft, minActiveRemaining);
    if (dt <= 0) {
      break;
    }
    timeLeft -= dt;

    const remainingJobs: ConstructionJob[] = [];

    for (const job of workingJobs) {
      if (job.status !== 'ACTIVE') {
        remainingJobs.push(job);
        continue;
      }

      const nextRemaining = Math.max(0, job.remainingSeconds - dt);
      if (nextRemaining > 0) {
        remainingJobs.push({
          ...job,
          remainingSeconds: nextRemaining,
        });
        continue;
      }

      // Job completed at this event step
      if (job.kind === 'upgrade' && job.buildingId && typeof job.targetLevel === 'number') {
        const idx = workingBuildings.findIndex((b) => b.id === job.buildingId);
        if (idx !== -1) {
          const prevSpent = workingBuildings[idx].totalCoinsSpent;
          const jobPaid =
            typeof job.paidCoins === 'number' &&
            Number.isFinite(job.paidCoins) &&
            job.paidCoins > 0
              ? job.paidCoins
              : 0;
          workingBuildings[idx] = {
            ...workingBuildings[idx],
            level: Math.max(workingBuildings[idx].level, job.targetLevel),
            ...(typeof prevSpent === 'number' && Number.isFinite(prevSpent)
              ? { totalCoinsSpent: prevSpent + jobPaid }
              : {}),
          };
          buildingsModified = true;
        }
      } else if (job.kind === 'expand' && job.origin) {
        const expRes = gridMap.expandChunk(job.origin);
        if (expRes.success) {
          gridModified = true;
        }
      }
      // For 'place', building instance is already at level 1 in `workingBuildings`;
      // removing the 'place' job activates its effects immediately.
    }

    workingJobs = assignJobsWithSchedule(
      remainingJobs,
      totalCrew,
      computeStepOptions(remainingJobs)
    ).jobs;
  }

  return {
    ...civState,
    grid: gridModified ? gridMap.toSnapshot() : civState.grid,
    buildings: buildingsModified ? workingBuildings : civState.buildings,
    jobs: workingJobs,
  };
}

/**
 * Pure non-mutating live UI preview helper (Milestone 5E-1 Section B3 / 5E-2):
 * Projects job countdown & schedule transitions for `elapsedSeconds` of active Focus
 * without touching persistent storage or timestamps.
 */
export function projectJobs<T extends AdvanceableCivilizationState>(
  civState: T,
  elapsedSeconds: number,
  options?: JobScheduleOptions
): T {
  return advanceJobs(civState, elapsedSeconds, options);
}
