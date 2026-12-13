import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES } from '../../src/i18n/locales/vi.ts';
import { SupportedLocale } from '../../src/i18n/types.ts';
import { CIVILIZATION_ERAS } from '../../src/core/civilization/buildingTypes.ts';
import { PopupShell } from '../../src/App.tsx';
import { Header } from '../../src/ui/components/Header.tsx';
import { CivilizationHeader } from '../../src/ui/components/civilization/CivilizationHeader.tsx';
import { ClearingChunkModal } from '../../src/ui/components/civilization/ClearingChunkModal.tsx';
import { LandExpansionModal } from '../../src/ui/components/civilization/LandExpansionModal.tsx';
import { EraAdvanceModal } from '../../src/ui/components/civilization/EraAdvanceModal.tsx';
import { BuildingCatalogPanel } from '../../src/ui/components/civilization/BuildingCatalogPanel.tsx';
import { BuildingDetailsModal } from '../../src/ui/components/civilization/BuildingDetailsModal.tsx';
import { FounderPickerModal } from '../../src/ui/components/civilization/FounderPickerModal.tsx';
import { formatCoins } from '../../src/ui/utils/formatters.ts';
import { LevelSystem } from '../../src/core/economy/levelSystem.ts';

const ROOT_DIR = path.resolve(import.meta.dirname, '../..');

function renderInLocale(locale: SupportedLocale, node: React.ReactElement): string {
  return renderToString(React.createElement(I18nProvider, { locale }, node));
}

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectSourceFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

test('P8.10 formatCoins: formats exact full digits in EN/VI with half-up rounding and safe edge handling', () => {
  assert.equal(formatCoins(0, 'en'), '0');
  assert.equal(formatCoins(0, 'vi'), '0');
  assert.equal(formatCoins(-0, 'en'), '0');
  assert.equal(formatCoins(Number.NaN, 'en'), '0');
  assert.equal(formatCoins(Number.POSITIVE_INFINITY, 'en'), '0');
  assert.equal(formatCoins(Number.NEGATIVE_INFINITY, 'vi'), '0');

  assert.equal(formatCoins(999.9, 'en'), '999.9');
  assert.equal(formatCoins(999.9, 'vi'), '999,9');
  assert.equal(formatCoins(63.375, 'en'), '63.38');
  assert.equal(formatCoins(63.375, 'vi'), '63,38');
  assert.equal(formatCoins(1550, 'en'), '1,550');
  assert.equal(formatCoins(1550, 'vi'), '1.550');
  assert.equal(formatCoins(10000, 'en'), '10,000');
  assert.equal(formatCoins(10000, 'vi'), '10.000');
  assert.equal(formatCoins(327000, 'en'), '327,000');
  assert.equal(formatCoins(327000, 'vi'), '327.000');
  assert.equal(formatCoins(999_999_999_999, 'en'), '999,999,999,999');
  assert.equal(formatCoins(999_999_999_999, 'vi'), '999.999.999.999');
  assert.equal(formatCoins(-12500.5, 'en'), '-12,500.5');
  assert.equal(formatCoins(-12500.5, 'vi'), '-12.500,5');
});

test('P8.10 Header Layout: compact 2-row 400px header omits brand text & inline lang toggle, renders gear/help w-6 h-6, shield, XP clamp, and all 11 Eras without truncation', () => {
  const htmlDefault = renderInLocale(
    'en',
    React.createElement(Header, {
      economy: { focusCoins: 999_999_999_999, totalXP: 2400, level: 7 },
      activeProfile: {
        id: 'p-work',
        name: 'Very Long Focus Profile Name That Should Truncate Gracefully',
        allowedDomains: ['github.com'],
        createdAt: 1,
        updatedAt: 1,
      },
      isBlockingActive: true,
      isSessionActive: true,
      era: 'STONE_AGE',
      onNavigateHome: () => {},
      onOpenProfiles: () => {},
      onOpenHelp: () => {},
      onOpenSettings: () => {},
    })
  );

  // Removed elements
  assert.equal(htmlDefault.includes('FOCUS QUEST'), false);
  assert.equal(htmlDefault.includes('data-testid="language-toggle-btn"'), false);
  assert.equal(htmlDefault.includes(`<span>${EN_MESSAGES['header.xpLabel']}</span>`), false);

  // Present buttons & sizing (w-6 h-6 for help & settings)
  assert.ok(htmlDefault.includes('data-testid="help-btn"'));
  assert.ok(htmlDefault.includes('data-testid="settings-btn"'));
  assert.match(htmlDefault, /data-testid="help-btn"[^>]*w-6 h-6/);
  assert.match(htmlDefault, /data-testid="settings-btn"[^>]*w-6 h-6/);

  // Row order: Era badge + Shield on Row 1, 12-digit full Coins without K/M/B/T, Level badge before XP bar on Row 2
  assert.ok(htmlDefault.includes('data-testid="header-era-badge"'));
  assert.ok(htmlDefault.includes('data-testid="header-shield-badge"'));
  assert.ok(htmlDefault.includes('999,999,999,999'));
  assert.ok(htmlDefault.indexOf('header-era-badge') < htmlDefault.indexOf('header-shield-badge'));
  assert.ok(htmlDefault.indexOf('header-level-badge') < htmlDefault.indexOf('header-xp-bar'));
  assert.equal(/\b999\.?9*[KMBT]\b/.test(htmlDefault), false);

  // All 11 Eras x EN/VI render short labels without truncate class on Era badge
  for (const era of CIVILIZATION_ERAS) {
    for (const locale of ['en', 'vi'] as const) {
      const htmlEra = renderInLocale(
        locale,
        React.createElement(Header, {
          economy: { focusCoins: 1550, totalXP: 100, level: 2 },
          era,
          onOpenHelp: () => {},
          onOpenSettings: () => {},
        })
      );
      const expectedShort =
        locale === 'en'
          ? EN_MESSAGES[`header.eraShort.${era}`]
          : VI_MESSAGES[`header.eraShort.${era}`];
      assert.ok(htmlEra.includes(expectedShort), `Missing short Era label ${expectedShort} for ${era}/${locale}`);
      const eraBadgeMatch = htmlEra.match(/<span[^>]*data-testid="header-era-badge"[^>]*>/);
      assert.ok(eraBadgeMatch, `Missing header-era-badge for ${era}/${locale}`);
      assert.equal(eraBadgeMatch[0].includes('truncate'), false, `Era badge must not truncate for ${era}`);
    }
  }

  // XP progress bar clamp checks (negative XP & extreme overflow)
  const negXpHtml = renderInLocale(
    'en',
    React.createElement(Header, {
      economy: { focusCoins: 0, totalXP: -500, level: 1 },
      era: 'STONE_AGE',
    })
  );
  assert.ok(negXpHtml.includes('style="width:0%"'));

  const levelSystem = new LevelSystem();
  const prevCalc = levelSystem.calculateLevel.bind(levelSystem);
  assert.ok(prevCalc(1_000_000_000).progressPercentage <= 100);
});

test('P8.10 First-Open Language Switch Reachability: FounderPickerModal sits inside main (z-40) leaving Header Settings button uncovered and SettingsModal on z-50', () => {
  const noopAsync = async () => {};
  const founderHtml = renderInLocale(
    'en',
    React.createElement(FounderPickerModal, {
      isOpen: true,
      onSelectFounder: noopAsync,
    })
  );
  assert.ok(founderHtml.includes('absolute inset-0 z-40'));

  const shellHtml = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(PopupShell, {
        onToggleLanguage: noopAsync,
        session: null,
        economy: { focusCoins: 100, totalXP: 0, level: 1 },
        activeProfile: null,
        profiles: [],
        todayStats: null,
        lifetimeFocusMinutes: 0,
        isBlockingActive: false,
        isSessionActive: false,
        civEra: 'STONE_AGE',
        settings: { soundEnabled: false, notificationsEnabled: true, chimeEnabled: true },
        isLoading: false,
        activeTab: 'focus',
        setActiveTab: () => {},
        isHelpOpen: false,
        setIsHelpOpen: () => {},
        isSettingsOpen: true,
        setIsSettingsOpen: () => {},
        settingsInitialSection: 'main',
        isProfileSheetOpen: false,
        setIsProfileSheetOpen: () => {},
        isMusicExpanded: false,
        onToggleMusicExpanded: noopAsync,
        musicState: {
          status: 'IDLE',
          currentTrackId: null,
          positionSec: 0,
          durationSec: null,
          volume: 0.7,
          muted: false,
          shuffle: false,
          repeatMode: 'off',
          shuffledOrder: [],
          musicEnabled: false,
          catalogUpdatedAt: null,
          lastUpdatedAt: 1,
          lastError: null,
          lastErrorCode: null,
        },
        musicCatalog: [],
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
  assert.ok(shellHtml.includes('data-testid="settings-btn"'));
  assert.ok(shellHtml.includes('data-testid="settings-modal"'));
  assert.ok(shellHtml.includes('fixed inset-0 z-50'));
  assert.ok(shellHtml.includes('data-testid="settings-lang-en-btn"'));
  assert.ok(shellHtml.includes('data-testid="settings-lang-vi-btn"'));
});

test('P8.10 Full Digits Everywhere: all 7 Coin-displaying UI components render full grouped integers with zero K/M/B/T suffixes', () => {
  // 1. CivilizationHeader
  const civHeaderVi = renderInLocale(
    'vi',
    React.createElement(CivilizationHeader, {
      era: 'RENAISSANCE',
      focusCoins: 999_999_999_999,
      lifetimeFocusMinutes: 12000,
      activeBonusRate: 1.5,
      isPlacementMode: false,
      selectedBuildingDef: null,
      onCancelPlacement: () => {},
      onOpenCatalog: () => {},
      onOpenExpansion: () => {},
    })
  );
  assert.ok(civHeaderVi.includes('999.999.999.999'));
  assert.equal(/999[.,]?\d*[KMBT]/.test(civHeaderVi), false);

  // 2. ClearingChunkModal
  const clearingEn = renderInLocale(
    'en',
    React.createElement(ClearingChunkModal, {
      job: {
        id: 'job_exp_1',
        kind: 'expand',
        status: 'ACTIVE',
        origin: { x: 8, y: 0 },
        crewRequired: 2,
        totalSeconds: 600,
        remainingSeconds: 300,
        paidCoins: 18500,
        createdAt: 1,
      },
      onClose: () => {},
      onCancelJob: async () => {},
    })
  );
  assert.ok(clearingEn.includes('18,500'));

  // 3. LandExpansionModal
  const landEn = renderInLocale(
    'en',
    React.createElement(LandExpansionModal, {
      isOpen: true,
      selectedOrigin: { x: 8, y: 0 },
      chunksCount: 16,
      playerLevel: 30,
      playerCoins: 150000,
      currentEra: 'MEDIEVAL',
      onConfirm: async () => {},
      onClose: () => {},
    })
  );
  assert.ok(landEn.includes('150,000'));
  assert.equal(/150K/.test(landEn), false);

  // 4. EraAdvanceModal
  const eraVi = renderInLocale(
    'vi',
    React.createElement(EraAdvanceModal, {
      isOpen: true,
      currentEra: 'MEDIEVAL',
      status: {
        enabled: true,
        currentEra: 'MEDIEVAL',
        nextEra: 'RENAISSANCE',
        eligible: false,
        feeCoins: 32000,
        checks: [
          { id: 'total_focus_minutes', current: 5000, required: 6780, met: false },
          { id: 'fee_coins', current: 15500, required: 32000, met: false },
        ],
      },
      onClose: () => {},
      onAdvanceEra: async () => {},
    })
  );
  assert.ok(eraVi.includes('32.000'));
  assert.ok(eraVi.includes('15.500'));

  // 5. BuildingCatalogPanel (non-truncated buy button with high coin price)
  const catalogEn = renderInLocale(
    'en',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 50,
      playerCoins: 500000,
      lifetimeFocusMinutes: 20000,
      currentEra: 'RENAISSANCE',
      placedBuildings: [],
      onSelectBuilding: () => {},
    })
  );
  assert.ok(!catalogEn.includes('max-w-[165px] truncate'));

  // 6. BuildingDetailsModal
  const detailsEn = renderInLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      building: {
        id: 'b_high',
        definitionId: 'line_provisions',
        level: 20,
        position: { x: 0, y: 0 },
        placedAt: 1,
      },
      currentEra: 'RENAISSANCE',
      playerLevel: 50,
      playerCoins: 327000,
      onUpgrade: async () => {},
      onClose: () => {},
      onRemove: async () => {},
    })
  );
  assert.equal(/\b\d+(?:\.\d+)?[KMBT]\b/.test(detailsEn), false);

  // 7. Static guard: formatCompactCoins & formatCompactNumber completely absent from src/
  const srcFiles = collectSourceFiles(path.join(ROOT_DIR, 'src'));
  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(content.includes('formatCompactCoins'), false, `Leftover formatCompactCoins in ${file}`);
    assert.equal(content.includes('formatCompactNumber'), false, `Leftover formatCompactNumber in ${file}`);
  }
});
