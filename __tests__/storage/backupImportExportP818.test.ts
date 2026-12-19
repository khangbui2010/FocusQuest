import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKUP_APP_ID,
  BACKUP_FORMAT_VERSION,
  EXCLUDED_STORAGE_KEYS,
  EXPORTABLE_STORAGE_KEYS,
  MAX_BACKUP_FILE_BYTES,
  computeBackupDataChecksum,
  createBackupEnvelope,
  validateAndPrepareBackupImport,
} from '../../src/core/backup/saveBackup.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { CURRENT_SCHEMA_VERSION } from '../../src/storage/migrations/migrationRunner.ts';
import {
  CURRENT_CIVILIZATION_SCHEMA_VERSION,
  createInitialCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { BackupCoordinator } from '../../src/background/backupCoordinator.ts';
import { isStrictExtensionPageSender } from '../../src/chrome/senderGuard.ts';
import { AppError } from '../../src/types/errors.ts';

function buildFullValidState() {
  return {
    [STORAGE_KEYS.SCHEMA_VERSION]: CURRENT_SCHEMA_VERSION,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 123.5, totalXP: 600, level: 4 },
    [STORAGE_KEYS.PROFILES]: [
      {
        id: 'prof-1',
        name: 'Study',
        allowedDomains: ['wikipedia.org', '*.github.com'],
        isDefault: true,
        createdAt: 1000,
        updatedAt: 2000,
      },
    ],
    [STORAGE_KEYS.ACTIVE_PROFILE_ID]: 'prof-1',
    [STORAGE_KEYS.DAILY_STATS]: {
      '2026-12-10': {
        date: '2026-12-10',
        totalFocusMinutes: 50,
        completedFocusMinutes: 50,
        completedSessions: 2,
        abandonedSessions: 0,
        coinsEarned: 75,
        xpEarned: 250,
      },
    },
    [STORAGE_KEYS.SETTINGS]: {
      soundEnabled: false,
      notificationsEnabled: true,
      language: 'vi',
      chimeEnabled: true,
      themeMode: 'dark',
    },
    [STORAGE_KEYS.CIVILIZATION]: createInitialCivilizationState(),
    [STORAGE_KEYS.QUESTS]: {
      schemaVersion: 2,
      salt: 'seed-1',
      dailyPeriodKey: '2026-12-10',
      weeklyPeriodKey: '2026-W50',
      dailyQuests: [],
      weeklyQuests: [],
    },
    [STORAGE_KEYS.AWARDS]: {
      schemaVersion: 1,
      unlocked: {},
      seen: {},
      counters: {
        sessionsCompleted: 2,
        buildingsBuilt: 0,
        villagersRecruited: 0,
        perfectDays: 0,
        longestStreakDays: 1,
      },
    },
    [STORAGE_KEYS.SKY_CLOCK]: {
      mode: 'day',
      phase: 0.25,
      updatedAt: 1000,
      ownerHeartbeatAt: 1000,
      ownerId: 'tab-1',
    },
    [STORAGE_KEYS.TUTORIAL]: {
      v: 1,
      status: 'done',
      mode: 'onboarding',
      stepId: 'c4_awards_settings',
      updatedAt: 3000,
    },
    // Transient/derived/internal keys (must NOT be exported)
    [STORAGE_KEYS.CURRENT_SESSION]: { id: 'sess-1', status: 'RUNNING' },
    [STORAGE_KEYS.SESSION_MARKER]: 'sess-1',
    [STORAGE_KEYS.MUSIC_STATE]: { isPlaying: true },
    [STORAGE_KEYS.MUSIC_CATALOG_CACHE]: { fetchedAt: 123, tracks: [] },
    [STORAGE_KEYS.BUILD_DRAFT]: { pending: [] },
    [STORAGE_KEYS.CIVILIZATION_BACKUP]: { corruptedAt: 123 },
    [STORAGE_KEYS.PRE_IMPORT_BACKUP]: { savedAt: 'old', data: {} },
  };
}

test('P8.18 Part B: round-trip export -> import preserves allowlisted keys and skips transient keys', async () => {
  const sourceAdapter = new MemoryStorageAdapter();
  const sourceState = buildFullValidState();
  await sourceAdapter.setMultiple(sourceState);
  const sourceStorage = new StorageManager(sourceAdapter);

  let clearedAlarms = false;
  let clearedDnr = false;
  let reinitCount = 0;

  const sourceCoord = new BackupCoordinator(sourceStorage, {
    getAppVersion: () => '1.0.0-beta.1',
    onPostRestoreReinit: async () => undefined,
  });

  const exported = await sourceCoord.exportSave(new Date('2026-12-19T12:34:00Z'));
  assert.match(exported.filename, /^focusquest-save-\d{8}-\d{4}\.json$/);
  for (const excluded of EXCLUDED_STORAGE_KEYS) {
    assert.equal(exported.exportedKeys.includes(excluded), false, `Must skip ${excluded}`);
  }
  const parsedEnvelope = JSON.parse(exported.json) as {
    app: string;
    format: number;
    schemaVersion: number;
    civilizationSchemaVersion: number;
    data: Record<string, unknown>;
    checksum: string;
  };
  assert.equal(parsedEnvelope.app, BACKUP_APP_ID);
  assert.equal(parsedEnvelope.format, BACKUP_FORMAT_VERSION);
  assert.equal(parsedEnvelope.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(parsedEnvelope.civilizationSchemaVersion, CURRENT_CIVILIZATION_SCHEMA_VERSION);
  assert.match(parsedEnvelope.checksum, /^[a-f0-9]{64}$/);

  const targetAdapter = new MemoryStorageAdapter();
  await targetAdapter.setMultiple({
    [STORAGE_KEYS.SCHEMA_VERSION]: CURRENT_SCHEMA_VERSION,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 5, totalXP: 10, level: 1 },
    [STORAGE_KEYS.BUILD_DRAFT]: { stale: true },
  });
  const targetStorage = new StorageManager(targetAdapter);
  const targetCoord = new BackupCoordinator(targetStorage, {
    getAppVersion: () => '1.0.0-beta.1',
    alarms: { clearAll: async () => { clearedAlarms = true; return true; } },
    blocking: { clearBlockingRules: async () => { clearedDnr = true; } },
    onPostRestoreReinit: async () => { reinitCount += 1; },
  });

  const imported = await targetCoord.importSave(exported.json);
  assert.equal(imported.hasUndoSnapshot, true);
  assert.equal(clearedAlarms, true);
  assert.equal(clearedDnr, true);
  assert.equal(reinitCount, 1);

  assert.deepEqual(await targetAdapter.get(STORAGE_KEYS.ECONOMY), sourceState[STORAGE_KEYS.ECONOMY]);
  assert.deepEqual(await targetAdapter.get(STORAGE_KEYS.PROFILES), sourceState[STORAGE_KEYS.PROFILES]);
  assert.deepEqual(await targetAdapter.get(STORAGE_KEYS.ACTIVE_PROFILE_ID), 'prof-1');
  assert.deepEqual(await targetAdapter.get(STORAGE_KEYS.SETTINGS), sourceState[STORAGE_KEYS.SETTINGS]);
  assert.deepEqual(await targetAdapter.get(STORAGE_KEYS.DAILY_STATS), sourceState[STORAGE_KEYS.DAILY_STATS]);
  assert.equal(await targetAdapter.get(STORAGE_KEYS.BUILD_DRAFT), undefined);

  // Verify no keys outside allowlist (+ internal single-slot undo) were written
  for (const excluded of EXCLUDED_STORAGE_KEYS) {
    if (excluded === STORAGE_KEYS.PRE_IMPORT_BACKUP) continue;
    assert.equal(await targetAdapter.get(excluded), undefined);
  }

  // Undo restores previous save and clears the single-slot undo key (one-time undo)
  await targetCoord.undoImportSave();
  assert.deepEqual(await targetAdapter.get(STORAGE_KEYS.ECONOMY), {
    focusCoins: 5,
    totalXP: 10,
    level: 1,
  });
  assert.equal(await targetAdapter.get(STORAGE_KEYS.PRE_IMPORT_BACKUP), undefined);

  await assert.rejects(
    () => targetCoord.undoImportSave(),
    (err: unknown) => err instanceof AppError && err.code === 'BACKUP_NO_UNDO_AVAILABLE'
  );
});

test('P8.18 Part B: rejects corrupt JSON, bad checksum, wrong app, oversize, and future schemas', async () => {
  await assert.rejects(
    () => validateAndPrepareBackupImport('{broken json'),
    (err: unknown) => err instanceof AppError && err.code === 'BACKUP_INVALID_FILE'
  );

  const validEnv = await createBackupEnvelope(buildFullValidState(), '1.0.0-beta.1');
  const tampered = {
    ...validEnv,
    data: { ...validEnv.data, [STORAGE_KEYS.ECONOMY]: { focusCoins: 999999, totalXP: 0, level: 1 } },
  };
  await assert.rejects(
    () => validateAndPrepareBackupImport(JSON.stringify(tampered)),
    (err: unknown) => err instanceof AppError && err.code === 'BACKUP_CHECKSUM_MISMATCH'
  );

  const wrongApp = { ...validEnv, app: 'other-app' };
  await assert.rejects(
    () => validateAndPrepareBackupImport(JSON.stringify(wrongApp)),
    (err: unknown) => err instanceof AppError && err.code === 'BACKUP_INVALID_FILE'
  );

  const oversize = JSON.stringify({ ...validEnv, pad: 'x'.repeat(MAX_BACKUP_FILE_BYTES + 100) });
  await assert.rejects(
    () => validateAndPrepareBackupImport(oversize),
    (err: unknown) => err instanceof AppError && err.code === 'BACKUP_FILE_TOO_LARGE'
  );

  const futureSchema = { ...validEnv, schemaVersion: CURRENT_SCHEMA_VERSION + 1 };
  await assert.rejects(
    () => validateAndPrepareBackupImport(JSON.stringify(futureSchema)),
    (err: unknown) => err instanceof AppError && err.code === 'BACKUP_UNSUPPORTED_VERSION'
  );

  const futureCivData = {
    ...validEnv.data,
    [STORAGE_KEYS.CIVILIZATION]: {
      ...createInitialCivilizationState(),
      schemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION + 1,
    },
  };
  const futureCiv = {
    ...validEnv,
    civilizationSchemaVersion: CURRENT_CIVILIZATION_SCHEMA_VERSION + 1,
    data: futureCivData,
    checksum: await computeBackupDataChecksum(futureCivData),
  };
  await assert.rejects(
    () => validateAndPrepareBackupImport(JSON.stringify(futureCiv)),
    (err: unknown) => err instanceof AppError && err.code === 'BACKUP_UNSUPPORTED_VERSION'
  );
});

test('P8.18 Part B: blocks prototype pollution, negative coins, oversized arrays, and ignores unknown keys', async () => {
  const protoPayload = `{"app":"focus-quest","format":1,"schemaVersion":14,"civilizationSchemaVersion":null,"data":{"__proto__":{"polluted":true}},"checksum":"${'0'.repeat(64)}"}`;
  await assert.rejects(
    () => validateAndPrepareBackupImport(protoPayload),
    (err: unknown) => err instanceof AppError && err.code === 'BACKUP_INVALID_FILE'
  );

  const negCoinsData = {
    [STORAGE_KEYS.SCHEMA_VERSION]: CURRENT_SCHEMA_VERSION,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: -50, totalXP: 10, level: 1 },
  };
  const negCoinsEnv = {
    app: BACKUP_APP_ID,
    format: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion: '1.0.0-beta.1',
    schemaVersion: CURRENT_SCHEMA_VERSION,
    civilizationSchemaVersion: null,
    data: negCoinsData,
    checksum: await computeBackupDataChecksum(negCoinsData),
  };
  await assert.rejects(
    () => validateAndPrepareBackupImport(JSON.stringify(negCoinsEnv)),
    (err: unknown) => err instanceof AppError && err.code === 'BACKUP_INVALID_FILE'
  );

  const unknownKeyData = {
    [STORAGE_KEYS.SCHEMA_VERSION]: CURRENT_SCHEMA_VERSION,
    [STORAGE_KEYS.ECONOMY]: { focusCoins: 20, totalXP: 30, level: 1 },
    fq_evil_extra: { bad: true },
  };
  const unknownKeyEnv = {
    app: BACKUP_APP_ID,
    format: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion: '1.0.0-beta.1',
    schemaVersion: CURRENT_SCHEMA_VERSION,
    civilizationSchemaVersion: null,
    data: unknownKeyData,
    checksum: await computeBackupDataChecksum(unknownKeyData),
  };
  const prepared = await validateAndPrepareBackupImport(JSON.stringify(unknownKeyEnv));
  assert.equal('fq_evil_extra' in prepared.data, false);
  assert.equal(prepared.tutorialAutoCompleted, true);
  assert.equal(
    (prepared.data[STORAGE_KEYS.TUTORIAL] as { status: string }).status,
    'done'
  );

  // Huge array rejected
  const hugeArrayPayload = JSON.stringify({
    app: BACKUP_APP_ID,
    format: BACKUP_FORMAT_VERSION,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    civilizationSchemaVersion: null,
    data: { arr: new Array(10_001).fill(1) },
    checksum: '0'.repeat(64),
  });
  await assert.rejects(
    () => validateAndPrepareBackupImport(hugeArrayPayload),
    (err: unknown) => err instanceof AppError && err.code === 'BACKUP_INVALID_FILE'
  );
});

test('P8.18 Part B: migrates legacy v10..v13 backups in memory and preserves state on active session or mid-write failure', async () => {
  for (const legacyVersion of [10, 11, 12, 13]) {
    const legacyData: Record<string, unknown> = {
      [STORAGE_KEYS.SCHEMA_VERSION]: legacyVersion,
      [STORAGE_KEYS.ECONOMY]: { focusCoins: 42, totalXP: 100, level: 2 },
      [STORAGE_KEYS.CIVILIZATION]: {
        ...createInitialCivilizationState(),
        schemaVersion: legacyVersion - 5,
      },
    };
    const env = {
      app: BACKUP_APP_ID,
      format: BACKUP_FORMAT_VERSION,
      exportedAt: new Date().toISOString(),
      appVersion: '0.9.0',
      schemaVersion: legacyVersion,
      civilizationSchemaVersion: legacyVersion - 5,
      data: legacyData,
      checksum: await computeBackupDataChecksum(legacyData),
    };
    const prepared = await validateAndPrepareBackupImport(JSON.stringify(env));
    assert.equal(prepared.migratedFromVersion, legacyVersion);
    assert.equal(prepared.currentSchemaVersion, CURRENT_SCHEMA_VERSION);
    assert.equal(
      (prepared.data[STORAGE_KEYS.ECONOMY] as { focusCoins: number }).focusCoins,
      42
    );
  }

  // Active session blocks import
  const activeAdapter = new MemoryStorageAdapter();
  await activeAdapter.set(STORAGE_KEYS.CURRENT_SESSION, {
    id: 's-1',
    status: 'RUNNING',
    mode: 'COUNTDOWN',
  });
  await activeAdapter.set(STORAGE_KEYS.ECONOMY, { focusCoins: 10, totalXP: 10, level: 1 });
  const activeCoord = new BackupCoordinator(new StorageManager(activeAdapter), {
    getAppVersion: () => '1.0.0-beta.1',
    onPostRestoreReinit: async () => undefined,
  });
  const validJson = JSON.stringify(await createBackupEnvelope(buildFullValidState(), '1.0.0-beta.1'));
  await assert.rejects(
    () => activeCoord.importSave(validJson),
    (err: unknown) => err instanceof AppError && err.code === 'BACKUP_SESSION_ACTIVE'
  );
  assert.deepEqual(await activeAdapter.get(STORAGE_KEYS.ECONOMY), {
    focusCoins: 10,
    totalXP: 10,
    level: 1,
  });

  // Mid-write setMultiple failure leaves existing storage completely intact
  const inner = new MemoryStorageAdapter();
  await inner.set(STORAGE_KEYS.ECONOMY, { focusCoins: 77, totalXP: 77, level: 2 });
  const failingAdapter = {
    get: inner.get.bind(inner),
    getMultiple: inner.getMultiple.bind(inner),
    set: inner.set.bind(inner),
    setMultiple: async () => {
      throw new Error('QUOTA_BYTES quota exceeded');
    },
    remove: inner.remove.bind(inner),
    clear: inner.clear.bind(inner),
  };
  const failingCoord = new BackupCoordinator(new StorageManager(failingAdapter), {
    getAppVersion: () => '1.0.0-beta.1',
    onPostRestoreReinit: async () => undefined,
  });
  await assert.rejects(
    () => failingCoord.importSave(validJson),
    (err: unknown) => err instanceof AppError && err.code === 'BACKUP_WRITE_FAILED'
  );
  assert.deepEqual(await inner.get(STORAGE_KEYS.ECONOMY), {
    focusCoins: 77,
    totalXP: 77,
    level: 2,
  });
});

test('P8.18 Part B: strict senderGuard allows only own extension pages and rejects web/external callers', () => {
  const id = 'abcdefghijklmnopabcdefghijklmnop';
  assert.equal(
    isStrictExtensionPageSender(
      { id, origin: `chrome-extension://${id}`, url: `chrome-extension://${id}/backup.html` },
      id
    ),
    true
  );
  assert.equal(
    isStrictExtensionPageSender(
      { id: 'otherextotherextotherextotherext', origin: 'chrome-extension://other', url: 'chrome-extension://other/x.html' },
      id
    ),
    false
  );
  assert.equal(
    isStrictExtensionPageSender(
      { id, origin: 'https://evil.example', url: 'https://evil.example/' },
      id
    ),
    false
  );
  assert.equal(isStrictExtensionPageSender(undefined, id), false);
  assert.equal(isStrictExtensionPageSender({ id, url: `chrome-extension://${id}/backup.html` }, undefined), false);
});

test('P8.18 Part B: EXPORTABLE_STORAGE_KEYS and EXCLUDED_STORAGE_KEYS are disjoint', () => {
  const exportSet = new Set<string>(EXPORTABLE_STORAGE_KEYS);
  for (const key of EXCLUDED_STORAGE_KEYS) {
    assert.equal(exportSet.has(key), false);
  }
});
