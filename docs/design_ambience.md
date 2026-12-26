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

**Peak memory ceiling:** All 8 P9.1 synth channels active simultaneously = `23,990,400 B` (`22.88 MiB`). With P9.2 Tier B (3 streamed mono 48 kHz + 5 synth), simultaneous total ≈ `24.13 MiB`, governed by the enforced **`32 MiB`** hard cap (`AMBIENCE_MAX_BUFFER_MEMORY_BYTES`). Disabled channels fade out over `0.45 s`, disconnect nodes, and immediately release `AudioBuffer` references.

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
5. Confirm total simultaneous memory stays ≤ `32 MiB` and add DSP assertions in `__tests__/core/ambienceDspP91.test.ts`.

## 6. Tier B Real Recordings (Implemented in P9.2)
`rain`, `wind`, and `campfire` now stream real CC0 / CC-BY Ogg/Opus recordings from `https://khangbui2010.github.io/FocusQuest-LOFI-archive/ambience/v1/` (`ambience.json`, `rain.ogg`, `wind.ogg`, `campfire.ogg`, `CREDITS.md`). The remaining 5 channels (`white`, `pink`, `brown`, `fan`, `ocean`) stay on P9.1 Web Audio synth, and `ocean` switches automatically to streaming purely by adding an `ocean` entry to `ambience.json`.

- **Zero bundled audio:** Extension `src/`, `public/`, and `dist/` contain **0 audio files**.
- **Strict manifest & integrity:** `src/core/audio/ambience/manifest.ts` validates schema, safe relative `.ogg` filename, `codec: 'ogg-opus'`, `bytes ≤ 2 MiB`, `fileDurationSec ≤ 120 s`, 64-hex `sha256`, 1–3 layers with `rate ∈ [0.9, 1.1]`, distinct layer rates on loops `< 30 s`, allowed CC0/CC-BY licenses, and `https://` URLs. Invalid entries are skipped individually without breaking healthy siblings.
- **Caching & silent fallback:** `src/core/audio/ambience/assetLoader.ts` loads `ambience.json` network-first (8 s timeout, `no-store`, Cache Storage fallback) and audio files cache-first under `fq-ambience-v1` with SHA-256 verification, evicting corrupt cache entries and cleaning up stale entries on `assetVersion` bumps. Any fetch, size, hash, or decode failure silently falls back **that channel only** to P9.1 synth (`channelSources[kind] = 'synth_fallback'`) with no popup error banner.
- **Layered looping graph:** Streamed channels decode **one** `AudioBuffer` per channel and drive 1–3 `AudioBufferSourceNode`s with `loopStart`/`loopEnd`, per-layer `playbackRate`, `startOffsetSec`, and `layerGain` into the existing `channelGain -> masterGain -> DynamicsCompressorNode -> destination` bus.
- **Memory cap:** Simultaneous 8-channel budget (3 streamed mono 48 kHz = ~13.36 MiB + 5 synth @ 44.1 kHz = ~10.77 MiB) = **`24.13 MiB`**. `AMBIENCE_MAX_BUFFER_MEMORY_BYTES` is raised from `24 MiB` → **`32 MiB`** (`+7.87 MiB` headroom for Opus padding or a future `ocean.ogg` stream).
- **Offline Credits:** `src/data/ambienceCredits.ts` stores static attribution (including mandatory CC BY 3.0 credits for `wind`) rendered in `SettingsModal` even offline.
- **Asset packaging & verification:** See `docs/AMBIENCE_ASSETS.md` and run `npm run verify:ambience` (supports `--base <url>`).

