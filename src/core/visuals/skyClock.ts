import { SessionSnapshot } from '../../types/session.ts';
import {
  DAY_CYCLE_DURATION_MS,
  DEFAULT_SKY_CLOCK_MS,
  formatGameTimeHHMM,
  gameMinutesToMs,
  migrateV1AccumulatedMsToV2,
  msToGameMinutes,
  parseHHMMToMinutes,
} from './dayNightCycle.ts';

/**
 * Unified 24h Sky Clock Controller (Milestone P8.1b / VIS-1b).
 *
 * Advances by the mathematical UNION of:
 *   (A) Intervals when any popup is open & visible (with single-leader lease across popups)
 *   (B) Intervals when a Focus session is actively RUNNING
 *       (Countdown, Stopwatch, Pomodoro Countdown/Stopwatch including Breaks;
 *        excluding Pause intervals and stopping at Completed/Abandoned/Interrupted)
 *
 * Overlapping intervals when BOTH popup is visible AND a Focus session is running
 * count strictly ONCE (1x), never 2x. Reconciling the same timestamps multiple times
 * is 100% idempotent via `lastReconciledAt`.
 */

export const SKY_CLOCK_RECORD_VERSION = 2;

export interface SkyClockRecord {
  version: 2;
  accumulatedMs: number;
  lastReconciledAt: number;
  lastSeenAt: number;
  activeOwnerId?: string;
  ownerHeartbeatAt?: number;
}

export interface TimeInterval {
  readonly startMs: number;
  readonly endMs: number;
}

export interface SkyClockStorage {
  load(): Promise<unknown>;
  save(next: SkyClockRecord): Promise<void>;
}

export type SessionInput = SessionSnapshot | null | undefined;

export interface SkyClockControllerOptions {
  readonly storage: SkyClockStorage;
  readonly now?: () => number;
  readonly isVisible?: () => boolean;
  readonly getSession?: () => SessionInput | readonly SessionInput[];
  readonly instanceId: string;
  readonly saveIntervalMs?: number;
  readonly leaseTtlMs?: number;
  readonly maxStepMs?: number;
  readonly maxOfflineReconcileMs?: number;
  readonly clockSpeed?: number;
}

export const SKY_CLOCK_SAVE_INTERVAL_MS = 8_000;
export const SKY_CLOCK_LEASE_TTL_MS = 12_000;
export const MAX_SKY_CLOCK_STEP_MS = 15_000;
export const MAX_SESSION_RECONCILE_SPAN_MS = 12 * 60 * 60 * 1000; // 12h safety clamp

/**
 * Merges unsorted/overlapping intervals [startMs, endMs] into disjoint sorted intervals.
 */
export function mergeTimeIntervals(intervals: readonly TimeInterval[]): TimeInterval[] {
  const valid = intervals
    .filter(
      (it) =>
        it &&
        typeof it.startMs === 'number' &&
        typeof it.endMs === 'number' &&
        Number.isFinite(it.startMs) &&
        Number.isFinite(it.endMs) &&
        it.endMs > it.startMs
    )
    .map((it) => ({ startMs: it.startMs, endMs: it.endMs }))
    .sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);

  if (valid.length === 0) return [];

  const merged: Array<{ startMs: number; endMs: number }> = [valid[0]];
  for (let i = 1; i < valid.length; i += 1) {
    const curr = valid[i];
    const last = merged[merged.length - 1];
    if (curr.startMs <= last.endMs) {
      if (curr.endMs > last.endMs) {
        last.endMs = curr.endMs;
      }
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

/**
 * Clamps intervals to [minMs, maxMs].
 */
export function clipIntervals(
  intervals: readonly TimeInterval[],
  minMs: number,
  maxMs: number
): TimeInterval[] {
  if (!Number.isFinite(minMs) || !Number.isFinite(maxMs) || maxMs <= minMs) {
    return [];
  }
  const clipped: TimeInterval[] = [];
  for (const it of intervals) {
    const s = Math.max(minMs, it.startMs);
    const e = Math.min(maxMs, it.endMs);
    if (e > s) {
      clipped.push({ startMs: s, endMs: e });
    }
  }
  return mergeTimeIntervals(clipped);
}

/**
 * Computes set difference: baseIntervals \ excludeIntervals.
 */
export function subtractIntervals(
  baseIntervals: readonly TimeInterval[],
  excludeIntervals: readonly TimeInterval[]
): TimeInterval[] {
  const base = mergeTimeIntervals(baseIntervals);
  const excl = mergeTimeIntervals(excludeIntervals);
  if (base.length === 0 || excl.length === 0) return base;

  const result: TimeInterval[] = [];
  for (const seg of base) {
    let cursor = seg.startMs;
    for (const ex of excl) {
      if (ex.endMs <= cursor) continue;
      if (ex.startMs >= seg.endMs) break;
      if (ex.startMs > cursor) {
        result.push({ startMs: cursor, endMs: Math.min(ex.startMs, seg.endMs) });
      }
      if (ex.endMs > cursor) {
        cursor = ex.endMs;
      }
      if (cursor >= seg.endMs) break;
    }
    if (cursor < seg.endMs) {
      result.push({ startMs: cursor, endMs: seg.endMs });
    }
  }
  return result;
}

export function sumIntervalsDuration(intervals: readonly TimeInterval[]): number {
  const merged = mergeTimeIntervals(intervals);
  let total = 0;
  for (const it of merged) {
    total += it.endMs - it.startMs;
  }
  return Math.max(0, Math.floor(total));
}

/**
 * Extracts exact active (non-paused) intervals for a SessionSnapshot up to `upToMs`.
 * - Includes Countdown, Stopwatch, and Pomodoro (both Focus AND Break phases).
 * - Excludes Pause intervals (both finalized `pauseHistory` and ongoing `currentPauseStartedAt`).
 * - Stops cleanly at `completedAt` when terminal (`COMPLETED`, `ABANDONED`, `INTERRUPTED`).
 */
export function extractActiveSessionIntervals(
  session: SessionInput,
  upToMs: number
): TimeInterval[] {
  if (!session || typeof session !== 'object') return [];
  if (session.status === 'IDLE') return [];
  if (typeof session.startedAt !== 'number' || !Number.isFinite(session.startedAt)) return [];
  if (typeof upToMs !== 'number' || !Number.isFinite(upToMs)) return [];

  const isTerminal =
    session.status === 'COMPLETED' ||
    session.status === 'ABANDONED' ||
    session.status === 'INTERRUPTED';

  const rawEnd = isTerminal
    ? typeof session.completedAt === 'number' && Number.isFinite(session.completedAt)
      ? session.completedAt
      : typeof session.lastHeartbeatAt === 'number' && Number.isFinite(session.lastHeartbeatAt)
        ? session.lastHeartbeatAt
        : session.startedAt
    : upToMs;

  const endMs = Math.min(upToMs, rawEnd);
  if (endMs <= session.startedAt) return [];

  const pauses: TimeInterval[] = [];
  if (Array.isArray(session.pauseHistory)) {
    for (const p of session.pauseHistory) {
      if (
        p &&
        typeof p.pausedAt === 'number' &&
        typeof p.resumedAt === 'number' &&
        Number.isFinite(p.pausedAt) &&
        Number.isFinite(p.resumedAt) &&
        p.resumedAt > p.pausedAt
      ) {
        pauses.push({ startMs: p.pausedAt, endMs: p.resumedAt });
      }
    }
  }

  if (
    session.status === 'PAUSED' &&
    typeof session.currentPauseStartedAt === 'number' &&
    Number.isFinite(session.currentPauseStartedAt) &&
    endMs > session.currentPauseStartedAt
  ) {
    pauses.push({ startMs: session.currentPauseStartedAt, endMs });
  }

  return subtractIntervals([{ startMs: session.startedAt, endMs }], pauses);
}

/**
 * Computes total elapsed duration across the union of popup-visible intervals
 * and active running session intervals inside [windowStartMs, windowEndMs].
 */
export function computeUnionElapsedMs(params: {
  readonly windowStartMs: number;
  readonly windowEndMs: number;
  readonly popupVisibleIntervals?: readonly TimeInterval[];
  readonly sessions?: readonly SessionInput[];
}): number {
  const { windowStartMs, windowEndMs, popupVisibleIntervals = [], sessions = [] } = params;
  if (
    !Number.isFinite(windowStartMs) ||
    !Number.isFinite(windowEndMs) ||
    windowEndMs <= windowStartMs
  ) {
    return 0;
  }

  const allIntervals: TimeInterval[] = [...popupVisibleIntervals];
  for (const sess of sessions) {
    if (sess) {
      allIntervals.push(...extractActiveSessionIntervals(sess, windowEndMs));
    }
  }

  const clippedUnion = clipIntervals(allIntervals, windowStartMs, windowEndMs);
  return sumIntervalsDuration(clippedUnion);
}

function normalizeSessionsList(
  input?: SessionInput | readonly SessionInput[]
): SessionInput[] {
  if (!input) return [];
  if (Array.isArray(input)) return [...input];
  return [input as SessionInput];
}

/**
 * Parses and sanitizes `fq_sky_clock` storage values, migrating legacy P8.1 v1 records
 * smoothly to v2 (with 08:00 daytime default for fresh installs or corrupt inputs).
 */
export function sanitizeSkyClockRecord(raw: unknown): SkyClockRecord {
  if (!raw || typeof raw !== 'object') {
    return {
      version: SKY_CLOCK_RECORD_VERSION,
      accumulatedMs: DEFAULT_SKY_CLOCK_MS,
      lastReconciledAt: 0,
      lastSeenAt: 0,
    };
  }
  const obj = raw as Record<string, unknown>;
  const accRaw = obj.accumulatedMs;
  const seenRaw = obj.lastSeenAt;
  const reconciledRaw = obj.lastReconciledAt;

  const hasValidAcc = typeof accRaw === 'number' && Number.isFinite(accRaw) && accRaw >= 0;
  const isV2 = obj.version === SKY_CLOCK_RECORD_VERSION;

  const accumulatedMs = hasValidAcc
    ? isV2
      ? Math.floor(accRaw)
      : migrateV1AccumulatedMsToV2(Math.floor(accRaw))
    : DEFAULT_SKY_CLOCK_MS;

  const lastSeenAt =
    typeof seenRaw === 'number' && Number.isFinite(seenRaw) && seenRaw >= 0
      ? Math.floor(seenRaw)
      : 0;

  const lastReconciledAt =
    isV2 && typeof reconciledRaw === 'number' && Number.isFinite(reconciledRaw) && reconciledRaw >= 0
      ? Math.floor(reconciledRaw)
      : lastSeenAt;

  const activeOwnerId =
    typeof obj.activeOwnerId === 'string' && obj.activeOwnerId.trim().length > 0
      ? obj.activeOwnerId
      : undefined;
  const hbRaw = obj.ownerHeartbeatAt;
  const ownerHeartbeatAt =
    typeof hbRaw === 'number' && Number.isFinite(hbRaw) && hbRaw >= 0
      ? Math.floor(hbRaw)
      : undefined;

  return {
    version: SKY_CLOCK_RECORD_VERSION,
    accumulatedMs,
    lastReconciledAt,
    lastSeenAt,
    ...(activeOwnerId ? { activeOwnerId } : {}),
    ...(ownerHeartbeatAt !== undefined ? { ownerHeartbeatAt } : {}),
  };
}

/**
 * Pure helper to reconcile a stored SkyClockRecord with current session intervals up to `nowMs`.
 * Safe against backward system clocks, extreme forward jumps, and repeated idempotent calls.
 */
export function reconcileSkyClockRecord(
  rawRecord: unknown,
  sessionsInput: SessionInput | readonly SessionInput[],
  nowMs: number,
  options?: {
    readonly maxOfflineReconcileMs?: number;
    readonly popupVisibleIntervals?: readonly TimeInterval[];
  }
): { readonly record: SkyClockRecord; readonly deltaMs: number; readonly changed: boolean } {
  const safeNow = typeof nowMs === 'number' && Number.isFinite(nowMs) && nowMs >= 0 ? Math.floor(nowMs) : 0;
  const current = sanitizeSkyClockRecord(rawRecord);
  const maxSpan = options?.maxOfflineReconcileMs ?? MAX_SESSION_RECONCILE_SPAN_MS;
  const sessions = normalizeSessionsList(sessionsInput);

  if (safeNow <= current.lastReconciledAt) {
    return { record: current, deltaMs: 0, changed: rawRecord === undefined };
  }

  // On a brand new record (lastReconciledAt === 0), anchor at earliest active session start if recent,
  // or safeNow so we don't advance from Unix epoch 0.
  let windowStart = current.lastReconciledAt;
  if (windowStart <= 0) {
    const earliestSessionStart = sessions.reduce<number>((minStart, sess) => {
      if (sess && typeof sess.startedAt === 'number' && Number.isFinite(sess.startedAt)) {
        return Math.min(minStart, sess.startedAt);
      }
      return minStart;
    }, safeNow);
    windowStart = Math.max(earliestSessionStart, safeNow - maxSpan);
  } else {
    windowStart = Math.max(windowStart, safeNow - maxSpan);
  }

  const deltaMs = computeUnionElapsedMs({
    windowStartMs: windowStart,
    windowEndMs: safeNow,
    popupVisibleIntervals: options?.popupVisibleIntervals,
    sessions,
  });

  const nextRecord: SkyClockRecord = {
    ...current,
    version: SKY_CLOCK_RECORD_VERSION,
    accumulatedMs: current.accumulatedMs + deltaMs,
    lastReconciledAt: safeNow,
    lastSeenAt: Math.max(current.lastSeenAt, safeNow),
  };

  return {
    record: nextRecord,
    deltaMs,
    changed:
      deltaMs > 0 ||
      current.lastReconciledAt !== safeNow ||
      (rawRecord as { version?: unknown } | undefined)?.version !== SKY_CLOCK_RECORD_VERSION,
  };
}

function isLeaseOwnedByOther(
  record: SkyClockRecord,
  instanceId: string,
  nowMs: number,
  leaseTtlMs: number
): boolean {
  if (!record.activeOwnerId || record.activeOwnerId === instanceId) {
    return false;
  }
  if (record.ownerHeartbeatAt === undefined) {
    return false;
  }
  return nowMs - record.ownerHeartbeatAt <= leaseTtlMs;
}

export class SkyClockController {
  private readonly storage: SkyClockStorage;
  private readonly now: () => number;
  private readonly isVisible: () => boolean;
  private readonly getSessionFn?: () => SessionInput | readonly SessionInput[];
  private readonly instanceId: string;
  private readonly saveIntervalMs: number;
  private readonly leaseTtlMs: number;
  private readonly maxStepMs: number;
  private readonly maxOfflineReconcileMs: number;

  private accumulatedMs = DEFAULT_SKY_CLOCK_MS;
  private lastReconciledAt = 0;
  private lastTickWallAt: number | null = null;
  private lastSaveAt = 0;
  private isOwner = false;
  private dirty = false;
  private disposed = false;
  private clockSpeed = 1;

  constructor(options: SkyClockControllerOptions) {
    this.storage = options.storage;
    this.now = options.now ?? (() => Date.now());
    this.isVisible = options.isVisible ?? (() => true);
    this.getSessionFn = options.getSession;
    this.instanceId = options.instanceId;
    this.saveIntervalMs = options.saveIntervalMs ?? SKY_CLOCK_SAVE_INTERVAL_MS;
    this.leaseTtlMs = options.leaseTtlMs ?? SKY_CLOCK_LEASE_TTL_MS;
    this.maxStepMs = options.maxStepMs ?? MAX_SKY_CLOCK_STEP_MS;
    this.maxOfflineReconcileMs = options.maxOfflineReconcileMs ?? MAX_SESSION_RECONCILE_SPAN_MS;
    this.setClockSpeed(options.clockSpeed ?? 1);
  }

  /**
   * Updates the visual-only live tick multiplier without altering `accumulatedMs`
   * or `lastReconciledAt` (zero jump on mid-day speed changes).
   */
  setClockSpeed(speed: number): void {
    const allowed =
      speed === 0.5 || speed === 1 || speed === 2 || speed === 4 || speed === 8;
    this.clockSpeed = allowed ? speed : 1;
  }

  getClockSpeed(): number {
    return this.clockSpeed;
  }

  /**
   * Single multiplication point for live popup-visible owner ticks.
   * Offline reconcile (`init`, `reconcileWithSessions`, background service worker) stays 1x.
   */
  private scaleLiveDelta(rawDeltaMs: number): number {
    if (!Number.isFinite(rawDeltaMs) || rawDeltaMs <= 0) return 0;
    return Math.round(rawDeltaMs * this.clockSpeed);
  }

  private resolveSessions(explicit?: SessionInput | readonly SessionInput[]): SessionInput[] {
    if (explicit !== undefined) {
      return normalizeSessionsList(explicit);
    }
    return this.getSessionFn ? normalizeSessionsList(this.getSessionFn()) : [];
  }

  getAccumulatedMs(): number {
    return this.accumulatedMs;
  }

  getGameMinutes(): number {
    return msToGameMinutes(this.accumulatedMs);
  }

  getFormattedTime(): string {
    return formatGameTimeHHMM(this.getGameMinutes());
  }

  async init(sessionsArg?: SessionInput | readonly SessionInput[]): Promise<number> {
    const currentNow = this.now();
    const raw = await this.storage.load();
    const sessions = this.resolveSessions(sessionsArg);
    const reconciled = reconcileSkyClockRecord(raw, sessions, currentNow, {
      maxOfflineReconcileMs: this.maxOfflineReconcileMs,
    });
    const record = reconciled.record;

    this.accumulatedMs = record.accumulatedMs;
    this.lastReconciledAt = record.lastReconciledAt;
    this.dirty = false;

    const ownedByOther = isLeaseOwnedByOther(record, this.instanceId, currentNow, this.leaseTtlMs);
    if (this.isVisible()) {
      this.lastTickWallAt = currentNow;
      if (!ownedByOther) {
        this.isOwner = true;
        this.lastSaveAt = currentNow;
        await this.storage.save({
          ...record,
          activeOwnerId: this.instanceId,
          ownerHeartbeatAt: currentNow,
        });
      } else {
        this.isOwner = false;
      }
    } else {
      this.lastTickWallAt = null;
      this.isOwner = false;
      if (reconciled.changed && !ownedByOther) {
        this.lastSaveAt = currentNow;
        await this.storage.save(record);
      }
    }

    return this.accumulatedMs;
  }

  async syncFromStorage(): Promise<number> {
    if (this.disposed) return this.accumulatedMs;
    const record = sanitizeSkyClockRecord(await this.storage.load());
    if (!this.isOwner || record.lastReconciledAt >= this.lastReconciledAt) {
      if (!this.isOwner || record.accumulatedMs >= this.accumulatedMs) {
        this.accumulatedMs = record.accumulatedMs;
        this.lastReconciledAt = Math.max(this.lastReconciledAt, record.lastReconciledAt);
      }
    }
    return this.accumulatedMs;
  }

  /**
   * Reconciles any active running Focus session progress while popup was hidden/closed,
   * or during session transitions while popup is mounted. Idempotent via `lastReconciledAt`.
   */
  async reconcileWithSessions(sessionsArg?: SessionInput | readonly SessionInput[]): Promise<number> {
    if (this.disposed) return this.accumulatedMs;
    const currentNow = this.now();
    const sessions = this.resolveSessions(sessionsArg);
    const latest = sanitizeSkyClockRecord(await this.storage.load());
    const baseRecord: SkyClockRecord =
      this.isOwner && this.lastReconciledAt >= latest.lastReconciledAt
        ? {
            ...latest,
            accumulatedMs: Math.max(this.accumulatedMs, latest.accumulatedMs),
            lastReconciledAt: Math.max(this.lastReconciledAt, latest.lastReconciledAt),
          }
        : latest;

    const ownedByOther = isLeaseOwnedByOther(latest, this.instanceId, currentNow, this.leaseTtlMs);
    const popupIntervals: TimeInterval[] =
      this.isVisible() && !ownedByOther && this.lastTickWallAt !== null
        ? [{ startMs: this.lastTickWallAt, endMs: Math.min(currentNow, this.lastTickWallAt + this.maxStepMs) }]
        : [];

    const reconciled = reconcileSkyClockRecord(baseRecord, sessions, currentNow, {
      maxOfflineReconcileMs: this.maxOfflineReconcileMs,
      popupVisibleIntervals: popupIntervals,
    });

    this.accumulatedMs = reconciled.record.accumulatedMs;
    this.lastReconciledAt = reconciled.record.lastReconciledAt;
    if (this.isVisible()) {
      this.lastTickWallAt = currentNow;
    }

    if (reconciled.changed && !ownedByOther) {
      this.lastSaveAt = currentNow;
      this.dirty = false;
      await this.storage.save({
        ...reconciled.record,
        ...(this.isVisible()
          ? { activeOwnerId: this.instanceId, ownerHeartbeatAt: currentNow }
          : {}),
      });
    }

    return this.accumulatedMs;
  }

  async tick(sessionsArg?: SessionInput | readonly SessionInput[]): Promise<number> {
    if (this.disposed) return this.accumulatedMs;
    const currentNow = this.now();
    const sessions = this.resolveSessions(sessionsArg);

    if (!this.isVisible()) {
      this.lastTickWallAt = null;
      return this.reconcileWithSessions(sessions);
    }

    const latest = sanitizeSkyClockRecord(await this.storage.load());
    const ownedByOther = isLeaseOwnedByOther(latest, this.instanceId, currentNow, this.leaseTtlMs);

    if (ownedByOther) {
      this.isOwner = false;
      this.dirty = false;
      this.accumulatedMs = latest.accumulatedMs;
      this.lastReconciledAt = latest.lastReconciledAt;
      this.lastTickWallAt = currentNow;
      return this.accumulatedMs;
    }

    if (!this.isOwner) {
      this.isOwner = true;
      const rec = reconcileSkyClockRecord(latest, sessions, currentNow, {
        maxOfflineReconcileMs: this.maxOfflineReconcileMs,
      });
      this.accumulatedMs = rec.record.accumulatedMs;
      this.lastReconciledAt = rec.record.lastReconciledAt;
      this.lastTickWallAt = currentNow;
      this.lastSaveAt = currentNow;
      await this.storage.save({
        ...rec.record,
        activeOwnerId: this.instanceId,
        ownerHeartbeatAt: currentNow,
      });
      return this.accumulatedMs;
    }

    if (this.lastTickWallAt === null) {
      this.lastTickWallAt = currentNow;
      return this.accumulatedMs;
    }

    const prevTick = Math.max(this.lastTickWallAt, this.lastReconciledAt);
    const popupEnd = Math.min(currentNow, prevTick + this.maxStepMs);
    const popupIntervals: TimeInterval[] =
      popupEnd > prevTick ? [{ startMs: prevTick, endMs: popupEnd }] : [];

    // If background already persisted a newer state past our memory lastReconciledAt, merge cleanly
    const useLatest = latest.lastReconciledAt > this.lastReconciledAt;
    const windowStart = useLatest ? latest.lastReconciledAt : prevTick;
    const baseAcc = useLatest ? latest.accumulatedMs : this.accumulatedMs;

    const spanStart = Math.max(windowStart, currentNow - this.maxOfflineReconcileMs);
    const deltaMs = computeUnionElapsedMs({
      windowStartMs: spanStart,
      windowEndMs: currentNow,
      popupVisibleIntervals: popupIntervals,
      sessions,
    });

    this.lastTickWallAt = currentNow;
    this.lastReconciledAt = Math.max(this.lastReconciledAt, currentNow);
    const scaledDeltaMs = this.scaleLiveDelta(deltaMs);
    if (scaledDeltaMs > 0 || useLatest) {
      this.accumulatedMs = baseAcc + scaledDeltaMs;
      this.dirty = true;
    }

    if (currentNow - this.lastSaveAt >= this.saveIntervalMs) {
      await this.flush(false);
    }

    return this.accumulatedMs;
  }

  async handleVisibilityChange(sessionsArg?: SessionInput | readonly SessionInput[]): Promise<void> {
    if (this.disposed) return;
    const currentNow = this.now();
    const sessions = this.resolveSessions(sessionsArg);

    if (!this.isVisible()) {
      // Finalize any visible seconds before hiding (same single live multiplier; lastReconciledAt advances so next tick won't double-count)
      if (this.isOwner && this.lastTickWallAt !== null && currentNow > this.lastTickWallAt) {
        const delta = Math.min(this.maxStepMs, currentNow - this.lastTickWallAt);
        this.accumulatedMs += this.scaleLiveDelta(delta);
        this.lastReconciledAt = Math.max(this.lastReconciledAt, currentNow);
        this.dirty = true;
      }
      this.lastTickWallAt = null;
      await this.flush(true);
      this.isOwner = false;
      return;
    }

    const latest = sanitizeSkyClockRecord(await this.storage.load());
    const ownedByOther = isLeaseOwnedByOther(latest, this.instanceId, currentNow, this.leaseTtlMs);
    const baseRecord: SkyClockRecord =
      latest.lastReconciledAt >= this.lastReconciledAt
        ? latest
        : {
            ...latest,
            accumulatedMs: Math.max(this.accumulatedMs, latest.accumulatedMs),
            lastReconciledAt: this.lastReconciledAt,
          };

    const reconciled = reconcileSkyClockRecord(baseRecord, sessions, currentNow, {
      maxOfflineReconcileMs: this.maxOfflineReconcileMs,
    });

    this.accumulatedMs = reconciled.record.accumulatedMs;
    this.lastReconciledAt = reconciled.record.lastReconciledAt;
    this.lastTickWallAt = currentNow;
    this.dirty = false;

    if (!ownedByOther) {
      this.isOwner = true;
      this.lastSaveAt = currentNow;
      await this.storage.save({
        ...reconciled.record,
        activeOwnerId: this.instanceId,
        ownerHeartbeatAt: currentNow,
      });
    } else {
      this.isOwner = false;
    }
  }

  async flush(releaseLock = false): Promise<void> {
    if (this.disposed) return;
    const currentNow = this.now();
    const latest = sanitizeSkyClockRecord(await this.storage.load());

    if (isLeaseOwnedByOther(latest, this.instanceId, currentNow, this.leaseTtlMs)) {
      this.isOwner = false;
      this.dirty = false;
      this.accumulatedMs = latest.accumulatedMs;
      this.lastReconciledAt = latest.lastReconciledAt;
      return;
    }

    const ownsStorageLock = latest.activeOwnerId === this.instanceId;
    if (!this.isOwner && !this.dirty && !(releaseLock && ownsStorageLock)) {
      return;
    }

    const finalAccumulated = Math.max(this.accumulatedMs, latest.accumulatedMs);
    const finalReconciledAt = Math.max(this.lastReconciledAt, latest.lastReconciledAt, currentNow);
    this.accumulatedMs = finalAccumulated;
    this.lastReconciledAt = finalReconciledAt;
    this.lastSaveAt = currentNow;
    this.dirty = false;

    if (releaseLock) {
      this.isOwner = false;
      await this.storage.save({
        version: SKY_CLOCK_RECORD_VERSION,
        accumulatedMs: finalAccumulated,
        lastReconciledAt: finalReconciledAt,
        lastSeenAt: currentNow,
      });
      return;
    }

    await this.storage.save({
      version: SKY_CLOCK_RECORD_VERSION,
      accumulatedMs: finalAccumulated,
      lastReconciledAt: finalReconciledAt,
      lastSeenAt: currentNow,
      activeOwnerId: this.instanceId,
      ownerHeartbeatAt: currentNow,
    });
  }

  async setAccumulatedMs(nextMs: number): Promise<number> {
    const currentNow = this.now();
    const safeMs =
      typeof nextMs === 'number' && Number.isFinite(nextMs) && nextMs >= 0
        ? Math.floor(nextMs)
        : DEFAULT_SKY_CLOCK_MS;
    this.accumulatedMs = safeMs;
    this.lastReconciledAt = currentNow;
    this.lastTickWallAt = this.isVisible() ? currentNow : null;
    this.lastSaveAt = currentNow;
    this.dirty = false;
    this.isOwner = this.isVisible();
    await this.storage.save({
      version: SKY_CLOCK_RECORD_VERSION,
      accumulatedMs: safeMs,
      lastReconciledAt: currentNow,
      lastSeenAt: currentNow,
      ...(this.isOwner
        ? { activeOwnerId: this.instanceId, ownerHeartbeatAt: currentNow }
        : {}),
    });
    return safeMs;
  }

  async setGameMinutes(minutes: number): Promise<number> {
    const days = Math.floor(this.accumulatedMs / DAY_CYCLE_DURATION_MS);
    const withinDayMs = gameMinutesToMs(minutes);
    return this.setAccumulatedMs(days * DAY_CYCLE_DURATION_MS + withinDayMs);
  }

  async setGameTimeHHMM(hhmm: string): Promise<number | null> {
    const mins = parseHHMMToMinutes(hhmm);
    if (mins === null) return null;
    return this.setGameMinutes(mins);
  }

  async advanceByMs(deltaMs: number): Promise<number> {
    const safeDelta = typeof deltaMs === 'number' && Number.isFinite(deltaMs) ? deltaMs : 0;
    return this.setAccumulatedMs(Math.max(0, this.accumulatedMs + safeDelta));
  }

  dispose(): void {
    this.disposed = true;
    this.isOwner = false;
    this.dirty = false;
    this.lastTickWallAt = null;
  }
}
