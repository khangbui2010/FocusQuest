import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES } from '../../src/i18n/locales/vi.ts';
import { translate } from '../../src/i18n/translator.ts';
import { SupportedLocale } from '../../src/i18n/types.ts';
import { BuildingCatalogPanel } from '../../src/ui/components/civilization/BuildingCatalogPanel.tsx';
import { EraAdvanceModal } from '../../src/ui/components/civilization/EraAdvanceModal.tsx';
import { CivilizationHeader } from '../../src/ui/components/civilization/CivilizationHeader.tsx';
import { FocusSceneArea } from '../../src/ui/components/FocusSceneArea.tsx';
import { Header } from '../../src/ui/components/Header.tsx';
import { ERA_ADVANCE_ENABLED } from '../../src/core/civilization/constants.ts';
import type { EraAdvanceCheckItem } from '../../src/core/civilization/eraRules.ts';
import { createInitialCivilizationState } from '../../src/core/civilization/civilizationState.ts';
import { applyDevMeetEraRequirements, getMinimumXpForLevel } from '../../src/dev/devStateHelpers.ts';
import {
  advanceEraClient,
  getEraAdvanceStatusClient,
  seedMockCivilizationForTest,
  sendExtensionMessage,
  setMockEraAdvanceEnabledForTest,
} from '../../src/ui/services/extensionClient.ts';
import { DevGodModePanel } from '../../src/dev/DevGodModePanel.tsx';
import {
  getSimulatorEraAdvanceOverride,
  setSimulatorEraAdvanceOverride,
} from '../../src/dev/devSimulatorPlugin.ts';
import { registerEraAdvanceOverrideProvider } from '../../src/ui/services/devRuntimeBridge.ts';

function renderWithLocale(locale: SupportedLocale, element: React.ReactElement): string {
  return renderToString(React.createElement(I18nProvider, { locale }, element));
}

test('5C-2c-3 UI: EraAdvanceModal confirm/success strings, fq-era-celebrate class, and prefers-reduced-motion CSS fallback', () => {
  assert.strictEqual(ERA_ADVANCE_ENABLED, true);

  const enConfirmWarn = translate('en', 'civ.era.confirmWarning', {
    fromEra: translate('en', 'eras.STONE_AGE'),
    targetEra: translate('en', 'eras.BRONZE_AGE'),
    cost: '500',
  });
  const viConfirmWarn = translate('vi', 'civ.era.confirmWarning', {
    fromEra: translate('vi', 'eras.STONE_AGE'),
    targetEra: translate('vi', 'eras.BRONZE_AGE'),
    cost: '500',
  });
  assert.ok(enConfirmWarn.includes('permanent') && enConfirmWarn.includes('500 Coins'));
  assert.ok(viConfirmWarn.includes('vĩnh viễn') && viConfirmWarn.includes('500 Coin'));

  const successHtmlEn = renderWithLocale(
    'en',
    React.createElement(EraAdvanceModal, {
      isOpen: true,
      currentEra: 'BRONZE_AGE',
      status: null,
      onClose: () => {},
      onAdvanceEra: async () => {},
      successEra: 'BRONZE_AGE',
      paidFeeCoins: 500,
    })
  );
  assert.ok(successHtmlEn.includes('data-testid="era-advance-success-view"'));
  assert.ok(successHtmlEn.includes('fq-era-celebrate'));
  assert.ok(successHtmlEn.includes('Welcome to the Bronze Age!'));

  // Verify Bronze role localization uses shared getLocalizedVillagerRoleName in EraAdvanceModal
  const modalWithBronzeCheck = renderWithLocale(
    'vi',
    React.createElement(EraAdvanceModal, {
      isOpen: true,
      currentEra: 'STONE_AGE',
      status: {
        enabled: true,
        currentEra: 'STONE_AGE',
        nextEra: 'BRONZE_AGE',
        eligible: false,
        feeCoins: 500,
        checks: [
          {
            id: 'villager:smith' as EraAdvanceCheckItem['id'],
            current: 0,
            required: 1,
            met: false,
          },
        ],
      },
      onClose: () => {},
      onAdvanceEra: async () => {},
    })
  );
  assert.ok(modalWithBronzeCheck.includes('Thợ rèn'));

  const rootDir = path.resolve(import.meta.dirname, '../..');
  const cssContent = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
  assert.ok(cssContent.includes('@keyframes fq-era-celebrate'));
  assert.ok(cssContent.includes('.fq-era-celebrate'));
  const reducedMotionSection = cssContent.split('@media (prefers-reduced-motion: reduce)')[1] ?? '';
  assert.ok(
    reducedMotionSection.includes('.fq-era-celebrate'),
    'src/index.css must disable .fq-era-celebrate inside @media (prefers-reduced-motion: reduce)'
  );
});

test('5C-2c-3 UI: BuildingCatalogPanel Stone vs Bronze tabs, Bronze building cards & localized requirements in EN/VI', () => {
  const stoneCatalog = renderWithLocale(
    'en',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 8,
      playerCoins: 500,
      lifetimeFocusMinutes: 300,
      currentEra: 'STONE_AGE',
      onSelectBuilding: () => {},
    })
  );
  assert.strictEqual(stoneCatalog.includes('data-testid="catalog-era-tabs"'), false);
  assert.strictEqual(stoneCatalog.includes('data-testid="catalog-card-line_council"'), false);

  const bronzeCatalogEn = renderWithLocale(
    'en',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 18,
      playerCoins: 3000,
      lifetimeFocusMinutes: 1800,
      currentEra: 'BRONZE_AGE',
      onSelectBuilding: () => {},
    })
  );
  assert.ok(bronzeCatalogEn.includes('data-testid="catalog-era-tabs"'));
  assert.ok(bronzeCatalogEn.includes('data-testid="catalog-card-line_survey"'));
  assert.ok(bronzeCatalogEn.includes('data-testid="catalog-card-line_workshop"'));
  assert.ok(bronzeCatalogEn.includes('data-testid="catalog-card-line_council"'));
  assert.ok(bronzeCatalogEn.includes('Land Archive'));
  assert.ok(bronzeCatalogEn.includes('Bronze Foundry Yard'));
  assert.ok(bronzeCatalogEn.includes('Citadel Council Hall'));
  assert.ok(bronzeCatalogEn.includes('Concurrent Job Slots +1'));

  const bronzeCatalogVi = renderWithLocale(
    'vi',
    React.createElement(BuildingCatalogPanel, {
      isOpen: true,
      onClose: () => {},
      playerLevel: 18,
      playerCoins: 3000,
      lifetimeFocusMinutes: 1800,
      currentEra: 'BRONZE_AGE',
      onSelectBuilding: () => {},
    })
  );
  assert.ok(bronzeCatalogVi.includes('data-testid="catalog-era-tab-STONE_AGE"'));
  assert.ok(bronzeCatalogVi.includes('data-testid="catalog-era-tab-BRONZE_AGE"'));
  assert.ok(bronzeCatalogVi.includes('Đồ Đá'));
  assert.ok(bronzeCatalogVi.includes('Đồ Đồng'));
  assert.ok(bronzeCatalogVi.includes('Kho đo đạc đất'));
  assert.ok(bronzeCatalogVi.includes('Xưởng Đúc &amp; Gốm Đồng'));
  assert.ok(bronzeCatalogVi.includes('Điện Hội Đồng Thành Quách'));
  assert.ok(bronzeCatalogVi.includes('Khe việc làm Song song +1'));
});

test('5C-2c-3 UI & Preview Simulator: Header & CivilizationHeader Era transition + Preview toggle keeps ERA_ADVANCE_ENABLED=false', async () => {
  const stoneHeader = renderWithLocale(
    'en',
    React.createElement(Header, {
      economy: { focusCoins: 100, totalXP: 0, level: 1 },
      era: 'STONE_AGE',
    })
  );
  assert.ok(stoneHeader.includes('Stone'));

  const bronzeCivHeader = renderWithLocale(
    'vi',
    React.createElement(CivilizationHeader, {
      era: 'BRONZE_AGE',
      focusCoins: 2000,
      lifetimeFocusMinutes: 1400,
      activeBonusRate: 0.85,
      isPlacementMode: false,
      selectedBuildingDef: null,
      onCancelPlacement: () => {},
      onOpenCatalog: () => {},
      onOpenExpansion: () => {},
      onOpenEraModal: () => {},
      eraAdvanceEnabled: true,
      eraAdvanceEligible: false,
    })
  );
  assert.ok(bronzeCivHeader.includes('Đồ Đồng'));

  // Verify FocusSceneArea reactive Era tool skin transition (STONE_AGE -> BRONZE_AGE)
  const sceneCivBase = {
    ...createInitialCivilizationState(),
    villagers: [{ id: 'v_cr', era: 'STONE_AGE' as const, role: 'crafter' as const, recruitedAt: 10 }],
    founderRole: null,
  };
  const stoneFocusHtml = renderWithLocale(
    'en',
    React.createElement(FocusSceneArea, {
      era: 'STONE_AGE',
      sceneState: 'working',
      statusLabel: 'FOCUSING',
      chimeEnabled: true,
      onToggleChime: () => {},
      chimeAriaLabel: 'Mute',
      chimeTitle: 'Sound',
      reducedMotion: true,
      civilizationState: { ...sceneCivBase, era: 'STONE_AGE' },
    })
  );
  assert.ok(stoneFocusHtml.includes('data-tool-kind="hammer"'));
  assert.ok(stoneFocusHtml.includes('data-tool-era="STONE_AGE"'));

  const bronzeFocusHtml = renderWithLocale(
    'en',
    React.createElement(FocusSceneArea, {
      era: 'BRONZE_AGE',
      sceneState: 'working',
      statusLabel: 'FOCUSING',
      chimeEnabled: true,
      onToggleChime: () => {},
      chimeAriaLabel: 'Mute',
      chimeTitle: 'Sound',
      reducedMotion: true,
      civilizationState: { ...sceneCivBase, era: 'BRONZE_AGE' },
    })
  );
  assert.ok(bronzeFocusHtml.includes('data-tool-kind="hammer"'));
  assert.ok(bronzeFocusHtml.includes('data-tool-era="BRONZE_AGE"'));

  const devPanelHtml = renderWithLocale(
    'en',
    React.createElement(DevGodModePanel, {
      onRefreshState: async () => {},
      isOpen: true,
    })
  );
  assert.ok(devPanelHtml.includes('data-testid="dev-preset-era_ready"'));
  assert.ok(devPanelHtml.includes('data-testid="dev-preset-bronze_started"'));
  assert.ok(devPanelHtml.includes('data-testid="dev-meet-era-requirements"'));
  assert.ok(devPanelHtml.includes('data-testid="dev-toggle-era-override"'));
  assert.ok(devPanelHtml.includes('Preview Era Switch:'));

  // Test Preview simulator Era toggle without mutating ERA_ADVANCE_ENABLED
  const baseSeed = applyDevMeetEraRequirements({
    civ: { ...createInitialCivilizationState(), founderRole: 'crafter' },
    economy: { focusCoins: 2500, totalXP: getMinimumXpForLevel(10), level: 10 },
    dailyStats: {},
    nowMs: 1_765_300_000_000,
  });

  registerEraAdvanceOverrideProvider(() => getSimulatorEraAdvanceOverride());
  setSimulatorEraAdvanceOverride(null);
  setMockEraAdvanceEnabledForTest(false);
  const realDateNow = Date.now;
  let fakeNow = 1_765_300_100_000;
  Date.now = () => fakeNow;

  try {
    seedMockCivilizationForTest(baseSeed.civ, baseSeed.economy);
    const initialStatus = await getEraAdvanceStatusClient();
    assert.strictEqual(initialStatus.data?.enabled, false);

    // Clear explicit test override, then enable Preview Override
    setMockEraAdvanceEnabledForTest(null);
    setSimulatorEraAdvanceOverride(true);
    const previewOnStatus = await getEraAdvanceStatusClient();
    assert.strictEqual(previewOnStatus.data?.enabled, true);

    // Earn >= 420 focus minutes in simulator so ADVANCE_ERA eligibility passes
    await sendExtensionMessage({
      action: 'START_SESSION',
      payload: { mode: 'COUNTDOWN', targetMinutes: 420, profileId: 'profile-study-research' },
    });
    fakeNow += 421 * 60 * 1000;
    await sendExtensionMessage({ action: 'GET_SESSION_STATE' });
    await sendExtensionMessage({ action: 'RESET_SESSION' });
    seedMockCivilizationForTest(baseSeed.civ, { ...baseSeed.economy, focusCoins: 2500 });

    const advRes = await advanceEraClient({ fromEra: 'STONE_AGE', targetEra: 'BRONZE_AGE' });
    assert.strictEqual(advRes.success, true);
    assert.strictEqual(advRes.data?.newEra, 'BRONZE_AGE');
    assert.strictEqual(advRes.data?.economy.focusCoins, 950);
    assert.strictEqual(ERA_ADVANCE_ENABLED, true);
  } finally {
    Date.now = realDateNow;
    setSimulatorEraAdvanceOverride(null);
    registerEraAdvanceOverrideProvider(null);
    setMockEraAdvanceEnabledForTest(null);
    seedMockCivilizationForTest(createInitialCivilizationState(), {
      focusCoins: 0,
      totalXP: 0,
      level: 1,
    });
  }
});

test('5C-2c-3 i18n: 100% key parity and non-empty values between EN_MESSAGES and VI_MESSAGES', () => {
  const enKeys = Object.keys(EN_MESSAGES).sort();
  const viKeys = Object.keys(VI_MESSAGES).sort();
  assert.deepStrictEqual(enKeys, viKeys);
  for (const key of enKeys) {
    assert.ok(
      typeof (EN_MESSAGES as Record<string, string>)[key] === 'string' &&
        (EN_MESSAGES as Record<string, string>)[key].trim().length > 0,
      `Empty EN translation for ${key}`
    );
    assert.ok(
      typeof (VI_MESSAGES as Record<string, string>)[key] === 'string' &&
        (VI_MESSAGES as Record<string, string>)[key].trim().length > 0,
      `Empty VI translation for ${key}`
    );
  }
});
