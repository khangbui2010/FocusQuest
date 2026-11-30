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
import { BRONZE_AGE_BUILDING_DEFINITIONS } from '../../src/core/civilization/buildingCatalog.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import { ConstructionJob } from '../../src/core/civilization/jobs.ts';
import {
  BRONZE_COUNCIL_PRESET_FEATURE_ID,
  ERA_PRODUCTIVITY_STAT_ID,
  hasFocusFeatureUnlock,
  hasFocusStatUnlock,
} from '../../src/ui/utils/focusStatUnlock.ts';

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

test('5C-2c-1b UI BuildingDetailsModal: Longhouse Lv.1->Lv.5 capacity slots preview and 400px modal bounds (EN/VI)', () => {
  const expectedTransitions = [
    { level: 1, enEffect: 'Provides 2 Bronze villager housing slots', enNext: '2 → 4 Bronze slots', viNext: '2 → 4 chỗ dân Đồ Đồng' },
    { level: 2, enEffect: 'Provides 4 Bronze villager housing slots', enNext: '4 → 6 Bronze slots', viNext: '4 → 6 chỗ dân Đồ Đồng' },
    { level: 3, enEffect: 'Provides 6 Bronze villager housing slots', enNext: '6 → 8 Bronze slots', viNext: '6 → 8 chỗ dân Đồ Đồng' },
    { level: 4, enEffect: 'Provides 8 Bronze villager housing slots', enNext: '8 → 10 Bronze slots', viNext: '8 → 10 chỗ dân Đồ Đồng' },
  ] as const;

  for (const step of expectedTransitions) {
    const lh = makeBuilding(`lh_${step.level}`, 'bronze_longhouse', step.level);
    const htmlEn = renderWithLocale(
      'en',
      React.createElement(BuildingDetailsModal, {
        building: lh,
        currentEra: 'BRONZE_AGE',
        playerLevel: 25,
        playerCoins: 5000,
        villagers: [{ id: 'v1', role: 'crafter', recruitedAt: 1 }],
        founderRole: 'elder',
        onUpgrade: async () => {},
        onClose: () => {},
        onRemove: async () => {},
      })
    );
    assert.ok(htmlEn.includes('max-w-[340px]'), 'Modal must constrain width for 400px popup');
    assert.ok(htmlEn.includes(step.enEffect), `Missing Lv.${step.level} EN effect`);
    assert.ok(htmlEn.includes('data-testid="longhouse-upgrade-slots-preview"'));
    assert.ok(htmlEn.includes(step.enNext), `Missing Lv.${step.level} EN preview ${step.enNext}`);

    const htmlVi = renderWithLocale(
      'vi',
      React.createElement(BuildingDetailsModal, {
        building: lh,
        currentEra: 'BRONZE_AGE',
        playerLevel: 25,
        playerCoins: 5000,
        villagers: [{ id: 'v1', role: 'crafter', recruitedAt: 1 }],
        founderRole: 'elder',
        onUpgrade: async () => {},
        onClose: () => {},
        onRemove: async () => {},
      })
    );
    assert.ok(htmlVi.includes(step.viNext), `Missing Lv.${step.level} VI preview ${step.viNext}`);
  }

  // At Lv.5: shows 10 slots active effect and Max Level badge (no upgrade preview)
  const lh5 = makeBuilding('lh_5', 'bronze_longhouse', 5);
  const html5En = renderWithLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      building: lh5,
      currentEra: 'BRONZE_AGE',
      playerLevel: 25,
      playerCoins: 5000,
      villagers: [{ id: 'v1', role: 'crafter', recruitedAt: 1 }],
      founderRole: 'elder',
      onUpgrade: async () => {},
      onClose: () => {},
      onRemove: async () => {},
    })
  );
  assert.ok(html5En.includes('Provides 10 Bronze villager housing slots'));
  assert.ok(html5En.includes('Already at max level'));
  assert.equal(html5En.includes('data-testid="longhouse-upgrade-slots-preview"'), false);
});

test('5C-2c-1b UI BuildingCatalogPanel 400px layout: renders all 10 Bronze buildings with placement limits and Town Hall multi-prerequisites in EN/VI', () => {
  const placed = [
    makeBuilding('cave_1', 'stone_age_study_cave', 5),
    makeBuilding('lh_1', 'bronze_longhouse', 1),
  ];

  for (const locale of ['en', 'vi'] as const) {
    const html = renderWithLocale(
      locale,
      React.createElement(BuildingCatalogPanel, {
        isOpen: true,
        onClose: () => {},
        playerLevel: 20,
        playerCoins: 2000,
        lifetimeFocusMinutes: 2000,
        currentEra: 'BRONZE_AGE',
        placedBuildings: placed,
        placedJobs: [],
        villagers: [{ role: 'crafter' }, { role: 'elder' }],
        founderRole: 'woodworker',
        onSelectBuilding: () => {},
      })
    );

    for (const def of BRONZE_AGE_BUILDING_DEFINITIONS) {
      assert.ok(html.includes(`catalog-card-${def.id}`), `Missing ${def.id} in ${locale}`);
    }
    // Check 400px overflow prevention tokens on buttons & cards
    assert.ok(html.includes('max-w-[165px] truncate'));
    assert.ok(html.includes('data-testid="catalog-reqs-bronze_town_hall"'));
    if (locale === 'en') {
      assert.ok(html.includes('Requires: Bronze Longhouse, Scribe Hall'));
      assert.ok(html.includes('1/1'));
      assert.ok(html.includes('0/2'));
    } else {
      assert.ok(html.includes('Yêu cầu: Nhà Dài Đồng, Nhà Ghi chép'));
      assert.ok(html.includes('1/1'));
      assert.ok(html.includes('0/2'));
    }
  }
});

test('5C-2c-1b UI Under-Construction vs Completed Effect Gating: Scribe Hall & Town Hall stay locked while building and unlock upon completion', () => {
  const today = '2026-11-28';
  const sampleStats = {
    '2026-11-27': {
      date: '2026-11-27',
      totalFocusMinutes: 90,
      completedSessions: 2,
      abandonedSessions: 1,
      coinsEarned: 150,
      xpEarned: 450,
    },
    '2026-11-28': {
      date: '2026-11-28',
      totalFocusMinutes: 60,
      completedSessions: 1,
      abandonedSessions: 0,
      coinsEarned: 120,
      xpEarned: 300,
    },
  };

  const scribeWip = makeBuilding('sh_1', 'bronze_scribe_hall', 1);
  const townHallWip = makeBuilding('th_1', 'bronze_town_hall', 1);
  const activeJobs: ConstructionJob[] = [
    {
      id: 'j_sh',
      kind: 'place',
      status: 'ACTIVE',
      definitionId: 'bronze_scribe_hall',
      buildingId: 'sh_1',
      crewRequired: 2,
      totalSeconds: 7200,
      remainingSeconds: 3000,
      paidCoins: 180,
      createdAt: 1,
    },
    {
      id: 'j_th',
      kind: 'place',
      status: 'PENDING',
      definitionId: 'bronze_town_hall',
      buildingId: 'th_1',
      crewRequired: 4,
      totalSeconds: 14400,
      remainingSeconds: 14400,
      paidCoins: 420,
      createdAt: 2,
    },
  ];

  // While UNDER_CONSTRUCTION -> both effects MUST remain locked
  assert.equal(hasFocusStatUnlock([scribeWip], ERA_PRODUCTIVITY_STAT_ID, activeJobs), false);
  assert.equal(hasFocusFeatureUnlock([townHallWip], BRONZE_COUNCIL_PRESET_FEATURE_ID, activeJobs), false);

  const statsLockedHtml = renderWithLocale(
    'en',
    React.createElement(StatsView, {
      todayStats: sampleStats[today],
      buildings: [scribeWip],
      jobs: activeJobs,
      initialAllDailyStats: sampleStats,
      todayOverride: today,
    })
  );
  assert.ok(statsLockedHtml.includes('data-testid="stats-era-productivity-card" data-unlocked="false"'));

  const timerLockedHtml = renderWithLocale(
    'en',
    React.createElement(TimerView, {
      session: null,
      activeProfile: {
        id: 'p1',
        name: 'Focus',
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
        buildings: [townHallWip],
        jobs: activeJobs,
      },
    })
  );
  assert.equal(timerLockedHtml.includes('data-testid="bronze-council-preset-chips"'), false);

  // Upon completion (jobs: []) -> both effects unlock cleanly with exact Stats metrics (150m / 3 completed = 50m/session, 75% rate)
  assert.equal(hasFocusStatUnlock([scribeWip], ERA_PRODUCTIVITY_STAT_ID, []), true);
  assert.equal(hasFocusFeatureUnlock([townHallWip], BRONZE_COUNCIL_PRESET_FEATURE_ID, []), true);

  const statsUnlockedHtml = renderWithLocale(
    'en',
    React.createElement(StatsView, {
      todayStats: sampleStats[today],
      buildings: [scribeWip],
      jobs: [],
      initialAllDailyStats: sampleStats,
      todayOverride: today,
    })
  );
  assert.ok(statsUnlockedHtml.includes('data-testid="stats-era-productivity-card" data-unlocked="true"'));
  assert.ok(statsUnlockedHtml.includes('50m / session'));
  assert.ok(/data-testid="stats-era-productivity-rate"[^>]*>75%</.test(statsUnlockedHtml));
  assert.equal(statsUnlockedHtml.includes('NaN'), false);

  const timerUnlockedHtml = renderWithLocale(
    'en',
    React.createElement(TimerView, {
      session: null,
      activeProfile: {
        id: 'p1',
        name: 'Focus',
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
        buildings: [townHallWip],
        jobs: [],
      },
    })
  );
  assert.ok(timerUnlockedHtml.includes('data-testid="bronze-council-preset-chips"'));
  assert.ok(timerUnlockedHtml.includes('75m'));
  assert.ok(timerUnlockedHtml.includes('90m'));
  assert.ok(timerUnlockedHtml.includes('120m'));
});
