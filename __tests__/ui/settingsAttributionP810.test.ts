import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { SupportedLocale } from '../../src/i18n/types.ts';
import { SettingsModal, getExtensionVersion } from '../../src/ui/components/SettingsModal.tsx';
import { TimerView } from '../../src/ui/components/TimerView.tsx';
import { RewardHelpModal } from '../../src/ui/components/RewardHelpModal.tsx';
import {
  LOFI_BASE_URL,
  MAX_TRACK_ATTRIBUTION_LENGTH,
  isAttributionRequired,
  parseRemoteCatalog,
  sanitizeRemoteAttribution,
} from '../../src/data/musicCatalog.ts';

const ROOT_DIR = path.resolve(import.meta.dirname, '../..');

function renderLocale(locale: SupportedLocale, element: React.ReactElement): string {
  return renderToString(React.createElement(I18nProvider, { locale }, element));
}

test('P8.10 Chặng C: TimerView & RewardHelpModal permanently omit Casual duration efficiency hint and jump buttons', async () => {
  const noopAsync = async () => {};
  for (const locale of ['en', 'vi'] as const) {
    const timerHtml = renderLocale(
      locale,
      React.createElement(TimerView, {
        session: null,
        activeProfile: null,
        activeBonusRate: 0,
        isBonusLoading: false,
        onStartSession: noopAsync,
        onPauseSession: noopAsync,
        onResumeSession: noopAsync,
        onGiveUpSession: noopAsync,
        onFinishStopwatch: noopAsync,
        onResetSession: noopAsync,
        onRefreshSession: noopAsync,
        isLoading: false,
        onOpenProfiles: () => {},
      })
    );
    assert.equal(timerHtml.includes('data-testid="duration-efficiency-hint"'), false);
    assert.equal(timerHtml.includes('data-testid="efficiency-jump-next-tier-btn"'), false);
    assert.equal(timerHtml.includes('data-testid="duration-preset-chips"'), false);
    assert.equal(/\bcasual\b/i.test(timerHtml.replace(/<[^>]+>/g, ' ')), false);

    const helpHtml = renderLocale(
      locale,
      React.createElement(RewardHelpModal, { isOpen: true, onClose: () => {} })
    );
    const helpText = helpHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    assert.equal(helpHtml.includes('data-testid="help-casual-efficiency-tip"'), false);
    assert.equal(/\bcasual\b/i.test(helpText), false);
    assert.ok(helpText.length > 200, `Expected non-empty RewardHelpModal text for ${locale}`);
    if (locale === 'en') {
      assert.ok(helpText.includes('Reward Formula') && helpText.includes('Base Rate'));
    } else {
      assert.ok(helpText.includes('Công thức') && helpText.includes('Mức Cơ bản'));
    }
  }
});

test('P8.10 Chặng D: SettingsModal displays manifest version with fallback 1.0.0 and package/manifest parity', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8')) as {
    version: string;
  };
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'public/manifest.json'), 'utf8')
  ) as { version: string };
  assert.equal(pkg.version, manifest.version);
  assert.equal(manifest.version, '1.0.0');

  assert.equal(getExtensionVersion(), '1.0.0');

  const globalObj = globalThis as unknown as { chrome?: unknown };
  const prevChrome = globalObj.chrome;
  globalObj.chrome = {
    runtime: {
      getManifest: () => ({ version: '2.4.7' }),
    },
  };

  try {
    assert.equal(getExtensionVersion(), '2.4.7');
    const enHtml = renderLocale(
      'en',
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => {},
        chimeEnabled: true,
        onToggleChime: () => {},
      })
    );
    assert.ok(enHtml.includes('data-testid="settings-version-footer"'));
    assert.ok(enHtml.includes('Focus Quest · Version 2.4.7'));

    const viHtml = renderLocale(
      'vi',
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => {},
        chimeEnabled: true,
        onToggleChime: () => {},
      })
    );
    assert.ok(viHtml.includes('Focus Quest · Phiên bản 2.4.7'));
  } finally {
    if (prevChrome === undefined) {
      Reflect.deleteProperty(globalObj, 'chrome');
    } else {
      globalObj.chrome = prevChrome;
    }
  }
});

test('P8.10 Chặng E: parseRemoteCatalog reads, sanitizes, and preserves remote attribution without skipping tracks', () => {
  const overlongAttribution = `${'Credit line. '.repeat(60)}tail`;
  assert.ok(overlongAttribution.length > MAX_TRACK_ATTRIBUTION_LENGTH);

  const sanitizedLong = sanitizeRemoteAttribution(overlongAttribution);
  assert.ok(sanitizedLong);
  assert.equal(sanitizedLong.length <= MAX_TRACK_ATTRIBUTION_LENGTH, true);
  assert.ok(sanitizedLong.endsWith('…'));

  const parsed = parseRemoteCatalog({
    schemaVersion: 1,
    updatedAt: '2026-12-13',
    tracks: [
      {
        id: 'multiline-by4',
        title: 'Sunset Harbor',
        artist: 'Purrple Cat',
        album: 'Harbor',
        durationSec: 180,
        file: 'sunset-harbor.mp3',
        license: 'CC-BY-4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
        sourceUrl: 'https://purrplecat.com/',
        attribution: 'Line 1\u0007\r\nLine 2\r\n\r\n\r\nLine 3 <script>alert(1)</script>  ',
        modified: false,
      },
      {
        id: 'whitespace-fallback',
        title: 'Blank Attr Track',
        artist: 'Artist A',
        album: 'Vol 1',
        durationSec: 120,
        file: 'blank-attr.mp3',
        license: 'CC-BY-3.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
        sourceUrl: 'https://example.com/a',
        attribution: '   \n\t  ',
        modified: false,
      },
      {
        id: 'nonstr-fallback',
        title: 'Number Attr Track',
        artist: 'Artist B',
        album: 'Vol 2',
        durationSec: 110,
        file: 'number-attr.mp3',
        license: 'CC-BY-SA-3.0',
        licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
        sourceUrl: 'https://example.com/b',
        attribution: 12345 as unknown as string,
        modified: true,
      },
      {
        id: 'long-bysa4',
        title: 'Long Attr Track',
        artist: 'Artist C',
        album: 'Vol 3',
        durationSec: 140,
        file: 'long-attr.mp3',
        license: 'CC-BY-SA-4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
        sourceUrl: 'https://example.com/c',
        attribution: overlongAttribution,
        modified: false,
      },
      {
        id: 'cc0-no-badge',
        title: 'Public Domain Drift',
        artist: 'HoliznaCC0',
        album: 'PD',
        durationSec: 100,
        file: 'pd-drift.mp3',
        license: 'CC0-1.0',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        sourceUrl: 'https://example.com/pd',
        modified: false,
      },
    ],
  });

  // Never skips valid tracks because of remote attribution edge cases
  assert.equal(parsed.skippedCount, 0);
  assert.equal(parsed.tracks.length, 5);

  const t1 = parsed.tracks.find((t) => t.id === 'multiline-by4')!;
  assert.equal(t1.attribution, 'Line 1\nLine 2\n\nLine 3 <script>alert(1)</script>');
  assert.equal(t1.streamUrl, `${LOFI_BASE_URL}sunset-harbor.mp3`);

  const t2 = parsed.tracks.find((t) => t.id === 'whitespace-fallback')!;
  assert.ok(t2.attribution.includes('Blank Attr Track by Artist A'));
  assert.equal(isAttributionRequired(t2.license), true);

  const t3 = parsed.tracks.find((t) => t.id === 'nonstr-fallback')!;
  assert.ok(t3.attribution.includes('Number Attr Track by Artist B'));
  assert.equal(isAttributionRequired(t3.license), true);

  const t4 = parsed.tracks.find((t) => t.id === 'long-bysa4')!;
  assert.equal(t4.attribution.length <= MAX_TRACK_ATTRIBUTION_LENGTH, true);
  assert.ok(t4.attribution.endsWith('…'));
  assert.equal(isAttributionRequired(t4.license), true);

  const t5 = parsed.tracks.find((t) => t.id === 'cc0-no-badge')!;
  assert.equal(isAttributionRequired(t5.license), false);

  // Render SettingsModal Credits and confirm dynamic count, whitespace-pre-line, and XSS escaping
  const creditsHtml = renderLocale(
    'en',
    React.createElement(SettingsModal, {
      isOpen: true,
      onClose: () => {},
      chimeEnabled: true,
      onToggleChime: () => {},
      initialSection: 'credits',
      musicCatalog: parsed.tracks,
    })
  );

  assert.ok(creditsHtml.includes('5 tracks'));
  assert.ok(creditsHtml.includes('whitespace-pre-line'));
  assert.equal(creditsHtml.includes('<script>alert(1)</script>'), false);
  assert.ok(creditsHtml.includes('Line 1\nLine 2\n\nLine 3 &lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.equal(creditsHtml.includes('settings-credits-attribution-text-cc0-no-badge'), false);
});
