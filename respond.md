PHASE 10.1 — Blocked-tab auto-return on unblock

Detailed report: `docs/reports/report_p10_1_blocked_tab_return.md`
Real-Chrome QA plan: `docs/QA_BLOCKED_TAB_RETURN.md`

## What Changed
- Added pure URL helper module `src/core/blocking/blockedReturn.ts` carrying original `http://`/`https://` URLs verbatim in `blocked.html?u=<originalUrl>` (no `URLSearchParams`, first `?u=` marker, max length `8192`, strict rejection of non-`http(s)` / nested `blocked.html` / wrong extension ID / control chars).
- Updated `BlockingCoordinator` (`src/background/blockingCoordinator.ts`, `src/chrome/dnrAdapter.ts`, `src/background/index.ts`) to use DNR `regexSubstitution` (`chrome-extension://<id>/blocked.html?u=\0`) with immediate fallback to legacy `extensionPath` if `updateDynamicRules` throws; JS redirects also append `?u=`.
- On every unblock transition (`isWebsiteBlockingActive(session) === false`: `COMPLETED`, `ABANDONED`, `INTERRUPTED`, `IDLE`, `PAUSED`, Pomodoro `BREAK`, and startup recovery with no session), `syncBlocking(false, null)` strictly runs **`clearBlockingRules` → `restoreBlockedTabs`** (`120ms` stagger, `50`-tab cap, partial-failure safe, idempotent, cancels mid-pass on new blocking intent).
- Updated `public/blocked.html` & `src/blocked/blocked.ts` to show only the attempted `hostname` via `textContent` under the badge (`blocked.attemptedHost`, EN/VI parity), and added privacy-safe `blocking:` counts/enum (zero URLs/hostnames) to `errorRingBuffer.ts` diagnostics via `GET_BLOCKING_DIAGNOSTICS`.
- Updated `ARCHITECTURE.md` §4 and added `docs/QA_BLOCKED_TAB_RETURN.md` (8 real-Chrome QA cases).

## Verification
- `compile_applet` / `lint_applet` (`tsc --noEmit`): **Pass, 0 errors**
- `npm test`: **1,320 / 1,320 pass, 0 fail** (includes 20 new P10.1 tests)
- `npx tsx scripts/simulatePacing.ts`: **ALL 10 TRANSITIONS WITHIN TOLERANCE: PASS** (`+0.0%` Era 1–8)
- `npm run clean && npm run build`: **42 files / 2,640,606 B**, **0 audio files**
- `dist/manifest.json`: `version: "1.0.0"`, `version_name: "1.0.0-beta.2"`, **5 permissions unchanged** (`["storage","alarms","notifications","declarativeNetRequest","offscreen"]`); schema unchanged (`v14 / civ v9`).

## New P10.1 Test Files
| File | Tests | Result |
| --- | --- | --- |
| `__tests__/core/blockedReturnP101.test.ts` | 7 | Pass |
| `__tests__/background/blockingAutoReturnP101.test.ts` | 9 | Pass |
| `__tests__/ui/blockedPageP101.test.ts` | 4 | Pass |

## Known Limitations & Real-Chrome Check
- `POST` submissions and in-memory SPA state reload as a fresh `GET`; URLs `> 8192` chars stay on `blocked.html` (`skipped`); cap is `50` tabs/pass; pre-P10.1 `blocked.html` tabs without `?u=` stay put.
- **Not verifiable in this container:** live Chromium `declarativeNetRequest` `regexSubstitution` redirect to `chrome-extension://<id>/blocked.html?u=\0`. Please run **`docs/QA_BLOCKED_TAB_RETURN.md` Case 1** in Chrome for Testing to confirm `redirectMode: regex_substitution` (or clean fallback to `extension_path`).
