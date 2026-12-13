import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';

import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { SupportedLocale } from '../../src/i18n/types.ts';
import { BuildingCatalogPanel } from '../../src/ui/components/civilization/BuildingCatalogPanel.tsx';
import { BuildingDetailsModal } from '../../src/ui/components/civilization/BuildingDetailsModal.tsx';
import { StatsView } from '../../src/ui/components/StatsView.tsx';
import { TimerView } from '../../src/ui/components/TimerView.tsx';
import { FocusSceneArea } from '../../src/ui/components/FocusSceneArea.tsx';
import { BRONZE_AGE_BUILDING_DEFINITIONS } from '../../src/core/civilization/buildingCatalog.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import { ConstructionJob } from '../../src/core/civilization/jobs.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { buildSimulatedDailyStats } from '../../src/ui/services/extensionClient.ts';
import { ERA_PRODUCTIVITY_STAT_ID, hasFocusFeatureUnlock, hasFocusStatUnlock } from '../../src/ui/utils/focusStatUnlock.ts';

function renderWithLocale(locale: SupportedLocale, element: React.ReactElement): string {
  return renderToString(React.createElement(I18nProvider, { locale }, element));
}

function makeBuilding(id: string, definitionId: string, level = 1): BuildingInstance {
  return {
    id,
    definitionId,
    level,
    position: { x: 0, y: 0 },
    placedAt: 1_760_000_000_000,
  };
}

test('5C-2c-1 UI BuildingCatalogPanel: hides Bronze buildings in STONE_AGE and shows Era tabs + requirement hints in BRONZE_AGE (EN/VI)', () => {
  const stoneCatalogEn = renderWithLocale(
    'en',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 25,
      playerCoins: 5000,
      lifetimeFocusMinutes: 5000,
      currentEra: 'STONE_AGE',
      placedBuildings: [],
      onSelectBuilding: () => {},
    })
  );
  assert.equal(stoneCatalogEn.includes('data-testid="catalog-era-tabs"'), false);
  for (const def of BRONZE_AGE_BUILDING_DEFINITIONS) {
    assert.equal(stoneCatalogEn.includes(`catalog-card-${def.id}`), false);
  }

  const completedDwelling = makeBuilding('cave_1', 'line_dwelling', 5);
  const bronzeCatalogEn = renderWithLocale(
    'en',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 25,
      playerCoins: 5000,
      lifetimeFocusMinutes: 5000,
      currentEra: 'BRONZE_AGE',
      placedBuildings: [completedDwelling],
      placedJobs: [],
      villagers: [
        { role: 'crafter', era: 'STONE_AGE' },
        { role: 'elder', era: 'STONE_AGE' },
      ],
      founderRole: 'woodworker',
      onSelectBuilding: () => {},
    })
  );

  assert.equal(BRONZE_AGE_BUILDING_DEFINITIONS.length, 3);
  assert.ok(bronzeCatalogEn.includes('data-testid="catalog-era-tabs"'));
  assert.ok(bronzeCatalogEn.includes('data-testid="catalog-era-tab-STONE_AGE"'));
  assert.ok(bronzeCatalogEn.includes('data-testid="catalog-era-tab-BRONZE_AGE"'));
  for (const def of BRONZE_AGE_BUILDING_DEFINITIONS) {
    assert.ok(bronzeCatalogEn.includes(`catalog-card-${def.id}`), `Missing Bronze card ${def.id}`);
    assert.ok(bronzeCatalogEn.includes(`catalog-effects-${def.id}`), `Missing Bronze effects ${def.id}`);
  }
  assert.ok(bronzeCatalogEn.includes('Recruit Cost Discount -0.8%'));
  assert.ok(bronzeCatalogEn.includes('Upgrade Time Reduction -1%'));
  assert.ok(bronzeCatalogEn.includes('Concurrent Job Slots +1'));
  assert.equal(bronzeCatalogEn.includes('Bronze deep-focus presets'), false);

  const bronzeCatalogVi = renderWithLocale(
    'vi',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 25,
      playerCoins: 5000,
      lifetimeFocusMinutes: 5000,
      currentEra: 'BRONZE_AGE',
      placedBuildings: [completedDwelling],
      placedJobs: [],
      villagers: [{ role: 'crafter', era: 'STONE_AGE' }],
      founderRole: 'elder',
      onSelectBuilding: () => {},
    })
  );
  assert.ok(bronzeCatalogVi.includes('Đồ Đồng'));
  assert.ok(bronzeCatalogVi.includes('Kho đo đạc đất'));
  assert.ok(bronzeCatalogVi.includes('Xưởng Đúc &amp; Gốm Đồng'));
  assert.ok(bronzeCatalogVi.includes('Điện Hội Đồng Thành Quách'));
  assert.ok(bronzeCatalogVi.includes('data-testid="catalog-effects-line_council"'));
  assert.ok(bronzeCatalogVi.includes('Giảm phí Tuyển dân -0.8%'));
  assert.ok(bronzeCatalogVi.includes('Giảm thời gian Nâng cấp -1%'));
  assert.ok(bronzeCatalogVi.includes('Khe việc làm Song song +1'));
});

test('5C-2c-1 UI BuildingDetailsModal: shows Dwelling Bronze housing slots & upgrade preview, Wisdom Lv.6, and Council Hall effects (EN/VI)', () => {
  const dwellingLv5 = makeBuilding('dw_5', 'line_dwelling', 5);
  const dwellingEn = renderWithLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      building: dwellingLv5,
      currentEra: 'BRONZE_AGE',
      playerLevel: 15,
      playerCoins: 1000,
      villagers: [{ id: 'v1', era: 'STONE_AGE', role: 'crafter', recruitedAt: 1 }],
      founderRole: 'elder',
      onUpgrade: async () => {},
      onClose: () => {},
      onRemove: async () => {},
    })
  );
  assert.ok(dwellingEn.includes('data-testid="dwelling-tier-tabs"'));
  assert.ok(dwellingEn.includes('data-testid="longhouse-upgrade-slots-preview"'));
  assert.ok(dwellingEn.includes('0 → 2 Bronze slots'));

  const dwellingVi = renderWithLocale(
    'vi',
    React.createElement(BuildingDetailsModal, {
      building: dwellingLv5,
      currentEra: 'BRONZE_AGE',
      playerLevel: 15,
      playerCoins: 1000,
      villagers: [{ id: 'v1', era: 'STONE_AGE', role: 'crafter', recruitedAt: 1 }],
      founderRole: 'elder',
      onUpgrade: async () => {},
      onClose: () => {},
      onRemove: async () => {},
    })
  );
  assert.ok(dwellingVi.includes('0 → 2 chỗ dân Đồ Đồng'));

  const wisdomBronzeEn = renderWithLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      building: makeBuilding('sh_1', 'line_wisdom', 6),
      currentEra: 'BRONZE_AGE',
      playerLevel: 15,
      playerCoins: 1000,
      onUpgrade: async () => {},
      onClose: () => {},
      onRemove: async () => {},
    })
  );
  assert.ok(wisdomBronzeEn.includes('data-testid="building-multi-lane-effects"'));
  assert.ok(wisdomBronzeEn.includes('Unlocks Era Focus productivity breakdown in Stats'));
  assert.equal(wisdomBronzeEn.includes('Fixed effect · Cannot be upgraded'), false);
  assert.ok(wisdomBronzeEn.includes('Next Lv. 7'));

  const councilVi = renderWithLocale(
    'vi',
    React.createElement(BuildingDetailsModal, {
      building: makeBuilding('th_1', 'line_council', 1),
      currentEra: 'BRONZE_AGE',
      onClose: () => {},
      onRemove: async () => {},
    })
  );
  assert.ok(councilVi.includes('data-testid="building-multi-lane-effects"'));
  assert.ok(councilVi.includes('khe việc làm Tập trung song song'));
  assert.equal(councilVi.includes('75p, 90p, 120p'), false);
});

test('5C-2c-1 UI StatsView: Scribe Hall FOCUS_STAT_UNLOCK gates Era Focus Productivity card cleanly with zero NaN', () => {
  const today = '2026-11-28';
  const stats = buildSimulatedDailyStats(today);

  assert.equal(hasFocusStatUnlock([], ERA_PRODUCTIVITY_STAT_ID), false);
  const stoneWisdom = makeBuilding('sh_stone', 'line_wisdom', 5);
  assert.equal(hasFocusStatUnlock([stoneWisdom], ERA_PRODUCTIVITY_STAT_ID), false);
  const completedScribe = makeBuilding('sh_1', 'line_wisdom', 6);
  assert.equal(hasFocusStatUnlock([completedScribe], ERA_PRODUCTIVITY_STAT_ID), true);
  assert.equal(
    hasFocusStatUnlock([completedScribe], ERA_PRODUCTIVITY_STAT_ID, [
      {
        id: 'j_sh',
        kind: 'place',
        status: 'ACTIVE',
        definitionId: 'line_wisdom',
        buildingId: 'sh_1',
        crewRequired: 2,
        totalSeconds: 7200,
        remainingSeconds: 100,
        paidCoins: 180,
        createdAt: 100,
      },
    ]),
    false
  );

  const lockedVi = renderWithLocale(
    'vi',
    React.createElement(StatsView, {
      todayStats: stats[today],
      buildings: [],
      initialAllDailyStats: stats,
      todayOverride: today,
    })
  );
  assert.ok(lockedVi.includes('data-testid="stats-era-productivity-card" data-unlocked="false"'));
  assert.ok(lockedVi.includes('Nhà Bảng Đất Sét (Edubba)'));

  const unlockedEmptyEn = renderWithLocale(
    'en',
    React.createElement(StatsView, {
      todayStats: null,
      buildings: [completedScribe],
      initialAllDailyStats: {},
      todayOverride: today,
    })
  );
  assert.ok(unlockedEmptyEn.includes('data-testid="stats-era-productivity-card" data-unlocked="true"'));
  assert.ok(unlockedEmptyEn.includes('0m / session'));
  assert.ok(/data-testid="stats-era-productivity-rate"[^>]*>—</.test(unlockedEmptyEn));
  assert.equal(unlockedEmptyEn.includes('NaN'), false);

  const unlockedDataEn = renderWithLocale(
    'en',
    React.createElement(StatsView, {
      todayStats: stats[today],
      buildings: [completedScribe],
      initialAllDailyStats: stats,
      todayOverride: today,
    })
  );
  assert.ok(unlockedDataEn.includes('data-testid="stats-era-productivity-avg"'));
  assert.ok(unlockedDataEn.includes('data-testid="stats-era-productivity-total"'));
  assert.equal(unlockedDataEn.includes('NaN'), false);
});

test('5C-2c-1 UI TimerView & FocusSceneArea: Focus Presets removed even with Council Hall completed, Bronze construction scene intact', () => {
  const townHall = makeBuilding('th_1', 'line_council', 1);
  assert.equal(hasFocusFeatureUnlock([townHall], 'focus_preset_bronze_council'), false);

  // TimerView renders HH:MM picker & efficiency hint without DurationPresetChips or bronze-council-preset-chips
  const timerWithTownHall = renderWithLocale(
    'en',
    React.createElement(TimerView, {
      session: null,
      activeProfile: {
        id: 'p1',
        name: 'Study',
        allowedDomains: [],
        isDefault: true,
        createdAt: 1,
        updatedAt: 1,
      },
      onStartSession: async () => {},
      onPauseSession: async () => {},
      onResumeSession: async () => {},
      onGiveUpSession: async () => {},
      onFinishStopwatch: async () => {},
      onResetSession: async () => {},
      onRefreshSession: async () => {},
      isLoading: false,
      onOpenProfiles: () => {},
      chimeEnabled: true,
      onToggleChime: async () => {},
      era: 'BRONZE_AGE',
      civilizationState: {
        era: 'BRONZE_AGE',
        buildings: [townHall],
        jobs: [],
      },
    })
  );
  assert.equal(timerWithTownHall.includes('data-testid="duration-preset-chips"'), false);
  assert.equal(timerWithTownHall.includes('data-testid="bronze-council-preset-chips"'), false);
  assert.ok(timerWithTownHall.includes('data-testid="hours-display"'));
  assert.equal(timerWithTownHall.includes('data-testid="duration-efficiency-hint"'), false);

  // FocusSceneArea renders Bronze construction job with unified sprite lookup & Bronze tool row 1
  const bronzeCiv = {
    ...createInitialCivilizationState(),
    era: 'BRONZE_AGE' as const,
    founderRole: 'crafter' as const,
    villagers: [{ id: 'v1', era: 'STONE_AGE' as const, role: 'elder' as const, recruitedAt: 1 }],
    buildings: [makeBuilding('ws_1', 'line_workshop', 1)],
    jobs: [
      {
        id: 'j_ws',
        kind: 'place' as const,
        status: 'ACTIVE' as const,
        definitionId: 'line_workshop',
        buildingId: 'ws_1',
        crewRequired: 2,
        totalSeconds: 10800,
        remainingSeconds: 5400,
        paidCoins: 55,
        createdAt: 100,
      },
    ],
  };
  const sceneHtml = renderWithLocale(
    'en',
    React.createElement(FocusSceneArea, {
      era: 'BRONZE_AGE',
      sceneState: 'working',
      statusLabel: 'FOCUSING',
      chimeEnabled: true,
      onToggleChime: () => {},
      chimeAriaLabel: 'Mute',
      chimeTitle: 'Sound',
      civilizationState: bronzeCiv,
    })
  );
  assert.ok(sceneHtml.includes('data-testid="focus-work-grid"'));
  assert.ok(sceneHtml.includes('data-tool-era="BRONZE_AGE"'));
  assert.ok(sceneHtml.includes('data-tool-skin-row="1"'));
});
