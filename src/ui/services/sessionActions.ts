import { ExtensionMessage, MessageResponse } from '../../types/messages.ts';
import { AppError, ErrorCode } from '../../types/errors.ts';
import { sendExtensionMessage } from './extensionClient.ts';

export type SendMessageFn = (message: ExtensionMessage) => Promise<MessageResponse<unknown>>;

export type SessionControlAction =
  | 'PAUSE_SESSION'
  | 'RESUME_SESSION'
  | 'GIVE_UP_SESSION'
  | 'FINISH_STOPWATCH'
  | 'SKIP_POMODORO_BREAK';

/**
 * Executes a session control message against the background worker, refreshes UI state,
 * and throws an AppError carrying the authoritative errorCode/errorParams if !res.success.
 */
export async function executeSessionControlAction(
  action: SessionControlAction,
  refreshState: () => Promise<void>,
  fallbackErrorCode: ErrorCode = 'ACTION_FAILED',
  fallbackErrorMessage = 'Session action failed.',
  sendMessage: SendMessageFn = sendExtensionMessage
): Promise<void> {
  const res = await sendMessage({ action });
  await refreshState();
  if (!res.success) {
    throw new AppError(
      (res.errorCode as ErrorCode) ?? fallbackErrorCode,
      res.error || fallbackErrorMessage,
      res.errorParams
    );
  }
}

/**
 * Skips an active Pomodoro break phase (SHORT_BREAK or LONG_BREAK), transitions
 * immediately to the next Focus interval, refreshes UI state, and throws on failure
 * so the caller can surface the authoritative backend error message & code.
 */
export async function skipPomodoroBreakAction(
  refreshState: () => Promise<void>,
  sendMessage: SendMessageFn = sendExtensionMessage
): Promise<void> {
  await executeSessionControlAction(
    'SKIP_POMODORO_BREAK',
    refreshState,
    'SKIP_BREAK_FAILED',
    'Failed to skip Pomodoro break.',
    sendMessage
  );
}
