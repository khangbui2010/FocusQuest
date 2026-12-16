PHASE 8.13 — Stopwatch Sleep Mode & ErrorBoundary

> **Tóm tắt:** Hoàn tất **P8.13**: cài đặt **Stopwatch "Sleep Mode"** (`STOPWATCH_AWAY_TOLERANCE_MIN = 120` phút dựa trên `chrome.alarms` heartbeat `1` phút, tự `PAUSED` với `autoPause.reason = 'SLEEP_GAP'`, gỡ DNR, đóng băng đồng hồ/`skyClock`/`jobProjection`, đồng bộ `lastCheckpointAt`/`lastHeartbeatAt` khi finish, banner EN/VI Tiếp tục/Kết thúc ngay & quy tắc trong `RewardHelpModal`) và bổ sung React **`ErrorBoundary`** (`src/ui/components/ErrorBoundary.tsx`) bọc `<App />` (`src/main.tsx`) và cô lập `<CivilizationScreen />` (`src/App.tsx`). **`0`** thay đổi con số kinh tế, Countdown/Pomodoro, `dailyStats` theo ngày kết thúc, quy tắc pause tay 5 phút (`AUD-006`), rollback guard (`AUD-008`), DNR rules, danh sách nhạc, vòng đời dân `P6.12`, schema `v14 / fq_civilization v9`, hay `public/manifest.json` (`0` xin thêm quyền `chrome.idle`).

---

## Chặng 0 — Mốc Bắt Đầu vs Mốc Cuối

| Cổng kiểm tra | Mốc đầu (Sau P8.12) | Mốc cuối (Sau P8.13) |
|---|---|---|
| **Typecheck & Lint (`npm run lint`)** | `PASS` (`0` lỗi `tsc --noEmit`) | **`PASS` (`0` lỗi `tsc --noEmit`)** |
| **Automated Tests (`npm test`)** | `1,103 / 1,103 PASS` (`199` tệp, `1,099` tĩnh) | **`1,114 / 1,114 PASS` (`201` tệp, `1,110` tĩnh, `+11` ca)** |
| **Timezone Test (`TZ=Pacific/Honolulu npm test`)** | `1,103 / 1,103 PASS` | **`1,114 / 1,114 PASS` (`0 FAIL`)** |
| **Pacing (`npx tsx scripts/simulatePacing.ts`)** | `10/10` Era `+0.0%` (`RetireDip = 0%`) | **`10/10` Era `+0.0%` (`RetireDip = 0%`)** |
| **QA Build (`VITE_ERA_ADVANCE=true npm run build`)** | `PASS` | **`PASS`** |
| **Production Build (`npm run clean && npm run build`)** | `34` tệp / `2,177,324 B` (`ERA_ADVANCE_ENABLED=false`) | **`34` tệp / `2,192,196 B` (`ERA_ADVANCE_ENABLED=false`, `0` rò rỉ)** |
| **Schema, ErrorCodes & i18n** | `v14 / civ v9` · `166` codes · `1,442` khóa EN/VI | **`v14 / civ v9` · `166` codes · `1,454` khóa EN/VI (`100%` parity, `+12` khóa)** |

---

## A0 — Bằng Chứng Heartbeat & Trần Hệ Số `M(T)`

- **Nguồn heartbeat trong SW (`src/background/index.ts:184-186`, `src/core/timer/stopwatchSleep.ts:13-19`):**
  - `ALARM_NAMES.HEARTBEAT = 'FQ_ALARM_HEARTBEAT'`, đăng ký đồng bộ ở top-level `alarmsAdapter.onAlarm` với `periodInMinutes: 1` (`STOPWATCH_HEARTBEAT_PERIOD_MIN = 1`), chạy tại Service Worker ngay cả khi popup đóng và gọi `sessionCoordinator.processHeartbeat()`.
  - Ngưỡng phân biệt ngủ/treo máy thật vs Chrome throttle nhẹ là `STOPWATCH_HEARTBEAT_GAP_THRESHOLD_MS = 3 * 60_000`. Không thêm quyền `"idle"` (`public/manifest.json` giữ nguyên `5` quyền gốc).
- **Hệ số `M(T)` (`src/core/reward/multiplierRules.ts`):** Bão hòa sẵn ở mức tối đa **`×2.5`** từ mốc `>= 180` phút (`5..29m: ×1.0`, `30..59m: ×1.2`, `60..89m: ×1.4`, `90..119m: ×1.6`, `120..149m: ×1.8`, `150..179m: ×2.0`, `>= 180m: ×2.5`), giữ nguyên không đổi.

---

## A1–A4 — Stopwatch "Sleep Mode" (`AUD-031`, S1 — Đã sửa)

- **Quy tắc thuần (`src/core/timer/stopwatchSleep.ts`):** Xuất `STOPWATCH_AWAY_TOLERANCE_MIN = 120`, `STOPWATCH_AWAY_TOLERANCE_MS = 120 * 60_000`, và `evaluateRunningStopwatchGap(session, nowMs)`:
  - Nếu `gapMs < 0` (lùi đồng hồ): trả `action: 'NONE'`, không kích hoạt Sleep Mode và không trừ thời gian tích lũy (`AUD-008`).
  - Nếu `0 <= gapMs <= 120m` (kể cả đúng `120m`, hay ngồi học `3h+` với heartbeat `1m`): trả `action: 'CREDIT_GAP'`, giữ phiên `RUNNING` liền mạch và không hiện thông báo thừa.
  - Nếu `gapMs > 120m` (`121m`, `9h` ngủ, nhảy `+1 ngày`): trả `action: 'AUTO_PAUSE'` với `pausedAtMs = anchorHeartbeatAt + 120m`, `creditedGapMinutes = 120`.
- **Xử lý ở Background & Preview (`src/background/sessionCoordinator.ts`, `src/ui/services/extensionClient.ts`, `src/types/session.ts`):**
  - Đính chuẩn qua mọi entrypoint: `processHeartbeat`, `reconcileActiveSession`, `handleLifecycleEvent`, `getFullState`, `pauseSession`, và `finishStopwatch`.
  - Khi vượt `120m`: đặt `status = 'PAUSED'`, `currentPauseStartedAt = pausedAtMs`, `pauseExpiresAt = null`, `autoPause = { reason: 'SLEEP_GAP', pausedAtMs, creditedGapMinutes, awayMinutes, detectedAtMs }`, **giữ nguyên `pauseCount`**, gỡ DNR ngay (`syncBlocking(false, null)`), đặt badge `PAUSE`, và khóa không chạy auto-resume 5 phút khi đang `SLEEP_GAP`.
  - **Lỗi phát hiện & đã vá khi kết thúc phiên lúc `SLEEP_GAP` (`sessionCoordinator.ts:1335-1337`, `extensionClient.ts:1929-1931`):** `finishStopwatch()` trước đây không cập nhật `lastCheckpointAt = now` và `lastHeartbeatAt`, khiến `toQuestOutcomeDelta()` (`src/core/quests/questEngine.ts`) cộng dồn `(completedAt - lastCheckpointAt)` lần nữa lên trên `accumulatedFocusMs` — vừa làm sai `v3Migration.test.ts` vừa có nguy cơ lọt giờ ngủ `9h` vào Quests & Civilization. Đã đồng bộ `accumulatedFocusMs`, `lastHeartbeatAt`, và `lastCheckpointAt: now` ở cả SW và Web Preview Simulator.
- **Đóng băng đồng hồ & Hiệu ứng UI (`src/core/timer/timeCalculator.ts`, `src/core/visuals/skyClock.ts`, `src/ui/components/civilization/jobProjection.ts`):**
  - `TimeCalculator.calculateElapsedTime({ ..., uncappedPause })` & `getFrozenSessionFocusMinutes`: khi `autoPause?.reason === 'SLEEP_GAP'`, bỏ trần pause 5 phút để không tính ngược thời gian ngủ thành focus và `isAutoResumeDue = false`.
  - `skyClock` và `computeLiveSessionElapsedFocusSeconds` dùng `currentPauseStartedAt` nên chu kỳ ngày/đêm và đồng hồ job xây dựng đứng yên suốt thời gian `SLEEP_GAP`.
- **Giao diện Banner & Hướng dẫn (`src/ui/components/TimerView.tsx`, `src/ui/components/RewardHelpModal.tsx`, `src/i18n/locales/{en,vi}.ts`):**
  - Khi `isPaused && session.autoPause?.reason === 'SLEEP_GAP'`, `TimerView` hiển thị banner `data-testid="stopwatch-sleep-pause-banner"` (`role="status"`, EN/VI) cùng 2 nút `sleep-pause-resume-btn` (Tiếp tục) và `sleep-pause-finish-btn` (Kết thúc ngay), đồng thời ẩn bộ đếm auto-resume 5 phút.
  - `RewardHelpModal` Mục 5 bổ sung quy tắc `help.settlementStopwatchSleepRule` nội suy động `{tolerance}` (`120` phút).

### Bảng So Sánh Coins / XP Trước vs Sau P8.13 (Stopwatch)

| Kịch bản kiểm chứng | Trước P8.13 | Sau P8.13 | Ghi chú |
|---|---|---|---|
| **Vắng `90m` từ lúc Start (`<= 120m`)** | `90m` → `144C / 432XP` | **`90m` → `144C / 432XP`** | Giữ `RUNNING` liền mạch, không banner |
| **`10m` tập trung + `121m` ngủ (`> 120m`)** | `131m` → `235.8C / 707.4XP` | **`130m` → `234C / 702XP`** | Tự `PAUSED` (`SLEEP_GAP`) tại `10m + 120m`, gỡ DNR |
| **Ngủ `9h` (`540m`) qua đêm từ lúc Start** | `540m` → `1,350C / 4,050XP` | **`120m` → `216C / 648XP`** | Coins/XP, `DailyStats`, Quests & Civ chỉ nhận `120m` |
| **Nhảy đồng hồ `+1 ngày` (`1,440m`)** | `1,440m` → `3,600C / 10,800XP` | **`120m` → `216C / 648XP`** | Chặn bùng nổ phần thưởng khi nhảy clock |
| **Làm việc liên tục `3h` (`180m`, có heartbeat `1m`)** | `180m` → `450C / 1,350XP` | **`180m` → `450C / 1,350XP`** | Heartbeat `1m` giữ `RUNNING`, đạt đủ `×2.5` |

---

## Phần B — React `ErrorBoundary` (`AUD-030`, S3 — Đã sửa)

- **Thành phần mới (`src/ui/components/ErrorBoundary.tsx`):** Class component triển khai `getDerivedStateFromError`, `componentDidCatch` (`console.error` theo `scope`), hỗ trợ `scope: 'app' | 'section'`, nút khôi phục/tải lại (`handleRecover`: gọi `onReset` hoặc `window.location.reload()` cho `scope="app"`), hiển thị EN/VI (`detectDefaultLocale` + prop `locale`), **`0`** ghi storage và **`0`** liên kết ngoài.
- **Vị trí gắn:**
  - `src/main.tsx`: bọc ngoài `<App />` với `<ErrorBoundary scope="app">` (`data-testid="error-boundary-app"`).
  - `src/App.tsx`: bọc quanh `<CivilizationScreen />` với `<ErrorBoundary scope="section" locale={locale}>` (`data-testid="error-boundary-section"`), giữ nguyên `Header` và `Navbar` hoạt động bình thường để chuyển tab nếu tab Bản đồ gặp lỗi render.

---

## Kiểm Thử, Đồng Bộ Tài Liệu & Xoay Vòng Báo Cáo

- **Kiểm thử mới (`+11` ca, `+2` tệp mới, không thay đổi logic bài cũ):**
  - `__tests__/background/stopwatchSleepModeP813.test.ts` (`7` ca): ngưỡng `90m`/`120m`/`121m`/`540m`/`+1 ngày`, `Resume` & `Finish` trực tiếp từ `SLEEP_GAP` (kiểm tra cả `toQuestOutcomeDelta`, `DailyStats`, `calculateCompletedLifetimeFocusMinutes`), làm việc `3h` heartbeat `1m`, lùi đồng hồ `-30m`, giữ nguyên quy tắc Countdown/Pomodoro & manual pause 5m.
  - `__tests__/ui/sleepModeAndErrorBoundaryP813.test.ts` (`4` ca): banner `SLEEP_GAP` EN/VI + ẩn đếm ngược 5m + giữ im `<= 120m`, `RewardHelpModal` Mục 5, `ErrorBoundary` EN/VI + `handleRecover` + cô lập `Header`/`Navbar` khi Bản đồ lỗi, guard chất lượng không `any`/`@ts-ignore`/storage/URL ngoài.
- **Xoay vòng báo cáo (`docs/WORKFLOW.md`):** Chuyển `docs/reports/report_p8_6_bronze.md` → `docs/reports_archive/report_p8_6_bronze.md` (`#93`), lưu báo cáo `P8.12` tại `docs/reports/report_p8_12_audit_followup.md`, giữ đúng **`6`** tệp trong `docs/reports/` + duy nhất `/respond.md` (`P8.13`) ở gốc.
- **Tài liệu đã cập nhật đồng bộ:** `docs/AUDIT_P8_11.md` (`AUD-030` → Đã sửa ở `P8.13`, thêm `AUD-031` S1 Đã sửa, cập nhật Phụ lục B5 `201` tệp), `docs/OPEN_ITEMS.md`, `docs/QA_ERA_ADVANCE.md` (`Ca 20` + thêm **`Ca 28–29`**), `PROJECT_STATUS.md`, `docs/ROADMAP.md`, `docs/MILESTONE_DIGEST.md`, `docs/test_inventory.md`, `docs/reports_archive/INDEX.md`, `README.md`.

---

## Hướng Dẫn Chủ Dự Án Kiểm Thử Thủ Công Trên Chrome (Ca 28–29)

1. Mở [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) phần cuối (**Ca 28 & Ca 29**) sau khi nạp lại thư mục `dist/` (`Load unpacked`).
2. **Ca 28 (Stopwatch Sleep Mode 120m):** Bật phiên Stopwatch với allowlist (vd `wikipedia.org`), xác nhận alarm `FQ_ALARM_HEARTBEAT` (`1m`) trong SW DevTools; chỉnh `lastHeartbeatAt` lùi `90m` (không hiện banner, DNR vẫn chặn), sau đó chỉnh lùi `121m`/`540m` → xác nhận tự chuyển `PAUSED` (`SLEEP_GAP`), banner EN/VI xuất hiện, DNR tắt, đóng mở popup vẫn giữ nguyên banner, bấm **Tiếp tục** bật lại DNR và bấm **Kết thúc ngay** chỉ cộng tối đa phần trước Sleep.
3. **Ca 29 (`ErrorBoundary`):** Thử kích hoạt lỗi render trong một view con ở tab Bản đồ (hoặc bản dev) → xác nhận hiện khung fallback `error-boundary-section` theo ngôn ngữ EN/VI, `Header` và `Navbar` vẫn bấm chuyển tab bình thường, và nút **Thử lại** khôi phục sạch.
