/**
 * Offscreen asset loader & Cache Storage manager for Tier B ambience recordings (P9.2).
 *
 * Policies:
 * - Manifest: network-first (8 s timeout, `no-store`) -> Cache Storage fallback -> unavailable.
 * - Audio files: cache-first by URL + SHA-256 verification.
 *   Corrupted cache entry -> evict & re-fetch once.
 *   Size > MAX_ASSET_BYTES or hash mismatch -> reject, never cache, return error code for synth fallback.
 * - Old `assetVersion` cleanup: deletes stale entries from cache when manifest version changes.
 * - Pure injectable dependencies (`fetch`, `caches`, `crypto.subtle`) so Node tests need zero network.
 */

import {
  AMBIENCE_ASSET_BASE_URL,
  AMBIENCE_ASSET_CACHE_NAME,
  AMBIENCE_ASSET_TIMEOUT_MS,
  AMBIENCE_MANIFEST_TIMEOUT_MS,
  AMBIENCE_MANIFEST_URL,
  MAX_ASSET_BYTES,
  MAX_MANIFEST_BYTES,
} from '../../../data/ambienceAssets.ts';
import type {
  AmbienceAssetChannelEntry,
  AmbienceAssetErrorCode,
  AmbienceAssetManifest,
  AmbienceAssetManifestStatus,
  AmbienceKind,
} from '../../../types/ambience.ts';
import { parseAmbienceManifest } from './manifest.ts';

export interface CacheStorageLike {
  open(cacheName: string): Promise<CacheLike>;
}

export interface CacheLike {
  match(request: string): Promise<Response | undefined>;
  put(request: string, response: Response): Promise<void>;
  delete(request: string): Promise<boolean>;
  keys(): Promise<readonly { url: string }[]>;
}

export interface AmbienceAssetLoaderOptions {
  readonly baseUrl?: string;
  readonly manifestUrl?: string;
  readonly cacheName?: string;
  readonly manifestTimeoutMs?: number;
  readonly assetTimeoutMs?: number;
  readonly maxManifestBytes?: number;
  readonly maxAssetBytes?: number;
  readonly fetchFn?: typeof fetch;
  readonly cachesApi?: CacheStorageLike | null;
  readonly sha256Hex?: (bytes: Uint8Array) => Promise<string>;
}

export interface ManifestLoadResult {
  readonly status: AmbienceAssetManifestStatus;
  readonly manifest: AmbienceAssetManifest | null;
  readonly errorCode?: AmbienceAssetErrorCode;
}

export interface ChannelAssetLoadResult {
  readonly ok: boolean;
  readonly bytes: ArrayBuffer | null;
  readonly entry: AmbienceAssetChannelEntry | null;
  readonly fromCache: boolean;
  readonly errorCode?: AmbienceAssetErrorCode;
}

export interface AmbienceAssetLoader {
  loadManifest(forceRefresh?: boolean): Promise<ManifestLoadResult>;
  getManifestStatus(): { status: AmbienceAssetManifestStatus; version: string | null };
  getChannelEntry(kind: AmbienceKind): AmbienceAssetChannelEntry | null;
  loadChannelAsset(kind: AmbienceKind): Promise<ChannelAssetLoadResult>;
  clearMemoryState(): void;
}

const VERSION_MARKER_SUFFIX = '__fq_ambience_asset_version__';

function bytesToHex(buf: ArrayBuffer): string {
  const view = new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < view.length; i++) {
    out += view[i].toString(16).padStart(2, '0');
  }
  return out;
}

async function defaultSha256Hex(bytes: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('crypto.subtle unavailable');
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await subtle.digest('SHA-256', copy.buffer);
  return bytesToHex(digest);
}

function defaultCachesApi(): CacheStorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'caches' in globalThis && globalThis.caches) {
      return globalThis.caches as unknown as CacheStorageLike;
    }
  } catch {
    // Restricted context without Cache Storage
  }
  return null;
}

async function fetchWithTimeout(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(100, timeoutMs));
  try {
    return await fetchFn(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function readBytesWithLimit(response: Response, maxBytes: number): Promise<Uint8Array | null> {
  const lenHeader = response.headers?.get?.('content-length');
  if (lenHeader) {
    const declared = Number(lenHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return null;
    }
  }
  const buf = await response.arrayBuffer();
  if (buf.byteLength > maxBytes) {
    return null;
  }
  return new Uint8Array(buf);
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function createAmbienceAssetLoader(options: AmbienceAssetLoaderOptions = {}): AmbienceAssetLoader {
  const baseUrl = (options.baseUrl ?? AMBIENCE_ASSET_BASE_URL).endsWith('/')
    ? (options.baseUrl ?? AMBIENCE_ASSET_BASE_URL)
    : `${options.baseUrl ?? AMBIENCE_ASSET_BASE_URL}/`;
  const manifestUrl = options.manifestUrl ?? (options.baseUrl ? `${baseUrl}ambience.json` : AMBIENCE_MANIFEST_URL);
  const cacheName = options.cacheName ?? AMBIENCE_ASSET_CACHE_NAME;
  const manifestTimeoutMs = options.manifestTimeoutMs ?? AMBIENCE_MANIFEST_TIMEOUT_MS;
  const assetTimeoutMs = options.assetTimeoutMs ?? AMBIENCE_ASSET_TIMEOUT_MS;
  const maxManifestBytes = options.maxManifestBytes ?? MAX_MANIFEST_BYTES;
  const maxAssetBytes = options.maxAssetBytes ?? MAX_ASSET_BYTES;
  const fetchFn = options.fetchFn ?? ((url: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(url, init));
  const cachesApi = options.cachesApi !== undefined ? options.cachesApi : defaultCachesApi();
  const sha256Hex = options.sha256Hex ?? defaultSha256Hex;

  const versionMarkerUrl = `${baseUrl}${VERSION_MARKER_SUFFIX}`;

  let manifestStatus: AmbienceAssetManifestStatus = 'unavailable';
  let manifest: AmbienceAssetManifest | null = null;
  let manifestPromise: Promise<ManifestLoadResult> | null = null;
  const entryMap = new Map<AmbienceKind, AmbienceAssetChannelEntry>();
  const inflightAssets = new Map<AmbienceKind, Promise<ChannelAssetLoadResult>>();

  const openCache = async (): Promise<CacheLike | null> => {
    if (!cachesApi) return null;
    try {
      return await cachesApi.open(cacheName);
    } catch {
      return null;
    }
  };

  const cleanupOldCacheEntries = async (
    cache: CacheLike,
    nextManifest: AmbienceAssetManifest
  ): Promise<void> => {
    try {
      const prevMarker = await cache.match(versionMarkerUrl);
      const prevVersion = prevMarker ? (await prevMarker.text()).trim() : null;
      if (prevVersion && prevVersion !== nextManifest.assetVersion) {
        const keepUrls = new Set<string>([
          manifestUrl,
          versionMarkerUrl,
          ...nextManifest.channels.map((ch) => `${baseUrl}${ch.file}`),
        ]);
        const keys = await cache.keys();
        for (const req of keys) {
          if (!keepUrls.has(req.url)) {
            await cache.delete(req.url);
          }
        }
      }
      await cache.put(
        versionMarkerUrl,
        new Response(nextManifest.assetVersion, {
          headers: { 'content-type': 'text/plain; charset=utf-8' },
        })
      );
    } catch {
      // Non-fatal cache housekeeping failure
    }
  };

  const indexManifest = (m: AmbienceAssetManifest | null) => {
    entryMap.clear();
    if (!m) return;
    for (const entry of m.channels) {
      entryMap.set(entry.id, entry);
    }
  };

  const loadManifest = async (forceRefresh: boolean = false): Promise<ManifestLoadResult> => {
    if (!forceRefresh && manifest) {
      return { status: manifestStatus, manifest };
    }
    if (!forceRefresh && manifestPromise) {
      return manifestPromise;
    }

    const work = (async (): Promise<ManifestLoadResult> => {
      const cache = await openCache();

      // 1. Network-first manifest fetch (no-store, 8 s timeout)
      let netErrorCode: AmbienceAssetErrorCode | undefined;
      try {
        const res = await fetchWithTimeout(
          fetchFn,
          manifestUrl,
          { cache: 'no-store' },
          manifestTimeoutMs
        );
        if (res.ok) {
          const rawBytes = await readBytesWithLimit(res, maxManifestBytes);
          if (!rawBytes) {
            netErrorCode = 'manifest_invalid';
          } else {
            const text = new TextDecoder().decode(rawBytes);
            const parsed = parseAmbienceManifest(JSON.parse(text));
            if (parsed.ok && parsed.manifest) {
              manifest = parsed.manifest;
              manifestStatus = 'ok';
              indexManifest(manifest);
              if (cache) {
                await cleanupOldCacheEntries(cache, manifest);
                await cache.put(
                  manifestUrl,
                  new Response(text, {
                    headers: { 'content-type': 'application/json; charset=utf-8' },
                  })
                );
              }
              return { status: 'ok', manifest };
            }
            netErrorCode = 'manifest_invalid';
          }
        } else {
          netErrorCode = 'asset_fetch_failed';
        }
      } catch {
        netErrorCode = 'asset_fetch_failed';
      }

      // 2. Fallback to cached manifest
      if (cache) {
        try {
          const cached = await cache.match(manifestUrl);
          if (cached) {
            const rawBytes = await readBytesWithLimit(cached, maxManifestBytes);
            if (rawBytes) {
              const text = new TextDecoder().decode(rawBytes);
              const parsed = parseAmbienceManifest(JSON.parse(text));
              if (parsed.ok && parsed.manifest) {
                manifest = parsed.manifest;
                manifestStatus = 'cached';
                indexManifest(manifest);
                return { status: 'cached', manifest };
              }
            }
          }
        } catch {
          // Ignore unreadable cache entry
        }
      }

      manifest = null;
      manifestStatus = 'unavailable';
      indexManifest(null);
      return {
        status: 'unavailable',
        manifest: null,
        errorCode: netErrorCode ?? 'asset_fetch_failed',
      };
    })();

    manifestPromise = work;
    try {
      return await work;
    } finally {
      if (manifestPromise === work) {
        manifestPromise = null;
      }
    }
  };

  const fetchVerifyAndCache = async (
    entry: AmbienceAssetChannelEntry,
    assetUrl: string,
    cache: CacheLike | null
  ): Promise<ChannelAssetLoadResult> => {
    try {
      const res = await fetchWithTimeout(fetchFn, assetUrl, {}, assetTimeoutMs);
      if (!res.ok) {
        return { ok: false, bytes: null, entry, fromCache: false, errorCode: 'asset_fetch_failed' };
      }
      const bytes = await readBytesWithLimit(res, maxAssetBytes);
      if (!bytes) {
        return { ok: false, bytes: null, entry, fromCache: false, errorCode: 'asset_too_large' };
      }
      if (bytes.byteLength !== entry.bytes) {
        return { ok: false, bytes: null, entry, fromCache: false, errorCode: 'asset_hash_mismatch' };
      }
      const digest = (await sha256Hex(bytes)).toLowerCase();
      if (digest !== entry.sha256) {
        return { ok: false, bytes: null, entry, fromCache: false, errorCode: 'asset_hash_mismatch' };
      }

      if (cache) {
        try {
          await cache.put(
            assetUrl,
            new Response(toArrayBuffer(bytes), {
              headers: {
                'content-type': 'audio/ogg',
                'content-length': String(bytes.byteLength),
              },
            })
          );
        } catch {
          // Non-fatal cache write failure (quota/private mode)
        }
      }

      return { ok: true, bytes: toArrayBuffer(bytes), entry, fromCache: false };
    } catch {
      return { ok: false, bytes: null, entry, fromCache: false, errorCode: 'asset_fetch_failed' };
    }
  };

  const loadChannelAsset = async (kind: AmbienceKind): Promise<ChannelAssetLoadResult> => {
    if (!manifest) {
      await loadManifest(false);
    }
    const entry = entryMap.get(kind);
    if (!entry) {
      return { ok: false, bytes: null, entry: null, fromCache: false };
    }

    const existing = inflightAssets.get(kind);
    if (existing) {
      return existing;
    }

    const work = (async (): Promise<ChannelAssetLoadResult> => {
      const assetUrl = `${baseUrl}${entry.file}`;
      const cache = await openCache();

      // 1. Cache-first lookup with SHA-256 integrity check
      if (cache) {
        try {
          const cached = await cache.match(assetUrl);
          if (cached) {
            const cachedBytes = await readBytesWithLimit(cached, maxAssetBytes);
            if (cachedBytes && cachedBytes.byteLength === entry.bytes) {
              const digest = (await sha256Hex(cachedBytes)).toLowerCase();
              if (digest === entry.sha256) {
                return { ok: true, bytes: toArrayBuffer(cachedBytes), entry, fromCache: true };
              }
            }
            // Corrupt cache entry: evict and re-fetch from network
            await cache.delete(assetUrl);
          }
        } catch {
          // Ignore cache error and fall through to network fetch
        }
      }

      // 2. Network fetch + strict size & SHA-256 verification
      return fetchVerifyAndCache(entry, assetUrl, cache);
    })();

    inflightAssets.set(kind, work);
    try {
      return await work;
    } finally {
      if (inflightAssets.get(kind) === work) {
        inflightAssets.delete(kind);
      }
    }
  };

  return {
    loadManifest,
    getManifestStatus: () => ({
      status: manifestStatus,
      version: manifest?.assetVersion ?? null,
    }),
    getChannelEntry: (kind: AmbienceKind) => entryMap.get(kind) ?? null,
    loadChannelAsset,
    clearMemoryState() {
      manifestStatus = 'unavailable';
      manifest = null;
      manifestPromise = null;
      entryMap.clear();
      inflightAssets.clear();
    },
  };
}
