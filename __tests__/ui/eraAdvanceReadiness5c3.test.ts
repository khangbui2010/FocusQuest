import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { EraAdvanceModal } from '../../src/ui/components/civilization/EraAdvanceModal.tsx';
import { BuildingCatalogPanel } from '../../src/ui/components/civilization/BuildingCatalogPanel.tsx';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { applyEraAdvance, evaluateEraAdvance } from '../../src/core/civilization/eraRules.ts';
import { applyDevMeetEraRequirements } from '../../src/dev/devStateHelpers.ts';
import type { EraAdvanceStatusResponseData } from '../../src/types/messages.ts';

function wrapI18n(locale: 'en' | 'vi', node: React.ReactElement): string {
  return renderToString(
    React.createElement(I18nProvider, { initialLocale: locale }, node)
  );
}

test('5C-3 B3/B4 UI: EraAdvanceModal guards against disabled/ineligible states and renders safe disabled notice when flag=false', () => {
  const baseCiv = {
    ...createInitialCivilizationState(),
    founderRole: 'crafter' as const,
  };
  const seeded = applyDevMeetEraRequirements({
    civ: baseCiv,
    economy: { focusCoins: 600, totalXP: 0, level: 9 },
    dailyStats: {},
    nowMs: 1_760_000_000_000,
  });
  const evalOff = evaluateEraAdvance({
    era: seeded.civ.era,
    buildings: seeded.civ.buildings,
    villagers: seeded.civ.villagers,
    founderRole: seeded.civ.founderRole,
    landExpansions: 3,
    playerLevel: 9,
    totalFocusMinutes: 600,
    coins: 600,
  });

  const statusDisabled: EraAdvanceStatusResponseData = {
    enabled: false,
    currentEra: 'STONE_AGE',
    nextEra: evalOff.nextEra,
    eligible: evalOff.eligible,
    feeCoins: evalOff.feeCoins,
    checks: evalOff.checks,
  };

  const disabledHtmlEn = wrapI18n(
    'en',
    React.createElement(EraAdvanceModal, {
      isOpen: true,
      currentEra: 'STONE_AGE',
      status: statusDisabled,
      onClose: () => {},
      onAdvanceEra: async () => {},
    })
  );
  assert.ok(disabledHtmlEn.includes('data-testid="era-disabled-banner"'));
  assert.ok(disabledHtmlEn.includes('data-testid="era-advance-step1-btn"'));
  assert.ok(disabledHtmlEn.includes('disabled=""'));

  const disabledHtmlVi = wrapI18n(
    'vi',
    React.createElement(EraAdvanceModal, {
      isOpen: true,
      currentEra: 'STONE_AGE',
      status: statusDisabled,
      onClose: () => {},
      onAdvanceEra: async () => {},
    })
  );
  assert.ok(disabledHtmlVi.includes('data-testid="era-disabled-banner"'));
  assert.ok(!disabledHtmlVi.includes('civ.era.'));

  const statusEnabled: EraAdvanceStatusResponseData = {
    ...statusDisabled,
    enabled: true,
  };
  const enabledHtml = wrapI18n(
    'en',
    React.createElement(EraAdvanceModal, {
      isOpen: true,
      currentEra: 'STONE_AGE',
      status: statusEnabled,
      onClose: () => {},
      onAdvanceEra: async () => {},
    })
  );
  assert.ok(!enabledHtml.includes('data-testid="era-disabled-banner"'));
  assert.ok(enabledHtml.includes('Advance to Bronze Age'));
});

test('5C-3 B4 UI ("Duong lui"): Bronze Age player keeps Bronze catalog tab even when ERA_ADVANCE_ENABLED=false', () => {
  const baseCiv = createInitialCivilizationState();
  const bronzeCiv = applyEraAdvance(baseCiv, 'STONE_AGE', 'BRONZE_AGE');

  const catalogHtml = wrapI18n(
    'en',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 10,
      playerCoins: 1000,
      lifetimeFocusMinutes: 800,
      currentEra: bronzeCiv.era,
      placedBuildings: bronzeCiv.buildings,
      placedJobs: [],
      villagers: bronzeCiv.villagers,
      bronzeVillagers: [],
      founderRole: 'crafter',
      totalCrew: 1,
      onSelectBuilding: () => {},
    })
  );

  assert.ok(catalogHtml.includes('data-testid="catalog-era-tab-STONE_AGE"'));
  assert.ok(catalogHtml.includes('data-testid="catalog-era-tab-BRONZE_AGE"'));
  // Iron Age tab must stay hidden while player is in Bronze Age
  assert.ok(!catalogHtml.includes('data-testid="catalog-era-tab-IRON_AGE"'));
});
