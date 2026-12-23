import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_SKY_CLOCK_MS,
  SKY_PHASE_ORDER,
  SkyPhaseId,
  SkyState,
  resolveSkyState,
} from '../../core/visuals/dayNightCycle.ts';
import {
  SkyClockController,
  SkyClockRecord,
  SkyClockStorage,
  sanitizeSkyClockRecord,
} from '../../core/visuals/skyClock.ts';
import { STORAGE_KEYS } from '../../storage/storageKeys.ts';
import { SessionSnapshot } from '../../types/session.ts';
import {
  SkyPreviewAction,
  getSkyPreviewPhaseOverride,
  registerSkyClockActionHandler,
  subscribeSkyPreviewChanges,
} from '../services/devRuntimeBridge.ts';

const SKY_CLOCK_TICK_MS = 1_000;
const SKY_CLOCK_CHANNEL_NAME = 'fq_sky_clock_sync';

function isSkyPhaseId(value: string | null): value is SkyPhaseId {
  return Boolean(value && (SKY_PHASE_ORDER as readonly string[]).includes(value));
}

function createPopupInstanceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `popup-${crypto.randomUUID()}`;
  }
  return `popup-${Math.random().toString(36).slice(2, 10)}`;
}

function hasChromeLocalStorage(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    typeof chrome.storage !== 'undefined' &&
    typeof chrome.storage.local !== 'undefined'
  );
}

function createRuntimeSkyStorage(broadcastChannel: BroadcastChannel | null): SkyClockStorage {
  const key = STORAGE_KEYS.SKY_CLOCK;
  return {
    async load(): Promise<unknown> {
      if (hasChromeLocalStorage()) {
        return new Promise((resolve) => {
          chrome.storage.local.get([key], (res) => {
            resolve(res ? res[key] : undefined);
          });
        });
      }
      if (typeof localStorage !== 'undefined') {
        try {
          const raw = localStorage.getItem(key);
          return raw ? JSON.parse(raw) : undefined;
        } catch {
          return undefined;
        }
      }
      return undefined;
    },
    async save(next: SkyClockRecord): Promise<void> {
      if (hasChromeLocalStorage()) {
        await new Promise<void>((resolve) => {
          chrome.storage.local.set({ [key]: next }, () => resolve());
        });
      } else if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          // ignore quota errors
        }
      }
      try {
        broadcastChannel?.postMessage({ type: 'SKY_CLOCK_UPDATED', accumulatedMs: next.accumulatedMs });
      } catch {
        // ignore channel closed errors
      }
    },
  };
}

export interface UseSkyClockOptions {
  readonly session?: SessionSnapshot | null;
  readonly clockSpeed?: number;
}

export interface UseSkyClockResult {
  readonly skyState: SkyState;
  readonly accumulatedMs: number;
  readonly forcedPhase: SkyPhaseId | null;
}

export function useSkyClock(options?: UseSkyClockOptions): UseSkyClockResult {
  const session = options?.session ?? null;
  const clockSpeed = options?.clockSpeed ?? 1;
  const sessionRef = useRef<SessionSnapshot | null>(session);
  sessionRef.current = session;
  const clockSpeedRef = useRef<number>(clockSpeed);
  clockSpeedRef.current = clockSpeed;

  const [accumulatedMs, setAccumulatedMs] = useState<number>(DEFAULT_SKY_CLOCK_MS);
  const [forcedPhase, setForcedPhase] = useState<SkyPhaseId | null>(() => {
    const raw = getSkyPreviewPhaseOverride();
    return isSkyPhaseId(raw) ? raw : null;
  });

  const controllerRef = useRef<SkyClockController | null>(null);

  useEffect(() => {
    const syncOverride = () => {
      const raw = getSkyPreviewPhaseOverride();
      setForcedPhase(isSkyPhaseId(raw) ? raw : null);
    };
    const unsubscribe = subscribeSkyPreviewChanges(syncOverride);
    return unsubscribe;
  }, []);

  useEffect(() => {
    controllerRef.current?.setClockSpeed(clockSpeed);
  }, [clockSpeed]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return undefined;
    }

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(SKY_CLOCK_CHANNEL_NAME);
      } catch {
        channel = null;
      }
    }

    const storage = createRuntimeSkyStorage(channel);
    const controller = new SkyClockController({
      storage,
      instanceId: createPopupInstanceId(),
      isVisible: () => document.visibilityState === 'visible',
      getSession: () => sessionRef.current,
      clockSpeed: clockSpeedRef.current,
    });
    controllerRef.current = controller;

    let disposed = false;

    void controller.init(sessionRef.current).then((ms) => {
      if (!disposed) {
        setAccumulatedMs(ms);
      }
    });

    const handleVisibility = () => {
      void controller.handleVisibilityChange(sessionRef.current).then(() => {
        if (!disposed) {
          setAccumulatedMs(controller.getAccumulatedMs());
        }
      });
    };

    const handlePageHide = () => {
      void controller.flush(true);
    };

    const handleChannelMessage = () => {
      void controller.syncFromStorage().then((ms) => {
        if (!disposed) {
          setAccumulatedMs(ms);
        }
      });
    };

    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.SKY_CLOCK) {
        try {
          const parsed = e.newValue ? sanitizeSkyClockRecord(JSON.parse(e.newValue)) : null;
          if (parsed && !disposed) {
            void controller.syncFromStorage().then((ms) => {
              if (!disposed) setAccumulatedMs(ms);
            });
          }
        } catch {
          // ignore corrupt cross-tab payload
        }
      }
    };

    const handleChromeStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName === 'local' && changes[STORAGE_KEYS.SKY_CLOCK]) {
        void controller.syncFromStorage().then((ms) => {
          if (!disposed) {
            setAccumulatedMs(ms);
          }
        });
      }
    };

    registerSkyClockActionHandler((action: SkyPreviewAction) => {
      if (action.type === 'SET_PHASE') {
        setForcedPhase(isSkyPhaseId(action.phase) ? action.phase : null);
      } else if (action.type === 'SET_HHMM') {
        setForcedPhase(null);
        void controller.setGameTimeHHMM(action.hhmm).then((ms) => {
          if (!disposed && ms !== null) setAccumulatedMs(ms);
        });
      } else if (action.type === 'SET_MINUTES') {
        setForcedPhase(null);
        void controller.setGameMinutes(action.minutes).then((ms) => {
          if (!disposed) setAccumulatedMs(ms);
        });
      } else if (action.type === 'ADVANCE_MS') {
        void controller.advanceByMs(action.deltaMs).then((ms) => {
          if (!disposed) setAccumulatedMs(ms);
        });
      } else if (action.type === 'RESET') {
        setForcedPhase(null);
        void controller.setAccumulatedMs(DEFAULT_SKY_CLOCK_MS).then((ms) => {
          if (!disposed) setAccumulatedMs(ms);
        });
      }
    });

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('storage', handleStorageEvent);
    channel?.addEventListener('message', handleChannelMessage);
    if (hasChromeLocalStorage() && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener(handleChromeStorageChange);
    }

    return () => {
      disposed = true;
      registerSkyClockActionHandler(null);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('storage', handleStorageEvent);
      channel?.removeEventListener('message', handleChannelMessage);
      if (hasChromeLocalStorage() && chrome.storage.onChanged) {
        chrome.storage.onChanged.removeListener(handleChromeStorageChange);
      }
      void controller.flush(true);
      controller.dispose();
      controllerRef.current = null;
      try {
        channel?.close();
      } catch {
        // ignore
      }
    };
  }, []);

  // Reconcile immediately when session status/phase/timestamps change (e.g. pause/resume/complete)
  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    let cancelled = false;
    void controller.reconcileWithSessions(session).then((ms) => {
      if (!cancelled) {
        setAccumulatedMs(ms);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    session,
    session?.id,
    session?.status,
    session?.pauseCount,
    session?.completedAt,
    session?.pomodoroState?.currentPhase,
    session?.pomodoroState?.currentInterval,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return undefined;
    }
    if (forcedPhase !== null) {
      return undefined;
    }

    const timerId = window.setInterval(() => {
      const controller = controllerRef.current;
      if (!controller || document.visibilityState !== 'visible') {
        return;
      }
      void controller.tick(sessionRef.current).then((ms) => {
        setAccumulatedMs(ms);
      });
    }, SKY_CLOCK_TICK_MS);

    return () => {
      window.clearInterval(timerId);
    };
  }, [forcedPhase]);

  const skyState = useMemo(
    () => resolveSkyState(accumulatedMs, forcedPhase),
    [accumulatedMs, forcedPhase]
  );

  return {
    skyState,
    accumulatedMs,
    forcedPhase,
  };
}
