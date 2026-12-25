/**
 * Background coordinator for synthesized Web Audio ambience mixer (P9.1).
 *
 * Responsibilities:
 * - Persists AmbienceState independently under `fq_ambience_state` (default OFF).
 * - Lazily ensures the shared Offscreen Document exists when ambience is enabled with >=1 active channel.
 * - Shares a single source of truth (`canCloseOffscreenDocument`) with MusicCoordinator so neither
 *   coordinator closes the offscreen document while the other still needs it.
 * - Syncs with Focus Session lifecycle using `deriveAmbienceIntent` (matches lofi rule by default;
 *   optionally fades out during breaks/pauses when `onlyWhileFocus` is enabled).
 */

import { StorageManager } from '../storage/storageManager.ts';
import { IOffscreenAdapter } from '../chrome/offscreenAdapter.ts';
import {
  AmbienceErrorCode,
  AmbienceState,
  AmbienceStatusSnapshot,
  OffscreenAmbienceEvent,
} from '../types/ambience.ts';
import { SessionSnapshot } from '../types/session.ts';
import {
  createDefaultAmbienceState,
  deriveAmbienceIntent,
  getActiveAmbienceKinds,
  isAmbienceActivelyNeeded,
  isAmbienceErrorCode,
  sanitizeAmbienceState,
  validateAmbienceStatePayload,
} from '../core/audio/ambience/index.ts';
import { AppError } from '../types/errors.ts';

export interface AmbienceCoordinatorOptions {
  readonly nowFn?: () => number;
  /** Single-source-of-truth guard injected from background/index.ts to avoid killing lofi music. */
  readonly canCloseDocument?: () => Promise<boolean> | boolean;
}

function createEmptyStatus(state: AmbienceState, mutedForSession: boolean = false): AmbienceStatusSnapshot {
  return {
    enabled: state.enabled,
    activeKinds: mutedForSession ? [] : getActiveAmbienceKinds(state),
    mutedForSession,
    contextState: 'unavailable',
    bufferMemoryKB: 0,
    genMsMax: 0,
    masterVolume: Math.round(state.masterVolume * 100) / 100,
    lastErrorCode: state.lastErrorCode ?? null,
  };
}

function extractAmbienceErrorCode(err: unknown): AmbienceErrorCode {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    if (isAmbienceErrorCode(code)) {
      return code;
    }
  }
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (msg.includes('autoplay') || msg.includes('notallowed') || msg.includes('gesture')) {
    return 'autoplay_blocked';
  }
  if (msg.includes('suspend')) return 'suspended';
  if (msg.includes('memory')) return 'memory_limit';
  if (msg.includes('unavailable')) return 'context_unavailable';
  return 'unknown';
}

export class AmbienceCoordinator {
  private isInitialized = false;
  private initPromise: Promise<AmbienceState> | null = null;
  private queueChain: Promise<unknown> = Promise.resolve();
  private state: AmbienceState;
  private status: AmbienceStatusSnapshot;
  private mutedForSession = false;
  private nowFn: () => number;
  private canCloseDocument?: () => Promise<boolean> | boolean;

  constructor(
    private storage: StorageManager,
    private offscreen: IOffscreenAdapter,
    options?: AmbienceCoordinatorOptions
  ) {
    this.nowFn = options?.nowFn ?? (() => Date.now());
    this.canCloseDocument = options?.canCloseDocument;
    this.state = createDefaultAmbienceState(this.nowFn());
    this.status = createEmptyStatus(this.state);
  }

  /** Allows late-binding after both MusicCoordinator & AmbienceCoordinator are constructed. */
  setCanCloseDocumentGuard(guard: () => Promise<boolean> | boolean): void {
    this.canCloseDocument = guard;
  }

  private runExclusive<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queueChain.then(task, task);
    this.queueChain = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  /** Returns true if ambience currently needs the shared offscreen document alive. */
  isDocumentNeeded(): boolean {
    return isAmbienceActivelyNeeded(this.state) && !this.mutedForSession;
  }

  private async maybeCloseDocument(): Promise<void> {
    const hasDoc = await this.offscreen.hasDocument().catch(() => false);
    if (!hasDoc) return;
    if (this.canCloseDocument) {
      const allowed = await Promise.resolve(this.canCloseDocument()).catch(() => false);
      if (!allowed) return;
    }
    await this.offscreen.closeDocument().catch(() => undefined);
  }

  private async persistState(nextState: AmbienceState): Promise<AmbienceState> {
    this.state = {
      ...nextState,
      lastUpdatedAt: this.nowFn(),
    };
    await this.storage.setAmbienceState(this.state);
    return { ...this.state };
  }

  private async pushStateToOffscreen(
    targetState: AmbienceState,
    mutedForSession: boolean
  ): Promise<AmbienceStatusSnapshot> {
    const shouldPlay = isAmbienceActivelyNeeded(targetState) && !mutedForSession;
    const hasDoc = await this.offscreen.hasDocument().catch(() => false);

    if (!shouldPlay) {
      if (hasDoc) {
        try {
          if (mutedForSession && isAmbienceActivelyNeeded(targetState)) {
            const snap = await this.offscreen.sendCommand<AmbienceStatusSnapshot>({
              target: 'offscreen',
              action: 'AMBIENCE_SET_STATE',
              state: targetState,
              mutedForSession: true,
            });
            if (snap) {
              this.status = snap;
              return { ...snap };
            }
          } else {
            await this.offscreen.sendCommand<AmbienceStatusSnapshot>({
              target: 'offscreen',
              action: 'AMBIENCE_STOP',
            });
          }
        } catch {
          // Non-fatal stop error
        }
        if (!mutedForSession) {
          await this.maybeCloseDocument();
        }
      }
      this.status = createEmptyStatus(targetState, mutedForSession);
      return { ...this.status };
    }

    try {
      await this.offscreen.ensureDocument();
      const snap = await this.offscreen.sendCommand<AmbienceStatusSnapshot>({
        target: 'offscreen',
        action: 'AMBIENCE_SET_STATE',
        state: targetState,
        mutedForSession: false,
      });
      if (snap) {
        this.status = snap;
        if (snap.lastErrorCode) {
          await this.persistState({
            ...this.state,
            lastErrorCode: snap.lastErrorCode,
            lastError: `Ambience error (${snap.lastErrorCode}).`,
          });
        } else if (this.state.lastErrorCode || this.state.lastError) {
          await this.persistState({
            ...this.state,
            lastErrorCode: null,
            lastError: null,
          });
        }
        return { ...snap };
      }
      this.status = {
        ...createEmptyStatus(targetState, false),
        contextState: 'running',
      };
      return { ...this.status };
    } catch (err) {
      const code = extractAmbienceErrorCode(err);
      const message = err instanceof Error ? err.message : String(err);
      await this.persistState({
        ...this.state,
        lastErrorCode: code,
        lastError: message,
      });
      this.status = {
        ...createEmptyStatus(this.state, false),
        lastErrorCode: code,
      };
      return { ...this.status };
    }
  }

  async ensureInitialized(): Promise<AmbienceState> {
    if (this.isInitialized) {
      return { ...this.state };
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = this.runExclusive(async () => {
      const raw = await this.storage.getAmbienceState();
      this.state = sanitizeAmbienceState(raw, this.nowFn());
      this.status = createEmptyStatus(this.state, false);

      // Reconcile against live offscreen document if already alive
      const hasDoc = await this.offscreen.hasDocument().catch(() => false);
      if (hasDoc) {
        try {
          const live = await this.offscreen.sendCommand<AmbienceStatusSnapshot>({
            target: 'offscreen',
            action: 'AMBIENCE_GET_STATUS',
          });
          if (live) {
            this.status = live;
            this.mutedForSession = live.mutedForSession;
          }
        } catch {
          // Keep sanitized storage state
        }
      }

      this.isInitialized = true;
      return { ...this.state };
    });

    try {
      return await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  async getState(): Promise<{ state: AmbienceState; status: AmbienceStatusSnapshot }> {
    await this.ensureInitialized();
    return this.runExclusive(async () => {
      const hasDoc = await this.offscreen.hasDocument().catch(() => false);
      if (hasDoc) {
        try {
          const live = await this.offscreen.sendCommand<AmbienceStatusSnapshot>({
            target: 'offscreen',
            action: 'AMBIENCE_GET_STATUS',
          });
          if (live) {
            this.status = live;
          }
        } catch {
          // Non-fatal
        }
      } else {
        this.status = createEmptyStatus(this.state, this.mutedForSession);
      }
      return {
        state: { ...this.state },
        status: { ...this.status },
      };
    });
  }

  async setState(rawState: unknown): Promise<{ state: AmbienceState; status: AmbienceStatusSnapshot }> {
    await this.ensureInitialized();
    const validation = validateAmbienceStatePayload(rawState);
    if (!validation.valid) {
      throw new AppError('AMBIENCE_INVALID_STATE', validation.error);
    }

    return this.runExclusive(async () => {
      const nextState = await this.persistState({
        ...validation.state,
        lastError: null,
        lastErrorCode: null,
      });

      const session = await this.storage.getCurrentSession();
      const intent = deriveAmbienceIntent(session, nextState.onlyWhileFocus);

      if (!nextState.enabled || !isAmbienceActivelyNeeded(nextState)) {
        this.mutedForSession = false;
        const status = await this.pushStateToOffscreen(nextState, false);
        return { state: { ...this.state }, status };
      }

      if (intent === 'mute_pause') {
        this.mutedForSession = true;
        const status = await this.pushStateToOffscreen(nextState, true);
        return { state: { ...this.state }, status };
      }

      // Note: allow manual user preview even outside an active session when explicitly toggled on,
      // matching how MusicPlayerSheet lets users play/preview lofi tracks outside a session.
      this.mutedForSession = false;
      const status = await this.pushStateToOffscreen(nextState, false);
      return { state: { ...this.state }, status };
    });
  }

  async stop(): Promise<{ state: AmbienceState; status: AmbienceStatusSnapshot }> {
    await this.ensureInitialized();
    return this.runExclusive(async () => {
      this.mutedForSession = false;
      const nextState = await this.persistState({
        ...this.state,
        enabled: false,
        lastError: null,
        lastErrorCode: null,
      });
      const status = await this.pushStateToOffscreen(nextState, false);
      return { state: { ...this.state }, status };
    });
  }

  async handleOffscreenEvent(event: OffscreenAmbienceEvent): Promise<AmbienceState> {
    await this.ensureInitialized();
    return this.runExclusive(async () => {
      if (event.action === 'AMBIENCE_ERROR') {
        const code = isAmbienceErrorCode(event.code) ? event.code : 'unknown';
        this.status = {
          ...this.status,
          lastErrorCode: code,
        };
        return this.persistState({
          ...this.state,
          lastErrorCode: code,
          lastError: typeof event.message === 'string' ? event.message.slice(0, 240) : `Ambience error (${code}).`,
        });
      }
      return { ...this.state };
    });
  }

  async sync(
    sessionOverride?: SessionSnapshot | null,
    reason?: string
  ): Promise<{ state: AmbienceState; status: AmbienceStatusSnapshot }> {
    await this.ensureInitialized();
    return this.runExclusive(async () => {
      const storedSession =
        sessionOverride !== undefined
          ? sessionOverride
          : await this.storage.getCurrentSession();

      const intent = deriveAmbienceIntent(storedSession, this.state.onlyWhileFocus);

      if (intent === 'stop') {
        this.mutedForSession = false;
        if (this.state.enabled) {
          const stopped = await this.persistState({
            ...this.state,
            enabled: false,
          });
          const status = await this.pushStateToOffscreen(stopped, false);
          return { state: { ...this.state }, status };
        }
        await this.maybeCloseDocument();
        this.status = createEmptyStatus(this.state, false);
        return { state: { ...this.state }, status: { ...this.status } };
      }

      if (!isAmbienceActivelyNeeded(this.state)) {
        this.mutedForSession = false;
        return { state: { ...this.state }, status: createEmptyStatus(this.state, false) };
      }

      if (intent === 'mute_pause') {
        this.mutedForSession = true;
        const status = await this.pushStateToOffscreen(this.state, true);
        return { state: { ...this.state }, status };
      }

      // intent === 'play'
      const wasMuted = this.mutedForSession;
      this.mutedForSession = false;
      const hasDoc = await this.offscreen.hasDocument().catch(() => false);
      const needsRecover =
        wasMuted ||
        !hasDoc ||
        reason === 'BROWSER_STARTUP' ||
        reason === 'BROWSER_STARTUP_ACTIVE' ||
        reason === 'BROWSER_UPDATED' ||
        reason === 'EXTENSION_RE_ENABLED' ||
        reason === 'EXTENSION_RELOADED' ||
        reason === 'EXTENSION_UPDATED' ||
        reason === 'RECOVERY' ||
        reason === 'SERVICE_WORKER_WAKE';

      if (needsRecover) {
        const status = await this.pushStateToOffscreen(this.state, false);
        return { state: { ...this.state }, status };
      }

      return { state: { ...this.state }, status: { ...this.status } };
    });
  }

  async handleFocusSessionEnded(event: {
    sessionId: string;
    status: 'COMPLETED' | 'ABANDONED' | 'INTERRUPTED';
  }): Promise<void> {
    try {
      const currentSession = await this.storage.getCurrentSession();
      const terminalSnapshot: SessionSnapshot = currentSession
        ? { ...currentSession, status: event.status }
        : {
            id: event.sessionId,
            mode: 'COUNTDOWN',
            profileId: '',
            status: event.status,
            targetMinutes: 0,
            lockedMultiplier: 1,
            startedAt: 0,
            currentPauseStartedAt: null,
            pauseCount: 0,
            totalPauseMs: 0,
            pauseHistory: [],
            lastHeartbeatAt: 0,
            completedAt: this.nowFn(),
            rewardProcessed: true,
          };
      await this.sync(terminalSnapshot, 'SESSION_ENDED');
    } catch (err) {
      console.warn(
        `[AmbienceCoordinator] Non-fatal error syncing ambience on session end (${event.sessionId}, ${event.status}):`,
        err
      );
    }
  }
}
