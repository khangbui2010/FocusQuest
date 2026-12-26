/**
 * Strict pure parser & validator for remote Tier B ambience asset manifests (P9.2).
 * Invalid individual channel entries are skipped without invalidating healthy siblings.
 */

import {
  ALLOWED_AMBIENCE_LICENSES,
  MAX_ASSET_BYTES,
  MAX_DECODED_SECONDS,
} from '../../../data/ambienceAssets.ts';
import {
  AMBIENCE_KINDS,
  type AmbienceAssetChannelEntry,
  type AmbienceAssetLayer,
  type AmbienceAssetLicense,
  type AmbienceAssetManifest,
  type AmbienceKind,
} from '../../../types/ambience.ts';

const VALID_KINDS: ReadonlySet<string> = new Set(AMBIENCE_KINDS);
const SAFE_RELATIVE_OGG_RE = /^[a-z0-9._-]+\.ogg$/;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/i;
const ASSET_VERSION_RE = /^[a-zA-Z0-9._-]{1,32}$/;

export interface ParseAmbienceManifestResult {
  readonly ok: boolean;
  readonly manifest: AmbienceAssetManifest | null;
  readonly skippedCount: number;
  readonly error?: string;
}

function isValidHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isSafeRelativeOggFile(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  if (!SAFE_RELATIVE_OGG_RE.test(raw)) return false;
  if (raw.includes('..') || raw.includes('/') || raw.includes('\\')) return false;
  return true;
}

function parseLayer(
  raw: unknown,
  loopStartSec: number,
  loopEndSec: number
): AmbienceAssetLayer | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rate = obj.rate;
  const gain = obj.gain;
  const startOffsetSec = obj.startOffsetSec;

  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0.9 || rate > 1.1) {
    return null;
  }
  if (typeof gain !== 'number' || !Number.isFinite(gain) || gain <= 0 || gain > 1) {
    return null;
  }
  if (
    typeof startOffsetSec !== 'number' ||
    !Number.isFinite(startOffsetSec) ||
    startOffsetSec < loopStartSec ||
    startOffsetSec > loopEndSec
  ) {
    return null;
  }

  return {
    rate,
    gain,
    startOffsetSec,
  };
}

function parseChannelEntry(raw: unknown): AmbienceAssetChannelEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.id !== 'string' || !VALID_KINDS.has(obj.id)) return null;
  const id = obj.id as AmbienceKind;

  if (!isSafeRelativeOggFile(obj.file)) return null;
  if (obj.codec !== 'ogg-opus') return null;
  if (obj.channels !== 1 && obj.channels !== 2) return null;
  if (
    typeof obj.sampleRate !== 'number' ||
    !Number.isFinite(obj.sampleRate) ||
    obj.sampleRate < 8_000 ||
    obj.sampleRate > 96_000
  ) {
    return null;
  }

  const loopStartSec = obj.loopStartSec;
  const loopEndSec = obj.loopEndSec;
  const fileDurationSec = obj.fileDurationSec;
  if (
    typeof loopStartSec !== 'number' ||
    !Number.isFinite(loopStartSec) ||
    typeof loopEndSec !== 'number' ||
    !Number.isFinite(loopEndSec) ||
    typeof fileDurationSec !== 'number' ||
    !Number.isFinite(fileDurationSec)
  ) {
    return null;
  }
  if (
    loopStartSec < 0 ||
    loopStartSec >= loopEndSec ||
    loopEndSec > fileDurationSec ||
    fileDurationSec > MAX_DECODED_SECONDS
  ) {
    return null;
  }

  if (
    typeof obj.bytes !== 'number' ||
    !Number.isInteger(obj.bytes) ||
    obj.bytes <= 0 ||
    obj.bytes > MAX_ASSET_BYTES
  ) {
    return null;
  }

  if (typeof obj.sha256 !== 'string' || !SHA256_HEX_RE.test(obj.sha256)) {
    return null;
  }

  if (!Array.isArray(obj.layers) || obj.layers.length < 1 || obj.layers.length > 3) {
    return null;
  }
  const layers: AmbienceAssetLayer[] = [];
  for (const rawLayer of obj.layers) {
    const parsedLayer = parseLayer(rawLayer, loopStartSec, loopEndSec);
    if (!parsedLayer) return null;
    layers.push(parsedLayer);
  }

  // On short loops (< 30 s), multi-layer setups must use distinct playback rates
  // so layers drift organically instead of collapsing to period L/2.
  const loopDuration = loopEndSec - loopStartSec;
  if (layers.length >= 2 && loopDuration < 30) {
    const rates = new Set(layers.map((l) => Math.round(l.rate * 10_000)));
    if (rates.size < layers.length) {
      return null;
    }
  }

  if (typeof obj.license !== 'string' || !ALLOWED_AMBIENCE_LICENSES.has(obj.license as AmbienceAssetLicense)) {
    return null;
  }
  if (!isValidHttpsUrl(obj.licenseUrl) || !isValidHttpsUrl(obj.sourceUrl)) {
    return null;
  }
  if (typeof obj.title !== 'string' || obj.title.trim().length === 0) return null;
  if (typeof obj.creator !== 'string' || obj.creator.trim().length === 0) return null;
  if (typeof obj.modified !== 'boolean') return null;
  if (typeof obj.attribution !== 'string') return null;

  return {
    id,
    file: obj.file,
    codec: 'ogg-opus',
    channels: obj.channels,
    sampleRate: obj.sampleRate,
    loopStartSec,
    loopEndSec,
    fileDurationSec,
    bytes: obj.bytes,
    sha256: obj.sha256.toLowerCase(),
    layers,
    title: obj.title.trim(),
    creator: obj.creator.trim(),
    license: obj.license as AmbienceAssetLicense,
    licenseUrl: obj.licenseUrl,
    sourceUrl: obj.sourceUrl,
    modified: obj.modified,
    attribution: obj.attribution,
  };
}

export function parseAmbienceManifest(json: unknown): ParseAmbienceManifestResult {
  if (!json || typeof json !== 'object') {
    return { ok: false, manifest: null, skippedCount: 0, error: 'Manifest must be an object.' };
  }
  const obj = json as Record<string, unknown>;
  if (obj.schemaVersion !== 1) {
    return {
      ok: false,
      manifest: null,
      skippedCount: 0,
      error: 'Unsupported manifest schemaVersion.',
    };
  }
  if (typeof obj.assetVersion !== 'string' || !ASSET_VERSION_RE.test(obj.assetVersion)) {
    return {
      ok: false,
      manifest: null,
      skippedCount: 0,
      error: 'Invalid manifest assetVersion.',
    };
  }
  if (!Array.isArray(obj.channels)) {
    return {
      ok: false,
      manifest: null,
      skippedCount: 0,
      error: 'Manifest channels must be an array.',
    };
  }

  const seenIds = new Set<AmbienceKind>();
  const channels: AmbienceAssetChannelEntry[] = [];
  let skippedCount = 0;

  for (const rawEntry of obj.channels) {
    const entry = parseChannelEntry(rawEntry);
    if (!entry || seenIds.has(entry.id)) {
      skippedCount++;
      continue;
    }
    seenIds.add(entry.id);
    channels.push(entry);
  }

  return {
    ok: true,
    manifest: {
      schemaVersion: 1,
      assetVersion: obj.assetVersion,
      channels,
    },
    skippedCount,
  };
}
