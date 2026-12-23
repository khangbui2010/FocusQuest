import React, { useState, useMemo, useRef, useCallback, useEffect, useLayoutEffect } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, MapPin, Plus, Sun, Sunrise, Sunset, Moon, Scissors, Link2 } from 'lucide-react';
import { CivilizationState } from '../../../core/civilization/civilizationState.ts';
import {
  BuildingDefinition,
  BuildingInstance,
  CivilizationEra,
  DraftBuildingGhost,
  DraftPathTile,
  PathTileRecord,
} from '../../../core/civilization/buildingTypes.ts';
import { GridCoordinate } from '../../../core/civilization/types.ts';
import { CHUNK_WIDTH, CHUNK_HEIGHT } from '../../../core/civilization/constants.ts';
import { GridMap } from '../../../core/civilization/gridMap.ts';
import { getBuildingDefinition, getLineTotalEffectAtLevel } from '../../../core/civilization/buildingCatalog.ts';
import {
  DraftGhostValidationReason,
  getDraftCrewSummary,
  validateDraftGhostAt,
} from '../../../core/civilization/buildDraft.ts';
import {
  EffectiveRailPreviewEntry,
  PATH_CARDINAL_DIRS,
  PATH_CONN_E,
  PATH_CONN_S,
  RailTileNode,
  applyRailStroke,
  computeEffectiveRailPathsForPreview,
  interpolateManhattanPath,
  snapPathTargetCardinal,
  stepCoordInDir,
  toPathCoordKey,
  validatePathPlacementOnGrid,
} from '../../../core/civilization/pathRules.ts';
import { isPathEraUnlocked } from '../../../core/civilization/pathPricing.ts';
import {
  MAP_DRAG_THRESHOLD_PX,
  MapPointerDragOrigin,
  reduceMapPointerPan,
  shouldLockMapPan,
} from './mapPointerController.ts';
import {
  Villager,
  getEffectiveVillagersForDisplay,
} from '../../../core/civilization/villager.ts';
import { VILLAGER_WANDER_TICK_MS } from '../../../core/civilization/villagerWander.ts';
import {
  ConstructionJob,
  getEraMatchedPlaceJobSpec,
  getPlaceJobForBuilding,
  getUpgradeJobsForBuilding,
  isChunkClearing,
} from '../../../core/civilization/jobs.ts';
import { renderBuildingIcon } from './BuildingCatalogPanel.tsx';
import {
  CLOCK_TILE_INDEX,
  ClockTileIcon,
  PixelSprite,
  VillagerSprite,
  getBuildingSprite,
  getConstructionSprite,
} from './spriteRegistry.ts';
import {
  CONSTRUCTION_TOOL_TILES,
  getConstructionToolSpec,
} from './constructionTools.ts';
export type { ConstructionToolSpec } from './constructionTools.ts';
export { CONSTRUCTION_TOOL_TILES, getConstructionToolSpec };
import { formatJobCountdown } from './jobProjection.ts';
import { useVillagerWander } from './useVillagerWander.ts';
import {
  ActiveVillagerEntry,
  MapCameraViewportState,
  sampleVillagerEntryFrame,
} from './villagerEntryAnimation.ts';
import {
  ActiveVillagerExit,
  sampleVillagerExitFrame,
} from './villagerExitAnimation.ts';
import { TERRAIN_DECOR_SEED, getCellDecor } from './terrainDecor.ts';
import { TerrainBitmapCanvas } from './TerrainBitmapCanvas.tsx';
import { PathBitmapCanvas } from './PathBitmapCanvas.tsx';
import { MapShadowsCanvas } from './MapShadowsCanvas.tsx';
import { BuildingShadowInput } from './shadowRenderer.ts';
import {
  TreeShadowRenderResult,
  getTreeShadowAnchorSpec,
} from './terrainBitmapRenderer.ts';
import {
  BuildingAnimationEffectLevel,
  MapAtmosphereEffectLevel,
  ShadowEffectLevel,
  ShadowUpdateMetrics,
} from '../../../core/graphics/graphicsSettings.ts';
import type { MapAtmosphereBackendKind } from '../../../core/graphics/shader/mapAtmospherePerformanceMonitor.ts';
import {
  BUILDING_ANIM_TICK_INTERVAL_MS,
  MAX_CONCURRENT_FRAME_ANIMATIONS,
  MAX_TOTAL_SMOKE_PARTICLES,
  computeCycleCssVariables,
  getSpriteAnimationDef,
  hasSpritePaletteCycle,
  resolveAnimationFrameIndex,
  selectActiveAnimatedBuildingIds,
  selectActiveSmokeAnchors,
} from '../../../core/visuals/buildingAnimations.ts';
import { getSharedSkyTimeSeconds } from '../graphics/ShaderOverlay.tsx';
import {
  SUN_TUNING,
  SunState,
  computeVillagerShadowCssVars,
  evaluateShadowRedrawGate,
  getFractionalGameMinutesFromSkyState,
  getSunShadowQuantizedKey,
  getSunState,
} from '../../../core/visuals/sunModel.ts';
import { ConstructionFence } from './ConstructionFence.tsx';
import {
  ActiveExpansionReveal,
  EXPANSION_IMPACT_MS,
  EXPANSION_SHAKE_DURATION_MS,
  doesFootprintOverlapChunkOrigin,
  isCellInChunk,
  prefersReducedMotion,
} from './expansionReveal.ts';
import {
  CameraSnapshot,
  CameraViewportSize,
  EXPANSION_CINEMATIC_MS,
  ExpansionFlowState,
  canSelectExpansionSlot,
  computeChunkCenterPan,
  computeRestoredPanFromSnapshot,
  createCameraSnapshot,
  easeInOutCubic,
  interpolatePan,
  isExpansionCandidatesVisible,
  isExpansionFlowActive,
  isManualCameraLocked,
} from './expansionCamera.ts';
import { ExpansionRevealOverlay } from './ExpansionRevealOverlay.tsx';
import { formatRewardAmount } from '../../utils/formatters.ts';
import {
  getLocalizedBuildingName,
  getLocalizedVillagerRoleName,
} from '../../utils/buildingI18n.ts';
import { MAP_CELL_PX, MAP_RENDER_MULTIPLIER } from './civilizationScale.ts';
import { useTranslation } from '../../../i18n/I18nContext.tsx';
import { DEFAULT_SKY_CLOCK_MS, SkyState, resolveSkyState } from '../../../core/visuals/dayNightCycle.ts';
import { isCellIlluminated, resolveActiveBuildingLights } from '../../../core/visuals/buildingLights.ts';
import { MapLightingOverlay } from './MapLightingOverlay.tsx';
import { MapAtmosphereOverlay } from '../graphics/MapAtmosphereOverlay.tsx';
import { getSkyHudLabel } from '../../utils/skyI18n.ts';
import {
  HitTestBuildingCandidate,
  computeBuildingRenderRect,
  computeBuildingTouchRect,
  computeYSortZIndex,
  hitTestBuildingAtMapPixel,
} from './buildingRenderMath.ts';

export {
  EXPANSION_CINEMATIC_MS,
  computeChunkCenterPan,
  easeInOutCubic,
  interpolatePan,
};

export interface MapGridViewProps {
  civilizationState: CivilizationState;
  placementDef: BuildingDefinition | null;
  onPlaceBuilding: (pos: GridCoordinate) => void;
  onInspectBuilding: (inst: BuildingInstance) => void;
  projectedJobs?: readonly ConstructionJob[];
  onInspectClearingChunk?: (job: ConstructionJob) => void;
  isSubmitting?: boolean;
  isExpansionMode?: boolean;
  expansionFlowState?: ExpansionFlowState;
  selectedExpansionOrigin?: GridCoordinate | null;
  onSelectExpansionSlot?: (origin: GridCoordinate) => void;
  onInvalidExpansionClick?: () => void;
  activeExpansionReveal?: ActiveExpansionReveal | null;
  unrevealedChunkOrigin?: GridCoordinate | null;
  onCinematicArrived?: () => void;
  onCameraReturnArrived?: () => void;
  activeVillagerEntries?: readonly ActiveVillagerEntry[];
  onVillagerEntryComplete?: (villagerId: string) => void;
  activeVillagerExits?: readonly ActiveVillagerExit[];
  onVillagerExitComplete?: (villagerId: string) => void;
  cameraViewportRef?: React.MutableRefObject<MapCameraViewportState | null>;
  skyState?: SkyState;
  shadowLevel?: ShadowEffectLevel;
  onShadowRenderDuration?: (durationMs: number, level: ShadowEffectLevel) => void;
  onShadowUpdateMetrics?: (metrics: ShadowUpdateMetrics) => void;
  mapAtmosphereLevel?: MapAtmosphereEffectLevel;
  onMapAtmosphereFrameRendered?: (durationMs: number, atMs: number) => void;
  onMapAtmosphereBackendChange?: (backend: MapAtmosphereBackendKind) => void;
  buildingAnimationLevel?: BuildingAnimationEffectLevel;
  onBuildingAnimationTick?: (durationMs: number, atMs: number, activeCount: number) => void;
  isMapVisible?: boolean;
  isBuildBarOpen?: boolean;
  hasClosedBuildTrigger?: boolean;
  draftGhosts?: readonly DraftBuildingGhost[];
  selectedGhostId?: string | null;
  conflictingGhostIds?: readonly string[];
  onPlaceGhost?: (pos: GridCoordinate) => void;
  onSelectGhost?: (ghostId: string | null) => void;
  onDeleteGhost?: (ghostId: string) => void;
  isPathToolActive?: boolean;
  draftPaths?: readonly DraftPathTile[];
  isPathBrushActive?: boolean;
  isPathEraserActive?: boolean;
  isPathUnlinkActive?: boolean;
  nextPathBrushEra?: CivilizationEra;
  remainingPathStock?: number;
  onCommitPathStroke?: (rawTrace: readonly GridCoordinate[], strokeId: string) => void;
  onRemoveDraftPathCoords?: (coords: readonly GridCoordinate[]) => void;
  onErasePlacedPaths?: (coords: readonly GridCoordinate[]) => void;
  onTogglePathEdge?: (coordA: GridCoordinate, coordB: GridCoordinate) => void;
}

export interface HoveredRailEdge {
  readonly coordA: GridCoordinate;
  readonly coordB: GridCoordinate;
  readonly orientation: 'vertical-boundary' | 'horizontal-boundary';
  readonly isConnected: boolean;
  readonly isBlocked: boolean;
}

export const PATH_EDGE_HIT_THRESHOLD = 0.42;

/**
 * Hit-tests the closest shared boundary between two orthogonally adjacent path tiles
 * (`placedPaths ∪ draftPaths`). Returns null when pointing at empty/building borders.
 */
export function hitTestRailEdgeAtFraction(params: {
  readonly exactX: number;
  readonly exactY: number;
  readonly previewMap: ReadonlyMap<string, EffectiveRailPreviewEntry>;
  readonly threshold?: number;
}): HoveredRailEdge | null {
  const { exactX, exactY, previewMap } = params;
  const threshold = params.threshold ?? PATH_EDGE_HIT_THRESHOLD;
  if (!Number.isFinite(exactX) || !Number.isFinite(exactY)) return null;

  const gx = Math.floor(exactX);
  const gy = Math.floor(exactY);
  const fx = exactX - gx;
  const fy = exactY - gy;
  const centerEntry = previewMap.get(toPathCoordKey({ x: gx, y: gy }));
  if (!centerEntry) return null;

  const distByBit: Record<number, number> = {
    1: fy,
    2: 1 - fx,
    4: 1 - fy,
    8: fx,
  };

  let bestDir: (typeof PATH_CARDINAL_DIRS)[number] | null = null;
  let bestDist = Infinity;
  let bestNeighbor: EffectiveRailPreviewEntry | null = null;

  for (const dirSpec of PATH_CARDINAL_DIRS) {
    const dist = distByBit[dirSpec.bit];
    if (dist > threshold) continue;
    const nbEntry = previewMap.get(toPathCoordKey(stepCoordInDir({ x: gx, y: gy }, dirSpec.bit)));
    if (!nbEntry) continue;
    if (dist < bestDist) {
      bestDist = dist;
      bestDir = dirSpec;
      bestNeighbor = nbEntry;
    }
  }

  if (!bestDir || !bestNeighbor) return null;

  const isEastOrSouth = bestDir.bit === PATH_CONN_E || bestDir.bit === PATH_CONN_S;
  const coordA: GridCoordinate = isEastOrSouth
    ? { x: centerEntry.x, y: centerEntry.y }
    : { x: bestNeighbor.x, y: bestNeighbor.y };
  const coordB: GridCoordinate = isEastOrSouth
    ? { x: bestNeighbor.x, y: bestNeighbor.y }
    : { x: centerEntry.x, y: centerEntry.y };

  return {
    coordA,
    coordB,
    orientation: coordA.y === coordB.y ? 'vertical-boundary' : 'horizontal-boundary',
    isConnected: (centerEntry.conn & bestDir.bit) !== 0,
    isBlocked: (centerEntry.blocked & bestDir.bit) !== 0,
  };
}

export const CELL_SIZE = MAP_CELL_PX;
export const ZOOM_PIXEL_DENOMINATOR = 16;
export const FOREST_MARGIN_CHUNKS = 2;
export const FOREST_MARGIN_CELLS = FOREST_MARGIN_CHUNKS * CHUNK_WIDTH;
export const EXPANSION_FOREST_MARGIN_CELLS = Math.max(FOREST_MARGIN_CELLS, CHUNK_WIDTH, CHUNK_HEIGHT);
const MIN_ZOOM = 0.5;
const EXPANSION_MIN_ZOOM = 0.375;
const MAX_ZOOM = 2.0;
const ZOOM_STEP = 0.25;
const WHEEL_ZOOM_STEP = 0.125;
const EMPTY_VILLAGERS: readonly Villager[] = [];
const EMPTY_JOBS: readonly ConstructionJob[] = [];
const EMPTY_VILLAGER_ENTRIES: readonly ActiveVillagerEntry[] = [];
const EMPTY_VILLAGER_EXITS: readonly ActiveVillagerExit[] = [];
const EMPTY_DRAFT_GHOSTS: readonly DraftBuildingGhost[] = [];
const EMPTY_PATHS: readonly PathTileRecord[] = [];
const EMPTY_DRAFT_PATHS: readonly DraftPathTile[] = [];
const EMPTY_STRING_ARRAY: readonly string[] = [];
const EMPTY_STRING_SET: ReadonlySet<string> = new Set<string>();

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function snapZoomToIntegerPixels(rawZoom: number, minZoom = MIN_ZOOM): number {
  const clamped = Math.min(MAX_ZOOM, Math.max(minZoom, rawZoom));
  const snapped = Math.round(clamped * ZOOM_PIXEL_DENOMINATOR) / ZOOM_PIXEL_DENOMINATOR;
  return Math.min(MAX_ZOOM, Math.max(minZoom, snapped));
}

export function computeExpansionFitZoom(
  mapWidthPx: number,
  mapHeightPx: number,
  viewportWidth = 360,
  viewportHeight = 420
): number {
  if (mapWidthPx <= 0 || mapHeightPx <= 0) return 1.0;
  const availableW = Math.max(200, viewportWidth - 24);
  const availableH = Math.max(200, viewportHeight - 24);
  const raw = Math.min(1.0, availableW / mapWidthPx, availableH / mapHeightPx);
  const clamped = Math.max(EXPANSION_MIN_ZOOM, Math.min(MAX_ZOOM, raw));
  const snapped = Math.floor(clamped * ZOOM_PIXEL_DENOMINATOR) / ZOOM_PIXEL_DENOMINATOR;
  return Math.max(EXPANSION_MIN_ZOOM, Math.min(MAX_ZOOM, snapped));
}

export function getPlacementPreviewLabel(
  isValid: boolean,
  reason: DraftGhostValidationReason | undefined,
  t: ReturnType<typeof useTranslation>['t'],
  requiredCrew?: number,
  availableCrew?: number
): string {
  if (isValid) return t('civ.map.placeValid');
  if (reason === 'CELL_OCCUPIED') return t('civ.map.placeOccupied');
  if (reason === 'GHOST_OVERLAP') return t('civ.map.placeGhostOverlap');
  if (reason === 'CREW_INSUFFICIENT') {
    return t('civ.map.placeCrewInsufficient', {
      required: requiredCrew ?? 1,
      available: availableCrew ?? 0,
    });
  }
  return t('civ.map.placeOutside');
}

export function getMapStageClassName(
  isDragging: boolean,
  isZoomTransitionActive = false
): string {
  if (isDragging || !isZoomTransitionActive) {
    return 'relative shrink-0';
  }
  return 'relative shrink-0 transition-transform duration-150 ease-out';
}

function scheduleImmediateCallback(cb: () => void): () => void {
  if (typeof requestAnimationFrame === 'function') {
    const rafId = requestAnimationFrame(() => cb());
    return () => cancelAnimationFrame(rafId);
  }
  const timerId = setTimeout(cb, 0);
  return () => clearTimeout(timerId);
}

interface GridCellProps {
  x: number;
  y: number;
  isUnlocked: boolean;
  isPlacementMode: boolean;
  isExpansionSelecting: boolean;
  onHover: (coord: GridCoordinate) => void;
  onCellClick: (coord: GridCoordinate, isUnlocked: boolean) => void;
}

const GridCell = React.memo<GridCellProps>(
  ({
    x,
    y,
    isUnlocked,
    isPlacementMode,
    isExpansionSelecting,
    onHover,
    onCellClick,
  }) => {
    const clickableLocked = isExpansionSelecting && !isUnlocked;

    return (
      <div
        data-cell-coord={`${x},${y}`}
        data-unlocked={isUnlocked ? 'true' : 'false'}
        onPointerEnter={isPlacementMode ? () => onHover({ x, y }) : undefined}
        onClick={
          isPlacementMode || clickableLocked
            ? () => onCellClick({ x, y }, isUnlocked)
            : undefined
        }
        style={{
          width: CELL_SIZE,
          height: CELL_SIZE,
        }}
        className={`box-border select-none ${
          isUnlocked
            ? isPlacementMode
              ? 'relative border-0 after:absolute after:inset-0 after:pointer-events-none hover:after:bg-emerald-300/35 cursor-crosshair'
              : 'border-0'
            : isPlacementMode
            ? 'border-0 cursor-crosshair'
            : clickableLocked
            ? 'border-0 cursor-not-allowed'
            : 'border-0 pointer-events-none'
        }`}
      />
    );
  }
);

GridCell.displayName = 'GridCell';

export const MapGridView: React.FC<MapGridViewProps> = ({
  civilizationState,
  placementDef,
  onPlaceBuilding,
  onInspectBuilding,
  projectedJobs,
  onInspectClearingChunk,
  isSubmitting = false,
  isExpansionMode = false,
  expansionFlowState,
  selectedExpansionOrigin = null,
  onSelectExpansionSlot,
  onInvalidExpansionClick,
  activeExpansionReveal = null,
  unrevealedChunkOrigin = null,
  onCinematicArrived,
  onCameraReturnArrived,
  activeVillagerEntries = EMPTY_VILLAGER_ENTRIES,
  onVillagerEntryComplete,
  activeVillagerExits = EMPTY_VILLAGER_EXITS,
  onVillagerExitComplete,
  cameraViewportRef,
  skyState,
  shadowLevel = 'full',
  onShadowRenderDuration,
  onShadowUpdateMetrics,
  mapAtmosphereLevel = 'full',
  onMapAtmosphereFrameRendered,
  onMapAtmosphereBackendChange,
  buildingAnimationLevel = 'off',
  onBuildingAnimationTick,
  isMapVisible = true,
  isBuildBarOpen = false,
  hasClosedBuildTrigger = false,
  draftGhosts = EMPTY_DRAFT_GHOSTS,
  selectedGhostId = null,
  conflictingGhostIds = EMPTY_STRING_ARRAY,
  onPlaceGhost,
  onSelectGhost,
  onDeleteGhost,
  isPathToolActive = false,
  draftPaths = EMPTY_DRAFT_PATHS,
  isPathBrushActive = false,
  isPathEraserActive = false,
  isPathUnlinkActive = false,
  nextPathBrushEra,
  remainingPathStock = 0,
  onCommitPathStroke,
  onRemoveDraftPathCoords,
  onErasePlacedPaths,
  onTogglePathEdge,
}) => {
  const { locale, t } = useTranslation();
  const effectiveJobs = projectedJobs ?? civilizationState.jobs ?? EMPTY_JOBS;
  const effectiveSkyState = skyState ?? resolveSkyState(DEFAULT_SKY_CLOCK_MS);
  const placedPaths = civilizationState.paths ?? EMPTY_PATHS;
  const shadowsEnabled = shadowLevel !== 'off';
  const sunState = useMemo(
    () => getSunState(getFractionalGameMinutesFromSkyState(effectiveSkyState)),
    [effectiveSkyState.cycleProgress, effectiveSkyState.gameMinutes]
  );

  const effectiveFlowState: ExpansionFlowState =
    expansionFlowState ?? (isExpansionMode ? 'EXPANSION_SELECTING' : 'NORMAL');
  const isExpansionActive = isExpansionFlowActive(effectiveFlowState) || isExpansionMode;
  const cameraLocked = isManualCameraLocked(effectiveFlowState);
  const effectivePathToolActive = Boolean(
    isPathToolActive || isPathBrushActive || isPathEraserActive || isPathUnlinkActive
  );
  const isPanLocked = shouldLockMapPan({
    cameraLocked,
    selectedBuildDef: placementDef,
    isPathToolActive: effectivePathToolActive,
  });
  const showCandidates = isExpansionCandidatesVisible(effectiveFlowState);
  const isExpansionSelecting = canSelectExpansionSlot(effectiveFlowState);
  const conflictingGhostSet = useMemo(
    () => new Set(conflictingGhostIds),
    [conflictingGhostIds]
  );

  const gridMap = useMemo(
    () => GridMap.fromSnapshot(civilizationState.grid),
    [civilizationState.grid]
  );

  const reducedMotion = prefersReducedMotion();

  const activeEntryIds = useMemo(() => {
    if (reducedMotion || activeVillagerEntries.length === 0) {
      return EMPTY_STRING_SET;
    }
    return new Set(activeVillagerEntries.map((entry) => entry.villager.id));
  }, [reducedMotion, activeVillagerEntries]);

  const [entryNowMs, setEntryNowMs] = useState<number>(() => Date.now());
  const onVillagerEntryCompleteRef = useRef(onVillagerEntryComplete);
  onVillagerEntryCompleteRef.current = onVillagerEntryComplete;

  useEffect(() => {
    if (activeVillagerEntries.length === 0) return;
    if (reducedMotion) {
      for (const entry of activeVillagerEntries) {
        onVillagerEntryCompleteRef.current?.(entry.villager.id);
      }
      return;
    }

    let rafId: number | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const now = Date.now();
      setEntryNowMs(now);
      let anyRemaining = false;
      for (const entry of activeVillagerEntries) {
        const elapsed = entry.previewElapsedMs ?? Math.max(0, now - entry.startedAt);
        if (elapsed >= entry.plan.totalDurationMs) {
          onVillagerEntryCompleteRef.current?.(entry.villager.id);
        } else {
          anyRemaining = true;
        }
      }
      if (!anyRemaining) return;
      if (typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(tick);
      } else {
        timerId = setTimeout(tick, 50);
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(tick);
    } else {
      timerId = setTimeout(tick, 50);
    }

    return () => {
      cancelled = true;
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      if (timerId !== null) {
        clearTimeout(timerId);
      }
    };
  }, [activeVillagerEntries, reducedMotion]);

  const visibleEntryFrames = useMemo(() => {
    if (reducedMotion || activeVillagerEntries.length === 0) {
      return [];
    }
    return activeVillagerEntries.map((entry) => {
      const elapsed =
        entry.previewElapsedMs ?? Math.max(0, entryNowMs - entry.startedAt);
      return {
        entry,
        frame: sampleVillagerEntryFrame(entry.plan, elapsed),
      };
    });
  }, [reducedMotion, activeVillagerEntries, entryNowMs]);

  const [exitNowMs, setExitNowMs] = useState<number>(() => Date.now());
  const onVillagerExitCompleteRef = useRef(onVillagerExitComplete);
  onVillagerExitCompleteRef.current = onVillagerExitComplete;

  useEffect(() => {
    if (activeVillagerExits.length === 0) return;
    if (reducedMotion) {
      for (const exit of activeVillagerExits) {
        onVillagerExitCompleteRef.current?.(exit.record.id);
      }
      return;
    }

    let rafId: number | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const now = Date.now();
      setExitNowMs(now);
      let anyRemaining = false;
      for (const exit of activeVillagerExits) {
        const elapsed = exit.previewElapsedMs ?? Math.max(0, now - exit.startedAt);
        if (elapsed >= exit.plan.totalDurationMs) {
          onVillagerExitCompleteRef.current?.(exit.record.id);
        } else {
          anyRemaining = true;
        }
      }
      if (!anyRemaining) return;
      if (typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(tick);
      } else {
        timerId = setTimeout(tick, 50);
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(tick);
    } else {
      timerId = setTimeout(tick, 50);
    }

    return () => {
      cancelled = true;
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      if (timerId !== null) {
        clearTimeout(timerId);
      }
    };
  }, [activeVillagerExits, reducedMotion]);

  const visibleExitFrames = useMemo(() => {
    if (reducedMotion || activeVillagerExits.length === 0) {
      return [];
    }
    return activeVillagerExits.map((exit) => {
      const elapsed = exit.previewElapsedMs ?? Math.max(0, exitNowMs - exit.startedAt);
      return {
        exit,
        frame: sampleVillagerExitFrame(exit.plan, elapsed),
      };
    });
  }, [reducedMotion, activeVillagerExits, exitNowMs]);

  const suppressedVillagerIds = useMemo(() => {
    if (reducedMotion || (activeEntryIds.size === 0 && activeVillagerExits.length === 0)) {
      return EMPTY_STRING_SET;
    }
    const merged = new Set<string>(activeEntryIds);
    for (const exit of activeVillagerExits) {
      merged.add(exit.record.id);
    }
    return merged;
  }, [reducedMotion, activeEntryIds, activeVillagerExits]);

  const displayVillagers = useMemo(
    () =>
      getEffectiveVillagersForDisplay(
        civilizationState.villagers ?? EMPTY_VILLAGERS,
        civilizationState.founderRole,
        civilizationState.founderRetired,
        civilizationState.founderLifecycle
      ),
    [
      civilizationState.villagers,
      civilizationState.founderRole,
      civilizationState.founderRetired,
      civilizationState.founderLifecycle,
    ]
  );

  const villagerWanderStates = useVillagerWander({
    villagers: displayVillagers,
    buildings: civilizationState.buildings,
    gridMap,
    paths: placedPaths,
    isPaused: isExpansionActive || cameraLocked,
    reducedMotion,
    suppressedVillagerIds,
  });

  const boundingBox = useMemo(() => gridMap.getBoundingBox(), [gridMap]);

  const effectiveMargin = isExpansionActive ? EXPANSION_FOREST_MARGIN_CELLS : FOREST_MARGIN_CELLS;

  const renderBox = useMemo(
    () => ({
      minX: boundingBox.minX - effectiveMargin,
      maxX: boundingBox.maxX + effectiveMargin,
      minY: boundingBox.minY - effectiveMargin,
      maxY: boundingBox.maxY + effectiveMargin,
      width: boundingBox.width + effectiveMargin * 2,
      height: boundingBox.height + effectiveMargin * 2,
    }),
    [boundingBox, effectiveMargin]
  );

  const mapWidthPx = renderBox.width * CELL_SIZE;
  const mapHeightPx = renderBox.height * CELL_SIZE;

  const activeBuildingLights = useMemo(
    () =>
      resolveActiveBuildingLights({
        buildings: civilizationState.buildings,
        jobs: effectiveJobs,
        chunks: civilizationState.grid.chunks,
        activeResidentsCount: displayVillagers.length,
        skyPhase: effectiveSkyState.phase,
        lightFactor: effectiveSkyState.lightFactor,
      }),
    [
      civilizationState.buildings,
      effectiveJobs,
      civilizationState.grid.chunks,
      displayVillagers.length,
      effectiveSkyState.phase,
      effectiveSkyState.lightFactor,
    ]
  );

  const atmosphereBuildingBoxes = useMemo(() => {
    if (mapAtmosphereLevel === 'off') return [];
    const boxes: { minX: number; minY: number; maxX: number; maxY: number }[] = [];
    for (let i = 0; i < civilizationState.buildings.length; i++) {
      const b = civilizationState.buildings[i];
      const def = getBuildingDefinition(b.definitionId);
      const w = def?.footprint.width ?? 1;
      const h = def?.footprint.height ?? 1;
      boxes.push({
        minX: b.position.x,
        minY: b.position.y,
        maxX: b.position.x + w,
        maxY: b.position.y + h,
      });
    }
    return boxes;
  }, [mapAtmosphereLevel, civilizationState.buildings]);

  const atmosphereVegetationAnchors = useMemo(() => {
    if (mapAtmosphereLevel === 'off') return [];
    const checkUnlocked = (cx: number, cy: number): boolean => {
      if (unrevealedChunkOrigin && isCellInChunk({ x: cx, y: cy }, unrevealedChunkOrigin)) {
        return false;
      }
      return gridMap.isCellUnlocked(cx, cy);
    };
    const anchors: { x: number; y: number }[] = [];
    for (let y = renderBox.minY; y < renderBox.minY + renderBox.height; y++) {
      for (let x = renderBox.minX; x < renderBox.minX + renderBox.width; x++) {
        const decor = getCellDecor(
          x,
          y,
          checkUnlocked(x, y),
          TERRAIN_DECOR_SEED,
          checkUnlocked
        );
        if (decor.overlayTile !== null && getTreeShadowAnchorSpec(decor.overlayTile)) {
          anchors.push({ x, y });
        }
      }
    }
    return anchors;
  }, [
    mapAtmosphereLevel,
    renderBox.minX,
    renderBox.minY,
    renderBox.width,
    renderBox.height,
    gridMap,
    unrevealedChunkOrigin,
  ]);

  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoverCoord, setHoverCoord] = useState<GridCoordinate | null>(null);
  const [hoveredBuildingId, setHoveredBuildingId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isZoomTransitionActive, setIsZoomTransitionActive] = useState(false);
  const [liveRawTrace, setLiveRawTrace] = useState<readonly GridCoordinate[]>([]);
  const [liveEraseCoords, setLiveEraseCoords] = useState<readonly GridCoordinate[]>([]);
  const [hoveredRailEdge, setHoveredRailEdge] = useState<HoveredRailEdge | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const shakeLayerRef = useRef<HTMLDivElement>(null);
  const onBuildingAnimationTickRef = useRef(onBuildingAnimationTick);
  onBuildingAnimationTickRef.current = onBuildingAnimationTick;
  const lightFactorRef = useRef(effectiveSkyState.lightFactor);
  lightFactorRef.current = effectiveSkyState.lightFactor;
  const wasExpansionActiveRef = useRef<boolean>(isExpansionActive);
  const savedCameraRef = useRef<CameraSnapshot | null>(null);
  const didReturnViaCinematicRef = useRef<boolean>(false);
  const zoomTransitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cinematicRafRef = useRef<number | null>(null);
  const immediateFinishCancelRef = useRef<(() => void) | null>(null);
  const viewportSizeRef = useRef<CameraViewportSize>({ width: 0, height: 0 });
  const panRef = useRef(pan);
  panRef.current = pan;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const renderBoxRef = useRef(renderBox);
  renderBoxRef.current = renderBox;
  const onCinematicArrivedRef = useRef(onCinematicArrived);
  onCinematicArrivedRef.current = onCinematicArrived;
  const onCameraReturnArrivedRef = useRef(onCameraReturnArrived);
  onCameraReturnArrivedRef.current = onCameraReturnArrived;

  const clearZoomTransitionTimer = useCallback(() => {
    if (zoomTransitionTimerRef.current !== null) {
      clearTimeout(zoomTransitionTimerRef.current);
      zoomTransitionTimerRef.current = null;
    }
  }, []);

  const triggerButtonZoomTransition = useCallback(() => {
    clearZoomTransitionTimer();
    setIsZoomTransitionActive(true);
    zoomTransitionTimerRef.current = setTimeout(() => {
      setIsZoomTransitionActive(false);
      zoomTransitionTimerRef.current = null;
    }, 160);
  }, [clearZoomTransitionTimer]);

  const cancelCinematicMotion = useCallback(() => {
    if (cinematicRafRef.current !== null) {
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(cinematicRafRef.current);
      }
      cinematicRafRef.current = null;
    }
    if (immediateFinishCancelRef.current) {
      immediateFinishCancelRef.current();
      immediateFinishCancelRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearZoomTransitionTimer();
      cancelCinematicMotion();
    };
  }, [clearZoomTransitionTimer, cancelCinematicMotion]);

  const syncCameraViewportRef = useCallback(() => {
    if (!cameraViewportRef) return;
    cameraViewportRef.current = {
      pan: panRef.current,
      zoom: zoomRef.current,
      viewport: viewportSizeRef.current,
      renderBox: renderBoxRef.current,
      cellSize: CELL_SIZE,
    };
  }, [cameraViewportRef]);

  useEffect(() => {
    syncCameraViewportRef();
  }, [pan, zoom, renderBox, syncCameraViewportRef]);

  // Track viewport size safely for snapshot completeness and resize resilience
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = (width: number, height: number) => {
      viewportSizeRef.current = {
        width: Math.max(0, Math.round(width)),
        height: Math.max(0, Math.round(height)),
      };
      syncCameraViewportRef();
    };

    const rect = el.getBoundingClientRect();
    updateSize(rect.width, rect.height);

    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      updateSize(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, [syncCameraViewportRef]);

  const hasMovedRef = useRef<boolean>(false);
  const dragStartRef = useRef<MapPointerDragOrigin | null>(null);
  const capturedPointerIdRef = useRef<number | null>(null);
  const pathStrokeSeqRef = useRef<number>(0);
  const pathStrokeStateRef = useRef<{
    mode: 'paint' | 'erase';
    pointerId: number;
    anchor: GridCoordinate;
    lastCoord: GridCoordinate;
    rawTrace: GridCoordinate[];
    coords: GridCoordinate[];
    seenKeys: Set<string>;
    placedPathKeys: Set<string>;
    draftPathKeys: Set<string>;
  } | null>(null);

  // Clear any in-progress drag immediately if camera or pan becomes locked
  useEffect(() => {
    if (cameraLocked || isPanLocked) {
      dragStartRef.current = null;
      capturedPointerIdRef.current = null;
      setIsDragging(false);
      if (cameraLocked) {
        clearZoomTransitionTimer();
        setIsZoomTransitionActive(false);
      }
    }
  }, [cameraLocked, isPanLocked, clearZoomTransitionTimer]);

  useEffect(() => {
    if ((!isPathBrushActive && !isPathEraserActive) || cameraLocked || isExpansionActive) {
      pathStrokeStateRef.current = null;
      setLiveRawTrace([]);
      setLiveEraseCoords([]);
    }
  }, [isPathBrushActive, isPathEraserActive, cameraLocked, isExpansionActive]);

  useEffect(() => {
    if (!isPathUnlinkActive || cameraLocked || isExpansionActive) {
      setHoveredRailEdge(null);
    }
  }, [isPathUnlinkActive, cameraLocked, isExpansionActive]);

  // UX-5.1 Persistent Camera Snapshot: capture without moving camera or changing zoom on entry;
  // clear cleanly on return to NORMAL without introducing any abrupt jump.
  useEffect(() => {
    if (isExpansionActive) {
      if (!wasExpansionActiveRef.current) {
        savedCameraRef.current = createCameraSnapshot(
          panRef.current,
          zoomRef.current,
          viewportSizeRef.current,
          renderBoxRef.current
        );
        didReturnViaCinematicRef.current = false;
        wasExpansionActiveRef.current = true;
      }
    } else if (wasExpansionActiveRef.current) {
      const restored = savedCameraRef.current;
      savedCameraRef.current = null;
      wasExpansionActiveRef.current = false;
      if (!didReturnViaCinematicRef.current && restored) {
        setZoom(restored.zoom);
        setPan(computeRestoredPanFromSnapshot(restored, renderBoxRef.current, CELL_SIZE));
      }
      didReturnViaCinematicRef.current = false;
    }
  }, [isExpansionActive]);

  // UX-5.1 Cinematic Recenter: on CINEMATIC_MOVING with selectedExpansionOrigin, glide pan smoothly
  // to center on the chosen chunk while keeping current zoom untouched.
  useEffect(() => {
    if (effectiveFlowState !== 'CINEMATIC_MOVING' || !selectedExpansionOrigin) {
      return;
    }
    cancelCinematicMotion();
    clearZoomTransitionTimer();
    setIsZoomTransitionActive(false);

    const startPan = { x: panRef.current.x, y: panRef.current.y };
    const currentZoom = zoomRef.current;
    const currentBox = renderBoxRef.current;
    const targetPan = computeChunkCenterPan(
      selectedExpansionOrigin,
      currentBox.minX,
      currentBox.minY,
      currentBox.width * CELL_SIZE,
      currentBox.height * CELL_SIZE,
      currentZoom
    );

    if (
      (startPan.x === targetPan.x && startPan.y === targetPan.y) ||
      prefersReducedMotion() ||
      typeof requestAnimationFrame !== 'function' ||
      typeof performance === 'undefined'
    ) {
      setPan(targetPan);
      immediateFinishCancelRef.current = scheduleImmediateCallback(() => {
        immediateFinishCancelRef.current = null;
        onCinematicArrivedRef.current?.();
      });
      return cancelCinematicMotion;
    }

    const startedAt = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / EXPANSION_CINEMATIC_MS);
      setPan(interpolatePan(startPan, targetPan, progress));
      if (progress < 1) {
        cinematicRafRef.current = requestAnimationFrame(step);
      } else {
        cinematicRafRef.current = null;
        onCinematicArrivedRef.current?.();
      }
    };
    cinematicRafRef.current = requestAnimationFrame(step);

    return cancelCinematicMotion;
  }, [
    effectiveFlowState,
    selectedExpansionOrigin,
    cancelCinematicMotion,
    clearZoomTransitionTimer,
  ]);

  // UX-5.1 Camera Returning: glide pan smoothly from chunk center back to initial snapshot
  // (compensating for any stage center shift caused by newly unlocked West/North/East/South chunks)
  // and preserve the original zoom.
  useEffect(() => {
    if (effectiveFlowState !== 'CAMERA_RETURNING') {
      return;
    }
    cancelCinematicMotion();
    clearZoomTransitionTimer();
    setIsZoomTransitionActive(false);

    const snapshot = savedCameraRef.current;
    if (!snapshot) {
      didReturnViaCinematicRef.current = true;
      immediateFinishCancelRef.current = scheduleImmediateCallback(() => {
        immediateFinishCancelRef.current = null;
        onCameraReturnArrivedRef.current?.();
      });
      return cancelCinematicMotion;
    }

    if (zoomRef.current !== snapshot.zoom) {
      setZoom(snapshot.zoom);
    }

    const startPan = { x: panRef.current.x, y: panRef.current.y };
    const initialTarget = computeRestoredPanFromSnapshot(
      snapshot,
      renderBoxRef.current,
      CELL_SIZE
    );

    if (
      (startPan.x === initialTarget.x && startPan.y === initialTarget.y) ||
      prefersReducedMotion() ||
      typeof requestAnimationFrame !== 'function' ||
      typeof performance === 'undefined'
    ) {
      setPan(initialTarget);
      didReturnViaCinematicRef.current = true;
      immediateFinishCancelRef.current = scheduleImmediateCallback(() => {
        immediateFinishCancelRef.current = null;
        onCameraReturnArrivedRef.current?.();
      });
      return cancelCinematicMotion;
    }

    const startedAt = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / EXPANSION_CINEMATIC_MS);
      const liveTarget = computeRestoredPanFromSnapshot(
        snapshot,
        renderBoxRef.current,
        CELL_SIZE
      );
      setPan(interpolatePan(startPan, liveTarget, progress));
      if (progress < 1) {
        cinematicRafRef.current = requestAnimationFrame(step);
      } else {
        cinematicRafRef.current = null;
        didReturnViaCinematicRef.current = true;
        onCameraReturnArrivedRef.current?.();
      }
    };
    cinematicRafRef.current = requestAnimationFrame(step);

    return cancelCinematicMotion;
  }, [effectiveFlowState, cancelCinematicMotion, clearZoomTransitionTimer]);

  // Synchronously keep target chunk dead-center before paint whenever bounding box changes during
  // CHOPPING / TERRAIN_UPDATING (zero 1-frame flicker on West/North/East/South growth).
  useIsomorphicLayoutEffect(() => {
    if (
      !selectedExpansionOrigin ||
      (effectiveFlowState !== 'CHOPPING' && effectiveFlowState !== 'TERRAIN_UPDATING')
    ) {
      return;
    }
    const targetPan = computeChunkCenterPan(
      selectedExpansionOrigin,
      renderBox.minX,
      renderBox.minY,
      mapWidthPx,
      mapHeightPx,
      zoom
    );
    if (panRef.current.x !== targetPan.x || panRef.current.y !== targetPan.y) {
      setPan(targetPan);
    }
  }, [effectiveFlowState, selectedExpansionOrigin, renderBox.minX, renderBox.minY, mapWidthPx, mapHeightPx, zoom]);

  const availableExpansionSlots = useMemo(
    () =>
      showCandidates
        ? gridMap
            .getAvailableExpansionSlots()
            .filter((slot) => !isChunkClearing(slot, effectiveJobs))
        : [],
    [showCandidates, gridMap, effectiveJobs]
  );

  const clearingJobs = useMemo(
    () => effectiveJobs.filter((job) => job.kind === 'expand' && Boolean(job.origin)),
    [effectiveJobs]
  );

  const isCellUnlockedFn = useCallback(
    (cx: number, cy: number) => {
      if (unrevealedChunkOrigin && isCellInChunk({ x: cx, y: cy }, unrevealedChunkOrigin)) {
        return false;
      }
      return gridMap.isCellUnlocked(cx, cy);
    },
    [gridMap, unrevealedChunkOrigin]
  );

  const cells = useMemo(() => {
    const list: { x: number; y: number; unlocked: boolean }[] = [];
    for (let y = renderBox.minY; y <= renderBox.maxY; y++) {
      for (let x = renderBox.minX; x <= renderBox.maxX; x++) {
        const visuallyLockedByReveal =
          Boolean(unrevealedChunkOrigin) && isCellInChunk({ x, y }, unrevealedChunkOrigin);
        list.push({
          x,
          y,
          unlocked: !visuallyLockedByReveal && gridMap.isCellUnlocked(x, y),
        });
      }
    }
    return list;
  }, [renderBox, gridMap, unrevealedChunkOrigin]);

  const placementValidation = useMemo(() => {
    if (!placementDef || !hoverCoord) return null;
    return validateDraftGhostAt(
      civilizationState,
      draftGhosts,
      hoverCoord,
      placementDef,
      unrevealedChunkOrigin
    );
  }, [civilizationState, draftGhosts, placementDef, hoverCoord, unrevealedChunkOrigin]);

  const activeMinZoom = isExpansionActive ? EXPANSION_MIN_ZOOM : MIN_ZOOM;

  const clampZoom = (val: number): number => snapZoomToIntegerPixels(val, activeMinZoom);

  const handleZoomIn = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (cameraLocked) return;
      triggerButtonZoomTransition();
      setZoom((z) => clampZoom(z + ZOOM_STEP));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeMinZoom, cameraLocked, triggerButtonZoomTransition]
  );

  const handleZoomOut = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (cameraLocked) return;
      triggerButtonZoomTransition();
      setZoom((z) => clampZoom(z - ZOOM_STEP));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeMinZoom, cameraLocked, triggerButtonZoomTransition]
  );

  const handleResetZoom = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (cameraLocked) return;
      triggerButtonZoomTransition();
      setZoom(1.0);
    },
    [cameraLocked, triggerButtonZoomTransition]
  );

  const handleRecenter = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (cameraLocked) return;
      triggerButtonZoomTransition();
      setPan({ x: 0, y: 0 });
      setZoom(1.0);
    },
    [cameraLocked, triggerButtonZoomTransition]
  );

  const clientToExactGridCoord = useCallback(
    (clientX: number, clientY: number): { exactX: number; exactY: number; coord: GridCoordinate } | null => {
      const stageEl = stageRef.current;
      if (!stageEl) return null;
      const rect = stageEl.getBoundingClientRect();
      const box = renderBoxRef.current;
      if (rect.width <= 0 || rect.height <= 0 || box.width <= 0 || box.height <= 0) {
        return null;
      }
      const cellScreenW = rect.width / box.width;
      const cellScreenH = rect.height / box.height;
      const exactX = (clientX - rect.left) / cellScreenW + box.minX;
      const exactY = (clientY - rect.top) / cellScreenH + box.minY;
      const gx = Math.floor(exactX);
      const gy = Math.floor(exactY);
      if (gx < box.minX || gx > box.maxX || gy < box.minY || gy > box.maxY) {
        return null;
      }
      return { exactX, exactY, coord: { x: gx, y: gy } };
    },
    []
  );

  const clientToGridCoord = useCallback(
    (clientX: number, clientY: number): GridCoordinate | null =>
      clientToExactGridCoord(clientX, clientY)?.coord ?? null,
    [clientToExactGridCoord]
  );

  const isBuildOrToolPassThrough = Boolean(
    placementDef || isBuildBarOpen || isExpansionActive || effectivePathToolActive
  );

  useEffect(() => {
    if (isBuildOrToolPassThrough || cameraLocked) {
      setHoveredBuildingId(null);
    }
  }, [isBuildOrToolPassThrough, cameraLocked]);

  const buildingRenderEntries = useMemo(() => {
    return civilizationState.buildings.map((inst) => {
      const def = getBuildingDefinition(inst.definitionId);
      const baseSprite = getBuildingSprite(inst.definitionId, inst.level);
      const placeJob = getPlaceJobForBuilding(inst.id, effectiveJobs);
      const upgradeJobs = getUpgradeJobsForBuilding(inst.id, effectiveJobs);
      const nextUpgrade = upgradeJobs[0];
      const constructionSprite = placeJob
        ? getConstructionSprite(
            inst.definitionId,
            placeJob.remainingSeconds,
            placeJob.totalSeconds,
            inst.level
          )
        : null;
      const sprite = constructionSprite ?? baseSprite;
      const footprint = def?.footprint ?? { width: 1, height: 1 };
      const rect = computeBuildingRenderRect({
        position: inst.position,
        footprint,
        sprite,
        renderMinX: renderBox.minX,
        renderMinY: renderBox.minY,
        cellSize: CELL_SIZE,
      });
      const zIndex = computeYSortZIndex({
        bottomEdgeRow: inst.position.y + footprint.height,
        renderMinY: renderBox.minY,
      });
      return {
        inst,
        def,
        footprint,
        sprite,
        placeJob,
        nextUpgrade,
        rect,
        zIndex,
      };
    });
  }, [civilizationState.buildings, effectiveJobs, renderBox.minX, renderBox.minY]);

  const buildingHitCandidates = useMemo<readonly HitTestBuildingCandidate[]>(
    () =>
      buildingRenderEntries
        .map((entry) => ({
          building: entry.inst,
          footprint: entry.footprint,
          sprite: entry.sprite,
          zIndex: entry.zIndex,
          isUnderConstruction: Boolean(entry.placeJob),
        }))
        .sort((a, b) => {
          if (b.zIndex !== a.zIndex) return b.zIndex - a.zIndex;
          return b.building.placedAt - a.building.placedAt;
        }),
    [buildingRenderEntries]
  );

  const buildingShadowInputs = useMemo<readonly BuildingShadowInput[]>(
    () =>
      buildingRenderEntries.map((entry) => ({
        id: entry.inst.id,
        gridX: entry.inst.position.x,
        gridY: entry.inst.position.y,
        footprint: entry.footprint,
        sprite: entry.sprite,
      })),
    [buildingRenderEntries]
  );

  // P8.23: Building animation candidates (palette cycling, frame deltas, smoke wisps)
  const buildingAnimationCandidates = useMemo(() => {
    if (buildingAnimationLevel === 'off' || reducedMotion || !isMapVisible) {
      const frameDefsByBuilding = new Map() as Map<string, ReturnType<typeof getSpriteAnimationDef>>;
      const activeFrameBuildingIds = new Set() as Set<string>;
      const smokeAnchorsByBuilding = new Map() as ReturnType<typeof selectActiveSmokeAnchors>;
      return {
        hasAnyCycle: false,
        frameDefsByBuilding,
        activeFrameBuildingIds,
        smokeAnchorsByBuilding,
        totalActiveCount: 0,
      };
    }

    const vpW = viewportSizeRef.current.width > 0 ? viewportSizeRef.current.width : 360;
    const vpH = viewportSizeRef.current.height > 0 ? viewportSizeRef.current.height : 420;
    const centerMapX = renderBox.minX + renderBox.width * 0.5 - pan.x / Math.max(0.25, zoom * CELL_SIZE);
    const centerMapY = renderBox.minY + renderBox.height * 0.5 - pan.y / Math.max(0.25, zoom * CELL_SIZE);
    const halfSpanX = vpW / (2 * Math.max(0.25, zoom * CELL_SIZE)) + 3;
    const halfSpanY = vpH / (2 * Math.max(0.25, zoom * CELL_SIZE)) + 3;
    const useViewportCull = viewportSizeRef.current.width > 0 && viewportSizeRef.current.height > 0;

    let hasAnyCycle = false;
    let cycleCount = 0;
    const frameDefsByBuilding = new Map<string, ReturnType<typeof getSpriteAnimationDef>>();
    const frameCandidates: { buildingId: string; distanceToCenterSq: number }[] = [];
    const smokeCandidates: { buildingId: string; spriteId: string; distanceToCenterSq: number }[] = [];

    for (let i = 0; i < buildingRenderEntries.length; i++) {
      const entry = buildingRenderEntries[i];
      if (entry.placeJob || !entry.sprite) continue;
      const cx = entry.inst.position.x + entry.footprint.width * 0.5;
      const cy = entry.inst.position.y + entry.footprint.height * 0.5;
      const dx = cx - centerMapX;
      const dy = cy - centerMapY;
      if (useViewportCull && (Math.abs(dx) > halfSpanX + entry.footprint.width || Math.abs(dy) > halfSpanY + entry.footprint.height)) {
        continue;
      }
      const distSq = dx * dx + dy * dy;

      if (hasSpritePaletteCycle(entry.sprite.id)) {
        hasAnyCycle = true;
        cycleCount += 1;
      }

      if (buildingAnimationLevel === 'full') {
        const animDef = getSpriteAnimationDef(entry.sprite.id);
        if (animDef && animDef.frames.length > 1) {
          frameDefsByBuilding.set(entry.inst.id, animDef);
          frameCandidates.push({ buildingId: entry.inst.id, distanceToCenterSq: distSq });
        }
        smokeCandidates.push({
          buildingId: entry.inst.id,
          spriteId: entry.sprite.id,
          distanceToCenterSq: distSq,
        });
      }
    }

    const activeFrameBuildingIds = selectActiveAnimatedBuildingIds(
      frameCandidates,
      MAX_CONCURRENT_FRAME_ANIMATIONS
    );
    const smokeAnchorsByBuilding = selectActiveSmokeAnchors(
      smokeCandidates,
      MAX_TOTAL_SMOKE_PARTICLES
    );

    return {
      hasAnyCycle,
      frameDefsByBuilding,
      activeFrameBuildingIds,
      smokeAnchorsByBuilding,
      totalActiveCount: cycleCount + activeFrameBuildingIds.size,
    };
  }, [
    buildingAnimationLevel,
    reducedMotion,
    isMapVisible,
    buildingRenderEntries,
    renderBox.minX,
    renderBox.minY,
    renderBox.width,
    renderBox.height,
    pan.x,
    pan.y,
    zoom,
  ]);

  const activeSmokeAnchorsByBuilding = buildingAnimationCandidates.smokeAnchorsByBuilding;
  const buildingAnimCandidatesRef = useRef(buildingAnimationCandidates);
  buildingAnimCandidatesRef.current = buildingAnimationCandidates;

  // Single shared 8 FPS timer updating CSS custom properties & frame-delta DOM classes (ZERO React re-renders)
  useEffect(() => {
    const rootEl = shakeLayerRef.current;
    const clearCycleVars = () => {
      if (!rootEl) return;
      for (let i = 0; i < 4; i++) rootEl.style.removeProperty(`--fq-flame-${i}`);
      for (let i = 0; i < 3; i++) rootEl.style.removeProperty(`--fq-water-${i}`);
    };

    const hasWork =
      buildingAnimationCandidates.hasAnyCycle ||
      buildingAnimationCandidates.activeFrameBuildingIds.size > 0;

    if (
      buildingAnimationLevel === 'off' ||
      reducedMotion ||
      !isMapVisible ||
      !hasWork ||
      typeof window === 'undefined'
    ) {
      clearCycleVars();
      return;
    }

    let intervalId: ReturnType<typeof setInterval> | null = null;

    const applyTick = () => {
      const target = shakeLayerRef.current;
      if (!target || (typeof document !== 'undefined' && document.hidden)) return;
      const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
      const elapsedSec = getSharedSkyTimeSeconds();
      const latest = buildingAnimCandidatesRef.current;

      if (latest.hasAnyCycle) {
        const vars = computeCycleCssVariables(elapsedSec, lightFactorRef.current);
        for (const [k, v] of Object.entries(vars)) {
          target.style.setProperty(k, v);
        }
      }

      if (buildingAnimationLevel === 'full' && latest.activeFrameBuildingIds.size > 0) {
        const nodes = target.querySelectorAll<SVGGElement>('.fq-sprite-anim-frames[data-anim-building-id]');
        for (let i = 0; i < nodes.length; i++) {
          const group = nodes[i];
          const bId = group.getAttribute('data-anim-building-id');
          if (!bId || !latest.activeFrameBuildingIds.has(bId)) continue;
          const def = latest.frameDefsByBuilding.get(bId);
          if (!def) continue;
          const nextFrame = resolveAnimationFrameIndex(def, elapsedSec);
          const prevFrame = Number(group.getAttribute('data-active-frame') ?? '0');
          if (nextFrame === prevFrame) continue;
          group.setAttribute('data-active-frame', String(nextFrame));
          const frameNodes = group.querySelectorAll<SVGGElement>('[data-anim-frame]');
          for (let f = 0; f < frameNodes.length; f++) {
            const fn = frameNodes[f];
            if (Number(fn.getAttribute('data-anim-frame')) === nextFrame) {
              fn.classList.add('fq-anim-frame-active');
            } else {
              fn.classList.remove('fq-anim-frame-active');
            }
          }
        }
      }

      const t1 = typeof performance !== 'undefined' ? performance.now() : 0;
      onBuildingAnimationTickRef.current?.(
        Math.max(0, t1 - t0),
        t1,
        latest.totalActiveCount
      );
    };

    const startTimer = () => {
      if (intervalId !== null) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      applyTick();
      intervalId = setInterval(applyTick, BUILDING_ANIM_TICK_INTERVAL_MS);
    };

    const stopTimer = () => {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        stopTimer();
      } else {
        startTimer();
      }
    };

    startTimer();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      stopTimer();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      clearCycleVars();
    };
  }, [
    buildingAnimationLevel,
    reducedMotion,
    isMapVisible,
    buildingAnimationCandidates.hasAnyCycle,
    buildingAnimationCandidates.activeFrameBuildingIds.size,
  ]);

  // Coordinated sun-driven shadow throttle (400 ms min interval; structural changes bypass immediately)
  const [effectiveShadowSunState, setEffectiveShadowSunState] = useState<SunState>(() => sunState);
  const latestSunStateRef = useRef<SunState>(sunState);
  latestSunStateRef.current = sunState;
  const lastShadowSunKeyRef = useRef<string>(getSunShadowQuantizedKey(sunState));
  const lastShadowSunDrawAtRef = useRef<number | null>(null);
  const deferredShadowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const shadowStructuralSignature = useMemo(() => {
    const bSig = buildingShadowInputs
      .map(
        (b) =>
          `${b.id}:${b.gridX},${b.gridY}:${b.footprint.width}x${b.footprint.height}:${b.sprite?.id ?? 'none'}`
      )
      .join('|');
    return `${renderBox.minX}:${renderBox.minY}:${renderBox.width}x${renderBox.height}:${shadowLevel}:${civilizationState.grid.chunks.length}:${bSig}`;
  }, [renderBox.minX, renderBox.minY, renderBox.width, renderBox.height, shadowLevel, civilizationState.grid.chunks.length, buildingShadowInputs]);
  const lastShadowStructuralSigRef = useRef<string>(shadowStructuralSignature);

  useEffect(() => {
    const nowMs = Date.now();
    const nextSunKey = getSunShadowQuantizedKey(sunState);
    const structuralChanged = lastShadowStructuralSigRef.current !== shadowStructuralSignature;
    const sunChanged = lastShadowSunKeyRef.current !== nextSunKey;

    const decision = evaluateShadowRedrawGate({
      nowMs,
      lastSunDrawAtMs: lastShadowSunDrawAtRef.current,
      structuralChanged,
      sunChanged,
      minIntervalMs: SUN_TUNING.SHADOW_MIN_REDRAW_INTERVAL_MS,
    });

    if (decision.shouldDrawNow) {
      if (deferredShadowTimerRef.current !== null) {
        clearTimeout(deferredShadowTimerRef.current);
        deferredShadowTimerRef.current = null;
      }
      lastShadowStructuralSigRef.current = shadowStructuralSignature;
      lastShadowSunKeyRef.current = nextSunKey;
      if (decision.reason === 'sun') {
        lastShadowSunDrawAtRef.current = nowMs;
      }
      setEffectiveShadowSunState(sunState);
      return;
    }

    if (decision.reason === 'deferred' && deferredShadowTimerRef.current === null) {
      deferredShadowTimerRef.current = setTimeout(() => {
        deferredShadowTimerRef.current = null;
        const latest = latestSunStateRef.current;
        lastShadowSunKeyRef.current = getSunShadowQuantizedKey(latest);
        lastShadowSunDrawAtRef.current = Date.now();
        setEffectiveShadowSunState(latest);
      }, decision.delayMs);
    }
  }, [sunState, shadowStructuralSignature]);

  useEffect(() => {
    return () => {
      if (deferredShadowTimerRef.current !== null) {
        clearTimeout(deferredShadowTimerRef.current);
        deferredShadowTimerRef.current = null;
      }
    };
  }, []);

  // Coalesce building + tree shadow pass timings within the same commit into one combined sample
  const pendingShadowTimingRef = useRef<{
    buildingMs: number;
    treeMs: number;
    hasAnyDraw: boolean;
    scheduled: boolean;
    level: ShadowEffectLevel;
  }>({
    buildingMs: 0,
    treeMs: 0,
    hasAnyDraw: false,
    scheduled: false,
    level: shadowLevel,
  });
  const onShadowUpdateMetricsRef = useRef(onShadowUpdateMetrics);
  onShadowUpdateMetricsRef.current = onShadowUpdateMetrics;
  const onShadowRenderDurationRef = useRef(onShadowRenderDuration);
  onShadowRenderDurationRef.current = onShadowRenderDuration;

  const scheduleShadowTimingFlush = useCallback(() => {
    const pending = pendingShadowTimingRef.current;
    if (pending.scheduled) return;
    pending.scheduled = true;
    const flush = () => {
      const p = pendingShadowTimingRef.current;
      p.scheduled = false;
      if (!p.hasAnyDraw) return;
      const buildingMs = p.buildingMs;
      const treeMs = p.treeMs;
      const level = p.level;
      p.buildingMs = 0;
      p.treeMs = 0;
      p.hasAnyDraw = false;
      if (onShadowUpdateMetricsRef.current) {
        onShadowUpdateMetricsRef.current({
          buildingMs,
          treeMs,
          level,
          atMs: Date.now(),
        });
      } else if (onShadowRenderDurationRef.current) {
        onShadowRenderDurationRef.current(buildingMs + treeMs, level);
      }
    };
    if (typeof queueMicrotask === 'function') {
      queueMicrotask(flush);
    } else {
      void Promise.resolve().then(flush);
    }
  }, []);

  const handleTreeShadowRender = useCallback(
    (result: TreeShadowRenderResult) => {
      if (!result.drawn) return;
      const pending = pendingShadowTimingRef.current;
      pending.treeMs += result.durationMs;
      pending.level = shadowLevel;
      pending.hasAnyDraw = true;
      scheduleShadowTimingFlush();
    },
    [shadowLevel, scheduleShadowTimingFlush]
  );

  const handleBuildingShadowRenderComplete = useCallback(
    (result: { readonly durationMs: number; readonly skipped: boolean; readonly level: ShadowEffectLevel }) => {
      if (result.skipped) return;
      const pending = pendingShadowTimingRef.current;
      pending.buildingMs += result.durationMs;
      pending.level = result.level;
      pending.hasAnyDraw = true;
      scheduleShadowTimingFlush();
    },
    [scheduleShadowTimingFlush]
  );

  const villagerShadowVars = useMemo(
    () => computeVillagerShadowCssVars(effectiveShadowSunState, shadowsEnabled),
    [effectiveShadowSunState, shadowsEnabled]
  );
  const villagerShadowCssStyle = useMemo(
    () =>
      ({
        ['--shadow-dx' as string]: villagerShadowVars['--shadow-dx'],
        ['--shadow-dy' as string]: villagerShadowVars['--shadow-dy'],
        ['--shadow-len' as string]: villagerShadowVars['--shadow-len'],
        ['--shadow-alpha' as string]: villagerShadowVars['--shadow-alpha'],
      }) as React.CSSProperties,
    [villagerShadowVars]
  );

  const clientToMapPixel = useCallback(
    (clientX: number, clientY: number): { mapX: number; mapY: number } | null => {
      const stageEl = stageRef.current;
      if (!stageEl) return null;
      const rect = stageEl.getBoundingClientRect();
      const box = renderBoxRef.current;
      if (rect.width <= 0 || rect.height <= 0 || box.width <= 0 || box.height <= 0) {
        return null;
      }
      const mapX = ((clientX - rect.left) / rect.width) * (box.width * CELL_SIZE) + box.minX * CELL_SIZE;
      const mapY = ((clientY - rect.top) / rect.height) * (box.height * CELL_SIZE) + box.minY * CELL_SIZE;
      return { mapX, mapY };
    },
    []
  );

  const placedAndDraftPathKeySet = useMemo(() => {
    const set = new Set<string>();
    for (const p of placedPaths) set.add(toPathCoordKey(p));
    for (const d of draftPaths) set.add(toPathCoordKey(d));
    return set;
  }, [placedPaths, draftPaths]);

  const pathHoverValidation = useMemo(() => {
    if (!isPathBrushActive || !hoverCoord) return null;
    return validatePathPlacementOnGrid({
      gridMap,
      coord: hoverCoord,
      draftGhosts,
      occupiedPathKeys: placedAndDraftPathKeySet,
      unrevealedChunkOrigin,
    });
  }, [isPathBrushActive, hoverCoord, gridMap, draftGhosts, placedAndDraftPathKeySet, unrevealedChunkOrigin]);

  const effectiveBrushEra =
    nextPathBrushEra ??
    (isPathEraUnlocked(civilizationState.era) ? civilizationState.era : 'BRONZE_AGE');

  const existingRailNodes = useMemo(() => {
    const map = new Map<string, RailTileNode>();
    for (const p of placedPaths) {
      map.set(toPathCoordKey(p), {
        x: p.x,
        y: p.y,
        conn: p.conn,
        blocked: p.blocked ?? 0,
        isPlaced: true,
      });
    }
    for (const d of draftPaths) {
      const k = toPathCoordKey(d);
      if (!map.has(k)) {
        map.set(k, {
          x: d.x,
          y: d.y,
          conn: d.conn,
          blocked: d.blocked ?? 0,
          isPlaced: false,
        });
      }
    }
    return map;
  }, [placedPaths, draftPaths]);

  const isNewPathCellAllowed = useCallback(
    (coord: GridCoordinate) =>
      validatePathPlacementOnGrid({
        gridMap,
        coord,
        draftGhosts,
        occupiedPathKeys: placedAndDraftPathKeySet,
        unrevealedChunkOrigin,
      }).isValid,
    [gridMap, draftGhosts, placedAndDraftPathKeySet, unrevealedChunkOrigin]
  );

  const liveStrokeResult = useMemo(() => {
    if (!isPathBrushActive || liveRawTrace.length === 0) return null;
    return applyRailStroke({
      existingTiles: existingRailNodes,
      rawTrace: liveRawTrace,
      maxNewTiles: Math.max(0, remainingPathStock),
      isNewCellAllowed: isNewPathCellAllowed,
    });
  }, [isPathBrushActive, liveRawTrace, existingRailNodes, remainingPathStock, isNewPathCellAllowed]);

  const combinedDraftPathsForRender = useMemo<readonly DraftPathTile[]>(() => {
    if (!liveStrokeResult) return draftPaths;
    if (
      liveStrokeResult.createdTiles.length === 0 &&
      liveStrokeResult.existingUpdates.length === 0
    ) {
      return draftPaths;
    }
    const updateMap = new Map<string, number>();
    for (const upd of liveStrokeResult.existingUpdates) {
      updateMap.set(toPathCoordKey(upd), upd.conn);
    }
    const updatedExisting = draftPaths.map((d) => {
      const nextConn = updateMap.get(toPathCoordKey(d));
      return nextConn !== undefined ? { ...d, conn: nextConn } : d;
    });
    const added: DraftPathTile[] = liveStrokeResult.createdTiles.map((t) => ({
      x: t.x,
      y: t.y,
      era: effectiveBrushEra,
      conn: t.conn,
      ...(t.blocked ? { blocked: t.blocked } : {}),
    }));
    return [...updatedExisting, ...added];
  }, [draftPaths, liveStrokeResult, effectiveBrushEra]);

  const effectiveRailPreviewMap = useMemo(
    () => computeEffectiveRailPathsForPreview(placedPaths, combinedDraftPathsForRender),
    [placedPaths, combinedDraftPathsForRender]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      e.button === 0 &&
      !isSubmitting &&
      !cameraLocked &&
      !isExpansionActive &&
      isPathUnlinkActive
    ) {
      const hitSample = clientToExactGridCoord(e.clientX, e.clientY);
      if (hitSample) {
        setHoverCoord(hitSample.coord);
        const edge = hitTestRailEdgeAtFraction({
          exactX: hitSample.exactX,
          exactY: hitSample.exactY,
          previewMap: effectiveRailPreviewMap,
        });
        setHoveredRailEdge(edge);
        if (edge) {
          onTogglePathEdge?.(edge.coordA, edge.coordB);
        }
      }
      return;
    }

    if (
      e.button === 0 &&
      !isSubmitting &&
      !cameraLocked &&
      !isExpansionActive &&
      (isPathBrushActive || isPathEraserActive)
    ) {
      const coord = clientToGridCoord(e.clientX, e.clientY);
      if (coord) {
        setHoverCoord(coord);
        if (isPathBrushActive) {
          const maxUnits = Math.max(0, remainingPathStock);
          if (maxUnits <= 0) return;
          const initialTrace = [coord];
          const emptyKeys: Set<string> = new Set();
          pathStrokeStateRef.current = {
            mode: 'paint',
            pointerId: e.pointerId,
            anchor: coord,
            lastCoord: coord,
            rawTrace: initialTrace,
            coords: [],
            seenKeys: emptyKeys,
            placedPathKeys: emptyKeys,
            draftPathKeys: emptyKeys,
          };
          setLiveRawTrace(initialTrace);
        } else if (isPathEraserActive) {
          const placedPathKeys = new Set(placedPaths.map(toPathCoordKey));
          const draftPathKeys = new Set(draftPaths.map(toPathCoordKey));
          const seenKeys = new Set<string>();
          const initialErase: GridCoordinate[] = [];
          const key = toPathCoordKey(coord);
          if (placedPathKeys.has(key) || draftPathKeys.has(key)) {
            seenKeys.add(key);
            initialErase.push(coord);
          }
          pathStrokeStateRef.current = {
            mode: 'erase',
            pointerId: e.pointerId,
            anchor: coord,
            lastCoord: coord,
            rawTrace: [],
            coords: initialErase,
            seenKeys,
            placedPathKeys,
            draftPathKeys,
          };
          setLiveEraseCoords(initialErase);
        }

        try {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          capturedPointerIdRef.current = e.pointerId;
        } catch {
          // Safe fallback in test environments
        }
        return;
      }
    }

    const next = reduceMapPointerPan(
      {
        dragStart: dragStartRef.current,
        hasMoved: hasMovedRef.current,
        isDragging,
        pan: panRef.current,
      },
      {
        type: 'down',
        button: e.button,
        clientX: e.clientX,
        clientY: e.clientY,
        panLocked: isPanLocked,
      }
    );
    hasMovedRef.current = next.hasMoved;
    dragStartRef.current = next.dragStart;
    if (!isPanLocked && e.button === 0) {
      clearZoomTransitionTimer();
      setIsZoomTransitionActive(false);
    }
    setIsDragging(next.isDragging);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPathUnlinkActive && !cameraLocked && !isExpansionActive) {
      const hitSample = clientToExactGridCoord(e.clientX, e.clientY);
      if (hitSample) {
        setHoverCoord(hitSample.coord);
        setHoveredRailEdge(
          hitTestRailEdgeAtFraction({
            exactX: hitSample.exactX,
            exactY: hitSample.exactY,
            previewMap: effectiveRailPreviewMap,
          })
        );
      } else {
        setHoveredRailEdge(null);
      }
      return;
    }

    if ((isPathBrushActive || isPathEraserActive) && !cameraLocked && !isExpansionActive) {
      const coord = clientToGridCoord(e.clientX, e.clientY);
      if (coord) {
        setHoverCoord(coord);
      }

      const stroke = pathStrokeStateRef.current;
      if (stroke && coord) {
        if (stroke.mode === 'paint') {
          if (e.shiftKey) {
            const snapped = snapPathTargetCardinal(stroke.anchor, coord);
            const line = interpolateManhattanPath(stroke.anchor, snapped);
            stroke.rawTrace = line;
            stroke.lastCoord = snapped;
            setLiveRawTrace(line);
            return;
          }

          if (coord.x !== stroke.lastCoord.x || coord.y !== stroke.lastCoord.y) {
            const steps = interpolateManhattanPath(stroke.lastCoord, coord);
            if (steps.length > 1) {
              stroke.rawTrace.push(...steps.slice(1));
              setLiveRawTrace([...stroke.rawTrace]);
            }
            stroke.lastCoord = coord;
          }
          return;
        }

        if (stroke.mode === 'erase') {
          if (coord.x !== stroke.lastCoord.x || coord.y !== stroke.lastCoord.y) {
            const steps = interpolateManhattanPath(stroke.lastCoord, coord);
            let changed = false;
            for (const step of steps) {
              const k = toPathCoordKey(step);
              if (stroke.seenKeys.has(k)) continue;
              if (stroke.placedPathKeys.has(k) || stroke.draftPathKeys.has(k)) {
                stroke.seenKeys.add(k);
                stroke.coords.push(step);
                changed = true;
              }
            }
            stroke.lastCoord = coord;
            if (changed) {
              setLiveEraseCoords([...stroke.coords]);
            }
          }
          return;
        }
      }
      return;
    }

    if (!dragStartRef.current || isPanLocked) {
      if (!isBuildOrToolPassThrough && !cameraLocked && !isDragging) {
        const pt = clientToMapPixel(e.clientX, e.clientY);
        const hit = pt
          ? hitTestBuildingAtMapPixel({
              mapX: pt.mapX,
              mapY: pt.mapY,
              cellSize: CELL_SIZE,
              zoom: zoomRef.current,
              candidates: buildingHitCandidates,
            })
          : null;
        setHoveredBuildingId(hit?.id ?? null);
      }
      return;
    }
    const prevMoved = hasMovedRef.current;
    const next = reduceMapPointerPan(
      {
        dragStart: dragStartRef.current,
        hasMoved: prevMoved,
        isDragging,
        pan: panRef.current,
      },
      {
        type: 'move',
        clientX: e.clientX,
        clientY: e.clientY,
        panLocked: isPanLocked,
      }
    );
    hasMovedRef.current = next.hasMoved;
    setIsDragging(next.isDragging);
    if (next.hasMoved) {
      setHoveredBuildingId(null);
    }
    if (!prevMoved && next.hasMoved && capturedPointerIdRef.current !== e.pointerId) {
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        capturedPointerIdRef.current = e.pointerId;
      } catch {
        // Safe fallback in environments without pointer capture
      }
    }
    if (next.hasMoved && (next.pan.x !== panRef.current.x || next.pan.y !== panRef.current.y)) {
      setPan({ x: next.pan.x, y: next.pan.y });
    }
  };

  const handlePointerUpOrCancel = (e?: React.PointerEvent<HTMLDivElement>) => {
    const stroke = pathStrokeStateRef.current;
    if (stroke) {
      pathStrokeStateRef.current = null;
      setLiveRawTrace([]);
      setLiveEraseCoords([]);
      if (e && e.type !== 'pointercancel' && !isSubmitting) {
        if (stroke.mode === 'paint' && stroke.rawTrace.length > 0) {
          const strokeId = `stroke_${Date.now()}_${++pathStrokeSeqRef.current}`;
          onCommitPathStroke?.(stroke.rawTrace, strokeId);
        } else if (stroke.mode === 'erase' && stroke.coords.length > 0) {
          const draftTargets: GridCoordinate[] = [];
          const placedTargets: GridCoordinate[] = [];
          for (const c of stroke.coords) {
            const key = toPathCoordKey(c);
            if (stroke.draftPathKeys.has(key)) {
              draftTargets.push(c);
            } else if (stroke.placedPathKeys.has(key)) {
              placedTargets.push(c);
            }
          }
          if (draftTargets.length > 0) {
            onRemoveDraftPathCoords?.(draftTargets);
          }
          if (placedTargets.length > 0) {
            onErasePlacedPaths?.(placedTargets);
          }
        }
      }
    }

    if (e && capturedPointerIdRef.current === e.pointerId) {
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture?.(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }
    }
    capturedPointerIdRef.current = null;
    dragStartRef.current = null;
    setIsDragging(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (cameraLocked) return;
    const delta = e.deltaY < 0 ? WHEEL_ZOOM_STEP : -WHEEL_ZOOM_STEP;
    setZoom((z) => clampZoom(z + delta));
  };

  const handleHoverCell = useCallback(
    (coord: GridCoordinate) => {
      if (
        unrevealedChunkOrigin &&
        placementDef &&
        doesFootprintOverlapChunkOrigin(coord, placementDef.footprint, unrevealedChunkOrigin)
      ) {
        setHoverCoord(null);
        return;
      }
      setHoverCoord(coord);
    },
    [unrevealedChunkOrigin, placementDef]
  );

  const handleCellClick = useCallback(
    (coord: GridCoordinate, isUnlocked: boolean) => {
      if (hasMovedRef.current || isSubmitting) return;
      if (isExpansionSelecting && !isUnlocked) {
        onInvalidExpansionClick?.();
        return;
      }
      if (!placementDef) return;
      const check = validateDraftGhostAt(
        civilizationState,
        draftGhosts,
        coord,
        placementDef,
        unrevealedChunkOrigin
      );
      if (check.isValid) {
        (onPlaceGhost ?? onPlaceBuilding)(coord);
      }
    },
    [
      civilizationState,
      draftGhosts,
      placementDef,
      isSubmitting,
      onPlaceGhost,
      onPlaceBuilding,
      isExpansionSelecting,
      onInvalidExpansionClick,
      unrevealedChunkOrigin,
    ]
  );

  const zoomPercent = Math.round(zoom * 100);
  const shouldShakeMap = Boolean(activeExpansionReveal && !activeExpansionReveal.reducedMotion);
  const shakeLayerStyle = shouldShakeMap
    ? ({
        ['--fq-impact-delay' as string]: `${EXPANSION_IMPACT_MS}ms`,
        ['--fq-shake-duration' as string]: `${EXPANSION_SHAKE_DURATION_MS}ms`,
      } as React.CSSProperties)
    : undefined;

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onPointerLeave={() => {
        handlePointerUpOrCancel();
        setHoverCoord(null);
        setHoveredBuildingId(null);
        setHoveredRailEdge(null);
      }}
      onClick={(e) => {
        if (hasMovedRef.current || isSubmitting || cameraLocked || isBuildOrToolPassThrough) {
          return;
        }
        const pt = clientToMapPixel(e.clientX, e.clientY);
        if (!pt) return;
        const hit = hitTestBuildingAtMapPixel({
          mapX: pt.mapX,
          mapY: pt.mapY,
          cellSize: CELL_SIZE,
          zoom: zoomRef.current,
          candidates: buildingHitCandidates,
        });
        if (hit) {
          onInspectBuilding(hit);
        }
      }}
      onWheel={handleWheel}
      data-tutorial-target="map-grid-canvas"
      className={`relative flex-1 min-h-0 w-full overflow-hidden touch-none select-none bg-slate-100 dark:bg-slate-950 flex items-center justify-center ${
        cameraLocked
          ? 'cursor-default'
          : placementDef || effectivePathToolActive
          ? 'cursor-crosshair'
          : isDragging
          ? 'cursor-grabbing'
          : !isBuildOrToolPassThrough && hoveredBuildingId
          ? 'cursor-pointer'
          : 'cursor-grab'
      }`}
    >
      {/* Interactive Pan/Zoom Stage */}
      <div
        ref={stageRef}
        data-testid="map-grid-stage"
        data-render-width={renderBox.width}
        data-render-height={renderBox.height}
        data-cell-px={CELL_SIZE * zoom}
        data-expansion-mode={isExpansionActive ? 'true' : 'false'}
        data-expansion-flow-state={effectiveFlowState}
        data-camera-locked={cameraLocked ? 'true' : 'false'}
        data-pan-locked={isPanLocked ? 'true' : 'false'}
        data-camera-zoom={zoom}
        data-camera-pan-x={Math.round(pan.x)}
        data-camera-pan-y={Math.round(pan.y)}
        style={{
          transform: `translate(${Math.round(pan.x)}px, ${Math.round(pan.y)}px) scale(${zoom})`,
          transformOrigin: 'center center',
          width: mapWidthPx,
          height: mapHeightPx,
        }}
        className={getMapStageClassName(isDragging || cameraLocked, isZoomTransitionActive)}
      >
        <div
          key={shouldShakeMap ? `shake-${activeExpansionReveal?.id}` : 'shake-idle'}
          ref={shakeLayerRef}
          data-testid="map-shake-layer"
          data-building-animation-level={buildingAnimationLevel}
          style={shakeLayerStyle}
          className={
            shouldShakeMap
              ? 'fq-map-shake-active relative w-full h-full'
              : 'relative w-full h-full'
          }
        >
        {/* 3-Layer Split Terrain Bitmaps (ground -> optional dynamic tree shadows -> canopy/top-scrim) */}
        <TerrainBitmapCanvas
          testId="map-terrain-bitmap"
          minX={renderBox.minX}
          minY={renderBox.minY}
          cols={renderBox.width}
          rows={renderBox.height}
          cellSize={CELL_SIZE}
          seed={TERRAIN_DECOR_SEED}
          isCellUnlocked={isCellUnlockedFn}
          sunState={effectiveShadowSunState}
          shadowsEnabled={shadowsEnabled}
          onTreeShadowRender={handleTreeShadowRender}
          className="absolute inset-0 block pointer-events-none select-none"
        />

        {/* P7.9 Composite 4-bit Auto-Tiled Road/Path Bitmap (above terrain, below shadows/buildings/villagers) */}
        <PathBitmapCanvas
          testId="map-path-bitmap"
          minX={renderBox.minX}
          minY={renderBox.minY}
          cols={renderBox.width}
          rows={renderBox.height}
          cellSize={CELL_SIZE}
          placedPaths={placedPaths}
          draftPaths={combinedDraftPathsForRender}
          currentEra={civilizationState.era}
          className="absolute inset-0 z-[1] block pointer-events-none select-none"
        />

        {/* P8.20 / VIS-2 Dynamic Sun-Shadow Canvas (above paths z-[1], below buildings & villagers z>=10) */}
        <MapShadowsCanvas
          testId="map-shadows-canvas"
          minX={renderBox.minX}
          minY={renderBox.minY}
          cols={renderBox.width}
          rows={renderBox.height}
          cellSize={CELL_SIZE}
          buildings={buildingShadowInputs}
          sunState={effectiveShadowSunState}
          effectLevel={shadowLevel}
          isActive={isMapVisible}
          onRenderComplete={handleBuildingShadowRenderComplete}
          className="absolute inset-0 z-[2] block pointer-events-none select-none"
        />

        {/* Transparent Interactive Cell Layer (Hover / Placement Click / Expansion Cursor Only) */}
        <div
          data-testid="map-interaction-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${renderBox.width}, ${CELL_SIZE}px)`,
            width: mapWidthPx,
            height: mapHeightPx,
          }}
          className="relative z-[2] select-none"
        >
          {cells.map((cell) => (
            <GridCell
              key={`${cell.x},${cell.y}`}
              x={cell.x}
              y={cell.y}
              isUnlocked={cell.unlocked}
              isPlacementMode={Boolean(placementDef)}
              isExpansionSelecting={isExpansionSelecting}
              onHover={handleHoverCell}
              onCellClick={handleCellClick}
            />
          ))}
        </div>

        {/* Unlocked Chunk Boundaries */}
        {civilizationState.grid.chunks.map((chunk) => {
          if (
            unrevealedChunkOrigin &&
            chunk.origin.x === unrevealedChunkOrigin.x &&
            chunk.origin.y === unrevealedChunkOrigin.y
          ) {
            return null;
          }
          const left = (chunk.origin.x - renderBox.minX) * CELL_SIZE;
          const top = (chunk.origin.y - renderBox.minY) * CELL_SIZE;
          const width = chunk.dimensions.width * CELL_SIZE;
          const height = chunk.dimensions.height * CELL_SIZE;
          return (
            <div
              key={chunk.id}
              style={{ left, top, width, height }}
              className="absolute z-[2] pointer-events-none border border-emerald-500/35 dark:border-emerald-400/25"
            >
              <span className="absolute top-0.5 left-1 text-[8px] font-mono text-emerald-700/60 dark:text-emerald-300/50 tabular-nums">
                {`(${chunk.origin.x},${chunk.origin.y})`}
              </span>
            </div>
          );
        })}

        {/* Expandable Adjacent Candidate 4x4 Chunks */}
        {showCandidates &&
          availableExpansionSlots.map((slot) => {
            const left = (slot.x - renderBox.minX) * CELL_SIZE;
            const top = (slot.y - renderBox.minY) * CELL_SIZE;
            const width = CHUNK_WIDTH * CELL_SIZE;
            const height = CHUNK_HEIGHT * CELL_SIZE;
            const isSelected =
              selectedExpansionOrigin?.x === slot.x && selectedExpansionOrigin?.y === slot.y;
            const slotDisabled = isSubmitting || !isExpansionSelecting || Boolean(selectedExpansionOrigin);

            return (
              <button
                key={`expand_slot_${slot.x}_${slot.y}`}
                type="button"
                data-expansion-candidate={`${slot.x},${slot.y}`}
                aria-label={t('civ.expand.candidateAria', { x: slot.x, y: slot.y })}
                disabled={slotDisabled}
                onPointerDown={(e) => {
                  hasMovedRef.current = false;
                  e.stopPropagation();
                }}
                onMouseDown={(e) => {
                  hasMovedRef.current = false;
                  e.stopPropagation();
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (hasMovedRef.current || slotDisabled) return;
                  onSelectExpansionSlot?.(slot);
                }}
                style={{ left, top, width, height }}
                className={`absolute z-[950] box-border rounded-sm flex flex-col items-center justify-center gap-0.5 transition-all ${
                  isSelected
                    ? 'border-2 border-amber-300 bg-amber-300/30 ring-2 ring-amber-300/80 shadow-lg text-white cursor-default'
                    : 'border-2 border-emerald-300/90 bg-emerald-400/20 hover:bg-emerald-300/35 hover:border-emerald-200 animate-pulse text-emerald-50 shadow-md cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed disabled:animate-none'
                }`}
              >
                <span className="w-7 h-7 rounded-full bg-slate-950/65 border border-white/50 flex items-center justify-center shadow-xs">
                  <Plus className="w-4 h-4 text-emerald-300" />
                </span>
                <span className="px-1 py-[1px] rounded bg-slate-950/70 text-[9px] font-mono font-semibold text-emerald-100 tabular-nums leading-none">
                  {`(${slot.x},${slot.y})`}
                </span>
              </button>
            );
          })}

        {/* Clearing Chunks Layer (Milestone 5E-1) */}
        {clearingJobs.map((job) => {
          const origin = job.origin!;
          const left = (origin.x - renderBox.minX) * CELL_SIZE;
          const top = (origin.y - renderBox.minY) * CELL_SIZE;
          const width = CHUNK_WIDTH * CELL_SIZE;
          const height = CHUNK_HEIGHT * CELL_SIZE;
          const isActive = job.status === 'ACTIVE';
          const countdownText = formatJobCountdown(job.remainingSeconds);
          const clearingDisabled =
            isSubmitting || cameraLocked || Boolean(placementDef) || isExpansionActive;

          return (
            <button
              key={job.id}
              type="button"
              data-clearing-chunk={`${origin.x},${origin.y}`}
              data-clearing-status={job.status}
              aria-label={t('civ.job.clearingAria', { x: origin.x, y: origin.y })}
              disabled={clearingDisabled}
              onPointerDown={(e) => {
                hasMovedRef.current = false;
                e.stopPropagation();
              }}
              onMouseDown={(e) => {
                hasMovedRef.current = false;
                e.stopPropagation();
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (hasMovedRef.current || clearingDisabled) return;
                onInspectClearingChunk?.(job);
              }}
              style={{ left, top, width, height }}
              className="absolute z-[850] box-border rounded-sm bg-transparent hover:bg-amber-950/10 hover:ring-1 hover:ring-amber-300/75 focus-visible:ring-2 focus-visible:ring-amber-300 text-amber-50 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer disabled:cursor-default overflow-visible"
            >
              {/* 4-stake perimeter construction fence leaving interior transparent */}
              <ConstructionFence
                width={width}
                height={height}
                status={job.status}
                reducedMotion={reducedMotion}
                variant="clearing"
                testId={`clearing-tarp-${origin.x}-${origin.y}`}
              />
              <span
                data-testid={`clearing-timer-${origin.x}-${origin.y}`}
                className="relative z-[1] px-1.5 py-0.5 rounded bg-slate-950/85 border border-amber-400/65 inline-flex items-center gap-1 text-[10px] font-mono font-semibold tabular-nums leading-none shadow-xs"
              >
                <ClockTileIcon
                  tileIndex={isActive ? CLOCK_TILE_INDEX.CLOCK : CLOCK_TILE_INDEX.HOURGLASS}
                  size={12}
                />
                <span>{countdownText}</span>
              </span>
              <span
                data-testid={`clearing-label-${origin.x}-${origin.y}`}
                className="relative z-[1] px-1.5 py-[1px] rounded bg-slate-950/75 text-[9px] font-medium text-amber-200 leading-none"
              >
                {t('civ.job.clearingBadge')}
              </span>
              {!isActive && (
                <span className="relative z-[1] px-1 py-[1px] rounded bg-slate-950/75 text-[8px] font-medium text-slate-200 leading-none">
                  {t('civ.job.pendingShort')}
                </span>
              )}
            </button>
          );
        })}

        {/* Placed Buildings (bottom-anchored overflow & unified Y-sort inside map-shake-layer) */}
        {buildingRenderEntries.map(({ inst, def, footprint, sprite, placeJob, nextUpgrade, rect, zIndex }, entryIndex) => {
          const firstCampfireId = buildingRenderEntries.find(
            (entry) => entry.inst.definitionId === 'line_hearth'
          )?.inst.id;
          const isFirstCampfire = firstCampfireId !== undefined && inst.id === firstCampfireId;
          const isFallbackFirstBuilding = firstCampfireId === undefined && entryIndex === 0;
          const widthCells = footprint.width;
          const width = rect.footprintWidthPx;
          const height = rect.footprintHeightPx;

          const categoryStyle =
            def?.category === 'ECONOMY_EFFECT'
              ? 'bg-emerald-100/95 dark:bg-emerald-900/85 border-emerald-500 dark:border-emerald-400 text-emerald-900 dark:text-emerald-100'
              : def?.category === 'FOCUS_SUPPORT'
              ? 'bg-indigo-100/95 dark:bg-indigo-900/85 border-indigo-500 dark:border-indigo-400 text-indigo-900 dark:text-indigo-100'
              : 'bg-amber-100/95 dark:bg-amber-900/85 border-amber-500 dark:border-amber-400 text-amber-900 dark:text-amber-100';

          const coinLineEffect = def?.lineEffects?.find((e) => e.lane === 'COIN_BONUS');
          const coinBonusEffect = def?.effects.find((e) => e.type === 'COIN_BONUS');
          const resolvedBonusRate = coinLineEffect
            ? getLineTotalEffectAtLevel(coinLineEffect, inst.level)
            : coinBonusEffect && coinBonusEffect.type === 'COIN_BONUS'
            ? coinBonusEffect.rate * inst.level
            : 0;
          const bonusPercent =
            !placeJob && resolvedBonusRate > 0
              ? formatRewardAmount(resolvedBonusRate * 100)
              : null;

          const localizedName = getLocalizedBuildingName(
            locale,
            def ?? inst.definitionId,
            def?.name ?? inst.definitionId,
            inst.level
          );

          const placeBadgeText = placeJob
            ? formatJobCountdown(placeJob.remainingSeconds)
            : '';

          const upgradeBadgeText = nextUpgrade
            ? t('civ.job.upgradeBadge', {
                target: nextUpgrade.targetLevel ?? inst.level + 1,
                time: formatJobCountdown(nextUpgrade.remainingSeconds),
              })
            : '';

          const isDiggingCave = Boolean(
            placeJob &&
              (inst.definitionId === 'line_dwelling' ||
                inst.definitionId === 'stone_age_study_cave')
          );
          const isPixelHovered = !isBuildOrToolPassThrough && hoveredBuildingId === inst.id;
          const touchRect =
            isFirstCampfire || isFallbackFirstBuilding
              ? computeBuildingTouchRect({
                  leftPx: rect.leftPx,
                  footprintTopPx: rect.footprintTopPx,
                  footprintWidthPx: width,
                  footprintHeightPx: height,
                  zoom,
                })
              : null;

          return (
            <button
              key={inst.id}
              type="button"
              data-building-id={inst.id}
              data-building-def={inst.definitionId}
              data-building-construction={placeJob ? placeJob.status : undefined}
              data-building-upgrade-job={nextUpgrade ? nextUpgrade.status : undefined}
              tabIndex={isBuildOrToolPassThrough ? -1 : 0}
              title={t('civ.map.buildingTooltip', {
                name: localizedName,
                level: inst.level,
              })}
              onPointerDown={(e) => {
                hasMovedRef.current = false;
                if (!effectivePathToolActive && !isBuildOrToolPassThrough) {
                  e.stopPropagation();
                }
              }}
              onMouseDown={(e) => {
                hasMovedRef.current = false;
                if (!effectivePathToolActive && !isBuildOrToolPassThrough) {
                  e.stopPropagation();
                }
              }}
              onClick={(e) => {
                if (!effectivePathToolActive && !isBuildOrToolPassThrough) {
                  e.stopPropagation();
                }
                if (hasMovedRef.current || isSubmitting || cameraLocked || isBuildOrToolPassThrough) return;
                if (e.detail > 0) {
                  const pt = clientToMapPixel(e.clientX, e.clientY);
                  if (pt) {
                    const hit = hitTestBuildingAtMapPixel({
                      mapX: pt.mapX,
                      mapY: pt.mapY,
                      cellSize: CELL_SIZE,
                      zoom: zoomRef.current,
                      candidates: buildingHitCandidates,
                    });
                    if (hit) {
                      onInspectBuilding(hit);
                    }
                    return;
                  }
                }
                onInspectBuilding(inst);
              }}
              style={{
                left: rect.leftPx,
                top: rect.footprintTopPx,
                width,
                height,
                zIndex,
              }}
              className={
                sprite
                  ? `absolute flex items-center justify-center rounded-xs transition-all overflow-visible ${
                      isBuildOrToolPassThrough
                        ? 'pointer-events-none'
                        : isPixelHovered
                        ? 'brightness-110 ring-1 ring-white/80 cursor-pointer'
                        : 'cursor-pointer'
                    }`
                  : `absolute border rounded-sm shadow-xs flex flex-col items-center justify-center p-0.5 transition-transform overflow-visible ${
                      isBuildOrToolPassThrough
                        ? 'pointer-events-none'
                        : 'hover:brightness-105 cursor-pointer'
                    } ${categoryStyle}`
              }
            >
              {touchRect && (
                <span
                  aria-hidden="true"
                  data-tutorial-target={
                    isFirstCampfire ? 'map-building-campfire' : 'map-placed-building'
                  }
                  style={{
                    position: 'absolute',
                    left: touchRect.leftPx - rect.leftPx,
                    top: touchRect.topPx - rect.footprintTopPx,
                    width: touchRect.widthPx,
                    height: touchRect.heightPx,
                  }}
                  className="pointer-events-none"
                />
              )}
              {sprite ? (
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    bottom: 0,
                    width: rect.spriteWidthPx,
                    height: rect.spriteHeightPx,
                  }}
                  className="pointer-events-none"
                >
                  <PixelSprite
                    sprite={sprite}
                    width={rect.spriteWidthPx}
                    height={rect.spriteHeightPx}
                    hideGroundShadow={shadowsEnabled}
                    animationLevel={
                      placeJob || reducedMotion ? 'off' : buildingAnimationLevel
                    }
                    animationDef={
                      placeJob || buildingAnimationLevel !== 'full'
                        ? null
                        : getSpriteAnimationDef(sprite.id)
                    }
                    buildingInstanceId={inst.id}
                    className={
                      shadowsEnabled
                        ? 'block w-full h-full pointer-events-none'
                        : 'block w-full h-full pointer-events-none drop-shadow-[0_1px_1px_rgba(38,43,68,0.45)]'
                    }
                  />
                  {!placeJob &&
                    !reducedMotion &&
                    isMapVisible &&
                    buildingAnimationLevel === 'full' &&
                    (() => {
                      const anchors = activeSmokeAnchorsByBuilding.get(inst.id);
                      if (!anchors || anchors.length === 0) return null;
                      const pxScale = CELL_SIZE / 16;
                      return anchors.map((anchor, aIdx) =>
                        Array.from({ length: anchor.count ?? 2 }, (_, wIdx) => (
                          <span
                            key={`smoke-${inst.id}-${aIdx}-${wIdx}`}
                            aria-hidden="true"
                            data-testid={`building-smoke-${inst.id}`}
                            className="fq-smoke-wisp"
                            style={{
                              left: anchor.x * pxScale - 1.5,
                              top: anchor.y * pxScale - 1.5,
                              ['--fq-smoke-delay' as string]: `${(wIdx * 1.15).toFixed(2)}s`,
                              ['--fq-smoke-duration' as string]: `${(2.8 + (wIdx % 2) * 0.7).toFixed(2)}s`,
                              ['--fq-smoke-drift' as string]: `${wIdx % 2 === 0 ? 4 : -3}px`,
                            }}
                          />
                        ))
                      );
                    })()}
                </div>
              ) : (
                renderBuildingIcon(def?.iconIdentifier ?? '', widthCells > 1 ? 'w-4 h-4' : 'w-3 h-3')
              )}

              {placeJob ? (
                <>
                  {/* 4-stake perimeter construction fence leaving sprite interior transparent */}
                  <ConstructionFence
                    width={width}
                    height={height}
                    status={placeJob.status}
                    reducedMotion={reducedMotion}
                    variant="building"
                    testId={`building-tarp-${inst.id}`}
                  />
                  {isDiggingCave && (
                    <span
                      data-testid={`building-digging-badge-${inst.id}`}
                      className="absolute bottom-4 left-1/2 -translate-x-1/2 z-[12] px-1 py-[1px] rounded bg-slate-950/85 border border-amber-300/70 text-[8px] font-semibold text-amber-100 leading-none whitespace-nowrap pointer-events-none shadow-xs"
                    >
                      {t('civ.job.diggingBadge')}
                    </span>
                  )}
                  <span
                    data-testid={`building-place-timer-${inst.id}`}
                    className="absolute bottom-0.5 left-1/2 -translate-x-1/2 z-[12] px-1 py-[1px] rounded bg-slate-950/85 border border-sky-400/70 text-[8px] font-mono font-semibold text-sky-100 leading-none tabular-nums whitespace-nowrap inline-flex items-center gap-0.5 pointer-events-none"
                  >
                    <ClockTileIcon
                      tileIndex={
                        placeJob.status === 'ACTIVE'
                          ? CLOCK_TILE_INDEX.CLOCK
                          : CLOCK_TILE_INDEX.HOURGLASS
                      }
                      size={10}
                    />
                    <span>{placeBadgeText}</span>
                  </span>
                </>
              ) : (
                <>
                  {nextUpgrade && (
                    /* Wooden scaffolding frame over existing building sprite during upgrade */
                    <span
                      data-testid={`building-upgrade-scaffold-${inst.id}`}
                      aria-hidden="true"
                      className="fq-construction-scaffold absolute inset-0 pointer-events-none rounded-xs"
                    />
                  )}
                  {(widthCells > 1 || inst.level > 1) && (
                    <span
                      data-building-level-badge={inst.level}
                      className={`absolute ${
                        nextUpgrade ? 'top-0.5 right-0.5' : 'bottom-0.5 right-0.5'
                      } px-1 py-[1px] rounded text-[8px] font-bold leading-none tabular-nums pointer-events-none ${
                        inst.level > 1
                          ? 'bg-slate-950/85 text-amber-300 border border-amber-400/70'
                          : 'bg-slate-950/75 text-white'
                      }`}
                    >
                      {t('civ.map.buildingLevelBadge', { level: inst.level })}
                      {bonusPercent ? ` +${bonusPercent}%` : ''}
                    </span>
                  )}
                  {nextUpgrade && (
                    <span
                      data-testid={`building-upgrade-timer-${inst.id}`}
                      className="absolute bottom-0.5 left-1/2 -translate-x-1/2 px-1 py-[1px] rounded bg-slate-950/90 border border-indigo-400/70 text-[8px] font-mono font-semibold text-indigo-100 leading-none tabular-nums whitespace-nowrap inline-flex items-center gap-0.5 pointer-events-none shadow-xs z-[13]"
                    >
                      <ClockTileIcon
                        tileIndex={
                          nextUpgrade.status === 'ACTIVE'
                            ? CLOCK_TILE_INDEX.CLOCK
                            : CLOCK_TILE_INDEX.HOURGLASS
                        }
                        size={10}
                      />
                      <span>{upgradeBadgeText}</span>
                    </span>
                  )}
                </>
              )}
            </button>
          );
        })}

        {/* Wandering, Arriving & Retiring Villagers Layer (UI-only memory positions, zero storage writes) */}
        {(villagerWanderStates.length > 0 ||
          visibleEntryFrames.length > 0 ||
          visibleExitFrames.length > 0) && (
          <div
            data-testid="map-villagers-layer"
            className="contents pointer-events-none"
          >
            {villagerWanderStates.map((v) => {
              const xPx = (v.cell.x - renderBox.minX) * CELL_SIZE;
              const yPx = (v.cell.y - renderBox.minY) * CELL_SIZE;
              const roleLabel = t(`civ.villager.role.${v.role}`);
              const rowZIndex = computeYSortZIndex({
                bottomEdgeRow: v.cell.y + 1,
                renderMinY: renderBox.minY,
                laneOffset: 1,
              });
              const isLit = isCellIlluminated(v.cell, activeBuildingLights);
              return (
                <div
                  key={v.villagerId}
                  data-testid={`map-villager-${v.villagerId}`}
                  data-villager-id={v.villagerId}
                  data-villager-role={v.role}
                  data-animation={v.animation}
                  data-cell={`${v.cell.x},${v.cell.y}`}
                  data-lit={isLit ? 'true' : 'false'}
                  title={t('civ.map.villagerTooltip', { role: roleLabel })}
                  style={{
                    left: 0,
                    top: 0,
                    width: CELL_SIZE,
                    height: CELL_SIZE,
                    transform: `translate(${xPx}px, ${yPx}px)`,
                    transition: reducedMotion
                      ? undefined
                      : `transform ${VILLAGER_WANDER_TICK_MS}ms linear`,
                    zIndex: rowZIndex,
                  }}
                  className={`absolute pointer-events-none flex items-end justify-center ${
                    isLit && effectiveSkyState.darkness > 0.2 ? 'brightness-105' : ''
                  }`}
                >
                  {villagerShadowVars.visible && (
                    <span
                      data-testid="villager-ground-shadow"
                      aria-hidden="true"
                      style={villagerShadowCssStyle}
                      className="fq-villager-ground-shadow"
                    />
                  )}
                  <VillagerSprite
                    role={v.role}
                    animation={v.animation}
                    scale={MAP_RENDER_MULTIPLIER}
                    reducedMotion={reducedMotion}
                    className="relative z-[1]"
                  />
                </div>
              );
            })}
            {visibleEntryFrames.map(({ entry, frame }) => {
              const xPx = (frame.x - renderBox.minX) * CELL_SIZE;
              const yPx = (frame.y - renderBox.minY) * CELL_SIZE;
              const roleLabel = getLocalizedVillagerRoleName(locale, entry.villager.role);
              const rowZIndex = computeYSortZIndex({
                bottomEdgeRow: Math.round(frame.y) + 1,
                renderMinY: renderBox.minY,
                laneOffset: 1,
              });
              return (
                <div
                  key={`entry-${entry.villager.id}`}
                  data-testid={`map-villager-entry-${entry.villager.id}`}
                  data-villager-id={entry.villager.id}
                  data-villager-role={entry.villager.role}
                  data-entry-mode={entry.plan.mode}
                  data-animation={frame.animation}
                  data-direction={frame.direction}
                  data-cell={`${frame.cell.x},${frame.cell.y}`}
                  title={t('civ.map.villagerTooltip', { role: roleLabel })}
                  style={{
                    left: 0,
                    top: 0,
                    width: CELL_SIZE,
                    height: CELL_SIZE,
                    transform: `translate(${xPx}px, ${yPx}px)`,
                    opacity: frame.opacity,
                    zIndex: rowZIndex,
                  }}
                  className="fq-villager-entry-sprite absolute pointer-events-none flex items-end justify-center"
                >
                  {villagerShadowVars.visible && (
                    <span
                      data-testid="villager-ground-shadow"
                      aria-hidden="true"
                      style={villagerShadowCssStyle}
                      className="fq-villager-ground-shadow"
                    />
                  )}
                  <VillagerSprite
                    role={entry.villager.role}
                    animation={frame.animation}
                    scale={MAP_RENDER_MULTIPLIER}
                    reducedMotion={reducedMotion}
                    className="relative z-[1]"
                  />
                </div>
              );
            })}
            {visibleExitFrames.map(({ exit, frame }) => {
              const xPx = (frame.x - renderBox.minX) * CELL_SIZE;
              const yPx = (frame.y - renderBox.minY) * CELL_SIZE;
              const roleLabel = getLocalizedVillagerRoleName(locale, exit.record.role);
              const rowZIndex = computeYSortZIndex({
                bottomEdgeRow: Math.round(frame.y) + 1,
                renderMinY: renderBox.minY,
                laneOffset: 1,
              });
              return (
                <div
                  key={`exit-${exit.record.id}`}
                  data-testid={`map-villager-exit-${exit.record.id}`}
                  data-villager-id={exit.record.id}
                  data-villager-role={exit.record.role}
                  data-exit-mode={exit.plan.mode}
                  data-animation={frame.animation}
                  data-direction={frame.direction}
                  data-cell={`${frame.cell.x},${frame.cell.y}`}
                  title={t('civ.map.villagerTooltip', { role: roleLabel })}
                  style={{
                    left: 0,
                    top: 0,
                    width: CELL_SIZE,
                    height: CELL_SIZE,
                    transform: `translate(${xPx}px, ${yPx}px)`,
                    opacity: frame.opacity,
                    zIndex: rowZIndex,
                  }}
                  className="fq-villager-exit-sprite absolute pointer-events-none flex items-end justify-center"
                >
                  {villagerShadowVars.visible && (
                    <span
                      data-testid="villager-ground-shadow"
                      aria-hidden="true"
                      style={villagerShadowCssStyle}
                      className="fq-villager-ground-shadow"
                    />
                  )}
                  <VillagerSprite
                    role={exit.record.role}
                    animation={frame.animation}
                    scale={MAP_RENDER_MULTIPLIER}
                    reducedMotion={reducedMotion}
                    className="relative z-[1]"
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* Purely Visual Day/Night & Building Light Overlay */}
        <MapLightingOverlay
          skyState={effectiveSkyState}
          widthPx={mapWidthPx}
          heightPx={mapHeightPx}
          cellSize={CELL_SIZE}
          renderMinX={renderBox.minX}
          renderMinY={renderBox.minY}
          lights={activeBuildingLights}
          reducedMotion={reducedMotion}
        />

        {/* P8.22 Purely Visual Map Atmosphere Overlay (stars, fireflies, bloom, grading, haze, vignette) */}
        <MapAtmosphereOverlay
          skyState={effectiveSkyState}
          level={mapAtmosphereLevel}
          widthPx={mapWidthPx}
          heightPx={mapHeightPx}
          cellSize={CELL_SIZE}
          renderMinX={renderBox.minX}
          renderMinY={renderBox.minY}
          renderWidthTiles={renderBox.width}
          renderHeightTiles={renderBox.height}
          lights={activeBuildingLights}
          buildingBoxes={atmosphereBuildingBoxes}
          vegetationAnchors={atmosphereVegetationAnchors}
          daySeed={TERRAIN_DECOR_SEED}
          isActive={isMapVisible}
          reducedMotion={reducedMotion}
          onFrameRendered={onMapAtmosphereFrameRendered}
          onBackendChange={onMapAtmosphereBackendChange}
        />

        {/* P7.8b Draft Building Ghosts Layer */}
        {draftGhosts.length > 0 && (
          <div data-testid="map-draft-ghosts-layer" className="absolute inset-0 z-[900] pointer-events-none">
            {draftGhosts.map((ghost) => {
              const def = getBuildingDefinition(ghost.definitionId);
              if (!def) return null;
              const startLevel = getEraMatchedPlaceJobSpec(def, civilizationState.era).startLevel;
              const sprite = getBuildingSprite(ghost.definitionId, startLevel);
              const ghostRect = computeBuildingRenderRect({
                position: ghost.position,
                footprint: def.footprint,
                sprite,
                renderMinX: renderBox.minX,
                renderMinY: renderBox.minY,
                cellSize: CELL_SIZE,
              });
              const left = ghostRect.leftPx;
              const top = ghostRect.footprintTopPx;
              const width = ghostRect.footprintWidthPx;
              const height = ghostRect.footprintHeightPx;
              const isSelected = selectedGhostId === ghost.ghostId;
              const isConflicting = conflictingGhostSet.has(ghost.ghostId);
              const localizedName = getLocalizedBuildingName(locale, def, def.name, startLevel);

              return (
                <div
                  key={ghost.ghostId}
                  data-testid={`draft-ghost-${ghost.ghostId}`}
                  data-ghost-id={ghost.ghostId}
                  data-ghost-conflict={isConflicting ? 'true' : 'false'}
                  data-ghost-selected={isSelected ? 'true' : 'false'}
                  style={{ left, top, width, height }}
                  className={`absolute pointer-events-auto box-border rounded-sm border-2 border-dashed flex items-center justify-center transition-colors overflow-visible ${
                    isConflicting
                      ? 'border-rose-500 bg-rose-500/25 ring-2 ring-rose-400/90'
                      : isSelected
                      ? 'border-amber-300 bg-amber-400/20 ring-2 ring-amber-300'
                      : 'border-sky-300 bg-sky-500/15 hover:border-amber-200'
                  }`}
                >
                  <button
                    type="button"
                    aria-label={t('civ.buildBar.selectGhostAria', { name: localizedName })}
                    onPointerDown={(e) => {
                      hasMovedRef.current = false;
                      e.stopPropagation();
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (hasMovedRef.current || isSubmitting) return;
                      onSelectGhost?.(ghost.ghostId);
                    }}
                    className="relative w-full h-full flex items-center justify-center opacity-60 cursor-pointer overflow-visible"
                  >
                    {sprite ? (
                      <div
                        style={{
                          position: 'absolute',
                          left: 0,
                          bottom: 0,
                          width: ghostRect.spriteWidthPx,
                          height: ghostRect.spriteHeightPx,
                        }}
                        className="pointer-events-none"
                      >
                        <PixelSprite
                          sprite={sprite}
                          width={ghostRect.spriteWidthPx}
                          height={ghostRect.spriteHeightPx}
                          className="block w-full h-full pointer-events-none"
                        />
                      </div>
                    ) : (
                      renderBuildingIcon(def.iconIdentifier, 'w-4 h-4')
                    )}
                  </button>

                  {onDeleteGhost && (
                    <button
                      type="button"
                      data-testid={`ghost-delete-${ghost.ghostId}`}
                      aria-label={t('civ.buildBar.deleteGhostAria', { name: localizedName })}
                      onPointerDown={(e) => {
                        hasMovedRef.current = false;
                        e.stopPropagation();
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isSubmitting) return;
                        onDeleteGhost(ghost.ghostId);
                      }}
                      className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-600 hover:bg-rose-700 text-white border border-white shadow-xs flex items-center justify-center text-[10px] font-bold leading-none cursor-pointer z-[910]"
                    >
                      {'×'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Placement Hover Footprint Preview */}
        {placementDef && hoverCoord && placementValidation && (
          <div
            style={{
              left: (hoverCoord.x - renderBox.minX) * CELL_SIZE,
              top: (hoverCoord.y - renderBox.minY) * CELL_SIZE,
              width: placementDef.footprint.width * CELL_SIZE,
              height: placementDef.footprint.height * CELL_SIZE,
            }}
            className={`absolute z-[950] pointer-events-none border-2 rounded-sm flex items-center justify-center ${
              placementValidation.isValid
                ? 'border-emerald-400 bg-emerald-500/30 text-emerald-950 dark:text-emerald-100'
                : 'border-rose-500 bg-rose-500/35 text-rose-950 dark:text-rose-100'
            }`}
          >
            <span className="px-1 py-0.5 rounded bg-white/85 dark:bg-slate-900/85 text-[9px] font-bold whitespace-nowrap shadow-2xs">
              {getPlacementPreviewLabel(
                placementValidation.isValid,
                placementValidation.reason,
                t,
                placementValidation.reason === 'CREW_INSUFFICIENT'
                  ? getEraMatchedPlaceJobSpec(placementDef, civilizationState.era).crewRequired
                  : undefined,
                placementValidation.reason === 'CREW_INSUFFICIENT'
                  ? getDraftCrewSummary(civilizationState, draftGhosts).availableCrew
                  : undefined
              )}
            </span>
          </div>
        )}

        {/* P7.9 Path Brush Hover Preview */}
        {isPathBrushActive && hoverCoord && pathHoverValidation && (
          <div
            data-testid="map-path-hover-preview"
            style={{
              left: (hoverCoord.x - renderBox.minX) * CELL_SIZE,
              top: (hoverCoord.y - renderBox.minY) * CELL_SIZE,
              width: CELL_SIZE,
              height: CELL_SIZE,
            }}
            className={`absolute z-[950] pointer-events-none border-2 rounded-xs flex items-center justify-center ${
              pathHoverValidation.isValid
                ? 'border-emerald-400 bg-emerald-500/25'
                : 'border-rose-500 bg-rose-500/30'
            }`}
          />
        )}

        {/* P7.9 Path Eraser Hover & Active Drag Highlights */}
        {isPathEraserActive &&
          (liveEraseCoords.length > 0
            ? liveEraseCoords
            : hoverCoord
            ? [hoverCoord]
            : []
          ).map((coord) => {
            const key = toPathCoordKey(coord);
            const hasPathHere = placedAndDraftPathKeySet.has(key);
            return (
              <div
                key={`erase-hl-${key}`}
                data-testid={liveEraseCoords.length > 0 ? undefined : 'map-path-eraser-hover'}
                style={{
                  left: (coord.x - renderBox.minX) * CELL_SIZE,
                  top: (coord.y - renderBox.minY) * CELL_SIZE,
                  width: CELL_SIZE,
                  height: CELL_SIZE,
                }}
                className={`absolute z-[950] pointer-events-none border-2 rounded-xs ${
                  hasPathHere
                    ? 'border-rose-500 bg-rose-500/40'
                    : 'border-slate-300/70 bg-slate-500/15'
                }`}
              />
            );
          })}

        {/* P7.9d Cut/Link Shared Edge Hover Indicator (visible ONLY in Cut/Link mode) */}
        {isPathUnlinkActive && hoveredRailEdge && (() => {
          const isVerticalBoundary = hoveredRailEdge.orientation === 'vertical-boundary';
          const centerX = isVerticalBoundary
            ? (hoveredRailEdge.coordB.x - renderBox.minX) * CELL_SIZE
            : (hoveredRailEdge.coordA.x - renderBox.minX + 0.5) * CELL_SIZE;
          const centerY = isVerticalBoundary
            ? (hoveredRailEdge.coordA.y - renderBox.minY + 0.5) * CELL_SIZE
            : (hoveredRailEdge.coordB.y - renderBox.minY) * CELL_SIZE;
          return (
            <div
              data-testid="map-path-unlink-hover"
              data-edge-connected={hoveredRailEdge.isConnected ? 'true' : 'false'}
              style={{
                left: centerX,
                top: centerY,
                transform: 'translate(-50%, -50%)',
              }}
              className="absolute z-[955] pointer-events-none flex flex-col items-center gap-0.5"
            >
              <div
                className={`rounded-full p-0.5 border shadow-sm flex items-center justify-center ${
                  hoveredRailEdge.isConnected
                    ? 'bg-amber-400 border-amber-700 text-slate-950'
                    : 'bg-emerald-500 border-emerald-800 text-white'
                }`}
              >
                {hoveredRailEdge.isConnected ? (
                  <Scissors className="w-2.5 h-2.5" />
                ) : (
                  <Link2 className="w-2.5 h-2.5" />
                )}
              </div>
              <span
                className={`px-1 py-[1px] rounded text-[7px] font-bold leading-none whitespace-nowrap shadow-xs ${
                  hoveredRailEdge.isConnected
                    ? 'bg-amber-950/90 text-amber-100'
                    : 'bg-emerald-950/90 text-emerald-100'
                }`}
              >
                {hoveredRailEdge.isConnected
                  ? t('civ.map.cutEdgeHint')
                  : t('civ.map.linkEdgeHint')}
              </span>
            </div>
          );
        })()}

        {/* Stage C Post-Commit Axe Chop Overlay */}
        <ExpansionRevealOverlay
          reveal={activeExpansionReveal}
          renderMinX={renderBox.minX}
          renderMinY={renderBox.minY}
          cellSize={CELL_SIZE}
        />
        </div>
      </div>

      {/* Territory Summary Corner Label */}
      <div
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className={`absolute ${
          isExpansionActive && !placementDef ? 'top-12' : 'top-2'
        } left-2 z-10 px-2 py-1 rounded-md bg-white/85 dark:bg-slate-900/85 backdrop-blur-sm border border-slate-200/80 dark:border-slate-700/80 text-[10px] font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1 tabular-nums pointer-events-auto transition-[top] duration-150`}
      >
        <MapPin className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span>
          {t('civ.map.summaryChunksBuildings', {
            chunks: civilizationState.grid.chunks.length,
            buildings: civilizationState.buildings.length,
          })}
        </span>
      </div>

      {/* Purely Visual 24h Time-of-Day Sky HUD */}
      {(() => {
        const skyLabel = getSkyHudLabel(effectiveSkyState, t);
        const SkyPhaseIcon =
          effectiveSkyState.phase === 'dusk'
            ? Sunset
            : effectiveSkyState.phase === 'dawn'
            ? Sunrise
            : effectiveSkyState.phase === 'evening' || effectiveSkyState.phase === 'night'
            ? Moon
            : Sun;
        const iconColor =
          effectiveSkyState.phase === 'night' || effectiveSkyState.phase === 'evening'
            ? 'text-indigo-500 dark:text-indigo-300'
            : effectiveSkyState.phase === 'dusk' || effectiveSkyState.phase === 'dawn'
            ? 'text-orange-500'
            : 'text-amber-500';
        return (
          <div
            data-testid="map-sky-hud"
            data-sky-phase={effectiveSkyState.phase}
            data-game-time={skyLabel}
            aria-label={t('sky.hud.aria', { label: skyLabel })}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className={`absolute ${
              isExpansionActive && !placementDef ? 'top-12' : 'top-2'
            } right-2 z-10 px-2 py-1 rounded-md bg-white/85 dark:bg-slate-900/85 backdrop-blur-sm border border-slate-200/80 dark:border-slate-700/80 text-[10px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 pointer-events-auto transition-[top] duration-150`}
          >
            <SkyPhaseIcon className={`w-3 h-3 shrink-0 ${iconColor}`} />
            <span className="font-mono tabular-nums">{skyLabel}</span>
          </div>
        );
      })()}

      {/* Floating Camera Controls Toolbar */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className={`map-controls-toolbar absolute ${
          isBuildBarOpen ? 'bottom-[118px]' : hasClosedBuildTrigger ? 'bottom-12' : 'bottom-2.5'
        } right-2.5 z-10 flex items-center gap-0.5 p-1 rounded-lg bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-md transition-[bottom] duration-150`}
      >
        <button
          type="button"
          title={t('civ.map.zoomOut')}
          aria-label={t('civ.map.zoomOut')}
          disabled={cameraLocked || zoom <= activeMinZoom}
          onClick={handleZoomOut}
          className="w-6 h-6 rounded flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          title={t('civ.map.resetZoom')}
          disabled={cameraLocked}
          onClick={handleResetZoom}
          className="px-1.5 h-6 rounded text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed tabular-nums transition-colors cursor-pointer"
        >
          {`${zoomPercent}%`}
        </button>

        <button
          type="button"
          title={t('civ.map.zoomIn')}
          aria-label={t('civ.map.zoomIn')}
          disabled={cameraLocked || zoom >= MAX_ZOOM}
          onClick={handleZoomIn}
          className="w-6 h-6 rounded flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" />

        <button
          type="button"
          title={t('civ.map.recenterTitle')}
          aria-label={t('civ.map.recenterTitle')}
          disabled={cameraLocked}
          onClick={handleRecenter}
          className="px-1.5 h-6 rounded inline-flex items-center gap-1 text-[10px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
        >
          <RotateCcw className="w-3 h-3 shrink-0" />
          <span>{t('civ.map.recenter')}</span>
        </button>
      </div>
    </div>
  );
};
