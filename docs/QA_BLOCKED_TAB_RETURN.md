# QA Plan — Blocked Tab Auto-Return (P10.1)

**Target:** Real Chrome / Chrome for Testing (unpacked `dist/`, version `1.0.0-beta.2`, **5 permissions unchanged**).
**Goal:** Verify that tabs redirected to `blocked.html?u=<originalUrl>` automatically return to their original `http://` or `https://` URL whenever blocking becomes inactive (`COMPLETED`, `ABANDONED`, `INTERRUPTED`, `IDLE`, `PAUSED`, Pomodoro `BREAK`), without adding `tabs` or any other new permission.

> **Important container note:** Automated unit/integration tests verify URL parsing, DNR rule generation, fallback logic, ordering, staggering, and `SessionCoordinator` wiring with mocks. Real Chromium `declarativeNetRequest` `regexSubstitution` redirects to `chrome-extension://<id>/blocked.html?u=\0` **must** be verified directly in Chrome for Testing (Case 1 below).

---

## Pre-flight checks (before Case 1)
1. Confirm `dist/manifest.json` keeps exactly 5 permissions: `storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen`, and `host_permissions: ["http://*/*", "https://*/*"]`.
2. Load unpacked `dist/` in `chrome://extensions`, open the Service Worker DevTools console, and copy the extension ID `<EXT_ID>` (for diagnostic checks only — do not save user URLs in reports).
3. Ensure an allowlist profile is configured (e.g. `wikipedia.org` allowed; `example.com` and `httpbin.org` NOT allowed).

---

## Case 1 — Spike: DNR `regexSubstitution` preserves `?u=<originalUrl>` on live navigation
- **Purpose:** Confirm Chromium accepts `regexFilter: '^https?://.+$'` + `regexSubstitution: 'chrome-extension://<EXT_ID>/blocked.html?u=\\0'` with `resourceTypes: ['main_frame']` and does not throw or drop `?u=`.
- **Steps:**
  1. Start a Focus Countdown session (e.g., 5 min) with `wikipedia.org` allowlisted.
  2. Open a new tab and navigate directly to `https://example.com/some/path?foo=1&bar=2#section`.
  3. Inspect the address bar on the blocked page and open Settings → Copy Diagnostics.
- **Expected:**
  - Tab lands on `chrome-extension://<EXT_ID>/blocked.html?u=https://example.com/some/path?foo=1&bar=2#section`.
  - Under the badge on `blocked.html`, the subtle attempted-host line shows `example.com` (hostname only, never the path/query).
  - SW console shows `0` `updateDynamicRules` errors.
  - Diagnostics contains `redirectMode: regex_substitution` (no URLs, no hostnames).
  - **If Chrome rejects the rule or strips `?u=`:** verify diagnostics reports `redirectMode: extension_path` (automatic fallback), the page still blocks cleanly without crashing, and record the exact Chromium error string (no user URLs) for follow-up.

## Case 2 — Open tabs at session start (JS-driven redirect) + restore on session completion
- **Steps:**
  1. Before starting a session, open `https://example.org/?a=1&b=2#top` (not allowlisted) and `https://en.wikipedia.org/wiki/Focus` (allowlisted).
  2. Start a Focus Countdown session.
  3. Wait for completion (or finish via test/short duration).
- **Expected:**
  - On start: `example.org` tab redirects to `blocked.html?u=https://example.org/?a=1&b=2#top`; `wikipedia.org` stays untouched.
  - On completion: DNR rule is removed first, then the blocked tab automatically navigates back to `https://example.org/?a=1&b=2#top` (query & fragment intact).
  - Diagnostics records `lastRestore: restored=1 skipped=0 failed=0`.

## Case 3 — Pause & Resume cycle
- **Steps:**
  1. Start a Focus session with `example.com` and `example.org` blocked onto `blocked.html?u=...`.
  2. Click **Pause**.
  3. Click **Resume**.
- **Expected:**
  - On **Pause**: both tabs automatically return to `example.com` and `example.org`.
  - On **Resume**: DNR re-applies and both tabs are re-redirected to `blocked.html?u=...` again (with `?u=` preserved).

## Case 4 — Pomodoro FOCUS ↔ SHORT_BREAK ↔ FOCUS
- **Steps:**
  1. Start a Pomodoro session (short durations for QA) with at least one blocked tab.
  2. Let `FOCUS` transition to `SHORT_BREAK`.
  3. Let `SHORT_BREAK` transition back to `FOCUS`.
- **Expected:**
  - On entering `SHORT_BREAK`: blocked tab returns to its original URL.
  - During `SHORT_BREAK`: navigating to non-allowlisted sites works normally (0 DNR rules).
  - On returning to `FOCUS`: non-allowlisted tab is re-blocked to `blocked.html?u=...`.

## Case 5 — Give Up / Abandon & Browser Startup recovery
- **Steps:**
  1. Start a Focus session and verify at least one tab is on `blocked.html?u=...`.
  2. Click **Give Up / Abandon** → verify tab returns immediately.
  3. Repeat: start a session with a blocked tab, close/restart Chrome (or reload extension / leave a `blocked.html?u=...` tab open with no active session), then wake the extension.
- **Expected:**
  - After **Abandon** or after recovery with no active session, lingering `blocked.html?u=...` tabs automatically return to their original URLs.

## Case 6 — Complex URLs (Unicode, percent-encoding, double `?u=`, fragment)
- **Steps:**
  1. During Focus, navigate to:
     - `https://example.com/search?u=inner&q=hello%20world#frag`
     - `https://example.com/t%C3%A0i-li%E1%BB%87u?a=1&b=2#mục-3`
  2. Pause the session.
- **Expected:**
  - Tabs return to the exact original URLs with `?u=inner`, `%20`, `#frag`, and percent-encoded UTF-8 preserved (because parsing reads everything after the FIRST `?u=` without `URLSearchParams`).

## Case 7 — Safety & non-`http(s)` / malformed `?u=` rejection
- **Steps:**
  1. While idle, manually open these tabs:
     - `chrome-extension://<EXT_ID>/blocked.html` (no `?u=`)
     - `chrome-extension://<EXT_ID>/blocked.html?u=javascript:alert(1)`
     - `chrome-extension://<EXT_ID>/blocked.html?u=chrome://settings`
     - `chrome-extension://<EXT_ID>/blocked.html?u=chrome-extension://<EXT_ID>/blocked.html?u=https://example.com`
     - `chrome-extension://<EXT_ID>/blocked.html?u=https://a.com/"><script>alert(1)</script>`
  2. Start and immediately Pause a Focus session (triggering restore).
- **Expected:**
  - The first four tabs stay on `blocked.html` (never navigated, `skipped` increments, no JS execution, no redirect loop).
  - The fifth tab shows only hostname `a.com` as plain text (no alert / no injected HTML) and restores safely via `new URL(...).href`.
  - No URLs or hostnames appear anywhere in `chrome.storage.local` or Diagnostics.

## Case 8 — Many tabs stagger & partial failure resilience
- **Steps:**
  1. Open 6–8 non-allowlisted tabs (or more than 50 to test cap if scripted).
  2. Start Focus so all are redirected to `blocked.html?u=...`.
  3. Close one tab immediately after clicking Pause (or pin/close during restore).
- **Expected:**
  - Remaining tabs restore sequentially with a gentle `~120ms` stagger (no tab-storm CPU spike).
  - If a tab disappears mid-pass, the remaining tabs still restore and `failed` increments without aborting the pass.
  - Per-pass cap is `50` tabs.
