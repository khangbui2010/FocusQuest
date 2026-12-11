import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';

import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { SupportedLocale } from '../../src/i18n/types.ts';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES } from '../../src/i18n/locales/vi.ts';
import { ALL_BUILDING_DEFINITIONS } from '../../src/core/civilization/buildingCatalog.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import {
  createInitialCivilizationState,
  validateCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import { ERA_ADVANCE_FEE_DATA } from '../../src/core/civilization/eraRules.ts';
import { Villager } from '../../src/core/civilization/villager.ts';
import { BuildingCatalogPanel } from '../../src/ui/components/civilization/BuildingCatalogPanel.tsx';
import { BuildingDetailsModal } from '../../src/ui/components/civilization/BuildingDetailsModal.tsx';
import { EraAdvanceModal } from '../../src/ui/components/civilization/EraAdvanceModal.tsx';
import { SpriteGallery } from '../../src/ui/components/civilization/SpriteGallery.tsx';
import { VillagerSprite } from '../../src/ui/components/civilization/VillagerSprite.tsx';
import { RewardHelpModal } from '../../src/ui/components/RewardHelpModal.tsx';
import { StatsView } from '../../src/ui/components/StatsView.tsx';
import {
  getLocalizedBuildingDescription,
  getLocalizedBuildingName,
  getLocalizedEraName,
  getLocalizedVillagerRoleName,
} from '../../src/ui/utils/buildingI18n.ts';
import {
  applyDevMeetEraRequirements,
  applyDevRecruitFree,
  buildDevPresetState,
  buildEraEvaluationSummary,
  sanitizeImportedBundle,
} from '../../src/dev/devStateHelpers.ts';
import { DevGodModePanel } from '../../src/dev/DevGodModePanel.tsx';

function renderWithLocale(locale: SupportedLocale, element: React.ReactElement): string {
  return renderToString(React.createElement(I18nProvider, { locale }, element));
}

function assertNoRawI18nKeys(html: string, context: string): void {
  const leakPattern = /\b(?:buildings|civ|stats|help|timer|eras|awards)\.[a-zA-Z0-9_.-]+/;
  const match = html.match(leakPattern);
  assert.equal(match, null, `Found leaked raw i18n key "${match?.[0]}" in ${context}`);
}

test('5C-2 UI & i18n: Medieval building bands, new lines (windmill/keep), Medieval villager roles & Era labels resolve cleanly in EN/VI', () => {
  for (const locale of ['en', 'vi'] as const) {
    assert.ok(getLocalizedEraName(locale, 'MEDIEVAL').length > 0);

    for (const def of ALL_BUILDING_DEFINITIONS) {
      if (def.era === 'RENAISSANCE') continue;
      const medievalBand = def.skinBands?.find((b) => b.era === 'MEDIEVAL');
      assert.ok(medievalBand, `${def.id} missing MEDIEVAL skinBand`);
      const name = getLocalizedBuildingName(locale, def, undefined, medievalBand!.minLevel);
      const desc = getLocalizedBuildingDescription(locale, def, undefined, medievalBand!.minLevel);
      assert.ok(name.length > 0 && !name.includes('buildings.'), `${def.id} name leaked in ${locale}`);
      assert.ok(desc.length > 0 && !desc.includes('buildings.'), `${def.id} desc leaked in ${locale}`);
    }

    for (const role of ['knight', 'scribe', 'master_carpenter'] as const) {
      const roleName = getLocalizedVillagerRoleName(locale, role);
      assert.ok(roleName.length > 0 && !roleName.includes('civ.'), `${role} leaked in ${locale}`);
    }
  }

  assert.deepStrictEqual(Object.keys(EN_MESSAGES).sort(), Object.keys(VI_MESSAGES).sort());
});

test('5C-2 UI: BuildingCatalogPanel gates MEDIEVAL tab until MEDIEVAL Era and renders 5 tabs + line_windmill/line_keep', () => {
  const classicalHtml = renderWithLocale(
    'en',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 48,
      playerCoins: 15000,
      lifetimeFocusMinutes: 5500,
      currentEra: 'CLASSICAL',
      placedBuildings: [],
      onSelectBuilding: () => {},
    })
  );
  assert.ok(classicalHtml.includes('data-testid="catalog-era-tab-CLASSICAL"'));
  assert.ok(!classicalHtml.includes('data-testid="catalog-era-tab-MEDIEVAL"'));
  assert.ok(classicalHtml.includes('data-testid="catalog-era-tabs" class="grid grid-cols-4'));
  assert.ok(!classicalHtml.includes('data-testid="catalog-era-tabs" class="grid grid-cols-5'));
  assertNoRawI18nKeys(classicalHtml, 'BuildingCatalogPanel(CLASSICAL)');

  for (const locale of ['en', 'vi'] as const) {
    const medievalHtml = renderWithLocale(
      locale,
      React.createElement(BuildingCatalogPanel, {
        isOpen: true,
        onClose: () => {},
        playerLevel: 54,
        playerCoins: 30000,
        lifetimeFocusMinutes: 8000,
        currentEra: 'MEDIEVAL',
        placedBuildings: [],
        onSelectBuilding: () => {},
      })
    );
    assert.ok(medievalHtml.includes('data-testid="catalog-era-tab-MEDIEVAL"'));
    assert.ok(medievalHtml.includes('data-testid="catalog-era-tabs" class="grid grid-cols-5'));
    assert.ok(medievalHtml.includes('data-testid="catalog-card-line_windmill"'));
    assert.ok(medievalHtml.includes('data-testid="catalog-card-line_keep"'));
    assertNoRawI18nKeys(medievalHtml, `BuildingCatalogPanel(MEDIEVAL:${locale})`);
  }
});

test('5C-2 UI: BuildingDetailsModal renders 5th Medieval dwelling tab, Lv.22->23 preview, Medieval recruitment, buffs, Keep unlock & Demolish guard', () => {
  const medievalVillagers = [
    { id: 'mv_1', era: 'MEDIEVAL' as const, role: 'knight' as const, recruitedAt: 1 },
    { id: 'mv_2', era: 'MEDIEVAL' as const, role: 'scribe' as const, recruitedAt: 2 },
    { id: 'mv_3', era: 'MEDIEVAL' as const, role: 'master_carpenter' as const, recruitedAt: 3 },
  ];

  const dwellingLv22: BuildingInstance = {
    id: 'dw_22',
    definitionId: 'line_dwelling',
    position: { x: 0, y: 0 },
    level: 22,
    placedAt: 1_770_000_000_000,
  };
  const dwellingLv23: BuildingInstance = {
    ...dwellingLv22,
    id: 'dw_23',
    level: 23,
  };
  const keepLv1: BuildingInstance = {
    id: 'keep_1',
    definitionId: 'line_keep',
    position: { x: 4, y: 0 },
    level: 1,
    placedAt: 1_770_000_000_000,
  };

  for (const locale of ['en', 'vi'] as const) {
    // 1. Lv.22 in MEDIEVAL -> shows 5-tab bar + Lv.22->23 preview
    const lv22Html = renderWithLocale(
      locale,
      React.createElement(BuildingDetailsModal, {
        building: dwellingLv22,
        onClose: () => {},
        onRemove: async () => {},
        onUpgrade: async () => {},
        onRecruitVillager: async () => {},
        playerLevel: 55,
        playerCoins: 30000,
        currentEra: 'MEDIEVAL',
        villagers: medievalVillagers,
      })
    );
    assert.ok(lv22Html.includes('data-testid="dwelling-tier-tabs"'));
    assert.ok(lv22Html.includes('data-testid="dwelling-tier-tab-MEDIEVAL"'));
    assert.ok(lv22Html.includes('data-testid="medieval-hall-upgrade-slots-preview"'));
    assertNoRawI18nKeys(lv22Html, `BuildingDetailsModal(dw22:${locale})`);

    // 2. Lv.23 in MEDIEVAL -> auto-selects MEDIEVAL tab, renders Medieval roles, buffs, and demolish blocker
    const lv23Html = renderWithLocale(
      locale,
      React.createElement(BuildingDetailsModal, {
        building: dwellingLv23,
        onClose: () => {},
        onRemove: async () => {},
        onUpgrade: async () => {},
        onRecruitVillager: async () => {},
        playerLevel: 55,
        playerCoins: 30000,
        currentEra: 'MEDIEVAL',
        villagers: medievalVillagers,
      })
    );
    assert.ok(lv23Html.includes('data-testid="medieval-hall-village-section"'));
    assert.ok(lv23Html.includes('data-testid="medieval-hall-capacity-counter"'));
    assert.ok(lv23Html.includes('data-testid="medieval-role-count-knight"'));
    assert.ok(lv23Html.includes('data-testid="medieval-role-count-scribe"'));
    assert.ok(lv23Html.includes('data-testid="medieval-role-count-master_carpenter"'));
    assert.ok(lv23Html.includes('data-testid="medieval-hall-buff-summary"'));
    assert.ok(lv23Html.includes('data-testid="demolish-blocked-medieval-villagers-hint"'));
    assertNoRawI18nKeys(lv23Html, `BuildingDetailsModal(dw23:${locale})`);

    // 3. Keep Lv.1 renders Medieval ROI functional unlock
    const keepHtml = renderWithLocale(
      locale,
      React.createElement(BuildingDetailsModal, {
        building: keepLv1,
        onClose: () => {},
        onRemove: async () => {},
        onUpgrade: async () => {},
        playerLevel: 55,
        playerCoins: 30000,
        currentEra: 'MEDIEVAL',
      })
    );
    assert.ok(keepHtml.includes('ROI'));
    assertNoRawI18nKeys(keepHtml, `BuildingDetailsModal(keep1:${locale})`);
  }
});

test('5C-2 UI: EraAdvanceModal (Classical->Medieval & Medieval terminal), StatsView (Medieval ROI card), RewardHelpModal & SpriteGallery 7f', () => {
  for (const locale of ['en', 'vi'] as const) {
    // 1. Classical -> Medieval checklist
    const classicalChecklistHtml = renderWithLocale(
      locale,
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'CLASSICAL',
        status: {
          enabled: true,
          currentEra: 'CLASSICAL',
          nextEra: 'MEDIEVAL',
          eligible: true,
          feeCoins: ERA_ADVANCE_FEE_DATA.CLASSICAL!.feeCoins,
          checks: [
            { id: 'total_focus_minutes', current: 4500, required: 4200, met: true },
            { id: 'fee_coins', current: 20000, required: 18500, met: true },
          ],
        },
        onClose: () => {},
        onAdvanceEra: async () => {},
      })
    );
    assert.ok(classicalChecklistHtml.includes('4200') || classicalChecklistHtml.includes('4,200'));
    assert.ok(
      classicalChecklistHtml.includes('18.5K') ||
        classicalChecklistHtml.includes('18,500') ||
        classicalChecklistHtml.includes('18500')
    );
    assertNoRawI18nKeys(classicalChecklistHtml, `EraAdvanceModal(Classical->Medieval:${locale})`);

    // 2. Medieval success banner
    const medievalSuccessHtml = renderWithLocale(
      locale,
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'MEDIEVAL',
        status: null,
        successEra: 'MEDIEVAL',
        paidFeeCoins: 24500,
        onClose: () => {},
        onAdvanceEra: async () => {},
      })
    );
    assert.ok(medievalSuccessHtml.includes('data-testid="era-advance-success-view"'));
    assert.ok(medievalSuccessHtml.includes(EN_MESSAGES['civ.era.renaissanceNowAvailable']) || medievalSuccessHtml.includes(VI_MESSAGES['civ.era.renaissanceNowAvailable']));
    assertNoRawI18nKeys(medievalSuccessHtml, `EraAdvanceModal(MedievalSuccess:${locale})`);

    // 3. Classical success banner mentions Medieval Age now available
    const classicalSuccessHtml = renderWithLocale(
      locale,
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'CLASSICAL',
        status: null,
        successEra: 'CLASSICAL',
        paidFeeCoins: 12100,
        onClose: () => {},
        onAdvanceEra: async () => {},
      })
    );
    assert.ok(
      classicalSuccessHtml.includes(EN_MESSAGES['civ.era.medievalNowAvailable']) ||
        classicalSuccessHtml.includes(VI_MESSAGES['civ.era.medievalNowAvailable'])
    );

    // 4. StatsView Keep Medieval ROI card (locked vs unlocked)
    const statsLocked = renderWithLocale(
      locale,
      React.createElement(StatsView, {
        todayStats: null,
        buildings: [],
        initialAllDailyStats: {},
      })
    );
    assert.ok(statsLocked.includes('data-testid="stats-medieval-roi-card"'));
    assert.ok(statsLocked.includes('data-unlocked="false"'));
    assert.ok(statsLocked.includes('data-testid="stats-medieval-roi-locked-hint"'));
    assertNoRawI18nKeys(statsLocked, `StatsView(MedievalLocked:${locale})`);

    const keepBuilding: BuildingInstance = {
      id: 'keep_1',
      definitionId: 'line_keep',
      position: { x: 0, y: 0 },
      level: 1,
      placedAt: 100,
    };
    const statsUnlocked = renderWithLocale(
      locale,
      React.createElement(StatsView, {
        todayStats: {
          date: '2026-10-14',
          totalFocusMinutes: 120,
          completedFocusMinutes: 120,
          completedSessions: 2,
          abandonedSessions: 0,
          coinsEarned: 360,
          xpEarned: 600,
        },
        todayOverride: '2026-10-14',
        buildings: [keepBuilding],
        civilizationState: {
          ...createInitialCivilizationState(),
          era: 'MEDIEVAL',
          buildings: [keepBuilding],
          villagers: [],
        },
        initialAllDailyStats: {
          '2026-10-08': {
            date: '2026-10-08',
            totalFocusMinutes: 60,
            completedFocusMinutes: 60,
            completedSessions: 1,
            abandonedSessions: 0,
            coinsEarned: 180,
            xpEarned: 300,
          },
          '2026-10-14': {
            date: '2026-10-14',
            totalFocusMinutes: 120,
            completedFocusMinutes: 120,
            completedSessions: 2,
            abandonedSessions: 0,
            coinsEarned: 360,
            xpEarned: 600,
          },
        },
      })
    );
    assert.ok(statsUnlocked.includes('data-testid="stats-medieval-roi-card" data-unlocked="true"'));
    assert.ok(statsUnlocked.includes('data-testid="stats-medieval-roi-cph"'));
    assert.ok(statsUnlocked.includes('data-testid="stats-medieval-roi-bonus"'));
    assert.ok(statsUnlocked.includes('data-testid="stats-medieval-roi-total28"'));
    assert.ok(statsUnlocked.includes('data-testid="stats-medieval-roi-weeks"'));
    assert.ok(statsUnlocked.includes('data-testid="stats-medieval-roi-week-4"'));
    assert.ok(statsUnlocked.includes('data-testid="stats-medieval-roi-era-contribs"'));
    assert.ok(statsUnlocked.includes('data-testid="stats-medieval-roi-era-MEDIEVAL"'));
    assert.ok(statsUnlocked.includes('180'));
    assertNoRawI18nKeys(statsUnlocked, `StatsView(MedievalUnlocked:${locale})`);

    // 5. RewardHelpModal 625% cap & Medieval roles
    const helpHtml = renderWithLocale(
      locale,
      React.createElement(RewardHelpModal, { isOpen: true, onClose: () => {} })
    );
    assert.ok(helpHtml.includes('625%'));
    assert.ok(helpHtml.includes(locale === 'en' ? 'Knight' : 'Kỵ sĩ'));
    assert.ok(helpHtml.includes(locale === 'en' ? 'Scribe' : 'Thư lại'));
    assert.ok(helpHtml.includes(locale === 'en' ? 'Master Carpenter' : 'Thợ cả'));
    assert.ok(helpHtml.includes(locale === 'en' ? 'Medieval Guild' : 'Hội Trung Cổ'));
    assertNoRawI18nKeys(helpHtml, `RewardHelpModal:${locale}`);

    // 6. Medieval VillagerSprite placeholder filter & testid
    const vHtml = renderWithLocale(
      locale,
      React.createElement(VillagerSprite, {
        testId: 'map-villager-mv_test',
        era: 'MEDIEVAL',
        role: 'knight',
        animation: 'idle',
      })
    );
    assert.ok(vHtml.includes('data-testid="map-villager-mv_test"'));
    assert.ok(vHtml.includes('hue-rotate(15deg)'));
  }

  // 7. SpriteGallery 7f Medieval villagers section
  const galleryHtml = renderWithLocale('en', React.createElement(SpriteGallery, {}));
  assert.ok(galleryHtml.includes('data-testid="gallery-medieval-villagers-section"'));
  assert.ok(galleryHtml.includes('data-testid="gallery-medieval-villager-knight"'));
  assert.ok(galleryHtml.includes('data-testid="gallery-medieval-villager-scribe"'));
  assert.ok(galleryHtml.includes('data-testid="gallery-medieval-villager-master_carpenter"'));
});

test('5C-2 DevTools & State Migration: medieval_ready, medieval_started, DEV_MEET_ERA_REQUIREMENTS MEDIEVAL, applyDevRecruitFree & sanitizeImportedBundle', () => {
  const fixedNow = 1_770_000_000_000;

  // 1. medieval_ready preset
  const ready = buildDevPresetState('medieval_ready', fixedNow);
  assert.equal(ready.civ.era, 'CLASSICAL');
  assert.equal(validateCivilizationState(ready.civ).isValid, true);
  assert.ok(ready.economy.focusCoins >= ERA_ADVANCE_FEE_DATA.CLASSICAL!.feeCoins);
  const readyEval = buildEraEvaluationSummary(ready.civ, ready.economy, ready.dailyStats);
  assert.equal(readyEval.nextEra, 'MEDIEVAL');
  assert.equal(readyEval.eligible, true);

  // 2. medieval_started preset
  const started = buildDevPresetState('medieval_started', fixedNow);
  assert.equal(started.civ.era, 'MEDIEVAL');
  assert.equal(validateCivilizationState(started.civ).isValid, true);
  assert.ok(started.civ.buildings.some((b: BuildingInstance) => b.definitionId === 'line_windmill'));
  assert.ok(started.civ.buildings.some((b: BuildingInstance) => b.definitionId === 'line_keep'));
  assert.equal(
    (started.civ.villagers ?? []).filter((v: Villager) => v.era === 'MEDIEVAL').length,
    3
  );

  // 3. applyDevMeetEraRequirements targetEra='MEDIEVAL'
  const met = applyDevMeetEraRequirements({
    civ: createInitialCivilizationState(),
    economy: { focusCoins: 0, totalXP: 0, level: 1 },
    dailyStats: {},
    targetEra: 'MEDIEVAL',
    nowMs: fixedNow,
  });
  assert.equal(met.civ.era, 'CLASSICAL');
  assert.ok(met.economy.focusCoins >= ERA_ADVANCE_FEE_DATA.CLASSICAL!.feeCoins);
  const metEval = buildEraEvaluationSummary(met.civ, met.economy, met.dailyStats);
  assert.equal(metEval.eligible, true);

  // 4. applyDevRecruitFree('knight') inside medieval_started
  const recruited = applyDevRecruitFree(started.civ, 'knight', fixedNow + 500);
  assert.equal(validateCivilizationState(recruited).isValid, true);
  assert.equal(
    (recruited.villagers ?? []).filter((v: Villager) => v.era === 'MEDIEVAL').length,
    4
  );

  // 5. sanitizeImportedBundle preserves implemented MEDIEVAL/RENAISSANCE era and downgrades unimplemented INDUSTRIAL to STONE_AGE
  const sanitizedMedieval = sanitizeImportedBundle({
    version: 1,
    exportedAt: fixedNow,
    economy: ready.economy,
    civilization: started.civ,
    quests: started.questState,
    dailyStats: started.dailyStats,
  });
  assert.equal(sanitizedMedieval.civ.era, 'MEDIEVAL');

  const sanitizedFuture = sanitizeImportedBundle({
    version: 1,
    exportedAt: fixedNow,
    economy: ready.economy,
    civilization: { ...started.civ, era: 'INDUSTRIAL' },
    quests: started.questState,
    dailyStats: started.dailyStats,
  });
  assert.equal(sanitizedFuture.civ.era, 'STONE_AGE');

  // 6. DevGodModePanel renders Medieval buttons cleanly
  const devHtml = renderToString(
    React.createElement(DevGodModePanel, {
      onRefreshState: async () => {},
      isOpen: true,
    })
  );
  assert.ok(devHtml.includes('medieval_ready'));
  assert.ok(devHtml.includes('medieval_started'));
  assert.ok(devHtml.includes('data-testid="dev-meet-medieval-era-requirements"'));
});
