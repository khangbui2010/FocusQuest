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
import { validateCivilizationState, createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { ERA_ADVANCE_FEE_DATA } from '../../src/core/civilization/eraRules.ts';
import { Villager } from '../../src/core/civilization/villager.ts';
import { BuildingCatalogPanel } from '../../src/ui/components/civilization/BuildingCatalogPanel.tsx';
import { BuildingDetailsModal } from '../../src/ui/components/civilization/BuildingDetailsModal.tsx';
import { EraAdvanceModal } from '../../src/ui/components/civilization/EraAdvanceModal.tsx';
import { SpriteGallery } from '../../src/ui/components/civilization/SpriteGallery.tsx';
import { VillagerSprite } from '../../src/ui/components/civilization/VillagerSprite.tsx';
import {
  CLASSICAL_MARATHON_PRESETS,
  DurationPresetChips,
} from '../../src/ui/components/DurationPresetChips.tsx';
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

test('5C-1 UI & i18n: Classical building bands, new lines, Classical villager roles & Era labels resolve cleanly in EN/VI', () => {
  for (const locale of ['en', 'vi'] as const) {
    assert.ok(getLocalizedEraName(locale, 'CLASSICAL').length > 0);

    for (const def of ALL_BUILDING_DEFINITIONS) {
      if (def.era === 'MEDIEVAL') continue;
      const classicalBand = def.skinBands?.find((b) => b.era === 'CLASSICAL');
      assert.ok(classicalBand, `${def.id} missing CLASSICAL skinBand`);
      const name = getLocalizedBuildingName(locale, def, undefined, classicalBand!.minLevel);
      const desc = getLocalizedBuildingDescription(locale, def, undefined, classicalBand!.minLevel);
      assert.ok(name.length > 0 && !name.includes('buildings.'), `${def.id} name leaked in ${locale}`);
      assert.ok(desc.length > 0 && !desc.includes('buildings.'), `${def.id} desc leaked in ${locale}`);
    }

    for (const role of ['philosopher', 'orator', 'legion_engineer'] as const) {
      const roleName = getLocalizedVillagerRoleName(locale, role);
      assert.ok(roleName.length > 0 && !roleName.includes('civ.'), `${role} leaked in ${locale}`);
    }
  }

  // Exact key parity check for Classical additions
  assert.deepStrictEqual(Object.keys(EN_MESSAGES).sort(), Object.keys(VI_MESSAGES).sort());
});

test('5C-1 UI: BuildingCatalogPanel gates CLASSICAL tab until CLASSICAL Era and renders 4 tabs + marathon/consistency cards', () => {
  const ironHtml = renderWithLocale(
    'en',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 38,
      playerCoins: 5000,
      lifetimeFocusMinutes: 5000,
      currentEra: 'IRON_AGE',
      placedBuildings: [],
      onSelectBuilding: () => {},
    })
  );
  assert.ok(ironHtml.includes('data-testid="catalog-era-tab-IRON_AGE"'));
  assert.ok(!ironHtml.includes('data-testid="catalog-era-tab-CLASSICAL"'));
  assert.ok(ironHtml.includes('data-testid="catalog-era-tabs" class="grid grid-cols-3'));
  assert.ok(!ironHtml.includes('data-testid="catalog-era-tabs" class="grid grid-cols-4'));
  assertNoRawI18nKeys(ironHtml, 'BuildingCatalogPanel(IRON_AGE)');

  for (const locale of ['en', 'vi'] as const) {
    const classicalHtml = renderWithLocale(
      locale,
      React.createElement(BuildingCatalogPanel, {
        isOpen: true,
        onClose: () => {},
        playerLevel: 44,
        playerCoins: 10000,
        lifetimeFocusMinutes: 6000,
        currentEra: 'CLASSICAL',
        placedBuildings: [],
        onSelectBuilding: () => {},
      })
    );
    assert.ok(classicalHtml.includes('data-testid="catalog-era-tab-CLASSICAL"'));
    assert.ok(classicalHtml.includes('data-testid="catalog-era-tabs" class="grid grid-cols-4'));
    assert.ok(classicalHtml.includes('data-testid="catalog-card-line_amphitheater"'));
    assert.ok(classicalHtml.includes('data-testid="catalog-card-line_academy"'));
    assert.ok(
      classicalHtml.includes(locale === 'en' ? '90m' : '90p')
    );
    assertNoRawI18nKeys(classicalHtml, `BuildingCatalogPanel(CLASSICAL:${locale})`);
  }
});

test('5C-1 UI: BuildingDetailsModal renders 4th Classical dwelling tab, <Lv.16 guard, Lv.15->16 preview, Classical recruitment & Demolish guard', () => {
  const classicalVillagers = [
    { id: 'cv_1', era: 'CLASSICAL' as const, role: 'philosopher' as const, recruitedAt: 1 },
    { id: 'cv_2', era: 'CLASSICAL' as const, role: 'orator' as const, recruitedAt: 2 },
    { id: 'cv_3', era: 'CLASSICAL' as const, role: 'legion_engineer' as const, recruitedAt: 3 },
  ];

  const dwellingLv15: BuildingInstance = {
    id: 'dw_15',
    definitionId: 'line_dwelling',
    position: { x: 0, y: 0 },
    level: 15,
    placedAt: 1_760_000_000_000,
  };
  const dwellingLv16: BuildingInstance = {
    ...dwellingLv15,
    id: 'dw_16',
    level: 16,
  };

  for (const locale of ['en', 'vi'] as const) {
    // 1. Lv.15 in Classical Era -> shows 4-tab bar + upgrade slots preview (Lv.15->16)
    const lv15Html = renderWithLocale(
      locale,
      React.createElement(BuildingDetailsModal, {
        building: dwellingLv15,
        onClose: () => {},
        onRemove: async () => {},
        onUpgrade: async () => {},
        onRecruitVillager: async () => {},
        playerLevel: 44,
        playerCoins: 10000,
        currentEra: 'CLASSICAL',
        villagers: classicalVillagers,
      })
    );
    assert.ok(lv15Html.includes('data-testid="dwelling-tier-tabs"'));
    assert.ok(lv15Html.includes('data-testid="dwelling-tier-tab-CLASSICAL"'));
    assert.ok(lv15Html.includes('data-testid="classical-hall-upgrade-slots-preview"'));
    assertNoRawI18nKeys(lv15Html, `BuildingDetailsModal(dw15:${locale})`);

    // 2. Lv.16 in Classical Era -> auto-selects CLASSICAL tab, shows Classical capacity, roles, buff summary & demolish blocker
    const lv16Html = renderWithLocale(
      locale,
      React.createElement(BuildingDetailsModal, {
        building: dwellingLv16,
        onClose: () => {},
        onRemove: async () => {},
        onUpgrade: async () => {},
        onRecruitVillager: async () => {},
        playerLevel: 44,
        playerCoins: 10000,
        currentEra: 'CLASSICAL',
        villagers: classicalVillagers,
      })
    );
    assert.ok(lv16Html.includes('data-testid="classical-hall-village-section"'));
    assert.ok(lv16Html.includes('data-testid="classical-hall-capacity-counter"'));
    assert.ok(lv16Html.includes('data-testid="classical-role-count-philosopher"'));
    assert.ok(lv16Html.includes('data-testid="classical-role-count-orator"'));
    assert.ok(lv16Html.includes('data-testid="classical-role-count-legion_engineer"'));
    assert.ok(lv16Html.includes('data-testid="classical-hall-buff-summary"'));
    assert.ok(lv16Html.includes('data-testid="demolish-blocked-classical-villagers-hint"'));
    assertNoRawI18nKeys(lv16Html, `BuildingDetailsModal(dw16:${locale})`);
  }
});

test('5C-1 UI: EraAdvanceModal (Iron->Classical & Classical terminal), DurationPresetChips (90m Marathon), StatsView (Academy Consistency), RewardHelpModal & SpriteGallery 7e', () => {
  for (const locale of ['en', 'vi'] as const) {
    // 1. Iron -> Classical checklist
    const ironChecklistHtml = renderWithLocale(
      locale,
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'IRON_AGE',
        status: {
          enabled: true,
          currentEra: 'IRON_AGE',
          nextEra: 'CLASSICAL',
          eligible: true,
          feeCoins: ERA_ADVANCE_FEE_DATA.IRON_AGE!.feeCoins,
          checks: [
            { id: 'total_focus_minutes', current: 3000, required: 2820, met: true },
            { id: 'fee_coins', current: 15000, required: 12100, met: true },
          ],
        },
        onClose: () => {},
        onAdvanceEra: async () => {},
      })
    );
    assert.ok(ironChecklistHtml.includes('2820') || ironChecklistHtml.includes('2,820'));
    assert.ok(ironChecklistHtml.includes('12.1K') || ironChecklistHtml.includes('12,100') || ironChecklistHtml.includes('12100'));
    assertNoRawI18nKeys(ironChecklistHtml, `EraAdvanceModal(Iron->Classical:${locale})`);

    // 2. Classical success banner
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
    assert.ok(classicalSuccessHtml.includes('data-testid="era-advance-success-view"'));
    assertNoRawI18nKeys(classicalSuccessHtml, `EraAdvanceModal(ClassicalSuccess:${locale})`);

    // 3. Classical terminal view ("Medieval Age: coming later")
    const classicalTerminalHtml = renderWithLocale(
      locale,
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'CLASSICAL',
        status: {
          enabled: true,
          currentEra: 'CLASSICAL',
          nextEra: null,
          eligible: false,
          feeCoins: 0,
          checks: [],
        },
        onClose: () => {},
        onAdvanceEra: async () => {},
      })
    );
    assert.ok(classicalTerminalHtml.includes('data-testid="era-already-advanced-view"'));
    assertNoRawI18nKeys(classicalTerminalHtml, `EraAdvanceModal(ClassicalTerminal:${locale})`);

    // 4. DurationPresetChips 90m Classical marathon preset
    const marathonChipsHtml = renderWithLocale(
      locale,
      React.createElement(DurationPresetChips, {
        selectedMinutes: 90,
        onSelectMinutes: () => {},
        classicalPresets: CLASSICAL_MARATHON_PRESETS,
      })
    );
    assert.ok(marathonChipsHtml.includes('data-testid="classical-marathon-preset-chips"'));
    assert.ok(marathonChipsHtml.includes('data-testid="classical-marathon-preset-90"'));
    assert.ok(marathonChipsHtml.includes('90m'));
    assertNoRawI18nKeys(marathonChipsHtml, `DurationPresetChips(Classical:${locale})`);

    // 5. StatsView Academy Consistency Card (locked vs unlocked computed from real dailyStats)
    const statsLocked = renderWithLocale(
      locale,
      React.createElement(StatsView, {
        todayStats: null,
        buildings: [],
        initialAllDailyStats: {},
      })
    );
    assert.ok(statsLocked.includes('data-testid="stats-classical-consistency-card"'));
    assert.ok(statsLocked.includes('data-unlocked="false"'));
    assert.ok(statsLocked.includes('data-testid="stats-classical-consistency-locked-hint"'));
    assertNoRawI18nKeys(statsLocked, `StatsView(ClassicalLocked:${locale})`);

    const statsUnlocked = renderWithLocale(
      locale,
      React.createElement(StatsView, {
        todayStats: {
          date: '2026-10-08',
          totalFocusMinutes: 90,
          completedSessions: 1,
          abandonedSessions: 0,
          coinsEarned: 150,
          xpEarned: 350,
        },
        todayOverride: '2026-10-08',
        buildings: [
          {
            id: 'acad_1',
            definitionId: 'line_academy',
            position: { x: 0, y: 0 },
            level: 1,
            placedAt: 100,
          },
        ],
        initialAllDailyStats: {
          '2026-10-07': {
            date: '2026-10-07',
            totalFocusMinutes: 60,
            completedSessions: 1,
            abandonedSessions: 0,
            coinsEarned: 90,
            xpEarned: 200,
          },
          '2026-10-08': {
            date: '2026-10-08',
            totalFocusMinutes: 90,
            completedSessions: 1,
            abandonedSessions: 0,
            coinsEarned: 150,
            xpEarned: 350,
          },
        },
      })
    );
    assert.ok(statsUnlocked.includes('data-unlocked="true"'));
    assert.ok(statsUnlocked.includes('data-testid="stats-classical-consistency-rhythm"'));
    assert.ok(statsUnlocked.includes('data-testid="stats-classical-consistency-best-weekday"'));
    assert.ok(statsUnlocked.includes('data-testid="stats-classical-consistency-weekday-bars"'));
    assert.ok(statsUnlocked.includes('2/28'));
    assertNoRawI18nKeys(statsUnlocked, `StatsView(ClassicalUnlocked:${locale})`);

    // 6. RewardHelpModal 475% cap & Classical roles
    const helpHtml = renderWithLocale(
      locale,
      React.createElement(RewardHelpModal, { isOpen: true, onClose: () => {} })
    );
    assert.ok(helpHtml.includes('475%'));
    assert.ok(helpHtml.includes(locale === 'en' ? 'Philosopher' : 'Triết gia'));
    assert.ok(helpHtml.includes(locale === 'en' ? 'Classical Guild' : 'Hội Cổ Đại'));
    assertNoRawI18nKeys(helpHtml, `RewardHelpModal:${locale}`);

    // 7. Classical VillagerSprite placeholder filter & badge
    const vHtml = renderWithLocale(
      locale,
      React.createElement(VillagerSprite, {
        testId: 'map-villager-cv_test',
        era: 'CLASSICAL',
        role: 'philosopher',
        animation: 'idle',
      })
    );
    assert.ok(vHtml.includes('data-testid="map-villager-cv_test"'));
    assert.ok(vHtml.includes('hue-rotate'));
  }

  // 8. SpriteGallery 7e Classical villagers section
  const galleryHtml = renderWithLocale('en', React.createElement(SpriteGallery, {}));
  assert.ok(galleryHtml.includes('data-testid="gallery-classical-villagers-section"'));
  assert.ok(galleryHtml.includes('data-testid="gallery-classical-villager-philosopher"'));
  assert.ok(galleryHtml.includes('data-testid="gallery-classical-villager-orator"'));
  assert.ok(galleryHtml.includes('data-testid="gallery-classical-villager-legion_engineer"'));
});

test('5C-1 DevTools & State Migration: classical_ready, classical_started, DEV_MEET_ERA_REQUIREMENTS CLASSICAL, applyDevRecruitFree & sanitizeImportedBundle', () => {
  const fixedNow = 1_765_000_000_000;

  // 1. classical_ready preset
  const ready = buildDevPresetState('classical_ready', fixedNow);
  assert.equal(ready.civ.era, 'IRON_AGE');
  assert.equal(validateCivilizationState(ready.civ).isValid, true);
  assert.ok(ready.economy.focusCoins >= ERA_ADVANCE_FEE_DATA.IRON_AGE!.feeCoins);

  // 2. classical_started preset
  const started = buildDevPresetState('classical_started', fixedNow);
  assert.equal(started.civ.era, 'CLASSICAL');
  assert.equal(validateCivilizationState(started.civ).isValid, true);
  assert.ok(started.civ.buildings.some((b: BuildingInstance) => b.definitionId === 'line_amphitheater'));
  assert.ok(started.civ.buildings.some((b: BuildingInstance) => b.definitionId === 'line_academy'));
  assert.equal(
    (started.civ.villagers ?? []).filter((v: Villager) => v.era === 'CLASSICAL').length,
    3
  );

  // 3. applyDevMeetEraRequirements targetEra='CLASSICAL'
  const met = applyDevMeetEraRequirements({
    civ: createInitialCivilizationState(),
    economy: { focusCoins: 0, totalXP: 0, level: 1 },
    dailyStats: {},
    targetEra: 'CLASSICAL',
    nowMs: fixedNow,
  });
  assert.ok(met.economy.focusCoins >= ERA_ADVANCE_FEE_DATA.IRON_AGE!.feeCoins);

  // 4. applyDevRecruitFree('philosopher') inside classical_started
  const recruited = applyDevRecruitFree(started.civ, 'philosopher', fixedNow + 500);
  assert.equal(validateCivilizationState(recruited).isValid, true);
  assert.equal(
    (recruited.villagers ?? []).filter((v: Villager) => v.era === 'CLASSICAL').length,
    4
  );

  // 5. sanitizeImportedBundle preserves implemented CLASSICAL/MEDIEVAL era and downgrades unimplemented RENAISSANCE to STONE_AGE
  const sanitizedClassical = sanitizeImportedBundle({
    version: 1,
    exportedAt: fixedNow,
    economy: ready.economy,
    civilization: started.civ,
    quests: started.questState,
    dailyStats: started.dailyStats,
  });
  assert.equal(sanitizedClassical.civ.era, 'CLASSICAL');

  const sanitizedFuture = sanitizeImportedBundle({
    version: 1,
    exportedAt: fixedNow,
    economy: ready.economy,
    civilization: { ...started.civ, era: 'RENAISSANCE' },
    quests: started.questState,
    dailyStats: started.dailyStats,
  });
  assert.equal(sanitizedFuture.civ.era, 'STONE_AGE');

  // 6. DevGodModePanel renders Classical buttons cleanly when closed/open
  const devHtml = renderToString(
    React.createElement(DevGodModePanel, {
      onRefreshState: async () => {},
      isOpen: true,
    })
  );
  assert.ok(devHtml.includes('classical_ready'));
  assert.ok(devHtml.includes('classical_started'));
  assert.ok(devHtml.includes('data-testid="dev-meet-classical-era-requirements"'));
});
