PHASE 10.1 — Blocked-tab auto-return on unblock

## 1. Summary
Implemented automatic restoration of blocked tabs back to their original `http://` or `https://` URL whenever website blocking becomes inactive (`isWebsiteBlockingActive(session) === false`: `COMPLETED`, `ABANDONED`, `INTERRUPTED`, `IDLE`, `PAUSED`, Pomodoro `BREAK`, and startup recovery with no active session).

The original URL is carried **solely** inside the blocked tab's own URL (`chrome-extension://<id>/blocked.html?u=<originalUrl>`): zero new permissions, zero new storage keys, zero schema bump, and zero user URLs/hostnames stored or logged anywhere.

## 2. Files Created & Modified
- **Created** `src/core/blocking/blockedReturn.ts` — constants (`BLOCKED_RETURN_USE_REGEX_SUBSTITUTION = true`, `MAX_RETURN_URL_LENGTH = 8192`, `BLOCKED_RETURN_QUERY_MARKER = '?u='`, `BLOCKED_PAGE_FILENAME = 'blocked.html'`, `BLOCKED_REDIRECT_REGEX_FILTER = '^https?://.+$'`), types (`BlockingRedirectMode`, `BlockingRestoreCounts`, `BlockingDiagnosticSnapshot`), and pure URL helpers (`getBlockedPageBaseUrl`, `buildBlockedPageUrl`, `parseBlockedReturnUrl` reading after the FIRST `?u=` without `URLSearchParams`, `isOwnBlockedPageUrl`, `getReturnHostForDisplay`).
- **Modified** `src/chrome/dnrAdapter.ts` — added optional `regexSubstitution?: string` on `DNRRule.action.redirect`.
- **Modified** `src/background/blockingCoordinator.ts` — DNR `regexSubstitution` rule (`chrome-extension://<id>/blocked.html?u=\0`, `regexFilter: '^https?://.+$'`) with automatic fallback to legacy `extensionPath: '/blocked.html'` if `updateDynamicRules` throws; JS redirects (`redirectAlreadyOpenBlockedTabs`, `handleTabUpdate`) carry `?u=`; added `restoreBlockedTabs(intentVersion?)` (`RESTORE_STAGGER_MS = 120`, `MAX_RESTORE_TABS_PER_PASS = 50`, per-tab error resilience, mid-pass cancel on newer blocking intent, idempotent no-op preserving last non-zero stats); strict ordering **`clearBlockingRules` → `restoreBlockedTabs`** on non-blocking `syncBlocking(false, null)`; privacy-safe `getDiagnostics()`.
- **Modified** `src/background/index.ts` — passes `{ extensionId: chrome.runtime?.id }` to `BlockingCoordinator`.
- **Modified** `src/background/sessionCoordinator.ts` — added `getBlockingDiagnostics()`; confirmed `executeLifecycleRecovery` calls `syncBlocking(false, null)` when there is no session or a terminal session.
- **Modified** `public/blocked.html` & `src/blocked/blocked.ts` — displays only the attempted `hostname` under `#blocked-badge` via `textContent` (hidden when `?u=` is missing/invalid; zero `innerHTML`, zero self-redirect).
- **Modified** `src/i18n/locales/en.ts` & `src/i18n/locales/vi.ts` — added symmetric `'blocked.attemptedHost'` key.
- **Modified** `src/core/diagnostics/errorRingBuffer.ts`, `src/types/messages.ts`, `src/background/messageHandler.ts`, `src/ui/services/extensionClient.ts`, `src/ui/components/SettingsModal.tsx` — added privacy-safe `blocking:` diagnostics block (`redirectMode`, `lastRestore: restored/skipped/failed`, `lastRestoreAt`) with zero URLs or hostnames.
- **Created** `docs/QA_BLOCKED_TAB_RETURN.md` — 8-case real-Chrome QA plan (highlighting the `regexSubstitution` spike in Case 1).
- **Modified** `ARCHITECTURE.md` §4 — documented `regexSubstitution`, `?u=` format, clear-then-restore ordering, fallback, and known limitations.
- **Created Tests:** `__tests__/core/blockedReturnP101.test.ts`, `__tests__/background/blockingAutoReturnP101.test.ts`, `__tests__/ui/blockedPageP101.test.ts`.

## 3. Verification Results
- `compile_applet` (Vite): **Build succeeded**
- `lint_applet` (`tsc --noEmit`): **0 errors**
- Full `npm test`: **1,320 / 1,320 passed, 0 failed** (`253.7s`)
- `npx tsx scripts/simulatePacing.ts`: **ALL 10 TRANSITIONS WITHIN TOLERANCE: PASS** (`+0.0%` Era 1–8, `-0.7%` Era 9, `+1.8%` Era 10)
- Clean production build (`npm run clean && npm run build`):
  - `dist/` files: **42**
  - `dist/` total bytes: **2,640,606 B** (`+5,204 B` vs P9.2 baseline `2,635,402 B`)
  - Audio files in `dist/`: **0**
  - `dist/manifest.json`: `version: "1.0.0"`, `version_name: "1.0.0-beta.2"`
  - Permissions (unchanged, **5**): `["storage","alarms","notifications","declarativeNetRequest","offscreen"]`
  - Storage schema (unchanged): `v14 / civ v9`
  - `AMBIENCE_KINDS` (unchanged): 8 kinds

## 4. New P10.1 Test Matrix (20 tests, 20 pass)
| File | Coverage | Result |
| --- | --- | --- |
| `__tests__/core/blockedReturnP101.test.ts` (7) | Constants, base URL, round-trip complex URLs, double `?u=` (first marker), Unicode, rejection of non-`http(s)` / nested `blocked.html` / wrong ext ID / control chars / whitespace, `MAX_RETURN_URL_LENGTH = 8192`, hostname-only helper | 7/7 pass |
| `__tests__/background/blockingAutoReturnP101.test.ts` (9) | DNR `regexSubstitution` & condition metadata, legacy `extensionPath` without ID / flag off, fallback on `updateDynamicRules` throw, `redirectAlreadyOpenBlockedTabs` with `?u=`, `restoreBlockedTabs` valid/skip/idempotent, stagger + 50-tab cap + partial failure survival, mid-pass cancel on new blocking intent, strict `clearBlockingRules` → `restoreBlockedTabs` order, `SessionCoordinator` integration (pause/resume/abandon/complete/Pomodoro break↔focus/startup no-session) | 9/9 pass |
| `__tests__/ui/blockedPageP101.test.ts` (4) | EN/VI hostname-only display & hidden when missing/invalid, XSS payload rendered via `textContent` only (empty `innerHTML`), EN/VI key parity + 5 manifest permissions + schema `v14/civ v9` + `AMBIENCE_KINDS` guards, privacy-safe diagnostics (enum & counts only, zero URLs) | 4/4 pass |

## 5. Known Limitations (§2.6)
- Without `tabs` / `history` permissions, returning to a page originally loaded via `POST` or carrying in-memory SPA state reloads it as a fresh `GET` to the captured URL.
- URLs exceeding `8192` characters omit `?u=` and stay on `blocked.html` (counted in `skipped`).
- Restoration is capped at `50` tabs per pass with a `120ms` stagger between navigations.
- Pre-P10.1 `blocked.html` tabs opened without `?u=` remain on `blocked.html` and are not navigated.
- **Real-Chrome verification note:** Chromium's live `declarativeNetRequest` `regexSubstitution` redirect to `chrome-extension://<id>/blocked.html?u=\0` cannot be exercised inside this headless container. OpenCode should run **`docs/QA_BLOCKED_TAB_RETURN.md` Case 1** in Chrome for Testing to confirm `redirectMode: regex_substitution` (or verify clean fallback to `extension_path` if Chromium rejects it).
