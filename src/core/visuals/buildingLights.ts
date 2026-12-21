/**
 * Pure Building Light Source Resolver for Focus Quest (Milestone P8.1).
 *
 * Resolves active light cones in tile space from building definitions,
 * construction jobs, unlocked chunks, resident presence, and sky phase.
 * Strictly visual: zero DOM, zero chrome.* calls, zero economy side-effects.
 */

import { getBuildingDefinition } from '../civilization/buildingCatalog.ts';
import { BuildingInstance, BuildingLightSourceSpec } from '../civilization/buildingTypes.ts';
import { ConstructionJob, getPlaceJobForBuilding } from '../civilization/jobs.ts';
import { GridChunk, GridCoordinate } from '../civilization/types.ts';
import { SkyPhaseId } from './dayNightCycle.ts';

/** Hard ceiling radius in tiles so high-level buildings never flood the entire map */
export const MAX_LIGHT_RADIUS_TILES = 4.2;

/** Minimum distance factor when comparing a grid cell center against a light cone */
const LEVEL_RADIUS_STEP = 0.025;
const LEVEL_INTENSITY_STEP = 0.015;
const MAX_LEVEL_SCALE_STEPS = 15;

const PHASE_LIGHT_RANK: Readonly<Record<SkyPhaseId, number>> = {
  morning: 0,
  afternoon: 0,
  dawn: 1,
  dusk: 2,
  evening: 3,
  night: 4,
};

const REQUIRED_PHASE_RANK: Readonly<Record<BuildingLightSourceSpec['activeFromPhase'], number>> = {
  dusk: 2,
  evening: 3,
  night: 4,
};

export interface ResolvedBuildingLight {
  readonly buildingId: string;
  readonly xTiles: number;
  readonly yTiles: number;
  readonly radiusTiles: number;
  readonly color: string;
  readonly intensity: number;
  readonly flicker: boolean;
  readonly kind: NonNullable<BuildingLightSourceSpec['kind']>;
}

export interface ResolveBuildingLightsInput {
  readonly buildings: readonly BuildingInstance[];
  readonly jobs: readonly ConstructionJob[];
  readonly chunks: readonly GridChunk[];
  readonly activeResidentsCount: number;
  readonly skyPhase: SkyPhaseId;
  readonly lightFactor: number;
}

function isWithinUnlockedChunks(
  pos: GridCoordinate,
  width: number,
  height: number,
  chunks: readonly GridChunk[]
): boolean {
  if (chunks.length === 0) return false;
  const centerX = pos.x + width / 2;
  const centerY = pos.y + height / 2;
  return chunks.some(
    (c) =>
      centerX >= c.origin.x &&
      centerX < c.origin.x + c.dimensions.width &&
      centerY >= c.origin.y &&
      centerY < c.origin.y + c.dimensions.height
  );
}

function isUnderInitialConstruction(buildingId: string, jobs: readonly ConstructionJob[]): boolean {
  return Boolean(getPlaceJobForBuilding(buildingId, jobs));
}

function isPhaseActiveForLight(
  skyPhase: SkyPhaseId,
  activeFromPhase: BuildingLightSourceSpec['activeFromPhase']
): boolean {
  return PHASE_LIGHT_RANK[skyPhase] >= REQUIRED_PHASE_RANK[activeFromPhase];
}

/**
 * Resolves all building lights currently active on the settlement map.
 */
export function resolveActiveBuildingLights(
  input: ResolveBuildingLightsInput
): readonly ResolvedBuildingLight[] {
  const { buildings, jobs, chunks, activeResidentsCount, skyPhase, lightFactor } = input;
  if (lightFactor <= 0.01) {
    return [];
  }

  const lights: ResolvedBuildingLight[] = [];

  for (const building of buildings) {
    const def = getBuildingDefinition(building.definitionId);
    const spec = def?.lightSource;
    if (!def || !spec) continue;

    const buildingLevel = building.level || 1;
    if (spec.minLevel !== undefined && buildingLevel < spec.minLevel) {
      continue;
    }
    if (spec.maxLevel !== undefined && buildingLevel > spec.maxLevel) {
      continue;
    }
    if (
      spec.excludedLevelRanges?.some(
        (range) => buildingLevel >= range.minLevel && buildingLevel <= range.maxLevel
      )
    ) {
      continue;
    }

    if (!isPhaseActiveForLight(skyPhase, spec.activeFromPhase)) {
      continue;
    }
    if (spec.requiresResidents && activeResidentsCount <= 0) {
      continue;
    }
    if (isUnderInitialConstruction(building.id, jobs)) {
      continue;
    }
    if (!isWithinUnlockedChunks(building.position, def.footprint.width, def.footprint.height, chunks)) {
      continue;
    }

    const matchedBand = spec.bandAnchors?.find(
      (b) => buildingLevel >= b.minLevel && buildingLevel <= b.maxLevel
    );

    const levelDelta = spec.scaleWithLevel
      ? Math.max(0, Math.min(MAX_LEVEL_SCALE_STEPS, buildingLevel - 1))
      : 0;

    const baseRadiusTiles = matchedBand?.radiusTiles ?? spec.radiusTiles;
    const radiusTiles = Math.min(
      MAX_LIGHT_RADIUS_TILES,
      baseRadiusTiles * (1 + levelDelta * LEVEL_RADIUS_STEP)
    );
    const rawIntensity = spec.intensity * (1 + levelDelta * LEVEL_INTENSITY_STEP) * lightFactor;
    const intensity = Math.max(0.05, Math.min(1, rawIntensity));

    if (matchedBand && matchedBand.anchors.length > 0) {
      for (const anchor of matchedBand.anchors) {
        const anchorRadius = Math.min(
          MAX_LIGHT_RADIUS_TILES,
          (anchor.radiusTiles ?? baseRadiusTiles) * (1 + levelDelta * LEVEL_RADIUS_STEP)
        );
        lights.push({
          buildingId: building.id,
          xTiles: building.position.x + anchor.x / 16,
          yTiles: building.position.y + (anchor.y - (anchor.overflowTopPx ?? 0)) / 16,
          radiusTiles: anchorRadius,
          color: spec.color,
          intensity,
          flicker: spec.flicker,
          kind: spec.kind ?? 'torch',
        });
      }
      continue;
    }

    const useAnchor =
      Boolean(spec.anchorPx) &&
      (spec.maxAnchorLevel === undefined || buildingLevel <= spec.maxAnchorLevel);
    const xTiles = useAnchor
      ? building.position.x + spec.anchorPx!.x / 16
      : building.position.x + def.footprint.width / 2;
    const yTiles = useAnchor
      ? building.position.y + (spec.anchorPx!.y - (spec.anchorPx!.overflowTopPx ?? 0)) / 16
      : building.position.y + def.footprint.height / 2;

    lights.push({
      buildingId: building.id,
      xTiles,
      yTiles,
      radiusTiles,
      color: spec.color,
      intensity,
      flicker: spec.flicker,
      kind: spec.kind ?? 'torch',
    });
  }

  return lights;
}

/**
 * Returns true if the center of the given grid cell lies within any active building light cone.
 */
export function isCellIlluminated(
  cell: GridCoordinate,
  lights: readonly ResolvedBuildingLight[]
): boolean {
  if (lights.length === 0) return false;
  const cx = cell.x + 0.5;
  const cy = cell.y + 0.5;
  for (const light of lights) {
    const dx = cx - light.xTiles;
    const dy = cy - light.yTiles;
    if (dx * dx + dy * dy <= light.radiusTiles * light.radiusTiles) {
      return true;
    }
  }
  return false;
}
