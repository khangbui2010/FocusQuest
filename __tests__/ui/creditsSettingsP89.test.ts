import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { PopupShell } from '../../src/App.tsx';
import { SettingsModal } from '../../src/ui/components/SettingsModal.tsx';
import { MusicPlayerSheet } from '../../src/ui/components/MusicPlayerSheet.tsx';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES } from '../../src/i18n/locales/vi.ts';
import { LOFI_ARCHIVE_URL, LOFI_BASE_URL, parseRemoteCatalog } from '../../src/data/musicCatalog.ts';
import { MusicPlayerState, MusicTrack } from '../../src/types/music.ts';

const ROOT_DIR = path.resolve(import.meta.dirname, '../..');

function buildFourteenTrackCatalog(): MusicTrack[] {
  const rawTracks = [
    ...Array.from({ length: 6 }, (_, idx) => ({
      id: `purrple-cat-track-${idx + 1}`,
      title: `Night Meadow ${idx + 1}`,
      artist: 'Purrple Cat',
      album: 'Dreamy Nights',
      durationSec: 150 + idx * 5,
      file: `purrple-cat-track-${idx + 1}.mp3`,
      license: 'CC-BY-4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
      sourceUrl: 'https://purrplecat.com/',
      modified: idx === 5,
    })),
    ...Array.from({ length: 7 }, (_, idx) => ({
      id: `holizna-cc0-track-${idx + 1}`,
      title: `Misty Pines ${idx + 1}`,
      artist: 'HoliznaCC0',
      album: 'Public Domain Lofi',
      durationSec: 120 + idx * 5,
      file: `holizna-cc0-track-${idx + 1}.mp3`,
      license: 'CC0-1.0',
      licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      sourceUrl: 'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi',
      modified: false,
    })),
    {
      id: 'ikkun-barradeen-whisper',
      title: 'whisper',
      artist: 'ikkun (ex. Barradeen)',
      album: 'Free Stock Music',
      durationSec: 66,
      file: 'ikkun-barradeen-whisper.mp3',
      license: 'CC-BY-SA-3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/deed.en_US',
      sourceUrl: 'https://soundcloud.com/ikkunwastaken',
      modified: false,
    },
  ];

  return parseRemoteCatalog({
    schemaVersion: 1,
    updatedAt: '2026-12-12',
    tracks: rawTracks,
  }).tracks;
}

function makeMusicState(catalog: readonly MusicTrack[]): MusicPlayerState {
  return {
    status: 'PLAYING',
    currentTrackId: catalog[0]?.id ?? null,
    positionSec: 32,
    durationSec: catalog[0]?.durationSec ?? null,
    volume: 0.7,
    muted: false,
    shuffle: false,
    repeatMode: 'off',
    shuffledOrder: catalog.map((t) => t.id),
    musicEnabled: true,
    catalogUpdatedAt: '2026-12-12',
    lastUpdatedAt: 1700000000000,
    lastError: null,
    lastErrorCode: null,
  };
}

test('P8.9 SettingsModal Main & Credits Navigation: preserves Chime/Language controls and opens scrollable Credits sub-screen in EN & VI', () => {
  for (const locale of ['en', 'vi'] as const) {
    const mainHtml = renderToString(
      React.createElement(
        I18nProvider,
        { locale },
        React.createElement(SettingsModal, {
          isOpen: true,
          onClose: () => {},
          chimeEnabled: true,
          onToggleChime: () => {},
        })
      )
    );
    assert.ok(mainHtml.includes('data-testid="settings-chime-toggle-btn"'));
    assert.ok(mainHtml.includes('data-testid="settings-lang-en-btn"'));
    assert.ok(mainHtml.includes('data-testid="settings-lang-vi-btn"'));
    assert.ok(mainHtml.includes('data-testid="settings-credits-open-btn"'));
    assert.equal(mainHtml.includes('data-testid="settings-credits-section"'), false);

    const creditsHtml = renderToString(
      React.createElement(
        I18nProvider,
        { locale },
        React.createElement(SettingsModal, {
          isOpen: true,
          onClose: () => {},
          chimeEnabled: true,
          onToggleChime: () => {},
          initialSection: 'credits',
          musicCatalog: [],
          onRefreshCatalog: () => {},
        })
      )
    );
    assert.ok(creditsHtml.includes('max-w-[360px] max-h-[540px]'));
    assert.ok(creditsHtml.includes('data-testid="settings-credits-back-btn"'));
    assert.ok(creditsHtml.includes('data-testid="settings-credits-section"'));
    assert.ok(creditsHtml.includes('overflow-y-auto overflow-x-hidden'));
    assert.ok(creditsHtml.includes('data-testid="settings-credits-art-group"'));
  }
});

test('P8.9 SettingsModal Music Credits: lists all 14 catalog tracks grouped by creator/license with SPDX attribution rules', () => {
  const catalog = buildFourteenTrackCatalog();
  assert.equal(catalog.length, 14);

  const htmlEn = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => {},
        chimeEnabled: true,
        onToggleChime: () => {},
        initialSection: 'credits',
        musicCatalog: catalog,
      })
    )
  );

  assert.ok(htmlEn.includes('14 tracks'));
  for (const track of catalog) {
    assert.ok(htmlEn.includes(`data-testid="settings-credits-track-${track.id}"`));
    assert.ok(htmlEn.includes(track.title));
  }

  // CC-BY-4.0 & CC-BY-SA-3.0 tracks display Attribution Required and full attribution string
  assert.ok(htmlEn.includes('Attribution Required'));
  assert.ok(htmlEn.includes('data-testid="settings-credits-attribution-text-purrple-cat-track-1"'));
  assert.ok(htmlEn.includes('data-testid="settings-credits-attribution-text-ikkun-barradeen-whisper"'));
  assert.ok(htmlEn.includes('Modified'));
  assert.ok(htmlEn.includes('Original'));
  assert.ok(htmlEn.includes('Dreamy Nights'));

  // CC0-1.0 tracks do NOT render Attribution Required text
  assert.equal(
    htmlEn.includes('data-testid="settings-credits-attribution-text-holizna-cc0-track-1"'),
    false
  );

  // Verify CC0-only catalog omits Attribution Required badge completely
  const cc0Only = catalog.filter((t) => t.license === 'CC0-1.0');
  const cc0OnlyHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => {},
        chimeEnabled: true,
        onToggleChime: () => {},
        initialSection: 'credits',
        musicCatalog: cc0Only,
      })
    )
  );
  const musicGroupSlice = cc0OnlyHtml.slice(
    cc0OnlyHtml.indexOf('data-testid="settings-credits-music-group"'),
    cc0OnlyHtml.indexOf('data-testid="settings-credits-ambience-group"')
  );
  assert.ok(musicGroupSlice.includes('7 tracks'));
  assert.ok(musicGroupSlice.includes('CC0-1.0'));
  assert.equal(musicGroupSlice.includes('Attribution Required'), false);
  assert.ok(cc0OnlyHtml.includes('data-testid="settings-credits-ambience-attribution-badge-wind"'));

  // VI rendering check
  const htmlVi = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'vi' },
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => {},
        chimeEnabled: true,
        onToggleChime: () => {},
        initialSection: 'credits',
        musicCatalog: catalog,
      })
    )
  );
  assert.ok(htmlVi.includes('14 bài'));
  assert.ok(htmlVi.includes('Yêu cầu Ghi công'));
  assert.ok(htmlVi.includes('Đã chỉnh sửa'));
  assert.ok(htmlVi.includes('Nguyên bản'));
});

test('P8.9 SettingsModal Empty Catalog Fallback & Pixel Art Credits: handles offline unloaded catalog and renders Kenney CC0 + original pixel art without Tiny Town palette claim', () => {
  for (const locale of ['en', 'vi'] as const) {
    const html = renderToString(
      React.createElement(
        I18nProvider,
        { locale },
        React.createElement(SettingsModal, {
          isOpen: true,
          onClose: () => {},
          chimeEnabled: true,
          onToggleChime: () => {},
          initialSection: 'credits',
          musicCatalog: [],
          onRefreshCatalog: () => {},
        })
      )
    );

    assert.ok(html.includes('data-testid="settings-credits-empty-music"'));
    assert.ok(html.includes('data-testid="settings-credits-archive-link"'));
    assert.ok(html.includes(`href="${LOFI_ARCHIVE_URL}"`));
    assert.ok(html.includes('target="_blank"'));
    assert.ok(html.includes('rel="noopener noreferrer"'));
    assert.ok(html.includes('data-testid="settings-credits-refresh-btn"'));

    // Pixel art & Kenney CC0
    assert.ok(html.includes('Kenney Tiny Town &amp; Tiny Dungeon'));
    assert.ok(html.includes('CC0-1.0'));
    assert.ok(html.includes('href="https://kenney.nl/"'));
    assert.ok(html.includes('href="https://creativecommons.org/publicdomain/zero/1.0/"'));
    assert.equal(/constrained to the tiny town palette|giới hạn bảng màu tiny town/i.test(html), false);
  }
});

test('P8.9 Security Guard: escapes untrusted strings from tracks.json and blocks non-HTTPS sourceUrl/licenseUrl links', () => {
  const maliciousTrack: MusicTrack = {
    id: 'untrusted-track',
    title: '<script>alert(1)</script>',
    artist: '<b>Evil Artist</b>',
    album: '<img src=x onerror=alert(1)>',
    file: 'untrusted.mp3',
    streamUrl: `${LOFI_BASE_URL}untrusted.mp3`,
    durationSec: 90,
    license: 'CC-BY-4.0',
    licenseUrl: 'javascript:alert(1)',
    creator: '<b>Evil Artist</b>',
    sourceUrl: 'http://insecure.example.com/',
    attribution: '<script>steal()</script> by Evil Artist',
    isModified: false,
    modified: false,
  };

  const html = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => {},
        chimeEnabled: true,
        onToggleChime: () => {},
        initialSection: 'credits',
        musicCatalog: [maliciousTrack],
      })
    )
  );

  // Raw HTML tags must never be injected unescaped
  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('<b>Evil Artist</b>'), false);
  assert.equal(html.includes('<img src=x'), false);
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

  // Non-HTTPS URLs must never become clickable <a> hrefs
  assert.equal(html.includes('href="javascript:'), false);
  assert.equal(html.includes('href="http://insecure.example.com/"'), false);
});

test('P8.9 Integration, i18n Parity & Repo Cleanup: MusicPlayerSheet opens Settings Credits, PopupShell preserves playing music, root CREDITS.md deleted, README links valid', () => {
  const catalog = buildFourteenTrackCatalog();
  const musicState = makeMusicState(catalog);

  // 1. MusicPlayerSheet omits old inline panel & renders new Credits settings button + row badges
  const sheetHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(MusicPlayerSheet, {
        isExpanded: true,
        onToggleExpand: () => {},
        onOpenCredits: () => {},
        musicState,
        catalog,
        onPlayTrack: () => {},
        onPause: () => {},
        onResume: () => {},
        onStop: () => {},
        onNext: () => {},
        onPrevious: () => {},
        onSeek: () => {},
        onSetVolume: () => {},
        onToggleShuffle: () => {},
        onCycleRepeat: () => {},
      })
    )
  );
  assert.ok(sheetHtml.includes('data-testid="music-credits-open-settings-btn"'));
  assert.ok(sheetHtml.includes(`data-testid="music-track-license-${catalog[0].id}"`));
  assert.equal(sheetHtml.includes('data-testid="music-credits-section"'), false);
  assert.equal(sheetHtml.includes('data-testid="music-credits-toggle-btn"'), false);

  // 2. PopupShell can render Settings directly at Credits during an active session while mini-player stays active
  const noopAsync = async () => {};
  const shellHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(PopupShell, {
        onToggleLanguage: noopAsync,
        session: {
          id: 'sess-p89',
          mode: 'COUNTDOWN',
          status: 'RUNNING',
          targetMinutes: 25,
          startedAt: 1700000000000,
          currentPauseStartedAt: null,
          totalPauseMs: 0,
          pauseCount: 0,
          pauseHistory: [],
          lastHeartbeatAt: 1700000000000,
          completedAt: null,
          rewardProcessed: false,
          lockedMultiplier: 1.0,
          profileId: 'p1',
        },
        economy: { focusCoins: 100, totalXP: 200, level: 2 },
        activeProfile: null,
        profiles: [],
        todayStats: null,
        lifetimeFocusMinutes: 120,
        isBlockingActive: true,
        isSessionActive: true,
        civEra: 'STONE_AGE',
        settings: { soundEnabled: false, notificationsEnabled: true, chimeEnabled: true },
        isLoading: false,
        activeTab: 'focus',
        setActiveTab: () => {},
        isHelpOpen: false,
        setIsHelpOpen: () => {},
        isSettingsOpen: true,
        setIsSettingsOpen: () => {},
        settingsInitialSection: 'credits',
        isProfileSheetOpen: false,
        setIsProfileSheetOpen: () => {},
        isMusicExpanded: true,
        onToggleMusicExpanded: noopAsync,
        musicState,
        musicCatalog: catalog,
        refreshState: noopAsync,
        handleStartSession: noopAsync,
        handlePauseSession: noopAsync,
        handleResumeSession: noopAsync,
        handleGiveUpSession: noopAsync,
        handleFinishStopwatch: noopAsync,
        handleSkipBreak: noopAsync,
        handleResetSession: noopAsync,
        handleSwitchProfile: noopAsync,
        handleCreateProfile: noopAsync,
        handleRenameProfile: noopAsync,
        handleDeleteProfile: noopAsync,
        handleAddDomain: noopAsync,
        handleRemoveDomain: noopAsync,
        handleToggleChime: noopAsync,
        handlePlayMusicTrack: noopAsync,
        handlePauseMusic: noopAsync,
        handleResumeMusic: noopAsync,
        handleStopMusic: noopAsync,
        handleNextMusic: noopAsync,
        handlePreviousMusic: noopAsync,
        handleSeekMusic: noopAsync,
        handleSetMusicVolume: noopAsync,
        handleToggleMusicShuffle: noopAsync,
        handleCycleMusicRepeat: noopAsync,
        handleRefreshMusicCatalog: noopAsync,
      })
    )
  );
  assert.ok(shellHtml.includes('data-testid="music-mini-player"'));
  assert.ok(shellHtml.includes('data-testid="settings-credits-section"'));
  assert.ok(shellHtml.includes('14 tracks'));

  // 3. EN/VI key parity
  assert.deepStrictEqual(Object.keys(EN_MESSAGES).sort(), Object.keys(VI_MESSAGES).sort());

  // 4. Root CREDITS.md deleted; sprite CREDITS.md & Kenney licenses preserved; README links valid
  assert.equal(fs.existsSync(path.join(ROOT_DIR, 'CREDITS.md')), false, 'Root CREDITS.md must be deleted');
  assert.equal(fs.existsSync(path.join(ROOT_DIR, 'public/assets/sprites/CREDITS.md')), true);
  assert.equal(fs.existsSync(path.join(ROOT_DIR, 'public/assets/sprites/kenney-tiny-town/License.txt')), true);
  assert.equal(fs.existsSync(path.join(ROOT_DIR, 'public/assets/sprites/kenney-tiny-dungeon/License.txt')), true);

  const readme = fs.readFileSync(path.join(ROOT_DIR, 'README.md'), 'utf8');
  assert.equal(readme.includes('./CREDITS.md'), false, 'README must not link deleted root CREDITS.md');
  const localLinkMatches = [...readme.matchAll(/\]\((\.[^)#]+)\)/g)];
  for (const match of localLinkMatches) {
    const relTarget = match[1];
    assert.ok(
      fs.existsSync(path.join(ROOT_DIR, relTarget)),
      `Broken relative link in README.md: ${relTarget}`
    );
  }
});
