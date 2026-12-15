PHASE 8.11 — Full repo audit & fix

> **Tóm tắt:** Hoàn tất kiểm toán toàn bộ repo **Focus Quest** qua **Chặng 0 → Chặng 9** ([`docs/AUDIT_P8_11.md`](./docs/AUDIT_P8_11.md)). Ghi nhận tổng cộng **`27`** phát hiện **`AUD-001..AUD-027`**: **`21` lỗi Đã sửa kèm kiểm thử hồi quy** (`S0: 2`, `S1: 6`, `S2: 11`, `S3: 2`) và **`6` mục `S3` Chỉ báo cáo** (`0` thay đổi cân bằng kinh tế, sprite/bảng màu `BUILDING_PALETTE_V2`, vòng đời dân `P6.12`, Era 7–11 `implemented: false`, schema `v14 / fq_civilization v9`, hay bộ lọc catalog nhạc).

---

## 1. Số Đo Mốc Đầu vs Mốc Cuối

| Cổng kiểm tra | Mốc đầu (Chặng 0) | Mốc cuối (Sau P8.11) |
|---|---|---|
| **Typecheck & Lint (`npm run lint`)** | `0` lỗi `tsc --noEmit` | **`PASS` (`0` lỗi `tsc --noEmit`)** |
| **Automated Tests (`npm test`)** | `1,058 pass / 1 fail` (`AUD-001`) → `1,059/1,059` (`188` tệp) | **`1,088 / 1,088 PASS` (`0 FAIL`, `197` tệp, `+9` tệp / `+29` ca; xanh cả dưới `TZ=Pacific/Honolulu`)** |
| **Pacing (`npx tsx scripts/simulatePacing.ts`)** | `10/10` Era `+0.0%` (`RetireDip = 0%`) | **`10/10` Era `+0.0%` (`RetireDip = 0%`, không đổi 1 bit)** |
| **Production Build (`npm run clean && npm run build`)** | `33` tệp / `2,169,604 B` (`ERA_ADVANCE_ENABLED=false`) | **`34` tệp / `2,175,205 B` (`ERA_ADVANCE_ENABLED=false`, `DIST_CLEAN`)** |
| **QA Build (`VITE_ERA_ADVANCE=true npm run build`)** | `PASS` | **`PASS`** |
| **Schema, i18n & ErrorCode** | `v14 / civ v9` · `1,442` khóa EN/VI · `166` mã | **`v14 / civ v9` · `1,442` khóa EN/VI (`100%` parity) · `166` mã** |

---

## 2. Tổng Hợp 27 Phát Hiện (`AUD-001..AUD-027`) Theo Chặng

| Chặng | Đã sửa (`21`) | Chỉ báo cáo (`6`) | Trọng tâm đã xử lý & tệp chính |
|---|---:|---:|---|
| **0–1. Bảo mật, Manifest & Đầu vào** | `4` (`AUD-001..004`) | `1` (`AUD-005`) | Ghim clock giữa trưa trong `questCoordinator.test.ts`; siết validation kiểu chuỗi/mảng ở `messageHandler.ts` & `profileManager.ts`; thêm `src/chrome/senderGuard.ts` xác thực `sender.id`/`origin`/`url` cho `background/index.ts` & `offscreen/offscreen.ts`; gỡ thẻ meta URL `bolt.new` khỏi `index.html`. |
| **2. SW Lifecycle, Lưu trữ & Migration** | `6` (`AUD-006..011`) | `0` | Sửa tính nhầm giờ pause ở `finishStopwatch()` (`STOPWATCH`); chặn `completeCountdown()` khi `PAUSED`; giữ `lastCheckpointAt`/`lastHeartbeatAt` đơn điệu bằng `Math.max`; chuẩn hóa kiểm tra nguyên `>= 0` ở `MigrationRunner` & `v1..v8`; rollback nguyên tử khi `startSession` lỗi sau ghi storage; chặn `NaN`/`Infinity` ở `commitSessionOutcomeInternal` & đồng bộ `now` khi ghi `dailyStats`. |
| **3. DNR Blocking & Chuẩn hóa URL** | `3` (`AUD-012..014`) | `1` (`AUD-015`) | Tách `/ ? #` trước userinfo `@` để vá bypass allowlist, hỗ trợ IPv6 `[...]` và IDN Punycode trong `domainNormalizer.ts`; bỏ khớp chuỗi con/đuôi URL lỏng & miễn các scheme nội bộ không phân biệt hoa/thường trong `blockingCoordinator.ts`; tránh bật DNR khi `FOCUS` đã hết giờ lúc SW thức dậy. |
| **4. Kinh tế, Quests, Awards & Fuzz** | `1` (`AUD-016`) | `1` (`AUD-017`) | Chặn `NaN`/`Infinity`/`<= 0` trong `MultiplierRules`, `RewardEngine`, `getSessionRewardPreview`; kiểm chứng `1,500` phép thử fuzz + `300` giao dịch ngẫu nhiên `CivilizationCoordinator` (`economyInvariantsFuzzP811.test.ts`). |
| **5. Bản đồ Văn minh & Dân làng `P6.12`** | `1` (`AUD-018`) | `0` | Vá thiếu nhánh `RENAISSANCE` trong `villagerEntryAnimation.ts` & `villagerExitAnimation.ts` + `CivilizationScreen.tsx` để dân Phục Hưng vào/ra đúng Nhà Phục Hưng (`line_dwelling` Lv.31–39) thay vì rơi về Hang Đá. |
| **6. React UI, A11y & i18n (`400×600px`)** | `2` (`AUD-019..020`) | `1` (`AUD-021`) | Thêm `executeSessionControlAction` / `runLockedSessionControl` / `actionLockRef` chống double-click & nuốt lỗi SW + `type="button"` (`App.tsx`, `sessionActions.ts`, `TimerView.tsx`); gắn đóng bằng `Escape` ở `SettingsModal` & `RewardHelpModal` (kèm backdrop). |
| **7. Offscreen Audio, Music & Credits** | `2` (`AUD-022..023`) | `1` (`AUD-024`) | Thêm `commandGeneration` chặn `AbortError` phát `MUSIC_ERROR` giả & reset track `<= 1.5s` trong `offscreen.ts`; giữ metadata catalog trong `ensureInitialized()`, đồng bộ `musicEnabled` trong `getState()`, lọc `MUSIC_ERROR` sai `trackId`/đã dừng trong `musicCoordinator.ts`. |
| **8. Kiểm thử, Scripts & Mã chết** | `2` (`AUD-025..026`) | `1` (`AUD-027`) | Sửa lỗi lệch ngày UTC vs địa phương tại `10` tệp test + `BuildingDetailsModal.tsx:316` + `awardFormatting.ts:61` sang `getLocalDateKey()`; thêm JIT warmup 16 ô trước benchmark `< 20ms` ở `pathUiAndPerf.test.ts` (`2.515ms` / `5.218ms`). |

**Chi tiết từng lỗi, cách tái hiện, trạng thái và file hồi quy:** xem [`docs/AUDIT_P8_11.md`](./docs/AUDIT_P8_11.md).

---

## 3. Các Tệp Test Mới Tạo Ở P8.11 (`+9` Tệp / `+29` Ca)

1. `__tests__/background/securityAndInputAuditP811.test.ts` (`4` ca — `AUD-002`, `AUD-003`)
2. `__tests__/background/lifecycleTimeConcurrencyAuditP811.test.ts` (`6` ca — `AUD-006..011`)
3. `__tests__/background/blockingAndUrlAuditP811.test.ts` (`5` ca — `AUD-012..014`)
4. `__tests__/core/economyAndRewardAuditP811.test.ts` (`3` ca — `AUD-016`)
5. `__tests__/core/economyInvariantsFuzzP811.test.ts` (`3` ca — `1,500` seeded fuzz trials + `300` coordinator tx invariants)
6. `__tests__/ui/civMapAndVillagersAuditP811.test.ts` (`1` ca — `AUD-018`)
7. `__tests__/ui/uiA11yAndSessionActionsAuditP811.test.ts` (`2` ca — `AUD-019`, `AUD-020`)
8. `__tests__/background/musicAndCreditsAuditP811.test.ts` (`3` ca — `AUD-022`, `AUD-023`)
9. `__tests__/core/dateKeyTimezoneAuditP811.test.ts` (`2` ca — `AUD-025`)

---

## 4. Đồng Bộ Tài Liệu & Xoay Vòng Báo Cáo (`docs/WORKFLOW.md`)

- Chuyển `/respond.md` (`P8.10`) → `docs/reports/report_p8_10_pre_qa.md`, xoay vòng `report_p7_9d_rail.md` → `docs/reports_archive/report_p7_9d_rail.md` (`#91` trong `docs/reports_archive/INDEX.md`), giữ đúng `6` báo cáo tại `docs/reports/` + `/respond.md` (`P8.11`) ở gốc.
- Đồng bộ `PROJECT_STATUS.md`, `ARCHITECTURE.md` (`v1.40.0`), `docs/ROADMAP.md`, `docs/MILESTONE_DIGEST.md`, `docs/test_inventory.md`, và `docs/OPEN_ITEMS.md`.
- Xác nhận bản build cuối cùng trên `dist/` là **`npm run clean && npm run build`** (`ERA_ADVANCE_ENABLED = false`, `34` tệp / `2,175,205 B`, sạch rò rỉ `DEV`/`GOD_MODE`/`bolt.new`).
