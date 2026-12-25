import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { runSpriteExport, type ManifestEntry } from '../../tools/export-sprites.ts';
import { decodePng, countNonTransparentPixels } from '../../tools/lib/pngCodec.ts';
import {
  UNIFIED_BUILDING_LINES,
  CIVILIZATION_ERAS,
  ERA_CONFIG_TABLE,
} from '../../src/core/civilization/index.ts';
import { ALL_AWARDS_CATALOG } from '../../src/core/awards/awardsCatalog.ts';
import {
  PLACEHOLDER_BUILDING_SKINS,
  VILLAGER_ANIMATIONS,
  VILLAGER_ROLES_BY_ERA,
  getAllBuildingSpritesForLine,
} from '../../tools/lib/registryBridge.ts';

const ROOT_DIR = process.cwd();
const EXPORTS_DIR = path.join(ROOT_DIR, 'exports');

test('ART-1 sprite exporter runs deterministically, matches live registries, and outputs valid non-empty PNGs + ZIP', () => {
  const summary = runSpriteExport();

  // 1. Live registry parity checks (zero hardcoded expectations)
  const expectedBandCount = UNIFIED_BUILDING_LINES.reduce(
    (acc, line) => acc + getAllBuildingSpritesForLine(line.id).length,
    0
  );
  const expectedVillagerRoles = CIVILIZATION_ERAS.reduce(
    (acc, era) => acc + (VILLAGER_ROLES_BY_ERA[era]?.length ?? 0),
    0
  );
  const framesPerRole = Object.values(VILLAGER_ANIMATIONS).reduce((acc, cfg) => acc + cfg.frames, 0);

  assert.equal(summary.zeroPixelCount, 0, 'All exported sprites must have > 0 non-transparent pixels');
  assert.equal(summary.placeholderCount, PLACEHOLDER_BUILDING_SKINS.length);
  assert.equal(summary.awardCount, ALL_AWARDS_CATALOG.length);
  assert.equal(summary.villagerRoleCount, expectedVillagerRoles);
  assert.equal(summary.villagerFrameCount, expectedVillagerRoles * framesPerRole);

  // 2. Verify manifest.json & MANIFEST.md exist and align with summary
  const manifestJsonPath = path.join(EXPORTS_DIR, 'sprites', 'manifest.json');
  const manifestMdPath = path.join(EXPORTS_DIR, 'sprites', 'MANIFEST.md');
  assert.ok(fs.existsSync(manifestJsonPath), 'manifest.json must exist');
  assert.ok(fs.existsSync(manifestMdPath), 'MANIFEST.md must exist');

  const parsed = JSON.parse(fs.readFileSync(manifestJsonPath, 'utf8')) as {
    summary: {
      totalManifestEntries: number;
      totalExportedPngs: number;
      contactSheets: string[];
    };
    entries: ManifestEntry[];
  };

  assert.equal(parsed.entries.length, summary.totalManifestEntries);
  assert.equal(parsed.summary.totalExportedPngs, summary.totalExportedPngs);

  const buildingEntries = parsed.entries.filter((e) => e.group === 'building');
  assert.equal(buildingEntries.length, expectedBandCount);
  assert.equal(
    buildingEntries.filter((e) => e.status === 'missing').length,
    0,
    'Every building band slot should render either final art or fallback placeholder'
  );
  assert.equal(
    parsed.entries.filter((e) => e.group === 'placeholder').length,
    PLACEHOLDER_BUILDING_SKINS.length
  );
  assert.equal(
    parsed.entries.filter((e) => e.group === 'award_icon').length,
    ALL_AWARDS_CATALOG.length
  );
  assert.equal(
    parsed.entries.filter((e) => e.group === 'extension_icon').length,
    5,
    'Extension icons should include 16, 32, 48, 128 PNGs + rasterized SVG'
  );

  // Check implemented Era building sheets exist
  for (const era of CIVILIZATION_ERAS) {
    if (!ERA_CONFIG_TABLE[era]?.implemented) continue;
    const slug = era.replace(/_AGE$/, '').toLowerCase();
    assert.ok(
      summary.sheetFiles.includes(`sheets/buildings_${slug}.png`),
      `Expected contact sheet for implemented Era ${era}`
    );
    assert.ok(
      summary.sheetFiles.includes(`sheets/villagers_${slug}.png`),
      `Expected villager contact sheet for implemented Era ${era}`
    );
  }
  assert.ok(summary.sheetFiles.includes('sheets/terrain_decor.png'));
  assert.ok(summary.sheetFiles.includes('sheets/icons.png'));
  assert.ok(summary.sheetFiles.includes('sheets/ALL_overview.png'));
  assert.ok(summary.sheetFiles.includes('sheets/construction_generated.png'));
  assert.equal(summary.constructionManualFrames, 100);
  assert.equal(summary.constructionGeneratedBands, expectedBandCount - 1);
  assert.ok(summary.constructionGeneratedFrames > 0);
  assert.equal(
    parsed.entries.filter((e) => e.group === 'building_construction_generated').length,
    summary.constructionGeneratedFrames
  );

  // 3. Validate every exported 1x PNG, x4/ PNG, and contact sheet on disk
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const entry of parsed.entries) {
    const abs1x = path.join(EXPORTS_DIR, entry.exportFile);
    const abs4x = path.join(EXPORTS_DIR, entry.exportFile4x);
    assert.ok(fs.existsSync(abs1x), `Missing 1x sprite: ${entry.exportFile}`);
    assert.ok(fs.existsSync(abs4x), `Missing 4x sprite: ${entry.exportFile4x}`);

    const buf1x = fs.readFileSync(abs1x);
    const buf4x = fs.readFileSync(abs4x);
    assert.ok(buf1x.subarray(0, 8).equals(pngSig), `Invalid PNG signature: ${entry.exportFile}`);
    assert.ok(buf4x.subarray(0, 8).equals(pngSig), `Invalid PNG signature: ${entry.exportFile4x}`);

    const img1x = decodePng(buf1x);
    const img4x = decodePng(buf4x);
    assert.equal(img1x.width, entry.widthPx);
    assert.equal(img1x.height, entry.heightPx);
    assert.equal(img4x.width, entry.widthPx * 4);
    assert.equal(img4x.height, entry.heightPx * 4);
    assert.ok(countNonTransparentPixels(img1x) > 0, `Empty pixels in ${entry.exportFile}`);
    assert.ok(countNonTransparentPixels(img4x) > 0, `Empty pixels in ${entry.exportFile4x}`);
  }

  for (const sheetRel of summary.sheetFiles) {
    const absSheet = path.join(EXPORTS_DIR, sheetRel);
    assert.ok(fs.existsSync(absSheet), `Missing contact sheet: ${sheetRel}`);
    const sheetBuf = fs.readFileSync(absSheet);
    assert.ok(sheetBuf.subarray(0, 8).equals(pngSig));
    const sheetImg = decodePng(sheetBuf);
    assert.ok(sheetImg.width > 100 && sheetImg.height > 100, `Unexpected sheet size for ${sheetRel}`);
  }

  // 4. Verify ZIP archive validity
  assert.ok(fs.existsSync(summary.zipPath), 'focusquest_sprites.zip must exist');
  assert.ok(summary.zipBytes > 500_000, `ZIP size too small (${summary.zipBytes})`);
  assert.equal(
    summary.zipEntryCount,
    summary.totalExportedPngs + summary.sheetFiles.length + 3,
    'ZIP should pack all 1x/x4 PNGs + sheets + README.md + manifest.json + MANIFEST.md'
  );
  const zipHead = fs.readFileSync(summary.zipPath).subarray(0, 4);
  assert.deepEqual([...zipHead], [0x50, 0x4b, 0x03, 0x04], 'ZIP must have PK local file header signature');
});
