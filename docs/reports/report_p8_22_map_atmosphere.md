PHASE 8.22 — Map atmosphere + sky clock speed

## Tóm tắt P8.21b (báo cáo độc lập)

Phần A (**`P8.21b` — Sky tune + FocusSceneArea ground**) đã hoàn tất xanh 100% trước khi bắt đầu P8.22; báo cáo đầy đủ nằm tại **`docs/reports/report_p8_21b_sky_tune_ground.md`**.
- Tinh chỉnh shader bầu trời buổi sáng (tối nhẹ đỉnh trời trong shader mà không chạm `SKY_PHASE_SCHEDULE`), thu gọn quầng mặt trời, tâm bình minh vàng tươi, Bayer 4×4 thích ứng độ sáng, và làm mờ mặt trăng theo độ cao mặt trời (`0°–12°`).
- Đồng bộ đồng hồ thời gian thực chia sẻ (`getSharedSkyTimeSeconds`), giải phóng context WebGL2 khi unmount (`WEBGL_lose_context`), thêm grace timer khôi phục `2000 ms`, và trailing `catchUpTimer` cho `reducedMotion`.
- Thay đồi SVG bezier bằng `FocusGroundCanvas` pixel art deterministically (`120×74` camp / `90×55` work, zero rAF, giữ nguyên nền SVG cũ làm fallback khi canvas lỗi).
- Kết quả P8.21b: **`223` tệp / `1,232/1,232 PASS`**, `dist/` **`40` tệp / `2,467,712 B`**.

---

## Bảng đối chiếu tích lũy (P8.21 → P8.21b → P8.22)

| Mốc | Tệp test | Ca test (`node:test`) | `npm run lint` | `simulatePacing` | `dist/` (flag OFF) | i18n EN/VI | `ErrorCode`s | Schema |
|---|---:|---:|---|---|---|---:|---:|---|
| **P8.21** | `221` | `1,223/1,223 PASS` | `0` lỗi | `10/10 +0.0%` | `40` tệp / `2,457,453 B` | `1,600` | `178` | `v14 / civ v9` |
| **P8.21b** | `223` | `1,232/1,232 PASS` (`+9`) | `0` lỗi | `10/10 +0.0%` | `40` tệp / `2,467,712 B` (`+10,259 B`) | `1,600` | `178` | `v14 / civ v9` |
| **P8.22** | **`225`** | **`1,239/1,239 PASS` (`+7`)** | **`0` lỗi** | **`10/10 +0.0%`** | **`40` tệp / `2,487,146 B` (`+19,434 B`)** | **`1,607` (`+7`)** | **`178`** | **`v14 / civ v9`** |

---

## Chặng 0 — Khảo sát & quyết định thiết kế (P8.22)

1. **Không có logic gameplay nào đọc `fq_sky_clock`:** Rà soát toàn bộ `src/core/` và `src/background/` xác nhận `gameMinutes`, `resolveSkyState`, `skyState` chỉ dùng bởi lớp hiển thị (`src/core/visuals/*`), `saveBackup.ts`, và `sessionCoordinator.ts` (tiến đồng hồ bầu trời lúc popup đóng).
2. **Thứ tự lớp trong `map-shake-layer` (`MapGridView.tsx`):**
   - `TerrainBitmapCanvas` (`z-0`, 3 canvas tách lớp: đất → bóng cây → tán cây)
   - `PathBitmapCanvas` (`z-[1]`)
   - `MapShadowsCanvas` (`z-[2]`)
   - `map-interaction-grid` (`z-[2]`) → công trình & dân làng Y-sort (`z >= 10`)
   - `MapLightingOverlay` (`z-[800]`, `pointer-events-none`, Canvas 2D — giữ nguyên)
   - **`MapAtmosphereOverlay` (`z-[810]`, `pointer-events-none`, Canvas 2D)** — đặt ngay sau `MapLightingOverlay`, trong cùng `map-shake-layer` nên sao/đom đóm/bloom bám theo tọa độ thế giới khi pan/zoom, không dùng `mix-blend-mode`, nằm hoàn toàn dưới draft ghosts (`z-[900]`), không chạm hit-test.
3. **Chọn Canvas 2D low-res integer-scaled (`divisor = 3`, trần `400,000 px`) cho `MapAtmosphereOverlay`:**
   - Báo trung thực `mapAtmosphereBackend: 'canvas2d'` (không giả WebGL2).
   - Tránh tranh giành giới hạn WebGL2 context của Chrome với bầu trời động ở tab Focus trong khi vẫn vẽ mượt sao `1–2 px` + chữ thập, đom đóm, quầng bloom, chỉnh màu, sương và vignette.
4. **Chủ động bỏ God Rays trên bản đồ:** Bản đồ nhìn thẳng từ trên xuống (orthographic top-down), không có đường chân trời hay cột chắn ánh sáng dọc; god rays sẽ gây cảm giác giả và tốn ngân sách khung hình.

---

## Thiết kế `mapAtmosphere` & `skyClockSpeed`

### 1. Hiệu ứng khí quyển bản đồ (`mapAtmosphere`)
- Đăng ký trong `GRAPHICS_EFFECTS` (`GRAPHICS_EFFECT_IDS = ['shadows', 'sky', 'mapAtmosphere']`), ánh xạ preset: `off → off`, `low → simple`, `medium → full`, `high → full` (mặc định **`medium / full`**).
- **`off`:** Render `null` (`0` canvas, `0` rAF).
- **`simple`:** Sao lấp lánh deterministic + **`12` đom đóm** + chỉnh màu liên tục.
- **`full`:** Sao lấp lánh (`1–2 px` + dấu `+` hiếm, tránh ô công trình) + **`32` đom đóm** (mảng seed cố định gần gốc cây/bụi, `0` `Math.random()` mỗi khung) + quầng bloom mềm quanh `activeBuildingLights` (giới hạn tổng cường độ `MAP_ATMOSPHERE_MAX_TOTAL_BLOOM_BUDGET = 1.65`, trần mỗi đèn `0.28`) + sương bình minh/hoàng hôn nhẹ + vignette rìa rất nhẹ.
- **Trần tối an toàn:** Độ mờ chỉnh màu (`colorGrade.alpha`) luôn bị chặn sao cho **`sky.darkness + colorGrade.alpha <= MAX_SKY_DARKNESS (0.60)`**.
- **Hiệu năng độc lập:** `MapAtmospherePerformanceMonitor` tách biệt hoàn toàn với `ShadowPerformanceMonitor` và `SkyPerformanceMonitor` (ngân sách **`2 ms/frame`** @ `30 FPS`, hạt sao/đom đóm chạy `20 FPS`, tự hạ `full → simple → off` chỉ trong phiên). Dừng rAF hoàn toàn khi `!isActive`, `document.hidden` hoặc `reducedMotion` (vẽ `1` khung tĩnh).
- **Khối `graphics:` trong Copy diagnostics:** Mở rộng thêm `mapAtmosphere`, `mapAtmosphereBackend`, `mapAtmosphereAvgMs`, `mapAtmosphereFps`, `skyClockSpeed` (tổng **`21` dòng** số/boolean/enum thuần túy, không có chuỗi GPU renderer hay PII).

### 2. Tốc độ đồng hồ bầu trời (`skyClockSpeed`)
- Tùy chọn: **`[0.5, 1, 2, 4, 8]`** (mặc định **`1`**, `24` phút thật / ngày trong game; `8×` = `3` phút thật / ngày).
- Lưu tại `settings.graphics.skyClockSpeed` (`0` tăng schema `v14 / civ v9`; lưu cũ/backup thiếu hoặc sai giá trị tự sanitize về `1`; `SET_GRAPHICS_SETTINGS` validate chặt).
- **Điểm nhân duy nhất (`skyClock.ts`):** Hàm `scaleLiveDelta(rawDeltaMs)` chỉ áp dụng khi popup đang hiển thị và giữ lease (`isOwner`) trong `tick()` (và phần delta còn lại khi ẩn popup ở `handleVisibilityChange`, đồng thời đẩy `lastReconciledAt` để không nhân đôi). Đối soát offline (`init`, `reconcileWithSessions`, SW nền) giữ nguyên **`×1`**.
- **Đổi tốc độ giữa ngày không nhảy giờ:** `useSkyClock` gọi `controller.setClockSpeed(speed)` trực tiếp mà không tạo lại controller và không đụng `accumulatedMs` hay `lastReconciledAt`.
- **UI EN/VI:** Nhóm 5 nút `0.5× / 1× / 2× / 4× / 8×` trong Settings → Graphics kèm ghi chú rõ *“Chỉ để ngắm — không ảnh hưởng bộ đếm Focus, Coin hay nhiệm vụ.”* / *“Visual only — does not affect Focus timers, Coins, or quests.”*.

---

## Số đo thật vs. giới hạn môi trường

- **Đo thật trên đĩa:**
  - `npm run lint` (`tsc --noEmit`): **`0` lỗi**.
  - `npx tsx scripts/simulatePacing.ts`: **`10/10 +0.0%` PASS** (`RetireDip = 0%`).
  - `VITE_ERA_ADVANCE=true npm run build` (QA): **`PASS`** (`1.19s`).
  - `npm run clean && npm run build` (Production flag OFF): **`PASS`** (`1.13s`), **`40` tệp / `2,487,146 B`**.
  - `npm test -- --test-reporter=dot`: **`1,239/1,239 PASS` (`0` fail)** trên **`225` tệp** (`background: 47/298`, `core: 68/436`, `storage: 21/63`, `integration: 5/10`, `ui: 84/432`).
  - i18n parity: **`1,607 / 1,607` (`true`)**; **`178` `ErrorCode`s**; **`5` quyền manifest**.
- **Ghi chú về telemetry thời gian vẽ:** `MapAtmospherePerformanceMonitor` chỉ đo **CPU submit time** của JavaScript/Canvas 2D, **không đo GPU raster time**.
- **Giới hạn môi trường container:** Không có binary Chromium/Playwright và không có kho `.git` nên không chạy được chụp ảnh trình duyệt thật hay `git diff --stat`. Danh sách tệp P8.22 thay đổi:
  - Tạo mới: `src/core/visuals/mapAtmosphereModel.ts`, `src/core/graphics/shader/mapAtmospherePerformanceMonitor.ts`, `src/ui/components/graphics/MapAtmosphereOverlay.tsx`, `__tests__/core/mapAtmosphereP822.test.ts`, `__tests__/ui/mapAtmosphereUiP822.test.ts`.
  - Cập nhật: `src/core/graphics/graphicsSettings.ts`, `src/core/visuals/skyClock.ts`, `src/ui/hooks/useSkyClock.ts`, `src/core/diagnostics/errorRingBuffer.ts`, `src/ui/components/civilization/MapGridView.tsx`, `src/ui/components/civilization/CivilizationScreen.tsx`, `src/ui/components/SettingsModal.tsx`, `src/App.tsx`, `src/i18n/locales/en.ts`, `src/i18n/locales/vi.ts`, `__tests__/core/graphicsSettingsP820.test.ts`.

---

## Bất biến được giữ nguyên

- Kinh tế & `simulatePacing` (`10/10 +0.0%`, `RetireDip = 0%`), Zero Passive Income.
- Schema lưu trữ `v14 / fq_civilization v9`.
- `5` quyền manifest gốc (`storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen`) & `RELEASE_MAX_ERA = 'CLASSICAL'`.
- Toàn bộ dữ liệu sprite / SHA-256, `SKY_PHASE_SCHEDULE`, `MapLightingOverlay`, `MapShadowsCanvas`, `TerrainBitmapCanvas`, và hit-test bản đồ.
- Không thêm dependency runtime, không `eval`/`new Function`/tài nguyên mạng, không chuỗi GPU renderer trong diagnostics, không `Date.now()` trong pure models.

---

## Checklist kiểm tay trên Chrome MV3 thật (`>= 116`)

1. Load unpacked `dist/`, mở **Settings → Graphics**: kiểm tra mục **Khí quyển bản đồ / Map atmosphere** (`Off / Simple / Full`) và **Thời gian trong game / Game time** (`0.5× / 1× / 2× / 4× / 8×` kèm dòng *Chỉ để ngắm*).
2. Chuyển sang **8×**, mở tab **Bản đồ**: quan sát chuyển cảnh liên tục bình minh → trưa → hoàng hôn → đêm (sao lấp lánh không nằm đè lên công trình, đom đóm bay gần tán cây, quầng bloom ấm quanh đèn, không tối quá mức `0.60`).
3. Đổi `Map atmosphere` sang `Off` rồi quay lại `Full`: xác nhận bản đồ vẫn click/pan/zoom/đặt nhà bình thường (`pointer-events-none`).
4. Đổi tốc độ giữa ngày (vd `8×` → `0.5×` → `1×`): đồng hồ không bị nhảy giờ.
5. Bật `prefers-reduced-motion` trong DevTools Rendering: xác nhận hiệu ứng dừng vòng rAF động, chỉ vẽ khung tĩnh.
6. Mở **Settings → Copy diagnostics**: xác nhận khối `graphics:` có `mapAtmosphere`, `mapAtmosphereBackend: canvas2d`, `mapAtmosphereAvgMs`, `mapAtmosphereFps`, `skyClockSpeed` và không lộ URL/allowlist/GPU renderer.
