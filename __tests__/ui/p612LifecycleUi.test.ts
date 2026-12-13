import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { SupportedLocale } from '../../src/i18n/types.ts';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES } from '../../src/i18n/locales/vi.ts';
import { BuildingDetailsModal } from '../../src/ui/components/civilization/BuildingDetailsModal.tsx';
import { EraAdvanceModal } from '../../src/ui/components/civilization/EraAdvanceModal.tsx';
import { RewardHelpModal } from '../../src/ui/components/RewardHelpModal.tsx';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import { Villager } from '../../src/core/civilization/villager.ts';

function renderLocale(locale: SupportedLocale, element: React.ReactElement): string {
  return renderToString(React.createElement(I18nProvider, { locale }, element));
}

function assertNoLeakedKeys(html: string, context: string): void {
  const match = html.match(/\b(?:buildings|civ|stats|help|timer|eras|awards)\.[a-zA-Z0-9_.-]+/);
  assert.equal(match, null, `Leaked i18n key ${match?.[0]} in ${context}`);
}

test('P6.12 UI EN/VI: i18n keys exact parity and EraAdvanceModal + RewardHelpModal reflect buff decay, Dwelling-gated Elder & base slot', () => {
  assert.deepStrictEqual(Object.keys(EN_MESSAGES).sort(), Object.keys(VI_MESSAGES).sort());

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
    assertNoLeakedKeys(eraHtml, `EraAdvanceModal:${locale}`);

    const helpHtml = renderLocale(
      locale,
      React.createElement(RewardHelpModal, {
        isOpen: true,
        onClose: () => {},
      })
    );
    assert.ok(helpHtml.includes('data-testid="help-villager-lifecycle-rule"'));
    assert.ok(helpHtml.includes('240'));
    assert.ok(helpHtml.includes('420'));
    assertNoLeakedKeys(helpHtml, `RewardHelpModal:${locale}`);
  }
});

test('P6.12 UI BuildingDetailsModal: shows waiting-for-Dwelling status, expired buff indicator, zero-villager base slot recruit & low-villager banner', () => {
  const dwellingLv5: BuildingInstance = {
    id: 'dw_5',
    definitionId: 'line_dwelling',
    position: { x: 0, y: 0 },
    level: 5,
    placedAt: 100,
  };

  const waitingVillagers: Villager[] = [
    {
      id: 'sv_wait_1',
      era: 'STONE_AGE',
      role: 'crafter',
      recruitedAt: 10,
      buffExpiresAtFocusMinutes: 540, // Expired at 600m
      retiresAtFocusMinutes: null, // Not retired yet (Dwelling is Lv.5)
    },
  ];

  // 1) Immediate prior-Era villager stays active crew waiting for Bronze Lv.6, buff shows expired at 600m
  for (const locale of ['en', 'vi'] as const) {
    const html = renderLocale(
      locale,
      React.createElement(BuildingDetailsModal, {
        building: dwellingLv5,
        buildings: [dwellingLv5],
        currentEra: 'BRONZE_AGE',
        playerLevel: 20,
        playerCoins: 1000,
        lifetimeFocusMinutes: 600,
        villagers: waitingVillagers,
        founderRole: 'elder',
        founderRetired: false,
        founderLifecycle: {
          recruitedAtFocusMinutes: 0,
          buffExpiresAtFocusMinutes: 640, // 40m remaining
          retiresAtFocusMinutes: null,
        },
        onClose: () => {},
        onRemove: async () => {},
        onUpgrade: async () => {},
        onRecruitVillager: async () => {},
      })
    );

    assert.ok(html.includes('data-testid="waiting-upgrade-residents-section"'));
    assert.ok(html.includes('data-testid="waiting-upgrade-resident-sv_wait_1"'));
    assert.ok(html.includes('data-testid="resident-buff-status-sv_wait_1"'));
    assert.ok(html.includes('data-testid="resident-buff-status-founder_villager"'));
    assert.ok(
      locale === 'en' ? html.includes('Buff expired') : html.includes('Hết buff'),
      `Missing expired buff tag (${locale})`
    );
    assert.ok(
      locale === 'en' ? html.includes('Buff 40m') : html.includes('Buff 40p'),
      `Missing remaining buff tag (${locale})`
    );
    assertNoLeakedKeys(html, `WaitingResidents:${locale}`);
  }

  // 2) 0-villager BRONZE_AGE with Lv.5 Dwelling on BRONZE tab -> shows non-blocking low banner AND base slot recruit UI
  for (const locale of ['en', 'vi'] as const) {
    const dwLv6: BuildingInstance = { ...dwellingLv5, level: 5 };
    const zeroHtml = renderLocale(
      locale,
      React.createElement(BuildingDetailsModal, {
        building: dwLv6,
        buildings: [dwLv6],
        currentEra: 'BRONZE_AGE',
        playerLevel: 20,
        playerCoins: 5000,
        lifetimeFocusMinutes: 1000,
        villagers: [],
        founderRole: 'elder',
        founderRetired: true,
        onClose: () => {},
        onRemove: async () => {},
        onUpgrade: async () => {},
        onRecruitVillager: async () => {},
      })
    );
    assert.ok(zeroHtml.includes('data-testid="dwelling-low-villager-banner"'));
    assert.ok(zeroHtml.includes('data-testid="recruit-villager-btn"'));
    assertNoLeakedKeys(zeroHtml, `ZeroVillagerBanner:${locale}`);
  }
});
