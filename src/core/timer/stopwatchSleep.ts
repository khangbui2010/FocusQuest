import { SessionSnapshot } from '../../types/session.ts';

/**
 * Maximum uninterrupted Stopwatch away/sleep gap (in minutes) credited before
 * auto-pausing to prevent multi-hour sleep or system clock jumps from inflating rewards.
 */
export const STOPWATCH_AWAY_TOLERANCE_MIN = 120;
export const STOPWATCH_AWAY_TOLERANCE_MS = STOPWATCH_AWAY_TOLERANCE_MIN * 60_000;

/**
 * Background heartbeat alarm cadence in minutes (chrome.alarms in SessionCoordinator).
 */
export const STOPWATCH_HEARTBEAT_PERIOD_MIN = 1;

/**
 * Threshold above which a gap between consecutive heartbeats is treated as a real
 * sleep/suspension gap rather than minor Chrome MV3 alarm throttling (3x period).
 */
export const STOPWATCH_HEARTBEAT_GAP_THRESHOLD_MS = 3 * 60_000;

export type StopwatchSleepEvaluation =
  | {
      readonly action: 'NONE';
      readonly anchorHeartbeatAt: number;
      readonly deltaSinceCheckpointMs: number;
    }
  | {
      readonly action: 'CREDIT_GAP';
      readonly anchorHeartbeatAt: number;
      readonly gapMs: number;
      readonly deltaSinceCheckpointMs: number;
      readonly isNotableGap: boolean;
    }
  | {
      readonly action: 'AUTO_PAUSE';
      readonly anchorHeartbeatAt: number;
      readonly gapMs: number;
      readonly pausedAtMs: number;
      readonly creditedGapMinutes: number;
      readonly awayMinutes: number;
      readonly deltaUpToPauseMs: number;
    };

export function evaluateRunningStopwatchGap(
  session: Pick<
    SessionSnapshot,
    'mode' | 'status' | 'startedAt' | 'lastHeartbeatAt' | 'lastCheckpointAt'
  >,
  nowMs: number
): StopwatchSleepEvaluation {
  const anchorHeartbeatAt =
    typeof session.lastHeartbeatAt === 'number' &&
    Number.isFinite(session.lastHeartbeatAt) &&
    session.lastHeartbeatAt > 0
      ? session.lastHeartbeatAt
      : session.startedAt;

  if (
    session.mode !== 'STOPWATCH' ||
    session.status !== 'RUNNING' ||
    !Number.isFinite(nowMs) ||
    !Number.isFinite(anchorHeartbeatAt)
  ) {
    return {
      action: 'NONE',
      anchorHeartbeatAt,
      deltaSinceCheckpointMs: 0,
    };
  }

  const gapMs = nowMs - anchorHeartbeatAt;
  const checkpointBase =
    typeof session.lastCheckpointAt === 'number' && Number.isFinite(session.lastCheckpointAt)
      ? session.lastCheckpointAt
      : session.startedAt;

  // Clock rollback / negative jump must never trigger sleep mode or deduct accumulated focus
  if (gapMs < 0) {
    return {
      action: 'NONE',
      anchorHeartbeatAt,
      deltaSinceCheckpointMs: 0,
    };
  }

  if (gapMs > STOPWATCH_AWAY_TOLERANCE_MS) {
    const pausedAtMs = anchorHeartbeatAt + STOPWATCH_AWAY_TOLERANCE_MS;
    const deltaUpToPauseMs = Math.max(0, pausedAtMs - checkpointBase);
    return {
      action: 'AUTO_PAUSE',
      anchorHeartbeatAt,
      gapMs,
      pausedAtMs,
      creditedGapMinutes: STOPWATCH_AWAY_TOLERANCE_MIN,
      awayMinutes: Math.max(STOPWATCH_AWAY_TOLERANCE_MIN + 1, Math.floor(gapMs / 60_000)),
      deltaUpToPauseMs,
    };
  }

  return {
    action: 'CREDIT_GAP',
    anchorHeartbeatAt,
    gapMs,
    deltaSinceCheckpointMs: Math.max(0, nowMs - checkpointBase),
    isNotableGap: gapMs > STOPWATCH_HEARTBEAT_GAP_THRESHOLD_MS,
  };
}
