PHASE 7.9d — Đường kiểu ray (RAIL-CODE)

> **Trạng thái:** Hoàn tất trọn vẹn **Chặng 0 → Chặng C + Kiểm định toàn phần** theo đặc tả [`docs/design_path_rail.md`](./docs/design_path_rail.md) và **`6` quyết định Phương án A** của Chủ dự án. Giữ nguyên `100%` cân bằng kinh tế (`simulatePacing.ts` `10/10 +0.0%`), giữ nguyên toàn bộ cơ chế `P8.5` (`PathBitmapCanvas` tại `z-[1]` dưới Y-sort công trình/dân `map-shake-layer` và `MapLightingOverlay` `z-[800]`), nâng Storage Schema lên **`v13`** (`fq_civilization: v8`), và giữ **`ERA_ADVANCE_ENABLED = false`** mặc định trong production `dist/`.

---

## 1. Kết quả Từng Cổng Chặng (Chặng 0 → A → B → C)

| Chặng | Cổng kiểm tra bắt buộc | Kết quả thực đo |
|---|---|---|
| **Chặng 0 — Dọn nền & Gỡ `P7.9b`** | Xóa tệp chết `DurationPresetChips.tsx`, gỡ 100% `P7.9b` (`PATH-CORNER`, `cornerMask`, `64×80` Row 4), giữ `v12_pathEraStyleSchema.ts`, sửa assertion `Schema 7→8 / 12→13` ở 6 test cũ | **`39/39` test kiểm tra PASS**, **`0` lỗi `tsc --noEmit`**, `0` tham chiếu còn sót tới `DurationPresetChips` / `cornerMask` / `64×80` Row 4 |
| **Chặng A — Lõi Ray & Sprite `64×64`** | Đầy đủ `9` ca biên `(a)–(i)` (`applyRailStroke`, `toggleRailEdge`, `clearNeighborRailBits`, `reconcileRailAdjacencyOnCommit`, `sanitizeRailTopology`, `computeEffectiveRailPathsForPreview`) + `16` biến thể `8px` (`64×64`) | **`pathRailRules.test.ts` (`5/5` PASS)** + **`pathSystem.test.ts` (`5/5` PASS)**, thuần `26` màu `TINY_TOWN_PALETTE` |
| **Chặng B — Schema `v13 / civ v8` & SW/Client Parity** | Migration `v11→v12→v13`, tự chữa save bất đối xứng, atomicity `CONFIRM_PLACEMENTS` / `REMOVE_PATHS` / `UPDATE_PATH_CONNECTIONS` / `ADVANCE_ERA` | **`v13Migration.test.ts` (`2/2` PASS)** + **`pathTransactions.test.ts` (`4/4` PASS)** + **`errorCodesAndTranslator.test.ts` (`4/4` PASS)** |
| **Chặng C — Renderer, UI `Cắt/Nối`, Docs & Final Gate** | `npm run lint`, `npm test -- --run`, `simulatePacing.ts`, `i18nStaticGuard`, `2×7` song song lộ `8px` cỏ ở Draft & Confirmed, Perf `< 20ms`, `build` `OFF` & `ON` | **`npm run lint` `0` lỗi · `1,001/1,001 PASS` (`174` tệp) · `10/10 +0.0%` · `dist/` `33` tệp / `2,003,212 B`** |

---

## 2. Dọn sạch `P7.9b` & Tệp Chết (`Chặng 0`)

- **Xóa tệp chết từ `P4.x`:** Kiểm tra không còn import nào rồi xóa `src/ui/components/DurationPresetChips.tsx` (chấm dứt cả `5` lỗi `TS2345` lẫn fail `i18nStaticGuard.test.ts:104`).
- **Gỡ bỏ hoàn toàn `P7.9b` (`PATH-CORNER`):**
  - Xóa tệp test `__tests__/ui/pathCornerAutoTile.test.ts` (`5` ca).
  - Gỡ khỏi `src/core/civilization/pathRules.ts`: `PATH_CORNER_NE/SE/SW/NW`, `PATH_CORNER_VARIANTS`, `PathAutoTileMask`, `computePathCornerMask`, `computePathCornerMaskMap`, `computePathAutoTileMasks`, `recomputePathNeighborhoodMasks`.
  - Gỡ khỏi `src/ui/components/civilization/pathSprites.ts` & `pathBitmapRenderer.ts`: `cornerRow: 4` (`64×80`), `PathCornerSpriteSpec`, `curbSpans`, `cutoutSpans`, `buildCornerNotchMatrix`, `getPathCornerSpriteSpec`, `getAllPathCornerSpritesForEra`, `sheetSupportsCornerRow`, phần tư góc khít `10px`, và `isCellFilled` kẹp biên; khôi phục `PATH_ERA_SPRITESHEET_HOOKS` về **`rows: 4, 64×64`**.
  - Thay `PathGallerySection` trong `SpriteGallery.tsx` từ `2×5` mảng đặc / `Row 4 Notches` sang `5` demo Đường kiểu ray `64×64`.
- **Xoay vòng báo cáo (`docs/WORKFLOW.md`):** Dọn `6` bản trùng SHA-256 trong `docs/reports/`, lưu `/respond.md` (`P8.5 / ART-4`) → `docs/reports/report_p8_5_overflow.md`, đưa `report_p7_8b_build_bar.md` → `docs/reports_archive/` (#83, giữ đúng `6` báo cáo tại `docs/reports/`).

---

## 3. Hiện thực hóa `6` Quyết định Phương án A & Quy tắc `J1–J4` (`Chặng A–C`)

1. **Quyết định #1 (`Cắt/Nối` Persistence — `UPDATE_PATH_CONNECTIONS` vs Draft):** Cạnh `placed ↔ placed` gửi ngay `UPDATE_PATH_CONNECTIONS` qua `CivilizationCoordinator` & `extensionClient.ts` (`StorageMutex` + `clientTxId` chống lặp, `confirmed = true` ngay cả khi `draftPaths = 0`); cạnh chạm `draftPaths` (`draft ↔ draft` hoặc `draft ↔ placed`) lưu trực tiếp trong `fq_build_draft` (hỗ trợ `Undo` / `Clear All`).
2. **Quyết định #2 & `J4` (`blocked` thắng `brush`):** `connectIfNotBlocked` trong `applyRailStroke` từ chối nối bất kỳ cạnh nào có bit `blocked` ở một trong hai đầu; muốn nối lại khe đã cắt phải bấm trực tiếp lên cạnh đó bằng công cụ **`Cắt/Nối`**.
3. **Quyết định #3 & `J2` (`Single Tap`):** Tap đơn `1` ô trống (`rawTrace.length === 1` & `addedOrder.length === 1`) chỉ tự nối với hàng xóm là **đầu mút cụt thẳng hàng** (`popcount(nb.conn) === 1` và bit mở hướng đúng về ô mới); cạnh hông đường đang chạy hoặc ô cô lập giữ `conn = 0`.
4. **Quyết định #4 (Bề rộng ray `8px` & Khe cỏ `8px`, `TINY_TOWN_PALETTE`):** `pathSprites.ts` dùng `ROAD_MIN = 4, ROAD_MAX = 11` (`8px` thân = `6px` lòng + `1px` viền 2 phía), chừa `4px` trong suốt mỗi phía nên 2 đường song song kề nhau luôn lộ **`8px` khe cỏ (`50%` ô)**, `100%` thuộc `26` hex `TINY_TOWN_PALETTE`.
5. **Quyết định #5 & `J3` (`Head-on Stop`):** Bật mặc định (`autoConnectHeadOnTip = true`) — khi bước cuối của `rawTrace` hướng thẳng vào ô Đường có sẵn ngay phía trước (và cạnh không `blocked`), tự nối nối tiếp khi thả chuột.
6. **Quyết định #6 (Tẩy / Đè ô giữa):** `clearNeighborRailBits` xóa **cả `conn` lẫn `blocked`** hướng về ô bị tẩy hoặc bị công trình mới đè ở cả `Draft`, `REMOVE_PATHS`, và `CONFIRM_PLACEMENTS`.
7. **Quy tắc `J1` & `Shift` Lock:** `MapGridView.tsx` ghi `liveRawTrace` gồm cả các ô Đường cũ (`placed ∪ draft`) mà con trỏ đi qua (nội suy `interpolateManhattanPath`, hỗ trợ giữ `Shift` khóa trục). Kéo từ/qua ô cũ tạo ngã rẽ `L / T / +` chuẩn; hai nét song song không giao nhau giữ `conn` ngang `[2, 10..10, 8]` hoàn toàn độc lập.

---

## 4. Schema `v13 / Civ v8`, Action mới & ErrorCode (`Chặng B`)

- **Schema & Migration (`src/storage/migrations/v13_pathRailConnSchema.ts`, `migrationRunner.ts`, `civilizationState.ts`):**
  - Nâng `CURRENT_SCHEMA_VERSION = 13` và `CURRENT_CIVILIZATION_SCHEMA_VERSION = 8` (giữ nguyên `v12_pathEraStyleSchema.ts` cho chuỗi `v11 → v12 → v13`).
  - Migration `v12 → v13`: giữ nguyên mọi ô Đường đã có bit `conn` hợp lệ hoặc tự suy `conn` từ 4 hướng kề bằng `computeLegacyAdjacentConnMask` cho đường `P7.9` cũ (không làm đứt mạng đường đang chơi), chuẩn hóa đối xứng `sanitizeRailTopology` (`blocked` hợp, `conn` giao, `(conn & blocked) === 0`), bảo toàn nguyên vẹn `Economy`, `Draft`, và tự chữa save lỗi.
- **Giao dịch Nguyên tử (`civilizationCoordinator.ts`, `extensionClient.ts`, `messages.ts`):**
  - Thêm `UPDATE_PATH_CONNECTIONS` (`edgeA`, `edgeB`, `connected?`, `clientTxId`) dưới `StorageMutex` + vòng đệm `processedClientTxIds`; cập nhật đồng thời `CONFIRM_PLACEMENTS` (`reconcileRailAdjacencyOnCommit` cộng đối xứng `conn`/`blocked` với hàng xóm đặt trước) và `REMOVE_PATHS` (`clearNeighborRailBits`).
- **Mã lỗi & i18n (`src/types/errors.ts`, `src/i18n/errorTranslator.ts`, `src/i18n/locales/{en,vi}.ts`):**
  - Bổ sung **`CIV_INVALID_UPDATE_PATH_CONNECTIONS_PAYLOAD`** → tổng cộng **`166` `ErrorCode`** có bản dịch EN/VI đầy đủ.
  - Bổ sung **`5` khóa i18n EN/VI** (`civ.buildBar.statusPathUnlinkingHint`, `civ.buildBar.pathUnlinkBtn`, `civ.buildBar.pathUnlinkAria`, `civ.map.cutEdgeHint`, `civ.map.linkEdgeHint`) → tổng cộng **`1,341`** khóa parity `100%`.

---

## 5. Bảng 16 Biến thể `64×64` cho Giai đoạn Vẽ `P8.4` (`PATH_BITMASK_VARIANTS`)

| `conn` | `slug` | `(col, row)` | Pixel gốc `(x, y)` | Hướng nối |
|---:|---|---|---:|---|
| **`0`** | `isolated` | `(0, 0)` | `(0, 0)` | Không nối (Pad tròn `8×8` ở `[4..11]`) |
| **`1`** | `end_n` | `(1, 0)` | `(16, 0)` | `N` |
| **`2`** | `end_e` | `(2, 0)` | `(32, 0)` | `E` |
| **`3`** | `corner_ne` | `(3, 0)` | `(48, 0)` | `N + E` |
| **`4`** | `end_s` | `(0, 1)` | `(0, 16)` | `S` |
| **`5`** | `straight_ns` | `(1, 1)` | `(16, 16)` | `N + S` |
| **`6`** | `corner_es` | `(2, 1)` | `(32, 16)` | `E + S` |
| **`7`** | `tee_nes` | `(3, 1)` | `(48, 16)` | `N + E + S` |
| **`8`** | `end_w` | `(0, 2)` | `(0, 32)` | `W` |
| **`9`** | `corner_nw` | `(1, 2)` | `(16, 32)` | `N + W` |
| **`10`** | `straight_ew` | `(2, 2)` | `(32, 32)` | `E + W` |
| **`11`** | `tee_new` | `(3, 2)` | `(48, 32)` | `N + E + W` |
| **`12`** | `corner_sw` | `(0, 3)` | `(0, 48)` | `S + W` |
| **`13`** | `tee_nsw` | `(1, 3)` | `(16, 48)` | `N + S + W` |
| **`14`** | `tee_esw` | `(2, 3)` | `(32, 48)` | `E + S + W` |
| **`15`** | `cross_nesw` | `(3, 3)` | `(48, 48)` | `N + E + S + W` |

> Đường dẫn hook PNG tại `PATH_ERA_SPRITESHEET_HOOKS`: `/assets/sprites/paths/path_<bronze|iron|classical|medieval|renaissance>_packed.png` (`64×64`, `4×4` ô `16×16`, `bitmaskConvention: 'N1_E2_S4_W8'`).

---

## 6. Kết quả Đo Thực Tế `9` Ca Biên, Hiệu năng Canvas & Gói `dist/`

- **`9` ca biên thuật toán & UX (tất cả PASS trong `pathRailRules.test.ts` + `pathUiAndPerf.test.ts`):**
  1. **(a) Hai hàng song song `2×7` (`(0..6, 0)` & `(0..6, 1)`):** `bitmask ∈ {2, 10, 8}` (`0` bit N/S), **`0` pixel thân đường trong dải cỏ `y=[12..19]`** ở cả **Draft** lẫn **Confirmed** → khe cỏ **`8px`** liền mạch.
  2. **(b–e) Ngã rẽ `L`, `T` (`J1` & `J3`), `+`, Vòng kín `2×2`/`3×3`:** Tạo đúng `conn` đối xứng hai phía trên toàn bộ vòng và ngã rẽ.
  3. **(f) Vật cản công trình/ghost/khóa:** Ngắt liên kết sạch tại ô bị chặn, không tự băng xuyên nhà.
  4. **(g) Cầu nối & `Cắt/Nối`:** `hitTestRailEdgeAtFraction` (`<= 0.42`) bắt đúng biên 2 ô liền kề (từ chối biên giáp ô trống); toggle `Cắt` (`blocked`) và `Nối` lại đối xứng cả `placed ↔ placed` lẫn `draft`.
  5. **(h–i) `Undo` nét kéo & Tẩy ô giữa (`Decision #6`):** `Ctrl+Z` rút nét phụ tự đưa hàng xóm từ `T` về đường thẳng; tẩy ô giữa xóa sạch cả `conn` lẫn `blocked` trên 4 hàng xóm.
- **Benchmark Canvas (`buildPathBitmapPlan` + `renderPathBitmapIfNeeded`):**
  - **`250` ô Đường:** **`3.028 ms`** (`17,432` `fillRect`), lặp lại cùng plan (mô phỏng pan/zoom) → **`drawn: false` (`0` redraw)**.
  - **`500` ô Đường:** **`9.425 ms`** (`34,963` `fillRect`), dưới ngưỡng `20 ms` hơn `2.1×`; lặp lại → **`drawn: false` (`0` redraw)**.
- **Kiểm định toàn repo & Build cuối cùng:**
  - `npm run lint` (`tsc --noEmit`): **`0` lỗi**.
  - `npm test -- --run`: **`1,001 / 1,001 PASS` (`0` FAIL)** trên **`174`** tệp (`84,939.94 ms`).
  - `npx tsx scripts/simulatePacing.ts`: **`EXIT 0`** (`10/10` Era **`+0.0%`**).
  - `VITE_ERA_ADVANCE=true npm run build`: **`PASS`** (`1,827` modules, `1.07s`).
  - `npm run clean && npm run build`: **`PASS` (`33` tệp / `2,003,212 B`)**, **`ERA_ADVANCE_ENABLED = false`** mặc định, `0 B` dev/`art_src/`/`exports/`.

---

## 7. Rủi ro & Checklist Kiểm tay Chrome (`>= 116`)

- **Rủi ro đã rà soát:** Save v11/v12 nâng lên v13 suy dẫn đúng kết nối cũ (chưa từng lưu khe cắt tay), còn đường song song từng vẽ trước đây chỉ cần quét nhanh bằng `Cắt/Nối` hoặc tẩy rải lại nếu muốn tách khe `8px`; khi kéo chuột rất nhanh vẫn đã qua `interpolateManhattanPath` nên không rơi bước.
- **Checklist QA Chrome thật (`400×600px` & zoom `100%/125%/150%`):**
  1. Mua Đường ở `BRONZE_AGE` (`2C/ô`), bật Cọ Đường rải 2 hàng `2×7` sát nhau → kiểm tra **`8px` khe cỏ** rõ ràng ở cả Draft lẫn sau bấm `Confirm`, không trôi map (`data-pan-locked="true"`).
  2. Bật **`Cắt/Nối`** (`Scissors`), rê chuột lên ranh giới 2 ô liền kề → thấy viền hover **`Cắt` (cam)** hoặc **`Nối` (xanh)**; cắt 1 cạnh `placed ↔ placed` rồi kéo Cọ Đường đè qua → cạnh cắt vẫn giữ nguyên (`blocked` thắng `brush`); bấm `Cắt/Nối` nối lại cầu nối chữ `H`.
  3. Kiểm tra `J3 Head-on Stop`, `Undo Ctrl+Z` trả ngã ba `T` về thẳng, tẩy ô giữa rồi rải lại nối bình thường, và đứng dân/công trình `OVERFLOW` `P8.5` vẫn Y-sort đè đúng phía trên lớp đường `z-[1]`.
