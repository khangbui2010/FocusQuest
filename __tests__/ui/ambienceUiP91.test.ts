import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { MusicPlayerSheet } from '../../src/ui/components/MusicPlayerSheet.tsx';
import { AmbienceMixerSection } from '../../src/ui/components/AmbienceMixerSection.tsx';
import { SettingsModal } from '../../src/ui/components/SettingsModal.tsx';
import { createDefaultAmbienceState } from '../../src/core/audio/ambience/presets.ts';
import { buildDiagnosticReportText } from '../../src/core/diagnostics/errorRingBuffer.ts';
import { EN_MESSAGES as en } from '../../src/i18n/locales/en.ts';
import { VI_MESSAGES as vi } from '../../src/i18n/locales/vi.ts';
import type { MusicPlayerState } from '../../src/types/music.ts';
import type { AmbienceState } from '../../src/types/ambience.ts';

const noop = () => {};

function baseMusicState(): MusicPlayerState {
  return {
    status: 'IDLE',
    currentTrackId: null,
    positionSec: 0,
    durationSec: null,
    volume: 0.7,
    muted: false,
    shuffle: false,
    shuffledOrder: [],
    repeatMode: 'off',
    lastError: null,
    lastErrorCode: null,
    lastUpdatedAt: 0,
  };
}

function activeAmbienceState(): AmbienceState {
  const s = createDefaultAmbienceState(100);
  s.enabled = true;
  s.masterVolume = 0.65;
  s.onlyWhileFocus = true;
  s.channels.rain = { on: true, volume: 0.7 };
  s.channels.campfire = { on: true, volume: 0.45 };
  return s;
}

test('P9.1 UI: MusicPlayerSheet embeds AmbienceMixerSection collapsed by default without changing transport', () => {
  const html = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(MusicPlayerSheet, {
        isExpanded: true,
        musicState: baseMusicState(),
        catalog: [],
        onPlayTrack: noop,
        onPause: noop,
        onResume: noop,
        onStop: noop,
        onNext: noop,
        onPrevious: noop,
        onSeek: noop,
        onSetVolume: noop,
        onToggleShuffle: noop,
        onCycleRepeat: noop,
        ambienceState: createDefaultAmbienceState(0),
        onChangeAmbienceState: noop,
        onStopAmbience: noop,
      })
    )
  );

  // Music transport intact
  assert.match(html, /data-testid="music-play-pause-btn"/);
  assert.match(html, /data-testid="music-volume-slider"/);
  // Ambience section present and collapsed by default
  assert.match(html, /data-testid="ambience-mixer-section"/);
  assert.match(html, /data-testid="ambience-master-toggle-btn"/);
  assert.doesNotMatch(html, /data-testid="ambience-mixer-body"/);
  assert.match(html, /aria-expanded="false"/);
  assert.ok(html.includes(en['ambience.title']));
});

test('P9.1 UI: expanded AmbienceMixerSection renders 4 presets, 8 channels, Only while Focus, Stop all in EN and VI', () => {
  const state = activeAmbienceState();
  state.lastErrorCode = 'memory_limit';

  for (const [locale, dict] of [
    ['en', en],
    ['vi', vi],
  ] as const) {
    const html = renderToString(
      React.createElement(
        I18nProvider,
        { locale: locale },
        React.createElement(AmbienceMixerSection, {
          ambienceState: state,
          ambienceStatus: {
            enabled: true,
            activeKinds: ['rain', 'campfire'],
            mutedForSession: true,
            contextState: 'running',
            bufferMemoryKB: 8200,
            genMsMax: 180,
            masterVolume: 0.65,
            lastErrorCode: 'memory_limit',
          },
          defaultExpanded: true,
          onChangeState: noop,
          onStopAll: noop,
        })
      )
    );

    assert.match(html, /data-testid="ambience-mixer-body"/);
    assert.match(html, /data-testid="ambience-master-volume-slider"/);
    assert.match(html, /data-testid="ambience-only-focus-btn"/);
    assert.match(html, /data-testid="ambience-stop-all-btn"/);
    assert.match(html, /data-testid="ambience-error-banner"/);
    assert.match(html, /data-testid="ambience-session-muted-note"/);

    for (const presetId of ['rain_focus', 'hearthside', 'seashore', 'quiet_office']) {
      assert.ok(html.includes(`data-testid="ambience-preset-${presetId}"`));
    }
    for (const kind of ['white', 'pink', 'brown', 'rain', 'wind', 'ocean', 'campfire', 'fan']) {
      assert.ok(html.includes(`data-testid="ambience-channel-toggle-${kind}"`));
      assert.ok(html.includes(`data-testid="ambience-channel-slider-${kind}"`));
    }

    assert.ok(html.includes(dict['ambience.title']));
    assert.ok(html.includes(dict['ambience.stopAllBtn']));
    assert.ok(html.includes(dict['ambience.error.memoryLimit']));
    assert.ok(html.includes(dict['ambience.mutedForSessionNote']));
  }
});

test('P9.1 UI: SettingsModal renders read-only ambience summary row', () => {
  const htmlOff = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: noop,
        chimeEnabled: true,
        onToggleChime: noop,
        ambienceState: createDefaultAmbienceState(0),
      })
    )
  );
  assert.match(htmlOff, /data-testid="settings-ambience-summary"/);
  assert.ok(htmlOff.includes(en['settings.ambience.summaryOff']));

  const htmlOn = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'vi' },
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: noop,
        chimeEnabled: true,
        onToggleChime: noop,
        ambienceState: activeAmbienceState(),
      })
    )
  );
  assert.match(htmlOn, /data-testid="settings-ambience-summary"/);
  assert.ok(htmlOn.includes('2 kênh'));
  assert.ok(htmlOn.includes('65%'));
});

test('P9.1 Diagnostics: buildDiagnosticReportText outputs privacy-safe ambience block', () => {
  const report = buildDiagnosticReportText({
    appVersion: '1.0.0-beta.2',
    buildMode: 'production',
    schemaVersion: 14,
    civilizationSchemaVersion: 9,
    era: 'RENAISSANCE',
    buildingCount: 12,
    villagerCount: 8,
    storageBytesUsed: 2048,
    userAgent: 'TestAgent/1.0',
    recentErrors: [],
    ambience: {
      enabled: true,
      activeCount: 2,
      activeKinds: ['rain', 'campfire'],
      masterVolume: 0.65,
      contextState: 'running',
      bufferMemoryKB: 8276,
      genMsMax: 217.1,
      lastErrorCode: null,
    },
  });

  assert.match(report, /ambience:/);
  assert.match(report, /enabled: true/);
  assert.match(report, /activeCount: 2/);
  assert.match(report, /activeKinds: rain,campfire/);
  assert.match(report, /masterVolume: 0\.65/);
  assert.match(report, /contextState: running/);
  assert.match(report, /bufferMemoryKB: 8276/);
  assert.match(report, /genMsMax: 217\.1/);
  assert.match(report, /lastErrorCode: none/);
});
