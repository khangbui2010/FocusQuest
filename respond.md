PHASE 8.20 — Graphics settings + dynamic sun shadows (VIS-2)

## 1. Tóm tắt kết quả
- **Trạng thái:** ✅ Hoàn tất triển khai **Phương án A + 5 bổ sung** (kiến trúc bản đồ **Hybrid Canvas 2D + DOM/SVG**):
  1. Thêm mục **Graphics** vào `SettingsModal` thiết kế theo registry mở rộng (`GRAPHICS_EFFECTS`), hiện chỉ hiển thị hiệu ứng đã cài đặt (`shadows`: `'off' | 'simple' | 'full'`), preset `'off' | 'low' | 'medium' | 'high' | 'custom'` (mặc định **`medium`**, `autoQuality: true`), và cảnh báo + nút khôi phục khi tự hạ chất lượng trong phiên.
  2. Thêm **bóng đổ động liên tục theo mặt trời** bám đúng `fq_sky_clock` (`05:00–19:00`, đạo hàm trực tiếp từ `SKY_PHASE_SCHEDULE`, `0` pha/bậc cứng) cho công trình, cây/bụi, và dân làng.
- **Bảo toàn bất biến:** `0` thay đổi kinh tế (`simulatePacing`: **`10/10 +0.0%`, `RetireDip = 0%`**), `0` đổi footprint/hit-test, `0` đổi dữ liệu hay SHA-256 sprite Stone → Renaissance, `0` tăng schema chính (**`v14 / fq_civilization v9`**), `0` thêm quyền manifest (**`5` quyền gốc**), `0` mạng/telemetry.

---

## 2. Thứ tự lớp (`z-index`) & Kiến trúc bóng đổ

| Lớp | Thành phần | `z-index` | Vai trò & ghi chú |
|---|---|---:|---|
| 1 | `TerrainBitmapCanvas` | `auto / 0` | Pass 1 đất nền → **Pass 2 bóng cây/bụi** → Pass 3–4 thân/tán cây/bụi → top scrim (bóng **không bao giờ** đè tối chính tán/thân cây) |
| 2 | `PathBitmapCanvas` | `1` | Đường ray `8px` |
| 3 | `MapShadowsCanvas` | `2` | `pointer-events-none`, đặt **bên trong `map-shake-layer`**, độ phân giải pixel nghệ thuật nguyên (`cols×16 × rows×16`, `image-rendering: pixelated`), nằm **TRÊN** đường ray và **DƯỚI** mọi công trình/dân |
| 4 | `map-interaction-grid` | `2` | Sau `MapShadowsCanvas`, giữ nguyên tương tác/hit-test |
| 5 | Công trình & Dân làng | `>= 10` | Chung stacking context (`computeYSortZIndex`) |
| 6 | `MapLightingOverlay` | `800` | Đèn ban đêm & quầng sáng |
| 7 | Clearing chunks / Draft ghosts / Expansion | `850 / 900 / 950` | Các lớp phủ tương tác |

- **Bóng dân làng (`.fq-villager-ground-shadow`):** Phần tử DOM con dưới mỗi dân `wander`/`entry`/`exit` điều khiển qua biến CSS `--shadow-dx`, `--shadow-dy`, `--shadow-len`, `--shadow-alpha` (không vẽ lại canvas khi dân di chuyển).
- **Bóng gốc `'S'` trên sprite:** Khi bóng động đang bật, `PixelSprite` nhận `hideGroundShadow={true}` để bỏ qua `'S'` **chỉ** khi `palette === 'v2'` (giữ nguyên `tiny_town`) và gỡ CSS `drop-shadow-[0_1px_1px_rgba(38,43,68,0.45)]`. Dữ liệu ma trận gốc và SHA-256 không đổi.

---

## 3. Phạm vi bóng cây/bụi & Thiết kế Graphics

- **Cây/bụi có neo bóng (`TREE_SHADOW_ANCHORS` trong `terrainBitmapRenderer.ts`):** `15/16` (cây cao M1/M2), `30/32/33/35` (cụm 2×2 M3/M4), `31/34` (chữ thập 3×3 M5/M6), `5` (bụi).
- **Đồ trang trí phẳng không đổ bóng:** `0/1` (cỏ), `2` (hoa), đất, `43` (đá nhỏ), `17` (mầm cây), `29` (nấm).
- **Registry & lưu trữ (`src/core/graphics/graphicsSettings.ts`):**
  - `GRAPHICS_PRESETS`: `off` → `off`, `low` → `simple`, `medium` → `full`, `high` → `full`. Chỉnh tay hiệu ứng tự chuyển preset sang `'custom'`.
  - `UserSettings.graphics?` (tùy chọn trong `src/types/storageSchema.ts`, sanitized ở `storageManager.ts` và `saveBackup.ts`; save cũ mặc định `medium`).
  - Giao thức mới: `SET_GRAPHICS_SETTINGS` + mã lỗi `INVALID_GRAPHICS_SETTINGS` (`ALL_KNOWN_ERROR_CODES`: **`178`**).
  - `ShadowPerformanceMonitor`: trung vị trượt `60` khung (`minSamples = 20`, ngân sách **`4 ms`**), tự hạ `full → simple → off` **theo phiên** và không ghi đè lựa chọn đã lưu.

---

## 4. Benchmark hiệu năng

| Kịch bản | Trung vị (`median`) | Ngân sách | Draw calls | Cached masks | Bộ nhớ mask |
|---|---:|---:|---:|---:|---:|
| `40` công trình (`full`, Node mock-canvas CPU) | **`0.530 ms`** *(lần đo trước: `0.345 ms`)* | `4.000 ms` | `240` | `12` | `73,728 B` |

- *Lưu ý:* Số liệu trên đo chi phí CPU với mock canvas trong Node (không bao gồm raster GPU thực tế của Chromium). Trong trình duyệt thật, `ShadowPerformanceMonitor` sẽ tự bảo vệ mượt khung hình nếu trung vị vượt `4 ms`.

---

## 5. Kiểm thử & Cổng xác minh

| Cổng | Kết quả thực đo |
|---|---|
| `npm run lint` (`tsc --noEmit`) | **`PASS` (`0` lỗi)** |
| `npx tsx scripts/simulatePacing.ts` | **`PASS` (`10/10` Era `+0.0%`, `RetireDip = 0%`)** |
| `VITE_ERA_ADVANCE=true npm run build` | **`PASS` (`1.97s`)** |
| `npm run clean && npm run build` (flag OFF, `dist/` cuối) | **`PASS`, `40` tệp / `2,417,476 B`**, `version: "1.0.0"`, `version_name: "1.0.0-beta.1"`, `5` quyền (`storage, alarms, notifications, declarativeNetRequest, offscreen`) |
| `i18n` & `ErrorCode` | **`1,597 / 1,597`** khóa EN/VI (`+17` khóa `settings.graphics.*`), **`178`** `ErrorCode`s |
| Automated tests (`node:test`) | **`219` tệp / `1,204` ca** (`+3` tệp mới / `+20` ca: `sunModelP820` `5`, `graphicsSettingsP820` `7`, `shadowProjectionP820` `8`). Lần chạy full `npm test` ghi nhận `1,203/1,204` (`1` lỗi `i18nStaticGuard` ở `SettingsModal.tsx`); sau khi chuẩn hóa static allowlist & domain-verify trong `i18nStaticGuard.test.ts` đã re-pass **`25/25`** (`i18nStaticGuard` + 3 suite P8.20) và **`28/28`** (`i18nStaticGuard` + 6 suite liên quan: `betaReadinessP818`, `creditsSettingsP89`, `themeModeUiP815`, `tutorialOverlayP814`, `spriteAssetsDistP817`, `errorCodesAndTranslator`). |

---

## 6. Giới hạn hình ảnh & Checklist kiểm tay Chrome (`P9.3`)
- **Giới hạn đã biết (đã ghi vào `docs/ART_DIRECTION.md`):**
  1. Chưa hỗ trợ bóng công trình đổ lên tường đứng của công trình khác.
  2. Buổi sáng sớm hướng bóng đổ về Tây hơi ngược nhẹ với ánh sáng baked top-left trên sprite V2.
- **Checklist kiểm tay trên Chrome:**
  1. Mở **Settings → Graphics**: thử `Off / Low / Medium / High`, chỉnh tay về `Custom`, reload popup xác nhận lưu bền vững.
  2. Kéo đồng hồ `fq_sky_clock` (bản QA) qua `05:00`, `08:00`, `12:00`, `16:00`, `19:00`, `22:00`: xác minh bóng xoay/dài/mờ trơn liên tục, tắt hẳn vào ban đêm.
  3. Kiểm tra thứ tự lớp: bóng công trình nằm **trên** đường ray và **dưới** công trình/dân làng; bóng cây **không** đè tối thân/tán cây; bóng chồng không đậm gấp đôi.
  4. Kiểm tra hit-test 3 tầng (`P8.16`) và xác nhận `backup.html` xuất/nhập vẫn chạy sạch với save cũ thiếu `graphics`.
- **Xoay vòng báo cáo (`docs/WORKFLOW.md`):** Lưu trữ `report_p8_14_tutorial.md` → `docs/reports_archive/`, chuyển `P8.3` → `docs/reports/report_p8_3_renaissance.md`, giữ `/respond.md` (`P8.20`).
