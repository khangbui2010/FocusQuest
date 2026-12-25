import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  AMBIENCE_CHANNEL_SPECS,
  AMBIENCE_DEFAULT_SAMPLE_RATE,
  AMBIENCE_DEFAULT_SEED,
  AMBIENCE_MAX_BUFFER_MEMORY_BYTES,
  AMBIENCE_PEAK_CEILING,
  AMBIENCE_QUICK_PRESETS,
  applyAmbienceQuickPreset,
  computeMean,
  computePeak,
  computeRms,
  createDefaultAmbienceState,
  deriveAmbienceIntent,
  estimateAmbienceBufferBytes,
  estimateSpectralSlopeDbPerOctave,
  generateAmbienceBuffer,
  getActiveAmbienceKinds,
  isAmbienceActivelyNeeded,
  measureLoopSeamMetrics,
  sanitizeAmbienceState,
  validateAmbienceStatePayload,
} from '../../src/core/audio/ambience/index.ts';
import { AMBIENCE_KINDS } from '../../src/types/ambience.ts';
import type { PomodoroPhase, SessionSnapshot } from '../../src/types/session.ts';

function sha256Float32(arr: Float32Array): string {
  return createHash('sha256')
    .update(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength))
    .digest('hex');
}

function makeSession(
  status: SessionSnapshot['status'],
  mode: SessionSnapshot['mode'] = 'COUNTDOWN',
  pomodoroPhase?: PomodoroPhase
): SessionSnapshot {
  return {
    id: `sess-${status}`,
    mode,
    profileId: 'prof-1',
    status,
    pomodoroState: pomodoroPhase
      ? {
          currentPhase: pomodoroPhase,
          currentInterval: 1,
          completedFocusCount: 0,
          phaseStartedAt: 1000,
          phaseTargetDurationMinutes: pomodoroPhase === 'FOCUS' ? 25 : 5,
          phaseTotalPauseMs: 0,
          totalCompletedFocusMinutes: 0,
          accumulatedCoins: 0,
          accumulatedXp: 0,
        }
      : undefined,
    targetMinutes: 25,
    lockedMultiplier: 1,
    startedAt: 1000,
    currentPauseStartedAt: status === 'PAUSED' ? 2000 : null,
    pauseCount: status === 'PAUSED' ? 1 : 0,
    totalPauseMs: 0,
    pauseHistory: [],
    lastHeartbeatAt: 2000,
    completedAt: status === 'COMPLETED' ? 3000 : null,
    rewardProcessed: status === 'COMPLETED',
  };
}

test('P9.1 DSP: all 8 channels stay strictly within 24 MiB memory cap simultaneously', () => {
  const totalBytes = AMBIENCE_KINDS.reduce(
    (sum, kind) => sum + estimateAmbienceBufferBytes(kind, AMBIENCE_DEFAULT_SAMPLE_RATE),
    0
  );
  assert.ok(
    totalBytes <= AMBIENCE_MAX_BUFFER_MEMORY_BYTES,
    `Expected total 8-channel PCM memory (${totalBytes} B) <= ${AMBIENCE_MAX_BUFFER_MEMORY_BYTES} B`
  );
});

test('P9.1 DSP: deterministic SHA-256 repeatability across runs', () => {
  for (const kind of AMBIENCE_KINDS) {
    const a = generateAmbienceBuffer(kind, { seed: AMBIENCE_DEFAULT_SEED, sampleRate: 22050, loopSeconds: 2 });
    const b = generateAmbienceBuffer(kind, { seed: AMBIENCE_DEFAULT_SEED, sampleRate: 22050, loopSeconds: 2 });
    const c = generateAmbienceBuffer(kind, { seed: AMBIENCE_DEFAULT_SEED + 7, sampleRate: 22050, loopSeconds: 2 });

    assert.equal(a.numberOfChannels, AMBIENCE_CHANNEL_SPECS[kind].channels);
    assert.equal(a.channels.length, b.channels.length);
    for (let ch = 0; ch < a.channels.length; ch++) {
      assert.equal(sha256Float32(a.channels[ch]), sha256Float32(b.channels[ch]), `${kind} ch${ch} must be deterministic`);
      assert.notEqual(sha256Float32(a.channels[ch]), sha256Float32(c.channels[ch]), `${kind} ch${ch} must change with seed`);
    }
  }
});

test('P9.1 DSP: finite samples, peak <= -1 dBFS, target RMS, low DC offset, continuous loop seam', () => {
  for (const kind of AMBIENCE_KINDS) {
    const spec = AMBIENCE_CHANNEL_SPECS[kind];
    const buf = generateAmbienceBuffer(kind, {
      seed: AMBIENCE_DEFAULT_SEED,
      sampleRate: AMBIENCE_DEFAULT_SAMPLE_RATE,
    });

    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const data = buf.channels[ch];
      for (let i = 0; i < data.length; i++) {
        assert.ok(Number.isFinite(data[i]), `${kind} ch${ch}[${i}] is not finite`);
      }

      const peak = computePeak(data);
      const rms = computeRms(data);
      const mean = computeMean(data);
      const seam = measureLoopSeamMetrics(data);

      assert.ok(
        peak <= AMBIENCE_PEAK_CEILING + 1e-4,
        `${kind} ch${ch} peak ${peak.toFixed(4)} exceeds -1 dBFS (${AMBIENCE_PEAK_CEILING})`
      );
      assert.ok(
        Math.abs(rms - spec.targetRms) <= 0.02,
        `${kind} ch${ch} rms ${rms.toFixed(4)} drifted from target ${spec.targetRms}`
      );
      assert.ok(
        Math.abs(mean) <= 1e-3,
        `${kind} ch${ch} DC offset ${mean} too large`
      );
      assert.ok(
        seam.boundaryDelta <= seam.maxInternalDelta + 1e-4,
        `${kind} ch${ch} boundary jump ${seam.boundaryDelta} exceeds internal max ${seam.maxInternalDelta}`
      );
      assert.ok(
        seam.rmsRatio > 0.35 && seam.rmsRatio < 2.8,
        `${kind} ch${ch} head/tail RMS ratio ${seam.rmsRatio.toFixed(2)} out of range`
      );
    }

    if (kind === 'rain' || kind === 'campfire') {
      assert.ok(
        buf.dropletOrCrackleEvents > 40,
        `${kind} expected procedural transient events, got ${buf.dropletOrCrackleEvents}`
      );
    }
  }
});

test('P9.1 DSP: white, pink, and brown spectral slopes match textbook profiles', () => {
  const white = generateAmbienceBuffer('white', { sampleRate: AMBIENCE_DEFAULT_SAMPLE_RATE });
  const pink = generateAmbienceBuffer('pink', { sampleRate: AMBIENCE_DEFAULT_SAMPLE_RATE });
  const brown = generateAmbienceBuffer('brown', { sampleRate: AMBIENCE_DEFAULT_SAMPLE_RATE });

  const whiteSlope = estimateSpectralSlopeDbPerOctave(white.channels[0], AMBIENCE_DEFAULT_SAMPLE_RATE);
  const pinkSlope = estimateSpectralSlopeDbPerOctave(pink.channels[0], AMBIENCE_DEFAULT_SAMPLE_RATE);
  const brownSlope = estimateSpectralSlopeDbPerOctave(brown.channels[0], AMBIENCE_DEFAULT_SAMPLE_RATE);

  assert.ok(whiteSlope > -1.0 && whiteSlope < 1.0, `white slope expected ~0 dB/oct, got ${whiteSlope.toFixed(2)}`);
  assert.ok(pinkSlope > -4.2 && pinkSlope < -1.8, `pink slope expected ~-3 dB/oct, got ${pinkSlope.toFixed(2)}`);
  assert.ok(brownSlope > -7.2 && brownSlope < -4.2, `brown slope expected ~-6 dB/oct, got ${brownSlope.toFixed(2)}`);
  assert.ok(brownSlope < pinkSlope && pinkSlope < whiteSlope, 'expected brown < pink < white slope ordering');
});

test('P9.1 DSP: ocean waves exhibit slow swell amplitude modulation across loop', () => {
  const ocean = generateAmbienceBuffer('ocean', { sampleRate: 22050, loopSeconds: 12 });
  const data = ocean.channels[0];
  const bucketFrames = Math.floor(data.length / 12); // 1s buckets
  const rmsBuckets: number[] = [];
  for (let b = 0; b < 12; b++) {
    rmsBuckets.push(computeRms(data.subarray(b * bucketFrames, (b + 1) * bucketFrames)));
  }
  const minRms = Math.min(...rmsBuckets);
  const maxRms = Math.max(...rmsBuckets);
  assert.ok(
    maxRms / Math.max(minRms, 1e-6) > 1.35,
    `expected clear ocean wave swell modulation, got min=${minRms.toFixed(4)} max=${maxRms.toFixed(4)}`
  );
});

test('P9.1 state helpers: sanitize, validate, quick presets, and session intent rules', () => {
  const def = createDefaultAmbienceState(123);
  assert.equal(def.enabled, false);
  assert.equal(isAmbienceActivelyNeeded(def), false);
  assert.deepEqual(getActiveAmbienceKinds(def), []);

  const sanitized = sanitizeAmbienceState(
    {
      enabled: 'yes',
      masterVolume: 9,
      onlyWhileFocus: 1,
      channels: {
        rain: { on: true, volume: -0.5 },
        bogus: { on: true, volume: 1 },
      },
    },
    500
  );
  assert.equal(sanitized.enabled, false);
  assert.equal(sanitized.masterVolume, 1);
  assert.equal(sanitized.onlyWhileFocus, false);
  assert.equal(sanitized.channels.rain.on, true);
  assert.equal(sanitized.channels.rain.volume, 0);

  const bad = validateAmbienceStatePayload({ enabled: true, masterVolume: 1.5 });
  assert.equal(bad.valid, false);

  const badKey = validateAmbienceStatePayload({ channels: { unknownSound: { on: true, volume: 0.5 } } });
  assert.equal(badKey.valid, false);

  const valid = validateAmbienceStatePayload({
    enabled: true,
    masterVolume: 0.6,
    onlyWhileFocus: true,
    channels: { rain: { on: true, volume: 0.7 } },
  });
  assert.equal(valid.valid, true);

  for (const preset of AMBIENCE_QUICK_PRESETS) {
    const applied = applyAmbienceQuickPreset(def, preset.id, 999);
    assert.equal(applied.enabled, true);
    assert.ok(getActiveAmbienceKinds(applied).length >= 1, `preset ${preset.id} should activate channels`);
  }

  // Session intent rule parity with MusicCoordinator
  assert.equal(deriveAmbienceIntent(null, false), 'stop');
  assert.equal(deriveAmbienceIntent(makeSession('COMPLETED'), false), 'stop');
  assert.equal(deriveAmbienceIntent(makeSession('ABANDONED'), false), 'stop');
  assert.equal(deriveAmbienceIntent(makeSession('RUNNING', 'COUNTDOWN'), false), 'play');
  assert.equal(deriveAmbienceIntent(makeSession('PAUSED', 'COUNTDOWN'), false), 'play');
  assert.equal(deriveAmbienceIntent(makeSession('RUNNING', 'POMODORO_COUNTDOWN', 'SHORT_BREAK'), false), 'play');

  // With onlyWhileFocus enabled: mute_pause on Break / Pause, play on Focus
  assert.equal(deriveAmbienceIntent(makeSession('RUNNING', 'POMODORO_COUNTDOWN', 'FOCUS'), true), 'play');
  assert.equal(deriveAmbienceIntent(makeSession('RUNNING', 'POMODORO_COUNTDOWN', 'SHORT_BREAK'), true), 'mute_pause');
  assert.equal(deriveAmbienceIntent(makeSession('PAUSED', 'POMODORO_COUNTDOWN', 'FOCUS'), true), 'mute_pause');
  assert.equal(deriveAmbienceIntent(makeSession('IDLE'), true), 'stop');
});
