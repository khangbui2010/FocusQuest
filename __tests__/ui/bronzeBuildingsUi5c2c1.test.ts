import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';

import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { SupportedLocale } from '../../src/i18n/types.ts';
import { BuildingCatalogPanel } from '../../src/ui/components/civilization/BuildingCatalogPanel.tsx';
import { BuildingDetailsModal } from '../../src/ui/components/civilization/BuildingDetailsModal.tsx';
import { StatsView } from '../../src/ui/components/StatsView.tsx';
import { DurationPresetChips, BRONZE_COUNCIL_PRESETS } from '../../src/ui/components/DurationPresetChips.tsx';
import { TimerView } from '../../src/ui/components/TimerView.tsx';
import { FocusSceneArea } from '../../src/ui/components/FocusSceneArea.tsx';
import { BRONZE_AGE_BUILDING_DEFINITIONS } from '../../src/core/civilization/buildingCatalog.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import { ConstructionJob } from '../../src/core/civilization/jobs.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { buildSimulatedDailyStats } from '../../src/ui/services/extensionClient.ts';
import { BRONZE_COUNCIL_PRESET_FEATURE_ID, ERA_PRODUCTIVITY_STAT_ID, hasFocusFeatureUnlock, hasFocusStatUnlock } from '../../src/ui/utils/focusStatUnlock.ts';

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

  const completedCave = makeBuilding('cave_1', 'stone_age_study_cave', 5);
  const bronzeCatalogEn = renderWithLocale(
    'en',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 25,
      playerCoins: 5000,
      lifetimeFocusMinutes: 5000,
      currentEra: 'BRONZE_AGE',
      placedBuildings: [completedCave],
      placedJobs: [],
      villagers: [
        { role: 'crafter' },
        { role: 'elder' },
      ],
      founderRole: 'woodworker',
      onSelectBuilding: () => {},
    })
  );

  assert.ok(bronzeCatalogEn.includes('data-testid="catalog-era-tabs"'));
  assert.ok(bronzeCatalogEn.includes('data-testid="catalog-era-tab-STONE_AGE"'));
  assert.ok(bronzeCatalogEn.includes('data-testid="catalog-era-tab-BRONZE_AGE"'));
  for (const def of BRONZE_AGE_BUILDING_DEFINITIONS) {
    assert.ok(bronzeCatalogEn.includes(`catalog-card-${def.id}`), `Missing Bronze card ${def.id}`);
  }
  // Requirement hints & Bronze effect summaries
  assert.ok(bronzeCatalogEn.includes('data-testid="catalog-reqs-bronze_watchtower"'));
  assert.ok(bronzeCatalogEn.includes('Requires 11 villagers'));
  assert.ok(bronzeCatalogEn.includes('data-testid="catalog-reqs-bronze_craft_workshop"'));
  assert.ok(bronzeCatalogEn.includes('Requires role: Smith'));
  assert.ok(bronzeCatalogEn.includes('+2 Bronze villager slots / Lv'));
  assert.ok(bronzeCatalogEn.includes('Unlocks Era productivity insights'));
  assert.ok(bronzeCatalogEn.includes('Unlocks Bronze deep-focus presets'));

  // Under-construction Longhouse keeps Market Stall locked by prerequisite
  const wipLonghouse = makeBuilding('lh_wip', 'bronze_longhouse', 1);
  const wipJob: ConstructionJob = {
    id: 'j_lh',
    kind: 'place',
    status: 'ACTIVE',
    definitionId: 'bronze_longhouse',
    buildingId: 'lh_wip',
    crewRequired: 2,
    totalSeconds: 7200,
    remainingSeconds: 5000,
    paidCoins: 120,
    createdAt: 100,
  };
  const bronzeCatalogVi = renderWithLocale(
    'vi',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 25,
      playerCoins: 5000,
      lifetimeFocusMinutes: 5000,
      currentEra: 'BRONZE_AGE',
      placedBuildings: [completedCave, wipLonghouse],
      placedJobs: [wipJob],
      villagers: [{ role: 'crafter' }],
      founderRole: 'elder',
      onSelectBuilding: () => {},
    })
  );
  assert.ok(bronzeCatalogVi.includes('Thời đại Đồ Đồng'));
  assert.ok(bronzeCatalogVi.includes('Nhà Dài Đồng'));
  assert.ok(bronzeCatalogVi.includes('Lò Rèn Đồng'));
  assert.ok(bronzeCatalogVi.includes('Nhà Hội đồng'));
  assert.ok(bronzeCatalogVi.includes('Cần vai trò: Thợ rèn'));
  assert.ok(bronzeCatalogVi.includes('+2 chỗ dân làng Đồ Đồng / Cấp'));
  assert.ok(bronzeCatalogVi.includes('Yêu cầu: Nhà Dài Đồng'));
});

test('5C-2c-1 UI BuildingDetailsModal: shows Longhouse housing slots & upgrade preview, Scribe Hall, and Town Hall effects (EN/VI)', () => {
  const longhouse = makeBuilding('lh_1', 'bronze_longhouse', 1);
  const longhouseEn = renderWithLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      building: longhouse,
      currentEra: 'BRONZE_AGE',
      playerLevel: 15,
      playerCoins: 1000,
      villagers: [{ id: 'v1', role: 'crafter', recruitedAt: 1 }],
      founderRole: 'elder',
      onUpgrade: async () => {},
      onClose: () => {},
      onRemove: async () => {},
    })
  );
  assert.ok(longhouseEn.includes('Provides 2 Bronze villager housing slots'));
  assert.ok(longhouseEn.includes('data-testid="longhouse-upgrade-slots-preview"'));
  assert.ok(longhouseEn.includes('2 → 4 Bronze slots'));

  const longhouseVi = renderWithLocale(
    'vi',
    React.createElement(BuildingDetailsModal, {
      building: longhouse,
      currentEra: 'BRONZE_AGE',
      playerLevel: 15,
      playerCoins: 1000,
      villagers: [{ id: 'v1', role: 'crafter', recruitedAt: 1 }],
      founderRole: 'elder',
      onUpgrade: async () => {},
      onClose: () => {},
      onRemove: async () => {},
    })
  );
  assert.ok(longhouseVi.includes('Cung cấp 2 chỗ ở cho dân làng Đồ Đồng'));
  assert.ok(longhouseVi.includes('2 → 4 chỗ dân Đồ Đồng'));

  const scribeEn = renderWithLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      building: makeBuilding('sh_1', 'bronze_scribe_hall', 1),
      currentEra: 'BRONZE_AGE',
      onClose: () => {},
      onRemove: async () => {},
    })
  );
  assert.ok(scribeEn.includes('Unlocks Era Focus productivity breakdown in Stats'));
  assert.ok(scribeEn.includes('Fixed effect · Cannot be upgraded'));

  const townHallVi = renderWithLocale(
    'vi',
    React.createElement(BuildingDetailsModal, {
      building: makeBuilding('th_1', 'bronze_town_hall', 1),
      currentEra: 'BRONZE_AGE',
      onClose: () => {},
      onRemove: async () => {},
    })
  );
  assert.ok(townHallVi.includes('Mở khóa các mốc tập trung sâu Hội đồng Đồ Đồng (75p, 90p, 120p)'));
});

test('5C-2c-1 UI StatsView: Scribe Hall FOCUS_STAT_UNLOCK gates Era Focus Productivity card cleanly with zero NaN', () => {
  const today = '2026-11-28';
  const stats = buildSimulatedDailyStats(today);

  assert.equal(hasFocusStatUnlock([], ERA_PRODUCTIVITY_STAT_ID), false);
  const completedScribe = makeBuilding('sh_1', 'bronze_scribe_hall', 1);
  assert.equal(hasFocusStatUnlock([completedScribe], ERA_PRODUCTIVITY_STAT_ID), true);
  assert.equal(
    hasFocusStatUnlock([completedScribe], ERA_PRODUCTIVITY_STAT_ID, [
      {
        id: 'j_sh',
        kind: 'place',
        status: 'ACTIVE',
        definitionId: 'bronze_scribe_hall',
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
  assert.ok(lockedVi.includes('Nhà Ghi chép'));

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

test('5C-2c-1 UI TimerView, DurationPresetChips & FocusSceneArea: Town Hall deep presets (75/90/120) and Bronze construction scene', () => {
  const townHall = makeBuilding('th_1', 'bronze_town_hall', 1);
  assert.equal(hasFocusFeatureUnlock([], BRONZE_COUNCIL_PRESET_FEATURE_ID), false);
  assert.equal(hasFocusFeatureUnlock([townHall], BRONZE_COUNCIL_PRESET_FEATURE_ID), true);

  const noCouncilHtml = renderWithLocale(
    'en',
    React.createElement(DurationPresetChips, {
      selectedMinutes: 25,
      onSelectMinutes: () => {},
    })
  );
  assert.equal(noCouncilHtml.includes('data-testid="bronze-council-preset-chips"'), false);

  const withCouncilVi = renderWithLocale(
    'vi',
    React.createElement(DurationPresetChips, {
      selectedMinutes: 90,
      onSelectMinutes: () => {},
      councilPresets: BRONZE_COUNCIL_PRESETS,
    })
  );
  assert.ok(withCouncilVi.includes('data-testid="bronze-council-preset-chips"'));
  assert.ok(withCouncilVi.includes('Tập trung sâu Hội đồng Đồng'));
  assert.ok(withCouncilVi.includes('75m'));
  assert.ok(withCouncilVi.includes('90m'));
  assert.ok(withCouncilVi.includes('120m'));

  // TimerView forwards councilPresets when Town Hall is completed (not while under construction)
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
  assert.ok(timerWithTownHall.includes('data-testid="bronze-council-preset-chips"'));

  // FocusSceneArea renders Bronze construction job with unified sprite lookup & Bronze tool row 1
  const bronzeCiv = {
    ...createInitialCivilizationState(),
    era: 'BRONZE_AGE' as const,
    founderRole: 'crafter' as const,
    villagers: [{ id: 'v1', role: 'elder' as const, recruitedAt: 1 }],
    buildings: [makeBuilding('forge_1', 'bronze_forge', 1)],
    jobs: [
      {
        id: 'j_forge',
        kind: 'place' as const,
        status: 'ACTIVE' as const,
        definitionId: 'bronze_forge',
        buildingId: 'forge_1',
        crewRequired: 2,
        totalSeconds: 10800,
        remainingSeconds: 5400,
        paidCoins: 190,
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
