PHASE 8.23b — Work grid per-cell skies + dividers

Báo cáo P8.23 đã được xoay vòng nguyên văn sang **`docs/reports/report_p8_23_building_animation.md`** và cập nhật tham chiếu tại **`docs/reports_archive/INDEX.md`**. Không commit/push.

---

## Bảng đối chiếu tích lũy (P8.22 → P8.23 → P8.23b)

| Mốc | Tệp test | Ca test (`node:test`) | `tsc --noEmit` | `simulatePacing` | `dist/` (flag OFF) | i18n EN/VI | `ErrorCode`s | Schema |
|---|---:|---:|---|---|---|---:|---:|---|
| **P8.22** | `225` | `1,239/1,239 PASS` | `0` lỗi | `10/10 +0.0%` | `40` tệp / `2,487,146 B` | `1,607` | `178` | `v14 / civ v9` |
| **P8.23** | `227` | `1,251/1,251 PASS` | `0` lỗi | `10/10 +0.0%` | `40` tệp / `2,506,335 B` | `1,610` | `178` | `v14 / civ v9` |
| **P8.23b** | **`229`** | **`1,259/1,259 PASS` (`+8`)** | **`0` lỗi** | **`10/10 +0.0%`** | **`40` tệp / `2,511,952 B` (`+5,617 B`)** | **`1,610`** | **`178`** | **`v14 / civ v9`** |

---

## Chặng 0 — Xác minh (4 mục)

Đã xác nhận P8.23 đã có trong repo (`respond.md` mở đầu bằng `PHASE 8.23 — Building animation foundation`).

1. **Cấu trúc lưới thật (`getWorkSceneGridClass`, `computeWorkSubSceneLayout`):**
   - `1 → 1×1`, `2 → 2×1`, `3 → 3×1`, `4 → 2×2`, `5–6 → 3×2`.
   - `computeWorkSubSceneLayout` tính kích thước nguyên px cho `villagerSizePx`, `subjectWidthPx`, `subjectHeightPx`, `toolSizePx`, `gapPx` chỉ từ `{ jobCount, subjectFootprint }`, hoàn toàn **độc lập với kích thước container**.
   - **Không đổi geometry:** giữ nguyên `gap-[2px]` trên `focus-work-grid`; vẽ đường kẻ bằng lớp phủ `position: absolute; inset: 0; pointer-events: none; z-[7]` ngay trên khe giữa các ô (nằm trên `focus-scene-sky-scrim` `z-[6]` để không bị làm tối vào ban đêm, nằm dưới chip trạng thái/nút chuông `z-10`).
2. **Một context WebGL2 duy nhất (`gl.viewport` + `gl.scissor`):**
   - Giữ đúng **1 thẻ `<canvas>` và 1 WebGL2 context** cho mọi số lượng ô `1..6` (không tạo 4 context).
   - Khi `workCellCount >= 2`, `ShaderOverlay` chạy chế độ `manualDraw={true}` để `DynamicSkyBackdrop` bật `gl.SCISSOR_TEST`, lặp qua từng ô với `gl.viewport` + `gl.scissor` + uniform riêng (không cần thêm uniform GLSL mới!), gọi `gl.drawArrays(gl.TRIANGLES, 0, 3)`, rồi `gl.disable(gl.SCISSOR_TEST)` trong `finally`.
   - Hình học ô lấy qua `ResizeObserver` trên `focus-work-grid` ghi vào mutable ref `workCellRectsRef` (0 React re-render khi resize); có fallback toán học bằng công thức chia đều tôn trọng `gapCssPx = 2` khi SSR hoặc trước lần đo đầu.
3. **Chi phí & trần pixel (`<= 400k px` tổng):**
   - Vẫn dùng chung 1 buffer của container qua `computeSkyBufferSize(cssW, cssH, dpr, { divisor: 3, maxPixels: 400_000 })`; nhờ `gl.scissor`, mỗi fragment chỉ được tô đúng **1 lần**, tổng pixel toàn khung vẫn **`<= 400,000 px`** dù chia 2/3/4 ô.
   - Micro-benchmark JS thuần (`computeSkyCellViewports` + `resolveCellSkyUniforms` cho 4 ô, trung bình 2,000 vòng): **`0.01176 ms/frame`** (mock/Node CPU — chi phí rất nhỏ so với ngân sách **`2 ms/frame`**; chưa đo GPU raster do môi trường thiếu Chromium).
4. **Fallback Canvas 2D (`SkyFallbackCanvas`):**
   - Khi `workCellCount >= 2`, dùng cùng `computeSkyCellViewports(..., origin: 'top-left')`, lặp từng ô với `ctx.save() → ctx.beginPath(); ctx.rect(...); ctx.clip(); ctx.translate(...) → drawSimpleSky(...) → ctx.restore()` với sao/mây seed riêng và offset mặt trời/trăng riêng theo từng ô.

---

## Thiết kế cuối P8.23b

### 1. Bầu trời riêng từng ô (`src/core/visuals/skyRenderModel.ts`)
- **Đồng nhất thời gian:** mọi ô dùng chung `topColor`, `bottomColor`, `tintColor`, `darknessNorm`, `starIntensity`, `sun.y`, `moon.y`, `desaturate`, `moodTint`, `moodTintStrength`.
- **Phân biệt bố cục theo ô (deterministic, 0 `Math.random`, 0 `Date.now`):**
  - `computeCellSkySeed(daySeed, subIndex, cellCount)`: giữ nguyên `daySeed` khi `cellCount <= 1`; khi `cellCount >= 2` tính `daySeed + (idx + 1) * 101 + idx * idx * 37` để mây, chòm sao và pha nhấp nháy sao tách biệt rõ rệt giữa các ô.
  - `cloudDensity`: dao động nhẹ theo seed ô trong khoảng **`[0.30, 0.74]`**.
  - `CELL_BODY_X_OFFSETS = [-0.14, +0.12, -0.08, +0.15, -0.12, +0.09]` (biên độ trong `[0.08, 0.15]`), giữ nguyên chiều quỹ đạo đông→tây (phải→trái) và cao độ từ `getSunState`.
  - Biên an toàn theo tỉ lệ ô: `safeMarginX = clamp(0.09 / max(0.5, cellAspect), 0.10, 0.20)` giúp đĩa mặt trời/trăng không rơi ra ngoài khung ở ô hẹp `3×1` — không ô nào bị trống.
- **Bảo toàn hồi quy 1 ô:** khi `cellCount <= 1`, `resolveCellSkyUniforms` trả nguyên object `base`, `ShaderOverlay` chạy `manualDraw = false`, `data-sky-cells` không xuất hiện.
- **Mẫu giá trị thật (`daySeed = 3`, lưới `2×2`, `aspect = 2.0`):**
  - `05:30`: `c0 sunX=0.777/seed=104 | c1 sunX=0.900/seed=242 | c2 sunX=0.837/seed=454 | c3 sunX=0.900/seed=740`
  - `12:00`: `c0 sunX=0.360/seed=104 | c1 sunX=0.620/seed=242 | c2 sunX=0.420/seed=454 | c3 sunX=0.650/seed=740`
  - `17:30`: `c0 sunX=0.100/seed=104 | c1 sunX=0.224/seed=242 | c2 sunX=0.100/seed=454 | c3 sunX=0.254/seed=740`
  - `23:30`: `c0 moonX=0.407/seed=104 | c1 moonX=0.667/seed=242 | c2 moonX=0.467/seed=454 | c3 moonX=0.697/seed=740`
- **Mặt đất liền đáy ô:** thêm `object-bottom` cạnh `object-cover` trên `FocusGroundCanvas` để đường đồi luôn bám sát đáy ô kể cả ở bố cục `3×1` cao/hẹp.

### 2. Đường kẻ phân chia tương phản (`FocusSceneArea.tsx`)
- Áp dụng cho **mọi mức `sky` (kể cả `off`)** khi có `>= 2` ô công việc; không render với `0/1` ô.
- Kiểu đường đôi phong cách pixel-art cố định theo px CSS (`3px`, sắc nét ở mọi DPR):
  - Lõi tối ở giữa **`1px solid #0b132b`** (tương phản rõ trên trời trắng ban ngày).
  - Hai viền sáng kem hai bên **`1px solid rgba(255, 250, 235, 0.86)`** (nổi rõ trên trời đen ban đêm).
- Nền khe `gap-[2px]` đổi sang `bg-[#0b132b]/90` khi `count >= 2` (giữ `bg-slate-900/20` khi `count <= 1`).
- Lớp `focus-work-dividers` đặt ở **`z-[7]`** (`pointer-events-none`): nằm trên `focus-scene-sky-scrim` (`z-[6]`) nên không bị tối xỉn ban đêm, nằm dưới chip trạng thái/nút chuông (`z-10`), không chạm timer chip từng ô, không thay đổi kích thước hay vị trí subject/villager/tool.

### 3. Giảm lưới Bayer ban đêm (`skyShaderSource.ts`)
- Bổ sung `float darkFade = 1.0 - smoothstep(0.14, 0.42, outLuma);`:
  - Khi nền tối (`outLuma <= 0.14`): nâng mức lượng tử lên `max(levels * 3.0, 24.0)` và hạ `ditherAmp` xuống `0.14` để loại bỏ lưới chấm ô vuông tối.
  - Khi nền sáng (`outLuma >= 0.42`): `darkFade = 0.0`, giữ nguyên **100% thông số P8.21b**.
  - Không đổi bảng màu `SKY_PHASE_SCHEDULE`. Không thêm uniform GLSL mới.

---

## Tệp thêm/sửa

- **Tạo mới:**
  - `__tests__/core/workGridSkyP823b.test.ts` (`5` test)
  - `__tests__/ui/workGridSkyUiP823b.test.ts` (`3` test)
- **Cập nhật:**
  - `src/core/visuals/skyRenderModel.ts`
  - `src/core/graphics/shader/skyShaderSource.ts`
  - `src/ui/components/graphics/ShaderOverlay.tsx`
  - `src/ui/components/graphics/DynamicSkyBackdrop.tsx`
  - `src/ui/components/graphics/SkyFallbackCanvas.tsx`
  - `src/ui/components/graphics/FocusGroundCanvas.tsx`
  - `src/ui/components/FocusSceneArea.tsx`
  - `docs/reports/report_p8_23_building_animation.md` (xoay vòng từ `/respond.md`), `docs/reports_archive/INDEX.md`

---

## Kiểm thử, build, số đo & giới hạn môi trường

- **Đo thật trên đĩa:**
  - `tsc --noEmit` (`lint_applet`): **`0` lỗi**.
  - `compile_applet`: **Build succeeded**.
  - `npx tsx scripts/simulatePacing.ts`: **`ALL 10 TRANSITIONS WITHIN TOLERANCE: PASS` (`+0.0%`)**.
  - Full test suite (**`229` tệp, `1,259/1,259 PASS`, `0` fail**):
    - `core + ui`: **`888/888 PASS`** (`135.4s`).
    - `background + storage + integration`: **`371/371 PASS`** (`28.9s`).
  - QA Build (`VITE_ERA_ADVANCE=true npm run build`): **PASS**.
  - Prod Build (`npm run clean && npm run build`): **PASS**, `dist/`: **`40` tệp / `2,511,952 B`** (`+5,617 B` / `+0.22%` so với P8.23).
  - Micro-benchmark JS (mock, không gồm GPU raster): **`0.01176 ms/frame`** cho tính viewport + 4 gói uniform ô.
- **Lưu ý sửa nhanh trong lượt:** Test mới `workGridSkyP823b.test.ts` ban đầu khớp nhầm chữ `Date.now` trong comment JSDoc đầu file `skyRenderModel.ts`; đã strip comment trước khi kiểm tra mã thực thi.
- **Giới hạn môi trường QA:** Container không có binary Chromium/Playwright và không có kho `.git` nên không thể chụp ảnh QA trình duyệt thật (2×2 / 2×1 / 1 ô ở 05:30/12:00/17:30/23:30) hay xuất `git diff --stat`. Đã kiểm chứng toàn bộ bằng unit test, SSR 1–4 ô × 3 mức `sky` × 3 mood, và mock đếm `getContext('webgl2') === 1` với 4 lần `viewport/scissor/drawArrays`.

---

## Bất biến được giữ nguyên

- Kinh tế & `simulatePacing` (`10/10 +0.0%`), schema `v14 / fq_civilization v9`, `5` quyền manifest, `RELEASE_MAX_ERA = 'CLASSICAL'`.
- Toàn bộ 65 sprite & SHA-256 (`afb6a61aae844454d9453dfdbabbfd70547ea83144d57db1ae13ddfa92f29eec`).
- Toạ độ và kích thước subject/villager/tool trong mọi ô (1, 2, 3, 4 ô) không đổi across `off/simple/full`.
- Không thêm mục Settings mới, không dependency mới, không `eval`, không đụng `MapLightingOverlay`, `MapShadowsCanvas`, `MapAtmosphereOverlay`.
- Cảnh 1 ô (và cảnh 0 job) giữ nguyên y hệt P8.21b/P8.23.

---

## Checklist chủ dự án kiểm tay trên Chrome MV3 (`>= 116`)

1. Mở 4 job song song (`2×2`) ở chế độ **`sky: Full`** (dùng `8×` xem `05:30 / 12:00 / 17:30 / 23:30`): xác nhận cả 4 ô đều có mặt trời/mặt trăng riêng, vị trí hơi khác nhau nhưng vẫn đồng bộ đông→tây, mây và chòm sao khác nhau.
2. Quan sát đường kẻ chia ô ở cả ban ngày trời trắng (`12:00`) lẫn ban đêm (`23:30`): đường đôi tối + kem 3px phải sắc nét, không bị tối xỉn bởi scrim, không đè chip `FOCUSING` / nút chuông / đồng hồ từng ô.
3. Chuyển sang **`sky: Simple`** (Canvas 2D) và **`sky: Off`** (CSS): `Simple` vẫn có bầu trời riêng từng ô; `Off` vẫn có đường kẻ tương phản rõ ràng; chuyển `1` job xác nhận cảnh giống hệt trước đây.
4. Kiểm tra nền trời đêm (`23:30`) xem lưới chấm vuông Bayer đã mượt sạch chưa, và đường đồi mỗi ô (`2×1`, `3×1`, `2×2`) có bám khít đáy ô không.
5. Kiểm tra trên máy yếu: xác nhận `skyAvgMs` trong Copy diagnostics vẫn ổn định dưới ngưỡng `2 ms`, chỉ tạo 1 WebGL context khi mở/đóng popup nhiều lần.
