import {
  getAllBuildingDefinitions,
  getBuildingDefinition,
} from '../../core/civilization/buildingCatalog.ts';
import {
  BuildingDefinition,
  BuildingInstance,
} from '../../core/civilization/buildingTypes.ts';
import {
  ConstructionJob,
  isBuildingUnderConstruction,
} from '../../core/civilization/jobs.ts';

export const STREAK_ANALYSIS_STAT_ID = 'focus_metric_streak_analysis';
export const ERA_PRODUCTIVITY_STAT_ID = 'focus_metric_era_productivity';
export const BRONZE_HOUSING_FEATURE_ID = 'bronze_villager_housing';
export const BRONZE_COUNCIL_PRESET_FEATURE_ID = 'focus_preset_bronze_council';
export const IRON_HOUSING_FEATURE_ID = 'iron_villager_housing';
export const IRON_MASTERY_STAT_ID = 'focus_metric_iron_mastery';
export const IRON_DEEP_PRESET_FEATURE_ID = 'focus_preset_iron_deep';
export const CLASSICAL_MARATHON_PRESET_FEATURE_ID = 'focus_preset_classical_marathon';
export const CLASSICAL_CONSISTENCY_STAT_ID = 'focus_metric_classical_consistency';
export const MEDIEVAL_ROI_STAT_ID = 'focus_metric_medieval_roi';

export function hasFocusStatUnlock(
  buildings: readonly BuildingInstance[] | null | undefined,
  statId: string,
  jobs?: readonly ConstructionJob[] | null
): boolean {
  if (!Array.isArray(buildings) || typeof statId !== 'string' || statId.length === 0) {
    return false;
  }

  return buildings.some((instance) => {
    if (!instance || typeof instance.definitionId !== 'string') {
      return false;
    }
    if (isBuildingUnderConstruction(instance.id, jobs)) {
      return false;
    }
    const def = getBuildingDefinition(instance.definitionId);
    if (!def) {
      return false;
    }
    const level = typeof instance.level === 'number' && Number.isFinite(instance.level) ? instance.level : 1;
    if (
      Array.isArray(def.functionalUnlocks) &&
      def.functionalUnlocks.some(
        (unlock) =>
          unlock.kind === 'FOCUS_STAT_UNLOCK' &&
          unlock.unlockId === statId &&
          level >= unlock.level
      )
    ) {
      return true;
    }
    return def.effects.some(
      (effect) => effect.type === 'FOCUS_STAT_UNLOCK' && effect.statId === statId
    );
  });
}

export function hasFocusFeatureUnlock(
  buildings: readonly BuildingInstance[] | null | undefined,
  featureId: string,
  jobs?: readonly ConstructionJob[] | null
): boolean {
  if (!Array.isArray(buildings) || typeof featureId !== 'string' || featureId.length === 0) {
    return false;
  }

  return buildings.some((instance) => {
    if (!instance || typeof instance.definitionId !== 'string') {
      return false;
    }
    if (isBuildingUnderConstruction(instance.id, jobs)) {
      return false;
    }
    const def = getBuildingDefinition(instance.definitionId);
    if (!def) {
      return false;
    }
    const level = typeof instance.level === 'number' && Number.isFinite(instance.level) ? instance.level : 1;
    if (
      Array.isArray(def.functionalUnlocks) &&
      def.functionalUnlocks.some(
        (unlock) =>
          unlock.kind === 'FOCUS_FEATURE_UNLOCK' &&
          unlock.unlockId === featureId &&
          level >= unlock.level
      )
    ) {
      return true;
    }
    return def.effects.some(
      (effect) => effect.type === 'FOCUS_FEATURE_UNLOCK' && effect.featureId === featureId
    );
  });
}

export function getUnlockingBuildingDefinition(
  statId: string
): BuildingDefinition | undefined {
  if (typeof statId !== 'string' || statId.length === 0) {
    return undefined;
  }
  return getAllBuildingDefinitions().find(
    (def) =>
      (Array.isArray(def.functionalUnlocks) &&
        def.functionalUnlocks.some(
          (unlock) => unlock.kind === 'FOCUS_STAT_UNLOCK' && unlock.unlockId === statId
        )) ||
      def.effects.some(
        (effect) => effect.type === 'FOCUS_STAT_UNLOCK' && effect.statId === statId
      )
  );
}

export function getFeatureUnlockingBuildingDefinition(
  featureId: string
): BuildingDefinition | undefined {
  if (typeof featureId !== 'string' || featureId.length === 0) {
    return undefined;
  }
  return getAllBuildingDefinitions().find(
    (def) =>
      (Array.isArray(def.functionalUnlocks) &&
        def.functionalUnlocks.some(
          (unlock) => unlock.kind === 'FOCUS_FEATURE_UNLOCK' && unlock.unlockId === featureId
        )) ||
      def.effects.some(
        (effect) => effect.type === 'FOCUS_FEATURE_UNLOCK' && effect.featureId === featureId
      )
  );
}
