import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { ProfileManager } from '../../src/core/profiles/profileManager.ts';
import {
  MockAlarmsAdapter,
  MockBadgeAdapter,
  MockDNRAdapter,
  MockNotificationsAdapter,
} from '../mocks/chromeMock.ts';
import { IOffscreenAdapter } from '../../src/chrome/offscreenAdapter.ts';
import { BlockingCoordinator } from '../../src/background/blockingCoordinator.ts';
import { SessionCoordinator } from '../../src/background/sessionCoordinator.ts';
import { MessageHandler } from '../../src/background/messageHandler.ts';
import { MusicCoordinator } from '../../src/background/musicCoordinator.ts';
import { isTrustedExtensionSender } from '../../src/chrome/senderGuard.ts';

function createAuditHarness() {
  const adapter = new MemoryStorageAdapter();
  const storage = new StorageManager(adapter);
  const profileManager = new ProfileManager(storage);
  const alarms = new MockAlarmsAdapter();
  const notifications = new MockNotificationsAdapter();
  const badge = new MockBadgeAdapter();
  const dnr = new MockDNRAdapter();
  const blocking = new BlockingCoordinator(dnr);
  const offscreen: IOffscreenAdapter = {
    hasDocument: async () => false,
    ensureDocument: async () => undefined,
    closeDocument: async () => undefined,
    sendCommand: async () => null,
  };
  const musicCoordinator = new MusicCoordinator(storage, offscreen, []);
  const sessionCoordinator = new SessionCoordinator(
    storage,
    profileManager,
    alarms,
    notifications,
    badge,
    blocking
  );
  const handler = new MessageHandler(
    sessionCoordinator,
    profileManager,
    storage,
    undefined,
    musicCoordinator
  );
  return { handler, profileManager };
}

test('AUD-002: MessageHandler rejects non-string profile/domain/session/music fields with validation errorCode (not TypeError)', async () => {
  const { handler, profileManager } = createAuditHarness();
  const p = await profileManager.createProfile('Audit Profile', ['example.com']);

  // CREATE_PROFILE with numeric name must return MISSING_CREATE_PROFILE_NAME, not ACTION_FAILED/TypeError
  const rCreateNum = await handler.handleMessage({
    action: 'CREATE_PROFILE',
    payload: { name: 123 as unknown as string },
  });
  assert.equal(rCreateNum.success, false);
  assert.equal(rCreateNum.errorCode, 'MISSING_CREATE_PROFILE_NAME');

  // CREATE_PROFILE with non-array initialDomains must return PROFILE_CREATE_INVALID_DOMAIN (not iterate string chars)
  const rCreateStrDomains = await handler.handleMessage({
    action: 'CREATE_PROFILE',
    payload: { name: 'Bad Domains', initialDomains: 'github.com' as unknown as string[] },
  });
  assert.equal(rCreateStrDomains.success, false);
  assert.equal(rCreateStrDomains.errorCode, 'PROFILE_CREATE_INVALID_DOMAIN');

  // RENAME_PROFILE with numeric newName must return MISSING_RENAME_PROFILE_FIELDS, not TypeError
  const rRenameNum = await handler.handleMessage({
    action: 'RENAME_PROFILE',
    payload: { profileId: p.id, newName: 456 as unknown as string },
  });
  assert.equal(rRenameNum.success, false);
  assert.equal(rRenameNum.errorCode, 'MISSING_RENAME_PROFILE_FIELDS');

  // SWITCH_PROFILE with non-string profileId must return MISSING_PROFILE_ID
  const rSwitchNum = await handler.handleMessage({
    action: 'SWITCH_PROFILE',
    payload: { profileId: 123 as unknown as string },
  });
  assert.equal(rSwitchNum.success, false);
  assert.equal(rSwitchNum.errorCode, 'MISSING_PROFILE_ID');

  // DELETE_PROFILE with non-string replacementActiveProfileId must return PROFILE_REPLACEMENT_NOT_FOUND
  const rDeleteBadRepl = await handler.handleMessage({
    action: 'DELETE_PROFILE',
    payload: { profileId: p.id, replacementActiveProfileId: 123 as unknown as string },
  });
  assert.equal(rDeleteBadRepl.success, false);
  assert.equal(rDeleteBadRepl.errorCode, 'PROFILE_REPLACEMENT_NOT_FOUND');

  // ADD_DOMAIN & REMOVE_DOMAIN with non-string fields must return MISSING_DOMAIN_FIELDS
  const rAddBad = await handler.handleMessage({
    action: 'ADD_DOMAIN',
    payload: { profileId: p.id, domainPattern: { bad: true } as unknown as string },
  });
  assert.equal(rAddBad.success, false);
  assert.equal(rAddBad.errorCode, 'MISSING_DOMAIN_FIELDS');

  const rRemoveBad = await handler.handleMessage({
    action: 'REMOVE_DOMAIN',
    payload: { profileId: 99 as unknown as string, domainPattern: 'example.com' },
  });
  assert.equal(rRemoveBad.success, false);
  assert.equal(rRemoveBad.errorCode, 'MISSING_DOMAIN_FIELDS');

  // START_SESSION with non-string profileId must return MISSING_START_SESSION_FIELDS
  const rStartBadProfile = await handler.handleMessage({
    action: 'START_SESSION',
    payload: { mode: 'COUNTDOWN', targetMinutes: 25, profileId: 123 as unknown as string },
  });
  assert.equal(rStartBadProfile.success, false);
  assert.equal(rStartBadProfile.errorCode, 'MISSING_START_SESSION_FIELDS');

  // START_SESSION with non-object pomodoroConfig must return INVALID_MESSAGE_FORMAT
  const rStartBadPomo = await handler.handleMessage({
    action: 'START_SESSION',
    payload: {
      mode: 'POMODORO_COUNTDOWN',
      targetMinutes: 25,
      profileId: p.id,
      pomodoroConfig: 'bad' as unknown as never,
    },
  });
  assert.equal(rStartBadPomo.success, false);
  assert.equal(rStartBadPomo.errorCode, 'INVALID_MESSAGE_FORMAT');

  // MUSIC_PLAY with non-object payload or non-string trackId must return INVALID_MESSAGE_FORMAT
  const rMusicBadPayload = await handler.handleMessage({
    action: 'MUSIC_PLAY',
    payload: 'not-an-object' as unknown as never,
  });
  assert.equal(rMusicBadPayload.success, false);
  assert.equal(rMusicBadPayload.errorCode, 'INVALID_MESSAGE_FORMAT');

  const rMusicBadTrackId = await handler.handleMessage({
    action: 'MUSIC_PLAY',
    payload: { trackId: 123 as unknown as string },
  });
  assert.equal(rMusicBadTrackId.success, false);
  assert.equal(rMusicBadTrackId.errorCode, 'INVALID_MESSAGE_FORMAT');
});

test('AUD-003: isTrustedExtensionSender allows same-extension senders and rejects external extension/origin senders', () => {
  const runtimeId = 'abcdefabcdefabcdefabcdefabcdefab';
  assert.equal(
    isTrustedExtensionSender(
      { id: runtimeId, origin: `chrome-extension://${runtimeId}`, url: `chrome-extension://${runtimeId}/index.html` },
      runtimeId
    ),
    true
  );
  assert.equal(isTrustedExtensionSender({ id: runtimeId }, runtimeId), true);
  assert.equal(isTrustedExtensionSender(undefined, runtimeId), true);
  assert.equal(isTrustedExtensionSender({ id: 'other-extension-id' }, runtimeId), false);
  assert.equal(isTrustedExtensionSender({ origin: 'https://evil.example' }, runtimeId), false);
  assert.equal(
    isTrustedExtensionSender({ id: runtimeId, url: 'https://evil.example/page.html' }, runtimeId),
    false
  );
});
