import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../../src/i18n/I18nContext.tsx';
import { SettingsModal } from '../../src/ui/components/SettingsModal.tsx';
import { AmbienceMixerSection } from '../../src/ui/components/AmbienceMixerSection.tsx';
import { AMBIENCE_CREDITS } from '../../src/data/ambienceCredits.ts';
import { createDefaultAmbienceState } from '../../src/core/audio/ambience/presets.ts';
import { buildDiagnosticReportText } from '../../src/core/diagnostics/errorRingBuffer.ts';
import { AMBIENCE_KINDS } from '../../src/types/ambience.ts';
import { CURRENT_SCHEMA_VERSION } from '../../src/storage/migrations/migrationRunner.ts';
import { CURRENT_CIVILIZATION_SCHEMA_VERSION } from '../../src/core/civilization/civilizationState.ts';

const noop = () => {};
const AUDIO_EXT_RE = /\.(ogg|mp3|wav|opus|flac|m4a)$/i;

function listAudioFilesRecursive(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const hits: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      hits.push(...listAudioFilesRecursive(full));
    } else if (AUDIO_EXT_RE.test(entry.name)) {
      hits.push(full);
    }
  }
  return hits;
}

test('P9.2 Credits: static AMBIENCE_CREDITS contains mandatory CC BY 3.0 attribution for wind even offline', () => {
  assert.equal(AMBIENCE_CREDITS.length, 3);
  const wind = AMBIENCE_CREDITS.find((e) => e.id === 'wind');
  assert.ok(wind);
  assert.equal(wind.license, 'CC-BY-3.0');
  assert.equal(wind.attributionRequired, true);
  assert.match(wind.attribution, /InspectorJ/);
  assert.match(wind.attribution, /AntumDeluge/);
  assert.match(wind.attribution, /CC BY 3\.0/);
  assert.equal(wind.sourceUrl, 'https://freesound.org/people/InspectorJ/sounds/376415/');
  assert.equal(wind.loopSourceUrl, 'https://opengameart.org/content/wind-loop');

  for (const locale of ['en', 'vi'] as const) {
    const html = renderToString(
      React.createElement(
        I18nProvider,
        { locale },
        React.createElement(SettingsModal, {
          isOpen: true,
          onClose: noop,
          chimeEnabled: true,
          onToggleChime: noop,
          musicCatalog: [],
          initialSection: 'credits',
        })
      )
    );
    assert.match(html, /data-testid="settings-credits-ambience-group"/);
    assert.match(html, /data-testid="settings-credits-ambience-rain"/);
    assert.match(html, /data-testid="settings-credits-ambience-wind"/);
    assert.match(html, /data-testid="settings-credits-ambience-campfire"/);
    assert.match(html, /data-testid="settings-credits-ambience-attribution-badge-wind"/);
    assert.match(html, /InspectorJ/);
    assert.match(html, /AntumDeluge/);
    assert.match(html, /CC BY 3\.0/);
    assert.ok(html.includes('https://freesound.org/people/InspectorJ/sounds/376415/'));
    assert.ok(html.includes('https://opengameart.org/content/wind-loop'));
  }
});

test('P9.2 UI: AmbienceMixerSection shows subtle real badge for streamed channel and no error on synth_fallback', () => {
  const state = createDefaultAmbienceState(100);
  state.enabled = true;
  state.channels.rain = { on: true, volume: 0.7 };
  state.channels.wind = { on: true, volume: 0.5 };

  const html = renderToString(
    React.createElement(
      I18nProvider,
      { locale: 'en' },
      React.createElement(AmbienceMixerSection, {
        ambienceState: state,
        ambienceStatus: {
          enabled: true,
          activeKinds: ['rain', 'wind'],
          mutedForSession: false,
          contextState: 'running',
          bufferMemoryKB: 5000,
          genMsMax: 12,
          masterVolume: 0.5,
          lastErrorCode: null,
          channelSources: { rain: 'stream', wind: 'synth_fallback' },
          channelErrors: { wind: 'asset_fetch_failed' },
        },
        defaultExpanded: true,
        onChangeState: noop,
        onStopAll: noop,
      })
    )
  );

  assert.match(html, /data-testid="ambience-channel-real-rain"/);
  assert.doesNotMatch(html, /data-testid="ambience-channel-real-wind"/);
  assert.doesNotMatch(html, /data-testid="ambience-error-banner"/);
});

test('P9.2 Diagnostics: prints privacy-safe Tier B fields with zero URLs', () => {
  const report = buildDiagnosticReportText({
    appVersion: '1.0.0-beta.2',
    buildMode: 'production',
    schemaVersion: 14,
    civilizationSchemaVersion: 9,
    era: 'RENAISSANCE',
    buildingCount: 10,
    villagerCount: 6,
    storageBytesUsed: 1024,
    userAgent: 'TestBrowser/1.0',
    ambience: {
      enabled: true,
      activeCount: 2,
      activeKinds: ['rain', 'wind'],
      masterVolume: 0.5,
      contextState: 'running',
      bufferMemoryKB: 9500,
      genMsMax: 42.5,
      lastErrorCode: null,
      assetManifest: 'cached',
      assetVersion: '2026.12.1',
      decodedBytes: 2_124_730,
      channelSources: { rain: 'stream', wind: 'synth_fallback' },
      channelErrors: { wind: 'asset_fetch_failed' },
    },
  });

  assert.match(report, /assetManifest: cached/);
  assert.match(report, /assetVersion: 2026\.12\.1/);
  assert.match(report, /decodedBytes: 2124730/);
  assert.match(report, /channelSources: rain:stream,wind:synth_fallback/);
  assert.match(report, /channelErrors: wind:asset_fetch_failed/);
  assert.doesNotMatch(report, /https?:\/\//);
});

test('P9.2 Invariants: zero bundled audio files, manifest unchanged, schema & AMBIENCE_KINDS unchanged', () => {
  const repoRoot = process.cwd();
  assert.deepEqual(listAudioFilesRecursive(path.join(repoRoot, 'src')), []);
  assert.deepEqual(listAudioFilesRecursive(path.join(repoRoot, 'public')), []);

  const manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, 'public/manifest.json'), 'utf8'));
  assert.equal(manifest.version_name ?? manifest.version, '1.0.0-beta.2');
  assert.equal(manifest.permissions.length, 5);
  assert.ok(Array.isArray(manifest.host_permissions));

  assert.equal(CURRENT_SCHEMA_VERSION, 14);
  assert.equal(CURRENT_CIVILIZATION_SCHEMA_VERSION, 9);
  assert.deepEqual(AMBIENCE_KINDS, [
    'white',
    'pink',
    'brown',
    'rain',
    'wind',
    'ocean',
    'campfire',
    'fan',
  ]);
});
