# BÁO CÁO NGHIỆM THU — P8.1 — CHU KỲ NGÀY ĐÊM & NGUỒN SÁNG CÔNG TRÌNH (`VIS-1`)

> **Tính chất milestone:** **Thuần hình ảnh 100%** — Không sửa công thức `RewardEngine`, giá/hiệu ứng công trình, thời gian job, vòng đời dân làng, `Quests`, `Awards` (`20`), `EraRules`, hay `CURRENT_SCHEMA_VERSION = 10` (`fq_civilization: v5`). **Zero Passive Income** được bảo toàn tuyệt đối.
> **Trạng thái công tắc Era & Cô lập `dist/`:** **`ERA_ADVANCE_ENABLED = false`** mặc định trong production `dist/` (`33` tệp / `1,720,077 B`, `0 B` mã `src/dev/`, `0` `jsxDEV`, `0` audio cục bộ); bản QA `VITE_ERA_ADVANCE=true npm run build` PASS (`1809` modules).
> **Trạng thái kiểm định:** **`npm run lint` = `0` lỗi**, **`npm test` = `915 / 915 PASS` trên `153` tệp** (`0` fail, `0` skipped; `+15` ca mới cho `P8.1`), **Benchmark `30` công trình / `5,000` ticks = `0.0353 ms/tick`** (`1` lần vẽ `<canvas>` suốt `60s` nền ổn định; `19` lần vẽ lượng tử hóa qua `18s` chuyển pha).

---

## 1. TỔNG QUAN KIẾN TRÚC & TỆP ĐÃ TẠO / CẬP NHẬT

### 1.1. Tài liệu thiết kế & Đặc tả
- [`docs/design_day_night.md`](./docs/design_day_night.md): Chốt đặc tả đồng hồ `24` phút, `6` thời điểm, quy tắc `fq_sky_clock`, nguồn sáng `7` dòng công trình, quy tắc tối ưu `<canvas>`, `FocusSceneArea`, `SettingsModal`, và công cụ Dev Preview.

### 1.2. Lõi thuần (`src/core/visuals/` & `buildingCatalog.ts`)
- `src/core/visuals/dayNightCycle.ts`: Bảng `SKY_PHASES` (`6` pha), `DAY_CYCLE_DURATION_MS = 1_440_000`, `MAX_SKY_DARKNESS = 0.6`, `PHASE_TRANSITION_WINDOW_MS = 18_000`, `getTimeOfDay`, `resolveSkyState`, `getPhaseAnchorMs`.
- `src/core/visuals/buildingLights.ts`: `MAX_LIGHT_RADIUS_TILES = 4.2`, `resolveActiveBuildingLights`, `isCellIlluminated` (kiểm tra vùng mở đất `unlockedChunks`, loại trừ job `place`, kiểm tra `activeResidents > 0` cho `line_dwelling`, kẹp bán kính/cường độ theo cấp tối đa `15`).
- `src/core/visuals/skyClock.ts`: `SkyClockController` (`SKY_CLOCK_SAVE_INTERVAL_MS = 8_000`, `SKY_CLOCK_LEASE_TTL_MS = 12_000`, `MAX_CLOCK_TICK_STEP_MS = 15_000`) chỉ đếm khi `visibilityState === 'visible'` và `skyMode === 'clock'`, đồng bộ qua `BroadcastChannel('fq_sky_clock_sync')` + `chrome.storage.onChanged`, `0` `setInterval` trong Service Worker.
- `src/core/civilization/buildingTypes.ts` & `src/core/civilization/buildingCatalog.ts`: Bổ sung `BuildingLightSourceSpec` & gán `lightSource` cho `7` dòng công trình.

### 1.3. Lưu trữ, Message Protocol, Dịch lỗi & DevTools
- `src/storage/storageKeys.ts`: Thêm `SKY_CLOCK: 'fq_sky_clock'` (độc lập hoàn toàn khỏi `fq_schema_version = 10` và `fq_civilization: v5`).
- `src/types/storageSchema.ts`: Thêm `UserSettings.skyMode?: 'clock' | 'always_day'`.
- `src/types/messages.ts`, `src/types/errors.ts`, `src/background/messageHandler.ts`, `src/ui/services/extensionClient.ts`: Thêm `SET_SKY_MODE` + `INVALID_SKY_MODE` (`ALL_KNOWN_ERROR_CODES = 155`).
- `src/i18n/errorTranslator.ts`, `src/i18n/locales/{en,vi}.ts`: Bổ sung khóa EN/VI cho `P8.1` (`1,184` khóa parity `100%`, `5/5` guard).
- `src/ui/services/devRuntimeBridge.ts`, `src/dev/devStateHelpers.ts`, `src/dev/DevGodModePanel.tsx`: Thêm mục `Sky Preview (P8.1)` (`Clock`, `morning`–`dawn`, `+2m Sky`, `+6m Sky`, `Reset 0m`) và bảo toàn `skyMode` trong `sanitizeImportedBundle`, cô lập 100% trong `src/dev/`.

### 1.4. Giao diện Popup (`src/ui/` & `src/index.css`)
- `src/index.css`: Keyframe `.fq-light-flicker` nhẹ cho đốm lửa, tự tắt khi `@media (prefers-reduced-motion: reduce)`.
- `src/ui/utils/skyI18n.ts` & `src/ui/hooks/useSkyClock.ts`: Nhãn thời điểm EN/VI và React hook nối `SkyClockController` + Dev Sky Preview override.
- `src/ui/components/civilization/MapLightingOverlay.tsx`: Lớp phủ tối 2D `<canvas>` (`z-[14]`, `pointer-events-none`) dùng `destination-out` khoét sáng + lớp warm glow clamp alpha `<= 0.42`, lượng tử hóa qua `computeLightingRenderSignature` (không chạy `requestAnimationFrame` vẽ lại mỗi frame).
- `src/ui/components/civilization/MapGridView.tsx` & `CivilizationScreen.tsx`: Gắn `MapLightingOverlay`, `data-lit="true"` cho dân đứng trong vùng sáng ban đêm, và `map-sky-hud` ở góc trên phải (tự nhường chỗ khi mở `Expansion Banner`).
- `src/ui/components/FocusSceneArea.tsx` & `TimerView.tsx`: Đồng bộ pha bầu trời (`data-sky-phase`, `data-sky-mode`), giữ nguyên độ tương phản chip HUD (`z-10`) và quầng sáng trại khi trời tối.
- `src/ui/components/SettingsModal.tsx`, `src/ui/components/Header.tsx`, `src/App.tsx`: Thêm nút `settings-btn` trên Header, modal Cài đặt (`Ngôn ngữ`, `Âm thanh chuông`, `Chu kỳ Bầu trời: Theo chu kỳ | Luôn ban ngày`), và nút bật/tắt nhanh `sky-mode-toggle-btn` hoạt động kể cả khi đang chạy phiên Focus.

---

## 2. CHU KỲ 6 THỜI ĐIỂM (`24` PHÚT THỰC = `1,440,000 ms`) & BẢNG NGUỒN SÁNG `7` CÔNG TRÌNH

### 2.1. Bảng `6` Thời điểm Bầu trời (`src/core/visuals/dayNightCycle.ts`)
| # | Pha (`SkyPhaseId`) | Tên (`VI` / `EN`) | Thời lượng | Khoảng `wrappedMs` | Độ tối | Tông sáng | Hệ số đèn |
|---:|---|---|---:|---|---:|---|---:|
| 1 | `morning` | Buổi sáng / *Morning* | `4.8m` (`288,000 ms`) | `[0, 288,000)` | `0.00` | `#ffffff` (`0.00`) | `0.00` |
| 2 | `afternoon` | Buổi chiều / *Afternoon* | `4.8m` (`288,000 ms`) | `[288,000, 576,000)` | `0.05` | `#f59e0b` (`0.06`) | `0.00` |
| 3 | `dusk` | Hoàng hôn / *Dusk* | `2.4m` (`144,000 ms`) | `[576,000, 720,000)` | `0.25` | `#ea580c` (`0.14`) | `0.55` |
| 4 | `evening` | Buổi tối / *Evening* | `3.2m` (`192,000 ms`) | `[720,000, 912,000)` | `0.45` | `#1e3a8a` (`0.22`) | `0.85` |
| 5 | `night` | Trời đêm / *Night* | `6.4m` (`384,000 ms`) | `[912,000, 1,296,000)` | `0.58` | `#0b132b` (`0.28`) | `1.00` |
| 6 | `dawn` | Bình minh / *Dawn* | `2.4m` (`144,000 ms`) | `[1,296,000, 1,440,000)` | `0.25` | `#fb7185` (`0.14`) | `0.35` |

- `PHASE_TRANSITION_WINDOW_MS = 18,000 ms` cuối mỗi pha nội suy bằng `smoothstep(t)`; `MAX_SKY_DARKNESS = 0.60` giúp bản đồ ban đêm vẫn rõ nét.

### 2.2. Bảng Nguồn sáng Công trình (`src/core/civilization/buildingCatalog.ts` & `buildingLights.ts`)
| Dòng công trình | Vai trò ánh sáng | Bán kính `Lv.1` | Màu | Cường độ | Flicker | Bật từ pha | Điều kiện đặc biệt |
|---|---|---:|---|---:|:---:|---|---|
| `line_hearth` | Lửa trại / Lò | `2.8` ô | `#ff9238` | `0.92` | Có | `dusk` | Tầm sáng lớn nhất Stone |
| `line_monument` | Đuốc bia đá | `1.5` ô | `#ffb35c` | `0.55` | Có | `evening` | Chiếu sáng điểm nhấn |
| `line_dwelling` | Cửa hang / Cửa sổ | `2.0` ô | `#ffbe6b` | `0.62` | Không | `dusk` | Chỉ sáng khi `activeResidents > 0` |
| `line_workshop` | Lò rèn / Xưởng | `2.3` ô | `#ff7438` | `0.78` | Có | `dusk` | Ánh lò rèn cam đỏ |
| `line_guildhouse` | Đuốc & Lò Hội quán | `2.4` ô | `#ff8547` | `0.75` | Có | `evening` | Nguồn sáng trung tâm công nghiệp |
| `line_amphitheater` | Vòng đuốc Đấu trường | `2.6` ô | `#ffa94d` | `0.76` | Có | `dusk` | Ánh đuốc Cổ Đại |
| `line_academy` | Đèn dầu Học viện | `2.1` ô | `#ffd178` | `0.64` | Không | `evening` | Ánh đèn dầu ấm |

- Công thức mở rộng theo cấp có trần: `effectiveRadius = min(4.2, radiusTiles * (1 + min(level - 1, 15) * 0.025))`, `effectiveIntensity = min(1.0, intensity * (1 + min(level - 1, 15) * 0.015))`.
- Công trình đang có job `place` chưa hoàn thành hoặc nằm ngoài `unlockedChunks` bị loại hoàn toàn khỏi danh sách đèn bật.

---

## 3. KIỂM ĐỊNH KỸ THUẬT, BENCHMARK HIỆU NĂNG & QUẢN LÝ TÀI LIỆU

### 3.1. Kết quả Benchmark & Kiểm định Lệnh
| Hạng mục | Lệnh / Phạm vi đo | Kết quả | Chi tiết |
|---|---|---|---|
| **Typecheck / Lint** | `npm run lint` (`tsc --noEmit`) | **PASS (`0` lỗi)** | Toàn bộ `src/`, `src/dev/`, `__tests__/`, `scripts/` |
| **Test Suite** | `npm test` | **PASS (`915 / 915`)** | **`153` tệp** (`+4` tệp mới: `dayNightCycle` `5`, `buildingLights` `2`, `skyClockTracker` `4`, `dayNightUi` `4`), `0` fail, `0` skipped |
| **Benchmark Lighting Core** | `30` công trình × `5,000` ticks | **`0.0353 ms/tick`** | Tổng `176.35 ms`; hoàn toàn không đáng kể ở popup `1s`/lần |
| **Benchmark `<canvas>` Redraw** | Lượng tử hóa `computeLightingRenderSignature` | **`1` lần / `60s` nền ổn định** | **`19` lần vẽ** qua `18s` cửa sổ `smoothstep`; **`0`** rAF redraw mỗi frame |
| **QA Build** | `npm run clean && VITE_ERA_ADVANCE=true npm run build` | **PASS (`1809` modules)** | Bản QA bật công tắc Era để test Ca 1–6 |
| **Production Build** | `npm run clean && npm run build` | **PASS (`ERA_ADVANCE=false`)** | **`33` tệp / `1,720,077 B`** trong `dist/`; `0 B` `src/dev/` / `jsxDEV` / MP3 |
| **i18n & ErrorCodes** | `i18nStaticGuard` + `errorCodesAndTranslator` | **PASS (`100%`)** | **`1,184` khóa EN/VI** (`5/5` subtests), **`155` `ErrorCode`s** |

### 3.2. Xoay vòng Tài liệu (`docs/WORKFLOW.md`)
- Lưu trữ `docs/reports/report_era3.md` → `docs/reports_archive/report_era3.md` (`67` tệp lưu trữ trong `docs/reports_archive/INDEX.md`).
- Lưu báo cáo `ERA-5c-1` (`/respond.md` trước) → `docs/reports/report_era5c1.md` (`6` bản tại `docs/reports/`: `report_qa_era3`, `report_era4a`, `report_era4b`, `report_era5a`, `report_era5b`, `report_era5c1`).
- Đã cập nhật `docs/design_day_night.md`, `docs/ROADMAP.md`, `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `docs/MILESTONE_DIGEST.md`, `docs/QA_ERA_ADVANCE.md`, và `docs/test_inventory.md`.

---

## 4. HƯỚNG DẪN XEM TRÊN WEB PREVIEW & CHROME THẬT

- **Web Preview (`npm run dev`):** Mở thanh `GOD MODE` → **`Sky Preview (P8.1)`** để bấm trực tiếp `Morning`, `Afternoon`, `Dusk`, `Evening`, `Night`, `Dawn`, `+2m Sky`, `+6m Sky`, `Reset 0m`, hoặc dùng nút mặt trời/mặt trăng & bánh răng Cài đặt để đổi `Theo chu kỳ / Luôn ban ngày`.
- **Chrome thật (`>= 116`):** Nạp `dist/` vào `chrome://extensions` và chạy **Ca 6** trong [`docs/QA_ERA_ADVANCE.md`](./docs/QA_ERA_ADVANCE.md) (chưa kiểm chứng thủ công trên Chrome thật trong phiên làm việc tự động này).
