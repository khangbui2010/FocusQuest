import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PATH_ERA_SPRITESHEET_HOOKS,
  PATH_VISUAL_ERAS,
} from '../../src/ui/components/civilization/pathSprites.ts';
import {
  getCachedPathEraSheets,
  loadOptionalPathEraSheet,
  resetPathEraSheetLoaderCacheForTests,
} from '../../src/ui/components/civilization/pathBitmapRenderer.ts';
import {
  ALL_VILLAGER_ROLES,
  VILLAGER_ROLES,
  VILLAGER_VISUAL_REGISTRY,
} from '../../src/ui/components/civilization/spriteRegistry.ts';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');
const PUBLIC_DIR = path.join(ROOT, 'public');
const DIST_DIR = path.join(ROOT, 'dist');

function listSourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  const walk = (current: string) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (/\.(ts|tsx|html|json)$/.test(entry.name)) {
        results.push(fullPath);
      }
    }
  };
  walk(dir);
  return results;
}

function collectStaticAssetUrls(): Set<string> {
  const urls = new Set<string>();
  const filesToScan = [
    ...listSourceFiles(SRC_DIR),
    path.join(ROOT, 'index.html'),
    path.join(PUBLIC_DIR, 'blocked.html'),
    path.join(PUBLIC_DIR, 'offscreen.html'),
  ].filter((p) => fs.existsSync(p));

  const literalAssetRegex = /['"`](\/?assets\/[^'"`${}\s*]+)['"`]/g;
  for (const filePath of filesToScan) {
    const content = fs.readFileSync(filePath, 'utf-8');
    let match: RegExpExecArray | null;
    while ((match = literalAssetRegex.exec(content)) !== null) {
      const raw = match[1].replace(/^\/+/, '');
      // Skip partial prefixes ending in '/' or regex fragments
      if (!raw || raw.endsWith('/')) continue;
      if (path.extname(raw)) {
        urls.add(raw);
      }
    }
  }

  // Expand runtime villager spritesheet registry + Stone Age base template `/assets/sprites/villagers/${role}.png`
  for (const role of VILLAGER_ROLES) {
    urls.add(`assets/sprites/villagers/${role}.png`);
  }
  for (const eraMap of Object.values(VILLAGER_VISUAL_REGISTRY)) {
    if (!eraMap) continue;
    for (const spec of Object.values(eraMap)) {
      if (spec?.sheetUrl) {
        urls.add(spec.sheetUrl.replace(/^\/+/, ''));
      }
    }
  }
  assert.ok(ALL_VILLAGER_ROLES.length >= VILLAGER_ROLES.length);

  // Include manifest.json icons & default_icon paths
  const manifestPath = path.join(PUBLIC_DIR, 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as {
      icons?: Record<string, string>;
      action?: { default_icon?: Record<string, string> };
    };
    for (const iconPath of Object.values(manifest.icons ?? {})) {
      urls.add(iconPath.replace(/^\/+/, ''));
    }
    for (const iconPath of Object.values(manifest.action?.default_icon ?? {})) {
      urls.add(iconPath.replace(/^\/+/, ''));
    }
  }

  return urls;
}

test('QA-001 Asset Gate: every static sprite & asset referenced by source/manifest exists in dist/ unless explicitly fallback-only', () => {
  assert.ok(
    fs.existsSync(DIST_DIR),
    'dist/ must exist before running asset gate (run npm run build first)'
  );

  const fallbackOnlyUnauthoredPaths = new Set(
    Object.values(PATH_ERA_SPRITESHEET_HOOKS)
      .filter((hook) => !hook.hasAuthoredSheet)
      .map((hook) => hook.assetPath.replace(/^\/+/, ''))
  );

  const referencedAssets = collectStaticAssetUrls();
  assert.ok(referencedAssets.size > 0, 'Expected non-empty asset reference scan');

  const missingInPublic: string[] = [];
  const missingInDist: string[] = [];

  for (const relAsset of referencedAssets) {
    if (fallbackOnlyUnauthoredPaths.has(relAsset)) {
      continue;
    }
    const publicFile = path.join(PUBLIC_DIR, relAsset);
    const distFile = path.join(DIST_DIR, relAsset);

    if (!fs.existsSync(publicFile) || fs.statSync(publicFile).size === 0) {
      missingInPublic.push(relAsset);
    }
    if (!fs.existsSync(distFile) || fs.statSync(distFile).size === 0) {
      missingInDist.push(relAsset);
    }
  }

  assert.deepEqual(
    missingInPublic,
    [],
    `Referenced assets missing or empty in public/: ${missingInPublic.join(', ')}`
  );
  assert.deepEqual(
    missingInDist,
    [],
    `Referenced assets missing or empty in dist/: ${missingInDist.join(', ')}`
  );
});

test('QA-001 Path Loader: unauthored P8.4 hooks make zero Image() requests across all eras; authored failures negative-cache & warn once', async () => {
  resetPathEraSheetLoaderCacheForTests();
  const originalImage = globalThis.Image;
  const originalWarn = console.warn;

  const requestedSrcs: string[] = [];
  const warnings: unknown[][] = [];

  class SpyMockImage {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    decoding = 'auto';
    complete = false;
    naturalWidth = 0;
    naturalHeight = 0;
    private _src = '';

    get src() {
      return this._src;
    }
    set src(value: string) {
      this._src = value;
      requestedSrcs.push(value);
      queueMicrotask(() => {
        this.onerror?.();
      });
    }
  }

  try {
    (globalThis as unknown as { Image: typeof Image }).Image =
      SpyMockImage as unknown as typeof Image;
    console.warn = (...args: unknown[]) => {
      warnings.push(args);
    };

    // 1. Repeated attempts for all 5 current unauthored Era hooks -> ZERO Image requests & ZERO warnings
    for (let pass = 0; pass < 3; pass += 1) {
      const results = await Promise.all(
        PATH_VISUAL_ERAS.map((visualEra) => loadOptionalPathEraSheet(visualEra))
      );
      assert.ok(results.every((r) => r === null));
    }
    assert.equal(requestedSrcs.length, 0);
    assert.equal(warnings.length, 0);
    assert.deepEqual(getCachedPathEraSheets(), {});

    // 2. If an authored sheet hook ever fails in runtime, negative cache prevents repeat Image loads & warns at most once
    const authoredHook = {
      ...PATH_ERA_SPRITESHEET_HOOKS.BRONZE_AGE,
      hasAuthoredSheet: true,
    };
    const first = await loadOptionalPathEraSheet('BRONZE_AGE', authoredHook);
    const second = await loadOptionalPathEraSheet('BRONZE_AGE', authoredHook);
    assert.equal(first, null);
    assert.equal(second, null);
    assert.equal(requestedSrcs.length, 1);
    assert.equal(warnings.length, 1);
  } finally {
    resetPathEraSheetLoaderCacheForTests();
    (globalThis as unknown as { Image: typeof Image }).Image = originalImage;
    console.warn = originalWarn;
  }
});
