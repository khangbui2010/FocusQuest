import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { EN_MESSAGES } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES } from '../../src/i18n/locales/vi.ts';
import { SettingsModal } from '../../src/ui/components/SettingsModal.tsx';
import { ErrorBoundary } from '../../src/ui/components/ErrorBoundary.tsx';

test('P8.15 UI1: SettingsModal renders 3-way Theme Mode selector (System/Light/Dark) with aria-pressed in EN & VI', () => {
  const htmlEnDark = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => {},
        chimeEnabled: true,
        onToggleChime: () => {},
        themeMode: 'dark',
        onChangeThemeMode: () => {},
      })
    )
  );
  assert.ok(htmlEnDark.includes('data-testid="settings-theme-section"'));
  assert.ok(htmlEnDark.includes('data-testid="settings-theme-system-btn"'));
  assert.ok(htmlEnDark.includes('data-testid="settings-theme-light-btn"'));
  assert.ok(htmlEnDark.includes('data-testid="settings-theme-dark-btn"'));
  assert.ok(htmlEnDark.includes(EN_MESSAGES['settings.modal.themeHeading']));
  assert.ok(htmlEnDark.includes(EN_MESSAGES['settings.modal.themeSystem']));
  assert.ok(htmlEnDark.includes(EN_MESSAGES['settings.modal.themeLight']));
  assert.ok(htmlEnDark.includes(EN_MESSAGES['settings.modal.themeDark']));
  assert.ok(
    /data-testid="settings-theme-dark-btn"[^>]*aria-pressed="true"/.test(htmlEnDark),
    'Dark button must have aria-pressed="true"'
  );
  assert.ok(
    /data-testid="settings-theme-system-btn"[^>]*aria-pressed="false"/.test(htmlEnDark),
    'System button must have aria-pressed="false"'
  );

  const htmlViSystem = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'vi' },
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => {},
        chimeEnabled: true,
        onToggleChime: () => {},
        themeMode: 'system',
        onChangeThemeMode: () => {},
      })
    )
  );
  assert.ok(htmlViSystem.includes(VI_MESSAGES['settings.modal.themeHeading']));
  assert.ok(htmlViSystem.includes(VI_MESSAGES['settings.modal.themeSystem']));
  assert.ok(htmlViSystem.includes(VI_MESSAGES['settings.modal.themeLight']));
  assert.ok(htmlViSystem.includes(VI_MESSAGES['settings.modal.themeDark']));
  assert.ok(
    /data-testid="settings-theme-system-btn"[^>]*aria-pressed="true"/.test(htmlViSystem),
    'System button must have aria-pressed="true" in VI'
  );
});

test('P8.15 UI2: Tailwind v4 class-based dark variant and ErrorBoundary light/dark palette are configured cleanly', () => {
  const indexCss = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.ok(
    indexCss.includes('@custom-variant dark (&:where(.dark, .dark *));'),
    'src/index.css must declare Tailwind v4 class-based @custom-variant dark'
  );
  assert.ok(indexCss.includes('html.dark'), 'src/index.css must define html.dark color-scheme rules');

  // Verify ErrorBoundary JSX defines light & dark surface/text classes
  const ebSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/components/ErrorBoundary.tsx'),
    'utf8'
  );
  assert.ok(ebSource.includes('bg-white dark:bg-slate-900'));
  assert.ok(ebSource.includes('text-slate-900 dark:text-slate-100'));

  // Verify ErrorBoundary happy-path render stays clean
  const healthyHtml = renderToString(
    React.createElement(
      ErrorBoundary,
      { scope: 'app', locale: 'en' },
      React.createElement('div', { 'data-testid': 'healthy-child' }, 'OK')
    )
  );
  assert.ok(healthyHtml.includes('data-testid="healthy-child"'));
});

test('P8.15 UI3: Map pixel art, FocusSceneArea, and skyClock stay independent of UI Theme Mode', () => {
  for (const rel of [
    'src/ui/components/FocusSceneArea.tsx',
    'src/ui/components/civilization/MapGridView.tsx',
    'src/core/visuals/skyClock.ts',
  ]) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.ok(!content.includes('themeMode'), `${rel} must not couple to UI themeMode`);
    assert.ok(!content.includes('fq_theme_mode'), `${rel} must not read fq_theme_mode`);
  }
});
