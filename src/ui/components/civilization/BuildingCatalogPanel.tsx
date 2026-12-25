import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Flame,
  Sparkles,
  BookOpen,
  Award,
  Compass,
  Archive,
  Lock,
  Coins,
  Hammer,
  Hexagon,
  Eye,
  Home,
  ScrollText,
  Landmark,
  Store,
  Sprout,
  Warehouse,
  Droplets,
  Cog,
  Pickaxe,
  Ship,
  Shield,
  Wind,
  Castle,
  AlertTriangle,
  Package,
  Minus,
  Plus,
  ShoppingBag,
  Printer,
} from 'lucide-react';
import {
  BuildingCategory,
  BuildingDefinition,
  BuildingInstance,
  CivilizationEra,
  InventoryItemStack,
  PATH_ITEM_ID,
  isEraUnlocked,
} from '../../../core/civilization/buildingTypes.ts';
import { getInventoryCountByDefinition } from '../../../core/civilization/civilizationState.ts';
import { getPathUnitCost, isPathEraUnlocked } from '../../../core/civilization/pathPricing.ts';
import { EraAdvanceStatusResponseData } from '../../../types/messages.ts';
import {
  MAX_PATH_PURCHASE_BATCH_SIZE,
  MAX_PURCHASE_BATCH_SIZE,
  getOwnershipLimitCheck,
} from '../../../core/civilization/inventoryAndShop.ts';
import {
  calculateGrossPlacementCost,
  getAllBuildingDefinitions,
  getLineTotalEffectAtLevel,
} from '../../../core/civilization/buildingCatalog.ts';
import {
  canPlaceAnotherBuildingOfCategory,
  evaluateBuildingUnlockRequirements,
  isBuildingDefinitionUpgradeable,
} from '../../../core/civilization/buildingUpgrade.ts';
import { MIN_CONSTRUCTION_DURATION_SECONDS } from '../../../core/civilization/constants.ts';
import { LaneCapDetail, getCivilizationEffectSummary } from '../../../core/civilization/civilizationBonusHelper.ts';
import { getEffectiveMaxLevel } from '../../../core/civilization/eraRules.ts';
import { ConstructionJob, getEraMatchedPlaceJobSpec } from '../../../core/civilization/jobs.ts';
import {
  VILLAGE_CAVE_DEFINITION_ID,
  Villager,
  VillagerLifecycleTimestamps,
} from '../../../core/civilization/villager.ts';
import {
  applyCostDiscount,
  applyDurationDiscount,
} from '../../../core/civilization/villagerBuffs.ts';
import { PixelSprite, VillagerRole, getBuildingSprite } from './spriteRegistry.ts';
import { getPathSpriteMatrix } from './pathSprites.ts';
import { formatJobDurationMinutes } from './jobProjection.ts';
import { useTranslation } from '../../../i18n/I18nContext.tsx';
import { formatCoins, formatRewardAmount } from '../../utils/formatters.ts';
import { SupportedLocale, TranslationKey } from '../../../i18n/types.ts';
import {
  getLocalizedBuildingDescription,
  getLocalizedBuildingName,
  getLocalizedEffectLabel,
  getLocalizedEraName,
  getLocalizedVillagerRoleName,
} from '../../utils/buildingI18n.ts';
import {
  BRONZE_HOUSING_FEATURE_ID,
  CLASSICAL_CONSISTENCY_STAT_ID,
  ERA_PRODUCTIVITY_STAT_ID,
  IRON_HOUSING_FEATURE_ID,
  IRON_MASTERY_STAT_ID,
  MEDIEVAL_ROI_STAT_ID,
} from '../../utils/focusStatUnlock.ts';

export interface BuildingCatalogPanelProps {
  isOpen: boolean;
  onClose: () => void;
  playerLevel: number;
  playerCoins: number;
  lifetimeFocusMinutes: number;
  currentEra?: CivilizationEra;
  placedBuildings?: readonly BuildingInstance[];
  placedJobs?: readonly ConstructionJob[];
  villagers?: readonly { role: string; era?: CivilizationEra }[];
  founderRole?: string | null;
  founderRetired?: boolean | null;
  founderLifecycle?: VillagerLifecycleTimestamps | null;
  totalCrew?: number;
  initialEraTab?: CatalogEraTab;
  inventory?: readonly InventoryItemStack[];
  eraAdvanceStatus?: EraAdvanceStatusResponseData | null;
  onSelectBuilding?: (def: BuildingDefinition) => void;
  onPurchaseBuilding?: (def: BuildingDefinition, quantity: number) => Promise<boolean> | boolean;
  onPurchasePath?: (quantity: number) => Promise<boolean> | boolean;
  onPlaceFromInventory?: (def: BuildingDefinition) => void;
  onPlacePathFromInventory?: () => void;
  isPurchasing?: boolean;
  onPurchaseBannerVisibleChange?: (visible: boolean) => void;
}

type CategoryFilter = 'ALL' | BuildingCategory;
export type CatalogEraTab =
  | 'STONE_AGE'
  | 'BRONZE_AGE'
  | 'IRON_AGE'
  | 'CLASSICAL'
  | 'MEDIEVAL'
  | 'RENAISSANCE'
  | 'INDUSTRIAL';

const FILTER_TABS: readonly { id: CategoryFilter; labelKey: TranslationKey }[] = [
  { id: 'ALL', labelKey: 'civ.catalog.filter.all' },
  { id: 'DECORATIVE', labelKey: 'civ.catalog.filter.decor' },
  { id: 'FOCUS_SUPPORT', labelKey: 'civ.catalog.filter.focusSupport' },
  { id: 'ECONOMY_EFFECT', labelKey: 'civ.catalog.filter.economy' },
];

const CATEGORY_LABEL_KEYS: Record<BuildingCategory, TranslationKey> = {
  DECORATIVE: 'civ.catalog.category.DECORATIVE',
  FOCUS_SUPPORT: 'civ.catalog.category.FOCUS_SUPPORT',
  ECONOMY_EFFECT: 'civ.catalog.category.ECONOMY_EFFECT',
};

export function renderBuildingIcon(iconIdentifier: string, className = 'w-4 h-4'): React.ReactNode {
  switch (iconIdentifier) {
    case 'flame':
      return <Flame className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'book-open':
      return <BookOpen className={className} />;
    case 'award':
      return <Award className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'archive':
      return <Archive className={className} />;
    case 'hexagon':
      return <Hexagon className={className} />;
    case 'eye':
      return <Eye className={className} />;
    case 'home':
      return <Home className={className} />;
    case 'scroll':
      return <ScrollText className={className} />;
    case 'landmark':
      return <Landmark className={className} />;
    case 'store':
      return <Store className={className} />;
    case 'sprout':
      return <Sprout className={className} />;
    case 'warehouse':
      return <Warehouse className={className} />;
    case 'droplets':
      return <Droplets className={className} />;
    case 'cog':
      return <Cog className={className} />;
    case 'pickaxe':
      return <Pickaxe className={className} />;
    case 'ship':
      return <Ship className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'wind':
      return <Wind className={className} />;
    case 'castle':
      return <Castle className={className} />;
    case 'printer':
      return <Printer className={className} />;
    case 'hammer':
    default:
      return <Hammer className={className} />;
  }
}

function getEffectSummary(
  def: BuildingDefinition,
  locale: SupportedLocale,
  t: ReturnType<typeof useTranslation>['t'],
  level = 1
): string {
  if (Array.isArray(def.lineEffects) && def.lineEffects.length > 0) {
    const laneParts = def.lineEffects.map((eff) => {
      const lvVal = getLineTotalEffectAtLevel(eff, level);
      const label = getLocalizedEffectLabel(locale, eff.labelKey);
      if (eff.lane === 'VILLAGER_CAPACITY') {
        return `${label} +${Math.round(lvVal)}`;
      }
      if (eff.lane === 'ACTIVE_JOB_SLOTS') {
        return `${label} +${Math.round(lvVal)}`;
      }
      if (eff.lane === 'COIN_BONUS') {
        return `${label} +${formatRewardAmount(lvVal * 100)}%`;
      }
      return `${label} -${formatRewardAmount(lvVal * 100)}%`;
    });
    if (Array.isArray(def.functionalUnlocks) && def.functionalUnlocks.length > 0) {
      for (const unlock of def.functionalUnlocks) {
        if (unlock.level <= level) {
          if (unlock.unlockId === ERA_PRODUCTIVITY_STAT_ID) {
            laneParts.push(t('civ.catalog.effect.eraProductivity'));
          } else if (unlock.unlockId === IRON_MASTERY_STAT_ID) {
            laneParts.push(t('civ.catalog.effect.ironMastery'));
          } else if (unlock.unlockId === CLASSICAL_CONSISTENCY_STAT_ID) {
            laneParts.push(t('civ.catalog.effect.classicalConsistencyStat'));
          } else if (unlock.unlockId === MEDIEVAL_ROI_STAT_ID) {
            laneParts.push(t('civ.catalog.effect.medievalRoiStat'));
          } else {
            laneParts.push(t('civ.catalog.effect.streakInsights'));
          }
        }
      }
    }
    return laneParts.join(' · ');
  }

  if (def.effects.length === 0) {
    return t('civ.catalog.effect.decor');
  }
  const parts = def.effects.map((eff) => {
    if (eff.type === 'COIN_BONUS') {
      return t('civ.catalog.effect.coinBonus', { rate: formatRewardAmount(eff.rate * 100) });
    }
    if (eff.type === 'FOCUS_FEATURE_UNLOCK') {
      if (eff.featureId === BRONZE_HOUSING_FEATURE_ID) {
        return t('civ.catalog.effect.longhouseHousing');
      }
      if (eff.featureId === IRON_HOUSING_FEATURE_ID) {
        return t('civ.catalog.effect.ironHousing');
      }
      return t('civ.catalog.effect.streakInsights');
    }
    if (eff.statId === ERA_PRODUCTIVITY_STAT_ID) {
      return t('civ.catalog.effect.eraProductivity');
    }
    if (eff.statId === IRON_MASTERY_STAT_ID) {
      return t('civ.catalog.effect.ironMastery');
    }
    return t('civ.catalog.effect.streakInsights');
  });
  if (def.id === VILLAGE_CAVE_DEFINITION_ID) {
    parts.unshift(t('civ.catalog.effect.caveCapacity'));
  }
  return parts.join(' · ');
}

export const BuildingCatalogPanel: React.FC<BuildingCatalogPanelProps> = ({
  isOpen,
  onClose,
  playerLevel,
  playerCoins,
  lifetimeFocusMinutes,
  currentEra = 'STONE_AGE',
  placedBuildings = [],
  placedJobs = [],
  villagers = [],
  founderRole = null,
  founderRetired = false,
  founderLifecycle = null,
  totalCrew,
  initialEraTab,
  inventory = [],
  eraAdvanceStatus = null,
  onSelectBuilding,
  onPurchaseBuilding,
  onPurchasePath,
  onPlaceFromInventory,
  onPlacePathFromInventory,
  isPurchasing = false,
  onPurchaseBannerVisibleChange,
}) => {
  const { locale, t } = useTranslation();
  const isShopMode = typeof onPurchaseBuilding === 'function' || typeof onPurchasePath === 'function';
  const isBronzeUnlocked = isEraUnlocked(currentEra, 'BRONZE_AGE');
  const isIronUnlocked = isEraUnlocked(currentEra, 'IRON_AGE');
  const isClassicalUnlocked = isEraUnlocked(currentEra, 'CLASSICAL');
  const isMedievalUnlocked = isEraUnlocked(currentEra, 'MEDIEVAL');
  const isRenaissanceUnlocked = isEraUnlocked(currentEra, 'RENAISSANCE');
  const isIndustrialUnlocked = isEraUnlocked(currentEra, 'INDUSTRIAL');
  const [activeFilter, setActiveFilter] = useState<CategoryFilter>('ALL');
  const [quantitiesByDef, setQuantitiesByDef] = useState<Record<string, number>>({});
  const [purchaseBanner, setPurchaseBanner] = useState<
    | { kind: 'building'; def: BuildingDefinition; quantity: number }
    | { kind: 'path'; quantity: number }
    | null
  >(null);
  const [selectedEra, setSelectedEra] = useState<CatalogEraTab>(() =>
    initialEraTab ??
    (isIndustrialUnlocked
      ? 'INDUSTRIAL'
      : isRenaissanceUnlocked
      ? 'RENAISSANCE'
      : isMedievalUnlocked
      ? 'MEDIEVAL'
      : isClassicalUnlocked
      ? 'CLASSICAL'
      : isIronUnlocked
      ? 'IRON_AGE'
      : isBronzeUnlocked
      ? 'BRONZE_AGE'
      : 'STONE_AGE')
  );
  const prevBronzeUnlockedRef = useRef<boolean>(isBronzeUnlocked);
  const prevIronUnlockedRef = useRef<boolean>(isIronUnlocked);
  const prevClassicalUnlockedRef = useRef<boolean>(isClassicalUnlocked);
  const prevMedievalUnlockedRef = useRef<boolean>(isMedievalUnlocked);
  const prevRenaissanceUnlockedRef = useRef<boolean>(isRenaissanceUnlocked);
  const prevIndustrialUnlockedRef = useRef<boolean>(isIndustrialUnlocked);

  useEffect(() => {
    if (!isOpen) {
      setPurchaseBanner(null);
      setQuantitiesByDef({});
    }
  }, [isOpen]);

  useEffect(() => {
    onPurchaseBannerVisibleChange?.(Boolean(isOpen && purchaseBanner));
  }, [isOpen, purchaseBanner, onPurchaseBannerVisibleChange]);

  useEffect(() => {
    if (!isBronzeUnlocked) {
      setSelectedEra('STONE_AGE');
    } else if (!prevIndustrialUnlockedRef.current && isIndustrialUnlocked) {
      setSelectedEra('INDUSTRIAL');
    } else if (!isIndustrialUnlocked && selectedEra === 'INDUSTRIAL') {
      setSelectedEra(
        isRenaissanceUnlocked
          ? 'RENAISSANCE'
          : isMedievalUnlocked
          ? 'MEDIEVAL'
          : isClassicalUnlocked
          ? 'CLASSICAL'
          : isIronUnlocked
          ? 'IRON_AGE'
          : 'BRONZE_AGE'
      );
    } else if (!prevRenaissanceUnlockedRef.current && isRenaissanceUnlocked) {
      setSelectedEra('RENAISSANCE');
    } else if (!isRenaissanceUnlocked && selectedEra === 'RENAISSANCE') {
      setSelectedEra(
        isMedievalUnlocked
          ? 'MEDIEVAL'
          : isClassicalUnlocked
          ? 'CLASSICAL'
          : isIronUnlocked
          ? 'IRON_AGE'
          : 'BRONZE_AGE'
      );
    } else if (!prevMedievalUnlockedRef.current && isMedievalUnlocked) {
      setSelectedEra('MEDIEVAL');
    } else if (!isMedievalUnlocked && selectedEra === 'MEDIEVAL') {
      setSelectedEra(
        isClassicalUnlocked ? 'CLASSICAL' : isIronUnlocked ? 'IRON_AGE' : 'BRONZE_AGE'
      );
    } else if (!prevClassicalUnlockedRef.current && isClassicalUnlocked) {
      setSelectedEra('CLASSICAL');
    } else if (!isClassicalUnlocked && selectedEra === 'CLASSICAL') {
      setSelectedEra(isIronUnlocked ? 'IRON_AGE' : 'BRONZE_AGE');
    } else if (!prevIronUnlockedRef.current && isIronUnlocked) {
      setSelectedEra('IRON_AGE');
    } else if (!isIronUnlocked && selectedEra === 'IRON_AGE') {
      setSelectedEra('BRONZE_AGE');
    } else if (!prevBronzeUnlockedRef.current && isBronzeUnlocked) {
      setSelectedEra('BRONZE_AGE');
    }
    prevBronzeUnlockedRef.current = isBronzeUnlocked;
    prevIronUnlockedRef.current = isIronUnlocked;
    prevClassicalUnlockedRef.current = isClassicalUnlocked;
    prevMedievalUnlockedRef.current = isMedievalUnlocked;
    prevRenaissanceUnlockedRef.current = isRenaissanceUnlocked;
    prevIndustrialUnlockedRef.current = isIndustrialUnlocked;
  }, [
    isBronzeUnlocked,
    isIronUnlocked,
    isClassicalUnlocked,
    isMedievalUnlocked,
    isRenaissanceUnlocked,
    isIndustrialUnlocked,
    selectedEra,
  ]);

  if (!isOpen) return null;

  const effectSummary = getCivilizationEffectSummary({
    era: currentEra,
    buildings: placedBuildings,
    villagers: villagers as readonly Villager[],
    jobs: placedJobs,
    founderRole: founderRole as VillagerRole | null | undefined,
    founderRetired: Boolean(founderRetired),
    founderLifecycle,
    completedFocusMinutes: lifetimeFocusMinutes,
  });
  const effectiveEraTab: CatalogEraTab = !isBronzeUnlocked
    ? 'STONE_AGE'
    : !isIronUnlocked &&
      (selectedEra === 'IRON_AGE' ||
        selectedEra === 'CLASSICAL' ||
        selectedEra === 'MEDIEVAL' ||
        selectedEra === 'RENAISSANCE' ||
        selectedEra === 'INDUSTRIAL')
    ? 'BRONZE_AGE'
    : !isClassicalUnlocked &&
      (selectedEra === 'CLASSICAL' ||
        selectedEra === 'MEDIEVAL' ||
        selectedEra === 'RENAISSANCE' ||
        selectedEra === 'INDUSTRIAL')
    ? 'IRON_AGE'
    : !isMedievalUnlocked &&
      (selectedEra === 'MEDIEVAL' ||
        selectedEra === 'RENAISSANCE' ||
        selectedEra === 'INDUSTRIAL')
    ? 'CLASSICAL'
    : !isRenaissanceUnlocked &&
      (selectedEra === 'RENAISSANCE' || selectedEra === 'INDUSTRIAL')
    ? 'MEDIEVAL'
    : !isIndustrialUnlocked && selectedEra === 'INDUSTRIAL'
    ? 'RENAISSANCE'
    : selectedEra;
  const visibleEraTabs: readonly CatalogEraTab[] = isIndustrialUnlocked
    ? (['STONE_AGE', 'BRONZE_AGE', 'IRON_AGE', 'CLASSICAL', 'MEDIEVAL', 'RENAISSANCE', 'INDUSTRIAL'] as const)
    : isRenaissanceUnlocked
    ? (['STONE_AGE', 'BRONZE_AGE', 'IRON_AGE', 'CLASSICAL', 'MEDIEVAL', 'RENAISSANCE'] as const)
    : isMedievalUnlocked
    ? (['STONE_AGE', 'BRONZE_AGE', 'IRON_AGE', 'CLASSICAL', 'MEDIEVAL'] as const)
    : isClassicalUnlocked
    ? (['STONE_AGE', 'BRONZE_AGE', 'IRON_AGE', 'CLASSICAL'] as const)
    : isIronUnlocked
    ? (['STONE_AGE', 'BRONZE_AGE', 'IRON_AGE'] as const)
    : (['STONE_AGE', 'BRONZE_AGE'] as const);
  const allBuildings = getAllBuildingDefinitions();
  const eraBuildings = allBuildings.filter((b) => b.era === effectiveEraTab);
  const filteredBuildings =
    activeFilter === 'ALL'
      ? eraBuildings
      : eraBuildings.filter((b) => b.category === activeFilter);

  const focusMinutesGateMet =
    eraAdvanceStatus?.checks.find((c) => c.id === 'total_focus_minutes')?.met ?? false;
  const showEraFeeWarning =
    isShopMode &&
    Boolean(eraAdvanceStatus?.nextEra) &&
    (eraAdvanceStatus?.feeCoins ?? 0) > 0 &&
    focusMinutesGateMet &&
    playerCoins < (eraAdvanceStatus?.feeCoins ?? 0);
  const eraFeeGap = showEraFeeWarning
    ? Math.max(0, (eraAdvanceStatus?.feeCoins ?? 0) - playerCoins)
    : 0;
  const nextEraDisplayName =
    eraAdvanceStatus?.nextEra ? getLocalizedEraName(locale, eraAdvanceStatus.nextEra) : '';

  const updateDefQty = (defId: string, nextQty: number, maxQty: number) => {
    const clamped = Math.max(1, Math.min(maxQty, Math.floor(nextQty)));
    setQuantitiesByDef((prev) => ({ ...prev, [defId]: clamped }));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="building-catalog-title"
      onClick={onClose}
      className="absolute inset-0 z-30 flex flex-col justify-end bg-black/50 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 rounded-t-2xl shadow-2xl flex flex-col max-h-[88%] overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div>
            <h2
              id="building-catalog-title"
              className="text-sm font-bold text-slate-900 dark:text-slate-100"
            >
              {isShopMode ? t('civ.catalog.shopTitle') : t('civ.catalog.title')}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {t('civ.catalog.summary', {
                level: playerLevel,
                coins: formatCoins(playerCoins, locale),
                minutes: lifetimeFocusMinutes,
              })}
            </p>
          </div>

          <button
            type="button"
            data-testid="shop-close-btn"
            data-tutorial-target="shop-close-btn"
            aria-label={t('civ.catalog.closeAria')}
            onClick={onClose}
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Era Tabs (shown only when Bronze Age is unlocked) & Category Filter Tabs */}
        <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 shrink-0 space-y-1.5">
          {isBronzeUnlocked && (
            <div
              data-testid="catalog-era-tabs"
              className={`grid ${
                isIndustrialUnlocked
                  ? 'grid-cols-7'
                  : isRenaissanceUnlocked
                  ? 'grid-cols-6'
                  : isMedievalUnlocked
                  ? 'grid-cols-5'
                  : isClassicalUnlocked
                  ? 'grid-cols-4'
                  : isIronUnlocked
                  ? 'grid-cols-3'
                  : 'grid-cols-2'
              } gap-1 p-1 bg-amber-100/60 dark:bg-amber-950/40 rounded-lg overflow-x-auto`}
            >
              {visibleEraTabs.map((eraTab) => (
                <button
                  key={eraTab}
                  type="button"
                  data-testid={`catalog-era-tab-${eraTab}`}
                  onClick={() => setSelectedEra(eraTab)}
                  className={`py-1 px-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                    effectiveEraTab === eraTab
                      ? 'bg-white dark:bg-slate-800 text-amber-800 dark:text-amber-200 shadow-2xs'
                      : 'text-amber-900/70 dark:text-amber-300/70 hover:text-amber-900 dark:hover:text-amber-200'
                  }`}
                >
                  {eraTab === 'STONE_AGE'
                    ? t('civ.catalog.era.STONE_AGE')
                    : eraTab === 'BRONZE_AGE'
                    ? t('civ.catalog.era.BRONZE_AGE')
                    : eraTab === 'IRON_AGE'
                    ? t('civ.catalog.era.IRON_AGE')
                    : eraTab === 'CLASSICAL'
                    ? t('civ.catalog.era.CLASSICAL')
                    : eraTab === 'MEDIEVAL'
                    ? t('civ.catalog.era.MEDIEVAL')
                    : eraTab === 'RENAISSANCE'
                    ? t('civ.catalog.era.RENAISSANCE')
                    : t('civ.catalog.era.INDUSTRIAL')}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFilter(tab.id)}
                className={`py-1 px-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                  activeFilter === tab.id
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {t(tab.labelKey)}
              </button>
            ))}
          </div>

          {showEraFeeWarning && (
            <div
              data-testid="shop-era-fee-warning"
              className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/80 text-[10px] font-medium text-amber-800 dark:text-amber-200 flex items-center gap-1.5"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                {t('civ.catalog.eraFeeWarning', {
                  gap: formatCoins(eraFeeGap, locale),
                  era: nextEraDisplayName,
                  current: formatCoins(playerCoins, locale),
                  required: formatCoins(eraAdvanceStatus?.feeCoins ?? 0, locale),
                })}
              </span>
            </div>
          )}

          {purchaseBanner && (
            <div
              data-testid="shop-purchase-banner"
              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/80 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                <ShoppingBag className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span className="truncate">
                  {t('civ.catalog.purchaseSuccessBanner', {
                    qty: purchaseBanner.quantity,
                    name:
                      purchaseBanner.kind === 'path'
                        ? t('civ.catalog.path.name')
                        : getLocalizedBuildingName(
                            locale,
                            purchaseBanner.def,
                            purchaseBanner.def.name
                          ),
                  })}
                </span>
              </span>
              {(purchaseBanner.kind === 'path'
                ? onPlacePathFromInventory
                : onPlaceFromInventory) && (
                <button
                  type="button"
                  data-testid="shop-banner-place-now-btn"
                  data-tutorial-target="shop-banner-place-now-btn"
                  onClick={() => {
                    const currentBanner = purchaseBanner;
                    setPurchaseBanner(null);
                    if (currentBanner.kind === 'path') {
                      onPlacePathFromInventory?.();
                    } else {
                      onPlaceFromInventory?.(currentBanner.def);
                    }
                  }}
                  className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t('civ.catalog.placeNowArrowBtn')}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Building List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {isShopMode &&
            (activeFilter === 'ALL' || activeFilter === 'DECORATIVE') &&
            (() => {
              const pathUnlocked = isPathEraUnlocked(currentEra);
              const pathUnitCost = getPathUnitCost(currentEra);
              const pathDisplayUnitCost = pathUnlocked
                ? pathUnitCost
                : getPathUnitCost('BRONZE_AGE');
              const pathOwnedCount = getInventoryCountByDefinition(inventory, PATH_ITEM_ID);
              const pathQty = Math.max(
                1,
                Math.min(MAX_PATH_PURCHASE_BATCH_SIZE, quantitiesByDef[PATH_ITEM_ID] ?? 1)
              );
              const pathTotalCost = pathDisplayUnitCost * pathQty;
              const pathInsufficientCoins = pathUnlocked && playerCoins < pathTotalCost;
              const canBuyPath = pathUnlocked && !pathInsufficientCoins && !isPurchasing;
              const pathPreviewSprite = getPathSpriteMatrix(
                pathUnlocked ? currentEra : 'BRONZE_AGE',
                10
              );
              const pathBuyLabel = !pathUnlocked
                ? t('civ.catalog.path.lockedStone')
                : isPurchasing
                ? t('civ.catalog.buyingBtn')
                : pathInsufficientCoins
                ? t('civ.catalog.needCoins', { cost: formatCoins(pathTotalCost, locale) })
                : t('civ.catalog.buyBtn', {
                    qty: pathQty,
                    cost: formatCoins(pathTotalCost, locale),
                  });

              return (
                <div
                  key={PATH_ITEM_ID}
                  data-testid="catalog-card-path"
                  className={`p-3 rounded-xl border transition-colors ${
                    !pathUnlocked
                      ? 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-800'
                      : 'bg-white dark:bg-slate-800/70 border-amber-200/80 dark:border-amber-700/60'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <div className="w-11 h-11 rounded-lg border flex items-center justify-center shrink-0 overflow-hidden bg-[#84c669]/25 dark:bg-slate-800 border-[#65a556]/40 dark:border-slate-700">
                      <PixelSprite sprite={pathPreviewSprite} width={32} height={32} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {t('civ.catalog.path.name')}
                          </h3>
                          {pathUnlocked && (
                            <span className="px-1 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 text-[9px] font-semibold text-amber-800 dark:text-amber-300 shrink-0">
                              {t('civ.catalog.path.eraTag', {
                                era: getLocalizedEraName(locale, currentEra),
                              })}
                            </span>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums whitespace-nowrap shrink-0">
                          <Coins className="w-3 h-3 text-amber-500 shrink-0" />
                          <span>{formatCoins(pathDisplayUnitCost, locale)}</span>
                        </span>
                      </div>

                      <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                        <span>{t('civ.catalog.category.DECORATIVE')}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">1×1</span>
                        <span aria-hidden="true">·</span>
                        <span>{t('civ.catalog.instantBuild')}</span>
                        {pathOwnedCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              data-testid="shop-inventory-badge-path"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/70 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 tabular-nums"
                            >
                              <Package className="w-2.5 h-2.5 shrink-0" />
                              <span>{t('civ.catalog.inventoryBadge', { count: pathOwnedCount })}</span>
                            </span>
                          </>
                        )}
                      </div>

                      <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                        {t('civ.catalog.path.description')}
                      </p>

                      <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          {t('civ.catalog.path.effect')}
                        </span>

                        <div className="flex flex-wrap items-center justify-end gap-1.5 ml-auto">
                          {pathUnlocked && (
                            <div
                              data-testid="shop-qty-stepper-path"
                              className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 overflow-hidden"
                            >
                              <button
                                type="button"
                                aria-label={t('civ.catalog.qtyDecreaseAria')}
                                data-testid="shop-qty-dec-path"
                                disabled={pathQty <= 1 || isPurchasing}
                                onClick={() =>
                                  updateDefQty(
                                    PATH_ITEM_ID,
                                    pathQty - 1,
                                    MAX_PATH_PURCHASE_BATCH_SIZE
                                  )
                                }
                                className="px-1.5 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <Minus className="w-2.5 h-2.5" />
                              </button>
                              <span
                                data-testid="shop-qty-value-path"
                                className="px-1.5 text-[11px] font-semibold tabular-nums text-slate-800 dark:text-slate-100 min-w-[22px] text-center"
                              >
                                {pathQty}
                              </span>
                              <button
                                type="button"
                                aria-label={t('civ.catalog.qtyIncreaseAria')}
                                data-testid="shop-qty-inc-path"
                                disabled={pathQty >= MAX_PATH_PURCHASE_BATCH_SIZE || isPurchasing}
                                onClick={() =>
                                  updateDefQty(
                                    PATH_ITEM_ID,
                                    pathQty + 1,
                                    MAX_PATH_PURCHASE_BATCH_SIZE
                                  )
                                }
                                className="px-1.5 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <Plus className="w-2.5 h-2.5" />
                              </button>
                              <button
                                type="button"
                                data-testid="shop-qty-plus10-path"
                                disabled={pathQty >= MAX_PATH_PURCHASE_BATCH_SIZE || isPurchasing}
                                onClick={() =>
                                  updateDefQty(
                                    PATH_ITEM_ID,
                                    pathQty + 10,
                                    MAX_PATH_PURCHASE_BATCH_SIZE
                                  )
                                }
                                className="px-1.5 py-1 border-l border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              >
                                {t('civ.catalog.path.stepPlus10')}
                              </button>
                              <button
                                type="button"
                                data-testid="shop-qty-max-path"
                                disabled={pathQty >= MAX_PATH_PURCHASE_BATCH_SIZE || isPurchasing}
                                onClick={() =>
                                  updateDefQty(
                                    PATH_ITEM_ID,
                                    MAX_PATH_PURCHASE_BATCH_SIZE,
                                    MAX_PATH_PURCHASE_BATCH_SIZE
                                  )
                                }
                                className="px-1.5 py-1 border-l border-slate-200 dark:border-slate-700 text-[10px] font-bold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              >
                                {t('civ.catalog.qtyMaxBtn')}
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            data-testid="shop-buy-path"
                            disabled={!canBuyPath}
                            onClick={async () => {
                              if (!onPurchasePath) return;
                              const ok = await onPurchasePath(pathQty);
                              if (ok) {
                                setPurchaseBanner({ kind: 'path', quantity: pathQty });
                                setQuantitiesByDef((prev) => ({ ...prev, [PATH_ITEM_ID]: 1 }));
                              }
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                              canBuyPath
                                ? 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
                            }`}
                          >
                            {!pathUnlocked && <Lock className="w-3 h-3 shrink-0" />}
                            <span>{pathBuyLabel}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          {filteredBuildings.map((def) => {
            const unlockEval = evaluateBuildingUnlockRequirements({
              definition: def,
              playerLevel,
              lifetimeFocusMinutes,
              currentEra,
              placedBuildings,
              jobs: placedJobs,
              villagers,
              founderRole,
              founderRetired: Boolean(founderRetired),
            });
            const limitCheck = canPlaceAnotherBuildingOfCategory(
              def,
              placedBuildings,
              currentEra
            );
            const ownershipCheck = getOwnershipLimitCheck(
              def,
              placedBuildings,
              inventory,
              currentEra
            );
            const inventoryCount = ownershipCheck.inventoryCount;
            const effectiveCurrentCount = isShopMode
              ? ownershipCheck.ownedCount
              : limitCheck.currentCount;
            const effectiveLimit = isShopMode ? ownershipCheck.limit : limitCheck.limit;
            const capReached = isShopMode
              ? effectiveLimit !== null && effectiveCurrentCount >= effectiveLimit
              : !limitCheck.allowed;
            const placeSpec = getEraMatchedPlaceJobSpec(def, currentEra);
            const startLevel = placeSpec.startLevel;
            const grossPlaceCost = calculateGrossPlacementCost(def, startLevel);
            const effectivePlaceCost = applyCostDiscount(
              grossPlaceCost,
              effectSummary.buildCostDiscount
            );
            const hasSmithDiscount =
              effectSummary.buildCostDiscount > 0 && effectivePlaceCost < grossPlaceCost;
            const effectiveDurationSeconds = applyDurationDiscount(
              placeSpec.durationSeconds,
              effectSummary.buildTimeReduction,
              MIN_CONSTRUCTION_DURATION_SECONDS
            );
            const hasMasonDiscount =
              effectSummary.buildTimeReduction > 0 &&
              placeSpec.durationSeconds > 0 &&
              effectiveDurationSeconds < placeSpec.durationSeconds;
            const crewShort =
              totalCrew !== undefined &&
              placeSpec.crewRequired > 0 &&
              totalCrew < placeSpec.crewRequired;
            const maxSelectableQty =
              ownershipCheck.remaining !== null
                ? Math.max(1, Math.min(MAX_PURCHASE_BATCH_SIZE, ownershipCheck.remaining))
                : MAX_PURCHASE_BATCH_SIZE;
            const selectedQty = isShopMode
              ? Math.max(1, Math.min(maxSelectableQty, quantitiesByDef[def.id] ?? 1))
              : 1;
            const totalPurchaseCost = effectivePlaceCost * selectedQty;
            const insufficientCoins = isShopMode
              ? playerCoins < totalPurchaseCost
              : playerCoins < effectivePlaceCost;
            const isLocked = !unlockEval.unlocked;
            const canBuild = isShopMode
              ? !isLocked && !capReached && !insufficientCoins && !isPurchasing
              : !isLocked && !capReached && !crewShort && !insufficientCoins;

            const effectiveCostFormatted = formatCoins(effectivePlaceCost, locale);
            const totalPurchaseCostFormatted = formatCoins(totalPurchaseCost, locale);
            let actionLabel = isShopMode
              ? isPurchasing
                ? t('civ.catalog.buyingBtn')
                : t('civ.catalog.buyBtn', { qty: selectedQty, cost: totalPurchaseCostFormatted })
              : t('civ.catalog.buildBtn');
            if (unlockEval.reason === 'CIV_REQUIRES_LEVEL') {
              actionLabel = t('civ.catalog.lockedLevel', {
                level: def.unlockRequirements.minPlayerLevel,
              });
            } else if (unlockEval.reason === 'CIV_REQUIRES_FOCUS_MINUTES') {
              actionLabel = t('civ.catalog.lockedFocus', {
                minutes: def.unlockRequirements.minTotalFocusMinutes,
              });
            } else if (unlockEval.reason === 'CIV_REQUIRES_ERA') {
              actionLabel = t('civ.catalog.lockedEra');
            } else if (unlockEval.reason === 'CIV_REQUIRES_VILLAGERS') {
              actionLabel = t('civ.catalog.lockedVillagers', {
                count: unlockEval.requiredVillagers,
              });
            } else if (unlockEval.reason === 'CIV_REQUIRES_VILLAGER_ROLES') {
              const roleNames = unlockEval.missingRoles
                .map((role) => getLocalizedVillagerRoleName(locale, role))
                .join(', ');
              actionLabel = t('civ.catalog.lockedRoles', { roles: roleNames });
            } else if (unlockEval.reason === 'CIV_REQUIRES_PREREQUISITE_BUILDING') {
              const buildingNames = unlockEval.missingPrerequisites
                .map((id) => getLocalizedBuildingName(locale, id))
                .join(', ');
              actionLabel = t('civ.catalog.lockedPrereq', { buildings: buildingNames });
            } else if (capReached && effectiveLimit !== null) {
              actionLabel = t('civ.catalog.economyCapReachedBtn', {
                current: effectiveCurrentCount,
                max: effectiveLimit,
              });
            } else if (!isShopMode && crewShort) {
              actionLabel = t('civ.catalog.needCrew', { crew: placeSpec.crewRequired });
            } else if (insufficientCoins) {
              actionLabel = t('civ.catalog.needCoins', {
                cost: isShopMode ? totalPurchaseCostFormatted : effectiveCostFormatted,
              });
            }
            const placeDurationMinutes = formatJobDurationMinutes(effectiveDurationSeconds);

            const iconTone =
              def.category === 'ECONOMY_EFFECT'
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60'
                : def.category === 'FOCUS_SUPPORT'
                ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800/60'
                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800/60';

            const sprite = getBuildingSprite(def.id, startLevel);
            const thumbScale = sprite
              ? sprite.width === 16 && sprite.height === 16
                ? 2
                : Math.min(1, 36 / sprite.width, 36 / sprite.height)
              : 1;

            const localizedName = getLocalizedBuildingName(locale, def, def.name, startLevel);
            const localizedDescription = getLocalizedBuildingDescription(
              locale,
              def,
              def.description,
              startLevel
            );

            const prereqIds = def.unlockRequirements.prerequisiteBuildingIds ?? [];
            const reqRoles = def.unlockRequirements.requiredRoles ?? [];
            const reqVillagers = def.unlockRequirements.requiredVillagers;

            return (
              <div
                key={def.id}
                data-testid={`catalog-card-${def.id}`}
                data-tutorial-target={
                  def.id === 'line_monument' || def.id === 'line_dwelling'
                    ? `shop-card-${def.id}`
                    : undefined
                }
                className={`p-3 rounded-xl border transition-colors ${
                  isLocked
                    ? 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-800'
                    : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/80'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className={`w-11 h-11 rounded-lg border flex items-center justify-center shrink-0 overflow-hidden ${
                      sprite
                        ? 'bg-[#84c669]/25 dark:bg-slate-800 border-[#65a556]/40 dark:border-slate-700'
                        : iconTone
                    }`}
                  >
                    {sprite ? (
                      <PixelSprite
                        sprite={sprite}
                        width={Math.round(sprite.width * thumbScale)}
                        height={Math.round(sprite.height * thumbScale)}
                      />
                    ) : (
                      renderBuildingIcon(def.iconIdentifier, 'w-4 h-4')
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {localizedName}
                        </h3>
                        {startLevel > 1 && (
                          <span
                            data-testid={`catalog-start-level-${def.id}`}
                            className="px-1 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/70 text-[9px] font-bold text-indigo-700 dark:text-indigo-300 tabular-nums shrink-0"
                          >
                            {t('civ.catalog.startLevelBadge', { level: startLevel })}
                          </span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums whitespace-nowrap shrink-0">
                        <Coins className="w-3 h-3 text-amber-500 shrink-0" />
                        {hasSmithDiscount && (
                          <span
                            data-testid={`catalog-base-cost-strike-${def.id}`}
                            className="line-through text-[10px] font-normal text-slate-400 dark:text-slate-500"
                          >
                            {formatCoins(grossPlaceCost, locale)}
                          </span>
                        )}
                        <span>{effectiveCostFormatted}</span>
                        {hasSmithDiscount && (
                          <span
                            data-testid={`catalog-smith-badge-${def.id}`}
                            className="px-1 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[9px] font-semibold"
                          >
                            {t('civ.catalog.smithDiscountBadge', {
                              rate: formatRewardAmount(effectSummary.buildCostDiscount * 100),
                            })}
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                      <span>{t(CATEGORY_LABEL_KEYS[def.category])}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {def.footprint.width}×{def.footprint.height}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {isBuildingDefinitionUpgradeable(def)
                          ? t('civ.catalog.maxLevel', {
                              maxLevel: getEffectiveMaxLevel(def, currentEra),
                            })
                          : t('civ.catalog.cantUpgrade')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span data-testid="catalog-crew-time" className="tabular-nums inline-flex items-center gap-1">
                        <span>
                          {placeSpec.durationSeconds === 0
                            ? t('civ.catalog.instantBuild')
                            : t('civ.catalog.crewAndTime', {
                                crew: placeSpec.crewRequired,
                                minutes: placeDurationMinutes,
                              })}
                        </span>
                        {hasMasonDiscount && (
                          <span
                            data-testid={`catalog-mason-badge-${def.id}`}
                            className="px-1 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[9px] font-semibold"
                          >
                            {t('civ.catalog.masonDiscountBadge', {
                              rate: formatRewardAmount(
                                effectSummary.buildTimeReduction * 100
                              ),
                            })}
                          </span>
                        )}
                      </span>
                      {effectiveLimit !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            data-testid="catalog-economy-cap"
                            className={`font-semibold tabular-nums ${
                              effectiveCurrentCount >= effectiveLimit
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {t('civ.catalog.economyCapBadge', {
                              current: effectiveCurrentCount,
                              max: effectiveLimit,
                            })}
                          </span>
                        </>
                      )}
                      {isShopMode && inventoryCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            data-testid={`shop-inventory-badge-${def.id}`}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/70 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 tabular-nums"
                          >
                            <Package className="w-2.5 h-2.5 shrink-0" />
                            <span>{t('civ.catalog.inventoryBadge', { count: inventoryCount })}</span>
                          </span>
                        </>
                      )}
                    </div>

                    <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      {localizedDescription}
                    </p>

                    {(prereqIds.length > 0 || reqRoles.length > 0 || reqVillagers !== undefined) && (
                      <div
                        data-testid={`catalog-reqs-${def.id}`}
                        className="mt-1 flex flex-wrap gap-1 text-[10px]"
                      >
                        {prereqIds.length > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded ${
                              unlockEval.missingPrerequisites.length > 0
                                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                                : 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {t('civ.catalog.prereqHint', {
                              buildings: prereqIds
                                .map((id) => getLocalizedBuildingName(locale, id))
                                .join(', '),
                            })}
                          </span>
                        )}
                        {reqVillagers !== undefined && (
                          <span
                            className={`px-1.5 py-0.5 rounded tabular-nums ${
                              unlockEval.totalVillagers < reqVillagers
                                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                                : 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {t('civ.catalog.villagersHint', { count: reqVillagers })}
                          </span>
                        )}
                        {reqRoles.length > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded ${
                              unlockEval.missingRoles.length > 0
                                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                                : 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {t('civ.catalog.rolesHint', {
                              roles: reqRoles
                                .map((role) => getLocalizedVillagerRoleName(locale, role))
                                .join(', '),
                            })}
                          </span>
                        )}
                      </div>
                    )}

                    {def.lineEffects && def.lineEffects.length > 0 && (
                      <div
                        data-testid={`catalog-effects-${def.id}`}
                        className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px]"
                      >
                        {def.lineEffects.map((eff) => {
                          const startEffVal = getLineTotalEffectAtLevel(eff, startLevel);
                          const label = getLocalizedEffectLabel(locale, eff.labelKey);
                          const valText =
                            eff.lane === 'VILLAGER_CAPACITY' || eff.lane === 'ACTIVE_JOB_SLOTS'
                              ? `+${Math.round(startEffVal)}`
                              : eff.lane === 'COIN_BONUS'
                              ? `+${formatRewardAmount(startEffVal * 100)}%`
                              : `-${formatRewardAmount(startEffVal * 100)}%`;
                          return (
                            <span
                              key={eff.lane}
                              data-lane-primary={eff.isPrimary ? 'true' : 'false'}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border tabular-nums ${
                                eff.isPrimary
                                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300 font-semibold'
                                  : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-medium'
                              }`}
                            >
                              <span className="uppercase tracking-tight text-[9px] opacity-80">
                                {eff.isPrimary
                                  ? t('civ.catalog.primaryLaneTag')
                                  : t('civ.catalog.secondaryLaneTag')}
                              </span>
                              <span>{`${label} ${valText}`}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {(() => {
                      const clampedLanes = (def.lineEffects ?? []).filter((eff) => {
                        if (eff.lane === 'COIN_BONUS') return effectSummary.coinBonusClamped;
                        const detail: LaneCapDetail | undefined = effectSummary.lanes[eff.lane];
                        return Boolean(detail?.isClamped && detail.combinedCap !== null);
                      });
                      if (clampedLanes.length === 0) return null;
                      return (
                        <div
                          data-testid={`catalog-clamp-warning-${def.id}`}
                          className="mt-1.5 px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/80 text-[10px] font-medium text-amber-800 dark:text-amber-200 flex items-start gap-1.5 tabular-nums"
                        >
                          <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                          <div className="space-y-0.5">
                            {clampedLanes.map((eff) => {
                              const laneName = getLocalizedEffectLabel(locale, eff.labelKey);
                              if (eff.lane === 'COIN_BONUS') {
                                return (
                                  <div key={eff.lane}>
                                    {t('civ.catalog.effectClampWarning', {
                                      lane: laneName,
                                      raw: `+${formatRewardAmount(effectSummary.coinBonusRaw * 100)}%`,
                                      effective: `+${formatRewardAmount(effectSummary.coinBonus * 100)}%`,
                                      cap: `+${formatRewardAmount(effectSummary.coinBonusCap * 100)}%`,
                                    })}
                                  </div>
                                );
                              }
                              const detail = effectSummary.lanes[eff.lane]!;
                              return (
                                <div key={eff.lane}>
                                  {t('civ.catalog.effectClampWarning', {
                                    lane: laneName,
                                    raw: `-${formatRewardAmount(detail.combinedRaw * 100)}%`,
                                    effective: `-${formatRewardAmount(detail.effectiveRate * 100)}%`,
                                    cap: `-${formatRewardAmount((detail.combinedCap ?? 0) * 100)}%`,
                                  })}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
                      <div className="min-w-0 flex flex-col gap-0.5">
                        <span
                          className={`text-[10px] font-medium ${
                            def.category === 'ECONOMY_EFFECT'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : def.category === 'FOCUS_SUPPORT'
                              ? 'text-indigo-700 dark:text-indigo-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {getEffectSummary(def, locale, t, startLevel)}
                        </span>
                        {isShopMode && crewShort && (
                          <span
                            data-testid={`shop-crew-hint-${def.id}`}
                            className="text-[10px] text-amber-600 dark:text-amber-400 font-medium"
                          >
                            {t('civ.catalog.needCrewHint', { crew: placeSpec.crewRequired })}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1.5 ml-auto">
                        {isShopMode && !isLocked && !capReached && (
                          <div
                            data-testid={`shop-qty-stepper-${def.id}`}
                            className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 overflow-hidden"
                          >
                            <button
                              type="button"
                              aria-label={t('civ.catalog.qtyDecreaseAria')}
                              data-testid={`shop-qty-dec-${def.id}`}
                              disabled={selectedQty <= 1 || isPurchasing}
                              onClick={() => updateDefQty(def.id, selectedQty - 1, maxSelectableQty)}
                              className="px-1.5 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                              <Minus className="w-2.5 h-2.5" />
                            </button>
                            <span
                              data-testid={`shop-qty-value-${def.id}`}
                              className="px-1.5 text-[11px] font-semibold tabular-nums text-slate-800 dark:text-slate-100 min-w-[20px] text-center"
                            >
                              {selectedQty}
                            </span>
                            <button
                              type="button"
                              aria-label={t('civ.catalog.qtyIncreaseAria')}
                              data-testid={`shop-qty-inc-${def.id}`}
                              disabled={selectedQty >= maxSelectableQty || isPurchasing}
                              onClick={() => updateDefQty(def.id, selectedQty + 1, maxSelectableQty)}
                              className="px-1.5 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                              <Plus className="w-2.5 h-2.5" />
                            </button>
                            {maxSelectableQty > 1 && (
                              <button
                                type="button"
                                data-testid={`shop-qty-max-${def.id}`}
                                disabled={selectedQty >= maxSelectableQty || isPurchasing}
                                onClick={() => updateDefQty(def.id, maxSelectableQty, maxSelectableQty)}
                                className="px-1.5 py-1 border-l border-slate-200 dark:border-slate-700 text-[10px] font-bold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              >
                                {t('civ.catalog.qtyMaxBtn')}
                              </button>
                            )}
                          </div>
                        )}

                        <button
                          type="button"
                          data-testid={isShopMode ? `shop-buy-${def.id}` : undefined}
                          data-tutorial-target={
                            isShopMode && def.id === 'line_hearth'
                              ? 'shop-buy-line_hearth'
                              : undefined
                          }
                          disabled={!canBuild}
                          onClick={async () => {
                            if (isShopMode && onPurchaseBuilding) {
                              const ok = await onPurchaseBuilding(def, selectedQty);
                              if (ok) {
                                setPurchaseBanner({ kind: 'building', def, quantity: selectedQty });
                                setQuantitiesByDef((prev) => ({ ...prev, [def.id]: 1 }));
                              }
                            } else {
                              onSelectBuilding?.(def);
                            }
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                            canBuild
                              ? 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
                          }`}
                        >
                          {isLocked && <Lock className="w-3 h-3 shrink-0" />}
                          <span>{actionLabel}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
