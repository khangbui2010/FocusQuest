import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { CIVILIZATION_ERAS } from '../../src/core/civilization/buildingTypes.ts';
import { Header } from '../../src/ui/components/Header.tsx';
import {
  ERA_ACCENT_THEMES,
  getContrastRatio,
  getEraAccent,
} from '../../src/ui/theme/eraAccent.ts';

const IMPLEMENTED_ERAS = [
  'STONE_AGE',
  'BRONZE_AGE',
  'IRON_AGE',
  'CLASSICAL',
  'MEDIEVAL',
  'RENAISSANCE',
  'INDUSTRIAL',
] as const;

const FUTURE_ERAS = [
  'ELECTRIC',
  'MODERN',
  'FUTURISTIC',
  'INTERPLANETARY',
] as const;

test('P8.10 Chặng H: Era 1-6 + NEUTRAL accent themes satisfy WCAG AA (>= 4.5:1) in both light and dark modes', () => {
  for (const key of Object.keys(ERA_ACCENT_THEMES) as Array<keyof typeof ERA_ACCENT_THEMES>) {
    const theme = ERA_ACCENT_THEMES[key];
    const lightCr = getContrastRatio(theme.contrast.lightTextHex, theme.contrast.lightBgHex);
    const darkCr = getContrastRatio(theme.contrast.darkTextHex, theme.contrast.darkBgHex);

    assert.ok(
      lightCr >= 4.5,
      `${key} light mode contrast ${lightCr.toFixed(2)}:1 is below WCAG AA 4.5:1`
    );
    assert.ok(
      darkCr >= 4.5,
      `${key} dark mode contrast ${darkCr.toFixed(2)}:1 is below WCAG AA 4.5:1`
    );
    assert.ok(theme.badgeClass.includes('dark:'), `${key} badgeClass must define dark mode token`);
    assert.ok(theme.headerBorderClass.includes('dark:'), `${key} headerBorderClass must define dark mode token`);
    assert.ok(theme.xpBarClass.includes('dark:'), `${key} xpBarClass must define dark mode token`);
  }
});

test('P8.10 Chặng H: getEraAccent resolves distinct accents for Era 1-6 and NEUTRAL fallback for Era 7-11 & unknown', () => {
  const seenIds = new Set<string>();
  for (const era of IMPLEMENTED_ERAS) {
    const accent = getEraAccent(era);
    assert.equal(accent.id, era);
    seenIds.add(accent.id);
  }
  assert.equal(seenIds.size, 7);

  for (const era of FUTURE_ERAS) {
    assert.equal(getEraAccent(era).id, 'NEUTRAL');
  }
  assert.equal(getEraAccent('UNKNOWN').id, 'NEUTRAL');
  assert.equal(getEraAccent('').id, 'NEUTRAL');
  assert.equal(getEraAccent(undefined).id, 'NEUTRAL');
});

test('P8.10 Chặng H: Header renders Era-specific data-era-accent and accent classes across all 11 Eras', () => {
  for (const era of CIVILIZATION_ERAS) {
    const expected = getEraAccent(era);
    const html = renderToString(
      React.createElement(
        I18nProvider,
        { locale: 'en' },
        React.createElement(Header, {
          economy: { focusCoins: 1550, totalXP: 240, level: 3 },
          era,
          onOpenHelp: () => {},
          onOpenSettings: () => {},
        })
      )
    );
    assert.ok(
      html.includes(`data-era-accent="${expected.id}"`),
      `Header missing data-era-accent="${expected.id}" for ${era}`
    );
    assert.ok(
      html.includes(expected.badgeClass),
      `Header badgeClass mismatch for ${era}`
    );
    assert.ok(
      html.includes(expected.xpBarClass),
      `Header xpBarClass mismatch for ${era}`
    );
  }
});
