/**
 * Pure geometry & DOM scroll utilities for Guided Tutorial spotlight/tooltip positioning (P8.15).
 */

export interface RelativeRect {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
}

export interface TooltipPlacementStyle {
  readonly top: number;
  readonly left: number;
  readonly right: number;
  readonly placement: 'above' | 'below' | 'center';
}

const DEFAULT_SCROLL_MARGIN = 16;
const DEFAULT_CARD_MARGIN = 8;
const DEFAULT_TOOLTIP_GAP = 10;

export function isScrollableOverflow(overflowY: string): boolean {
  return overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay';
}

export function findScrollableAncestors(
  el: HTMLElement,
  boundaryEl?: HTMLElement | null
): HTMLElement[] {
  const ancestors: HTMLElement[] = [];
  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return ancestors;
  }

  let current = el.parentElement;
  while (current && current !== boundaryEl) {
    const style = window.getComputedStyle(current);
    const hasScrollableOverflow = isScrollableOverflow(style.overflowY);
    const hasOverflowContent = current.scrollHeight > current.clientHeight + 1;
    if (hasScrollableOverflow && hasOverflowContent) {
      ancestors.push(current);
    }
    current = current.parentElement;
  }
  return ancestors;
}

export function computeScrollDeltaForRect(
  targetTop: number,
  targetBottom: number,
  containerTop: number,
  containerBottom: number,
  margin: number = DEFAULT_SCROLL_MARGIN
): number {
  const containerHeight = containerBottom - containerTop;
  const targetHeight = targetBottom - targetTop;
  if (containerHeight <= 0) return 0;

  if (targetHeight + margin * 2 > containerHeight) {
    const alignDelta = targetTop - margin - containerTop;
    return Math.abs(alignDelta) >= 1 ? alignDelta : 0;
  }

  if (targetTop < containerTop + margin) {
    return targetTop - margin - containerTop;
  }

  if (targetBottom > containerBottom - margin) {
    return targetBottom + margin - containerBottom;
  }

  return 0;
}

export function scrollTargetIntoView(
  targetEl: HTMLElement,
  boundaryEl: HTMLElement | null,
  reducedMotion: boolean
): boolean {
  const ancestors = findScrollableAncestors(targetEl, boundaryEl);
  let didScroll = false;

  for (const ancestor of ancestors) {
    const tRect = targetEl.getBoundingClientRect();
    const cRect = ancestor.getBoundingClientRect();
    const delta = computeScrollDeltaForRect(
      tRect.top,
      tRect.bottom,
      cRect.top,
      cRect.bottom,
      DEFAULT_SCROLL_MARGIN
    );
    if (Math.abs(delta) >= 1) {
      if (typeof ancestor.scrollBy === 'function') {
        ancestor.scrollBy({
          top: delta,
          behavior: reducedMotion ? 'auto' : 'smooth',
        });
      } else {
        ancestor.scrollTop += delta;
      }
      didScroll = true;
    }
  }

  return didScroll;
}

export function computeTooltipPlacement(params: {
  readonly targetRect: RelativeRect | null;
  readonly containerWidth: number;
  readonly containerHeight: number;
  readonly cardHeight: number;
  readonly horizontalPadding?: number;
  readonly cardMargin?: number;
  readonly gap?: number;
}): TooltipPlacementStyle {
  const horizontalPadding = params.horizontalPadding ?? 16;
  const margin = params.cardMargin ?? DEFAULT_CARD_MARGIN;
  const gap = params.gap ?? DEFAULT_TOOLTIP_GAP;
  const containerHeight = Math.max(200, params.containerHeight);
  const clampedCardHeight = Math.max(80, Math.min(params.cardHeight, containerHeight - margin * 2));

  if (!params.targetRect) {
    const centeredTop = Math.max(margin, Math.round((containerHeight - clampedCardHeight) / 2));
    return {
      top: centeredTop,
      left: horizontalPadding,
      right: horizontalPadding,
      placement: 'center',
    };
  }

  const { targetRect } = params;
  const targetBottom = targetRect.top + targetRect.height;
  const targetCenterY = targetRect.top + targetRect.height / 2;

  const spaceAbove = targetRect.top - gap - margin;
  const spaceBelow = containerHeight - targetBottom - gap - margin;

  const fitsBelow = spaceBelow >= clampedCardHeight;
  const fitsAbove = spaceAbove >= clampedCardHeight;
  const preferBelow = targetCenterY < containerHeight * 0.46;

  let placement: 'above' | 'below';
  if (preferBelow && fitsBelow) {
    placement = 'below';
  } else if (!preferBelow && fitsAbove) {
    placement = 'above';
  } else if (fitsBelow) {
    placement = 'below';
  } else if (fitsAbove) {
    placement = 'above';
  } else {
    placement = spaceBelow >= spaceAbove ? 'below' : 'above';
  }

  const maxTop = Math.max(margin, containerHeight - clampedCardHeight - margin);
  if (placement === 'below') {
    const rawTop = targetBottom + gap;
    return {
      top: Math.max(margin, Math.min(maxTop, rawTop)),
      left: horizontalPadding,
      right: horizontalPadding,
      placement: 'below',
    };
  }

  const rawTop = targetRect.top - gap - clampedCardHeight;
  return {
    top: Math.max(margin, Math.min(maxTop, rawTop)),
    left: horizontalPadding,
    right: horizontalPadding,
    placement: 'above',
  };
}
