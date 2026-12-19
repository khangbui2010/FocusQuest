/**
 * CivilizationCoordinator for Focus Quest.
 * Milestone 5B.3 + 5E-1 Stage A:
 * Background Coordinator, Typed Message Handlers, Construction Jobs & Atomic Transactions.
 *
 * Single background authority for civilization state mutations:
 * - Atomic building construction / queued jobs and currency deduction transactions.
 * - Building removal / job cancellation and occupancy freeing.
 * - Orthogonal land expansion (Focus clearing jobs).
 * - Villager recruitment & FIFO job scheduling.
 * - Synchronous CoinBonus extraction provider for SessionCoordinator / RewardEngine.
 */

import { StorageManager } from '../storage/storageManager.ts';
import { STORAGE_KEYS } from '../storage/storageKeys.ts';
import { AppError } from '../types/errors.ts';
import {
  CivilizationState,
  calculateInventoryRefundCoins,
  createInitialCivilizationState,
  getInventoryCountByDefinition,
  sanitizeCivilizationState,
  isValidEra,
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
} from '../core/civilization/civilizationState.ts';
import {
  BuildingInstance,
  CIVILIZATION_ERAS,
  CivilizationEra,
  InventoryItemStack,
  PATH_ITEM_ID,
  PathTileRecord,
} from '../core/civilization/buildingTypes.ts';
import { GridMap } from '../core/civilization/gridMap.ts';
import {
  calculateGrossPlacementCost,
  getBuildingDefinition,
} from '../core/civilization/buildingCatalog.ts';
import {
  getFootprintCoordinates,
  isValidCoordinate,
  isValidBuildingId,
} from '../core/civilization/placementValidator.ts';
import {
  extractCappedCivilizationCoinBonuses,
  getCivilizationEffectSummary,
} from '../core/civilization/civilizationBonusHelper.ts';
import {
  applyCostDiscount,
  applyDurationDiscount,
  getVillagerRoleCounts,
} from '../core/civilization/villagerBuffs.ts';
import {
  applyEraAdvance,
  evaluateEraAdvance,
  getEffectiveMaxLevel,
  getNextEra,
} from '../core/civilization/eraRules.ts';
import {
  calculateBuildingDemolishRefund,
  canPlaceAnotherBuildingOfCategory,
  evaluateBuildingUnlockRequirements,
  evaluateBuildingUpgrade,
} from '../core/civilization/buildingUpgrade.ts';
import { evaluateMultiLevelUpgradePlan } from '../core/civilization/multiLevelUpgrade.ts';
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
} from '../core/civilization/inventoryAndShop.ts';
import { getPathUnitCost, isPathEraUnlocked } from '../core/civilization/pathPricing.ts';
import {
  getCardinalDir,
  reconcileRailAdjacencyOnCommit,
  sanitizeRailTopology,
  toPathCoordKey,
  toggleRailEdge,
} from '../core/civilization/pathRules.ts';
import { getPlacementBatchRequiredCrew } from '../core/civilization/buildDraft.ts';
import {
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
} from '../types/messages.ts';
import {
  AnyVillager,
  LEGACY_DWELLING_IDS_BY_ERA,
  VILLAGE_CAVE_DEFINITION_ID,
  VILLAGE_DWELLING_DEFINITION_ID,
  Villager,
  applyVillagerRecruitment,
  evaluateVillagerRecruitmentForEra,
  getVillagersForEra,
  normalizeRecruitedHistory,
} from '../core/civilization/villager.ts';
import {
  getVillagerRoleEra,
  isAnyVillagerRole,
  isVillagerRole,
} from '../ui/components/civilization/spriteRegistry.ts';
import { CoinBonus } from '../types/economy.ts';
import { GridCoordinate } from '../core/civilization/types.ts';
import {
  BUILDING_DEMOLISH_REFUND_RATE,
  CHUNK_WIDTH,
  CHUNK_HEIGHT,
  INITIAL_CHUNK_COUNT,
  ERA_ADVANCE_ENABLED,
  ERA_ADVANCE_UNCAPPED,
  MIN_CONSTRUCTION_DURATION_SECONDS,
  RELEASE_MAX_ERA,
} from '../core/civilization/constants.ts';
import { evaluateExpansion } from '../core/civilization/landExpansion.ts';
import { calculatePlayerLevel } from '../core/economy/levelSystem.ts';
import {
  calculateCompletedLifetimeFocusMinutes,
  calculateLifetimeFocusMinutes,
} from '../core/stats/statsAggregator.ts';
import {
  ConstructionJob,
  EXPAND_JOB_SPEC,
  assignJobsFifo,
  getClearingOrigins,
  getEffectiveMaxActiveJobs,
  getEraMatchedPlaceJobSpec,
  getExpandJobAtOrigin,
  getPlaceJobForBuilding,
  getTotalVillagerCount,
  getUpgradeJobSpec,
  getUpgradeJobsForBuilding,
} from '../core/civilization/jobs.ts';
export { calculateCompletedLifetimeFocusMinutes, calculateLifetimeFocusMinutes };

export class CivilizationCoordinator {
  private isInitialized = false;
  private initPromise: Promise<void> | null = null;
  private cachedBonuses: readonly CoinBonus[] = [];
  private latestCivilizationState: CivilizationState | null = null;
  private latestCompletedFocusMinutes = 0;

  constructor(
    private storage: StorageManager,
    private options?: { readonly allowEraAdvance?: boolean }
  ) {}

  private isEraAdvanceEnabled(): boolean {
    if (typeof this.options?.allowEraAdvance === 'boolean') {
      return this.options.allowEraAdvance;
    }
    return ERA_ADVANCE_ENABLED;
  }

  private isEraAdvanceUncapped(): boolean {
    if (this.options?.allowEraAdvance === true) {
      return true;
    }
    return ERA_ADVANCE_UNCAPPED;
  }

  private isEraBeyondReleaseCap(era: CivilizationEra | null): boolean {
    if (!era) return false;
    return CIVILIZATION_ERAS.indexOf(era) > CIVILIZATION_ERAS.indexOf(RELEASE_MAX_ERA);
  }

  private extractBonusesFromState(
    state: CivilizationState,
    completedFocusMinutes: number = this.latestCompletedFocusMinutes
  ): readonly CoinBonus[] {
    return extractCappedCivilizationCoinBonuses(
      state.buildings,
      state.villagers,
      state.jobs,
      state.founderRole,
      state.era,
      state.founderRetired,
      completedFocusMinutes,
      state.founderLifecycle
    );
  }

  /**
   * Synchronously updates the cached CoinBonus list after external mutations
   * (e.g., SessionCoordinator completing construction jobs or advancing lifetime focus minutes).
   */
  refreshCachedBonuses(civState?: CivilizationState, completedFocusMinutes?: number): void {
    if (typeof completedFocusMinutes === 'number' && Number.isFinite(completedFocusMinutes)) {
      this.latestCompletedFocusMinutes = Math.max(0, Math.floor(completedFocusMinutes));
    }
    if (civState) {
      this.latestCivilizationState = civState;
    }
    const targetState = civState ?? this.latestCivilizationState;
    if (targetState) {
      this.cachedBonuses = this.extractBonusesFromState(
        targetState,
        this.latestCompletedFocusMinutes
      );
    }
  }

  /**
   * Rehydrates the active CoinBonus cache from storage.
   * Ensures that subsequent synchronous calls to getActiveCoinBonuses()
   * are accurate and consistent. Guarded against concurrent re-initialization calls.
   */
  async ensureInitialized(): Promise<void> {
    if (this.isInitialized) {
      return;
    }
    if (!this.initPromise) {
      this.initPromise = (async () => {
        const [state, dailyStats] = await Promise.all([
          this.getCivilizationState(),
          this.storage.getDailyStats(),
        ]);
        this.latestCivilizationState = state;
        this.latestCompletedFocusMinutes = calculateCompletedLifetimeFocusMinutes(dailyStats);
        this.cachedBonuses = this.extractBonusesFromState(
          state,
          this.latestCompletedFocusMinutes
        );
        this.isInitialized = true;
      })().finally(() => {
        this.initPromise = null;
      });
    }
    return this.initPromise;
  }

  /**
   * Clears cached bonuses and rehydrates authoritative state from storage (used after backup restore).
   */
  async reinitializeFromStorage(): Promise<void> {
    this.isInitialized = false;
    this.initPromise = null;
    this.latestCivilizationState = null;
    this.latestCompletedFocusMinutes = 0;
    this.cachedBonuses = [];
    await this.ensureInitialized();
  }

  /**
   * Synchronous provider function passed to SessionCoordinator.
   * Returns currently active building + villager CoinBonuses.
   */
  getActiveCoinBonuses(): readonly CoinBonus[] {
    return this.cachedBonuses;
  }

  /**
   * Retrieves the current authoritative CivilizationState from storage.
   * Replaces corrupt or missing data with a sanitized initial state
   * strictly via executeCivilizationTransaction to serialize safely under mutex.
   */
  async getCivilizationState(): Promise<CivilizationState> {
    const raw = await this.storage.getCivilizationState();
    const sanitized = sanitizeCivilizationState(raw);
    if (!sanitized) {
      // Re-read and heal strictly inside executeCivilizationTransaction critical section
      const tx = await this.storage.executeCivilizationTransaction(({ civilization, dailyStats }) => {
        return {
          result: {
            civilization,
            focusMinutes: calculateCompletedLifetimeFocusMinutes(dailyStats),
          },
        };
      });
      this.latestCivilizationState = tx.result.civilization;
      this.latestCompletedFocusMinutes = tx.result.focusMinutes;
      this.cachedBonuses = this.extractBonusesFromState(
        tx.result.civilization,
        tx.result.focusMinutes
      );
      return tx.result.civilization;
    }
    this.latestCivilizationState = sanitized;
    return sanitized;
  }

  /**
   * @deprecated Kept for legacy callers & test compatibility; prefer PURCHASE_BUILDINGS + CONFIRM_PLACEMENTS.
   * Executes an atomic building purchase and placement/construction job transaction.
   * - Campfire (0 crew, 0s) finishes instantly with no job created.
   * - All other buildings enqueue a 'place' ConstructionJob (UNDER_CONSTRUCTION until finished).
   */
  async placeBuilding(payload: PlaceBuildingPayload): Promise<PlaceBuildingResponseData> {
    if (!payload || typeof payload !== 'object') {
      throw new AppError('CIV_INVALID_PLACE_PAYLOAD', 'Invalid payload: expected object for PLACE_BUILDING');
    }

    if (typeof payload.buildingDefinitionId !== 'string' || !payload.buildingDefinitionId) {
      throw new AppError('CIV_INVALID_BUILDING_DEF_ID', 'PLACE_BUILDING requires a valid buildingDefinitionId');
    }

    if (!isValidCoordinate(payload.position)) {
      throw new AppError('CIV_INVALID_POSITION', 'PLACE_BUILDING requires valid position coordinates');
    }

    const definition = getBuildingDefinition(payload.buildingDefinitionId);
    if (!definition) {
      throw new AppError(
        'CIV_UNKNOWN_BUILDING_DEF',
        `Unknown building definition: "${payload.buildingDefinitionId}"`,
        { buildingId: payload.buildingDefinitionId }
      );
    }

    const tx = await this.storage.executeCivilizationTransaction<{
      building: BuildingInstance;
      job?: ConstructionJob;
    }>(({ economy, civilization, dailyStats, gridMap }) => {
      // 1-3b. Check player level, focus minutes, era, villager count, roles & prerequisite buildings
      const playerLevel = Math.min(
        economy.level ?? calculatePlayerLevel(economy.totalXP),
        calculatePlayerLevel(economy.totalXP)
      );
      const lifetimeMinutes = calculateCompletedLifetimeFocusMinutes(dailyStats);
      const unlockEval = evaluateBuildingUnlockRequirements({
        definition,
        playerLevel,
        lifetimeFocusMinutes: lifetimeMinutes,
        currentEra: civilization.era,
        placedBuildings: civilization.buildings,
        jobs: civilization.jobs,
        villagers: civilization.villagers,
        founderRole: civilization.founderRole,
        founderRetired: civilization.founderRetired,
      });

      if (unlockEval.reason === 'CIV_REQUIRES_LEVEL') {
        throw new AppError(
          'CIV_REQUIRES_LEVEL',
          `Building "${definition.name}" requires Player Level ${definition.unlockRequirements.minPlayerLevel} (current: ${playerLevel})`,
          {
            buildingName: definition.name,
            requiredLevel: definition.unlockRequirements.minPlayerLevel,
            currentLevel: playerLevel,
          }
        );
      }

      if (unlockEval.reason === 'CIV_REQUIRES_FOCUS_MINUTES') {
        throw new AppError(
          'CIV_REQUIRES_FOCUS_MINUTES',
          `Building "${definition.name}" requires ${definition.unlockRequirements.minTotalFocusMinutes} lifetime focus minutes (current: ${lifetimeMinutes})`,
          {
            buildingName: definition.name,
            requiredMinutes: definition.unlockRequirements.minTotalFocusMinutes,
            currentMinutes: lifetimeMinutes,
          }
        );
      }

      if (unlockEval.reason === 'CIV_REQUIRES_ERA') {
        throw new AppError(
          'CIV_REQUIRES_ERA',
          `Building "${definition.name}" requires Era ${definition.unlockRequirements.minEra} (current: ${civilization.era})`,
          {
            buildingName: definition.name,
            ...(definition.unlockRequirements.minEra !== undefined
              ? { requiredEra: definition.unlockRequirements.minEra }
              : {}),
            currentEra: civilization.era,
          }
        );
      }

      if (unlockEval.reason === 'CIV_REQUIRES_VILLAGERS') {
        throw new AppError(
          'CIV_REQUIRES_VILLAGERS',
          `Building "${definition.name}" requires ${unlockEval.requiredVillagers} villagers (current: ${unlockEval.totalVillagers})`,
          {
            buildingName: definition.name,
            requiredVillagers: unlockEval.requiredVillagers,
            currentVillagers: unlockEval.totalVillagers,
          }
        );
      }

      if (unlockEval.reason === 'CIV_REQUIRES_VILLAGER_ROLES') {
        throw new AppError(
          'CIV_REQUIRES_VILLAGER_ROLES',
          `Building "${definition.name}" requires villager roles: ${unlockEval.missingRoles.join(', ')}`,
          {
            buildingName: definition.name,
            missingRoles: unlockEval.missingRoles.join(','),
          }
        );
      }

      if (unlockEval.reason === 'CIV_REQUIRES_PREREQUISITE_BUILDING') {
        throw new AppError(
          'CIV_REQUIRES_PREREQUISITE_BUILDING',
          `Building "${definition.name}" requires completed building(s): ${unlockEval.missingPrerequisites.join(', ')}`,
          {
            buildingName: definition.name,
            missingBuildingIds: unlockEval.missingPrerequisites.join(','),
          }
        );
      }

      // 4. Check per-building placement limit under current Era (e.g. 4 provisions, 1 dwelling, 2 wisdom, 3 hearth/monument)
      const limitCheck = canPlaceAnotherBuildingOfCategory(
        definition,
        civilization.buildings,
        civilization.era
      );
      if (!limitCheck.allowed) {
        const errorCode =
          definition.id === VILLAGE_CAVE_DEFINITION_ID
            ? 'CIV_VILLAGE_CAVE_LIMIT_REACHED'
            : definition.category === 'ECONOMY_EFFECT'
              ? 'CIV_ECONOMY_BUILDING_LIMIT_REACHED'
              : 'CIV_BUILDING_PLACEMENT_LIMIT_REACHED';
        throw new AppError(
          errorCode,
          `Build Limit reached for "${definition.name}" (${limitCheck.currentCount}/${limitCheck.limit} placed).`,
          {
            buildingName: definition.name,
            limit: limitCheck.limit ?? 0,
            currentCount: limitCheck.currentCount,
          }
        );
      }

      // 5. Check crew requirement against active total villagers (villagers + active founder)
      const placeSpec = getEraMatchedPlaceJobSpec(definition, civilization.era);
      const totalCrew = getTotalVillagerCount(
        civilization.villagers,
        civilization.founderRole,
        civilization.founderRetired
      );
      if (totalCrew < placeSpec.crewRequired) {
        throw new AppError(
          'CIV_NOT_ENOUGH_VILLAGERS',
          `Requires at least ${placeSpec.crewRequired} villagers for this job (currently ${totalCrew}).`,
          {
            requiredCrew: placeSpec.crewRequired,
            totalVillagers: totalCrew,
          }
        );
      }

      const placeEffectSummary = getCivilizationEffectSummary({
        ...civilization,
        completedFocusMinutes: lifetimeMinutes,
      });
      const grossPlaceCost = calculateGrossPlacementCost(definition, placeSpec.startLevel);
      const placeCost = applyCostDiscount(grossPlaceCost, placeEffectSummary.buildCostDiscount);
      const placeDurationSeconds = applyDurationDiscount(
        placeSpec.durationSeconds,
        placeEffectSummary.buildTimeReduction,
        MIN_CONSTRUCTION_DURATION_SECONDS
      );

      // 6. Check currency sufficiency against fresh locked economy
      if (economy.focusCoins < placeCost) {
        throw new AppError(
          'CIV_INSUFFICIENT_BUILDING_COINS',
          `Insufficient coins: building "${definition.name}" costs ${placeCost} Coins (current balance: ${economy.focusCoins})`,
          {
            buildingName: definition.name,
            cost: placeCost,
            balance: economy.focusCoins,
          }
        );
      }

      // 7. Check placement & collision against fresh locked gridMap
      const placementValidation = gridMap.canPlaceBuilding(payload.position, definition.footprint);
      if (!placementValidation.isValid) {
        const reason = placementValidation.reason || 'placement rejected';
        throw new AppError(
          'CIV_CANNOT_PLACE_BUILDING',
          `Cannot place building: ${reason}`,
          { reason }
        );
      }

      // 8. Register occupancy on gridMap
      const now = Date.now();
      const instanceId = `bld_${now}_${Math.random().toString(36).slice(2, 8)}`;
      const placeResult = gridMap.placeBuilding(instanceId, payload.position, definition.footprint);
      if (!placeResult.success) {
        const reason = placeResult.reason || 'unknown error';
        throw new AppError(
          'CIV_GRID_PLACEMENT_FAILED',
          `Grid placement failed: ${reason}`,
          { reason }
        );
      }

      const newInstance: BuildingInstance = {
        id: instanceId,
        definitionId: definition.id,
        position: payload.position,
        level: placeSpec.startLevel,
        placedAt: now,
        totalCoinsSpent: placeCost,
      };

      const footprintCoords = getFootprintCoordinates(payload.position, definition.footprint);
      const pathOverwrite = overwritePathsUnderCoords(
        civilization.paths,
        footprintCoords,
        civilization.era,
        civilization.inventory,
        now
      );

      const existingJobs = civilization.jobs ?? [];
      let nextJobs: readonly ConstructionJob[] = existingJobs;
      let createdJob: ConstructionJob | undefined;

      if (placeDurationSeconds > 0) {
        const rawJob: ConstructionJob = {
          id: `job_${now}_${Math.random().toString(36).slice(2, 8)}`,
          kind: 'place',
          status: 'PENDING',
          definitionId: definition.id,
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

      const nextCivilization: CivilizationState = {
        ...civilization,
        schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
        era: civilization.era,
        grid: gridMap.toSnapshot(),
        buildings: [...civilization.buildings, newInstance],
        villagers: civilization.villagers ?? [],
        jobs: nextJobs,
        paths: pathOverwrite.nextPaths,
        inventory: pathOverwrite.nextInventory,
        founderRole: civilization.founderRole ?? null,
        founderRetired: Boolean(civilization.founderRetired),
        lastUpdated: now,
      };

      const nextBonuses = this.extractBonusesFromState(nextCivilization, lifetimeMinutes);

      return {
        result: {
          building: newInstance,
          job: createdJob,
        },
        nextCivilization,
        deductCoins: placeCost,
        ...(placeDurationSeconds === 0
          ? { awardCountersDelta: { buildingsBuilt: 1 } }
          : {}),
        onCommitted: () => {
          this.latestCivilizationState = nextCivilization;
          this.latestCompletedFocusMinutes = lifetimeMinutes;
          this.cachedBonuses = nextBonuses;
        },
      };
    });

    return {
      building: tx.result.building,
      civilizationState: tx.civilization,
      economy: tx.economy,
      ...(tx.result.job ? { job: tx.result.job } : {}),
    };
  }

  /**
   * Executes an atomic Shop purchase transaction into `civilization.inventory[]` (P7.8a).
   * - Idempotent via `processedClientTxIds` ring buffer (max 20).
   * - Checks `expectedEra`, unlock requirements (excluding unplaced Inventory), combined limit, and Coins.
   */
  async purchaseBuildings(payload: PurchaseBuildingsPayload): Promise<PurchaseBuildingsResponseData> {
    if (!payload || typeof payload !== 'object') {
      throw new AppError(
        'CIV_INVALID_PURCHASE_PAYLOAD',
        'Invalid payload: expected object for PURCHASE_BUILDINGS'
      );
    }

    if (!isValidClientTxId(payload.clientTxId)) {
      throw new AppError(
        'CIV_INVALID_CLIENT_TX_ID',
        'PURCHASE_BUILDINGS requires a valid non-empty clientTxId (max 64 chars)'
      );
    }

    if (
      typeof payload.definitionId !== 'string' ||
      !payload.definitionId.trim() ||
      typeof payload.quantity !== 'number' ||
      !Number.isInteger(payload.quantity) ||
      payload.quantity < 1 ||
      !isValidEra(payload.expectedEra)
    ) {
      throw new AppError(
        'CIV_INVALID_PURCHASE_PAYLOAD',
        `PURCHASE_BUILDINGS requires definitionId, expectedEra, and valid integer quantity`
      );
    }

    const isPathPurchase = payload.definitionId === PATH_ITEM_ID;
    const maxBatchQty = isPathPurchase ? MAX_PATH_PURCHASE_BATCH_SIZE : MAX_PURCHASE_BATCH_SIZE;
    if (payload.quantity > maxBatchQty) {
      throw new AppError(
        'CIV_INVALID_PURCHASE_PAYLOAD',
        `PURCHASE_BUILDINGS requires quantity 1..${maxBatchQty} for "${payload.definitionId}"`
      );
    }

    if (isPathPurchase) {
      const tx = await this.storage.executeCivilizationTransaction<{
        purchasedCount: number;
        totalCoinsSpent: number;
        item: NonNullable<CivilizationState['inventory']>[number];
      }>(({ economy, civilization }) => {
        const now = Date.now();
        if (hasProcessedClientTxId(civilization.processedClientTxIds, payload.clientTxId)) {
          const existingStack =
            civilization.inventory?.find((s) => s.definitionId === PATH_ITEM_ID) ?? {
              definitionId: PATH_ITEM_ID,
              purchasedEra: civilization.era,
              startLevel: 1,
              paidUnitCoins: [],
              unitEras: [],
              lastPurchasedAt: civilization.lastUpdated,
            };
          return {
            result: {
              purchasedCount: 0,
              totalCoinsSpent: 0,
              item: existingStack,
            },
            skipAwardsEvaluation: true,
          };
        }

        if (civilization.era !== payload.expectedEra) {
          throw new AppError(
            'CIV_PURCHASE_ERA_MISMATCH',
            `Era changed (expected ${payload.expectedEra}, current ${civilization.era})`,
            { expectedEra: payload.expectedEra, currentEra: civilization.era }
          );
        }

        if (!isPathEraUnlocked(civilization.era)) {
          throw new AppError(
            'CIV_PATH_ERA_LOCKED',
            `Paths unlock in BRONZE_AGE (current: ${civilization.era})`,
            { currentEra: civilization.era }
          );
        }

        const unitCost = getPathUnitCost(civilization.era);
        const totalCost = unitCost * payload.quantity;
        if (economy.focusCoins < totalCost) {
          throw new AppError(
            'CIV_INSUFFICIENT_BUILDING_COINS',
            `Insufficient coins: Path costs ${totalCost} Coins (current balance: ${economy.focusCoins})`,
            {
              buildingName: PATH_ITEM_ID,
              cost: totalCost,
              balance: economy.focusCoins,
            }
          );
        }

        const nextInventory = addItemsToInventory(civilization.inventory, {
          definitionId: PATH_ITEM_ID,
          era: civilization.era,
          startLevel: 1,
          unitCoins: Array.from({ length: payload.quantity }, () => unitCost),
          unitEras: Array.from({ length: payload.quantity }, () => civilization.era),
          now,
        });

        const updatedStack = nextInventory.find((s) => s.definitionId === PATH_ITEM_ID)!;
        const nextCivilization: CivilizationState = {
          ...civilization,
          schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
          inventory: nextInventory,
          processedClientTxIds: recordClientTxId(civilization.processedClientTxIds, payload.clientTxId),
          lastUpdated: now,
        };

        return {
          result: {
            purchasedCount: payload.quantity,
            totalCoinsSpent: totalCost,
            item: updatedStack,
          },
          nextCivilization,
          deductCoins: totalCost,
          skipAwardsEvaluation: true,
        };
      });

      return {
        civilizationState: tx.civilization,
        economy: tx.economy,
        purchasedCount: tx.result.purchasedCount,
        totalCoinsSpent: tx.result.totalCoinsSpent,
        item: tx.result.item,
      };
    }

    const definition = getBuildingDefinition(payload.definitionId);
    if (!definition) {
      throw new AppError(
        'CIV_UNKNOWN_BUILDING_DEF',
        `Unknown building definition: "${payload.definitionId}"`,
        { buildingId: payload.definitionId }
      );
    }

    const tx = await this.storage.executeCivilizationTransaction<{
      purchasedCount: number;
      totalCoinsSpent: number;
      item: NonNullable<CivilizationState['inventory']>[number];
    }>(({ economy, civilization, dailyStats }) => {
      const now = Date.now();
      const placeSpec = getEraMatchedPlaceJobSpec(definition, civilization.era);

      if (hasProcessedClientTxId(civilization.processedClientTxIds, payload.clientTxId)) {
        const existingStack =
          civilization.inventory?.find((s) => s.definitionId === definition.id) ?? {
            definitionId: definition.id,
            purchasedEra: civilization.era,
            startLevel: placeSpec.startLevel,
            paidUnitCoins: [],
            lastPurchasedAt: civilization.lastUpdated,
          };
        return {
          result: {
            purchasedCount: 0,
            totalCoinsSpent: 0,
            item: existingStack,
          },
          skipAwardsEvaluation: true,
        };
      }

      if (civilization.era !== payload.expectedEra) {
        throw new AppError(
          'CIV_PURCHASE_ERA_MISMATCH',
          `Era changed (expected ${payload.expectedEra}, current ${civilization.era})`,
          { expectedEra: payload.expectedEra, currentEra: civilization.era }
        );
      }

      const playerLevel = Math.min(
        economy.level ?? calculatePlayerLevel(economy.totalXP),
        calculatePlayerLevel(economy.totalXP)
      );
      const lifetimeMinutes = calculateCompletedLifetimeFocusMinutes(dailyStats);
      const unlockEval = evaluateBuildingUnlockRequirements({
        definition,
        playerLevel,
        lifetimeFocusMinutes: lifetimeMinutes,
        currentEra: civilization.era,
        placedBuildings: civilization.buildings,
        jobs: civilization.jobs,
        villagers: civilization.villagers,
        founderRole: civilization.founderRole,
        founderRetired: civilization.founderRetired,
      });

      if (unlockEval.reason === 'CIV_REQUIRES_LEVEL') {
        throw new AppError(
          'CIV_REQUIRES_LEVEL',
          `Building "${definition.name}" requires Player Level ${definition.unlockRequirements.minPlayerLevel} (current: ${playerLevel})`,
          {
            buildingName: definition.name,
            requiredLevel: definition.unlockRequirements.minPlayerLevel,
            currentLevel: playerLevel,
          }
        );
      }

      if (unlockEval.reason === 'CIV_REQUIRES_FOCUS_MINUTES') {
        throw new AppError(
          'CIV_REQUIRES_FOCUS_MINUTES',
          `Building "${definition.name}" requires ${definition.unlockRequirements.minTotalFocusMinutes} lifetime focus minutes (current: ${lifetimeMinutes})`,
          {
            buildingName: definition.name,
            requiredMinutes: definition.unlockRequirements.minTotalFocusMinutes,
            currentMinutes: lifetimeMinutes,
          }
        );
      }

      if (unlockEval.reason === 'CIV_REQUIRES_ERA') {
        throw new AppError(
          'CIV_REQUIRES_ERA',
          `Building "${definition.name}" requires Era ${definition.unlockRequirements.minEra} (current: ${civilization.era})`,
          {
            buildingName: definition.name,
            ...(definition.unlockRequirements.minEra !== undefined
              ? { requiredEra: definition.unlockRequirements.minEra }
              : {}),
            currentEra: civilization.era,
          }
        );
      }

      if (unlockEval.reason === 'CIV_REQUIRES_VILLAGERS') {
        throw new AppError(
          'CIV_REQUIRES_VILLAGERS',
          `Building "${definition.name}" requires ${unlockEval.requiredVillagers} villagers (current: ${unlockEval.totalVillagers})`,
          {
            buildingName: definition.name,
            requiredVillagers: unlockEval.requiredVillagers,
            currentVillagers: unlockEval.totalVillagers,
          }
        );
      }

      if (unlockEval.reason === 'CIV_REQUIRES_VILLAGER_ROLES') {
        throw new AppError(
          'CIV_REQUIRES_VILLAGER_ROLES',
          `Building "${definition.name}" requires villager roles: ${unlockEval.missingRoles.join(', ')}`,
          {
            buildingName: definition.name,
            missingRoles: unlockEval.missingRoles.join(','),
          }
        );
      }

      if (unlockEval.reason === 'CIV_REQUIRES_PREREQUISITE_BUILDING') {
        throw new AppError(
          'CIV_REQUIRES_PREREQUISITE_BUILDING',
          `Building "${definition.name}" requires completed building(s): ${unlockEval.missingPrerequisites.join(', ')}`,
          {
            buildingName: definition.name,
            missingBuildingIds: unlockEval.missingPrerequisites.join(','),
          }
        );
      }

      const limitCheck = getOwnershipLimitCheck(
        definition,
        civilization.buildings,
        civilization.inventory,
        civilization.era
      );
      if (
        limitCheck.limit !== null &&
        limitCheck.ownedCount + payload.quantity > limitCheck.limit
      ) {
        throw new AppError(
          'CIV_INVENTORY_LIMIT_REACHED',
          `Purchase exceeds ownership limit for "${definition.name}" (${limitCheck.ownedCount}+${payload.quantity}/${limitCheck.limit}).`,
          {
            buildingName: definition.name,
            limit: limitCheck.limit,
            remaining: limitCheck.remaining ?? 0,
            currentCount: limitCheck.ownedCount,
          }
        );
      }

      const effectSummary = getCivilizationEffectSummary({
        ...civilization,
        completedFocusMinutes: lifetimeMinutes,
      });
      const grossUnitCost = calculateGrossPlacementCost(definition, placeSpec.startLevel);
      const unitCost = applyCostDiscount(grossUnitCost, effectSummary.buildCostDiscount);
      const totalCost = unitCost * payload.quantity;

      if (economy.focusCoins < totalCost) {
        throw new AppError(
          'CIV_INSUFFICIENT_BUILDING_COINS',
          `Insufficient coins: building "${definition.name}" costs ${totalCost} Coins (current balance: ${economy.focusCoins})`,
          {
            buildingName: definition.name,
            cost: totalCost,
            balance: economy.focusCoins,
          }
        );
      }

      const nextInventory = addItemsToInventory(civilization.inventory, {
        definitionId: definition.id,
        era: civilization.era,
        startLevel: placeSpec.startLevel,
        unitCoins: Array.from({ length: payload.quantity }, () => unitCost),
        now,
      });

      const updatedStack = nextInventory.find((s) => s.definitionId === definition.id)!;
      const nextCivilization: CivilizationState = {
        ...civilization,
        schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
        inventory: nextInventory,
        processedClientTxIds: recordClientTxId(civilization.processedClientTxIds, payload.clientTxId),
        lastUpdated: now,
      };

      return {
        result: {
          purchasedCount: payload.quantity,
          totalCoinsSpent: totalCost,
          item: updatedStack,
        },
        nextCivilization,
        deductCoins: totalCost,
        skipAwardsEvaluation: true,
        onCommitted: () => {
          this.latestCivilizationState = nextCivilization;
          this.latestCompletedFocusMinutes = lifetimeMinutes;
        },
      };
    });

    return {
      civilizationState: tx.civilization,
      economy: tx.economy,
      purchasedCount: tx.result.purchasedCount,
      totalCoinsSpent: tx.result.totalCoinsSpent,
      item: tx.result.item,
    };
  }

  /**
   * Executes an all-or-nothing atomic batch placement from `civilization.inventory[]` onto the map (P7.8a).
   * - Validates stock, grid collisions (inter-batch & existing), crew requirements, overwrites Paths into Inventory `'path'` (0 Coin refund).
   * - Enqueues construction jobs in exact batch FIFO order and runs `assignJobsFifo` once after the batch.
   * - Clears `fq_build_draft` atomically on commit.
   */
  async confirmPlacements(payload: ConfirmPlacementsPayload): Promise<ConfirmPlacementsResponseData> {
    if (!payload || typeof payload !== 'object') {
      throw new AppError(
        'CIV_INVALID_CONFIRM_PAYLOAD',
        'Invalid payload: expected object for CONFIRM_PLACEMENTS'
      );
    }

    if (!isValidClientTxId(payload.clientTxId)) {
      throw new AppError(
        'CIV_INVALID_CLIENT_TX_ID',
        'CONFIRM_PLACEMENTS requires a valid non-empty clientTxId (max 64 chars)'
      );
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
      throw new AppError(
        'CIV_INVALID_CONFIRM_PAYLOAD',
        `CONFIRM_PLACEMENTS requires expectedEra, 0..${MAX_CONFIRM_PLACEMENTS_BATCH_SIZE} buildings, and/or 0..${MAX_CONFIRM_PATHS_BATCH_SIZE} paths`
      );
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
        throw new AppError(
          'CIV_INVALID_CONFIRM_PAYLOAD',
          'Each placement must specify a valid building definitionId and integer coordinates'
        );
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
        throw new AppError(
          'CIV_INVALID_CONFIRM_PAYLOAD',
          'Each path placement must specify valid integer coordinates and valid conn/blocked masks'
        );
      }
    }

    const tx = await this.storage.executeCivilizationTransaction<{
      placedBuildings: readonly BuildingInstance[];
      createdJobs: readonly ConstructionJob[];
      placedPathsCount: number;
      overwrittenPathCount: number;
      returnedPathCount: number;
    }>(({ civilization, dailyStats }) => {
      const focusMinutesNow = calculateCompletedLifetimeFocusMinutes(dailyStats);
      if (hasProcessedClientTxId(civilization.processedClientTxIds, payload.clientTxId)) {
        return {
          result: {
            placedBuildings: [],
            createdJobs: [],
            placedPathsCount: 0,
            overwrittenPathCount: 0,
            returnedPathCount: 0,
          },
          skipAwardsEvaluation: true,
        };
      }

      if (civilization.era !== payload.expectedEra) {
        throw new AppError(
          'CIV_PURCHASE_ERA_MISMATCH',
          `Era changed (expected ${payload.expectedEra}, current ${civilization.era})`,
          { expectedEra: payload.expectedEra, currentEra: civilization.era }
        );
      }

      if (incomingPaths.length > 0 && !isPathEraUnlocked(civilization.era)) {
        throw new AppError(
          'CIV_PATH_ERA_LOCKED',
          `Paths unlock in BRONZE_AGE (current: ${civilization.era})`,
          { currentEra: civilization.era }
        );
      }

      // Check Inventory stock per definitionId before starting
      const neededByDef = new Map<string, number>();
      for (const item of rawPlacements) {
        neededByDef.set(item.definitionId, (neededByDef.get(item.definitionId) ?? 0) + 1);
      }
      for (const [defId, needed] of neededByDef.entries()) {
        const def = getBuildingDefinition(defId);
        if (!def) {
          throw new AppError(
            'CIV_UNKNOWN_BUILDING_DEF',
            `Unknown building definition: "${defId}"`,
            { buildingId: defId }
          );
        }
        const available = getInventoryCountByDefinition(civilization.inventory, defId);
        if (available < needed) {
          throw new AppError(
            'CIV_INVENTORY_INSUFFICIENT_STOCK',
            `Insufficient inventory stock for "${def.name}" (need ${needed}, have ${available}).`,
            {
              buildingName: def.name,
              definitionId: defId,
              requested: needed,
              available,
            }
          );
        }
      }

      if (incomingPaths.length > 0) {
        const availablePaths = getInventoryCountByDefinition(civilization.inventory, PATH_ITEM_ID);
        if (availablePaths < incomingPaths.length) {
          throw new AppError(
            'CIV_INVENTORY_INSUFFICIENT_STOCK',
            `Insufficient inventory stock for "Path" (need ${incomingPaths.length}, have ${availablePaths}).`,
            {
              buildingName: PATH_ITEM_ID,
              definitionId: PATH_ITEM_ID,
              requested: incomingPaths.length,
              available: availablePaths,
            }
          );
        }
      }

      const now = Date.now();
      const tempGridMap = GridMap.fromSnapshot(civilization.grid);
      const tempBuildings: BuildingInstance[] = [...civilization.buildings];
      const tempJobs: ConstructionJob[] = [...(civilization.jobs ?? [])];
      let tempInventory: readonly InventoryItemStack[] = (civilization.inventory ?? []).map((s) => ({
        ...s,
        paidUnitCoins: [...s.paidUnitCoins],
        ...(s.unitEras ? { unitEras: [...s.unitEras] } : {}),
      }));
      let workingPaths: PathTileRecord[] = [...(civilization.paths ?? [])];
      let totalOverwrittenPaths = 0;
      let totalReturnedPaths = 0;

      const effectSummary = getCivilizationEffectSummary({
        ...civilization,
        completedFocusMinutes: focusMinutesNow,
      });
      const totalCrew = getTotalVillagerCount(
        civilization.villagers,
        civilization.founderRole,
        civilization.founderRetired
      );
      const batchRequiredCrew = getPlacementBatchRequiredCrew(
        rawPlacements,
        civilization.era
      );
      if (totalCrew < batchRequiredCrew) {
        throw new AppError(
          'CIV_NOT_ENOUGH_VILLAGERS',
          `Requires at least ${batchRequiredCrew} villagers for this batch (currently ${totalCrew}).`,
          {
            requiredCrew: batchRequiredCrew,
            totalVillagers: totalCrew,
          }
        );
      }

      const placedBuildings: BuildingInstance[] = [];
      const createdJobIds: string[] = [];
      let instantBuildCount = 0;

      for (let idx = 0; idx < rawPlacements.length; idx += 1) {
        const entry = rawPlacements[idx];
        const def = getBuildingDefinition(entry.definitionId)!;
        const placeSpec = getEraMatchedPlaceJobSpec(def, civilization.era);

        const validation = tempGridMap.canPlaceBuilding(entry.position, def.footprint);
        if (!validation.isValid) {
          const reason = validation.reason || 'placement rejected';
          throw new AppError(
            'CIV_BATCH_PLACEMENT_CONFLICT',
            `Batch placement conflict: ${reason}`,
            { reason }
          );
        }

        const popped = popUnitCostFromInventory(tempInventory, def.id);
        if (!popped) {
          throw new AppError(
            'CIV_INVENTORY_INSUFFICIENT_STOCK',
            `Insufficient inventory stock for "${def.name}".`,
            {
              buildingName: def.name,
              definitionId: def.id,
              requested: 1,
              available: 0,
            }
          );
        }
        tempInventory = popped.nextInventory;

        const instanceId = `bld_${now}_${idx}_${Math.random().toString(36).slice(2, 7)}`;
        const placeResult = tempGridMap.placeBuilding(instanceId, entry.position, def.footprint);
        if (!placeResult.success) {
          const reason = placeResult.reason || 'placement failed';
          throw new AppError(
            'CIV_BATCH_PLACEMENT_CONFLICT',
            `Batch placement conflict: ${reason}`,
            { reason }
          );
        }

        const footprintCoords = getFootprintCoordinates(entry.position, def.footprint);
        const pathOverwrite = overwritePathsUnderCoords(
          workingPaths,
          footprintCoords,
          civilization.era,
          tempInventory,
          now
        );
        workingPaths = pathOverwrite.nextPaths;
        tempInventory = pathOverwrite.nextInventory;
        totalOverwrittenPaths += pathOverwrite.overwrittenCount;
        totalReturnedPaths += pathOverwrite.returnedPathCount;

        const newInstance: BuildingInstance = {
          id: instanceId,
          definitionId: def.id,
          position: entry.position,
          level: placeSpec.startLevel,
          placedAt: now,
          totalCoinsSpent: popped.paidCost,
        };
        tempBuildings.push(newInstance);
        placedBuildings.push(newInstance);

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
            throw new AppError(
              'CIV_BATCH_PLACEMENT_CONFLICT',
              `Batch path placement conflict: CELL_LOCKED (${key})`,
              { reason: 'OUT_OF_BOUNDS' }
            );
          }
          if (tempGridMap.getOccupyingBuilding(pathEntry.x, pathEntry.y) || workingPathKeys.has(key)) {
            throw new AppError(
              'CIV_BATCH_PLACEMENT_CONFLICT',
              `Batch path placement conflict: CELL_OCCUPIED (${key})`,
              { reason: 'CELL_OCCUPIED' }
            );
          }
          const poppedPath = popUnitFromInventory(tempInventory, PATH_ITEM_ID);
          if (!poppedPath) {
            throw new AppError(
              'CIV_INVENTORY_INSUFFICIENT_STOCK',
              'Insufficient inventory stock for "Path".',
              {
                buildingName: PATH_ITEM_ID,
                definitionId: PATH_ITEM_ID,
                requested: 1,
                available: 0,
              }
            );
          }
          tempInventory = poppedPath.nextInventory;
          workingPathKeys.add(key);
          const blockedMask =
            typeof pathEntry.blocked === 'number' ? pathEntry.blocked & 0b1111 : 0;
          incomingPathRecords.push({
            x: pathEntry.x,
            y: pathEntry.y,
            era: isPathEraUnlocked(poppedPath.era) ? poppedPath.era : civilization.era,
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

      const nextCivilization: CivilizationState = {
        ...civilization,
        schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
        grid: tempGridMap.toSnapshot(),
        buildings: tempBuildings,
        jobs: finalJobs,
        inventory: tempInventory,
        paths: workingPaths,
        processedClientTxIds: recordClientTxId(civilization.processedClientTxIds, payload.clientTxId),
        lastUpdated: now,
      };

      const nextBonuses = this.extractBonusesFromState(nextCivilization, focusMinutesNow);

      return {
        result: {
          placedBuildings,
          createdJobs,
          placedPathsCount: incomingPaths.length,
          overwrittenPathCount: totalOverwrittenPaths,
          returnedPathCount: totalReturnedPaths,
        },
        nextCivilization,
        keysToRemove: [STORAGE_KEYS.BUILD_DRAFT],
        ...(instantBuildCount > 0
          ? { awardCountersDelta: { buildingsBuilt: instantBuildCount } }
          : { skipAwardsEvaluation: true }),
        onCommitted: () => {
          this.latestCivilizationState = nextCivilization;
          this.latestCompletedFocusMinutes = focusMinutesNow;
          this.cachedBonuses = nextBonuses;
        },
      };
    });

    return {
      civilizationState: tx.civilization,
      placedBuildings: tx.result.placedBuildings,
      createdJobs: tx.result.createdJobs,
      placedPathsCount: tx.result.placedPathsCount,
      overwrittenPathCount: tx.result.overwrittenPathCount,
      returnedPathCount: tx.result.returnedPathCount,
    };
  }

  /**
   * Atomically erases placed Path tiles at `payload.coords` and returns them to Inventory['path']
   * retaining each tile's original paidCoins and purchased Era, with 0 Coin refund (P7.9).
   */
  async removePaths(payload: RemovePathsPayload): Promise<RemovePathsResponseData> {
    if (!payload || typeof payload !== 'object') {
      throw new AppError(
        'CIV_INVALID_REMOVE_PATHS_PAYLOAD',
        'Invalid payload: expected object for REMOVE_PATHS'
      );
    }

    if (!isValidClientTxId(payload.clientTxId)) {
      throw new AppError(
        'CIV_INVALID_CLIENT_TX_ID',
        'REMOVE_PATHS requires a valid non-empty clientTxId (max 64 chars)'
      );
    }

    if (
      !Array.isArray(payload.coords) ||
      payload.coords.length < 1 ||
      payload.coords.length > MAX_CONFIRM_PATHS_BATCH_SIZE ||
      !isValidEra(payload.expectedEra) ||
      payload.coords.some((c) => !isValidCoordinate(c))
    ) {
      throw new AppError(
        'CIV_INVALID_REMOVE_PATHS_PAYLOAD',
        `REMOVE_PATHS requires expectedEra and 1..${MAX_CONFIRM_PATHS_BATCH_SIZE} valid coordinates`
      );
    }

    const tx = await this.storage.executeCivilizationTransaction<{
      removedCount: number;
      returnedPathCount: number;
    }>(({ civilization }) => {
      if (hasProcessedClientTxId(civilization.processedClientTxIds, payload.clientTxId)) {
        return {
          result: {
            removedCount: 0,
            returnedPathCount: 0,
          },
          skipAwardsEvaluation: true,
        };
      }

      if (civilization.era !== payload.expectedEra) {
        throw new AppError(
          'CIV_PURCHASE_ERA_MISMATCH',
          `Era changed (expected ${payload.expectedEra}, current ${civilization.era})`,
          { expectedEra: payload.expectedEra, currentEra: civilization.era }
        );
      }

      const now = Date.now();
      const removal = removePathsAtCoords(
        civilization.paths,
        payload.coords,
        civilization.era,
        civilization.inventory,
        now
      );
      if (!removal.ok) {
        throw new AppError(
          'CIV_NO_PATHS_AT_COORDS',
          'One or more selected cells do not contain a placed path.'
        );
      }

      const nextCivilization: CivilizationState = {
        ...civilization,
        schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
        paths: removal.nextPaths,
        inventory: removal.nextInventory,
        processedClientTxIds: recordClientTxId(civilization.processedClientTxIds, payload.clientTxId),
        lastUpdated: now,
      };

      return {
        result: {
          removedCount: removal.removedCount,
          returnedPathCount: removal.removedCount,
        },
        nextCivilization,
        skipAwardsEvaluation: true,
      };
    });

    return {
      civilizationState: tx.civilization,
      removedCount: tx.result.removedCount,
      returnedPathCount: tx.result.returnedPathCount,
    };
  }

  /**
   * Atomically updates rail connection/blocked bits across `placed <-> placed` edges (P7.9d).
   * Costs 0 Coins, preserves Inventory & Era, and validates every endpoint atomically.
   */
  async updatePathConnections(
    payload: UpdatePathConnectionsPayload
  ): Promise<UpdatePathConnectionsResponseData> {
    if (!payload || typeof payload !== 'object') {
      throw new AppError(
        'CIV_INVALID_UPDATE_PATH_CONNECTIONS_PAYLOAD',
        'Invalid payload: expected object for UPDATE_PATH_CONNECTIONS'
      );
    }

    if (!isValidClientTxId(payload.clientTxId)) {
      throw new AppError(
        'CIV_INVALID_CLIENT_TX_ID',
        'UPDATE_PATH_CONNECTIONS requires a valid non-empty clientTxId (max 64 chars)'
      );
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
      throw new AppError(
        'CIV_INVALID_UPDATE_PATH_CONNECTIONS_PAYLOAD',
        `UPDATE_PATH_CONNECTIONS requires expectedEra and 1..${MAX_UPDATE_PATH_EDGES_BATCH_SIZE} orthogonally adjacent edges`
      );
    }

    const tx = await this.storage.executeCivilizationTransaction<{
      updatedEdgeCount: number;
      updatedTileCount: number;
    }>(({ civilization }) => {
      if (hasProcessedClientTxId(civilization.processedClientTxIds, payload.clientTxId)) {
        return {
          result: {
            updatedEdgeCount: 0,
            updatedTileCount: 0,
          },
          skipAwardsEvaluation: true,
        };
      }

      if (!isPathEraUnlocked(civilization.era)) {
        throw new AppError(
          'CIV_PATH_ERA_LOCKED',
          `Paths unlock in BRONZE_AGE (current: ${civilization.era})`,
          { currentEra: civilization.era }
        );
      }

      if (civilization.era !== payload.expectedEra) {
        throw new AppError(
          'CIV_PURCHASE_ERA_MISMATCH',
          `Era changed (expected ${payload.expectedEra}, current ${civilization.era})`,
          { expectedEra: payload.expectedEra, currentEra: civilization.era }
        );
      }

      const beforePaths = civilization.paths ?? [];
      const beforeMap = new Map<string, PathTileRecord>();
      for (const tile of beforePaths) {
        beforeMap.set(toPathCoordKey(tile), tile);
      }

      for (const edge of payload.edges) {
        if (!beforeMap.has(toPathCoordKey(edge.coordA)) || !beforeMap.has(toPathCoordKey(edge.coordB))) {
          throw new AppError(
            'CIV_NO_PATHS_AT_COORDS',
            'One or more selected cells do not contain a placed path.'
          );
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

      const now = Date.now();
      const nextCivilization: CivilizationState = {
        ...civilization,
        schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
        paths: sanitizedPaths,
        processedClientTxIds: recordClientTxId(civilization.processedClientTxIds, payload.clientTxId),
        lastUpdated: now,
      };

      return {
        result: {
          updatedEdgeCount,
          updatedTileCount,
        },
        nextCivilization,
        skipAwardsEvaluation: true,
      };
    });

    return {
      civilizationState: tx.civilization,
      updatedEdgeCount: tx.result.updatedEdgeCount,
      updatedTileCount: tx.result.updatedTileCount,
    };
  }

  /**
   * Removes a building instance (and any construction/upgrade jobs targeting it)
   * from the map and refunds 50% of invested Coins.
   */
  async removeBuilding(payload: RemoveBuildingPayload): Promise<RemoveBuildingResponseData> {
    if (!payload || !isValidBuildingId(payload.buildingInstanceId)) {
      throw new AppError(
        'CIV_INVALID_BUILDING_INSTANCE_ID',
        'REMOVE_BUILDING requires a valid buildingInstanceId'
      );
    }

    const tx = await this.storage.executeCivilizationTransaction<{
      removedBuildingId: string;
      refundedCoins: number;
    }>(({ civilization, dailyStats, gridMap }) => {
      const focusMinutesNow = calculateCompletedLifetimeFocusMinutes(dailyStats);
      const instance = civilization.buildings.find((b) => b.id === payload.buildingInstanceId);
      if (!instance) {
        throw new AppError(
          'CIV_BUILDING_NOT_FOUND',
          `Building instance "${payload.buildingInstanceId}" not found`,
          { instanceId: payload.buildingInstanceId }
        );
      }

      // Elder Quarters: prior-Era villagers in grace occupy 0 dwelling slots, so old dwellings can be replaced/demolished once Era advances.
      const legacyActiveEraDwellingId = LEGACY_DWELLING_IDS_BY_ERA[civilization.era];
      if (
        instance.definitionId === VILLAGE_DWELLING_DEFINITION_ID ||
        (legacyActiveEraDwellingId && instance.definitionId === legacyActiveEraDwellingId)
      ) {
        const activeEraVillagerCount = getVillagersForEra(
          civilization.villagers,
          civilization.era
        ).length;
        if (activeEraVillagerCount > 0) {
          throw new AppError(
            'CIV_DWELLING_HAS_VILLAGERS',
            `Cannot demolish Dwelling while ${activeEraVillagerCount} ${civilization.era} villagers live in it.`,
            {
              count: activeEraVillagerCount,
              era: civilization.era,
            }
          );
        }
      }

      const removalResult = gridMap.removeBuilding(payload.buildingInstanceId);
      if (!removalResult.success) {
        const reason = removalResult.reason || 'unknown';
        throw new AppError(
          'CIV_BUILDING_REMOVAL_FAILED',
          `Building removal failed: ${reason}`,
          { reason }
        );
      }

      const existingJobs = civilization.jobs ?? [];
      const placeJob = getPlaceJobForBuilding(instance.id, existingJobs);
      const upgradeJobs = getUpgradeJobsForBuilding(instance.id, existingJobs);

      const definition = getBuildingDefinition(instance.definitionId);
      const refundCoins = calculateBuildingDemolishRefund(definition, instance.level, {
        placeJob,
        upgradeJobs,
        buildingTotalCoinsSpent: instance.totalCoinsSpent,
      });

      const nextBuildings = civilization.buildings.filter((b) => b.id !== payload.buildingInstanceId);
      const remainingJobs = existingJobs.filter((j) => j.buildingId !== payload.buildingInstanceId);
      const totalCrew = getTotalVillagerCount(
        civilization.villagers,
        civilization.founderRole,
        civilization.founderRetired
      );
      const nextJobs = assignJobsFifo(
        remainingJobs,
        totalCrew,
        getEffectiveMaxActiveJobs(nextBuildings, remainingJobs)
      ).jobs;

      const nextCivilization: CivilizationState = {
        ...civilization,
        grid: gridMap.toSnapshot(),
        buildings: nextBuildings,
        villagers: civilization.villagers ?? [],
        jobs: nextJobs,
        lastUpdated: Date.now(),
      };

      const nextBonuses = this.extractBonusesFromState(nextCivilization, focusMinutesNow);

      return {
        result: {
          removedBuildingId: payload.buildingInstanceId,
          refundedCoins: refundCoins,
        },
        nextCivilization,
        refundCoins,
        onCommitted: () => {
          this.latestCivilizationState = nextCivilization;
          this.latestCompletedFocusMinutes = focusMinutesNow;
          this.cachedBonuses = nextBonuses;
        },
      };
    });

    return {
      removedBuildingId: tx.result.removedBuildingId,
      civilizationState: tx.civilization,
      economy: tx.economy,
      refundedCoins: tx.result.refundedCoins,
    };
  }

  /**
   * Queues an upgrade job (+1 level from effectiveTargetLevel) on an existing building
   * atomically under StorageMutex. The building keeps functioning at its current level until
   * the Focus upgrade job completes.
   */
  async upgradeBuilding(payload: UpgradeBuildingPayload): Promise<UpgradeBuildingResponseData> {
    if (
      !payload ||
      typeof payload !== 'object' ||
      !isValidBuildingId(payload.buildingId) ||
      typeof payload.expectedLevel !== 'number' ||
      !Number.isInteger(payload.expectedLevel) ||
      payload.expectedLevel < 1
    ) {
      throw new AppError(
        'CIV_INVALID_UPGRADE_PAYLOAD',
        'UPGRADE_BUILDING requires valid buildingId and expectedLevel.'
      );
    }

    const tx = await this.storage.executeCivilizationTransaction<{
      building: BuildingInstance;
      nextLevel: number;
      cost: number;
      job: ConstructionJob;
    }>(({ economy, civilization, dailyStats }) => {
      const focusMinutesNow = calculateCompletedLifetimeFocusMinutes(dailyStats);
      const instance = civilization.buildings.find((b) => b.id === payload.buildingId);
      if (!instance) {
        throw new AppError(
          'BUILDING_NOT_FOUND',
          `Building "${payload.buildingId}" not found.`,
          { buildingId: payload.buildingId }
        );
      }

      const definition = getBuildingDefinition(instance.definitionId);
      if (!definition) {
        throw new AppError(
          'BUILDING_NOT_FOUND',
          `Building "${payload.buildingId}" not found.`,
          { buildingId: payload.buildingId }
        );
      }

      const playerLevel = Math.min(
        economy.level ?? calculatePlayerLevel(economy.totalXP),
        calculatePlayerLevel(economy.totalXP)
      );

      const existingJobs = civilization.jobs ?? [];
      const totalCrew = getTotalVillagerCount(
        civilization.villagers,
        civilization.founderRole,
        civilization.founderRetired
      );
      const effectSummary = getCivilizationEffectSummary({
        ...civilization,
        completedFocusMinutes: focusMinutesNow,
      });
      const effectiveMaxLevel = getEffectiveMaxLevel(definition, civilization.era);

      const evalResult = evaluateBuildingUpgrade({
        instance,
        definition,
        currentEra: civilization.era,
        playerLevel,
        playerCoins: economy.focusCoins,
        expectedLevel: payload.expectedLevel,
        effectSummary,
        jobs: existingJobs,
        totalVillagers: totalCrew,
      });

      if (!evalResult.canUpgrade) {
        switch (evalResult.reason) {
          case 'BUILDING_UNDER_CONSTRUCTION':
            throw new AppError(
              'CIV_BUILDING_UNDER_CONSTRUCTION',
              'This building is still under construction and cannot be upgraded yet.',
              { buildingId: instance.id, buildingName: definition.name }
            );
          case 'LEVEL_MISMATCH':
            throw new AppError(
              'BUILDING_LEVEL_MISMATCH',
              `Building level changed concurrently (expected Lv. ${payload.expectedLevel}, current Lv. ${evalResult.currentLevel}). Please try again.`,
              {
                buildingId: instance.id,
                expectedLevel: payload.expectedLevel,
                currentLevel: evalResult.currentLevel,
              }
            );
          case 'NON_UPGRADEABLE_CATEGORY':
            throw new AppError(
              'CIV_UPGRADE_NOT_SUPPORTED',
              `Building "${definition.name}" keeps its fixed effect and cannot be upgraded.`,
              { buildingName: definition.name }
            );
          case 'BUILDING_MAX_LEVEL':
            throw new AppError(
              'BUILDING_MAX_LEVEL',
              `Building "${definition.name}" is already at max level (Lv. ${effectiveMaxLevel}).`,
              { buildingName: definition.name, maxLevel: effectiveMaxLevel }
            );
          case 'ERA_LOCKED':
            throw new AppError(
              'CIV_UPGRADE_ERA_LOCKED',
              `Upgrading "${definition.name}" requires Era ${definition.era}.`,
              { buildingName: definition.name, requiredEra: definition.era }
            );
          case 'PLAYER_LEVEL_REQUIRED':
            throw new AppError(
              'UPGRADE_PLAYER_LEVEL_REQUIRED',
              `Upgrading "${definition.name}" requires Player Level ${evalResult.requiredPlayerLevel} (current: Lv. ${playerLevel}).`,
              {
                buildingName: definition.name,
                requiredLevel: evalResult.requiredPlayerLevel,
                currentLevel: playerLevel,
              }
            );
          case 'NOT_ENOUGH_VILLAGERS': {
            const reqCrew = getUpgradeJobSpec(evalResult.currentLevel, definition).crew;
            throw new AppError(
              'CIV_NOT_ENOUGH_VILLAGERS',
              `Requires at least ${reqCrew} villagers for this job (currently ${totalCrew}).`,
              {
                requiredCrew: reqCrew,
                totalVillagers: totalCrew,
              }
            );
          }
          case 'INSUFFICIENT_COINS':
            throw new AppError(
              'CIV_INSUFFICIENT_BUILDING_COINS',
              `Insufficient coins: building "${definition.name}" costs ${evalResult.cost} Coins (current balance: ${economy.focusCoins})`,
              {
                buildingName: definition.name,
                cost: evalResult.cost,
                balance: economy.focusCoins,
              }
            );
          default:
            throw new AppError(
              'BUILDING_NOT_FOUND',
              `Building "${payload.buildingId}" not found.`,
              { buildingId: payload.buildingId }
            );
        }
      }

      const now = Date.now();
      const targetLevel = evalResult.nextLevel!;
      const upgradeSpec = getUpgradeJobSpec(evalResult.currentLevel, definition);
      const upgradeDurationSeconds = applyDurationDiscount(
        upgradeSpec.durationSeconds,
        effectSummary.upgradeTimeReduction,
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
        effectSummary.maxActiveJobs
      ).jobs;
      const finalJob = nextJobs.find((j) => j.id === rawJob.id) ?? rawJob;

      const nextCivilization: CivilizationState = {
        ...civilization,
        villagers: civilization.villagers ?? [],
        jobs: nextJobs,
        lastUpdated: now,
      };

      const nextBonuses = this.extractBonusesFromState(nextCivilization, focusMinutesNow);

      return {
        result: {
          building: instance,
          nextLevel: targetLevel,
          cost: evalResult.cost,
          job: finalJob,
        },
        nextCivilization,
        deductCoins: evalResult.cost,
        onCommitted: () => {
          this.latestCivilizationState = nextCivilization;
          this.latestCompletedFocusMinutes = focusMinutesNow;
          this.cachedBonuses = nextBonuses;
        },
      };
    });

    return {
      civilizationState: tx.civilization,
      economy: tx.economy,
      building: tx.result.building,
      newLevel: tx.result.nextLevel,
      cost: tx.result.cost,
      job: tx.result.job,
    };
  }

  /**
   * Atomically queues chained upgrade jobs (`expectedLevel -> targetLevel`) under StorageMutex.
   * Uses the exact per-level cost, discount, crew, duration caps, and FIFO rules as N sequential
   * `upgradeBuilding` calls, committing all Coins & jobs in a single atomic batch write.
   */
  async upgradeBuildingToLevel(
    payload: UpgradeBuildingToLevelPayload
  ): Promise<UpgradeBuildingToLevelResponseData> {
    if (
      !payload ||
      typeof payload !== 'object' ||
      !isValidBuildingId(payload.buildingId) ||
      typeof payload.expectedLevel !== 'number' ||
      !Number.isInteger(payload.expectedLevel) ||
      payload.expectedLevel < 1 ||
      typeof payload.targetLevel !== 'number' ||
      !Number.isInteger(payload.targetLevel) ||
      payload.targetLevel <= payload.expectedLevel
    ) {
      throw new AppError(
        'CIV_INVALID_UPGRADE_PAYLOAD',
        'UPGRADE_BUILDING_TO_LEVEL requires valid buildingId, expectedLevel, and targetLevel > expectedLevel.'
      );
    }

    const tx = await this.storage.executeCivilizationTransaction<{
      building: BuildingInstance;
      fromLevel: number;
      targetLevel: number;
      totalCost: number;
      createdJobs: readonly ConstructionJob[];
    }>(({ economy, civilization, dailyStats }) => {
      const focusMinutesNow = calculateCompletedLifetimeFocusMinutes(dailyStats);
      const instance = civilization.buildings.find((b) => b.id === payload.buildingId);
      if (!instance) {
        throw new AppError(
          'BUILDING_NOT_FOUND',
          `Building "${payload.buildingId}" not found.`,
          { buildingId: payload.buildingId }
        );
      }

      const definition = getBuildingDefinition(instance.definitionId);
      if (!definition) {
        throw new AppError(
          'BUILDING_NOT_FOUND',
          `Building "${payload.buildingId}" not found.`,
          { buildingId: payload.buildingId }
        );
      }

      const playerLevel = Math.min(
        economy.level ?? calculatePlayerLevel(economy.totalXP),
        calculatePlayerLevel(economy.totalXP)
      );

      const existingJobs = civilization.jobs ?? [];
      const totalCrew = getTotalVillagerCount(
        civilization.villagers,
        civilization.founderRole,
        civilization.founderRetired
      );
      const effectSummary = getCivilizationEffectSummary({
        ...civilization,
        completedFocusMinutes: focusMinutesNow,
      });

      const plan = evaluateMultiLevelUpgradePlan({
        instance,
        definition,
        civilization,
        currentEra: civilization.era,
        playerLevel,
        playerCoins: economy.focusCoins,
        expectedLevel: payload.expectedLevel,
        targetLevel: payload.targetLevel,
        effectSummary,
        jobs: existingJobs,
        totalVillagers: totalCrew,
        completedFocusMinutes: focusMinutesNow,
      });

      if (!plan.validContext) {
        switch (plan.contextFailureReason) {
          case 'BUILDING_UNDER_CONSTRUCTION':
            throw new AppError(
              'CIV_BUILDING_UNDER_CONSTRUCTION',
              'This building is still under construction and cannot be upgraded yet.',
              { buildingId: instance.id, buildingName: definition.name }
            );
          case 'LEVEL_MISMATCH':
            throw new AppError(
              'BUILDING_LEVEL_MISMATCH',
              `Building level changed concurrently (expected Lv. ${payload.expectedLevel}, current Lv. ${plan.fromLevel}). Please try again.`,
              {
                buildingId: instance.id,
                expectedLevel: payload.expectedLevel,
                currentLevel: plan.fromLevel,
              }
            );
          case 'NON_UPGRADEABLE_CATEGORY':
            throw new AppError(
              'CIV_UPGRADE_NOT_SUPPORTED',
              `Building "${definition.name}" keeps its fixed effect and cannot be upgraded.`,
              { buildingName: definition.name }
            );
          case 'BUILDING_MAX_LEVEL':
            throw new AppError(
              'BUILDING_MAX_LEVEL',
              `Building "${definition.name}" is already at max level (Lv. ${plan.effectiveMaxLevel}).`,
              { buildingName: definition.name, maxLevel: plan.effectiveMaxLevel }
            );
          case 'ERA_LOCKED':
            throw new AppError(
              'CIV_UPGRADE_ERA_LOCKED',
              `Upgrading "${definition.name}" requires Era ${definition.era}.`,
              { buildingName: definition.name, requiredEra: definition.era }
            );
          default:
            throw new AppError(
              'BUILDING_NOT_FOUND',
              `Building "${payload.buildingId}" not found.`,
              { buildingId: payload.buildingId }
            );
        }
      }

      if (payload.targetLevel > plan.effectiveMaxLevel) {
        throw new AppError(
          'CIV_UPGRADE_TARGET_EXCEEDS_MAX',
          `Target Lv.${payload.targetLevel} for "${definition.name}" exceeds the current Era cap (Lv.${plan.effectiveMaxLevel}).`,
          {
            buildingName: definition.name,
            targetLevel: payload.targetLevel,
            maxLevel: plan.effectiveMaxLevel,
          }
        );
      }

      if (!plan.canUpgrade) {
        if (plan.failureReason === 'PLAYER_LEVEL_REQUIRED') {
          const failingStep =
            plan.selectedSteps.find((s) => !s.playerLevelMet) ??
            plan.selectedSteps[plan.selectedSteps.length - 1];
          const reqLevel = failingStep?.requiredPlayerLevel ?? plan.maxRequiredPlayerLevel;
          throw new AppError(
            'UPGRADE_PLAYER_LEVEL_REQUIRED',
            `Upgrading "${definition.name}" requires Player Level ${reqLevel} (current: Lv. ${playerLevel}).`,
            {
              buildingName: definition.name,
              requiredLevel: reqLevel,
              currentLevel: playerLevel,
            }
          );
        }

        if (plan.failureReason === 'NOT_ENOUGH_VILLAGERS') {
          const failingCrewStep =
            plan.selectedSteps.find((s) => !s.villagersMet) ??
            plan.selectedSteps[plan.selectedSteps.length - 1];
          const reqCrew = failingCrewStep?.crewRequired ?? plan.maxCrewRequired;
          throw new AppError(
            'CIV_NOT_ENOUGH_VILLAGERS',
            `Requires at least ${reqCrew} villagers for this job (currently ${totalCrew}).`,
            {
              requiredCrew: reqCrew,
              totalVillagers: totalCrew,
            }
          );
        }

        throw new AppError(
          'CIV_INSUFFICIENT_BUILDING_COINS',
          `Insufficient coins: building "${definition.name}" costs ${plan.totalCost} Coins (current balance: ${economy.focusCoins})`,
          {
            buildingName: definition.name,
            cost: plan.totalCost,
            balance: economy.focusCoins,
          }
        );
      }

      const now = Date.now();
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
        effectSummary.maxActiveJobs
      ).jobs;
      const createdIdSet = new Set(createdRawJobs.map((j) => j.id));
      const finalCreatedJobs = nextJobs.filter((j) => createdIdSet.has(j.id));

      const nextCivilization: CivilizationState = {
        ...civilization,
        villagers: civilization.villagers ?? [],
        jobs: nextJobs,
        lastUpdated: now,
      };

      const nextBonuses = this.extractBonusesFromState(nextCivilization, focusMinutesNow);

      return {
        result: {
          building: instance,
          fromLevel: plan.fromLevel,
          targetLevel: plan.selectedTargetLevel,
          totalCost: plan.totalCost,
          createdJobs: finalCreatedJobs,
        },
        nextCivilization,
        deductCoins: plan.totalCost,
        onCommitted: () => {
          this.latestCivilizationState = nextCivilization;
          this.latestCompletedFocusMinutes = focusMinutesNow;
          this.cachedBonuses = nextBonuses;
        },
      };
    });

    return {
      civilizationState: tx.civilization,
      economy: tx.economy,
      building: tx.result.building,
      fromLevel: tx.result.fromLevel,
      targetLevel: tx.result.targetLevel,
      totalCost: tx.result.totalCost,
      createdJobs: tx.result.createdJobs,
    };
  }

  /**
   * Queues a territory clearing job ('expand') for an adjacent 4x4 chunk:
   * - Requires 2 crew and 60 minutes Focus.
   * - Cells remain locked until the 'expand' job finishes on Focus settlement.
   */
  async expandLand(payload: ExpandLandPayload): Promise<ExpandLandResponseData> {
    if (!payload || typeof payload !== 'object') {
      throw new AppError('CIV_INVALID_EXPAND_PAYLOAD', 'EXPAND_LAND requires payload object');
    }

    const rawPayload = payload as unknown as Record<string, unknown>;
    if ('direction' in rawPayload || 'slotIndex' in rawPayload) {
      throw new AppError(
        'CIV_EXPAND_UNSUPPORTED_FIELDS',
        'EXPAND_LAND requires origin coordinates only; directional expansion is no longer supported'
      );
    }

    if (!isValidCoordinate(payload.origin)) {
      throw new AppError('CIV_INVALID_EXPAND_ORIGIN_TYPE', 'EXPAND_LAND requires valid origin coordinates');
    }

    if (
      payload.origin.x % CHUNK_WIDTH !== 0 ||
      payload.origin.y % CHUNK_HEIGHT !== 0
    ) {
      throw new AppError(
        'CIV_INVALID_EXPAND_ORIGIN_GRID',
        `Land expansion failed: INVALID_ORIGIN (origin must align to ${CHUNK_WIDTH}x${CHUNK_HEIGHT} chunk grid)`
      );
    }

    const tx = await this.storage.executeCivilizationTransaction<{
      origin: GridCoordinate;
      cost: number;
      job: ConstructionJob;
    }>(({ economy, civilization, dailyStats, gridMap }) => {
      const existingJobs = civilization.jobs ?? [];
      const focusMinutesNow = calculateCompletedLifetimeFocusMinutes(dailyStats);

      // 1. Reject duplicate clearing job at the same origin
      if (getExpandJobAtOrigin(payload.origin, existingJobs)) {
        throw new AppError(
          'CIV_EXPAND_ALREADY_QUEUED',
          'This territory chunk is already being cleared.'
        );
      }

      // 2. Evaluate Player Level & Coin cost (counting currently clearing chunks)
      const playerLevel = Math.min(
        economy.level ?? calculatePlayerLevel(economy.totalXP),
        calculatePlayerLevel(economy.totalXP)
      );
      const expandEffectSummary = getCivilizationEffectSummary({
        ...civilization,
        completedFocusMinutes: focusMinutesNow,
      });
      const clearingCount = getClearingOrigins(existingJobs).length;
      const evalResult = evaluateExpansion({
        chunkCount: civilization.grid.chunks.length + clearingCount,
        playerLevel,
        coins: economy.focusCoins,
        discountRate: expandEffectSummary.landCostDiscount,
      });

      if (!evalResult.canExpand) {
        if (evalResult.reason === 'LEVEL_TOO_LOW') {
          throw new AppError(
            'CIV_EXPAND_REQUIRES_LEVEL',
            `Land expansion #${evalResult.purchaseIndex} requires Player Level ${evalResult.requiredLevel} (current: ${playerLevel})`,
            {
              step: evalResult.purchaseIndex,
              purchaseIndex: evalResult.purchaseIndex,
              requiredLevel: evalResult.requiredLevel,
              currentLevel: playerLevel,
            }
          );
        }
        throw new AppError(
          'CIV_INSUFFICIENT_EXPAND_COINS',
          `Insufficient coins: chunk expansion #${evalResult.purchaseIndex} costs ${evalResult.cost} Coins (current balance: ${economy.focusCoins})`,
          {
            step: evalResult.purchaseIndex,
            purchaseIndex: evalResult.purchaseIndex,
            cost: evalResult.cost,
            balance: economy.focusCoins,
          }
        );
      }

      // 3. Validate villager crew count (requires 2)
      const totalCrew = getTotalVillagerCount(
        civilization.villagers,
        civilization.founderRole,
        civilization.founderRetired
      );
      if (totalCrew < EXPAND_JOB_SPEC.crew) {
        throw new AppError(
          'CIV_NOT_ENOUGH_VILLAGERS',
          `Requires at least ${EXPAND_JOB_SPEC.crew} villagers for this job (currently ${totalCrew}).`,
          {
            requiredCrew: EXPAND_JOB_SPEC.crew,
            totalVillagers: totalCrew,
          }
        );
      }

      // 4. Validate geometry & adjacency on GridMap without unlocking yet
      const expCheck = gridMap.canExpandChunk(payload.origin);
      if (!expCheck.canExpand) {
        const reason = expCheck.reason || 'cannot expand chunk';
        throw new AppError(
          'CIV_LAND_EXPANSION_FAILED',
          `Land expansion failed: ${reason}`,
          { reason }
        );
      }

      const now = Date.now();
      const originCopy: GridCoordinate = { x: payload.origin.x, y: payload.origin.y };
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

      const nextCivilization: CivilizationState = {
        ...civilization,
        villagers: civilization.villagers ?? [],
        jobs: nextJobs,
        lastUpdated: now,
      };

      return {
        result: {
          origin: originCopy,
          cost: evalResult.cost,
          job: finalJob,
        },
        nextCivilization,
        deductCoins: evalResult.cost,
      };
    });

    return {
      newChunk: tx.result.origin,
      civilizationState: tx.civilization,
      economy: tx.economy,
      cost: tx.result.cost,
      job: tx.result.job,
    };
  }

  /**
   * Cancels an incomplete construction/upgrade/expand job (Section A6):
   * - 0s elapsed (remainingSeconds === totalSeconds): 100% refund of paidCoins.
   * - >0s elapsed: 50% refund of paidCoins.
   * - 'place': deletes the placed building instance and frees grid cells.
   * - 'upgrade': cascade-cancels all queued upgrades on the same building with targetLevel >= cancelled.targetLevel.
   * - 'expand': removes the clearing job; chunk remains locked.
   */
  async cancelConstructionJob(
    payload: CancelConstructionJobPayload
  ): Promise<CancelConstructionJobResponseData> {
    if (
      !payload ||
      typeof payload !== 'object' ||
      typeof payload.jobId !== 'string' ||
      payload.jobId.trim().length === 0
    ) {
      throw new AppError(
        'CIV_INVALID_CANCEL_JOB_PAYLOAD',
        'CANCEL_CONSTRUCTION_JOB requires a valid jobId.'
      );
    }

    const tx = await this.storage.executeCivilizationTransaction<{
      cancelledJobIds: readonly string[];
      refundedCoins: number;
    }>(({ civilization, dailyStats, gridMap }) => {
      const focusMinutesNow = calculateCompletedLifetimeFocusMinutes(dailyStats);
      const existingJobs = civilization.jobs ?? [];
      const targetJob = existingJobs.find((j) => j.id === payload.jobId);
      if (!targetJob) {
        throw new AppError(
          'CIV_JOB_NOT_FOUND',
          `Construction job "${payload.jobId}" not found.`,
          { jobId: payload.jobId }
        );
      }

      const jobsToCancel: ConstructionJob[] =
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
      let refundCoins = 0;
      for (const j of jobsToCancel) {
        const rate = j.remainingSeconds === j.totalSeconds ? 1 : BUILDING_DEMOLISH_REFUND_RATE;
        refundCoins += j.paidCoins * rate;
      }

      let nextBuildings = civilization.buildings;
      if (targetJob.kind === 'place' && targetJob.buildingId) {
        const removalRes = gridMap.removeBuilding(targetJob.buildingId);
        if (!removalRes.success) {
          throw new AppError(
            'CIV_BUILDING_REMOVAL_FAILED',
            `Building removal failed: ${removalRes.reason || 'unknown'}`,
            { reason: removalRes.reason || 'unknown' }
          );
        }
        nextBuildings = civilization.buildings.filter((b) => b.id !== targetJob.buildingId);
      }

      const remainingJobs = existingJobs.filter((j) => !cancelledSet.has(j.id));
      const totalCrew = getTotalVillagerCount(
        civilization.villagers,
        civilization.founderRole,
        civilization.founderRetired
      );
      const nextJobs = assignJobsFifo(
        remainingJobs,
        totalCrew,
        getEffectiveMaxActiveJobs(nextBuildings, remainingJobs)
      ).jobs;

      const nextCivilization: CivilizationState = {
        ...civilization,
        grid: gridMap.toSnapshot(),
        buildings: nextBuildings,
        villagers: civilization.villagers ?? [],
        jobs: nextJobs,
        lastUpdated: Date.now(),
      };

      const nextBonuses = this.extractBonusesFromState(nextCivilization, focusMinutesNow);

      return {
        result: {
          cancelledJobIds: Array.from(cancelledSet),
          refundedCoins: refundCoins,
        },
        nextCivilization,
        refundCoins,
        onCommitted: () => {
          this.latestCivilizationState = nextCivilization;
          this.latestCompletedFocusMinutes = focusMinutesNow;
          this.cachedBonuses = nextBonuses;
        },
      };
    });

    return {
      cancelledJobIds: tx.result.cancelledJobIds,
      refundedCoins: tx.result.refundedCoins,
      civilizationState: tx.civilization,
      economy: tx.economy,
    };
  }

  /**
   * Recruits 1 villager for the matching active Era atomically under StorageMutex.
   * Data-driven via `VILLAGER_ERA_REGISTRY` and `evaluateVillagerRecruitmentForEra`.
   * Immediately updates FIFO construction jobs if newly free crew can start a PENDING job.
   */
  async recruitVillager(payload: RecruitVillagerPayload): Promise<RecruitVillagerResponseData> {
    if (!payload || typeof payload !== 'object' || !isAnyVillagerRole(payload.role)) {
      throw new AppError(
        'CIV_INVALID_VILLAGER_ROLE',
        'RECRUIT_VILLAGER requires a valid villager role.',
        { role: payload && typeof payload === 'object' ? String((payload as { role?: unknown }).role) : '' }
      );
    }

    const role = payload.role;
    const targetEra = getVillagerRoleEra(role);
    if (!targetEra) {
      throw new AppError(
        'CIV_INVALID_VILLAGER_ROLE',
        'RECRUIT_VILLAGER requires a valid villager role.',
        { role }
      );
    }

    const tx = await this.storage.executeCivilizationTransaction<{
      villager: AnyVillager;
      cost: number;
    }>(({ economy, civilization, dailyStats }) => {
      const currentVillagers = civilization.villagers ?? [];
      const existingJobs = civilization.jobs ?? [];
      const focusMinutesNow = calculateCompletedLifetimeFocusMinutes(dailyStats);
      const recruitEffectSummary = getCivilizationEffectSummary({
        ...civilization,
        completedFocusMinutes: focusMinutesNow,
      });

      const normalizedHistory = normalizeRecruitedHistory(civilization.recruitedHistory);
      const eraHistory: Record<string, number> = { ...normalizedHistory };
      for (const eraKey of CIVILIZATION_ERAS) {
        const eraCount = getVillagersForEra(currentVillagers, eraKey).length;
        if (eraCount > 0 || eraHistory[eraKey] !== undefined) {
          eraHistory[eraKey] = Math.max(eraHistory[eraKey] ?? 0, eraCount);
        }
      }

      const evalResult = evaluateVillagerRecruitmentForEra({
        role,
        currentEra: civilization.era,
        buildings: civilization.buildings,
        villagers: currentVillagers,
        jobs: existingJobs,
        founderRole: civilization.founderRole,
        founderRetired: civilization.founderRetired,
        playerCoins: economy.focusCoins,
        recruitDiscountRate: recruitEffectSummary.recruitCostDiscount,
        lifetimeRecruitedCount: eraHistory[targetEra] ?? 0,
      });

      if (!evalResult.canRecruit) {
        switch (evalResult.reason) {
          case 'CIV_VILLAGER_ERA_LOCKED':
            throw new AppError(
              'CIV_VILLAGER_ERA_LOCKED',
              `Recruiting ${targetEra} villagers requires ${targetEra} (current: ${civilization.era}).`,
              {
                requiredEra: targetEra,
                targetEra,
                currentEra: civilization.era,
              }
            );
          case 'CIV_NO_DWELLING_FOR_ERA':
            throw new AppError(
              'CIV_NO_DWELLING_FOR_ERA',
              `You need a completed Dwelling upgraded for ${targetEra} to recruit villagers.`,
              {
                era: targetEra,
                requiredEra: targetEra,
              }
            );
          case 'CIV_VILLAGER_CAPACITY_REACHED':
            throw new AppError(
              'CIV_VILLAGER_CAPACITY_REACHED',
              `Dwelling capacity reached (${evalResult.currentCount}/${evalResult.capacity}). Upgrade your Dwelling to house more villagers.`,
              {
                era: targetEra,
                currentCount: evalResult.currentCount,
                capacity: evalResult.capacity,
              }
            );
          case 'CIV_VILLAGER_ROLE_CAP_REACHED':
            throw new AppError(
              'CIV_VILLAGER_ROLE_CAP_REACHED',
              `Role limit reached for ${role} (${evalResult.roleCount}/${evalResult.roleCap ?? 4}).`,
              {
                role,
                era: targetEra,
                count: evalResult.roleCount,
                cap: evalResult.roleCap ?? 4,
              }
            );
          case 'CIV_VILLAGER_INSUFFICIENT_COINS':
            throw new AppError(
              'CIV_VILLAGER_INSUFFICIENT_COINS',
              `Insufficient coins: recruiting a villager costs ${evalResult.cost} Coins (current balance: ${economy.focusCoins}).`,
              {
                cost: evalResult.cost,
                balance: economy.focusCoins,
              }
            );
          default:
            throw new AppError(
              'CIV_INVALID_VILLAGER_ROLE',
              'RECRUIT_VILLAGER requires a valid villager role.'
            );
        }
      }

      const now = Date.now();
      const villager: Villager = {
        id: `vil_${now}_${Math.random().toString(36).slice(2, 8)}`,
        era: targetEra,
        role,
        recruitedAt: now,
        recruitedAtFocusMinutes: focusMinutesNow,
        graceStartedAtFocusMinutes: null,
        retiresAtFocusMinutes: null,
      };
      const nextVillagers = applyVillagerRecruitment(currentVillagers, villager);
      const nextTotalCrew = getTotalVillagerCount(
        nextVillagers,
        civilization.founderRole,
        civilization.founderRetired
      );
      const nextJobs = assignJobsFifo(
        existingJobs,
        nextTotalCrew,
        recruitEffectSummary.maxActiveJobs
      ).jobs;

      const nextCivilization: CivilizationState = {
        ...civilization,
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
        const roleCounts = getVillagerRoleCounts(
          nextVillagers,
          civilization.founderRole,
          civilization.founderRetired,
          focusMinutesNow,
          civilization.founderLifecycle
        );
        everCompletedCohort =
          roleCounts.elder >= 1 && roleCounts.crafter >= 1 && roleCounts.woodworker >= 1;
      }

      const nextBonuses = this.extractBonusesFromState(nextCivilization, focusMinutesNow);

      return {
        result: {
          villager,
          cost: evalResult.cost,
        },
        nextCivilization,
        deductCoins: evalResult.cost,
        awardCountersDelta: {
          villagersRecruited: 1,
          ...(everCompletedCohort ? { everCompletedCohort: true } : {}),
        },
        onCommitted: () => {
          this.latestCivilizationState = nextCivilization;
          this.latestCompletedFocusMinutes = focusMinutesNow;
          this.cachedBonuses = nextBonuses;
        },
      };
    });

    return {
      villager: tx.result.villager,
      civilizationState: tx.civilization,
      economy: tx.economy,
      cost: tx.result.cost,
    };
  }

  /**
   * Selects the permanent free Founder Villager once for this settlement.
   * Grants +1 free crew slot immediately (without consuming Rock Shelter capacity)
   * and activates any FIFO construction jobs if pending.
   */
  async selectFounder(payload: SelectFounderPayload): Promise<SelectFounderResponseData> {
    if (!payload || typeof payload !== 'object' || !isVillagerRole(payload.role)) {
      throw new AppError(
        'CIV_INVALID_FOUNDER_PAYLOAD',
        'SELECT_FOUNDER requires a valid villager role (elder | crafter | woodworker).',
        {
          role:
            payload && typeof payload === 'object'
              ? String((payload as { role?: unknown }).role)
              : '',
        }
      );
    }

    const role = payload.role;

    const tx = await this.storage.executeCivilizationTransaction<{
      founderRole: typeof role;
    }>(({ civilization, dailyStats }) => {
      if (civilization.founderRole && isVillagerRole(civilization.founderRole)) {
        throw new AppError(
          'CIV_FOUNDER_ALREADY_SELECTED',
          'Founder villager has already been selected.'
        );
      }

      const now = Date.now();
      const focusMinutesNow = calculateCompletedLifetimeFocusMinutes(dailyStats);
      const currentVillagers = civilization.villagers ?? [];
      const existingJobs = civilization.jobs ?? [];
      const nextTotalCrew = getTotalVillagerCount(
        currentVillagers,
        role,
        false
      );
      const nextJobs = assignJobsFifo(
        existingJobs,
        nextTotalCrew,
        getEffectiveMaxActiveJobs(civilization.buildings, existingJobs)
      ).jobs;

      const nextCivilization: CivilizationState = {
        ...civilization,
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

      const roleCounts = getVillagerRoleCounts(
        currentVillagers,
        role,
        false,
        focusMinutesNow,
        nextCivilization.founderLifecycle
      );
      const everCompletedCohort =
        roleCounts.elder >= 1 && roleCounts.crafter >= 1 && roleCounts.woodworker >= 1;

      const nextBonuses = this.extractBonusesFromState(nextCivilization, focusMinutesNow);

      return {
        result: { founderRole: role },
        nextCivilization,
        awardCountersDelta: {
          villagersRecruited: 1,
          ...(everCompletedCohort ? { everCompletedCohort: true } : {}),
        },
        onCommitted: () => {
          this.latestCivilizationState = nextCivilization;
          this.latestCompletedFocusMinutes = focusMinutesNow;
          this.cachedBonuses = nextBonuses;
        },
      };
    });

    return {
      founderRole: tx.result.founderRole,
      civilizationState: tx.civilization,
    };
  }

  /**
   * Evaluates current Era advance readiness from authoritative storage.
   * Returns feature switch flag, current/next Era, eligibility, coin fee, and checklist items.
   */
  async getEraAdvanceStatus(): Promise<EraAdvanceStatusResponseData> {
    const [civilization, economy, dailyStats] = await Promise.all([
      this.getCivilizationState(),
      this.storage.getEconomy(),
      this.storage.getDailyStats(),
    ]);

    const playerLevel = Math.min(
      economy.level ?? calculatePlayerLevel(economy.totalXP),
      calculatePlayerLevel(economy.totalXP)
    );
    const totalFocusMinutes = calculateCompletedLifetimeFocusMinutes(dailyStats);
    const landExpansions = Math.max(0, civilization.grid.chunks.length - INITIAL_CHUNK_COUNT);

    const inventoryRefundCoins = calculateInventoryRefundCoins(civilization.inventory);
    const refundedItemCount = countInventoryUnitsTotal(civilization.inventory);

    const evaluation = evaluateEraAdvance({
      era: civilization.era,
      buildings: civilization.buildings,
      villagers: civilization.villagers,
      jobs: civilization.jobs,
      founderRole: civilization.founderRole,
      founderRetired: civilization.founderRetired,
      landExpansions,
      playerLevel,
      totalFocusMinutes,
      coins: economy.focusCoins,
      inventoryRefundCoins,
    });

    const uncapped = this.isEraAdvanceUncapped();
    const cappedByRelease = !uncapped && this.isEraBeyondReleaseCap(evaluation.nextEra);

    return {
      enabled: this.isEraAdvanceEnabled(),
      currentEra: civilization.era,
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
  }

  /**
   * Atomically advances CivilizationState from `fromEra` to `targetEra` under StorageMutex.
   * - Respects ERA_ADVANCE_ENABLED kill-switch unless explicitly allowed in test/coordinator options.
   * - Evaluates canonical requirements inside the transaction critical section (counting 100% Inventory refund).
   * - Refunds 100% of Inventory Coins, clears `inventory[]` & `fq_build_draft`, and deducts `feeCoins`.
   */
  async advanceEra(payload: AdvanceEraPayload): Promise<AdvanceEraResponseData> {
    const tx = await this.storage.executeCivilizationTransaction<{
      previousEra: CivilizationEra;
      newEra: CivilizationEra;
      cost: number;
      inventoryRefundCoins: number;
      refundedItemCount: number;
    }>(({ economy, civilization, dailyStats }) => {
      if (!this.isEraAdvanceEnabled()) {
        throw new AppError(
          'ERA_ADVANCE_DISABLED',
          'Advancing to the next Era is not yet enabled in this version.'
        );
      }

      if (!payload || typeof payload !== 'object') {
        throw new AppError('ERA_TARGET_INVALID', 'Invalid target Era.');
      }

      if (typeof payload.fromEra !== 'string' || !isValidEra(payload.fromEra)) {
        throw new AppError(
          'ERA_FROM_MISMATCH',
          `Source Era mismatch (expected ${String(payload.fromEra)}, current: ${civilization.era}).`,
          { fromEra: String(payload.fromEra), currentEra: civilization.era }
        );
      }

      const expectedNext = getNextEra(payload.fromEra);
      if (
        typeof payload.targetEra !== 'string' ||
        !isValidEra(payload.targetEra) ||
        !expectedNext ||
        payload.targetEra !== expectedNext
      ) {
        throw new AppError(
          'ERA_TARGET_INVALID',
          `Invalid target Era ("${String(payload.targetEra)}").`,
          { targetEra: String(payload.targetEra) }
        );
      }

      if (!this.isEraAdvanceUncapped() && this.isEraBeyondReleaseCap(payload.targetEra)) {
        throw new AppError(
          'ERA_NOT_AVAILABLE_YET',
          `${payload.targetEra} is not available in this beta release yet.`,
          { targetEra: payload.targetEra, maxEra: RELEASE_MAX_ERA }
        );
      }

      if (
        civilization.era === payload.targetEra ||
        CIVILIZATION_ERAS.indexOf(civilization.era) >= CIVILIZATION_ERAS.indexOf(payload.targetEra)
      ) {
        throw new AppError(
          'ERA_ALREADY_ADVANCED',
          `Settlement has already advanced to ${civilization.era}.`,
          { currentEra: civilization.era }
        );
      }

      if (civilization.era !== payload.fromEra) {
        throw new AppError(
          'ERA_FROM_MISMATCH',
          `Source Era mismatch (expected ${payload.fromEra}, current: ${civilization.era}).`,
          { fromEra: payload.fromEra, currentEra: civilization.era }
        );
      }

      const playerLevel = Math.min(
        economy.level ?? calculatePlayerLevel(economy.totalXP),
        calculatePlayerLevel(economy.totalXP)
      );
      const totalFocusMinutes = calculateCompletedLifetimeFocusMinutes(dailyStats);
      const landExpansions = Math.max(0, civilization.grid.chunks.length - INITIAL_CHUNK_COUNT);
      const inventoryRefundCoins = calculateInventoryRefundCoins(civilization.inventory);
      const refundedItemCount = countInventoryUnitsTotal(civilization.inventory);

      const evaluation = evaluateEraAdvance({
        era: civilization.era,
        buildings: civilization.buildings,
        villagers: civilization.villagers,
        jobs: civilization.jobs,
        founderRole: civilization.founderRole,
        founderRetired: civilization.founderRetired,
        landExpansions,
        playerLevel,
        totalFocusMinutes,
        coins: economy.focusCoins,
        inventoryRefundCoins,
      });

      if (!evaluation.nextEra || evaluation.nextEra !== payload.targetEra) {
        throw new AppError(
          'ERA_TARGET_INVALID',
          `Invalid target Era ("${payload.targetEra}").`,
          { targetEra: payload.targetEra }
        );
      }

      if (!evaluation.eligible) {
        const unmet = evaluation.checks.filter((c) => !c.met);
        const unmetIds = unmet.map((c) => c.id);
        if (unmetIds.length === 1 && unmetIds[0] === 'fee_coins') {
          throw new AppError(
            'CIV_INSUFFICIENT_BUILDING_COINS',
            `Insufficient coins: advancing to ${evaluation.nextEra} costs ${evaluation.feeCoins} Coins (current balance: ${economy.focusCoins + inventoryRefundCoins}).`,
            {
              eraName: evaluation.nextEra,
              buildingName: evaluation.nextEra,
              cost: evaluation.feeCoins,
              balance: economy.focusCoins + inventoryRefundCoins,
            }
          );
        }
        throw new AppError(
          'ERA_REQUIREMENTS_NOT_MET',
          `Era advance requirements are not met yet (${unmetIds.length} remaining).`,
          {
            unmetCheckIds: unmetIds.join(','),
            missingCount: unmetIds.length,
          }
        );
      }

      const advancedCiv = applyEraAdvance(
        civilization,
        payload.fromEra,
        payload.targetEra,
        totalFocusMinutes
      );
      const nextCivilization: CivilizationState = {
        ...advancedCiv,
        schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
        inventory: [],
      };
      const nextBonuses = this.extractBonusesFromState(nextCivilization, totalFocusMinutes);

      return {
        result: {
          previousEra: civilization.era,
          newEra: nextCivilization.era,
          cost: evaluation.feeCoins,
          inventoryRefundCoins,
          refundedItemCount,
        },
        nextCivilization,
        refundCoins: inventoryRefundCoins,
        deductCoins: evaluation.feeCoins,
        keysToRemove: [STORAGE_KEYS.BUILD_DRAFT],
        skipAwardsEvaluation: true,
        onCommitted: () => {
          this.latestCivilizationState = nextCivilization;
          this.latestCompletedFocusMinutes = totalFocusMinutes;
          this.cachedBonuses = nextBonuses;
        },
      };
    });

    return {
      previousEra: tx.result.previousEra,
      newEra: tx.result.newEra,
      civilizationState: tx.civilization,
      economy: tx.economy,
      cost: tx.result.cost,
      inventoryRefundCoins: tx.result.inventoryRefundCoins,
      refundedItemCount: tx.result.refundedItemCount,
    };
  }
}

