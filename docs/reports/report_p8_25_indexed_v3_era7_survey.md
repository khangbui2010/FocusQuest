PHASE 8.25 — indexed-v3 sprite format + Era 7 design survey

Báo cáo P8.24 đã được xoay vòng nguyên văn sang **`docs/reports/report_p8_24_beta_era_cap_lift.md`** (SHA-256 `c187dba3873da8587fec91fba107912957d9f52f2c3435659c67185bed0c3105`) và cập nhật tham chiếu tại **`docs/reports_archive/INDEX.md`**. Không commit/push. Không đụng `keys/`, `*.pem` hay private key.

---

## Bảng đối chiếu tích lũy (P8.24 → P8.25)

| Mốc | Tệp test | Ca test (`node:test`) | `tsc --noEmit` | `simulatePacing` | `dist/` (production) | `<rect>` 65 sprite (TB / Max) | Schema | `RELEASE_MAX_ERA` |
|---|---:|---:|---|---|---|---|---|---|
| **P8.24** | `230` | `1,264/1,264 PASS` | `0` lỗi | `10/10 +0.0%` | `40` tệp / `2,509,435 B` | `38,849` (`597.68` / `1,329`) | `v14 / civ v9` | `'RENAISSANCE'` |
| **P8.25** | **`231`** | **`1,269/1,269 PASS` (`+5`)** | **`0` lỗi** | **`10/10 +0.0%`** | **`40` tệp / `2,512,158 B` (`+2,723 B`)** | **`38,849` (`597.68` / `1,329`)** | **`v14 / civ v9`** | **`'RENAISSANCE'`** |

---

## Chặng 0 — Kiểm kê & Xác minh trước khi sửa

- **Cổng P8.24:** `/respond.md` mở đầu bằng `PHASE 8.24 — Beta Era cap lift (CLASSICAL → RENAISSANCE)`; `RELEASE_MAX_ERA = 'RENAISSANCE'` (`src/core/civilization/constants.ts:95`). Đạt.
- **Dung lượng `BUILDING_PALETTE_V2`:** `93/93` khoá ASCII = **`92` màu đặc** + **`1` bóng `'S'`**. Do ECMAScript sắp xếp khoá số (`'0'..'9'`) trước khi duyệt `Object.entries()`, thứ tự chuẩn runtime của `BASE_V2_ORDERED_HEXES` đã được khóa cứng (`02`=`0`/`#ffc84a` .. `5d`=`\`/`#8ccab0`) — còn lại **`162` slot trống** (`5e`–`ff`).
- **Phát hiện thực tế trên 65 sprite V2:** có **`23/65` sprite cũ** đặt pixel bóng nền `'S'` trên **2–6 hàng đáy** (không chỉ riêng hàng cuối `y === height - 1`). Vì vậy:
  - Quy tắc mặc định của `validatePixelSpriteData` cho sprite `indexed-v3` mới **vẫn nghiêm ngặt**: `'01'` chỉ hợp lệ ở `y === height - 1`.
  - Bổ sung cờ opt-in `allowShadowAnyRow?: boolean` trong `SpriteValidationOptions` chỉ phục vụ kiểm chứng round-trip `v2 → v3` không đụng dữ liệu cũ.
- **Rà soát `exports/`:** không có `exports/manifest.json` trong repo; hiện có `exports/README.md`, `exports/focusquest_sprites.zip` (`1,851,849 B`, SHA-256 `20f79ed30ed1aff77223dfbefba860ba0c00c583e659b0f4aa6d91ec8ee1f100`), `sheets/`, `sprites/`. P8.25 không chạy ghi đè `exports/`.

---

## Phần A — Đặc tả & Hạ tầng `indexed-v3` (không migrate dữ liệu cũ, không thêm sprite Era 7)

### 1. Bảng bố cục chỉ mục `indexed-v3` (`2` ký tự hex viết thường / pixel)

| Token | Ý nghĩa | Ràng buộc |
|---|---|---|
| `00` | Trong suốt (`.` cũ) | RGBA `(0, 0, 0, 0)`, hợp lệ mọi hàng |
| `01` | Bóng nền (`S` cũ) | RGBA `(34, 60, 26, 90)`, **mặc định chỉ hàng cuối `y === height - 1`** |
| `02`–`5d` | `92` màu đặc kế thừa `BUILDING_PALETTE_V2` | `BASE_V2_ORDERED_HEXES[parseInt(token, 16) - 2]` |
| `5e`–`ff` | Màu mở rộng theo Era (`paletteId`) | **`162` slot trống** mỗi palette (tối đa `254` màu đặc tổng cộng) |

`ERA_PALETTES_V3` hiện chỉ đăng ký `'base_v2'` (92 màu V2) — **không** đưa palette `'industrial'` vào bundle runtime khi chưa có sprite thật.

### 2. Danh sách tệp thêm / sửa
*(Lưu ý: container không có kho `.git` nên không xuất được `git diff --stat`; liệt kê đầy đủ trực tiếp.)*

- **Sửa:**
  - `src/ui/components/civilization/spriteData.ts`: thêm `'indexed-v3'`, `paletteId`, `BASE_V2_ORDERED_HEXES`, `ERA_PALETTES_V3`, `V3_TRANSPARENT_TOKEN`/`V3_SHADOW_TOKEN`, API đọc pixel thống nhất (`isIndexedV3Sprite`, `getIndexedV3Palette`, `getSpriteRowPixelCount`, `getSpritePixelToken`, `resolveSpriteTokenColor`, `getSpritePixelColor`, `iterateSpritePixels`, `convertV2MatrixToIndexedV3`), mở rộng `isTransparentOrShadowPixel`, `isOpaqueStructurePixel`, `validatePixelSpriteData` (kèm `paletteRegistry`, `allowShadowAnyRow`).
  - `src/ui/components/civilization/PixelSprite.tsx`: hỗ trợ `indexed-v3` trong `computeSpriteRects` và `PixelSprite` (bao gồm `hideGroundShadow` bỏ `'01'`, `paletteRegistry`), giữ nguyên nhánh nhanh cho `tiny_town`/`v2`.
  - `src/core/visuals/buildingAnimations.ts`: hỗ trợ `indexed-v3` trong `validateSpriteAnimationDef` (cấm ghi/ghi đè `'01'`, kiểm độ dài chẵn & dải màu) và `computeAnimationFrameRects`.
  - `src/ui/components/civilization/shadowRenderer.ts`: hỗ trợ `indexed-v3` (gồm `paletteId` trong `cacheKey`).
  - `src/ui/components/civilization/buildingRenderMath.ts`: `hitTestBuildingAtMapPixel` đọc token qua `getSpritePixelToken` + `isOpaqueStructurePixel`.
  - `src/ui/components/civilization/constructionGenerator.ts`: hỗ trợ sinh 4 giai đoạn thi công `indexed-v3` giữ nguyên `paletteId` và token map `base_v2`.
  - `tools/lib/vectorRenderers.ts`: `rasterizePixelMatrix` hỗ trợ `indexed-v3` + `paletteRegistry`.
  - `tools/export-sprites.ts`: cập nhật `licenseNote` nhận diện `indexed-v3:<paletteId>`.
  - `tools/png-to-matrix.ts`: xuất `convertPngToIndexedV3Sprite` và thêm cờ CLI `--palette-id <id> --input <png> --sprite-id <id>` (báo cáo nghiêm ngặt pixel ngoài palette & bóng sai hàng, không tự lượng tử hoá).
  - `docs/reports_archive/INDEX.md`: ghi nhận `report_p8_24_beta_era_cap_lift.md` và trỏ `respond.md` sang `P8.25`.
- **Tạo mới:**
  - `docs/sprites/INDEXED_V3_FORMAT.md`: đặc tả đầy đủ, bảng `02`–`5d` khớp 100% runtime, ví dụ `8×8`, quy tắc append-only, giới hạn và mẫu `*_matrices.md` cho artist/Claude.
  - `docs/design_era_7_industrial.md`: khảo sát & đề xuất thiết kế Era 7 (tiếng Việt).
  - `__tests__/core/indexedV3FormatP825.test.ts`: `5` ca test (inheritance `92`/`162`, round-trip `65/65`, validator edge cases, sprite mẫu `16×20` test-only qua render/SSR/shadow/hit-test/animation/construction/PNG, khóa baseline `<rect>`).
  - `docs/reports/report_p8_24_beta_era_cap_lift.md`: bản xoay vòng nguyên văn báo cáo P8.24.

### 3. Bằng chứng round-trip & `<rect>`
- **Round-trip `v2 → indexed-v3 → RGBA → SHA-256`:** **`65/65` sprite khớp tuyệt đối** (Stone `5` + Bronze `8` + Iron `10` + Classical `12` + Medieval `14` + Renaissance `16`). Khớp cả `computeSpriteRects` (default & `hideGroundShadow`) và `getSpriteShadowMaskMetrics`.
- **`<rect>` trước / sau:**
  - Mặc định: **`38,849`** tổng / **`597.68`** trung bình / **`1,329`** max (`bronze_line_council_l1`) — **0 thay đổi**.
  - `hideGroundShadow: true`: **`38,704`** tổng / **`595.45`** trung bình — **0 thay đổi**.
- **Sprite mẫu `16×20` test-only (`test_p825_indexed_v3_16x20`):** dùng 4 màu ngoài V2 (`#6b2c24`, `#c9a24b`, `#3d6870`, `#d8e8a8`), `overflowTop: 4`, hàng bóng `01` ở `y=19`; pass trọn vòng validate → SSR `PixelSprite` (giữ/ẩn `'01'`) → shadow metrics → hit-test (ăn pixel vùng overflow, trượt góc trong suốt) → animation frame-delta (chặn ghi/ghi đè `'01'`) → 4 giai đoạn thi công → rasterize PNG & `convertPngToIndexedV3Sprite`.

---

## Phần B — Khảo sát & Đề xuất Thiết kế Era 7 (`INDUSTRIAL`)

Tài liệu đầy đủ tại **`docs/design_era_7_industrial.md`** (thuần tài liệu, chưa sửa code gameplay):
- **Thực trạng repo:** `INDUSTRIAL` đã có enum (idx `6`), `ERA_BAND_WIDTHS = 11` (`upgradeCap = 50`), `coinBonusCap = 10.0 (+1000%)`, `feeCoins = 58,000` / `minFocusMinutes = 10,200`, `PATH_UNIT_COST = 14`, i18n tên Era EN/VI; **thiếu** `implemented: true`, catalog cấp 11 cho 16 dòng + 2 dòng mới, sprite/lights/animation, 3 villager Era 7, skin đường đi và nhãn công trình.
- **Đề xuất 18 slot** (~1760–1870 Cách mạng Công nghiệp Anh/châu Âu): 16 dòng kế thừa giữ nguyên footprint + 2 dòng mới (`line_rail_depot` `3×2`, `line_conservatory` `2×2`). Kích thước bội số 8, `overflowTop <= 32`.
- **Palette `industrial` dự kiến:** kế thừa `02`–`5d` + ~31 màu mới từ `5e`–`7c` (gạch đỏ nhà máy, gang/thép, đồng thau, đá khói/than, kính nhà kính/hơi nước, ánh đèn gas).
- **6 quyết định chờ chủ dự án duyệt (đều có khuyến nghị A/B):**
  - **Q1:** 1 bộ skin riêng cho Era 7 *(khuyến nghị A)* vs gộp đôi Era 7+8.
  - **Q2:** Chủ đề lịch sử ~1760–1870 *(khuyến nghị A)* vs Steampunk.
  - **Q3:** +2 dòng mới (`line_rail_depot`, `line_conservatory`, tổng 18) *(khuyến nghị A)* vs giữ 16.
  - **Q4:** Đường lát đá cuội xám + đèn ga *(khuyến nghị A)* vs đường ray chạy thật.
  - **Q5:** 3 vai trò Villager `engineer`, `machinist`, `industrialist` *(khuyến nghị A)*.
  - **Q6:** Giữ `RELEASE_MAX_ERA = 'RENAISSANCE'` trong lúc làm Era 7 *(khuyến nghị A)*.
- **Lộ trình tách nhỏ:** `P-Era7-1` (dữ liệu/palette/kinh tế/i18n) → `P-Era7-2` (18 sprite `indexed-v3`/lights/animation/hash) → `P-Era7-3` (villager/path/QA/beta.3).

---

## Kết quả build, test & pacing

- `compile_applet`: **Build succeeded**.
- `lint_applet` (`tsc --noEmit`): **`0` lỗi**.
- Full test suite: **`231` tệp, `1,269/1,269 PASS`, `0` fail, `0` skipped** (`224.4s`).
- `npx tsx scripts/simulatePacing.ts`: **`ALL 10 TRANSITIONS WITHIN TOLERANCE: PASS` (`10/10 +0.0%`)**.
- `npm run clean && npm run build`: **`dist/` `40` tệp / `2,512,158 B`** (chênh `+2,723 B` so với P8.24).
- Giới hạn môi trường: container không có `.git` và không có Chromium/Playwright (không chạy browser capture hay `git diff --stat`).

## Bất biến được giữ nguyên

- Kinh tế/pacing (`10/10 +0.0%`), schema (`v14 / civ v9`), manifest & quyền, `RELEASE_MAX_ERA` (`'RENAISSANCE'`), 65 sprite cũ & SHA-256, hit-test, không dependency mới, không `eval`, không đăng ký nội dung Era 7 vào catalog runtime.
