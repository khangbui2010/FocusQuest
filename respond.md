PHASE 8.21 — Shader foundation + dynamic sky

## 0. Chặng 0 — Kiểm tra môi trường & Mốc nền

### Hạn chế môi trường container (báo cáo trung thực)
- **Playwright / Chromium:** KHÔNG có sẵn trong container (`chromium`, `chromium-browser`, `google-chrome`, `playwright` đều thiếu). Do đó, phần khởi tạo WebGL2 thật trên GPU Chromium MV3 và ảnh chụp 6 mốc giờ trong popup **chưa thể chạy tự động tại đây**; toàn bộ toán học quỹ đạo, shader GLSL tĩnh, xử lý lỗi/context-lost mock, fallback `off`/`simple`/`full`, SSR layering, Settings, diagnostics và build đều đã kiểm chứng tự động (xem §6 checklist kiểm tay cho Khang).
- **Git:** Workspace không chứa `.git` (`fatal: not a git repository`), nên `git diff --stat` không khả dụng; danh sách tệp thêm/sửa được liệt kê đầy đủ ở §5.

### Mốc nền trước/sau P8.21
| Hạng mục | Trước (P8.20b) | Sau P8.21 (đo thật) |
|---|---|---|
| Số tệp test | `219` | **`221`** (`+2` tệp mới) |
| Tổng ca test (full `npm test`) | `1,208` | **`1,223 / 1,223 PASS`** (`0` fail, `0` skipped, `189.4s`) |
| `npm run lint` (`tsc --noEmit`) | PASS | **PASS (`0` lỗi)** |
| `simulatePacing.ts` | `10/10 +0.0%` | **`10/10 +0.0%` (`RetireDip = 0%`)** |
| Build QA (`VITE_ERA_ADVANCE=true`) | PASS | **PASS (`3.28s`)** |
| Build Production (`dist/`, cờ OFF) | `40` tệp / `2,427,716 B` | **`40` tệp / `2,457,453 B`** (`+29,737 B`, `0` dep mới) |
| Schema lưu trữ | `v14 / fq_civilization v9` | **`v14 / fq_civilization v9` (không đổi)** |
| Khóa i18n EN / VI | `1,597 / 1,597` | **`1,600 / 1,600`** (`+3` khóa `settings.graphics.*` đối xứng) |
| `ErrorCode`s | `178` | **`178` (không đổi)** |
| Quyền manifest | `5` | **`5` (`storage, alarms, notifications, declarativeNetRequest, offscreen`)** |
| `host_permissions` | `["http://*/*", "https://*/*"]` | **Không đổi** |

---

## 1. Nền tảng shader dùng lại được (`P8.22` ready)
- **`src/core/graphics/shader/webglContext.ts` (pure TS):**
  - Thuộc tính ngữ cảnh: `alpha: true`, `premultipliedAlpha: true`, `antialias: false`, `depth: false`, `stencil: false`, `powerPreference: 'low-power'`, `preserveDrawingBuffer: false`.
  - `isWebGL2Supported()`, `createSafeWebGL2Context()`, `compileSafeShader()`, `createSafeShaderProgram()`, `bindWebGLContextLossHandlers()`.
  - **Không bao giờ throw** (trả `{ ok: false, reason }`), tự xóa shader/program lỗi, **không đọc/xuất chuỗi GPU renderer/vendor** (chống fingerprinting).
- **`src/ui/components/graphics/ShaderOverlay.tsx` (React reusable):**
  - Quản lý `<canvas>`, `ResizeObserver`, trần DPR `<= 2`, trần buffer nội bộ `<= 400,000 px` (cùng downscale divisor `3` cho pixel art với `image-rendering: pixelated`).
  - 1 vòng `requestAnimationFrame` duy nhất giới hạn **`30 FPS`**.
  - `reducedMotion`: vẽ `1` khung tĩnh và dừng rAF; chỉ làm mới thưa (`>= 4s`) khi khóa lượng tử `staticDrawKey` đổi.
  - Dừng rAF tức thì khi `!isActive` (tab khác), `document.hidden` (`visibilitychange`), `webglcontextlost`, hoặc unmount; dọn sạch VAO/program/observer/listener khi unmount.

---

## 2. Bầu trời động (`FocusSceneArea` — không đụng bản đồ)
- **Model thuần (`src/core/visuals/skyRenderModel.ts`):**
  - Đọc trực tiếp `SkyState` (`SKY_PHASE_SCHEDULE` không đổi màu) và `getSunState()` (`sunModel.ts`, `fq_sky_clock`).
  - **Mặt trời:** mọc **phải (đông, `x ≈ 0.92`) → đỉnh giữa (`x = 0.50`) → lặn trái (tây, `x ≈ 0.08`)**, khớp hướng bóng đổ trên bản đồ. Mờ dần sát chân trời, ẩn dưới chân trời, sắc ấm cam/đỏ lúc bình minh/hoàng hôn.
  - **Mặt trăng:** cung đối diện lệch đúng **12 giờ game (`720m`)**, cũng mọc phải lặn trái, đạt đỉnh lúc `00:00`, mờ dần lúc chạng vạng/rạng sáng và ẩn ban trưa. Đĩa có hố va chạm cố định (không làm pha trăng).
  - *Lỗi bắt được bởi unit test:* ở mốc `05:00` (`300m`), `y` của mặt trời từng nhảy `+0.08` khi chuyển `daylight: false → true`. Đã sửa để neo liên tục tại `HORIZON_Y` khi dưới chân trời (độ mờ vẫn `= 0`).
  - **Sao:** lưới hash thủ tục, nhấp nháy nhẹ theo `timeSeconds`, cường độ phụ thuộc `darkness`, **`= 0` ban ngày**, mờ dần sát chân trời.
  - **Mây:** fBM `<= 4` tầng khối pixel, mật độ cố định theo `daySeed` (`[0.32, 0.72]`), trôi chậm (`1` chu kỳ / `180s` thực), nhuộm màu theo `tintColor` + độ sáng bầu trời.
  - **Bảo toàn trạng thái `paused` / `resting`:** `paused` giảm bão hòa (`0.55`) + pha xám lạnh (`0.28`); `resting` pha ấm đào (`0.22`).
- **Shader tĩnh (`src/core/graphics/shader/skyShaderSource.ts`):** GLSL ES 3.00 tĩnh hoàn toàn, `0` `#extension`, `0` `eval`/`new Function`/URL mạng, Bayer `4×4` ordered dithering + lượng tử `8` mức/kênh.
- **Fallback (`src/ui/components/graphics/SkyFallbackCanvas.tsx`):** Canvas 2D nhẹ (gradient + mặt trời/trăng có hố + sao tối thiểu + mây khối phẳng, `0` noise). Nếu cả WebGL2 lẫn Canvas 2D lỗi → `DynamicSkyBackdrop` trả `null`, giữ nguyên CSS gradient gốc.
- **Thứ tự lớp `FocusSceneArea.tsx` (`0` lời gọi `Date.now()`):**
  - `z-0`: `focus-scene-sky-backdrop` (CSS gradient fallback — luôn giữ cho `off`/error).
  - `z-[1]`: `DynamicSkyBackdrop` (canvas `webgl2` hoặc `canvas2d`; **`off` tạo `0` canvas / `0` rAF**).
  - `z-[2]`: SVG đồi/đồng cỏ `viewBox="0 0 360 220"` (hoặc lưới work subscenes trong suốt khi có job; ẩn mặt trời/mây SVG trùng **chỉ khi** canvas bầu trời đang bật).
  - `z-[3]`: `focus-scene-stage` (công trình, cây, dân làng, đống lửa).
  - `z-[6]`: `focus-scene-sky-scrim` (scrim tối ban đêm).
  - `z-10`: `focus-scene-status-chip` + `chime-toggle-btn` (giữ độ tương phản nền tối mờ).

---

## 3. Cài đặt đồ họa, Monitor độc lập & Diagnostics
- **Registry `GRAPHICS_EFFECTS` (`src/core/graphics/graphicsSettings.ts`):** Thêm `sky` (`levels: ['off', 'simple', 'full']`). Settings UI tự render từ vòng lặp `GRAPHICS_EFFECTS` (không hard-code dòng mới).
- **Bảng preset mới (mặc định vẫn là `medium`):**

| Preset | `shadows` | `sky` |
|---|---|---|
| `off` | `off` | `off` |
| `low` | `simple` | `simple` |
| `medium` *(mặc định)* | `full` | `full` |
| `high` | `full` | `full` |

- **Tương thích ngược & giao thức:** Save/backup cũ thiếu `effects.sky` tự sanitize về mặc định theo preset (`off→off`, `low→simple`, `medium/custom→full`). Tái sử dụng `SET_GRAPHICS_SETTINGS` (không thêm message mới), từ chối giá trị `sky` không hợp lệ bằng `INVALID_GRAPHICS_SETTINGS`.
- **Lý do tách riêng `SkyPerformanceMonitor` (`src/core/graphics/shader/skyPerformanceMonitor.ts`):** Không gộp vào `ShadowPerformanceMonitor` vì bóng đổ chỉ vẽ lại rời rạc (ngân sách `4 ms`), trong khi bầu trời động chạy liên tục `30 FPS` (ngân sách **`2 ms/khung`**). Tự hạ mức **chỉ theo phiên** `full → simple → off`, độc lập với bóng đổ, kèm thông báo & nút khôi phục riêng trong SettingsModal.
- **Diagnostics (`src/core/diagnostics/errorRingBuffer.ts`):** Thêm vào khối `graphics:` (strictly số/boolean/enum, `0` chuỗi tự do, `0` GPU renderer string):
  - `sky`: `off|simple|full`
  - `skyBackend`: `webgl2|canvas2d|css`
  - `skyAvgMs`: số thực `>= 0`
  - `skyFps`: số thực `>= 0`
  - `skyContextLost`: số nguyên `>= 0`
  - `webgl2Available`: `yes|no`

---

## 4. Xác minh tự động vs Kiểm chứng thủ công
- **Đã xác minh tự động (unit/mock/SSR):**
  - Quỹ đạo mặt trời/mặt trăng (mọc phải, lặn trái, đỉnh trưa/nửa đêm, ẩn dưới chân trời), sao theo `darkness`, mây deterministic theo ngày & trôi mượt, tính liên tục qua 6 mốc `05/07/12/17/19/22`, chế độ `paused`/`resting`, trần DPR & `400k px`.
  - GLSL ES 3.00 tĩnh (`0` `#extension`, `0` `eval`/URL, đầy đủ uniform).
  - `webglContext` mock lỗi (`no_canvas`, `webgl2_unavailable`, `shader_compile_failed`, `program_link_failed`, exception) không bao giờ throw; `webglcontextlost` gọi `preventDefault()`.
  - `SkyPerformanceMonitor` độc lập (`2 ms @ 30 FPS`, step-down `full → simple → off`, `autoQuality=false`, `contextLost`).
  - `FocusSceneArea`: `sky=off` (`0` canvas, giữ gradient + SVG gốc), `sky=simple` (`canvas2d`, ẩn mặt trời SVG trùng), `sky=full` (`webgl2` SSR + `paused`/`resting`/`reducedMotion`), `0` `Date.now()`.
  - `SettingsModal` tự render cả `shadows` và `sky`, EN/VI `1,600/1,600`, `i18nStaticGuard` PASS, `SET_GRAPHICS_SETTINGS` từ chối `sky` sai, khối `graphics:` `16` dòng hợp lệ không lộ PII.
  - Bất biến: `MapLightingOverlay.tsx` và `MapShadowsCanvas.tsx` không import/chạm shader bầu trời; `simulatePacing` `10/10 +0.0%`; schema `v14 / civ v9`; `5` quyền manifest.
- **Chưa kiểm chứng trực tiếp tại container (cần Chromium GPU thật):**
  - Kết xuất shader WebGL2 thật trên GPU (màu sắc thực tế, sao, hố trăng, mây fBM, Bayer dither) và ảnh chụp 6 mốc (`05:30`, `09:00`, `12:00`, `17:30`, `20:00`, `23:30`).
  - Đo FPS và `skyAvgMs` thực trong Chrome DevTools Performance.
  - Hành vi `webglcontextlost` thật và khả năng chuyển backend tức thì không chớp trắng.

---

## 5. Danh sách tệp thêm / sửa (thay cho `git diff --stat`)
- **Thêm mới (9):**
  - `src/core/visuals/skyRenderModel.ts`
  - `src/core/graphics/shader/webglContext.ts`
  - `src/core/graphics/shader/skyShaderSource.ts`
  - `src/core/graphics/shader/skyPerformanceMonitor.ts`
  - `src/ui/components/graphics/ShaderOverlay.tsx`
  - `src/ui/components/graphics/SkyFallbackCanvas.tsx`
  - `src/ui/components/graphics/DynamicSkyBackdrop.tsx`
  - `__tests__/core/skyShaderModelP821.test.ts`
  - `__tests__/ui/dynamicSkyP821.test.ts`
- **Cập nhật (9):**
  - `src/core/graphics/graphicsSettings.ts`
  - `src/core/diagnostics/errorRingBuffer.ts`
  - `src/i18n/locales/en.ts`, `src/i18n/locales/vi.ts`
  - `src/ui/components/FocusSceneArea.tsx`
  - `src/ui/components/TimerView.tsx`
  - `src/ui/components/SettingsModal.tsx`
  - `src/App.tsx`
  - `__tests__/core/graphicsSettingsP820.test.ts`
- **Tài liệu & xoay vòng báo cáo:**
  - `mv docs/reports/report_p8_15_fix.md docs/reports_archive/report_p8_15_fix.md`
  - `docs/reports/report_p8_20b_shadow_split.md` (xoay vòng từ `/respond.md` cũ)
  - Cập nhật `PROJECT_STATUS.md`, `docs/MILESTONE_DIGEST.md`, `docs/test_inventory.md`, `docs/reports_archive/INDEX.md`, `/respond.md`.

---

## 6. Checklist kiểm tay cho Khang trên Chrome thật (`dist/` unpacked)
1. Mở tab **Timer**, bắt đầu 1 phiên ngắn và kiểm tra bầu trời ở **`full`** qua các mốc `05:30 / 09:00 / 12:00 / 17:30 / 20:00 / 23:30`: mặt trời/trăng mọc phải lặn trái, hố trăng rõ ban đêm, sao chỉ hiện tối, mây trôi mượt, phong cách pixel-art hài hòa với đồi & trại.
2. Kiểm tra **Paused** (màu xám lạnh rõ ràng), **Break/Resting** (ấm dịu), chip trạng thái & nút chuông `z-10` đọc rõ kể cả khi mặt trời đi phía sau.
3. Vào **Settings → Graphics → Dynamic sky**: thử `Full → Simple → Off`: `Simple` dùng nét phẳng nhẹ hơn, `Off` giữ gradient + mặt trời SVG cũ và không tạo `<canvas>` trong DevTools Elements.
4. Bật `prefers-reduced-motion: reduce` trong DevTools Rendering: bầu trời đứng yên `1` khung tĩnh, CPU ~0%.
5. Chuyển sang tab **Map** hoặc thu nhỏ popup: xác nhận không thấy `requestAnimationFrame` chạy nền cho bầu trời.
6. Nhấn **Copy diagnostics** và kiểm tra khối `graphics:` có đủ `sky`, `skyBackend`, `skyAvgMs`, `skyFps`, `skyContextLost`, `webgl2Available` (không chứa tên GPU).
7. Kiểm tra bản đồ (`MapGridView`) giữ nguyên bóng đổ & đèn đêm như `P8.20b`.
