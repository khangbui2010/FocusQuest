# Focus Quest 🏰⚔️
> **Gamified Deep Work, Pomodoro & Website Blocker Chrome Extension (Manifest V3)**

Focus Quest transforms daily study and deep focus sessions into a historical civilization-building journey. Completed focus sessions earn Focus Coins and XP to level up your player profile, recruit era villagers, build across 6 implemented eras (Stone Age → Renaissance), lay rail-style paths, and expand an interactive grid map.

---

## 🌟 Key Highlights

- **Chrome Extension Manifest V3 First:** Runs natively in Chrome (`>= 116`) with background Service Worker authority (`SessionCoordinator` / `CivilizationCoordinator`), `declarativeNetRequest` allowlist blocking, Chrome Alarms, Notifications, and an Offscreen Document for focus audio.
- **Strict Allowlist Protection:** Automatically redirects non-allowlisted `main_frame` navigation to `blocked.html` during active focus sessions, then clears 100% of dynamic DNR rules upon session completion, abandonment, or exit.
- **Dual Focus Modes & Custom `HH:MM` Duration:**
  - **Countdown (Target / Pomodoro):** Freeform `HH:MM` duration input (`5–180m`, zero legacy quick-preset chips or Casual efficiency hint boxes) locking a duration multiplier upfront (`×1.0` to `×2.5`), rewarding `1.5 Coins/min` and `5.0 XP/min` upon 100% completion (**All-or-Nothing**; Give Up yields `0` Coins, `0` XP, `0` construction progress, and `0` lifetime `completedFocusMinutes`).
  - **Stopwatch (Open Flow + 120m Sleep Mode):** Freeform mode requiring at least 5 minutes for rewards (`1.0 Coin/min` and `3.0 XP/min`) with dynamic duration multiplier (`×1.0` to `×2.5`). Away/sleep gaps up to **120 minutes** stay active without interruption; gaps **over 120 minutes** auto-pause cleanly (`SLEEP_GAP`) at the 120m cap, lift DNR blocking, freeze displayed elapsed time, and prompt to resume or finish.
- **Civilization Engine Across 6 Implemented Eras (`STONE_AGE` → `RENAISSANCE`, Framework up to Era 11):**
  - **Zero Passive Income:** Coins, XP, construction seconds, and villager focus timers progress strictly via real-world completed Focus sessions.
  - **16 Unified Building Lines (`30` Buildings / `148` Cells Max at Era 6):** Buildings placed at era-matched `startLevel` (`band.minLevel`) under `12` effect lanes (`O4`, CoinBonus caps `+150% → +800%`) with multi-level `+N` upgrades (`UPGRADE_BUILDING_TO_LEVEL`), 50% demolish refund, and dynamic job concurrency (`4 → 9` slots via `line_council`).
  - **Shop → Inventory (`inventory[]`) → Horizontal Build Bar (`fq_build_draft`):** Purchase buildings and 1×1 decorative **Rail Paths** (`BRONZE_AGE+`, `2/4/6/8/10C`) into FIFO Inventory, place ghost previews with real-time `availableCrew` checks and smart pan locking (`CONFIRM_PLACEMENTS`), and draw 4-bit rail paths (`8px` track with `8px` grass gap between parallel lines) with `Cắt/Nối` edge toggling (`UPDATE_PATH_CONNECTIONS`), undo stack, and 100% Inventory coin refund on `ADVANCE_ERA`.
  - **Villager Lifecycle & Anti-Softlock (`P6.12`):** Shared `villagers[]` pool, Founder choice on first Map visit, `line_dwelling crew = 1` across `Lv.1–39`, `BASE_VILLAGER_CAPACITY = 1` guaranteeing 0-villager accounts can always recruit a worker, staggered buff expiry (`STAGGERED_240_420`), Dwelling-gated Elder Quarters transition + Rule B.3, and zero-villager safe Era Advance (`100%` Inventory refund).
  - **Era 1–4 Stardew V2 Art & 24h Day/Night Lighting:** **`35/35`** Stone, Bronze, Iron (Neo-Assyrian), and Classical (Greco-Roman) sprites rendered bottom-anchored with `overflowTop <= 32px`, unified Y-sorting with animated `64×64` villagers, pixel-accurate hit-testing (`BUILDING_PALETTE_V2`, `82` colors), and `1s = 1m` `HH:MM` Day/Night sky cycle (`fq_sky_clock` v2, `popup ∪ session`) with building night lights (`30` remaining placeholder skins in `MEDIEVAL`/`RENAISSANCE` slated for `P8.3`).
- **Compact 2-Row Header & Full-Precision Numbers (`P8.10`):** Space-efficient 2-row popup header (`400×600px`) with subtle era accent themes (`Era 1–6` distinct hues, `Era 7–11` neutral), XP progress bar, and full comma/dot formatted Coins up to `999,999,999,999+` (never abbreviated `K/M/B`).
- **Focus Music Player & Settings Credits (`LOFI-1/2`, `P8.9`, `P8.10`):** Streams tracks from `FocusQuest-LOFI-archive` via Chrome Offscreen (`>= 116`) with session-scoped mini-player, full-page `Credits` view in `SettingsModal` rendering sanitized multiline `track.attribution` & offline fallback, and manifest-synced version footer (`1.0.0`).
- **Interactive Guided Tutorial (`P8.14`–`P8.15` — Option A):** Action/state-driven **19-step** spotlight tour across 4 chapters auto-starting for fresh profiles (auto-skipped for veteran saves) with zero freebies: smart auto-scroll & non-overlapping tooltip inside `400×600px`, interactive `Active Profiles` sheet step (`6/19`), strict `Next` gating on **7 mandatory action steps**, suggested `5m` focus session (`+7.5C / +25XP`), buying & placing instant `Campfire` (`6C`, `0s` build), previewing `Standing Stone` (`25m`) and `Rock Shelter` (`50m`) unlock goals, inspecting `Campfire` Lv.1→Lv.2 upgrade cost (`7C`), Give-Up rollback recovery, Defer/Resume, Skip confirmation, and Settings **Replay Tutorial**.
- **System / Light / Dark Theme Mode (`P8.15`):** MV3-CSP-safe early boot (`assets/theme-init.js` + `fq_theme_mode` cache), Tailwind v4 `@custom-variant dark`, Settings 3-way selector (`System | Light | Dark`), live OS `matchMedia` tracking, and synced dark/light styling on `blocked.html`—kept completely independent of pixel-art map rendering and the 24h `skyClock`.
- **Daily/Weekly Quest Pool, Leveled Awards & Full EN/VI Parity:** 19-quest deterministic pool (Daily cap `40C · 100XP`, Weekly cap `150C · 370XP`), 24 era-gated Awards (`0` passive rewards), **`1,533`** verified EN/VI i18n keys, **`167`** structured `ErrorCode`s, React `ErrorBoundary` isolation (`app` & `CivilizationScreen`), and schema **`v14 / fq_civilization v9`** (tutorial stored separately in `fq_tutorial`).

---

## 📐 Economic Rules

| Metric | Countdown Mode | Stopwatch Mode |
|---|---|---|
| **Base Coins** | 1.5 Coins / min | 1.0 Coin / min |
| **Base XP** | 5.0 XP / min | 3.0 XP / min |
| **Minimum Threshold** | 100% of target duration | 5 minutes |
| **XP Rule** | Completely unaffected by CoinBonus | Completely unaffected by CoinBonus |
| **CoinBonus Formula** | `durationMinutes × 1.5 × tierMultiplier × (1 + totalCoinBonus)` | `durationMinutes × 1.0 × tierMultiplier × (1 + totalCoinBonus)` |

### Multiplier Tiers
- Under 30 min (< 30 min): **×1.0** · 30–59m: **×1.2** · 60–89m: **×1.4** · 90–119m: **×1.6** · 120–149m: **×1.8** · 150–179m: **×2.0** · 180m+: **×2.5**

---

## 🛠️ Tech Stack

- **Runtime:** Chrome Extension Manifest V3 (`minimum_chrome_version: "116"`)
- **UI Framework:** React 19, TypeScript, Tailwind CSS 4
- **Bundler:** Vite 8 (production builds force `NODE_ENV=production` and strip `src/dev/`)
- **Test Runner:** Node.js native test runner (`tsx --test`)

---

## 🚀 Development & Testing

```bash
# Install dependencies
npm install

# Start local interactive dev preview (Port 3000, includes GOD MODE dev drawer & #sprites)
npm run dev

# Build production extension bundle (dist/ with ERA_ADVANCE_ENABLED=false, 0 dev code)
npm run clean && npm run build

# Build QA unpacked bundle with Era Advance enabled (VITE_ERA_ADVANCE=true)
npm run clean && VITE_ERA_ADVANCE=true npm run build

# Typecheck codebase (0 TypeScript errors)
npm run lint

# Run full automated test suite (requires dist/ on disk — 1,135/1,135 PASS across 207 files)
npm test

# Verify 11-Era economy pacing model (EXIT 0, 10/10 transitions +0.0%)
npx tsx scripts/simulatePacing.ts
```

> **Verification Scope:** Automated suites run under Node.js (`tsx --test`) with React SSR (`renderToString`), mock Canvas 2D contexts, and mock Chrome adapters. Real Chrome Unpacked (`>= 116`) pre-Beta E2E checks are tracked in [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) (`Ca 1–36`), and remaining backlog items (`P8.3`, `P8.4`, `Phase 9–11`) in [`docs/OPEN_ITEMS.md`](./docs/OPEN_ITEMS.md).

---

## 📦 Loading in Chrome

1. Run `npm run clean && npm run build` (or `npm run clean && VITE_ERA_ADVANCE=true npm run build` for Era Advance QA).
2. Open Chrome and navigate to `chrome://extensions/`.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the `dist/` directory.

---

## 📚 Project Documentation

- [`PROJECT_STATUS.md`](./PROJECT_STATUS.md) — Current milestone snapshot (`P8.15`), test/build metrics, and invariants.
- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — Chrome MV3 architecture, schema `v14 / civ v9`, message protocol, and UI/rendering internals.
- [`docs/ROADMAP.md`](./docs/ROADMAP.md) — Canonical development phases (`P1`–`P11`).
- [`docs/OPEN_ITEMS.md`](./docs/OPEN_ITEMS.md) — Verified remaining items (`P8.3`, `P8.4`, `P9–P11`) and pre-QA audit notes.
- [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) — Manual E2E Chrome MV3 checklist (`Ca 1–36`).
- [`docs/ART_DIRECTION.md`](./docs/ART_DIRECTION.md) — Stardew V2 sprite & `82`-color `BUILDING_PALETTE_V2` specification.
- [`docs/MILESTONE_DIGEST.md`](./docs/MILESTONE_DIGEST.md) — Chronological decision history (`P1` → `P8.15`).

---

## 🎨 Assets & Credits

- **CC0 Sprite Packs:** [Kenney Tiny Town (v1.1)](https://www.kenney.nl) & [Kenney Tiny Dungeon (v1.0)](https://www.kenney.nl) under Creative Commons Zero ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)).
- **Project Building & Villager Pixel Art:** Original building and villager pixel art created for Focus Quest.
- **Streamed Focus Music (`https://khangbui2010.github.io/FocusQuest-LOFI-archive/`):** Track metadata, licenses (`CC0-1.0`, `CC-BY-4.0`, `CC-BY-3.0`, `CC-BY-SA-3.0`, `CC-BY-SA-4.0`), creator links, and sanitized multiline attribution strings are fetched from [`tracks.json`](https://khangbui2010.github.io/FocusQuest-LOFI-archive/tracks.json) and rendered in **Settings → Credits**.
- Full sprite tile mapping and CC0 license details: see [Assets & Sprite Credits (`public/assets/sprites/CREDITS.md`)](./public/assets/sprites/CREDITS.md).
