import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';

import {
  ALL_BUILDING_DEFINITIONS,
} from '../../src/core/civilization/buildingCatalog.ts';
import {
  CIVILIZATION_ERAS,
  normalizeLegacyEra,
} from '../../src/core/civilization/buildingTypes.ts';
import {
  BRONZE_TO_IRON_ADVANCE_COINS,
  BRONZE_TO_IRON_ADVANCE_MINUTES,
} from '../../src/core/civilization/constants.ts';
import {
  createInitialCivilizationState,
  normalizeLegacyCivilizationEraFields,
  sanitizeCivilizationState,
} from '../../src/core/civilization/civilizationState.ts';
import {
  ERA_ADVANCE_FEE_DATA,
  getEraAdvanceRequirements,
  isEraImplemented,
} from '../../src/core/civilization/eraRules.ts';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES } from '../../src/i18n/locales/vi.ts';
import { MemoryStorageAdapter } from '../../src/storage/memoryStorageAdapter.ts';
import { STORAGE_KEYS } from '../../src/storage/storageKeys.ts';
import { StorageManager } from '../../src/storage/storageManager.ts';
import { EraAdvanceModal } from '../../src/ui/components/civilization/EraAdvanceModal.tsx';
import { formatCoins } from '../../src/ui/utils/formatters.ts';
import { PROPOSED_GATES_PACE2A } from '../../scripts/simulatePacing.ts';

test('PACE-2b: all 10 Era advance gates match approved values and PROPOSED_GATES_PACE2A parity', () => {
  const expectedGates = [
    { fromEra: 'STONE_AGE', nextEra: 'BRONZE_AGE', feeCoins: 1550, minTotalFocusMinutes: 420 },
    { fromEra: 'BRONZE_AGE', nextEra: 'IRON_AGE', feeCoins: 4700, minTotalFocusMinutes: 1140 },
    { fromEra: 'IRON_AGE', nextEra: 'CLASSICAL', feeCoins: 10400, minTotalFocusMinutes: 2340 },
    { fromEra: 'CLASSICAL', nextEra: 'MEDIEVAL', feeCoins: 18500, minTotalFocusMinutes: 4200 },
    { fromEra: 'MEDIEVAL', nextEra: 'RENAISSANCE', feeCoins: 32000, minTotalFocusMinutes: 6780 },
    { fromEra: 'RENAISSANCE', nextEra: 'INDUSTRIAL', feeCoins: 58000, minTotalFocusMinutes: 10200 },
    { fromEra: 'INDUSTRIAL', nextEra: 'ELECTRIC', feeCoins: 92500, minTotalFocusMinutes: 14820 },
    { fromEra: 'ELECTRIC', nextEra: 'MODERN', feeCoins: 143000, minTotalFocusMinutes: 20640 },
    { fromEra: 'MODERN', nextEra: 'FUTURISTIC', feeCoins: 218000, minTotalFocusMinutes: 27720 },
    { fromEra: 'FUTURISTIC', nextEra: 'INTERPLANETARY', feeCoins: 327000, minTotalFocusMinutes: 36420 },
  ] as const;

  assert.equal(BRONZE_TO_IRON_ADVANCE_COINS, 4700);
  assert.equal(BRONZE_TO_IRON_ADVANCE_MINUTES, 1140);

  for (const expected of expectedGates) {
    assert.deepStrictEqual(ERA_ADVANCE_FEE_DATA[expected.fromEra], expected);
    const simGate = PROPOSED_GATES_PACE2A[expected.fromEra];
    assert.ok(simGate, `Missing gate in PROPOSED_GATES_PACE2A for ${expected.fromEra}`);
    assert.equal(simGate.feeCoins, expected.feeCoins);
    assert.equal(simGate.minTotalFocusMinutes, expected.minTotalFocusMinutes);
  }
  assert.equal(ERA_ADVANCE_FEE_DATA.INTERPLANETARY, undefined);

  // Eras 8-11 stay unimplemented (INDUSTRIAL is implemented in P-Era7-1, beta cap stays RENAISSANCE)
  assert.equal(isEraImplemented('RENAISSANCE'), true);
  assert.equal(isEraImplemented('INDUSTRIAL'), true);
  for (const era of ['ELECTRIC', 'MODERN', 'FUTURISTIC', 'INTERPLANETARY'] as const) {
    assert.equal(isEraImplemented(era), false);
  }
  assert.equal(getEraAdvanceRequirements('MEDIEVAL')?.nextEra, 'RENAISSANCE');
  assert.equal(getEraAdvanceRequirements('RENAISSANCE')?.nextEra, 'INDUSTRIAL');
  assert.equal(getEraAdvanceRequirements('INDUSTRIAL'), null);
  assert.equal(getEraAdvanceRequirements('ELECTRIC'), null);
});

test('PACE-2b: Era 8 renamed EARLY_MODERN -> ELECTRIC with EN/VI labels and defensive legacy normalization', async () => {
  assert.equal(CIVILIZATION_ERAS[7], 'ELECTRIC');
  assert.equal((CIVILIZATION_ERAS as readonly string[]).includes('EARLY_MODERN'), false);
  assert.equal(EN_MESSAGES['eras.ELECTRIC'], 'Electric Era');
  assert.equal(VI_MESSAGES['eras.ELECTRIC'], 'Thời Điện khí');
  assert.equal(EN_MESSAGES['header.eraShort.ELECTRIC'], 'Electric');
  assert.equal(VI_MESSAGES['header.eraShort.ELECTRIC'], 'Điện khí');

  assert.equal(normalizeLegacyEra('EARLY_MODERN'), 'ELECTRIC');
  assert.equal(normalizeLegacyEra('ELECTRIC'), 'ELECTRIC');
  assert.equal(normalizeLegacyEra('STONE_AGE'), 'STONE_AGE');

  const legacyRaw = {
    ...createInitialCivilizationState(),
    era: 'EARLY_MODERN',
    villagers: [
      { id: 'v_legacy_8', era: 'EARLY_MODERN', role: 'crafter', recruitedAt: 1000 },
    ],
    recruitedHistory: { EARLY_MODERN: 3 },
    eraAdvancedAtMinutes: { EARLY_MODERN: 15000 },
  };

  const normalized = normalizeLegacyCivilizationEraFields(legacyRaw) as Record<string, unknown>;
  assert.equal(normalized.era, 'ELECTRIC');
  assert.equal((normalized.villagers as Array<{ era: string }>)[0].era, 'ELECTRIC');
  assert.equal((normalized.recruitedHistory as Record<string, number>).ELECTRIC, 3);
  assert.equal((normalized.recruitedHistory as Record<string, number>).EARLY_MODERN, undefined);
  assert.equal((normalized.eraAdvancedAtMinutes as Record<string, number>).ELECTRIC, 15000);
  assert.equal((normalized.eraAdvancedAtMinutes as Record<string, number>).EARLY_MODERN, undefined);

  const legacySanitizeRaw = {
    ...createInitialCivilizationState(),
    era: 'EARLY_MODERN',
    villagers: [
      { id: 'v_legacy_s', era: 'STONE_AGE', role: 'crafter', recruitedAt: 1000 },
    ],
    recruitedHistory: { EARLY_MODERN: 3 },
    eraAdvancedAtMinutes: { EARLY_MODERN: 15000 },
  };

  const sanitized = sanitizeCivilizationState(legacySanitizeRaw);
  assert.ok(sanitized);
  assert.equal(sanitized.era, 'ELECTRIC');
  assert.equal(sanitized.recruitedHistory?.ELECTRIC, 3);
  assert.equal(sanitized.eraAdvancedAtMinutes?.ELECTRIC, 15000);

  const adapter = new MemoryStorageAdapter();
  await adapter.set(STORAGE_KEYS.CIVILIZATION, legacySanitizeRaw);
  const storage = new StorageManager(adapter);
  const loaded = await storage.getCivilizationState();
  assert.equal(loaded?.era, 'ELECTRIC');
  assert.equal(loaded?.recruitedHistory?.ELECTRIC, 3);
  assert.equal(loaded?.eraAdvancedAtMinutes?.ELECTRIC, 15000);
});

test('PACE-2b: unlockRequirements lowered for Bronze/Iron/Classical/Medieval lines and invariant vs previous Era focus gate', () => {
  const expectedUnlocks: Record<string, { minPlayerLevel: number; minTotalFocusMinutes: number }> = {
    line_survey: { minPlayerLevel: 6, minTotalFocusMinutes: 420 },
    line_workshop: { minPlayerLevel: 8, minTotalFocusMinutes: 480 },
    line_council: { minPlayerLevel: 9, minTotalFocusMinutes: 600 },
    line_aqueduct: { minPlayerLevel: 13, minTotalFocusMinutes: 1140 },
    line_guildhouse: { minPlayerLevel: 14, minTotalFocusMinutes: 1320 },
    line_amphitheater: { minPlayerLevel: 18, minTotalFocusMinutes: 2340 },
    line_academy: { minPlayerLevel: 19, minTotalFocusMinutes: 2520 },
    line_windmill: { minPlayerLevel: 21, minTotalFocusMinutes: 4200 },
    line_keep: { minPlayerLevel: 22, minTotalFocusMinutes: 4500 },
  };

  for (const def of ALL_BUILDING_DEFINITIONS) {
    const exp = expectedUnlocks[def.id];
    if (exp) {
      assert.equal(def.unlockRequirements.minPlayerLevel, exp.minPlayerLevel, `Mismatch minPlayerLevel for ${def.id}`);
      assert.equal(def.unlockRequirements.minTotalFocusMinutes, exp.minTotalFocusMinutes, `Mismatch minTotalFocusMinutes for ${def.id}`);
    }

    const eraIdx = CIVILIZATION_ERAS.indexOf(def.era);
    if (eraIdx > 0) {
      const prevEra = CIVILIZATION_ERAS[eraIdx - 1];
      const prevGate = ERA_ADVANCE_FEE_DATA[prevEra];
      assert.ok(prevGate, `Missing previous gate for ${def.era}`);
      assert.ok(
        def.unlockRequirements.minTotalFocusMinutes >= prevGate.minTotalFocusMinutes,
        `${def.id} minTotalFocusMinutes (${def.unlockRequirements.minTotalFocusMinutes}) below previous era advance gate (${prevGate.minTotalFocusMinutes})`
      );
    }
  }
});

test('PACE-2b: formatCoins & EraAdvanceModal render full high-Era fees (79,000 / 123,000 / 193,000 / 309,000)', () => {
  assert.equal(formatCoins(79000, 'en'), '79,000');
  assert.equal(formatCoins(123000, 'en'), '123,000');
  assert.equal(formatCoins(193000, 'en'), '193,000');
  assert.equal(formatCoins(309000, 'en'), '309,000');
  assert.equal(formatCoins(309000, 'vi'), '309.000');

  const html = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(EraAdvanceModal, {
        isOpen: true,
        currentEra: 'INDUSTRIAL',
        status: {
          enabled: true,
          currentEra: 'INDUSTRIAL',
          nextEra: 'ELECTRIC',
          eligible: true,
          feeCoins: 79000,
          checks: [
            { id: 'total_focus_minutes', current: 15000, required: 14820, met: true },
            { id: 'fee_coins', current: 85000, required: 79000, met: true },
          ],
        },
        onClose: () => {},
        onAdvanceEra: async () => {},
      })
    )
  );
  assert.ok(html.includes('Electric Era'));
  assert.ok(html.includes('79,000'));
  assert.ok(html.includes('14820'));
});
