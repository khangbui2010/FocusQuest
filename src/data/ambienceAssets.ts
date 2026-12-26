/**
 * Remote Tier B ambience recording archive configuration and safety limits (P9.2).
 * Zero audio files are bundled inside the extension package.
 */

import type { AmbienceAssetLicense } from '../types/ambience.ts';

export const AMBIENCE_ASSET_BASE_URL =
  'https://khangbui2010.github.io/FocusQuest-LOFI-archive/ambience/v1/';

export const AMBIENCE_MANIFEST_URL = `${AMBIENCE_ASSET_BASE_URL}ambience.json`;

export const AMBIENCE_ASSET_CACHE_NAME = 'fq-ambience-v1';

/** Max allowed manifest JSON payload (64 KiB). */
export const MAX_MANIFEST_BYTES = 64 * 1024;

/** Max allowed compressed audio file payload per channel (2 MiB). */
export const MAX_ASSET_BYTES = 2 * 1024 * 1024;

/** Max allowed decoded duration per channel (120 seconds). */
export const MAX_DECODED_SECONDS = 120;

/** Network timeout when fetching the manifest JSON. */
export const AMBIENCE_MANIFEST_TIMEOUT_MS = 8_000;

/** Network timeout when fetching a channel audio asset. */
export const AMBIENCE_ASSET_TIMEOUT_MS = 15_000;

/** Strict allowlist of acceptable free licenses for streamed ambience recordings. */
export const ALLOWED_AMBIENCE_LICENSES: ReadonlySet<AmbienceAssetLicense> = new Set([
  'CC0-1.0',
  'CC-BY-3.0',
  'CC-BY-4.0',
  'CC-BY-SA-3.0',
  'CC-BY-SA-4.0',
]);
