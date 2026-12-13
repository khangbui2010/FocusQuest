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

test('5C-2c-1b UI BuildingDetailsModal: Dwelling Lv.5->Lv.10 Bronze capacity slots preview and 400px modal bounds (EN/VI)', () => {
  const expectedTransitions = [
    { level: 5, enTab: 'Bronze Lv.6–10 (0/0)', enNext: '0 → 2 Bronze slots', viNext: '0 → 2 chỗ dân Đồ Đồng' },
    { level: 6, enTab: 'Bronze Lv.6–10 (0/2)', enNext: '2 → 4 Bronze slots', viNext: '2 → 4 chỗ dân Đồ Đồng' },
    { level: 7, enTab: 'Bronze Lv.6–10 (0/4)', enNext: '4 → 6 Bronze slots', viNext: '4 → 6 chỗ dân Đồ Đồng' },
    { level: 8, enTab: 'Bronze Lv.6–10 (0/6)', enNext: '6 → 8 Bronze slots', viNext: '6 → 8 chỗ dân Đồ Đồng' },
    { level: 9, enTab: 'Bronze Lv.6–10 (0/8)', enNext: '8 → 10 Bronze slots', viNext: '8 → 10 chỗ dân Đồ Đồng' },
  ] as const;

  for (const step of expectedTransitions) {
    const dw = makeBuilding(`dw_${step.level}`, 'line_dwelling', step.level);
    const htmlEn = renderWithLocale(
      'en',
      React.createElement(BuildingDetailsModal, {
        building: dw,
        currentEra: 'BRONZE_AGE',
        playerLevel: 25,
        playerCoins: 5000,
        villagers: [{ id: 'v1', era: 'STONE_AGE', role: 'crafter', recruitedAt: 1 }],
        founderRole: 'elder',
        onUpgrade: async () => {},
        onClose: () => {},
        onRemove: async () => {},
      })
    );
    assert.ok(htmlEn.includes('max-w-[340px]'), 'Modal must constrain width for 400px popup');
    assert.ok(htmlEn.includes(step.enTab), `Missing Lv.${step.level} EN tab ${step.enTab}`);
    assert.ok(htmlEn.includes('data-testid="longhouse-upgrade-slots-preview"'));
    assert.ok(htmlEn.includes(step.enNext), `Missing Lv.${step.level} EN preview ${step.enNext}`);

    const htmlVi = renderWithLocale(
      'vi',
      React.createElement(BuildingDetailsModal, {
        building: dw,
        currentEra: 'BRONZE_AGE',
        playerLevel: 25,
        playerCoins: 5000,
        villagers: [{ id: 'v1', era: 'STONE_AGE', role: 'crafter', recruitedAt: 1 }],
        founderRole: 'elder',
        onUpgrade: async () => {},
        onClose: () => {},
        onRemove: async () => {},
      })
    );
    assert.ok(htmlVi.includes(step.viNext), `Missing Lv.${step.level} VI preview ${step.viNext}`);
  }

  // At Lv.10 in BRONZE_AGE: shows 10 Bronze slots and Max Level badge (no upgrade preview)
  const dw10 = makeBuilding('dw_10', 'line_dwelling', 10);
  const html10En = renderWithLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      building: dw10,
      currentEra: 'BRONZE_AGE',
      playerLevel: 25,
      playerCoins: 5000,
      villagers: [{ id: 'v1', era: 'STONE_AGE', role: 'crafter', recruitedAt: 1 }],
      founderRole: 'elder',
      onUpgrade: async () => {},
      onClose: () => {},
      onRemove: async () => {},
    })
  );
  assert.ok(html10En.includes('Bronze Lv.6–10 (0/10)'));
  assert.ok(html10En.includes('Already at max level'));
  assert.equal(html10En.includes('data-testid="longhouse-upgrade-slots-preview"'), false);
});

test('5C-2c-1b UI BuildingCatalogPanel 400px layout: renders all 3 Bronze lines with placement limits and effect lanes in EN/VI', () => {
  const placed = [
    makeBuilding('dw_1', 'line_dwelling', 5),
    makeBuilding('co_1', 'line_council', 1),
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
        villagers: [{ role: 'crafter', era: 'STONE_AGE' }, { role: 'elder', era: 'STONE_AGE' }],
        founderRole: 'woodworker',
        onSelectBuilding: () => {},
      })
    );

    assert.equal(BRONZE_AGE_BUILDING_DEFINITIONS.length, 3);
    for (const def of BRONZE_AGE_BUILDING_DEFINITIONS) {
      assert.ok(html.includes(`catalog-card-${def.id}`), `Missing ${def.id} in ${locale}`);
      assert.ok(html.includes(`catalog-effects-${def.id}`), `Missing effects ${def.id} in ${locale}`);
    }
    // P8.10: full prices wrap cleanly on 400px instead of truncating inside narrow buttons
    assert.ok(!html.includes('max-w-[165px] truncate'));
    assert.ok(html.includes('flex-wrap'));
    assert.ok(html.includes('1/1'));
    assert.ok(html.includes('0/2'));
  }
});

test('5C-2c-1b UI Under-Construction vs Completed Effect Gating: Wisdom Lv.6 & Council Hall stay locked while building and unlock upon completion', () => {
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

  const scribeWip = makeBuilding('sh_1', 'line_wisdom', 6);
  const townHallWip = makeBuilding('th_1', 'line_council', 1);
  const activeJobs: ConstructionJob[] = [
    {
      id: 'j_sh',
      kind: 'place',
      status: 'ACTIVE',
      definitionId: 'line_wisdom',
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
      definitionId: 'line_council',
      buildingId: 'th_1',
      crewRequired: 4,
      totalSeconds: 14400,
      remainingSeconds: 14400,
      paidCoins: 420,
      createdAt: 2,
    },
  ];

  // While UNDER_CONSTRUCTION -> StatsView unlock MUST remain locked; presets stay removed
  assert.equal(hasFocusStatUnlock([scribeWip], ERA_PRODUCTIVITY_STAT_ID, activeJobs), false);
  assert.equal(hasFocusFeatureUnlock([townHallWip], 'focus_preset_bronze_council', activeJobs), false);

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
  assert.equal(timerLockedHtml.includes('data-testid="duration-preset-chips"'), false);
  assert.equal(timerLockedHtml.includes('data-testid="bronze-council-preset-chips"'), false);

  // Upon completion (jobs: []) -> StatsView unlocks cleanly (150m / 3 completed = 50m/session, 75% rate), presets stay removed
  assert.equal(hasFocusStatUnlock([scribeWip], ERA_PRODUCTIVITY_STAT_ID, []), true);
  assert.equal(hasFocusFeatureUnlock([townHallWip], 'focus_preset_bronze_council', []), false);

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
  assert.equal(timerUnlockedHtml.includes('data-testid="duration-preset-chips"'), false);
  assert.equal(timerUnlockedHtml.includes('data-testid="bronze-council-preset-chips"'), false);
  assert.ok(timerUnlockedHtml.includes('data-testid="hours-display"'));
});
