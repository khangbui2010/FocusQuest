import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { AlertCircle, Hammer, X } from 'lucide-react';
import { CivilizationState } from '../../../core/civilization/civilizationState.ts';
import {
  BuildingDefinition,
  BuildingInstance,
  BuildDraftState,
  CivilizationEra,
  DraftBuildingGhost,
  DraftPathTile,
  PATH_ITEM_ID,
} from '../../../core/civilization/buildingTypes.ts';
import { getBuildingDefinition } from '../../../core/civilization/buildingCatalog.ts';
import {
  clearBuildDraft,
  countTotalDraftItems,
  getBuildBarInventoryItems,
  getDraftCrewSummary,
  getPathDraftSummary,
  pickInitialBuildBarSelection,
  pickNextBuildBarSelectionAfterPlace,
  readBuildDraft,
  reconcileBuildDraft,
  removeDraftPathsUnderFootprint,
  revalidateAllDraftGhosts,
  undoLastDraftPathStroke,
  writeBuildDraft,
} from '../../../core/civilization/buildDraft.ts';
import {
  RailTileNode,
  applyRailStroke,
  clearNeighborRailBits,
  getCardinalDir,
  getNextPathBrushEra,
  oppositePathBit,
  toPathCoordKey,
  toggleRailEdge,
  validatePathPlacementOnGrid,
} from '../../../core/civilization/pathRules.ts';
import { isPathEraUnlocked } from '../../../core/civilization/pathPricing.ts';
import { countInventoryUnitsTotal } from '../../../core/civilization/inventoryAndShop.ts';
import { GridCoordinate } from '../../../core/civilization/types.ts';
import { GridMap } from '../../../core/civilization/gridMap.ts';
import { getCivilizationEffectSummary } from '../../../core/civilization/civilizationBonusHelper.ts';
import {
  getClearingOrigins,
  getCrewSummary,
  getEraMatchedPlaceJobSpec,
  projectJobs,
} from '../../../core/civilization/jobs.ts';
import {
  AnyVillager,
  RetiredVillagerRecord,
  VILLAGE_DWELLING_DEFINITION_ID,
  findDwellingForEra,
  getEffectiveVillagersForDisplay,
} from '../../../core/civilization/villager.ts';
import { getLocalizedEraName } from '../../utils/buildingI18n.ts';
import { calculatePlayerLevel } from '../../../core/economy/levelSystem.ts';
import { PlayerEconomy } from '../../../types/economy.ts';
import {
  EraAdvanceStatusResponseData,
  FullSessionStateResponse,
} from '../../../types/messages.ts';
import { SessionSnapshot } from '../../../types/session.ts';
import { SkyState } from '../../../core/visuals/dayNightCycle.ts';
import {
  getCivilizationStateClient,
  purchaseBuildingsClient,
  confirmPlacementsClient,
  removePathsClient,
  updatePathConnectionsClient,
  removeBuildingClient,
  upgradeBuildingClient,
  upgradeBuildingToLevelClient,
  expandLandClient,
  recruitVillagerClient,
  cancelConstructionJobClient,
  selectFounderClient,
  getEraAdvanceStatusClient,
  advanceEraClient,
  sendExtensionMessage,
  onStorageChange,
} from '../../services/extensionClient.ts';
import { STORAGE_KEYS } from '../../../storage/storageKeys.ts';
import {
  AnyVillagerRole,
  VillagerRole,
  getVillagerRoleEra,
} from './spriteRegistry.ts';
import { CivilizationHeader } from './CivilizationHeader.tsx';
import { MapGridView } from './MapGridView.tsx';
import { BuildingCatalogPanel } from './BuildingCatalogPanel.tsx';
import { BuildingDetailsModal } from './BuildingDetailsModal.tsx';
import { ClearingChunkModal } from './ClearingChunkModal.tsx';
import { LandExpansionModal } from './LandExpansionModal.tsx';
import { FounderPickerModal } from './FounderPickerModal.tsx';
import { EraAdvanceModal } from './EraAdvanceModal.tsx';
import { HorizontalBuildBar } from './HorizontalBuildBar.tsx';
import { isTypingElementTarget, resolveBuildKeyAction } from './buildKeyboardController.ts';
import {
  computeLiveSessionElapsedFocusSeconds,
  isLiveFocusTicking,
} from './jobProjection.ts';
import {
  ActiveExpansionReveal,
  EXPANSION_ANIMATION_DURATION_MS,
  EXPANSION_IMPACT_MS,
  detectNewlyAddedChunks,
  prefersReducedMotion,
} from './expansionReveal.ts';
import {
  CameraReturnTarget,
  ExpansionFlowState,
  canCancelExpansionMode,
  canSelectExpansionSlot,
  isExpansionFlowActive,
  isManualCameraLocked,
  transitionExpansionFlow,
} from './expansionCamera.ts';
import {
  ActiveVillagerEntry,
  MAX_CONCURRENT_VILLAGER_ENTRIES,
  MapCameraViewportState,
  isCaveVisibleInViewport,
  resolveVillagerEntryPlan,
} from './villagerEntryAnimation.ts';
import {
  ActiveVillagerExit,
  MAX_CONCURRENT_VILLAGER_EXITS,
  computeVillagerExitPlan,
  resolveVillagerExitStartCell,
} from './villagerExitAnimation.ts';
import { getLocalizedVillagerRoleName } from '../../utils/buildingI18n.ts';
import { useTranslation } from '../../../i18n/I18nContext.tsx';
import {
  localizeErrorMessage,
  toUiErrorPayload,
  UiErrorPayload,
} from '../../../i18n/errorTranslator.ts';

export interface CivilizationTutorialSignals {
  readonly isCatalogOpen: boolean;
  readonly isShopBannerPlaceNowVisible: boolean;
  readonly isBuildBarOpen: boolean;
  readonly buildBarSelectedItemKey: string | null;
  readonly buildBarDraftCount: number;
  readonly inspectedBuildingDefId: string | null;
  readonly isFounderModalOpen: boolean;
  readonly isEraModalOpen: boolean;
}

export interface CivilizationScreenProps {
  lifetimeFocusMinutes?: number;
  session?: SessionSnapshot | null;
  initialCivState?: CivilizationState | null;
  initialBuildBarOpen?: boolean;
  initialBuildDraft?: BuildDraftState | null;
  refreshTrigger?: number;
  onStateMutated?: () => void | Promise<void>;
  skyState?: SkyState;
  shadowLevel?: import('../../../core/graphics/graphicsSettings.ts').ShadowEffectLevel;
  onShadowRenderDuration?: (
    durationMs: number,
    level: import('../../../core/graphics/graphicsSettings.ts').ShadowEffectLevel
  ) => void;
  onShadowUpdateMetrics?: (
    metrics: import('../../../core/graphics/graphicsSettings.ts').ShadowUpdateMetrics
  ) => void;
  mapAtmosphereLevel?: import('../../../core/graphics/graphicsSettings.ts').MapAtmosphereEffectLevel;
  onMapAtmosphereFrameRendered?: (durationMs: number, atMs: number) => void;
  onMapAtmosphereBackendChange?: (
    backend: import('../../../core/graphics/shader/mapAtmospherePerformanceMonitor.ts').MapAtmosphereBackendKind
  ) => void;
  buildingAnimationLevel?: import('../../../core/graphics/graphicsSettings.ts').BuildingAnimationEffectLevel;
  onBuildingAnimationTick?: (durationMs: number, atMs: number, activeCount: number) => void;
  isMapVisible?: boolean;
  onTutorialSignalsChange?: (signals: CivilizationTutorialSignals) => void;
  closeModalsSignal?: number;
}

const DEFAULT_ECONOMY: PlayerEconomy = {
  focusCoins: 0,
  totalXP: 0,
  level: 1,
};

export const CivilizationScreen: React.FC<CivilizationScreenProps> = ({
  lifetimeFocusMinutes,
  session: propSession,
  initialCivState,
  initialBuildBarOpen = false,
  initialBuildDraft = null,
  refreshTrigger = 0,
  onStateMutated,
  skyState,
  shadowLevel = 'full',
  onShadowRenderDuration,
  onShadowUpdateMetrics,
  mapAtmosphereLevel = 'full',
  onMapAtmosphereFrameRendered,
  onMapAtmosphereBackendChange,
  buildingAnimationLevel = 'full',
  onBuildingAnimationTick,
  isMapVisible = true,
  onTutorialSignalsChange,
  closeModalsSignal = 0,
}) => {
  const { locale, t } = useTranslation();
  const [civState, setCivState] = useState<CivilizationState | null>(initialCivState ?? null);
  const [economy, setEconomy] = useState<PlayerEconomy>(DEFAULT_ECONOMY);
  const [fetchedLifetimeMinutes, setFetchedLifetimeMinutes] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(initialCivState ? false : true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isPurchasing, setIsPurchasing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<UiErrorPayload | null>(null);

  const [isCatalogOpen, setIsCatalogOpen] = useState<boolean>(false);
  const [flowState, setFlowState] = useState<ExpansionFlowState>('NORMAL');
  const [isCinematicAnimating, setIsCinematicAnimating] = useState<boolean>(false);
  const [selectedExpansionOrigin, setSelectedExpansionOrigin] = useState<GridCoordinate | null>(
    null
  );
  const [isBuildBarOpen, setIsBuildBarOpen] = useState<boolean>(initialBuildBarOpen);
  const [buildDraft, setBuildDraft] = useState<BuildDraftState | null>(initialBuildDraft);
  const [selectedGhostId, setSelectedGhostId] = useState<string | null>(null);
  const [isPathEraserActive, setIsPathEraserActive] = useState<boolean>(false);
  const [isPathUnlinkActive, setIsPathUnlinkActive] = useState<boolean>(false);
  const [serverConflictingGhostIds, setServerConflictingGhostIds] = useState<readonly string[]>([]);
  const [reconcileDroppedCount, setReconcileDroppedCount] = useState<number>(0);
  const [inspectedBuilding, setInspectedBuilding] = useState<BuildingInstance | null>(null);
  const [inspectedClearingJobId, setInspectedClearingJobId] = useState<string | null>(null);
  const [sessionSnapshot, setSessionSnapshot] = useState<SessionSnapshot | null>(
    propSession ?? null
  );
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const [upgradeModalError, setUpgradeModalError] = useState<UiErrorPayload | null>(null);
  const [upgradeSuccessLevel, setUpgradeSuccessLevel] = useState<number | null>(null);
  const [upgradeSuccessRange, setUpgradeSuccessRange] = useState<{
    readonly fromLevel: number;
    readonly targetLevel: number;
  } | null>(null);
  const [recruitModalError, setRecruitModalError] = useState<UiErrorPayload | null>(null);
  const [recruitSuccessRole, setRecruitSuccessRole] = useState<AnyVillagerRole | null>(null);
  const [founderModalError, setFounderModalError] = useState<UiErrorPayload | null>(null);
  const [eraAdvanceStatus, setEraAdvanceStatus] =
    useState<EraAdvanceStatusResponseData | null>(null);
  const [isEraModalOpen, setIsEraModalOpen] = useState<boolean>(false);
  const [eraModalError, setEraModalError] = useState<UiErrorPayload | null>(null);
  const [eraAdvanceSuccessEra, setEraAdvanceSuccessEra] = useState<CivilizationEra | null>(null);
  const [eraAdvancePaidCoins, setEraAdvancePaidCoins] = useState<number | null>(null);
  const [eraAdvanceRefundedCoins, setEraAdvanceRefundedCoins] = useState<number | null>(null);
  const [eraAdvanceRefundedCount, setEraAdvanceRefundedCount] = useState<number | null>(null);
  const [activeExpansionReveal, setActiveExpansionReveal] =
    useState<ActiveExpansionReveal | null>(null);
  const [unrevealedChunkOrigin, setUnrevealedChunkOrigin] = useState<GridCoordinate | null>(null);
  const [expansionAnnouncement, setExpansionAnnouncement] = useState<string>('');
  const [activeVillagerEntries, setActiveVillagerEntries] = useState<
    readonly ActiveVillagerEntry[]
  >([]);
  const [activeVillagerExits, setActiveVillagerExits] = useState<
    readonly ActiveVillagerExit[]
  >([]);
  const [retirementBannerRecords, setRetirementBannerRecords] = useState<
    readonly RetiredVillagerRecord[]
  >([]);
  const [isShopBannerPlaceNowVisible, setIsShopBannerPlaceNowVisible] = useState<boolean>(false);

  const isMountedRef = useRef<boolean>(true);
  const flowStateRef = useRef<ExpansionFlowState>('NORMAL');
  const isCinematicAnimatingRef = useRef<boolean>(false);
  const returnTargetRef = useRef<CameraReturnTarget>('NORMAL');
  const isConfirmInFlightRef = useRef<boolean>(false);
  const isEraAdvanceInFlightRef = useRef<boolean>(false);
  const isBuildConfirmInFlightRef = useRef<boolean>(false);
  const knownChunkOriginsRef = useRef<GridCoordinate[] | null>(null);
  const seenRetirementIdsRef = useRef<Set<string> | null>(null);
  const revealSequenceIdRef = useRef<number>(0);
  const impactTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftPersistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasHydratedDraftRef = useRef<boolean>(initialBuildDraft !== null);
  const pendingPersistDraftRef = useRef<BuildDraftState | null | undefined>(undefined);
  const ghostSeqRef = useRef<number>(0);
  const villagerEntryTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const villagerExitTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const mapCameraStateRef = useRef<MapCameraViewportState | null>(null);

  const updateFlowState = useCallback((next: ExpansionFlowState) => {
    const validated = transitionExpansionFlow(flowStateRef.current, next);
    flowStateRef.current = validated;
    setFlowState(validated);
    return validated;
  }, []);

  const clearRevealTimers = useCallback(() => {
    if (impactTimerRef.current !== null) {
      clearTimeout(impactTimerRef.current);
      impactTimerRef.current = null;
    }
    if (completeTimerRef.current !== null) {
      clearTimeout(completeTimerRef.current);
      completeTimerRef.current = null;
    }
  }, []);

  const clearVillagerEntryTimers = useCallback(() => {
    for (const timer of villagerEntryTimersRef.current.values()) {
      clearTimeout(timer);
    }
    villagerEntryTimersRef.current.clear();
  }, []);

  const clearVillagerExitTimers = useCallback(() => {
    for (const timer of villagerExitTimersRef.current.values()) {
      clearTimeout(timer);
    }
    villagerExitTimersRef.current.clear();
  }, []);

  const handleVillagerEntryComplete = useCallback((villagerId: string) => {
    const existingTimer = villagerEntryTimersRef.current.get(villagerId);
    if (existingTimer !== undefined) {
      clearTimeout(existingTimer);
      villagerEntryTimersRef.current.delete(villagerId);
    }
    if (!isMountedRef.current) return;
    setActiveVillagerEntries((prev) => prev.filter((e) => e.villager.id !== villagerId));
  }, []);

  const handleVillagerExitComplete = useCallback((villagerId: string) => {
    const existingTimer = villagerExitTimersRef.current.get(villagerId);
    if (existingTimer !== undefined) {
      clearTimeout(existingTimer);
      villagerExitTimersRef.current.delete(villagerId);
    }
    if (!isMountedRef.current) return;
    setActiveVillagerExits((prev) => prev.filter((e) => e.record.id !== villagerId));
  }, []);

  const enqueueVillagerCaveEntry = useCallback(
    (villager: AnyVillager, nextCivState: CivilizationState) => {
      if (prefersReducedMotion()) return;
      if (typeof document !== 'undefined' && document.hidden) return;

      const cam = mapCameraStateRef.current;
      const gridMap = GridMap.fromSnapshot(nextCivState.grid);
      const roleEra = getVillagerRoleEra(villager.role);
      if (roleEra === 'STONE_AGE') {
        const cave = findDwellingForEra(nextCivState.buildings, 'STONE_AGE', nextCivState.jobs);
        if (!cave) return;
        if (cam && !isCaveVisibleInViewport({ cave, ...cam })) {
          return;
        }
      }

      const plan = resolveVillagerEntryPlan({
        roleEra,
        buildings: nextCivState.buildings,
        jobs: nextCivState.jobs,
        gridMap,
        camera: cam,
      });

      if (!plan) return;

      const prevTimer = villagerEntryTimersRef.current.get(villager.id);
      if (prevTimer !== undefined) {
        clearTimeout(prevTimer);
        villagerEntryTimersRef.current.delete(villager.id);
      }

      const entry: ActiveVillagerEntry = {
        villager,
        plan,
        startedAt: Date.now(),
      };

      setActiveVillagerEntries((prev) => {
        const filtered = prev.filter((e) => e.villager.id !== villager.id);
        const appended = [...filtered, entry];
        if (appended.length <= MAX_CONCURRENT_VILLAGER_ENTRIES) {
          return appended;
        }
        const overflow = appended.length - MAX_CONCURRENT_VILLAGER_ENTRIES;
        const dropped = appended.slice(0, overflow);
        for (const item of dropped) {
          const tId = villagerEntryTimersRef.current.get(item.villager.id);
          if (tId !== undefined) {
            clearTimeout(tId);
            villagerEntryTimersRef.current.delete(item.villager.id);
          }
        }
        return appended.slice(overflow);
      });

      const timer = setTimeout(() => {
        villagerEntryTimersRef.current.delete(villager.id);
        if (!isMountedRef.current) return;
        setActiveVillagerEntries((prev) => prev.filter((e) => e.villager.id !== villager.id));
      }, plan.totalDurationMs + 32);

      villagerEntryTimersRef.current.set(villager.id, timer);
    },
    []
  );

  const enqueueVillagerExit = useCallback(
    (record: RetiredVillagerRecord, nextCivState: CivilizationState) => {
      if (prefersReducedMotion()) return;
      if (typeof document !== 'undefined' && document.hidden) return;

      const gridMap = GridMap.fromSnapshot(nextCivState.grid);
      const preferredStart = resolveVillagerExitStartCell(
        nextCivState.buildings,
        nextCivState.jobs,
        record.role
      );
      const plan = computeVillagerExitPlan({
        record,
        startCell: preferredStart,
        buildings: nextCivState.buildings,
        gridMap,
      });

      const prevTimer = villagerExitTimersRef.current.get(record.id);
      if (prevTimer !== undefined) {
        clearTimeout(prevTimer);
        villagerExitTimersRef.current.delete(record.id);
      }

      const exitItem: ActiveVillagerExit = {
        record,
        plan,
        startedAt: Date.now(),
      };

      setActiveVillagerExits((prev) => {
        const filtered = prev.filter((e) => e.record.id !== record.id);
        const appended = [...filtered, exitItem];
        if (appended.length <= MAX_CONCURRENT_VILLAGER_EXITS) {
          return appended;
        }
        const overflow = appended.length - MAX_CONCURRENT_VILLAGER_EXITS;
        const dropped = appended.slice(0, overflow);
        for (const item of dropped) {
          const tId = villagerExitTimersRef.current.get(item.record.id);
          if (tId !== undefined) {
            clearTimeout(tId);
            villagerExitTimersRef.current.delete(item.record.id);
          }
        }
        return appended.slice(overflow);
      });

      const timer = setTimeout(() => {
        villagerExitTimersRef.current.delete(record.id);
        if (!isMountedRef.current) return;
        setActiveVillagerExits((prev) => prev.filter((e) => e.record.id !== record.id));
      }, plan.totalDurationMs + 32);

      villagerExitTimersRef.current.set(record.id, timer);
    },
    []
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearRevealTimers();
      clearVillagerEntryTimers();
      clearVillagerExitTimers();
      if (draftPersistTimerRef.current !== null) {
        clearTimeout(draftPersistTimerRef.current);
        draftPersistTimerRef.current = null;
      }
      if (pendingPersistDraftRef.current !== undefined) {
        const toFlush = pendingPersistDraftRef.current;
        pendingPersistDraftRef.current = undefined;
        if (
          toFlush &&
          (toFlush.ghosts.length > 0 ||
            (toFlush.draftPaths?.length ?? 0) > 0 ||
            Boolean(toFlush.selectedItemKey))
        ) {
          void writeBuildDraft(toFlush);
        } else {
          void clearBuildDraft();
        }
      }
    };
  }, [clearRevealTimers, clearVillagerEntryTimers, clearVillagerExitTimers]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => {
      if (document.hidden) {
        clearVillagerEntryTimers();
        clearVillagerExitTimers();
        setActiveVillagerEntries([]);
        setActiveVillagerExits([]);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [clearVillagerEntryTimers, clearVillagerExitTimers]);

  // Post-commit retirement diff detector: never triggers toast/exit animations on initial hydrate
  useEffect(() => {
    if (!civState) return;
    const records = civState.recentRetirements ?? [];
    if (seenRetirementIdsRef.current === null) {
      seenRetirementIdsRef.current = new Set(
        records.map((r) => `${r.id}:${r.retiredAtFocusMinutes}`)
      );
      return;
    }

    const unseen = records.filter(
      (r) => !seenRetirementIdsRef.current!.has(`${r.id}:${r.retiredAtFocusMinutes}`)
    );
    if (unseen.length === 0) return;
    for (const r of unseen) {
      seenRetirementIdsRef.current.add(`${r.id}:${r.retiredAtFocusMinutes}`);
      enqueueVillagerExit(r, civState);
    }
    setRetirementBannerRecords((prev) => [...prev, ...unseen].slice(-6));
  }, [civState, enqueueVillagerExit]);

  // Post-commit chunk-set diff detector: never fires on initial hydrate, drives CHOPPING -> TERRAIN_UPDATING -> CAMERA_RETURNING
  useEffect(() => {
    if (!civState) return;
    const currentChunks = civState.grid.chunks;
    if (knownChunkOriginsRef.current === null) {
      knownChunkOriginsRef.current = currentChunks.map((c) => ({ ...c.origin }));
      return;
    }

    const added = detectNewlyAddedChunks(knownChunkOriginsRef.current, currentChunks);
    knownChunkOriginsRef.current = currentChunks.map((c) => ({ ...c.origin }));
    if (added.length === 0) return;

    const latestOrigin = added[added.length - 1];
    setExpansionAnnouncement(
      t('civ.expand.ariaAnnouncement', { x: latestOrigin.x, y: latestOrigin.y })
    );

    const isDrivenByActiveExpansion =
      flowStateRef.current === 'CINEMATIC_MOVING' || flowStateRef.current === 'CHOPPING';

    clearRevealTimers();
    const reduced = prefersReducedMotion();
    if (reduced) {
      setActiveExpansionReveal(null);
      setUnrevealedChunkOrigin(null);
      if (isDrivenByActiveExpansion) {
        updateFlowState('CHOPPING');
        updateFlowState('TERRAIN_UPDATING');
        returnTargetRef.current = 'NORMAL';
        setSelectedExpansionOrigin(null);
        updateFlowState('CAMERA_RETURNING');
      }
      return;
    }

    if (isDrivenByActiveExpansion) {
      updateFlowState('CHOPPING');
    }

    const seqId = ++revealSequenceIdRef.current;
    setActiveExpansionReveal({
      id: seqId,
      origin: latestOrigin,
      startedAt: Date.now(),
      reducedMotion: false,
    });
    setUnrevealedChunkOrigin(latestOrigin);

    impactTimerRef.current = setTimeout(() => {
      impactTimerRef.current = null;
      if (!isMountedRef.current || revealSequenceIdRef.current !== seqId) return;
      setUnrevealedChunkOrigin((prev) =>
        prev && prev.x === latestOrigin.x && prev.y === latestOrigin.y ? null : prev
      );
      if (flowStateRef.current === 'CHOPPING') {
        updateFlowState('TERRAIN_UPDATING');
      }
    }, EXPANSION_IMPACT_MS);

    completeTimerRef.current = setTimeout(() => {
      completeTimerRef.current = null;
      if (!isMountedRef.current || revealSequenceIdRef.current !== seqId) return;
      setActiveExpansionReveal((prev) => (prev && prev.id === seqId ? null : prev));
      setUnrevealedChunkOrigin((prev) =>
        prev && prev.x === latestOrigin.x && prev.y === latestOrigin.y ? null : prev
      );
      if (
        flowStateRef.current === 'CHOPPING' ||
        flowStateRef.current === 'TERRAIN_UPDATING'
      ) {
        if (flowStateRef.current === 'CHOPPING') {
          updateFlowState('TERRAIN_UPDATING');
        }
        returnTargetRef.current = 'NORMAL';
        setSelectedExpansionOrigin(null);
        updateFlowState('CAMERA_RETURNING');
      }
    }, EXPANSION_ANIMATION_DURATION_MS);
  }, [civState, clearRevealTimers, t, updateFlowState]);

  const refreshEraAdvanceStatus = useCallback(async () => {
    try {
      const eraRes = await getEraAdvanceStatusClient();
      if (!isMountedRef.current) return;
      if (eraRes.success && eraRes.data) {
        setEraAdvanceStatus(eraRes.data);
      }
    } catch {
      // Non-blocking status refresh
    }
  }, []);

  const loadCivilizationData = useCallback(async () => {
    try {
      const [civRes, sessionRes, eraRes] = await Promise.all([
        getCivilizationStateClient(),
        sendExtensionMessage<FullSessionStateResponse>({ action: 'GET_SESSION_STATE' }),
        getEraAdvanceStatusClient().catch(() => null),
      ]);
      if (!isMountedRef.current) return;

      if (civRes.success && civRes.data) {
        setCivState(civRes.data);
      } else if (!civRes.success && (civRes.error || civRes.errorCode)) {
        setErrorMsg({
          message: civRes.error,
          code: civRes.errorCode ?? 'CIV_LOAD_FAILED',
          params: civRes.errorParams,
        });
      }

      if (sessionRes.success && sessionRes.data) {
        setSessionSnapshot(sessionRes.data.currentSession ?? null);
        setNowTickMs(Date.now());
        if (sessionRes.data.economy) {
          setEconomy(sessionRes.data.economy);
        }
        const lifetime =
          sessionRes.data.lifetimeFocusMinutes ??
          sessionRes.data.todayStats?.completedFocusMinutes ??
          0;
        setFetchedLifetimeMinutes(lifetime);
      }

      if (eraRes && eraRes.success && eraRes.data) {
        setEraAdvanceStatus(eraRes.data);
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setErrorMsg(toUiErrorPayload(err, 'CIV_LOAD_FAILED', 'Failed to load civilization state.'));
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (propSession !== undefined) {
      setSessionSnapshot(propSession);
      setNowTickMs(Date.now());
    }
  }, [propSession]);

  useEffect(() => {
    loadCivilizationData();
    const unsubscribe = onStorageChange((changedKeys) => {
      if (
        changedKeys.length > 0 &&
        changedKeys.every(
          (k) => k === STORAGE_KEYS.BUILD_DRAFT || k === STORAGE_KEYS.SKY_CLOCK
        )
      ) {
        return;
      }
      loadCivilizationData();
    });
    return unsubscribe;
  }, [loadCivilizationData]);

  // P7.8b: Hydrate `fq_build_draft` once civState loads & continuously reconcile against authoritative inventory/grid/Era
  useEffect(() => {
    if (!civState) return;
    if (!hasHydratedDraftRef.current) {
      hasHydratedDraftRef.current = true;
      void readBuildDraft(civState.era).then((stored) => {
        if (!isMountedRef.current) return;
        const { draft: reconciled, droppedCount } = reconcileBuildDraft(stored, civState);
        setBuildDraft(reconciled);
        if (droppedCount > 0) {
          setReconcileDroppedCount(droppedCount);
          if (reconciled) {
            void writeBuildDraft(reconciled);
          } else {
            void clearBuildDraft();
          }
        }
      });
      return;
    }

    setBuildDraft((prev) => {
      if (!prev) return prev;
      const { draft: reconciled, droppedCount } = reconcileBuildDraft(prev, civState);
      if (droppedCount > 0) {
        setReconcileDroppedCount(droppedCount);
      }
      if (reconciled === null && prev !== null) {
        pendingPersistDraftRef.current = null;
        void clearBuildDraft();
      } else if (reconciled && reconciled !== prev && droppedCount > 0) {
        pendingPersistDraftRef.current = reconciled;
        void writeBuildDraft(reconciled);
      }
      return reconciled;
    });
  }, [civState]);

  useEffect(() => {
    if (refreshTrigger > 0) {
      void loadCivilizationData();
    }
  }, [refreshTrigger, loadCivilizationData]);

  // Pure UI 1s live countdown tick while a Focus session is actively RUNNING in Focus phase (zero storage writes)
  useEffect(() => {
    if (!isLiveFocusTicking(sessionSnapshot)) {
      return;
    }
    setNowTickMs(Date.now());
    const timer = setInterval(() => {
      setNowTickMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [sessionSnapshot]);

  const handleCloseExpansionModal = useCallback(() => {
    if (
      isSubmitting ||
      isConfirmInFlightRef.current ||
      flowStateRef.current !== 'CINEMATIC_MOVING' ||
      isCinematicAnimatingRef.current
    ) {
      return;
    }
    returnTargetRef.current = 'EXPANSION_SELECTING';
    setSelectedExpansionOrigin(null);
    updateFlowState('CAMERA_RETURNING');
  }, [isSubmitting, updateFlowState]);

  const handleCancelExpansionMode = useCallback(() => {
    if (isSubmitting || !canCancelExpansionMode(flowStateRef.current)) return;
    returnTargetRef.current = 'NORMAL';
    setSelectedExpansionOrigin(null);
    isCinematicAnimatingRef.current = false;
    setIsCinematicAnimating(false);
    updateFlowState('CAMERA_RETURNING');
  }, [isSubmitting, updateFlowState]);

  const scheduleBuildDraftPersist = useCallback((nextDraft: BuildDraftState | null, immediate = false) => {
    if (draftPersistTimerRef.current !== null) {
      clearTimeout(draftPersistTimerRef.current);
      draftPersistTimerRef.current = null;
    }
    const flush = () => {
      pendingPersistDraftRef.current = undefined;
      if (
        nextDraft &&
        (nextDraft.ghosts.length > 0 ||
          (nextDraft.draftPaths?.length ?? 0) > 0 ||
          Boolean(nextDraft.selectedItemKey))
      ) {
        void writeBuildDraft(nextDraft);
      } else {
        void clearBuildDraft();
      }
    };
    if (immediate) {
      flush();
      return;
    }
    pendingPersistDraftRef.current = nextDraft;
    draftPersistTimerRef.current = setTimeout(() => {
      draftPersistTimerRef.current = null;
      flush();
    }, 150);
  }, []);

  const effectiveLifetimeFocusMinutes =
    fetchedLifetimeMinutes ?? lifetimeFocusMinutes ?? 0;

  const liveFocusSeconds = useMemo(
    () => computeLiveSessionElapsedFocusSeconds(sessionSnapshot, nowTickMs),
    [sessionSnapshot, nowTickMs]
  );

  const projectedCivState = useMemo(() => {
    if (!civState) return null;
    const scheduleOpts =
      sessionSnapshot &&
      (sessionSnapshot.assignedJobIds !== undefined ||
        sessionSnapshot.autoContinueJobs !== undefined)
        ? {
            priorityJobIds: sessionSnapshot.assignedJobIds,
            autoContinue: sessionSnapshot.autoContinueJobs,
          }
        : undefined;
    return projectJobs(civState, liveFocusSeconds, scheduleOpts);
  }, [civState, liveFocusSeconds, sessionSnapshot]);

  const crewSummary = useMemo(
    () =>
      getCrewSummary(
        projectedCivState?.jobs ?? civState?.jobs,
        civState?.villagers,
        civState?.founderRole,
        civState?.founderRetired
      ),
    [projectedCivState, civState]
  );

  const liveInspectedBuilding = useMemo(() => {
    if (!inspectedBuilding || !civState) return null;
    return civState.buildings.find((b) => b.id === inspectedBuilding.id) ?? null;
  }, [inspectedBuilding, civState]);

  const inspectedClearingJob = useMemo(() => {
    if (!inspectedClearingJobId) return null;
    const jobList = projectedCivState?.jobs ?? civState?.jobs ?? [];
    return (
      jobList.find((job) => job.id === inspectedClearingJobId && job.kind === 'expand') ?? null
    );
  }, [inspectedClearingJobId, projectedCivState, civState]);

  const effectSummary = useMemo(() => {
    if (!civState) return null;
    return getCivilizationEffectSummary({
      ...civState,
      completedFocusMinutes: effectiveLifetimeFocusMinutes,
    });
  }, [civState, effectiveLifetimeFocusMinutes]);
  const activeBonusRate = effectSummary?.coinBonus ?? 0;

  const lowVillagerAlertKind = useMemo(() => {
    if (!civState || !civState.founderRole) return null;
    if (crewSummary.totalCrew === 0) return 'zero' as const;
    const effective = getEffectiveVillagersForDisplay(
      civState.villagers,
      civState.founderRole,
      civState.founderRetired,
      civState.founderLifecycle
    );
    const nonRetiringCount = effective.filter(
      (v) =>
        !(
          typeof v.retiresAtFocusMinutes === 'number' &&
          Number.isFinite(v.retiresAtFocusMinutes)
        )
    ).length;
    if (nonRetiringCount === 0) return 'retiring' as const;
    if (crewSummary.totalCrew <= 1) return 'low' as const;
    return null;
  }, [civState, crewSummary.totalCrew]);

  const dwellingBuildingForAlert = useMemo(() => {
    if (!civState) return null;
    return (
      civState.buildings.find(
        (b) =>
          b.definitionId === VILLAGE_DWELLING_DEFINITION_ID ||
          b.definitionId === 'stone_age_study_cave'
      ) ?? null
    );
  }, [civState]);

  const playerLevel = useMemo(
    () =>
      Math.min(
        economy.level ?? calculatePlayerLevel(economy.totalXP),
        calculatePlayerLevel(economy.totalXP)
      ),
    [economy.level, economy.totalXP]
  );

  const chunksCount = civState
    ? civState.grid.chunks.length +
      getClearingOrigins(projectedCivState?.jobs ?? civState.jobs).length
    : 0;
  const isExpansionMode = isExpansionFlowActive(flowState);
  const isExpansionLocked = isManualCameraLocked(flowState) || isSubmitting;
  const canCancelExpansion = canCancelExpansionMode(flowState) && !isSubmitting;

  const totalInventoryUnits = useMemo(
    () => countInventoryUnitsTotal(civState?.inventory),
    [civState?.inventory]
  );

  const buildBarItems = useMemo(() => {
    if (!civState) return [];
    return getBuildBarInventoryItems(civState, buildDraft?.ghosts);
  }, [civState, buildDraft?.ghosts]);

  const selectedBuildItemKey = isBuildBarOpen ? (buildDraft?.selectedItemKey ?? null) : null;
  const selectedBuildDef = useMemo(() => {
    if (!selectedBuildItemKey || selectedBuildItemKey === PATH_ITEM_ID) return null;
    const item = buildBarItems.find((entry) => entry.definition.id === selectedBuildItemKey);
    if (!item || item.remainingCount <= 0 || item.isCrewInsufficient) return null;
    return item.definition;
  }, [selectedBuildItemKey, buildBarItems]);

  const draftGhosts = useMemo(
    () => buildDraft?.ghosts ?? [],
    [buildDraft?.ghosts]
  );

  const draftPaths = useMemo(
    () => buildDraft?.draftPaths ?? [],
    [buildDraft?.draftPaths]
  );

  const pathDraftSummary = useMemo(() => {
    if (!civState) {
      return {
        totalInventory: 0,
        draftCount: 0,
        remainingCount: 0,
        nextBrushEra: 'BRONZE_AGE' as CivilizationEra,
      };
    }
    return getPathDraftSummary(civState, draftPaths);
  }, [civState, draftPaths]);

  const isPathUnlocked = useMemo(
    () => Boolean(civState && isPathEraUnlocked(civState.era)),
    [civState]
  );

  const isPathBrushActive = Boolean(
    isBuildBarOpen &&
      !isPathEraserActive &&
      !isPathUnlinkActive &&
      selectedBuildItemKey === PATH_ITEM_ID &&
      isPathUnlocked &&
      pathDraftSummary.remainingCount > 0
  );

  const totalDraftCount = draftGhosts.length + draftPaths.length;

  const draftCrewSummary = useMemo(() => {
    if (!civState) return { totalCrew: 0, usedCrew: 0, availableCrew: 0 };
    return getDraftCrewSummary(civState, draftGhosts);
  }, [civState, draftGhosts]);

  const draftValidation = useMemo(() => {
    if (!civState || draftGhosts.length === 0) {
      return { conflictingGhostIds: [] as string[], crewInsufficient: false };
    }
    return revalidateAllDraftGhosts(civState, draftGhosts);
  }, [civState, draftGhosts]);

  const mergedConflictingGhostIds = useMemo(() => {
    if (serverConflictingGhostIds.length === 0) return draftValidation.conflictingGhostIds;
    const set = new Set([...draftValidation.conflictingGhostIds, ...serverConflictingGhostIds]);
    return Array.from(set);
  }, [draftValidation.conflictingGhostIds, serverConflictingGhostIds]);

  const requiredCrewMinForDraft = useMemo(() => {
    if (!civState || draftGhosts.length === 0) return 0;
    let maxCrew = 0;
    for (const g of draftGhosts) {
      const def = getBuildingDefinition(g.definitionId);
      if (!def) continue;
      const spec = getEraMatchedPlaceJobSpec(def, civState.era);
      if (spec.crewRequired > maxCrew) maxCrew = spec.crewRequired;
    }
    return maxCrew;
  }, [civState, draftGhosts]);

  const isFounderModalOpen = Boolean(!isLoading && civState && !civState.founderRole);

  useEffect(() => {
    onTutorialSignalsChange?.({
      isCatalogOpen,
      isShopBannerPlaceNowVisible,
      isBuildBarOpen: Boolean(isBuildBarOpen && !isLoading && civState && !isExpansionMode),
      buildBarSelectedItemKey: selectedBuildItemKey,
      buildBarDraftCount: totalDraftCount,
      inspectedBuildingDefId: liveInspectedBuilding?.definitionId ?? null,
      isFounderModalOpen,
      isEraModalOpen,
    });
  }, [
    onTutorialSignalsChange,
    isCatalogOpen,
    isShopBannerPlaceNowVisible,
    isBuildBarOpen,
    isLoading,
    civState,
    isExpansionMode,
    selectedBuildItemKey,
    totalDraftCount,
    liveInspectedBuilding?.definitionId,
    isFounderModalOpen,
    isEraModalOpen,
  ]);

  const prevCloseModalsSignalRef = useRef<number>(closeModalsSignal);
  useEffect(() => {
    if (closeModalsSignal !== prevCloseModalsSignalRef.current) {
      prevCloseModalsSignalRef.current = closeModalsSignal;
      setIsCatalogOpen(false);
      setInspectedBuilding(null);
      setInspectedClearingJobId(null);
      setIsBuildBarOpen(false);
      setIsEraModalOpen(false);
    }
  }, [closeModalsSignal]);

  const handleOpenCatalog = () => {
    if (isManualCameraLocked(flowStateRef.current) || isSubmitting) return;
    setErrorMsg(null);
    if (flowStateRef.current === 'EXPANSION_SELECTING') {
      updateFlowState('NORMAL');
    }
    setSelectedExpansionOrigin(null);
    setInspectedBuilding(null);
    setInspectedClearingJobId(null);
    setIsBuildBarOpen(false);
    setIsPathEraserActive(false);
    setIsPathUnlinkActive(false);
    setIsCatalogOpen(true);
  };

  const handleOpenBuildBar = useCallback(
    (preferredDefId?: string) => {
      if (!civState || isManualCameraLocked(flowStateRef.current) || isSubmitting) return;
      setErrorMsg(null);
      setIsCatalogOpen(false);
      setInspectedBuilding(null);
      setInspectedClearingJobId(null);
      setSelectedGhostId(null);
      setIsPathEraserActive(false);
      setIsPathUnlinkActive(false);
      setServerConflictingGhostIds([]);
      setReconcileDroppedCount(0);
      if (flowStateRef.current === 'EXPANSION_SELECTING') {
        updateFlowState('NORMAL');
      }
      setSelectedExpansionOrigin(null);

      const currentGhosts = buildDraft?.ghosts ?? [];
      const currentDraftPaths = buildDraft?.draftPaths ?? [];
      const currentItems = getBuildBarInventoryItems(civState, currentGhosts);
      const currentPathSummary = getPathDraftSummary(civState, currentDraftPaths);
      const nextSelected = pickInitialBuildBarSelection(
        currentItems,
        preferredDefId ?? buildDraft?.selectedItemKey ?? null,
        isPathEraUnlocked(civState.era) ? currentPathSummary.remainingCount : 0
      );

      if (currentGhosts.length > 0 || currentDraftPaths.length > 0 || nextSelected !== null) {
        const nextDraft: BuildDraftState = {
          schemaVersion: 1,
          era: civState.era,
          selectedItemKey: nextSelected,
          ghosts: currentGhosts,
          ...(currentDraftPaths.length > 0 ? { draftPaths: currentDraftPaths } : {}),
          updatedAt: Date.now(),
        };
        setBuildDraft(nextDraft);
        scheduleBuildDraftPersist(nextDraft);
      }
      setIsBuildBarOpen(true);
    },
    [civState, buildDraft, isSubmitting, scheduleBuildDraftPersist, updateFlowState]
  );

  const handleCloseBuildBar = useCallback(() => {
    setIsBuildBarOpen(false);
    setSelectedGhostId(null);
    setIsPathEraserActive(false);
    setIsPathUnlinkActive(false);
    setServerConflictingGhostIds([]);
    if (buildDraft && (buildDraft.ghosts.length > 0 || (buildDraft.draftPaths?.length ?? 0) > 0)) {
      scheduleBuildDraftPersist(buildDraft, true);
    } else if (buildDraft) {
      setBuildDraft(null);
      scheduleBuildDraftPersist(null, true);
    }
  }, [buildDraft, scheduleBuildDraftPersist]);

  const handleSelectBuildBarItem = useCallback(
    (definitionId: string) => {
      if (!civState || isSubmitting) return;
      setErrorMsg(null);
      setSelectedGhostId(null);
      setIsPathEraserActive(false);
      setIsPathUnlinkActive(false);
      setReconcileDroppedCount(0);
      setBuildDraft((prev) => {
        const ghosts = prev?.ghosts ?? [];
        const currentDraftPaths = prev?.draftPaths ?? [];
        const currentlySelected = prev?.selectedItemKey ?? null;
        if (currentlySelected !== definitionId) {
          if (definitionId === PATH_ITEM_ID) {
            const pathSummary = getPathDraftSummary(civState, currentDraftPaths);
            if (!isPathEraUnlocked(civState.era) || pathSummary.remainingCount <= 0) {
              return prev;
            }
          } else {
            const items = getBuildBarInventoryItems(civState, ghosts);
            const targetItem = items.find((entry) => entry.definition.id === definitionId);
            if (!targetItem || targetItem.remainingCount <= 0 || targetItem.isCrewInsufficient) {
              return prev;
            }
          }
        }
        const nextSelected = currentlySelected === definitionId ? null : definitionId;
        if (nextSelected === null && ghosts.length === 0 && currentDraftPaths.length === 0) {
          scheduleBuildDraftPersist(null);
          return null;
        }
        const nextDraft: BuildDraftState = {
          schemaVersion: 1,
          era: civState.era,
          selectedItemKey: nextSelected,
          ghosts,
          ...(currentDraftPaths.length > 0 ? { draftPaths: currentDraftPaths } : {}),
          updatedAt: Date.now(),
        };
        scheduleBuildDraftPersist(nextDraft);
        return nextDraft;
      });
    },
    [civState, isSubmitting, scheduleBuildDraftPersist]
  );

  const handlePlaceGhost = useCallback(
    (pos: GridCoordinate) => {
      if (
        !civState ||
        !selectedBuildDef ||
        isSubmitting ||
        isExpansionFlowActive(flowStateRef.current)
      ) {
        return;
      }
      const existingGhosts = buildDraft?.ghosts ?? [];
      const placeSpec = getEraMatchedPlaceJobSpec(selectedBuildDef, civState.era);
      const { availableCrew } = getDraftCrewSummary(civState, existingGhosts);
      if (availableCrew < Math.max(0, placeSpec.crewRequired)) {
        return;
      }
      setErrorMsg(null);
      setServerConflictingGhostIds([]);
      setReconcileDroppedCount(0);
      setSelectedGhostId(null);

      const newGhost: DraftBuildingGhost = {
        ghostId: `ghost_${Date.now()}_${++ghostSeqRef.current}`,
        definitionId: selectedBuildDef.id,
        position: { x: pos.x, y: pos.y },
        createdAt: Date.now(),
      };
      const nextGhosts = [...existingGhosts, newGhost];
      const nextDraftPaths = removeDraftPathsUnderFootprint(
        buildDraft?.draftPaths,
        pos,
        selectedBuildDef.footprint
      );
      const nextItems = getBuildBarInventoryItems(civState, nextGhosts);
      const nextPathSummary = getPathDraftSummary(civState, nextDraftPaths);
      const nextSelected = pickNextBuildBarSelectionAfterPlace(
        nextItems,
        selectedBuildDef.id,
        isPathEraUnlocked(civState.era) ? nextPathSummary.remainingCount : 0
      );
      const nextDraft: BuildDraftState = {
        schemaVersion: 1,
        era: civState.era,
        selectedItemKey: nextSelected,
        ghosts: nextGhosts,
        ...(nextDraftPaths.length > 0 ? { draftPaths: nextDraftPaths } : {}),
        updatedAt: Date.now(),
      };
      setBuildDraft(nextDraft);
      scheduleBuildDraftPersist(nextDraft);
    },
    [
      civState,
      selectedBuildDef,
      buildDraft?.ghosts,
      buildDraft?.draftPaths,
      isSubmitting,
      scheduleBuildDraftPersist,
    ]
  );

  const handleDeleteGhost = useCallback(
    (ghostId: string) => {
      if (!civState || isSubmitting) return;
      setErrorMsg(null);
      setServerConflictingGhostIds((prev) => prev.filter((id) => id !== ghostId));
      if (selectedGhostId === ghostId) {
        setSelectedGhostId(null);
      }
      setBuildDraft((prev) => {
        if (!prev) return null;
        const nextGhosts = prev.ghosts.filter((g) => g.ghostId !== ghostId);
        const remainingDraftPaths = prev.draftPaths ?? [];
        if (
          nextGhosts.length === 0 &&
          remainingDraftPaths.length === 0 &&
          prev.selectedItemKey === null
        ) {
          scheduleBuildDraftPersist(null);
          return null;
        }
        const nextDraft: BuildDraftState = {
          ...prev,
          ghosts: nextGhosts,
          updatedAt: Date.now(),
        };
        scheduleBuildDraftPersist(nextDraft);
        return nextDraft;
      });
    },
    [civState, isSubmitting, selectedGhostId, scheduleBuildDraftPersist]
  );

  const handleTogglePathEraser = useCallback(() => {
    if (!civState || isSubmitting) return;
    setErrorMsg(null);
    setSelectedGhostId(null);
    setIsPathUnlinkActive(false);
    setIsPathEraserActive((prev) => {
      const next = !prev;
      if (next) {
        setBuildDraft((draftPrev) => {
          if (!draftPrev || draftPrev.selectedItemKey === null) return draftPrev;
          const ghosts = draftPrev.ghosts ?? [];
          const currentDraftPaths = draftPrev.draftPaths ?? [];
          if (ghosts.length === 0 && currentDraftPaths.length === 0) {
            scheduleBuildDraftPersist(null);
            return null;
          }
          const updated: BuildDraftState = {
            ...draftPrev,
            selectedItemKey: null,
            updatedAt: Date.now(),
          };
          scheduleBuildDraftPersist(updated);
          return updated;
        });
      }
      return next;
    });
  }, [civState, isSubmitting, scheduleBuildDraftPersist]);

  const handleTogglePathUnlink = useCallback(() => {
    if (!civState || isSubmitting) return;
    setErrorMsg(null);
    setSelectedGhostId(null);
    setIsPathEraserActive(false);
    setIsPathUnlinkActive((prev) => {
      const next = !prev;
      if (next) {
        setBuildDraft((draftPrev) => {
          if (!draftPrev || draftPrev.selectedItemKey === null) return draftPrev;
          const ghosts = draftPrev.ghosts ?? [];
          const currentDraftPaths = draftPrev.draftPaths ?? [];
          if (ghosts.length === 0 && currentDraftPaths.length === 0) {
            scheduleBuildDraftPersist(null);
            return null;
          }
          const updated: BuildDraftState = {
            ...draftPrev,
            selectedItemKey: null,
            updatedAt: Date.now(),
          };
          scheduleBuildDraftPersist(updated);
          return updated;
        });
      }
      return next;
    });
  }, [civState, isSubmitting, scheduleBuildDraftPersist]);

  const handleCommitPathStroke = useCallback(
    (rawTrace: readonly GridCoordinate[], strokeId: string) => {
      if (!civState || isSubmitting || !isPathEraUnlocked(civState.era) || rawTrace.length === 0) {
        return;
      }
      setErrorMsg(null);
      setReconcileDroppedCount(0);
      setBuildDraft((prev) => {
        const ghosts = prev?.ghosts ?? [];
        const existingDraftPaths = prev?.draftPaths ?? [];
        const placedPaths = civState.paths ?? [];
        const existingTiles = new Map<string, RailTileNode>();
        const occupiedKeys = new Set<string>();
        for (const p of placedPaths) {
          const key = toPathCoordKey(p);
          occupiedKeys.add(key);
          existingTiles.set(key, {
            x: p.x,
            y: p.y,
            conn: p.conn,
            blocked: p.blocked ?? 0,
            isPlaced: true,
          });
        }
        for (const d of existingDraftPaths) {
          const key = toPathCoordKey(d);
          occupiedKeys.add(key);
          if (!existingTiles.has(key)) {
            existingTiles.set(key, {
              x: d.x,
              y: d.y,
              conn: d.conn,
              blocked: d.blocked ?? 0,
              isPlaced: false,
            });
          }
        }

        const summaryBefore = getPathDraftSummary(civState, existingDraftPaths);
        const gridMap = GridMap.fromSnapshot(civState.grid);
        const strokeRes = applyRailStroke({
          existingTiles,
          rawTrace,
          maxNewTiles: summaryBefore.remainingCount,
          isNewCellAllowed: (coord) =>
            validatePathPlacementOnGrid({
              gridMap,
              coord,
              draftGhosts: ghosts,
              occupiedPathKeys: occupiedKeys,
            }).isValid,
        });

        const updateMap = new Map<string, number>();
        for (const upd of strokeRes.existingUpdates) {
          updateMap.set(toPathCoordKey(upd), upd.conn);
        }

        let draftExistingMutated = false;
        const updatedExistingDrafts: DraftPathTile[] = existingDraftPaths.map((d) => {
          const nextConn = updateMap.get(toPathCoordKey(d));
          if (nextConn !== undefined && nextConn !== d.conn) {
            draftExistingMutated = true;
            return { ...d, conn: nextConn };
          }
          return d;
        });

        if (strokeRes.createdTiles.length === 0 && !draftExistingMutated) {
          return prev;
        }

        const now = Date.now();
        const addedTiles: DraftPathTile[] = strokeRes.createdTiles.map((tile, idx) => {
          const tileEra = getNextPathBrushEra(
            civState.inventory,
            civState.era,
            existingDraftPaths.length + idx
          );
          return {
            x: tile.x,
            y: tile.y,
            era: tileEra,
            conn: tile.conn,
            ...(typeof tile.blocked === 'number' && tile.blocked !== 0
              ? { blocked: tile.blocked }
              : {}),
            strokeId,
            createdAt: now,
          };
        });

        const nextDraftPaths = [...updatedExistingDrafts, ...addedTiles];
        const summaryAfter = getPathDraftSummary(civState, nextDraftPaths);
        const itemsAfter = getBuildBarInventoryItems(civState, ghosts);
        const nextSelected =
          summaryAfter.remainingCount > 0
            ? PATH_ITEM_ID
            : pickInitialBuildBarSelection(itemsAfter, null, 0);

        const nextDraft: BuildDraftState = {
          schemaVersion: 1,
          era: civState.era,
          selectedItemKey: nextSelected,
          ghosts,
          draftPaths: nextDraftPaths,
          updatedAt: now,
        };
        scheduleBuildDraftPersist(nextDraft);
        return nextDraft;
      });
    },
    [civState, isSubmitting, scheduleBuildDraftPersist]
  );

  const handleRemoveDraftPathCoords = useCallback(
    (coords: readonly GridCoordinate[]) => {
      if (!civState || isSubmitting || coords.length === 0) return;
      setBuildDraft((prev) => {
        if (!prev || !prev.draftPaths || prev.draftPaths.length === 0) return prev;
        const cleared = clearNeighborRailBits(prev.draftPaths, coords);
        if (cleared.removed.length === 0) return prev;
        const nextDraftPaths = cleared.remaining;
        if (
          nextDraftPaths.length === 0 &&
          prev.ghosts.length === 0 &&
          prev.selectedItemKey === null
        ) {
          scheduleBuildDraftPersist(null);
          return null;
        }
        const nextDraft: BuildDraftState = {
          ...prev,
          ...(nextDraftPaths.length > 0 ? { draftPaths: nextDraftPaths } : { draftPaths: undefined }),
          updatedAt: Date.now(),
        };
        scheduleBuildDraftPersist(nextDraft);
        return nextDraft;
      });
    },
    [civState, isSubmitting, scheduleBuildDraftPersist]
  );

  const handleDeleteLastDraftPath = useCallback(() => {
    if (!buildDraft?.draftPaths || buildDraft.draftPaths.length === 0) return;
    const last = buildDraft.draftPaths[buildDraft.draftPaths.length - 1];
    handleRemoveDraftPathCoords([{ x: last.x, y: last.y }]);
  }, [buildDraft?.draftPaths, handleRemoveDraftPathCoords]);

  const handleUndoPathStroke = useCallback(() => {
    if (!civState || isSubmitting) return;
    setErrorMsg(null);
    setBuildDraft((prev) => {
      if (!prev || !prev.draftPaths || prev.draftPaths.length === 0) return prev;
      const { nextDraftPaths, removedCount } = undoLastDraftPathStroke(prev.draftPaths);
      if (removedCount === 0) return prev;
      const summaryAfter = getPathDraftSummary(civState, nextDraftPaths);
      const nextSelected =
        prev.selectedItemKey ?? (summaryAfter.remainingCount > 0 ? PATH_ITEM_ID : null);
      if (nextDraftPaths.length === 0 && prev.ghosts.length === 0 && nextSelected === null) {
        scheduleBuildDraftPersist(null);
        return null;
      }
      const nextDraft: BuildDraftState = {
        ...prev,
        selectedItemKey: nextSelected,
        ...(nextDraftPaths.length > 0 ? { draftPaths: nextDraftPaths } : { draftPaths: undefined }),
        updatedAt: Date.now(),
      };
      scheduleBuildDraftPersist(nextDraft);
      return nextDraft;
    });
  }, [civState, isSubmitting, scheduleBuildDraftPersist]);

  const handleErasePlacedPaths = useCallback(
    async (coords: readonly GridCoordinate[]) => {
      if (!civState || isSubmitting || coords.length === 0) return;
      setIsSubmitting(true);
      setErrorMsg(null);
      const clientTxId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `tx_rm_paths_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      try {
        const res = await removePathsClient({
          coords: coords.map((c) => ({ x: c.x, y: c.y })),
          expectedEra: civState.era,
          clientTxId,
        });
        if (!isMountedRef.current) return;
        if (res.success && res.data) {
          setCivState(res.data.civilizationState);
          await Promise.all([refreshEraAdvanceStatus(), onStateMutated?.()]);
        } else {
          setErrorMsg({
            message: res.error || 'Could not remove paths.',
            code: res.errorCode ?? 'ACTION_FAILED',
            params: res.errorParams,
          });
          await loadCivilizationData();
        }
      } catch (err) {
        if (!isMountedRef.current) return;
        setErrorMsg(
          toUiErrorPayload(err, 'ACTION_FAILED', 'Path removal failed.')
        );
        await loadCivilizationData();
      } finally {
        if (isMountedRef.current) {
          setIsSubmitting(false);
        }
      }
    },
    [civState, isSubmitting, refreshEraAdvanceStatus, onStateMutated, loadCivilizationData]
  );

  const handleTogglePathEdge = useCallback(
    async (coordA: GridCoordinate, coordB: GridCoordinate) => {
      if (!civState || isSubmitting || !isPathEraUnlocked(civState.era)) return;
      const dirAtoB = getCardinalDir(coordA, coordB);
      const dirBtoA = dirAtoB ? oppositePathBit(dirAtoB) : 0;
      if (!dirAtoB || dirBtoA === 0) return;

      const keyA = toPathCoordKey(coordA);
      const keyB = toPathCoordKey(coordB);
      const placedPaths = civState.paths ?? [];
      const placedA = placedPaths.find((p) => toPathCoordKey(p) === keyA);
      const placedB = placedPaths.find((p) => toPathCoordKey(p) === keyB);

      // Decision #1: Both placed -> commit immediately via UPDATE_PATH_CONNECTIONS
      if (placedA && placedB) {
        const currentlyConnected =
          (placedA.conn & dirAtoB) !== 0 && (placedB.conn & dirBtoA) !== 0;
        setIsSubmitting(true);
        setErrorMsg(null);
        const clientTxId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `tx_rail_edge_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        try {
          const res = await updatePathConnectionsClient({
            edges: [{ coordA, coordB, connected: !currentlyConnected }],
            expectedEra: civState.era,
            clientTxId,
          });
          if (!isMountedRef.current) return;
          if (res.success && res.data) {
            setCivState(res.data.civilizationState);
            await Promise.all([refreshEraAdvanceStatus(), onStateMutated?.()]);
          } else {
            setErrorMsg({
              message: res.error || 'Could not update path connections.',
              code: res.errorCode ?? 'ACTION_FAILED',
              params: res.errorParams,
            });
            await loadCivilizationData();
          }
        } catch (err) {
          if (!isMountedRef.current) return;
          setErrorMsg(
            toUiErrorPayload(err, 'ACTION_FAILED', 'Path connection update failed.')
          );
          await loadCivilizationData();
        } finally {
          if (isMountedRef.current) {
            setIsSubmitting(false);
          }
        }
        return;
      }

      // Otherwise edge touches at least 1 draft tile -> mutate fq_build_draft only
      setBuildDraft((prev) => {
        if (!prev || !prev.draftPaths || prev.draftPaths.length === 0) return prev;
        const draftA = prev.draftPaths.find((d) => toPathCoordKey(d) === keyA);
        const draftB = prev.draftPaths.find((d) => toPathCoordKey(d) === keyB);

        let nextDraftPaths: DraftPathTile[] | null = null;
        if (draftA && draftB) {
          const toggled = toggleRailEdge(prev.draftPaths, coordA, coordB);
          if (toggled.changed) {
            nextDraftPaths = toggled.tiles;
          }
        } else if ((draftA && placedB) || (placedA && draftB)) {
          const draftTile = draftA ?? draftB!;
          const placedTile = placedA ?? placedB!;
          const dirDraftToPlaced = draftA ? dirAtoB : dirBtoA;
          const dirPlacedToDraft = oppositePathBit(dirDraftToPlaced);
          const currentlyConnected =
            (draftTile.conn & dirDraftToPlaced) !== 0 &&
            ((draftTile.blocked ?? 0) & dirDraftToPlaced) === 0 &&
            ((placedTile.blocked ?? 0) & dirPlacedToDraft) === 0;
          const nextConnected = !currentlyConnected;
          const draftKey = toPathCoordKey(draftTile);

          nextDraftPaths = prev.draftPaths.map((d) => {
            if (toPathCoordKey(d) !== draftKey) return d;
            const prevConn = Math.trunc(d.conn) & 0b1111;
            const prevBlocked = Math.trunc(d.blocked ?? 0) & 0b1111;
            const nextConn = nextConnected
              ? (prevConn | dirDraftToPlaced) & 0b1111
              : prevConn & ~dirDraftToPlaced;
            const nextBlocked = nextConnected
              ? prevBlocked & ~dirDraftToPlaced
              : (prevBlocked | dirDraftToPlaced) & 0b1111;
            const copy: DraftPathTile = { ...d, conn: nextConn };
            if (nextBlocked !== 0) {
              return { ...copy, blocked: nextBlocked };
            }
            if ('blocked' in copy) {
              delete (copy as { blocked?: number }).blocked;
            }
            return copy;
          });
        }

        if (!nextDraftPaths) return prev;
        const nextDraft: BuildDraftState = {
          ...prev,
          draftPaths: nextDraftPaths,
          updatedAt: Date.now(),
        };
        scheduleBuildDraftPersist(nextDraft);
        return nextDraft;
      });
    },
    [
      civState,
      isSubmitting,
      refreshEraAdvanceStatus,
      onStateMutated,
      loadCivilizationData,
      scheduleBuildDraftPersist,
    ]
  );

  const handleClearBuildDraft = useCallback(() => {
    if (!civState || isSubmitting) return;
    setErrorMsg(null);
    setSelectedGhostId(null);
    setIsPathEraserActive(false);
    setIsPathUnlinkActive(false);
    setServerConflictingGhostIds([]);
    setReconcileDroppedCount(0);
    const itemsAfterClear = getBuildBarInventoryItems(civState, []);
    const remainingPathAfterClear = isPathEraUnlocked(civState.era)
      ? getPathDraftSummary(civState, []).remainingCount
      : 0;
    const nextSelected = pickInitialBuildBarSelection(
      itemsAfterClear,
      null,
      remainingPathAfterClear
    );
    if (nextSelected === null) {
      setBuildDraft(null);
      scheduleBuildDraftPersist(null, true);
      return;
    }
    const nextDraft: BuildDraftState = {
      schemaVersion: 1,
      era: civState.era,
      selectedItemKey: nextSelected,
      ghosts: [],
      updatedAt: Date.now(),
    };
    setBuildDraft(nextDraft);
    scheduleBuildDraftPersist(nextDraft, true);
  }, [civState, isSubmitting, scheduleBuildDraftPersist]);

  const handleConfirmBuildDraft = useCallback(async () => {
    if (
      !civState ||
      !buildDraft ||
      countTotalDraftItems(buildDraft) === 0 ||
      isSubmitting ||
      isBuildConfirmInFlightRef.current ||
      isExpansionFlowActive(flowStateRef.current)
    ) {
      return;
    }

    if (buildDraft.ghosts.length > 0) {
      const check = revalidateAllDraftGhosts(civState, buildDraft.ghosts);
      if (check.conflictingGhostIds.length > 0) {
        setServerConflictingGhostIds(check.conflictingGhostIds);
        return;
      }
    }

    isBuildConfirmInFlightRef.current = true;
    setIsSubmitting(true);
    setErrorMsg(null);
    const clientTxId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `tx_confirm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    try {
      const draftPathCoords = (buildDraft.draftPaths ?? []).map((p) => ({
        x: p.x,
        y: p.y,
        conn: p.conn,
        ...(typeof p.blocked === 'number' && p.blocked !== 0 ? { blocked: p.blocked } : {}),
      }));
      const res = await confirmPlacementsClient({
        placements: buildDraft.ghosts.map((g) => ({
          definitionId: g.definitionId,
          position: g.position,
        })),
        ...(draftPathCoords.length > 0 ? { paths: draftPathCoords } : {}),
        expectedEra: civState.era,
        clientTxId,
      });
      if (!isMountedRef.current) return;
      if (res.success && res.data) {
        setCivState(res.data.civilizationState);
        setBuildDraft(null);
        setSelectedGhostId(null);
        setIsPathEraserActive(false);
        setIsPathUnlinkActive(false);
        setServerConflictingGhostIds([]);
        setReconcileDroppedCount(0);
        setIsBuildBarOpen(false);
        scheduleBuildDraftPersist(null, true);
        await Promise.all([refreshEraAdvanceStatus(), onStateMutated?.()]);
      } else {
        setErrorMsg({
          message: res.error || 'Could not confirm draft placements.',
          code: res.errorCode ?? 'CIV_PLACE_REQUEST_FAILED',
          params: res.errorParams,
        });
        await loadCivilizationData();
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setErrorMsg(
        toUiErrorPayload(err, 'CIV_PLACE_REQUEST_FAILED', 'Placement confirmation failed.')
      );
      await loadCivilizationData();
    } finally {
      isBuildConfirmInFlightRef.current = false;
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }, [
    civState,
    buildDraft,
    isSubmitting,
    scheduleBuildDraftPersist,
    refreshEraAdvanceStatus,
    onStateMutated,
    loadCivilizationData,
  ]);

  const handleToggleExpansionMode = () => {
    if (isSubmitting) return;
    if (flowStateRef.current === 'NORMAL') {
      setErrorMsg(null);
      setIsCatalogOpen(false);
      setInspectedBuilding(null);
      setInspectedClearingJobId(null);
      setIsBuildBarOpen(false);
      setIsPathEraserActive(false);
      setIsPathUnlinkActive(false);
      setSelectedGhostId(null);
      setSelectedExpansionOrigin(null);
      isCinematicAnimatingRef.current = false;
      setIsCinematicAnimating(false);
      updateFlowState('EXPANSION_SELECTING');
      return;
    }
    if (canCancelExpansionMode(flowStateRef.current)) {
      handleCancelExpansionMode();
    }
  };

  const handlePurchaseBuilding = async (
    def: BuildingDefinition,
    quantity: number
  ): Promise<boolean> => {
    if (
      !civState ||
      isPurchasing ||
      isSubmitting ||
      isExpansionFlowActive(flowStateRef.current)
    ) {
      return false;
    }
    setIsPurchasing(true);
    setErrorMsg(null);
    const clientTxId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `tx_buy_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    try {
      const res = await purchaseBuildingsClient({
        definitionId: def.id,
        quantity,
        expectedEra: civState.era,
        clientTxId,
      });
      if (!isMountedRef.current) return false;
      if (res.success && res.data) {
        setCivState(res.data.civilizationState);
        setEconomy(res.data.economy);
        await Promise.all([refreshEraAdvanceStatus(), onStateMutated?.()]);
        return true;
      }
      setErrorMsg({
        message: res.error || 'Could not purchase building.',
        code: res.errorCode ?? 'ACTION_FAILED',
        params: res.errorParams,
      });
      return false;
    } catch (err) {
      if (!isMountedRef.current) return false;
      setErrorMsg(
        toUiErrorPayload(err, 'ACTION_FAILED', 'Purchase request failed.')
      );
      return false;
    } finally {
      if (isMountedRef.current) {
        setIsPurchasing(false);
      }
    }
  };

  const handlePurchasePath = async (quantity: number): Promise<boolean> => {
    if (
      !civState ||
      isPurchasing ||
      isSubmitting ||
      isExpansionFlowActive(flowStateRef.current)
    ) {
      return false;
    }
    setIsPurchasing(true);
    setErrorMsg(null);
    const clientTxId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `tx_buy_path_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    try {
      const res = await purchaseBuildingsClient({
        definitionId: PATH_ITEM_ID,
        quantity,
        expectedEra: civState.era,
        clientTxId,
      });
      if (!isMountedRef.current) return false;
      if (res.success && res.data) {
        setCivState(res.data.civilizationState);
        setEconomy(res.data.economy);
        await Promise.all([refreshEraAdvanceStatus(), onStateMutated?.()]);
        return true;
      }
      setErrorMsg({
        message: res.error || 'Could not purchase path.',
        code: res.errorCode ?? 'ACTION_FAILED',
        params: res.errorParams,
      });
      return false;
    } catch (err) {
      if (!isMountedRef.current) return false;
      setErrorMsg(
        toUiErrorPayload(err, 'ACTION_FAILED', 'Purchase request failed.')
      );
      return false;
    } finally {
      if (isMountedRef.current) {
        setIsPurchasing(false);
      }
    }
  };

  const handlePlaceFromInventory = (def: BuildingDefinition) => {
    handleOpenBuildBar(def.id);
  };

  const handlePlacePathFromInventory = () => {
    handleOpenBuildBar(PATH_ITEM_ID);
  };

  // Unified Keyboard Priority: EraModal > ClearingModal > BuildingDetails > ExpansionModal > ExpansionMode > Catalog > BuildBar selection/close/Undo/Delete/Enter
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const action = resolveBuildKeyAction(e.key, {
        isEraModalOpen,
        isClearingModalOpen: Boolean(inspectedClearingJobId),
        isBuildingDetailsOpen: Boolean(inspectedBuilding),
        isExpansionModalOpen: Boolean(
          flowStateRef.current === 'CINEMATIC_MOVING' &&
            !isCinematicAnimatingRef.current &&
            selectedExpansionOrigin
        ),
        canCancelExpansion: canCancelExpansionMode(flowStateRef.current),
        isCatalogOpen,
        isBuildBarOpen,
        selectedItemKey: selectedBuildItemKey,
        selectedGhostId,
        draftGhostCount: draftGhosts.length,
        draftPathCount: draftPaths.length,
        isPathEraserActive,
        isPathUnlinkActive,
        isCtrlOrMeta: (e.ctrlKey || e.metaKey) && !e.shiftKey,
        isSubmitting,
        hasValidationBlocker: mergedConflictingGhostIds.length > 0,
        isTypingTarget: isTypingElementTarget(e.target),
      });

      switch (action) {
        case 'CLOSE_ERA_MODAL':
          if (!isSubmitting && !isEraAdvanceInFlightRef.current) {
            setIsEraModalOpen(false);
          }
          break;
        case 'CLOSE_CLEARING_MODAL':
          setInspectedClearingJobId(null);
          break;
        case 'CLOSE_BUILDING_DETAILS':
          setInspectedBuilding(null);
          break;
        case 'CLOSE_EXPANSION_MODAL':
          handleCloseExpansionModal();
          break;
        case 'CANCEL_EXPANSION':
          handleCancelExpansionMode();
          break;
        case 'CLOSE_CATALOG':
          setIsCatalogOpen(false);
          break;
        case 'DESELECT_BUILD_ITEM':
          if (isPathEraserActive) {
            setIsPathEraserActive(false);
          } else if (isPathUnlinkActive) {
            setIsPathUnlinkActive(false);
          } else if (selectedBuildItemKey) {
            handleSelectBuildBarItem(selectedBuildItemKey);
          }
          break;
        case 'CLOSE_BUILD_BAR':
          handleCloseBuildBar();
          break;
        case 'UNDO_LAST_PATH_STROKE':
          e.preventDefault();
          handleUndoPathStroke();
          break;
        case 'DELETE_SELECTED_OR_LAST_GHOST': {
          e.preventDefault();
          const targetId =
            selectedGhostId ??
            (draftGhosts.length > 0 ? draftGhosts[draftGhosts.length - 1].ghostId : null);
          if (targetId) {
            handleDeleteGhost(targetId);
          }
          break;
        }
        case 'DELETE_LAST_DRAFT_PATH':
          e.preventDefault();
          handleDeleteLastDraftPath();
          break;
        case 'CONFIRM_BUILD_DRAFT':
          e.preventDefault();
          void handleConfirmBuildDraft();
          break;
        case 'NONE':
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isEraModalOpen,
    isSubmitting,
    inspectedClearingJobId,
    inspectedBuilding,
    selectedExpansionOrigin,
    isCatalogOpen,
    isBuildBarOpen,
    selectedBuildItemKey,
    selectedGhostId,
    draftGhosts,
    draftPaths.length,
    isPathEraserActive,
    isPathUnlinkActive,
    mergedConflictingGhostIds.length,
    handleCloseExpansionModal,
    handleCancelExpansionMode,
    handleSelectBuildBarItem,
    handleCloseBuildBar,
    handleUndoPathStroke,
    handleDeleteGhost,
    handleDeleteLastDraftPath,
    handleConfirmBuildDraft,
  ]);

  const handleRemoveBuilding = async (instanceId: string) => {
    if (isSubmitting || isExpansionFlowActive(flowStateRef.current)) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await removeBuildingClient({ buildingInstanceId: instanceId });
      if (!isMountedRef.current) return;
      if (res.success && res.data) {
        setCivState(res.data.civilizationState);
        if (res.data.economy) {
          setEconomy(res.data.economy);
        }
        setInspectedBuilding(null);
        setUpgradeModalError(null);
        setUpgradeSuccessLevel(null);
        await Promise.all([refreshEraAdvanceStatus(), onStateMutated?.()]);
      } else {
        setErrorMsg({
          message: res.error || 'Could not remove building.',
          code: res.errorCode ?? 'CIV_REMOVE_REQUEST_FAILED',
          params: res.errorParams,
        });
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setErrorMsg(toUiErrorPayload(err, 'CIV_REMOVE_REQUEST_FAILED', 'Removal request failed.'));
    } finally {
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const handleUpgradeBuilding = async (buildingId: string, expectedLevel: number) => {
    if (isSubmitting || isExpansionFlowActive(flowStateRef.current)) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    setUpgradeModalError(null);
    setUpgradeSuccessLevel(null);
    setUpgradeSuccessRange(null);
    try {
      const res = await upgradeBuildingClient({ buildingId, expectedLevel });
      if (!isMountedRef.current) return;
      if (res.success && res.data) {
        setCivState(res.data.civilizationState);
        setEconomy(res.data.economy);
        setInspectedBuilding(res.data.building);
        setUpgradeSuccessLevel(res.data.newLevel);
        setUpgradeSuccessRange({
          fromLevel: expectedLevel,
          targetLevel: res.data.newLevel,
        });
        await Promise.all([refreshEraAdvanceStatus(), onStateMutated?.()]);
      } else {
        setUpgradeModalError({
          message: res.error || 'Could not upgrade building.',
          code: res.errorCode ?? 'CIV_UPGRADE_REQUEST_FAILED',
          params: res.errorParams,
        });
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setUpgradeModalError(
        toUiErrorPayload(err, 'CIV_UPGRADE_REQUEST_FAILED', 'Upgrade request failed.')
      );
    } finally {
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const handleUpgradeBuildingToLevel = async (
    buildingId: string,
    expectedLevel: number,
    targetLevel: number
  ) => {
    if (isSubmitting || isExpansionFlowActive(flowStateRef.current)) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    setUpgradeModalError(null);
    setUpgradeSuccessLevel(null);
    setUpgradeSuccessRange(null);
    try {
      const res = await upgradeBuildingToLevelClient({
        buildingId,
        expectedLevel,
        targetLevel,
      });
      if (!isMountedRef.current) return;
      if (res.success && res.data) {
        setCivState(res.data.civilizationState);
        setEconomy(res.data.economy);
        setInspectedBuilding(res.data.building);
        setUpgradeSuccessLevel(res.data.targetLevel);
        setUpgradeSuccessRange({
          fromLevel: res.data.fromLevel,
          targetLevel: res.data.targetLevel,
        });
        await Promise.all([refreshEraAdvanceStatus(), onStateMutated?.()]);
      } else {
        setUpgradeModalError({
          message: res.error || 'Could not upgrade building.',
          code: res.errorCode ?? 'CIV_UPGRADE_REQUEST_FAILED',
          params: res.errorParams,
        });
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setUpgradeModalError(
        toUiErrorPayload(err, 'CIV_UPGRADE_REQUEST_FAILED', 'Upgrade request failed.')
      );
    } finally {
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const handleCancelJob = async (jobId: string) => {
    if (isSubmitting || isExpansionFlowActive(flowStateRef.current)) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await cancelConstructionJobClient({ jobId });
      if (!isMountedRef.current) return;
      if (res.success && res.data) {
        setCivState(res.data.civilizationState);
        setEconomy(res.data.economy);
        setInspectedClearingJobId((prev) => (prev === jobId ? null : prev));
        if (
          inspectedBuilding &&
          !res.data.civilizationState.buildings.some((b) => b.id === inspectedBuilding.id)
        ) {
          setInspectedBuilding(null);
        }
        await Promise.all([refreshEraAdvanceStatus(), onStateMutated?.()]);
      } else {
        setErrorMsg({
          message: res.error || 'Could not cancel construction job.',
          code: res.errorCode ?? 'ACTION_FAILED',
          params: res.errorParams,
        });
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setErrorMsg(
        toUiErrorPayload(err, 'ACTION_FAILED', 'Cancel job request failed.')
      );
    } finally {
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const handleRecruitVillager = async (role: AnyVillagerRole) => {
    if (isSubmitting || isExpansionFlowActive(flowStateRef.current)) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    setRecruitModalError(null);
    setRecruitSuccessRole(null);
    try {
      const res = await recruitVillagerClient({ role });
      if (!isMountedRef.current) return;
      if (res.success && res.data) {
        setCivState(res.data.civilizationState);
        setEconomy(res.data.economy);
        setRecruitSuccessRole(res.data.villager.role);
        enqueueVillagerCaveEntry(res.data.villager, res.data.civilizationState);
        await Promise.all([refreshEraAdvanceStatus(), onStateMutated?.()]);
      } else {
        setRecruitModalError({
          message: res.error || 'Could not recruit villager.',
          code: res.errorCode ?? 'ACTION_FAILED',
          params: res.errorParams,
        });
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setRecruitModalError(
        toUiErrorPayload(err, 'ACTION_FAILED', 'Recruitment request failed.')
      );
    } finally {
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const handleSelectFounder = async (role: VillagerRole) => {
    if (isSubmitting || isExpansionFlowActive(flowStateRef.current)) return;
    setIsSubmitting(true);
    setFounderModalError(null);
    setErrorMsg(null);
    try {
      const res = await selectFounderClient({ role });
      if (!isMountedRef.current) return;
      if (res.success && res.data) {
        setCivState(res.data.civilizationState);
        await Promise.all([refreshEraAdvanceStatus(), onStateMutated?.()]);
      } else {
        setFounderModalError({
          message: res.error || 'SELECT_FOUNDER requires a valid villager role.',
          code: res.errorCode ?? 'CIV_INVALID_FOUNDER_PAYLOAD',
          params: res.errorParams,
        });
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setFounderModalError(
        toUiErrorPayload(err, 'CIV_INVALID_FOUNDER_PAYLOAD', 'Failed to select starting villager.')
      );
    } finally {
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const handleOpenEraModal = () => {
    if (isManualCameraLocked(flowStateRef.current) || isSubmitting) return;
    setErrorMsg(null);
    setEraModalError(null);
    setEraAdvanceSuccessEra(null);
    setEraAdvancePaidCoins(null);
    setEraAdvanceRefundedCoins(null);
    setEraAdvanceRefundedCount(null);
    setIsCatalogOpen(false);
    setInspectedBuilding(null);
    setInspectedClearingJobId(null);
    setIsEraModalOpen(true);
    void refreshEraAdvanceStatus();
  };

  const handleAdvanceEra = async (fromEra: CivilizationEra, targetEra: CivilizationEra) => {
    if (
      isSubmitting ||
      isEraAdvanceInFlightRef.current ||
      isExpansionFlowActive(flowStateRef.current)
    ) {
      return;
    }
    isEraAdvanceInFlightRef.current = true;
    setIsSubmitting(true);
    setEraModalError(null);
    try {
      const res = await advanceEraClient({ fromEra, targetEra });
      if (!isMountedRef.current) return;
      if (res.success && res.data) {
        setCivState(res.data.civilizationState);
        setEconomy(res.data.economy);
        setEraAdvanceSuccessEra(res.data.newEra);
        setEraAdvancePaidCoins(res.data.cost);
        setEraAdvanceRefundedCoins(res.data.inventoryRefundCoins ?? 0);
        setEraAdvanceRefundedCount(res.data.refundedItemCount ?? 0);
        await Promise.all([refreshEraAdvanceStatus(), onStateMutated?.()]);
      } else {
        setEraModalError({
          message: res.error || 'Advancing to the next Era is not yet enabled in this version.',
          code: res.errorCode ?? 'ERA_ADVANCE_DISABLED',
          params: res.errorParams,
        });
        await refreshEraAdvanceStatus();
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setEraModalError(
        toUiErrorPayload(err, 'ERA_ADVANCE_DISABLED', 'Could not advance Era.')
      );
    } finally {
      isEraAdvanceInFlightRef.current = false;
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const handleSelectExpansionSlot = useCallback(
    (origin: GridCoordinate) => {
      if (
        isSubmitting ||
        isConfirmInFlightRef.current ||
        !canSelectExpansionSlot(flowStateRef.current) ||
        !civState
      ) {
        return;
      }
      const validSlots = GridMap.fromSnapshot(civState.grid).getAvailableExpansionSlots();
      const stillValid = validSlots.some((s) => s.x === origin.x && s.y === origin.y);
      if (!stillValid) {
        setErrorMsg({ message: t('civ.expand.onlyAdjacentHint') });
        return;
      }

      setErrorMsg(null);
      isCinematicAnimatingRef.current = true;
      setIsCinematicAnimating(true);
      setSelectedExpansionOrigin(origin);
      updateFlowState('CINEMATIC_MOVING');
    },
    [civState, isSubmitting, t, updateFlowState]
  );

  const handleCinematicArrived = useCallback(() => {
    if (!isMountedRef.current || flowStateRef.current !== 'CINEMATIC_MOVING') return;
    isCinematicAnimatingRef.current = false;
    setIsCinematicAnimating(false);
  }, []);

  const handleCameraReturnArrived = useCallback(() => {
    if (!isMountedRef.current || flowStateRef.current !== 'CAMERA_RETURNING') return;
    const nextState: ExpansionFlowState =
      returnTargetRef.current === 'EXPANSION_SELECTING' ? 'EXPANSION_SELECTING' : 'NORMAL';
    returnTargetRef.current = 'NORMAL';
    setSelectedExpansionOrigin(null);
    isCinematicAnimatingRef.current = false;
    setIsCinematicAnimating(false);
    updateFlowState(nextState);
  }, [updateFlowState]);

  const handleConfirmExpandLand = async (origin: GridCoordinate) => {
    if (
      isSubmitting ||
      isConfirmInFlightRef.current ||
      flowStateRef.current !== 'CINEMATIC_MOVING' ||
      isCinematicAnimatingRef.current ||
      !civState
    ) {
      return;
    }

    const validSlots = GridMap.fromSnapshot(civState.grid).getAvailableExpansionSlots();
    const stillValid = validSlots.some((s) => s.x === origin.x && s.y === origin.y);
    if (!stillValid) {
      setErrorMsg({ message: t('civ.expand.onlyAdjacentHint') });
      returnTargetRef.current = 'EXPANSION_SELECTING';
      setSelectedExpansionOrigin(null);
      updateFlowState('CAMERA_RETURNING');
      return;
    }

    isConfirmInFlightRef.current = true;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await expandLandClient({ origin });
      if (!isMountedRef.current) return;

      if (res.success && res.data) {
        const addedImmediateChunk =
          detectNewlyAddedChunks(
            civState.grid.chunks.map((c) => c.origin),
            res.data.civilizationState.grid.chunks
          ).length > 0;
        returnTargetRef.current = 'NORMAL';
        setCivState(res.data.civilizationState);
        setEconomy(res.data.economy);
        if (!addedImmediateChunk) {
          setSelectedExpansionOrigin(null);
          updateFlowState('CAMERA_RETURNING');
        }
        await Promise.all([refreshEraAdvanceStatus(), onStateMutated?.()]);
      } else {
        setErrorMsg({
          message: res.error || 'Could not expand territory.',
          code: res.errorCode ?? 'CIV_EXPAND_REQUEST_FAILED',
          params: res.errorParams,
        });
        returnTargetRef.current = 'EXPANSION_SELECTING';
        setSelectedExpansionOrigin(null);
        updateFlowState('CAMERA_RETURNING');
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setErrorMsg(toUiErrorPayload(err, 'CIV_EXPAND_REQUEST_FAILED', 'Expansion request failed.'));
      returnTargetRef.current = 'EXPANSION_SELECTING';
      setSelectedExpansionOrigin(null);
      updateFlowState('CAMERA_RETURNING');
    } finally {
      isConfirmInFlightRef.current = false;
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const isExpansionModalOpen =
    flowState === 'CINEMATIC_MOVING' &&
    !isCinematicAnimating &&
    Boolean(selectedExpansionOrigin);

  const showClosedBuildTrigger = Boolean(
    !isLoading &&
      civState &&
      civState.founderRole &&
      !isBuildBarOpen &&
      !isExpansionMode &&
      !isCatalogOpen &&
      !liveInspectedBuilding &&
      !inspectedClearingJob &&
      !isEraModalOpen
  );

  return (
    <div className="relative flex-1 min-h-0 w-full flex flex-col overflow-hidden bg-slate-100 dark:bg-slate-950">
      <CivilizationHeader
        era={civState?.era ?? 'STONE_AGE'}
        focusCoins={economy.focusCoins}
        lifetimeFocusMinutes={effectiveLifetimeFocusMinutes}
        activeBonusRate={activeBonusRate}
        coinBonusRaw={effectSummary?.coinBonusRaw}
        coinBonusCap={effectSummary?.coinBonusCap}
        coinBonusClamped={Boolean(effectSummary?.coinBonusClamped)}
        busyCrew={crewSummary.busyCrew}
        totalCrew={crewSummary.totalCrew}
        isPlacementMode={false}
        selectedBuildingDef={null}
        onCancelPlacement={() => {}}
        onOpenCatalog={handleOpenCatalog}
        onOpenExpansion={handleToggleExpansionMode}
        isExpansionMode={isExpansionMode}
        isExpansionLocked={isExpansionLocked}
        canCancelExpansion={canCancelExpansion}
        onCancelExpansion={handleCancelExpansionMode}
        onOpenEraModal={handleOpenEraModal}
        eraAdvanceEligible={Boolean(eraAdvanceStatus?.eligible)}
        eraAdvanceEnabled={Boolean(eraAdvanceStatus?.enabled)}
      />

      {errorMsg && (
        <div
          role="alert"
          className="px-3 py-1.5 bg-rose-50 dark:bg-rose-950/70 border-b border-rose-200 dark:border-rose-800/80 text-rose-700 dark:text-rose-200 text-[11px] flex items-center justify-between gap-2 shrink-0"
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
            <span className="truncate">
              {localizeErrorMessage(locale, errorMsg.message, errorMsg.code, errorMsg.params)}
            </span>
          </span>
          <button
            type="button"
            aria-label={t('civ.error.dismissAria')}
            onClick={() => setErrorMsg(null)}
            className="p-0.5 rounded hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-500 dark:text-rose-300 shrink-0 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {retirementBannerRecords.length > 0 && (
        <div
          role="status"
          data-testid="villager-retirement-toast"
          className="px-3 py-1.5 bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-100 text-[11px] flex items-center justify-between gap-2 shrink-0"
        >
          <div className="min-w-0 leading-snug">
            <span className="font-semibold mr-1">{t('civ.retirement.toastTitle')}:</span>
            <span>
              {t('civ.retirement.toastBody', {
                names: retirementBannerRecords
                  .map((rec) => {
                    const roleName = getLocalizedVillagerRoleName(locale, rec.role);
                    return rec.isFounder
                      ? `${roleName} (${t('civ.retirement.founderSuffix')})`
                      : roleName;
                  })
                  .join(', '),
              })}
            </span>
          </div>
          <button
            type="button"
            data-testid="dismiss-retirement-toast-btn"
            aria-label={t('civ.retirement.dismissAria')}
            onClick={() => setRetirementBannerRecords([])}
            className="p-0.5 rounded hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 shrink-0 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {lowVillagerAlertKind && civState && (
        <div
          role="status"
          data-testid="low-villager-warning-banner"
          className="px-3 py-1.5 bg-amber-50/95 dark:bg-amber-950/70 border-b border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-100 text-[11px] flex items-center justify-between gap-2 shrink-0"
        >
          <div className="min-w-0 leading-snug">
            {lowVillagerAlertKind === 'zero'
              ? t('civ.map.lowVillagerZeroAlert', {
                  era: getLocalizedEraName(locale, civState.era),
                })
              : lowVillagerAlertKind === 'retiring'
              ? t('civ.map.lowVillagerRetiringAlert', {
                  era: getLocalizedEraName(locale, civState.era),
                })
              : t('civ.map.lowVillagerLowAlert', {
                  era: getLocalizedEraName(locale, civState.era),
                })}
          </div>
          {dwellingBuildingForAlert && (
            <button
              type="button"
              data-testid="low-villager-open-dwelling-btn"
              onClick={() => {
                setErrorMsg(null);
                setUpgradeModalError(null);
                setUpgradeSuccessLevel(null);
                setRecruitModalError(null);
                setRecruitSuccessRole(null);
                setInspectedClearingJobId(null);
                setInspectedBuilding(dwellingBuildingForAlert);
              }}
              className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('civ.map.lowVillagerCta')}
            </button>
          )}
        </div>
      )}

      {isLoading || !civState ? (
        <div className="flex-1 flex items-center justify-center p-6 text-xs text-slate-500 dark:text-slate-400">
          {t('civ.map.loading')}
        </div>
      ) : (
        <MapGridView
          civilizationState={civState}
          projectedJobs={projectedCivState?.jobs}
          placementDef={selectedBuildDef}
          onPlaceBuilding={handlePlaceGhost}
          onPlaceGhost={handlePlaceGhost}
          isBuildBarOpen={isBuildBarOpen}
          hasClosedBuildTrigger={showClosedBuildTrigger}
          draftGhosts={draftGhosts}
          selectedGhostId={selectedGhostId}
          conflictingGhostIds={mergedConflictingGhostIds}
          onSelectGhost={(id) =>
            setSelectedGhostId((prev) => (prev === id ? null : id))
          }
          onDeleteGhost={handleDeleteGhost}
          onInspectBuilding={(inst) => {
            if (isExpansionFlowActive(flowStateRef.current) || isBuildBarOpen) return;
            setErrorMsg(null);
            setUpgradeModalError(null);
            setUpgradeSuccessLevel(null);
            setRecruitModalError(null);
            setRecruitSuccessRole(null);
            setInspectedClearingJobId(null);
            setInspectedBuilding(inst);
          }}
          onInspectClearingChunk={(job) => {
            if (isExpansionFlowActive(flowStateRef.current) || isBuildBarOpen) return;
            setErrorMsg(null);
            setInspectedBuilding(null);
            setInspectedClearingJobId(job.id);
          }}
          isSubmitting={isSubmitting}
          isExpansionMode={isExpansionMode}
          expansionFlowState={flowState}
          selectedExpansionOrigin={selectedExpansionOrigin}
          onSelectExpansionSlot={handleSelectExpansionSlot}
          onInvalidExpansionClick={() => {
            if (!canSelectExpansionSlot(flowStateRef.current)) return;
            setErrorMsg({ message: t('civ.expand.onlyAdjacentHint') });
          }}
          activeExpansionReveal={activeExpansionReveal}
          unrevealedChunkOrigin={unrevealedChunkOrigin}
          onCinematicArrived={handleCinematicArrived}
          onCameraReturnArrived={handleCameraReturnArrived}
          activeVillagerEntries={activeVillagerEntries}
          onVillagerEntryComplete={handleVillagerEntryComplete}
          activeVillagerExits={activeVillagerExits}
          onVillagerExitComplete={handleVillagerExitComplete}
          cameraViewportRef={mapCameraStateRef}
          skyState={skyState}
          shadowLevel={shadowLevel}
          onShadowRenderDuration={onShadowRenderDuration}
          onShadowUpdateMetrics={onShadowUpdateMetrics}
          mapAtmosphereLevel={mapAtmosphereLevel}
          onMapAtmosphereFrameRendered={onMapAtmosphereFrameRendered}
          onMapAtmosphereBackendChange={onMapAtmosphereBackendChange}
          buildingAnimationLevel={buildingAnimationLevel}
          onBuildingAnimationTick={onBuildingAnimationTick}
          isMapVisible={isMapVisible}
          draftPaths={draftPaths}
          isPathBrushActive={isPathBrushActive}
          isPathEraserActive={isPathEraserActive}
          isPathUnlinkActive={isPathUnlinkActive}
          nextPathBrushEra={pathDraftSummary.nextBrushEra}
          remainingPathStock={pathDraftSummary.remainingCount}
          onCommitPathStroke={handleCommitPathStroke}
          onRemoveDraftPathCoords={handleRemoveDraftPathCoords}
          onErasePlacedPaths={(coords) => void handleErasePlacedPaths(coords)}
          onTogglePathEdge={(coordA, coordB) => void handleTogglePathEdge(coordA, coordB)}
        />
      )}

      {/* P7.8b Centered Build Trigger Button above center Map Navbar Tab */}
      {showClosedBuildTrigger && (
        <button
          type="button"
          data-testid="open-build-bar-btn"
          data-tutorial-target="open-build-bar-btn"
          title={t('civ.buildBar.openBtnTitle')}
          onClick={() => handleOpenBuildBar()}
          className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-lg border border-indigo-400/60 transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
        >
          <Hammer className="w-3.5 h-3.5 shrink-0" />
          <span>{t('civ.buildBar.openBtn', { count: totalInventoryUnits })}</span>
          {totalDraftCount > 0 && (
            <span
              data-testid="build-bar-draft-badge"
              className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 text-[10px] font-bold leading-tight tabular-nums"
            >
              {t('civ.buildBar.draftBadge', { count: totalDraftCount })}
            </span>
          )}
        </button>
      )}

      {/* P7.8b Horizontal Build Bar Popup docked right above Bottom Navbar */}
      <HorizontalBuildBar
        isOpen={isBuildBarOpen && !isLoading && Boolean(civState) && !isExpansionMode}
        items={buildBarItems}
        selectedItemKey={selectedBuildItemKey}
        draftCount={totalDraftCount}
        conflictingCount={mergedConflictingGhostIds.length}
        crewInsufficientForDraft={draftValidation.crewInsufficient}
        requiredCrewMin={requiredCrewMinForDraft}
        availableCrew={draftCrewSummary.availableCrew}
        totalCrew={draftCrewSummary.totalCrew}
        isSubmitting={isSubmitting}
        reconcileDroppedCount={reconcileDroppedCount}
        pathSummary={pathDraftSummary}
        isPathEraUnlocked={isPathUnlocked}
        placedPathCount={civState?.paths?.length ?? 0}
        isPathEraserActive={isPathEraserActive}
        isPathUnlinkActive={isPathUnlinkActive}
        onSelectItem={handleSelectBuildBarItem}
        onTogglePathEraser={handleTogglePathEraser}
        onTogglePathUnlink={handleTogglePathUnlink}
        onUndoPathStroke={handleUndoPathStroke}
        onClearAll={handleClearBuildDraft}
        onClose={handleCloseBuildBar}
        onConfirm={() => void handleConfirmBuildDraft()}
        onOpenShop={handleOpenCatalog}
      />

      <div
        aria-live="polite"
        data-testid="expansion-aria-live"
        className="sr-only"
      >
        {expansionAnnouncement}
      </div>

      <BuildingCatalogPanel
        isOpen={isCatalogOpen}
        onClose={() => setIsCatalogOpen(false)}
        playerLevel={playerLevel}
        playerCoins={economy.focusCoins}
        lifetimeFocusMinutes={effectiveLifetimeFocusMinutes}
        currentEra={civState?.era ?? 'STONE_AGE'}
        placedBuildings={civState?.buildings ?? []}
        placedJobs={projectedCivState?.jobs ?? civState?.jobs ?? []}
        villagers={civState?.villagers ?? []}
        founderRole={civState?.founderRole ?? null}
        founderRetired={civState?.founderRetired ?? false}
        founderLifecycle={civState?.founderLifecycle ?? null}
        totalCrew={crewSummary.totalCrew}
        inventory={civState?.inventory ?? []}
        eraAdvanceStatus={eraAdvanceStatus}
        onSelectBuilding={(def) => handleOpenBuildBar(def.id)}
        onPurchaseBuilding={handlePurchaseBuilding}
        onPurchasePath={handlePurchasePath}
        onPlaceFromInventory={handlePlaceFromInventory}
        onPlacePathFromInventory={handlePlacePathFromInventory}
        isPurchasing={isPurchasing}
        onPurchaseBannerVisibleChange={setIsShopBannerPlaceNowVisible}
      />

      <BuildingDetailsModal
        building={liveInspectedBuilding}
        buildings={civState?.buildings ?? []}
        onClose={() => {
          setInspectedBuilding(null);
          setUpgradeModalError(null);
          setUpgradeSuccessLevel(null);
          setUpgradeSuccessRange(null);
          setRecruitModalError(null);
          setRecruitSuccessRole(null);
        }}
        onRemove={handleRemoveBuilding}
        onUpgrade={handleUpgradeBuilding}
        onUpgradeToLevel={handleUpgradeBuildingToLevel}
        onRecruitVillager={handleRecruitVillager}
        onCancelJob={handleCancelJob}
        jobs={projectedCivState?.jobs ?? civState?.jobs ?? []}
        villagers={civState?.villagers ?? []}
        founderRole={civState?.founderRole ?? null}
        founderRetired={civState?.founderRetired ?? false}
        founderLifecycle={civState?.founderLifecycle ?? null}
        lifetimeFocusMinutes={effectiveLifetimeFocusMinutes}
        recruitedHistory={civState?.recruitedHistory}
        playerLevel={playerLevel}
        playerCoins={economy.focusCoins}
        currentEra={civState?.era ?? 'STONE_AGE'}
        upgradeError={upgradeModalError}
        upgradeSuccessLevel={upgradeSuccessLevel}
        upgradeSuccessRange={upgradeSuccessRange}
        recruitError={recruitModalError}
        recruitSuccessRole={recruitSuccessRole}
        isSubmitting={isSubmitting}
      />

      <ClearingChunkModal
        job={inspectedClearingJob}
        allJobs={projectedCivState?.jobs ?? civState?.jobs ?? []}
        onClose={() => setInspectedClearingJobId(null)}
        onCancelJob={handleCancelJob}
        isSubmitting={isSubmitting}
      />

      <LandExpansionModal
        isOpen={isExpansionModalOpen}
        selectedOrigin={selectedExpansionOrigin}
        chunksCount={chunksCount}
        playerLevel={playerLevel}
        playerCoins={economy.focusCoins}
        currentEra={civState?.era ?? 'STONE_AGE'}
        buildings={civState?.buildings ?? []}
        villagers={civState?.villagers ?? []}
        founderRole={civState?.founderRole ?? null}
        founderRetired={civState?.founderRetired ?? false}
        founderLifecycle={civState?.founderLifecycle ?? null}
        lifetimeFocusMinutes={effectiveLifetimeFocusMinutes}
        onConfirm={handleConfirmExpandLand}
        onClose={handleCloseExpansionModal}
        isSubmitting={isSubmitting}
      />

      <FounderPickerModal
        isOpen={Boolean(!isLoading && civState && !civState.founderRole)}
        onSelectFounder={handleSelectFounder}
        isSubmitting={isSubmitting}
        error={founderModalError}
      />

      <EraAdvanceModal
        isOpen={isEraModalOpen}
        currentEra={civState?.era ?? 'STONE_AGE'}
        status={eraAdvanceStatus}
        onClose={() => {
          if (isSubmitting || isEraAdvanceInFlightRef.current) return;
          setIsEraModalOpen(false);
          setEraModalError(null);
          setEraAdvanceSuccessEra(null);
          setEraAdvancePaidCoins(null);
          setEraAdvanceRefundedCoins(null);
          setEraAdvanceRefundedCount(null);
        }}
        onAdvanceEra={handleAdvanceEra}
        isSubmitting={isSubmitting}
        error={eraModalError}
        successEra={eraAdvanceSuccessEra}
        paidFeeCoins={eraAdvancePaidCoins}
        refundedCoins={eraAdvanceRefundedCoins}
        refundedItemCount={eraAdvanceRefundedCount}
      />
    </div>
  );
};
