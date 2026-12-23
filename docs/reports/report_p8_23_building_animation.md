PHASE 8.23 — Building animation foundation

Báo cáo P8.22 đã được xoay vòng nguyên văn sang **`docs/reports/report_p8_22_map_atmosphere.md`** và cập nhật tham chiếu tại **`docs/reports_archive/INDEX.md`**. Không commit/push.

---

## Bảng đối chiếu tích lũy (P8.21b → P8.22 → P8.23)

| Mốc | Tệp test | Ca test (`node:test`) | `tsc --noEmit` | `simulatePacing` | `dist/` (flag OFF) | i18n EN/VI | `ErrorCode`s | Schema |
|---|---:|---:|---|---|---|---:|---:|---|
| **P8.21b** | `223` | `1,232/1,232 PASS` | `0` lỗi | `10/10 +0.0%` | `40` tệp / `2,467,712 B` | `1,600` | `178` | `v14 / civ v9` |
| **P8.22** | `225` | `1,239/1,239 PASS` | `0` lỗi | `10/10 +0.0%` | `40` tệp / `2,487,146 B` | `1,607` | `178` | `v14 / civ v9` |
| **P8.23** | **`227`** | **`1,251/1,251 PASS` (`+12`)** | **`0` lỗi** | **`10/10 +0.0%`** | **`40` tệp / `2,506,335 B` (`+19,189 B`)** | **`1,610` (`+3`)** | **`178`** | **`v14 / civ v9`** |

---

## Chặng 0 — Kiểm kê màu, va chạm & xác minh chi phí DOM

- **Tổng hợp 65 sprite Stardew V2 (Stone → Renaissance):**
  - Tổng `<rect>`: **`38,704`** (khi `hideGroundShadow: true`; `38,849` nếu tính cả hàng bóng `S`), trung bình **`595.4` rect/sprite**, lớn nhất **`1,329` rect** (`bronze_line_council_l1`).
  - SHA-256 bất biến của toàn bộ 65 ma trận sprite: **`afb6a61aae844454d9453dfdbabbfd70547ea83144d57db1ae13ddfa92f29eec`** (có unit test khóa cứng).
  - **`29` sprite** chứa ký tự nhóm lửa (`9:#d9442a`, `h:#ff8a2a`, `0:#ffc84a`, `4:#fff3b0`); **`26` sprite** chứa ký tự xanh/nước (`&:#1c6084`, `*:#2f9cbc`, `=:#86dce0`; `B:#009adc` và `C:#76e4ff` có **`0`** pixel trong bộ V2).
- **Quyết định va chạm màu (TUYỆT ĐỐI KHÔNG cycle toàn cục theo hex):**
  - Nhóm xanh (`&`, `*`, `=`) dùng chung cho cả **nước thật** (aqueduct, water mill, grand fountain, máng tôi sắt) lẫn **ngói/kính/cờ xanh** trên `iron_line_dwelling_l11_15`, `iron_line_wisdom_l11_15`, `iron_line_monument_l11_15`, `iron_line_survey_l6_10`, `iron_line_council_l2`, `iron_guildhouse`, `medieval_line_dwelling_l23_30`, `medieval_line_wisdom_l23_30`, `medieval_line_guildhouse_l13_20`, `medieval_line_amphitheater_l8_15`, `medieval_line_academy_l8_15`, `medieval_line_council_l4`, `renaissance_line_dwelling_l31_39`, `renaissance_line_wisdom_l31_39`, `renaissance_line_guildhouse_l21_29`, `renaissance_line_academy_l16_24`, `renaissance_line_council_l5`, `renaissance_line_keep_l9_17`, `renaissance_line_printing_press_l1_9`, `renaissance_line_observatory_l1_9`.
  - Nhóm lửa (`9`, `h`, `0`, `4`) va chạm với **lều đấu đỏ** (`medieval_line_amphitheater_l8_15`: 27 px `9`), **viền mạ vàng** (`renaissance_line_monument_l31_39`: 3 px `4`, `bronze_line_survey_l1_5`: 1 px `4`) và một số cửa sổ sáng.
  - → Sử dụng **mặt nạ tọa độ riêng theo sprite (`SPRITE_CYCLE_MASKS`)** lưu hoàn toàn ngoài ma trận sprite.

### Bảng kiểm kê sprite có màu lửa/nước (Stardew V2)

| Era | Sprite ID | Rects | Flame px | Water px | Quyết định P8.23 |
|---|---|---:|---:|---:|---|
| STONE | `stone_line_dwelling_l1_5` | 883 | 94 | 0 | Mask `flame` (`18,46 13×12`) |
| STONE | `stone_line_wisdom_l1_5` | 593 | 3 | 0 | Loại trừ (va chạm) |
| STONE | `stone_line_hearth_l1_5` | 74 | 33 | 0 | Mask `flame` (`4,1 9×9`) + khói |
| BRONZE | `bronze_line_hearth_l6_10` | 124 | 12 | 0 | Mask `flame` (`6,19 4×3`) + khói |
| BRONZE | `bronze_line_survey_l1_5` | 717 | 1 | 0 | Loại trừ (va chạm `4`) |
| BRONZE | `bronze_line_workshop_l1_5` | 838 | 26 | 0 | Mask `flame` (`31,40 6×4`) |
| BRONZE | `bronze_line_council_l1` | 1329 | 6 | 0 | Mask `flame` (2 chậu lửa `19,61` & `44,61`) |
| IRON | `iron_line_dwelling_l11_15` | 665 | 0 | 63 | Loại trừ (ngói/kính xanh) |
| IRON | `iron_line_wisdom_l11_15` | 434 | 0 | 94 | Loại trừ (ngói/kính xanh) |
| IRON | `iron_line_hearth_l11_15` | 112 | 11 | 0 | Mask `flame` (`6,17 4×5`, lệch pha 1) + khói |
| IRON | `iron_line_monument_l11_15` | 119 | 0 | 7 | Loại trừ (ngói xanh) |
| IRON | `iron_line_survey_l6_10` | 574 | 0 | 60 | Loại trừ (ngói xanh) |
| IRON | `iron_line_workshop_l6_10` | 647 | 52 | 18 | Mask `flame` (`34,35 5×9`) + `water` (`6,41 9×2`) |
| IRON | `iron_line_council_l2` | 1306 | 0 | 220 | Loại trừ (ngói/kính xanh) |
| IRON | `iron_aqueduct` | 360 | 0 | 138 | Mask `water` (`3,12 42×3`, `43,16 2×9`) |
| IRON | `iron_guildhouse` | 930 | 0 | 114 | Loại trừ (ngói/kính xanh) |
| CLASSICAL | `classical_line_hearth_l16_22` | 90 | 20 | 0 | Mask `flame` (`5,4 6×8`, lệch pha 2) |
| CLASSICAL | `classical_line_survey_l11_17` | 547 | 29 | 0 | Mask `flame` (`12,4 9×7`) |
| CLASSICAL | `classical_line_workshop_l11_17` | 607 | 30 | 0 | Mask `flame` (`34,30 5×6`, lệch pha 2) |
| CLASSICAL | `classical_line_aqueduct_l6_12` | 542 | 0 | 140 | Mask `water` (`3,10 42×3`, `43,13 2×10`) |
| CLASSICAL | `classical_line_council_l3` | 919 | 4 | 0 | Mask `flame` (2 chậu lửa `16,63` & `47,63`) |
| MEDIEVAL | `medieval_line_dwelling_l23_30` | 913 | 7 | 57 | Loại trừ (kính/ngói xanh) |
| MEDIEVAL | `medieval_line_wisdom_l23_30` | 427 | 0 | 25 | Loại trừ (kính xanh) |
| MEDIEVAL | `medieval_line_hearth_l23_30` | 92 | 26 | 0 | Mask `flame` (`4,1 8×7`, lệch pha 3) |
| MEDIEVAL | `medieval_line_survey_l18_25` | 505 | 37 | 0 | Mask `flame` (`12,3 8×10`, lệch pha 2) |
| MEDIEVAL | `medieval_line_workshop_l18_25` | 589 | 27 | 0 | Mask `flame` (`9,29 12×6`, lệch pha 1) + khói |
| MEDIEVAL | `medieval_line_aqueduct_l13_20` | 722 | 0 | 116 | Mask `water` (3 vùng `26,14`, `31,15`, `25,43`) |
| MEDIEVAL | `medieval_line_guildhouse_l13_20` | 1102 | 5 | 15 | Loại trừ (kính/cờ xanh) |
| MEDIEVAL | `medieval_line_amphitheater_l8_15` | 775 | 27 | 55 | Loại trừ (lều đỏ & khiên xanh) |
| MEDIEVAL | `medieval_line_academy_l8_15` | 769 | 0 | 50 | Loại trừ (kính xanh) |
| MEDIEVAL | `medieval_line_council_l4` | 1249 | 22 | 71 | Mask `flame` (2 chậu lửa `19,54` & `41,54`) |
| MEDIEVAL | `medieval_line_keep_l1_8` | 1025 | 26 | 0 | Mask `flame` (2 đuốc `13,48` & `31,48`) |
| RENAISSANCE | `renaissance_line_dwelling_l31_39` | 915 | 6 | 37 | Loại trừ (kính xanh) |
| RENAISSANCE | `renaissance_line_wisdom_l31_39` | 535 | 0 | 54 | Loại trừ (kính xanh) |
| RENAISSANCE | `renaissance_line_hearth_l31_39` | 141 | 30 | 0 | Mask `flame` (`5,6 6×5`, lệch pha 1) |
| RENAISSANCE | `renaissance_line_monument_l31_39` | 202 | 3 | 0 | Loại trừ (viền mạ vàng `4`) |
| RENAISSANCE | `renaissance_line_survey_l26_34` | 624 | 24 | 0 | Loại trừ (va chạm cửa/viền) |
| RENAISSANCE | `renaissance_line_workshop_l26_34` | 553 | 72 | 29 | Mask `flame` (`8,36 9×8`, lệch pha 3) + khói |
| RENAISSANCE | `renaissance_line_aqueduct_l21_29` | 379 | 0 | 319 | Mask `water` (3 vùng `2,2`, `19,15`, `4,30`) |
| RENAISSANCE | `renaissance_line_guildhouse_l21_29` | 911 | 0 | 36 | Loại trừ (kính xanh) |
| RENAISSANCE | `renaissance_line_academy_l16_24` | 692 | 0 | 16 | Loại trừ (kính xanh) |
| RENAISSANCE | `renaissance_line_council_l5` | 1205 | 27 | 103 | Mask `flame` (2 chậu lửa `19,56` & `41,56`) |
| RENAISSANCE | `renaissance_line_keep_l9_17` | 1267 | 20 | 33 | Mask `flame` (2 đuốc `13,49` & `30,49`) |
| RENAISSANCE | `renaissance_line_printing_press_l1_9` | 413 | 0 | 12 | Loại trừ (kính xanh) |
| RENAISSANCE | `renaissance_line_observatory_l1_9` | 811 | 19 | 73 | Loại trừ (mái/kính xanh) |

Tổng cộng **`24` sprite có mặt nạ tọa độ** (`19` lửa, `4` nước, `1` vừa lửa vừa nước: `iron_line_workshop_l6_10`) và **`5` sprite có `SMOKE_ANCHORS` xác minh đúng miệng ống khói/bếp** (`stone_line_hearth_l1_5`, `bronze_line_hearth_l6_10`, `iron_line_hearth_l11_15`, `medieval_line_workshop_l18_25`, `renaissance_line_workshop_l26_34`).

---

## Kiến trúc triển khai P8.23

### 1. Palette cycling (`simple`)
- Module thuần TS: `src/core/visuals/buildingAnimations.ts` (`CYCLE_GROUPS`, `SPRITE_CYCLE_MASKS`, `computeCycleCssVariables`).
- Một timer chung **`8 FPS` (`125 ms`)** trong `MapGridView.tsx` ghi trực tiếp CSS variables (`--fq-flame-0..3`, `--fq-water-0..2`) lên `shakeLayerRef` — **0 React re-render mỗi tick**.
- Micro-benchmark `computeCycleCssVariables`: **`0.02029 ms/tick`** (thấp hơn **`~49×`** ngân sách `1 ms/tick`).
- Khi `buildingAnimation === 'off'`: **`PixelSprite` render DOM giống hệt trước** (không có `var(--...)`, không có `<g>` thứ hai).

### 2. Khung hình delta (`full`)
- Registry sản xuất **`SPRITE_ANIMATIONS = Object.freeze({})`** (để trống theo yêu cầu; không tự vẽ animation thật).
- Định dạng cuối cùng (`src/core/visuals/buildingAnimations.ts`):
```ts
export interface SpriteAnimationPatch {
  readonly x: number;
  readonly y: number;
  readonly rows: readonly string[];
  readonly erase?: readonly SpritePatchEraseRect[];
}
export interface SpriteAnimationFrame {
  readonly patches: readonly SpriteAnimationPatch[];
}
export interface SpriteAnimationDef {
  readonly spriteId: string;
  readonly fps: number; // 2..8
  readonly loop: 'loop' | 'pingpong';
  readonly frames: readonly SpriteAnimationFrame[];
}
```
- **Cách thêm 1 animation mới (4 bước):**
  1. Khai báo `SpriteAnimationDef` (với `fps` trong `[2, 8]`, `frame 0` thường rỗng hoặc nền gốc, ký tự palette V2, `.` trong suốt, `erase` nếu thay hình).
  2. Đăng ký vào `SPRITE_ANIMATIONS[spriteId]` trong `src/core/visuals/buildingAnimations.ts`.
  3. Chạy `validateSpriteAnimationDef(def, sprite)` trong test để đảm bảo trong biên, hợp lệ ký tự và không đè hàng bóng `S`.
  4. `MapGridView` tự render `<g class="fq-anim-frame">` trong cùng `<svg>` và đổi frame theo timer chung (ưu tiên gần tâm viewport, tối đa `24` công trình).

### 3. Khói (`full`) & Giới hạn cứng
- CSS-only (`@keyframes fq-smoke-rise`, `.fq-smoke-wisp`), tắt hoàn toàn khi `prefers-reduced-motion`.
- Giới hạn: **`MAX_CONCURRENT_FRAME_ANIMATIONS = 24`**, **`MAX_SMOKE_PARTICLES_PER_ANCHOR = 3`**, **`MAX_TOTAL_SMOKE_PARTICLES = 20`**, **`MAX_SPRITE_ANIM_FPS = 8`**, **`BUILDING_ANIM_BUDGET_MS = 1` ms CPU/tick** (`WINDOW_SIZE = 60`, `MIN_SAMPLES = 24`).

### 4. Registry `GRAPHICS_EFFECTS`, Giám sát & Diagnostics
| Preset | `buildingAnimation` | Hành vi |
|---|---|---|
| `off` | `off` | Không timer, không CSS var, DOM sprite y nguyên |
| `low` | `simple` | Palette cycling lửa + nước |
| `medium` *(mặc định)* | `full` | `simple` + frame deltas + khói |
| `high` | `full` | `simple` + frame deltas + khói |

- `BuildingAnimationPerformanceMonitor` độc lập (session-only, `full → simple → off`, chỉ đo **CPU time** JS, không đo GPU raster).
- Save/backup cũ thiếu `buildingAnimation` tự fallback về giá trị của preset hiện tại (**0 tăng schema `v14 / civ v9`**).
- Diagnostics `graphics:` bổ sung `buildingAnimation`, `buildingAnimationFps`, `buildingAnimationAvgMs`, `buildingAnimationActiveCount` (tổng **`25`** dòng số/enum/boolean thuần).
- Dừng hẳn timer khi tab Map ẩn, `document.hidden`, `off`, không có công trình animation nào trong viewport, hoặc `reducedMotion`.

---

## Sửa tint mặt đất `FocusGroundCanvas` (lỗi P8.21b/22)

- Loại bỏ 2 `div` phủ toàn khung (`focus-scene-ground-tint`, `focus-scene-ground-sun-glow`).
- Thay bằng hàm thuần **`compositeGroundLightingPixels(bitmap, lighting)`** (`src/core/visuals/focusGroundRenderer.ts`), chỉ áp dụng `tintRgba` và `sunEdgeGlow` lên pixel mặt đất có **`alpha > 0`**, đánh dấu `data-ground-tint-mode="alpha-masked"`.
- Kiểm chứng số học trên **`12/12` tổ hợp** (`05:30`, `17:30`, `20:00`, `23:30` × `working`, `paused`, `resting` — `camp` `5,174` px trời + `3,706` px đất):
  - **`bleed = 0 px`** trên cả 12 mốc (bầu trời/mặt trăng/bình minh giữ nguyên `rgba(0,0,0,0)`).
  - **`tinted = 3,706 / 3,706 px`** (100% vùng đất vẫn nhận sắc giờ + mood; `tintAlpha` dao động `0.246–0.406`).

---

## Danh sách tệp thay đổi & Kiểm thử

- **Tạo mới:**
  - `src/core/visuals/buildingAnimations.ts`
  - `src/core/graphics/shader/buildingAnimationPerformanceMonitor.ts`
  - `__tests__/core/buildingAnimationP823.test.ts` (`7` test)
  - `__tests__/ui/buildingAnimationUiP823.test.ts` (`5` test)
- **Cập nhật:**
  - `src/core/graphics/graphicsSettings.ts`, `src/core/diagnostics/errorRingBuffer.ts`
  - `src/core/visuals/focusGroundRenderer.ts`, `src/ui/components/graphics/FocusGroundCanvas.tsx`
  - `src/ui/components/civilization/PixelSprite.tsx`, `src/ui/components/civilization/MapGridView.tsx`, `src/ui/components/civilization/CivilizationScreen.tsx`
  - `src/ui/components/SettingsModal.tsx`, `src/App.tsx`, `src/index.css`
  - `src/i18n/locales/en.ts`, `src/i18n/locales/vi.ts` (`+3` key: `1,610 / 1,610`)
  - `__tests__/core/graphicsSettingsP820.test.ts`
  - `docs/reports/report_p8_22_map_atmosphere.md` (xoay vòng từ `/respond.md`), `docs/reports_archive/INDEX.md`

- **Lỗi phát hiện & đã sửa trong lượt xác minh cuối:**
  - Ca `Stage 6 i18n static audit` (`__tests__/ui/fullBilingual.test.ts`) báo nhầm 3 chuỗi generic TypeScript liền nhau trên 2 dòng trong `MapGridView.tsx` (`new Set<string>()`, `new Map<...>()`). Đã tách thành biến cục bộ có `;` gọn gàng (không chạm test audit).
- **Kết quả đo thật:**
  - `tsc --noEmit`: **`0` lỗi**.
  - `compile_applet`: **Build succeeded**.
  - `npx tsx scripts/simulatePacing.ts`: **`10/10 +0.0%` PASS** (`Dip = 0%`).
  - Test suite: **`227` tệp / `1,251/1,251 PASS`** (`ui: 85/437` xác minh trực tiếp sau sửa cuối; `background: 47/298`, `core: 69/443`, `storage: 21/63`, `integration: 5/10` xanh toàn bộ).
  - QA Build (`VITE_ERA_ADVANCE=true npm run build`): **PASS** (`40` tệp / `2,506,335 B`).
  - Prod Build (`npm run clean && npm run build`): **PASS** (`40` tệp / `2,506,335 B`, tăng `+19,189 B` / `+0.77%` so với P8.22).
  - i18n EN/VI: **`1,610 / 1,610`**, `ErrorCode`s: **`178`**, Manifest permissions: **`5`** (`storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen`).
- **Giới hạn môi trường QA:** Container không có binary Chromium/Playwright và không có `.git` nên không chụp được 4 ảnh trình duyệt thật hay `git diff --stat`.

---

## Bất biến được giữ nguyên

- Kinh tế & pacing (`10/10 +0.0%`), schema `v14 / fq_civilization v9`, `5` quyền manifest, `RELEASE_MAX_ERA = 'CLASSICAL'`.
- Toàn bộ 65 ma trận sprite & SHA-256 (`afb6a61aae844454d9453dfdbabbfd70547ea83144d57db1ae13ddfa92f29eec`), hit-box `<button>`, Y-sort, overflow.
- Không sửa `MapLightingOverlay`, `MapShadowsCanvas`, `MapAtmosphereOverlay`.
- Không thêm dependency mới, không `eval`.

---

## Checklist kiểm tay trên Chrome MV3 thật (`>= 116`)

1. Load unpacked `dist/`, mở **Settings → Graphics**: kiểm tra mục **Animation công trình / Building animation** (`Off / Simple / Full`), mặc định preset `Medium → Full`.
2. Trên tab **Map**, kiểm tra lửa bếp/lò/chậu lửa/đuốc chập chờn lệch pha và nước aqueduct/máng tôi gợn sáng; các mái ngói/kính xanh và lều đỏ `amphitheater` đứng yên.
3. Kiểm tra khói nhẹ bay lên từ ống khói `Hearth` (Stone/Bronze/Iron) và `Workshop` (Medieval/Renaissance).
4. Đổi sang `Off`: công trình đứng yên hoàn toàn; click/pan/zoom/đặt nhà hoạt động bình thường.
5. Bật `prefers-reduced-motion`: không còn khói bay hay cycling động.
6. Mở **Tab Focus** ở các mốc `05:30 / 17:30 / 20:00 / 23:30` (qua `8×`): xác nhận bầu trời & mặt trăng trong trẻo, không bị ám màu tối/xỉn của mặt đất; đồi vẫn giữ tint theo giờ và trạng thái paused/resting.
7. **Copy diagnostics**: xác nhận khối `graphics:` có `buildingAnimation`, `buildingAnimationFps`, `buildingAnimationAvgMs`, `buildingAnimationActiveCount`.
