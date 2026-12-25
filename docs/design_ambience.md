# Design Guide — Synthesized Ambience Mixer (P9.1)

## 1. Goals & Architecture
Focus Quest P9.1 adds **8 procedural background ambience channels** (`white`, `pink`, `brown`, `rain`, `wind`, `ocean`, `campfire`, `fan`) synthesized 100% locally via Web Audio inside the existing Chrome MV3 Offscreen Document — **0 bytes of bundled or fetched audio assets**, working offline and mixing cleanly alongside streamed lofi music (`<audio id="lofi-audio">`, untouched).

```text
Popup (MusicPlayerSheet -> AmbienceMixerSection)
  │  chrome.runtime.sendMessage (AMBIENCE_GET_STATE / SET_STATE / STOP)
  ▼
Background SW (MessageHandler -> AmbienceCoordinator)
  │  Persists under STORAGE_KEYS.AMBIENCE_STATE ('fq_ambience_state', default OFF)
  │  Shared close guard with MusicCoordinator: !music.isDocumentNeeded() && !ambience.isDocumentNeeded()
  ▼
Offscreen Document (src/offscreen/offscreen.ts -> createAmbienceAudioEngine)
  │  Lofi path:     <audio id="lofi-audio"> -------------------------> speakers (untouched)
  │  Ambience path: [AudioBufferSourceNode (loop)] -> [Channel Gain]
  │                    -> [Master Gain] -> [DynamicsCompressor (-6 dB, 12:1)] -> destination
```

## 2. Channel Specifications & Memory Budget
All buffers are deterministic (`mulberry32` + Box–Muller Gaussian PRNG, zero `Math.random`), loop-crossfaded with an equal-power seam window, DC-blocked, RMS-normalized, and soft-limited to **≤ −1.0 dBFS (`0.89125`)**.

| Channel | Ch | Loop (s) | Crossfade (s) | Target RMS | PCM @ 44.1 kHz | Synthesis Method |
| --- | :---: | :---: | :---: | :---: | :---: | --- |
| `white` | 1 | 10 | 0.35 | 0.11 | 1.68 MiB | Gaussian white noise |
| `pink` | 1 | 10 | 0.35 | 0.14 | 1.68 MiB | Paul Kellet 7-pole pink filter (−3 dB/oct) |
| `brown` | 1 | 10 | 0.40 | 0.17 | 1.68 MiB | Leaky integrator + DC blocker (−6 dB/oct) |
| `rain` | 2 | 12 | 0.50 | 0.14 | 4.04 MiB | Dual-band filtered noise bed + stochastic droplet transients |
| `wind` | 2 | 12 | 0.50 | 0.15 | 4.04 MiB | Slow LFO-swept RBJ bandpass noise gusts |
| `ocean` | 2 | 12 | 0.60 | 0.16 | 4.04 MiB | Periodic swell-modulated brown/pink surf + foam shimmer |
| `campfire` | 2 | 12 | 0.45 | 0.15 | 4.04 MiB | Warm low rumble bed + sharp resonant wood crackle pops |
| `fan` | 1 | 10 | 0.40 | 0.15 | 1.68 MiB | Filtered pink/white airflow + subtle blade modulation |

**Peak memory ceiling:** All 8 channels active simultaneously = `23,990,400 B` (`22.88 MiB`), strictly below the enforced `24 MiB` hard cap (`AMBIENCE_MAX_BUFFER_MEMORY_BYTES`). Disabled channels fade out over `0.45 s`, disconnect nodes, and immediately release `AudioBuffer` references.

## 3. Session Lifecycle Rule
Ambience follows `MusicCoordinator`'s session lifecycle rule by default (`deriveAmbienceIntent`):
- **Focus / Break RUNNING** or **PAUSED** → `'play'`
- **IDLE / COMPLETED / ABANDONED / INTERRUPTED** (or `null`) → `'stop'` (persists `enabled: false`, closes offscreen document only if lofi music is also inactive)
- When **`onlyWhileFocus: true`**: Break and Pause yield `'mute_pause'`, fading channels down without erasing the user's selected toggles, then smoothly fading back in when Focus resumes.
- Manual toggle outside an active session is permitted for previewing sounds (matching lofi track preview).

## 4. Storage & Backup Compatibility
- Stored independently under `STORAGE_KEYS.AMBIENCE_STATE = 'fq_ambience_state'`.
- **No global or civilization schema bump** (`v14 / civ v9` preserved).
- Listed in `EXCLUDED_STORAGE_KEYS` and `TRANSIENT_KEYS_TO_CLEAR_ON_IMPORT` so legacy backups import cleanly and default ambience to **OFF**.

## 5. How to Add a New Synthesized Kind
1. Append the new id to `AMBIENCE_KINDS` in `src/types/ambience.ts`.
2. Add its `AmbienceChannelSpec` (`sourceKind: 'synth'`, loop duration, RMS target, seed offset, `labelKey`) in `src/core/audio/ambience/presets.ts`.
3. Add its deterministic generator branch in `src/core/audio/ambience/generators.ts` (`generateSingleChannel`).
4. Add its icon mapping in `src/ui/components/AmbienceMixerSection.tsx` and symmetric EN/VI keys in `src/i18n/locales/en.ts` & `vi.ts`.
5. Confirm total simultaneous memory stays ≤ `24 MiB` and add DSP assertions in `__tests__/core/ambienceDspP91.test.ts`.

## 6. Future Tier B Upgrade Path (Real Recordings / Streams)
`AmbienceChannelSpec.sourceKind` already supports `'synth' | 'stream'`. To plug in real CC0/CC-BY ambience loops later without breaking state, coordinator, or UI:
- Host normalized loop files externally (same pattern as the lofi archive, zero extension bloat) and add `url`, `creator`, `license`, and `licenseUrl` metadata fields.
- Route `'stream'` channels inside `ambienceEngine.ts` via `<audio loop>` or `MediaElementAudioSourceNode` into the same `masterGain -> limiter` bus.
- Surface creator/license entries inside `SettingsModal` Credits (`isAttributionRequired`) following the existing lofi credits workflow.
