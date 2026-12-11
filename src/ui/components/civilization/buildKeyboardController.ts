export type BuildKeyAction =
  | 'NONE'
  | 'CLOSE_ERA_MODAL'
  | 'CLOSE_CLEARING_MODAL'
  | 'CLOSE_BUILDING_DETAILS'
  | 'CLOSE_EXPANSION_MODAL'
  | 'CANCEL_EXPANSION'
  | 'CLOSE_CATALOG'
  | 'DESELECT_BUILD_ITEM'
  | 'CLOSE_BUILD_BAR'
  | 'DELETE_SELECTED_OR_LAST_GHOST'
  | 'DELETE_LAST_DRAFT_PATH'
  | 'UNDO_LAST_PATH_STROKE'
  | 'CONFIRM_BUILD_DRAFT';

export interface BuildKeyboardContext {
  readonly isEraModalOpen: boolean;
  readonly isClearingModalOpen: boolean;
  readonly isBuildingDetailsOpen: boolean;
  readonly isExpansionModalOpen: boolean;
  readonly canCancelExpansion: boolean;
  readonly isCatalogOpen: boolean;
  readonly isBuildBarOpen: boolean;
  readonly selectedItemKey: string | null;
  readonly selectedGhostId: string | null;
  readonly draftGhostCount: number;
  readonly draftPathCount?: number;
  readonly isPathEraserActive?: boolean;
  readonly isPathUnlinkActive?: boolean;
  readonly isCtrlOrMeta?: boolean;
  readonly isSubmitting: boolean;
  readonly hasValidationBlocker: boolean;
  readonly isTypingTarget: boolean;
}

export function isTypingElementTarget(target: EventTarget | null | undefined): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  if (el.isContentEditable) return true;
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function resolveBuildKeyAction(
  key: string,
  ctx: BuildKeyboardContext
): BuildKeyAction {
  if (ctx.isTypingTarget) {
    return 'NONE';
  }

  if (key === 'Escape') {
    if (ctx.isEraModalOpen) return 'CLOSE_ERA_MODAL';
    if (ctx.isClearingModalOpen) return 'CLOSE_CLEARING_MODAL';
    if (ctx.isBuildingDetailsOpen) return 'CLOSE_BUILDING_DETAILS';
    if (ctx.isExpansionModalOpen) return 'CLOSE_EXPANSION_MODAL';
    if (ctx.canCancelExpansion) return 'CANCEL_EXPANSION';
    if (ctx.isCatalogOpen) return 'CLOSE_CATALOG';
    if (ctx.isBuildBarOpen) {
      return ctx.selectedItemKey !== null || ctx.isPathEraserActive || ctx.isPathUnlinkActive
        ? 'DESELECT_BUILD_ITEM'
        : 'CLOSE_BUILD_BAR';
    }
    return 'NONE';
  }

  if (
    !ctx.isBuildBarOpen ||
    ctx.isEraModalOpen ||
    ctx.isClearingModalOpen ||
    ctx.isBuildingDetailsOpen ||
    ctx.isExpansionModalOpen ||
    ctx.canCancelExpansion ||
    ctx.isCatalogOpen
  ) {
    return 'NONE';
  }

  const draftPathCount = ctx.draftPathCount ?? 0;

  if (ctx.isCtrlOrMeta && (key === 'z' || key === 'Z')) {
    if (!ctx.isSubmitting && draftPathCount > 0) {
      return 'UNDO_LAST_PATH_STROKE';
    }
    return 'NONE';
  }

  if (key === 'Delete' || key === 'Backspace') {
    if (ctx.isSubmitting) return 'NONE';
    if (ctx.selectedGhostId !== null || ctx.draftGhostCount > 0) {
      return 'DELETE_SELECTED_OR_LAST_GHOST';
    }
    if (draftPathCount > 0) {
      return 'DELETE_LAST_DRAFT_PATH';
    }
    return 'NONE';
  }

  if (key === 'Enter') {
    if (
      !ctx.isSubmitting &&
      ctx.draftGhostCount + draftPathCount > 0 &&
      !ctx.hasValidationBlocker
    ) {
      return 'CONFIRM_BUILD_DRAFT';
    }
    return 'NONE';
  }

  return 'NONE';
}
