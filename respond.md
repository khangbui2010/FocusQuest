PHASE 9.2 — Ambience Tier B: Real recordings (rain, wind, campfire)

Detailed report: `docs/reports/report_p9_2_ambience_real_recordings.md`
Asset packaging guide: `docs/AMBIENCE_ASSETS.md`

## What Changed
- `rain`, `wind`, and `campfire` now stream real CC0 / CC-BY Ogg/Opus recordings from `https://khangbui2010.github.io/FocusQuest-LOFI-archive/ambience/v1/` with Cache Storage (`fq-ambience-v1`), SHA-256 verification, version-based cleanup, and lazy per-channel loading.
- `white`, `pink`, `brown`, `fan`, and `ocean` stay on P9.1 Web Audio synth; `ocean` automatically switches to streaming when added to `ambience.json`.
- Any manifest, network, size, hash, or decode failure silently falls back **that channel only** to P9.1 synth (`synth_fallback`) with **no popup error** (`AMBIENCE_ERROR` only emitted on Web Audio failure).
- Added static offline Ambience Credits in `SettingsModal` → Credits (mandatory CC BY 3.0 attribution for `wind` by InspectorJ + AntumDeluge always visible offline), subtle `HD` indicator on streamed channels in `AmbienceMixerSection`, symmetric EN/VI i18n keys, and privacy-safe Tier B fields in the `ambience:` diagnostics block (zero URLs).
- Added `scripts/verify-ambience-assets.mjs` (`npm run verify:ambience`, Node ≥ 22 built-ins only, supports `--base <url>`).
- Unchanged: `public/manifest.json` (`1.0.0-beta.2`, 5 permissions + existing `host_permissions`), schema (`v14 / civ v9`), `AMBIENCE_KINDS`, `AmbienceState`, lofi `<audio>`, `MusicCoordinator`, Era 7, sprites, and economy.

## Memory Budget & Cap Decision
- 3 streamed mono 48 kHz buffers (shared across layers): `rain` `2.03 MiB` + `wind` `8.97 MiB` + `campfire` `2.36 MiB` = **`13.36 MiB`**.
- 5 synth buffers @ 44.1 kHz: `white/pink/brown/fan` `6.73 MiB` + `ocean` `4.04 MiB` = **`10.77 MiB`**.
- Simultaneous 8-channel total = **`24.13 MiB`** (`> 24 MiB` old cap by `0.13 MiB`) → raised `AMBIENCE_MAX_BUFFER_MEMORY_BYTES` from `24 MiB` to **`32 MiB`** (`+7.87 MiB` headroom for Opus padding or future `ocean.ogg`).

## Diagnostics & Error Codes
- `assetManifest`: `ok` | `cached` | `unavailable`
- `assetVersion`: token | `none`
- `decodedBytes`: integer bytes (counted once per `AudioBuffer`, not × layers)
- `channelSources`: `kind:stream|synth|synth_fallback`
- `channelErrors`: `kind:asset_fetch_failed|asset_hash_mismatch|asset_decode_failed|asset_too_large|manifest_invalid`

## Verification Summary
- `tsc --noEmit`: **PASS** (0 errors)
- `vite build` (clean): **PASS** (`3.40s`)
- `node --check scripts/verify-ambience-assets.mjs`: **PASS** (not run against network in container)
- `scripts/simulatePacing.ts`: **PASS** (`10/10` within tolerance, Era 1–8 `+0.0%`)
- Tests: full `npm test` `1,299/1,300` pass → fixed `creditsSettingsP89.test.ts` to scope CC0-only `Attribution Required` absence check to `settings-credits-music-group` → re-ran `creditsSettingsP89.test.ts` **`5/5` PASS**; P9.1+P9.2 ambience suites **`26/26` PASS**; i18n static guards **`13/13` PASS**.
- `dist/` vs P9.1 (`42` files / `2,618,678 B`): **`42` files / `2,635,402 B` (`+16,724 B`)**
- Audio files: **`0`** (`src/`), **`0`** (`public/`), **`0`** (`dist/`); leak scan: **`0`** hits.

## Chrome Real-Device Listening Checklist
- (a) Quality & blend with lofi across `rain`, `wind`, `campfire`
- (b) Seamless loop & organic 2-layer drift over 3–4 min (no clicks or phasing)
- (c) Offline warm cache (`cached`) & cold cache silent synth fallback (`synth_fallback`, no popup error)
- (d) `Only while Focus` fade-out/resume & clean offscreen close when session ends
- (e) Offline Settings → Credits shows `wind` CC BY 3.0 badge + links; diagnostics show safe enums with no URLs
- (f) Run `npm run verify:ambience` locally after uploading files to `FocusQuest-LOFI-archive/docs/ambience/v1/`
