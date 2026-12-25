import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AudioBufferLike,
  AudioBufferSourceNodeLike,
  AudioContextLike,
  AudioNodeLike,
  AudioParamLike,
  DynamicsCompressorNodeLike,
  GainNodeLike,
  createAmbienceAudioEngine,
} from '../../src/offscreen/ambienceEngine.ts';
import { AmbienceCoordinator } from '../../src/background/ambienceCoordinator.ts';
import { MusicCoordinator } from '../../src/background/musicCoordinator.ts';
import { MessageHandler } from '../../src/background/messageHandler.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import {
  EXCLUDED_STORAGE_KEYS,
  TRANSIENT_KEYS_TO_CLEAR_ON_IMPORT,
} from '../../src/core/backup/saveBackup.ts';
import { createDefaultAmbienceState } from '../../src/core/audio/ambience/presets.ts';
import type { IOffscreenAdapter } from '../../src/chrome/offscreenAdapter.ts';
import type { OffscreenCommand, MusicTrack } from '../../src/types/music.ts';
import type { AmbienceStatusSnapshot, OffscreenAmbienceEvent } from '../../src/types/ambience.ts';
import type { PomodoroPhase, SessionSnapshot } from '../../src/types/session.ts';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
  MockTabsAdapter,
} from '../mocks/chromeMock.ts';

function createFakeAudioParam(initial = 0): AudioParamLike & { ramps: Array<{ target: number; endTime: number }> } {
  const param = {
    value: initial,
    ramps: [] as Array<{ target: number; endTime: number }>,
    setValueAtTime(v: number) {
      param.value = v;
    },
    linearRampToValueAtTime(v: number, endTime: number) {
      param.value = v;
      param.ramps.push({ target: v, endTime });
    },
    cancelScheduledValues() {},
  };
  return param;
}

class FakeAudioContext implements AudioContextLike {
  state: 'running' | 'suspended' | 'closed';
  currentTime = 0;
  sampleRate = 44100;
  destination: AudioNodeLike = { connect() {}, disconnect() {} };
  createdSources: Array<AudioBufferSourceNodeLike & { stopped: boolean; disconnected: boolean }> = [];
  createdGains: Array<GainNodeLike & { gain: ReturnType<typeof createFakeAudioParam>; disconnected: boolean }> = [];
  createdCompressors: Array<DynamicsCompressorNodeLike & { disconnected: boolean }> = [];
  resumeCalls = 0;
  closeCalls = 0;

  constructor(initialState: 'running' | 'suspended' = 'running') {
    this.state = initialState;
  }

  createBuffer(numberOfChannels: number, length: number, sampleRate: number): AudioBufferLike {
    const chData = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
    return {
      numberOfChannels,
      length,
      sampleRate,
      copyToChannel(src: Float32Array, ch: number) {
        chData[ch].set(src);
      },
      getChannelData(ch: number) {
        return chData[ch];
      },
    };
  }

  createBufferSource() {
    const src = {
      buffer: null as AudioBufferLike | null,
      loop: false,
      stopped: false,
      disconnected: false,
      connect() {},
      disconnect() {
        src.disconnected = true;
      },
      start() {},
      stop() {
        src.stopped = true;
      },
    };
    this.createdSources.push(src);
    return src;
  }

  createGain() {
    const node = {
      gain: createFakeAudioParam(1),
      disconnected: false,
      connect() {},
      disconnect() {
        node.disconnected = true;
      },
    };
    this.createdGains.push(node);
    return node;
  }

  createDynamicsCompressor() {
    const node = {
      threshold: createFakeAudioParam(0),
      knee: createFakeAudioParam(0),
      ratio: createFakeAudioParam(1),
      attack: createFakeAudioParam(0),
      release: createFakeAudioParam(0),
      disconnected: false,
      connect() {},
      disconnect() {
        node.disconnected = true;
      },
    };
    this.createdCompressors.push(node);
    return node;
  }

  async resume() {
    this.resumeCalls++;
    if (this.state === 'suspended') {
      this.state = 'running';
    }
  }

  async close() {
    this.closeCalls++;
    this.state = 'closed';
  }
}

class FakeOffscreenAdapter implements IOffscreenAdapter {
  documentOpen = false;
  commands: OffscreenCommand[] = [];
  closeCalls = 0;
  ensureCalls = 0;
  ambienceEngine = createAmbienceAudioEngine({
    createAudioContext: () => new FakeAudioContext('running'),
    scheduleCleanup: (fn) => {
      fn();
      return () => {};
    },
    generateBuffer: async (kind, _seed, sampleRate) => ({
      kind,
      sampleRate,
      numberOfChannels: 1,
      length: 1024,
      durationSec: 1024 / sampleRate,
      channels: [new Float32Array(1024)],
      byteLength: 4096,
      dropletOrCrackleEvents: 0,
      generationMs: 1,
    }),
  });

  async hasDocument() {
    return this.documentOpen;
  }

  async ensureDocument() {
    this.ensureCalls++;
    this.documentOpen = true;
  }

  async closeDocument() {
    this.closeCalls++;
    this.documentOpen = false;
  }

  async sendCommand<T = unknown>(command: OffscreenCommand): Promise<T | null> {
    this.commands.push(command);
    if (command.action === 'AMBIENCE_SET_STATE' || command.action === 'AMBIENCE_GET_STATUS' || command.action === 'AMBIENCE_STOP') {
      const res = await this.ambienceEngine.handleCommand(command);
      return (res.data ?? null) as unknown as T | null;
    }
    return {
      isPlaying: command.action === 'MUSIC_PLAY',
      paused: command.action === 'MUSIC_PAUSE',
      currentTime: 0,
      duration: 120,
      ended: false,
      volume: 0.7,
      muted: false,
      error: null,
    } as unknown as T;
  }
}

function makeSession(
  status: SessionSnapshot['status'],
  mode: SessionSnapshot['mode'] = 'POMODORO_COUNTDOWN',
  pomodoroPhase: PomodoroPhase = 'FOCUS'
): SessionSnapshot {
  return {
    id: `sess-${status}-${pomodoroPhase}`,
    mode,
    profileId: 'prof-1',
    status,
    pomodoroState:
      mode === 'POMODORO_COUNTDOWN' || mode === 'POMODORO_STOPWATCH'
        ? {
            currentPhase: pomodoroPhase,
            currentInterval: 1,
            completedFocusCount: 0,
            phaseStartedAt: 1000,
            phaseTargetDurationMinutes: pomodoroPhase === 'FOCUS' ? 25 : 5,
            phaseTotalPauseMs: 0,
            totalCompletedFocusMinutes: 0,
            accumulatedCoins: 0,
            accumulatedXp: 0,
          }
        : undefined,
    targetMinutes: 25,
    lockedMultiplier: 1,
    startedAt: 1000,
    currentPauseStartedAt: status === 'PAUSED' ? 2000 : null,
    pauseCount: status === 'PAUSED' ? 1 : 0,
    totalPauseMs: 0,
    pauseHistory: [],
    lastHeartbeatAt: 2000,
    completedAt: status === 'COMPLETED' ? 3000 : null,
    rewardProcessed: status === 'COMPLETED',
  };
}

const TEST_TRACKS: MusicTrack[] = [
  {
    id: 'track-1',
    title: 'Test Lofi',
    artist: 'Tester',
    creator: 'Tester',
    album: 'Suite',
    durationSec: 120,
    duration: 120,
    file: 'test.mp3',
    license: 'CC0-1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    sourceUrl: 'https://example.com',
    attribution: 'Test Lofi by Tester (CC0-1.0)',
    modified: false,
    isModified: false,
  },
];

test('P9.1 Engine: builds Web Audio graph, resumes suspended context, ramps gain, frees buffers on stop', async () => {
  const ctx = new FakeAudioContext('suspended');
  const events: OffscreenAmbienceEvent[] = [];
  const engine = createAmbienceAudioEngine({
    createAudioContext: () => ctx,
    onEvent: (e) => events.push(e),
    scheduleCleanup: (fn) => {
      fn();
      return () => {};
    },
    generateBuffer: async (kind, _seed, sampleRate) => ({
      kind,
      sampleRate,
      numberOfChannels: 2,
      length: 512,
      durationSec: 512 / sampleRate,
      channels: [new Float32Array(512), new Float32Array(512)],
      byteLength: 4096,
      dropletOrCrackleEvents: 0,
      generationMs: 2.5,
    }),
  });

  const state = createDefaultAmbienceState(10);
  state.enabled = true;
  state.masterVolume = 0.6;
  state.channels.rain = { on: true, volume: 0.8 };

  const res = await engine.handleCommand({
    target: 'offscreen',
    action: 'AMBIENCE_SET_STATE',
    state,
  });

  assert.equal(res.success, true);
  assert.equal(ctx.resumeCalls, 1);
  assert.equal(ctx.createdCompressors.length, 1);
  assert.equal(ctx.createdCompressors[0].threshold.value, -6);
  assert.equal(ctx.createdCompressors[0].ratio.value, 12);
  assert.equal(ctx.createdSources.length, 1);
  assert.equal(ctx.createdSources[0].loop, true);
  assert.ok(ctx.createdGains[1].gain.ramps.length >= 1);
  assert.deepEqual(res.data?.activeKinds, ['rain']);
  assert.equal(res.data?.bufferMemoryKB, 4);
  assert.equal(events.length, 0);

  // Disabling channel stops source, clears buffer, disconnects gain, and closes context
  const stopRes = await engine.handleCommand({ target: 'offscreen', action: 'AMBIENCE_STOP' });
  assert.equal(stopRes.success, true);
  assert.equal(ctx.createdSources[0].stopped, true);
  assert.equal(ctx.createdSources[0].disconnected, true);
  assert.equal(ctx.createdSources[0].buffer, null);
  assert.equal(ctx.closeCalls, 1);
  assert.equal(stopRes.data?.bufferMemoryKB, 0);
});

test('P9.1 Engine: enforces memory cap and emits context_unavailable error when Web Audio missing', async () => {
  const noCtxEvents: OffscreenAmbienceEvent[] = [];
  const noCtxEngine = createAmbienceAudioEngine({
    createAudioContext: () => null,
    onEvent: (e) => noCtxEvents.push(e),
  });
  const onState = createDefaultAmbienceState(1);
  onState.enabled = true;
  onState.channels.white = { on: true, volume: 0.5 };
  const noCtxRes = await noCtxEngine.handleCommand({
    target: 'offscreen',
    action: 'AMBIENCE_SET_STATE',
    state: onState,
  });
  assert.equal(noCtxRes.success, false);
  assert.equal(noCtxRes.code, 'context_unavailable');
  assert.equal(noCtxEvents[0]?.code, 'context_unavailable');

  // Memory cap enforcement
  const memEvents: OffscreenAmbienceEvent[] = [];
  const memEngine = createAmbienceAudioEngine({
    createAudioContext: () => new FakeAudioContext('running'),
    maxBufferMemoryBytes: 5000,
    onEvent: (e) => memEvents.push(e),
    generateBuffer: async (kind, _seed, sampleRate) => ({
      kind,
      sampleRate,
      numberOfChannels: 1,
      length: 1000,
      durationSec: 1000 / sampleRate,
      channels: [new Float32Array(1000)],
      byteLength: 4000,
      dropletOrCrackleEvents: 0,
      generationMs: 1,
    }),
  });
  const twoState = createDefaultAmbienceState(2);
  twoState.enabled = true;
  twoState.channels.white = { on: true, volume: 0.5 };
  twoState.channels.pink = { on: true, volume: 0.5 };
  const memRes = await memEngine.handleCommand({
    target: 'offscreen',
    action: 'AMBIENCE_SET_STATE',
    state: twoState,
  });
  assert.equal(memRes.success, false);
  assert.equal(memRes.code, 'memory_limit');
  assert.equal(memEvents[0]?.code, 'memory_limit');
});

test('P9.1 Coordinator: shared offscreen close guard protects music and ambience from killing each other', async () => {
  const storage = new StorageManager(new MemoryStorageAdapter());
  const offscreen = new FakeOffscreenAdapter();
  const music = new MusicCoordinator(storage, offscreen, TEST_TRACKS);
  const ambience = new AmbienceCoordinator(storage, offscreen);

  const canClose = () => !music.isDocumentNeeded() && !ambience.isDocumentNeeded();
  music.setCanCloseDocumentGuard(canClose);
  ambience.setCanCloseDocumentGuard(canClose);

  // Save active focus session
  await storage.setCurrentSession(makeSession('RUNNING', 'POMODORO_COUNTDOWN', 'FOCUS'));

  // Enable both music and ambience
  await music.playTrack(TEST_TRACKS[0].id);
  const ambState = createDefaultAmbienceState(10);
  ambState.enabled = true;
  ambState.channels.rain = { on: true, volume: 0.6 };
  await ambience.setState(ambState);
  assert.equal(offscreen.documentOpen, true);

  // Stopping music must NOT close offscreen while ambience is active
  await music.stop();
  assert.equal(offscreen.documentOpen, true);
  assert.equal(offscreen.closeCalls, 0);

  // Re-start music, stop ambience -> must NOT close offscreen while music is active
  await music.playTrack(TEST_TRACKS[0].id);
  await ambience.stop();
  assert.equal(offscreen.documentOpen, true);
  assert.equal(offscreen.closeCalls, 0);

  // Now stop music too -> BOTH inactive -> closes offscreen
  await music.stop();
  assert.equal(offscreen.documentOpen, false);
  assert.equal(offscreen.closeCalls, 1);
});

test('P9.1 Coordinator: session sync respects onlyWhileFocus and recovers after offscreen recreate', async () => {
  const storage = new StorageManager(new MemoryStorageAdapter());
  const offscreen = new FakeOffscreenAdapter();
  const ambience = new AmbienceCoordinator(storage, offscreen);

  await storage.setCurrentSession(makeSession('RUNNING', 'POMODORO_COUNTDOWN', 'FOCUS'));
  const st = createDefaultAmbienceState(10);
  st.enabled = true;
  st.onlyWhileFocus = true;
  st.channels.ocean = { on: true, volume: 0.55 };
  await ambience.setState(st);
  assert.equal(ambience.isDocumentNeeded(), true);
  assert.equal(offscreen.documentOpen, true);

  // Break with onlyWhileFocus=true -> mutedForSession without disabling saved channels
  const breakRes = await ambience.sync(makeSession('RUNNING', 'POMODORO_COUNTDOWN', 'SHORT_BREAK'), 'PHASE');
  assert.equal(breakRes.state.enabled, true);
  assert.equal(breakRes.state.channels.ocean.on, true);
  assert.equal((breakRes.status as AmbienceStatusSnapshot).mutedForSession, true);

  // Simulate offscreen document killed by Chrome, then return to FOCUS -> recreates and restores
  offscreen.documentOpen = false;
  const focusRes = await ambience.sync(makeSession('RUNNING', 'POMODORO_COUNTDOWN', 'FOCUS'), 'RECOVERY');
  assert.equal(offscreen.documentOpen, true);
  assert.equal(focusRes.status.mutedForSession, false);
  assert.deepEqual(focusRes.status.activeKinds, ['ocean']);

  // Session ends -> stops cleanly and persists OFF
  await ambience.handleFocusSessionEnded({ sessionId: 'sess-1', status: 'COMPLETED' });
  const afterEnd = await ambience.getState();
  assert.equal(afterEnd.state.enabled, false);
  assert.equal(offscreen.documentOpen, false);
});

test('P9.1 MessageHandler & Backup: validates payloads and keeps fq_ambience_state excluded from backup', async () => {
  const storage = new StorageManager(new MemoryStorageAdapter());
  const offscreen = new FakeOffscreenAdapter();
  const alarms = new MockAlarmsAdapter();
  const notifications = new MockNotificationsAdapter();
  const badge = new MockBadgeAdapter();
  const dnr = new MockDNRAdapter();
  const tabs = new MockTabsAdapter();
  const profiles = new ProfileManager(storage);
  const blocking = new BlockingCoordinator(dnr, tabs);
  const sessions = new SessionCoordinator(storage, profiles, alarms, notifications, badge, blocking);
  const ambience = new AmbienceCoordinator(storage, offscreen);
  const handler = new MessageHandler(
    sessions,
    profiles,
    storage,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    ambience
  );

  // Default state is OFF
  const getRes = await handler.handleMessage({ action: 'AMBIENCE_GET_STATE' });
  assert.equal(getRes.success, true);
  assert.equal((getRes.data as { state: { enabled: boolean } }).state.enabled, false);

  // Invalid payload rejected
  const badRes = await handler.handleMessage({
    action: 'AMBIENCE_SET_STATE',
    payload: { state: { masterVolume: 42 } },
  });
  assert.equal(badRes.success, false);
  assert.equal(badRes.errorCode, 'AMBIENCE_INVALID_STATE');

  // Uninitialized coordinator guard
  const bareHandler = new MessageHandler(sessions, profiles, storage);
  const uninitRes = await bareHandler.handleMessage({ action: 'AMBIENCE_GET_STATE' });
  assert.equal(uninitRes.success, false);
  assert.equal(uninitRes.errorCode, 'AMBIENCE_COORDINATOR_NOT_INITIALIZED');

  // Backup exclusion guarantees legacy backups default OFF
  assert.ok(EXCLUDED_STORAGE_KEYS.includes(STORAGE_KEYS.AMBIENCE_STATE));
  assert.ok(TRANSIENT_KEYS_TO_CLEAR_ON_IMPORT.includes(STORAGE_KEYS.AMBIENCE_STATE));
});
