import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  AMBIENCE_MAX_BUFFER_MEMORY_BYTES,
  createAmbienceAssetLoader,
  estimateAmbienceBufferBytes,
  parseAmbienceManifest,
  type CacheLike,
  type CacheStorageLike,
} from '../../src/core/audio/ambience/index.ts';
import { MAX_ASSET_BYTES } from '../../src/data/ambienceAssets.ts';

function sha256(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

function makeFakeBytes(label: string, size: number = 64): Uint8Array {
  const out = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    out[i] = (label.charCodeAt(i % label.length) + i) & 0xff;
  }
  return out;
}

function makeReferenceManifest(assetVersion: string = '2026.12.1') {
  const rainBytes = makeFakeBytes('rain', 64);
  const windBytes = makeFakeBytes('wind', 96);
  const campBytes = makeFakeBytes('campfire', 80);

  return {
    manifest: {
      schemaVersion: 1,
      assetVersion,
      channels: [
        {
          id: 'rain',
          file: 'rain.ogg',
          codec: 'ogg-opus',
          channels: 1,
          sampleRate: 48000,
          loopStartSec: 0.05,
          loopEndSec: 11.1163,
          fileDurationSec: 11.6163,
          bytes: rainBytes.byteLength,
          sha256: sha256(rainBytes),
          layers: [
            { rate: 1.0, gain: 0.72, startOffsetSec: 0.05 },
            { rate: 0.963, gain: 0.45, startOffsetSec: 4.2 },
          ],
          title: 'Rain on Window Loop',
          creator: 'alxl',
          license: 'CC0-1.0',
          licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
          sourceUrl: 'https://opengameart.org/content/rain-on-window-loop',
          modified: true,
          attribution: 'Rain by alxl (CC0-1.0)',
        },
        {
          id: 'wind',
          file: 'wind.ogg',
          codec: 'ogg-opus',
          channels: 1,
          sampleRate: 48000,
          loopStartSec: 0,
          loopEndSec: 49.0,
          fileDurationSec: 49.5,
          bytes: windBytes.byteLength,
          sha256: sha256(windBytes),
          layers: [{ rate: 1.0, gain: 0.9, startOffsetSec: 0 }],
          title: 'Wind, Synthesized, A',
          creator: 'Jonathan Shaw (InspectorJ)',
          license: 'CC-BY-3.0',
          licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
          sourceUrl: 'https://freesound.org/people/InspectorJ/sounds/376415/',
          modified: true,
          attribution: 'Wind by InspectorJ, loop by AntumDeluge (CC BY 3.0)',
        },
        {
          id: 'campfire',
          file: 'campfire.ogg',
          codec: 'ogg-opus',
          channels: 1,
          sampleRate: 48000,
          loopStartSec: 0.02,
          loopEndSec: 12.92,
          fileDurationSec: 13.42,
          bytes: campBytes.byteLength,
          sha256: sha256(campBytes),
          layers: [
            { rate: 1.0, gain: 0.78, startOffsetSec: 0.02 },
            { rate: 1.037, gain: 0.36, startOffsetSec: 5.5 },
          ],
          title: 'Ambiance_Campfire_Loop_Stereo',
          creator: 'Nox_Sound',
          license: 'CC0-1.0',
          licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
          sourceUrl: 'https://freesound.org/s/558967/',
          modified: true,
          attribution: 'Campfire by Nox_Sound (CC0-1.0)',
        },
      ],
    },
    files: {
      'rain.ogg': rainBytes,
      'wind.ogg': windBytes,
      'campfire.ogg': campBytes,
    },
  };
}

function createMemoryCacheStorage(): {
  api: CacheStorageLike;
  store: Map<string, Response>;
  deleted: string[];
} {
  const store = new Map<string, Response>();
  const deleted: string[] = [];
  const cache: CacheLike = {
    async match(req: string) {
      const hit = store.get(req);
      return hit ? hit.clone() : undefined;
    },
    async put(req: string, res: Response) {
      store.set(req, res.clone());
    },
    async delete(req: string) {
      deleted.push(req);
      return store.delete(req);
    },
    async keys() {
      return [...store.keys()].map((url) => ({ url }));
    },
  };
  return {
    api: {
      async open() {
        return cache;
      },
    },
    store,
    deleted,
  };
}

test('P9.2 Manifest: reference rain/wind/campfire manifest passes strictly with distinct short-loop rates', () => {
  const { manifest } = makeReferenceManifest();
  const parsed = parseAmbienceManifest(manifest);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.skippedCount, 0);
  assert.equal(parsed.manifest?.channels.length, 3);
  assert.equal(parsed.manifest?.channels[0].id, 'rain');
  assert.equal(parsed.manifest?.channels[0].layers.length, 2);
  assert.equal(parsed.manifest?.channels[1].id, 'wind');
  assert.equal(parsed.manifest?.channels[2].id, 'campfire');
});

test('P9.2 Manifest: invalid individual entries are skipped without rejecting healthy siblings', () => {
  const { manifest } = makeReferenceManifest();
  const validRain = manifest.channels[0];
  const validWind = manifest.channels[1];

  const badEntries = [
    { ...validRain, id: 'thunder' }, // unknown kind
    { ...validRain, file: '../rain.ogg' }, // path traversal
    { ...validRain, file: 'sub/rain.ogg' }, // slash
    { ...validRain, file: 'rain.mp3' }, // wrong ext
    { ...validRain, codec: 'mp3' }, // wrong codec
    { ...validRain, channels: 4 }, // invalid channel count
    { ...validRain, sampleRate: 1000 }, // invalid sample rate
    { ...validRain, loopStartSec: 12, loopEndSec: 10 }, // loopStart >= loopEnd
    { ...validRain, loopEndSec: 20, fileDurationSec: 11.6 }, // loopEnd > fileDuration
    { ...validRain, fileDurationSec: 121 }, // > 120s
    { ...validRain, bytes: MAX_ASSET_BYTES + 1 }, // > 2 MiB
    { ...validRain, sha256: 'not-a-hash' }, // invalid hash
    { ...validRain, layers: [] }, // 0 layers
    {
      ...validRain,
      layers: [
        { rate: 1.0, gain: 0.5, startOffsetSec: 1 },
        { rate: 1.01, gain: 0.5, startOffsetSec: 2 },
        { rate: 0.98, gain: 0.5, startOffsetSec: 3 },
        { rate: 0.97, gain: 0.5, startOffsetSec: 4 },
      ],
    }, // > 3 layers
    { ...validRain, layers: [{ rate: 1.2, gain: 0.5, startOffsetSec: 1 }] }, // rate out of range
    { ...validRain, layers: [{ rate: 1.0, gain: 0, startOffsetSec: 1 }] }, // gain <= 0
    { ...validRain, layers: [{ rate: 1.0, gain: 0.5, startOffsetSec: 11.5 }] }, // offset outside loop
    {
      ...validRain,
      layers: [
        { rate: 1.0, gain: 0.5, startOffsetSec: 0.5 },
        { rate: 1.0, gain: 0.5, startOffsetSec: 5.5 },
      ],
    }, // duplicate rate on short loop (< 30s)
    { ...validRain, license: 'PROPRIETARY' }, // disallowed license
    { ...validRain, sourceUrl: 'http://insecure.example/rain' }, // non-https
    { ...validRain, licenseUrl: 'ftp://example.com/license' }, // non-https
  ];

  const parsed = parseAmbienceManifest({
    schemaVersion: 1,
    assetVersion: '2026.12.1',
    channels: [validWind, ...badEntries],
  });

  assert.equal(parsed.ok, true);
  assert.equal(parsed.manifest?.channels.length, 1);
  assert.equal(parsed.manifest?.channels[0].id, 'wind');
  assert.equal(parsed.skippedCount, badEntries.length);

  // Top-level schema mismatch fails whole manifest
  assert.equal(parseAmbienceManifest({ schemaVersion: 2, assetVersion: '1', channels: [] }).ok, false);
});

test('P9.2 Loader: lazy fetch, caching, offline fallback, hash mismatch, oversize, corrupt eviction, version cleanup', async () => {
  const baseUrl = 'https://cdn.example/ambience/v1/';
  const ref = makeReferenceManifest('v1');
  const cache = createMemoryCacheStorage();
  const requestedUrls: string[] = [];

  let mode: 'ok' | 'offline' | 'bad_hash' | 'too_large' = 'ok';
  const fetchFn: typeof fetch = async (input) => {
    const url = String(input);
    requestedUrls.push(url);
    if (mode === 'offline') {
      throw new TypeError('Failed to fetch');
    }
    if (url === `${baseUrl}ambience.json`) {
      return new Response(JSON.stringify(ref.manifest), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    const fileName = url.slice(baseUrl.length) as keyof typeof ref.files;
    const data = ref.files[fileName];
    if (!data) return new Response('Not found', { status: 404 });
    if (mode === 'bad_hash') {
      const tampered = new Uint8Array(data);
      tampered[0] ^= 0xff;
      return new Response(tampered, { status: 200 });
    }
    if (mode === 'too_large') {
      return new Response(new Uint8Array(8), {
        status: 200,
        headers: { 'content-length': String(MAX_ASSET_BYTES + 10) },
      });
    }
    return new Response(Buffer.from(data), {
      status: 200,
      headers: { 'content-type': 'audio/ogg', 'content-length': String(data.byteLength) },
    });
  };

  const loader = createAmbienceAssetLoader({
    baseUrl,
    fetchFn,
    cachesApi: cache.api,
    sha256Hex: async (bytes) => sha256(bytes),
  });

  // 1. Lazy load rain only — never fetches wind or campfire
  const rainRes = await loader.loadChannelAsset('rain');
  assert.equal(rainRes.ok, true);
  assert.equal(rainRes.fromCache, false);
  assert.equal(loader.getManifestStatus().status, 'ok');
  assert.ok(requestedUrls.includes(`${baseUrl}rain.ogg`));
  assert.ok(!requestedUrls.includes(`${baseUrl}wind.ogg`));
  assert.ok(!requestedUrls.includes(`${baseUrl}campfire.ogg`));

  // 2. Offline with cached manifest & rain -> succeeds from cache
  mode = 'offline';
  loader.clearMemoryState();
  const offlineRain = await loader.loadChannelAsset('rain');
  assert.equal(offlineRain.ok, true);
  assert.equal(offlineRain.fromCache, true);
  assert.equal(loader.getManifestStatus().status, 'cached');

  // 3. Offline with no cache for wind -> fails cleanly
  const offlineWind = await loader.loadChannelAsset('wind');
  assert.equal(offlineWind.ok, false);
  assert.equal(offlineWind.errorCode, 'asset_fetch_failed');

  // 4. Hash mismatch -> rejects & does NOT cache
  mode = 'bad_hash';
  const badWind = await loader.loadChannelAsset('wind');
  assert.equal(badWind.ok, false);
  assert.equal(badWind.errorCode, 'asset_hash_mismatch');
  assert.equal(cache.store.has(`${baseUrl}wind.ogg`), false);

  // 5. Too large header -> rejects with asset_too_large
  mode = 'too_large';
  const bigCamp = await loader.loadChannelAsset('campfire');
  assert.equal(bigCamp.ok, false);
  assert.equal(bigCamp.errorCode, 'asset_too_large');

  // 6. Corrupt cache entry -> evicted & re-fetched cleanly
  mode = 'ok';
  const corrupted = new Uint8Array(ref.files['rain.ogg']);
  corrupted[1] ^= 0x55;
  cache.store.set(`${baseUrl}rain.ogg`, new Response(corrupted, { status: 200 }));
  const healed = await loader.loadChannelAsset('rain');
  assert.equal(healed.ok, true);
  assert.equal(healed.fromCache, false);
  assert.ok(cache.deleted.includes(`${baseUrl}rain.ogg`));

  // 7. assetVersion bump -> deletes stale cached asset
  const staleUrl = `${baseUrl}old_removed_sound.ogg`;
  cache.store.set(staleUrl, new Response(new Uint8Array([1, 2, 3]), { status: 200 }));
  ref.manifest.assetVersion = 'v2';
  await loader.loadManifest(true);
  assert.ok(cache.deleted.includes(staleUrl));
  assert.equal(cache.store.has(staleUrl), false);

  // 8. Offline with completely empty cache -> unavailable
  const emptyCache = createMemoryCacheStorage();
  mode = 'offline';
  const coldLoader = createAmbienceAssetLoader({
    baseUrl,
    fetchFn,
    cachesApi: emptyCache.api,
    sha256Hex: async (bytes) => sha256(bytes),
  });
  const coldManifest = await coldLoader.loadManifest(true);
  assert.equal(coldManifest.status, 'unavailable');
  assert.equal(coldManifest.manifest, null);
});

test('P9.2 Memory budget: 3 streamed mono 48 kHz + 5 synth channels fit comfortably inside 32 MiB cap', () => {
  const streamedBytes =
    Math.round(11.0663 * 48_000) * 4 +
    Math.round(49.0 * 48_000) * 4 +
    Math.round(12.9 * 48_000) * 4;
  const synthBytes = (['white', 'pink', 'brown', 'fan', 'ocean'] as const).reduce(
    (sum, kind) => sum + estimateAmbienceBufferBytes(kind, 44_100),
    0
  );
  const totalBytes = streamedBytes + synthBytes;

  assert.ok(totalBytes > 24 * 1024 * 1024, 'Expected 3 streamed + 5 synth to exceed old 24 MiB cap');
  assert.equal(AMBIENCE_MAX_BUFFER_MEMORY_BYTES, 32 * 1024 * 1024);
  assert.ok(
    totalBytes <= AMBIENCE_MAX_BUFFER_MEMORY_BYTES,
    `Expected ${totalBytes} B <= ${AMBIENCE_MAX_BUFFER_MEMORY_BYTES} B`
  );
});
