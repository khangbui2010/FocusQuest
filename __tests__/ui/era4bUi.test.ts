import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';

import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { SupportedLocale } from '../../src/i18n/types.ts';
import { BuildingCatalogPanel } from '../../src/ui/components/civilization/BuildingCatalogPanel.tsx';
import { BuildingDetailsModal } from '../../src/ui/components/civilization/BuildingDetailsModal.tsx';
import { EraAdvanceModal } from '../../src/ui/components/civilization/EraAdvanceModal.tsx';
import { LandExpansionModal } from '../../src/ui/components/civilization/LandExpansionModal.tsx';
import { CivilizationScreen } from '../../src/ui/components/civilization/CivilizationScreen.tsx';
import { RewardHelpModal } from '../../src/ui/components/RewardHelpModal.tsx';
import {
  VILLAGER_EXIT_TOTAL_DURATION_MS,
  computeVillagerExitPlan,
  sampleVillagerExitFrame,
} from '../../src/ui/components/civilization/villagerExitAnimation.ts';
import { formatRewardAmount } from '../../src/ui/utils/formatters.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import {
  calculateGrossPlacementCost,
  getBuildingDefinition,
  getLineTotalEffectAtLevel,
} from '../../src/core/civilization/buildingCatalog.ts';
import { getEraMatchedPlaceJobSpec } from '../../src/core/civilization/jobs.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { FOUNDER_VILLAGER_ID } from '../../src/core/civilization/villager.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';

function renderLocale(locale: SupportedLocale, element: React.ReactElement): string {
  return renderToString(React.createElement(I18nProvider, { locale }, element));
}

function makeBuilding(
  id: string,
  definitionId: string,
  level = 1,
  x = 0,
  y = 0
): BuildingInstance {
  return {
    id,
    definitionId,
    level,
    position: { x, y },
    placedAt: 1_760_000_000_000,
  };
}

test('ERA-4b UI: BuildingCatalogPanel displays Era-matched startLevel badges, Lv.6/Lv.11 effects, gross cost & Smith discount', () => {
  const hearthDef = getBuildingDefinition('line_hearth')!;
  const surveyDef = getBuildingDefinition('line_survey')!;
  const aqueductDef = getBuildingDefinition('line_aqueduct')!;
  const provisionsDef = getBuildingDefinition('line_provisions')!;
  assert.equal(getEraMatchedPlaceJobSpec(hearthDef, 'BRONZE_AGE').startLevel, 6);
  assert.equal(getEraMatchedPlaceJobSpec(surveyDef, 'BRONZE_AGE').startLevel, 1);
  assert.equal(getEraMatchedPlaceJobSpec(surveyDef, 'IRON_AGE').startLevel, 6);
  assert.equal(getEraMatchedPlaceJobSpec(aqueductDef, 'IRON_AGE').startLevel, 1);
  assert.equal(getEraMatchedPlaceJobSpec(provisionsDef, 'IRON_AGE').startLevel, 11);

  // Default Bronze tab (Bronze-origin buildings start at Lv.1, so no start-level badge on line_survey)
  const bronzeTabDefaultEn = renderLocale(
    'en',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 25,
      playerCoins: 10000,
      lifetimeFocusMinutes: 1500,
      currentEra: 'BRONZE_AGE',
      placedBuildings: [],
      onSelectBuilding: () => {},
    })
  );
  assert.strictEqual(bronzeTabDefaultEn.includes('data-testid="catalog-start-level-line_survey"'), false);

  // Stone tab inside BRONZE_AGE: line_hearth starts at Lv.6 with gross cost sum(Lv.1..6) and Lv.6 CoinBonus
  const expectedBronzeHearthGross = calculateGrossPlacementCost(hearthDef, 6);
  const bronzeStoneTabEn = renderLocale(
    'en',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 25,
      playerCoins: 10000,
      lifetimeFocusMinutes: 1500,
      currentEra: 'BRONZE_AGE',
      initialEraTab: 'STONE_AGE',
      placedBuildings: [],
      bronzeVillagers: [{ id: 'b_smith_1', role: 'smith', recruitedAt: 1 }],
      founderRole: 'crafter',
      founderRetired: true,
      onSelectBuilding: () => {},
    })
  );

  assert.ok(bronzeStoneTabEn.includes('data-testid="catalog-start-level-line_hearth"'));
  assert.ok(bronzeStoneTabEn.includes('Lv.6'));
  assert.ok(bronzeStoneTabEn.includes('data-testid="catalog-base-cost-strike-line_hearth"'));
  assert.ok(bronzeStoneTabEn.includes('data-testid="catalog-smith-badge-line_hearth"'));
  assert.ok(bronzeStoneTabEn.includes(`${expectedBronzeHearthGross}`));
  const lv6HearthDiscount = formatRewardAmount(
    getLineTotalEffectAtLevel(hearthDef.lineEffects![0], 6) * 100
  );
  assert.ok(bronzeStoneTabEn.includes(`-${lv6HearthDiscount}%`));

  // Bronze tab under Iron (line_survey starts at Lv.6) and Stone tab under Iron (line_provisions starts at Lv.11)
  const ironBronzeTabEn = renderLocale(
    'en',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 40,
      playerCoins: 50000,
      lifetimeFocusMinutes: 5000,
      currentEra: 'IRON_AGE',
      initialEraTab: 'BRONZE_AGE',
      placedBuildings: [],
      onSelectBuilding: () => {},
    })
  );
  assert.ok(ironBronzeTabEn.includes('data-testid="catalog-start-level-line_survey"'));
  assert.ok(ironBronzeTabEn.includes('Lv.6'));

  const ironStoneTabVi = renderLocale(
    'vi',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 40,
      playerCoins: 50000,
      lifetimeFocusMinutes: 5000,
      currentEra: 'IRON_AGE',
      initialEraTab: 'STONE_AGE',
      placedBuildings: [],
      onSelectBuilding: () => {},
    })
  );
  assert.ok(ironStoneTabVi.includes('data-testid="catalog-start-level-line_provisions"'));
  assert.ok(ironStoneTabVi.includes('Lv.11'));
});

test('ERA-4b UI: BuildingDetailsModal shows Stone Era recruit lock, Elder Quarters countdowns, 0-crew dwelling upgrade & prior-Era safe demolish', () => {
  const dwellingLv6 = makeBuilding('dw_6', 'line_dwelling', 6, 2, 2);

  // 1) In BRONZE_AGE with only Stone Elders (Founder + 1 Elder) & 0 Bronze villagers:
  //    - Stone recruitment is locked with Stone Era Only + hint
  //    - Elder Quarters displays active Founder + Elder countdowns
  //    - Demolish is UNBLOCKED because prior-Era Elders occupy 0 current-Era slots
  //    - Dwelling upgrade shows 0 crew
  const htmlBronzeOnlyElders = renderLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      building: dwellingLv6,
      buildings: [dwellingLv6],
      currentEra: 'BRONZE_AGE',
      playerLevel: 20,
      playerCoins: 2000,
      lifetimeFocusMinutes: 600,
      villagers: [
        {
          id: 'v_stone_1',
          role: 'crafter',
          recruitedAt: 10,
          graceStartedAtFocusMinutes: 500,
          retiresAtFocusMinutes: 740,
        },
      ],
      bronzeVillagers: [],
      ironVillagers: [],
      founderRole: 'elder',
      founderRetired: false,
      founderLifecycle: {
        recruitedAtFocusMinutes: 0,
        graceStartedAtFocusMinutes: 500,
        retiresAtFocusMinutes: 760,
      },
      onClose: () => {},
      onRemove: async () => {},
      onUpgrade: async () => {},
      onRecruitVillager: async () => {},
    })
  );

  assert.ok(htmlBronzeOnlyElders.includes('data-testid="recruit-stone-era-locked-hint"'));
  assert.ok(htmlBronzeOnlyElders.includes('Stone Era Only'));
  assert.ok(htmlBronzeOnlyElders.includes('data-testid="elder-quarters-section"'));
  assert.ok(htmlBronzeOnlyElders.includes('data-testid="elder-resident-v_stone_1"'));
  assert.ok(htmlBronzeOnlyElders.includes(`data-testid="elder-resident-${FOUNDER_VILLAGER_ID}"`));
  assert.ok(htmlBronzeOnlyElders.includes('Retires in 140m Focus'));
  assert.ok(htmlBronzeOnlyElders.includes('Retires in 160m Focus'));
  assert.ok(htmlBronzeOnlyElders.includes('0 crew'));
  assert.strictEqual(htmlBronzeOnlyElders.includes('data-testid="demolish-blocked-dwelling-hint"'), false);

  // Verify demolish button is enabled when only prior-Era Elders exist in Bronze Age
  const demolishBtnMatch = htmlBronzeOnlyElders.match(/data-testid="building-demolish-btn"[^>]*>/);
  assert.ok(demolishBtnMatch, 'Demolish button should render');
  assert.strictEqual(demolishBtnMatch![0].includes('disabled=""'), false);

  // 2) With active Bronze villager + retired Founder:
  //    - Demolish IS blocked
  //    - founderRetiredNote displays
  const htmlBronzeBlocked = renderLocale(
    'vi',
    React.createElement(BuildingDetailsModal, {
      building: dwellingLv6,
      buildings: [dwellingLv6],
      currentEra: 'BRONZE_AGE',
      playerLevel: 20,
      playerCoins: 2000,
      lifetimeFocusMinutes: 900,
      villagers: [],
      bronzeVillagers: [{ id: 'b_smith_1', role: 'smith', recruitedAt: 20 }],
      founderRole: 'crafter',
      founderRetired: true,
      onClose: () => {},
      onRemove: async () => {},
    })
  );
  assert.ok(htmlBronzeBlocked.includes('data-testid="elder-founder-retired-note"'));
  assert.ok(htmlBronzeBlocked.includes('data-testid="demolish-blocked-dwelling-hint"'));
  assert.ok(htmlBronzeBlocked.includes('data-testid="demolish-blocked-bronze-villagers-hint"'));
});

test('ERA-4b UI: EraAdvanceModal grace note & RewardHelpModal ERA-4b rules render in EN and VI', () => {
  for (const locale of ['en', 'vi'] as const) {
    const eraHtml = renderLocale(
      locale,
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'STONE_AGE',
        status: {
          enabled: true,
          currentEra: 'STONE_AGE',
          nextEra: 'BRONZE_AGE',
          eligible: true,
          feeCoins: 2200,
          checks: [],
        },
        initialConfirmOpen: true,
        onClose: () => {},
        onAdvanceEra: async () => {},
      })
    );
    assert.ok(eraHtml.includes('data-testid="era-confirm-grace-note"'));
    assert.ok(eraHtml.includes('240'));
    assert.ok(eraHtml.includes('420'));

    const helpHtml = renderLocale(
      locale,
      React.createElement(RewardHelpModal, {
        isOpen: true,
        onClose: () => {},
      })
    );
    assert.ok(helpHtml.includes('data-testid="help-era-matched-placement-rule"'));
    assert.ok(helpHtml.includes('data-testid="help-villager-lifecycle-rule"'));
  }

  // LandExpansionModal honors founderRetired (no Woodworker discount after Founder retires)
  const expansionFounderActive = renderLocale(
    'en',
    React.createElement(LandExpansionModal, {
      isOpen: true,
      selectedOrigin: { x: 8, y: 0 },
      chunksCount: 4,
      playerLevel: 15,
      playerCoins: 2000,
      currentEra: 'BRONZE_AGE',
      buildings: [],
      villagers: [],
      founderRole: 'woodworker',
      founderRetired: false,
      onConfirm: async () => {},
      onClose: () => {},
    })
  );
  const expansionFounderRetired = renderLocale(
    'en',
    React.createElement(LandExpansionModal, {
      isOpen: true,
      selectedOrigin: { x: 8, y: 0 },
      chunksCount: 4,
      playerLevel: 15,
      playerCoins: 2000,
      currentEra: 'BRONZE_AGE',
      buildings: [],
      villagers: [],
      founderRole: 'woodworker',
      founderRetired: true,
      onConfirm: async () => {},
      onClose: () => {},
    })
  );
  assert.ok(expansionFounderActive.includes('data-testid="expand-discount-badge"'));
  assert.strictEqual(
    expansionFounderRetired.includes('data-testid="expand-discount-badge"'),
    false
  );
});

test('ERA-4b UI: villagerExitAnimation plans edge walk-off / fade-in-place & CivilizationScreen skips toast on initial pre-existing retirements', () => {
  const civ = createInitialCivilizationState();
  const gridMap = GridMap.fromSnapshot(civ.grid);
  const plan = computeVillagerExitPlan({
    record: {
      id: 'v_retired_1',
      role: 'elder',
      era: 'STONE_AGE',
      retiredAtFocusMinutes: 800,
    },
    startCell: { x: 4, y: 4 },
    buildings: civ.buildings,
    gridMap,
  });

  assert.equal(plan.mode, 'walk-to-edge');
  assert.ok(plan.steps >= 1);
  assert.ok(plan.totalDurationMs <= VILLAGER_EXIT_TOTAL_DURATION_MS);

  const startFrame = sampleVillagerExitFrame(plan, 0);
  const midFrame = sampleVillagerExitFrame(plan, Math.floor(plan.totalDurationMs / 2));
  const endFrame = sampleVillagerExitFrame(plan, plan.totalDurationMs);

  assert.equal(startFrame.opacity, 1);
  assert.equal(startFrame.finished, false);
  assert.ok(midFrame.elapsedMs > 0);
  assert.equal(endFrame.opacity, 0);
  assert.equal(endFrame.finished, true);

  // Blocked fallback when entire grid is occupied
  const fullCover = makeBuilding('cover_1', 'line_dwelling', 1, 0, 0);
  const occupiedCells = new GridMap();
  const tinyBlockedBuildings: BuildingInstance[] = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      tinyBlockedBuildings.push(makeBuilding(`blk_${x}_${y}`, 'line_hearth', 1, x, y));
    }
  }
  const blockedPlan = computeVillagerExitPlan({
    record: {
      id: 'v_retired_2',
      role: 'crafter',
      era: 'STONE_AGE',
      retiredAtFocusMinutes: 820,
    },
    startCell: { x: 3, y: 3 },
    buildings: tinyBlockedBuildings.length > 0 ? tinyBlockedBuildings : [fullCover],
    gridMap: occupiedCells,
  });
  assert.equal(blockedPlan.mode, 'fade-in-place');
  assert.equal(sampleVillagerExitFrame(blockedPlan, blockedPlan.totalDurationMs).opacity, 0);

  // CivilizationScreen initial mount with historical recentRetirements should NOT emit toast
  const screenHtml = renderLocale(
    'en',
    React.createElement(CivilizationScreen, {
      lifetimeFocusMinutes: 900,
      initialCivState: {
        ...civ,
        era: 'BRONZE_AGE',
        founderRole: 'crafter',
        founderRetired: true,
        recentRetirements: [
          {
            id: FOUNDER_VILLAGER_ID,
            role: 'crafter',
            era: 'STONE_AGE',
            isFounder: true,
            retiredAtFocusMinutes: 850,
          },
        ],
      },
    })
  );
  assert.strictEqual(screenHtml.includes('data-testid="villager-retirement-toast"'), false);
});
