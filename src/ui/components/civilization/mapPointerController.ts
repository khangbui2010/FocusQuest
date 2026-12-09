import { BuildingDefinition } from '../../../core/civilization/buildingTypes.ts';

export const MAP_DRAG_THRESHOLD_PX = 4;

export interface MapPointerDragOrigin {
  readonly clientX: number;
  readonly clientY: number;
  readonly panX: number;
  readonly panY: number;
}

export interface MapPointerPanState {
  readonly dragStart: MapPointerDragOrigin | null;
  readonly hasMoved: boolean;
  readonly isDragging: boolean;
  readonly pan: { readonly x: number; readonly y: number };
}

export type MapPointerPanEvent =
  | {
      readonly type: 'down';
      readonly button: number;
      readonly clientX: number;
      readonly clientY: number;
      readonly panLocked: boolean;
    }
  | {
      readonly type: 'move';
      readonly clientX: number;
      readonly clientY: number;
      readonly panLocked: boolean;
    }
  | {
      readonly type: 'up' | 'cancel' | 'reset';
    };

export function shouldLockMapPan(params: {
  readonly cameraLocked: boolean;
  readonly selectedBuildDef: BuildingDefinition | null;
  readonly isPathToolActive?: boolean;
}): boolean {
  return Boolean(params.cameraLocked || params.selectedBuildDef || params.isPathToolActive);
}

export function reduceMapPointerPan(
  state: MapPointerPanState,
  event: MapPointerPanEvent
): MapPointerPanState {
  switch (event.type) {
    case 'up':
    case 'cancel':
    case 'reset':
      return {
        ...state,
        dragStart: null,
        isDragging: false,
      };

    case 'down':
      if (event.button !== 0 || event.panLocked) {
        return {
          ...state,
          dragStart: null,
          hasMoved: false,
          isDragging: false,
        };
      }
      return {
        ...state,
        dragStart: {
          clientX: event.clientX,
          clientY: event.clientY,
          panX: state.pan.x,
          panY: state.pan.y,
        },
        hasMoved: false,
        isDragging: true,
      };

    case 'move': {
      if (!state.dragStart || event.panLocked) {
        return {
          ...state,
          dragStart: event.panLocked ? null : state.dragStart,
          isDragging: false,
        };
      }

      const dx = event.clientX - state.dragStart.clientX;
      const dy = event.clientY - state.dragStart.clientY;
      const moved = state.hasMoved || Math.hypot(dx, dy) >= MAP_DRAG_THRESHOLD_PX;
      if (!moved) {
        return state;
      }

      return {
        ...state,
        hasMoved: true,
        isDragging: true,
        pan: {
          x: Math.round(state.dragStart.panX + dx),
          y: Math.round(state.dragStart.panY + dy),
        },
      };
    }
  }
}
