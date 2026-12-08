import { getBuildingDefinition } from '../civilization/buildingCatalog.ts';
import {
  BuildingInstance,
  CIVILIZATION_ERAS,
  CivilizationEra,
  getEraIndex,
} from '../civilization/buildingTypes.ts';
import { calculateTotalBuildingCoinsSpent } from '../civilization/buildingUpgrade.ts';
import { getCappedCivilizationCoinBonusRate } from '../civilization/civilizationBonusHelper.ts';
import type { CivilizationState } from '../civilization/civilizationState.ts';
import { ConstructionJob, isBuildingUnderConstruction } from '../civilization/jobs.ts';
import type { DailyStatRecord } from '../../types/storageSchema.ts';
import {
  dateKeyToEpochDay,
  epochDayToDateKey,
  resolveRecordCompletedFocusMinutes,
} from './statsAggregator.ts';

export interface MedievalWeeklyRoiCycle {
  readonly weekIndex: number;
  readonly startISO: string;
  readonly endISO: string;
  readonly focusMinutes: number;
  readonly coinsEarned: number;
  readonly completedSessions: number;
  readonly coinsPerHour: number;
}

export interface MedievalEraContribution {
  readonly era: CivilizationEra;
  readonly buildingCount: number;
  readonly totalLevels: number;
  readonly coinsInvested: number;
}

export interface MedievalRoiSummary {
  readonly weeklyCycles: readonly MedievalWeeklyRoiCycle[];
  readonly eraContributions: readonly MedievalEraContribution[];
  readonly totalFocusMinutes28: number;
  readonly totalCoinsEarned28: number;
  readonly currentCoinsPerHour: number;
  readonly activeCoinBonusRate: number;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function sanitizeNonNeg(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Computes the 4-week rolling ROI cycle chart + Era building contribution breakdown
 * unlocked by `line_keep` Lv.1 (`focus_metric_medieval_roi`).
 * Strictly read-only, deterministic, zero Date.now(), zero Math.random().
 */
export function computeMedievalRoiSummary(
  dailyStats: Record<string, DailyStatRecord> | null | undefined,
  todayDateKey: string,
  civilizationState?:
    | Pick<
        CivilizationState,
        'era' | 'buildings' | 'villagers' | 'jobs' | 'founderRole' | 'founderRetired'
      >
    | null,
  jobsOverride?: readonly ConstructionJob[] | null
): MedievalRoiSummary {
  const anchorEpoch = dateKeyToEpochDay(todayDateKey) ?? dateKeyToEpochDay('2026-01-01')!;
  const stats = dailyStats && typeof dailyStats === 'object' ? dailyStats : {};

  const weeklyCycles: MedievalWeeklyRoiCycle[] = [];
  let totalFocusMinutes28 = 0;
  let totalCoinsEarned28 = 0;

  for (let w = 0; w < 4; w += 1) {
    const startOffset = -27 + w * 7;
    const endOffset = startOffset + 6;
    const startISO = epochDayToDateKey(anchorEpoch + startOffset);
    const endISO = epochDayToDateKey(anchorEpoch + endOffset);

    let focusMinutes = 0;
    let coinsEarned = 0;
    let completedSessions = 0;

    for (let offset = startOffset; offset <= endOffset; offset += 1) {
      const key = epochDayToDateKey(anchorEpoch + offset);
      const rec = stats[key];
      if (!rec) continue;
      focusMinutes += resolveRecordCompletedFocusMinutes(rec);
      coinsEarned += sanitizeNonNeg(rec.coinsEarned);
      completedSessions += Math.floor(sanitizeNonNeg(rec.completedSessions));
    }

    totalFocusMinutes28 += focusMinutes;
    totalCoinsEarned28 += coinsEarned;

    const coinsPerHour = focusMinutes > 0 ? round1((coinsEarned * 60) / focusMinutes) : 0;
    weeklyCycles.push({
      weekIndex: w + 1,
      startISO,
      endISO,
      focusMinutes,
      coinsEarned,
      completedSessions,
      coinsPerHour,
    });
  }

  const currentEra: CivilizationEra =
    civilizationState && getEraIndex(civilizationState.era) !== -1
      ? civilizationState.era
      : 'STONE_AGE';
  const currentEraIdx = Math.max(0, getEraIndex(currentEra));
  const buildings: readonly BuildingInstance[] = Array.isArray(civilizationState?.buildings)
    ? civilizationState!.buildings
    : [];
  const jobs = jobsOverride !== undefined ? jobsOverride : civilizationState?.jobs;

  const bucketByEra = new Map<
    CivilizationEra,
    { buildingCount: number; totalLevels: number; coinsInvested: number }
  >();
  for (let i = 0; i <= currentEraIdx; i += 1) {
    bucketByEra.set(CIVILIZATION_ERAS[i], {
      buildingCount: 0,
      totalLevels: 0,
      coinsInvested: 0,
    });
  }

  for (const instance of buildings) {
    if (!instance || typeof instance.definitionId !== 'string') continue;
    if (isBuildingUnderConstruction(instance.id, jobs)) continue;
    const def = getBuildingDefinition(instance.definitionId);
    if (!def) continue;
    const unlockEra = def.unlockEra ?? def.era;
    let bucket = bucketByEra.get(unlockEra);
    if (!bucket) {
      bucket = { buildingCount: 0, totalLevels: 0, coinsInvested: 0 };
      bucketByEra.set(unlockEra, bucket);
    }
    const level =
      typeof instance.level === 'number' && Number.isInteger(instance.level) && instance.level >= 1
        ? instance.level
        : 1;
    bucket.buildingCount += 1;
    bucket.totalLevels += level;
    bucket.coinsInvested += calculateTotalBuildingCoinsSpent(def, level);
  }

  const eraContributions: MedievalEraContribution[] = [];
  for (let i = 0; i <= currentEraIdx; i += 1) {
    const era = CIVILIZATION_ERAS[i];
    const data = bucketByEra.get(era)!;
    eraContributions.push({
      era,
      buildingCount: data.buildingCount,
      totalLevels: data.totalLevels,
      coinsInvested: data.coinsInvested,
    });
  }

  const currentCoinsPerHour =
    totalFocusMinutes28 > 0 ? round1((totalCoinsEarned28 * 60) / totalFocusMinutes28) : 0;
  const activeCoinBonusRate = civilizationState
    ? getCappedCivilizationCoinBonusRate({
        era: civilizationState.era,
        buildings,
        villagers: civilizationState.villagers,
        jobs,
        founderRole: civilizationState.founderRole,
        founderRetired: civilizationState.founderRetired,
      })
    : 0;

  return {
    weeklyCycles,
    eraContributions,
    totalFocusMinutes28,
    totalCoinsEarned28,
    currentCoinsPerHour,
    activeCoinBonusRate,
  };
}
