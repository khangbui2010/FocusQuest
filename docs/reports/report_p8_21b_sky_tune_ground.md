PHASE 8.21b — Sky tune + FocusSceneArea ground

## 0. Mốc nền & Môi trường
- **Mốc nền (từ `P8.21`):** `221` test files, `1,223/1,223 PASS`, `dist/` `40` files / `2,457,453 B` (flag-OFF), `1,600/1,600` EN/VI keys, `178` `ErrorCode`s, schema `v14 / fq_civilization v9`, `5` manifest permissions (`storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen`), `RELEASE_MAX_ERA = 'CLASSICAL'`.
- **Hạn chế môi trường (khai báo trung thực):** Container **không có** `chromium`/`google-chrome`/`playwright` và **không có** thư mục `.git` → không thể chụp ảnh màn hình SwiftShader/Chromium thật và không thể chạy `git diff --stat`. Danh sách kiểm tra thủ công trong Chrome được ghi rõ ở mục 6.

## 1. Tinh chỉnh Shader Bầu trời & Vòng đời WebGL2 (§2)
1. **Buổi sáng (`~07:00–11:00`) bớt chói trắng (`src/core/graphics/shader/skyShaderSource.ts`):**
   - Nguyên nhân gốc: `SKY_PHASE_SCHEDULE` pha sáng (`#dbeafe → #f0f9ff`) vốn rất sáng; cộng thêm `glow = exp(-sd * 7.2) * 0.34` khiến bầu trời bị cháy trắng.
   - Cách sửa (CHỈ trong shader, **KHÔNG** chạm `SKY_PHASE_SCHEDULE`): làm sâu nhẹ đỉnh gradient khi `daylightFactor` cao và `topLuma > 0.62` (`crispTop`), thu hẹp bán kính glow (`exp(-sd * 14.0)`), giảm cường độ glow ban ngày xuống `0.14 + uSunWarmth * 0.30` (chỉ rực ở bình minh/hoàng hôn).
2. **Bình minh (`~05:00–06:30`) tách mặt trời & làm mờ mặt trăng (`skyShaderSource.ts`, `skyRenderModel.ts`, `SkyFallbackCanvas.tsx`):**
   - Chuyển lõi mặt trời bình minh sang vàng rực bão hòa (`vec3(1.0, 0.86, 0.30)`) + viền ấm sáng để nổi bật trên nền cam mà không bị đục nâu.
   - Trong `resolveSkyRenderUniforms`, kết hợp độ mờ trăng với **độ cao mặt trời** (`sunElevationFade = 1 - smoothstep(0, 12, sun.elevationDeg)`) → mặt trăng mờ dần gọn gàng khi mặt trời mọc (đối xứng khi lặn), biến mất hoàn toàn ở `07:30`.
3. **Giảm nặng lưới Bayer 4×4 ở vùng sáng (`skyShaderSource.ts`):**
   - Điều chỉnh mức lượng tử hóa và biên độ dither theo độ sáng điểm ảnh (`outLuma`): vùng sáng (`brightFade = smoothstep(0.55, 0.92, outLuma)`) tăng `effLevels` lên tối thiểu `20.0` và hạ `ditherAmp` từ `0.65 → 0.16`.
4. **Dọn dẹp `WEBGL_lose_context` & phục hồi context thật (`src/ui/components/graphics/ShaderOverlay.tsx`):**
   - Gỡ listener trước rồi xóa VAO/program, sau đó gọi `gl.getExtension('WEBGL_lose_context')?.loseContext()` (trong `try/catch`, bỏ qua nếu đã mất context).
   - Thay nhánh `onContextRestored` chết bằng **cửa sổ chờ phục hồi `WEBGL_CONTEXT_RESTORE_GRACE_MS = 2000 ms`**: dừng rAF khi mất context, hủy timer & dựng lại shader + VAO nếu `webglcontextrestored` bắn trong 2 s; hết 2 s mới fallback sang Canvas 2D.
5. **Đồng hồ mây liên tục dùng chung (`ShaderOverlay.tsx`, `SkyFallbackCanvas.tsx`):**
   - Thêm `getSharedSkyTimeSeconds()` neo theo `performance.now()` cấp module (zero `Date.now()`), nên bật/tắt `isActive`/`reducedMotion` không làm mây giật lùi.
6. **Catch-up cuối chu kỳ cho `reducedMotion` (`ShaderOverlay.tsx`, `SkyFallbackCanvas.tsx`):**
   - Khi `staticDrawKey` đổi trong cửa sổ tiết lưu `4000 ms`, đặt `catchUpTimer` (`setTimeout(remaining)`) để vẽ nốt khung mới nhất sau khi hết hạn throttle (dọn sạch timer khi unmount).

## 2. Mặt đất Pixel-art mới cho `FocusSceneArea` (§3)
- **`src/core/visuals/focusGroundRenderer.ts` (thuần, zero DOM, zero `Date.now()`, zero `Math.random()`):**
  - Lưới pixel thấp **`120×74`** (`camp`, 0 job) và **`90×55`** (`work`, 1–4 ô việc), **0 đường cong bezier** — dùng heightmap bậc thang + Bayer 4×4:
    1. Vùng trời phía trên trong suốt hoàn toàn (`a = 0`).
    2. Đồi xa sáng màu với viền crest 1 px.
    3. Đồi gần xanh meadow đậm hơn, có cụm cỏ tối/sáng ngẫu nhiên tất định (`mulberry32` + `hash2i`).
    4. Bụi cỏ nhỏ, hoa dại và sỏi ven bãi.
    5. Bãi đất trại nâu ấm chuyển sắc ở trung tâm với rìa cỏ xen kẽ hữu cơ.
    6. Hàng đáy liền mạch tự nhiên, **không còn thanh nâu xám tối**.
  - Bảng màu Era kế thừa `hillBack`/`hillFront` (có fallback về `STONE_AGE`).
  - `resolveGroundLightingOverlay(skyState, sceneMood)` tính tint/filter/ánh viền phía mặt trời liên tục theo `SkyState` + `getSunState` (ramping `twilightWarmth` mượt từ `0` qua chân trời `05:00`/`19:00` — đã bắt và sửa lỗi nhảy `0→1` ở `05:00` qua unit test!), giữ nguyên tín hiệu `paused` (xám lạnh, giảm bão hòa) và `resting` (ấm đào).
  - Hàm `hashGroundBitmap` (FNV-1a 32-bit) phục vụ test tất định.
- **`src/ui/components/graphics/FocusGroundCanvas.tsx`:**
  - Bộ đệm bitmap giới hạn (`24` mục) khóa theo `era|variant|subIndex|grid|hillBack|hillFront`, hiển thị bằng `<canvas>` `image-rendering: pixelated` + lớp tint CSS/glow viền mặt trời. **Zero rAF loop** (không vẽ lại bitmap mỗi giây). Khi lỗi canvas → gọi `onError` để quay về SVG cũ.
- **`src/ui/components/FocusSceneArea.tsx`:**
  - Áp dụng `FocusGroundCanvas` ở **cả** cảnh 0 việc và lưới 1–4 ô việc (kể cả khi `sky: off` vẫn dùng đất pixel-art + tint CSS, chỉ ẩn sky shader canvas).
  - Giữ SVG bezier cũ làm **fallback duy nhất khi canvas lỗi** (`forceSvgGroundFallback` / `groundCanvasFailed`).
  - **Không dịch chuyển** tọa độ dân làng, công trình, công cụ, `focus-scene-stage`, `z-[6]` scrim hay chip `z-10`. Zero `Date.now()`.

## 3. Tệp thêm / sửa trong P8.21b
- **Mới:** `src/core/visuals/focusGroundRenderer.ts`, `src/ui/components/graphics/FocusGroundCanvas.tsx`, `__tests__/core/focusGroundP821b.test.ts`, `__tests__/ui/focusGroundUiP821b.test.ts`, `docs/reports/report_p8_21b_sky_tune_ground.md`.
- **Sửa:** `src/core/graphics/shader/skyShaderSource.ts`, `src/core/visuals/skyRenderModel.ts`, `src/ui/components/graphics/ShaderOverlay.tsx`, `src/ui/components/graphics/SkyFallbackCanvas.tsx`, `src/ui/components/FocusSceneArea.tsx`, `__tests__/ui/focusRunningFixes5b3.test.ts`, `__tests__/ui/dynamicSkyP821.test.ts`, `__tests__/ui/focusSceneArea.test.ts`, `docs/reports_archive/INDEX.md`.
- **Xoay vòng báo cáo:** `docs/reports/report_p8_17_qa_fixes.md` → `docs/reports_archive/`; `/respond.md` (`P8.21`) → `docs/reports/report_p8_21_shader_foundation.md`.

## 4. Lý do cập nhật test cũ
- `__tests__/ui/focusRunningFixes5b3.test.ts`, `__tests__/ui/focusSceneArea.test.ts`, `__tests__/ui/dynamicSkyP821.test.ts`: trước đây kiểm tra chuỗi SVG `L360 220 L0 220 Z` ở SSR mặc định và `sky=off` không có thẻ `<canvas` nào. Sau P8.21b, đất mặc định là `<canvas data-testid="focus-scene-ground">` (`0` rAF), còn `sky=off` có **`0` sky shader canvas** (`focus-scene-sky-canvas`). Đã cập nhật kiểm tra đất pixel-art mặc định và giữ nguyên assertion `L360 220 L0 220 Z` dưới `forceSvgGroundFallback: true`.

## 5. Kết quả kiểm thử & Build (100% XANH trước khi sang P8.22)
- `npm run lint` (`tsc --noEmit`): **0 lỗi**.
- `npx tsx scripts/simulatePacing.ts`: **`10/10 +0.0%` PASS**.
- `VITE_ERA_ADVANCE=true npm run build`: **PASS**.
- `npm run clean && npm run build` (prod, flag-OFF): **`40` files / `2,467,712 B`** (`+10,259 B` so với P8.21 `2,457,453 B`).
- `npm test`: **`1,232/1,232 PASS`, `0` fail** (`223` test files, `+9` test so với `1,223`).
- Ghi chú trung thực: lỗi `05:00` jump của `twilightWarmth` do chính unit test mới bắt được và đã sửa ngay trong cùng chặng.

## 6. Bất biến giữ nguyên & Checklist kiểm tra Chrome thủ công
- **Không đổi:** `simulatePacing`, Zero Passive Income, schema `v14 / fq_civilization v9`, `5` quyền manifest, `host_permissions`, `RELEASE_MAX_ERA = 'CLASSICAL'`, `SKY_PHASE_SCHEDULE`, sprite hashes, `MapLightingOverlay`, `MapShadowsCanvas`, dependencies runtime (`0` thêm mới).
- **Checklist kiểm tra tay trên Chrome (vì container không có Chromium):**
  1. Timer tab lúc `05:30` (bình minh): mặt trời vàng rực nổi trên nền cam, mặt trăng mờ dần gọn gàng.
  2. Timer tab lúc `09:00` (sáng): bầu trời xanh dịu không cháy trắng, mây rõ nét, vùng sáng không lộ lưới dither nặng.
  3. Timer tab lúc `12:00 / 17:30 / 22:00`: mặt đất pixel-art sắc nét (`image-rendering: pixelated`), đáy liền mạch không vạch tối, đổi sáng mượt.
  4. Kiểm tra cảnh `0` việc và lưới `1–4` việc × `working / paused / resting` × `sky: off / simple / full`: vị trí dân/công trình/công cụ giữ nguyên.
  5. Bật `reducedMotion`, đổi giờ nhanh rồi chờ `4 s`: khung trời cập nhật nốt đúng trạng thái cuối; bật/tắt `sky` nhiều lần không rò WebGL context.
