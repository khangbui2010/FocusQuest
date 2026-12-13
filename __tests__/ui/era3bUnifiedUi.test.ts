import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';

import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { SupportedLocale } from '../../src/i18n/types.ts';
import { BuildingCatalogPanel } from '../../src/ui/components/civilization/BuildingCatalogPanel.tsx';
import { BuildingDetailsModal } from '../../src/ui/components/civilization/BuildingDetailsModal.tsx';
import { FocusSceneArea } from '../../src/ui/components/FocusSceneArea.tsx';
import { formatCoins } from '../../src/ui/utils/formatters.ts';
import {
  getBuildingSprite,
  getBuildingSpriteForLine,
} from '../../src/ui/components/civilization/spriteRegistry.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';

function renderLocale(locale: SupportedLocale, element: React.ReactElement): string {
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

test('ERA-3b UI: Primary/Secondary lane pills & negative discount signs on BuildingCatalogPanel and BuildingDetailsModal', () => {
  for (const locale of ['en', 'vi'] as const) {
    const catalogHtml = renderLocale(
      locale,
      React.createElement(BuildingCatalogPanel, {
        isOpen: true,
        onClose: () => {},
        playerLevel: 25,
        playerCoins: 5000,
        lifetimeFocusMinutes: 5000,
        currentEra: 'BRONZE_AGE',
        placedBuildings: [],
        onSelectBuilding: () => {},
      })
    );
    assert.ok(catalogHtml.includes('data-testid="catalog-effects-line_survey"'));
    assert.ok(catalogHtml.includes('data-lane-primary="true"'));
    assert.ok(catalogHtml.includes('data-lane-primary="false"'));
    assert.ok(catalogHtml.includes(locale === 'en' ? 'Primary' : 'Chính'));
    assert.ok(catalogHtml.includes(locale === 'en' ? 'Secondary' : 'Phụ'));
    // Discount lanes carry explicit minus signs
    assert.ok(catalogHtml.includes('-0.8%'));
    assert.ok(catalogHtml.includes('-0.5%'));
    assert.ok(catalogHtml.includes('-1%'));
  }

  const workshopModal = renderLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      building: makeBuilding('ws_1', 'line_workshop', 2),
      currentEra: 'BRONZE_AGE',
      playerLevel: 20,
      playerCoins: 1000,
      onUpgrade: async () => {},
      onClose: () => {},
      onRemove: async () => {},
    })
  );
  assert.ok(workshopModal.includes('data-testid="building-multi-lane-effects"'));
  assert.ok(workshopModal.includes('data-lane-primary="true"'));
  assert.ok(workshopModal.includes('data-lane-primary="false"'));
});

test('ERA-3b UI: O4 cap clamping warnings appear in BuildingCatalogPanel and BuildingDetailsModal when Stone CoinBonus > +150%', () => {
  // 4x line_provisions at Lv.5 = 4 * 35.5% = 142%, plus 3 Crafters (+15%) = 157% raw -> clamped to +150% in STONE_AGE
  const provisions = [
    makeBuilding('p1', 'line_provisions', 5),
    makeBuilding('p2', 'line_provisions', 5),
    makeBuilding('p3', 'line_provisions', 5),
    makeBuilding('p4', 'line_provisions', 4),
  ];
  const crafters = [
    { id: 'c1', era: 'STONE_AGE' as const, role: 'crafter' as const, recruitedAt: 1 },
    { id: 'c2', era: 'STONE_AGE' as const, role: 'crafter' as const, recruitedAt: 2 },
    { id: 'c3', era: 'STONE_AGE' as const, role: 'crafter' as const, recruitedAt: 3 },
  ];
  // Put CoinBonus well above 150% (3*35.5% + 28% + 15% = 149.5%, add 1 more crafter -> 154.5% > 150%)
  const fourCrafters = [...crafters, { id: 'c4', era: 'STONE_AGE' as const, role: 'crafter' as const, recruitedAt: 4 }];

  const catalogClamped = renderLocale(
    'en',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 15,
      playerCoins: 5000,
      lifetimeFocusMinutes: 5000,
      currentEra: 'STONE_AGE',
      placedBuildings: provisions,
      villagers: fourCrafters,
      onSelectBuilding: () => {},
    })
  );
  assert.ok(catalogClamped.includes('data-testid="catalog-clamp-warning-line_provisions"'));
  assert.ok(catalogClamped.includes('+154.5%'));
  assert.ok(catalogClamped.includes('+150%'));

  const modalClamped = renderLocale(
    'vi',
    React.createElement(BuildingDetailsModal, {
      building: provisions[3],
      buildings: provisions,
      currentEra: 'STONE_AGE',
      playerLevel: 15,
      playerCoins: 5000,
      villagers: fourCrafters,
      onUpgrade: async () => {},
      onClose: () => {},
      onRemove: async () => {},
    })
  );
  assert.ok(modalClamped.includes('data-testid="effect-clamp-warning"'));
  assert.ok(modalClamped.includes('data-testid="upgrade-clamp-warning"'));
});

test('ERA-3b UI: BuildingDetailsModal SkinBand 3-tier preview tabs and formatCoins full digit grouping', () => {
  const detailsHtml = renderLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      building: makeBuilding('dw_6', 'line_dwelling', 6),
      currentEra: 'IRON_AGE',
      playerLevel: 35,
      playerCoins: 15000,
      onUpgrade: async () => {},
      onClose: () => {},
      onRemove: async () => {},
    })
  );
  assert.ok(detailsHtml.includes('data-testid="building-skin-bands-preview"'));
  assert.ok(detailsHtml.includes('data-testid="skin-band-tab-STONE"'));
  assert.ok(detailsHtml.includes('data-testid="skin-band-tab-BRONZE"'));
  assert.ok(detailsHtml.includes('data-testid="skin-band-tab-IRON"'));
  assert.ok(detailsHtml.includes('data-testid="skin-band-preview-card"'));
  // Active band at Lv.6 is Bronze (Courtyard Mudbrick House)
  assert.ok(detailsHtml.includes('Courtyard Mudbrick House'));

  assert.equal(formatCoins(9999, 'en'), '9,999');
  assert.equal(formatCoins(10000, 'en'), '10,000');
  assert.equal(formatCoins(12500, 'en'), '12,500');
  assert.equal(formatCoins(1500000, 'en'), '1,500,000');
  assert.equal(formatCoins(2000000000, 'en'), '2,000,000,000');
  assert.equal(formatCoins(12500, 'vi'), '12.500');
});

test('ERA-3b UI: SkinBand sprites & FocusSceneArea shift across Stone Lv.1, Bronze Lv.6, Iron Lv.11', () => {
  assert.equal(getBuildingSpriteForLine('line_dwelling', 1)?.spriteId, 'stone_line_dwelling_l1_5');
  assert.equal(getBuildingSpriteForLine('line_dwelling', 6)?.spriteId, 'bronze_line_dwelling_l6_10');
  assert.equal(getBuildingSpriteForLine('line_dwelling', 11)?.spriteId, 'iron_line_dwelling_l11_15');
  assert.notEqual(getBuildingSprite('line_dwelling', 1), getBuildingSprite('line_dwelling', 6));
  assert.notEqual(getBuildingSprite('line_dwelling', 6), getBuildingSprite('line_dwelling', 11));

  const baseCiv = createInitialCivilizationState();
  const renderScene = (level: number, era: 'STONE_AGE' | 'BRONZE_AGE' | 'IRON_AGE') =>
    renderLocale(
      'en',
      React.createElement(FocusSceneArea, {
        era,
        sceneState: 'working',
        statusLabel: 'FOCUSING',
        chimeEnabled: true,
        onToggleChime: () => {},
        chimeAriaLabel: 'Mute',
        chimeTitle: 'Sound',
        civilizationState: {
          ...baseCiv,
          era,
          buildings: [makeBuilding('dw_scene', 'line_dwelling', level)],
          founderRole: 'crafter',
        },
      })
    );

  const stoneScene = renderScene(1, 'STONE_AGE');
  const bronzeScene = renderScene(6, 'BRONZE_AGE');
  const ironScene = renderScene(11, 'IRON_AGE');
  assert.ok(stoneScene.includes('data-testid="scene-building-line_dwelling"'));
  assert.ok(bronzeScene.includes('data-testid="scene-building-line_dwelling"'));
  assert.ok(ironScene.includes('data-testid="scene-building-line_dwelling"'));
  assert.notEqual(stoneScene, bronzeScene);
  assert.notEqual(bronzeScene, ironScene);
});
