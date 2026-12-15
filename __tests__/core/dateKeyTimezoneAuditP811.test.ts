import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getLocalDateKey } from '../../src/core/utils/dateUtils.ts';
import { formatAwardUnlockDate } from '../../src/ui/components/awards/awardFormatting.ts';

const ROOT_DIR = process.cwd();

test('AUD-025: BuildingDetailsModal & awardFormatting use local date keys instead of UTC toISOString().slice(0, 10)', () => {
  const modalSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'src/ui/components/civilization/BuildingDetailsModal.tsx'),
    'utf8'
  );
  assert.ok(modalSrc.includes('getLocalDateKey(building.placedAt)'));
  assert.equal(modalSrc.includes('toISOString().slice(0, 10)'), false);

  const awardFmtSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'src/ui/components/awards/awardFormatting.ts'),
    'utf8'
  );
  assert.ok(awardFmtSrc.includes('getLocalDateKey(timestampMs)'));
  assert.equal(awardFmtSrc.includes('toISOString().slice(0, 10)'), false);
});

test('AUD-025: getLocalDateKey formats local midnight cleanly across timestamps', () => {
  const localMidnight = new Date(2026, 11, 13, 0, 5, 0).getTime();
  assert.equal(getLocalDateKey(localMidnight), '2026-12-13');

  const formatted = formatAwardUnlockDate(localMidnight, 'en');
  assert.ok(formatted.includes('2026') && formatted.includes('13'));
});
