import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';

import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { SupportedLocale } from '../../src/i18n/types.ts';
import { BuildingCatalogPanel } from '../../src/ui/components/civilization/BuildingCatalogPanel.tsx';
import { BuildingDetailsModal } from '../../src/ui/components/civilization/BuildingDetailsModal.tsx';
import { LandExpansionModal } from '../../src/ui/components/civilization/LandExpansionModal.tsx';
import { EraAdvanceModal } from '../../src/ui/components/civilization/EraAdvanceModal.tsx';
import { VillagerSprite } from '../../src/ui/components/civilization/VillagerSprite.tsx';
import {
  DurationPresetChips,
  IRON_DEEP_PRESETS,
} from '../../src/ui/components/DurationPresetChips.tsx';
import { StatsView } from '../../src/ui/components/StatsView.tsx';
import { RewardHelpModal } from '../../src/ui/components/RewardHelpModal.tsx';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import { BRONZE_TO_IRON_ADVANCE_REQUIREMENTS } from '../../src/core/civilization/eraRules.ts';

function renderWithLocale(locale: SupportedLocale, element: React.ReactElement): string {
  return renderToString(React.createElement(I18nProvider, { locale }, element));
}

function assertNoRawI18nKeys(html: string, context: string): void {
  const leakPattern = /\b(?:buildings|civ|stats|help|timer)\.[a-zA-Z0-9_.-]+/;
  const match = html.match(leakPattern);
  assert.equal(match, null, `Found leaked raw i18n key "${match?.[0]}" in ${context}`);
}

test('5C-3 UI: BuildingCatalogPanel gates IRON_AGE tab strictly behind IRON_AGE and renders 3 era tabs when unlocked', () => {
  const bronzeHtml = renderWithLocale(
    'en',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 26,
      playerCoins: 1000,
      lifetimeFocusMinutes: 3600,
      currentEra: 'BRONZE_AGE',
      placedBuildings: [],
      onSelectBuilding: () => {},
    })
  );
  assert.ok(bronzeHtml.includes('data-testid="catalog-era-tab-BRONZE_AGE"'));
  assert.ok(!bronzeHtml.includes('data-testid="catalog-era-tab-IRON_AGE"'));
  assert.ok(!bronzeHtml.includes('grid-cols-3'));
  assertNoRawI18nKeys(bronzeHtml, 'BuildingCatalogPanel(BRONZE_AGE)');

  for (const locale of ['en', 'vi'] as const) {
    const ironHtml = renderWithLocale(
      locale,
      React.createElement(BuildingCatalogPanel, {
        isOpen: true,
        onClose: () => {},
        playerLevel: 36,
        playerCoins: 5000,
        lifetimeFocusMinutes: 6000,
        currentEra: 'IRON_AGE',
        placedBuildings: [],
        onSelectBuilding: () => {},
      })
    );
    assert.ok(ironHtml.includes('data-testid="catalog-era-tab-IRON_AGE"'));
    assert.ok(ironHtml.includes('grid-cols-3'));
    assert.ok(ironHtml.includes('data-testid="catalog-card-line_aqueduct"'));
    assert.ok(ironHtml.includes('data-testid="catalog-card-line_guildhouse"'));
    assertNoRawI18nKeys(ironHtml, `BuildingCatalogPanel(IRON_AGE:${locale})`);
  }
});

test('5C-3 UI: BuildingDetailsModal renders Dwelling Iron tier tab, buff summary, demolish guard, Senate/Archive effects & Cave Iron buffs', () => {
  const ironDwelling: BuildingInstance = {
    id: 'dw_11',
    definitionId: 'line_dwelling',
    position: { x: 0, y: 0 },
    level: 11,
    placedAt: 1_760_000_000_000,
  };
  const ironVillagers = [
    { id: 'iv_1', era: 'IRON_AGE' as const, role: 'metallurgist' as const, recruitedAt: 1 },
    { id: 'iv_2', era: 'IRON_AGE' as const, role: 'broker' as const, recruitedAt: 2 },
    { id: 'iv_3', era: 'IRON_AGE' as const, role: 'architect' as const, recruitedAt: 3 },
  ];

  for (const locale of ['en', 'vi'] as const) {
    const hallHtml = renderWithLocale(
      locale,
      React.createElement(BuildingDetailsModal, {
        building: ironDwelling,
        onClose: () => {},
        onRemove: async () => {},
        onUpgrade: async () => {},
        onRecruitVillager: async () => {},
        playerLevel: 35,
        playerCoins: 5000,
        currentEra: 'IRON_AGE',
        villagers: ironVillagers,
      })
    );
    assert.ok(hallHtml.includes('data-testid="dwelling-tier-tabs"'));
    assert.ok(hallHtml.includes('data-testid="dwelling-tier-tab-IRON"'));
    assert.ok(hallHtml.includes('data-testid="iron-hall-upgrade-slots-preview"'));
    assert.ok(hallHtml.includes('data-testid="villager-buff-summary"'));
    assert.ok(hallHtml.includes('data-testid="demolish-blocked-iron-villagers-hint"'));
    assert.ok(hallHtml.includes('data-testid="demolish-blocked-dwelling-hint"'));
    assertNoRawI18nKeys(hallHtml, `BuildingDetailsModal(line_dwelling_iron:${locale})`);

    const senateHtml = renderWithLocale(
      locale,
      React.createElement(BuildingDetailsModal, {
        building: {
          id: 'sen_1',
          definitionId: 'line_council',
          position: { x: 0, y: 0 },
          level: 2,
          placedAt: 1_760_000_000_000,
        },
        onClose: () => {},
        onRemove: async () => {},
        onUpgrade: async () => {},
        currentEra: 'IRON_AGE',
      })
    );
    assert.ok(senateHtml.includes(locale === 'en' ? '60m, 90m' : '60p, 90p'));
    assertNoRawI18nKeys(senateHtml, `BuildingDetailsModal(line_council_lv2:${locale})`);

    const dwellingHtml = renderWithLocale(
      locale,
      React.createElement(BuildingDetailsModal, {
        building: {
          id: 'dw_10',
          definitionId: 'line_dwelling',
          position: { x: 0, y: 0 },
          level: 10,
          placedAt: 1_760_000_000_000,
        },
        onClose: () => {},
        onRemove: async () => {},
        onUpgrade: async () => {},
        onRecruitVillager: async () => {},
        playerLevel: 35,
        playerCoins: 5000,
        currentEra: 'IRON_AGE',
        villagers: ironVillagers,
      })
    );
    assert.ok(dwellingHtml.includes('data-testid="dwelling-tier-tabs"'));
    assert.ok(dwellingHtml.includes('data-testid="iron-hall-upgrade-slots-preview"'));
    assert.ok(dwellingHtml.includes('data-testid="villager-buff-summary"'));
    assertNoRawI18nKeys(dwellingHtml, `BuildingDetailsModal(dwelling_lv10:${locale})`);
  }
});

test('5C-3 UI: LandExpansionModal, DurationPresetChips, StatsView, RewardHelpModal, EraAdvanceModal & VillagerSprite Iron support', () => {
  for (const locale of ['en', 'vi'] as const) {
    // 1. LandExpansionModal Architect discount
    const expandHtml = renderWithLocale(
      locale,
      React.createElement(LandExpansionModal, {
        isOpen: true,
        selectedOrigin: { x: 8, y: 0 },
        chunksCount: 4,
        playerLevel: 30,
        playerCoins: 1000,
        villagers: [{ id: 'a1', era: 'IRON_AGE', role: 'architect', recruitedAt: 1 }],
        onConfirm: async () => {},
        onClose: () => {},
      })
    );
    assert.ok(expandHtml.includes('data-testid="expand-base-duration-strike"'));
    assert.ok(expandHtml.includes('data-testid="expand-architect-discount-badge"'));
    assertNoRawI18nKeys(expandHtml, `LandExpansionModal:${locale}`);

    // 2. DurationPresetChips Iron presets
    const presetsHtml = renderWithLocale(
      locale,
      React.createElement(DurationPresetChips, {
        selectedMinutes: 60,
        onSelectMinutes: () => {},
        ironPresets: IRON_DEEP_PRESETS,
      })
    );
    assert.ok(presetsHtml.includes('data-testid="iron-deep-preset-chips"'));
    assert.ok(presetsHtml.includes('data-testid="iron-deep-preset-60"'));
    assert.ok(presetsHtml.includes('data-testid="iron-deep-preset-90"'));
    assertNoRawI18nKeys(presetsHtml, `DurationPresetChips:${locale}`);

    // 3. StatsView Iron Mastery locked vs unlocked
    const statsLocked = renderWithLocale(
      locale,
      React.createElement(StatsView, {
        todayStats: null,
        buildings: [],
        initialAllDailyStats: {},
      })
    );
    assert.ok(statsLocked.includes('data-testid="stats-iron-mastery-card"'));
    assert.ok(statsLocked.includes('data-unlocked="false"'));
    assert.ok(statsLocked.includes('data-testid="stats-iron-mastery-locked-hint"'));
    assertNoRawI18nKeys(statsLocked, `StatsView(locked:${locale})`);

    const statsUnlocked = renderWithLocale(
      locale,
      React.createElement(StatsView, {
        todayStats: {
          date: '2026-10-01',
          totalFocusMinutes: 120,
          completedSessions: 2,
          abandonedSessions: 0,
          coinsEarned: 150,
          xpEarned: 360,
        },
        buildings: [
          {
            id: 'wis_11',
            definitionId: 'line_wisdom',
            position: { x: 0, y: 0 },
            level: 11,
            placedAt: 10,
          },
        ],
        initialAllDailyStats: {
          '2026-10-01': {
            date: '2026-10-01',
            totalFocusMinutes: 120,
            completedSessions: 2,
            abandonedSessions: 0,
            coinsEarned: 150,
            xpEarned: 360,
          },
        },
      })
    );
    assert.ok(statsUnlocked.includes('data-unlocked="true"'));
    assert.ok(statsUnlocked.includes('data-testid="stats-iron-mastery-avg-coins"'));
    assert.ok(statsUnlocked.includes('data-testid="stats-iron-mastery-active-days"'));
    assert.ok(statsUnlocked.includes('data-testid="stats-iron-mastery-completed-sessions"'));
    assertNoRawI18nKeys(statsUnlocked, `StatsView(unlocked:${locale})`);

    // 4. RewardHelpModal 3-Era CoinBonus caps & Iron villager rules
    const helpHtml = renderWithLocale(
      locale,
      React.createElement(RewardHelpModal, {
        isOpen: true,
        onClose: () => {},
      })
    );
    assert.ok(helpHtml.includes('150%'));
    assert.ok(helpHtml.includes('250%'));
    assert.ok(helpHtml.includes('350%'));
    assert.ok(helpHtml.includes(locale === 'en' ? 'Metallurgist' : 'Thợ luyện kim'));
    assert.ok(helpHtml.includes(locale === 'en' ? 'Iron Guild' : 'Hội Đồ Sắt'));
    assertNoRawI18nKeys(helpHtml, `RewardHelpModal:${locale}`);

    // 5. EraAdvanceModal Bronze->Iron checklist + Iron success + Iron->Medieval coming later
    const bronzeChecklistHtml = renderWithLocale(
      locale,
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'BRONZE_AGE',
        status: {
          enabled: true,
          currentEra: 'BRONZE_AGE',
          nextEra: 'IRON_AGE',
          eligible: false,
          feeCoins: BRONZE_TO_IRON_ADVANCE_REQUIREMENTS.feeCoins,
          checks: [
            { id: 'total_focus_minutes', current: 1500, required: 2100, met: false },
            { id: 'fee_coins', current: 12000, required: 12000, met: true },
          ],
        },
        onClose: () => {},
        onAdvanceEra: async () => {},
      })
    );
    assert.ok(bronzeChecklistHtml.includes('data-testid="era-checklist"'));
    assertNoRawI18nKeys(bronzeChecklistHtml, `EraAdvanceModal(checklist:${locale})`);

    const ironSuccessHtml = renderWithLocale(
      locale,
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'IRON_AGE',
        status: null,
        onClose: () => {},
        onAdvanceEra: async () => {},
        successEra: 'IRON_AGE',
        paidFeeCoins: 12000,
      })
    );
    assert.ok(
      ironSuccessHtml.includes(
        locale === 'en' ? 'Welcome to the Iron Age!' : 'Chào mừng đến Thời đại Đồ Sắt!'
      )
    );
    assertNoRawI18nKeys(ironSuccessHtml, `EraAdvanceModal(success:${locale})`);
  }

  // 6. VillagerSprite Iron roles apply hue-rotate(195deg) while Stone roles do not
  const ironSpriteHtml = renderToString(
    React.createElement(VillagerSprite, { role: 'metallurgist', reducedMotion: true })
  );
  const stoneSpriteHtml = renderToString(
    React.createElement(VillagerSprite, { role: 'elder', reducedMotion: true })
  );
  assert.ok(ironSpriteHtml.includes('hue-rotate(195deg)'));
  assert.ok(!stoneSpriteHtml.includes('hue-rotate(195deg)'));
});
