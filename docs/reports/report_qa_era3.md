# BÁO CÁO NGHIỆM THU — SỬA 2 LỖI QA SAU ERA-3 (P1/P2) & 2 PHÒNG VỆ (R1/R2)

> **TRẠNG THÁI:** **HOÀN TẤT — CHƯA KIỂM CHỨNG TRÊN CHROME THẬT — `ERA_ADVANCE_ENABLED = false` MẶC ĐỊNH.**
> - **Kiểm định thực tế:** `npm run lint` (`tsc --noEmit`) = **`0` lỗi** · `npm test` = **`870 / 870 PASS`** trên **`141` tệp** (`866` tĩnh + `4` vòng lặp `lifecycleRecovery`, `0` fail, `0` skipped) · `VITE_ERA_ADVANCE=true npm run build` = **PASS** · `npm run clean && npm run build` (`ERA_ADVANCE=false` mặc định) = **PASS** (**`34` tệp / `1,594,288 B`** trong `dist/`).
> - **Bất biến giữ nguyên 100%:** Không thay đổi công thức thưởng (`1.5C/5XP` Countdown, `1.0C/3XP` Stopwatch), giá công trình/đất/dân, thời gian xây, `ERA_ADVANCE_ENABLED = false`, phiên bản schema (`v8` / `civ v3`) hay `BUILDING_CATALOG`.

---

## 1. CHẶNG 0 — TÁI HIỆN ĐỎ (RED) TRƯỚC KHI SỬA

Tạo tệp kiểm thử mới `__tests__/background/qaPostEra3Fixes.test.ts` (`6` ca) và chạy trước khi chỉnh `src/`, xác nhận lỗi tái hiện đúng nguyên nhân:
- **LỖI 1 (P1):** Phiên Countdown 5 phút bị `GIVE_UP_SESSION` sau 2 phút làm `GET_ERA_ADVANCE_STATUS` trả `total_focus_minutes.current = 2` (kỳ vọng `0`) và làm phiên trộn hoàn tất 5m + Give Up 2m thành `7` phút (kỳ vọng `5`), đồng thời mở sai điều kiện đặt `line_dwelling`.
- **LỖI 2 (P2):** Seed `4 line_provisions` (`+127.5%`) + job nâng cấp `300s` (xong job lên `+134.5%`): Countdown 5 phút cộng ví đúng `+17.0625`, nhưng SSR `TimerView` trước khi sửa hiển thị **`+17.59`** và **`+134.5%`**.
- **R2:** `STORAGE_KEYS.CIVILIZATION_BACKUP` chưa tồn tại trước khi sửa.

---

## 2. CHI TIẾT CÁC BẢN VÁ ĐÃ THỰC HIỆN

### LỖI 1 (P1) — Tách phút phiên hoàn tất khỏi phút Give Up cho chuyển Era / mở khóa / Awards
- Thêm trường tùy chọn `completedFocusMinutes?: number` trên `DailyStatRecord` (`src/types/storageSchema.ts`).
- Thêm `resolveRecordCompletedFocusMinutes` & `calculateCompletedLifetimeFocusMinutes` trong `src/core/stats/statsAggregator.ts`:
  - Giữ nguyên `totalFocusMinutes` và cách hiển thị của `StatsView` (`Day / Month / Year`, Streak).
  - Tương thích ngược bản ghi cũ thiếu `completedFocusMinutes`: nếu bản ghi chỉ có phiên bỏ dở (`completedSessions === 0 && abandonedSessions > 0 && coinsEarned === 0 && xpEarned === 0`) thì tính là `0`; còn lại lấy `totalFocusMinutes`.
- Cập nhật `StorageManager.recordDailyFocus` & `commitSessionOutcomeInternal`, `SessionCoordinator` (Countdown, Stopwatch, Pomodoro, Give Up `0m`, Browser/Extension recovery `0m`), `CivilizationCoordinator` (`placeBuilding`, `getEraAdvanceStatus`, `advanceEra`), `AwardsEngine`, `App.tsx`, `CivilizationScreen.tsx`, `extensionClient.ts` và `src/dev/*` dùng `calculateCompletedLifetimeFocusMinutes`.

### LỖI 2 (P2) — Chốt đúng `coinBonusRateApplied` trên kết quả phiên cho màn Tổng kết & Notification
- Thêm trường tùy chọn `coinBonusRateApplied?: number` trên `SessionSnapshot` (`src/types/session.ts`).
- Tại `SessionCoordinator` (`completeCountdown`, `finishStopwatch`, `advancePomodoroStage`), hệ thống chốt và lưu `coinBonusRateApplied` ngay trước khi chạy `commitSessionOutcomeInternal` (nâng job giữa phiên sau đó không làm sai lệch snapshot). Cùng logic được đồng bộ sang `extensionClient.ts` và `devSimulatorPlugin.ts`.
- `getSessionRewardPreviewFromSnapshot` (`src/core/reward/rewardPreview.ts`) và `TimerView.tsx` ưu tiên đọc `coinBonusRateApplied` cho các phiên đã kết thúc (giữ fallback về `options?.coinBonusRate` cho snapshot cũ thiếu trường). Thông báo hệ thống truyền nguyên `coins` đã chốt từ ví nên khớp 100% với màn hình tổng kết.

### Phòng vệ R1 & R2
- **R1 (Tài liệu & Test):** Bổ sung mục **"Lưu ý khi đổi catalog/schema (`R1`)"** vào `ARCHITECTURE.md` nêu rõ bắt buộc chạy `MigrationRunner.runMigrations()` trước khi gọi `sanitizeCivilizationState` / `validateCivilizationState`; kèm ca test hồi quy với save v7 dùng ID cũ (`stone_age_foraging_post`).
- **R2 (Backup dữ liệu hỏng):** Thêm `STORAGE_KEYS.CIVILIZATION_BACKUP = 'fq_civilization_backup'` (`src/storage/storageKeys.ts`) và cập nhật `StorageManager.executeCivilizationTransaction` sao lưu nguyên bản dữ liệu `fq_civilization` bị hỏng sang `fq_civilization_backup` kèm `console.warn` 1 dòng trước khi reset về trạng thái khởi tạo.

---

## 3. KIỂM ĐỊNH & TÀI LIỆU (`docs/WORKFLOW.md`)

| Kiểm tra | Kết quả thực tế |
|---|---|
| `npx tsx --test __tests__/background/qaPostEra3Fixes.test.ts` | **PASS (`6 / 6`)** |
| `npm run lint` (`tsc --noEmit`) | **PASS (`0` lỗi)** |
| `VITE_ERA_ADVANCE=true npm run build` | **PASS** (build QA bật Era) |
| `npm run clean && npm run build` | **PASS** (`34` tệp, `1,594,288 B`, `ERA_ADVANCE_ENABLED = false`) |
| `npm test` | **PASS (`870 / 870`)** trên `141` tệp (đã chỉnh fixture `5C-3 B4` bổ sung `completedFocusMinutes: 600` khớp `applyDevMeetEraRequirements`) |

- **Xoay vòng báo cáo (`docs/WORKFLOW.md`):** Chuyển `docs/reports/report_5c3.md` → `docs/reports_archive/report_5c3.md` (`61` báo cáo lưu trữ), chuyển báo cáo ERA-3 cũ → `docs/reports/report_era3.md` (giữ đủ `6` báo cáo tại `docs/reports/`), cập nhật `docs/reports_archive/INDEX.md`, `docs/MILESTONE_DIGEST.md`, `docs/test_inventory.md`, `ARCHITECTURE.md` và `PROJECT_STATUS.md`.
- **Trạng thái cuối:** Tất cả kiểm thử tự động & build đều xanh, **chưa kiểm chứng trên Chrome thật**.
