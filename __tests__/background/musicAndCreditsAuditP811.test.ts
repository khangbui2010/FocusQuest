import test from 'node:test';
import assert from 'node:assert/strict';
import { createOffscreenAudioController } from '../../src/offscreen/offscreen.ts';
import { MusicCoordinator } from '../../src/background/musicCoordinator.ts';
import { LOFI_BASE_URL, parseRemoteCatalog } from '../../src/data/musicCatalog.ts';
import { IOffscreenAdapter, AudioStatusSnapshot } from '../../src/chrome/offscreenAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { OffscreenMusicCommand, OffscreenMusicEvent } from '../../src/types/music.ts';

function buildFixtureCatalog() {
  return parseRemoteCatalog({
    schemaVersion: 1,
    updatedAt: '2026-12-14',
    tracks: [
      {
        id: 'track-one',
        title: 'Track One',
        artist: 'Artist A',
        album: 'Album A',
        durationSec: 120,
        file: 'track-one.mp3',
        license: 'CC0-1.0',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        sourceUrl: 'https://example.com/1',
        modified: false,
      },
      {
        id: 'track-two',
        title: 'Track Two',
        artist: 'Artist B',
        album: 'Album B',
        durationSec: 150,
        file: 'track-two.mp3',
        license: 'CC-BY-4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
        sourceUrl: 'https://example.com/2',
        modified: false,
      },
    ],
  }).tracks;
}

class MockOffscreenAdapter implements IOffscreenAdapter {
  public documentOpen = false;
  public audioStatus: AudioStatusSnapshot = {
    isPlaying: false,
    paused: true,
    currentTime: 0,
    duration: null,
    trackId: null,
    src: '',
  };

  async hasDocument(): Promise<boolean> {
    return this.documentOpen;
  }

  async ensureDocument(): Promise<void> {
    this.documentOpen = true;
  }

  async closeDocument(): Promise<void> {
    this.documentOpen = false;
    this.audioStatus = {
      isPlaying: false,
      paused: true,
      currentTime: 0,
      duration: null,
      trackId: null,
      src: '',
    };
  }

  async sendCommand<T = unknown>(command: OffscreenMusicCommand): Promise<T | null> {
    switch (command.action) {
      case 'MUSIC_PLAY':
        this.audioStatus = {
          isPlaying: true,
          paused: false,
          currentTime: command.startAtSec,
          duration: 120,
          trackId: command.trackId ?? command.url,
          src: command.url,
        };
        return { ...this.audioStatus } as unknown as T;
      case 'MUSIC_PAUSE':
        this.audioStatus = { ...this.audioStatus, isPlaying: false, paused: true };
        return { ...this.audioStatus } as unknown as T;
      case 'MUSIC_STOP':
        this.audioStatus = {
          isPlaying: false,
          paused: true,
          currentTime: 0,
          duration: null,
          trackId: null,
          src: '',
        };
        return { ...this.audioStatus } as unknown as T;
      case 'MUSIC_GET_STATUS':
        return { ...this.audioStatus } as unknown as T;
      default:
        return { ...this.audioStatus } as unknown as T;
    }
  }
}

test('AUD-022a: superseded MUSIC_PLAY AbortError after MUSIC_STOP or track switch must not emit MUSIC_ERROR', async () => {
  let rejectPendingPlay!: (err: Error) => void;
  let playCalls = 0;
  const listeners: Record<string, Array<() => void>> = {};

  const fakeAudio: {
    src: string;
    currentTime: number;
    duration: number;
    volume: number;
    muted: boolean;
    paused: boolean;
    error: { code?: number; message?: string } | null;
    play(): Promise<void>;
    pause(): void;
    load(): void;
    addEventListener(type: string, listener: () => void): void;
    removeEventListener(type: string, listener: () => void): void;
  } = {
    src: '',
    currentTime: 0,
    duration: 120,
    volume: 1,
    muted: false,
    paused: true,
    error: null,
    play() {
      playCalls++;
      if (playCalls === 1 || playCalls === 2) {
        return new Promise<void>((_, reject) => {
          rejectPendingPlay = reject;
        });
      }
      this.paused = false;
      return Promise.resolve();
    },
    pause() {
      this.paused = true;
    },
    load() {},
    addEventListener(type, fn) {
      listeners[type] = listeners[type] || [];
      listeners[type].push(fn);
    },
    removeEventListener(type, fn) {
      listeners[type] = (listeners[type] || []).filter((item) => item !== fn);
    },
  };

  const emitted: OffscreenMusicEvent[] = [];
  const ctrl = createOffscreenAudioController(fakeAudio, (evt) => emitted.push(evt), 0);

  // Scenario 1: PLAY interrupted by STOP
  const firstPlayPromise = ctrl.handleCommand({
    target: 'offscreen',
    action: 'MUSIC_PLAY',
    url: `${LOFI_BASE_URL}track-one.mp3`,
    volume: 0.7,
    startAtSec: 0,
    trackId: 'track-one',
  });

  await ctrl.handleCommand({ target: 'offscreen', action: 'MUSIC_STOP' });
  const abortErr = Object.assign(new Error('The play() request was interrupted by a call to pause().'), {
    name: 'AbortError',
  });
  rejectPendingPlay(abortErr);

  const firstRes = await firstPlayPromise;
  assert.equal(emitted.some((e) => e.action === 'MUSIC_ERROR'), false);
  assert.equal(firstRes.code, undefined);

  // Scenario 2: PLAY track-one interrupted by PLAY track-two
  const trackOnePlay = ctrl.handleCommand({
    target: 'offscreen',
    action: 'MUSIC_PLAY',
    url: `${LOFI_BASE_URL}track-one.mp3`,
    volume: 0.7,
    startAtSec: 0,
    trackId: 'track-one',
  });
  const rejectTrackOne = rejectPendingPlay;

  const trackTwoPlay = ctrl.handleCommand({
    target: 'offscreen',
    action: 'MUSIC_PLAY',
    url: `${LOFI_BASE_URL}track-two.mp3`,
    volume: 0.7,
    startAtSec: 0,
    trackId: 'track-two',
  });
  rejectTrackOne(abortErr);

  await trackOnePlay;
  const twoRes = await trackTwoPlay;
  assert.equal(twoRes.success, true);
  assert.equal(twoRes.data?.trackId, 'track-two');
  assert.equal(emitted.some((e) => e.action === 'MUSIC_ERROR'), false);

  ctrl.dispose();
});

test('AUD-022b: sameSource MUSIC_PLAY with startAtSec=0 resets currentTime=0 even for <=1.5s finished tracks', async () => {
  const listeners: Record<string, Array<() => void>> = {};
  const fakeAudio: {
    src: string;
    currentTime: number;
    duration: number;
    volume: number;
    muted: boolean;
    paused: boolean;
    error: { code?: number; message?: string } | null;
    play(): Promise<void>;
    pause(): void;
    load(): void;
    addEventListener(type: string, listener: () => void): void;
    removeEventListener(type: string, listener: () => void): void;
  } = {
    src: '',
    currentTime: 0,
    duration: 1.2,
    volume: 1,
    muted: false,
    paused: true,
    error: null,
    async play() {
      this.paused = false;
    },
    pause() {
      this.paused = true;
    },
    load() {},
    addEventListener(type, fn) {
      listeners[type] = listeners[type] || [];
      listeners[type].push(fn);
    },
    removeEventListener(type, fn) {
      listeners[type] = (listeners[type] || []).filter((item) => item !== fn);
    },
  };

  const ctrl = createOffscreenAudioController(fakeAudio, () => undefined, 0);
  await ctrl.handleCommand({
    target: 'offscreen',
    action: 'MUSIC_PLAY',
    url: `${LOFI_BASE_URL}short.mp3`,
    volume: 0.7,
    startAtSec: 0,
    trackId: 'short-track',
  });

  // Track finishes at 1.2s and pauses
  fakeAudio.currentTime = 1.2;
  fakeAudio.paused = true;
  for (const fn of listeners['ended'] || []) fn();

  // Repeat-one replays sameSource from 0
  const replay = await ctrl.handleCommand({
    target: 'offscreen',
    action: 'MUSIC_PLAY',
    url: `${LOFI_BASE_URL}short.mp3`,
    volume: 0.7,
    startAtSec: 0,
    trackId: 'short-track',
  });

  assert.equal(replay.success, true);
  assert.equal(fakeAudio.currentTime, 0);
  ctrl.dispose();
});

test('AUD-023: MusicCoordinator preserves catalogUpdatedAt/skippedCount on first init, syncs musicEnabled in getState, and ignores stale MUSIC_ERROR', async () => {
  const storage = new StorageManager(new MemoryStorageAdapter());
  const offscreen = new MockOffscreenAdapter();

  const mc = new MusicCoordinator(storage, offscreen, {
    fetchFn: async () =>
      new Response(
        JSON.stringify({
          schemaVersion: 1,
          updatedAt: '2026-12-14',
          tracks: [
            {
              id: 'track-one',
              title: 'Track One',
              artist: 'Artist A',
              album: 'Album A',
              durationSec: 120,
              file: 'track-one.mp3',
              license: 'CC0-1.0',
              licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
              sourceUrl: 'https://example.com/1',
              modified: false,
            },
            {
              id: 'Bad Track Id',
              title: 'Invalid',
              artist: 'Nobody',
              album: 'None',
              durationSec: 60,
              file: '../evil.mp3',
              license: 'CC0-1.0',
              licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
              sourceUrl: 'https://example.com/bad',
              modified: false,
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      ),
  });

  // AUD-023a: catalog metadata must survive ensureInitialized normalization
  const initState = await mc.ensureInitialized();
  assert.equal(initState.catalogUpdatedAt, '2026-12-14');
  assert.equal(initState.catalogSkippedCount, 1);

  // Use pinned 2-track coordinator for state machine checks
  const mcPinned = new MusicCoordinator(
    new StorageManager(new MemoryStorageAdapter()),
    offscreen,
    buildFixtureCatalog()
  );

  // AUD-023b: live offscreen pause updates status AND musicEnabled
  await mcPinned.playTrack('track-one');
  offscreen.audioStatus = {
    ...offscreen.audioStatus,
    isPlaying: false,
    paused: true,
    currentTime: 35,
  };
  const syncedPaused = await mcPinned.getState();
  assert.equal(syncedPaused.status, 'PAUSED');
  assert.equal(syncedPaused.musicEnabled, false);

  // AUD-023c: stale MUSIC_ERROR from track-one is ignored once track-two is playing
  await mcPinned.playTrack('track-two');
  const afterStaleErr = await mcPinned.handleOffscreenEvent({
    target: 'background',
    action: 'MUSIC_ERROR',
    code: 'network',
    trackId: 'track-one',
    message: 'Delayed error from old track',
  });
  assert.equal(afterStaleErr.status, 'PLAYING');
  assert.equal(afterStaleErr.currentTrackId, 'track-two');
  assert.equal(afterStaleErr.lastError, null);

  // AUD-023c: MUSIC_ERROR after intentional STOP must not overwrite STOPPED state
  await mcPinned.stop();
  const afterStoppedErr = await mcPinned.handleOffscreenEvent({
    target: 'background',
    action: 'MUSIC_ERROR',
    code: 'decode',
    trackId: 'track-two',
    message: 'Late error after stop',
  });
  assert.equal(afterStoppedErr.status, 'STOPPED');
  assert.equal(afterStoppedErr.lastError, null);
});
