import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { SupportedLocale } from '../../src/i18n/locale.ts';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES } from '../../src/i18n/locales/vi.ts';
import { ALL_BUILDING_DEFINITIONS, getBuildingDefinition } from '../../src/core/civilization/buildingCatalog.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import { BuildingCatalogPanel } from '../../src/ui/components/civilization/BuildingCatalogPanel.tsx';
import { BuildingDetailsModal } from '../../src/ui/components/civilization/BuildingDetailsModal.tsx';
import { EraAdvanceModal } from '../../src/ui/components/civilization/EraAdvanceModal.tsx';
import { RewardHelpModal } from '../../src/ui/components/RewardHelpModal.tsx';
import { SpriteGallery } from '../../src/ui/components/civilization/SpriteGallery.tsx';
import {
  INDUSTRIAL_VILLAGER_ROLES,
  PLACEHOLDER_BUILDING_SKINS,
  VILLAGER_VISUAL_REGISTRY,
} from '../../src/ui/components/civilization/spriteRegistry.ts';
import {
  getLocalizedBuildingDescription,
  getLocalizedBuildingName,
  getLocalizedEraName,
  getLocalizedVillagerRoleName,
} from '../../src/ui/utils/buildingI18n.ts';
import { ERA_ACCENT_THEMES, getContrastRatio, getEraAccent } from '../../src/ui/theme/eraAccent.ts';

function renderWithLocale(locale: SupportedLocale, element: React.ReactElement): string {
  return renderToString(React.createElement(I18nProvider, { locale }, element));
}

function assertNoRawI18nKeys(html: string, context: string): void {
  const leakPattern = /\b(?:buildings|civ|stats|help|timer|eras|awards)\.[a-zA-Z0-9_.-]+/;
  const match = html.match(leakPattern);
  assert.equal(match, null, `Found leaked raw i18n key "${match?.[0]}" in ${context}`);
}

test('P-Era7-1 i18n & Accent: 18 Industrial bands, 3 roles, EN/VI key parity, and WCAG AA contrast', () => {
  assert.deepStrictEqual(Object.keys(EN_MESSAGES).sort(), Object.keys(VI_MESSAGES).sort());

  for (const locale of ['en', 'vi'] as const) {
    assert.ok(getLocalizedEraName(locale, 'INDUSTRIAL').length > 0);
    for (const def of ALL_BUILDING_DEFINITIONS) {
      const indBand = def.skinBands?.find((b) => b.era === 'INDUSTRIAL');
      assert.ok(indBand, `${def.id} missing INDUSTRIAL skinBand`);
      const name = getLocalizedBuildingName(locale, def, undefined, indBand.minLevel);
      const desc = getLocalizedBuildingDescription(locale, def, undefined, indBand.minLevel);
      assert.ok(name.length > 0 && !name.includes('buildings.'), `${def.id} Industrial name leaked (${locale})`);
      assert.ok(desc.length > 0 && !desc.includes('buildings.'), `${def.id} Industrial desc leaked (${locale})`);
    }
    for (const role of INDUSTRIAL_VILLAGER_ROLES) {
      const label = getLocalizedVillagerRoleName(locale, role);
      assert.ok(label.length > 0 && !label.includes('civ.'), `${role} leaked (${locale})`);
    }
  }

  // Industrial accent WCAG AA contrast check
  const indAccent = getEraAccent('INDUSTRIAL');
  assert.equal(indAccent.id, 'INDUSTRIAL');
  const theme = ERA_ACCENT_THEMES.INDUSTRIAL;
  const lightCr = getContrastRatio(theme.contrast.lightTextHex, theme.contrast.lightBgHex);
  const darkCr = getContrastRatio(theme.contrast.darkTextHex, theme.contrast.darkBgHex);
  assert.ok(lightCr >= 4.5, `INDUSTRIAL light contrast ${lightCr.toFixed(2)} < 4.5`);
  assert.ok(darkCr >= 4.5, `INDUSTRIAL dark contrast ${darkCr.toFixed(2)} < 4.5`);

  // Placeholder filter sanity
  assert.equal(PLACEHOLDER_BUILDING_SKINS.length, 18);
  assert.ok(VILLAGER_VISUAL_REGISTRY.INDUSTRIAL?.engineer?.cssFilter);
});

test('P-Era7-1 UI SSR: Catalog tab, Dwelling Lv.40-50, EraAdvanceModal (beta cap vs QA), RewardHelpModal, SpriteGallery', () => {
  const railDef = getBuildingDefinition('line_rail_depot')!;
  const dwellingInstance: BuildingInstance = {
    id: 'dw_ind_1',
    definitionId: 'line_dwelling',
    position: { x: 0, y: 0 },
    level: 40,
    placedAt: 1000,
  };
  const railInstance: BuildingInstance = {
    id: 'rail_1',
    definitionId: railDef.id,
    position: { x: 4, y: 0 },
    level: 1,
    placedAt: 1000,
  };

  for (const locale of ['en', 'vi'] as const) {
    // 1. BuildingCatalogPanel shows INDUSTRIAL tab when in INDUSTRIAL
    const catHtml = renderWithLocale(
      locale,
      React.createElement(BuildingCatalogPanel, {
        isOpen: true,
        onClose: () => {},
        playerLevel: 70,
        playerCoins: 150000,
        lifetimeFocusMinutes: 12000,
        currentEra: 'INDUSTRIAL',
        placedBuildings: [],
        onSelectBuilding: () => {},
      })
    );
    assert.ok(catHtml.includes('data-testid="catalog-era-tab-INDUSTRIAL"'));
    assertNoRawI18nKeys(catHtml, `BuildingCatalogPanel(INDUSTRIAL:${locale})`);

    // 2. BuildingDetailsModal renders Lv.40-50 Industrial dwelling card
    const dwHtml = renderWithLocale(
      locale,
      React.createElement(BuildingDetailsModal, {
        building: dwellingInstance,
        onClose: () => {},
        onRemove: async () => {},
        onUpgrade: async () => {},
        playerLevel: 70,
        playerCoins: 150000,
        currentEra: 'INDUSTRIAL',
        villagers: [
          { id: 'e1', era: 'INDUSTRIAL', role: 'engineer', recruitedAt: 1000 },
          { id: 'f1', era: 'INDUSTRIAL', role: 'foreman', recruitedAt: 1000 },
          { id: 'i1', era: 'INDUSTRIAL', role: 'industrialist', recruitedAt: 1000 },
        ],
      })
    );
    assert.ok(dwHtml.includes('data-testid="industrial-hall-village-section"'));
    assertNoRawI18nKeys(dwHtml, `BuildingDetailsModal(dw40:${locale})`);

    const railHtml = renderWithLocale(
      locale,
      React.createElement(BuildingDetailsModal, {
        building: railInstance,
        onClose: () => {},
        onRemove: async () => {},
        onUpgrade: async () => {},
        playerLevel: 70,
        playerCoins: 150000,
        currentEra: 'INDUSTRIAL',
      })
    );
    assertNoRawI18nKeys(railHtml, `BuildingDetailsModal(rail:${locale})`);

    // 3. EraAdvanceModal production beta-cap view at RENAISSANCE
    const cappedHtml = renderWithLocale(
      locale,
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'RENAISSANCE',
        status: {
          enabled: true,
          currentEra: 'RENAISSANCE',
          nextEra: 'INDUSTRIAL',
          cappedByRelease: true,
          releaseMaxEra: 'RENAISSANCE',
          eligible: false,
          feeCoins: 0,
          checks: [],
        },
        onClose: () => {},
        onAdvanceEra: async () => {},
      })
    );
    assert.ok(
      cappedHtml.includes(EN_MESSAGES['civ.era.betaCapNextComingSoon']) ||
        cappedHtml.includes(VI_MESSAGES['civ.era.betaCapNextComingSoon'])
    );
    assertNoRawI18nKeys(cappedHtml, `EraAdvanceModal(Capped:${locale})`);

    // 4. EraAdvanceModal QA Industrial success banner mentions Electric coming later
    const indSuccessHtml = renderWithLocale(
      locale,
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'INDUSTRIAL',
        status: null,
        successEra: 'INDUSTRIAL',
        paidFeeCoins: 58000,
        onClose: () => {},
        onAdvanceEra: async () => {},
      })
    );
    assert.ok(
      indSuccessHtml.includes(EN_MESSAGES['civ.era.electricComingLater']) ||
        indSuccessHtml.includes(VI_MESSAGES['civ.era.electricComingLater'])
    );
    assertNoRawI18nKeys(indSuccessHtml, `EraAdvanceModal(IndSuccess:${locale})`);

    // 5. RewardHelpModal includes 18 lines & Industrial roles
    const helpHtml = renderWithLocale(
      locale,
      React.createElement(RewardHelpModal, { isOpen: true, onClose: () => {} })
    );
    assert.ok(helpHtml.includes('18'));
    assert.ok(helpHtml.includes('1000%'));
    assertNoRawI18nKeys(helpHtml, `RewardHelpModal(Ind:${locale})`);
  }

  // 6. SpriteGallery section 7h renders 3 Industrial villagers and 18 placeholders
  const galleryHtml = renderWithLocale('en', React.createElement(SpriteGallery));
  assert.ok(galleryHtml.includes('data-testid="gallery-industrial-villagers-section"'));
  assertNoRawI18nKeys(galleryHtml, 'SpriteGallery');
});
