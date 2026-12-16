import React from 'react';
import {
  Check,
  ShoppingBag,
  Trash2,
  X,
  AlertTriangle,
  Hammer,
  Eraser,
  Undo2,
  Scissors,
} from 'lucide-react';
import {
  BuildBarInventoryItem,
  PathDraftSummary,
} from '../../../core/civilization/buildDraft.ts';
import { PATH_ITEM_ID } from '../../../core/civilization/buildingTypes.ts';
import { useTranslation } from '../../../i18n/I18nContext.tsx';
import { getLocalizedBuildingName } from '../../utils/buildingI18n.ts';
import { PixelSprite, getBuildingSprite } from './spriteRegistry.ts';
import { getPathSpriteMatrix } from './pathSprites.ts';
import { renderBuildingIcon } from './BuildingCatalogPanel.tsx';

export interface HorizontalBuildBarProps {
  readonly isOpen: boolean;
  readonly items: readonly BuildBarInventoryItem[];
  readonly selectedItemKey: string | null;
  readonly draftCount: number;
  readonly conflictingCount: number;
  readonly crewInsufficientForDraft?: boolean;
  readonly requiredCrewMin?: number;
  readonly availableCrew?: number;
  readonly totalCrew?: number;
  readonly isSubmitting: boolean;
  readonly reconcileDroppedCount?: number;
  readonly pathSummary?: PathDraftSummary;
  readonly isPathEraUnlocked?: boolean;
  readonly placedPathCount?: number;
  readonly isPathEraserActive?: boolean;
  readonly isPathUnlinkActive?: boolean;
  readonly onSelectItem: (definitionId: string) => void;
  readonly onTogglePathEraser?: () => void;
  readonly onTogglePathUnlink?: () => void;
  readonly onUndoPathStroke?: () => void;
  readonly onClearAll: () => void;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly onOpenShop: () => void;
  /** Clean extension slot for P7.9 Road Brush / Eraser cards */
  readonly extraToolSlot?: React.ReactNode;
}

export const HorizontalBuildBar: React.FC<HorizontalBuildBarProps> = ({
  isOpen,
  items,
  selectedItemKey,
  draftCount,
  conflictingCount,
  crewInsufficientForDraft = false,
  requiredCrewMin = 0,
  availableCrew,
  totalCrew,
  isSubmitting,
  reconcileDroppedCount = 0,
  pathSummary,
  isPathEraUnlocked = false,
  placedPathCount = 0,
  isPathEraserActive = false,
  isPathUnlinkActive = false,
  onSelectItem,
  onTogglePathEraser,
  onTogglePathUnlink,
  onUndoPathStroke,
  onClearAll,
  onClose,
  onConfirm,
  onOpenShop,
  extraToolSlot,
}) => {
  const { locale, t } = useTranslation();

  if (!isOpen) {
    return null;
  }

  const pathDraftCount = pathSummary?.draftCount ?? 0;
  const pathTotalInventory = pathSummary?.totalInventory ?? 0;
  const pathRemainingCount = pathSummary?.remainingCount ?? 0;
  const isPathBrushSelected = selectedItemKey === PATH_ITEM_ID;
  const hasPathTools = Boolean(
    isPathEraUnlocked && (pathTotalInventory > 0 || pathDraftCount > 0 || placedPathCount > 0)
  );
  const canErasePaths = pathDraftCount > 0 || placedPathCount > 0;
  const canTogglePathEdges = pathDraftCount + placedPathCount >= 2;

  const hasValidationBlocker = conflictingCount > 0;
  const canConfirm = draftCount > 0 && !isSubmitting && !hasValidationBlocker;

  const statusText = isPathUnlinkActive
    ? t('civ.buildBar.statusPathUnlinkingHint')
    : isPathEraserActive
    ? t('civ.buildBar.statusPathErasingHint')
    : isPathBrushSelected
    ? t('civ.buildBar.statusPathPaintingHint')
    : selectedItemKey !== null
    ? t('civ.buildBar.statusPlacingHint')
    : draftCount > 0
    ? t('civ.buildBar.statusPanUnlocked')
    : items.length > 0 || hasPathTools
    ? t('civ.buildBar.statusPickItem')
    : t('civ.buildBar.emptyInventory');

  const pathBrushSprite = pathSummary
    ? getPathSpriteMatrix(pathSummary.nextBrushEra, 10)
    : getPathSpriteMatrix('BRONZE_AGE', 10);

  return (
    <div
      role="toolbar"
      aria-label={t('civ.buildBar.toolbarAria')}
      data-testid="horizontal-build-bar"
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="absolute bottom-0 inset-x-0 z-25 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-700 shadow-xl px-2.5 pt-1.5 pb-1.5 flex flex-col gap-1"
    >
      {/* Top Action Strip */}
      <div className="flex items-center justify-between gap-1.5 min-h-[26px]">
        <div
          aria-live="polite"
          className="min-w-0 flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-300"
        >
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold text-slate-800 dark:text-slate-100 tabular-nums shrink-0">
            <Hammer className="w-2.5 h-2.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>{t('civ.buildBar.statusDraftCount', { count: draftCount })}</span>
          </span>
          {availableCrew !== undefined && totalCrew !== undefined && (
            <span
              data-testid="build-bar-crew-badge"
              className={`inline-flex items-center px-1.5 py-0.5 rounded font-semibold tabular-nums shrink-0 ${
                availableCrew === 0
                  ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 border border-amber-300/70 dark:border-amber-700/70'
                  : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200/80 dark:border-emerald-800/60'
              }`}
            >
              {t('civ.buildBar.crewLeftBadge', { available: availableCrew, total: totalCrew })}
            </span>
          )}
          <span className="truncate">{statusText}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {pathDraftCount > 0 && onUndoPathStroke && (
            <button
              type="button"
              data-testid="build-bar-undo-path-btn"
              aria-label={t('civ.buildBar.pathUndoAria')}
              title={t('civ.buildBar.pathUndoAria')}
              disabled={isSubmitting}
              onClick={onUndoPathStroke}
              className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded text-[10px] font-medium text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800/70 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Undo2 className="w-2.5 h-2.5 shrink-0" />
              <span>{t('civ.buildBar.pathUndoBtn')}</span>
            </button>
          )}

          {draftCount > 0 && (
            <button
              type="button"
              data-testid="build-bar-clear-btn"
              disabled={isSubmitting}
              onClick={onClearAll}
              className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded text-[10px] font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800/70 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Trash2 className="w-2.5 h-2.5 shrink-0" />
              <span>{t('civ.buildBar.clearAllBtn')}</span>
            </button>
          )}

          <button
            type="button"
            data-testid="build-bar-close-btn"
            aria-label={t('civ.buildBar.closeAria')}
            title={t('civ.buildBar.closeAria')}
            onClick={onClose}
            className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded text-[10px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
          >
            <X className="w-2.5 h-2.5 shrink-0" />
            <span>{t('civ.buildBar.closeBtn')}</span>
          </button>

          <button
            type="button"
            data-testid="build-bar-confirm-btn"
            data-tutorial-target="build-bar-confirm-btn"
            disabled={!canConfirm}
            onClick={onConfirm}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 dark:disabled:text-slate-400 shadow-2xs cursor-pointer disabled:cursor-not-allowed whitespace-nowrap tabular-nums"
          >
            <Check className="w-3 h-3 shrink-0" />
            <span>
              {isSubmitting
                ? t('civ.buildBar.confirmingBtn')
                : t('civ.buildBar.confirmBtn', { count: draftCount })}
            </span>
          </button>
        </div>
      </div>

      {/* Inline Warnings: Placement/Reconcile errors */}
      {(conflictingCount > 0 || reconcileDroppedCount > 0) && (
        <div
          role="status"
          aria-live="polite"
          data-testid="build-bar-warning-banner"
          className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/80 text-[10px] font-medium text-rose-800 dark:text-rose-200 flex items-center gap-1.5 truncate"
        >
          <AlertTriangle className="w-3 h-3 shrink-0 text-rose-600 dark:text-rose-400" />
          <span className="truncate">
            {conflictingCount > 0
              ? t('civ.buildBar.conflictWarning', { count: conflictingCount })
              : t('civ.buildBar.reconcileDroppedNotice', { count: reconcileDroppedCount })}
          </span>
        </div>
      )}

      {crewInsufficientForDraft && (
        <div
          role="status"
          aria-live="polite"
          data-testid="build-bar-crew-warning"
          className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/80 text-[10px] font-medium text-amber-800 dark:text-amber-200 flex items-center gap-1.5 truncate"
        >
          <AlertTriangle className="w-3 h-3 shrink-0 text-amber-600 dark:text-amber-400" />
          <span className="truncate">
            {t('civ.buildBar.crewShortWarning', { crew: requiredCrewMin })}
          </span>
        </div>
      )}

      {/* Horizontal Scrollable Inventory Row */}
      <div
        data-testid="build-bar-items-row"
        className="flex items-center gap-1.5 overflow-x-auto pb-0.5 min-h-[60px]"
      >
        {extraToolSlot}

        {hasPathTools && (
          <>
            <button
              type="button"
              data-testid={`build-bar-item-${PATH_ITEM_ID}`}
              aria-pressed={isPathBrushSelected}
              aria-label={t('civ.buildBar.pathItemAria', { remaining: pathRemainingCount })}
              disabled={pathRemainingCount <= 0 && !isPathBrushSelected}
              onClick={() => onSelectItem(PATH_ITEM_ID)}
              className={`relative min-w-[70px] max-w-[80px] px-1.5 py-1 rounded-lg border flex flex-col items-center justify-center gap-0.5 shrink-0 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                isPathBrushSelected
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/70 ring-2 ring-indigo-500/75 shadow-xs'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/80 hover:border-indigo-300 dark:hover:border-indigo-600'
              }`}
            >
              <span
                data-testid={`build-bar-stock-${PATH_ITEM_ID}`}
                className={`absolute top-0.5 right-0.5 px-1 rounded text-[9px] font-bold leading-tight tabular-nums ${
                  pathRemainingCount <= 0
                    ? 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                    : isPathBrushSelected
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800/80 dark:bg-slate-200 text-white dark:text-slate-900'
                }`}
              >
                {`×${pathRemainingCount}`}
              </span>

              <div className="w-7 h-7 flex items-center justify-center shrink-0 rounded bg-[#84c669]/35">
                <PixelSprite
                  sprite={pathBrushSprite}
                  width={26}
                  height={26}
                  className="block w-[26px] h-[26px] pointer-events-none"
                />
              </div>

              <span className="w-full text-[9px] font-medium text-slate-800 dark:text-slate-200 truncate text-center leading-tight">
                {t('civ.buildBar.pathLabel')}
              </span>
            </button>

            {onTogglePathEraser && (
              <button
                type="button"
                data-testid="build-bar-path-eraser-btn"
                aria-pressed={isPathEraserActive}
                aria-label={t('civ.buildBar.pathEraserAria')}
                title={t('civ.buildBar.pathEraserAria')}
                disabled={!canErasePaths || isSubmitting}
                onClick={onTogglePathEraser}
                className={`min-w-[66px] max-w-[76px] px-1.5 py-1 rounded-lg border flex flex-col items-center justify-center gap-0.5 shrink-0 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  isPathEraserActive
                    ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/70 ring-2 ring-rose-500/75 text-rose-700 dark:text-rose-200 shadow-xs'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:border-rose-300 dark:hover:border-rose-600'
                }`}
              >
                <div className="w-7 h-7 flex items-center justify-center shrink-0">
                  <Eraser className="w-4 h-4 shrink-0" />
                </div>
                <span className="w-full text-[9px] font-medium truncate text-center leading-tight">
                  {t('civ.buildBar.pathEraserBtn')}
                </span>
              </button>
            )}

            {onTogglePathUnlink && (
              <button
                type="button"
                data-testid="build-bar-path-unlink-btn"
                aria-pressed={isPathUnlinkActive}
                aria-label={t('civ.buildBar.pathUnlinkAria')}
                title={t('civ.buildBar.pathUnlinkAria')}
                disabled={!canTogglePathEdges || isSubmitting}
                onClick={onTogglePathUnlink}
                className={`min-w-[66px] max-w-[76px] px-1.5 py-1 rounded-lg border flex flex-col items-center justify-center gap-0.5 shrink-0 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  isPathUnlinkActive
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/70 ring-2 ring-amber-500/75 text-amber-800 dark:text-amber-200 shadow-xs'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:border-amber-300 dark:hover:border-amber-600'
                }`}
              >
                <div className="w-7 h-7 flex items-center justify-center shrink-0">
                  <Scissors className="w-4 h-4 shrink-0" />
                </div>
                <span className="w-full text-[9px] font-medium truncate text-center leading-tight">
                  {t('civ.buildBar.pathUnlinkBtn')}
                </span>
              </button>
            )}
          </>
        )}

        {items.length === 0 && !hasPathTools ? (
          <div className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-dashed border-slate-300 dark:border-slate-700">
            <span className="text-[10px] text-slate-600 dark:text-slate-300 truncate">
              {t('civ.buildBar.emptyInventory')}
            </span>
            <button
              type="button"
              data-testid="build-bar-open-shop-btn"
              onClick={onOpenShop}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-semibold shrink-0 cursor-pointer whitespace-nowrap"
            >
              <ShoppingBag className="w-3 h-3 shrink-0" />
              <span>{t('civ.buildBar.openShopBtn')}</span>
            </button>
          </div>
        ) : (
          <>
            {items.map((item) => {
              const isSelected = selectedItemKey === item.definition.id;
              const isDepleted = item.remainingCount <= 0;
              const isCrewLocked = !isDepleted && item.isCrewInsufficient;
              const isCardDisabled = (isDepleted || isCrewLocked) && !isSelected;
              const localizedName = getLocalizedBuildingName(
                locale,
                item.definition,
                item.definition.name,
                item.startLevel
              );
              const sprite = getBuildingSprite(item.definition.id, item.startLevel);
              const ariaLabel = isCrewLocked
                ? t('civ.buildBar.itemCrewLockedAria', {
                    name: localizedName,
                    required: item.crewRequired,
                    available: item.availableCrew,
                  })
                : t('civ.buildBar.itemAria', {
                    name: localizedName,
                    remaining: item.remainingCount,
                  });

              return (
                <button
                  key={item.definition.id}
                  type="button"
                  data-testid={`build-bar-item-${item.definition.id}`}
                  data-tutorial-target={
                    item.definition.id === 'line_hearth' ? 'build-bar-item-line_hearth' : undefined
                  }
                  data-crew-locked={isCrewLocked ? 'true' : undefined}
                  aria-pressed={isSelected}
                  aria-label={ariaLabel}
                  title={isCrewLocked ? ariaLabel : undefined}
                  disabled={isCardDisabled}
                  onClick={() => {
                    if (isCrewLocked && !isSelected) return;
                    onSelectItem(item.definition.id);
                  }}
                  className={`relative min-w-[74px] max-w-[84px] px-1.5 py-1 rounded-lg border flex flex-col items-center justify-center gap-0.5 shrink-0 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/70 ring-2 ring-indigo-500/75 shadow-xs'
                      : isCrewLocked
                      ? 'border-amber-300/80 dark:border-amber-700/70 bg-slate-100/80 dark:bg-slate-800/60'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/80 hover:border-indigo-300 dark:hover:border-indigo-600'
                  }`}
                >
                  <span
                    data-testid={`build-bar-stock-${item.definition.id}`}
                    className={`absolute top-0.5 right-0.5 px-1 rounded text-[9px] font-bold leading-tight tabular-nums ${
                      isDepleted
                        ? 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                        : isSelected
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-800/80 dark:bg-slate-200 text-white dark:text-slate-900'
                    }`}
                  >
                    {`×${item.remainingCount}`}
                  </span>

                  <div className="w-7 h-7 flex items-end justify-center shrink-0">
                    {sprite ? (
                      (() => {
                        const iconScale = Math.min(26 / sprite.width, 26 / sprite.height);
                        return (
                          <PixelSprite
                            sprite={sprite}
                            width={Math.max(1, Math.round(sprite.width * iconScale))}
                            height={Math.max(1, Math.round(sprite.height * iconScale))}
                            className="block pointer-events-none"
                          />
                        );
                      })()
                    ) : (
                      renderBuildingIcon(item.definition.iconIdentifier, 'w-5 h-5')
                    )}
                  </div>

                  <span className="w-full text-[9px] font-medium text-slate-800 dark:text-slate-200 truncate text-center leading-tight">
                    {localizedName}
                  </span>

                  {isCrewLocked && (
                    <span
                      data-testid={`build-bar-crew-lock-${item.definition.id}`}
                      className="w-full px-1 py-[1px] rounded bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 text-[8px] font-semibold leading-tight text-center truncate tabular-nums"
                    >
                      {t('civ.buildBar.cardCrewLockedBadge', {
                        required: item.crewRequired,
                        available: item.availableCrew,
                      })}
                    </span>
                  )}
                </button>
              );
            })}
            {items.length === 0 && hasPathTools && (
              <button
                type="button"
                data-testid="build-bar-open-shop-btn"
                onClick={onOpenShop}
                className="min-w-[66px] px-2 py-1.5 rounded-lg border border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50/60 dark:bg-indigo-950/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold flex flex-col items-center justify-center gap-0.5 shrink-0 cursor-pointer whitespace-nowrap"
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span>{t('civ.buildBar.openShopShortBtn')}</span>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
