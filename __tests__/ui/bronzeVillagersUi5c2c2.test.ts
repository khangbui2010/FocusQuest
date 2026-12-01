import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';

import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { SupportedLocale } from '../../src/i18n/types.ts';
import { BuildingDetailsModal } from '../../src/ui/components/civilization/BuildingDetailsModal.tsx';
import { BuildingCatalogPanel } from '../../src/ui/components/civilization/BuildingCatalogPanel.tsx';
import { RewardHelpModal } from '../../src/ui/components/RewardHelpModal.tsx';
import { VillagerSprite } from '../../src/ui/components/civilization/VillagerSprite.tsx';
import { MapGridView } from '../../src/ui/components/civilization/MapGridView.tsx';
import { FocusJobAssignmentCard } from '../../src/ui/components/FocusJobAssignmentCard.tsx';
import { FocusSceneArea } from '../../src/ui/components/FocusSceneArea.tsx';
import {
  buildFocusSceneModel,
  getSceneVillagerRoute,
} from '../../src/ui/utils/focusSceneModel.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { GridMap } from '../../src/core/civilization/gridMap.ts';
import { BronzeVillager, Villager } from '../../src/core/civilization/villager.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import { BRONZE_VILLAGER_ROLES } from '../../src/ui/components/civilization/spriteRegistry.ts';

function renderLocale(locale: SupportedLocale, element: React.ReactElement): string {
  return renderToString(React.createElement(I18nProvider, { locale }, element));
}

function readPngDimensions(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  const sig = buf.subarray(0, 8);
  const expectedSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(sig.equals(expectedSig), `Invalid PNG signature for ${filePath}`);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

test('5C-2c-2 Assets & Sprites: smith.png, merchant.png, mason.png exist as valid 64x64 RGBA PNGs and render via VillagerSprite', () => {
  const assetDir = path.resolve('public/assets/sprites/villagers');
  for (const role of BRONZE_VILLAGER_ROLES) {
    const filePath = path.join(assetDir, `${role}.png`);
    assert.ok(fs.existsSync(filePath), `Missing sprite file: ${filePath}`);
    const dims = readPngDimensions(filePath);
    assert.strictEqual(dims.width, 64, `${role}.png width expected 64`);
    assert.strictEqual(dims.height, 64, `${role}.png height expected 64`);

    const spriteHtml = renderLocale(
      'en',
      React.createElement(VillagerSprite, { role, animation: 'idle', scale: 2, reducedMotion: true })
    );
    assert.ok(spriteHtml.includes(`data-testid="villager-sprite-${role}"`));
    assert.ok(spriteHtml.includes(`data-villager-role="${role}"`));
    assert.ok(spriteHtml.includes(`/assets/sprites/villagers/${role}.png`));
  }
});

test('5C-2c-2 UI BuildingDetailsModal: Longhouse recruitment section, Bronze buff summary, demolish guard, Mason upgrade badge, and Cave Stone-Era isolation', () => {
  const longhouse: BuildingInstance = {
    id: 'lh_1',
    definitionId: 'bronze_longhouse',
    position: { x: 0, y: 0 },
    level: 1,
    placedAt: 1700000000000,
  };
  const bronzeCrew: BronzeVillager[] = [
    { id: 'bv_1', role: 'smith', recruitedAt: 10 },
    { id: 'bv_2', role: 'mason', recruitedAt: 20 },
  ];

  // Longhouse at Lv.1 full (2/2), EN & VI
  const lhFullEn = renderLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      building: longhouse,
      currentEra: 'BRONZE_AGE',
      playerLevel: 20,
      playerCoins: 1000,
      bronzeVillagers: bronzeCrew,
      onClose: () => {},
      onRemove: async () => {},
      onUpgrade: async () => {},
      onRecruitVillager: async () => {},
    })
  );
  assert.ok(lhFullEn.includes('data-testid="longhouse-village-section"'));
  assert.ok(lhFullEn.includes('data-testid="longhouse-capacity-counter"'));
  assert.ok(lhFullEn.includes('2/2 Bronze Villagers'));
  assert.ok(lhFullEn.includes('data-testid="recruit-role-smith"'));
  assert.ok(lhFullEn.includes('data-testid="recruit-role-merchant"'));
  assert.ok(lhFullEn.includes('data-testid="recruit-role-mason"'));
  assert.ok(lhFullEn.includes('data-testid="selected-bronze-role-buff-preview"'));
  assert.ok(lhFullEn.includes('data-testid="recruit-capacity-full-hint"'));
  assert.ok(lhFullEn.includes('data-testid="longhouse-buff-summary"'));
  assert.ok(lhFullEn.includes('data-testid="demolish-blocked-bronze-villagers-hint"'));
  assert.ok(lhFullEn.includes('data-testid="upgrade-base-duration-strike"'));
  assert.ok(lhFullEn.includes('data-testid="upgrade-mason-discount-badge"'));
  assert.ok(lhFullEn.includes('-5% Mason'));

  const lhFullVi = renderLocale(
    'vi',
    React.createElement(BuildingDetailsModal, {
      building: longhouse,
      currentEra: 'BRONZE_AGE',
      playerLevel: 20,
      playerCoins: 1000,
      bronzeVillagers: bronzeCrew,
      onClose: () => {},
      onRemove: async () => {},
      onUpgrade: async () => {},
      onRecruitVillager: async () => {},
    })
  );
  assert.ok(lhFullVi.includes('2/2 Dân Đồ Đồng'));
  assert.ok(lhFullVi.includes('-5% Thợ đá'));
  assert.ok(lhFullVi.includes('Nhà Dài Đồng'));

  // Under-construction Longhouse hides recruitment section
  const lhWipHtml = renderLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      building: longhouse,
      currentEra: 'BRONZE_AGE',
      jobs: [
        {
          id: 'job_wip',
          kind: 'place',
          status: 'ACTIVE',
          definitionId: 'bronze_longhouse',
          buildingId: 'lh_1',
          crewRequired: 2,
          totalSeconds: 7200,
          remainingSeconds: 5000,
          paidCoins: 120,
          createdAt: 100,
        },
      ],
      onClose: () => {},
      onRemove: async () => {},
      onRecruitVillager: async () => {},
    })
  );
  assert.strictEqual(lhWipHtml.includes('data-testid="longhouse-village-section"'), false);

  // Cave in STONE_AGE with 0 Bronze villagers omits Bronze buff rows cleanly
  const cave: BuildingInstance = {
    id: 'cave_1',
    definitionId: 'stone_age_study_cave',
    position: { x: 0, y: 0 },
    level: 2,
    placedAt: 1700000000000,
  };
  const stoneCaveEn = renderLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      building: cave,
      currentEra: 'STONE_AGE',
      villagers: [{ id: 'v1', role: 'crafter', recruitedAt: 10 }],
      bronzeVillagers: [],
      onClose: () => {},
      onRemove: async () => {},
      onRecruitVillager: async () => {},
    })
  );
  assert.strictEqual(stoneCaveEn.includes('Bronze Guild'), false);

  // Cave in BRONZE_AGE includes Bronze buff summary rows with cap badges when 4 each
  const maxedBronze: BronzeVillager[] = [
    ...Array.from({ length: 4 }, (_, i) => ({ id: `bs_${i}`, role: 'smith' as const, recruitedAt: i })),
    ...Array.from({ length: 4 }, (_, i) => ({ id: `bm_${i}`, role: 'merchant' as const, recruitedAt: 10 + i })),
    ...Array.from({ length: 2 }, (_, i) => ({ id: `ba_${i}`, role: 'mason' as const, recruitedAt: 20 + i })),
  ];
  const bronzeCaveEn = renderLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      building: cave,
      currentEra: 'BRONZE_AGE',
      villagers: [{ id: 'v1', role: 'crafter', recruitedAt: 10 }],
      bronzeVillagers: maxedBronze,
      onClose: () => {},
      onRemove: async () => {},
      onRecruitVillager: async () => {},
    })
  );
  assert.ok(bronzeCaveEn.includes('Bronze Guild Synergy: Active (+10% CoinBonus)'));
  assert.ok(bronzeCaveEn.includes('Merchants (4): +20% CoinBonus'));
  assert.ok(bronzeCaveEn.includes('Smiths (4): -20% Build Cost'));

  // Longhouse Lv.5 with 4/4 Smiths (4/10 total) shows per-role cap hint & role counts
  const lhRoleCapEn = renderLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      building: { ...longhouse, level: 5 },
      currentEra: 'BRONZE_AGE',
      playerLevel: 20,
      playerCoins: 5000,
      bronzeVillagers: [
        { id: 'bs_1', role: 'smith', recruitedAt: 1 },
        { id: 'bs_2', role: 'smith', recruitedAt: 2 },
        { id: 'bs_3', role: 'smith', recruitedAt: 3 },
        { id: 'bs_4', role: 'smith', recruitedAt: 4 },
      ],
      onClose: () => {},
      onRemove: async () => {},
      onRecruitVillager: async () => {},
    })
  );
  assert.ok(lhRoleCapEn.includes('data-testid="bronze-role-count-smith"'));
  assert.ok(lhRoleCapEn.includes('4/4'));
  assert.ok(lhRoleCapEn.includes('0/4'));
  assert.ok(lhRoleCapEn.includes('data-testid="recruit-role-cap-hint"'));
  assert.ok(lhRoleCapEn.includes('Role Full'));

  const lhRoleCapVi = renderLocale(
    'vi',
    React.createElement(BuildingDetailsModal, {
      building: { ...longhouse, level: 5 },
      currentEra: 'BRONZE_AGE',
      playerLevel: 20,
      playerCoins: 5000,
      bronzeVillagers: [
        { id: 'bs_1', role: 'smith', recruitedAt: 1 },
        { id: 'bs_2', role: 'smith', recruitedAt: 2 },
        { id: 'bs_3', role: 'smith', recruitedAt: 3 },
        { id: 'bs_4', role: 'smith', recruitedAt: 4 },
      ],
      onClose: () => {},
      onRemove: async () => {},
      onRecruitVillager: async () => {},
    })
  );
  assert.ok(lhRoleCapVi.includes('data-testid="recruit-role-cap-hint"'));
  assert.ok(lhRoleCapVi.includes('Đủ vai trò'));

  // Longhouse rendered while currentEra = STONE_AGE shows era-lock hint
  const lhEraLockedEn = renderLocale(
    'en',
    React.createElement(BuildingDetailsModal, {
      building: longhouse,
      currentEra: 'STONE_AGE',
      playerLevel: 20,
      playerCoins: 5000,
      bronzeVillagers: [],
      onClose: () => {},
      onRemove: async () => {},
      onRecruitVillager: async () => {},
    })
  );
  assert.ok(lhEraLockedEn.includes('data-testid="recruit-era-locked-hint"'));
  assert.ok(lhEraLockedEn.includes('Bronze Era Only'));

  const lhEraLockedVi = renderLocale(
    'vi',
    React.createElement(BuildingDetailsModal, {
      building: longhouse,
      currentEra: 'STONE_AGE',
      playerLevel: 20,
      playerCoins: 5000,
      bronzeVillagers: [],
      onClose: () => {},
      onRemove: async () => {},
      onRecruitVillager: async () => {},
    })
  );
  assert.ok(lhEraLockedVi.includes('data-testid="recruit-era-locked-hint"'));
  assert.ok(lhEraLockedVi.includes('Cần Thời Đồng'));
});

test('5C-2c-2 UI BuildingCatalogPanel & RewardHelpModal: Smith cost badge, Mason time badge, role unlocks, and EN/VI Help rules', () => {
  const longhouse: BuildingInstance = {
    id: 'lh_1',
    definitionId: 'bronze_longhouse',
    position: { x: 0, y: 0 },
    level: 2,
    placedAt: 10,
  };
  const scribeHall: BuildingInstance = {
    id: 'sh_1',
    definitionId: 'bronze_scribe_hall',
    position: { x: 4, y: 0 },
    level: 1,
    placedAt: 20,
  };
  const stoneVillagers: Villager[] = Array.from({ length: 10 }, (_, i) => ({
    id: `sv_${i}`,
    role: 'crafter',
    recruitedAt: i,
  }));
  const bronzeVillagers: BronzeVillager[] = [
    { id: 'bv_1', role: 'smith', recruitedAt: 100 },
    { id: 'bv_2', role: 'merchant', recruitedAt: 101 },
    { id: 'bv_3', role: 'mason', recruitedAt: 102 },
  ];

  const catalogEn = renderLocale(
    'en',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 25,
      playerCoins: 5000,
      lifetimeFocusMinutes: 5000,
      currentEra: 'BRONZE_AGE',
      placedBuildings: [longhouse, scribeHall],
      villagers: stoneVillagers,
      bronzeVillagers,
      founderRole: 'elder',
      totalCrew: 14,
      onSelectBuilding: () => {},
    })
  );
  assert.ok(catalogEn.includes('data-testid="catalog-base-cost-strike-bronze_apiary"'));
  assert.ok(catalogEn.includes('data-testid="catalog-smith-badge-bronze_apiary"'));
  assert.ok(catalogEn.includes('data-testid="catalog-mason-badge-bronze_apiary"'));
  // Campfire stays instant without Mason badge
  assert.strictEqual(catalogEn.includes('data-testid="catalog-mason-badge-stone_age_campfire"'), false);

  // RewardHelpModal lists Bronze roles in both EN and VI
  const helpEn = renderLocale(
    'en',
    React.createElement(RewardHelpModal, { isOpen: true, onClose: () => {} })
  );
  assert.ok(helpEn.includes('Smith: -5% new building Coin cost per villager (cap -20%, min 1 Coin). Does not stack with Elder upgrades.'));
  assert.ok(helpEn.includes('Merchant: +5% additive Focus CoinBonus per villager (cap +20%). Focus Coins only.'));
  assert.ok(helpEn.includes('Mason: -5% Focus build &amp; upgrade time per villager (cap -20%, min 60s). Land clearing excluded.'));
  assert.ok(helpEn.includes('Bronze Guild: having at least 1 Smith, 1 Merchant, and 1 Mason grants +10% additive CoinBonus.'));

  const helpVi = renderLocale(
    'vi',
    React.createElement(RewardHelpModal, { isOpen: true, onClose: () => {} })
  );
  assert.ok(helpVi.includes('Thợ rèn: giảm 5% chi phí Coin xây công trình mới mỗi dân (trần -20%, tối thiểu 1 Coin). Không cộng dồn giảm giá nâng cấp của Trưởng lão.'));
  assert.ok(helpVi.includes('Thương nhân: +5% CoinBonus cộng dồn mỗi dân (trần +20%). Chỉ áp dụng cho Focus Coin.'));
  assert.ok(helpVi.includes('Thợ đá: giảm 5% thời gian Tập trung xây &amp; nâng cấp mỗi dân (trần -20%, tối thiểu 60s). Không giảm thời gian mở đất.'));
  assert.ok(helpVi.includes('Hội Đồ Đồng: có ít nhất 1 Thợ rèn, 1 Thương nhân và 1 Thợ đá tặng thêm +10% CoinBonus.'));
});

test('5C-2c-2 UI MapGridView, FocusJobAssignmentCard & FocusSceneArea: Bronze villagers render, hold tools in idle, and staff jobs', () => {
  const init = createInitialCivilizationState();
  const grid = GridMap.fromSnapshot(init.grid);
  grid.placeBuilding('cave_1', { x: 0, y: 0 }, { width: 3, height: 3 });
  grid.placeBuilding('lh_1', { x: 4, y: 0 }, { width: 4, height: 2 });
  const civState = {
    ...init,
    era: 'BRONZE_AGE' as const,
    grid: grid.toSnapshot(),
    buildings: [
      { id: 'cave_1', definitionId: 'stone_age_study_cave', position: { x: 0, y: 0 }, level: 2, placedAt: 10 },
      { id: 'lh_1', definitionId: 'bronze_longhouse', position: { x: 4, y: 0 }, level: 2, placedAt: 20 },
    ],
    villagers: [{ id: 'sv_1', role: 'elder' as const, recruitedAt: 10 }],
    bronzeVillagers: [
      { id: 'bv_smith', role: 'smith' as const, recruitedAt: 20 },
      { id: 'bv_merchant', role: 'merchant' as const, recruitedAt: 30 },
      { id: 'bv_mason', role: 'mason' as const, recruitedAt: 40 },
    ],
    founderRole: 'woodworker' as const,
  };

  // MapGridView shows wandering Bronze villagers
  const mapHtml = renderLocale(
    'en',
    React.createElement(MapGridView, {
      civilizationState: civState,
      placementDef: null,
      onPlaceBuilding: () => {},
      onInspectBuilding: () => {},
    })
  );
  assert.ok(mapHtml.includes('data-testid="map-villager-bv_smith"'));
  assert.ok(mapHtml.includes('data-villager-role="smith"'));
  assert.ok(mapHtml.includes('data-testid="map-villager-bv_merchant"'));
  assert.ok(mapHtml.includes('data-villager-role="merchant"'));
  assert.ok(mapHtml.includes('data-testid="map-villager-bv_mason"'));
  assert.ok(mapHtml.includes('data-villager-role="mason"'));

  // Idle FocusSceneModel routes: smith holds hammer (117), mason holds pickaxe (118), merchant has no tool
  const idleModel = buildFocusSceneModel(civState);
  const smithSceneVil = idleModel.villagers.find((v) => v.id === 'bv_smith')!;
  const merchantSceneVil = idleModel.villagers.find((v) => v.id === 'bv_merchant')!;
  const masonSceneVil = idleModel.villagers.find((v) => v.id === 'bv_mason')!;
  assert.ok(smithSceneVil && merchantSceneVil && masonSceneVil);

  const smithPose = getSceneVillagerRoute(smithSceneVil, idleModel, 'working', 0);
  const merchantPose = getSceneVillagerRoute(merchantSceneVil, idleModel, 'working', 0);
  const masonPose = getSceneVillagerRoute(masonSceneVil, idleModel, 'working', 0);
  assert.strictEqual(smithPose.showTool, true);
  assert.strictEqual(smithPose.toolKind, 'hammer');
  assert.strictEqual(smithPose.toolTileIndex, 117);
  assert.strictEqual(merchantPose.showTool, false);
  assert.strictEqual(masonPose.showTool, true);
  assert.strictEqual(masonPose.toolKind, 'pickaxe');
  assert.strictEqual(masonPose.toolTileIndex, 118);

  const idleSceneHtml = renderLocale(
    'en',
    React.createElement(FocusSceneArea, {
      era: 'BRONZE_AGE',
      sceneState: 'working',
      statusLabel: 'FOCUSING',
      chimeEnabled: true,
      onToggleChime: () => {},
      chimeAriaLabel: 'Mute',
      chimeTitle: 'Sound',
      civilizationState: civState,
    })
  );
  assert.ok(idleSceneHtml.includes('data-testid="scene-villager-bv_smith"'));
  assert.ok(idleSceneHtml.includes('data-testid="scene-tool-bv_smith"'));
  assert.ok(idleSceneHtml.includes('data-testid="scene-villager-bv_mason"'));
  assert.ok(idleSceneHtml.includes('data-testid="scene-tool-bv_mason"'));
  assert.ok(idleSceneHtml.includes('data-testid="scene-villager-bv_merchant"'));
  assert.strictEqual(idleSceneHtml.includes('data-testid="scene-tool-bv_merchant"'), false);

  // FocusJobAssignmentCard displays pool including Bronze villagers (crew total 5)
  const civWithJobs = {
    ...civState,
    jobs: [
      {
        id: 'j_work',
        kind: 'place' as const,
        status: 'ACTIVE' as const,
        definitionId: 'bronze_forge',
        buildingId: 'lh_1',
        crewRequired: 4,
        totalSeconds: 10800,
        remainingSeconds: 10800,
        paidCoins: 190,
        createdAt: 50,
      },
    ],
  };
  const cardHtml = renderLocale(
    'en',
    React.createElement(FocusJobAssignmentCard, {
      civilizationState: civWithJobs,
      autoMode: true,
      selectedJobIds: [],
      autoContinue: true,
      onToggleAutoMode: () => {},
      onToggleJob: () => {},
      onToggleAutoContinue: () => {},
    })
  );
  assert.ok(cardHtml.includes('5/5 crew') || cardHtml.includes('4/5 crew'));
  assert.ok(cardHtml.includes('data-testid="job-assign-villager-bv_smith"'));
  assert.ok(cardHtml.includes('data-testid="job-assign-villager-bv_mason"'));
});
