import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Trash2,
  MapPin,
  ArrowUpCircle,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import {
  BuildingInstance,
  CivilizationEra,
  isEraUnlocked,
} from '../../../core/civilization/buildingTypes.ts';
import {
  getBuildingDefinition,
  getBuildingSkinBand,
  getLineTotalEffectAtLevel,
} from '../../../core/civilization/buildingCatalog.ts';
import {
  calculateBuildingDemolishRefund,
  evaluateBuildingUpgrade,
} from '../../../core/civilization/buildingUpgrade.ts';
import { createInitialCivilizationState } from '../../../core/civilization/civilizationState.ts';
import { getLocalDateKey } from '../../../core/utils/dateUtils.ts';
import { evaluateMultiLevelUpgradePlan } from '../../../core/civilization/multiLevelUpgrade.ts';
import {
  BRONZE_LONGHOUSE_SLOTS_PER_LEVEL,
  BRONZE_VILLAGER_GUILD_COIN_BONUS,
  BRONZE_VILLAGER_MASON_TIME_DISCOUNT_CAP,
  BRONZE_VILLAGER_MASON_TIME_DISCOUNT_RATE,
  BRONZE_VILLAGER_MAX_PER_ROLE,
  BRONZE_VILLAGER_MERCHANT_COIN_BONUS_CAP,
  BRONZE_VILLAGER_MERCHANT_COIN_BONUS_RATE,
  BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_CAP,
  BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_RATE,
  CLASSICAL_VILLAGER_GUILD_COIN_BONUS,
  CLASSICAL_VILLAGER_LEGION_ENGINEER_TIME_DISCOUNT_CAP,
  CLASSICAL_VILLAGER_LEGION_ENGINEER_TIME_DISCOUNT_RATE,
  CLASSICAL_VILLAGER_MAX_PER_ROLE,
  CLASSICAL_VILLAGER_ORATOR_UPGRADE_DISCOUNT_CAP,
  CLASSICAL_VILLAGER_ORATOR_UPGRADE_DISCOUNT_RATE,
  CLASSICAL_VILLAGER_PHILOSOPHER_COIN_BONUS_CAP,
  CLASSICAL_VILLAGER_PHILOSOPHER_COIN_BONUS_RATE,
  IRON_HALL_SLOTS_PER_LEVEL,
  IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_CAP,
  IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_RATE,
  IRON_VILLAGER_BROKER_COIN_BONUS_CAP,
  IRON_VILLAGER_BROKER_COIN_BONUS_RATE,
  IRON_VILLAGER_GUILD_COIN_BONUS,
  IRON_VILLAGER_MAX_PER_ROLE,
  IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_CAP,
  IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_RATE,
  MEDIEVAL_VILLAGER_GUILD_COIN_BONUS,
  MEDIEVAL_VILLAGER_KNIGHT_COIN_BONUS_CAP,
  MEDIEVAL_VILLAGER_KNIGHT_COIN_BONUS_RATE,
  MEDIEVAL_VILLAGER_MASTER_CARPENTER_UPGRADE_TIME_DISCOUNT_CAP,
  MEDIEVAL_VILLAGER_MASTER_CARPENTER_UPGRADE_TIME_DISCOUNT_RATE,
  MEDIEVAL_VILLAGER_MAX_PER_ROLE,
  MEDIEVAL_VILLAGER_SCRIBE_BUILD_DISCOUNT_CAP,
  MEDIEVAL_VILLAGER_SCRIBE_BUILD_DISCOUNT_RATE,
  MIN_CONSTRUCTION_DURATION_SECONDS,
  RENAISSANCE_VILLAGER_BANKER_COIN_BONUS_CAP,
  RENAISSANCE_VILLAGER_BANKER_COIN_BONUS_RATE,
  RENAISSANCE_VILLAGER_GUILD_COIN_BONUS,
  RENAISSANCE_VILLAGER_HUMANIST_RECRUIT_DISCOUNT_CAP,
  RENAISSANCE_VILLAGER_HUMANIST_RECRUIT_DISCOUNT_RATE,
  RENAISSANCE_VILLAGER_INVENTOR_TIME_DISCOUNT_CAP,
  RENAISSANCE_VILLAGER_INVENTOR_TIME_DISCOUNT_RATE,
  RENAISSANCE_VILLAGER_MAX_PER_ROLE,
  INDUSTRIAL_VILLAGER_ENGINEER_TIME_DISCOUNT_CAP,
  INDUSTRIAL_VILLAGER_ENGINEER_TIME_DISCOUNT_RATE,
  INDUSTRIAL_VILLAGER_FOREMAN_RECRUIT_DISCOUNT_CAP,
  INDUSTRIAL_VILLAGER_FOREMAN_RECRUIT_DISCOUNT_RATE,
  INDUSTRIAL_VILLAGER_GUILD_COIN_BONUS,
  INDUSTRIAL_VILLAGER_INDUSTRIALIST_COIN_BONUS_CAP,
  INDUSTRIAL_VILLAGER_INDUSTRIALIST_COIN_BONUS_RATE,
  INDUSTRIAL_VILLAGER_MAX_PER_ROLE,
  VILLAGER_COMPLETE_TRIBE_COIN_BONUS,
  VILLAGER_CRAFTER_COIN_BONUS_CAP,
  VILLAGER_CRAFTER_COIN_BONUS_RATE,
  VILLAGER_ELDER_UPGRADE_DISCOUNT_CAP,
  VILLAGER_ELDER_UPGRADE_DISCOUNT_RATE,
  VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_CAP,
  VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_RATE,
} from '../../../core/civilization/constants.ts';
import {
  LaneCapDetail,
  getCivilizationEffectSummary,
} from '../../../core/civilization/civilizationBonusHelper.ts';
import { getEffectiveMaxLevel } from '../../../core/civilization/eraRules.ts';
import {
  applyDurationDiscount,
  getClassicalVillagerBuffSummary,
  getMedievalVillagerBuffSummary,
  getRenaissanceVillagerBuffSummary,
  getIndustrialVillagerBuffSummary,
  getVillagerBuffSummary,
} from '../../../core/civilization/villagerBuffs.ts';
import {
  ConstructionJob,
  getPlaceJobForBuilding,
  getTotalVillagerCount,
  getUpgradeJobSpec,
  getUpgradeJobsForBuilding,
} from '../../../core/civilization/jobs.ts';
import {
  FOUNDER_VILLAGER_ID,
  LEGACY_BRONZE_LONGHOUSE_ID,
  LEGACY_IRON_HALL_ID,
  RecruitedHistory,
  VILLAGE_DWELLING_DEFINITION_ID,
  Villager,
  VillagerLifecycleTimestamps,
  evaluateVillagerRecruitmentForEra,
  getEffectiveVillagersForDisplay,
  getVillagerCapacityForEra,
  getVillagersForEra,
  normalizeRecruitedHistory,
  resolveVillagerEra,
} from '../../../core/civilization/villager.ts';
import { renderBuildingIcon } from './BuildingCatalogPanel.tsx';
import {
  AnyVillagerRole,
  BRONZE_VILLAGER_ROLES,
  BronzeVillagerRole,
  CLASSICAL_VILLAGER_ROLES,
  CLOCK_TILE_INDEX,
  ClassicalVillagerRole,
  ClockTileIcon,
  IRON_VILLAGER_ROLES,
  IronVillagerRole,
  MEDIEVAL_VILLAGER_ROLES,
  MedievalVillagerRole,
  RENAISSANCE_VILLAGER_ROLES,
  RenaissanceVillagerRole,
  INDUSTRIAL_VILLAGER_ROLES,
  IndustrialVillagerRole,
  PixelSprite,
  VILLAGER_ROLES,
  VillagerRole,
  VillagerSprite,
  getBuildingSprite,
  getConstructionSprite,
} from './spriteRegistry.ts';
import {
  formatJobCountdown,
  formatJobDurationMinutes,
  getCancelJobRefundPreview,
} from './jobProjection.ts';
import { formatCoins, formatRewardAmount } from '../../utils/formatters.ts';
import {
  getLocalizedBuildingDescription,
  getLocalizedBuildingName,
  getLocalizedEffectLabel,
  getLocalizedEraName,
  getLocalizedVillagerRoleName,
} from '../../utils/buildingI18n.ts';
import {
  CLASSICAL_CONSISTENCY_STAT_ID,
  ERA_PRODUCTIVITY_STAT_ID,
  IRON_MASTERY_STAT_ID,
  MEDIEVAL_ROI_STAT_ID,
  STREAK_ANALYSIS_STAT_ID,
} from '../../utils/focusStatUnlock.ts';
import { useTranslation } from '../../../i18n/I18nContext.tsx';
import { localizeErrorMessage, UiErrorPayload } from '../../../i18n/errorTranslator.ts';
import { prefersReducedMotion } from './expansionReveal.ts';

export interface BuildingDetailsModalProps {
  building: BuildingInstance | null;
  buildings?: readonly BuildingInstance[];
  onClose: () => void;
  onRemove: (instanceId: string) => Promise<void>;
  onUpgrade?: (instanceId: string, expectedLevel: number) => Promise<void>;
  onUpgradeToLevel?: (
    instanceId: string,
    expectedLevel: number,
    targetLevel: number
  ) => Promise<void>;
  onRecruitVillager?: (role: AnyVillagerRole) => Promise<void>;
  onCancelJob?: (jobId: string) => Promise<void>;
  jobs?: readonly ConstructionJob[];
  villagers?: readonly Villager[];
  founderRole?: VillagerRole | null;
  founderRetired?: boolean | null;
  founderLifecycle?: VillagerLifecycleTimestamps | null;
  lifetimeFocusMinutes?: number;
  recruitedHistory?: RecruitedHistory;
  playerLevel?: number;
  playerCoins?: number;
  currentEra?: CivilizationEra;
  upgradeError?: UiErrorPayload | null;
  upgradeSuccessLevel?: number | null;
  upgradeSuccessRange?: { readonly fromLevel: number; readonly targetLevel: number } | null;
  recruitError?: UiErrorPayload | null;
  recruitSuccessRole?: AnyVillagerRole | null;
  isSubmitting?: boolean;
  initialTargetUpgradeLevel?: number | null;
}

function getDefaultDwellingTab(
  building: BuildingInstance | null | undefined,
  currentEra: CivilizationEra
): 'STONE' | 'BRONZE' | 'IRON' | 'CLASSICAL' | 'MEDIEVAL' | 'RENAISSANCE' | 'INDUSTRIAL' {
  if (
    building &&
    (building.definitionId === VILLAGE_DWELLING_DEFINITION_ID ||
      building.definitionId === 'stone_age_study_cave')
  ) {
    if (currentEra === 'INDUSTRIAL' && building.level >= 40) {
      return 'INDUSTRIAL';
    }
    if (currentEra === 'RENAISSANCE' && building.level >= 31) {
      return 'RENAISSANCE';
    }
    if (currentEra === 'MEDIEVAL' && building.level >= 23) {
      return 'MEDIEVAL';
    }
    if (currentEra === 'CLASSICAL' && building.level >= 16) {
      return 'CLASSICAL';
    }
  }
  return 'STONE';
}

export const BuildingDetailsModal: React.FC<BuildingDetailsModalProps> = ({
  building,
  buildings = [],
  onClose,
  onRemove,
  onUpgrade,
  onUpgradeToLevel,
  onRecruitVillager,
  onCancelJob,
  jobs = [],
  villagers = [],
  founderRole = null,
  founderRetired = false,
  founderLifecycle = null,
  lifetimeFocusMinutes = 0,
  recruitedHistory,
  playerLevel = 1,
  playerCoins = 0,
  currentEra = 'STONE_AGE',
  upgradeError = null,
  upgradeSuccessLevel = null,
  upgradeSuccessRange = null,
  recruitError = null,
  recruitSuccessRole = null,
  isSubmitting = false,
  initialTargetUpgradeLevel = null,
}) => {
  const { locale, t } = useTranslation();
  const [confirmDemolish, setConfirmDemolish] = useState(false);
  const [confirmCancelBuild, setConfirmCancelBuild] = useState(false);
  const [cancellingJobId, setCancellingJobId] = useState<string | null>(null);
  const [inFlightBuildingId, setInFlightBuildingId] = useState<string | null>(null);
  const inFlightLockRef = useRef<string | null>(null);
  const cancelJobLockRef = useRef<string | null>(null);
  const [targetUpgradeLevel, setTargetUpgradeLevel] = useState<number | null>(
    initialTargetUpgradeLevel
  );
  const [confirmMultiUpgrade, setConfirmMultiUpgrade] = useState(false);
  const [showMultiBreakdown, setShowMultiBreakdown] = useState(false);
  const [dwellingTab, setDwellingTab] = useState<
    'STONE' | 'BRONZE' | 'IRON' | 'CLASSICAL' | 'MEDIEVAL' | 'RENAISSANCE' | 'INDUSTRIAL'
  >(() => getDefaultDwellingTab(building, currentEra));
  const [selectedRole, setSelectedRole] = useState<VillagerRole>('elder');
  const [selectedBronzeRole, setSelectedBronzeRole] = useState<BronzeVillagerRole>('smith');
  const [selectedIronRole, setSelectedIronRole] = useState<IronVillagerRole>('metallurgist');
  const [selectedClassicalRole, setSelectedClassicalRole] =
    useState<ClassicalVillagerRole>('philosopher');
  const [selectedMedievalRole, setSelectedMedievalRole] =
    useState<MedievalVillagerRole>('knight');
  const [selectedRenaissanceRole, setSelectedRenaissanceRole] =
    useState<RenaissanceVillagerRole>('banker');
  const [selectedIndustrialRole, setSelectedIndustrialRole] =
    useState<IndustrialVillagerRole>('engineer');
  const [isRecruitInFlight, setIsRecruitInFlight] = useState(false);
  const [previewBandId, setPreviewBandId] = useState<string | null>(null);
  const recruitLockRef = useRef<boolean>(false);

  useEffect(() => {
    setConfirmDemolish(false);
    setConfirmCancelBuild(false);
    setConfirmMultiUpgrade(false);
    setShowMultiBreakdown(false);
    setTargetUpgradeLevel(initialTargetUpgradeLevel ?? null);
    setCancellingJobId(null);
    cancelJobLockRef.current = null;
    setInFlightBuildingId(null);
    inFlightLockRef.current = null;
    setDwellingTab(getDefaultDwellingTab(building, currentEra));
    setPreviewBandId(null);
    setIsRecruitInFlight(false);
    recruitLockRef.current = false;
  }, [building?.id, initialTargetUpgradeLevel]);

  if (!building) return null;

  const def = getBuildingDefinition(building.definitionId);
  const placeJob = getPlaceJobForBuilding(building.id, jobs);
  const upgradeJobs = getUpgradeJobsForBuilding(building.id, jobs);
  const baseSprite = getBuildingSprite(building.definitionId, building.level);
  const constructionSprite = placeJob
    ? getConstructionSprite(
        building.definitionId,
        placeJob.remainingSeconds,
        placeJob.totalSeconds,
        building.level
      )
    : null;
  const sprite = constructionSprite ?? baseSprite;
  const thumbScale = sprite
    ? sprite.width === 16 && sprite.height === 16
      ? 2
      : Math.min(1, 36 / sprite.width, 36 / sprite.height)
    : 1;
  const name = getLocalizedBuildingName(
    locale,
    def ?? building.definitionId,
    def?.name ?? building.definitionId,
    building.level
  );
  const description = def
    ? getLocalizedBuildingDescription(locale, def, def.description, building.level)
    : '';
  const activeSkinBand = def ? getBuildingSkinBand(def, building.level) : undefined;
  const maxLevel = def ? getEffectiveMaxLevel(def, currentEra) : 1;
  const footprintLabel = def ? `${def.footprint.width}×${def.footprint.height}` : '1×1';
  const placedDate = getLocalDateKey(building.placedAt);

  const coinLineEffect = def?.lineEffects?.find((e) => e.lane === 'COIN_BONUS');
  const coinBonusEffect = def?.effects.find((e) => e.type === 'COIN_BONUS');
  const activeBonusRateForBuilding = coinLineEffect
    ? getLineTotalEffectAtLevel(coinLineEffect, building.level)
    : coinBonusEffect && coinBonusEffect.type === 'COIN_BONUS'
    ? coinBonusEffect.rate * building.level
    : 0;
  const activeBonusPercent =
    activeBonusRateForBuilding > 0 ? formatRewardAmount(activeBonusRateForBuilding * 100) : null;

  const effectiveBuildings = buildings.length > 0 ? buildings : [building];
  const effectSummary = getCivilizationEffectSummary({
    era: currentEra,
    buildings: effectiveBuildings,
    villagers,
    jobs,
    founderRole,
    founderRetired: Boolean(founderRetired),
    founderLifecycle,
    completedFocusMinutes: lifetimeFocusMinutes,
  });
  const buffSummary = getVillagerBuffSummary(
    villagers,
    founderRole,
    Boolean(founderRetired),
    lifetimeFocusMinutes,
    founderLifecycle
  );
  const classicalBuffSummary = getClassicalVillagerBuffSummary(villagers, lifetimeFocusMinutes);
  const medievalBuffSummary = getMedievalVillagerBuffSummary(villagers, lifetimeFocusMinutes);
  const renaissanceBuffSummary = getRenaissanceVillagerBuffSummary(
    villagers,
    lifetimeFocusMinutes
  );
  const industrialBuffSummary = getIndustrialVillagerBuffSummary(
    villagers,
    lifetimeFocusMinutes
  );
  const totalCrew = getTotalVillagerCount(
    villagers,
    founderRole,
    Boolean(founderRetired)
  );
  const upgradeEval = evaluateBuildingUpgrade({
    instance: building,
    definition: def,
    currentEra,
    playerLevel,
    playerCoins,
    upgradeDiscountRate: effectSummary.upgradeCostDiscount,
    effectSummary,
    jobs,
    totalVillagers: totalCrew,
  });
  const nextUpgradeSpec = getUpgradeJobSpec(upgradeEval.currentLevel, def);
  const effectiveUpgradeDurationSeconds = applyDurationDiscount(
    nextUpgradeSpec.durationSeconds,
    effectSummary.upgradeTimeReduction,
    MIN_CONSTRUCTION_DURATION_SECONDS
  );
  const hasMasonUpgradeDiscount =
    effectSummary.upgradeTimeReduction > 0 &&
    nextUpgradeSpec.durationSeconds > 0 &&
    effectiveUpgradeDurationSeconds < nextUpgradeSpec.durationSeconds;

  const isUnifiedDwelling = def?.id === VILLAGE_DWELLING_DEFINITION_ID;
  const isCave = isUnifiedDwelling || def?.id === 'stone_age_study_cave';
  const isLonghouse = isUnifiedDwelling || def?.id === LEGACY_BRONZE_LONGHOUSE_ID;
  const isIronHall = isUnifiedDwelling || def?.id === LEGACY_IRON_HALL_ID;
  const isClassicalHall = isUnifiedDwelling;
  const isMedievalHall = isUnifiedDwelling;
  const isRenaissanceHall = isUnifiedDwelling;
  const isIndustrialHall = isUnifiedDwelling;
  const isLegacyLonghouse = def?.id === LEGACY_BRONZE_LONGHOUSE_ID;
  const isLegacyIronHall = def?.id === LEGACY_IRON_HALL_ID;
  const longhouseSlots = isLonghouse ? getVillagerCapacityForEra(building, 'BRONZE_AGE') : 0;
  const ironHallSlots = isIronHall ? getVillagerCapacityForEra(building, 'IRON_AGE') : 0;
  const classicalHallSlots = isClassicalHall
    ? getVillagerCapacityForEra(building, 'CLASSICAL')
    : 0;
  const medievalHallSlots = isMedievalHall
    ? getVillagerCapacityForEra(building, 'MEDIEVAL')
    : 0;
  const renaissanceHallSlots = isRenaissanceHall
    ? getVillagerCapacityForEra(building, 'RENAISSANCE')
    : 0;
  const industrialHallSlots = isIndustrialHall
    ? getVillagerCapacityForEra(building, 'INDUSTRIAL')
    : 0;
  const caveCapacity = isCave ? getVillagerCapacityForEra(building, 'STONE_AGE') : 0;
  const stoneVillagers = getVillagersForEra(villagers, 'STONE_AGE');
  const bronzeVillagersForEra = getVillagersForEra(villagers, 'BRONZE_AGE');
  const ironVillagersForEra = getVillagersForEra(villagers, 'IRON_AGE');
  const classicalVillagersForEra = getVillagersForEra(villagers, 'CLASSICAL');
  const medievalVillagersForEra = getVillagersForEra(villagers, 'MEDIEVAL');
  const renaissanceVillagersForEra = getVillagersForEra(villagers, 'RENAISSANCE');
  const industrialVillagersForEra = getVillagersForEra(villagers, 'INDUSTRIAL');
  const currentVillagerCount = stoneVillagers.length;
  const currentBronzeCount = bronzeVillagersForEra.length;
  const currentIronCount = ironVillagersForEra.length;
  const currentClassicalCount = classicalVillagersForEra.length;
  const currentMedievalCount = medievalVillagersForEra.length;
  const currentRenaissanceCount = renaissanceVillagersForEra.length;
  const currentIndustrialCount = industrialVillagersForEra.length;
  const fromLevel = upgradeEval.currentLevel;
  const remainingLevels = Math.max(0, maxLevel - fromLevel);
  const defaultTargetLevel = Math.min(maxLevel, fromLevel + 1);
  const resolvedTargetLevel =
    targetUpgradeLevel !== null &&
    targetUpgradeLevel > fromLevel &&
    targetUpgradeLevel <= maxLevel
      ? targetUpgradeLevel
      : defaultTargetLevel;

  const effectiveCivilizationForPlan = {
    ...createInitialCivilizationState(),
    era: currentEra,
    buildings: effectiveBuildings,
    villagers,
    jobs,
    founderRole,
    founderRetired: Boolean(founderRetired),
    founderLifecycle,
    completedFocusMinutes: lifetimeFocusMinutes,
  };

  const multiUpgradePlan =
    def &&
    !placeJob &&
    upgradeEval.isCategoryUpgradeable &&
    upgradeEval.reason !== 'BUILDING_MAX_LEVEL' &&
    remainingLevels >= 1
      ? evaluateMultiLevelUpgradePlan({
          instance: building,
          definition: def,
          civilization: effectiveCivilizationForPlan,
          currentEra,
          playerLevel,
          playerCoins,
          targetLevel: resolvedTargetLevel,
          effectSummary,
          jobs,
          totalVillagers: totalCrew,
        })
      : null;

  const isMultiStepMode = Boolean(multiUpgradePlan && multiUpgradePlan.stepsCount > 1);
  const supportsMultiLevelSubmit = Boolean(onUpgradeToLevel);

  const isUpgradeBusy = isSubmitting || inFlightBuildingId === building.id;
  const isCancellingAnyJob = cancellingJobId !== null;
  const isAnyBusy = isUpgradeBusy || isRecruitInFlight || isCancellingAnyJob;
  const canTriggerUpgrade = isMultiStepMode
    ? supportsMultiLevelSubmit && Boolean(multiUpgradePlan?.canUpgrade) && !isAnyBusy
    : Boolean(onUpgrade) && upgradeEval.canUpgrade && !isAnyBusy;
  const demolishRefund = calculateBuildingDemolishRefund(def, building.level, {
    placeJob,
    upgradeJobs,
    buildingTotalCoinsSpent: building.totalCoinsSpent,
  });
  const stoneBlocksDemolish = isCave && currentEra === 'STONE_AGE' && currentVillagerCount > 0;
  const bronzeBlocksDemolish =
    isLonghouse &&
    (isUnifiedDwelling
      ? currentEra === 'BRONZE_AGE' && currentBronzeCount > 0
      : isLegacyLonghouse && !isEraUnlocked(currentEra, 'IRON_AGE') && currentBronzeCount > 0);
  const ironBlocksDemolish =
    isIronHall &&
    (isUnifiedDwelling
      ? currentEra === 'IRON_AGE' && currentIronCount > 0
      : isLegacyIronHall && currentIronCount > 0);
  const classicalBlocksDemolish =
    isClassicalHall && currentEra === 'CLASSICAL' && currentClassicalCount > 0;
  const medievalBlocksDemolish =
    isMedievalHall && currentEra === 'MEDIEVAL' && currentMedievalCount > 0;
  const renaissanceBlocksDemolish =
    isRenaissanceHall && currentEra === 'RENAISSANCE' && currentRenaissanceCount > 0;
  const industrialBlocksDemolish =
    isIndustrialHall && currentEra === 'INDUSTRIAL' && currentIndustrialCount > 0;
  const blockingVillagerCountForDemolish =
    (stoneBlocksDemolish ? currentVillagerCount : 0) +
    (bronzeBlocksDemolish ? currentBronzeCount : 0) +
    (ironBlocksDemolish ? currentIronCount : 0) +
    (classicalBlocksDemolish ? currentClassicalCount : 0) +
    (medievalBlocksDemolish ? currentMedievalCount : 0) +
    (renaissanceBlocksDemolish ? currentRenaissanceCount : 0) +
    (industrialBlocksDemolish ? currentIndustrialCount : 0);
  const canDemolish = blockingVillagerCountForDemolish === 0;
  const reducedMotion = prefersReducedMotion();
  const showMultiQueuedSuccess = Boolean(
    upgradeSuccessRange &&
      upgradeSuccessRange.targetLevel > upgradeSuccessRange.fromLevel &&
      upgradeJobs.some((j) => j.targetLevel === upgradeSuccessRange.targetLevel)
  );
  const showUpgradeSuccess = upgradeSuccessLevel === building.level || showMultiQueuedSuccess;

  const allEffectiveResidents =
    isUnifiedDwelling || isCave || isLonghouse || isIronHall
      ? getEffectiveVillagersForDisplay(
          villagers,
          founderRole,
          founderRetired,
          founderLifecycle
        )
      : [];
  const elderResidents = allEffectiveResidents.filter(
    (v) =>
      typeof v.retiresAtFocusMinutes === 'number' &&
      Number.isFinite(v.retiresAtFocusMinutes)
  );
  const waitingUpgradeResidents = allEffectiveResidents.filter(
    (v) =>
      resolveVillagerEra(v) !== currentEra &&
      !(
        typeof v.retiresAtFocusMinutes === 'number' &&
        Number.isFinite(v.retiresAtFocusMinutes)
      )
  );
  const showElderQuarters =
    (isUnifiedDwelling || isCave || isLonghouse || isIronHall) &&
    !placeJob &&
    (elderResidents.length > 0 ||
      waitingUpgradeResidents.length > 0 ||
      (Boolean(founderRetired) && Boolean(founderRole)));
  const showLowVillagerBanner =
    (isUnifiedDwelling || isCave || isLonghouse || isIronHall) &&
    !placeJob &&
    totalCrew <= 1 &&
    (Boolean(founderRole) || Boolean(founderRetired) || villagers.length > 0 || currentEra !== 'STONE_AGE');

  const normalizedHistory = normalizeRecruitedHistory(recruitedHistory);
  const recruitEval = isCave
    ? evaluateVillagerRecruitmentForEra({
        dwellingBuilding: placeJob ? undefined : building,
        villagers,
        founderRole,
        founderRetired: Boolean(founderRetired),
        playerCoins,
        role: selectedRole,
        currentEra,
        recruitDiscountRate: effectSummary.recruitCostDiscount,
        lifetimeRecruitedCount: normalizedHistory.STONE_AGE,
      })
    : null;
  const bronzeRecruitEval = isLonghouse
    ? evaluateVillagerRecruitmentForEra({
        dwellingBuilding:
          placeJob || (isUnifiedDwelling && building.level < 6) ? undefined : building,
        villagers,
        founderRole,
        founderRetired: Boolean(founderRetired),
        playerCoins,
        role: selectedBronzeRole,
        currentEra,
        recruitDiscountRate: effectSummary.recruitCostDiscount,
        lifetimeRecruitedCount: normalizedHistory.BRONZE_AGE,
      })
    : null;
  const ironRecruitEval = isIronHall
    ? evaluateVillagerRecruitmentForEra({
        dwellingBuilding:
          placeJob || (isUnifiedDwelling && building.level < 11) ? undefined : building,
        villagers,
        founderRole,
        founderRetired: Boolean(founderRetired),
        playerCoins,
        role: selectedIronRole,
        currentEra,
        recruitDiscountRate: effectSummary.recruitCostDiscount,
        lifetimeRecruitedCount: normalizedHistory.IRON_AGE,
      })
    : null;
  const classicalRecruitEval = isClassicalHall
    ? evaluateVillagerRecruitmentForEra({
        dwellingBuilding: placeJob || building.level < 16 ? undefined : building,
        villagers,
        founderRole,
        founderRetired: Boolean(founderRetired),
        playerCoins,
        role: selectedClassicalRole,
        currentEra,
        recruitDiscountRate: effectSummary.recruitCostDiscount,
        lifetimeRecruitedCount: normalizedHistory.CLASSICAL,
      })
    : null;
  const medievalRecruitEval = isMedievalHall
    ? evaluateVillagerRecruitmentForEra({
        dwellingBuilding: placeJob || building.level < 23 ? undefined : building,
        villagers,
        founderRole,
        founderRetired: Boolean(founderRetired),
        playerCoins,
        role: selectedMedievalRole,
        currentEra,
        recruitDiscountRate: effectSummary.recruitCostDiscount,
        lifetimeRecruitedCount: normalizedHistory.MEDIEVAL,
      })
    : null;
  const renaissanceRecruitEval = isRenaissanceHall
    ? evaluateVillagerRecruitmentForEra({
        dwellingBuilding: placeJob || building.level < 31 ? undefined : building,
        villagers,
        founderRole,
        founderRetired: Boolean(founderRetired),
        playerCoins,
        role: selectedRenaissanceRole,
        currentEra,
        recruitDiscountRate: effectSummary.recruitCostDiscount,
        lifetimeRecruitedCount: normalizedHistory.RENAISSANCE,
      })
    : null;
  const industrialRecruitEval = isIndustrialHall
    ? evaluateVillagerRecruitmentForEra({
        dwellingBuilding: placeJob || building.level < 40 ? undefined : building,
        villagers,
        founderRole,
        founderRetired: Boolean(founderRetired),
        playerCoins,
        role: selectedIndustrialRole,
        currentEra,
        recruitDiscountRate: effectSummary.recruitCostDiscount,
        lifetimeRecruitedCount: normalizedHistory.INDUSTRIAL,
      })
    : null;
  const selectedBronzeRoleLabel = getLocalizedVillagerRoleName(locale, selectedBronzeRole);
  const selectedIronRoleLabel = getLocalizedVillagerRoleName(locale, selectedIronRole);
  const selectedClassicalRoleLabel = getLocalizedVillagerRoleName(locale, selectedClassicalRole);
  const selectedMedievalRoleLabel = getLocalizedVillagerRoleName(locale, selectedMedievalRole);
  const selectedRenaissanceRoleLabel = getLocalizedVillagerRoleName(locale, selectedRenaissanceRole);
  const selectedIndustrialRoleLabel = getLocalizedVillagerRoleName(locale, selectedIndustrialRole);

  const showCaveSection =
    !placeJob && Boolean(recruitEval) && (isUnifiedDwelling ? dwellingTab === 'STONE' : isCave);
  const showLonghouseSection =
    !placeJob &&
    Boolean(bronzeRecruitEval) &&
    (isUnifiedDwelling
      ? dwellingTab === 'BRONZE' && (building.level >= 6 || currentEra === 'BRONZE_AGE')
      : isLonghouse);
  const showIronHallSection =
    !placeJob &&
    Boolean(ironRecruitEval) &&
    (isUnifiedDwelling
      ? dwellingTab === 'IRON' && (building.level >= 11 || currentEra === 'IRON_AGE')
      : isIronHall);
  const showClassicalHallSection =
    !placeJob &&
    Boolean(classicalRecruitEval) &&
    isUnifiedDwelling &&
    dwellingTab === 'CLASSICAL' &&
    (building.level >= 16 || currentEra === 'CLASSICAL');
  const showMedievalHallSection =
    !placeJob &&
    Boolean(medievalRecruitEval) &&
    isUnifiedDwelling &&
    dwellingTab === 'MEDIEVAL' &&
    (building.level >= 23 || currentEra === 'MEDIEVAL');
  const showRenaissanceHallSection =
    !placeJob &&
    Boolean(renaissanceRecruitEval) &&
    isUnifiedDwelling &&
    dwellingTab === 'RENAISSANCE' &&
    (building.level >= 31 || currentEra === 'RENAISSANCE');
  const showIndustrialHallSection =
    !placeJob &&
    Boolean(industrialRecruitEval) &&
    isUnifiedDwelling &&
    dwellingTab === 'INDUSTRIAL' &&
    (building.level >= 40 || currentEra === 'INDUSTRIAL');

  const canTriggerRecruit =
    (showCaveSection && Boolean(onRecruitVillager) && Boolean(recruitEval?.canRecruit) && !isAnyBusy) ||
    (showLonghouseSection &&
      Boolean(onRecruitVillager) &&
      Boolean(bronzeRecruitEval?.canRecruit) &&
      !isAnyBusy) ||
    (showIronHallSection &&
      Boolean(onRecruitVillager) &&
      Boolean(ironRecruitEval?.canRecruit) &&
      !isAnyBusy) ||
    (showClassicalHallSection &&
      Boolean(onRecruitVillager) &&
      Boolean(classicalRecruitEval?.canRecruit) &&
      !isAnyBusy) ||
    (showMedievalHallSection &&
      Boolean(onRecruitVillager) &&
      Boolean(medievalRecruitEval?.canRecruit) &&
      !isAnyBusy) ||
    (showRenaissanceHallSection &&
      Boolean(onRecruitVillager) &&
      Boolean(renaissanceRecruitEval?.canRecruit) &&
      !isAnyBusy) ||
    (showIndustrialHallSection &&
      Boolean(onRecruitVillager) &&
      Boolean(industrialRecruitEval?.canRecruit) &&
      !isAnyBusy);

  const handleSelectTargetLevel = (nextTarget: number) => {
    const clamped = Math.max(
      Math.min(maxLevel, fromLevel + 1),
      Math.min(maxLevel, Math.floor(nextTarget))
    );
    setConfirmMultiUpgrade(false);
    setTargetUpgradeLevel(clamped);
  };

  const handleUpgradeClick = async () => {
    if (isMultiStepMode && multiUpgradePlan) {
      if (!onUpgradeToLevel || !multiUpgradePlan.canUpgrade || isAnyBusy) return;
      setConfirmMultiUpgrade(true);
      return;
    }

    if (!onUpgrade || !upgradeEval.canUpgrade || isAnyBusy) return;
    if (inFlightLockRef.current === building.id) return;

    inFlightLockRef.current = building.id;
    setInFlightBuildingId(building.id);
    try {
      await onUpgrade(building.id, upgradeEval.currentLevel);
    } finally {
      if (inFlightLockRef.current === building.id) {
        inFlightLockRef.current = null;
      }
      setInFlightBuildingId(null);
    }
  };

  const handleConfirmMultiUpgrade = async () => {
    if (!multiUpgradePlan || !onUpgradeToLevel || !multiUpgradePlan.canUpgrade || isAnyBusy) return;
    if (inFlightLockRef.current === building.id) return;

    inFlightLockRef.current = building.id;
    setInFlightBuildingId(building.id);
    try {
      await onUpgradeToLevel(
        building.id,
        multiUpgradePlan.fromLevel,
        multiUpgradePlan.selectedTargetLevel
      );
      setConfirmMultiUpgrade(false);
    } finally {
      if (inFlightLockRef.current === building.id) {
        inFlightLockRef.current = null;
      }
      setInFlightBuildingId(null);
    }
  };

  const handleRecruitClick = async () => {
    if (placeJob || !onRecruitVillager || isAnyBusy) return;
    const activeRole: AnyVillagerRole | null =
      showCaveSection && recruitEval?.canRecruit
        ? selectedRole
        : showLonghouseSection && bronzeRecruitEval?.canRecruit
        ? selectedBronzeRole
        : showIronHallSection && ironRecruitEval?.canRecruit
        ? selectedIronRole
        : showClassicalHallSection && classicalRecruitEval?.canRecruit
        ? selectedClassicalRole
        : showMedievalHallSection && medievalRecruitEval?.canRecruit
        ? selectedMedievalRole
        : showRenaissanceHallSection && renaissanceRecruitEval?.canRecruit
        ? selectedRenaissanceRole
        : showIndustrialHallSection && industrialRecruitEval?.canRecruit
        ? selectedIndustrialRole
        : null;
    if (!activeRole) return;
    if (recruitLockRef.current) return;

    recruitLockRef.current = true;
    setIsRecruitInFlight(true);
    try {
      await onRecruitVillager(activeRole);
    } finally {
      recruitLockRef.current = false;
      setIsRecruitInFlight(false);
    }
  };

  const handleCancelJobClick = async (jobId: string) => {
    if (!onCancelJob || isAnyBusy) return;
    if (cancelJobLockRef.current === jobId) return;
    cancelJobLockRef.current = jobId;
    setCancellingJobId(jobId);
    try {
      await onCancelJob(jobId);
      setConfirmCancelBuild(false);
    } finally {
      if (cancelJobLockRef.current === jobId) {
        cancelJobLockRef.current = null;
      }
      setCancellingJobId(null);
    }
  };

  const formattedUpgradeCost = formatCoins(upgradeEval.cost, locale);
  let upgradeBtnLabel = t('civ.details.upgradeBtn');
  if (!upgradeEval.isCategoryUpgradeable) {
    upgradeBtnLabel = t('civ.details.upgradeFixedBadge');
  } else if (upgradeEval.reason === 'BUILDING_UNDER_CONSTRUCTION') {
    upgradeBtnLabel = t('civ.job.pendingShort');
  } else if (upgradeEval.reason === 'BUILDING_MAX_LEVEL') {
    upgradeBtnLabel = t('civ.details.upgradeMaxBadge');
  } else if (isUpgradeBusy) {
    upgradeBtnLabel = t('civ.details.upgradingBtn');
  } else if (isMultiStepMode && multiUpgradePlan) {
    if (multiUpgradePlan.failureReason === 'PLAYER_LEVEL_REQUIRED') {
      upgradeBtnLabel = t('civ.details.upgradeNeedLevelShort', {
        required: multiUpgradePlan.maxRequiredPlayerLevel,
      });
    } else if (multiUpgradePlan.failureReason === 'NOT_ENOUGH_VILLAGERS') {
      upgradeBtnLabel = t('civ.details.upgradeNeedVillagersShort', {
        required: multiUpgradePlan.maxCrewRequired,
      });
    } else if (multiUpgradePlan.failureReason === 'INSUFFICIENT_COINS') {
      upgradeBtnLabel = t('civ.catalog.needCoins', {
        cost: formatCoins(multiUpgradePlan.totalCost, locale),
      });
    } else {
      upgradeBtnLabel = t('civ.details.multiUpgradeBtn', {
        steps: multiUpgradePlan.stepsCount,
      });
    }
  } else if (upgradeEval.reason === 'PLAYER_LEVEL_REQUIRED') {
    upgradeBtnLabel = t('civ.details.upgradeNeedLevelShort', {
      required: upgradeEval.requiredPlayerLevel,
    });
  } else if (upgradeEval.reason === 'NOT_ENOUGH_VILLAGERS') {
    upgradeBtnLabel = t('civ.details.upgradeNeedVillagersShort', {
      required: nextUpgradeSpec.crew,
    });
  } else if (upgradeEval.reason === 'INSUFFICIENT_COINS') {
    upgradeBtnLabel = t('civ.catalog.needCoins', {
      cost: formattedUpgradeCost,
    });
  }

  const placeRefundPreview = placeJob ? getCancelJobRefundPreview(placeJob, jobs) : null;
  const placePercent = placeJob
    ? Math.max(
        0,
        Math.min(
          100,
          Math.floor(
            ((placeJob.totalSeconds - placeJob.remainingSeconds) / Math.max(1, placeJob.totalSeconds)) *
              100
          )
        )
      )
    : 0;
  const formattedPlaceRefund = placeRefundPreview
    ? formatCoins(placeRefundPreview.refundCoins, locale)
    : '0';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="building-details-title"
      onClick={onClose}
      className="absolute inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-[1px] p-3"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[340px] max-h-[90%] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/60 dark:bg-slate-900/60 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-lg border flex items-center justify-center shrink-0 overflow-hidden ${
                sprite
                  ? 'bg-[#84c669]/25 dark:bg-slate-800 border-[#65a556]/40 dark:border-slate-700'
                  : 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400'
              }`}
            >
              {sprite ? (
                <PixelSprite
                  sprite={sprite}
                  width={Math.round(sprite.width * thumbScale)}
                  height={Math.round(sprite.height * thumbScale)}
                />
              ) : (
                renderBuildingIcon(def?.iconIdentifier ?? '', 'w-4 h-4')
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="building-details-title"
                className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate"
              >
                {name}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {t('civ.details.subtitle', {
                  level: building.level,
                  maxLevel,
                  footprint: footprintLabel,
                })}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="building-details-close-btn"
            data-tutorial-target="building-details-close"
            aria-label={t('civ.details.closeAria')}
            onClick={onClose}
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div
          data-tutorial-target="building-details-actions"
          className="p-4 space-y-3 text-xs overflow-y-auto flex-1 min-h-0"
        >
          {description && (
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {description}
            </p>
          )}

          {/* Coordinates & Metadata */}
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 shrink-0" />
                <span>{t('civ.details.anchorPosition')}</span>
              </span>
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                {`(${building.position.x}, ${building.position.y})`}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">{t('civ.details.footprint')}</span>
              <span className="font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                {t('civ.details.footprintCells', { footprint: footprintLabel })}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">{t('civ.details.builtOn')}</span>
              <span className="font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                {placedDate}
              </span>
            </div>
          </div>

          {/* Skin Bands Visual Evolution Preview */}
          {def?.skinBands && def.skinBands.length > 1 && (
            <div
              data-testid="building-skin-bands-preview"
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2 text-[11px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {t('civ.details.skinBandsTitle')}
                </span>
              </div>
              <div
                className={`grid ${
                  def.skinBands.length >= 6
                    ? 'grid-cols-6'
                    : def.skinBands.length === 5
                    ? 'grid-cols-5'
                    : def.skinBands.length === 4
                    ? 'grid-cols-4'
                    : def.skinBands.length === 2
                    ? 'grid-cols-2'
                    : 'grid-cols-3'
                } gap-1`}
              >
                {def.skinBands.map((band) => {
                  const selectedId = previewBandId ?? activeSkinBand?.bandId ?? def.skinBands![0].bandId;
                  const isSelected = selectedId === band.bandId;
                  const isCurrent = activeSkinBand?.bandId === band.bandId;
                  const bandEra = band.era;
                  return (
                    <button
                      key={band.bandId}
                      type="button"
                      data-testid={`skin-band-tab-${band.bandId}`}
                      aria-pressed={isSelected}
                      onClick={() => setPreviewBandId(band.bandId)}
                      className={`py-1 px-1.5 rounded-lg border text-center transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-white dark:bg-slate-900 border-indigo-400 dark:border-indigo-500 text-indigo-700 dark:text-indigo-300 font-semibold shadow-2xs'
                          : 'bg-slate-100/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <div className="text-[10px] truncate">{getLocalizedEraName(locale, bandEra)}</div>
                      <div className="text-[9px] opacity-80 tabular-nums">
                        {isCurrent
                          ? t('civ.details.skinBandActive')
                          : t('civ.details.skinBandRange', { min: band.minLevel, max: band.maxLevel })}
                      </div>
                    </button>
                  );
                })}
              </div>
              {(() => {
                const chosenBand =
                  def.skinBands.find((b) => b.bandId === (previewBandId ?? activeSkinBand?.bandId)) ??
                  def.skinBands[0];
                const previewSprite = getBuildingSprite(def.id, chosenBand.minLevel);
                const previewScale = previewSprite
                  ? previewSprite.width === 16 && previewSprite.height === 16
                    ? 2
                    : Math.min(1, 32 / previewSprite.width, 32 / previewSprite.height)
                  : 1;
                const previewName = getLocalizedBuildingName(locale, def, def.name, chosenBand.minLevel);
                const previewDesc = getLocalizedBuildingDescription(
                  locale,
                  def,
                  def.description,
                  chosenBand.minLevel
                );
                const isBandUnlocked = building.level >= chosenBand.minLevel;
                return (
                  <div
                    data-testid="skin-band-preview-card"
                    className="flex items-start gap-2 p-2 rounded-lg bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700/70"
                  >
                    {previewSprite && (
                      <div className="w-9 h-9 rounded-md border border-[#65a556]/40 dark:border-slate-700 bg-[#84c669]/25 dark:bg-slate-800 flex items-center justify-center shrink-0">
                        <PixelSprite
                          sprite={previewSprite}
                          width={Math.round(previewSprite.width * previewScale)}
                          height={Math.round(previewSprite.height * previewScale)}
                        />
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {previewName}
                        </span>
                        <span
                          className={`text-[9px] font-semibold px-1.5 py-0.5 rounded shrink-0 tabular-nums ${
                            isBandUnlocked
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {isBandUnlocked
                            ? t('civ.details.skinBandUnlocked')
                            : t('civ.details.skinBandLocked', { min: chosenBand.minLevel })}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-600 dark:text-slate-400 leading-snug">
                        {previewDesc}
                      </p>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Under Construction Banner (Milestone 5E-1) */}
          {placeJob && placeRefundPreview && (
            <div
              data-testid="building-under-construction-section"
              className="p-2.5 rounded-xl border border-sky-300/80 dark:border-sky-800/70 bg-sky-50/70 dark:bg-sky-950/30 space-y-2 text-[11px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-sky-900 dark:text-sky-200">
                  <ClockTileIcon
                    tileIndex={
                      placeJob.status === 'ACTIVE'
                        ? CLOCK_TILE_INDEX.CLOCK
                        : CLOCK_TILE_INDEX.HOURGLASS
                    }
                    size={14}
                  />
                  <span>{t('civ.details.underConstructionTitle')}</span>
                </span>
                <span className="font-mono font-semibold text-sky-800 dark:text-sky-300 tabular-nums">
                  {placeJob.status === 'ACTIVE'
                    ? formatJobCountdown(placeJob.remainingSeconds)
                    : t('civ.job.pendingShort')}
                </span>
              </div>

              <p className="text-[10px] text-sky-800/90 dark:text-sky-300/90 leading-snug">
                {t('civ.details.underConstructionDesc', { crew: placeJob.crewRequired })}
              </p>

              <div className="text-[10px] font-medium text-sky-900 dark:text-sky-200 tabular-nums">
                {placeJob.status === 'ACTIVE'
                  ? t('civ.details.constructionProgress', {
                      percent: placePercent,
                      time: formatJobCountdown(placeJob.remainingSeconds),
                    })
                  : t('civ.details.constructionPendingNote', { crew: placeJob.crewRequired })}
              </div>

              {onCancelJob &&
                (!confirmCancelBuild ? (
                  <button
                    type="button"
                    data-testid="cancel-build-job-btn"
                    disabled={isAnyBusy}
                    onClick={() => setConfirmCancelBuild(true)}
                    className="w-full py-1.5 px-2.5 inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {t('civ.details.cancelBuildBtn', { refund: formattedPlaceRefund })}
                    </span>
                  </button>
                ) : (
                  <div className="space-y-1.5 p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60">
                    <div className="text-[10px] text-rose-700 dark:text-rose-300 leading-snug">
                      {t('civ.details.cancelBuildConfirm', {
                        refund: formattedPlaceRefund,
                        percent: placeRefundPreview.isUnstarted ? '100' : '50',
                      })}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={isAnyBusy}
                        onClick={() => setConfirmCancelBuild(false)}
                        className="py-1 px-2 text-[10px] font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded cursor-pointer"
                      >
                        {t('civ.details.cancelBtn')}
                      </button>
                      <button
                        type="button"
                        data-testid="confirm-cancel-build-job-btn"
                        disabled={isAnyBusy}
                        onClick={() => void handleCancelJobClick(placeJob.id)}
                        className="py-1 px-2 text-[10px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded cursor-pointer disabled:opacity-50"
                      >
                        {t('civ.details.confirmCancelJobBtn')}
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}

          {/* Active Effect */}
          {!placeJob && (
            <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  {def?.lineEffects && def.lineEffects.length > 0
                    ? t('civ.details.effectMultiLaneHeading')
                    : t('civ.details.activeEffectTitle')}
                </div>
                {activeSkinBand && (
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    {t('civ.details.effectBandHeading', {
                      band: getLocalizedEraName(locale, activeSkinBand.era),
                    })}
                  </span>
                )}
              </div>

              {def?.lineEffects && def.lineEffects.length > 0 ? (
                <div data-testid="building-multi-lane-effects" className="space-y-1">
                  {def.lineEffects.map((eff) => {
                    const cumulative = getLineTotalEffectAtLevel(eff, building.level);
                    const label = getLocalizedEffectLabel(locale, eff.labelKey);
                    const laneDetail: LaneCapDetail | undefined = effectSummary.lanes[eff.lane];
                    const isCoinLane = eff.lane === 'COIN_BONUS';
                    const isClamped = isCoinLane
                      ? effectSummary.coinBonusClamped
                      : Boolean(laneDetail?.isClamped && laneDetail.combinedCap !== null);

                    let formattedEffect: string;
                    if (eff.lane === 'VILLAGER_CAPACITY') {
                      formattedEffect = `${label}: +${Math.round(cumulative)}`;
                    } else if (eff.lane === 'ACTIVE_JOB_SLOTS') {
                      formattedEffect = t('civ.details.effectActiveJobSlots', {
                        slots: Math.round(cumulative),
                        max: effectSummary.maxActiveJobs,
                      });
                    } else if (eff.lane === 'IRON_HEAVY_UPGRADE_DISCOUNT') {
                      formattedEffect = t('civ.details.effectIronHeavyDiscount', {
                        percent: formatRewardAmount(cumulative * 100),
                      });
                    } else if (isCoinLane) {
                      formattedEffect = `${label}: +${formatRewardAmount(cumulative * 100)}%`;
                    } else {
                      formattedEffect = `${label}: -${formatRewardAmount(cumulative * 100)}%`;
                    }

                    const clampBadgeText = isClamped
                      ? isCoinLane
                        ? t('civ.details.effectCapClampedBadge', {
                            raw: `+${formatRewardAmount(effectSummary.coinBonusRaw * 100)}%`,
                            effective: `+${formatRewardAmount(effectSummary.coinBonus * 100)}%`,
                            cap: `+${formatRewardAmount(effectSummary.coinBonusCap * 100)}%`,
                          })
                        : laneDetail && laneDetail.combinedCap !== null
                        ? t('civ.details.effectCapClampedBadge', {
                            raw: `${formatRewardAmount(laneDetail.combinedRaw * 100)}%`,
                            effective: `${formatRewardAmount(laneDetail.effectiveRate * 100)}%`,
                            cap: `${formatRewardAmount(laneDetail.combinedCap * 100)}%`,
                          })
                        : null
                      : null;

                    return (
                      <div
                        key={eff.lane}
                        data-lane-primary={eff.isPrimary ? 'true' : 'false'}
                        className="space-y-0.5"
                      >
                        <div
                          className={`flex items-center justify-between gap-2 ${
                            isCoinLane
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : 'text-indigo-700 dark:text-indigo-400 font-medium'
                          }`}
                        >
                          <span>{formattedEffect}</span>
                          <span
                            className={`text-[9px] uppercase tracking-tight px-1 py-0.5 rounded shrink-0 ${
                              eff.isPrimary
                                ? 'bg-emerald-100/80 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 font-semibold'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-medium'
                            }`}
                          >
                            {eff.isPrimary
                              ? t('civ.details.primaryLaneTag')
                              : t('civ.details.secondaryLaneTag')}
                          </span>
                        </div>
                        {clampBadgeText && (
                          <div
                            data-testid="effect-clamp-warning"
                            data-lane={eff.lane}
                            className="inline-block px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/45 border border-amber-300 dark:border-amber-700 text-[10px] font-semibold text-amber-800 dark:text-amber-200 tabular-nums"
                          >
                            {clampBadgeText}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {def.functionalUnlocks &&
                    def.functionalUnlocks.length > 0 &&
                    def.functionalUnlocks
                      .filter((u) => building.level >= u.level)
                      .map((u) => (
                        <div
                          key={u.unlockId}
                          className="text-indigo-700 dark:text-indigo-400 text-[10px]"
                        >
                          {u.unlockId === ERA_PRODUCTIVITY_STAT_ID
                            ? t('civ.details.effectScribeHall')
                            : u.unlockId === IRON_MASTERY_STAT_ID
                            ? t('civ.details.effectChronicleArchive')
                            : u.unlockId === CLASSICAL_CONSISTENCY_STAT_ID
                            ? t('civ.details.effectAcademy')
                            : u.unlockId === MEDIEVAL_ROI_STAT_ID
                            ? t('civ.details.effectKeep')
                            : u.unlockId === STREAK_ANALYSIS_STAT_ID
                            ? t('civ.details.effectFocusSupport')
                            : t('civ.details.effectFocusSupport')}
                        </div>
                      ))}
                </div>
              ) : isCave ? (
                <p className="text-indigo-700 dark:text-indigo-400">
                  {t('civ.details.effectCaveSupport', { capacity: caveCapacity })}
                </p>
              ) : isLonghouse ? (
                <p className="text-indigo-700 dark:text-indigo-400">
                  {t('civ.details.effectLonghouse', { slots: longhouseSlots })}
                </p>
              ) : isIronHall ? (
                <p className="text-indigo-700 dark:text-indigo-400">
                  {t('civ.details.effectIronHall', { slots: ironHallSlots })}
                </p>
              ) : activeBonusPercent ? (
                <p className="text-emerald-700 dark:text-emerald-400">
                  {t('civ.details.effectCoinBonus', { percent: activeBonusPercent })}
                </p>
              ) : def?.category === 'FOCUS_SUPPORT' ? (
                <p className="text-indigo-700 dark:text-indigo-400">
                  {t('civ.details.effectFocusSupport')}
                </p>
              ) : (
                <p className="text-slate-500 dark:text-slate-400">
                  {t('civ.details.effectDecor')}
                </p>
              )}
            </div>
          )}

          {/* Unified Dwelling 7-Pool Switcher (Stone Lv.1-5 / Bronze Lv.6-10 / Iron Lv.11-15 / Classical Lv.16-22 / Medieval Lv.23-30 / Renaissance Lv.31-39 / Industrial Lv.40-50) */}
          {isUnifiedDwelling && !placeJob && (
            <div data-testid="dwelling-tier-tabs" className="space-y-1.5">
              <div className="grid grid-cols-7 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-x-auto">
                <button
                  type="button"
                  data-testid="dwelling-tier-tab-STONE"
                  onClick={() => setDwellingTab('STONE')}
                  className={`py-1 px-1 rounded-lg text-[10px] font-semibold truncate transition-colors cursor-pointer ${
                    dwellingTab === 'STONE'
                      ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {t('civ.details.dwellingTierTabStone', {
                    current: currentVillagerCount,
                    cap: caveCapacity,
                  })}
                </button>
                <button
                  type="button"
                  data-testid="dwelling-tier-tab-BRONZE"
                  onClick={() => setDwellingTab('BRONZE')}
                  className={`py-1 px-1 rounded-lg text-[10px] font-semibold truncate transition-colors cursor-pointer ${
                    dwellingTab === 'BRONZE'
                      ? 'bg-white dark:bg-slate-900 text-amber-800 dark:text-amber-300 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {t('civ.details.dwellingTierTabBronze', {
                    current: currentBronzeCount,
                    cap: longhouseSlots,
                  })}
                </button>
                <button
                  type="button"
                  data-testid="dwelling-tier-tab-IRON"
                  onClick={() => setDwellingTab('IRON')}
                  className={`py-1 px-1 rounded-lg text-[10px] font-semibold truncate transition-colors cursor-pointer ${
                    dwellingTab === 'IRON'
                      ? 'bg-white dark:bg-slate-900 text-cyan-700 dark:text-cyan-300 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {t('civ.details.dwellingTierTabIron', {
                    current: currentIronCount,
                    cap: ironHallSlots,
                  })}
                </button>
                <button
                  type="button"
                  data-testid="dwelling-tier-tab-CLASSICAL"
                  onClick={() => setDwellingTab('CLASSICAL')}
                  className={`py-1 px-1 rounded-lg text-[10px] font-semibold truncate transition-colors cursor-pointer ${
                    dwellingTab === 'CLASSICAL'
                      ? 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-300 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {t('civ.details.dwellingTierTabClassical', {
                    current: currentClassicalCount,
                    cap: classicalHallSlots,
                  })}
                </button>
                <button
                  type="button"
                  data-testid="dwelling-tier-tab-MEDIEVAL"
                  onClick={() => setDwellingTab('MEDIEVAL')}
                  className={`py-1 px-1 rounded-lg text-[10px] font-semibold truncate transition-colors cursor-pointer ${
                    dwellingTab === 'MEDIEVAL'
                      ? 'bg-white dark:bg-slate-900 text-indigo-800 dark:text-indigo-200 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {t('civ.details.dwellingTierTabMedieval', {
                    current: currentMedievalCount,
                    cap: medievalHallSlots,
                  })}
                </button>
                <button
                  type="button"
                  data-testid="dwelling-tier-tab-RENAISSANCE"
                  onClick={() => setDwellingTab('RENAISSANCE')}
                  className={`py-1 px-1 rounded-lg text-[10px] font-semibold truncate transition-colors cursor-pointer ${
                    dwellingTab === 'RENAISSANCE'
                      ? 'bg-white dark:bg-slate-900 text-amber-800 dark:text-amber-200 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {t('civ.details.dwellingTierTabRenaissance', {
                    current: currentRenaissanceCount,
                    cap: renaissanceHallSlots,
                  })}
                </button>
                <button
                  type="button"
                  data-testid="dwelling-tier-tab-INDUSTRIAL"
                  onClick={() => setDwellingTab('INDUSTRIAL')}
                  className={`py-1 px-1 rounded-lg text-[10px] font-semibold truncate transition-colors cursor-pointer ${
                    dwellingTab === 'INDUSTRIAL'
                      ? 'bg-white dark:bg-slate-900 text-[#7c2d12] dark:text-[#fed7aa] shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {t('civ.details.dwellingTierTabIndustrial', {
                    current: currentIndustrialCount,
                    cap: industrialHallSlots,
                  })}
                </button>
              </div>

              {dwellingTab === 'BRONZE' && building.level < 6 && (
                <div
                  data-testid="dwelling-bronze-need-level"
                  className="p-2.5 rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 text-[10px] text-amber-800 dark:text-amber-300"
                >
                  {t('civ.details.dwellingBronzeNeedLevel', { level: building.level })}
                </div>
              )}
              {dwellingTab === 'IRON' && building.level < 11 && (
                <div
                  data-testid="dwelling-iron-need-level"
                  className="p-2.5 rounded-xl border border-slate-300/90 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-800/40 text-[10px] text-slate-700 dark:text-slate-300"
                >
                  {t('civ.details.dwellingIronNeedLevel', { level: building.level })}
                </div>
              )}
              {dwellingTab === 'CLASSICAL' && building.level < 16 && (
                <div
                  data-testid="dwelling-classical-need-level"
                  className="p-2.5 rounded-xl border border-rose-200/90 dark:border-rose-800/60 bg-rose-50/50 dark:bg-rose-950/20 text-[10px] text-rose-800 dark:text-rose-300"
                >
                  {t('civ.details.dwellingClassicalNeedLevel', { level: building.level })}
                </div>
              )}
              {dwellingTab === 'MEDIEVAL' && building.level < 23 && (
                <div
                  data-testid="dwelling-medieval-need-level"
                  className="p-2.5 rounded-xl border border-indigo-200/90 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/20 text-[10px] text-indigo-800 dark:text-indigo-300"
                >
                  {t('civ.details.dwellingMedievalNeedLevel', { level: building.level })}
                </div>
              )}
              {dwellingTab === 'RENAISSANCE' && building.level < 31 && (
                <div
                  data-testid="dwelling-renaissance-need-level"
                  className="p-2.5 rounded-xl border border-amber-200/90 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 text-[10px] text-amber-800 dark:text-amber-300"
                >
                  {t('civ.details.dwellingRenaissanceNeedLevel', { level: building.level })}
                </div>
              )}
              {dwellingTab === 'INDUSTRIAL' && building.level < 40 && (
                <div
                  data-testid="dwelling-industrial-need-level"
                  className="p-2.5 rounded-xl border border-[#d69f92] dark:border-[#7c3b2e] bg-[#fdf2f0]/70 dark:bg-[#2e1410]/40 text-[10px] text-[#7c2d12] dark:text-[#fed7aa]"
                >
                  {t('civ.details.dwellingIndustrialNeedLevel', { level: building.level })}
                </div>
              )}
            </div>
          )}

          {showLowVillagerBanner && (
            <div
              role="status"
              data-testid="dwelling-low-villager-banner"
              className="p-2.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/90 dark:bg-amber-950/35 text-amber-950 dark:text-amber-100 space-y-1 text-[10px]"
            >
              <div className="font-semibold flex items-center gap-1.5 text-[11px]">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  {totalCrew === 0
                    ? t('civ.details.lowVillagerBannerZeroTitle')
                    : t('civ.details.lowVillagerBannerLowTitle')}
                </span>
              </div>
              <p className="leading-snug text-amber-900/90 dark:text-amber-200/90">
                {t('civ.details.lowVillagerBannerBody', {
                  era: getLocalizedEraName(locale, currentEra),
                })}
              </p>
            </div>
          )}

          {/* Village & Villager Recruitment (Stone Age Lv.1-5 / Legacy Cave) */}
          {showCaveSection && recruitEval && (
            <div
              data-testid="cave-village-section"
              className={`p-2.5 rounded-xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-2 ${
                showLowVillagerBanner && currentEra === 'STONE_AGE'
                  ? 'ring-2 ring-amber-400/80'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                  {t('civ.details.villageTitle')}
                </div>
                <span
                  data-testid="cave-capacity-counter"
                  className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 tabular-nums"
                >
                  {t('civ.details.villageCapacityCounter', {
                    current: currentVillagerCount,
                    capacity: recruitEval.capacity,
                  })}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {VILLAGER_ROLES.map((role) => {
                  const roleLabel = t(`civ.villager.role.${role}`);
                  const isSelected = selectedRole === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      data-testid={`recruit-role-${role}`}
                      aria-label={t('civ.details.selectRoleAria', { role: roleLabel })}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedRole(role)}
                      className={`p-1.5 rounded-lg border flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-100/90 dark:bg-indigo-900/50 border-indigo-500 text-indigo-900 dark:text-indigo-100 shadow-2xs'
                          : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-300'
                      }`}
                    >
                      <VillagerSprite
                        role={role}
                        animation="idle"
                        scale={2}
                        reducedMotion={true}
                      />
                      <span className="text-[10px] font-medium truncate max-w-full">
                        {roleLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div
                data-testid="selected-role-buff-preview"
                className="text-[10px] text-indigo-700 dark:text-indigo-300 bg-white/80 dark:bg-slate-900/50 border border-indigo-200/70 dark:border-indigo-800/50 rounded-lg px-2 py-1"
              >
                {selectedRole === 'elder'
                  ? t('civ.details.roleBuff.elder', {
                      rate: Math.round(VILLAGER_ELDER_UPGRADE_DISCOUNT_RATE * 100),
                      cap: Math.round(VILLAGER_ELDER_UPGRADE_DISCOUNT_CAP * 100),
                    })
                  : selectedRole === 'crafter'
                  ? t('civ.details.roleBuff.crafter', {
                      rate: Math.round(VILLAGER_CRAFTER_COIN_BONUS_RATE * 100),
                      cap: Math.round(VILLAGER_CRAFTER_COIN_BONUS_CAP * 100),
                    })
                  : t('civ.details.roleBuff.woodworker', {
                      rate: Math.round(VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_RATE * 100),
                      cap: Math.round(VILLAGER_WOODWORKER_EXPANSION_DISCOUNT_CAP * 100),
                    })}
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="min-w-0 text-[10px]">
                  {recruitEval.reason === 'CIV_VILLAGER_ERA_LOCKED' ? (
                    <span
                      data-testid="recruit-stone-era-locked-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.caveEraLockedHint', {
                        era: getLocalizedEraName(locale, currentEra),
                      })}
                    </span>
                  ) : recruitEval.reason === 'CIV_VILLAGER_CAPACITY_REACHED' ? (
                    <span
                      data-testid="recruit-capacity-full-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.recruitFullHint')}
                    </span>
                  ) : recruitEval.reason === 'CIV_VILLAGER_INSUFFICIENT_COINS' ? (
                    <span className="text-rose-600 dark:text-rose-400 font-medium tabular-nums">
                      {t('civ.details.recruitNeedCoins', {
                        cost: formatCoins(recruitEval.cost, locale),
                        shortfall: formatCoins(recruitEval.shortfallCoins ?? 0, locale),
                      })}
                    </span>
                  ) : (
                    <span className="text-slate-600 dark:text-slate-300 tabular-nums inline-flex items-center gap-1 flex-wrap">
                      {recruitEval.discountRate &&
                        recruitEval.discountRate > 0 &&
                        recruitEval.baseCost &&
                        recruitEval.baseCost > recruitEval.cost && (
                          <>
                            <span
                              data-testid="recruit-base-cost-strike"
                              className="line-through text-slate-400 dark:text-slate-500"
                            >
                              {formatCoins(recruitEval.baseCost, locale)}
                            </span>
                            <span
                              data-testid="recruit-discount-badge"
                              className="px-1 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-semibold"
                            >
                              {t('civ.details.recruitDiscountBadge', {
                                rate: formatRewardAmount(recruitEval.discountRate * 100),
                              })}
                            </span>
                          </>
                        )}
                      <span>
                        {t('civ.details.recruitCostLabel', {
                          cost: formatCoins(recruitEval.cost, locale),
                        })}
                      </span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  data-testid="recruit-villager-btn"
                  disabled={!canTriggerRecruit}
                  onClick={handleRecruitClick}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    canTriggerRecruit
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
                  }`}
                >
                  <span>
                    {isRecruitInFlight
                      ? t('civ.details.recruitingBtn')
                      : recruitEval.reason === 'CIV_VILLAGER_ERA_LOCKED'
                      ? t('civ.details.stoneEraLockedBtn')
                      : recruitEval.reason === 'CIV_VILLAGER_CAPACITY_REACHED'
                      ? t('civ.details.recruitFullBtn')
                      : t('civ.details.recruitBtn', {
                          cost: formatCoins(recruitEval.cost, locale),
                        })}
                  </span>
                </button>
              </div>

              {recruitSuccessRole && (
                <div
                  data-testid="recruit-villager-success"
                  className={`flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 ${
                    reducedMotion ? '' : 'animate-pulse'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {t('civ.details.recruitSuccess', {
                      role: t(`civ.villager.role.${recruitSuccessRole}`),
                    })}
                  </span>
                </div>
              )}

              {recruitError && (
                <div
                  role="alert"
                  data-testid="recruit-villager-error"
                  className="flex items-start gap-1.5 text-[10px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg px-2 py-1"
                >
                  <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                  <span>
                    {localizeErrorMessage(
                      locale,
                      recruitError.message,
                      recruitError.code,
                      recruitError.params
                    )}
                  </span>
                </div>
              )}

              <div
                data-testid="villager-buff-summary"
                className="p-2 rounded-lg bg-white/90 dark:bg-slate-900/60 border border-indigo-200/70 dark:border-indigo-800/50 space-y-1 text-[10px] tabular-nums"
              >
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  {t('civ.details.buffSummaryTitle')}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffCrafterRow', {
                      count: buffSummary.counts.crafter,
                      bonus: formatRewardAmount(buffSummary.crafterCoinBonus * 100),
                    })}
                  </span>
                  {buffSummary.crafterAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffWoodworkerRow', {
                      count: buffSummary.counts.woodworker,
                      discount: formatRewardAmount(buffSummary.expansionDiscountRate * 100),
                    })}
                  </span>
                  {buffSummary.expansionAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffElderRow', {
                      count: buffSummary.counts.elder,
                      discount: formatRewardAmount(buffSummary.upgradeDiscountRate * 100),
                    })}
                  </span>
                  {buffSummary.upgradeAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div
                  className={
                    buffSummary.hasCompleteTribe
                      ? 'font-semibold text-emerald-700 dark:text-emerald-300 pt-0.5'
                      : 'text-slate-500 dark:text-slate-400 pt-0.5'
                  }
                >
                  {buffSummary.hasCompleteTribe
                    ? t('civ.details.buffTribeActive', {
                        bonus: formatRewardAmount(VILLAGER_COMPLETE_TRIBE_COIN_BONUS * 100),
                      })
                    : t('civ.details.buffTribeInactive', {
                        bonus: formatRewardAmount(VILLAGER_COMPLETE_TRIBE_COIN_BONUS * 100),
                      })}
                </div>
                {(currentEra === 'BRONZE_AGE' ||
                  currentEra === 'IRON_AGE' ||
                  currentEra === 'CLASSICAL' ||
                  currentEra === 'MEDIEVAL' ||
                  currentEra === 'RENAISSANCE' ||
                  currentEra === 'INDUSTRIAL' ||
                  currentBronzeCount > 0) && (
                  <div className="pt-1 mt-1 border-t border-indigo-100 dark:border-indigo-900/50 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffMerchantRow', {
                          count: buffSummary.bronzeCounts.merchant,
                          bonus: formatRewardAmount(buffSummary.merchantCoinBonus * 100),
                        })}
                      </span>
                      {buffSummary.merchantAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffSmithRow', {
                          count: buffSummary.bronzeCounts.smith,
                          discount: formatRewardAmount(buffSummary.placeDiscountRate * 100),
                        })}
                      </span>
                      {buffSummary.placeAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffMasonRow', {
                          count: buffSummary.bronzeCounts.mason,
                          discount: formatRewardAmount(buffSummary.constructionTimeDiscountRate * 100),
                        })}
                      </span>
                      {buffSummary.constructionTimeAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div
                      className={
                        buffSummary.hasBronzeGuild
                          ? 'font-semibold text-emerald-700 dark:text-emerald-300 pt-0.5'
                          : 'text-slate-500 dark:text-slate-400 pt-0.5'
                      }
                    >
                      {buffSummary.hasBronzeGuild
                        ? t('civ.details.buffBronzeGuildActive', {
                            bonus: formatRewardAmount(BRONZE_VILLAGER_GUILD_COIN_BONUS * 100),
                          })
                        : t('civ.details.buffBronzeGuildInactive', {
                            bonus: formatRewardAmount(BRONZE_VILLAGER_GUILD_COIN_BONUS * 100),
                          })}
                    </div>
                  </div>
                )}
                {(currentEra === 'IRON_AGE' ||
                  currentEra === 'CLASSICAL' ||
                  currentEra === 'MEDIEVAL' ||
                  currentEra === 'RENAISSANCE' ||
                  currentEra === 'INDUSTRIAL' ||
                  currentIronCount > 0) && (
                  <div className="pt-1 mt-1 border-t border-indigo-100 dark:border-indigo-900/50 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffBrokerRow', {
                          count: buffSummary.ironCounts.broker,
                          bonus: formatRewardAmount(buffSummary.brokerCoinBonus * 100),
                        })}
                      </span>
                      {buffSummary.brokerAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffMetallurgistRow', {
                          count: buffSummary.ironCounts.metallurgist,
                          discount: formatRewardAmount(buffSummary.recruitDiscountRate * 100),
                        })}
                      </span>
                      {buffSummary.recruitAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffArchitectRow', {
                          count: buffSummary.ironCounts.architect,
                          discount: formatRewardAmount(buffSummary.expandTimeDiscountRate * 100),
                        })}
                      </span>
                      {buffSummary.expandTimeAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div
                      className={
                        buffSummary.hasIronGuild
                          ? 'font-semibold text-emerald-700 dark:text-emerald-300 pt-0.5'
                          : 'text-slate-500 dark:text-slate-400 pt-0.5'
                      }
                    >
                      {buffSummary.hasIronGuild
                        ? t('civ.details.buffIronGuildActive', {
                            bonus: formatRewardAmount(IRON_VILLAGER_GUILD_COIN_BONUS * 100),
                          })
                        : t('civ.details.buffIronGuildInactive', {
                            bonus: formatRewardAmount(IRON_VILLAGER_GUILD_COIN_BONUS * 100),
                          })}
                    </div>
                  </div>
                )}
                {(currentEra === 'CLASSICAL' ||
                  currentEra === 'MEDIEVAL' ||
                  currentEra === 'RENAISSANCE' ||
                  currentEra === 'INDUSTRIAL' ||
                  currentClassicalCount > 0) && (
                  <div className="pt-1 mt-1 border-t border-indigo-100 dark:border-indigo-900/50 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffPhilosopherRow', {
                          count: classicalBuffSummary.classicalCounts.philosopher,
                          bonus: formatRewardAmount(classicalBuffSummary.philosopherCoinBonus * 100),
                        })}
                      </span>
                      {classicalBuffSummary.philosopherAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffOratorRow', {
                          count: classicalBuffSummary.classicalCounts.orator,
                          discount: formatRewardAmount(
                            classicalBuffSummary.oratorUpgradeDiscountRate * 100
                          ),
                        })}
                      </span>
                      {classicalBuffSummary.oratorAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffLegionEngineerRow', {
                          count: classicalBuffSummary.classicalCounts.legion_engineer,
                          discount: formatRewardAmount(
                            classicalBuffSummary.legionAllJobTimeDiscountRate * 100
                          ),
                        })}
                      </span>
                      {classicalBuffSummary.legionAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div
                      className={
                        classicalBuffSummary.hasClassicalGuild
                          ? 'font-semibold text-emerald-700 dark:text-emerald-300 pt-0.5'
                          : 'text-slate-500 dark:text-slate-400 pt-0.5'
                      }
                    >
                      {classicalBuffSummary.hasClassicalGuild
                        ? t('civ.details.buffClassicalGuildActive', {
                            bonus: formatRewardAmount(CLASSICAL_VILLAGER_GUILD_COIN_BONUS * 100),
                          })
                        : t('civ.details.buffClassicalGuildInactive', {
                            bonus: formatRewardAmount(CLASSICAL_VILLAGER_GUILD_COIN_BONUS * 100),
                          })}
                    </div>
                  </div>
                )}
                {(currentEra === 'MEDIEVAL' ||
                  currentEra === 'RENAISSANCE' ||
                  currentEra === 'INDUSTRIAL' ||
                  currentMedievalCount > 0) && (
                  <div className="pt-1 mt-1 border-t border-indigo-100 dark:border-indigo-900/50 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffKnightRow', {
                          count: medievalBuffSummary.medievalCounts.knight,
                          bonus: formatRewardAmount(medievalBuffSummary.knightCoinBonus * 100),
                        })}
                      </span>
                      {medievalBuffSummary.knightAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffScribeRow', {
                          count: medievalBuffSummary.medievalCounts.scribe,
                          discount: formatRewardAmount(
                            medievalBuffSummary.scribeBuildDiscountRate * 100
                          ),
                        })}
                      </span>
                      {medievalBuffSummary.scribeAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffMasterCarpenterRow', {
                          count: medievalBuffSummary.medievalCounts.master_carpenter,
                          discount: formatRewardAmount(
                            medievalBuffSummary.masterCarpenterUpgradeTimeDiscountRate * 100
                          ),
                        })}
                      </span>
                      {medievalBuffSummary.masterCarpenterAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div
                      className={
                        medievalBuffSummary.hasMedievalGuild
                          ? 'font-semibold text-emerald-700 dark:text-emerald-300 pt-0.5'
                          : 'text-slate-500 dark:text-slate-400 pt-0.5'
                      }
                    >
                      {medievalBuffSummary.hasMedievalGuild
                        ? t('civ.details.buffMedievalGuildActive', {
                            bonus: formatRewardAmount(MEDIEVAL_VILLAGER_GUILD_COIN_BONUS * 100),
                          })
                        : t('civ.details.buffMedievalGuildInactive', {
                            bonus: formatRewardAmount(MEDIEVAL_VILLAGER_GUILD_COIN_BONUS * 100),
                          })}
                    </div>
                  </div>
                )}
                {(currentEra === 'RENAISSANCE' ||
                  currentEra === 'INDUSTRIAL' ||
                  currentRenaissanceCount > 0) && (
                  <div className="pt-1 mt-1 border-t border-indigo-100 dark:border-indigo-900/50 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffBankerRow', {
                          count: renaissanceBuffSummary.renaissanceCounts.banker,
                          bonus: formatRewardAmount(renaissanceBuffSummary.bankerCoinBonus * 100),
                        })}
                      </span>
                      {renaissanceBuffSummary.bankerAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffHumanistRow', {
                          count: renaissanceBuffSummary.renaissanceCounts.humanist,
                          discount: formatRewardAmount(
                            renaissanceBuffSummary.humanistRecruitDiscountRate * 100
                          ),
                        })}
                      </span>
                      {renaissanceBuffSummary.humanistAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffInventorRow', {
                          count: renaissanceBuffSummary.renaissanceCounts.inventor,
                          discount: formatRewardAmount(
                            renaissanceBuffSummary.inventorAllJobTimeDiscountRate * 100
                          ),
                        })}
                      </span>
                      {renaissanceBuffSummary.inventorAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div
                      className={
                        renaissanceBuffSummary.hasRenaissanceGuild
                          ? 'font-semibold text-emerald-700 dark:text-emerald-300 pt-0.5'
                          : 'text-slate-500 dark:text-slate-400 pt-0.5'
                      }
                    >
                      {renaissanceBuffSummary.hasRenaissanceGuild
                        ? t('civ.details.buffRenaissanceGuildActive', {
                            bonus: formatRewardAmount(RENAISSANCE_VILLAGER_GUILD_COIN_BONUS * 100),
                          })
                        : t('civ.details.buffRenaissanceGuildInactive', {
                            bonus: formatRewardAmount(RENAISSANCE_VILLAGER_GUILD_COIN_BONUS * 100),
                          })}
                    </div>
                  </div>
                )}
                {(currentEra === 'INDUSTRIAL' || currentIndustrialCount > 0) && (
                  <div className="pt-1 mt-1 border-t border-indigo-100 dark:border-indigo-900/50 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffIndustrialistRow', {
                          count: industrialBuffSummary.industrialCounts.industrialist,
                          bonus: formatRewardAmount(industrialBuffSummary.industrialistCoinBonus * 100),
                        })}
                      </span>
                      {industrialBuffSummary.industrialistAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffForemanRow', {
                          count: industrialBuffSummary.industrialCounts.foreman,
                          discount: formatRewardAmount(
                            industrialBuffSummary.foremanRecruitDiscountRate * 100
                          ),
                        })}
                      </span>
                      {industrialBuffSummary.foremanAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                      <span>
                        {t('civ.details.buffEngineerRow', {
                          count: industrialBuffSummary.industrialCounts.engineer,
                          discount: formatRewardAmount(
                            industrialBuffSummary.engineerAllJobTimeDiscountRate * 100
                          ),
                        })}
                      </span>
                      {industrialBuffSummary.engineerAtCap && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                          {t('civ.details.buffCapBadge')}
                        </span>
                      )}
                    </div>
                    <div
                      className={
                        industrialBuffSummary.hasIndustrialGuild
                          ? 'font-semibold text-emerald-700 dark:text-emerald-300 pt-0.5'
                          : 'text-slate-500 dark:text-slate-400 pt-0.5'
                      }
                    >
                      {industrialBuffSummary.hasIndustrialGuild
                        ? t('civ.details.buffIndustrialGuildActive', {
                            bonus: formatRewardAmount(INDUSTRIAL_VILLAGER_GUILD_COIN_BONUS * 100),
                          })
                        : t('civ.details.buffIndustrialGuildInactive', {
                            bonus: formatRewardAmount(INDUSTRIAL_VILLAGER_GUILD_COIN_BONUS * 100),
                          })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Renaissance Specialists & Recruitment (Renaissance Lv.31-39) */}
          {showRenaissanceHallSection && renaissanceRecruitEval && (
            <div
              data-testid="renaissance-hall-village-section"
              className={`p-2.5 rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 space-y-2 ${
                showLowVillagerBanner && currentEra === 'RENAISSANCE'
                  ? 'ring-2 ring-amber-400/80'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                  {t('civ.details.renaissanceHallVillageTitle')}
                </div>
                <span
                  data-testid="renaissance-hall-capacity-counter"
                  className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums"
                >
                  {t('civ.details.renaissanceHallCapacityCounter', {
                    current: currentRenaissanceCount,
                    capacity: renaissanceRecruitEval.capacity,
                  })}
                </span>
              </div>
              {isUnifiedDwelling && currentEra === 'RENAISSANCE' && building.level < 31 && (
                <div
                  data-testid="recruit-base-slot-hint"
                  className="text-[10px] font-medium text-amber-800 dark:text-amber-300"
                >
                  {t('civ.details.recruitBaseSlotHint', { minLevel: 31 })}
                </div>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                {RENAISSANCE_VILLAGER_ROLES.map((role) => {
                  const roleLabel = t(`civ.villager.role.${role}`);
                  const roleCount = renaissanceBuffSummary.renaissanceCounts[role];
                  const isRoleFull = roleCount >= RENAISSANCE_VILLAGER_MAX_PER_ROLE;
                  const isSelected = selectedRenaissanceRole === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      data-testid={`recruit-role-${role}`}
                      aria-label={t('civ.details.selectRoleAria', { role: roleLabel })}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedRenaissanceRole(role)}
                      className={`p-1.5 rounded-lg border flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-amber-100/90 dark:bg-amber-900/50 border-amber-500 text-amber-950 dark:text-amber-100 shadow-2xs'
                          : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-300'
                      }`}
                    >
                      <VillagerSprite
                        role={role}
                        animation="idle"
                        scale={2}
                        reducedMotion={true}
                      />
                      <span className="text-[10px] font-medium truncate max-w-full">
                        {roleLabel}
                      </span>
                      <span
                        data-testid={`renaissance-role-count-${role}`}
                        className={`text-[9px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full ${
                          isRoleFull
                            ? 'bg-amber-200/80 dark:bg-amber-900/70 text-amber-900 dark:text-amber-200'
                            : 'bg-slate-100 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {t('civ.details.renaissanceRoleCount', {
                          count: roleCount,
                          cap: RENAISSANCE_VILLAGER_MAX_PER_ROLE,
                        })}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div
                data-testid="selected-renaissance-role-buff-preview"
                className="text-[10px] text-amber-800 dark:text-amber-300 bg-white/80 dark:bg-slate-900/50 border border-amber-200/70 dark:border-amber-800/50 rounded-lg px-2 py-1"
              >
                {selectedRenaissanceRole === 'banker'
                  ? t('civ.details.roleBuff.banker', {
                      rate: Math.round(RENAISSANCE_VILLAGER_BANKER_COIN_BONUS_RATE * 100),
                      cap: Math.round(RENAISSANCE_VILLAGER_BANKER_COIN_BONUS_CAP * 100),
                    })
                  : selectedRenaissanceRole === 'humanist'
                  ? t('civ.details.roleBuff.humanist', {
                      rate: Math.round(RENAISSANCE_VILLAGER_HUMANIST_RECRUIT_DISCOUNT_RATE * 100),
                      cap: Math.round(RENAISSANCE_VILLAGER_HUMANIST_RECRUIT_DISCOUNT_CAP * 100),
                    })
                  : t('civ.details.roleBuff.inventor', {
                      rate: Math.round(RENAISSANCE_VILLAGER_INVENTOR_TIME_DISCOUNT_RATE * 100),
                      cap: Math.round(RENAISSANCE_VILLAGER_INVENTOR_TIME_DISCOUNT_CAP * 100),
                    })}
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="min-w-0 text-[10px]">
                  {renaissanceRecruitEval.reason === 'CIV_VILLAGER_ERA_LOCKED' ? (
                    <span
                      data-testid="recruit-era-locked-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.renaissanceHallEraLockedHint')}
                    </span>
                  ) : renaissanceRecruitEval.reason === 'CIV_VILLAGER_CAPACITY_REACHED' ? (
                    <span
                      data-testid="recruit-capacity-full-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.renaissanceHallRecruitFullHint')}
                    </span>
                  ) : renaissanceRecruitEval.reason === 'CIV_VILLAGER_ROLE_CAP_REACHED' ? (
                    <span
                      data-testid="recruit-role-cap-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.renaissanceHallRoleCapHint', {
                        role: selectedRenaissanceRoleLabel,
                        count:
                          renaissanceRecruitEval.roleCount ?? RENAISSANCE_VILLAGER_MAX_PER_ROLE,
                        cap: RENAISSANCE_VILLAGER_MAX_PER_ROLE,
                      })}
                    </span>
                  ) : renaissanceRecruitEval.reason === 'CIV_VILLAGER_INSUFFICIENT_COINS' ? (
                    <span className="text-rose-600 dark:text-rose-400 font-medium tabular-nums">
                      {t('civ.details.recruitNeedCoins', {
                        cost: formatCoins(renaissanceRecruitEval.cost, locale),
                        shortfall: formatCoins(renaissanceRecruitEval.shortfallCoins ?? 0, locale),
                      })}
                    </span>
                  ) : (
                    <span className="text-slate-600 dark:text-slate-300 tabular-nums inline-flex items-center gap-1 flex-wrap">
                      {renaissanceRecruitEval.discountRate &&
                        renaissanceRecruitEval.discountRate > 0 &&
                        renaissanceRecruitEval.baseCost &&
                        renaissanceRecruitEval.baseCost > renaissanceRecruitEval.cost && (
                          <>
                            <span
                              data-testid="recruit-base-cost-strike"
                              className="line-through text-slate-400 dark:text-slate-500"
                            >
                              {formatCoins(renaissanceRecruitEval.baseCost, locale)}
                            </span>
                            <span
                              data-testid="recruit-discount-badge"
                              className="px-1 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-semibold"
                            >
                              {t('civ.details.recruitDiscountBadge', {
                                rate: formatRewardAmount(renaissanceRecruitEval.discountRate * 100),
                              })}
                            </span>
                          </>
                        )}
                      <span>
                        {t('civ.details.renaissanceHallRecruitCostLabel', {
                          cost: formatCoins(renaissanceRecruitEval.cost, locale),
                        })}
                      </span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  data-testid="recruit-villager-btn"
                  disabled={!canTriggerRecruit}
                  onClick={handleRecruitClick}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    canTriggerRecruit
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
                  }`}
                >
                  <span>
                    {isRecruitInFlight
                      ? t('civ.details.recruitingBtn')
                      : renaissanceRecruitEval.reason === 'CIV_VILLAGER_ERA_LOCKED'
                      ? t('civ.details.renaissanceEraLockedBtn')
                      : renaissanceRecruitEval.reason === 'CIV_VILLAGER_CAPACITY_REACHED'
                      ? t('civ.details.recruitFullBtn')
                      : renaissanceRecruitEval.reason === 'CIV_VILLAGER_ROLE_CAP_REACHED'
                      ? t('civ.details.renaissanceRoleFullBtn')
                      : t('civ.details.recruitBtn', {
                          cost: formatCoins(renaissanceRecruitEval.cost, locale),
                        })}
                  </span>
                </button>
              </div>

              {recruitSuccessRole && (
                <div
                  data-testid="recruit-villager-success"
                  className={`flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 ${
                    reducedMotion ? '' : 'animate-pulse'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {t('civ.details.recruitSuccess', {
                      role: t(`civ.villager.role.${recruitSuccessRole}`),
                    })}
                  </span>
                </div>
              )}

              {recruitError && (
                <div
                  role="alert"
                  data-testid="recruit-villager-error"
                  className="flex items-start gap-1.5 text-[10px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg px-2 py-1"
                >
                  <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                  <span>
                    {localizeErrorMessage(
                      locale,
                      recruitError.message,
                      recruitError.code,
                      recruitError.params
                    )}
                  </span>
                </div>
              )}

              <div
                data-testid="renaissance-hall-buff-summary"
                className="p-2 rounded-lg bg-white/90 dark:bg-slate-900/60 border border-amber-200/70 dark:border-amber-800/50 space-y-1 text-[10px] tabular-nums"
              >
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  {t('civ.details.buffSummaryTitle')}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffBankerRow', {
                      count: renaissanceBuffSummary.renaissanceCounts.banker,
                      bonus: formatRewardAmount(renaissanceBuffSummary.bankerCoinBonus * 100),
                    })}
                  </span>
                  {renaissanceBuffSummary.bankerAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffHumanistRow', {
                      count: renaissanceBuffSummary.renaissanceCounts.humanist,
                      discount: formatRewardAmount(
                        renaissanceBuffSummary.humanistRecruitDiscountRate * 100
                      ),
                    })}
                  </span>
                  {renaissanceBuffSummary.humanistAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffInventorRow', {
                      count: renaissanceBuffSummary.renaissanceCounts.inventor,
                      discount: formatRewardAmount(
                        renaissanceBuffSummary.inventorAllJobTimeDiscountRate * 100
                      ),
                    })}
                  </span>
                  {renaissanceBuffSummary.inventorAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div
                  className={
                    renaissanceBuffSummary.hasRenaissanceGuild
                      ? 'font-semibold text-emerald-700 dark:text-emerald-300 pt-0.5'
                      : 'text-slate-500 dark:text-slate-400 pt-0.5'
                  }
                >
                  {renaissanceBuffSummary.hasRenaissanceGuild
                    ? t('civ.details.buffRenaissanceGuildActive', {
                        bonus: formatRewardAmount(RENAISSANCE_VILLAGER_GUILD_COIN_BONUS * 100),
                      })
                    : t('civ.details.buffRenaissanceGuildInactive', {
                        bonus: formatRewardAmount(RENAISSANCE_VILLAGER_GUILD_COIN_BONUS * 100),
                      })}
                </div>
              </div>
            </div>
          )}

          {/* Industrial Specialists & Recruitment (Industrial Lv.40-50) */}
          {showIndustrialHallSection && industrialRecruitEval && (
            <div
              data-testid="industrial-hall-village-section"
              className={`p-2.5 rounded-xl border border-[#d69f92] dark:border-[#7c3b2e] bg-[#fdf2f0]/60 dark:bg-[#2e1410]/40 space-y-2 ${
                showLowVillagerBanner && currentEra === 'INDUSTRIAL'
                  ? 'ring-2 ring-amber-400/80'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                  {t('civ.details.industrialHallVillageTitle')}
                </div>
                <span
                  data-testid="industrial-hall-capacity-counter"
                  className="text-[11px] font-semibold text-[#7c2d12] dark:text-[#fed7aa] tabular-nums"
                >
                  {t('civ.details.industrialHallCapacityCounter', {
                    current: currentIndustrialCount,
                    capacity: industrialRecruitEval.capacity,
                  })}
                </span>
              </div>
              {isUnifiedDwelling && currentEra === 'INDUSTRIAL' && building.level < 40 && (
                <div
                  data-testid="recruit-base-slot-hint"
                  className="text-[10px] font-medium text-[#7c2d12] dark:text-[#fed7aa]"
                >
                  {t('civ.details.recruitBaseSlotHint', { minLevel: 40 })}
                </div>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                {INDUSTRIAL_VILLAGER_ROLES.map((role) => {
                  const roleLabel = t(`civ.villager.role.${role}`);
                  const roleCount = industrialBuffSummary.industrialCounts[role];
                  const isRoleFull = roleCount >= INDUSTRIAL_VILLAGER_MAX_PER_ROLE;
                  const isSelected = selectedIndustrialRole === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      data-testid={`recruit-role-${role}`}
                      aria-label={t('civ.details.selectRoleAria', { role: roleLabel })}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedIndustrialRole(role)}
                      className={`p-1.5 rounded-lg border flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#fae4df] dark:bg-[#4a1f18] border-[#9a4a3a] text-[#7c2d12] dark:text-[#fed7aa] shadow-2xs'
                          : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#d69f92]'
                      }`}
                    >
                      <VillagerSprite
                        role={role}
                        animation="idle"
                        scale={2}
                        reducedMotion={true}
                      />
                      <span className="text-[10px] font-medium truncate max-w-full">
                        {roleLabel}
                      </span>
                      <span
                        data-testid={`industrial-role-count-${role}`}
                        className={`text-[9px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full ${
                          isRoleFull
                            ? 'bg-amber-200/80 dark:bg-amber-900/70 text-amber-900 dark:text-amber-200'
                            : 'bg-slate-100 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {t('civ.details.industrialRoleCount', {
                          count: roleCount,
                          cap: INDUSTRIAL_VILLAGER_MAX_PER_ROLE,
                        })}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div
                data-testid="selected-industrial-role-buff-preview"
                className="text-[10px] text-[#7c2d12] dark:text-[#fed7aa] bg-white/80 dark:bg-slate-900/50 border border-[#e2b4a8] dark:border-[#6e3428] rounded-lg px-2 py-1"
              >
                {selectedIndustrialRole === 'industrialist'
                  ? t('civ.details.roleBuff.industrialist', {
                      rate: Math.round(INDUSTRIAL_VILLAGER_INDUSTRIALIST_COIN_BONUS_RATE * 100),
                      cap: Math.round(INDUSTRIAL_VILLAGER_INDUSTRIALIST_COIN_BONUS_CAP * 100),
                    })
                  : selectedIndustrialRole === 'foreman'
                  ? t('civ.details.roleBuff.foreman', {
                      rate: Math.round(INDUSTRIAL_VILLAGER_FOREMAN_RECRUIT_DISCOUNT_RATE * 100),
                      cap: Math.round(INDUSTRIAL_VILLAGER_FOREMAN_RECRUIT_DISCOUNT_CAP * 100),
                    })
                  : t('civ.details.roleBuff.engineer', {
                      rate: Math.round(INDUSTRIAL_VILLAGER_ENGINEER_TIME_DISCOUNT_RATE * 100),
                      cap: Math.round(INDUSTRIAL_VILLAGER_ENGINEER_TIME_DISCOUNT_CAP * 100),
                    })}
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="min-w-0 text-[10px]">
                  {industrialRecruitEval.reason === 'CIV_VILLAGER_ERA_LOCKED' ? (
                    <span
                      data-testid="recruit-era-locked-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.industrialHallEraLockedHint')}
                    </span>
                  ) : industrialRecruitEval.reason === 'CIV_VILLAGER_CAPACITY_REACHED' ? (
                    <span
                      data-testid="recruit-capacity-full-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.industrialHallRecruitFullHint')}
                    </span>
                  ) : industrialRecruitEval.reason === 'CIV_VILLAGER_ROLE_CAP_REACHED' ? (
                    <span
                      data-testid="recruit-role-cap-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.industrialHallRoleCapHint', {
                        role: selectedIndustrialRoleLabel,
                        count:
                          industrialRecruitEval.roleCount ?? INDUSTRIAL_VILLAGER_MAX_PER_ROLE,
                        cap: INDUSTRIAL_VILLAGER_MAX_PER_ROLE,
                      })}
                    </span>
                  ) : industrialRecruitEval.reason === 'CIV_VILLAGER_INSUFFICIENT_COINS' ? (
                    <span className="text-rose-600 dark:text-rose-400 font-medium tabular-nums">
                      {t('civ.details.recruitNeedCoins', {
                        cost: formatCoins(industrialRecruitEval.cost, locale),
                        shortfall: formatCoins(industrialRecruitEval.shortfallCoins ?? 0, locale),
                      })}
                    </span>
                  ) : (
                    <span className="text-slate-600 dark:text-slate-300 tabular-nums inline-flex items-center gap-1 flex-wrap">
                      {industrialRecruitEval.discountRate &&
                        industrialRecruitEval.discountRate > 0 &&
                        industrialRecruitEval.baseCost &&
                        industrialRecruitEval.baseCost > industrialRecruitEval.cost && (
                          <>
                            <span
                              data-testid="recruit-base-cost-strike"
                              className="line-through text-slate-400 dark:text-slate-500"
                            >
                              {formatCoins(industrialRecruitEval.baseCost, locale)}
                            </span>
                            <span
                              data-testid="recruit-discount-badge"
                              className="px-1 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-semibold"
                            >
                              {t('civ.details.recruitDiscountBadge', {
                                rate: formatRewardAmount(industrialRecruitEval.discountRate * 100),
                              })}
                            </span>
                          </>
                        )}
                      <span>
                        {t('civ.details.industrialHallRecruitCostLabel', {
                          cost: formatCoins(industrialRecruitEval.cost, locale),
                        })}
                      </span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  data-testid="recruit-villager-btn"
                  disabled={!canTriggerRecruit}
                  onClick={handleRecruitClick}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    canTriggerRecruit
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
                  }`}
                >
                  <span>
                    {isRecruitInFlight
                      ? t('civ.details.recruitingBtn')
                      : industrialRecruitEval.reason === 'CIV_VILLAGER_ERA_LOCKED'
                      ? t('civ.details.industrialEraLockedBtn')
                      : industrialRecruitEval.reason === 'CIV_VILLAGER_CAPACITY_REACHED'
                      ? t('civ.details.recruitFullBtn')
                      : industrialRecruitEval.reason === 'CIV_VILLAGER_ROLE_CAP_REACHED'
                      ? t('civ.details.industrialRoleFullBtn')
                      : t('civ.details.recruitBtn', {
                          cost: formatCoins(industrialRecruitEval.cost, locale),
                        })}
                  </span>
                </button>
              </div>

              {recruitSuccessRole && (
                <div
                  data-testid="recruit-villager-success"
                  className={`flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 ${
                    reducedMotion ? '' : 'animate-pulse'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {t('civ.details.recruitSuccess', {
                      role: t(`civ.villager.role.${recruitSuccessRole}`),
                    })}
                  </span>
                </div>
              )}

              {recruitError && (
                <div
                  role="alert"
                  data-testid="recruit-villager-error"
                  className="flex items-start gap-1.5 text-[10px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg px-2 py-1"
                >
                  <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                  <span>
                    {localizeErrorMessage(
                      locale,
                      recruitError.message,
                      recruitError.code,
                      recruitError.params
                    )}
                  </span>
                </div>
              )}

              <div
                data-testid="industrial-hall-buff-summary"
                className="p-2 rounded-lg bg-white/90 dark:bg-slate-900/60 border border-[#e2b4a8] dark:border-[#6e3428] space-y-1 text-[10px] tabular-nums"
              >
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  {t('civ.details.buffSummaryTitle')}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffIndustrialistRow', {
                      count: industrialBuffSummary.industrialCounts.industrialist,
                      bonus: formatRewardAmount(industrialBuffSummary.industrialistCoinBonus * 100),
                    })}
                  </span>
                  {industrialBuffSummary.industrialistAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffForemanRow', {
                      count: industrialBuffSummary.industrialCounts.foreman,
                      discount: formatRewardAmount(
                        industrialBuffSummary.foremanRecruitDiscountRate * 100
                      ),
                    })}
                  </span>
                  {industrialBuffSummary.foremanAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffEngineerRow', {
                      count: industrialBuffSummary.industrialCounts.engineer,
                      discount: formatRewardAmount(
                        industrialBuffSummary.engineerAllJobTimeDiscountRate * 100
                      ),
                    })}
                  </span>
                  {industrialBuffSummary.engineerAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div
                  className={
                    industrialBuffSummary.hasIndustrialGuild
                      ? 'font-semibold text-emerald-700 dark:text-emerald-300 pt-0.5'
                      : 'text-slate-500 dark:text-slate-400 pt-0.5'
                  }
                >
                  {industrialBuffSummary.hasIndustrialGuild
                    ? t('civ.details.buffIndustrialGuildActive', {
                        bonus: formatRewardAmount(INDUSTRIAL_VILLAGER_GUILD_COIN_BONUS * 100),
                      })
                    : t('civ.details.buffIndustrialGuildInactive', {
                        bonus: formatRewardAmount(INDUSTRIAL_VILLAGER_GUILD_COIN_BONUS * 100),
                      })}
                </div>
              </div>
            </div>
          )}

          {/* Medieval Specialists & Recruitment (Medieval Lv.23-30) */}
          {showMedievalHallSection && medievalRecruitEval && (
            <div
              data-testid="medieval-hall-village-section"
              className={`p-2.5 rounded-xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-2 ${
                showLowVillagerBanner && currentEra === 'MEDIEVAL'
                  ? 'ring-2 ring-amber-400/80'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                  {t('civ.details.medievalHallVillageTitle')}
                </div>
                <span
                  data-testid="medieval-hall-capacity-counter"
                  className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 tabular-nums"
                >
                  {t('civ.details.medievalHallCapacityCounter', {
                    current: currentMedievalCount,
                    capacity: medievalRecruitEval.capacity,
                  })}
                </span>
              </div>
              {isUnifiedDwelling && currentEra === 'MEDIEVAL' && building.level < 23 && (
                <div
                  data-testid="recruit-base-slot-hint"
                  className="text-[10px] font-medium text-indigo-700 dark:text-indigo-300"
                >
                  {t('civ.details.recruitBaseSlotHint', { minLevel: 23 })}
                </div>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                {MEDIEVAL_VILLAGER_ROLES.map((role) => {
                  const roleLabel = t(`civ.villager.role.${role}`);
                  const roleCount = medievalBuffSummary.medievalCounts[role];
                  const isRoleFull = roleCount >= MEDIEVAL_VILLAGER_MAX_PER_ROLE;
                  const isSelected = selectedMedievalRole === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      data-testid={`recruit-role-${role}`}
                      aria-label={t('civ.details.selectRoleAria', { role: roleLabel })}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedMedievalRole(role)}
                      className={`p-1.5 rounded-lg border flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-100/90 dark:bg-indigo-900/50 border-indigo-500 text-indigo-950 dark:text-indigo-100 shadow-2xs'
                          : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-300'
                      }`}
                    >
                      <VillagerSprite
                        role={role}
                        animation="idle"
                        scale={2}
                        reducedMotion={true}
                      />
                      <span className="text-[10px] font-medium truncate max-w-full">
                        {roleLabel}
                      </span>
                      <span
                        data-testid={`medieval-role-count-${role}`}
                        className={`text-[9px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full ${
                          isRoleFull
                            ? 'bg-indigo-200/80 dark:bg-indigo-900/70 text-indigo-900 dark:text-indigo-200'
                            : 'bg-slate-100 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {t('civ.details.medievalRoleCount', {
                          count: roleCount,
                          cap: MEDIEVAL_VILLAGER_MAX_PER_ROLE,
                        })}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div
                data-testid="selected-medieval-role-buff-preview"
                className="text-[10px] text-indigo-800 dark:text-indigo-300 bg-white/80 dark:bg-slate-900/50 border border-indigo-200/70 dark:border-indigo-800/50 rounded-lg px-2 py-1"
              >
                {selectedMedievalRole === 'knight'
                  ? t('civ.details.roleBuff.knight', {
                      rate: Math.round(MEDIEVAL_VILLAGER_KNIGHT_COIN_BONUS_RATE * 100),
                      cap: Math.round(MEDIEVAL_VILLAGER_KNIGHT_COIN_BONUS_CAP * 100),
                    })
                  : selectedMedievalRole === 'scribe'
                  ? t('civ.details.roleBuff.scribe', {
                      rate: Math.round(MEDIEVAL_VILLAGER_SCRIBE_BUILD_DISCOUNT_RATE * 100),
                      cap: Math.round(MEDIEVAL_VILLAGER_SCRIBE_BUILD_DISCOUNT_CAP * 100),
                    })
                  : t('civ.details.roleBuff.master_carpenter', {
                      rate: Math.round(
                        MEDIEVAL_VILLAGER_MASTER_CARPENTER_UPGRADE_TIME_DISCOUNT_RATE * 100
                      ),
                      cap: Math.round(
                        MEDIEVAL_VILLAGER_MASTER_CARPENTER_UPGRADE_TIME_DISCOUNT_CAP * 100
                      ),
                    })}
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="min-w-0 text-[10px]">
                  {medievalRecruitEval.reason === 'CIV_VILLAGER_ERA_LOCKED' ? (
                    <span
                      data-testid="recruit-era-locked-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.medievalHallEraLockedHint')}
                    </span>
                  ) : medievalRecruitEval.reason === 'CIV_VILLAGER_CAPACITY_REACHED' ? (
                    <span
                      data-testid="recruit-capacity-full-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.medievalHallRecruitFullHint')}
                    </span>
                  ) : medievalRecruitEval.reason === 'CIV_VILLAGER_ROLE_CAP_REACHED' ? (
                    <span
                      data-testid="recruit-role-cap-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.medievalHallRoleCapHint', {
                        role: selectedMedievalRoleLabel,
                        count:
                          medievalRecruitEval.roleCount ?? MEDIEVAL_VILLAGER_MAX_PER_ROLE,
                        cap: MEDIEVAL_VILLAGER_MAX_PER_ROLE,
                      })}
                    </span>
                  ) : medievalRecruitEval.reason === 'CIV_VILLAGER_INSUFFICIENT_COINS' ? (
                    <span className="text-rose-600 dark:text-rose-400 font-medium tabular-nums">
                      {t('civ.details.recruitNeedCoins', {
                        cost: formatCoins(medievalRecruitEval.cost, locale),
                        shortfall: formatCoins(medievalRecruitEval.shortfallCoins ?? 0, locale),
                      })}
                    </span>
                  ) : (
                    <span className="text-slate-600 dark:text-slate-300 tabular-nums inline-flex items-center gap-1 flex-wrap">
                      {medievalRecruitEval.discountRate &&
                        medievalRecruitEval.discountRate > 0 &&
                        medievalRecruitEval.baseCost &&
                        medievalRecruitEval.baseCost > medievalRecruitEval.cost && (
                          <>
                            <span
                              data-testid="recruit-base-cost-strike"
                              className="line-through text-slate-400 dark:text-slate-500"
                            >
                              {formatCoins(medievalRecruitEval.baseCost, locale)}
                            </span>
                            <span
                              data-testid="recruit-discount-badge"
                              className="px-1 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-semibold"
                            >
                              {t('civ.details.recruitDiscountBadge', {
                                rate: formatRewardAmount(medievalRecruitEval.discountRate * 100),
                              })}
                            </span>
                          </>
                        )}
                      <span>
                        {t('civ.details.medievalHallRecruitCostLabel', {
                          cost: formatCoins(medievalRecruitEval.cost, locale),
                        })}
                      </span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  data-testid="recruit-villager-btn"
                  disabled={!canTriggerRecruit}
                  onClick={handleRecruitClick}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    canTriggerRecruit
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
                  }`}
                >
                  <span>
                    {isRecruitInFlight
                      ? t('civ.details.recruitingBtn')
                      : medievalRecruitEval.reason === 'CIV_VILLAGER_ERA_LOCKED'
                      ? t('civ.details.medievalEraLockedBtn')
                      : medievalRecruitEval.reason === 'CIV_VILLAGER_CAPACITY_REACHED'
                      ? t('civ.details.recruitFullBtn')
                      : medievalRecruitEval.reason === 'CIV_VILLAGER_ROLE_CAP_REACHED'
                      ? t('civ.details.medievalRoleFullBtn')
                      : t('civ.details.recruitBtn', {
                          cost: formatCoins(medievalRecruitEval.cost, locale),
                        })}
                  </span>
                </button>
              </div>

              {recruitSuccessRole && (
                <div
                  data-testid="recruit-villager-success"
                  className={`flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 ${
                    reducedMotion ? '' : 'animate-pulse'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {t('civ.details.recruitSuccess', {
                      role: t(`civ.villager.role.${recruitSuccessRole}`),
                    })}
                  </span>
                </div>
              )}

              {recruitError && (
                <div
                  role="alert"
                  data-testid="recruit-villager-error"
                  className="flex items-start gap-1.5 text-[10px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg px-2 py-1"
                >
                  <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                  <span>
                    {localizeErrorMessage(
                      locale,
                      recruitError.message,
                      recruitError.code,
                      recruitError.params
                    )}
                  </span>
                </div>
              )}

              <div
                data-testid="medieval-hall-buff-summary"
                className="p-2 rounded-lg bg-white/90 dark:bg-slate-900/60 border border-indigo-200/70 dark:border-indigo-800/50 space-y-1 text-[10px] tabular-nums"
              >
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  {t('civ.details.buffSummaryTitle')}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffKnightRow', {
                      count: medievalBuffSummary.medievalCounts.knight,
                      bonus: formatRewardAmount(medievalBuffSummary.knightCoinBonus * 100),
                    })}
                  </span>
                  {medievalBuffSummary.knightAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffScribeRow', {
                      count: medievalBuffSummary.medievalCounts.scribe,
                      discount: formatRewardAmount(
                        medievalBuffSummary.scribeBuildDiscountRate * 100
                      ),
                    })}
                  </span>
                  {medievalBuffSummary.scribeAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffMasterCarpenterRow', {
                      count: medievalBuffSummary.medievalCounts.master_carpenter,
                      discount: formatRewardAmount(
                        medievalBuffSummary.masterCarpenterUpgradeTimeDiscountRate * 100
                      ),
                    })}
                  </span>
                  {medievalBuffSummary.masterCarpenterAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div
                  className={
                    medievalBuffSummary.hasMedievalGuild
                      ? 'font-semibold text-emerald-700 dark:text-emerald-300 pt-0.5'
                      : 'text-slate-500 dark:text-slate-400 pt-0.5'
                  }
                >
                  {medievalBuffSummary.hasMedievalGuild
                    ? t('civ.details.buffMedievalGuildActive', {
                        bonus: formatRewardAmount(MEDIEVAL_VILLAGER_GUILD_COIN_BONUS * 100),
                      })
                    : t('civ.details.buffMedievalGuildInactive', {
                        bonus: formatRewardAmount(MEDIEVAL_VILLAGER_GUILD_COIN_BONUS * 100),
                      })}
                </div>
              </div>
            </div>
          )}

          {/* Classical Specialists & Recruitment (Classical Lv.16-22) */}
          {showClassicalHallSection && classicalRecruitEval && (
            <div
              data-testid="classical-hall-village-section"
              className={`p-2.5 rounded-xl border border-rose-200/80 dark:border-rose-800/60 bg-rose-50/40 dark:bg-rose-950/20 space-y-2 ${
                showLowVillagerBanner && currentEra === 'CLASSICAL'
                  ? 'ring-2 ring-amber-400/80'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                  {t('civ.details.classicalHallVillageTitle')}
                </div>
                <span
                  data-testid="classical-hall-capacity-counter"
                  className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 tabular-nums"
                >
                  {t('civ.details.classicalHallCapacityCounter', {
                    current: currentClassicalCount,
                    capacity: classicalRecruitEval.capacity,
                  })}
                </span>
              </div>
              {isUnifiedDwelling && currentEra === 'CLASSICAL' && building.level < 16 && (
                <div
                  data-testid="recruit-base-slot-hint"
                  className="text-[10px] font-medium text-rose-700 dark:text-rose-300"
                >
                  {t('civ.details.recruitBaseSlotHint', { minLevel: 16 })}
                </div>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                {CLASSICAL_VILLAGER_ROLES.map((role) => {
                  const roleLabel = t(`civ.villager.role.${role}`);
                  const roleCount = classicalBuffSummary.classicalCounts[role];
                  const isRoleFull = roleCount >= CLASSICAL_VILLAGER_MAX_PER_ROLE;
                  const isSelected = selectedClassicalRole === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      data-testid={`recruit-role-${role}`}
                      aria-label={t('civ.details.selectRoleAria', { role: roleLabel })}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedClassicalRole(role)}
                      className={`p-1.5 rounded-lg border flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-rose-100/90 dark:bg-rose-900/50 border-rose-500 text-rose-950 dark:text-rose-100 shadow-2xs'
                          : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-rose-300'
                      }`}
                    >
                      <VillagerSprite
                        role={role}
                        animation="idle"
                        scale={2}
                        reducedMotion={true}
                      />
                      <span className="text-[10px] font-medium truncate max-w-full">
                        {roleLabel}
                      </span>
                      <span
                        data-testid={`classical-role-count-${role}`}
                        className={`text-[9px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full ${
                          isRoleFull
                            ? 'bg-rose-200/80 dark:bg-rose-900/70 text-rose-900 dark:text-rose-200'
                            : 'bg-slate-100 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {t('civ.details.classicalRoleCount', {
                          count: roleCount,
                          cap: CLASSICAL_VILLAGER_MAX_PER_ROLE,
                        })}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div
                data-testid="selected-classical-role-buff-preview"
                className="text-[10px] text-rose-800 dark:text-rose-300 bg-white/80 dark:bg-slate-900/50 border border-rose-200/70 dark:border-rose-800/50 rounded-lg px-2 py-1"
              >
                {selectedClassicalRole === 'philosopher'
                  ? t('civ.details.roleBuff.philosopher', {
                      rate: Math.round(CLASSICAL_VILLAGER_PHILOSOPHER_COIN_BONUS_RATE * 100),
                      cap: Math.round(CLASSICAL_VILLAGER_PHILOSOPHER_COIN_BONUS_CAP * 100),
                    })
                  : selectedClassicalRole === 'orator'
                  ? t('civ.details.roleBuff.orator', {
                      rate: Math.round(CLASSICAL_VILLAGER_ORATOR_UPGRADE_DISCOUNT_RATE * 100),
                      cap: Math.round(CLASSICAL_VILLAGER_ORATOR_UPGRADE_DISCOUNT_CAP * 100),
                    })
                  : t('civ.details.roleBuff.legion_engineer', {
                      rate: Math.round(CLASSICAL_VILLAGER_LEGION_ENGINEER_TIME_DISCOUNT_RATE * 100),
                      cap: Math.round(CLASSICAL_VILLAGER_LEGION_ENGINEER_TIME_DISCOUNT_CAP * 100),
                    })}
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="min-w-0 text-[10px]">
                  {classicalRecruitEval.reason === 'CIV_VILLAGER_ERA_LOCKED' ? (
                    <span
                      data-testid="recruit-era-locked-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.classicalHallEraLockedHint')}
                    </span>
                  ) : classicalRecruitEval.reason === 'CIV_VILLAGER_CAPACITY_REACHED' ? (
                    <span
                      data-testid="recruit-capacity-full-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.classicalHallRecruitFullHint')}
                    </span>
                  ) : classicalRecruitEval.reason === 'CIV_VILLAGER_ROLE_CAP_REACHED' ? (
                    <span
                      data-testid="recruit-role-cap-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.classicalHallRoleCapHint', {
                        role: selectedClassicalRoleLabel,
                        count:
                          classicalRecruitEval.roleCount ?? CLASSICAL_VILLAGER_MAX_PER_ROLE,
                        cap: CLASSICAL_VILLAGER_MAX_PER_ROLE,
                      })}
                    </span>
                  ) : classicalRecruitEval.reason === 'CIV_VILLAGER_INSUFFICIENT_COINS' ? (
                    <span className="text-rose-600 dark:text-rose-400 font-medium tabular-nums">
                      {t('civ.details.recruitNeedCoins', {
                        cost: formatCoins(classicalRecruitEval.cost, locale),
                        shortfall: formatCoins(classicalRecruitEval.shortfallCoins ?? 0, locale),
                      })}
                    </span>
                  ) : (
                    <span className="text-slate-600 dark:text-slate-300 tabular-nums inline-flex items-center gap-1 flex-wrap">
                      {classicalRecruitEval.discountRate &&
                        classicalRecruitEval.discountRate > 0 &&
                        classicalRecruitEval.baseCost &&
                        classicalRecruitEval.baseCost > classicalRecruitEval.cost && (
                          <>
                            <span
                              data-testid="recruit-base-cost-strike"
                              className="line-through text-slate-400 dark:text-slate-500"
                            >
                              {formatCoins(classicalRecruitEval.baseCost, locale)}
                            </span>
                            <span
                              data-testid="recruit-discount-badge"
                              className="px-1 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-semibold"
                            >
                              {t('civ.details.recruitDiscountBadge', {
                                rate: formatRewardAmount(classicalRecruitEval.discountRate * 100),
                              })}
                            </span>
                          </>
                        )}
                      <span>
                        {t('civ.details.classicalHallRecruitCostLabel', {
                          cost: formatCoins(classicalRecruitEval.cost, locale),
                        })}
                      </span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  data-testid="recruit-villager-btn"
                  disabled={!canTriggerRecruit}
                  onClick={handleRecruitClick}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    canTriggerRecruit
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
                  }`}
                >
                  <span>
                    {isRecruitInFlight
                      ? t('civ.details.recruitingBtn')
                      : classicalRecruitEval.reason === 'CIV_VILLAGER_ERA_LOCKED'
                      ? t('civ.details.classicalEraLockedBtn')
                      : classicalRecruitEval.reason === 'CIV_VILLAGER_CAPACITY_REACHED'
                      ? t('civ.details.recruitFullBtn')
                      : classicalRecruitEval.reason === 'CIV_VILLAGER_ROLE_CAP_REACHED'
                      ? t('civ.details.classicalRoleFullBtn')
                      : t('civ.details.recruitBtn', {
                          cost: formatCoins(classicalRecruitEval.cost, locale),
                        })}
                  </span>
                </button>
              </div>

              {recruitSuccessRole && (
                <div
                  data-testid="recruit-villager-success"
                  className={`flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 ${
                    reducedMotion ? '' : 'animate-pulse'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {t('civ.details.recruitSuccess', {
                      role: t(`civ.villager.role.${recruitSuccessRole}`),
                    })}
                  </span>
                </div>
              )}

              {recruitError && (
                <div
                  role="alert"
                  data-testid="recruit-villager-error"
                  className="flex items-start gap-1.5 text-[10px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg px-2 py-1"
                >
                  <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                  <span>
                    {localizeErrorMessage(
                      locale,
                      recruitError.message,
                      recruitError.code,
                      recruitError.params
                    )}
                  </span>
                </div>
              )}

              <div
                data-testid="classical-hall-buff-summary"
                className="p-2 rounded-lg bg-white/90 dark:bg-slate-900/60 border border-rose-200/70 dark:border-rose-800/50 space-y-1 text-[10px] tabular-nums"
              >
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  {t('civ.details.buffSummaryTitle')}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffPhilosopherRow', {
                      count: classicalBuffSummary.classicalCounts.philosopher,
                      bonus: formatRewardAmount(classicalBuffSummary.philosopherCoinBonus * 100),
                    })}
                  </span>
                  {classicalBuffSummary.philosopherAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffOratorRow', {
                      count: classicalBuffSummary.classicalCounts.orator,
                      discount: formatRewardAmount(
                        classicalBuffSummary.oratorUpgradeDiscountRate * 100
                      ),
                    })}
                  </span>
                  {classicalBuffSummary.oratorAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffLegionEngineerRow', {
                      count: classicalBuffSummary.classicalCounts.legion_engineer,
                      discount: formatRewardAmount(
                        classicalBuffSummary.legionAllJobTimeDiscountRate * 100
                      ),
                    })}
                  </span>
                  {classicalBuffSummary.legionAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div
                  className={
                    classicalBuffSummary.hasClassicalGuild
                      ? 'font-semibold text-emerald-700 dark:text-emerald-300 pt-0.5'
                      : 'text-slate-500 dark:text-slate-400 pt-0.5'
                  }
                >
                  {classicalBuffSummary.hasClassicalGuild
                    ? t('civ.details.buffClassicalGuildActive', {
                        bonus: formatRewardAmount(CLASSICAL_VILLAGER_GUILD_COIN_BONUS * 100),
                      })
                    : t('civ.details.buffClassicalGuildInactive', {
                        bonus: formatRewardAmount(CLASSICAL_VILLAGER_GUILD_COIN_BONUS * 100),
                      })}
                </div>
              </div>
            </div>
          )}

          {/* Bronze Longhouse Specialists & Recruitment (Bronze Lv.6-10 / Legacy Longhouse) */}
          {showLonghouseSection && bronzeRecruitEval && (
            <div
              data-testid="longhouse-village-section"
              className={`p-2.5 rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 space-y-2 ${
                showLowVillagerBanner && currentEra === 'BRONZE_AGE'
                  ? 'ring-2 ring-amber-400/80'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                  {t('civ.details.longhouseVillageTitle')}
                </div>
                <span
                  data-testid="longhouse-capacity-counter"
                  className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 tabular-nums"
                >
                  {t('civ.details.longhouseCapacityCounter', {
                    current: currentBronzeCount,
                    capacity: bronzeRecruitEval.capacity,
                  })}
                </span>
              </div>
              {isUnifiedDwelling && currentEra === 'BRONZE_AGE' && building.level < 6 && (
                <div
                  data-testid="recruit-base-slot-hint"
                  className="text-[10px] font-medium text-amber-800 dark:text-amber-300"
                >
                  {t('civ.details.recruitBaseSlotHint', { minLevel: 6 })}
                </div>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                {BRONZE_VILLAGER_ROLES.map((role) => {
                  const roleLabel = t(`civ.villager.role.${role}`);
                  const roleCount = buffSummary.bronzeCounts[role];
                  const isRoleFull = roleCount >= BRONZE_VILLAGER_MAX_PER_ROLE;
                  const isSelected = selectedBronzeRole === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      data-testid={`recruit-role-${role}`}
                      aria-label={t('civ.details.selectRoleAria', { role: roleLabel })}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedBronzeRole(role)}
                      className={`p-1.5 rounded-lg border flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-amber-100/90 dark:bg-amber-900/50 border-amber-500 text-amber-950 dark:text-amber-100 shadow-2xs'
                          : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-300'
                      }`}
                    >
                      <VillagerSprite
                        role={role}
                        animation="idle"
                        scale={2}
                        reducedMotion={true}
                      />
                      <span className="text-[10px] font-medium truncate max-w-full">
                        {roleLabel}
                      </span>
                      <span
                        data-testid={`bronze-role-count-${role}`}
                        className={`text-[9px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full ${
                          isRoleFull
                            ? 'bg-amber-200/80 dark:bg-amber-900/70 text-amber-900 dark:text-amber-200'
                            : 'bg-slate-100 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {t('civ.details.bronzeRoleCount', {
                          count: roleCount,
                          cap: BRONZE_VILLAGER_MAX_PER_ROLE,
                        })}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div
                data-testid="selected-bronze-role-buff-preview"
                className="text-[10px] text-amber-800 dark:text-amber-300 bg-white/80 dark:bg-slate-900/50 border border-amber-200/70 dark:border-amber-800/50 rounded-lg px-2 py-1"
              >
                {selectedBronzeRole === 'smith'
                  ? t('civ.details.roleBuff.smith', {
                      rate: Math.round(BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_RATE * 100),
                      cap: Math.round(BRONZE_VILLAGER_SMITH_PLACE_DISCOUNT_CAP * 100),
                    })
                  : selectedBronzeRole === 'merchant'
                  ? t('civ.details.roleBuff.merchant', {
                      rate: Math.round(BRONZE_VILLAGER_MERCHANT_COIN_BONUS_RATE * 100),
                      cap: Math.round(BRONZE_VILLAGER_MERCHANT_COIN_BONUS_CAP * 100),
                    })
                  : t('civ.details.roleBuff.mason', {
                      rate: Math.round(BRONZE_VILLAGER_MASON_TIME_DISCOUNT_RATE * 100),
                      cap: Math.round(BRONZE_VILLAGER_MASON_TIME_DISCOUNT_CAP * 100),
                    })}
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="min-w-0 text-[10px]">
                  {bronzeRecruitEval.reason === 'CIV_VILLAGER_ERA_LOCKED' ? (
                    <span
                      data-testid="recruit-era-locked-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.longhouseEraLockedHint')}
                    </span>
                  ) : bronzeRecruitEval.reason === 'CIV_VILLAGER_CAPACITY_REACHED' ? (
                    <span
                      data-testid="recruit-capacity-full-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.longhouseRecruitFullHint')}
                    </span>
                  ) : bronzeRecruitEval.reason === 'CIV_VILLAGER_ROLE_CAP_REACHED' ? (
                    <span
                      data-testid="recruit-role-cap-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.longhouseRoleCapHint', {
                        role: selectedBronzeRoleLabel,
                        count: bronzeRecruitEval.roleCount ?? BRONZE_VILLAGER_MAX_PER_ROLE,
                        cap: BRONZE_VILLAGER_MAX_PER_ROLE,
                      })}
                    </span>
                  ) : bronzeRecruitEval.reason === 'CIV_VILLAGER_INSUFFICIENT_COINS' ? (
                    <span className="text-rose-600 dark:text-rose-400 font-medium tabular-nums">
                      {t('civ.details.recruitNeedCoins', {
                        cost: formatCoins(bronzeRecruitEval.cost, locale),
                        shortfall: formatCoins(bronzeRecruitEval.shortfallCoins ?? 0, locale),
                      })}
                    </span>
                  ) : (
                    <span className="text-slate-600 dark:text-slate-300 tabular-nums inline-flex items-center gap-1 flex-wrap">
                      {bronzeRecruitEval.discountRate &&
                        bronzeRecruitEval.discountRate > 0 &&
                        bronzeRecruitEval.baseCost &&
                        bronzeRecruitEval.baseCost > bronzeRecruitEval.cost && (
                          <>
                            <span
                              data-testid="recruit-base-cost-strike"
                              className="line-through text-slate-400 dark:text-slate-500"
                            >
                              {formatCoins(bronzeRecruitEval.baseCost, locale)}
                            </span>
                            <span
                              data-testid="recruit-discount-badge"
                              className="px-1 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-semibold"
                            >
                              {t('civ.details.recruitDiscountBadge', {
                                rate: formatRewardAmount(bronzeRecruitEval.discountRate * 100),
                              })}
                            </span>
                          </>
                        )}
                      <span>
                        {t('civ.details.longhouseRecruitCostLabel', {
                          cost: formatCoins(bronzeRecruitEval.cost, locale),
                        })}
                      </span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  data-testid="recruit-villager-btn"
                  disabled={!canTriggerRecruit}
                  onClick={handleRecruitClick}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    canTriggerRecruit
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
                  }`}
                >
                  <span>
                    {isRecruitInFlight
                      ? t('civ.details.recruitingBtn')
                      : bronzeRecruitEval.reason === 'CIV_VILLAGER_ERA_LOCKED'
                      ? t('civ.details.bronzeEraLockedBtn')
                      : bronzeRecruitEval.reason === 'CIV_VILLAGER_CAPACITY_REACHED'
                      ? t('civ.details.recruitFullBtn')
                      : bronzeRecruitEval.reason === 'CIV_VILLAGER_ROLE_CAP_REACHED'
                      ? t('civ.details.bronzeRoleFullBtn')
                      : t('civ.details.recruitBtn', {
                          cost: formatCoins(bronzeRecruitEval.cost, locale),
                        })}
                  </span>
                </button>
              </div>

              {recruitSuccessRole && (
                <div
                  data-testid="recruit-villager-success"
                  className={`flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 ${
                    reducedMotion ? '' : 'animate-pulse'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {t('civ.details.recruitSuccess', {
                      role: t(`civ.villager.role.${recruitSuccessRole}`),
                    })}
                  </span>
                </div>
              )}

              {recruitError && (
                <div
                  role="alert"
                  data-testid="recruit-villager-error"
                  className="flex items-start gap-1.5 text-[10px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg px-2 py-1"
                >
                  <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                  <span>
                    {localizeErrorMessage(
                      locale,
                      recruitError.message,
                      recruitError.code,
                      recruitError.params
                    )}
                  </span>
                </div>
              )}

              <div
                data-testid="longhouse-buff-summary"
                className="p-2 rounded-lg bg-white/90 dark:bg-slate-900/60 border border-amber-200/70 dark:border-amber-800/50 space-y-1 text-[10px] tabular-nums"
              >
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  {t('civ.details.buffSummaryTitle')}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffMerchantRow', {
                      count: buffSummary.bronzeCounts.merchant,
                      bonus: formatRewardAmount(buffSummary.merchantCoinBonus * 100),
                    })}
                  </span>
                  {buffSummary.merchantAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffSmithRow', {
                      count: buffSummary.bronzeCounts.smith,
                      discount: formatRewardAmount(buffSummary.placeDiscountRate * 100),
                    })}
                  </span>
                  {buffSummary.placeAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffMasonRow', {
                      count: buffSummary.bronzeCounts.mason,
                      discount: formatRewardAmount(buffSummary.constructionTimeDiscountRate * 100),
                    })}
                  </span>
                  {buffSummary.constructionTimeAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div
                  className={
                    buffSummary.hasBronzeGuild
                      ? 'font-semibold text-emerald-700 dark:text-emerald-300 pt-0.5'
                      : 'text-slate-500 dark:text-slate-400 pt-0.5'
                  }
                >
                  {buffSummary.hasBronzeGuild
                    ? t('civ.details.buffBronzeGuildActive', {
                        bonus: formatRewardAmount(BRONZE_VILLAGER_GUILD_COIN_BONUS * 100),
                      })
                    : t('civ.details.buffBronzeGuildInactive', {
                        bonus: formatRewardAmount(BRONZE_VILLAGER_GUILD_COIN_BONUS * 100),
                      })}
                </div>
              </div>
            </div>
          )}

          {/* Iron Hall Specialists & Recruitment (Iron Lv.11-15 / Legacy Iron Hall) */}
          {showIronHallSection && ironRecruitEval && (
            <div
              data-testid="iron-hall-village-section"
              className={`p-2.5 rounded-xl border border-slate-300/90 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-800/40 space-y-2 ${
                showLowVillagerBanner && currentEra === 'IRON_AGE'
                  ? 'ring-2 ring-amber-400/80'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                  {t('civ.details.ironHallVillageTitle')}
                </div>
                <span
                  data-testid="iron-hall-capacity-counter"
                  className="text-[11px] font-semibold text-slate-700 dark:text-cyan-300 tabular-nums"
                >
                  {t('civ.details.ironHallCapacityCounter', {
                    current: currentIronCount,
                    capacity: ironRecruitEval.capacity,
                  })}
                </span>
              </div>
              {isUnifiedDwelling && currentEra === 'IRON_AGE' && building.level < 11 && (
                <div
                  data-testid="recruit-base-slot-hint"
                  className="text-[10px] font-medium text-slate-700 dark:text-cyan-300"
                >
                  {t('civ.details.recruitBaseSlotHint', { minLevel: 11 })}
                </div>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                {IRON_VILLAGER_ROLES.map((role) => {
                  const roleLabel = t(`civ.villager.role.${role}`);
                  const roleCount = buffSummary.ironCounts[role];
                  const isRoleFull = roleCount >= IRON_VILLAGER_MAX_PER_ROLE;
                  const isSelected = selectedIronRole === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      data-testid={`recruit-role-${role}`}
                      aria-label={t('civ.details.selectRoleAria', { role: roleLabel })}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedIronRole(role)}
                      className={`p-1.5 rounded-lg border flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-cyan-50 dark:bg-cyan-950/60 border-cyan-600 text-slate-900 dark:text-cyan-100 shadow-2xs'
                          : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-cyan-400'
                      }`}
                    >
                      <VillagerSprite
                        role={role}
                        animation="idle"
                        scale={2}
                        reducedMotion={true}
                      />
                      <span className="text-[10px] font-medium truncate max-w-full">
                        {roleLabel}
                      </span>
                      <span
                        data-testid={`iron-role-count-${role}`}
                        className={`text-[9px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full ${
                          isRoleFull
                            ? 'bg-cyan-200/80 dark:bg-cyan-900/70 text-cyan-900 dark:text-cyan-200'
                            : 'bg-slate-100 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {t('civ.details.ironRoleCount', {
                          count: roleCount,
                          cap: IRON_VILLAGER_MAX_PER_ROLE,
                        })}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div
                data-testid="selected-iron-role-buff-preview"
                className="text-[10px] text-slate-700 dark:text-cyan-300 bg-white/80 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1"
              >
                {selectedIronRole === 'metallurgist'
                  ? t('civ.details.roleBuff.metallurgist', {
                      rate: Math.round(IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_RATE * 100),
                      cap: Math.round(IRON_VILLAGER_METALLURGIST_RECRUIT_DISCOUNT_CAP * 100),
                    })
                  : selectedIronRole === 'broker'
                  ? t('civ.details.roleBuff.broker', {
                      rate: Math.round(IRON_VILLAGER_BROKER_COIN_BONUS_RATE * 100),
                      cap: Math.round(IRON_VILLAGER_BROKER_COIN_BONUS_CAP * 100),
                    })
                  : t('civ.details.roleBuff.architect', {
                      rate: Math.round(IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_RATE * 100),
                      cap: Math.round(IRON_VILLAGER_ARCHITECT_EXPAND_TIME_DISCOUNT_CAP * 100),
                    })}
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="min-w-0 text-[10px]">
                  {ironRecruitEval.reason === 'CIV_VILLAGER_ERA_LOCKED' ? (
                    <span
                      data-testid="recruit-era-locked-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.ironHallEraLockedHint')}
                    </span>
                  ) : ironRecruitEval.reason === 'CIV_VILLAGER_CAPACITY_REACHED' ? (
                    <span
                      data-testid="recruit-capacity-full-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.ironHallRecruitFullHint')}
                    </span>
                  ) : ironRecruitEval.reason === 'CIV_VILLAGER_ROLE_CAP_REACHED' ? (
                    <span
                      data-testid="recruit-role-cap-hint"
                      className="text-amber-700 dark:text-amber-400 font-medium leading-snug block"
                    >
                      {t('civ.details.ironHallRoleCapHint', {
                        role: selectedIronRoleLabel,
                        count: ironRecruitEval.roleCount ?? IRON_VILLAGER_MAX_PER_ROLE,
                        cap: IRON_VILLAGER_MAX_PER_ROLE,
                      })}
                    </span>
                  ) : ironRecruitEval.reason === 'CIV_VILLAGER_INSUFFICIENT_COINS' ? (
                    <span className="text-rose-600 dark:text-rose-400 font-medium tabular-nums">
                      {t('civ.details.recruitNeedCoins', {
                        cost: formatCoins(ironRecruitEval.cost, locale),
                        shortfall: formatCoins(ironRecruitEval.shortfallCoins ?? 0, locale),
                      })}
                    </span>
                  ) : (
                    <span className="text-slate-600 dark:text-slate-300 tabular-nums inline-flex items-center gap-1 flex-wrap">
                      {ironRecruitEval.discountRate &&
                        ironRecruitEval.discountRate > 0 &&
                        ironRecruitEval.baseCost &&
                        ironRecruitEval.baseCost > ironRecruitEval.cost && (
                          <>
                            <span
                              data-testid="recruit-base-cost-strike"
                              className="line-through text-slate-400 dark:text-slate-500"
                            >
                              {formatCoins(ironRecruitEval.baseCost, locale)}
                            </span>
                            <span
                              data-testid="recruit-discount-badge"
                              className="px-1 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-semibold"
                            >
                              {t('civ.details.recruitDiscountBadge', {
                                rate: formatRewardAmount(ironRecruitEval.discountRate * 100),
                              })}
                            </span>
                          </>
                        )}
                      <span>
                        {t('civ.details.ironHallRecruitCostLabel', {
                          cost: formatCoins(ironRecruitEval.cost, locale),
                        })}
                      </span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  data-testid="recruit-villager-btn"
                  disabled={!canTriggerRecruit}
                  onClick={handleRecruitClick}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    canTriggerRecruit
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
                  }`}
                >
                  <span>
                    {isRecruitInFlight
                      ? t('civ.details.recruitingBtn')
                      : ironRecruitEval.reason === 'CIV_VILLAGER_ERA_LOCKED'
                      ? t('civ.details.ironEraLockedBtn')
                      : ironRecruitEval.reason === 'CIV_VILLAGER_CAPACITY_REACHED'
                      ? t('civ.details.recruitFullBtn')
                      : ironRecruitEval.reason === 'CIV_VILLAGER_ROLE_CAP_REACHED'
                      ? t('civ.details.ironRoleFullBtn')
                      : t('civ.details.recruitBtn', {
                          cost: formatCoins(ironRecruitEval.cost, locale),
                        })}
                  </span>
                </button>
              </div>

              {recruitSuccessRole && (
                <div
                  data-testid="recruit-villager-success"
                  className={`flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 ${
                    reducedMotion ? '' : 'animate-pulse'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {t('civ.details.recruitSuccess', {
                      role: t(`civ.villager.role.${recruitSuccessRole}`),
                    })}
                  </span>
                </div>
              )}

              {recruitError && (
                <div
                  role="alert"
                  data-testid="recruit-villager-error"
                  className="flex items-start gap-1.5 text-[10px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg px-2 py-1"
                >
                  <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                  <span>
                    {localizeErrorMessage(
                      locale,
                      recruitError.message,
                      recruitError.code,
                      recruitError.params
                    )}
                  </span>
                </div>
              )}

              <div
                data-testid="iron-hall-buff-summary"
                className="p-2 rounded-lg bg-white/90 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-1 text-[10px] tabular-nums"
              >
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  {t('civ.details.buffSummaryTitle')}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffBrokerRow', {
                      count: buffSummary.ironCounts.broker,
                      bonus: formatRewardAmount(buffSummary.brokerCoinBonus * 100),
                    })}
                  </span>
                  {buffSummary.brokerAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffMetallurgistRow', {
                      count: buffSummary.ironCounts.metallurgist,
                      discount: formatRewardAmount(buffSummary.recruitDiscountRate * 100),
                    })}
                  </span>
                  {buffSummary.recruitAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {t('civ.details.buffArchitectRow', {
                      count: buffSummary.ironCounts.architect,
                      discount: formatRewardAmount(buffSummary.expandTimeDiscountRate * 100),
                    })}
                  </span>
                  {buffSummary.expandTimeAtCap && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold">
                      {t('civ.details.buffCapBadge')}
                    </span>
                  )}
                </div>
                <div
                  className={
                    buffSummary.hasIronGuild
                      ? 'font-semibold text-emerald-700 dark:text-emerald-300 pt-0.5'
                      : 'text-slate-500 dark:text-slate-400 pt-0.5'
                  }
                >
                  {buffSummary.hasIronGuild
                    ? t('civ.details.buffIronGuildActive', {
                        bonus: formatRewardAmount(IRON_VILLAGER_GUILD_COIN_BONUS * 100),
                      })
                    : t('civ.details.buffIronGuildInactive', {
                        bonus: formatRewardAmount(IRON_VILLAGER_GUILD_COIN_BONUS * 100),
                      })}
                </div>
              </div>
            </div>
          )}

          {/* Elder Quarters & Prior-Era Waiting Crew (P6.12 Dwelling-gated Elder lifecycle) */}
          {showElderQuarters && (
            <div
              data-testid="elder-quarters-section"
              className="p-2.5 rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 space-y-2"
            >
              {waitingUpgradeResidents.length > 0 && (
                <div
                  data-testid="waiting-upgrade-residents-section"
                  className="space-y-1.5 pb-1 border-b border-amber-200/60 dark:border-amber-800/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      {t('civ.details.waitingUpgradeTitle', {
                        count: waitingUpgradeResidents.length,
                      })}
                    </span>
                    <span className="text-[10px] font-medium text-sky-700 dark:text-sky-300">
                      {t('civ.details.waitingUpgradeNote')}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {waitingUpgradeResidents.map((resident) => {
                      const isFounder = resident.id === FOUNDER_VILLAGER_ID;
                      const hasBuffWindow =
                        typeof resident.buffExpiresAtFocusMinutes === 'number' &&
                        Number.isFinite(resident.buffExpiresAtFocusMinutes);
                      const buffRemaining = hasBuffWindow
                        ? Math.max(
                            0,
                            Math.ceil((resident.buffExpiresAtFocusMinutes ?? 0) - lifetimeFocusMinutes)
                          )
                        : null;
                      return (
                        <div
                          key={resident.id}
                          data-testid={`waiting-upgrade-resident-${resident.id}`}
                          className="flex flex-col gap-0.5 px-2 py-1 rounded-lg bg-white/90 dark:bg-slate-900/60 border border-sky-200/70 dark:border-sky-800/50 text-[10px]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                {getLocalizedVillagerRoleName(locale, resident.role)}
                              </span>
                              <span className="px-1 py-0.5 rounded bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200 text-[9px] font-semibold shrink-0">
                                {isFounder
                                  ? t('civ.details.founderTag')
                                  : t('civ.details.workingCrewTag')}
                              </span>
                            </div>
                            {buffRemaining !== null && (
                              <span
                                data-testid={`resident-buff-status-${resident.id}`}
                                className={`px-1 py-0.5 rounded text-[9px] font-semibold tabular-nums shrink-0 ${
                                  buffRemaining <= 0
                                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                    : 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {buffRemaining <= 0
                                  ? t('civ.details.buffExpiredTag')
                                  : t('civ.details.buffActiveMinutesLeft', {
                                      minutes: buffRemaining,
                                    })}
                              </span>
                            )}
                          </div>
                          <span className="text-[9px] text-amber-800 dark:text-amber-300 leading-snug">
                            {t('civ.details.waitingDwellingUpgradeToRetire', {
                              era: getLocalizedEraName(locale, currentEra),
                            })}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {(elderResidents.length > 0 || (Boolean(founderRetired) && Boolean(founderRole))) && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      {t('civ.details.activeVillagersHeading', { count: elderResidents.length })}
                    </span>
                    <span className="text-[10px] font-medium text-amber-800 dark:text-amber-300">
                      {t('civ.details.elderQuartersNote')}
                    </span>
                  </div>

                  {elderResidents.length > 0 && (
                    <div className="space-y-1">
                      {elderResidents.map((resident) => {
                        const remainingMinutes = Math.max(
                          0,
                          Math.ceil((resident.retiresAtFocusMinutes ?? 0) - lifetimeFocusMinutes)
                        );
                        const hasBuffWindow =
                          typeof resident.buffExpiresAtFocusMinutes === 'number' &&
                          Number.isFinite(resident.buffExpiresAtFocusMinutes);
                        const buffRemaining = hasBuffWindow
                          ? Math.max(
                              0,
                              Math.ceil(
                                (resident.buffExpiresAtFocusMinutes ?? 0) - lifetimeFocusMinutes
                              )
                            )
                          : null;
                        const isFounder = resident.id === FOUNDER_VILLAGER_ID;
                        return (
                          <div
                            key={resident.id}
                            data-testid={`elder-resident-${resident.id}`}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-white/90 dark:bg-slate-900/60 border border-amber-200/70 dark:border-amber-800/50 text-[10px]"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                {getLocalizedVillagerRoleName(locale, resident.role)}
                              </span>
                              <span className="px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[9px] font-semibold shrink-0">
                                {isFounder ? t('civ.details.founderTag') : t('civ.details.elderTag')}
                              </span>
                              {buffRemaining !== null && (
                                <span
                                  data-testid={`resident-buff-status-${resident.id}`}
                                  className={`px-1 py-0.5 rounded text-[9px] font-semibold tabular-nums shrink-0 ${
                                    buffRemaining <= 0
                                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                      : 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                                  }`}
                                >
                                  {buffRemaining <= 0
                                    ? t('civ.details.buffExpiredTag')
                                    : t('civ.details.buffActiveMinutesLeft', {
                                        minutes: buffRemaining,
                                      })}
                                </span>
                              )}
                            </div>
                            <span className="font-mono font-medium text-amber-700 dark:text-amber-300 tabular-nums shrink-0">
                              {t('civ.details.elderRetiresInFocus', { minutes: remainingMinutes })}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {Boolean(founderRetired) && founderRole && (
                    <div
                      data-testid="elder-founder-retired-note"
                      className="text-[10px] text-slate-600 dark:text-slate-300"
                    >
                      {t('civ.details.founderRetiredNote', {
                        role: getLocalizedVillagerRoleName(locale, founderRole),
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Queued Upgrades (Milestone 5E-1) */}
          {upgradeJobs.length > 0 && (
            <div
              data-testid="building-upgrade-queue-section"
              className="p-2.5 rounded-xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-1.5"
            >
              <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                {t('civ.details.upgradeQueueTitle')}
              </div>
              <div className="space-y-1">
                {upgradeJobs.map((uJob) => {
                  const toLevel = uJob.targetLevel ?? building.level + 1;
                  const fromLevel = toLevel - 1;
                  const isActive = uJob.status === 'ACTIVE';
                  const preview = getCancelJobRefundPreview(uJob, jobs);
                  const previewRefund = formatCoins(preview.refundCoins, locale);
                  const formattedCountdown = formatJobCountdown(uJob.remainingSeconds);

                  return (
                    <div
                      key={uJob.id}
                      data-testid={`upgrade-job-row-${uJob.id}`}
                      className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-white/90 dark:bg-slate-900/60 border border-indigo-200/70 dark:border-indigo-800/50 text-[10px]"
                    >
                      <div className="min-w-0">
                        <div className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200 font-mono tabular-nums">
                          <ClockTileIcon
                            tileIndex={
                              isActive ? CLOCK_TILE_INDEX.CLOCK : CLOCK_TILE_INDEX.HOURGLASS
                            }
                            size={11}
                          />
                          <span>
                            {isActive
                              ? t('civ.details.upgradeJobRowActive', {
                                  from: fromLevel,
                                  to: toLevel,
                                  time: formattedCountdown,
                                })
                              : t('civ.details.upgradeJobRowPending', {
                                  from: fromLevel,
                                  to: toLevel,
                                })}
                          </span>
                        </div>
                        <div className="text-[9px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {t('civ.details.cancelUpgradeHint', {
                            level: toLevel,
                            refund: previewRefund,
                          })}
                        </div>
                      </div>

                      {onCancelJob && (
                        <button
                          type="button"
                          data-testid={`cancel-upgrade-job-${uJob.id}`}
                          disabled={isAnyBusy}
                          onClick={() => void handleCancelJobClick(uJob.id)}
                          className="px-2 py-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 rounded whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          {t('civ.details.cancelUpgradeBtn')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Upgrade Section (Milestone 5C-1 + 5E-1 Queue/Crew) */}
          <div
            data-testid="building-upgrade-section"
            data-tutorial-target="building-details-upgrade"
            className={`p-2.5 rounded-xl border space-y-2 ${
              showUpgradeSuccess
                ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700'
                : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
            }`}
          >
            {upgradeEval.isCategoryUpgradeable &&
              upgradeEval.reason !== 'BUILDING_UNDER_CONSTRUCTION' &&
              upgradeEval.reason !== 'BUILDING_MAX_LEVEL' &&
              remainingLevels > 1 && (
                <div
                  data-testid="multi-upgrade-controls"
                  className="p-2 rounded-lg bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700/80 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[10px] font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                      {t('civ.details.upgradeTargetLabel')}
                    </span>
                    <div className="flex items-center gap-1 min-w-0">
                      <button
                        type="button"
                        data-testid="upgrade-target-dec-btn"
                        aria-label={t('civ.details.upgradeTargetDecAria')}
                        disabled={isAnyBusy || resolvedTargetLevel <= fromLevel + 1}
                        onClick={() => handleSelectTargetLevel(resolvedTargetLevel - 1)}
                        className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        -
                      </button>
                      <select
                        data-testid="upgrade-target-select"
                        aria-label={t('civ.details.upgradeTargetSelectAria')}
                        disabled={isAnyBusy}
                        value={resolvedTargetLevel}
                        onChange={(e) => handleSelectTargetLevel(Number(e.target.value))}
                        className="h-6 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10px] font-semibold text-slate-800 dark:text-slate-100 tabular-nums cursor-pointer"
                      >
                        {Array.from({ length: remainingLevels }, (_, idx) => {
                          const lv = fromLevel + 1 + idx;
                          const steps = lv - fromLevel;
                          return (
                            <option key={lv} value={lv}>
                              {t('civ.details.upgradeTargetOption', { level: lv, steps })}
                            </option>
                          );
                        })}
                      </select>
                      <button
                        type="button"
                        data-testid="upgrade-target-inc-btn"
                        aria-label={t('civ.details.upgradeTargetIncAria')}
                        disabled={isAnyBusy || resolvedTargetLevel >= maxLevel}
                        onClick={() => handleSelectTargetLevel(resolvedTargetLevel + 1)}
                        className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      data-testid="upgrade-preset-1"
                      disabled={isAnyBusy}
                      aria-pressed={resolvedTargetLevel === fromLevel + 1}
                      onClick={() => handleSelectTargetLevel(fromLevel + 1)}
                      className={`py-1 px-1.5 rounded text-[10px] font-semibold border transition-colors cursor-pointer tabular-nums ${
                        resolvedTargetLevel === fromLevel + 1
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                      }`}
                    >
                      {t('civ.details.upgradePresetPlus1')}
                    </button>
                    <button
                      type="button"
                      data-testid="upgrade-preset-5"
                      disabled={isAnyBusy || fromLevel + 5 > maxLevel}
                      aria-pressed={resolvedTargetLevel === fromLevel + 5}
                      onClick={() => handleSelectTargetLevel(fromLevel + 5)}
                      className={`py-1 px-1.5 rounded text-[10px] font-semibold border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed tabular-nums ${
                        resolvedTargetLevel === fromLevel + 5
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                      }`}
                    >
                      {t('civ.details.upgradePresetPlus5')}
                    </button>
                    <button
                      type="button"
                      data-testid="upgrade-preset-max"
                      disabled={isAnyBusy}
                      aria-pressed={resolvedTargetLevel === maxLevel}
                      onClick={() => handleSelectTargetLevel(maxLevel)}
                      className={`py-1 px-1.5 rounded text-[10px] font-semibold border transition-colors cursor-pointer tabular-nums ${
                        resolvedTargetLevel === maxLevel
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                      }`}
                    >
                      {t('civ.details.upgradePresetMax')}
                    </button>
                  </div>
                </div>
              )}

            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                  {t('civ.details.upgradeTitle')}
                </div>

                {!upgradeEval.isCategoryUpgradeable ? (
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    {t('civ.details.upgradeNonUpgradeable')}
                  </div>
                ) : upgradeEval.reason === 'BUILDING_UNDER_CONSTRUCTION' ? (
                  <div className="text-[10px] text-sky-700 dark:text-sky-400 font-medium">
                    {t('civ.details.upgradeUnderConstruction')}
                  </div>
                ) : upgradeEval.reason === 'BUILDING_MAX_LEVEL' ? (
                  <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium">
                    {t('civ.details.upgradeMax')}
                  </div>
                ) : isMultiStepMode && multiUpgradePlan ? (
                  <div data-testid="multi-upgrade-preview" className="space-y-1 text-[10px] tabular-nums">
                    <div
                      data-testid="multi-upgrade-summary"
                      className="text-slate-700 dark:text-slate-200 font-medium flex items-center gap-1.5 flex-wrap"
                    >
                      <span>
                        {t('civ.details.multiUpgradeSummary', {
                          target: multiUpgradePlan.selectedTargetLevel,
                          steps: multiUpgradePlan.stepsCount,
                          cost: formatCoins(multiUpgradePlan.totalCost, locale),
                        })}
                      </span>
                      {multiUpgradePlan.totalBaseCost > multiUpgradePlan.totalCost && (
                        <span
                          data-testid="multi-upgrade-base-cost-strike"
                          className="line-through text-slate-400 dark:text-slate-500"
                        >
                          {formatCoins(multiUpgradePlan.totalBaseCost, locale)}
                        </span>
                      )}
                    </div>

                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {t('civ.details.multiUpgradeCrewDuration', {
                        crew: multiUpgradePlan.maxCrewRequired,
                        minutes: formatJobDurationMinutes(multiUpgradePlan.totalDurationSeconds),
                      })}
                    </div>

                    {multiUpgradePlan.effectDeltas.map((delta) => {
                      if (delta.lane === 'COIN_BONUS') {
                        return (
                          <div
                            key={delta.lane}
                            className="text-emerald-700 dark:text-emerald-400 font-medium"
                          >
                            {t('civ.details.upgradeBonusPreview', {
                              current: formatRewardAmount(delta.beforeLineRaw * 100),
                              next: formatRewardAmount(delta.afterLineRaw * 100),
                            })}
                          </div>
                        );
                      }
                      if (delta.lane === 'ACTIVE_JOB_SLOTS') {
                        return (
                          <div
                            key={delta.lane}
                            className="text-indigo-700 dark:text-indigo-400 font-medium"
                          >
                            {t('civ.details.upgradeSlotsPreview', {
                              current: Math.round(delta.beforeLineRaw),
                              next: Math.round(delta.afterLineRaw),
                            })}
                          </div>
                        );
                      }
                      if (delta.lane === 'ALL_JOB_TIME_REDUCTION') {
                        return (
                          <div
                            key={delta.lane}
                            className="text-indigo-700 dark:text-indigo-400 font-medium"
                          >
                            {t('civ.details.upgradeAllJobTimeLinePreview', {
                              current: formatRewardAmount(delta.beforeLineRaw * 100),
                              next: formatRewardAmount(delta.afterLineRaw * 100),
                            })}
                          </div>
                        );
                      }
                      if (delta.lane === 'IRON_HEAVY_UPGRADE_DISCOUNT') {
                        return (
                          <div
                            key={delta.lane}
                            className="text-indigo-700 dark:text-indigo-400 font-medium"
                          >
                            {t('civ.details.upgradeIronHeavyLinePreview', {
                              current: formatRewardAmount(delta.beforeLineRaw * 100),
                              next: formatRewardAmount(delta.afterLineRaw * 100),
                            })}
                          </div>
                        );
                      }
                      const matchedEff = def?.lineEffects?.find((e) => e.lane === delta.lane);
                      if (!matchedEff) return null;
                      return (
                        <div
                          key={delta.lane}
                          className="text-indigo-700 dark:text-indigo-400 font-medium"
                        >
                          {`${getLocalizedEffectLabel(locale, matchedEff.labelKey)}: ${t(
                            'civ.details.upgradeDiscountLinePreview',
                            {
                              current: formatRewardAmount(delta.beforeLineRaw * 100),
                              next: formatRewardAmount(delta.afterLineRaw * 100),
                            }
                          )}`}
                        </div>
                      );
                    })}

                    {multiUpgradePlan.dwellingPoolDeltas.map((pool) => {
                      const poolParams = {
                        current: pool.beforeCapacity,
                        next: pool.afterCapacity,
                      };
                      const label =
                        pool.era === 'STONE_AGE'
                          ? t('civ.details.upgradeCaveCapacityPreview', poolParams)
                          : pool.era === 'BRONZE_AGE'
                          ? t('civ.details.upgradeLonghousePreview', poolParams)
                          : pool.era === 'IRON_AGE'
                          ? t('civ.details.upgradeIronHallPreview', poolParams)
                          : pool.era === 'CLASSICAL'
                          ? t('civ.details.upgradeClassicalHallPreview', poolParams)
                          : pool.era === 'MEDIEVAL'
                          ? t('civ.details.upgradeMedievalHallPreview', poolParams)
                          : t('civ.details.upgradeRenaissanceHallPreview', poolParams);
                      return (
                        <div
                          key={pool.era}
                          className="text-indigo-700 dark:text-indigo-400 font-medium"
                        >
                          {label}
                        </div>
                      );
                    })}

                    {multiUpgradePlan.failureReason === 'PLAYER_LEVEL_REQUIRED' && (
                      <div className="space-y-1">
                        <div className="text-amber-600 dark:text-amber-400 font-medium">
                          {t('civ.details.upgradeNeedLevel', {
                            required: multiUpgradePlan.maxRequiredPlayerLevel,
                          })}
                        </div>
                        {multiUpgradePlan.maxGateReachableLevel > fromLevel && (
                          <button
                            type="button"
                            data-testid="apply-max-gate-btn"
                            onClick={() =>
                              handleSelectTargetLevel(multiUpgradePlan.maxGateReachableLevel)
                            }
                            className="px-2 py-1 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-[10px] font-semibold text-amber-800 dark:text-amber-200 hover:border-amber-500 cursor-pointer"
                          >
                            {t('civ.details.multiUpgradeMaxGateBtn', {
                              level: multiUpgradePlan.maxGateReachableLevel,
                              steps: multiUpgradePlan.maxGateReachableLevel - fromLevel,
                            })}
                          </button>
                        )}
                      </div>
                    )}

                    {multiUpgradePlan.failureReason === 'NOT_ENOUGH_VILLAGERS' && (
                      <div className="text-amber-600 dark:text-amber-400 font-medium">
                        {t('civ.details.upgradeNeedVillagers', {
                          required: multiUpgradePlan.maxCrewRequired,
                          current: totalCrew,
                        })}
                      </div>
                    )}

                    {multiUpgradePlan.failureReason === 'INSUFFICIENT_COINS' &&
                      multiUpgradePlan.shortfallCoins > 0 && (
                        <div className="space-y-1">
                          <div className="text-rose-600 dark:text-rose-400 font-medium">
                            {t('civ.details.upgradeNeedCoins', {
                              shortfall: formatCoins(multiUpgradePlan.shortfallCoins, locale),
                            })}
                          </div>
                          {multiUpgradePlan.maxAffordableLevel > fromLevel && (
                            <button
                              type="button"
                              data-testid="apply-max-affordable-btn"
                              onClick={() =>
                                handleSelectTargetLevel(multiUpgradePlan.maxAffordableLevel)
                              }
                              className="px-2 py-1 rounded bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-300 dark:border-indigo-700 text-[10px] font-semibold text-indigo-700 dark:text-indigo-200 hover:border-indigo-500 cursor-pointer"
                            >
                              {t('civ.details.multiUpgradeMaxAffordableBtn', {
                                level: multiUpgradePlan.maxAffordableLevel,
                                steps: multiUpgradePlan.maxAffordableSteps,
                                cost: formatCoins(multiUpgradePlan.maxAffordableCost, locale),
                              })}
                            </button>
                          )}
                        </div>
                      )}

                    {multiUpgradePlan.clampedLanesAtTarget.length > 0 && (
                      <div
                        data-testid="upgrade-clamp-warning"
                        className="mt-1 px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/80 text-[10px] font-medium text-amber-800 dark:text-amber-200 flex items-start gap-1 tabular-nums"
                      >
                        <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                        <div className="space-y-0.5">
                          {multiUpgradePlan.effectDeltas
                            .filter((d) => d.isClampedAtTarget)
                            .map((d) => {
                              const matchedEff = def?.lineEffects?.find((e) => e.lane === d.lane);
                              const laneName = matchedEff
                                ? getLocalizedEffectLabel(locale, matchedEff.labelKey)
                                : d.lane;
                              const capStr =
                                d.lane === 'COIN_BONUS'
                                  ? `+${formatRewardAmount((d.combinedCap ?? 0) * 100)}%`
                                  : `-${formatRewardAmount((d.combinedCap ?? 0) * 100)}%`;
                              return (
                                <div key={d.lane}>
                                  {t('civ.details.upgradeClampWarning', {
                                    lane: laneName,
                                    cap: capStr,
                                  })}
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    <div className="pt-0.5">
                      <button
                        type="button"
                        data-testid="multi-upgrade-breakdown-toggle"
                        onClick={() => setShowMultiBreakdown((prev) => !prev)}
                        className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        {showMultiBreakdown || multiUpgradePlan.stepsCount <= 5
                          ? t('civ.details.multiUpgradeBreakdownHide')
                          : t('civ.details.multiUpgradeBreakdownShow')}
                      </button>
                      {(showMultiBreakdown || multiUpgradePlan.stepsCount <= 5) && (
                        <div
                          data-testid="multi-upgrade-breakdown-list"
                          className="mt-1 max-h-24 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/60 divide-y divide-slate-100 dark:divide-slate-800"
                        >
                          {multiUpgradePlan.selectedSteps.map((st) => (
                            <div
                              key={st.targetLevel}
                              className="px-2 py-1 text-[9px] font-mono text-slate-600 dark:text-slate-300 tabular-nums"
                            >
                              {t('civ.details.multiUpgradeStepRow', {
                                from: st.fromLevel,
                                to: st.targetLevel,
                                cost: formatCoins(st.cost, locale),
                                minutes: formatJobDurationMinutes(st.durationSeconds),
                                crew: st.crewRequired,
                              })}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-0.5 text-[10px] tabular-nums">
                    <div className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5 flex-wrap">
                      <span>
                        {t('civ.details.upgradeNext', {
                          level: upgradeEval.nextLevel ?? upgradeEval.currentLevel + 1,
                          cost: formattedUpgradeCost,
                        })}
                      </span>
                      {upgradeEval.discountRate > 0 && upgradeEval.baseCost > upgradeEval.cost && (
                        <>
                          <span
                            data-testid="upgrade-base-cost-strike"
                            className="line-through text-slate-400 dark:text-slate-500"
                          >
                            {formatCoins(upgradeEval.baseCost, locale)}
                          </span>
                          <span
                            data-testid="upgrade-discount-badge"
                            className="px-1 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-semibold"
                          >
                            {t('civ.details.upgradeDiscountBadge', {
                              rate: formatRewardAmount(upgradeEval.discountRate * 100),
                            })}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums flex items-center gap-1.5 flex-wrap">
                      <span>
                        {t('civ.details.upgradeDurationCrew', {
                          crew: nextUpgradeSpec.crew,
                          minutes: formatJobDurationMinutes(effectiveUpgradeDurationSeconds),
                        })}
                      </span>
                      {hasMasonUpgradeDiscount && (
                        <>
                          <span
                            data-testid="upgrade-base-duration-strike"
                            className="line-through text-slate-400 dark:text-slate-500"
                          >
                            {`${formatJobDurationMinutes(nextUpgradeSpec.durationSeconds)}m`}
                          </span>
                          <span
                            data-testid="upgrade-mason-discount-badge"
                            className="px-1 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-semibold"
                          >
                            {t('civ.details.masonDiscountBadge', {
                              rate: formatRewardAmount(
                                effectSummary.upgradeTimeReduction * 100
                              ),
                            })}
                          </span>
                        </>
                      )}
                    </div>
                    {upgradeEval.nextCoinBonusRate > upgradeEval.currentCoinBonusRate && (
                      <div className="text-emerald-700 dark:text-emerald-400 font-medium">
                        {t('civ.details.upgradeBonusPreview', {
                          current: formatRewardAmount(upgradeEval.currentCoinBonusRate * 100),
                          next: formatRewardAmount(upgradeEval.nextCoinBonusRate * 100),
                        })}
                      </div>
                    )}
                    {def?.lineEffects &&
                      def.lineEffects.length > 0 &&
                      upgradeEval.nextLevel !== null &&
                      def.lineEffects
                        .filter(
                          (eff) =>
                            eff.lane !== 'COIN_BONUS' && eff.lane !== 'VILLAGER_CAPACITY'
                        )
                        .map((eff) => {
                          const curVal = getLineTotalEffectAtLevel(eff, upgradeEval.currentLevel);
                          const nxtVal = getLineTotalEffectAtLevel(eff, upgradeEval.nextLevel!);
                          if (nxtVal <= curVal) return null;
                          if (eff.lane === 'ACTIVE_JOB_SLOTS') {
                            return (
                              <div
                                key={eff.lane}
                                className="text-indigo-700 dark:text-indigo-400 font-medium"
                              >
                                {t('civ.details.upgradeSlotsPreview', {
                                  current: Math.round(curVal),
                                  next: Math.round(nxtVal),
                                })}
                              </div>
                            );
                          }
                          if (eff.lane === 'ALL_JOB_TIME_REDUCTION') {
                            return (
                              <div
                                key={eff.lane}
                                className="text-indigo-700 dark:text-indigo-400 font-medium"
                              >
                                {t('civ.details.upgradeAllJobTimeLinePreview', {
                                  current: formatRewardAmount(curVal * 100),
                                  next: formatRewardAmount(nxtVal * 100),
                                })}
                              </div>
                            );
                          }
                          if (eff.lane === 'IRON_HEAVY_UPGRADE_DISCOUNT') {
                            return (
                              <div
                                key={eff.lane}
                                className="text-indigo-700 dark:text-indigo-400 font-medium"
                              >
                                {t('civ.details.upgradeIronHeavyLinePreview', {
                                  current: formatRewardAmount(curVal * 100),
                                  next: formatRewardAmount(nxtVal * 100),
                                })}
                              </div>
                            );
                          }
                          return (
                            <div
                              key={eff.lane}
                              className="text-indigo-700 dark:text-indigo-400 font-medium"
                            >
                              {`${getLocalizedEffectLabel(locale, eff.labelKey)}: ${t(
                                'civ.details.upgradeDiscountLinePreview',
                                {
                                  current: formatRewardAmount(curVal * 100),
                                  next: formatRewardAmount(nxtVal * 100),
                                }
                              )}`}
                            </div>
                          );
                        })}
                    {isCave &&
                      (!isUnifiedDwelling ||
                        (upgradeEval.nextLevel ?? upgradeEval.currentLevel + 1) <= 5) && (
                        <div
                          data-testid="cave-upgrade-capacity-preview"
                          className="text-indigo-700 dark:text-indigo-400 font-medium"
                        >
                          {t('civ.details.upgradeCaveCapacityPreview', {
                            current: caveCapacity,
                            next: getVillagerCapacityForEra(
                              {
                                level: upgradeEval.nextLevel ?? upgradeEval.currentLevel + 1,
                                definitionId: building.definitionId,
                              },
                              'STONE_AGE'
                            ),
                          })}
                        </div>
                      )}
                    {isLonghouse &&
                      (!isUnifiedDwelling ||
                        ((upgradeEval.nextLevel ?? upgradeEval.currentLevel + 1) >= 6 &&
                          (upgradeEval.nextLevel ?? upgradeEval.currentLevel + 1) <= 10)) && (
                        <div
                          data-testid="longhouse-upgrade-slots-preview"
                          className="text-indigo-700 dark:text-indigo-400 font-medium"
                        >
                          {t('civ.details.upgradeLonghousePreview', {
                            current: longhouseSlots,
                            next: getVillagerCapacityForEra(
                              {
                                level: upgradeEval.nextLevel ?? upgradeEval.currentLevel + 1,
                                definitionId: building.definitionId,
                              },
                              'BRONZE_AGE'
                            ),
                          })}
                        </div>
                      )}
                    {isIronHall &&
                      (!isUnifiedDwelling ||
                        ((upgradeEval.nextLevel ?? upgradeEval.currentLevel + 1) >= 11 &&
                          (upgradeEval.nextLevel ?? upgradeEval.currentLevel + 1) <= 15)) && (
                        <div
                          data-testid="iron-hall-upgrade-slots-preview"
                          className="text-indigo-700 dark:text-indigo-400 font-medium"
                        >
                          {t('civ.details.upgradeIronHallPreview', {
                            current: ironHallSlots,
                            next: getVillagerCapacityForEra(
                              {
                                level: upgradeEval.nextLevel ?? upgradeEval.currentLevel + 1,
                                definitionId: building.definitionId,
                              },
                              'IRON_AGE'
                            ),
                          })}
                        </div>
                      )}
                    {isClassicalHall &&
                      (upgradeEval.nextLevel ?? upgradeEval.currentLevel + 1) >= 16 &&
                      (upgradeEval.nextLevel ?? upgradeEval.currentLevel + 1) <= 22 && (
                        <div
                          data-testid="classical-hall-upgrade-slots-preview"
                          className="text-indigo-700 dark:text-indigo-400 font-medium"
                        >
                          {t('civ.details.upgradeClassicalHallPreview', {
                            current: classicalHallSlots,
                            next: getVillagerCapacityForEra(
                              {
                                level: upgradeEval.nextLevel ?? upgradeEval.currentLevel + 1,
                                definitionId: building.definitionId,
                              },
                              'CLASSICAL'
                            ),
                          })}
                        </div>
                      )}
                    {isMedievalHall &&
                      (upgradeEval.nextLevel ?? upgradeEval.currentLevel + 1) >= 23 &&
                      (upgradeEval.nextLevel ?? upgradeEval.currentLevel + 1) <= 30 && (
                        <div
                          data-testid="medieval-hall-upgrade-slots-preview"
                          className="text-indigo-700 dark:text-indigo-400 font-medium"
                        >
                          {t('civ.details.upgradeMedievalHallPreview', {
                            current: medievalHallSlots,
                            next: getVillagerCapacityForEra(
                              {
                                level: upgradeEval.nextLevel ?? upgradeEval.currentLevel + 1,
                                definitionId: building.definitionId,
                              },
                              'MEDIEVAL'
                            ),
                          })}
                        </div>
                      )}
                    {isRenaissanceHall &&
                      (upgradeEval.nextLevel ?? upgradeEval.currentLevel + 1) >= 31 && (
                        <div
                          data-testid="renaissance-hall-upgrade-slots-preview"
                          className="text-indigo-700 dark:text-indigo-400 font-medium"
                        >
                          {t('civ.details.upgradeRenaissanceHallPreview', {
                            current: renaissanceHallSlots,
                            next: getVillagerCapacityForEra(
                              {
                                level: upgradeEval.nextLevel ?? upgradeEval.currentLevel + 1,
                                definitionId: building.definitionId,
                              },
                              'RENAISSANCE'
                            ),
                          })}
                        </div>
                      )}
                    {upgradeEval.reason === 'PLAYER_LEVEL_REQUIRED' && (
                      <div className="text-amber-600 dark:text-amber-400 font-medium">
                        {t('civ.details.upgradeNeedLevel', {
                          required: upgradeEval.requiredPlayerLevel,
                        })}
                      </div>
                    )}
                    {upgradeEval.reason === 'NOT_ENOUGH_VILLAGERS' && (
                      <div className="text-amber-600 dark:text-amber-400 font-medium">
                        {t('civ.details.upgradeNeedVillagers', {
                          required: nextUpgradeSpec.crew,
                          current: totalCrew,
                        })}
                      </div>
                    )}
                    {upgradeEval.reason === 'INSUFFICIENT_COINS' &&
                      upgradeEval.shortfallCoins > 0 && (
                        <div className="text-rose-600 dark:text-rose-400 font-medium">
                          {t('civ.details.upgradeNeedCoins', {
                            shortfall: formatCoins(upgradeEval.shortfallCoins, locale),
                          })}
                        </div>
                      )}
                    {(() => {
                      const clampedUpgradeLanes = (def?.lineEffects ?? []).filter((eff) => {
                        const nxtVal =
                          upgradeEval.nextLevel !== null
                            ? getLineTotalEffectAtLevel(eff, upgradeEval.nextLevel)
                            : 0;
                        const curVal = getLineTotalEffectAtLevel(eff, upgradeEval.currentLevel);
                        if (nxtVal <= curVal) return false;
                        if (eff.lane === 'COIN_BONUS') return effectSummary.coinBonusClamped;
                        const detail: LaneCapDetail | undefined = effectSummary.lanes[eff.lane];
                        return Boolean(detail?.isClamped && detail.combinedCap !== null);
                      });
                      if (clampedUpgradeLanes.length === 0) return null;
                      return (
                        <div
                          data-testid="upgrade-clamp-warning"
                          className="mt-1 px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/80 text-[10px] font-medium text-amber-800 dark:text-amber-200 flex items-start gap-1 tabular-nums"
                        >
                          <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                          <div className="space-y-0.5">
                            {clampedUpgradeLanes.map((eff) => {
                              const laneName = getLocalizedEffectLabel(locale, eff.labelKey);
                              const capStr =
                                eff.lane === 'COIN_BONUS'
                                  ? `+${formatRewardAmount(effectSummary.coinBonusCap * 100)}%`
                                  : `-${formatRewardAmount(
                                      (effectSummary.lanes[eff.lane]?.combinedCap ?? 0) * 100
                                    )}%`;
                              return (
                                <div key={eff.lane}>
                                  {t('civ.details.upgradeClampWarning', {
                                    lane: laneName,
                                    cap: capStr,
                                  })}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              {!confirmMultiUpgrade && (
                <button
                  type="button"
                  data-testid="building-upgrade-btn"
                  disabled={!canTriggerUpgrade}
                  onClick={handleUpgradeClick}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    canTriggerUpgrade
                      ? 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
                  }`}
                >
                  <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{upgradeBtnLabel}</span>
                </button>
              )}
            </div>

            {confirmMultiUpgrade && isMultiStepMode && multiUpgradePlan && (
              <div
                data-testid="multi-upgrade-confirm-box"
                className="p-2.5 rounded-lg bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-300 dark:border-indigo-700 space-y-2 text-[10px]"
              >
                <div className="font-semibold text-indigo-900 dark:text-indigo-100">
                  {t('civ.details.multiUpgradeConfirmTitle', {
                    steps: multiUpgradePlan.stepsCount,
                    from: multiUpgradePlan.fromLevel,
                    target: multiUpgradePlan.selectedTargetLevel,
                  })}
                </div>
                <p className="text-slate-600 dark:text-slate-300 leading-snug">
                  {t('civ.details.multiUpgradeConfirmBody', {
                    cost: formatCoins(multiUpgradePlan.totalCost, locale),
                    steps: multiUpgradePlan.stepsCount,
                    minutes: formatJobDurationMinutes(multiUpgradePlan.totalDurationSeconds),
                  })}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-testid="cancel-multi-upgrade-btn"
                    disabled={isAnyBusy}
                    onClick={() => setConfirmMultiUpgrade(false)}
                    className="py-1.5 px-2 text-[10px] font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
                  >
                    {t('civ.details.cancelBtn')}
                  </button>
                  <button
                    type="button"
                    data-testid="confirm-multi-upgrade-btn"
                    disabled={!canTriggerUpgrade}
                    onClick={() => void handleConfirmMultiUpgrade()}
                    className="py-1.5 px-2 text-[10px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-md cursor-pointer disabled:opacity-50 tabular-nums"
                  >
                    {isUpgradeBusy
                      ? t('civ.details.upgradingBtn')
                      : t('civ.details.multiUpgradeConfirmPayBtn', {
                          cost: formatCoins(multiUpgradePlan.totalCost, locale),
                        })}
                  </button>
                </div>
              </div>
            )}

            {showUpgradeSuccess && (
              <div
                data-testid="building-upgrade-success"
                className={`flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 ${
                  reducedMotion ? '' : 'animate-pulse'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {showMultiQueuedSuccess && upgradeSuccessRange
                    ? t('civ.details.multiUpgradeQueuedSuccess', {
                        steps:
                          upgradeSuccessRange.targetLevel - upgradeSuccessRange.fromLevel,
                        from: upgradeSuccessRange.fromLevel,
                        target: upgradeSuccessRange.targetLevel,
                      })
                    : t('civ.details.upgradeSuccess', { level: building.level })}
                </span>
              </div>
            )}

            {upgradeError && (
              <div
                role="alert"
                data-testid="building-upgrade-error"
                className="flex items-start gap-1.5 text-[10px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg px-2 py-1"
              >
                <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                <span>
                  {localizeErrorMessage(
                    locale,
                    upgradeError.message,
                    upgradeError.code,
                    upgradeError.params
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Demolish Action */}
          {!placeJob && (
            <div className="pt-1 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
              {isUnifiedDwelling &&
                !canDemolish &&
                blockingVillagerCountForDemolish > 0 && (
                  <div
                    data-testid="demolish-blocked-dwelling-hint"
                    className="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg px-2 py-1"
                  >
                    {t('civ.details.demolishBlockedDwellingAll', {
                      count: blockingVillagerCountForDemolish,
                    })}
                  </div>
                )}
              {stoneBlocksDemolish && (
                <div
                  data-testid="demolish-blocked-villagers-hint"
                  className="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg px-2 py-1"
                >
                  {t('civ.details.demolishBlockedVillagers', { count: currentVillagerCount })}
                </div>
              )}
              {bronzeBlocksDemolish && (
                <div
                  data-testid="demolish-blocked-bronze-villagers-hint"
                  className="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg px-2 py-1"
                >
                  {t('civ.details.demolishBlockedLonghouse', { count: currentBronzeCount })}
                </div>
              )}
              {ironBlocksDemolish && (
                <div
                  data-testid="demolish-blocked-iron-villagers-hint"
                  className="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg px-2 py-1"
                >
                  {t('civ.details.demolishBlockedIronHall', { count: currentIronCount })}
                </div>
              )}
              {classicalBlocksDemolish && (
                <div
                  data-testid="demolish-blocked-classical-villagers-hint"
                  className="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg px-2 py-1"
                >
                  {t('civ.details.demolishBlockedClassicalHall', {
                    count: currentClassicalCount,
                  })}
                </div>
              )}
              {medievalBlocksDemolish && (
                <div
                  data-testid="demolish-blocked-medieval-villagers-hint"
                  className="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg px-2 py-1"
                >
                  {t('civ.details.demolishBlockedMedievalHall', {
                    count: currentMedievalCount,
                  })}
                </div>
              )}
              {renaissanceBlocksDemolish && (
                <div
                  data-testid="demolish-blocked-renaissance-villagers-hint"
                  className="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg px-2 py-1"
                >
                  {t('civ.details.demolishBlockedRenaissanceHall', {
                    count: currentRenaissanceCount,
                  })}
                </div>
              )}
              {!confirmDemolish ? (
                <button
                  type="button"
                  data-testid="building-demolish-btn"
                  disabled={isAnyBusy || !canDemolish}
                  onClick={() => {
                    if (!canDemolish) return;
                    setConfirmDemolish(true);
                  }}
                  className="w-full py-2 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 rounded-xl transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('civ.details.demolishBtn')}</span>
                </button>
              ) : (
                <div className="space-y-2 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60">
                  <div className="flex items-start gap-1.5 text-[11px] text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      {t('civ.details.demolishWarning', {
                        name,
                        refund: formatCoins(demolishRefund, locale),
                      })}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isAnyBusy}
                      onClick={() => setConfirmDemolish(false)}
                      className="py-1.5 px-3 text-[11px] font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                    >
                      {t('civ.details.cancelBtn')}
                    </button>
                    <button
                      type="button"
                      disabled={isAnyBusy || !canDemolish}
                      onClick={() => {
                        if (!canDemolish) return;
                        void onRemove(building.id);
                      }}
                      className="py-1.5 px-3 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isAnyBusy ? t('civ.details.removingBtn') : t('civ.details.confirmDemolishBtn')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
