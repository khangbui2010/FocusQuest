import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createAmbienceAudioEngine,
  type AudioBufferLike,
  type AudioBufferSourceNodeLike,
  type AudioContextLike,
  type AudioParamLike,
  type DynamicsCompressorNodeLike,
  type GainNodeLike,
} from '../../src/offscreen/ambienceEngine.ts';
import {
  createDefaultAmbienceState,
  type AmbienceAssetLoader,
  type GeneratedAmbienceBuffer,
} from '../../src/core/audio/ambience/index.ts';
import type {
  AmbienceAssetChannelEntry,
  AmbienceAssetErrorCode,
  AmbienceKind,
  OffscreenAmbienceEvent,
} from '../../src/types/ambience.ts';

function fakeParam(initial = 0): AudioParamLike {
  return {
    value: initial,
    setValueAtTime(v: number) {
      this.value = v;
    },
    linearRampToValueAtTime(v: number) {
      this.value = v;
    },
    cancelScheduledValues() {},
  };
}

interface TrackedSource extends AudioBufferSourceNodeLike {
  stopped: boolean;
  disconnected: boolean;
  startedArgs: [number?, number?] | null;
}

interface TrackedGain extends GainNodeLike {
  disconnected: boolean;
}

function createFakeAudioContext(options?: {
  decodeShouldFail?: Set<number>;
  decodedLength?: number;
}) {
  const sources: TrackedSource[] = [];
  const gains: TrackedGain[] = [];
  const decodedBuffers: AudioBufferLike[] = [];
  let decodeCallCount = 0;

  const ctx: AudioContextLike = {
    state: 'running',
    currentTime: 1.5,
    sampleRate: 48_000,
    destination: { connect() {}, disconnect() {} },
    createBuffer(numberOfChannels, length, sampleRate) {
      const data = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
      return {
        numberOfChannels,
        length,
        sampleRate,
        copyToChannel(src, ch) {
          data[ch].set(src);
        },
        getChannelData(ch) {
          return data[ch];
        },
      };
    },
    createBufferSource() {
      const src: TrackedSource = {
        buffer: null,
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        playbackRate: fakeParam(1),
        stopped: false,
        disconnected: false,
        startedArgs: null,
        connect() {},
        disconnect() {
          src.disconnected = true;
        },
        start(when?: number, offset?: number) {
          src.startedArgs = [when, offset];
        },
        stop() {
          src.stopped = true;
        },
      };
      sources.push(src);
      return src;
    },
    createGain() {
      const g: TrackedGain = {
        gain: fakeParam(1),
        disconnected: false,
        connect() {},
        disconnect() {
          g.disconnected = true;
        },
      };
      gains.push(g);
      return g;
    },
    createDynamicsCompressor(): DynamicsCompressorNodeLike {
      return {
        threshold: fakeParam(-6),
        knee: fakeParam(6),
        ratio: fakeParam(12),
        attack: fakeParam(0.003),
        release: fakeParam(0.15),
        connect() {},
        disconnect() {},
      };
    },
    async decodeAudioData(audioData: ArrayBuffer) {
      const marker = new Uint8Array(audioData)[0];
      decodeCallCount++;
      if (options?.decodeShouldFail?.has(marker)) {
        throw new Error('EncodingError: Unable to decode audio data');
      }
      const len = options?.decodedLength ?? 48_000 * 10;
      const buf: AudioBufferLike = {
        numberOfChannels: 1,
        length: len,
        sampleRate: 48_000,
        getChannelData() {
          return new Float32Array(len);
        },
      };
      decodedBuffers.push(buf);
      return buf;
    },
    async resume() {},
    async close() {
      (ctx as { state: string }).state = 'closed';
    },
  };

  return {
    ctx,
    sources,
    gains,
    decodedBuffers,
    getDecodeCallCount: () => decodeCallCount,
  };
}

function makeEntry(
  id: AmbienceKind,
  layers: AmbienceAssetChannelEntry['layers'],
  loopStartSec: number = 0.05,
  loopEndSec: number = 11.1163
): AmbienceAssetChannelEntry {
  return {
    id,
    file: `${id}.ogg`,
    codec: 'ogg-opus',
    channels: 1,
    sampleRate: 48_000,
    loopStartSec,
    loopEndSec,
    fileDurationSec: loopEndSec + 0.5,
    bytes: 64,
    sha256: 'a'.repeat(64),
    layers,
    title: id,
    creator: 'tester',
    license: 'CC0-1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    sourceUrl: 'https://example.com/' + id,
    modified: true,
    attribution: 'test',
  };
}

function makeFakeLoader(
  entries: Partial<Record<AmbienceKind, { entry: AmbienceAssetChannelEntry; marker: number; errorCode?: AmbienceAssetErrorCode }>>
): AmbienceAssetLoader {
  return {
    async loadManifest() {
      return { status: 'ok', manifest: null };
    },
    getManifestStatus() {
      return { status: 'ok', version: '2026.12.1' };
    },
    getChannelEntry(kind) {
      return entries[kind]?.entry ?? null;
    },
    async loadChannelAsset(kind) {
      const item = entries[kind];
      if (!item) {
        return { ok: false, bytes: null, entry: null, fromCache: false };
      }
      if (item.errorCode) {
        return { ok: false, bytes: null, entry: item.entry, fromCache: false, errorCode: item.errorCode };
      }
      const bytes = new Uint8Array([item.marker, 1, 2, 3]).buffer;
      return { ok: true, bytes, entry: item.entry, fromCache: true };
    },
    clearMemoryState() {},
  };
}

async function fakeGenerateBuffer(kind: AmbienceKind): Promise<GeneratedAmbienceBuffer> {
  const length = 1000;
  return {
    kind,
    channels: [new Float32Array(length)],
    sampleRate: 44_100,
    length,
    numberOfChannels: 1,
    durationSec: length / 44_100,
    byteLength: length * 4,
    generationMs: 1.2,
    dropletOrCrackleEvents: 0,
  };
}

test('P9.2 Engine: streamed rain creates 2 layers sharing 1 AudioBuffer with exact loop/rate/offset and full cleanup', async () => {
  const fake = createFakeAudioContext({ decodedLength: 48_000 * 11 });
  const events: OffscreenAmbienceEvent[] = [];
  const rainEntry = makeEntry('rain', [
    { rate: 1.0, gain: 0.72, startOffsetSec: 0.05 },
    { rate: 0.963, gain: 0.45, startOffsetSec: 4.2 },
  ]);

  const engine = createAmbienceAudioEngine({
    createAudioContext: () => fake.ctx,
    assetLoader: makeFakeLoader({ rain: { entry: rainEntry, marker: 10 } }),
    generateBuffer: (kind) => fakeGenerateBuffer(kind),
    onEvent: (e) => events.push(e),
    scheduleCleanup: (fn) => {
      fn();
      return () => {};
    },
  });

  const state = createDefaultAmbienceState(100);
  state.enabled = true;
  state.channels.rain = { on: true, volume: 0.8 };

  const res = await engine.handleCommand({
    target: 'offscreen',
    action: 'AMBIENCE_SET_STATE',
    state,
  });

  assert.equal(res.success, true);
  assert.equal(events.length, 0);
  assert.equal(fake.getDecodeCallCount(), 1);
  assert.equal(fake.sources.length, 2);

  // Both layers share the exact same decoded AudioBuffer
  assert.strictEqual(fake.sources[0].buffer, fake.decodedBuffers[0]);
  assert.strictEqual(fake.sources[1].buffer, fake.decodedBuffers[0]);
  assert.equal(fake.sources[0].loop, true);
  assert.equal(fake.sources[0].loopStart, 0.05);
  assert.equal(fake.sources[0].loopEnd, 11.1163);
  assert.equal(fake.sources[0].playbackRate?.value, 1.0);
  assert.deepEqual(fake.sources[0].startedArgs, [1.5, 0.05]);
  assert.equal(fake.sources[1].playbackRate?.value, 0.963);
  assert.deepEqual(fake.sources[1].startedArgs, [1.5, 4.2]);

  // Decoded bytes counted ONCE (not ×2 layers)
  const expectedBytes = 48_000 * 11 * 4;
  assert.equal(res.data?.decodedBytes, expectedBytes);
  assert.equal(res.data?.channelSources?.rain, 'stream');
  assert.equal(res.data?.channelErrors?.rain, undefined);
  assert.equal(res.data?.assetManifest, 'ok');
  assert.equal(res.data?.assetVersion, '2026.12.1');

  // Stop disposes all layer sources, layer gains, and buffer references
  const stopRes = await engine.handleCommand({ target: 'offscreen', action: 'AMBIENCE_STOP' });
  assert.equal(stopRes.success, true);
  assert.equal(stopRes.data?.decodedBytes, 0);
  for (const s of fake.sources) {
    assert.equal(s.stopped, true);
    assert.equal(s.disconnected, true);
    assert.equal(s.buffer, null);
  }
  for (const g of fake.gains) {
    assert.equal(g.disconnected, true);
  }
});

test('P9.2 Engine: decode error falls back single channel to synth without emitting AMBIENCE_ERROR', async () => {
  const fake = createFakeAudioContext({ decodeShouldFail: new Set([10]) });
  const events: OffscreenAmbienceEvent[] = [];

  const engine = createAmbienceAudioEngine({
    createAudioContext: () => fake.ctx,
    assetLoader: makeFakeLoader({
      rain: {
        entry: makeEntry('rain', [{ rate: 1.0, gain: 0.7, startOffsetSec: 0.05 }]),
        marker: 10, // fails decodeAudioData
      },
      campfire: {
        entry: makeEntry('campfire', [{ rate: 1.0, gain: 0.8, startOffsetSec: 0.05 }]),
        marker: 20, // succeeds
      },
    }),
    generateBuffer: (kind) => fakeGenerateBuffer(kind),
    onEvent: (e) => events.push(e),
    scheduleCleanup: (fn) => {
      fn();
      return () => {};
    },
  });

  const state = createDefaultAmbienceState(100);
  state.enabled = true;
  state.channels.rain = { on: true, volume: 0.6 };
  state.channels.campfire = { on: true, volume: 0.5 };

  const res = await engine.handleCommand({
    target: 'offscreen',
    action: 'AMBIENCE_SET_STATE',
    state,
  });

  assert.equal(res.success, true);
  assert.equal(events.length, 0, 'Single-channel fallback must never emit AMBIENCE_ERROR');
  assert.equal(res.data?.channelSources?.rain, 'synth_fallback');
  assert.equal(res.data?.channelErrors?.rain, 'asset_decode_failed');
  assert.equal(res.data?.channelSources?.campfire, 'stream');
  assert.equal(res.data?.channelErrors?.campfire, undefined);

  // Mute for session (onlyWhileFocus) fades out cleanly
  const muteRes = await engine.handleCommand({
    target: 'offscreen',
    action: 'AMBIENCE_SET_STATE',
    state,
    mutedForSession: true,
  });
  assert.equal(muteRes.success, true);
  assert.equal(muteRes.data?.mutedForSession, true);
  assert.equal(muteRes.data?.activeKinds.length, 0);
});

test('P9.2 Engine: ocean stays normal synth when absent from manifest and streams automatically when added', async () => {
  const fakeWithout = createFakeAudioContext();
  const engineWithout = createAmbienceAudioEngine({
    createAudioContext: () => fakeWithout.ctx,
    assetLoader: makeFakeLoader({}),
    generateBuffer: (kind) => fakeGenerateBuffer(kind),
  });
  const state = createDefaultAmbienceState(100);
  state.enabled = true;
  state.channels.ocean = { on: true, volume: 0.7 };

  const resWithout = await engineWithout.handleCommand({
    target: 'offscreen',
    action: 'AMBIENCE_SET_STATE',
    state,
  });
  assert.equal(resWithout.data?.channelSources?.ocean, 'synth');
  assert.equal(resWithout.data?.channelErrors?.ocean, undefined);

  const fakeWith = createFakeAudioContext();
  const engineWith = createAmbienceAudioEngine({
    createAudioContext: () => fakeWith.ctx,
    assetLoader: makeFakeLoader({
      ocean: {
        entry: makeEntry('ocean', [{ rate: 1.0, gain: 0.9, startOffsetSec: 0.05 }]),
        marker: 30,
      },
    }),
    generateBuffer: (kind) => fakeGenerateBuffer(kind),
  });
  const resWith = await engineWith.handleCommand({
    target: 'offscreen',
    action: 'AMBIENCE_SET_STATE',
    state,
  });
  assert.equal(resWith.data?.channelSources?.ocean, 'stream');
});
