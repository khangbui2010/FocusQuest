# Focus Quest 🏰⚔️
> **Gamified Deep Work, Pomodoro & Website Blocker Chrome Extension (Manifest V3)**

Focus Quest transforms daily study and focused work into a civilization-building journey. Focus sessions grant Focus Coins and XP to level up your player profile and construct historical buildings on an expandable grid map.

---

## 🌟 Key Highlights

- **Chrome Extension Manifest V3 First:** Runs natively in Chrome with background Service Worker authority, declarativeNetRequest (DNR) website blocking, alarms, and badge updates.
- **Strict Allowlist Protection:** Blocks distractions automatically during active focus sessions. Only websites specified in the active Focus Profile are permitted.
- **Dual Focus Modes:**
  - **Countdown (Target / Pomodoro):** Choose a target duration (15m, 25m, 45m, 60m+). Locks a multiplier tier upfront (1.0x to 2.5x). Rewarded with 1.5 Coins/min and 5.0 XP/min upon 100% completion.
  - **Stopwatch (Open Flow):** Freeform flow mode. Requires at least 5 minutes to unlock full rewards (1.0 Coin/min and 3.0 XP/min) with dynamic duration multiplier.
- **Pomodoro Progression:** Structured focus cycles with customizable short breaks (1–20m), long breaks (5–60m), and cycle targets with audio cues.
- **Civilization Engine (Stone Age & beyond):**
  - **Zero Passive Income:** Coins and XP are exclusively earned through real-world focus sessions.
  - **Expandable Grid Map:** 8×8 starting grid (4 chunks of 4×4 = 64 cells) with adjacent 4×4 chunk expansion using **tiered arithmetic progression** (`cost(1) = 30`, increments `+10` rising `+5` per 5 expansions: `30, 40, 50, 60, 70, 80, 95, 110, ...`, `k = 20` is `355`, gated at `Player Level >= k + 2`) requiring `2` villagers & `60` Focus minutes (`expand` clearing job), pure-UI deterministic forest border, and post-job axe chop reveal.
  - **Building Categories, Construction Crew & FIFO Queue (`Stage 5C-1` + `Villager V5.2` + `Milestone 5E-1` + `5G`):**
    - `DECORATIVE`: Campfire (`4`, builds instantly `0 crew / 0m`, max `3`) and Standing Stone (`stone_age_totem`, `8`, `1 crew / 60m`, max `3`).
    - `FOCUS_SUPPORT`: Unlocks statistics and focus insights (`Elder's Hut` `20`, `2 crew / 120m`, max `2`), and anchors villager housing (**`Rock Shelter`**, `stone_age_study_cave`, `12`, `1 crew / 60m`: 3×3 footprint, max 1 per map, upgradeable Lv. 1–5 for 2–10 recruited villager capacity).
    - `ECONOMY_EFFECT`: Grants additive CoinBonus percentages (`Foraging Post` `15`, `+2%/lv`, `1 crew / 60m`; `Primitive Granary` `30`, `+3%/lv`, `2 crew / 120m`; upgradeable up to Lv. 5 via `UPGRADE_BUILDING`, Build Limit: 4 per type; Era-checklist build+upgrade floor `3,907` Coins / full map-cap `3,951` Coins).
    - **Focus-Only Construction Progress (`jobs.ts` & Schema v6 `v6_constructionJobsSchema.ts`):** All non-instant builds, upgrades (`L→L+1`: `1` crew `L<=2` / `2` crew `L>=3`, `5×L` min), and land clearings enter a queue (max `4` concurrent `ACTIVE` jobs bounded by total villagers) with pre-session priority assignment (`Assign Jobs` / `assignJobsWithSchedule` / `autoContinueJobs` on `TimerView` & `SessionSnapshot`) or automatic FIFO fallback. Persisted progress advances strictly in integer seconds upon eligible `COMPLETED` Focus sessions (`advanceJobs`), with cancellation refunds (`100%` unstarted / `50%` started) and pure-UI `1s` countdown overlays (`ClockTileIcon`, `ConstructionFence` 4-stake perimeter ribbons, upgrade scaffolding, and 4-stage blueprint sprites on Map; `1–4` equal work sub-scenes with distinct villagers and focus-active tools in `FocusSceneArea`). Under-construction buildings grant 0 bonuses/capacity until completed.
  - **Founder Villager, Role Buffs, Cave Entry Animation & Pure Era Rules (`Villager V2–V5.2` + `5E-1` + `5E-3` + `5C-2a..5C-2c-3` + `5C-3`):** First-time map visit prompts a permanent free **Founder Villager** (`SELECT_FOUNDER` via `FounderPickerModal`: `crafter | elder | woodworker`). Recruited villagers play pure-UI cave-entry path animations (`prefers-reduced-motion` safe, 0 storage writes) and grant role buffs across 3 Eras: **Stone** (`Crafter` `+5%/max +40%`, `Woodworker` `-5%/max -40%` expansion cost, `Elder` `-6%/max -30%` upgrade cost, `Complete Tribe` `+10%`; cap `+150%`), **Bronze Age** (`10` buildings incl. `Bronze Longhouse` Lv.1–5, `Scribe Hall`, `Town Hall` `[75, 90, 120]` + `Market Stall`/`Irrigated Field`/`Grain Silo`/`Craft Workshop`/`Bronze Forge` Lv.10; `smith`/`merchant`/`mason` + `Bronze Guild` `+10%`; cap `+250%`), and **Iron Age (`5C-3`)** (`10` buildings incl. `Aqueduct`, `Milestone Arch`, `Iron Hall` Lv.1–5 housing up to `10` Iron villagers, `Chronicle Archive` unlocking `Iron Focus Mastery` in Stats, `Iron Senate` unlocking `[60, 90]` deep presets in Timer, and `Watermill`/`Stone Quarry`/`Canal Wharf`/`Iron Foundry`/`Iron Guildhouse` up to Lv.15; `metallurgist` `-5%/max -20%` villager recruit cost across all 3 pools, `broker` `+5%/max +20%` `CoinBonus`, `architect` `-5%/max -20%` expansion Focus duration floor `60s`, `Iron Guild` `+10%`; up to `31` total crew; cap `+350%`). `ERA_ADVANCE_ENABLED` remains `false` by default in production builds (QA opt-in via `VITE_ERA_ADVANCE=true npm run build`).
- **Focus Music Player (MV3 Offscreen Streaming):** Streams curated tracks from the online `FocusQuest-LOFI-archive` catalog through a Chrome Offscreen Document (`Chrome >= 116`), persisting playback position past Chrome's 30s audio idle cutoff with a session-scoped mini-player and expandable bottom sheet.
- **Map-First 5-Tab Popup & Analytics Engine (`Stage 5c`):** Compact `Quests | Focus | Map | Awards | Stats` bottom navigation (hidden inside active/post-focus sessions until Exit), upgraded `StatsView` (`Day | Month | Year` navigation, custom SVG `StatsBarChart`, `Focus Streak` gated by `Elder's Hut`, `Era Focus Productivity` gated by `Scribe Hall`, and `Iron Focus Mastery` gated by `Chronicle Archive`), and half-up 2-decimal UI display (`formatRewardAmount`) preserving full IEEE-754 precision in storage.
- **Daily & Weekly Quest Pool (`Stage 2b`, `Stage 5c`, `Milestone 5D-1`):** 3-slot Daily (`9` quests, fixed cap `40C · 100XP`) & 3-slot Weekly (`10` quests, fixed cap `150C · 370XP`) pool with deterministic non-repeating rotation at midnight / Monday (`hashQuestSeed` + `selectQuestsForPeriod`, zero user reroll), manual claim (`CLAIM_QUEST_REWARD`), `Navbar` unclaimed badge, slot/Hard tags, Quest Streak (zero passive Coins), Schema v5 migration (`v5_questPoolSchema`), and atomic Session-Quest settlement under `StorageMutex`.
- **Leveled Awards (`Milestone 5D-2` & `5C-3`):** 13 permanent Stone Age achievements + 5 Iron Age achievements (`ALL_AWARDS_CATALOG = 18`: Iron awards hidden until `IRON_AGE`; dynamic `Lv.1 → Lv.N` numeric levels with `Lv.0` locked and `"Achieved"/"Not achieved"` for single-level milestones), persisted in `fq_awards` (Schema v7 `v7_awardsSchema` with history backfill marked `seen: true`), unseen `Navbar` badge + non-blocking unlock toast, filterable & group/level-sorted `AwardsView` with CSS level-band borders & `AwardDetailsModal`, reusing CC0 tile icons (`0` Coins, `0` XP, `0` passive income).
- **Full EN/VI Localization & MV3 CSP Compliance (`Stage 6+7`, `5C-1`..`5C-3`):** `941`-key EN/VI dictionary parity enforced by static `t(...)`/`translate(...)` key-usage tests, dynamic `RewardHelpModal`, all 7 Chrome notification paths, `149` structured `ErrorCode`s with technical error sanitization (`errorTranslator.ts`), Chrome `_locales`, and CSP-safe `blocked.html` + `blocked.js`.
- **Concurrency & Transaction Safety:** All mutations execute inside atomic critical sections guarded by `StorageMutex` with rollback compensation.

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
- Under 30 min (< 30 min): **×1.0**
- 30–59 min: **×1.2**
- 60–89 min: **×1.4**
- 90–119 min: **×1.6**
- 120–149 min: **×1.8**
- 150–179 min: **×2.0**
- 180+ min: **×2.5**

---

## 🛠️ Tech Stack

- **Runtime:** Chrome Extension Manifest V3 (Service Worker, declarativeNetRequest, Alarms, Storage).
- **UI Framework:** React 19, TypeScript 7.
- **Styling:** Tailwind CSS 4.
- **Bundler:** Vite 8.
- **Test Runner:** Node.js native test runner (`tsx --test`).

---

## 🚀 Development & Testing

```bash
# Install dependencies
npm install

# Start local interactive dev preview (Port 3000)
npm run dev

# Run comprehensive test suite (847/847 PASS across 137 files — 0 failures)
npm test

# Typecheck and lint codebase (0 TypeScript errors)
npm run lint

# Build extension artifacts (outputs to dist/ with zero dev God Mode or jsxDEV code; ERA_ADVANCE_ENABLED=false)
npm run build

# Build QA unpacked bundle with Era Advance enabled (does not modify source defaults)
VITE_ERA_ADVANCE=true npm run build
```

### Development Tools (`GOD MODE (dev)`)
- When running `npm run dev` (or an explicit `vite build --mode development`), a collapsed **`GOD MODE (dev)`** chip appears in the bottom-right corner outside the `400×600` popup shell for testing Coins, Player Level, Focus minutes, time speed (`1× / 10× / 60× / 600×`), Focus skip, instant building/land/villager placement, **`Era Ready` / `Bronze Started` / `Iron Ready` / `Iron Started` presets**, **`Preview Era Switch` (`DEV_SET_ERA_ADVANCE_OVERRIDE`)** for testing Stone → Bronze → Iron transitions locally while keeping `ERA_ADVANCE_ENABLED = false`, Quest rollover/completion, Awards unlock/reset (`DEV_UNLOCK_ALL_AWARDS` / `DEV_RESET_AWARDS`), and JSON state export/import/reset.
- Production builds (`npm run build` / `npm run clean && npm run build`) force `NODE_ENV=production` inside `vite.config.ts` and strip 100% of `/src/dev/` modules, UI, `DEV_*` handlers, and `jsxDEV` runtime code from `dist/`.

> **Verification scope:** Automated tests execute on Node.js (`tsx --test`) using React SSR (`renderToString`), mock 2D canvas context, and mock Chrome adapters for background services. Previously completed milestones (`UX-1`–`UX-6`, `UX-5` terrain canvas, `UX-5.1` persistent camera, `LOFI-1`/`1b`/`2`, and `Milestone 5B.5` stages `1a`–`7` including `2b`, `5c`, `6+7`) have been verified and accepted in unpacked Chrome (`>= 116`). **Stage 5C-1** through **Milestone 5C-3** and **Milestone 5G-2** (Ancient Near East mudbrick Bronze assets & style-synced Stone/Bronze villager sheets, `ERA_ADVANCE_ENABLED = false` default, `847/847 PASS`, `npm run lint` `0` errors, Vite build **PASS**) await final approval and unpacked Chrome (`>= 116`) runtime QA (`docs/QA_ERA_ADVANCE.md`).

---

## 🗺️ Roadmap

- **Milestone 5G & 5G-2 (Era Assets & Ancient Near East Redesign):** Integrated Era-based tool skins (`tool_skins_16.png` 4×3 in `FocusSceneArea`, `Awards`, and `#sprites`, Bronze row refreshed in 5G-2), 10 hand-drawn Ancient Near East mudbrick Bronze building sprites (`bronzeSpriteData.ts`, `reusedTiles: []` restricted to the Tiny Town palette) + 4-stage construction matrices (`bronzeConstructionSpriteData.ts`), and 6 custom style-synced 64×64 villager sheets (`elder`, `crafter`, `woodworker`, `smith`, `merchant`, `mason` with true side-profile `walk_right` & exact horizontally mirrored `walk_left`); renamed `stone_age_totem` to **Standing Stone** (`Đá dựng`).
- **Milestone 5C — Stage 5C-2b (Design & Simulation):** Authored Bronze Age balance specification (`docs/BRONZE_AGE_DESIGN.md`) and verification simulator (`scripts/simulateBronzeAge.ts`).
- **Milestone 5C — Stage 5C-2a..5C-2c-3 (Bronze Age Engine, Buildings, Villagers & UX):** Implemented `applyEraAdvance`, `CivilizationCoordinator` (`GET_ERA_ADVANCE_STATUS`, `ADVANCE_ERA`), `10` Bronze buildings (`Apiary`, `Watchtower`, `Bronze Longhouse`, `Scribe Hall`, `Town Hall`, plus `5` Lv.10 economy buildings), `3` Bronze villager roles (`smith`, `merchant`, `mason`), `EraAdvanceModal`, and Web Preview dev presets while keeping `ERA_ADVANCE_ENABLED = false`.
- **Milestone 5C-3 — Era Advance Readiness (Part B) & Iron Age Design & Implementation (Part C):**
  - *Part B (Era Advance Readiness):* Hardened single-source `ERA_ADVANCE_ENABLED` resolution via Vite build-time `__FQ_ERA_ADVANCE_ENABLED__` (`VITE_ERA_ADVANCE=true` for QA builds, `false` default in `dist/`), verified StorageMutex race safety (`advanceEra` vs `placeBuilding`), rollback ("Đường lui") safety for existing Bronze/Iron saves when disabling the switch, and published `docs/QA_ERA_ADVANCE.md` + `docs/RELEASE_ERA_ADVANCE.md`.
  - *Part C (Iron Age):* Balanced & implemented `docs/design_iron_age.md` + `docs/design_numbers.json` (`10` Iron buildings up to Lv.15, `Iron Hall` housing `3` roles `metallurgist`/`broker`/`architect` up to `31` total crew, `+350%` CoinBonus cap, `BRONZE_TO_IRON_ADVANCE_REQUIREMENTS`, `5` Iron Age Awards = `18` total, `ironSpriteData.ts`/`ironConstructionSpriteData.ts`, `941`-key EN/VI & `149`-code error parity, `iron_ready`/`iron_started` dev presets; `847/847 PASS` across `137` files). Next up: Chrome unpacked QA & `MEDIEVAL..INTERPLANETARY` (`provisional: true`).

---

## 📦 Loading in Chrome

1. Build the extension: `npm run build`
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable **Developer mode** (top right)
4. Click **Load unpacked** and select the `/dist` directory.

---

## 🎨 Assets & Credits

- **CC0 Sprite Packs:** [Kenney Tiny Town (v1.1)](https://www.kenney.nl) & [Kenney Tiny Dungeon (v1.0)](https://www.kenney.nl) under Creative Commons Zero (CC0 1.0).
- **Project Building & Villager Pixel Art:** Hand-drawn Stone, Bronze (Ancient Near East mudbrick), and Iron building pixel matrices constrained to the Tiny Town palette, plus custom style-synced 64×64 Stone & Bronze villager sheets (`elder`, `crafter`, `woodworker`, `smith`, `merchant`, `mason`).
- **Streamed Focus Music (`https://khangbui2010.github.io/FocusQuest-LOFI-archive/`):**
  - Music by Purrple Cat ([purrplecat.com](https://purrplecat.com/)), licensed under `CC-BY-4.0`: https://creativecommons.org/licenses/by/4.0/
  - Music by HoliznaCC0 ([Public Domain Lofi on FMA](https://freemusicarchive.org/music/holiznacc0/public-domain-lofi)), licensed under `CC0-1.0`: https://creativecommons.org/publicdomain/zero/1.0/
  - `whisper` by ikkun (ex. Barradeen) ([SoundCloud](https://soundcloud.com/ikkunwastaken)), licensed under `CC-BY-SA-3.0`: https://creativecommons.org/licenses/by-sa/3.0/deed.en_US
  - Track metadata is fetched dynamically from [`tracks.json`](https://khangbui2010.github.io/FocusQuest-LOFI-archive/tracks.json); see [Music Credits (`CREDITS.md`)](./CREDITS.md).
- Full tile mapping and license details: see [Assets & Sprite Credits (`public/assets/sprites/CREDITS.md`)](./public/assets/sprites/CREDITS.md).

