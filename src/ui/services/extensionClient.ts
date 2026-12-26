import {
  ExtensionMessage,
  MessageResponse,
  FullSessionStateResponse,
  StartSessionPayload,
  PlaceBuildingPayload,
  PurchaseBuildingsPayload,
  ConfirmPlacementsPayload,
  RemovePathsPayload,
  UpdatePathConnectionsPayload,
  RemoveBuildingPayload,
  UpgradeBuildingPayload,
  UpgradeBuildingToLevelPayload,
  ExpandLandPayload,
  RecruitVillagerPayload,
  CancelConstructionJobPayload,
  SelectFounderPayload,
  AdvanceEraPayload,
  PlaceBuildingResponseData,
  PurchaseBuildingsResponseData,
  ConfirmPlacementsResponseData,
  RemovePathsResponseData,
  UpdatePathConnectionsResponseData,
  RemoveBuildingResponseData,
  UpgradeBuildingResponseData,
  UpgradeBuildingToLevelResponseData,
  ExpandLandResponseData,
  RecruitVillagerResponseData,
  CancelConstructionJobResponseData,
  SelectFounderResponseData,
  EraAdvanceStatusResponseData,
  AdvanceEraResponseData,
  MusicStateResponseData,
  MusicPlayPayload,
  MusicSeekPayload,
  MusicSetVolumePayload,
  MusicSetShufflePayload,
  MusicSetRepeatPayload,
  ClaimQuestRewardPayload,
  ClaimQuestRewardResponseData,
  GetQuestStateResponseData,
  GetAwardsStateResponseData,
  MarkAwardsSeenPayload,
  MarkAwardsSeenResponseData,
  BackupInfoResponseData,
  ExportSaveResponseData,
  ImportSavePayload,
  ImportSaveResponseData,
  UndoImportSaveResponseData,
} from '../../types/messages.ts';
import {
  AwardCounters,
  AwardEvaluationContext,
  AwardState,
} from '../../types/awards.ts';
import {
  areAllActiveDailyQuestsClaimed,
  buildAwardViewModels,
  countUnseenAwards,
  createInitialAwardState,
  evaluateAwards,
  markAwardsAsSeen,
  recordPerfectDayInCounters,
  sanitizeAwardState,
} from '../../core/awards/index.ts';
import { QuestErrorCode, QuestPeriod, QuestProgress, QuestState } from '../../types/quests.ts';
import { extractCodedError } from '../../types/errors.ts';
import {
  LOFI_BASE_URL,
  LOFI_CATALOG_CACHE_TTL_MS,
  LOFI_CATALOG_URL,
  fetchRemoteMusicCatalog,
  getTrackById,
  isCatalogCacheFresh,
  resolveTrackStreamUrl,
} from '../../data/musicCatalog.ts';
import {
  CachedMusicCatalog,
  MusicPlayerState,
  MusicTrack,
  RepeatMode,
} from '../../types/music.ts';
import { getEraAdvanceOverride } from './devRuntimeBridge.ts';
import { deriveMusicIntent } from '../../background/musicCoordinator.ts';
import {
  AmbienceState,
  AmbienceStateResponseData,
  AmbienceStatusSnapshot,
} from '../../types/ambience.ts';
import {
  createDefaultAmbienceState,
  deriveAmbienceIntent,
  sanitizeAmbienceState,
  validateAmbienceStatePayload,
} from '../../core/audio/ambience/index.ts';
import { AmbienceAudioEngine, createAmbienceAudioEngine } from '../../offscreen/ambienceEngine.ts';
import { isWebsiteBlockingActive } from '../../background/blockingCoordinator.ts';
import type { BlockingDiagnosticSnapshot } from '../../core/blocking/blockedReturn.ts';
import { FocusProfile } from '../../types/profiles.ts';
import { SessionSnapshot } from '../../types/session.ts';
import { PlayerEconomy } from '../../types/economy.ts';
import { DailyStatRecord, UserSettings } from '../../types/storageSchema.ts';
import { isValidThemeMode, writeCachedThemeMode } from '../../core/theme/themeMode.ts';
import { isValidGraphicsSettings, sanitizeGraphicsSettings } from '../../core/graphics/graphicsSettings.ts';
import { MultiplierRules } from '../../core/reward/multiplierRules.ts';
import { evaluateRunningStopwatchGap } from '../../core/timer/stopwatchSleep.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  CivilizationState,
  calculateInventoryRefundCoins,
  createInitialCivilizationState,
  getInventoryCountByDefinition,
  isValidEra,
} from '../../core/civilization/civilizationState.ts';
import { GridMap } from '../../core/civilization/gridMap.ts';
import {
  BUILDING_DEMOLISH_REFUND_RATE,
  CHUNK_WIDTH,
  CHUNK_HEIGHT,
  INITIAL_CHUNK_COUNT,
  ERA_ADVANCE_ENABLED,
  ERA_ADVANCE_UNCAPPED,
  MIN_CONSTRUCTION_DURATION_SECONDS,
  RELEASE_MAX_ERA,
} from '../../core/civilization/constants.ts';
import { getFootprintCoordinates, isValidCoordinate } from '../../core/civilization/placementValidator.ts';
import { evaluateExpansion } from '../../core/civilization/landExpansion.ts';
import {
  calculateGrossPlacementCost,
  getBuildingDefinition,
} from '../../core/civilization/buildingCatalog.ts';
import {
  BuildingInstance,
  CIVILIZATION_ERAS,
  CivilizationEra,
  InventoryItemStack,
  PATH_ITEM_ID,
  PathTileRecord,
  isEraUnlocked,
} from '../../core/civilization/buildingTypes.ts';
import {
  MAX_CONFIRM_PATHS_BATCH_SIZE,
  MAX_CONFIRM_PLACEMENTS_BATCH_SIZE,
  MAX_PATH_PURCHASE_BATCH_SIZE,
  MAX_PURCHASE_BATCH_SIZE,
  MAX_UPDATE_PATH_EDGES_BATCH_SIZE,
  addItemsToInventory,
  countInventoryUnitsTotal,
  getOwnershipLimitCheck,
  hasProcessedClientTxId,
  isValidClientTxId,
  overwritePathsUnderCoords,
  popUnitCostFromInventory,
  popUnitFromInventory,
  recordClientTxId,
  removePathsAtCoords,
} from '../../core/civilization/inventoryAndShop.ts';
import { getPathUnitCost, isPathEraUnlocked } from '../../core/civilization/pathPricing.ts';
import {
  getCardinalDir,
  reconcileRailAdjacencyOnCommit,
  sanitizeRailTopology,
  toPathCoordKey,
  toggleRailEdge,
} from '../../core/civilization/pathRules.ts';
import {
  clearBuildDraft,
  getPlacementBatchRequiredCrew,
} from '../../core/civilization/buildDraft.ts';
import {
  calculateBuildingDemolishRefund,
  canPlaceAnotherBuildingOfCategory,
  evaluateBuildingUnlockRequirements,
  evaluateBuildingUpgrade,
} from '../../core/civilization/buildingUpgrade.ts';
import { evaluateMultiLevelUpgradePlan } from '../../core/civilization/multiLevelUpgrade.ts';
import {
  LEGACY_DWELLING_IDS_BY_ERA,
  VILLAGE_CAVE_DEFINITION_ID,
  Villager,
  applyVillagerRecruitment,
  evaluateVillagerRecruitmentForEra,
  getVillagersForEra,
  normalizeRecruitedHistory,
  settleVillagerRetirements,
  triggerDwellingElderTransitionIfReady,
} from '../../core/civilization/villager.ts';
import {
  ConstructionJob,
  EXPAND_JOB_SPEC,
  advanceJobs,
  assignJobsFifo,
  getClearingOrigins,
  getEffectiveMaxActiveJobs,
  getEraMatchedPlaceJobSpec,
  getExpandJobAtOrigin,
  getPlaceJobForBuilding,
  getTotalVillagerCount,
  getUpgradeJobSpec,
  getUpgradeJobsForBuilding,
  validateSessionJobAssignment,
} from '../../core/civilization/jobs.ts';
import {
  getVillagerRoleEra,
  isAnyVillagerRole,
  isVillagerRole,
} from '../components/civilization/spriteRegistry.ts';
import { calculatePlayerLevel } from '../../core/economy/levelSystem.ts';
import { DEFAULT_REWARD_CONFIG, RewardEngine } from '../../core/reward/rewardEngine.ts';
import {
  extractCappedCivilizationCoinBonuses,
  getCivilizationEffectSummary,
} from '../../core/civilization/civilizationBonusHelper.ts';
import {
  applyCostDiscount,
  applyDurationDiscount,
  getVillagerRoleCounts,
} from '../../core/civilization/villagerBuffs.ts';
import {
  applyEraAdvance,
  evaluateEraAdvance,
  getEffectiveMaxLevel,
  getNextEra,
} from '../../core/civilization/eraRules.ts';
import {
  aggregateCoinBonus,
  getCoinBonusMultiplier,
} from '../../core/economy/coinBonus.ts';
import { TimeCalculator } from '../../core/timer/timeCalculator.ts';
import { isSupportedLocale } from '../../i18n/translator.ts';
import { DomainNormalizer } from '../../core/profiles/domainNormalizer.ts';
import { getLocalDateKey } from '../../core/utils/dateUtils.ts';
import {
  addDaysToDateKey,
  calculateCompletedLifetimeFocusMinutes,
  isValidDateKey,
  resolveRecordCompletedFocusMinutes,
} from '../../core/stats/statsAggregator.ts';
import { ALL_QUEST_DEFINITIONS, getQuestDefinition } from '../../core/quests/questCatalog.ts';
import { getResetCountdown } from '../../core/quests/questDates.ts';
import {
  applyCompletedSession,
  claimQuest,
  countUnclaimed,
  createInitialQuestState,
  getActiveQuestDefinitions,
  makeClaimLedgerKey,
  rolloverQuestState,
  toQuestOutcomeDelta,
} from '../../core/quests/questEngine.ts';
import { dispatchSimMessagePlugin, registerSimStateAdapter } from './devRuntimeBridge.ts';

const rewardEngine = new RewardEngine();

// Detect whether running in live Chrome extension environment
export const isChromeExtension = (): boolean => {
  return (
    typeof chrome !== 'undefined' &&
    typeof chrome.runtime !== 'undefined' &&
    typeof chrome.runtime.sendMessage === 'function'
  );
};

// Detect whether running inside Vite Dev Server (excluded from production build & Node tests)
export function isDevServerMockMode(): boolean {
  return (
    typeof import.meta !== 'undefined' &&
    typeof import.meta.env !== 'undefined' &&
    import.meta.env.DEV === true
  );
}

export const DEV_SERVER_MOCK_LIMITS = {
  focusCoins: 999_999_999,
  totalXP: 4_999_000_000, // Resolves cleanly to Lv. 9999 via calculatePlayerLevel
  lifetimeFocusMinutes: 999_999,
  dailyFocusMinutes: 1440,
  dailyCompletedSessions: 999,
  dailyCoinsEarned: 999_999,
  dailyXpEarned: 999_999,
  questStreakDays: 999,
} as const;

export function createInitialMockState(
  devServerMode: boolean = isDevServerMockMode(),
  nowMs: number = Date.now()
): FullSessionStateResponse {
  const todayKey = getLocalDateKey(nowMs);
  if (devServerMode) {
    return {
      currentSession: null,
      activeProfile: {
        id: 'profile-study-research',
        name: 'Study & Research',
        allowedDomains: [],
        isDefault: true,
        createdAt: nowMs,
        updatedAt: nowMs,
      },
      economy: {
        focusCoins: DEV_SERVER_MOCK_LIMITS.focusCoins,
        totalXP: DEV_SERVER_MOCK_LIMITS.totalXP,
        level: calculatePlayerLevel(DEV_SERVER_MOCK_LIMITS.totalXP),
      },
      todayStats: {
        date: todayKey,
        totalFocusMinutes: DEV_SERVER_MOCK_LIMITS.dailyFocusMinutes,
        completedSessions: DEV_SERVER_MOCK_LIMITS.dailyCompletedSessions,
        abandonedSessions: 0,
        coinsEarned: DEV_SERVER_MOCK_LIMITS.dailyCoinsEarned,
        xpEarned: DEV_SERVER_MOCK_LIMITS.dailyXpEarned,
      },
      isBlockingActive: false,
      lifetimeFocusMinutes: DEV_SERVER_MOCK_LIMITS.lifetimeFocusMinutes,
      settings: {
        soundEnabled: false,
        notificationsEnabled: true,
      },
    };
  }

  return {
    currentSession: null,
    activeProfile: {
      id: 'profile-study-research',
      name: 'Study & Research',
      allowedDomains: [],
      isDefault: true,
      createdAt: nowMs,
      updatedAt: nowMs,
    },
    economy: {
      focusCoins: 120,
      totalXP: 450,
      level: 3,
    },
    todayStats: {
      date: todayKey,
      totalFocusMinutes: 50,
      completedSessions: 2,
      abandonedSessions: 0,
      coinsEarned: 100,
      xpEarned: 250,
    },
    isBlockingActive: false,
    lifetimeFocusMinutes: 50,
    settings: {
      soundEnabled: false,
      notificationsEnabled: true,
    },
  };
}

// Fallback in-memory mock state for web browser preview
let mockState: FullSessionStateResponse = createInitialMockState();
let mockCustomDailyStats: Record<string, DailyStatRecord> | null = null;

const SIM_DURATION_PATTERN = [25, 45, 60, 30, 85, 50, 70] as const;

/**
 * Deterministic ~405-day DailyStatRecord generator for standalone web preview.
 * Zero Math.random() calls; includes rest weeks, gap days, a 16-day historical
 * streak, and a 5-day current streak ending on `todayDateKey`.
 * In Vite Dev Server (`devServerMode === true`), maximizes all metrics for testing.
 */
export function buildSimulatedDailyStats(
  todayDateKey: string,
  liveTodayStats?: DailyStatRecord | null,
  devServerMode: boolean = isDevServerMockMode()
): Record<string, DailyStatRecord> {
  const anchor = isValidDateKey(todayDateKey) ? todayDateKey : getLocalDateKey();
  const records: Record<string, DailyStatRecord> = {};

  for (let offset = -404; offset <= 0; offset++) {
    const key = addDaysToDateKey(anchor, offset);
    if (!key) continue;

    if (devServerMode) {
      if (offset === 0 && liveTodayStats && liveTodayStats.date === anchor) {
        records[key] = { ...liveTodayStats };
      } else {
        records[key] = {
          date: key,
          totalFocusMinutes: DEV_SERVER_MOCK_LIMITS.dailyFocusMinutes,
          completedSessions: DEV_SERVER_MOCK_LIMITS.dailyCompletedSessions,
          abandonedSessions: 0,
          coinsEarned: DEV_SERVER_MOCK_LIMITS.dailyCoinsEarned,
          xpEarned: DEV_SERVER_MOCK_LIMITS.dailyXpEarned,
        };
      }
      continue;
    }

    if (offset === 0) {
      if (liveTodayStats && liveTodayStats.date === anchor) {
        records[key] = { ...liveTodayStats };
      } else {
        records[key] = {
          date: key,
          totalFocusMinutes: 50,
          completedSessions: 2,
          abandonedSessions: 0,
          coinsEarned: 100,
          xpEarned: 250,
        };
      }
      continue;
    }

    // Recent 4 days leading into today -> guarantees current 5-day active streak
    if (offset >= -4 && offset <= -1) {
      const mins = [75, 40, 55, 35][-offset - 1];
      const completed = Math.max(1, Math.floor(mins / 25));
      records[key] = {
        date: key,
        totalFocusMinutes: mins,
        completedSessions: completed,
        abandonedSessions: 0,
        coinsEarned: mins * 2,
        xpEarned: mins * 5,
      };
      continue;
    }

    // 3-day break immediately before current streak
    if (offset >= -7 && offset <= -5) {
      if (offset === -6) {
        records[key] = {
          date: key,
          totalFocusMinutes: 0,
          completedSessions: 0,
          abandonedSessions: 1,
          coinsEarned: 0,
          xpEarned: 0,
        };
      }
      continue;
    }

    const backIdx = -offset;

    // 16-day unbroken historical focus streak [-90 .. -75]
    if (offset >= -90 && offset <= -75) {
      const mins = 45 + (backIdx % 5) * 15;
      const completed = Math.max(1, Math.floor(mins / 25));
      records[key] = {
        date: key,
        totalFocusMinutes: mins,
        completedSessions: completed,
        abandonedSessions: backIdx % 13 === 0 ? 1 : 0,
        coinsEarned: mins * 2,
        xpEarned: mins * 5,
      };
      continue;
    }

    // Periodic full rest weeks (every 8th week) and regular gap days
    if (Math.floor(backIdx / 7) % 8 === 3) {
      continue;
    }
    if (backIdx % 7 === 0 || backIdx % 11 === 2) {
      continue;
    }

    const mins = SIM_DURATION_PATTERN[backIdx % SIM_DURATION_PATTERN.length];
    const completed = Math.max(1, Math.floor(mins / 25));
    const abandoned = backIdx % 9 === 0 ? 1 : 0;
    records[key] = {
      date: key,
      totalFocusMinutes: mins,
      completedSessions: completed,
      abandonedSessions: abandoned,
      coinsEarned: mins * 2,
      xpEarned: mins * 5,
    };
  }

  return records;
}

let mockProfiles: FocusProfile[] = [
  {
    id: 'profile-study-research',
    name: 'Study & Research',
    allowedDomains: [],
    isDefault: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
  {
    id: 'profile-deep-work-coding',
    name: 'Deep Work / Coding',
    allowedDomains: ['github.com', 'stackoverflow.com'],
    isDefault: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
];

// Fallback in-memory mock civilization state
let mockCivilizationState: CivilizationState = createInitialCivilizationState();
let mockGridMap: GridMap = GridMap.fromSnapshot(mockCivilizationState.grid);

export function createInitialSimulatedQuestState(
  nowMs: number = Date.now(),
  devServerMode: boolean = isDevServerMockMode()
): QuestState {
  const todayKey = getLocalDateKey(nowMs);
  const initial = createInitialQuestState(nowMs);

  if (devServerMode) {
    const daily: Record<string, QuestProgress> = {};
    const weekly: Record<string, QuestProgress> = {};
    for (const def of getActiveQuestDefinitions('DAILY', initial)) {
      daily[def.id] = {
        questId: def.id,
        period: def.period,
        progress: def.target,
        target: def.target,
        completed: true,
        claimed: false,
        claimedAt: null,
      };
    }
    for (const def of getActiveQuestDefinitions('WEEKLY', initial)) {
      weekly[def.id] = {
        questId: def.id,
        period: def.period,
        progress: def.target,
        target: def.target,
        completed: true,
        claimed: false,
        claimedAt: null,
      };
    }
    return {
      ...initial,
      daily,
      weekly,
      weeklyActiveDateKeys: [todayKey],
      streak: {
        currentDays: DEV_SERVER_MOCK_LIMITS.questStreakDays,
        longestDays: DEV_SERVER_MOCK_LIMITS.questStreakDays,
        lastCompletedDateKey: todayKey,
      },
    };
  }

  return applyCompletedSession(
    initial,
    {
      completedDateKey: todayKey,
      completedFocusMinutes: 25,
    },
    nowMs
  );
}

let mockQuestState: QuestState = createInitialSimulatedQuestState();
let mockAwardState: AwardState = createInitialAwardState();

function getSimulatedDailyStatsMap(nowMs: number): Record<string, DailyStatRecord> {
  const todayKey = getLocalDateKey(nowMs);
  return mockCustomDailyStats
    ? {
        ...mockCustomDailyStats,
        ...(mockState.todayStats && mockState.todayStats.date === todayKey
          ? { [todayKey]: { ...mockState.todayStats } }
          : {}),
      }
    : buildSimulatedDailyStats(todayKey, mockState.todayStats);
}

function buildMockAwardContext(nowMs: number): AwardEvaluationContext {
  return {
    economy: mockState.economy,
    dailyStats: getSimulatedDailyStatsMap(nowMs),
    quests: mockQuestState,
    civilization: mockCivilizationState,
    todayDateKey: getLocalDateKey(nowMs),
    nowMs,
  };
}

let mockEraAdvanceEnabledForTest: boolean | null = null;

export function setMockEraAdvanceEnabledForTest(enabled: boolean | null): void {
  mockEraAdvanceEnabledForTest = enabled;
}

function isMockEraAdvanceEnabled(): boolean {
  if (mockEraAdvanceEnabledForTest !== null) {
    return mockEraAdvanceEnabledForTest;
  }
  const runtimeOverride = getEraAdvanceOverride();
  if (runtimeOverride !== null) {
    return runtimeOverride;
  }
  return ERA_ADVANCE_ENABLED;
}

function isMockEraAdvanceUncapped(): boolean {
  if (mockEraAdvanceEnabledForTest !== null) {
    return mockEraAdvanceEnabledForTest;
  }
  if (getEraAdvanceOverride() === true) {
    return true;
  }
  return ERA_ADVANCE_UNCAPPED;
}

function isEraBeyondReleaseCapLocal(era: CivilizationEra | null): boolean {
  if (!era) return false;
  return CIVILIZATION_ERAS.indexOf(era) > CIVILIZATION_ERAS.indexOf(RELEASE_MAX_ERA);
}

function getMockCompletedLifetimeFocusMinutes(nowMs: number): number {
  const dailyStats = getSimulatedDailyStatsMap(nowMs);
  return mockCustomDailyStats
    ? calculateCompletedLifetimeFocusMinutes(dailyStats)
    : mockState.lifetimeFocusMinutes ?? calculateCompletedLifetimeFocusMinutes(dailyStats);
}

function getMockEraAdvanceEvaluation(nowMs: number) {
  const playerLevel = Math.min(
    mockState.economy.level ?? calculatePlayerLevel(mockState.economy.totalXP),
    calculatePlayerLevel(mockState.economy.totalXP)
  );
  const totalFocusMinutes = getMockCompletedLifetimeFocusMinutes(nowMs);
  const landExpansions = Math.max(0, mockCivilizationState.grid.chunks.length - INITIAL_CHUNK_COUNT);
  const inventoryRefundCoins = calculateInventoryRefundCoins(mockCivilizationState.inventory);
  return evaluateEraAdvance({
    era: mockCivilizationState.era,
    buildings: mockCivilizationState.buildings,
    villagers: mockCivilizationState.villagers,
    jobs: mockCivilizationState.jobs,
    founderRole: mockCivilizationState.founderRole,
    founderRetired: mockCivilizationState.founderRetired,
    landExpansions,
    playerLevel,
    totalFocusMinutes,
    coins: mockState.economy.focusCoins,
    inventoryRefundCoins,
  });
}

function countNewlyCompletedPlaceJobs(
  prevJobs: readonly ConstructionJob[] | undefined,
  nextJobs: readonly ConstructionJob[] | undefined
): number {
  const postPlaceIds = new Set(
    (nextJobs ?? []).filter((j) => j.kind === 'place').map((j) => j.id)
  );
  let count = 0;
  for (const job of prevJobs ?? []) {
    if (job.kind === 'place' && !postPlaceIds.has(job.id)) {
      count += 1;
    }
  }
  return count;
}

function syncMockAwards(
  nowMs: number,
  options?: {
    readonly longestSessionCandidateMinutes?: number;
    readonly completedPlaceBuilds?: number;
    readonly villagersRecruitedDelta?: number;
    readonly everCompletedCohort?: boolean;
    readonly questsClaimedDelta?: number;
    readonly checkPerfectDay?: boolean;
  }
) {
  const sanitized = sanitizeAwardState(mockAwardState);
  let counters: AwardCounters = sanitized.counters;

  if (
    typeof options?.longestSessionCandidateMinutes === 'number' &&
    Number.isFinite(options.longestSessionCandidateMinutes) &&
    options.longestSessionCandidateMinutes > 0
  ) {
    const candidate = Math.floor(options.longestSessionCandidateMinutes);
    if (candidate > counters.longestSessionMinutes) {
      counters = {
        ...counters,
        longestSessionMinutes: candidate,
      };
    }
  }

  if (typeof options?.completedPlaceBuilds === 'number' && options.completedPlaceBuilds > 0) {
    counters = {
      ...counters,
      totalBuildingsBuilt: counters.totalBuildingsBuilt + Math.floor(options.completedPlaceBuilds),
    };
  }

  if (typeof options?.villagersRecruitedDelta === 'number' && options.villagersRecruitedDelta > 0) {
    counters = {
      ...counters,
      totalVillagersRecruited:
        counters.totalVillagersRecruited + Math.floor(options.villagersRecruitedDelta),
    };
  }

  if (options?.everCompletedCohort && !counters.everCompletedCohort) {
    counters = {
      ...counters,
      everCompletedCohort: true,
    };
  }

  if (typeof options?.questsClaimedDelta === 'number' && options.questsClaimedDelta > 0) {
    counters = {
      ...counters,
      totalQuestsClaimed: counters.totalQuestsClaimed + Math.floor(options.questsClaimedDelta),
    };
  }

  if (options?.checkPerfectDay && areAllActiveDailyQuestsClaimed(mockQuestState)) {
    counters = recordPerfectDayInCounters(counters, mockQuestState.dailyDateKey);
  }

  const evalRes = evaluateAwards(
    {
      ...sanitized,
      counters,
    },
    buildMockAwardContext(nowMs)
  );
  mockAwardState = evalRes.nextState;
  return evalRes;
}

function advanceMockCivilizationAfterFocusSession(
  nowMs: number,
  completedSession: SessionSnapshot,
  completedFocusMinutes: number,
  longestSessionCandidateMinutes?: number
): void {
  const scheduleOpts =
    completedSession.assignedJobIds !== undefined ||
    completedSession.autoContinueJobs !== undefined
      ? {
          priorityJobIds: completedSession.assignedJobIds,
          autoContinue: completedSession.autoContinueJobs,
        }
      : undefined;
  const prevJobs = mockCivilizationState.jobs;
  let workingCiv = advanceJobs(
    mockCivilizationState,
    completedFocusMinutes * 60,
    scheduleOpts
  );
  const completedLifetimeMinutes = getMockCompletedLifetimeFocusMinutes(nowMs);
  const elderRes = triggerDwellingElderTransitionIfReady(workingCiv, completedLifetimeMinutes);
  if (elderRes.state !== workingCiv) {
    workingCiv = elderRes.state;
  }
  const retireRes = settleVillagerRetirements(workingCiv, completedLifetimeMinutes);
  if (retireRes.retired.length > 0) {
    workingCiv = retireRes.state;
  }
  mockCivilizationState = {
    ...workingCiv,
    lastUpdated: nowMs,
  };
  mockGridMap = GridMap.fromSnapshot(mockCivilizationState.grid);
  const completedPlaceBuilds = countNewlyCompletedPlaceJobs(
    prevJobs,
    mockCivilizationState.jobs
  );
  syncMockAwards(nowMs, {
    longestSessionCandidateMinutes,
    completedPlaceBuilds,
  });
}

// Fallback in-memory mock Music Player state + dynamic online catalog cache + browser preview audio
const PREVIEW_CATALOG_CACHE_KEY = 'fq_preview_music_catalog_cache';
let mockMusicCatalog: readonly MusicTrack[] = [];
let mockCatalogCache: CachedMusicCatalog | null = null;
let mockMusicState: MusicPlayerState = {
  status: 'IDLE',
  currentTrackId: null,
  positionSec: 0,
  durationSec: null,
  volume: 0.7,
  muted: false,
  shuffle: false,
  repeatMode: 'off',
  shuffledOrder: [],
  musicEnabled: false,
  catalogUpdatedAt: null,
  lastUpdatedAt: Date.now(),
  lastError: null,
  lastErrorCode: null,
};

let previewAudio: HTMLAudioElement | null = null;
let mockAmbienceState: AmbienceState = createDefaultAmbienceState(Date.now());
let mockAmbienceEngine: AmbienceAudioEngine | null = null;
let mockAmbienceStatus: AmbienceStatusSnapshot = {
  enabled: false,
  activeKinds: [],
  mutedForSession: false,
  contextState: 'unavailable',
  bufferMemoryKB: 0,
  genMsMax: 0,
  masterVolume: 0.5,
  lastErrorCode: null,
};

function getPreviewAmbienceEngine(): AmbienceAudioEngine | null {
  if (typeof window === 'undefined') return null;
  if (!mockAmbienceEngine) {
    mockAmbienceEngine = createAmbienceAudioEngine();
  }
  return mockAmbienceEngine;
}

async function applyPreviewAmbience(
  nextState: AmbienceState,
  mutedForSession: boolean
): Promise<AmbienceStatusSnapshot> {
  const engine = getPreviewAmbienceEngine();
  if (!engine) {
    mockAmbienceStatus = {
      enabled: nextState.enabled,
      activeKinds: mutedForSession
        ? []
        : (Object.keys(nextState.channels) as Array<keyof AmbienceState['channels']>).filter(
            (k) => nextState.channels[k].on && nextState.channels[k].volume > 0
          ),
      mutedForSession,
      contextState: 'unavailable',
      bufferMemoryKB: 0,
      genMsMax: 0,
      masterVolume: Math.round(nextState.masterVolume * 100) / 100,
      lastErrorCode: null,
    };
    return mockAmbienceStatus;
  }
  const res = await engine.handleCommand({
    target: 'offscreen',
    action: 'AMBIENCE_SET_STATE',
    state: nextState,
    mutedForSession,
  });
  if (res.data) {
    mockAmbienceStatus = res.data;
  }
  return mockAmbienceStatus;
}

function readPreviewCatalogStorage(): CachedMusicCatalog | null {
  if (mockCatalogCache) return mockCatalogCache;
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PREVIEW_CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedMusicCatalog;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.schemaVersion !== 1 ||
      !Array.isArray(parsed.tracks) ||
      parsed.tracks.length === 0
    ) {
      return null;
    }
    mockCatalogCache = parsed;
    return parsed;
  } catch {
    return null;
  }
}

function writePreviewCatalogStorage(cache: CachedMusicCatalog): void {
  mockCatalogCache = cache;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(PREVIEW_CATALOG_CACHE_KEY, JSON.stringify(cache));
    } catch {
      // Ignore storage quota errors in preview
    }
  }
}

function applyMockCatalog(catalog: readonly MusicTrack[], updatedAt?: string): void {
  mockMusicCatalog = catalog;
  const ids = catalog.map((t) => t.id);
  const current =
    mockMusicState.currentTrackId && ids.includes(mockMusicState.currentTrackId)
      ? getTrackById(mockMusicState.currentTrackId, catalog)
      : catalog[0] ?? null;
  const trackChanged = Boolean(
    catalog.length > 0 && mockMusicState.currentTrackId && current?.id !== mockMusicState.currentTrackId
  );

  mockMusicState = {
    ...mockMusicState,
    status:
      mockMusicState.status === 'ERROR' && mockMusicState.lastErrorCode === 'network'
        ? 'IDLE'
        : mockMusicState.status,
    currentTrackId: current ? current.id : null,
    positionSec: trackChanged ? 0 : mockMusicState.positionSec,
    durationSec: trackChanged
      ? current?.durationSec ?? current?.duration ?? null
      : mockMusicState.durationSec ?? current?.durationSec ?? current?.duration ?? null,
    shuffledOrder: mockMusicState.shuffle
      ? mockMusicState.shuffledOrder.filter((id) => ids.includes(id))
      : ids,
    catalogUpdatedAt: updatedAt ?? mockMusicState.catalogUpdatedAt ?? null,
    lastError:
      mockMusicState.lastErrorCode === 'network' ? null : mockMusicState.lastError,
    lastErrorCode:
      mockMusicState.lastErrorCode === 'network' ? null : mockMusicState.lastErrorCode,
  };
}

async function ensureMockCatalogLoaded(forceRefresh = false): Promise<void> {
  const cached = readPreviewCatalogStorage();
  if (!forceRefresh && cached && isCatalogCacheFresh(cached, Date.now(), LOFI_CATALOG_CACHE_TTL_MS)) {
    applyMockCatalog(cached.tracks, cached.updatedAt);
    return;
  }
  if (typeof fetch !== 'function') {
    if (cached?.tracks?.length) {
      applyMockCatalog(cached.tracks, cached.updatedAt);
    } else {
      mockMusicCatalog = [];
      mockMusicState = {
        ...mockMusicState,
        status: 'ERROR',
        currentTrackId: null,
        lastError: 'Unable to load online Lofi catalog. Check your internet connection and retry.',
        lastErrorCode: 'network',
        lastUpdatedAt: Date.now(),
      };
    }
    return;
  }
  try {
    const fresh = await fetchRemoteMusicCatalog(
      (input, init) => fetch(input, init),
      LOFI_CATALOG_URL,
      LOFI_BASE_URL
    );
    writePreviewCatalogStorage(fresh);
    applyMockCatalog(fresh.tracks, fresh.updatedAt);
  } catch {
    if (cached?.tracks?.length) {
      applyMockCatalog(cached.tracks, cached.updatedAt);
    } else {
      mockMusicCatalog = [];
      mockMusicState = {
        ...mockMusicState,
        status: 'ERROR',
        currentTrackId: null,
        positionSec: 0,
        durationSec: null,
        musicEnabled: false,
        lastError: 'Unable to load online Lofi catalog. Check your internet connection and retry.',
        lastErrorCode: 'network',
        lastUpdatedAt: Date.now(),
      };
    }
  }
}

function buildPreviewShuffledOrder(anchorTrackId: string | null, seed: number): string[] {
  const ids = mockMusicCatalog.map((t) => t.id);
  if (ids.length <= 1) return ids;
  const remaining = anchorTrackId ? ids.filter((id) => id !== anchorTrackId) : [...ids];
  let state = Math.abs(Math.floor(seed)) || 1337;
  for (let i = remaining.length - 1; i > 0; i--) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const j = state % (i + 1);
    const tmp = remaining[i];
    remaining[i] = remaining[j];
    remaining[j] = tmp;
  }
  return anchorTrackId && ids.includes(anchorTrackId)
    ? [anchorTrackId, ...remaining]
    : remaining;
}

function getPreviewQueueIds(): string[] {
  if (!mockMusicState.shuffle) return mockMusicCatalog.map((t) => t.id);
  const catalogIds = new Set(mockMusicCatalog.map((t) => t.id));
  const valid = mockMusicState.shuffledOrder.filter((id) => catalogIds.has(id));
  const missing = mockMusicCatalog.map((t) => t.id).filter((id) => !valid.includes(id));
  return [...valid, ...missing];
}

function stopPreviewAudioAndState(): void {
  if (previewAudio) {
    try {
      previewAudio.pause();
      previewAudio.currentTime = 0;
    } catch {
      // ignore preview audio error
    }
  }
  mockMusicState = {
    ...mockMusicState,
    status: 'STOPPED',
    positionSec: 0,
    musicEnabled: false,
    lastUpdatedAt: Date.now(),
    lastError: null,
    lastErrorCode: null,
  };
}

function pausePreviewAudio(): void {
  const currentPos =
    previewAudio && Number.isFinite(previewAudio.currentTime)
      ? previewAudio.currentTime
      : mockMusicState.positionSec;
  if (previewAudio) {
    try {
      previewAudio.pause();
    } catch {
      // ignore
    }
  }
  mockMusicState = {
    ...mockMusicState,
    status: 'PAUSED',
    positionSec: currentPos,
    musicEnabled: false,
    lastUpdatedAt: Date.now(),
  };
}

function syncSimulatedMusicWithSession(): void {
  const intent = deriveMusicIntent(mockState.currentSession);
  if (intent === 'stop') {
    if (
      mockMusicState.status === 'PLAYING' ||
      mockMusicState.status === 'PAUSED' ||
      mockMusicState.musicEnabled
    ) {
      stopPreviewAudioAndState();
    }
  }
}

function startPreviewAudioTrack(track: MusicTrack, positionSec: number): void {
  const duration = track.durationSec ?? track.duration ?? null;
  const clampedPos =
    duration !== null ? Math.max(0, Math.min(duration, positionSec)) : Math.max(0, positionSec);

  if (typeof Audio !== 'undefined') {
    try {
      if (!previewAudio) {
        previewAudio = new Audio();
        previewAudio.addEventListener('ended', () => {
          const queue = getPreviewQueueIds();
          if (queue.length === 0) {
            stopPreviewAudioAndState();
            return;
          }
          if (mockMusicState.repeatMode === 'one') {
            const cur = getTrackById(mockMusicState.currentTrackId, mockMusicCatalog);
            if (cur) startPreviewAudioTrack(cur, 0);
            return;
          }
          const idx = mockMusicState.currentTrackId
            ? queue.indexOf(mockMusicState.currentTrackId)
            : -1;
          if ((idx === -1 || idx >= queue.length - 1) && mockMusicState.repeatMode === 'off') {
            stopPreviewAudioAndState();
            return;
          }
          const nextTrack = getTrackById(queue[(idx + 1) % queue.length], mockMusicCatalog);
          if (nextTrack) {
            startPreviewAudioTrack(nextTrack, 0);
          }
        });
      }
      const nextUrl = resolveTrackStreamUrl(track, LOFI_BASE_URL);
      if (previewAudio.dataset.trackId !== track.id) {
        previewAudio.src = nextUrl;
        previewAudio.dataset.trackId = track.id;
      }
      previewAudio.volume = mockMusicState.volume;
      previewAudio.muted = mockMusicState.muted;
      previewAudio.currentTime = clampedPos;
      void previewAudio.play().catch(() => undefined);
    } catch {
      // Ignore audio errors in sandbox/headless preview
    }
  }

  mockMusicState = {
    ...mockMusicState,
    status: 'PLAYING',
    currentTrackId: track.id,
    positionSec: clampedPos,
    durationSec: duration,
    musicEnabled: true,
    lastUpdatedAt: Date.now(),
    lastError: null,
    lastErrorCode: null,
  };
}

function makeMusicResponse<T>(): MessageResponse<T> {
  if (previewAudio && mockMusicState.status === 'PLAYING') {
    const liveDur =
      Number.isFinite(previewAudio.duration) && previewAudio.duration > 0
        ? previewAudio.duration
        : mockMusicState.durationSec;
    const livePos = Number.isFinite(previewAudio.currentTime)
      ? Math.max(0, previewAudio.currentTime)
      : mockMusicState.positionSec;
    mockMusicState = {
      ...mockMusicState,
      positionSec: livePos,
      durationSec: liveDur,
    };
  }
  const data: MusicStateResponseData = {
    state: { ...mockMusicState },
    catalog: mockMusicCatalog,
  };
  return { success: true, data: data as unknown as T };
}

/**
 * Send an ExtensionMessage to the Background Service Worker.
 * If in standalone web preview, safely simulates responses.
 */
export async function sendExtensionMessage<T = unknown>(
  message: ExtensionMessage
): Promise<MessageResponse<T>> {
  if (isChromeExtension()) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (response: MessageResponse<T>) => {
          if (chrome.runtime.lastError) {
            resolve({
              success: false,
              error: chrome.runtime.lastError.message || 'Background worker unreachable.',
              errorCode: 'WORKER_UNREACHABLE',
            });
          } else {
            resolve(
              response || {
                success: false,
                error: 'Empty response received.',
                errorCode: 'EMPTY_RESPONSE',
              }
            );
          }
        });
      } catch (err) {
        const coded = extractCodedError(err);
        resolve({
          success: false,
          error: coded.message ?? (err instanceof Error ? err.message : String(err)),
          errorCode: coded.code ?? 'ACTION_FAILED',
          errorParams: coded.params,
        });
      }
    });
  }

  if (
    typeof import.meta !== 'undefined' &&
    typeof import.meta.env !== 'undefined' &&
    import.meta.env.DEV === true
  ) {
    await import('../../dev/devSimulatorPlugin.ts').catch(() => undefined);
    const pluginRes = await dispatchSimMessagePlugin<T>(message);
    if (pluginRes !== null) {
      return pluginRes;
    }
  }

  if (message.action.startsWith('MUSIC_')) {
    await ensureMockCatalogLoaded(message.action === 'MUSIC_REFRESH_CATALOG');
  }

  // Fallback simulator for non-extension preview
  return simulateMessageResponse<T>(message);
}

function simulateMessageResponse<T>(message: ExtensionMessage): MessageResponse<T> {
  const action = message.action;
  const now = Date.now();

  switch (action) {
    case 'GET_SESSION_STATE': {
      const currentSession = mockState.currentSession;
      if (currentSession?.status === 'RUNNING' && currentSession.mode === 'COUNTDOWN') {
        const targetFinish =
          currentSession.startedAt +
          currentSession.targetMinutes * 60 * 1000 +
          currentSession.totalPauseMs;
        if (now >= targetFinish && !currentSession.rewardProcessed) {
          const coinBonuses = extractCappedCivilizationCoinBonuses(
            mockCivilizationState.buildings,
            mockCivilizationState.villagers,
            mockCivilizationState.jobs,
            mockCivilizationState.founderRole,
            mockCivilizationState.era,
            mockCivilizationState.founderRetired,
            getMockCompletedLifetimeFocusMinutes(now),
            mockCivilizationState.founderLifecycle
          );
          const appliedBonusRate = aggregateCoinBonus(coinBonuses);
          const rewardResult = rewardEngine.calculateReward({
            mode: 'COUNTDOWN',
            status: 'COMPLETED',
            targetMinutes: currentSession.targetMinutes,
            actualFocusMinutes: currentSession.targetMinutes,
            lockedMultiplier: currentSession.lockedMultiplier,
            coinBonuses,
          });
          const completedSession: SessionSnapshot = {
            ...currentSession,
            status: 'COMPLETED',
            currentPauseStartedAt: null,
            completedAt: now,
            finalFocusMinutes: currentSession.targetMinutes,
            coinBonusRateApplied: appliedBonusRate,
            rewardProcessed: true,
          };
          mockState.currentSession = completedSession;
          mockState.isBlockingActive = false;
          mockState.economy.focusCoins += rewardResult.coinsEarned;
          mockState.economy.totalXP += rewardResult.xpEarned;
          mockState.economy.level = calculatePlayerLevel(mockState.economy.totalXP);
          mockState.lifetimeFocusMinutes =
            (mockState.lifetimeFocusMinutes ?? 0) + currentSession.targetMinutes;
          if (mockState.todayStats) {
            mockState.todayStats.totalFocusMinutes += currentSession.targetMinutes;
            mockState.todayStats.completedFocusMinutes =
              resolveRecordCompletedFocusMinutes(mockState.todayStats) +
              currentSession.targetMinutes;
            mockState.todayStats.completedSessions += 1;
            mockState.todayStats.coinsEarned += rewardResult.coinsEarned;
            mockState.todayStats.xpEarned += rewardResult.xpEarned;
            if (mockCustomDailyStats) {
              mockCustomDailyStats[mockState.todayStats.date] = { ...mockState.todayStats };
            }
          }
          const questDelta = toQuestOutcomeDelta(completedSession, getLocalDateKey(now));
          if (questDelta) {
            mockQuestState = applyCompletedSession(mockQuestState, questDelta, now);
            advanceMockCivilizationAfterFocusSession(
              now,
              completedSession,
              questDelta.completedFocusMinutes,
              currentSession.targetMinutes
            );
          }
          syncSimulatedMusicWithSession();
        }
      }
      const pomodoroSession = mockState.currentSession;
      const pomodoroState = pomodoroSession?.pomodoroState;
      const pomodoroConfig = pomodoroSession?.pomodoroConfig;
      if (
        pomodoroSession?.status === 'RUNNING' &&
        (pomodoroSession.mode === 'POMODORO_COUNTDOWN' ||
          pomodoroSession.mode === 'POMODORO_STOPWATCH') &&
        pomodoroState &&
        pomodoroConfig
      ) {
        const intervalMins =
          pomodoroState.currentPhase === 'FOCUS'
            ? pomodoroConfig.focusIntervalDurationMinutes ?? pomodoroConfig.focusDurationMinutes ?? 25
            : pomodoroState.currentPhase === 'SHORT_BREAK'
            ? pomodoroConfig.shortBreakDurationMinutes
            : pomodoroConfig.longBreakDurationMinutes;
        const targetFinish =
          pomodoroState.phaseStartedAt +
          intervalMins * 60 * 1000 +
          (pomodoroState.phaseTotalPauseMs ?? 0);
        if (now >= targetFinish) {
          simulateMessageResponse({ action: 'ADVANCE_POMODORO_STAGE' });
        }
      }
      const swSession = mockState.currentSession;
      if (swSession?.status === 'RUNNING' && swSession.mode === 'STOPWATCH') {
        const swEval = evaluateRunningStopwatchGap(swSession, now);
        if (swEval.action === 'AUTO_PAUSE') {
          const checkpointBase = swSession.lastCheckpointAt ?? swSession.startedAt;
          mockState.currentSession = {
            ...swSession,
            status: 'PAUSED',
            currentPauseStartedAt: swEval.pausedAtMs,
            pauseExpiresAt: null,
            lastHeartbeatAt: Math.max(swSession.lastHeartbeatAt ?? 0, now),
            lastCheckpointAt: Math.max(checkpointBase, swEval.pausedAtMs),
            accumulatedFocusMs: (swSession.accumulatedFocusMs ?? 0) + swEval.deltaUpToPauseMs,
            autoPause: {
              reason: 'SLEEP_GAP',
              pausedAtMs: swEval.pausedAtMs,
              creditedGapMinutes: swEval.creditedGapMinutes,
              awayMinutes: swEval.awayMinutes,
              detectedAtMs: now,
            },
          };
          mockState.isBlockingActive = false;
          syncSimulatedMusicWithSession();
        }
      }
      return {
        success: true,
        data: {
          ...mockState,
          settings: mockState.settings ? { ...mockState.settings } : undefined,
        } as unknown as T,
      };
    }

    case 'GET_PROFILES':
      return { success: true, data: [...mockProfiles] as unknown as T };

    case 'GET_ACTIVE_PROFILE': {
      if (mockProfiles.length === 0) {
        return {
          success: false,
          error: 'No profiles found in storage.',
          errorCode: 'NO_PROFILES_IN_STORAGE',
        };
      }
      const found = mockProfiles.find((p) => p.id === mockState.activeProfile?.id);
      const active = found ?? mockProfiles.find((p) => p.isDefault) ?? mockProfiles[0];
      mockState.activeProfile = { ...active };
      return { success: true, data: { ...active } as unknown as T };
    }

    case 'START_SESSION': {
      const payload = (message as { payload: StartSessionPayload }).payload;
      if (payload.assignedJobIds !== undefined) {
        const validation = validateSessionJobAssignment({
          jobs: mockCivilizationState.jobs,
          villagers: mockCivilizationState.villagers,
          founderRole: mockCivilizationState.founderRole,
          founderRetired: mockCivilizationState.founderRetired,
          buildings: mockCivilizationState.buildings,
          assignedJobIds: payload.assignedJobIds,
        });
        if (!validation.valid) {
          return {
            success: false,
            error: validation.errorMessage ?? 'Invalid session construction job assignment.',
            errorCode: validation.errorCode ?? 'SESSION_INVALID_JOB_ASSIGNMENT',
            errorParams: validation.errorParams,
          };
        }
      }
      const isPomodoro = payload.mode === 'POMODORO_COUNTDOWN' || payload.mode === 'POMODORO_STOPWATCH';
      const validatedPomoConfig = isPomodoro
        ? TimeCalculator.validatePomodoroConfig(payload.pomodoroConfig).config
        : undefined;
      const intervalDuration = validatedPomoConfig
        ? validatedPomoConfig.focusIntervalDurationMinutes ?? validatedPomoConfig.focusDurationMinutes
        : 25;

      const targetMins =
        payload.mode === 'COUNTDOWN'
          ? payload.targetMinutes
          : isPomodoro
          ? intervalDuration
          : 0;

      let lockedMultiplier = 1.0;
      let initialCoins = 0;
      let initialXp = 0;
      if (payload.mode === 'COUNTDOWN') {
        lockedMultiplier = MultiplierRules.getCountdownMultiplier(payload.targetMinutes);
      } else if (payload.mode === 'POMODORO_COUNTDOWN' && validatedPomoConfig) {
        const intervalsPerCycle =
          validatedPomoConfig.focusIntervalsPerCycle ?? validatedPomoConfig.targetFocusSessions;
        const cycles = validatedPomoConfig.numberOfCycles ?? 3;
        const totalQuestMinutes = intervalDuration * intervalsPerCycle * cycles;
        lockedMultiplier = MultiplierRules.getCountdownMultiplier(totalQuestMinutes);
        const coinBonuses = extractCappedCivilizationCoinBonuses(
          mockCivilizationState.buildings,
          mockCivilizationState.villagers,
          mockCivilizationState.jobs,
          mockCivilizationState.founderRole,
          mockCivilizationState.era,
          mockCivilizationState.founderRetired,
          getMockCompletedLifetimeFocusMinutes(now),
          mockCivilizationState.founderLifecycle
        );
        const coinBonusFactor = getCoinBonusMultiplier(coinBonuses);
        initialCoins =
          totalQuestMinutes *
          DEFAULT_REWARD_CONFIG.countdownBaseCoinPerMinute *
          lockedMultiplier *
          coinBonusFactor;
        initialXp =
          totalQuestMinutes * DEFAULT_REWARD_CONFIG.countdownBaseXpPerMinute * lockedMultiplier;
      }

      const newSession: SessionSnapshot = {
        id: `mock_${now}`,
        mode: payload.mode,
        profileId: payload.profileId,
        status: 'RUNNING',
        targetMinutes: targetMins,
        lockedMultiplier,
        startedAt: now,
        currentPauseStartedAt: null,
        pauseCount: 0,
        totalPauseMs: 0,
        pauseHistory: [],
        lastHeartbeatAt: now,
        lastCheckpointAt: now,
        accumulatedFocusMs: 0,
        completedAt: null,
        rewardProcessed: false,
        pomodoroConfig: validatedPomoConfig,
        pomodoroState: isPomodoro
          ? {
              currentPhase: 'FOCUS',
              currentInterval: 1,
              currentCycle: 1,
              completedFocusCount: 0,
              phaseStartedAt: now,
              phaseTargetDurationMinutes: intervalDuration,
              phaseTotalPauseMs: 0,
              totalCompletedFocusMinutes: 0,
              accumulatedCoins: initialCoins,
              accumulatedXp: initialXp,
            }
          : undefined,
        ...(payload.assignedJobIds !== undefined
          ? { assignedJobIds: [...payload.assignedJobIds] }
          : {}),
        ...(payload.autoContinueJobs !== undefined
          ? { autoContinueJobs: payload.autoContinueJobs }
          : {}),
      };
      mockState.currentSession = newSession;
      mockState.isBlockingActive = true;
      syncSimulatedMusicWithSession();
      return { success: true, data: newSession as unknown as T };
    }

    case 'ADVANCE_POMODORO_STAGE':
    case 'SKIP_POMODORO_BREAK': {
      if (
        !mockState.currentSession ||
        !mockState.currentSession.pomodoroState ||
        !mockState.currentSession.pomodoroConfig
      ) {
        return {
          success: false,
          error:
            action === 'SKIP_POMODORO_BREAK'
              ? 'Cannot skip break while in Focus phase.'
              : 'No active pomodoro session.',
          errorCode:
            action === 'SKIP_POMODORO_BREAK' ? 'CANNOT_SKIP_BREAK_IN_FOCUS' : 'ACTION_FAILED',
        };
      }
      const s = mockState.currentSession;
      const ps = s.pomodoroState!;
      const pc = s.pomodoroConfig!;

      if (action === 'SKIP_POMODORO_BREAK' && ps.currentPhase === 'FOCUS') {
        return {
          success: false,
          error: 'Cannot skip break while in Focus phase.',
          errorCode: 'CANNOT_SKIP_BREAK_IN_FOCUS',
        };
      }

      const intervalsPerCycle = pc.focusIntervalsPerCycle ?? pc.targetFocusSessions ?? 4;
      const cycles = pc.numberOfCycles ?? 3;
      const focusDuration = pc.focusIntervalDurationMinutes ?? pc.focusDurationMinutes ?? 25;

      if (ps.currentPhase === 'FOCUS') {
        const completed = ps.completedFocusCount + 1;
        const newTotalFocus = completed * focusDuration;
        const coinBonuses = extractCappedCivilizationCoinBonuses(
          mockCivilizationState.buildings,
          mockCivilizationState.villagers,
          mockCivilizationState.jobs,
          mockCivilizationState.founderRole,
          mockCivilizationState.era,
          mockCivilizationState.founderRetired,
          getMockCompletedLifetimeFocusMinutes(now),
          mockCivilizationState.founderLifecycle
        );
        const coinBonusFactor = getCoinBonusMultiplier(coinBonuses);
        const appliedBonusRate = aggregateCoinBonus(coinBonuses);

        if (s.mode === 'POMODORO_COUNTDOWN') {
          const totalPlannedIntervals = intervalsPerCycle * cycles;
          const plannedFocusMinutes = totalPlannedIntervals * focusDuration;
          const cdMultiplier =
            s.lockedMultiplier || MultiplierRules.getCountdownMultiplier(plannedFocusMinutes);
          const totalCoins =
            plannedFocusMinutes *
            DEFAULT_REWARD_CONFIG.countdownBaseCoinPerMinute *
            cdMultiplier *
            coinBonusFactor;
          const totalXp =
            plannedFocusMinutes * DEFAULT_REWARD_CONFIG.countdownBaseXpPerMinute * cdMultiplier;

          if (completed >= totalPlannedIntervals) {
            const completedSession: SessionSnapshot = {
              ...s,
              status: 'COMPLETED',
              currentPauseStartedAt: null,
              pauseExpiresAt: null,
              completedAt: now,
              finalFocusMinutes: plannedFocusMinutes,
              coinBonusRateApplied: appliedBonusRate,
              rewardProcessed: true,
              lockedMultiplier: cdMultiplier,
              accumulatedFocusMs: (s.accumulatedFocusMs ?? 0) + focusDuration * 60 * 1000,
              pomodoroState: {
                ...ps,
                currentPhase: 'FOCUS',
                completedFocusCount: completed,
                totalCompletedFocusMinutes: plannedFocusMinutes,
                accumulatedCoins: totalCoins,
                accumulatedXp: totalXp,
              },
            };
            mockState.currentSession = completedSession;
            mockState.isBlockingActive = false;
            mockState.economy.focusCoins += totalCoins;
            mockState.economy.totalXP += totalXp;
            mockState.economy.level = calculatePlayerLevel(mockState.economy.totalXP);
            mockState.lifetimeFocusMinutes =
              (mockState.lifetimeFocusMinutes ?? 0) + plannedFocusMinutes;
            if (mockState.todayStats) {
              mockState.todayStats.totalFocusMinutes += plannedFocusMinutes;
              mockState.todayStats.completedFocusMinutes =
                resolveRecordCompletedFocusMinutes(mockState.todayStats) + plannedFocusMinutes;
              mockState.todayStats.completedSessions += 1;
              mockState.todayStats.coinsEarned += totalCoins;
              mockState.todayStats.xpEarned += totalXp;
              if (mockCustomDailyStats) {
                mockCustomDailyStats[mockState.todayStats.date] = { ...mockState.todayStats };
              }
            }
            const questDelta = toQuestOutcomeDelta(completedSession, getLocalDateKey(now));
            if (questDelta) {
              mockQuestState = applyCompletedSession(mockQuestState, questDelta, now);
              advanceMockCivilizationAfterFocusSession(
                now,
                completedSession,
                questDelta.completedFocusMinutes,
                plannedFocusMinutes
              );
            }
            syncSimulatedMusicWithSession();
            return { success: true, data: completedSession as unknown as T };
          }

          const isLong = completed % intervalsPerCycle === 0;
          const nextPhase = isLong ? 'LONG_BREAK' : 'SHORT_BREAK';
          const breakMins = isLong ? pc.longBreakDurationMinutes : pc.shortBreakDurationMinutes;

          s.lastCheckpointAt = now;
          s.accumulatedFocusMs = (s.accumulatedFocusMs ?? 0) + focusDuration * 60 * 1000;
          s.lockedMultiplier = cdMultiplier;
          s.pomodoroState = {
            ...ps,
            currentPhase: nextPhase,
            completedFocusCount: completed,
            phaseStartedAt: now,
            phaseTargetDurationMinutes: breakMins,
            phaseTotalPauseMs: 0,
            totalCompletedFocusMinutes: newTotalFocus,
            accumulatedCoins: totalCoins,
            accumulatedXp: totalXp,
          };
          mockState.isBlockingActive = false;
        } else {
          const isLong = completed % intervalsPerCycle === 0;
          const nextPhase = isLong ? 'LONG_BREAK' : 'SHORT_BREAK';
          const breakMins = isLong ? pc.longBreakDurationMinutes : pc.shortBreakDurationMinutes;
          const settlement = rewardEngine.calculatePomodoroCumulativeReward({
            mode: 'POMODORO_STOPWATCH',
            totalCompletedFocusMinutes: newTotalFocus,
            coinBonuses,
          });
          s.lastCheckpointAt = now;
          s.accumulatedFocusMs = (s.accumulatedFocusMs ?? 0) + focusDuration * 60 * 1000;
          s.lockedMultiplier = settlement.multiplier;
          s.coinBonusRateApplied = appliedBonusRate;
          s.pomodoroState = {
            ...ps,
            currentPhase: nextPhase,
            completedFocusCount: completed,
            phaseStartedAt: now,
            phaseTargetDurationMinutes: breakMins,
            phaseTotalPauseMs: 0,
            totalCompletedFocusMinutes: newTotalFocus,
            accumulatedCoins: settlement.totalCoins,
            accumulatedXp: settlement.totalXp,
          };
          mockState.isBlockingActive = false;
        }
      } else {
        let nextCycle = ps.currentCycle ?? 1;
        let nextInterval: number;
        if (ps.currentPhase === 'LONG_BREAK') {
          nextCycle += 1;
          nextInterval = 1;
        } else {
          nextInterval = ps.currentInterval + 1;
        }
        s.lastCheckpointAt = now;
        s.pomodoroState = {
          ...ps,
          currentPhase: 'FOCUS',
          currentInterval: nextInterval,
          currentCycle: nextCycle,
          phaseStartedAt: now,
          phaseTargetDurationMinutes: focusDuration,
          phaseTotalPauseMs: 0,
        };
        mockState.isBlockingActive = true;
      }
      syncSimulatedMusicWithSession();
      return { success: true, data: s as unknown as T };
    }

    case 'PAUSE_SESSION': {
      if (!mockState.currentSession) {
        return {
          success: false,
          error: 'No active session to pause.',
          errorCode: 'NO_ACTIVE_SESSION_PAUSE',
        };
      }
      const s = mockState.currentSession;
      if (s.mode === 'STOPWATCH' && s.status === 'RUNNING') {
        const swEval = evaluateRunningStopwatchGap(s, now);
        if (swEval.action === 'AUTO_PAUSE') {
          const checkpointBase = s.lastCheckpointAt ?? s.startedAt;
          mockState.currentSession = {
            ...s,
            status: 'PAUSED',
            currentPauseStartedAt: swEval.pausedAtMs,
            pauseExpiresAt: null,
            lastHeartbeatAt: Math.max(s.lastHeartbeatAt ?? 0, now),
            lastCheckpointAt: Math.max(checkpointBase, swEval.pausedAtMs),
            accumulatedFocusMs: (s.accumulatedFocusMs ?? 0) + swEval.deltaUpToPauseMs,
            autoPause: {
              reason: 'SLEEP_GAP',
              pausedAtMs: swEval.pausedAtMs,
              creditedGapMinutes: swEval.creditedGapMinutes,
              awayMinutes: swEval.awayMinutes,
              detectedAtMs: now,
            },
          };
          mockState.isBlockingActive = false;
          syncSimulatedMusicWithSession();
          return { success: true, data: mockState.currentSession as unknown as T };
        }
      }

      let newAccumulated = s.accumulatedFocusMs ?? 0;
      const isBreak =
        s.pomodoroState &&
        (s.pomodoroState.currentPhase === 'SHORT_BREAK' ||
          s.pomodoroState.currentPhase === 'LONG_BREAK');
      if (!isBreak) {
        const lastCheckpoint = s.lastCheckpointAt ?? s.startedAt;
        const deltaMs = Math.max(0, now - lastCheckpoint);
        newAccumulated += deltaMs;
      }
      mockState.currentSession = {
        ...s,
        status: 'PAUSED',
        currentPauseStartedAt: now,
        autoPause: undefined,
        pauseCount: s.pauseCount + 1,
        lastHeartbeatAt: Math.max(s.lastHeartbeatAt ?? 0, now),
        lastCheckpointAt: Math.max(s.lastCheckpointAt ?? 0, now),
        accumulatedFocusMs: newAccumulated,
      };
      mockState.isBlockingActive = false;
      syncSimulatedMusicWithSession();
      return { success: true, data: mockState.currentSession as unknown as T };
    }

    case 'RESUME_SESSION': {
      if (!mockState.currentSession) {
        return {
          success: false,
          error: 'No session to resume.',
          errorCode: 'NO_SESSION_RESUME',
        };
      }
      const s = mockState.currentSession;
      const isSleepGap = s.autoPause?.reason === 'SLEEP_GAP';
      const pauseRecord = s.currentPauseStartedAt
        ? TimeCalculator.finalizePause(s.currentPauseStartedAt, now, isSleepGap)
        : null;
      const pauseDuration = pauseRecord?.durationMs ?? 0;
      mockState.currentSession = {
        ...s,
        status: 'RUNNING',
        currentPauseStartedAt: null,
        pauseExpiresAt: null,
        autoPause: undefined,
        totalPauseMs: s.totalPauseMs + pauseDuration,
        pauseHistory: pauseRecord ? [...s.pauseHistory, pauseRecord] : s.pauseHistory,
        lastHeartbeatAt: Math.max(s.lastHeartbeatAt ?? 0, now),
        lastCheckpointAt: Math.max(s.lastCheckpointAt ?? 0, now),
      };
      mockState.isBlockingActive = isWebsiteBlockingActive(mockState.currentSession);
      syncSimulatedMusicWithSession();
      return { success: true, data: mockState.currentSession as unknown as T };
    }

    case 'HEARTBEAT': {
      if (!mockState.currentSession) return { success: true, data: null as unknown as T };
      const s = mockState.currentSession;
      if (s.status === 'PAUSED' && s.autoPause?.reason === 'SLEEP_GAP') {
        return { success: true, data: s as unknown as T };
      }
      if (s.status === 'RUNNING') {
        if (s.mode === 'STOPWATCH') {
          const swEval = evaluateRunningStopwatchGap(s, now);
          if (swEval.action === 'AUTO_PAUSE') {
            const checkpointBase = s.lastCheckpointAt ?? s.startedAt;
            mockState.currentSession = {
              ...s,
              status: 'PAUSED',
              currentPauseStartedAt: swEval.pausedAtMs,
              pauseExpiresAt: null,
              lastHeartbeatAt: Math.max(s.lastHeartbeatAt ?? 0, now),
              lastCheckpointAt: Math.max(checkpointBase, swEval.pausedAtMs),
              accumulatedFocusMs: (s.accumulatedFocusMs ?? 0) + swEval.deltaUpToPauseMs,
              autoPause: {
                reason: 'SLEEP_GAP',
                pausedAtMs: swEval.pausedAtMs,
                creditedGapMinutes: swEval.creditedGapMinutes,
                awayMinutes: swEval.awayMinutes,
                detectedAtMs: now,
              },
            };
            mockState.isBlockingActive = false;
            syncSimulatedMusicWithSession();
            return { success: true, data: mockState.currentSession as unknown as T };
          }
          if (swEval.action === 'NONE') {
            return { success: true, data: s as unknown as T };
          }
        }
        const isBreak =
          s.pomodoroState &&
          (s.pomodoroState.currentPhase === 'SHORT_BREAK' ||
            s.pomodoroState.currentPhase === 'LONG_BREAK');
        let newAccumulated = s.accumulatedFocusMs ?? 0;
        if (!isBreak) {
          const lastCheckpoint = s.lastCheckpointAt ?? s.startedAt;
          newAccumulated += Math.max(0, now - lastCheckpoint);
        }
        mockState.currentSession = {
          ...s,
          lastHeartbeatAt: Math.max(s.lastHeartbeatAt ?? 0, now),
          lastCheckpointAt: Math.max(s.lastCheckpointAt ?? 0, now),
          accumulatedFocusMs: newAccumulated,
        };
      } else {
        mockState.currentSession = {
          ...s,
          lastHeartbeatAt: Math.max(s.lastHeartbeatAt ?? 0, now),
        };
      }
      return { success: true, data: mockState.currentSession as unknown as T };
    }

    case 'GIVE_UP_SESSION': {
      if (!mockState.currentSession) {
        return { success: false, error: 'No session to give up.', errorCode: 'NO_SESSION_GIVE_UP' };
      }
      const s = mockState.currentSession;
      let totalPauseMs = s.totalPauseMs;
      let currentPauseDurationMs = 0;
      const pauseHistory = [...s.pauseHistory];
      if (s.status === 'PAUSED' && s.currentPauseStartedAt) {
        const pRecord = TimeCalculator.finalizePause(
          s.currentPauseStartedAt,
          now,
          s.autoPause?.reason === 'SLEEP_GAP'
        );
        totalPauseMs += pRecord.durationMs;
        currentPauseDurationMs = pRecord.durationMs;
        pauseHistory.push(pRecord);
      }

      const isPomodoro = s.mode === 'POMODORO_COUNTDOWN' || s.mode === 'POMODORO_STOPWATCH';
      let focusMinutesToRecord = 0;
      if (isPomodoro && s.pomodoroState) {
        focusMinutesToRecord = s.pomodoroState.totalCompletedFocusMinutes;
        const phasePause = s.pomodoroState.phaseTotalPauseMs + currentPauseDurationMs;
        if (s.pomodoroState.currentPhase === 'FOCUS') {
          const rawFocusMs = Math.max(0, now - s.pomodoroState.phaseStartedAt - phasePause);
          focusMinutesToRecord += Math.floor(rawFocusMs / 60000);
        }
      } else {
        const elapsed = TimeCalculator.calculateElapsedTime({
          startedAt: s.startedAt,
          currentTime: now,
          status: 'RUNNING',
          currentPauseStartedAt: null,
          totalCompletedPauseMs: totalPauseMs,
        });
        focusMinutesToRecord = elapsed.actualFocusMinutes;
      }

      mockState.currentSession = {
        ...s,
        status: 'ABANDONED',
        currentPauseStartedAt: null,
        pauseExpiresAt: null,
        totalPauseMs,
        pauseHistory,
        completedAt: now,
        finalFocusMinutes: focusMinutesToRecord,
        rewardProcessed: true,
      };
      if (focusMinutesToRecord > 0 && mockState.todayStats) {
        mockState.todayStats.totalFocusMinutes += focusMinutesToRecord;
        mockState.todayStats.abandonedSessions += 1;
        if (mockCustomDailyStats) {
          mockCustomDailyStats[mockState.todayStats.date] = { ...mockState.todayStats };
        }
      }
      mockState.isBlockingActive = false;
      syncSimulatedMusicWithSession();
      return { success: true, data: mockState.currentSession as unknown as T };
    }

    case 'FINISH_STOPWATCH': {
      if (!mockState.currentSession) {
        return {
          success: false,
          error: 'No active stopwatch session to finish.',
          errorCode: 'NO_ACTIVE_STOPWATCH_FINISH',
        };
      }
      const s = mockState.currentSession;
      if (s.mode !== 'STOPWATCH' && s.mode !== 'POMODORO_STOPWATCH') {
        return {
          success: false,
          error:
            "Cannot finish countdown with 'finishStopwatch'. Countdown finishes when target is met.",
          errorCode: 'COUNTDOWN_FINISH_STOPWATCH_DISALLOWED',
        };
      }
      if (s.rewardProcessed || s.status === 'COMPLETED') {
        return {
          success: true,
          data: {
            session: s,
            coinsEarned: 0,
            xpEarned: 0,
          } as unknown as T,
        };
      }

      let totalPauseMs = s.totalPauseMs;
      let currentPauseDurationMs = 0;
      const pauseHistory = [...s.pauseHistory];
      if (s.status === 'PAUSED' && s.currentPauseStartedAt) {
        const pRecord = TimeCalculator.finalizePause(
          s.currentPauseStartedAt,
          now,
          s.autoPause?.reason === 'SLEEP_GAP'
        );
        totalPauseMs += pRecord.durationMs;
        currentPauseDurationMs = pRecord.durationMs;
        pauseHistory.push(pRecord);
      }

      const coinBonuses = extractCappedCivilizationCoinBonuses(
        mockCivilizationState.buildings,
        mockCivilizationState.villagers,
        mockCivilizationState.jobs,
        mockCivilizationState.founderRole,
        mockCivilizationState.era,
        mockCivilizationState.founderRetired,
        getMockCompletedLifetimeFocusMinutes(now),
        mockCivilizationState.founderLifecycle
      );
      let coinsEarned = 0;
      let xpEarned = 0;
      let lockedMultiplier = 1.0;
      let updatedPomodoroState = s.pomodoroState;
      let actualFocusMins = 0;
      let swAccumulatedFocusMs = s.accumulatedFocusMs;

      if (s.mode === 'POMODORO_STOPWATCH' && s.pomodoroState && s.pomodoroConfig) {
        let pState = s.pomodoroState;
        const pConfig = s.pomodoroConfig;
        const intervalDuration =
          pConfig.focusIntervalDurationMinutes ?? pConfig.focusDurationMinutes ?? 25;

        const phaseTotalPauseMs = (pState.phaseTotalPauseMs ?? 0) + currentPauseDurationMs;
        if (currentPauseDurationMs > 0) {
          pState = {
            ...pState,
            phaseTotalPauseMs,
          };
        }

        let intervalCompletedAtFinish = false;
        if (pState.currentPhase === 'FOCUS') {
          const targetFinish = pState.phaseStartedAt + intervalDuration * 60 * 1000 + phaseTotalPauseMs;
          if (now >= targetFinish) {
            intervalCompletedAtFinish = true;
            const newCompleted = pState.completedFocusCount + 1;
            const newFocusMins = newCompleted * intervalDuration;
            pState = {
              ...pState,
              completedFocusCount: newCompleted,
              totalCompletedFocusMinutes: newFocusMins,
            };
          }
        }

        const completedIntervals = pState.completedFocusCount;
        const rewardFocusMinutes = completedIntervals * intervalDuration;

        actualFocusMins = rewardFocusMinutes;
        if (pState.currentPhase === 'FOCUS' && !intervalCompletedAtFinish) {
          const rawCurrentFocusMs = Math.max(0, now - pState.phaseStartedAt - phaseTotalPauseMs);
          actualFocusMins += Math.floor(rawCurrentFocusMs / 60000);
        }

        if (rewardFocusMinutes > 0) {
          const settlement = rewardEngine.calculatePomodoroCumulativeReward({
            mode: 'POMODORO_STOPWATCH',
            totalCompletedFocusMinutes: rewardFocusMinutes,
            coinBonuses,
          });
          lockedMultiplier = settlement.multiplier;
          coinsEarned = settlement.totalCoins;
          xpEarned = settlement.totalXp;
        }

        updatedPomodoroState = {
          ...pState,
          totalCompletedFocusMinutes: rewardFocusMinutes,
          accumulatedCoins: coinsEarned,
          accumulatedXp: xpEarned,
        };
      } else {
        let checkpointedFocusMs = s.accumulatedFocusMs;
        if (s.status === 'RUNNING') {
          const swEval = evaluateRunningStopwatchGap(s, now);
          if (swEval.action === 'AUTO_PAUSE') {
            const sleepPauseRecord = TimeCalculator.finalizePause(swEval.pausedAtMs, now, true);
            totalPauseMs += sleepPauseRecord.durationMs;
            pauseHistory.push(sleepPauseRecord);
            checkpointedFocusMs = (s.accumulatedFocusMs ?? 0) + swEval.deltaUpToPauseMs;
          } else if (swEval.action === 'CREDIT_GAP') {
            checkpointedFocusMs = (s.accumulatedFocusMs ?? 0) + swEval.deltaSinceCheckpointMs;
          }
        }
        const elapsed = TimeCalculator.calculateElapsedTime({
          startedAt: s.startedAt,
          currentTime: now,
          status: 'RUNNING',
          currentPauseStartedAt: null,
          totalCompletedPauseMs: totalPauseMs,
        });
        swAccumulatedFocusMs = checkpointedFocusMs ?? elapsed.actualFocusMs;
        actualFocusMins =
          checkpointedFocusMs !== undefined
            ? Math.max(elapsed.actualFocusMinutes, Math.floor(checkpointedFocusMs / 60000))
            : elapsed.actualFocusMinutes;

        const reward = rewardEngine.calculateReward({
          mode: 'STOPWATCH',
          status: 'COMPLETED',
          targetMinutes: 0,
          actualFocusMinutes: actualFocusMins,
          coinBonuses,
        });

        coinsEarned = reward.coinsEarned;
        xpEarned = reward.xpEarned;
        lockedMultiplier = reward.multiplier;
      }

      const appliedBonusRate = aggregateCoinBonus(coinBonuses);
      const isCompletedSession =
        s.mode === 'POMODORO_STOPWATCH'
          ? (updatedPomodoroState?.completedFocusCount ?? 0) > 0
          : actualFocusMins >= 5;
      const completedMinutesToAdd =
        s.mode === 'POMODORO_STOPWATCH'
          ? isCompletedSession
            ? updatedPomodoroState?.totalCompletedFocusMinutes ?? 0
            : 0
          : isCompletedSession
          ? actualFocusMins
          : 0;

      const updatedSession: SessionSnapshot = {
        ...s,
        status: 'COMPLETED',
        currentPauseStartedAt: null,
        pauseExpiresAt: null,
        autoPause: undefined,
        totalPauseMs,
        pauseHistory,
        completedAt: now,
        finalFocusMinutes: actualFocusMins,
        accumulatedFocusMs: swAccumulatedFocusMs,
        lastHeartbeatAt: Math.max(s.lastHeartbeatAt ?? 0, now),
        lastCheckpointAt: now,
        coinBonusRateApplied: isCompletedSession ? appliedBonusRate : 0,
        rewardProcessed: true,
        lockedMultiplier,
        pomodoroState: updatedPomodoroState,
      };

      mockState.currentSession = updatedSession;
      mockState.isBlockingActive = false;

      // Update mock economy and stats
      mockState.economy.focusCoins += coinsEarned;
      mockState.economy.totalXP += xpEarned;
      mockState.economy.level = calculatePlayerLevel(mockState.economy.totalXP);

      if (completedMinutesToAdd > 0) {
        mockState.lifetimeFocusMinutes =
          (mockState.lifetimeFocusMinutes ?? 0) + completedMinutesToAdd;
      }

      if (mockState.todayStats && actualFocusMins > 0) {
        mockState.todayStats.totalFocusMinutes += actualFocusMins;
        mockState.todayStats.completedFocusMinutes =
          resolveRecordCompletedFocusMinutes(mockState.todayStats) + completedMinutesToAdd;
        mockState.todayStats.coinsEarned += coinsEarned;
        mockState.todayStats.xpEarned += xpEarned;
        if (isCompletedSession) {
          mockState.todayStats.completedSessions += 1;
        }
        if (mockCustomDailyStats) {
          mockCustomDailyStats[mockState.todayStats.date] = { ...mockState.todayStats };
        }
      }

      const questDelta = toQuestOutcomeDelta(updatedSession, getLocalDateKey(now));
      if (questDelta) {
        mockQuestState = applyCompletedSession(mockQuestState, questDelta, now);
        const isValidCompletedStopwatch =
          s.mode === 'POMODORO_STOPWATCH'
            ? (updatedPomodoroState?.completedFocusCount ?? 0) > 0
            : actualFocusMins >= 5;
        advanceMockCivilizationAfterFocusSession(
          now,
          updatedSession,
          questDelta.completedFocusMinutes,
          isValidCompletedStopwatch ? actualFocusMins : undefined
        );
      }

      syncSimulatedMusicWithSession();

      return {
        success: true,
        data: {
          session: updatedSession,
          coinsEarned,
          xpEarned,
        } as unknown as T,
      };
    }

    case 'RESET_SESSION': {
      mockState.currentSession = null;
      mockState.isBlockingActive = false;
      return { success: true, data: undefined as unknown as T };
    }

    case 'SWITCH_PROFILE': {
      if (mockState.currentSession && (mockState.currentSession.status === 'RUNNING' || mockState.currentSession.status === 'PAUSED')) {
        return {
          success: false,
          error: 'Cannot switch active profile during a focus session. Finish your session first.',
          errorCode: 'ACTIVE_SESSION_LOCK_PROFILE_SWITCH',
        };
      }
      const pId = (message as { payload: { profileId: string } }).payload.profileId;
      const found = mockProfiles.find((p) => p.id === pId);
      if (found) {
        mockState.activeProfile = found;
        return { success: true, data: found as unknown as T };
      }
      return {
        success: false,
        error: `Profile with ID '${pId}' not found.`,
        errorCode: 'PROFILE_NOT_FOUND',
        errorParams: { profileId: pId },
      };
    }

    case 'ADD_DOMAIN': {
      if (mockState.currentSession && (mockState.currentSession.status === 'RUNNING' || mockState.currentSession.status === 'PAUSED')) {
        return {
          success: false,
          error: 'Allowlist cannot be modified during a focus session. Finish your session first.',
          errorCode: 'ACTIVE_SESSION_LOCK_ALLOWLIST',
        };
      }
      const { profileId, domainPattern } = (
        message as { payload: { profileId: string; domainPattern: string } }
      ).payload;
      const validation = DomainNormalizer.validateAllowlistPattern(domainPattern);
      if (!validation.isValid) {
        return {
          success: false,
          error: `Cannot add domain: ${validation.error}`,
          errorCode: 'PROFILE_ADD_INVALID_DOMAIN',
          errorParams: {
            reason: validation.error || '',
            reasonCode: validation.errorCode || 'DOMAIN_INVALID_FORMAT',
            ...(validation.errorParams || {}),
          },
        };
      }
      const p = mockProfiles.find((x) => x.id === profileId);
      if (p) {
        if (!p.allowedDomains.includes(validation.normalizedDomain)) {
          p.allowedDomains.push(validation.normalizedDomain);
          p.updatedAt = now;
        }
        if (mockState.activeProfile?.id === profileId) {
          mockState.activeProfile = { ...p, allowedDomains: [...p.allowedDomains] };
        }
        return { success: true, data: { ...p, allowedDomains: [...p.allowedDomains] } as unknown as T };
      }
      return {
        success: false,
        error: `Profile with ID '${profileId}' not found.`,
        errorCode: 'PROFILE_NOT_FOUND',
        errorParams: { profileId },
      };
    }

    case 'REMOVE_DOMAIN': {
      if (mockState.currentSession && (mockState.currentSession.status === 'RUNNING' || mockState.currentSession.status === 'PAUSED')) {
        return {
          success: false,
          error: 'Allowlist cannot be modified during a focus session. Finish your session first.',
          errorCode: 'ACTIVE_SESSION_LOCK_ALLOWLIST',
        };
      }
      const { profileId, domainPattern } = (
        message as { payload: { profileId: string; domainPattern: string } }
      ).payload;
      const normalizedTarget = DomainNormalizer.normalizeHostname(domainPattern);
      const p = mockProfiles.find((x) => x.id === profileId);
      if (p) {
        p.allowedDomains = p.allowedDomains.filter(
          (d) => d.toLowerCase() !== normalizedTarget.toLowerCase()
        );
        p.updatedAt = now;
        if (mockState.activeProfile?.id === profileId) {
          mockState.activeProfile = { ...p, allowedDomains: [...p.allowedDomains] };
        }
        return { success: true, data: { ...p, allowedDomains: [...p.allowedDomains] } as unknown as T };
      }
      return {
        success: false,
        error: `Profile with ID '${profileId}' not found.`,
        errorCode: 'PROFILE_NOT_FOUND',
        errorParams: { profileId },
      };
    }

    case 'CREATE_PROFILE': {
      if (mockState.currentSession && (mockState.currentSession.status === 'RUNNING' || mockState.currentSession.status === 'PAUSED')) {
        return {
          success: false,
          error: 'Cannot create profile during a focus session. Finish your session first.',
          errorCode: 'ACTIVE_SESSION_LOCK_PROFILE_CREATE',
        };
      }
      const { name, initialDomains } = (
        message as { payload: { name: string; initialDomains?: string[] } }
      ).payload;
      const trimmed = (name || '').trim();
      if (!trimmed) {
        return {
          success: false,
          error: 'Profile name cannot be empty or whitespace.',
          errorCode: 'PROFILE_NAME_EMPTY',
        };
      }
      if (trimmed.length > 50) {
        return {
          success: false,
          error: 'Profile name cannot exceed 50 characters.',
          errorCode: 'PROFILE_NAME_TOO_LONG',
        };
      }
      const lower = trimmed.toLowerCase();
      if (mockProfiles.some((p) => p.name.trim().toLowerCase() === lower)) {
        return {
          success: false,
          error: `A profile with the name '${trimmed}' already exists.`,
          errorCode: 'PROFILE_DUPLICATE_NAME',
          errorParams: { name: trimmed },
        };
      }
      const normalizedDomains: string[] = [];
      for (const d of initialDomains || []) {
        const val = DomainNormalizer.validateAllowlistPattern(d);
        if (!val.isValid) {
          return {
            success: false,
            error: `Cannot create profile: ${val.error}`,
            errorCode: 'PROFILE_CREATE_INVALID_DOMAIN',
            errorParams: {
              reason: val.error || '',
              reasonCode: val.errorCode || 'DOMAIN_INVALID_FORMAT',
              ...(val.errorParams || {}),
            },
          };
        }
        if (!normalizedDomains.includes(val.normalizedDomain)) {
          normalizedDomains.push(val.normalizedDomain);
        }
      }
      const newP: FocusProfile = {
        id: `prof_${now}_${Math.random().toString(36).slice(2, 7)}`,
        name: trimmed,
        allowedDomains: normalizedDomains,
        isDefault: mockProfiles.length === 0,
        createdAt: now,
        updatedAt: now,
      };
      mockProfiles.push(newP);
      if (!mockState.activeProfile) {
        mockState.activeProfile = { ...newP };
      }
      return { success: true, data: newP as unknown as T };
    }

    case 'RENAME_PROFILE': {
      if (mockState.currentSession && (mockState.currentSession.status === 'RUNNING' || mockState.currentSession.status === 'PAUSED')) {
        return {
          success: false,
          error: 'Cannot rename profile during a focus session. Finish your session first.',
          errorCode: 'ACTIVE_SESSION_LOCK_PROFILE_RENAME',
        };
      }
      const payload = (message as { payload?: { profileId?: string; newName?: string } }).payload;
      if (!payload?.profileId || typeof payload.newName !== 'string') {
        return {
          success: false,
          error: 'RENAME_PROFILE requires profileId and newName.',
          errorCode: 'MISSING_RENAME_PROFILE_FIELDS',
        };
      }
      const trimmed = payload.newName.trim();
      if (!trimmed) {
        return {
          success: false,
          error: 'Profile name cannot be empty or whitespace.',
          errorCode: 'PROFILE_NAME_EMPTY',
        };
      }
      if (trimmed.length > 50) {
        return {
          success: false,
          error: 'Profile name cannot exceed 50 characters.',
          errorCode: 'PROFILE_NAME_TOO_LONG',
        };
      }
      const targetIndex = mockProfiles.findIndex((p) => p.id === payload.profileId);
      if (targetIndex === -1) {
        return {
          success: false,
          error: `Profile with ID '${payload.profileId}' not found.`,
          errorCode: 'PROFILE_NOT_FOUND',
          errorParams: { profileId: payload.profileId },
        };
      }
      const lower = trimmed.toLowerCase();
      if (mockProfiles.some((p) => p.id !== payload.profileId && p.name.trim().toLowerCase() === lower)) {
        return {
          success: false,
          error: `A profile with the name '${trimmed}' already exists.`,
          errorCode: 'PROFILE_DUPLICATE_NAME',
          errorParams: { name: trimmed },
        };
      }
      const updatedProfile: FocusProfile = {
        ...mockProfiles[targetIndex],
        name: trimmed,
        updatedAt: now,
      };
      mockProfiles[targetIndex] = updatedProfile;
      if (mockState.activeProfile?.id === updatedProfile.id) {
        mockState.activeProfile = { ...updatedProfile };
      }
      return { success: true, data: updatedProfile as unknown as T };
    }

    case 'DELETE_PROFILE': {
      if (mockState.currentSession && (mockState.currentSession.status === 'RUNNING' || mockState.currentSession.status === 'PAUSED')) {
        return {
          success: false,
          error: 'Cannot delete profile during a focus session. Finish your session first.',
          errorCode: 'ACTIVE_SESSION_LOCK_PROFILE_DELETE',
        };
      }
      const payload = (message as { payload?: { profileId?: string; replacementActiveProfileId?: string } }).payload;
      if (!payload?.profileId) {
        return {
          success: false,
          error: 'DELETE_PROFILE requires profileId.',
          errorCode: 'MISSING_PROFILE_ID',
        };
      }
      const targetIndex = mockProfiles.findIndex((p) => p.id === payload.profileId);
      if (targetIndex === -1) {
        return {
          success: false,
          error: `Profile with ID '${payload.profileId}' not found.`,
          errorCode: 'PROFILE_NOT_FOUND',
          errorParams: { profileId: payload.profileId },
        };
      }
      if (mockProfiles.length <= 1) {
        return {
          success: false,
          error: 'Cannot delete the only remaining profile in the system.',
          errorCode: 'PROFILE_DELETE_LAST',
        };
      }
      const deletedProfile = mockProfiles[targetIndex];
      const remaining = mockProfiles.filter((p) => p.id !== payload.profileId);
      let nextActiveId = mockState.activeProfile?.id ?? remaining[0].id;
      if (mockState.activeProfile?.id === payload.profileId) {
        if (payload.replacementActiveProfileId) {
          const replacement = remaining.find((p) => p.id === payload.replacementActiveProfileId);
          if (!replacement) {
            return {
              success: false,
              error: `Replacement active profile with ID '${payload.replacementActiveProfileId}' does not exist.`,
              errorCode: 'PROFILE_REPLACEMENT_NOT_FOUND',
              errorParams: { profileId: payload.replacementActiveProfileId },
            };
          }
          nextActiveId = replacement.id;
          mockState.activeProfile = { ...replacement };
        } else {
          nextActiveId = remaining[0].id;
          mockState.activeProfile = { ...remaining[0] };
        }
      }
      mockProfiles = remaining;
      return {
        success: true,
        data: {
          deletedProfile,
          newActiveProfileId: nextActiveId,
        } as unknown as T,
      };
    }

    case 'GET_ECONOMY':
      return { success: true, data: { ...mockState.economy } as unknown as T };

    case 'GET_CIVILIZATION_STATE': {
      return {
        success: true,
        data: { ...mockCivilizationState } as unknown as T,
      };
    }

    case 'PLACE_BUILDING': {
      const { buildingDefinitionId, position } = (
        message as { payload: PlaceBuildingPayload }
      ).payload;

      const def = getBuildingDefinition(buildingDefinitionId);
      if (!def) {
        return {
          success: false,
          error: `Unknown building definition: "${buildingDefinitionId}"`,
          errorCode: 'CIV_UNKNOWN_BUILDING_DEF',
          errorParams: { buildingDefinitionId },
        };
      }

      const currentLevel = calculatePlayerLevel(mockState.economy.totalXP);
      const lifetimeMinutes = getMockCompletedLifetimeFocusMinutes(now);
      const unlockEval = evaluateBuildingUnlockRequirements({
        definition: def,
        playerLevel: currentLevel,
        lifetimeFocusMinutes: lifetimeMinutes,
        currentEra: mockCivilizationState.era,
        placedBuildings: mockCivilizationState.buildings,
        jobs: mockCivilizationState.jobs,
        villagers: mockCivilizationState.villagers,
        founderRole: mockCivilizationState.founderRole,
        founderRetired: mockCivilizationState.founderRetired,
      });

      if (unlockEval.reason === 'CIV_REQUIRES_LEVEL') {
        return {
          success: false,
          error: `Building "${def.name}" requires Player Level ${def.unlockRequirements.minPlayerLevel} (current: ${currentLevel})`,
          errorCode: 'CIV_REQUIRES_LEVEL',
          errorParams: {
            buildingName: def.name,
            requiredLevel: def.unlockRequirements.minPlayerLevel,
            currentLevel,
          },
        };
      }

      if (unlockEval.reason === 'CIV_REQUIRES_FOCUS_MINUTES') {
        return {
          success: false,
          error: `Building "${def.name}" requires ${def.unlockRequirements.minTotalFocusMinutes} lifetime focus minutes (current: ${lifetimeMinutes})`,
          errorCode: 'CIV_REQUIRES_FOCUS_MINUTES',
          errorParams: {
            buildingName: def.name,
            requiredMinutes: def.unlockRequirements.minTotalFocusMinutes,
            currentMinutes: lifetimeMinutes,
          },
        };
      }

      if (unlockEval.reason === 'CIV_REQUIRES_ERA') {
        return {
          success: false,
          error: `Building "${def.name}" requires Era ${def.unlockRequirements.minEra} (current: ${mockCivilizationState.era})`,
          errorCode: 'CIV_REQUIRES_ERA',
          errorParams: {
            buildingName: def.name,
            ...(def.unlockRequirements.minEra !== undefined
              ? { requiredEra: def.unlockRequirements.minEra }
              : {}),
            currentEra: mockCivilizationState.era,
          },
        };
      }

      if (unlockEval.reason === 'CIV_REQUIRES_VILLAGERS') {
        return {
          success: false,
          error: `Building "${def.name}" requires ${unlockEval.requiredVillagers} villagers (current: ${unlockEval.totalVillagers})`,
          errorCode: 'CIV_REQUIRES_VILLAGERS',
          errorParams: {
            buildingName: def.name,
            requiredVillagers: unlockEval.requiredVillagers,
            currentVillagers: unlockEval.totalVillagers,
          },
        };
      }

      if (unlockEval.reason === 'CIV_REQUIRES_VILLAGER_ROLES') {
        return {
          success: false,
          error: `Building "${def.name}" requires villager roles: ${unlockEval.missingRoles.join(', ')}`,
          errorCode: 'CIV_REQUIRES_VILLAGER_ROLES',
          errorParams: {
            buildingName: def.name,
            missingRoles: unlockEval.missingRoles.join(','),
          },
        };
      }

      if (unlockEval.reason === 'CIV_REQUIRES_PREREQUISITE_BUILDING') {
        return {
          success: false,
          error: `Building "${def.name}" requires completed building(s): ${unlockEval.missingPrerequisites.join(', ')}`,
          errorCode: 'CIV_REQUIRES_PREREQUISITE_BUILDING',
          errorParams: {
            buildingName: def.name,
            missingBuildingIds: unlockEval.missingPrerequisites.join(','),
          },
        };
      }

      const limitCheck = canPlaceAnotherBuildingOfCategory(
        def,
        mockCivilizationState.buildings,
        mockCivilizationState.era
      );
      if (!limitCheck.allowed) {
        const errorCode =
          def.id === VILLAGE_CAVE_DEFINITION_ID
            ? 'CIV_VILLAGE_CAVE_LIMIT_REACHED'
            : def.category === 'ECONOMY_EFFECT'
              ? 'CIV_ECONOMY_BUILDING_LIMIT_REACHED'
              : 'CIV_BUILDING_PLACEMENT_LIMIT_REACHED';
        return {
          success: false,
          error: `Build Limit reached for "${def.name}" (${limitCheck.currentCount}/${limitCheck.limit} placed).`,
          errorCode,
          errorParams: {
            buildingName: def.name,
            limit: limitCheck.limit ?? 0,
            currentCount: limitCheck.currentCount,
          },
        };
      }

      const placeSpec = getEraMatchedPlaceJobSpec(def, mockCivilizationState.era);
      const totalCrew = getTotalVillagerCount(
        mockCivilizationState.villagers,
        mockCivilizationState.founderRole,
        mockCivilizationState.founderRetired
      );
      if (totalCrew < placeSpec.crewRequired) {
        return {
          success: false,
          error: `Requires at least ${placeSpec.crewRequired} villagers for this job (currently ${totalCrew}).`,
          errorCode: 'CIV_NOT_ENOUGH_VILLAGERS',
          errorParams: {
            requiredCrew: placeSpec.crewRequired,
            totalVillagers: totalCrew,
          },
        };
      }

      const placeEffectSummary = getCivilizationEffectSummary({
        ...mockCivilizationState,
        completedFocusMinutes: getMockCompletedLifetimeFocusMinutes(now),
      });
      const grossPlaceCost = calculateGrossPlacementCost(def, placeSpec.startLevel);
      const placeCost = applyCostDiscount(grossPlaceCost, placeEffectSummary.buildCostDiscount);
      const placeDurationSeconds = applyDurationDiscount(
        placeSpec.durationSeconds,
        placeEffectSummary.buildTimeReduction,
        MIN_CONSTRUCTION_DURATION_SECONDS
      );

      if (mockState.economy.focusCoins < placeCost) {
        return {
          success: false,
          error: `Insufficient coins: building "${def.name}" costs ${placeCost} Coins (current balance: ${mockState.economy.focusCoins})`,
          errorCode: 'CIV_INSUFFICIENT_BUILDING_COINS',
          errorParams: {
            buildingName: def.name,
            cost: placeCost,
            balance: mockState.economy.focusCoins,
          },
        };
      }

      const validation = mockGridMap.canPlaceBuilding(position, def.footprint);
      if (!validation.isValid) {
        return {
          success: false,
          error: `Cannot place building: ${validation.reason || 'Placement rejected'}`,
          errorCode: 'CIV_CANNOT_PLACE_BUILDING',
          errorParams: { reason: validation.reason || 'Placement rejected' },
        };
      }

      const instanceId = `bld_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const placeOp = mockGridMap.placeBuilding(instanceId, position, def.footprint);
      if (!placeOp.success) {
        return {
          success: false,
          error: `Grid placement failed: ${placeOp.reason}`,
          errorCode: 'CIV_GRID_PLACEMENT_FAILED',
          errorParams: { reason: placeOp.reason || 'Placement rejected' },
        };
      }

      mockState.economy.focusCoins -= placeCost;

      const newBuilding: BuildingInstance = {
        id: instanceId,
        definitionId: def.id,
        position: { x: position.x, y: position.y },
        level: placeSpec.startLevel,
        placedAt: now,
        totalCoinsSpent: placeCost,
      };

      const footprintCoords = getFootprintCoordinates(position, def.footprint);
      const pathOverwrite = overwritePathsUnderCoords(
        mockCivilizationState.paths,
        footprintCoords,
        mockCivilizationState.era,
        mockCivilizationState.inventory,
        now
      );

      const existingJobs = mockCivilizationState.jobs ?? [];
      let nextJobs: readonly ConstructionJob[] = existingJobs;
      let createdJob: ConstructionJob | undefined;
      if (placeDurationSeconds > 0) {
        const rawJob: ConstructionJob = {
          id: `job_${now}_${Math.random().toString(36).slice(2, 8)}`,
          kind: 'place',
          status: 'PENDING',
          definitionId: def.id,
          buildingId: instanceId,
          crewRequired: placeSpec.crewRequired,
          totalSeconds: placeDurationSeconds,
          remainingSeconds: placeDurationSeconds,
          paidCoins: placeCost,
          createdAt: now,
        };
        nextJobs = assignJobsFifo(
          [...existingJobs, rawJob],
          totalCrew,
          placeEffectSummary.maxActiveJobs
        ).jobs;
        createdJob = nextJobs.find((j) => j.id === rawJob.id) ?? rawJob;
      }

      mockCivilizationState = {
        ...mockCivilizationState,
        schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
        grid: mockGridMap.toSnapshot(),
        buildings: [...mockCivilizationState.buildings, newBuilding],
        villagers: mockCivilizationState.villagers ?? [],
        jobs: nextJobs,
        paths: pathOverwrite.nextPaths,
        inventory: pathOverwrite.nextInventory,
        founderRetired: Boolean(mockCivilizationState.founderRetired),
        lastUpdated: now,
      };
      if (placeDurationSeconds === 0) {
        syncMockAwards(now, { completedPlaceBuilds: 1 });
      }

      const resData: PlaceBuildingResponseData = {
        building: newBuilding,
        civilizationState: mockCivilizationState,
        economy: { ...mockState.economy },
        ...(createdJob ? { job: createdJob } : {}),
      };

      return {
        success: true,
        data: resData as unknown as T,
      };
    }

    case 'PURCHASE_BUILDINGS': {
      const payload = (message as { payload?: PurchaseBuildingsPayload }).payload;
      if (!payload || typeof payload !== 'object') {
        return {
          success: false,
          error: 'PURCHASE_BUILDINGS requires payload object.',
          errorCode: 'CIV_INVALID_PURCHASE_PAYLOAD',
        };
      }
      if (!isValidClientTxId(payload.clientTxId)) {
        return {
          success: false,
          error: 'PURCHASE_BUILDINGS requires valid clientTxId.',
          errorCode: 'CIV_INVALID_CLIENT_TX_ID',
        };
      }
      const maxBatchQty =
        payload.definitionId === PATH_ITEM_ID
          ? MAX_PATH_PURCHASE_BATCH_SIZE
          : MAX_PURCHASE_BATCH_SIZE;
      if (
        typeof payload.definitionId !== 'string' ||
        !payload.definitionId.trim() ||
        typeof payload.quantity !== 'number' ||
        !Number.isInteger(payload.quantity) ||
        payload.quantity < 1 ||
        payload.quantity > maxBatchQty ||
        !isValidEra(payload.expectedEra)
      ) {
        return {
          success: false,
          error: `PURCHASE_BUILDINGS requires valid definitionId, expectedEra, and quantity 1..${maxBatchQty}.`,
          errorCode: 'CIV_INVALID_PURCHASE_PAYLOAD',
        };
      }

      if (payload.definitionId === PATH_ITEM_ID) {
        if (hasProcessedClientTxId(mockCivilizationState.processedClientTxIds, payload.clientTxId)) {
          const existingStack =
            mockCivilizationState.inventory?.find((s) => s.definitionId === PATH_ITEM_ID) ?? {
              definitionId: PATH_ITEM_ID,
              purchasedEra: mockCivilizationState.era,
              startLevel: 1,
              paidUnitCoins: [],
              unitEras: [],
              lastPurchasedAt: mockCivilizationState.lastUpdated,
            };
          const replayData: PurchaseBuildingsResponseData = {
            civilizationState: mockCivilizationState,
            economy: { ...mockState.economy },
            purchasedCount: 0,
            totalCoinsSpent: 0,
            item: existingStack,
          };
          return { success: true, data: replayData as unknown as T };
        }

        if (mockCivilizationState.era !== payload.expectedEra) {
          return {
            success: false,
            error: `Era changed (expected ${payload.expectedEra}, current ${mockCivilizationState.era})`,
            errorCode: 'CIV_PURCHASE_ERA_MISMATCH',
            errorParams: { expectedEra: payload.expectedEra, currentEra: mockCivilizationState.era },
          };
        }

        if (!isPathEraUnlocked(mockCivilizationState.era)) {
          return {
            success: false,
            error: `Paths unlock in BRONZE_AGE (current: ${mockCivilizationState.era})`,
            errorCode: 'CIV_PATH_ERA_LOCKED',
            errorParams: { currentEra: mockCivilizationState.era },
          };
        }

        const unitCost = getPathUnitCost(mockCivilizationState.era);
        const totalCost = unitCost * payload.quantity;
        if (mockState.economy.focusCoins < totalCost) {
          return {
            success: false,
            error: `Insufficient coins: Path costs ${totalCost} Coins (current balance: ${mockState.economy.focusCoins})`,
            errorCode: 'CIV_INSUFFICIENT_BUILDING_COINS',
            errorParams: {
              buildingName: PATH_ITEM_ID,
              cost: totalCost,
              balance: mockState.economy.focusCoins,
            },
          };
        }

        mockState.economy.focusCoins -= totalCost;
        const nextInventory = addItemsToInventory(mockCivilizationState.inventory, {
          definitionId: PATH_ITEM_ID,
          era: mockCivilizationState.era,
          startLevel: 1,
          unitCoins: Array.from({ length: payload.quantity }, () => unitCost),
          unitEras: Array.from({ length: payload.quantity }, () => mockCivilizationState.era),
          now,
        });
        const updatedStack = nextInventory.find((s) => s.definitionId === PATH_ITEM_ID)!;

        mockCivilizationState = {
          ...mockCivilizationState,
          schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
          inventory: nextInventory,
          processedClientTxIds: recordClientTxId(mockCivilizationState.processedClientTxIds, payload.clientTxId),
          lastUpdated: now,
        };

        const resData: PurchaseBuildingsResponseData = {
          civilizationState: mockCivilizationState,
          economy: { ...mockState.economy },
          purchasedCount: payload.quantity,
          totalCoinsSpent: totalCost,
          item: updatedStack,
        };
        return { success: true, data: resData as unknown as T };
      }

      const def = getBuildingDefinition(payload.definitionId);
      if (!def) {
        return {
          success: false,
          error: `Unknown building definition: "${payload.definitionId}"`,
          errorCode: 'CIV_UNKNOWN_BUILDING_DEF',
          errorParams: { buildingId: payload.definitionId },
        };
      }

      const placeSpec = getEraMatchedPlaceJobSpec(def, mockCivilizationState.era);
      if (hasProcessedClientTxId(mockCivilizationState.processedClientTxIds, payload.clientTxId)) {
        const existingStack =
          mockCivilizationState.inventory?.find((s) => s.definitionId === def.id) ?? {
            definitionId: def.id,
            purchasedEra: mockCivilizationState.era,
            startLevel: placeSpec.startLevel,
            paidUnitCoins: [],
            lastPurchasedAt: mockCivilizationState.lastUpdated,
          };
        const replayData: PurchaseBuildingsResponseData = {
          civilizationState: mockCivilizationState,
          economy: { ...mockState.economy },
          purchasedCount: 0,
          totalCoinsSpent: 0,
          item: existingStack,
        };
        return { success: true, data: replayData as unknown as T };
      }

      if (mockCivilizationState.era !== payload.expectedEra) {
        return {
          success: false,
          error: `Era changed (expected ${payload.expectedEra}, current ${mockCivilizationState.era})`,
          errorCode: 'CIV_PURCHASE_ERA_MISMATCH',
          errorParams: { expectedEra: payload.expectedEra, currentEra: mockCivilizationState.era },
        };
      }

      const currentLevel = calculatePlayerLevel(mockState.economy.totalXP);
      const lifetimeMinutes = getMockCompletedLifetimeFocusMinutes(now);
      const unlockEval = evaluateBuildingUnlockRequirements({
        definition: def,
        playerLevel: currentLevel,
        lifetimeFocusMinutes: lifetimeMinutes,
        currentEra: mockCivilizationState.era,
        placedBuildings: mockCivilizationState.buildings,
        jobs: mockCivilizationState.jobs,
        villagers: mockCivilizationState.villagers,
        founderRole: mockCivilizationState.founderRole,
        founderRetired: mockCivilizationState.founderRetired,
      });

      if (unlockEval.reason === 'CIV_REQUIRES_LEVEL') {
        return {
          success: false,
          error: `Building "${def.name}" requires Player Level ${def.unlockRequirements.minPlayerLevel} (current: ${currentLevel})`,
          errorCode: 'CIV_REQUIRES_LEVEL',
          errorParams: {
            buildingName: def.name,
            requiredLevel: def.unlockRequirements.minPlayerLevel,
            currentLevel,
          },
        };
      }
      if (unlockEval.reason === 'CIV_REQUIRES_FOCUS_MINUTES') {
        return {
          success: false,
          error: `Building "${def.name}" requires ${def.unlockRequirements.minTotalFocusMinutes} lifetime focus minutes (current: ${lifetimeMinutes})`,
          errorCode: 'CIV_REQUIRES_FOCUS_MINUTES',
          errorParams: {
            buildingName: def.name,
            requiredMinutes: def.unlockRequirements.minTotalFocusMinutes,
            currentMinutes: lifetimeMinutes,
          },
        };
      }
      if (unlockEval.reason === 'CIV_REQUIRES_ERA') {
        return {
          success: false,
          error: `Building "${def.name}" requires Era ${def.unlockRequirements.minEra} (current: ${mockCivilizationState.era})`,
          errorCode: 'CIV_REQUIRES_ERA',
          errorParams: {
            buildingName: def.name,
            ...(def.unlockRequirements.minEra !== undefined
              ? { requiredEra: def.unlockRequirements.minEra }
              : {}),
            currentEra: mockCivilizationState.era,
          },
        };
      }
      if (unlockEval.reason === 'CIV_REQUIRES_VILLAGERS') {
        return {
          success: false,
          error: `Building "${def.name}" requires ${unlockEval.requiredVillagers} villagers (current: ${unlockEval.totalVillagers})`,
          errorCode: 'CIV_REQUIRES_VILLAGERS',
          errorParams: {
            buildingName: def.name,
            requiredVillagers: unlockEval.requiredVillagers,
            currentVillagers: unlockEval.totalVillagers,
          },
        };
      }
      if (unlockEval.reason === 'CIV_REQUIRES_VILLAGER_ROLES') {
        return {
          success: false,
          error: `Building "${def.name}" requires villager roles: ${unlockEval.missingRoles.join(', ')}`,
          errorCode: 'CIV_REQUIRES_VILLAGER_ROLES',
          errorParams: {
            buildingName: def.name,
            missingRoles: unlockEval.missingRoles.join(','),
          },
        };
      }
      if (unlockEval.reason === 'CIV_REQUIRES_PREREQUISITE_BUILDING') {
        return {
          success: false,
          error: `Building "${def.name}" requires completed building(s): ${unlockEval.missingPrerequisites.join(', ')}`,
          errorCode: 'CIV_REQUIRES_PREREQUISITE_BUILDING',
          errorParams: {
            buildingName: def.name,
            missingBuildingIds: unlockEval.missingPrerequisites.join(','),
          },
        };
      }

      const limitCheck = getOwnershipLimitCheck(
        def,
        mockCivilizationState.buildings,
        mockCivilizationState.inventory,
        mockCivilizationState.era
      );
      if (limitCheck.limit !== null && limitCheck.ownedCount + payload.quantity > limitCheck.limit) {
        return {
          success: false,
          error: `Purchase exceeds ownership limit for "${def.name}" (${limitCheck.ownedCount}+${payload.quantity}/${limitCheck.limit}).`,
          errorCode: 'CIV_INVENTORY_LIMIT_REACHED',
          errorParams: {
            buildingName: def.name,
            limit: limitCheck.limit,
            remaining: limitCheck.remaining ?? 0,
            currentCount: limitCheck.ownedCount,
          },
        };
      }

      const effectSummary = getCivilizationEffectSummary({
        ...mockCivilizationState,
        completedFocusMinutes: getMockCompletedLifetimeFocusMinutes(now),
      });
      const grossUnitCost = calculateGrossPlacementCost(def, placeSpec.startLevel);
      const unitCost = applyCostDiscount(grossUnitCost, effectSummary.buildCostDiscount);
      const totalCost = unitCost * payload.quantity;

      if (mockState.economy.focusCoins < totalCost) {
        return {
          success: false,
          error: `Insufficient coins: building "${def.name}" costs ${totalCost} Coins (current balance: ${mockState.economy.focusCoins})`,
          errorCode: 'CIV_INSUFFICIENT_BUILDING_COINS',
          errorParams: {
            buildingName: def.name,
            cost: totalCost,
            balance: mockState.economy.focusCoins,
          },
        };
      }

      mockState.economy.focusCoins -= totalCost;
      const nextInventory = addItemsToInventory(mockCivilizationState.inventory, {
        definitionId: def.id,
        era: mockCivilizationState.era,
        startLevel: placeSpec.startLevel,
        unitCoins: Array.from({ length: payload.quantity }, () => unitCost),
        now,
      });
      const updatedStack = nextInventory.find((s) => s.definitionId === def.id)!;

      mockCivilizationState = {
        ...mockCivilizationState,
        schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
        inventory: nextInventory,
        processedClientTxIds: recordClientTxId(mockCivilizationState.processedClientTxIds, payload.clientTxId),
        lastUpdated: now,
      };

      const resData: PurchaseBuildingsResponseData = {
        civilizationState: mockCivilizationState,
        economy: { ...mockState.economy },
        purchasedCount: payload.quantity,
        totalCoinsSpent: totalCost,
        item: updatedStack,
      };
      return { success: true, data: resData as unknown as T };
    }

    case 'CONFIRM_PLACEMENTS': {
      const payload = (message as { payload?: ConfirmPlacementsPayload }).payload;
      if (!payload || typeof payload !== 'object') {
        return {
          success: false,
          error: 'CONFIRM_PLACEMENTS requires payload object.',
          errorCode: 'CIV_INVALID_CONFIRM_PAYLOAD',
        };
      }
      if (!isValidClientTxId(payload.clientTxId)) {
        return {
          success: false,
          error: 'CONFIRM_PLACEMENTS requires valid clientTxId.',
          errorCode: 'CIV_INVALID_CLIENT_TX_ID',
        };
      }
      const rawPlacements = payload.placements;
      const rawPaths = payload.paths;
      if (
        !Array.isArray(rawPlacements) ||
        rawPlacements.length > MAX_CONFIRM_PLACEMENTS_BATCH_SIZE ||
        (rawPaths !== undefined &&
          (!Array.isArray(rawPaths) || rawPaths.length > MAX_CONFIRM_PATHS_BATCH_SIZE)) ||
        (rawPlacements.length === 0 && (rawPaths?.length ?? 0) === 0) ||
        !isValidEra(payload.expectedEra)
      ) {
        return {
          success: false,
          error: `CONFIRM_PLACEMENTS requires valid expectedEra, 0..${MAX_CONFIRM_PLACEMENTS_BATCH_SIZE} buildings, and/or 0..${MAX_CONFIRM_PATHS_BATCH_SIZE} paths.`,
          errorCode: 'CIV_INVALID_CONFIRM_PAYLOAD',
        };
      }
      for (const entry of rawPlacements) {
        if (
          !entry ||
          typeof entry !== 'object' ||
          typeof entry.definitionId !== 'string' ||
          !entry.definitionId.trim() ||
          entry.definitionId === PATH_ITEM_ID ||
          !isValidCoordinate(entry.position)
        ) {
          return {
            success: false,
            error: 'Each placement must include valid definitionId and integer position.',
            errorCode: 'CIV_INVALID_CONFIRM_PAYLOAD',
          };
        }
      }
      const incomingPaths = rawPaths ?? [];
      for (const pathEntry of incomingPaths) {
        if (
          !pathEntry ||
          typeof pathEntry !== 'object' ||
          typeof pathEntry.conn !== 'number' ||
          !Number.isInteger(pathEntry.conn) ||
          pathEntry.conn < 0 ||
          pathEntry.conn > 15 ||
          (pathEntry.blocked !== undefined &&
            (typeof pathEntry.blocked !== 'number' ||
              !Number.isInteger(pathEntry.blocked) ||
              pathEntry.blocked < 0 ||
              pathEntry.blocked > 15)) ||
          (pathEntry.conn & (pathEntry.blocked ?? 0)) !== 0 ||
          !isValidCoordinate(pathEntry)
        ) {
          return {
            success: false,
            error: 'Each path placement must include integer position and valid conn/blocked masks.',
            errorCode: 'CIV_INVALID_CONFIRM_PAYLOAD',
          };
        }
      }

      if (hasProcessedClientTxId(mockCivilizationState.processedClientTxIds, payload.clientTxId)) {
        const replayData: ConfirmPlacementsResponseData = {
          civilizationState: mockCivilizationState,
          placedBuildings: [],
          createdJobs: [],
          placedPathsCount: 0,
          overwrittenPathCount: 0,
          returnedPathCount: 0,
        };
        return { success: true, data: replayData as unknown as T };
      }

      if (mockCivilizationState.era !== payload.expectedEra) {
        return {
          success: false,
          error: `Era changed (expected ${payload.expectedEra}, current ${mockCivilizationState.era})`,
          errorCode: 'CIV_PURCHASE_ERA_MISMATCH',
          errorParams: { expectedEra: payload.expectedEra, currentEra: mockCivilizationState.era },
        };
      }

      if (incomingPaths.length > 0 && !isPathEraUnlocked(mockCivilizationState.era)) {
        return {
          success: false,
          error: `Paths unlock in BRONZE_AGE (current: ${mockCivilizationState.era})`,
          errorCode: 'CIV_PATH_ERA_LOCKED',
          errorParams: { currentEra: mockCivilizationState.era },
        };
      }

      const neededByDef = new Map<string, number>();
      for (const entry of rawPlacements) {
        neededByDef.set(entry.definitionId, (neededByDef.get(entry.definitionId) ?? 0) + 1);
      }
      for (const [defId, needed] of neededByDef.entries()) {
        const def = getBuildingDefinition(defId);
        if (!def) {
          return {
            success: false,
            error: `Unknown building definition: "${defId}"`,
            errorCode: 'CIV_UNKNOWN_BUILDING_DEF',
            errorParams: { buildingId: defId },
          };
        }
        const available = getInventoryCountByDefinition(mockCivilizationState.inventory, defId);
        if (available < needed) {
          return {
            success: false,
            error: `Insufficient inventory stock for "${def.name}" (need ${needed}, have ${available}).`,
            errorCode: 'CIV_INVENTORY_INSUFFICIENT_STOCK',
            errorParams: {
              buildingName: def.name,
              definitionId: defId,
              requested: needed,
              available,
            },
          };
        }
      }

      if (incomingPaths.length > 0) {
        const availablePaths = getInventoryCountByDefinition(mockCivilizationState.inventory, PATH_ITEM_ID);
        if (availablePaths < incomingPaths.length) {
          return {
            success: false,
            error: `Insufficient inventory stock for "Path" (need ${incomingPaths.length}, have ${availablePaths}).`,
            errorCode: 'CIV_INVENTORY_INSUFFICIENT_STOCK',
            errorParams: {
              buildingName: PATH_ITEM_ID,
              definitionId: PATH_ITEM_ID,
              requested: incomingPaths.length,
              available: availablePaths,
            },
          };
        }
      }

      const tempGridMap = GridMap.fromSnapshot(mockCivilizationState.grid);
      const tempBuildings: BuildingInstance[] = [...mockCivilizationState.buildings];
      const tempJobs: ConstructionJob[] = [...(mockCivilizationState.jobs ?? [])];
      let tempInventory: readonly InventoryItemStack[] = (mockCivilizationState.inventory ?? []).map((s) => ({
        ...s,
        paidUnitCoins: [...s.paidUnitCoins],
        ...(s.unitEras ? { unitEras: [...s.unitEras] } : {}),
      }));
      let workingPaths: PathTileRecord[] = [...(mockCivilizationState.paths ?? [])];
      let totalOverwrittenPaths = 0;
      let totalReturnedPaths = 0;

      const effectSummary = getCivilizationEffectSummary({
        ...mockCivilizationState,
        completedFocusMinutes: getMockCompletedLifetimeFocusMinutes(now),
      });
      const totalCrew = getTotalVillagerCount(
        mockCivilizationState.villagers,
        mockCivilizationState.founderRole,
        mockCivilizationState.founderRetired
      );
      const batchRequiredCrew = getPlacementBatchRequiredCrew(
        rawPlacements,
        mockCivilizationState.era
      );
      if (totalCrew < batchRequiredCrew) {
        return {
          success: false,
          error: `Requires at least ${batchRequiredCrew} villagers for this batch (currently ${totalCrew}).`,
          errorCode: 'CIV_NOT_ENOUGH_VILLAGERS',
          errorParams: {
            requiredCrew: batchRequiredCrew,
            totalVillagers: totalCrew,
          },
        };
      }

      const placedBuildings: BuildingInstance[] = [];
      const createdJobIds: string[] = [];
      let instantBuildCount = 0;

      for (let idx = 0; idx < rawPlacements.length; idx += 1) {
        const entry = rawPlacements[idx];
        const def = getBuildingDefinition(entry.definitionId)!;
        const placeSpec = getEraMatchedPlaceJobSpec(def, mockCivilizationState.era);

        const validation = tempGridMap.canPlaceBuilding(entry.position, def.footprint);
        if (!validation.isValid) {
          return {
            success: false,
            error: `Batch placement conflict: ${validation.reason || 'placement rejected'}`,
            errorCode: 'CIV_BATCH_PLACEMENT_CONFLICT',
            errorParams: { reason: validation.reason || 'placement rejected' },
          };
        }

        const popped = popUnitCostFromInventory(tempInventory, def.id);
        if (!popped) {
          return {
            success: false,
            error: `Insufficient inventory stock for "${def.name}".`,
            errorCode: 'CIV_INVENTORY_INSUFFICIENT_STOCK',
            errorParams: {
              buildingName: def.name,
              definitionId: def.id,
              requested: 1,
              available: 0,
            },
          };
        }
        tempInventory = popped.nextInventory;

        const instanceId = `bld_${now}_${idx}_${Math.random().toString(36).slice(2, 7)}`;
        const placeOp = tempGridMap.placeBuilding(instanceId, entry.position, def.footprint);
        if (!placeOp.success) {
          return {
            success: false,
            error: `Batch placement conflict: ${placeOp.reason || 'placement failed'}`,
            errorCode: 'CIV_BATCH_PLACEMENT_CONFLICT',
            errorParams: { reason: placeOp.reason || 'placement failed' },
          };
        }

        const footprintCoords = getFootprintCoordinates(entry.position, def.footprint);
        const pathOverwrite = overwritePathsUnderCoords(
          workingPaths,
          footprintCoords,
          mockCivilizationState.era,
          tempInventory,
          now
        );
        workingPaths = pathOverwrite.nextPaths;
        tempInventory = pathOverwrite.nextInventory;
        totalOverwrittenPaths += pathOverwrite.overwrittenCount;
        totalReturnedPaths += pathOverwrite.returnedPathCount;

        const newBuilding: BuildingInstance = {
          id: instanceId,
          definitionId: def.id,
          position: { x: entry.position.x, y: entry.position.y },
          level: placeSpec.startLevel,
          placedAt: now,
          totalCoinsSpent: popped.paidCost,
        };
        tempBuildings.push(newBuilding);
        placedBuildings.push(newBuilding);

        const placeDurationSeconds = applyDurationDiscount(
          placeSpec.durationSeconds,
          effectSummary.buildTimeReduction,
          MIN_CONSTRUCTION_DURATION_SECONDS
        );
        if (placeDurationSeconds > 0) {
          const jobId = `job_${now}_${idx}_${Math.random().toString(36).slice(2, 7)}`;
          const rawJob: ConstructionJob = {
            id: jobId,
            kind: 'place',
            status: 'PENDING',
            definitionId: def.id,
            buildingId: instanceId,
            crewRequired: placeSpec.crewRequired,
            totalSeconds: placeDurationSeconds,
            remainingSeconds: placeDurationSeconds,
            paidCoins: popped.paidCost,
            createdAt: now,
          };
          tempJobs.push(rawJob);
          createdJobIds.push(jobId);
        } else {
          instantBuildCount += 1;
        }
      }

      if (incomingPaths.length > 0) {
        const workingPathKeys = new Set<string>(workingPaths.map((p) => `${p.x},${p.y}`));
        const incomingPathRecords: PathTileRecord[] = [];
        for (const pathEntry of incomingPaths) {
          const key = `${pathEntry.x},${pathEntry.y}`;
          if (!tempGridMap.isCellUnlocked(pathEntry.x, pathEntry.y)) {
            return {
              success: false,
              error: `Batch path placement conflict: CELL_LOCKED (${key})`,
              errorCode: 'CIV_BATCH_PLACEMENT_CONFLICT',
              errorParams: { reason: 'OUT_OF_BOUNDS' },
            };
          }
          if (tempGridMap.getOccupyingBuilding(pathEntry.x, pathEntry.y) || workingPathKeys.has(key)) {
            return {
              success: false,
              error: `Batch path placement conflict: CELL_OCCUPIED (${key})`,
              errorCode: 'CIV_BATCH_PLACEMENT_CONFLICT',
              errorParams: { reason: 'CELL_OCCUPIED' },
            };
          }
          const poppedPath = popUnitFromInventory(tempInventory, PATH_ITEM_ID);
          if (!poppedPath) {
            return {
              success: false,
              error: 'Insufficient inventory stock for "Path".',
              errorCode: 'CIV_INVENTORY_INSUFFICIENT_STOCK',
              errorParams: {
                buildingName: PATH_ITEM_ID,
                definitionId: PATH_ITEM_ID,
                requested: 1,
                available: 0,
              },
            };
          }
          tempInventory = poppedPath.nextInventory;
          workingPathKeys.add(key);
          const blockedMask =
            typeof pathEntry.blocked === 'number' ? pathEntry.blocked & 0b1111 : 0;
          incomingPathRecords.push({
            x: pathEntry.x,
            y: pathEntry.y,
            era: isPathEraUnlocked(poppedPath.era) ? poppedPath.era : mockCivilizationState.era,
            placedAt: now,
            paidCoins: poppedPath.paidCost,
            conn: pathEntry.conn & 0b1111,
            ...(blockedMask !== 0 ? { blocked: blockedMask } : {}),
          });
        }
        workingPaths = reconcileRailAdjacencyOnCommit(
          workingPaths,
          incomingPathRecords,
          (c) => tempGridMap.isCellUnlocked(c.x, c.y) && !tempGridMap.getOccupyingBuilding(c.x, c.y)
        );
      } else if (totalOverwrittenPaths > 0) {
        workingPaths = sanitizeRailTopology(
          workingPaths,
          (c) => tempGridMap.isCellUnlocked(c.x, c.y) && !tempGridMap.getOccupyingBuilding(c.x, c.y)
        );
      }

      const finalJobs =
        createdJobIds.length > 0
          ? assignJobsFifo(
              tempJobs,
              totalCrew,
              getEffectiveMaxActiveJobs(tempBuildings, tempJobs)
            ).jobs
          : tempJobs;

      const createdJobs = createdJobIds
        .map((id) => finalJobs.find((j) => j.id === id))
        .filter((j): j is ConstructionJob => Boolean(j));

      mockGridMap = tempGridMap;
      mockCivilizationState = {
        ...mockCivilizationState,
        schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
        grid: mockGridMap.toSnapshot(),
        buildings: tempBuildings,
        jobs: finalJobs,
        inventory: tempInventory,
        paths: workingPaths,
        processedClientTxIds: recordClientTxId(mockCivilizationState.processedClientTxIds, payload.clientTxId),
        lastUpdated: now,
      };
      if (instantBuildCount > 0) {
        syncMockAwards(now, { completedPlaceBuilds: instantBuildCount });
      }
      void clearBuildDraft();

      const resData: ConfirmPlacementsResponseData = {
        civilizationState: mockCivilizationState,
        placedBuildings,
        createdJobs,
        placedPathsCount: incomingPaths.length,
        overwrittenPathCount: totalOverwrittenPaths,
        returnedPathCount: totalReturnedPaths,
      };
      return { success: true, data: resData as unknown as T };
    }

    case 'REMOVE_PATHS': {
      const payload = (message as { payload?: RemovePathsPayload }).payload;
      if (!payload || typeof payload !== 'object') {
        return {
          success: false,
          error: 'REMOVE_PATHS requires payload object.',
          errorCode: 'CIV_INVALID_REMOVE_PATHS_PAYLOAD',
        };
      }
      if (!isValidClientTxId(payload.clientTxId)) {
        return {
          success: false,
          error: 'REMOVE_PATHS requires valid clientTxId.',
          errorCode: 'CIV_INVALID_CLIENT_TX_ID',
        };
      }
      if (
        !Array.isArray(payload.coords) ||
        payload.coords.length < 1 ||
        payload.coords.length > MAX_CONFIRM_PATHS_BATCH_SIZE ||
        !isValidEra(payload.expectedEra) ||
        payload.coords.some((c) => !isValidCoordinate(c))
      ) {
        return {
          success: false,
          error: `REMOVE_PATHS requires expectedEra and 1..${MAX_CONFIRM_PATHS_BATCH_SIZE} valid coordinates.`,
          errorCode: 'CIV_INVALID_REMOVE_PATHS_PAYLOAD',
        };
      }
      if (hasProcessedClientTxId(mockCivilizationState.processedClientTxIds, payload.clientTxId)) {
        const replayData: RemovePathsResponseData = {
          civilizationState: mockCivilizationState,
          removedCount: 0,
          returnedPathCount: 0,
        };
        return { success: true, data: replayData as unknown as T };
      }
      if (mockCivilizationState.era !== payload.expectedEra) {
        return {
          success: false,
          error: `Era changed (expected ${payload.expectedEra}, current ${mockCivilizationState.era})`,
          errorCode: 'CIV_PURCHASE_ERA_MISMATCH',
          errorParams: { expectedEra: payload.expectedEra, currentEra: mockCivilizationState.era },
        };
      }
      const removal = removePathsAtCoords(
        mockCivilizationState.paths,
        payload.coords,
        mockCivilizationState.era,
        mockCivilizationState.inventory,
        now
      );
      if (!removal.ok) {
        return {
          success: false,
          error: 'One or more selected cells do not contain a placed path.',
          errorCode: 'CIV_NO_PATHS_AT_COORDS',
        };
      }
      mockCivilizationState = {
        ...mockCivilizationState,
        schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
        paths: removal.nextPaths,
        inventory: removal.nextInventory,
        processedClientTxIds: recordClientTxId(mockCivilizationState.processedClientTxIds, payload.clientTxId),
        lastUpdated: now,
      };
      const resData: RemovePathsResponseData = {
        civilizationState: mockCivilizationState,
        removedCount: removal.removedCount,
        returnedPathCount: removal.removedCount,
      };
      return { success: true, data: resData as unknown as T };
    }

    case 'UPDATE_PATH_CONNECTIONS': {
      const payload = (message as { payload?: UpdatePathConnectionsPayload }).payload;
      if (!payload || typeof payload !== 'object') {
        return {
          success: false,
          error: 'UPDATE_PATH_CONNECTIONS requires payload object.',
          errorCode: 'CIV_INVALID_UPDATE_PATH_CONNECTIONS_PAYLOAD',
        };
      }
      if (!isValidClientTxId(payload.clientTxId)) {
        return {
          success: false,
          error: 'UPDATE_PATH_CONNECTIONS requires valid clientTxId.',
          errorCode: 'CIV_INVALID_CLIENT_TX_ID',
        };
      }
      if (
        !Array.isArray(payload.edges) ||
        payload.edges.length < 1 ||
        payload.edges.length > MAX_UPDATE_PATH_EDGES_BATCH_SIZE ||
        !isValidEra(payload.expectedEra) ||
        payload.edges.some(
          (edge) =>
            !edge ||
            typeof edge !== 'object' ||
            !isValidCoordinate(edge.coordA) ||
            !isValidCoordinate(edge.coordB) ||
            getCardinalDir(edge.coordA, edge.coordB) === null ||
            typeof edge.connected !== 'boolean'
        )
      ) {
        return {
          success: false,
          error: `UPDATE_PATH_CONNECTIONS requires expectedEra and 1..${MAX_UPDATE_PATH_EDGES_BATCH_SIZE} orthogonally adjacent edges.`,
          errorCode: 'CIV_INVALID_UPDATE_PATH_CONNECTIONS_PAYLOAD',
        };
      }
      if (hasProcessedClientTxId(mockCivilizationState.processedClientTxIds, payload.clientTxId)) {
        const replayData: UpdatePathConnectionsResponseData = {
          civilizationState: mockCivilizationState,
          updatedEdgeCount: 0,
          updatedTileCount: 0,
        };
        return { success: true, data: replayData as unknown as T };
      }
      if (!isPathEraUnlocked(mockCivilizationState.era)) {
        return {
          success: false,
          error: `Paths unlock in BRONZE_AGE (current: ${mockCivilizationState.era})`,
          errorCode: 'CIV_PATH_ERA_LOCKED',
          errorParams: { currentEra: mockCivilizationState.era },
        };
      }
      if (mockCivilizationState.era !== payload.expectedEra) {
        return {
          success: false,
          error: `Era changed (expected ${payload.expectedEra}, current ${mockCivilizationState.era})`,
          errorCode: 'CIV_PURCHASE_ERA_MISMATCH',
          errorParams: { expectedEra: payload.expectedEra, currentEra: mockCivilizationState.era },
        };
      }

      const beforePaths = mockCivilizationState.paths ?? [];
      const beforeMap = new Map<string, PathTileRecord>();
      for (const tile of beforePaths) {
        beforeMap.set(toPathCoordKey(tile), tile);
      }
      for (const edge of payload.edges) {
        if (!beforeMap.has(toPathCoordKey(edge.coordA)) || !beforeMap.has(toPathCoordKey(edge.coordB))) {
          return {
            success: false,
            error: 'One or more selected cells do not contain a placed path.',
            errorCode: 'CIV_NO_PATHS_AT_COORDS',
          };
        }
      }

      let workingPaths: PathTileRecord[] = [...beforePaths];
      let updatedEdgeCount = 0;
      for (const edge of payload.edges) {
        const toggled = toggleRailEdge(workingPaths, edge.coordA, edge.coordB, edge.connected);
        workingPaths = toggled.tiles;
        if (toggled.changed) {
          updatedEdgeCount += 1;
        }
      }
      const sanitizedPaths = sanitizeRailTopology(workingPaths);
      let updatedTileCount = 0;
      for (const nextTile of sanitizedPaths) {
        const prev = beforeMap.get(toPathCoordKey(nextTile));
        if (
          !prev ||
          prev.conn !== nextTile.conn ||
          (prev.blocked ?? 0) !== (nextTile.blocked ?? 0)
        ) {
          updatedTileCount += 1;
        }
      }

      mockCivilizationState = {
        ...mockCivilizationState,
        schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
        paths: sanitizedPaths,
        processedClientTxIds: recordClientTxId(mockCivilizationState.processedClientTxIds, payload.clientTxId),
        lastUpdated: now,
      };
      const resData: UpdatePathConnectionsResponseData = {
        civilizationState: mockCivilizationState,
        updatedEdgeCount,
        updatedTileCount,
      };
      return { success: true, data: resData as unknown as T };
    }

    case 'REMOVE_BUILDING': {
      const { buildingInstanceId } = (
        message as { payload: RemoveBuildingPayload }
      ).payload;

      const idx = mockCivilizationState.buildings.findIndex((b) => b.id === buildingInstanceId);
      if (idx === -1) {
        return {
          success: false,
          error: `Building instance "${buildingInstanceId}" not found`,
          errorCode: 'CIV_BUILDING_NOT_FOUND',
          errorParams: { buildingInstanceId },
        };
      }

      const existingInstance = mockCivilizationState.buildings[idx];

      // Elder Quarters: prior-Era villagers in grace occupy 0 dwelling slots, so old dwellings can be replaced/demolished once Era advances.
      const legacyActiveEraDwellingId = LEGACY_DWELLING_IDS_BY_ERA[mockCivilizationState.era];
      if (
        existingInstance.definitionId === VILLAGE_CAVE_DEFINITION_ID ||
        (legacyActiveEraDwellingId && existingInstance.definitionId === legacyActiveEraDwellingId)
      ) {
        const activeEraVillagerCount = getVillagersForEra(
          mockCivilizationState.villagers,
          mockCivilizationState.era
        ).length;
        if (activeEraVillagerCount > 0) {
          return {
            success: false,
            error: `Cannot demolish Dwelling while ${activeEraVillagerCount} ${mockCivilizationState.era} villagers live in it.`,
            errorCode: 'CIV_DWELLING_HAS_VILLAGERS',
            errorParams: {
              count: activeEraVillagerCount,
              era: mockCivilizationState.era,
            },
          };
        }
      }

      const removeOp = mockGridMap.removeBuilding(buildingInstanceId);
      if (!removeOp.success) {
        return {
          success: false,
          error: `Building removal failed: ${removeOp.reason}`,
          errorCode: 'CIV_BUILDING_REMOVAL_FAILED',
          errorParams: { reason: removeOp.reason || 'Removal failed' },
        };
      }

      const existingJobs = mockCivilizationState.jobs ?? [];
      const placeJob = getPlaceJobForBuilding(buildingInstanceId, existingJobs);
      const upgradeJobs = getUpgradeJobsForBuilding(buildingInstanceId, existingJobs);

      const def = getBuildingDefinition(existingInstance.definitionId);
      const refundedCoins = calculateBuildingDemolishRefund(def, existingInstance.level, {
        placeJob,
        upgradeJobs,
        buildingTotalCoinsSpent: existingInstance.totalCoinsSpent,
      });
      mockState.economy.focusCoins += refundedCoins;

      const updatedBuildings = mockCivilizationState.buildings.filter(
        (b) => b.id !== buildingInstanceId
      );
      const remainingJobs = existingJobs.filter((j) => j.buildingId !== buildingInstanceId);
      const totalCrew = getTotalVillagerCount(
        mockCivilizationState.villagers,
        mockCivilizationState.founderRole,
        mockCivilizationState.founderRetired
      );
      const nextJobs = assignJobsFifo(
        remainingJobs,
        totalCrew,
        getEffectiveMaxActiveJobs(updatedBuildings, remainingJobs)
      ).jobs;

      mockCivilizationState = {
        ...mockCivilizationState,
        grid: mockGridMap.toSnapshot(),
        buildings: updatedBuildings,
        jobs: nextJobs,
        lastUpdated: now,
      };

      const resData: RemoveBuildingResponseData = {
        removedBuildingId: buildingInstanceId,
        civilizationState: mockCivilizationState,
        economy: { ...mockState.economy },
        refundedCoins,
      };

      return {
        success: true,
        data: resData as unknown as T,
      };
    }

    case 'UPGRADE_BUILDING': {
      const payload = (message as { payload: UpgradeBuildingPayload }).payload;
      if (
        !payload ||
        typeof payload !== 'object' ||
        typeof payload.buildingId !== 'string' ||
        !payload.buildingId.trim() ||
        typeof payload.expectedLevel !== 'number' ||
        !Number.isInteger(payload.expectedLevel) ||
        payload.expectedLevel < 1
      ) {
        return {
          success: false,
          error: 'UPGRADE_BUILDING requires valid buildingId and expectedLevel.',
          errorCode: 'CIV_INVALID_UPGRADE_PAYLOAD',
        };
      }

      const instance = mockCivilizationState.buildings.find((b) => b.id === payload.buildingId);
      if (!instance) {
        return {
          success: false,
          error: `Building "${payload.buildingId}" not found.`,
          errorCode: 'BUILDING_NOT_FOUND',
          errorParams: { buildingId: payload.buildingId },
        };
      }

      const definition = getBuildingDefinition(instance.definitionId);
      if (!definition) {
        return {
          success: false,
          error: `Building "${payload.buildingId}" not found.`,
          errorCode: 'BUILDING_NOT_FOUND',
          errorParams: { buildingId: payload.buildingId },
        };
      }

      const playerLevel = Math.min(
        mockState.economy.level ?? calculatePlayerLevel(mockState.economy.totalXP),
        calculatePlayerLevel(mockState.economy.totalXP)
      );

      const existingJobs = mockCivilizationState.jobs ?? [];
      const totalCrew = getTotalVillagerCount(
        mockCivilizationState.villagers,
        mockCivilizationState.founderRole,
        mockCivilizationState.founderRetired
      );
      const upgradeEffectSummary = getCivilizationEffectSummary({
        ...mockCivilizationState,
        completedFocusMinutes: getMockCompletedLifetimeFocusMinutes(now),
      });
      const effectiveMaxLevel = getEffectiveMaxLevel(definition, mockCivilizationState.era);
      const evalResult = evaluateBuildingUpgrade({
        instance,
        definition,
        currentEra: mockCivilizationState.era,
        playerLevel,
        playerCoins: mockState.economy.focusCoins,
        expectedLevel: payload.expectedLevel,
        upgradeDiscountRate: upgradeEffectSummary.upgradeCostDiscount,
        effectSummary: upgradeEffectSummary,
        jobs: existingJobs,
        totalVillagers: totalCrew,
      });

      if (!evalResult.canUpgrade) {
        switch (evalResult.reason) {
          case 'BUILDING_UNDER_CONSTRUCTION':
            return {
              success: false,
              error: 'This building is still under construction and cannot be upgraded yet.',
              errorCode: 'CIV_BUILDING_UNDER_CONSTRUCTION',
              errorParams: { buildingId: instance.id, buildingName: definition.name },
            };
          case 'LEVEL_MISMATCH':
            return {
              success: false,
              error: `Building level changed concurrently (expected Lv. ${payload.expectedLevel}, current Lv. ${evalResult.currentLevel}). Please try again.`,
              errorCode: 'BUILDING_LEVEL_MISMATCH',
              errorParams: {
                buildingId: instance.id,
                expectedLevel: payload.expectedLevel,
                currentLevel: evalResult.currentLevel,
              },
            };
          case 'NON_UPGRADEABLE_CATEGORY':
            return {
              success: false,
              error: `Building "${definition.name}" keeps its fixed effect and cannot be upgraded.`,
              errorCode: 'CIV_UPGRADE_NOT_SUPPORTED',
              errorParams: { buildingName: definition.name },
            };
          case 'BUILDING_MAX_LEVEL':
            return {
              success: false,
              error: `Building "${definition.name}" is already at max level (Lv. ${effectiveMaxLevel}).`,
              errorCode: 'BUILDING_MAX_LEVEL',
              errorParams: { buildingName: definition.name, maxLevel: effectiveMaxLevel },
            };
          case 'ERA_LOCKED':
            return {
              success: false,
              error: `Upgrading "${definition.name}" requires Era ${definition.era}.`,
              errorCode: 'CIV_UPGRADE_ERA_LOCKED',
              errorParams: { buildingName: definition.name, requiredEra: definition.era },
            };
          case 'PLAYER_LEVEL_REQUIRED':
            return {
              success: false,
              error: `Upgrading "${definition.name}" requires Player Level ${evalResult.requiredPlayerLevel} (current: Lv. ${playerLevel}).`,
              errorCode: 'UPGRADE_PLAYER_LEVEL_REQUIRED',
              errorParams: {
                buildingName: definition.name,
                requiredLevel: evalResult.requiredPlayerLevel,
                currentLevel: playerLevel,
              },
            };
          case 'NOT_ENOUGH_VILLAGERS': {
            const reqCrew = getUpgradeJobSpec(evalResult.currentLevel, definition).crew;
            return {
              success: false,
              error: `Requires at least ${reqCrew} villagers for this job (currently ${totalCrew}).`,
              errorCode: 'CIV_NOT_ENOUGH_VILLAGERS',
              errorParams: { requiredCrew: reqCrew, totalVillagers: totalCrew },
            };
          }
          case 'INSUFFICIENT_COINS':
            return {
              success: false,
              error: `Insufficient coins: building "${definition.name}" costs ${evalResult.cost} Coins (current balance: ${mockState.economy.focusCoins})`,
              errorCode: 'CIV_INSUFFICIENT_BUILDING_COINS',
              errorParams: {
                buildingName: definition.name,
                cost: evalResult.cost,
                balance: mockState.economy.focusCoins,
              },
            };
          default:
            return {
              success: false,
              error: `Building "${payload.buildingId}" not found.`,
              errorCode: 'BUILDING_NOT_FOUND',
              errorParams: { buildingId: payload.buildingId },
            };
        }
      }

      const targetLevel = evalResult.nextLevel!;
      const upgradeSpec = getUpgradeJobSpec(evalResult.currentLevel, definition);
      const upgradeDurationSeconds = applyDurationDiscount(
        upgradeSpec.durationSeconds,
        upgradeEffectSummary.upgradeTimeReduction,
        MIN_CONSTRUCTION_DURATION_SECONDS
      );
      const rawJob: ConstructionJob = {
        id: `job_${now}_${Math.random().toString(36).slice(2, 8)}`,
        kind: 'upgrade',
        status: 'PENDING',
        definitionId: definition.id,
        buildingId: instance.id,
        targetLevel,
        crewRequired: upgradeSpec.crew,
        totalSeconds: upgradeDurationSeconds,
        remainingSeconds: upgradeDurationSeconds,
        paidCoins: evalResult.cost,
        createdAt: now,
      };
      const nextJobs = assignJobsFifo(
        [...existingJobs, rawJob],
        totalCrew,
        upgradeEffectSummary.maxActiveJobs
      ).jobs;
      const finalJob = nextJobs.find((j) => j.id === rawJob.id) ?? rawJob;

      mockState.economy.focusCoins -= evalResult.cost;
      mockCivilizationState = {
        ...mockCivilizationState,
        jobs: nextJobs,
        lastUpdated: now,
      };

      const resData: UpgradeBuildingResponseData = {
        civilizationState: mockCivilizationState,
        economy: { ...mockState.economy },
        building: instance,
        newLevel: targetLevel,
        cost: evalResult.cost,
        job: finalJob,
      };

      return {
        success: true,
        data: resData as unknown as T,
      };
    }

    case 'UPGRADE_BUILDING_TO_LEVEL': {
      const payload = (message as { payload: UpgradeBuildingToLevelPayload }).payload;
      if (
        !payload ||
        typeof payload !== 'object' ||
        typeof payload.buildingId !== 'string' ||
        !payload.buildingId.trim() ||
        typeof payload.expectedLevel !== 'number' ||
        !Number.isInteger(payload.expectedLevel) ||
        payload.expectedLevel < 1 ||
        typeof payload.targetLevel !== 'number' ||
        !Number.isInteger(payload.targetLevel) ||
        payload.targetLevel <= payload.expectedLevel
      ) {
        return {
          success: false,
          error:
            'UPGRADE_BUILDING_TO_LEVEL requires valid buildingId, expectedLevel, and targetLevel > expectedLevel.',
          errorCode: 'CIV_INVALID_UPGRADE_PAYLOAD',
        };
      }

      const instance = mockCivilizationState.buildings.find((b) => b.id === payload.buildingId);
      if (!instance) {
        return {
          success: false,
          error: `Building "${payload.buildingId}" not found.`,
          errorCode: 'BUILDING_NOT_FOUND',
          errorParams: { buildingId: payload.buildingId },
        };
      }

      const definition = getBuildingDefinition(instance.definitionId);
      if (!definition) {
        return {
          success: false,
          error: `Building "${payload.buildingId}" not found.`,
          errorCode: 'BUILDING_NOT_FOUND',
          errorParams: { buildingId: payload.buildingId },
        };
      }

      const playerLevel = Math.min(
        mockState.economy.level ?? calculatePlayerLevel(mockState.economy.totalXP),
        calculatePlayerLevel(mockState.economy.totalXP)
      );

      const existingJobs = mockCivilizationState.jobs ?? [];
      const totalCrew = getTotalVillagerCount(
        mockCivilizationState.villagers,
        mockCivilizationState.founderRole,
        mockCivilizationState.founderRetired
      );
      const focusMinutesNow = getMockCompletedLifetimeFocusMinutes(now);
      const upgradeEffectSummary = getCivilizationEffectSummary({
        ...mockCivilizationState,
        completedFocusMinutes: focusMinutesNow,
      });

      const plan = evaluateMultiLevelUpgradePlan({
        instance,
        definition,
        civilization: mockCivilizationState,
        currentEra: mockCivilizationState.era,
        playerLevel,
        playerCoins: mockState.economy.focusCoins,
        expectedLevel: payload.expectedLevel,
        targetLevel: payload.targetLevel,
        effectSummary: upgradeEffectSummary,
        jobs: existingJobs,
        totalVillagers: totalCrew,
        completedFocusMinutes: focusMinutesNow,
      });

      if (!plan.validContext) {
        switch (plan.contextFailureReason) {
          case 'BUILDING_UNDER_CONSTRUCTION':
            return {
              success: false,
              error: 'This building is still under construction and cannot be upgraded yet.',
              errorCode: 'CIV_BUILDING_UNDER_CONSTRUCTION',
              errorParams: { buildingId: instance.id, buildingName: definition.name },
            };
          case 'LEVEL_MISMATCH':
            return {
              success: false,
              error: `Building level changed concurrently (expected Lv. ${payload.expectedLevel}, current Lv. ${plan.fromLevel}). Please try again.`,
              errorCode: 'BUILDING_LEVEL_MISMATCH',
              errorParams: {
                buildingId: instance.id,
                expectedLevel: payload.expectedLevel,
                currentLevel: plan.fromLevel,
              },
            };
          case 'NON_UPGRADEABLE_CATEGORY':
            return {
              success: false,
              error: `Building "${definition.name}" keeps its fixed effect and cannot be upgraded.`,
              errorCode: 'CIV_UPGRADE_NOT_SUPPORTED',
              errorParams: { buildingName: definition.name },
            };
          case 'BUILDING_MAX_LEVEL':
            return {
              success: false,
              error: `Building "${definition.name}" is already at max level (Lv. ${plan.effectiveMaxLevel}).`,
              errorCode: 'BUILDING_MAX_LEVEL',
              errorParams: { buildingName: definition.name, maxLevel: plan.effectiveMaxLevel },
            };
          case 'ERA_LOCKED':
            return {
              success: false,
              error: `Upgrading "${definition.name}" requires Era ${definition.era}.`,
              errorCode: 'CIV_UPGRADE_ERA_LOCKED',
              errorParams: { buildingName: definition.name, requiredEra: definition.era },
            };
          default:
            return {
              success: false,
              error: `Building "${payload.buildingId}" not found.`,
              errorCode: 'BUILDING_NOT_FOUND',
              errorParams: { buildingId: payload.buildingId },
            };
        }
      }

      if (payload.targetLevel > plan.effectiveMaxLevel) {
        return {
          success: false,
          error: `Target Lv.${payload.targetLevel} for "${definition.name}" exceeds the current Era cap (Lv.${plan.effectiveMaxLevel}).`,
          errorCode: 'CIV_UPGRADE_TARGET_EXCEEDS_MAX',
          errorParams: {
            buildingName: definition.name,
            targetLevel: payload.targetLevel,
            maxLevel: plan.effectiveMaxLevel,
          },
        };
      }

      if (!plan.canUpgrade) {
        if (plan.failureReason === 'PLAYER_LEVEL_REQUIRED') {
          const failingStep =
            plan.selectedSteps.find((s) => !s.playerLevelMet) ??
            plan.selectedSteps[plan.selectedSteps.length - 1];
          const reqLevel = failingStep?.requiredPlayerLevel ?? plan.maxRequiredPlayerLevel;
          return {
            success: false,
            error: `Upgrading "${definition.name}" requires Player Level ${reqLevel} (current: Lv. ${playerLevel}).`,
            errorCode: 'UPGRADE_PLAYER_LEVEL_REQUIRED',
            errorParams: {
              buildingName: definition.name,
              requiredLevel: reqLevel,
              currentLevel: playerLevel,
            },
          };
        }
        if (plan.failureReason === 'NOT_ENOUGH_VILLAGERS') {
          const failingCrewStep =
            plan.selectedSteps.find((s) => !s.villagersMet) ??
            plan.selectedSteps[plan.selectedSteps.length - 1];
          const reqCrew = failingCrewStep?.crewRequired ?? plan.maxCrewRequired;
          return {
            success: false,
            error: `Requires at least ${reqCrew} villagers for this job (currently ${totalCrew}).`,
            errorCode: 'CIV_NOT_ENOUGH_VILLAGERS',
            errorParams: { requiredCrew: reqCrew, totalVillagers: totalCrew },
          };
        }
        return {
          success: false,
          error: `Insufficient coins: building "${definition.name}" costs ${plan.totalCost} Coins (current balance: ${mockState.economy.focusCoins})`,
          errorCode: 'CIV_INSUFFICIENT_BUILDING_COINS',
          errorParams: {
            buildingName: definition.name,
            cost: plan.totalCost,
            balance: mockState.economy.focusCoins,
          },
        };
      }

      const batchNonce = Math.random().toString(36).slice(2, 6);
      const createdRawJobs: ConstructionJob[] = plan.selectedSteps.map((step, idx) => ({
        id: `job_${now}_${batchNonce}_${idx}_${step.targetLevel}`,
        kind: 'upgrade',
        status: 'PENDING',
        definitionId: definition.id,
        buildingId: instance.id,
        targetLevel: step.targetLevel,
        crewRequired: step.crewRequired,
        totalSeconds: step.durationSeconds,
        remainingSeconds: step.durationSeconds,
        paidCoins: step.cost,
        createdAt: now,
      }));
      const nextJobs = assignJobsFifo(
        [...existingJobs, ...createdRawJobs],
        totalCrew,
        upgradeEffectSummary.maxActiveJobs
      ).jobs;
      const createdIdSet = new Set(createdRawJobs.map((j) => j.id));
      const finalCreatedJobs = nextJobs.filter((j) => createdIdSet.has(j.id));

      mockState.economy.focusCoins -= plan.totalCost;
      mockCivilizationState = {
        ...mockCivilizationState,
        jobs: nextJobs,
        lastUpdated: now,
      };

      const resData: UpgradeBuildingToLevelResponseData = {
        civilizationState: mockCivilizationState,
        economy: { ...mockState.economy },
        building: instance,
        fromLevel: plan.fromLevel,
        targetLevel: plan.selectedTargetLevel,
        totalCost: plan.totalCost,
        createdJobs: finalCreatedJobs,
      };

      return {
        success: true,
        data: resData as unknown as T,
      };
    }

    case 'EXPAND_LAND': {
      const payload = (message as { payload: ExpandLandPayload }).payload;
      if (!payload || typeof payload !== 'object') {
        return {
          success: false,
          error: 'EXPAND_LAND requires payload object.',
          errorCode: 'CIV_INVALID_EXPAND_PAYLOAD',
        };
      }

      const rawPayload = payload as unknown as Record<string, unknown>;
      if ('direction' in rawPayload || 'slotIndex' in rawPayload) {
        return {
          success: false,
          error:
            'EXPAND_LAND requires origin coordinates only; direction and slotIndex are not supported.',
          errorCode: 'CIV_EXPAND_UNSUPPORTED_FIELDS',
        };
      }

      if (!isValidCoordinate(payload.origin)) {
        return {
          success: false,
          error: 'EXPAND_LAND requires valid origin coordinates.',
          errorCode: 'CIV_INVALID_EXPAND_ORIGIN_TYPE',
        };
      }

      if (payload.origin.x % CHUNK_WIDTH !== 0 || payload.origin.y % CHUNK_HEIGHT !== 0) {
        return {
          success: false,
          error: `Land expansion failed: INVALID_ORIGIN (origin must align to ${CHUNK_WIDTH}x${CHUNK_HEIGHT} chunk grid).`,
          errorCode: 'CIV_INVALID_EXPAND_ORIGIN_GRID',
          errorParams: { chunkWidth: CHUNK_WIDTH, chunkHeight: CHUNK_HEIGHT },
        };
      }

      const existingJobs = mockCivilizationState.jobs ?? [];
      if (getExpandJobAtOrigin(payload.origin, existingJobs)) {
        return {
          success: false,
          error: 'This territory chunk is already being cleared.',
          errorCode: 'CIV_EXPAND_ALREADY_QUEUED',
        };
      }

      const playerLevel = Math.min(
        mockState.economy.level ?? calculatePlayerLevel(mockState.economy.totalXP),
        calculatePlayerLevel(mockState.economy.totalXP)
      );
      const expandEffectSummary = getCivilizationEffectSummary({
        ...mockCivilizationState,
        completedFocusMinutes: getMockCompletedLifetimeFocusMinutes(now),
      });
      const clearingCount = getClearingOrigins(existingJobs).length;
      const evalResult = evaluateExpansion({
        chunkCount: mockCivilizationState.grid.chunks.length + clearingCount,
        playerLevel,
        coins: mockState.economy.focusCoins,
        discountRate: expandEffectSummary.landCostDiscount,
      });

      if (!evalResult.canExpand) {
        return evalResult.reason === 'LEVEL_TOO_LOW'
          ? {
              success: false,
              error: `Land expansion #${evalResult.purchaseIndex} requires Player Level ${evalResult.requiredLevel} (current: ${playerLevel})`,
              errorCode: 'CIV_EXPAND_REQUIRES_LEVEL',
              errorParams: {
                purchaseIndex: evalResult.purchaseIndex,
                requiredLevel: evalResult.requiredLevel,
                currentLevel: playerLevel,
              },
            }
          : {
              success: false,
              error: `Insufficient coins: chunk expansion #${evalResult.purchaseIndex} costs ${evalResult.cost} Coins (current balance: ${mockState.economy.focusCoins})`,
              errorCode: 'CIV_INSUFFICIENT_EXPAND_COINS',
              errorParams: {
                purchaseIndex: evalResult.purchaseIndex,
                cost: evalResult.cost,
                balance: mockState.economy.focusCoins,
              },
            };
      }

      const totalCrew = getTotalVillagerCount(
        mockCivilizationState.villagers,
        mockCivilizationState.founderRole,
        mockCivilizationState.founderRetired
      );
      if (totalCrew < EXPAND_JOB_SPEC.crew) {
        return {
          success: false,
          error: `Requires at least ${EXPAND_JOB_SPEC.crew} villagers for this job (currently ${totalCrew}).`,
          errorCode: 'CIV_NOT_ENOUGH_VILLAGERS',
          errorParams: { requiredCrew: EXPAND_JOB_SPEC.crew, totalVillagers: totalCrew },
        };
      }

      const expCheck = mockGridMap.canExpandChunk(payload.origin);
      if (!expCheck.canExpand) {
        return {
          success: false,
          error: `Land expansion failed: ${expCheck.reason || 'cannot expand chunk'}`,
          errorCode: 'CIV_LAND_EXPANSION_FAILED',
          errorParams: { reason: expCheck.reason || 'cannot expand chunk' },
        };
      }

      mockState.economy.focusCoins -= evalResult.cost;

      const originCopy = { x: payload.origin.x, y: payload.origin.y };
      const expandDurationSeconds = applyDurationDiscount(
        EXPAND_JOB_SPEC.durationSeconds,
        expandEffectSummary.expandTimeReduction,
        MIN_CONSTRUCTION_DURATION_SECONDS
      );
      const rawJob: ConstructionJob = {
        id: `job_${now}_${Math.random().toString(36).slice(2, 8)}`,
        kind: 'expand',
        status: 'PENDING',
        origin: originCopy,
        purchaseIndex: evalResult.purchaseIndex,
        crewRequired: EXPAND_JOB_SPEC.crew,
        totalSeconds: expandDurationSeconds,
        remainingSeconds: expandDurationSeconds,
        paidCoins: evalResult.cost,
        createdAt: now,
      };
      const nextJobs = assignJobsFifo(
        [...existingJobs, rawJob],
        totalCrew,
        expandEffectSummary.maxActiveJobs
      ).jobs;
      const finalJob = nextJobs.find((j) => j.id === rawJob.id) ?? rawJob;

      mockCivilizationState = {
        ...mockCivilizationState,
        jobs: nextJobs,
        lastUpdated: now,
      };

      const resData: ExpandLandResponseData = {
        newChunk: originCopy,
        civilizationState: mockCivilizationState,
        economy: { ...mockState.economy },
        cost: evalResult.cost,
        job: finalJob,
      };

      return {
        success: true,
        data: resData as unknown as T,
      };
    }

    case 'CANCEL_CONSTRUCTION_JOB': {
      const payload = (message as { payload?: CancelConstructionJobPayload }).payload;
      if (
        !payload ||
        typeof payload !== 'object' ||
        typeof payload.jobId !== 'string' ||
        payload.jobId.trim().length === 0
      ) {
        return {
          success: false,
          error: 'CANCEL_CONSTRUCTION_JOB requires a valid jobId.',
          errorCode: 'CIV_INVALID_CANCEL_JOB_PAYLOAD',
        };
      }

      const existingJobs = mockCivilizationState.jobs ?? [];
      const targetJob = existingJobs.find((j) => j.id === payload.jobId);
      if (!targetJob) {
        return {
          success: false,
          error: `Construction job "${payload.jobId}" not found.`,
          errorCode: 'CIV_JOB_NOT_FOUND',
          errorParams: { jobId: payload.jobId },
        };
      }

      const jobsToCancel =
        targetJob.kind === 'upgrade' &&
        targetJob.buildingId &&
        typeof targetJob.targetLevel === 'number'
          ? existingJobs.filter(
              (j) =>
                j.kind === 'upgrade' &&
                j.buildingId === targetJob.buildingId &&
                typeof j.targetLevel === 'number' &&
                j.targetLevel >= targetJob.targetLevel!
            )
          : [targetJob];

      const cancelledSet = new Set(jobsToCancel.map((j) => j.id));
      let refundedCoins = 0;
      for (const j of jobsToCancel) {
        const rate = j.remainingSeconds === j.totalSeconds ? 1 : BUILDING_DEMOLISH_REFUND_RATE;
        refundedCoins += j.paidCoins * rate;
      }

      let nextBuildings = mockCivilizationState.buildings;
      if (targetJob.kind === 'place' && targetJob.buildingId) {
        const removalRes = mockGridMap.removeBuilding(targetJob.buildingId);
        if (!removalRes.success) {
          return {
            success: false,
            error: `Building removal failed: ${removalRes.reason || 'unknown'}`,
            errorCode: 'CIV_BUILDING_REMOVAL_FAILED',
            errorParams: { reason: removalRes.reason || 'unknown' },
          };
        }
        nextBuildings = mockCivilizationState.buildings.filter((b) => b.id !== targetJob.buildingId);
      }

      mockState.economy.focusCoins += refundedCoins;
      const remainingJobs = existingJobs.filter((j) => !cancelledSet.has(j.id));
      const totalCrew = getTotalVillagerCount(
        mockCivilizationState.villagers,
        mockCivilizationState.founderRole,
        mockCivilizationState.founderRetired
      );
      const nextJobs = assignJobsFifo(
        remainingJobs,
        totalCrew,
        getEffectiveMaxActiveJobs(nextBuildings, remainingJobs)
      ).jobs;

      mockCivilizationState = {
        ...mockCivilizationState,
        grid: mockGridMap.toSnapshot(),
        buildings: nextBuildings,
        jobs: nextJobs,
        lastUpdated: now,
      };

      const resData: CancelConstructionJobResponseData = {
        cancelledJobIds: Array.from(cancelledSet),
        refundedCoins,
        civilizationState: mockCivilizationState,
        economy: { ...mockState.economy },
      };

      return {
        success: true,
        data: resData as unknown as T,
      };
    }

    case 'RECRUIT_VILLAGER': {
      const payload = (message as { payload?: RecruitVillagerPayload }).payload;
      if (!payload || typeof payload !== 'object' || !isAnyVillagerRole(payload.role)) {
        return {
          success: false,
          error: 'RECRUIT_VILLAGER requires a valid villager role.',
          errorCode: 'CIV_INVALID_VILLAGER_ROLE',
          errorParams: {
            role: payload && typeof payload === 'object' ? String((payload as { role?: unknown }).role) : '',
          },
        };
      }

      const role = payload.role;
      const targetEra = getVillagerRoleEra(role);
      if (!targetEra) {
        return {
          success: false,
          error: 'RECRUIT_VILLAGER requires a valid villager role.',
          errorCode: 'CIV_INVALID_VILLAGER_ROLE',
          errorParams: { role },
        };
      }

      const currentVillagers = mockCivilizationState.villagers ?? [];
      const existingJobs = mockCivilizationState.jobs ?? [];
      const focusMinutesNow = getMockCompletedLifetimeFocusMinutes(now);
      const recruitEffectSummary = getCivilizationEffectSummary({
        ...mockCivilizationState,
        completedFocusMinutes: focusMinutesNow,
      });

      const normalizedHistory = normalizeRecruitedHistory(mockCivilizationState.recruitedHistory);
      const eraHistory: Record<string, number> = { ...normalizedHistory };
      for (const eraKey of CIVILIZATION_ERAS) {
        const eraCount = getVillagersForEra(currentVillagers, eraKey).length;
        if (eraCount > 0 || eraHistory[eraKey] !== undefined) {
          eraHistory[eraKey] = Math.max(eraHistory[eraKey] ?? 0, eraCount);
        }
      }

      const evalResult = evaluateVillagerRecruitmentForEra({
        role,
        currentEra: mockCivilizationState.era,
        buildings: mockCivilizationState.buildings,
        villagers: currentVillagers,
        jobs: existingJobs,
        founderRole: mockCivilizationState.founderRole,
        founderRetired: mockCivilizationState.founderRetired,
        playerCoins: mockState.economy.focusCoins,
        recruitDiscountRate: recruitEffectSummary.recruitCostDiscount,
        lifetimeRecruitedCount: eraHistory[targetEra] ?? 0,
      });

      if (!evalResult.canRecruit) {
        switch (evalResult.reason) {
          case 'CIV_VILLAGER_ERA_LOCKED':
            return {
              success: false,
              error: `Recruiting ${targetEra} villagers requires ${targetEra} (current: ${mockCivilizationState.era}).`,
              errorCode: 'CIV_VILLAGER_ERA_LOCKED',
              errorParams: {
                requiredEra: targetEra,
                targetEra,
                currentEra: mockCivilizationState.era,
              },
            };
          case 'CIV_NO_DWELLING_FOR_ERA':
            return {
              success: false,
              error: `You need a completed Dwelling upgraded for ${targetEra} to recruit villagers.`,
              errorCode: 'CIV_NO_DWELLING_FOR_ERA',
              errorParams: {
                era: targetEra,
                requiredEra: targetEra,
              },
            };
          case 'CIV_VILLAGER_CAPACITY_REACHED':
            return {
              success: false,
              error: `Dwelling capacity reached (${evalResult.currentCount}/${evalResult.capacity}). Upgrade your Dwelling to house more villagers.`,
              errorCode: 'CIV_VILLAGER_CAPACITY_REACHED',
              errorParams: {
                era: targetEra,
                currentCount: evalResult.currentCount,
                capacity: evalResult.capacity,
              },
            };
          case 'CIV_VILLAGER_ROLE_CAP_REACHED':
            return {
              success: false,
              error: `Role limit reached for ${role} (${evalResult.roleCount}/${evalResult.roleCap ?? 4}).`,
              errorCode: 'CIV_VILLAGER_ROLE_CAP_REACHED',
              errorParams: {
                role,
                era: targetEra,
                count: evalResult.roleCount,
                cap: evalResult.roleCap ?? 4,
              },
            };
          case 'CIV_VILLAGER_INSUFFICIENT_COINS':
            return {
              success: false,
              error: `Insufficient coins: recruiting a villager costs ${evalResult.cost} Coins (current balance: ${mockState.economy.focusCoins}).`,
              errorCode: 'CIV_VILLAGER_INSUFFICIENT_COINS',
              errorParams: {
                cost: evalResult.cost,
                balance: mockState.economy.focusCoins,
              },
            };
          default:
            return {
              success: false,
              error: 'RECRUIT_VILLAGER requires a valid villager role.',
              errorCode: 'CIV_INVALID_VILLAGER_ROLE',
            };
        }
      }

      const villager: Villager = {
        id: `vil_${now}_${Math.random().toString(36).slice(2, 8)}`,
        era: targetEra,
        role,
        recruitedAt: now,
        recruitedAtFocusMinutes: focusMinutesNow,
        graceStartedAtFocusMinutes: null,
        retiresAtFocusMinutes: null,
      };

      mockState.economy.focusCoins -= evalResult.cost;
      const nextVillagers = applyVillagerRecruitment(currentVillagers, villager);
      const nextTotalCrew = getTotalVillagerCount(
        nextVillagers,
        mockCivilizationState.founderRole,
        mockCivilizationState.founderRetired
      );
      const nextJobs = assignJobsFifo(
        existingJobs,
        nextTotalCrew,
        recruitEffectSummary.maxActiveJobs
      ).jobs;
      mockCivilizationState = {
        ...mockCivilizationState,
        villagers: nextVillagers,
        recruitedHistory: {
          ...eraHistory,
          [targetEra]: (eraHistory[targetEra] ?? 0) + 1,
        },
        jobs: nextJobs,
        lastUpdated: now,
      };

      let everCompletedCohort = false;
      if (targetEra === 'STONE_AGE') {
        const stoneRoleCounts = getVillagerRoleCounts(
          nextVillagers,
          mockCivilizationState.founderRole,
          mockCivilizationState.founderRetired,
          focusMinutesNow,
          mockCivilizationState.founderLifecycle
        );
        everCompletedCohort =
          stoneRoleCounts.elder >= 1 &&
          stoneRoleCounts.crafter >= 1 &&
          stoneRoleCounts.woodworker >= 1;
      }
      syncMockAwards(now, {
        villagersRecruitedDelta: 1,
        ...(everCompletedCohort ? { everCompletedCohort: true } : {}),
      });

      const resData: RecruitVillagerResponseData = {
        villager,
        civilizationState: mockCivilizationState,
        economy: { ...mockState.economy },
        cost: evalResult.cost,
      };

      return {
        success: true,
        data: resData as unknown as T,
      };
    }

    case 'SELECT_FOUNDER': {
      const payload = (message as { payload?: SelectFounderPayload }).payload;
      if (!payload || typeof payload !== 'object' || !isVillagerRole(payload.role)) {
        return {
          success: false,
          error: 'SELECT_FOUNDER requires a valid villager role (elder | crafter | woodworker).',
          errorCode: 'CIV_INVALID_FOUNDER_PAYLOAD',
          errorParams: {
            role:
              payload && typeof payload === 'object'
                ? String((payload as { role?: unknown }).role)
                : '',
          },
        };
      }

      if (
        mockCivilizationState.founderRole &&
        isVillagerRole(mockCivilizationState.founderRole)
      ) {
        return {
          success: false,
          error: 'Founder villager has already been selected.',
          errorCode: 'CIV_FOUNDER_ALREADY_SELECTED',
        };
      }

      const role = payload.role;
      const focusMinutesNow = getMockCompletedLifetimeFocusMinutes(now);
      const existingJobs = mockCivilizationState.jobs ?? [];
      const nextTotalCrew = getTotalVillagerCount(
        mockCivilizationState.villagers,
        role,
        false
      );
      const nextJobs = assignJobsFifo(
        existingJobs,
        nextTotalCrew,
        getEffectiveMaxActiveJobs(mockCivilizationState.buildings, existingJobs)
      ).jobs;
      mockCivilizationState = {
        ...mockCivilizationState,
        founderRole: role,
        founderRetired: false,
        founderLifecycle: {
          recruitedAtFocusMinutes: focusMinutesNow,
          graceStartedAtFocusMinutes: null,
          retiresAtFocusMinutes: null,
        },
        jobs: nextJobs,
        lastUpdated: now,
      };
      const founderRoleCounts = getVillagerRoleCounts(
        mockCivilizationState.villagers,
        role,
        false,
        focusMinutesNow,
        mockCivilizationState.founderLifecycle
      );
      const founderCompletedCohort =
        founderRoleCounts.elder >= 1 &&
        founderRoleCounts.crafter >= 1 &&
        founderRoleCounts.woodworker >= 1;
      syncMockAwards(now, {
        villagersRecruitedDelta: 1,
        everCompletedCohort: founderCompletedCohort,
      });

      const resData: SelectFounderResponseData = {
        founderRole: role,
        civilizationState: mockCivilizationState,
      };

      return {
        success: true,
        data: resData as unknown as T,
      };
    }

    case 'GET_ERA_ADVANCE_STATUS': {
      const evaluation = getMockEraAdvanceEvaluation(now);
      const inventoryRefundCoins = calculateInventoryRefundCoins(mockCivilizationState.inventory);
      const refundedItemCount = countInventoryUnitsTotal(mockCivilizationState.inventory);
      const cappedByRelease =
        !isMockEraAdvanceUncapped() && isEraBeyondReleaseCapLocal(evaluation.nextEra);
      const data: EraAdvanceStatusResponseData = {
        enabled: isMockEraAdvanceEnabled(),
        currentEra: mockCivilizationState.era,
        nextEra: evaluation.nextEra,
        eligible: cappedByRelease ? false : evaluation.eligible,
        feeCoins: cappedByRelease ? 0 : evaluation.feeCoins,
        checks: cappedByRelease
          ? evaluation.checks.filter((check) => check.id !== 'fee_coins')
          : evaluation.checks,
        inventoryRefundCoins,
        refundedItemCount,
        cappedByRelease,
        releaseMaxEra: RELEASE_MAX_ERA,
      };
      return {
        success: true,
        data: data as unknown as T,
      };
    }

    case 'ADVANCE_ERA': {
      if (!isMockEraAdvanceEnabled()) {
        return {
          success: false,
          error: 'Advancing to the next Era is not yet enabled in this version.',
          errorCode: 'ERA_ADVANCE_DISABLED',
        };
      }

      const payload = (message as { payload?: AdvanceEraPayload }).payload;
      if (!payload || typeof payload !== 'object') {
        return {
          success: false,
          error: 'Invalid target Era.',
          errorCode: 'ERA_TARGET_INVALID',
        };
      }

      if (typeof payload.fromEra !== 'string' || !isValidEra(payload.fromEra)) {
        return {
          success: false,
          error: `Source Era mismatch (expected ${String(payload.fromEra)}, current: ${mockCivilizationState.era}).`,
          errorCode: 'ERA_FROM_MISMATCH',
          errorParams: { fromEra: String(payload.fromEra), currentEra: mockCivilizationState.era },
        };
      }

      const expectedNext = getNextEra(payload.fromEra);
      if (
        typeof payload.targetEra !== 'string' ||
        !isValidEra(payload.targetEra) ||
        !expectedNext ||
        payload.targetEra !== expectedNext
      ) {
        return {
          success: false,
          error: `Invalid target Era ("${String(payload.targetEra)}").`,
          errorCode: 'ERA_TARGET_INVALID',
          errorParams: { targetEra: String(payload.targetEra) },
        };
      }

      if (!isMockEraAdvanceUncapped() && isEraBeyondReleaseCapLocal(payload.targetEra)) {
        return {
          success: false,
          error: `${payload.targetEra} is not available in this beta release yet.`,
          errorCode: 'ERA_NOT_AVAILABLE_YET',
          errorParams: { targetEra: payload.targetEra, maxEra: RELEASE_MAX_ERA },
        };
      }

      if (
        mockCivilizationState.era === payload.targetEra ||
        CIVILIZATION_ERAS.indexOf(mockCivilizationState.era) >=
          CIVILIZATION_ERAS.indexOf(payload.targetEra)
      ) {
        return {
          success: false,
          error: `Settlement has already advanced to ${mockCivilizationState.era}.`,
          errorCode: 'ERA_ALREADY_ADVANCED',
          errorParams: { currentEra: mockCivilizationState.era },
        };
      }

      if (mockCivilizationState.era !== payload.fromEra) {
        return {
          success: false,
          error: `Source Era mismatch (expected ${payload.fromEra}, current: ${mockCivilizationState.era}).`,
          errorCode: 'ERA_FROM_MISMATCH',
          errorParams: { fromEra: payload.fromEra, currentEra: mockCivilizationState.era },
        };
      }

      const inventoryRefundCoins = calculateInventoryRefundCoins(mockCivilizationState.inventory);
      const refundedItemCount = countInventoryUnitsTotal(mockCivilizationState.inventory);
      const evaluation = getMockEraAdvanceEvaluation(now);
      if (!evaluation.nextEra || evaluation.nextEra !== payload.targetEra) {
        return {
          success: false,
          error: `Invalid target Era ("${payload.targetEra}").`,
          errorCode: 'ERA_TARGET_INVALID',
          errorParams: { targetEra: payload.targetEra },
        };
      }

      if (!evaluation.eligible) {
        const unmet = evaluation.checks.filter((c) => !c.met);
        const unmetIds = unmet.map((c) => c.id);
        if (unmetIds.length === 1 && unmetIds[0] === 'fee_coins') {
          return {
            success: false,
            error: `Insufficient coins: advancing to ${evaluation.nextEra} costs ${evaluation.feeCoins} Coins (current balance: ${mockState.economy.focusCoins + inventoryRefundCoins}).`,
            errorCode: 'CIV_INSUFFICIENT_BUILDING_COINS',
            errorParams: {
              eraName: evaluation.nextEra,
              buildingName: evaluation.nextEra,
              cost: evaluation.feeCoins,
              balance: mockState.economy.focusCoins + inventoryRefundCoins,
            },
          };
        }
        return {
          success: false,
          error: `Era advance requirements are not met yet (${unmetIds.length} remaining).`,
          errorCode: 'ERA_REQUIREMENTS_NOT_MET',
          errorParams: {
            unmetCheckIds: unmetIds.join(','),
            missingCount: unmetIds.length,
          },
        };
      }

      const previousEra = mockCivilizationState.era;
      const totalFocusMinutes = getMockCompletedLifetimeFocusMinutes(now);
      const advancedCiv = applyEraAdvance(
        mockCivilizationState,
        payload.fromEra,
        payload.targetEra,
        totalFocusMinutes
      );
      const nextCivilization: CivilizationState = {
        ...advancedCiv,
        schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
        inventory: [],
      };
      mockState.economy = {
        ...mockState.economy,
        focusCoins: mockState.economy.focusCoins + inventoryRefundCoins - evaluation.feeCoins,
      };
      mockCivilizationState = nextCivilization;
      void clearBuildDraft();

      const resData: AdvanceEraResponseData = {
        previousEra,
        newEra: nextCivilization.era,
        civilizationState: mockCivilizationState,
        economy: { ...mockState.economy },
        cost: evaluation.feeCoins,
        inventoryRefundCoins,
        refundedItemCount,
      };

      return {
        success: true,
        data: resData as unknown as T,
      };
    }

    case 'SET_LANGUAGE': {
      const payload = (message as { payload?: { language?: unknown } }).payload;
      if (!payload || !isSupportedLocale(payload.language)) {
        return {
          success: false,
          error: "SET_LANGUAGE requires valid language ('en' | 'vi').",
          errorCode: 'INVALID_LANGUAGE',
        };
      }
      const nextSettings: UserSettings = {
        soundEnabled: false,
        notificationsEnabled: true,
        ...(mockState.settings ?? {}),
        language: payload.language,
      };
      mockState.settings = nextSettings;
      return { success: true, data: { ...nextSettings } as unknown as T };
    }

    case 'SET_CHIME_ENABLED': {
      const payload = (message as { payload?: { enabled?: unknown } }).payload;
      if (!payload || typeof payload.enabled !== 'boolean') {
        return {
          success: false,
          error: 'SET_CHIME_ENABLED requires boolean enabled flag.',
          errorCode: 'INVALID_CHIME_FLAG',
        };
      }
      const nextSettings: UserSettings = {
        soundEnabled: false,
        notificationsEnabled: true,
        ...(mockState.settings ?? {}),
        chimeEnabled: payload.enabled,
      };
      mockState.settings = nextSettings;
      return { success: true, data: { ...nextSettings } as unknown as T };
    }

    case 'SET_THEME_MODE': {
      const payload = (message as { payload?: { themeMode?: unknown } }).payload;
      if (!payload || !isValidThemeMode(payload.themeMode)) {
        return {
          success: false,
          error: "SET_THEME_MODE requires valid themeMode ('system' | 'light' | 'dark').",
          errorCode: 'INVALID_THEME_MODE',
        };
      }
      const nextSettings: UserSettings = {
        soundEnabled: false,
        notificationsEnabled: true,
        ...(mockState.settings ?? {}),
        themeMode: payload.themeMode,
      };
      mockState.settings = nextSettings;
      writeCachedThemeMode(payload.themeMode);
      return { success: true, data: { ...nextSettings } as unknown as T };
    }

    case 'SET_GRAPHICS_SETTINGS': {
      const payload = (message as { payload?: { graphics?: unknown } }).payload;
      if (!payload || !isValidGraphicsSettings(payload.graphics)) {
        return {
          success: false,
          error: 'SET_GRAPHICS_SETTINGS requires valid graphics settings payload.',
          errorCode: 'INVALID_GRAPHICS_SETTINGS',
        };
      }
      const nextSettings: UserSettings = {
        soundEnabled: false,
        notificationsEnabled: true,
        ...(mockState.settings ?? {}),
        graphics: sanitizeGraphicsSettings(payload.graphics),
      };
      mockState.settings = nextSettings;
      return { success: true, data: { ...nextSettings } as unknown as T };
    }

    case 'MUSIC_GET_STATE': {
      syncSimulatedMusicWithSession();
      return makeMusicResponse<T>();
    }

    case 'MUSIC_REFRESH_CATALOG': {
      return makeMusicResponse<T>();
    }

    case 'MUSIC_PLAY': {
      if (mockMusicCatalog.length === 0) {
        mockMusicState = {
          ...mockMusicState,
          status: 'ERROR',
          currentTrackId: null,
          positionSec: 0,
          durationSec: null,
          musicEnabled: false,
          lastUpdatedAt: now,
          lastError: 'Unable to load online Lofi catalog. Check your internet connection and retry.',
          lastErrorCode: 'network',
        };
        return makeMusicResponse<T>();
      }
      const payload = (message as { payload?: MusicPlayPayload }).payload;
      const targetTrack = payload?.trackId
        ? getTrackById(payload.trackId, mockMusicCatalog)
        : getTrackById(mockMusicState.currentTrackId, mockMusicCatalog) ?? mockMusicCatalog[0];
      if (!targetTrack) {
        return {
          success: false,
          error: `Track '${payload?.trackId}' was not found in the Lofi music catalog.`,
          errorCode: 'MUSIC_TRACK_NOT_FOUND',
          errorParams: payload?.trackId ? { trackId: payload.trackId } : undefined,
        };
      }
      const resumePos =
        (!payload?.trackId || payload.trackId === mockMusicState.currentTrackId) &&
        mockMusicState.status === 'PAUSED'
          ? mockMusicState.positionSec
          : 0;
      startPreviewAudioTrack(targetTrack, resumePos);
      return makeMusicResponse<T>();
    }

    case 'MUSIC_PAUSE': {
      if (mockMusicState.status === 'PLAYING' || mockMusicState.musicEnabled) {
        pausePreviewAudio();
      }
      return makeMusicResponse<T>();
    }

    case 'MUSIC_RESUME': {
      const targetTrack =
        getTrackById(mockMusicState.currentTrackId, mockMusicCatalog) ?? mockMusicCatalog[0] ?? null;
      if (targetTrack) {
        startPreviewAudioTrack(targetTrack, mockMusicState.positionSec);
      }
      return makeMusicResponse<T>();
    }

    case 'MUSIC_STOP': {
      stopPreviewAudioAndState();
      return makeMusicResponse<T>();
    }

    case 'MUSIC_NEXT': {
      const queue = getPreviewQueueIds();
      if (queue.length > 0) {
        const idx = mockMusicState.currentTrackId
          ? queue.indexOf(mockMusicState.currentTrackId)
          : -1;
        const nextTrack = getTrackById(queue[(idx + 1) % queue.length], mockMusicCatalog);
        if (nextTrack) startPreviewAudioTrack(nextTrack, 0);
      }
      return makeMusicResponse<T>();
    }

    case 'MUSIC_PREVIOUS': {
      const queue = getPreviewQueueIds();
      if (queue.length > 0) {
        const idx = mockMusicState.currentTrackId
          ? queue.indexOf(mockMusicState.currentTrackId)
          : 0;
        const prevIdx = idx > 0 ? idx - 1 : queue.length - 1;
        const prevTrack = getTrackById(queue[prevIdx], mockMusicCatalog);
        if (prevTrack) startPreviewAudioTrack(prevTrack, 0);
      }
      return makeMusicResponse<T>();
    }

    case 'MUSIC_SEEK': {
      const { positionSec } = (message as { payload: MusicSeekPayload }).payload;
      const dur = mockMusicState.durationSec;
      const clamped =
        dur !== null && dur > 0
          ? Math.max(0, Math.min(dur, positionSec))
          : Math.max(0, positionSec);
      if (previewAudio) {
        try {
          previewAudio.currentTime = clamped;
        } catch {
          // ignore
        }
      }
      mockMusicState = {
        ...mockMusicState,
        positionSec: clamped,
        lastUpdatedAt: now,
      };
      return makeMusicResponse<T>();
    }

    case 'MUSIC_SET_VOLUME': {
      const { volume, muted } = (message as { payload: MusicSetVolumePayload }).payload;
      const clampedVol = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0.7;
      const nextMuted = typeof muted === 'boolean' ? muted : mockMusicState.muted;
      if (previewAudio) {
        previewAudio.volume = clampedVol;
        previewAudio.muted = nextMuted;
      }
      mockMusicState = {
        ...mockMusicState,
        volume: clampedVol,
        muted: nextMuted,
        lastUpdatedAt: now,
      };
      return makeMusicResponse<T>();
    }

    case 'MUSIC_SET_SHUFFLE': {
      const { enabled } = (message as { payload: MusicSetShufflePayload }).payload;
      mockMusicState = {
        ...mockMusicState,
        shuffle: Boolean(enabled),
        shuffledOrder: enabled
          ? buildPreviewShuffledOrder(mockMusicState.currentTrackId, now)
          : mockMusicCatalog.map((t) => t.id),
        lastUpdatedAt: now,
      };
      return makeMusicResponse<T>();
    }

    case 'MUSIC_SET_REPEAT': {
      const { mode } = (message as { payload: MusicSetRepeatPayload }).payload;
      const validMode: RepeatMode =
        mode === 'all' || mode === 'one' || mode === 'off' ? mode : 'off';
      mockMusicState = {
        ...mockMusicState,
        repeatMode: validMode,
        lastUpdatedAt: now,
      };
      return makeMusicResponse<T>();
    }

    case 'GET_BLOCKING_DIAGNOSTICS': {
      return {
        success: true,
        data: {
          redirectMode: 'none',
          lastRestore: { restored: 0, skipped: 0, failed: 0 },
          lastRestoreAt: null,
        } as unknown as T,
      };
    }

    case 'AMBIENCE_GET_STATE': {
      const intent = deriveAmbienceIntent(mockState.currentSession, mockAmbienceState.onlyWhileFocus);
      const muted = intent === 'mute_pause';
      if (intent === 'stop' && mockAmbienceState.enabled) {
        mockAmbienceState = { ...mockAmbienceState, enabled: false, lastUpdatedAt: now };
        mockAmbienceStatus = {
          ...mockAmbienceStatus,
          enabled: false,
          activeKinds: [],
          mutedForSession: false,
          masterVolume: Math.round(mockAmbienceState.masterVolume * 100) / 100,
        };
        void applyPreviewAmbience(mockAmbienceState, false);
      } else if (muted && !mockAmbienceStatus.mutedForSession && mockAmbienceState.enabled) {
        mockAmbienceStatus = {
          ...mockAmbienceStatus,
          activeKinds: [],
          mutedForSession: true,
        };
        void applyPreviewAmbience(mockAmbienceState, true);
      }
      return {
        success: true,
        data: {
          state: { ...mockAmbienceState },
          status: { ...mockAmbienceStatus },
        } as unknown as T,
      };
    }

    case 'AMBIENCE_SET_STATE': {
      const payload = (message as { payload?: { state?: unknown } }).payload;
      const validation = validateAmbienceStatePayload(payload?.state);
      if (!validation.valid) {
        return {
          success: false,
          error: validation.error,
          errorCode: 'AMBIENCE_INVALID_STATE',
        };
      }
      mockAmbienceState = sanitizeAmbienceState(validation.state, now);
      const intent = deriveAmbienceIntent(mockState.currentSession, mockAmbienceState.onlyWhileFocus);
      const mutedForSession = mockAmbienceState.enabled && intent === 'mute_pause';
      const activeKinds =
        !mockAmbienceState.enabled || mutedForSession
          ? []
          : (Object.keys(mockAmbienceState.channels) as Array<keyof AmbienceState['channels']>).filter(
              (k) => mockAmbienceState.channels[k].on && mockAmbienceState.channels[k].volume > 0
            );
      mockAmbienceStatus = {
        ...mockAmbienceStatus,
        enabled: mockAmbienceState.enabled,
        activeKinds,
        mutedForSession,
        masterVolume: Math.round(mockAmbienceState.masterVolume * 100) / 100,
        lastErrorCode: null,
      };
      void applyPreviewAmbience(mockAmbienceState, mutedForSession);
      return {
        success: true,
        data: {
          state: { ...mockAmbienceState },
          status: { ...mockAmbienceStatus },
        } as unknown as T,
      };
    }

    case 'AMBIENCE_STOP': {
      mockAmbienceState = {
        ...mockAmbienceState,
        enabled: false,
        lastUpdatedAt: now,
        lastError: null,
        lastErrorCode: null,
      };
      mockAmbienceStatus = {
        ...mockAmbienceStatus,
        enabled: false,
        activeKinds: [],
        mutedForSession: false,
        bufferMemoryKB: 0,
        lastErrorCode: null,
      };
      void applyPreviewAmbience(mockAmbienceState, false);
      return {
        success: true,
        data: {
          state: { ...mockAmbienceState },
          status: { ...mockAmbienceStatus },
        } as unknown as T,
      };
    }

    case 'SET_MUSIC_PLAYER_EXPANDED': {
      const payload = (message as { payload?: { expanded?: unknown } }).payload;
      if (!payload || typeof payload.expanded !== 'boolean') {
        return {
          success: false,
          error: 'SET_MUSIC_PLAYER_EXPANDED requires boolean expanded flag.',
          errorCode: 'INVALID_MUSIC_PLAYER_EXPANDED_FLAG',
        };
      }
      const prevSettings: UserSettings = mockState.settings ?? {
        soundEnabled: false,
        notificationsEnabled: true,
      };
      const updatedSettings: UserSettings = {
        ...prevSettings,
        musicPlayerExpanded: payload.expanded,
      };
      mockState.settings = updatedSettings;
      return { success: true, data: { ...updatedSettings } as unknown as T };
    }

    case 'GET_DAILY_STATS': {
      const todayKey =
        mockState.todayStats?.date && isValidDateKey(mockState.todayStats.date)
          ? mockState.todayStats.date
          : getLocalDateKey();
      const stats = mockCustomDailyStats
        ? {
            ...mockCustomDailyStats,
            ...(mockState.todayStats?.date === todayKey
              ? { [todayKey]: { ...mockState.todayStats } }
              : {}),
          }
        : buildSimulatedDailyStats(todayKey, mockState.todayStats);
      return { success: true, data: stats as unknown as T };
    }

    case 'GET_QUEST_STATE': {
      mockQuestState = rolloverQuestState(mockQuestState, now);
      const data: GetQuestStateResponseData = {
        questState: mockQuestState,
        resetCountdown: getResetCountdown(now, mockQuestState),
        unclaimedCount: countUnclaimed(mockQuestState, now),
      };
      return { success: true, data: data as unknown as T };
    }

    case 'CLAIM_QUEST_REWARD': {
      const rawPayload = (message as { payload?: unknown }).payload;
      if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
        return {
          success: false,
          error: 'CLAIM_QUEST_REWARD requires payload with period and questId.',
          errorCode: 'INVALID_QUEST_PAYLOAD' satisfies QuestErrorCode,
        };
      }
      const raw = rawPayload as Record<string, unknown>;
      if (raw.period !== 'DAILY' && raw.period !== 'WEEKLY') {
        return {
          success: false,
          error: "CLAIM_QUEST_REWARD requires valid period ('DAILY' | 'WEEKLY').",
          errorCode: 'INVALID_QUEST_PAYLOAD' satisfies QuestErrorCode,
        };
      }
      if (
        typeof raw.questId !== 'string' ||
        !raw.questId.trim() ||
        raw.questId.length > 64 ||
        /[\r\n\t<>"]/.test(raw.questId)
      ) {
        return {
          success: false,
          error: 'CLAIM_QUEST_REWARD requires valid questId.',
          errorCode: 'INVALID_QUEST_PAYLOAD' satisfies QuestErrorCode,
        };
      }
      const period: QuestPeriod = raw.period;
      const questId = raw.questId.trim();
      if (!ALL_QUEST_DEFINITIONS.some((def) => def.id === questId)) {
        return {
          success: false,
          error: `Unknown quest "${questId}".`,
          errorCode: 'UNKNOWN_QUEST' satisfies QuestErrorCode,
          errorParams: { questId },
        };
      }
      const def = getQuestDefinition(period, questId);
      if (!def) {
        return {
          success: false,
          error: `Quest "${questId}" does not belong to period ${period}.`,
          errorCode: 'QUEST_PERIOD_MISMATCH' satisfies QuestErrorCode,
          errorParams: { questId, period },
        };
      }

      const preRolloverState = mockQuestState;
      const rolled = rolloverQuestState(preRolloverState, now);
      mockQuestState = rolled;

      const didRoll =
        (period === 'DAILY' && rolled.dailyDateKey !== preRolloverState.dailyDateKey) ||
        (period === 'WEEKLY' && rolled.weeklyStartKey !== preRolloverState.weeklyStartKey);
      const priorEntry =
        period === 'DAILY'
          ? preRolloverState.daily[questId]
          : preRolloverState.weekly[questId];

      const claimRes = claimQuest(rolled, period, questId, now);
      if (!claimRes.claimed) {
        const entry = period === 'DAILY' ? rolled.daily[questId] : rolled.weekly[questId];
        const periodDateKey = period === 'DAILY' ? rolled.dailyDateKey : rolled.weeklyStartKey;
        const ledgerKey = makeClaimLedgerKey(period, periodDateKey, questId);

        if (entry?.claimed || rolled.recentClaimedKeys.includes(ledgerKey)) {
          return {
            success: false,
            error: `Quest "${questId}" reward has already been claimed.`,
            errorCode: 'QUEST_ALREADY_CLAIMED' satisfies QuestErrorCode,
            errorParams: { questId },
          };
        }

        if (didRoll && priorEntry && priorEntry.progress >= priorEntry.target && !priorEntry.claimed) {
          return {
            success: false,
            error: `Quest "${questId}" reward expired after period reset.`,
            errorCode: 'QUEST_EXPIRED' satisfies QuestErrorCode,
            errorParams: { questId },
          };
        }

        const progress = entry?.progress ?? 0;
        const target = entry?.target ?? def.target;
        return {
          success: false,
          error: `Quest "${questId}" is not completed yet (${progress}/${target}).`,
          errorCode: 'QUEST_NOT_COMPLETED' satisfies QuestErrorCode,
          errorParams: { questId, progress, target },
        };
      }

      mockQuestState = claimRes.state;
      const newTotalXP = Math.max(0, mockState.economy.totalXP + claimRes.xp);
      mockState.economy = {
        ...mockState.economy,
        focusCoins: mockState.economy.focusCoins + claimRes.coins,
        totalXP: newTotalXP,
        level: calculatePlayerLevel(newTotalXP),
      };
      syncMockAwards(now, {
        questsClaimedDelta: 1,
        checkPerfectDay: period === 'DAILY',
      });

      const data: ClaimQuestRewardResponseData = {
        questState: mockQuestState,
        economy: { ...mockState.economy },
        claimedCoins: claimRes.coins,
        claimedXp: claimRes.xp,
      };
      return { success: true, data: data as unknown as T };
    }

    case 'GET_AWARDS_STATE': {
      const evalRes = syncMockAwards(now);
      const data: GetAwardsStateResponseData = {
        awardState: evalRes.nextState,
        awards: evalRes.viewModels,
        unseenCount: evalRes.unseenCount,
        era: mockCivilizationState.era,
      };
      return { success: true, data: data as unknown as T };
    }

    case 'MARK_AWARDS_SEEN': {
      const payload = (message as { payload?: MarkAwardsSeenPayload }).payload;
      if (payload !== undefined) {
        if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
          return {
            success: false,
            error: 'MARK_AWARDS_SEEN payload must be an object.',
            errorCode: 'INVALID_AWARDS_PAYLOAD',
          };
        }
        if (
          payload.awardIds !== undefined &&
          (!Array.isArray(payload.awardIds) ||
            payload.awardIds.some((id) => typeof id !== 'string' || id.trim().length === 0))
        ) {
          return {
            success: false,
            error: 'MARK_AWARDS_SEEN awardIds must be an array of non-empty strings.',
            errorCode: 'INVALID_AWARDS_PAYLOAD',
          };
        }
      }

      const context = buildMockAwardContext(now);
      const evalRes = evaluateAwards(sanitizeAwardState(mockAwardState), context);
      const seenRes = markAwardsAsSeen(evalRes.nextState, payload?.awardIds);
      mockAwardState = seenRes.nextState;
      const awards = buildAwardViewModels(seenRes.nextState, context);
      const data: MarkAwardsSeenResponseData = {
        awardState: seenRes.nextState,
        awards,
        unseenCount: countUnseenAwards(seenRes.nextState),
      };
      return { success: true, data: data as unknown as T };
    }

    default:
      return { success: true, data: undefined as unknown as T };
  }
}

/**
 * Register a listener for storage changes when in Chrome extension context.
 */
export function onStorageChange(callback: (changedKeys: readonly string[]) => void): () => void {
  if (
    typeof chrome !== 'undefined' &&
    typeof chrome.storage !== 'undefined' &&
    chrome.storage.onChanged
  ) {
    const listener = (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => {
      if (areaName === 'local') {
        callback(Object.keys(changes));
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }
  return () => {};
}

/**
 * Typed client helper: fetch authoritative CivilizationState.
 */
export async function getCivilizationStateClient(): Promise<MessageResponse<CivilizationState>> {
  return sendExtensionMessage<CivilizationState>({
    action: 'GET_CIVILIZATION_STATE',
  });
}

/**
 * Typed client helper: place a building on the civilization grid.
 */
export async function placeBuildingClient(
  payload: PlaceBuildingPayload
): Promise<MessageResponse<PlaceBuildingResponseData>> {
  return sendExtensionMessage<PlaceBuildingResponseData>({
    action: 'PLACE_BUILDING',
    payload,
  });
}

/**
 * Typed client helper: purchase 1..20 copies of a building into Inventory (P7.8a).
 */
export async function purchaseBuildingsClient(
  payload: PurchaseBuildingsPayload
): Promise<MessageResponse<PurchaseBuildingsResponseData>> {
  return sendExtensionMessage<PurchaseBuildingsResponseData>({
    action: 'PURCHASE_BUILDINGS',
    payload,
  });
}

/**
 * Typed client helper: atomically place queued Inventory buildings & paths onto the grid (P7.8a / P7.9).
 */
export async function confirmPlacementsClient(
  payload: ConfirmPlacementsPayload
): Promise<MessageResponse<ConfirmPlacementsResponseData>> {
  return sendExtensionMessage<ConfirmPlacementsResponseData>({
    action: 'CONFIRM_PLACEMENTS',
    payload,
  });
}

/**
 * Typed client helper: atomically erase placed Path tiles and return them to Inventory (P7.9).
 */
export async function removePathsClient(
  payload: RemovePathsPayload
): Promise<MessageResponse<RemovePathsResponseData>> {
  return sendExtensionMessage<RemovePathsResponseData>({
    action: 'REMOVE_PATHS',
    payload,
  });
}

/**
 * Typed client helper: atomically toggle/cut/link rail connections on placed Path tiles (P7.9d).
 */
export async function updatePathConnectionsClient(
  payload: UpdatePathConnectionsPayload
): Promise<MessageResponse<UpdatePathConnectionsResponseData>> {
  return sendExtensionMessage<UpdatePathConnectionsResponseData>({
    action: 'UPDATE_PATH_CONNECTIONS',
    payload,
  });
}

/**
 * Typed client helper: remove a building from the civilization grid.
 */
export async function removeBuildingClient(
  payload: RemoveBuildingPayload
): Promise<MessageResponse<RemoveBuildingResponseData>> {
  return sendExtensionMessage<RemoveBuildingResponseData>({
    action: 'REMOVE_BUILDING',
    payload,
  });
}

/**
 * Typed client helper: upgrade an existing building on the civilization grid.
 */
export async function upgradeBuildingClient(
  payload: UpgradeBuildingPayload
): Promise<MessageResponse<UpgradeBuildingResponseData>> {
  return sendExtensionMessage<UpgradeBuildingResponseData>({
    action: 'UPGRADE_BUILDING',
    payload,
  });
}

/**
 * Typed client helper: upgrade an existing building through multiple levels (+N) atomically.
 */
export async function upgradeBuildingToLevelClient(
  payload: UpgradeBuildingToLevelPayload
): Promise<MessageResponse<UpgradeBuildingToLevelResponseData>> {
  return sendExtensionMessage<UpgradeBuildingToLevelResponseData>({
    action: 'UPGRADE_BUILDING_TO_LEVEL',
    payload,
  });
}

/**
 * Typed client helper: expand civilization land territory.
 */
export async function expandLandClient(
  payload: ExpandLandPayload
): Promise<MessageResponse<ExpandLandResponseData>> {
  return sendExtensionMessage<ExpandLandResponseData>({
    action: 'EXPAND_LAND',
    payload,
  });
}

/**
 * Typed client helper: recruit 1 villager into the Rock Shelter.
 */
export async function recruitVillagerClient(
  payload: RecruitVillagerPayload
): Promise<MessageResponse<RecruitVillagerResponseData>> {
  return sendExtensionMessage<RecruitVillagerResponseData>({
    action: 'RECRUIT_VILLAGER',
    payload,
  });
}

/**
 * Typed client helper: select the permanent free Founder Villager once.
 */
export async function selectFounderClient(
  payload: SelectFounderPayload
): Promise<MessageResponse<SelectFounderResponseData>> {
  return sendExtensionMessage<SelectFounderResponseData>({
    action: 'SELECT_FOUNDER',
    payload,
  });
}

/**
 * Typed client helper: cancel a queued/active construction job and refund coins.
 */
export async function cancelConstructionJobClient(
  payload: CancelConstructionJobPayload
): Promise<MessageResponse<CancelConstructionJobResponseData>> {
  return sendExtensionMessage<CancelConstructionJobResponseData>({
    action: 'CANCEL_CONSTRUCTION_JOB',
    payload,
  });
}

/**
 * Typed client helper: query Era Advance status & requirements checklist.
 */
export async function getEraAdvanceStatusClient(): Promise<
  MessageResponse<EraAdvanceStatusResponseData>
> {
  return sendExtensionMessage<EraAdvanceStatusResponseData>({
    action: 'GET_ERA_ADVANCE_STATUS',
  });
}

/**
 * Typed client helper: advance CivilizationEra atomically.
 */
export async function advanceEraClient(
  payload: AdvanceEraPayload
): Promise<MessageResponse<AdvanceEraResponseData>> {
  return sendExtensionMessage<AdvanceEraResponseData>({
    action: 'ADVANCE_ERA',
    payload,
  });
}

/**
 * Typed client helpers for Focus Music Player.
 */
export async function getMusicStateClient(): Promise<MessageResponse<MusicStateResponseData>> {
  return sendExtensionMessage<MusicStateResponseData>({
    action: 'MUSIC_GET_STATE',
  });
}

export async function getAmbienceStateClient(): Promise<MessageResponse<AmbienceStateResponseData>> {
  return sendExtensionMessage<AmbienceStateResponseData>({
    action: 'AMBIENCE_GET_STATE',
  });
}

export async function setAmbienceStateClient(
  state: AmbienceState
): Promise<MessageResponse<AmbienceStateResponseData>> {
  return sendExtensionMessage<AmbienceStateResponseData>({
    action: 'AMBIENCE_SET_STATE',
    payload: { state },
  });
}

export async function stopAmbienceClient(): Promise<MessageResponse<AmbienceStateResponseData>> {
  return sendExtensionMessage<AmbienceStateResponseData>({
    action: 'AMBIENCE_STOP',
  });
}

/**
 * Typed client helper: fetch all persisted DailyStatRecord entries keyed by 'YYYY-MM-DD'.
 */
export async function getDailyStatsClient(): Promise<
  MessageResponse<Record<string, DailyStatRecord>>
> {
  return sendExtensionMessage<Record<string, DailyStatRecord>>({
    action: 'GET_DAILY_STATS',
  });
}

/**
 * Typed client helper: fetch Quest progression, reset countdowns, and unclaimed count.
 */
export async function getQuestStateClient(): Promise<MessageResponse<GetQuestStateResponseData>> {
  return sendExtensionMessage<GetQuestStateResponseData>({
    action: 'GET_QUEST_STATE',
  });
}

/**
 * Typed client helper: claim reward for a completed Quest.
 */
export async function claimQuestRewardClient(
  payload: ClaimQuestRewardPayload
): Promise<MessageResponse<ClaimQuestRewardResponseData>> {
  return sendExtensionMessage<ClaimQuestRewardResponseData>({
    action: 'CLAIM_QUEST_REWARD',
    payload,
  });
}

/**
 * Typed client helper: fetch evaluated Awards progression, tiers, and unseen count.
 */
export async function getAwardsStateClient(): Promise<MessageResponse<GetAwardsStateResponseData>> {
  return sendExtensionMessage<GetAwardsStateResponseData>({
    action: 'GET_AWARDS_STATE',
  });
}

/**
 * Typed client helper: mark newly unlocked Awards (all or subset) as seen.
 */
export async function markAwardsSeenClient(
  payload?: MarkAwardsSeenPayload
): Promise<MessageResponse<MarkAwardsSeenResponseData>> {
  return sendExtensionMessage<MarkAwardsSeenResponseData>({
    action: 'MARK_AWARDS_SEEN',
    ...(payload ? { payload } : {}),
  });
}

/**
 * Typed client helpers for Save Backup / Restore (P8.18 Part B).
 */
export async function getBackupInfoClient(): Promise<MessageResponse<BackupInfoResponseData>> {
  return sendExtensionMessage<BackupInfoResponseData>({
    action: 'GET_BACKUP_INFO',
  });
}

export async function getBlockingDiagnosticsClient(): Promise<
  MessageResponse<BlockingDiagnosticSnapshot>
> {
  return sendExtensionMessage<BlockingDiagnosticSnapshot>({
    action: 'GET_BLOCKING_DIAGNOSTICS',
  });
}

export async function exportSaveClient(): Promise<MessageResponse<ExportSaveResponseData>> {
  return sendExtensionMessage<ExportSaveResponseData>({
    action: 'EXPORT_SAVE',
  });
}

export async function importSaveClient(
  payload: ImportSavePayload
): Promise<MessageResponse<ImportSaveResponseData>> {
  return sendExtensionMessage<ImportSaveResponseData>({
    action: 'IMPORT_SAVE',
    payload,
  });
}

export async function undoImportSaveClient(): Promise<MessageResponse<UndoImportSaveResponseData>> {
  return sendExtensionMessage<UndoImportSaveResponseData>({
    action: 'UNDO_IMPORT_SAVE',
  });
}

/**
 * Test-only helper to seed the in-memory simulator CivilizationState & Economy.
 */
export function seedMockCivilizationForTest(
  civState: CivilizationState,
  economyPatch?: Partial<PlayerEconomy>,
  lifetimeFocusMinutes?: number
): void {
  mockCivilizationState = civState;
  mockGridMap = GridMap.fromSnapshot(civState.grid);
  if (economyPatch) {
    mockState.economy = {
      ...mockState.economy,
      ...economyPatch,
    };
  }
  if (typeof lifetimeFocusMinutes === 'number' && Number.isFinite(lifetimeFocusMinutes)) {
    mockState.lifetimeFocusMinutes = lifetimeFocusMinutes;
  }
}

if (
  typeof import.meta !== 'undefined' &&
  typeof import.meta.env !== 'undefined' &&
  import.meta.env.DEV === true
) {
  registerSimStateAdapter({
    getFullState: () => mockState,
    setFullState: (next) => {
      mockState = next;
    },
    getProfiles: () => mockProfiles,
    setProfiles: (next) => {
      mockProfiles = next;
    },
    getCivState: () => mockCivilizationState,
    setCivState: (next) => {
      mockCivilizationState = next;
      mockGridMap = GridMap.fromSnapshot(next.grid);
    },
    getQuestState: () => mockQuestState,
    setQuestState: (next) => {
      mockQuestState = next;
    },
    getAwardState: () => mockAwardState,
    setAwardState: (next) => {
      mockAwardState = sanitizeAwardState(next);
    },
    getMusicState: () => mockMusicState,
    setMusicState: (next) => {
      mockMusicState = next;
    },
    getCustomDailyStats: () => mockCustomDailyStats,
    setCustomDailyStats: (next) => {
      mockCustomDailyStats = next;
    },
    buildDefaultDailyStats: (todayDateKey, liveTodayStats, useMaxPreset = false) =>
      buildSimulatedDailyStats(todayDateKey, liveTodayStats, useMaxPreset),
    runCoreMessage: <R = unknown>(msg: ExtensionMessage) => simulateMessageResponse<R>(msg),
    syncMusicWithSession: () => syncSimulatedMusicWithSession(),
  });
}
