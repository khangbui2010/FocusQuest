# PHASE 9.2 — Ambience Tier B: Real Recordings (rain, wind, campfire)

## 1. Summary
Upgraded the Focus Quest P9.1 ambience mixer so `rain`, `wind`, and `campfire` stream real CC0 / CC-BY Ogg/Opus mono 48 kHz recordings from `https://khangbui2010.github.io/FocusQuest-LOFI-archive/ambience/v1/` (`ambience.json`, `rain.ogg`, `wind.ogg`, `campfire.ogg`, `CREDITS.md`), while `white`, `pink`, `brown`, `fan`, and `ocean` remain on P9.1 Web Audio synth (`ocean` automatically switches to streaming when added to `ambience.json`).

- **Zero bundled audio:** `0` audio files across `src/`, `public/`, and `dist/`.
- **Graceful silent fallback:** Any manifest, network, byte-limit, SHA-256, or decode failure silently falls back **that channel only** to P9.1 synth (`channelSources[kind] = 'synth_fallback'`), recording the reason in diagnostics without emitting `AMBIENCE_ERROR` to the popup.
- **Static offline credits:** `src/data/ambienceCredits.ts` embeds attribution for all 3 recordings (including mandatory CC BY 3.0 attribution for `wind` by Jonathan Shaw / InspectorJ + AntumDeluge) inside `SettingsModal` → Credits, visible even offline.
- **Unchanged boundaries:** `public/manifest.json` (`1.0.0-beta.2`, 5 permissions + existing `host_permissions`), global/civilization schema (`v14 / civ v9`), `AMBIENCE_KINDS`, `AmbienceState`, lofi `<audio id="lofi-audio">`, `MusicCoordinator`, Era 7, sprites, and economy remain untouched.

## 2. Files Added / Modified
### Added
- `src/data/ambienceAssets.ts` — archive URL, cache name (`fq-ambience-v1`), size/duration/timeout caps, allowed licenses.
- `src/data/ambienceCredits.ts` — static offline credit entries for `rain`, `wind` (CC-BY-3.0, `attributionRequired: true`), and `campfire`.
- `src/core/audio/ambience/manifest.ts` — strict pure `parseAmbienceManifest()` validator (schema, safe relative `.ogg` filename, `codec: 'ogg-opus'`, `bytes ≤ 2 MiB`, `fileDurationSec ≤ 120 s`, 64-hex `sha256`, 1–3 layers with `rate ∈ [0.9, 1.1]`, distinct rates on loops `< 30 s`, allowed CC0/CC-BY licenses, `https://` URLs; skips invalid entries individually).
- `src/core/audio/ambience/assetLoader.ts` — injectable Cache Storage + SHA-256 loader (manifest network-first `no-store` 8 s timeout → cache fallback; audio cache-first + SHA-256; corrupt cache eviction & re-fetch; stale `assetVersion` cleanup; lazy per-channel fetch).
- `scripts/verify-ambience-assets.mjs` + `"verify:ambience"` npm script in `package.json` (Node ≥ 22 built-ins only, supports `--base <url>`).
- `docs/AMBIENCE_ASSETS.md` — encoding, loop crossfade, SHA-256, upload, and `ocean.ogg` onboarding guide.
- `__tests__/core/ambienceTierBP92.test.ts` — manifest validation, loader caching/failure/version-cleanup, and 32 MiB memory math tests.
- `__tests__/background/ambienceEngineStreamP92.test.ts` — layered stream graph, shared `AudioBuffer` accounting, full cleanup, silent single-channel synth fallback, `onlyWhileFocus` mute/resume, and future `ocean` manifest switch tests.
- `__tests__/ui/ambienceCreditsP92.test.ts` — offline Credits SSR, subtle real-recording badge, privacy-safe diagnostics (no URLs), and packaging/schema/manifest invariants.

### Modified
- `src/types/ambience.ts` — added Tier B runtime/manifest/error types and optional `AmbienceStatusSnapshot` / `AmbienceDiagnosticSnapshot` fields (`assetManifest`, `assetVersion`, `decodedBytes`, `channelSources`, `channelErrors`).
- `src/core/audio/ambience/index.ts` — exported `manifest.ts` and `assetLoader.ts`.
- `src/core/audio/ambience/presets.ts` — switched `rain`, `wind`, `campfire` `sourceKind` to `'stream'` and raised `AMBIENCE_MAX_BUFFER_MEMORY_BYTES` from `24 MiB` → **`32 MiB`**.
- `src/offscreen/ambienceEngine.ts` — added layered `AudioBufferSourceNode` playback (`loopStart`, `loopEnd`, `playbackRate`, `startOffsetSec`, shared single `AudioBuffer`), lazy `assetLoader`, silent per-channel synth fallback, full node/buffer disposal, and runtime diagnostics fields.
- `src/App.tsx` — forwarded Tier B status fields into `getAmbienceDiagnostics()`.
- `src/core/diagnostics/errorRingBuffer.ts` — appended privacy-safe enum/numeric Tier B lines to the `ambience:` diagnostic block (zero URLs).
- `src/ui/components/SettingsModal.tsx` — added static offline Ambience Recordings Credits group (`settings-credits-ambience-group`).
- `src/ui/components/AmbienceMixerSection.tsx` — added subtle real-recording badge (`HD`) & tooltip when `channelSources[kind] === 'stream'`.
- `src/i18n/locales/en.ts` & `src/i18n/locales/vi.ts` — updated `ambience.subtitle` & `ambience.error.memoryLimit` (`32 MB`) and added symmetric EN/VI keys for real-recording indicator and ambience credits.
- `docs/design_ambience.md` — updated peak memory note and rewrote §6 as implemented Tier B spec.
- `__tests__/ui/creditsSettingsP89.test.ts` — scoped the CC0-only music catalog `Attribution Required` absence assertion to `settings-credits-music-group` and confirmed `wind` CC BY 3.0 attribution badge remains visible.

## 3. Memory Budget & Cap Decision (24 MiB → 32 MiB)
| Channel | Source | Format | Duration | PCM Memory (float32) |
| --- | --- | --- | ---: | ---: |
| `rain` | Stream | Mono 48 kHz (2 layers sharing 1 buffer) | `11.0663 s` | `2,124,730 B` (`2.03 MiB`) |
| `wind` | Stream | Mono 48 kHz (1 layer) | `49.0000 s` | `9,408,000 B` (`8.97 MiB`) |
| `campfire` | Stream | Mono 48 kHz (2 layers sharing 1 buffer) | `12.9000 s` | `2,476,800 B` (`2.36 MiB`) |
| **Stream subtotal** | — | — | — | **`14,009,530 B` (`13.36 MiB`)** |
| `white` | Synth | Mono 44.1 kHz | `10.0 s` | `1,764,000 B` (`1.68 MiB`) |
| `pink` | Synth | Mono 44.1 kHz | `10.0 s` | `1,764,000 B` (`1.68 MiB`) |
| `brown` | Synth | Mono 44.1 kHz | `10.0 s` | `1,764,000 B` (`1.68 MiB`) |
| `fan` | Synth | Mono 44.1 kHz | `10.0 s` | `1,764,000 B` (`1.68 MiB`) |
| `ocean` | Synth | Stereo 44.1 kHz | `12.0 s` | `4,233,600 B` (`4.04 MiB`) |
| **Synth subtotal** | — | — | — | **`11,289,600 B` (`10.77 MiB`)** |
| **Total (all 8 active)** | — | — | — | **`25,299,130 B` (`24.13 MiB`)** |

Simultaneous 8-channel usage exceeds P9.1's `24 MiB` cap by **`0.13 MiB`**. Raising `AMBIENCE_MAX_BUFFER_MEMORY_BYTES` to **`32 MiB` (`33,554,432 B`)** avoids spurious `memory_limit` errors and leaves **`+7.87 MiB`** headroom for Opus padding or a future `ocean.ogg` stream.

## 4. Diagnostics & Channel Error Codes (Privacy-Safe)
Appended inside the `ambience:` block of Copy Diagnostic Info (no URLs, no file contents):
- `assetManifest`: `ok` | `cached` | `unavailable`
- `assetVersion`: sanitized version token | `none`
- `decodedBytes`: non-negative integer (bytes counted once per decoded `AudioBuffer`, never multiplied by layer count)
- `channelSources`: `kind:stream|synth|synth_fallback` pairs
- `channelErrors`: `kind:asset_fetch_failed|asset_hash_mismatch|asset_decode_failed|asset_too_large|manifest_invalid` pairs

## 5. Verification Results
- `tsc --noEmit`: **PASS (0 errors)**
- `vite build` (clean build): **PASS (`3.40s`)**
- `node --check scripts/verify-ambience-assets.mjs`: **PASS** (not run against real network in container)
- `npx tsx scripts/simulatePacing.ts`: **PASS (`10/10` transitions within tolerance; Era 1–8 `+0.0%`)**
- Tests:
  - Full `npm test`: `1,300` cases (`1,299` pass, `1` assertion in `creditsSettingsP89.test.ts` expecting `'Attribution Required'` absent globally on a CC0-only music catalog) → scoped to `settings-credits-music-group` and re-ran `creditsSettingsP89.test.ts`: **`5/5` PASS**
  - P9.1 + P9.2 ambience suites: **`26/26` PASS**
  - `i18n.test.ts` + `i18nStaticGuard.test.ts`: **`13/13` PASS**
- Bundle size & scans (`dist/` vs P9.1 `42` files / `2,618,678 B`):
  - **`42` files / `2,635,402 B` (`+16,724 B` / `+16.3 KiB` vs P9.1)**
  - Audio files: **`0`** (`src/`), **`0`** (`public/`), **`0`** (`dist/`)
  - Secret/key leak scan: **`0`** hits
  - `dist/manifest.json`: **`1.0.0-beta.2`**, **`5` permissions** (`storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen`), `host_permissions` unchanged (`http://*/*`, `https://*/*`).

## 6. Chrome Real-Device Listening Checklist (Before Release)
- [ ] **(a) Sound quality:** `rain`, `wind`, and `campfire` play crisp real recordings (no metallic static or robotic loop buzz) and blend naturally with lofi tracks.
- [ ] **(b) Seamless looping & drift:** Listen through 3–4 minutes per channel — verify zero audible click at `loopStartSec`/`loopEndSec` and that 2-layer `rain`/`campfire` drift organically without phasing or obvious period repetition.
- [ ] **(c) Offline / fallback:** Turn off network with warm cache → cached recordings keep playing (`assetManifest: cached`). Clear `fq-ambience-v1` cache while offline → channel falls back silently to P9.1 synth (`synth_fallback`) with no popup error banner.
- [ ] **(d) Session lifecycle & `onlyWhileFocus`:** Verify ambience fades down cleanly on Pause / Break when `Only while Focus` is enabled, fades back in on Focus resume, and shuts down offscreen document cleanly when session ends and lofi is stopped.
- [ ] **(e) Credits & diagnostics:** Open Settings → Credits while offline — verify all 3 ambience recordings appear with `wind` CC BY 3.0 badge and both source links (`InspectorJ`, `AntumDeluge`); copy diagnostic info and verify `assetManifest`, `decodedBytes`, `channelSources`, and zero URLs.
- [ ] **(f) Asset verification on host:** After uploading files to `FocusQuest-LOFI-archive/docs/ambience/v1/`, run `npm run verify:ambience` locally and confirm all channels report `OK`.
