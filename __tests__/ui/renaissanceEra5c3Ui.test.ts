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

test('5C-3 UI & i18n: Renaissance building bands, new lines (printing_press/observatory), Renaissance villager roles & Era labels resolve cleanly in EN/VI', () => {
  for (const locale of ['en', 'vi'] as const) {
    assert.ok(getLocalizedEraName(locale, 'RENAISSANCE').length > 0);

    for (const def of ALL_BUILDING_DEFINITIONS) {
      if (def.era === 'INDUSTRIAL') continue;
      const renaissanceBand = def.skinBands?.find((b) => b.era === 'RENAISSANCE');
      assert.ok(renaissanceBand, `${def.id} missing RENAISSANCE skinBand`);
      const name = getLocalizedBuildingName(locale, def, undefined, renaissanceBand!.minLevel);
      const desc = getLocalizedBuildingDescription(locale, def, undefined, renaissanceBand!.minLevel);
      assert.ok(name.length > 0 && !name.includes('buildings.'), `${def.id} name leaked in ${locale}`);
      assert.ok(desc.length > 0 && !desc.includes('buildings.'), `${def.id} desc leaked in ${locale}`);
    }

    for (const role of ['banker', 'humanist', 'inventor'] as const) {
      const roleName = getLocalizedVillagerRoleName(locale, role);
      assert.ok(roleName.length > 0 && !roleName.includes('civ.'), `${role} leaked in ${locale}`);
    }
  }

  assert.deepStrictEqual(Object.keys(EN_MESSAGES).sort(), Object.keys(VI_MESSAGES).sort());
});

test('5C-3 UI: BuildingCatalogPanel gates RENAISSANCE tab until RENAISSANCE Era and renders 6 tabs + line_printing_press/line_observatory', () => {
  const medievalHtml = renderWithLocale(
    'en',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 58,
      playerCoins: 35000,
      lifetimeFocusMinutes: 7000,
      currentEra: 'MEDIEVAL',
      placedBuildings: [],
      onSelectBuilding: () => {},
    })
  );
  assert.ok(medievalHtml.includes('data-testid="catalog-era-tab-MEDIEVAL"'));
  assert.ok(!medievalHtml.includes('data-testid="catalog-era-tab-RENAISSANCE"'));
  assert.ok(medievalHtml.includes('data-testid="catalog-era-tabs" class="grid grid-cols-5'));
  assert.ok(!medievalHtml.includes('data-testid="catalog-era-tabs" class="grid grid-cols-6'));
  assertNoRawI18nKeys(medievalHtml, 'BuildingCatalogPanel(MEDIEVAL)');

  for (const locale of ['en', 'vi'] as const) {
    const renaissanceHtml = renderWithLocale(
      locale,
      React.createElement(BuildingCatalogPanel, {
        isOpen: true,
        onClose: () => {},
        playerLevel: 72,
        playerCoins: 60000,
        lifetimeFocusMinutes: 11000,
        currentEra: 'RENAISSANCE',
        placedBuildings: [],
        onSelectBuilding: () => {},
      })
    );
    assert.ok(renaissanceHtml.includes('data-testid="catalog-era-tab-RENAISSANCE"'));
    assert.ok(renaissanceHtml.includes('data-testid="catalog-era-tabs" class="grid grid-cols-6'));
    assert.ok(renaissanceHtml.includes('data-testid="catalog-card-line_printing_press"'));
    assert.ok(renaissanceHtml.includes('data-testid="catalog-card-line_observatory"'));
    assertNoRawI18nKeys(renaissanceHtml, `BuildingCatalogPanel(RENAISSANCE:${locale})`);
  }
});

test('5C-3 UI: BuildingDetailsModal renders 6th Renaissance dwelling tab, Lv.30->31 preview, Renaissance recruitment, buffs, new building modals & Demolish guard', () => {
  const renaissanceVillagers = [
    { id: 'rv_1', era: 'RENAISSANCE' as const, role: 'banker' as const, recruitedAt: 1 },
    { id: 'rv_2', era: 'RENAISSANCE' as const, role: 'humanist' as const, recruitedAt: 2 },
    { id: 'rv_3', era: 'RENAISSANCE' as const, role: 'inventor' as const, recruitedAt: 3 },
  ];

  const dwellingLv30: BuildingInstance = {
    id: 'dw_30',
    definitionId: 'line_dwelling',
    position: { x: 0, y: 0 },
    level: 30,
    placedAt: 1_770_000_000_000,
  };
  const dwellingLv31: BuildingInstance = {
    ...dwellingLv30,
    id: 'dw_31',
    level: 31,
  };
  const pressLv1: BuildingInstance = {
    id: 'press_1',
    definitionId: 'line_printing_press',
    position: { x: 4, y: 0 },
    level: 1,
    placedAt: 1_770_000_000_000,
  };
  const obsLv1: BuildingInstance = {
    id: 'obs_1',
    definitionId: 'line_observatory',
    position: { x: 6, y: 0 },
    level: 1,
    placedAt: 1_770_000_000_000,
  };

  for (const locale of ['en', 'vi'] as const) {
    // 1. Lv.30 in RENAISSANCE -> shows 6-tab bar + Lv.30->31 preview
    const lv30Html = renderWithLocale(
      locale,
      React.createElement(BuildingDetailsModal, {
        building: dwellingLv30,
        onClose: () => {},
        onRemove: async () => {},
        onUpgrade: async () => {},
        onRecruitVillager: async () => {},
        playerLevel: 70,
        playerCoins: 50000,
        currentEra: 'RENAISSANCE',
        villagers: renaissanceVillagers,
      })
    );
    assert.ok(lv30Html.includes('data-testid="dwelling-tier-tabs"'));
    assert.ok(lv30Html.includes('data-testid="dwelling-tier-tab-RENAISSANCE"'));
    assert.ok(lv30Html.includes('grid-cols-6'));
    assert.ok(lv30Html.includes('data-testid="renaissance-hall-upgrade-slots-preview"'));
    assertNoRawI18nKeys(lv30Html, `BuildingDetailsModal(dw30:${locale})`);

    // 2. Lv.31 in RENAISSANCE -> auto-selects RENAISSANCE tab, renders Renaissance roles, buffs, and demolish blocker
    const lv31Html = renderWithLocale(
      locale,
      React.createElement(BuildingDetailsModal, {
        building: dwellingLv31,
        onClose: () => {},
        onRemove: async () => {},
        onUpgrade: async () => {},
        onRecruitVillager: async () => {},
        playerLevel: 70,
        playerCoins: 50000,
        currentEra: 'RENAISSANCE',
        villagers: renaissanceVillagers,
      })
    );
    assert.ok(lv31Html.includes('data-testid="renaissance-hall-village-section"'));
    assert.ok(lv31Html.includes('data-testid="renaissance-hall-capacity-counter"'));
    assert.ok(lv31Html.includes('data-testid="renaissance-role-count-banker"'));
    assert.ok(lv31Html.includes('data-testid="renaissance-role-count-humanist"'));
    assert.ok(lv31Html.includes('data-testid="renaissance-role-count-inventor"'));
    assert.ok(lv31Html.includes('data-testid="selected-renaissance-role-buff-preview"'));
    assert.ok(lv31Html.includes('data-testid="renaissance-hall-buff-summary"'));
    assert.ok(lv31Html.includes('data-testid="demolish-blocked-renaissance-villagers-hint"'));
    assertNoRawI18nKeys(lv31Html, `BuildingDetailsModal(dw31:${locale})`);

    // 3. Printing Press & Observatory Lv.1 render cleanly with skin bands & zero leaked keys
    const pressHtml = renderWithLocale(
      locale,
      React.createElement(BuildingDetailsModal, {
        building: pressLv1,
        onClose: () => {},
        onRemove: async () => {},
        onUpgrade: async () => {},
        playerLevel: 70,
        playerCoins: 50000,
        currentEra: 'RENAISSANCE',
      })
    );
    assertNoRawI18nKeys(pressHtml, `BuildingDetailsModal(press1:${locale})`);

    const obsHtml = renderWithLocale(
      locale,
      React.createElement(BuildingDetailsModal, {
        building: obsLv1,
        onClose: () => {},
        onRemove: async () => {},
        onUpgrade: async () => {},
        playerLevel: 70,
        playerCoins: 50000,
        currentEra: 'RENAISSANCE',
      })
    );
    assertNoRawI18nKeys(obsHtml, `BuildingDetailsModal(obs1:${locale})`);
  }
});

test('5C-3 UI: EraAdvanceModal (Medieval->Renaissance, Renaissance success & Industrial coming later), RewardHelpModal (+800% cap & Renaissance roles), SpriteGallery 7g & VillagerSprite', () => {
  for (const locale of ['en', 'vi'] as const) {
    // 1. Medieval -> Renaissance checklist
    const medievalChecklistHtml = renderWithLocale(
      locale,
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'MEDIEVAL',
        status: {
          enabled: true,
          currentEra: 'MEDIEVAL',
          nextEra: 'RENAISSANCE',
          eligible: true,
          feeCoins: ERA_ADVANCE_FEE_DATA.MEDIEVAL!.feeCoins,
          checks: [
            { id: 'total_focus_minutes', current: 7000, required: 6780, met: true },
            { id: 'fee_coins', current: 35000, required: 30500, met: true },
          ],
        },
        onClose: () => {},
        onAdvanceEra: async () => {},
      })
    );
    assert.ok(medievalChecklistHtml.includes('6780') || medievalChecklistHtml.includes('6,780') || medievalChecklistHtml.includes('6.780'));
    assert.ok(medievalChecklistHtml.includes(locale === 'vi' ? '30.500' : '30,500'));
    assertNoRawI18nKeys(medievalChecklistHtml, `EraAdvanceModal(Medieval->Renaissance:${locale})`);

    // 2. Medieval success banner mentions Renaissance Age now available
    const medievalSuccessHtml = renderWithLocale(
      locale,
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'MEDIEVAL',
        status: null,
        successEra: 'MEDIEVAL',
        paidFeeCoins: 18500,
        onClose: () => {},
        onAdvanceEra: async () => {},
      })
    );
    assert.ok(
      medievalSuccessHtml.includes(EN_MESSAGES['civ.era.renaissanceNowAvailable']) ||
        medievalSuccessHtml.includes(VI_MESSAGES['civ.era.renaissanceNowAvailable'])
    );

    // 3. Renaissance success banner & terminal Industrial coming-later notice
    const renaissanceSuccessHtml = renderWithLocale(
      locale,
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'RENAISSANCE',
        status: null,
        successEra: 'RENAISSANCE',
        paidFeeCoins: 30500,
        onClose: () => {},
        onAdvanceEra: async () => {},
      })
    );
    assert.ok(renaissanceSuccessHtml.includes('data-testid="era-advance-success-view"'));
    assert.ok(
      renaissanceSuccessHtml.includes(EN_MESSAGES['civ.era.successRenaissance']) ||
        renaissanceSuccessHtml.includes(VI_MESSAGES['civ.era.successRenaissance'])
    );
    assert.ok(
      renaissanceSuccessHtml.includes(EN_MESSAGES['civ.era.industrialNowAvailable']) ||
        renaissanceSuccessHtml.includes(VI_MESSAGES['civ.era.industrialNowAvailable'])
    );
    assertNoRawI18nKeys(renaissanceSuccessHtml, `EraAdvanceModal(RenaissanceSuccess:${locale})`);

    // 4. Renaissance terminal view (nextEra: null)
    const renaissanceTerminalHtml = renderWithLocale(
      locale,
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'RENAISSANCE',
        status: {
          enabled: true,
          currentEra: 'RENAISSANCE',
          nextEra: null,
          eligible: false,
          feeCoins: 0,
          checks: [],
        },
        onClose: () => {},
        onAdvanceEra: async () => {},
      })
    );
    assert.ok(renaissanceTerminalHtml.includes('data-testid="era-already-advanced-view"'));
    assert.ok(
      renaissanceTerminalHtml.includes(EN_MESSAGES['civ.era.industrialComingLater']) ||
        renaissanceTerminalHtml.includes(VI_MESSAGES['civ.era.industrialComingLater'])
    );
    assertNoRawI18nKeys(renaissanceTerminalHtml, `EraAdvanceModal(RenaissanceTerminal:${locale})`);

    // 5. RewardHelpModal 800% cap & Renaissance roles
    const helpHtml = renderWithLocale(
      locale,
      React.createElement(RewardHelpModal, { isOpen: true, onClose: () => {} })
    );
    assert.ok(helpHtml.includes('800%'));
    assert.ok(helpHtml.includes('18'));
    assert.ok(helpHtml.includes(locale === 'en' ? 'Banker' : 'Chủ ngân hàng'));
    assert.ok(helpHtml.includes(locale === 'en' ? 'Humanist' : 'Học giả nhân văn'));
    assert.ok(helpHtml.includes(locale === 'en' ? 'Inventor' : 'Nhà phát minh'));
    assert.ok(helpHtml.includes(locale === 'en' ? 'Renaissance Guild' : 'Hội Phục Hưng'));
    assertNoRawI18nKeys(helpHtml, `RewardHelpModal:${locale}`);

    // 6. Renaissance VillagerSprite placeholder filter & testid
    const vHtml = renderWithLocale(
      locale,
      React.createElement(VillagerSprite, {
        testId: 'map-villager-rv_test',
        era: 'RENAISSANCE',
        role: 'banker',
        animation: 'idle',
      })
    );
    assert.ok(vHtml.includes('data-testid="map-villager-rv_test"'));
    assert.ok(vHtml.includes('hue-rotate(305deg)'));
  }

  // 7. SpriteGallery 7g Renaissance villagers section
  const galleryHtml = renderWithLocale('en', React.createElement(SpriteGallery, {}));
  assert.ok(galleryHtml.includes('data-testid="gallery-renaissance-villagers-section"'));
  assert.ok(galleryHtml.includes('data-testid="gallery-renaissance-villager-banker"'));
  assert.ok(galleryHtml.includes('data-testid="gallery-renaissance-villager-humanist"'));
  assert.ok(galleryHtml.includes('data-testid="gallery-renaissance-villager-inventor"'));
});

test('5C-3 DevTools & State Migration: renaissance_ready, renaissance_started, DEV_MEET_ERA_REQUIREMENTS RENAISSANCE, applyDevRecruitFree & sanitizeImportedBundle', () => {
  const fixedNow = 1_770_000_000_000;

  // 1. renaissance_ready preset
  const ready = buildDevPresetState('renaissance_ready', fixedNow);
  assert.equal(ready.civ.era, 'MEDIEVAL');
  assert.equal(validateCivilizationState(ready.civ).isValid, true);
  assert.ok(ready.economy.focusCoins >= ERA_ADVANCE_FEE_DATA.MEDIEVAL!.feeCoins);
  const readyEval = buildEraEvaluationSummary(ready.civ, ready.economy, ready.dailyStats);
  assert.equal(readyEval.nextEra, 'RENAISSANCE');
  assert.equal(readyEval.eligible, true);

  // 2. renaissance_started preset
  const started = buildDevPresetState('renaissance_started', fixedNow);
  assert.equal(started.civ.era, 'RENAISSANCE');
  assert.equal(validateCivilizationState(started.civ).isValid, true);
  assert.ok(started.civ.buildings.some((b: BuildingInstance) => b.definitionId === 'line_printing_press'));
  assert.ok(started.civ.buildings.some((b: BuildingInstance) => b.definitionId === 'line_observatory'));
  assert.equal(
    (started.civ.villagers ?? []).filter((v: Villager) => v.era === 'RENAISSANCE').length,
    3
  );

  // 3. applyDevMeetEraRequirements targetEra='RENAISSANCE'
  const met = applyDevMeetEraRequirements({
    civ: createInitialCivilizationState(),
    economy: { focusCoins: 0, totalXP: 0, level: 1 },
    dailyStats: {},
    targetEra: 'RENAISSANCE',
    nowMs: fixedNow,
  });
  assert.equal(met.civ.era, 'MEDIEVAL');
  assert.ok(met.economy.focusCoins >= ERA_ADVANCE_FEE_DATA.MEDIEVAL!.feeCoins);
  const metEval = buildEraEvaluationSummary(met.civ, met.economy, met.dailyStats);
  assert.equal(metEval.eligible, true);

  // 4. applyDevRecruitFree('banker') inside renaissance_started
  const recruited = applyDevRecruitFree(started.civ, 'banker', fixedNow + 500);
  assert.equal(validateCivilizationState(recruited).isValid, true);
  assert.equal(
    (recruited.villagers ?? []).filter((v: Villager) => v.era === 'RENAISSANCE').length,
    4
  );

  // 5. sanitizeImportedBundle preserves implemented RENAISSANCE era and downgrades unimplemented INDUSTRIAL to STONE_AGE
  const sanitizedRenaissance = sanitizeImportedBundle({
    version: 1,
    exportedAt: fixedNow,
    economy: ready.economy,
    civilization: started.civ,
    quests: started.questState,
    dailyStats: started.dailyStats,
  });
  assert.equal(sanitizedRenaissance.civ.era, 'RENAISSANCE');

  const sanitizedFuture = sanitizeImportedBundle({
    version: 1,
    exportedAt: fixedNow,
    economy: ready.economy,
    civilization: { ...started.civ, era: 'ELECTRIC' },
    quests: started.questState,
    dailyStats: started.dailyStats,
  });
  assert.equal(sanitizedFuture.civ.era, 'STONE_AGE');

  // 6. DevGodModePanel renders Renaissance buttons cleanly
  const devHtml = renderToString(
    React.createElement(DevGodModePanel, {
      onRefreshState: async () => {},
      isOpen: true,
    })
  );
  assert.ok(devHtml.includes('renaissance_ready'));
  assert.ok(devHtml.includes('renaissance_started'));
  assert.ok(devHtml.includes('data-testid="dev-meet-renaissance-era-requirements"'));
});
