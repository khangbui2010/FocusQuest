# Ambience Tier B Asset Packaging Guide (P9.2)

This guide documents how to prepare, verify, and publish real ambience recordings for Focus Quest without adding any audio bytes to the extension bundle.

## 1. Hosted Layout (`FocusQuest-LOFI-archive`)

Upload assets to `docs/ambience/v1/` in the `FocusQuest-LOFI-archive` repository (served via GitHub Pages at `https://khangbui2010.github.io/FocusQuest-LOFI-archive/ambience/v1/`):

```text
docs/ambience/v1/
├── ambience.json
├── rain.ogg
├── wind.ogg
├── campfire.ogg
└── CREDITS.md
```

## 2. Audio Encoding & Loop Standards

| Parameter | Requirement |
| --- | --- |
| Container / codec | Ogg Opus (`codec: "ogg-opus"`), mono (`channels: 1`), `48000 Hz` |
| Bitrate | `~48 kbps` Opus (VBR) |
| High-pass filter | `20–25 Hz` (remove sub-sonic DC rumble) |
| Loop seam crossfade | `0.3–0.4 s` equal-power crossfade inside `[loopStartSec, loopEndSec]` |
| Tail pad | `+0.5 s` silence/tail padding after `loopEndSec` (so `fileDurationSec > loopEndSec`) |
| Max file size | `≤ 2 MiB` (`2,097,152 B`) per file |
| Max decoded length | `≤ 120 s` per file |

Example `ffmpeg` command (after trimming/crossfading your seamless loop):

```bash
ffmpeg -i input_loop.wav \
  -af "highpass=f=22,apad=pad_dur=0.5" \
  -ac 1 -ar 48000 \
  -c:a libopus -b:a 48k -vbr on -application audio \
  rain.ogg
```

Compute exact byte size and SHA-256:

```bash
wc -c rain.ogg
sha256sum rain.ogg
```

## 3. Manifest Schema (`ambience.json`, `schemaVersion: 1`)

- `assetVersion`: short version token (e.g. `"2026.12.1"`). Changing `assetVersion` triggers automatic cleanup of stale cached entries on clients.
- `layers` (`1–3` layers per channel, sharing **one** decoded `AudioBuffer`):
  - `rate ∈ [0.9, 1.1]`
  - `gain ∈ (0, 1]`
  - `startOffsetSec ∈ [loopStartSec, loopEndSec]`
  - **Short loop rule:** when `layers.length >= 2` and `loopEndSec - loopStartSec < 30 s`, every layer **must** have a distinct `rate` so the layers drift organically instead of collapsing to period `L/2`.
- `license`: must be one of `CC0-1.0`, `CC-BY-3.0`, `CC-BY-4.0`, `CC-BY-SA-3.0`, `CC-BY-SA-4.0`.
- `sourceUrl` and `licenseUrl`: valid `https://` URLs.
- `file`: safe lowercase relative `.ogg` filename (`^[a-z0-9._-]+\.ogg$`, no `/` or `..`).

## 4. Reference Sources & Credits (Current `v1`)

| Channel | Title | Creator / Loop Author | License | Source URL |
| --- | --- | --- | --- | --- |
| `rain` | Rain on Window Loop | alxl | `CC0-1.0` | `https://opengameart.org/content/rain-on-window-loop` |
| `wind` | Wind, Synthesized, A | Jonathan Shaw (InspectorJ); loop by AntumDeluge ("Wind Loop") | **`CC-BY-3.0`** (attribution required) | `https://freesound.org/people/InspectorJ/sounds/376415/` & `https://opengameart.org/content/wind-loop` |
| `campfire` | Ambiance_Campfire_Loop_Stereo | Nox_Sound | `CC0-1.0` | `https://freesound.org/s/558967/` |

Remember to keep `src/data/ambienceCredits.ts` in sync whenever adding or replacing a recording, especially for `CC-BY-*` licenses.

## 5. Adding `ocean.ogg` Later (Zero Code Change)

The ambience engine already probes `ambience.json` for `ocean`. To upgrade `ocean` from synth to a real recording:

1. Encode `ocean.ogg` following §2 and upload it to `docs/ambience/v1/`.
2. Add the `ocean` entry (exact `bytes`, `sha256`, `loopStartSec`, `loopEndSec`, `fileDurationSec`, `layers`, credits) to `ambience.json` and bump `assetVersion`.
3. Add its static offline credit entry to `src/data/ambienceCredits.ts` in the next extension update (mandatory for `CC-BY-*`).
4. Verify before publishing: `npm run verify:ambience` (or `node scripts/verify-ambience-assets.mjs --base https://<your-host>/ambience/v1/`).

## 6. Verification Command

```bash
npm run verify:ambience
```

Checks HTTP status, JSON schema, filename safety, size cap, short-loop distinct-rate rule, exact `bytes`, and `sha256` for every channel listed in `ambience.json`. Exits non-zero on any failure.
