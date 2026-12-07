import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SkyClockController,
  SkyClockStorage,
  SkyClockRecord,
  sanitizeSkyClockRecord,
} from '../../src/core/visuals/skyClock.ts';

function createMemorySkyStorage(initial?: unknown): SkyClockStorage & {
  writes: number;
  raw: unknown;
} {
  let raw: unknown = initial;
  const storage = {
    writes: 0,
    get raw() {
      return raw;
    },
    set raw(val: unknown) {
      raw = val;
    },
    async load(): Promise<unknown> {
      return raw;
    },
    async save(next: SkyClockRecord): Promise<void> {
      storage.writes += 1;
      raw = next;
    },
  };
  return storage;
}

test('P8.1 SkyClock: initializes at morning (0ms) and recovers safely from corrupt records', async () => {
  assert.equal(sanitizeSkyClockRecord(undefined).accumulatedMs, 0);
  assert.equal(sanitizeSkyClockRecord({ accumulatedMs: -999, lastSeenAt: NaN }).accumulatedMs, 0);
  assert.equal(sanitizeSkyClockRecord('corrupt-json').accumulatedMs, 0);

  const storage = createMemorySkyStorage({ accumulatedMs: 'bad', lastSeenAt: null });
  let now = 1_000_000;
  const ctrl = new SkyClockController({
    storage,
    now: () => now,
    isVisible: () => true,
    instanceId: 'popup-a',
  });
  await ctrl.init();
  assert.equal(ctrl.getAccumulatedMs(), 0);
  ctrl.dispose();
});

test('P8.1 SkyClock: counts ONLY while popup is visible, pauses when hidden, and never adds offline close time', async () => {
  const storage = createMemorySkyStorage(undefined);
  let now = 10_000;
  let visible = true;
  const ctrl = new SkyClockController({
    storage,
    now: () => now,
    isVisible: () => visible,
    instanceId: 'popup-a',
  });

  await ctrl.init();
  now += 5_000;
  await ctrl.tick();
  assert.equal(ctrl.getAccumulatedMs(), 5_000);

  // Popup hidden for 2 real hours -> must pause completely
  visible = false;
  await ctrl.handleVisibilityChange();
  assert.equal(ctrl.getAccumulatedMs(), 5_000);

  now += 2 * 60 * 60 * 1000;
  await ctrl.tick();
  assert.equal(ctrl.getAccumulatedMs(), 5_000);

  // Reopen / visible again -> resumes from 5_000ms without adding 2h offline gap
  visible = true;
  await ctrl.handleVisibilityChange();
  assert.equal(ctrl.getAccumulatedMs(), 5_000);

  now += 4_000;
  await ctrl.tick();
  await ctrl.flush(true);
  assert.equal(ctrl.getAccumulatedMs(), 9_000);
  assert.equal((storage.raw as SkyClockRecord).accumulatedMs, 9_000);
  ctrl.dispose();
});

test('P8.1 SkyClock: two concurrently open popups do NOT double-count elapsed time', async () => {
  const storage = createMemorySkyStorage(undefined);
  let now = 50_000;

  const popupA = new SkyClockController({
    storage,
    now: () => now,
    isVisible: () => true,
    instanceId: 'popup-A',
    saveIntervalMs: 1_000,
  });
  const popupB = new SkyClockController({
    storage,
    now: () => now,
    isVisible: () => true,
    instanceId: 'popup-B',
    saveIntervalMs: 1_000,
  });

  await popupA.init();
  await popupB.init();

  // Advance 10 seconds in 1s steps with both popups ticking simultaneously
  for (let i = 0; i < 10; i += 1) {
    now += 1_000;
    await popupA.tick();
    await popupB.tick();
    // Simulate storage sync event propagating to follower
    await popupB.syncFromStorage();
    await popupA.syncFromStorage();
  }

  await popupA.flush(true);
  await popupB.flush(true);

  const stored = storage.raw as SkyClockRecord;
  assert.equal(
    stored.accumulatedMs,
    10_000,
    'Two open popups must advance 1x (10,000ms), never 2x (20,000ms)'
  );
  popupA.dispose();
  popupB.dispose();
});

test('P8.1 MV3 Compliance: background service worker has zero setInterval timers for sky clock', () => {
  const bgIndex = fs.readFileSync(
    path.resolve(import.meta.dirname, '../../src/background/index.ts'),
    'utf8'
  );
  assert.equal(bgIndex.includes('setInterval'), false);
});
