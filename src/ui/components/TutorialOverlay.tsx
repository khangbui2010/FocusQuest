import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  HelpCircle,
  PauseCircle,
  Sparkles,
  X,
} from 'lucide-react';
import {
  getTutorialDynamicValues,
  getTutorialStepDefinition,
} from '../../core/tutorial/tutorialCatalog.ts';
import {
  ResolvedTutorialPresentation,
} from '../../core/tutorial/tutorialStateMachine.ts';
import {
  TutorialPersistedState,
} from '../../core/tutorial/tutorialTypes.ts';
import { useTranslation } from '../../i18n/I18nContext.tsx';
import { formatCoins, formatRewardAmount } from '../utils/formatters.ts';
import {
  RelativeRect,
  computeTooltipPlacement,
  scrollTargetIntoView,
} from '../utils/tutorialScroll.ts';

export interface TutorialOverlayProps {
  readonly state: TutorialPersistedState;
  readonly presentation: ResolvedTutorialPresentation;
  readonly playerCoins: number;
  readonly coinBonusRate?: number;
  readonly buildCostDiscountRate?: number;
  readonly isCatalogOpen: boolean;
  readonly onNext: () => void;
  readonly onBack: () => void;
  readonly onSkip: () => void;
  readonly onLater: () => void;
  readonly onGoToFocus?: () => void;
  readonly onExitAbandonedSession?: () => void;
}

const POPUP_WIDTH = 400;
const POPUP_HEIGHT = 600;
const SPOTLIGHT_PADDING = 4;
const DEFAULT_CARD_HEIGHT = 185;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  state,
  presentation,
  playerCoins,
  coinBonusRate = 0,
  buildCostDiscountRate = 0,
  isCatalogOpen,
  onNext,
  onBack,
  onSkip,
  onLater,
  onGoToFocus,
  onExitAbandonedSession,
}) => {
  const { locale, t } = useTranslation();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const tooltipCardRef = useRef<HTMLDivElement | null>(null);
  const [targetRect, setTargetRect] = useState<RelativeRect | null>(null);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: POPUP_WIDTH,
    height: POPUP_HEIGHT,
  });
  const [cardHeight, setCardHeight] = useState<number>(DEFAULT_CARD_HEIGHT);
  const [confirmSkip, setConfirmSkip] = useState<boolean>(false);

  const dynamicValues = getTutorialDynamicValues({
    coinBonusRate,
    buildCostDiscountRate,
    playerCoins,
  });

  useEffect(() => {
    setConfirmSkip(false);
  }, [presentation.stepId, presentation.visible]);

  useEffect(() => {
    if (!presentation.visible || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmSkip(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [presentation.visible]);

  const measureTarget = useCallback(() => {
    const rootEl = rootRef.current;
    if (!rootEl || typeof document === 'undefined') {
      setTargetRect(null);
      return;
    }

    const rootBox = rootEl.getBoundingClientRect();
    if (rootBox.width > 0 && rootBox.height > 0) {
      setContainerSize((prev) =>
        prev.width === rootBox.width && prev.height === rootBox.height
          ? prev
          : { width: rootBox.width, height: rootBox.height }
      );
    }

    const measuredCardHeight = tooltipCardRef.current?.offsetHeight ?? 0;
    if (measuredCardHeight > 0) {
      setCardHeight((prev) => (prev === measuredCardHeight ? prev : measuredCardHeight));
    }

    if (!presentation.targetId) {
      setTargetRect(null);
      return;
    }

    const targetEl = document.querySelector(
      `[data-tutorial-target="${presentation.targetId}"]`
    ) as HTMLElement | null;

    if (!targetEl) {
      setTargetRect(null);
      return;
    }

    const box = targetEl.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) {
      setTargetRect(null);
      return;
    }

    const padding =
      presentation.targetId === 'map-building-campfire' ||
      presentation.targetId === 'map-placed-building'
        ? 0
        : SPOTLIGHT_PADDING;
    const relTop = Math.max(0, box.top - rootBox.top - padding);
    const relLeft = Math.max(0, box.left - rootBox.left - padding);
    const relRight = Math.min(rootBox.width || POPUP_WIDTH, box.right - rootBox.left + padding);
    const relBottom = Math.min(
      rootBox.height || POPUP_HEIGHT,
      box.bottom - rootBox.top + padding
    );

    if (relRight <= relLeft || relBottom <= relTop) {
      setTargetRect(null);
      return;
    }

    setTargetRect({
      top: relTop,
      left: relLeft,
      width: relRight - relLeft,
      height: relBottom - relTop,
    });
  }, [presentation.targetId]);

  useLayoutEffect(() => {
    if (!presentation.visible || typeof window === 'undefined') {
      setTargetRect(null);
      return;
    }

    const scrollAndMeasure = () => {
      if (presentation.targetId && typeof document !== 'undefined') {
        const targetEl = document.querySelector(
          `[data-tutorial-target="${presentation.targetId}"]`
        ) as HTMLElement | null;
        if (targetEl) {
          scrollTargetIntoView(
            targetEl,
            rootRef.current?.parentElement ?? null,
            prefersReducedMotion()
          );
        }
      }
      measureTarget();
    };

    scrollAndMeasure();
    const rafId = window.requestAnimationFrame(() => measureTarget());
    const settleTimer = window.setTimeout(() => measureTarget(), 180);

    const handleChange = () => measureTarget();
    window.addEventListener('resize', handleChange);
    window.addEventListener('scroll', handleChange, true);
    window.addEventListener('scrollend', handleChange, true);

    let observer: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined') {
      const observeRoot = rootRef.current?.parentElement ?? document.body;
      observer = new MutationObserver(() => measureTarget());
      observer.observe(observeRoot, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-tutorial-target', 'class', 'style'],
      });
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', handleChange);
      window.removeEventListener('scroll', handleChange, true);
      window.removeEventListener('scrollend', handleChange, true);
      observer?.disconnect();
    };
  }, [
    presentation.visible,
    presentation.stepId,
    presentation.subPhase,
    presentation.targetId,
    measureTarget,
  ]);

  useLayoutEffect(() => {
    if (!presentation.visible) return;
    const measured = tooltipCardRef.current?.offsetHeight ?? 0;
    if (measured > 0 && measured !== cardHeight) {
      setCardHeight(measured);
    }
  }, [presentation.visible, presentation.stepId, presentation.subPhase, confirmSkip, cardHeight]);

  if (!presentation.visible) {
    return null;
  }

  const stepDef = getTutorialStepDefinition(presentation.stepId);
  const chapterLabel =
    stepDef.chapter === 1
      ? t('tutorial.common.chapter1')
      : stepDef.chapter === 2
      ? t('tutorial.common.chapter2')
      : stepDef.chapter === 3
      ? t('tutorial.common.chapter3')
      : t('tutorial.common.chapter4');

  const resolveCopy = (): { title: string; body: string } => {
    switch (presentation.stepId) {
      case 'c1_welcome':
        return {
          title: t('tutorial.step.c1_welcome.title'),
          body: t('tutorial.step.c1_welcome.body'),
        };
      case 'c1_header_stats':
        return {
          title: t('tutorial.step.c1_header_stats.title'),
          body: t('tutorial.step.c1_header_stats.body'),
        };
      case 'c1_shop_preview':
        return {
          title: t('tutorial.step.c1_shop_preview.title'),
          body: isCatalogOpen
            ? t('tutorial.step.c1_shop_preview.bodyShopOpen', {
                cost: formatCoins(dynamicValues.campfireCost, locale),
                standingStoneMinutes: dynamicValues.standingStoneMinutes,
              })
            : t('tutorial.step.c1_shop_preview.body'),
        };
      case 'c1_nav_focus':
        return {
          title: t('tutorial.step.c1_nav_focus.title'),
          body: t('tutorial.step.c1_nav_focus.body'),
        };
      case 'c2_focus_setup': {
        const hasBonus = dynamicValues.coinBonusPercent > 0;
        const formattedBonus = formatRewardAmount(dynamicValues.coinBonusPercent);
        const formattedCoins = formatRewardAmount(dynamicValues.suggestedCoinsReward);
        const formattedXp = formatRewardAmount(dynamicValues.suggestedXpReward);

        if (presentation.subPhase === 'session_abandoned_exit') {
          return {
            title: t('tutorial.step.c2_focus_setup.title'),
            body: t('tutorial.step.c2_focus_setup.bodyAbandonedOutcome'),
          };
        }
        if (state.retryReason === 'give_up' || state.giveUpRetryNotice) {
          return {
            title: t('tutorial.step.c2_focus_setup.title'),
            body: t('tutorial.step.c2_focus_setup.bodyGiveUpRetry', {
              minutes: dynamicValues.suggestedFocusMinutes,
            }),
          };
        }
        if (state.retryReason === 'insufficient_coins') {
          return {
            title: t('tutorial.step.c2_focus_setup.title'),
            body: hasBonus
              ? t('tutorial.step.c2_focus_setup.bodyInsufficientCoinsBonus', {
                  currentCoins: formatCoins(playerCoins, locale),
                  cost: formatCoins(dynamicValues.campfireCost, locale),
                  shortfall: formatCoins(dynamicValues.shortfallToCampfire, locale),
                  minutes: dynamicValues.suggestedFocusMinutes,
                  coins: formattedCoins,
                  bonus: formattedBonus,
                  xp: formattedXp,
                })
              : t('tutorial.step.c2_focus_setup.bodyInsufficientCoins', {
                  currentCoins: formatCoins(playerCoins, locale),
                  cost: formatCoins(dynamicValues.campfireCost, locale),
                  shortfall: formatCoins(dynamicValues.shortfallToCampfire, locale),
                  minutes: dynamicValues.suggestedFocusMinutes,
                  coins: formattedCoins,
                  xp: formattedXp,
                }),
          };
        }
        return {
          title: t('tutorial.step.c2_focus_setup.title'),
          body: hasBonus
            ? t('tutorial.step.c2_focus_setup.bodyWithBonus', {
                minutes: dynamicValues.suggestedFocusMinutes,
                coins: formattedCoins,
                bonus: formattedBonus,
                xp: formattedXp,
              })
            : t('tutorial.step.c2_focus_setup.body', {
                minutes: dynamicValues.suggestedFocusMinutes,
                coins: formattedCoins,
                xp: formattedXp,
              }),
        };
      }
      case 'c2_active_profiles':
        return {
          title: t('tutorial.step.c2_active_profiles.title'),
          body: t('tutorial.step.c2_active_profiles.body'),
        };
      case 'c2_start_focus':
        return {
          title: t('tutorial.step.c2_start_focus.title'),
          body:
            presentation.subPhase === 'session_abandoned_exit'
              ? t('tutorial.step.c2_focus_setup.bodyAbandonedOutcome')
              : presentation.subPhase === 'session_completed_exit'
              ? t('tutorial.step.c2_finish_session.bodyCompleted')
              : presentation.subPhase === 'session_still_running'
              ? t('tutorial.step.c2_running_overview.body')
              : t('tutorial.step.c2_start_focus.body'),
        };
      case 'c2_running_overview':
        return {
          title: t('tutorial.step.c2_running_overview.title'),
          body: t('tutorial.step.c2_running_overview.body'),
        };
      case 'c2_finish_session':
        return {
          title: t('tutorial.step.c2_finish_session.title'),
          body:
            presentation.subPhase === 'session_completed_exit'
              ? t('tutorial.step.c2_finish_session.bodyCompleted')
              : presentation.subPhase === 'session_still_running'
              ? t('tutorial.step.c2_finish_session.bodyRunning')
              : presentation.subPhase === 'session_abandoned_exit'
              ? t('tutorial.step.c2_focus_setup.bodyAbandonedOutcome')
              : t('tutorial.step.c2_finish_session.bodyNoSession'),
        };
      case 'c2_map_coins':
        return {
          title: t('tutorial.step.c2_map_coins.title'),
          body: t('tutorial.step.c2_map_coins.body', {
            coins: formatCoins(playerCoins, locale),
          }),
        };
      case 'c3_reopen_shop':
        return {
          title: t('tutorial.step.c3_reopen_shop.title'),
          body:
            presentation.subPhase === 'missing_coins_recovery'
              ? t('tutorial.step.c3_reopen_shop.bodyMissingCoins', {
                  cost: formatCoins(dynamicValues.campfireCost, locale),
                })
              : t('tutorial.step.c3_reopen_shop.body', {
                  cost: formatCoins(dynamicValues.campfireCost, locale),
                }),
        };
      case 'c3_buy_campfire': {
        let bodyKey = t('tutorial.step.c3_buy_campfire.bodyBuy', {
          cost: formatCoins(dynamicValues.campfireCost, locale),
          remaining: formatCoins(dynamicValues.remainingCoinsAfterCampfire, locale),
        });
        if (presentation.subPhase === 'map_full_no_space') {
          bodyKey = t('tutorial.step.c3_buy_campfire.bodyMapFull');
        } else if (presentation.subPhase === 'shop_banner_place_now') {
          bodyKey = t('tutorial.step.c3_buy_campfire.bodyBannerPlace');
        } else if (presentation.subPhase === 'map_open_build_bar') {
          bodyKey = t('tutorial.step.c3_buy_campfire.bodyOpenBuildBar');
        } else if (presentation.subPhase === 'build_bar_select_campfire') {
          bodyKey = t('tutorial.step.c3_buy_campfire.bodySelectCard');
        } else if (presentation.subPhase === 'build_bar_place_tile') {
          bodyKey = t('tutorial.step.c3_buy_campfire.bodyTapMap');
        } else if (presentation.subPhase === 'build_bar_confirm') {
          bodyKey = t('tutorial.step.c3_buy_campfire.bodyConfirm');
        } else if (presentation.subPhase === 'missing_coins_recovery') {
          bodyKey = t('tutorial.step.c3_buy_campfire.bodyMissingCoins', {
            cost: formatCoins(dynamicValues.campfireCost, locale),
          });
        } else if (
          presentation.subPhase === 'replay_no_campfire' ||
          (state.mode === 'replay' && presentation.canClickNext)
        ) {
          bodyKey = t('tutorial.step.c3_buy_campfire.bodyReplay', {
            cost: formatCoins(dynamicValues.campfireCost, locale),
          });
        }
        return {
          title: t('tutorial.step.c3_buy_campfire.title'),
          body: bodyKey,
        };
      }
      case 'c3_repeat_loop':
        return {
          title: t('tutorial.step.c3_repeat_loop.title'),
          body: t('tutorial.step.c3_repeat_loop.body'),
        };
      case 'c3_next_goals':
        return {
          title: t('tutorial.step.c3_next_goals.title'),
          body: t('tutorial.step.c3_next_goals.body', {
            standingStoneMinutes: dynamicValues.standingStoneMinutes,
            rockShelterMinutes: dynamicValues.rockShelterMinutes,
          }),
        };
      case 'c3_select_campfire':
        return {
          title: t('tutorial.step.c3_select_campfire.title'),
          body:
            presentation.subPhase === 'map_full_no_space'
              ? t('tutorial.step.c3_select_campfire.bodyMapFull')
              : presentation.subPhase === 'replay_no_campfire'
              ? t('tutorial.step.c3_select_campfire.bodyReplayEmpty')
              : t('tutorial.step.c3_select_campfire.body'),
        };
      case 'c3_building_actions':
        return {
          title: t('tutorial.step.c3_building_actions.title'),
          body:
            presentation.subPhase === 'modal_closed_reopen'
              ? t('tutorial.step.c3_building_actions.bodyReopen')
              : t('tutorial.step.c3_building_actions.body'),
        };
      case 'c3_upgrade_cost':
        return {
          title: t('tutorial.step.c3_upgrade_cost.title'),
          body: t('tutorial.step.c3_upgrade_cost.body', {
            upgradeCost: formatCoins(dynamicValues.campfireUpgradeLv1To2Cost, locale),
          }),
        };
      case 'c4_quests':
        return {
          title: t('tutorial.step.c4_quests.title'),
          body: t('tutorial.step.c4_quests.body'),
        };
      case 'c4_awards_settings':
        return {
          title: t('tutorial.step.c4_awards_settings.title'),
          body: t('tutorial.step.c4_awards_settings.body'),
        };
    }
  };

  const { title, body } = resolveCopy();
  const isWelcome = presentation.stepId === 'c1_welcome';
  const isFinal = presentation.stepId === 'c4_awards_settings';
  const isProfileSheetSpotlight =
    presentation.stepId === 'c2_active_profiles' &&
    presentation.targetId === 'profile-sheet-overview';

  const placement = computeTooltipPlacement({
    targetRect,
    containerWidth: containerSize.width,
    containerHeight: containerSize.height,
    cardHeight,
  });

  const tooltipStyle: React.CSSProperties = {
    top: placement.top,
    left: placement.left,
    right: placement.right,
  };

  const scrimInteractiveClass =
    'bg-slate-950/60 pointer-events-auto transition-opacity duration-150 motion-reduce:transition-none';

  return (
    <div
      ref={rootRef}
      data-testid="tutorial-overlay"
      data-tutorial-step={presentation.stepId}
      role="dialog"
      aria-modal="false"
      aria-label={t('tutorial.common.dialogAria')}
      className={`absolute inset-0 ${
        isProfileSheetSpotlight ? 'z-[60]' : 'z-[45]'
      } pointer-events-none select-none overflow-hidden`}
    >
      {/* Backdrop Scrim with genuine click-through spotlight cutout */}
      {targetRect ? (
        <>
          {!isProfileSheetSpotlight && (
            <>
              <div
                aria-hidden="true"
                className={`absolute left-0 right-0 top-0 ${scrimInteractiveClass}`}
                style={{ height: Math.max(0, targetRect.top) }}
              />
              <div
                aria-hidden="true"
                className={`absolute left-0 ${scrimInteractiveClass}`}
                style={{
                  top: targetRect.top,
                  height: targetRect.height,
                  width: Math.max(0, targetRect.left),
                }}
              />
              <div
                aria-hidden="true"
                className={`absolute right-0 ${scrimInteractiveClass}`}
                style={{
                  top: targetRect.top,
                  height: targetRect.height,
                  left: targetRect.left + targetRect.width,
                }}
              />
              <div
                aria-hidden="true"
                className={`absolute left-0 right-0 bottom-0 ${scrimInteractiveClass}`}
                style={{ top: targetRect.top + targetRect.height }}
              />
            </>
          )}
          {/* Glowing Spotlight Ring */}
          <div
            data-testid="tutorial-spotlight-ring"
            aria-hidden="true"
            className="absolute rounded-xl ring-2 ring-amber-400 shadow-[0_0_0_2px_rgba(99,102,241,0.5)] pointer-events-none"
            style={{
              top: targetRect.top,
              left: targetRect.left,
              width: targetRect.width,
              height: targetRect.height,
            }}
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-slate-950/60 pointer-events-auto"
        />
      )}

      {/* Responsive Tooltip Card inside 400x600 popup */}
      <div
        ref={tooltipCardRef}
        data-testid="tutorial-tooltip-card"
        style={tooltipStyle}
        className={`absolute pointer-events-auto rounded-2xl border border-indigo-200 dark:border-indigo-700/80 bg-white dark:bg-slate-900 shadow-2xl p-3 text-slate-900 dark:text-slate-100 space-y-2 ${
          isProfileSheetSpotlight ? 'z-[61]' : 'z-[46]'
        }`}
      >
        {/* Top Meta Bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/80 dark:border-indigo-800/70 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
              <Sparkles className="w-2.5 h-2.5 shrink-0" />
              <span>
                {t('tutorial.common.stepCounter', {
                  order: presentation.order,
                  total: presentation.totalSteps,
                })}
              </span>
            </span>
            <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 truncate">
              {chapterLabel}
            </span>
          </div>

          <button
            type="button"
            data-testid="tutorial-skip-btn"
            onClick={() => setConfirmSkip(true)}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-3 h-3 shrink-0" />
            <span>{t('tutorial.common.skipBtn')}</span>
          </button>
        </div>

        {/* Skip Confirmation Inline Box */}
        {confirmSkip ? (
          <div
            data-testid="tutorial-skip-confirm"
            className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/40 p-2.5 space-y-2"
          >
            <div className="flex items-start gap-2">
              <HelpCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {t('tutorial.common.skipConfirmTitle')}
                </div>
                <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-snug mt-0.5">
                  {t('tutorial.common.skipConfirmDesc')}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                data-testid="tutorial-skip-confirm-no"
                onClick={() => setConfirmSkip(false)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                {t('tutorial.common.skipConfirmNo')}
              </button>
              <button
                type="button"
                data-testid="tutorial-skip-confirm-yes"
                onClick={onSkip}
                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
              >
                {t('tutorial.common.skipConfirmYes')}
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Content */}
            <div className="space-y-1">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                {title}
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {body}
              </p>
              {presentation.requiresInteraction && !presentation.canClickNext && (
                <p
                  data-testid="tutorial-action-hint"
                  className="text-[10px] font-medium text-amber-700 dark:text-amber-300 leading-snug pt-0.5"
                >
                  {presentation.stepId === 'c2_finish_session' &&
                  presentation.subPhase === 'session_still_running'
                    ? t('tutorial.common.finishSessionHint')
                    : t('tutorial.common.completeActionHint')}
                </p>
              )}
            </div>

            {/* Footer Controls */}
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-1.5">
                {presentation.canGoBack && (
                  <button
                    type="button"
                    data-testid="tutorial-back-btn"
                    onClick={onBack}
                    className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <ChevronLeft className="w-3 h-3 shrink-0" />
                    <span>{t('tutorial.common.backBtn')}</span>
                  </button>
                )}

                {!isFinal && (
                  <button
                    type="button"
                    data-testid="tutorial-later-btn"
                    onClick={onLater}
                    title={t('tutorial.common.laterBtn')}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    <PauseCircle className="w-3 h-3 shrink-0" />
                    <span>{t('tutorial.common.laterBtn')}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {presentation.showExitAbandonedCta && onExitAbandonedSession && (
                  <button
                    type="button"
                    data-testid="tutorial-exit-abandoned-btn"
                    onClick={onExitAbandonedSession}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <span>{t('tutorial.common.exitOutcomeBtn')}</span>
                  </button>
                )}

                {presentation.showRetryFocusCta && onGoToFocus && (
                  <button
                    type="button"
                    data-testid="tutorial-goto-focus-btn"
                    onClick={onGoToFocus}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <Clock className="w-3 h-3 shrink-0" />
                    <span>{t('tutorial.common.goToFocusBtn')}</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="tutorial-next-btn"
                  disabled={!presentation.canClickNext}
                  aria-disabled={!presentation.canClickNext}
                  onClick={() => {
                    if (!presentation.canClickNext) return;
                    onNext();
                  }}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-semibold ${
                    presentation.canClickNext
                      ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs cursor-pointer'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 opacity-60 cursor-not-allowed'
                  }`}
                >
                  <span>
                    {isWelcome
                      ? t('tutorial.common.startBtn')
                      : isFinal
                      ? t('tutorial.common.finishBtn')
                      : t('tutorial.common.nextBtn')}
                  </span>
                  {!isFinal && <ChevronRight className="w-3 h-3 shrink-0" />}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
