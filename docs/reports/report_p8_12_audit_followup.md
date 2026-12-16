PHASE 8.12 — Audit follow-up

> **Tóm tắt:** Hoàn tất hậu kiểm **P8.11** qua **Phần A** (`A1`: allowlist `localhost`, `A2`: giữ miễn 9 scheme bảo vệ & redirect top-level `data:` khi đang Focus) và **Phần B** (`B1–B6`: giải trình chunk `dist/`, vá lỗi suy luận `v14` khi hỏng `fq_schema_version`, vá bypass `\`/`lastIndexOf('@')` trong `normalizeHostname`, kiểm chứng `6` kịch bản nhảy đồng hồ/ngủ SW, bổ sung Phụ lục phạm vi vào `docs/AUDIT_P8_11.md` và `Ca 19–27` vào `docs/QA_ERA_ADVANCE.md`). **`0`** thay đổi cân bằng kinh tế, sprite, vòng đời dân `P6.12`, Era 7–11 hay schema `v14 / fq_civilization v9`.

---

## Chặng 0 — Mốc Bắt Đầu vs Mốc Cuối

| Cổng kiểm tra | Mốc đầu (Sau P8.11) | Mốc cuối (Sau P8.12) |
|---|---|---|
| **Typecheck & Lint (`npm run lint`)** | `PASS` (`0` lỗi `tsc --noEmit`) | **`PASS` (`0` lỗi `tsc --noEmit`)** |
| **Automated Tests (`npm test`)** | `1,088 / 1,088 PASS` (`197` tệp, `1,084` tĩnh) | **`1,103 / 1,103 PASS` (`199` tệp, `1,099` tĩnh, `+15` ca)** |
| **Timezone Test (`TZ=Pacific/Honolulu npm test`)** | `1,088 / 1,088 PASS` | **`1,103 / 1,103 PASS` (`0 FAIL`)** |
| **Pacing (`npx tsx scripts/simulatePacing.ts`)** | `10/10` Era `+0.0%` (`RetireDip = 0%`) | **`10/10` Era `+0.0%` (`RetireDip = 0%`)** |
| **QA Build (`VITE_ERA_ADVANCE=true npm run build`)** | `PASS` | **`PASS`** |
| **Production Build (`npm run clean && npm run build`)** | `34` tệp / `2,175,205 B` (`ERA_ADVANCE_ENABLED=false`) | **`34` tệp / `2,177,324 B` (`ERA_ADVANCE_ENABLED=false`, `0` rò rỉ)** |
| **Schema & i18n** | `v14 / civ v9` · `1,442` khóa EN/VI | **`v14 / civ v9` · `1,442` khóa EN/VI (`100%` parity)** |

---

## A1 — Cho Phép `localhost` Trong Allowlist (`src/core/profiles/domainNormalizer.ts`)

- **Thay đổi:** `DomainNormalizer.validateAllowlistPattern` giữ quy tắc yêu cầu dấu chấm (`.`) cho tên miền thường, đồng thời mở ngoại lệ duy nhất cho từ khóa `localhost` (chuẩn hóa chữ thường/bỏ scheme, cổng, đường dẫn như `LocalHost` hoặc `http://localhost:5173` → `localhost`). Mọi tên không có dấu chấm khác (như `intranet`, `myserver`, `foo`) tiếp tục bị từ chối.
- **Hành vi khớp đã kiểm chứng:**
  - `http://localhost:5173`, `http://localhost:3000/`, `https://localhost/app` **khớp** mẫu `localhost` (bỏ qua cổng).
  - **Không** tự khớp chéo với `127.0.0.1` hay `[::1]` (phải thêm tường minh nếu muốn cho phép IP loopback).
  - **Không** khớp các chuỗi đánh lừa `localhost.evil.com`, `evil-localhost`, hay `my.localhost` (trừ khi wildcard/subdomain khớp chính xác `.localhost`).
- **Kiểm thử hồi quy (`+2` ca):** `__tests__/core/domainNormalizer.test.ts` (validate ngoại lệ `localhost` + không khớp chéo `127.0.0.1`/`[::1]`/lookalike) và `__tests__/background/blockingCoordinator.test.ts` (luồng DNR `excludedRequestDomains: ['localhost']` + redirect `127.0.0.1`).

---

## A2 — Giữ Miễn 9 Scheme Bảo Vệ & Redirect Top-Level `data:` (`src/background/blockingCoordinator.ts`)

- **Danh sách `9` scheme được giữ miễn (xuất `EXEMPT_URL_SCHEMES`, không phân biệt hoa/thường):**
  1. `file:`
  2. `view-source:`
  3. `devtools:`
  4. `chrome-search:`
  5. `chrome:`
  6. `chrome-extension:`
  7. `about:`
  8. `edge:`
  9. `blob:`
- **Top-level `data:` (`isTopLevelDataUrl`):** Cả `handleTabUpdate` lẫn `redirectAlreadyOpenBlockedTabs` chỉ chuyển hướng `data:...` sang `/blocked.html` khi phiên Focus đang chủ động chặn (`RUNNING` trong pha tập trung / `isBlockingRequired === true`). Khi `session === null` (`IDLE`), `PAUSED`, `SHORT_BREAK`, hoặc `LONG_BREAK`, `data:` không bị chặn.
- **Không đổi hành vi lõi:** Quy tắc DNR giữ nguyên `|http*` và `resourceTypes: ['main_frame']`; mọi iframe (`sub_frame`) và trang `http`/`https` thông thường giữ nguyên hành vi trước đây.
- **Kiểm thử hồi quy:** `__tests__/background/blockingCoordinator.test.ts` (`exempts all 9 protected schemes case-insensitively while redirecting top-level data: URLs during active Focus blocking`) và cập nhật `__tests__/background/blockingAndUrlAuditP811.test.ts` (`AUD-013`).

---

## B1 — Giải Trình Kích Thước `dist/` (`33 → 34` Tệp) & Rà Rò Rỉ

- **Nguyên nhân tăng đúng `1` tệp từ `P8.10` (`33` tệp / `2,169,604 B`) sang `P8.11` (`34` tệp / `2,175,205 B`) và `P8.12` (`34` tệp / `2,177,324 B`):**
  - Tệp thứ 34 mới xuất hiện là **`dist/assets/senderGuard-CQ7BUAjq.js` (`236 B`)**.
  - Ở `P8.11` (`AUD-003`), cả 2 entrypoint `dist/background.js` và `dist/offscreen.js` đều import `isTrustedExtensionSender` từ `src/chrome/senderGuard.ts`, nên Vite/Rollup tự động tách thành một shared asset chunk thay vì nhân đôi mã ở hai bundle.
- **Đối soát sạch toàn bộ `34` tệp trong `dist/` sau bản build cuối `npm run clean && npm run build`:**
  - `0` tệp `.map` / `sourceMappingURL`, `0` tệp thuộc `art_src/` hoặc `exports/sprites/`, `0` chuỗi `GOD_MODE`, `DEV_SET_ERA`, `bolt.new`, hoặc `import.meta.env.DEV` chưa được thay thế; `ERA_ADVANCE_ENABLED = false`.

---

## B2 — Phục Hồi `fq_schema_version` Hỏng/Thiếu Trên Save `v14` (`AUD-028`, `S0`)

- **Phát hiện (`AUD-028`, mức `S0` — Đã sửa ngay):** Bản vá `AUD-009` ở `P8.11` đặt `currentVersion = 0` khi `fq_schema_version` không phải số nguyên `>= 0`; nếu một save **`v14`** hợp lệ bị mất hoặc hỏng `fq_schema_version` (`"corrupt"`, `NaN`, `-3`, `1.5`, `[14]`, `"14"`, `null`, `""`, hoặc bị xóa), `MigrationRunner` chạy lại từ `v1..v8` và có nguy cơ làm sai lệch/tái khởi tạo dữ liệu hiện có.
- **Bản sửa (`src/storage/migrations/migrationRunner.ts`):** Bổ sung `inferSchemaVersionFromStorage(storage)` suy luận phiên bản thực tế từ `fq_civilization.schemaVersion` kết hợp các dấu hiệu cấu trúc (`elderTriggeredEras`, `buffExpiresAtFocusMinutes`, `paths[].conn`, `inventory`, `recruitedHistory`, `line_*`, `fq_awards`, `fq_quests`) mà **không** tăng `CURRENT_SCHEMA_VERSION = 14`.
- **Kiểm chứng (`__tests__/storage/corruptSchemaMarkerB2P812.test.ts` — `+2` ca):**
  1. Thử cả `9` dạng hỏng/thiếu `fq_schema_version` trên bộ save `v14` đầy đủ (`validateCivilizationState === true`, gồm Dwelling Lv.32, Council Lv.5, Stone + Renaissance villagers, Founder lifecycle, Rail paths, Inventory, Economy, Profiles, DailyStats, Quests + Streak, Awards, Music, Settings): **`100%` deepStrictEqual** nguyên bản trên toàn bộ khóa và tự phục hồi `fq_schema_version = 14`.
  2. Thử save **`v13` thật (`schemaVersion: 8`)** với `fq_schema_version: "corrupt"`: suy đúng `previousVersion = 13` và nâng cấp sạch `13 → 14` (`validateCivilizationState === true`, bảo toàn toàn bộ công trình, dân và Đường ray).

---

## B3 — Đối Soát `normalizeHostname` Nhập Vào vs Khớp URL & Lỗ Hổng `\` / `@` (`AUD-029`, `S1`)

- **Đối soát 2 chiều (`validateAllowlistPattern` / `normalizePattern` khi lưu vs `isUrlAllowed` / `toDnrDomains` khi khớp):** Hai chiều dùng chung `DomainNormalizer.normalizeHostname`.
  - Các mẫu cũ lưu nguyên trạng trước đây (`WIKIPEDIA.ORG`, `www.wikipedia.org`, `https://WWW.GITHUB.COM:8443/org/`, `münchen.de` Unicode thô, `user:pass@domain.com/`) đều khớp chính xác tên miền chuẩn hóa (`wikipedia.org`, `www.wikipedia.org` khóa đúng subdomain `www.` không mở rộng oan sang `en.wikipedia.org`, `github.com`, `xn--mnchen-3ya.de`, `domain.com`) và nạp sạch vào `excludedRequestDomains` của DNR.
- **Phát hiện mới & Sửa ngay (`AUD-029`, mức `S1`):** Chrome/WHATWG xử lý ký tự backslash `\` trong `http://` / `https://` như dấu phân cách đường dẫn. Trước đây `normalizeHostname` chỉ tách `[/?#]` mà bỏ qua `\`, và dùng `indexOf('@')` thay vì `lastIndexOf('@')`, khiến URL `https://evil.com\@wikipedia.org` (trình duyệt thật truy cập `evil.com`) bị cắt nhầm thành `wikipedia.org` và vượt chặn. Đã sửa thành `clean.search(/[/?#\\]/)` và `clean.lastIndexOf('@')` tại `src/core/profiles/domainNormalizer.ts:41,48`.
- **Kiểm thử hồi quy (`+3` ca):** `__tests__/core/domainNormalizer.test.ts` (`+2` ca B3) và `__tests__/background/blockingCoordinator.test.ts` (`+1` ca B3).

---

## B4 — Kiểm Chứng `6` Kịch Bản Sleep / Nhảy Đồng Hồ / DST / Midnight / SW Wake (`__tests__/background/clockJumpAndSleepB4P812.test.ts` — `+6` Ca)

Không đổi bất kỳ công thức hay con số kinh tế nào; toàn bộ 6 kịch bản `(a)–(f)` được chạy trực tiếp trên `SessionCoordinator` + `QuestCoordinator` + `StatsAggregator`:

| Kịch bản | Countdown (`25m` / `30m`) | Stopwatch (`10m` nền) | Pomodoro (`25m F / 5m B`) |
|---|---|---|---|
| **(a) Sleep / Nhảy `+2h` (`+120m`)** | Chốt cứng **`25m`** → `COMPLETED`, **`37.5C / 125XP`**. | Tính theo wall-clock thành **`130m` (`1.8x`)** → **`234C / 702XP`** *(thiết kế không giới hạn trần sleep)*. | Tiến tối đa **đúng `1` pha** (`25m` FOCUS → `SHORT_BREAK`, gỡ DNR); nếu kết thúc Pomodoro Stopwatch thẳng từ FOCUS sau `+2h` cũng chỉ cộng `1` interval (`25m`, `25C / 75XP`). |
| **(b) Nhảy `+1 ngày` (`+1,440m`)** | Chốt cứng **`30m`**, **`54C / 180XP`** ghi vào `dateKey` ngày mới. | Tính thành **`1,440m` (`2.5x`)** → **`3,600C / 10,800XP`** *(rủi ro thiết kế nếu quên tắt khi máy mở — đề xuất chỉ báo cáo cân nhắc trần/idle sau QA)*. | Tiến tối đa **đúng `1` pha (`25m`)**. |
| **(c) Lùi `-30m` rồi hồi `+30m`** | Kẹp `Math.max(startedAt, now)` = `0m` (không âm), hoàn thành chuẩn khi đồng hồ phục hồi. | Giữ `lastCheckpointAt`/`lastHeartbeatAt` đơn điệu (`AUD-008`): tổng thời gian giữ nguyên **`10m`** (**`10C / 30XP`**, `0` cộng đúp). | Không lùi mốc bắt đầu, chuyển pha chuẩn sau khi phục hồi. |
| **(d) DST / Đổi múi giờ** | Đo bằng UTC epoch ms (`23h` ngày spring-forward NY vẫn chạy đủ `25` phút thực; `getResetCountdown` trả `23h` về `00:00` hôm sau). | Đo bằng UTC epoch ms, không bị sai lệch bởi đổi giờ mùa hè. | `rolloverQuestState` có `nowMs >= lastSettledTimestamp` và `updateStreakForCompletedDate` chặn `gapDays < 0` nên an toàn khi lệch ngày địa phương. |
| **(e) Rollover `23:55 → 00:05` (CN → T2)** | **`100%`** phút tập trung (`10m`), Coins/XP, Streak (`1 → 2` ngày) và Daily/Weekly Quest được rollover sang **ngày kết thúc (Thứ Hai `00:05`)** trước khi cộng thưởng. | Tương tự: quy về ngày kết thúc `getLocalDateKey(now)`. | Tương tự: ghi vào ngày hoàn tất interval/phiên. |
| **(f) SW Kill & Wake sau `3h` (Chrome đang mở)** | `marker === session.id` kích hoạt `reconcileActiveSession` (không phạt `INTERRUPTED`) → hoàn thành đủ `25m` (`37.5C / 125XP`). | Vẫn giữ `RUNNING` và quy tắc DNR; bấm Finish ghi `180m` (`450C / 1,350XP`). | `FOCUS` quá hạn chuyển sang `SHORT_BREAK` & gỡ DNR ngay (`0` redirect tab mở). |

---

## B5 — Phụ Lục Phạm Vi & Giới Hạn Trong `docs/AUDIT_P8_11.md`

Đã bổ sung mục **`Phụ lục — Phạm vi và giới hạn (P8.12 / B5)`** cuối [`docs/AUDIT_P8_11.md`](./docs/AUDIT_P8_11.md), bao gồm đủ 4 tiểu mục theo yêu cầu:
1. **Vùng chưa rà / chưa chạy trực tiếp:** Chạy thật trên Google Chrome MV3, bài test DOM tương tác React (hiện test UI qua SSR + logic thuần), và fetch mạng thật tới `tracks.json`/MP3.
2. **Giới hạn mock vs Chrome thật:** Nêu rõ khác biệt `MemoryStorageAdapter` vs `QUOTA_BYTES`, `MockAlarmsAdapter` vs trễ alarm khi SW ngủ đông, và khác biệt **`public/manifest.json` không xin quyền `"tabs"`** (`host_permissions` chỉ đọc `tab.url` cho `http`/`https`, còn `data:`/`chrome://` trên Chrome thật có thể trả `tab.url === undefined` cho API query).
3. **Đề xuất xử lý:** Cho cả `6` mục `Chỉ báo cáo` ban đầu (`AUD-005`, `AUD-015` *đã xong ở A1*, `AUD-017`, `AUD-021`, `AUD-024`, `AUD-027`) cùng `AUD-030` mới.
4. **Kiểm tra chi tiết có bằng chứng:**
   - `public/manifest.json`: `5` quyền dùng thật `100%` (`storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen`), `0` quyền thừa, `host_permissions` `http://*/*` + `https://*/*`, CSP mặc định nghiêm ngặt.
   - Rà **`27` tệp** `src/` dùng `useEffect` / `setInterval` / `setTimeout` / `requestAnimationFrame` / `ResizeObserver` / `addEventListener` / `Audio`: **`0` leak**, mọi subscription đều có cleanup; phát hiện **`AUD-030` (`S3` Chỉ báo cáo)**: `src/main.tsx` chưa bọc `<App />` bằng React `ErrorBoundary`.
   - Thống kê chính xác **`199` tệp** `__tests__/`: **`156` hành vi thuần (`78.4%`)**, **`41` lai (`20.6%`)**, **`2` tĩnh thuần (`1.0%`)**; nhóm lõi (`background/` `45`, `storage/` `20`, `core/` `59`) đạt **`113 / 124` (`91.1%`) hành vi thuần**.
   - `tsconfig.json`: `"target": "ES2022"`, **`"strict"` chưa bật** (`strictNullChecks`, `noImplicitAny`, `noUncheckedIndexedAccess` đang mặc định tắt).

---

## B6 — Danh Sách Kiểm Thử Thủ Công Trên Chrome (`docs/QA_ERA_ADVANCE.md`, `Ca 19–27`)

Đã bổ sung **Phần 8 (`Ca 19–27`)** vào [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) theo đúng cấu trúc `Mục tiêu / Bước thực hiện / Kỳ vọng / [ ] PASS / [ ] FAIL / [ ] SKIP / Ghi chú`, ghi rõ nơi cần dùng **SW DevTools Console**, **OS Date & Time**, hoặc **DevTools tab ngoài**:
- **Ca 19 (`AUD-006`, `AUD-007`):** Finish Stopwatch lúc `PAUSED` không cộng giờ pause; alarm giả lập khi Countdown `PAUSED` không hoàn thành sớm.
- **Ca 20 (`AUD-008` + `B4`):** Lùi/tiến đồng hồ OS, Sleep `+2h` trên Countdown/Stopwatch/Pomodoro, và rollover nửa đêm `23:55 → 00:05`.
- **Ca 21 (`AUD-009` + `AUD-028` / `B2`):** Ghi `"corrupt"` hoặc xóa `fq_schema_version` trong `chrome.storage.local` trên save `v14` → reload SW bảo toàn `100%` dữ liệu.
- **Ca 22 (`AUD-010`):** Hồi phục/rollback sạch khi `alarms.create` hoặc DNR lỗi trong `startSession` (không kẹt `RUNNING` mồ côi).
- **Ca 23 (`AUD-012`, `AUD-029`, `A1`):** `localhost` (`http://localhost:5173`), không khớp `127.0.0.1` / `[::1]` / `localhost.evil.com`, chặn bypass `@` và `\@` (`https://evil.com\@wikipedia.org`).
- **Ca 24 (`AUD-013`, `A2`):** URL giả mạo `chromewebstore.google.com` / `/blocked.html`, giữ `iframe` (`sub_frame`), miễn `9` scheme bảo vệ, chặn top-level `data:` khi Focus và thả khi Pause/Break/Idle.
- **Ca 25 (`AUD-014`):** Pomodoro `FOCUS` hết giờ trong lúc SW ngủ → đánh thức vào thẳng `SHORT_BREAK` không redirect tab mở.
- **Ca 26 (`AUD-016`):** Phòng vệ `NaN` / `Infinity` / `lockedMultiplier <= 0` không hiển thị `NaN` hay nhảy trần `2.5x`.
- **Ca 27 (`AUD-003` — Hồi quy `senderGuard`):** Chạy trọn luồng Popup (`Start/Pause/End`), Offscreen Music (`Play/Pause/Next`), `blocked.html` (nút Quay lại), và chặn `chrome.runtime.sendMessage` từ console trang web ngoài.

---

## Phát Hiện Mới (`AUD-028..AUD-030`) & Kiểm Thử Mới

- **Phát hiện mới ghi vào `docs/AUDIT_P8_11.md`:**
  - `AUD-028` (`S0`, **Đã sửa**): Suy luận schema save `v14` khi `fq_schema_version` bị hỏng/thiếu (`src/storage/migrations/migrationRunner.ts`).
  - `AUD-029` (`S1`, **Đã sửa**): Chặn bypass `\` và nhiều `@` trong `DomainNormalizer.normalizeHostname` (`src/core/profiles/domainNormalizer.ts`).
  - `AUD-030` (`S3`, **Chỉ báo cáo**): Thiếu React `ErrorBoundary` ở `src/main.tsx` / `src/App.tsx`.
  - Cập nhật `AUD-015` → **Đã xử lý ở `P8.12 (A1)`**.
- **Tổng số ca kiểm thử bổ sung (`+15` ca, `+2` tệp mới):**
  - `__tests__/core/domainNormalizer.test.ts` (`+4` ca: A1 `localhost` & B3 legacy/spoof `\`/`@`)
  - `__tests__/background/blockingCoordinator.test.ts` (`+3` ca: A2 `9` schemes/`data:`, A1 DNR `localhost`, B3 legacy DNR normalization)
  - `__tests__/storage/corruptSchemaMarkerB2P812.test.ts` (**tệp mới**, `2` ca: B2 `9` dạng hỏng trên save `v14` + nâng cấp `v13 → v14` khi hỏng marker)
  - `__tests__/background/clockJumpAndSleepB4P812.test.ts` (**tệp mới**, `6` ca: B4 `(a)–(f)`)

---

## Đồng Bộ Tài Liệu Theo `docs/WORKFLOW.md`

- Xoay vòng `/respond.md` (`P8.11`) → `docs/reports/report_p8_11_audit.md`; chuyển báo cáo cũ nhất `docs/reports/report_p7_6_era6.md` → `docs/reports_archive/report_p7_6_era6.md` (`#92` trong `docs/reports_archive/INDEX.md`).
- Giữ đúng **`6`** báo cáo tại `docs/reports/` (`p8_6_bronze`, `p6_12_lifecycle`, `p8_9_credits`, `p8_8_classical`, `p8_10_pre_qa`, `p8_11_audit`) + `/respond.md` (`P8.12`) duy nhất ở gốc.
- Đã cập nhật đồng bộ: `PROJECT_STATUS.md`, `docs/ROADMAP.md`, `docs/MILESTONE_DIGEST.md`, `docs/test_inventory.md`, `docs/OPEN_ITEMS.md`, `docs/AUDIT_P8_11.md`, `docs/QA_ERA_ADVANCE.md`, `docs/reports_archive/INDEX.md`.
