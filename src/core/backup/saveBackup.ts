/**
 * Pure Export / Import Backup Envelope, Validation, Checksum & Legacy Migration helpers (P8.18 Part B).
 * - Explicit allowlist of persistent user/game keys (transient/derived/internal keys excluded).
 * - SHA-256 checksum over canonicalized `data` JSON (corruption detection, not cryptographic auth).
 * - Strict protection against prototype pollution (`__proto__`, `constructor`, `prototype`),
 *   oversized payloads (> 5 MB), excessive depth/arrays, negative/NaN economy values, and future schemas.
 * - Older schema backups are migrated inside an isolated MemoryStorageAdapter before atomic write.
 */

import { STORAGE_KEYS } from '../../storage/storageKeys.ts';
import { MemoryStorageAdapter } from '../../storage/memoryStorageAdapter.ts';
import {
  CURRENT_SCHEMA_VERSION,
  MigrationRunner,
} from '../../storage/migrations/migrationRunner.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  sanitizeCivilizationState,
  validateCivilizationState,
} from '../civilization/civilizationState.ts';
import { calculatePlayerLevel } from '../economy/levelSystem.ts';
import { sanitizeQuestState } from '../quests/questEngine.ts';
import { sanitizeAwardState } from '../awards/index.ts';
import { sanitizeSkyClockRecord } from '../visuals/skyClock.ts';
import { sanitizeTutorialState } from '../tutorial/tutorialStateMachine.ts';
import { isValidDateKey, calculateCompletedLifetimeFocusMinutes } from '../stats/statsAggregator.ts';
import { isValidThemeMode } from '../theme/themeMode.ts';
import { sanitizeGraphicsSettings } from '../graphics/graphicsSettings.ts';
import { isSupportedLocale } from '../../i18n/locale.ts';
import { AppError } from '../../types/errors.ts';
import { PlayerEconomy } from '../../types/economy.ts';
import { FocusProfile } from '../../types/profiles.ts';
import { DailyStatRecord, UserSettings } from '../../types/storageSchema.ts';
import { TutorialPersistedState } from '../tutorial/tutorialTypes.ts';

export const BACKUP_APP_ID = 'focus-quest' as const;
export const BACKUP_FORMAT_VERSION = 1 as const;
export const MAX_BACKUP_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_JSON_DEPTH = 32;
export const MAX_JSON_ARRAY_LENGTH = 10_000;
export const MAX_PROFILE_COUNT = 200;
export const MAX_DOMAINS_PER_PROFILE = 1_000;
export const MAX_DAILY_STATS_ENTRIES = 10_000;

export const EXPORTABLE_STORAGE_KEYS = Object.freeze([
  STORAGE_KEYS.SCHEMA_VERSION,
  STORAGE_KEYS.ECONOMY,
  STORAGE_KEYS.PROFILES,
  STORAGE_KEYS.ACTIVE_PROFILE_ID,
  STORAGE_KEYS.DAILY_STATS,
  STORAGE_KEYS.SETTINGS,
  STORAGE_KEYS.CIVILIZATION,
  STORAGE_KEYS.QUESTS,
  STORAGE_KEYS.AWARDS,
  STORAGE_KEYS.SKY_CLOCK,
  STORAGE_KEYS.TUTORIAL,
] as const);

export const EXCLUDED_STORAGE_KEYS = Object.freeze([
  STORAGE_KEYS.CURRENT_SESSION,
  STORAGE_KEYS.SESSION_MARKER,
  STORAGE_KEYS.MUSIC_STATE,
  STORAGE_KEYS.MUSIC_CATALOG_CACHE,
  STORAGE_KEYS.AMBIENCE_STATE,
  STORAGE_KEYS.BUILD_DRAFT,
  STORAGE_KEYS.CIVILIZATION_BACKUP,
  STORAGE_KEYS.PRE_IMPORT_BACKUP,
] as const);

export const TRANSIENT_KEYS_TO_CLEAR_ON_IMPORT = Object.freeze([
  STORAGE_KEYS.CURRENT_SESSION,
  STORAGE_KEYS.SESSION_MARKER,
  STORAGE_KEYS.BUILD_DRAFT,
  STORAGE_KEYS.MUSIC_STATE,
  STORAGE_KEYS.AMBIENCE_STATE,
] as const);

const EXPORTABLE_KEY_SET: ReadonlySet<string> = new Set(EXPORTABLE_STORAGE_KEYS);
const FORBIDDEN_OBJECT_KEYS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);
const HEX_SHA256_REGEX = /^[a-f0-9]{64}$/;

export interface BackupEnvelope {
  readonly app: typeof BACKUP_APP_ID;
  readonly format: typeof BACKUP_FORMAT_VERSION;
  readonly exportedAt: string;
  readonly appVersion: string;
  readonly schemaVersion: number;
  readonly civilizationSchemaVersion: number | null;
  readonly data: Record<string, unknown>;
  readonly checksum: string;
}

export interface PreImportBackupRecord {
  readonly savedAt: string;
  readonly data: Record<string, unknown>;
}

export interface PreparedBackupImport {
  readonly data: Record<string, unknown>;
  readonly migratedFromVersion: number;
  readonly currentSchemaVersion: number;
  readonly importedKeys: readonly string[];
  readonly tutorialAutoCompleted: boolean;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

function assertSafeKey(key: string): void {
  if (FORBIDDEN_OBJECT_KEYS.has(key)) {
    throw new AppError(
      'BACKUP_INVALID_FILE',
      `Forbidden object key "${key}" detected in backup file.`
    );
  }
}

/**
 * Recursively scans JSON text for forbidden keys (`__proto__`, `constructor`, `prototype`),
 * excessive nesting depth, and oversized arrays while building a prototype-clean copy.
 */
function parseAndValidateSafeJson(rawJson: string): unknown {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    throw new AppError('BACKUP_INVALID_FILE', 'Backup file is empty.');
  }
  if (utf8ByteLength(rawJson) > MAX_BACKUP_FILE_BYTES) {
    throw new AppError(
      'BACKUP_FILE_TOO_LARGE',
      'Backup file exceeds the 5 MB size limit.'
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson, (key, value: unknown) => {
      if (key !== '' && FORBIDDEN_OBJECT_KEYS.has(key)) {
        throw new AppError(
          'BACKUP_INVALID_FILE',
          `Forbidden key "${key}" detected in backup JSON.`
        );
      }
      return value;
    });
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError('BACKUP_INVALID_FILE', 'Backup file is not valid JSON.');
  }

  const walk = (node: unknown, depth: number): void => {
    if (depth > MAX_JSON_DEPTH) {
      throw new AppError(
        'BACKUP_INVALID_FILE',
        'Backup JSON nesting depth exceeds safe limit.'
      );
    }
    if (Array.isArray(node)) {
      if (node.length > MAX_JSON_ARRAY_LENGTH) {
        throw new AppError(
          'BACKUP_INVALID_FILE',
          'Backup JSON array exceeds safe length limit.'
        );
      }
      for (const item of node) {
        walk(item, depth + 1);
      }
      return;
    }
    if (typeof node === 'number' && !Number.isFinite(node)) {
      throw new AppError(
        'BACKUP_INVALID_FILE',
        'Backup JSON contains non-finite numeric values.'
      );
    }
    if (node !== null && typeof node === 'object') {
      for (const key of Object.keys(node)) {
        assertSafeKey(key);
        walk((node as Record<string, unknown>)[key], depth + 1);
      }
    }
  };

  walk(parsed, 0);
  return parsed;
}

/**
 * Produces deterministic canonical JSON with lexicographically sorted object keys.
 */
export function canonicalizeJson(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new AppError('BACKUP_INVALID_FILE', 'Cannot serialize non-finite number.');
    }
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : canonicalizeJson(item))).join(',')}]`;
  }
  if (typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    const keys = Object.keys(rec)
      .filter((k) => rec[k] !== undefined)
      .sort();
    const parts: string[] = [];
    for (const key of keys) {
      assertSafeKey(key);
      parts.push(`${JSON.stringify(key)}:${canonicalizeJson(rec[key])}`);
    }
    return `{${parts.join(',')}}`;
  }
  return 'null';
}

/**
 * Computes lowercase hex SHA-256 digest of a UTF-8 string using Web Crypto API.
 */
export async function computeSha256Hex(input: string): Promise<string> {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || !cryptoObj.subtle) {
    throw new AppError('BACKUP_INVALID_FILE', 'Web Crypto SHA-256 is unavailable.');
  }
  const bytes = new TextEncoder().encode(input);
  const digest = await cryptoObj.subtle.digest('SHA-256', bytes);
  const view = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < view.length; i += 1) {
    hex += view[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function computeBackupDataChecksum(data: Record<string, unknown>): Promise<string> {
  return computeSha256Hex(canonicalizeJson(data));
}

export function buildBackupFilename(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  return `focusquest-save-${y}${m}${d}-${hh}${mm}.json`;
}

/**
 * Picks only allowlisted keys from a raw storage snapshot.
 */
export function pickExportableStorageData(
  rawSnapshot: Record<string, unknown>
): Record<string, unknown> {
  const picked: Record<string, unknown> = {};
  for (const key of EXPORTABLE_STORAGE_KEYS) {
    if (Object.prototype.hasOwnProperty.call(rawSnapshot, key) && rawSnapshot[key] !== undefined) {
      picked[key] = rawSnapshot[key];
    }
  }
  return picked;
}

function readCivilizationSchemaVersion(data: Record<string, unknown>): number | null {
  const civ = data[STORAGE_KEYS.CIVILIZATION];
  if (!isPlainRecord(civ)) return null;
  return typeof civ.schemaVersion === 'number' && Number.isInteger(civ.schemaVersion)
    ? civ.schemaVersion
    : null;
}

/**
 * Creates a complete export envelope with canonical SHA-256 checksum.
 */
export async function createBackupEnvelope(
  rawStorageSnapshot: Record<string, unknown>,
  appVersion: string,
  now: Date = new Date()
): Promise<BackupEnvelope> {
  const data = pickExportableStorageData(rawStorageSnapshot);
  const rawSchema = data[STORAGE_KEYS.SCHEMA_VERSION];
  const schemaVersion =
    typeof rawSchema === 'number' && Number.isInteger(rawSchema) && rawSchema >= 0
      ? rawSchema
      : CURRENT_SCHEMA_VERSION;
  data[STORAGE_KEYS.SCHEMA_VERSION] = schemaVersion;
  const civilizationSchemaVersion = readCivilizationSchemaVersion(data);
  const checksum = await computeBackupDataChecksum(data);

  return {
    app: BACKUP_APP_ID,
    format: BACKUP_FORMAT_VERSION,
    exportedAt: now.toISOString(),
    appVersion,
    schemaVersion,
    civilizationSchemaVersion,
    data,
    checksum,
  };
}

function sanitizeImportedEconomy(raw: unknown): PlayerEconomy {
  if (!isPlainRecord(raw)) {
    throw new AppError('BACKUP_INVALID_FILE', 'Economy data must be an object.');
  }
  const focusCoins = raw.focusCoins;
  const totalXP = raw.totalXP;
  if (
    typeof focusCoins !== 'number' ||
    !Number.isFinite(focusCoins) ||
    focusCoins < 0
  ) {
    throw new AppError('BACKUP_INVALID_FILE', 'Economy focusCoins must be a non-negative finite number.');
  }
  if (
    typeof totalXP !== 'number' ||
    !Number.isFinite(totalXP) ||
    totalXP < 0
  ) {
    throw new AppError('BACKUP_INVALID_FILE', 'Economy totalXP must be a non-negative finite number.');
  }
  const computedLevel = calculatePlayerLevel(totalXP);
  const rawLevel = raw.level;
  const level =
    typeof rawLevel === 'number' && Number.isInteger(rawLevel) && rawLevel >= 1
      ? Math.min(rawLevel, computedLevel)
      : computedLevel;
  return {
    focusCoins,
    totalXP,
    level: Math.max(1, level),
  };
}

function sanitizeImportedProfiles(raw: unknown): FocusProfile[] {
  if (!Array.isArray(raw)) {
    throw new AppError('BACKUP_INVALID_FILE', 'Profiles data must be an array.');
  }
  if (raw.length === 0) {
    throw new AppError('BACKUP_INVALID_FILE', 'Profiles list cannot be empty.');
  }
  if (raw.length > MAX_PROFILE_COUNT) {
    throw new AppError('BACKUP_INVALID_FILE', 'Profiles list exceeds safe limit.');
  }
  const seenIds = new Set<string>();
  const result: FocusProfile[] = [];
  for (const entry of raw) {
    if (!isPlainRecord(entry)) {
      throw new AppError('BACKUP_INVALID_FILE', 'Each profile entry must be an object.');
    }
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const name = typeof entry.name === 'string' ? entry.name.trim() : '';
    if (!id || !name || name.length > 100 || seenIds.has(id)) {
      throw new AppError('BACKUP_INVALID_FILE', 'Profile entry has invalid or duplicate id/name.');
    }
    if (!Array.isArray(entry.allowedDomains) || entry.allowedDomains.length > MAX_DOMAINS_PER_PROFILE) {
      throw new AppError('BACKUP_INVALID_FILE', 'Profile allowedDomains must be a bounded string array.');
    }
    const allowedDomains: string[] = [];
    for (const domain of entry.allowedDomains) {
      if (typeof domain !== 'string' || domain.length > 256) {
        throw new AppError('BACKUP_INVALID_FILE', 'Invalid domain entry in profile allowlist.');
      }
      const trimmed = domain.trim();
      if (trimmed) {
        allowedDomains.push(trimmed);
      }
    }
    const createdAt =
      typeof entry.createdAt === 'number' && Number.isFinite(entry.createdAt) && entry.createdAt >= 0
        ? entry.createdAt
        : 0;
    const updatedAt =
      typeof entry.updatedAt === 'number' && Number.isFinite(entry.updatedAt) && entry.updatedAt >= 0
        ? entry.updatedAt
        : createdAt;
    seenIds.add(id);
    result.push({
      id,
      name,
      allowedDomains,
      ...(typeof entry.isDefault === 'boolean' ? { isDefault: entry.isDefault } : {}),
      createdAt,
      updatedAt,
    });
  }
  return result;
}

function sanitizeImportedDailyStats(raw: unknown): Record<string, DailyStatRecord> {
  if (!isPlainRecord(raw)) {
    throw new AppError('BACKUP_INVALID_FILE', 'Daily stats data must be an object.');
  }
  const entries = Object.entries(raw);
  if (entries.length > MAX_DAILY_STATS_ENTRIES) {
    throw new AppError('BACKUP_INVALID_FILE', 'Daily stats map exceeds safe size limit.');
  }
  const cleaned: Record<string, DailyStatRecord> = {};
  for (const [dateKey, rec] of entries) {
    if (!isValidDateKey(dateKey) || !isPlainRecord(rec)) {
      continue;
    }
    const numericOrZero = (val: unknown): number => {
      if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) return 0;
      return val;
    };
    const intOrZero = (val: unknown): number => Math.floor(numericOrZero(val));
    cleaned[dateKey] = {
      date: dateKey,
      totalFocusMinutes: numericOrZero(rec.totalFocusMinutes),
      completedFocusMinutes: numericOrZero(rec.completedFocusMinutes),
      completedSessions: intOrZero(rec.completedSessions),
      abandonedSessions: intOrZero(rec.abandonedSessions),
      coinsEarned: numericOrZero(rec.coinsEarned),
      xpEarned: numericOrZero(rec.xpEarned),
    };
  }
  return cleaned;
}

function sanitizeImportedSettings(raw: unknown): UserSettings {
  if (!isPlainRecord(raw)) {
    return { soundEnabled: false, notificationsEnabled: true };
  }
  const settings: UserSettings = {
    soundEnabled: typeof raw.soundEnabled === 'boolean' ? raw.soundEnabled : false,
    notificationsEnabled: typeof raw.notificationsEnabled === 'boolean' ? raw.notificationsEnabled : true,
  };
  if (isSupportedLocale(raw.language)) {
    settings.language = raw.language;
  }
  if (typeof raw.chimeEnabled === 'boolean') {
    settings.chimeEnabled = raw.chimeEnabled;
  }
  if (typeof raw.musicPlayerExpanded === 'boolean') {
    settings.musicPlayerExpanded = raw.musicPlayerExpanded;
  }
  if (isValidThemeMode(raw.themeMode)) {
    settings.themeMode = raw.themeMode;
  }
  if (raw.graphics !== undefined) {
    settings.graphics = sanitizeGraphicsSettings(raw.graphics);
  }
  return settings;
}

/**
 * Detects whether an imported save already contains meaningful gameplay progress,
 * used to auto-complete tutorial onboarding on restored saves without restarting the tour.
 */
export function hasImportedSaveProgress(data: Record<string, unknown>): boolean {
  const economy = data[STORAGE_KEYS.ECONOMY];
  if (isPlainRecord(economy)) {
    if (typeof economy.focusCoins === 'number' && economy.focusCoins > 0) return true;
    if (typeof economy.totalXP === 'number' && economy.totalXP > 0) return true;
    if (typeof economy.level === 'number' && economy.level > 1) return true;
  }
  const dailyStats = data[STORAGE_KEYS.DAILY_STATS];
  if (isPlainRecord(dailyStats)) {
    if (calculateCompletedLifetimeFocusMinutes(dailyStats as Record<string, DailyStatRecord>) > 0) {
      return true;
    }
  }
  const civ = data[STORAGE_KEYS.CIVILIZATION];
  if (isPlainRecord(civ)) {
    if (typeof civ.era === 'string' && civ.era !== 'STONE_AGE') return true;
    if (Array.isArray(civ.buildings) && civ.buildings.length > 0) return true;
    if (Array.isArray(civ.villagers) && civ.villagers.length > 0) return true;
    if (Array.isArray(civ.jobs) && civ.jobs.length > 0) return true;
    if (Array.isArray(civ.inventory) && civ.inventory.length > 0) return true;
  }
  return false;
}

/**
 * Validates, verifies checksum, migrates legacy schemas in memory, and sanitizes
 * all allowlisted keys before atomic commit to chrome.storage.local.
 */
export async function validateAndPrepareBackupImport(
  rawJson: string,
  nowMs: number = Date.now()
): Promise<PreparedBackupImport> {
  const parsed = parseAndValidateSafeJson(rawJson);
  if (!isPlainRecord(parsed)) {
    throw new AppError('BACKUP_INVALID_FILE', 'Backup root must be a JSON object.');
  }

  if (parsed.app !== BACKUP_APP_ID) {
    throw new AppError('BACKUP_INVALID_FILE', 'Backup file is not from Focus Quest.');
  }
  if (parsed.format !== BACKUP_FORMAT_VERSION) {
    throw new AppError('BACKUP_INVALID_FILE', 'Unsupported backup envelope format version.');
  }
  if (typeof parsed.checksum !== 'string' || !HEX_SHA256_REGEX.test(parsed.checksum)) {
    throw new AppError('BACKUP_CHECKSUM_MISMATCH', 'Backup checksum is missing or malformed.');
  }
  if (!isPlainRecord(parsed.data)) {
    throw new AppError('BACKUP_INVALID_FILE', 'Backup data section must be an object.');
  }

  const expectedChecksum = await computeBackupDataChecksum(parsed.data);
  if (expectedChecksum !== parsed.checksum) {
    throw new AppError(
      'BACKUP_CHECKSUM_MISMATCH',
      'Backup SHA-256 checksum does not match payload data.'
    );
  }

  // Check top-level and embedded schema versions against supported version ceiling
  const rawEnvelopeSchema = parsed.schemaVersion;
  if (
    typeof rawEnvelopeSchema !== 'number' ||
    !Number.isInteger(rawEnvelopeSchema) ||
    rawEnvelopeSchema < 0
  ) {
    throw new AppError('BACKUP_INVALID_FILE', 'Backup schemaVersion must be a non-negative integer.');
  }
  if (rawEnvelopeSchema > CURRENT_SCHEMA_VERSION) {
    throw new AppError(
      'BACKUP_UNSUPPORTED_VERSION',
      `Backup schemaVersion (${rawEnvelopeSchema}) is newer than supported (${CURRENT_SCHEMA_VERSION}).`,
      { fileVersion: rawEnvelopeSchema, supportedVersion: CURRENT_SCHEMA_VERSION }
    );
  }

  if (parsed.civilizationSchemaVersion !== null && parsed.civilizationSchemaVersion !== undefined) {
    if (
      typeof parsed.civilizationSchemaVersion !== 'number' ||
      !Number.isInteger(parsed.civilizationSchemaVersion) ||
      parsed.civilizationSchemaVersion < 1
    ) {
      throw new AppError('BACKUP_INVALID_FILE', 'Invalid civilizationSchemaVersion in backup.');
    }
    if (parsed.civilizationSchemaVersion > CURRENT_CIVILIZATION_SCHEMA_VERSION) {
      throw new AppError(
        'BACKUP_UNSUPPORTED_VERSION',
        `Civilization schema (${parsed.civilizationSchemaVersion}) is newer than supported (${CURRENT_CIVILIZATION_SCHEMA_VERSION}).`,
        {
          fileVersion: parsed.civilizationSchemaVersion,
          supportedVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
        }
      );
    }
  }

  const filteredData: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(parsed.data)) {
    if (EXPORTABLE_KEY_SET.has(key) && value !== undefined) {
      filteredData[key] = value;
    }
  }

  const embeddedSchema = filteredData[STORAGE_KEYS.SCHEMA_VERSION];
  if (typeof embeddedSchema === 'number') {
    if (!Number.isInteger(embeddedSchema) || embeddedSchema < 0) {
      throw new AppError('BACKUP_INVALID_FILE', 'Embedded fq_schema_version is invalid.');
    }
    if (embeddedSchema > CURRENT_SCHEMA_VERSION) {
      throw new AppError(
        'BACKUP_UNSUPPORTED_VERSION',
        `Embedded schemaVersion (${embeddedSchema}) is newer than supported (${CURRENT_SCHEMA_VERSION}).`,
        { fileVersion: embeddedSchema, supportedVersion: CURRENT_SCHEMA_VERSION }
      );
    }
  }

  const embeddedCivVersion = readCivilizationSchemaVersion(filteredData);
  if (embeddedCivVersion !== null && embeddedCivVersion > CURRENT_CIVILIZATION_SCHEMA_VERSION) {
    throw new AppError(
      'BACKUP_UNSUPPORTED_VERSION',
      `Embedded civilization schema (${embeddedCivVersion}) is newer than supported (${CURRENT_CIVILIZATION_SCHEMA_VERSION}).`,
      {
        fileVersion: embeddedCivVersion,
        supportedVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION,
      }
    );
  }

  const sourceSchemaVersion =
    typeof embeddedSchema === 'number'
      ? Math.min(rawEnvelopeSchema, embeddedSchema)
      : rawEnvelopeSchema;

  // Migrate older schemas inside an isolated MemoryStorageAdapter so real storage stays untouched on error.
  let workingData: Record<string, unknown> = { ...filteredData };
  let migratedFromVersion = sourceSchemaVersion;
  if (sourceSchemaVersion < CURRENT_SCHEMA_VERSION) {
    try {
      const memory = new MemoryStorageAdapter();
      await memory.setMultiple({
        ...filteredData,
        [STORAGE_KEYS.SCHEMA_VERSION]: sourceSchemaVersion,
      });
      const runner = new MigrationRunner(memory);
      const res = await runner.runMigrations(CURRENT_SCHEMA_VERSION);
      migratedFromVersion = res.previousVersion;
      const migratedSnapshot = await memory.getMultiple<Record<string, unknown>>([
        ...EXPORTABLE_STORAGE_KEYS,
      ]);
      workingData = pickExportableStorageData(migratedSnapshot);
    } catch (err) {
      throw new AppError(
        'BACKUP_MIGRATION_FAILED',
        `Failed to migrate backup from schema v${sourceSchemaVersion}: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  }

  // Sanitize & validate every present allowlisted key (never generate free Coin/XP).
  const sanitized: Record<string, unknown> = {
    [STORAGE_KEYS.SCHEMA_VERSION]: CURRENT_SCHEMA_VERSION,
  };

  if (STORAGE_KEYS.ECONOMY in workingData && workingData[STORAGE_KEYS.ECONOMY] !== undefined) {
    sanitized[STORAGE_KEYS.ECONOMY] = sanitizeImportedEconomy(workingData[STORAGE_KEYS.ECONOMY]);
  }

  if (STORAGE_KEYS.PROFILES in workingData && workingData[STORAGE_KEYS.PROFILES] !== undefined) {
    const profiles = sanitizeImportedProfiles(workingData[STORAGE_KEYS.PROFILES]);
    sanitized[STORAGE_KEYS.PROFILES] = profiles;

    const rawActiveId = workingData[STORAGE_KEYS.ACTIVE_PROFILE_ID];
    const hasMatch =
      typeof rawActiveId === 'string' && profiles.some((p) => p.id === rawActiveId);
    sanitized[STORAGE_KEYS.ACTIVE_PROFILE_ID] = hasMatch ? rawActiveId : profiles[0].id;
  } else if (STORAGE_KEYS.ACTIVE_PROFILE_ID in workingData) {
    const rawActiveId = workingData[STORAGE_KEYS.ACTIVE_PROFILE_ID];
    if (typeof rawActiveId === 'string' && rawActiveId.trim().length > 0) {
      sanitized[STORAGE_KEYS.ACTIVE_PROFILE_ID] = rawActiveId.trim();
    }
  }

  if (STORAGE_KEYS.DAILY_STATS in workingData && workingData[STORAGE_KEYS.DAILY_STATS] !== undefined) {
    sanitized[STORAGE_KEYS.DAILY_STATS] = sanitizeImportedDailyStats(workingData[STORAGE_KEYS.DAILY_STATS]);
  }

  if (STORAGE_KEYS.SETTINGS in workingData && workingData[STORAGE_KEYS.SETTINGS] !== undefined) {
    sanitized[STORAGE_KEYS.SETTINGS] = sanitizeImportedSettings(workingData[STORAGE_KEYS.SETTINGS]);
  }

  if (STORAGE_KEYS.CIVILIZATION in workingData && workingData[STORAGE_KEYS.CIVILIZATION] !== undefined) {
    const civSanitized = sanitizeCivilizationState(workingData[STORAGE_KEYS.CIVILIZATION]);
    if (!civSanitized) {
      throw new AppError('BACKUP_INVALID_FILE', 'Civilization state in backup is invalid.');
    }
    const validation = validateCivilizationState(civSanitized);
    if (!validation.isValid) {
      throw new AppError(
        'BACKUP_INVALID_FILE',
        `Civilization state failed validation: ${validation.errors.slice(0, 3).join('; ')}`
      );
    }
    sanitized[STORAGE_KEYS.CIVILIZATION] = civSanitized;
  }

  if (STORAGE_KEYS.QUESTS in workingData && workingData[STORAGE_KEYS.QUESTS] !== undefined) {
    sanitized[STORAGE_KEYS.QUESTS] = sanitizeQuestState(workingData[STORAGE_KEYS.QUESTS], nowMs);
  }

  if (STORAGE_KEYS.AWARDS in workingData && workingData[STORAGE_KEYS.AWARDS] !== undefined) {
    sanitized[STORAGE_KEYS.AWARDS] = sanitizeAwardState(workingData[STORAGE_KEYS.AWARDS]);
  }

  if (STORAGE_KEYS.SKY_CLOCK in workingData && workingData[STORAGE_KEYS.SKY_CLOCK] !== undefined) {
    sanitized[STORAGE_KEYS.SKY_CLOCK] = sanitizeSkyClockRecord(workingData[STORAGE_KEYS.SKY_CLOCK]);
  }

  const rawTutorial = workingData[STORAGE_KEYS.TUTORIAL];
  const parsedTutorial = sanitizeTutorialState(rawTutorial);
  let tutorialAutoCompleted = false;
  const hasProgress = hasImportedSaveProgress(sanitized);

  if (parsedTutorial) {
    if (
      hasProgress &&
      parsedTutorial.status !== 'done' &&
      parsedTutorial.status !== 'skipped'
    ) {
      const doneTutorial: TutorialPersistedState = {
        v: 1,
        status: 'done',
        mode: parsedTutorial.mode,
        stepId: 'c4_awards_settings',
        updatedAt: nowMs,
      };
      sanitized[STORAGE_KEYS.TUTORIAL] = doneTutorial;
      tutorialAutoCompleted = true;
    } else {
      sanitized[STORAGE_KEYS.TUTORIAL] = parsedTutorial;
    }
  } else if (hasProgress) {
    sanitized[STORAGE_KEYS.TUTORIAL] = {
      v: 1,
      status: 'done',
      mode: 'onboarding',
      stepId: 'c4_awards_settings',
      updatedAt: nowMs,
    } satisfies TutorialPersistedState;
    tutorialAutoCompleted = true;
  }

  return {
    data: sanitized,
    migratedFromVersion,
    currentSchemaVersion: CURRENT_SCHEMA_VERSION,
    importedKeys: Object.keys(sanitized),
    tutorialAutoCompleted,
  };
}
