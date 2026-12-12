PHASE 7.9 — Đường (PATH-1)

> **Trạng thái:** Đã hoàn tất triển khai đầy đủ **Đường (`Path`)** (`PATH_ITEM_ID = 'path'`, mở từ `BRONZE_AGE`, giá Era 2–6 `2/4/6/8/10 C`, mua vào Kho FIFO `unitEras[]`, rải kéo Manhattan supercover 4-hướng + `Shift` khóa trục, auto-tiling 4-bit `0..15`, khóa pan thông minh, Undo `Ctrl+Z`, `REMOVE_PATHS` & nhà đè đường trả Kho `0` Coin hoàn ví, giữ nguyên `era` sau khi đặt, hoàn `100%` Coins cho đường chưa đặt khi `ADVANCE_ERA`, render single-canvas `PathBitmapCanvas` + hook `P8.4`, **`Schema v12` / `civ v7`**). Nền đầu vào đối soát từ **`P7.8b-FIX2`** (`969/969` tests, `v11`/`civ v6`, `1,317` khóa EN/VI, `162` `ErrorCode`s) lên **`984 / 984` PASS (`171` tệp)**, **`npm run lint` (`0` lỗi)**, `simulatePacing.ts` **`10/10 (+0.0%)`**, QA build `VITE_ERA_ADVANCE=true`, và bản production **`ERA_ADVANCE_ENABLED = false`** (`dist/` `33` tệp / **`1,955,929 B`**).

---

## 1. Đối Soát Chặng 0 & Các Quyết Định Đã Chốt

| Hạng mục | Thực tế cài đặt ở `P7.9` | Tham chiếu nguồn |
|---|---|---|
| **Mở khóa & Kinh tế** | Mở từ `BRONZE_AGE`; `STONE_AGE` bị khóa hoàn toàn (`CIV_PATH_ERA_LOCKED`). `1×1`, `0s`, `0` thợ, **`0`** CoinBonus/XP/buff/build-limit/unlockedCellCount (`simulatePacing.ts` `0.00%` sai lệch). | `src/core/civilization/pathPricing.ts` |
| **Giá theo Era** | Era 2→6: **`2 / 4 / 6 / 8 / 10 C`**; Era 7–11: `14 / 18 / 24 / 30 / 40 C`. | `PATH_UNIT_COST_BY_ERA` |
| **Mua vào Kho FIFO (`max 200` / `500`)** | Mua qua `PURCHASE_BUILDINGS` (`PATH_ITEM_ID = 'path'`, max `200`/lần, không giới hạn tổng ngoài tổng quỹ đất & không khóa thợ), lưu `paidUnitCoins[]` + `unitEras[]` FIFO. Chốt batch tới `500` ô/lần qua `CONFIRM_PLACEMENTS`. | `src/core/civilization/inventoryAndShop.ts`, `src/background/civilizationCoordinator.ts` |
| **Kéo vẽ, Khóa Pan & Undo** | Kéo vẽ **Manhattan supercover 4-hướng** + giữ **`Shift`** khóa trục dọc/ngang, tự bỏ qua ô khóa/nhà/ghost/đường sẵn, dừng khi hết tồn kho. Khóa Pan khi Cọ Đường hoặc Tẩy Đường đang bật (`data-pan-locked="true"`). `fq_build_draft` lưu `draftPaths` + `pathUndoStack` hỗ trợ Undo nét (`Ctrl+Z`), xóa (`Delete`), Clear All. | `src/core/civilization/pathRules.ts`, `buildDraft.ts`, `mapPointerController.ts`, `buildKeyboardController.ts` |
| **Ghi đè, Tẩy & Chuyển Era** | Nhà/ghost đè lên đường hoặc **`REMOVE_PATHS`** trả ô đường về Kho với **`0` Coin hoàn ví**, giữ nguyên `paidCoins` & `era`. Khi `ADVANCE_ERA`, hoàn **100% Coins** cho đường **chưa đặt trong Kho**, còn đường **đã đặt giữ nguyên `PathTileRecord.era`** (không tự đổi kiểu). | `src/storage/migrations/v12_pathEraRetentionSchema.ts`, `src/background/civilizationCoordinator.ts` |
| **Thứ tự render & `P8.4`** | Vẽ vào **1 `<canvas>` memoized (`PathBitmapCanvas`)** nằm trên `TerrainBitmapCanvas` & dưới nhà/dân/`MapLightingOverlay` (chịu tối & quầng đèn `P8.1`). Có `PATH_ERA_SPRITESHEET_HOOKS` (`64×64` PNG `4×4` ô `16×16`) để `P8.4` thay ngay không đổi logic. | `src/ui/components/civilization/pathSprites.ts`, `pathBitmapRenderer.ts`, `PathBitmapCanvas.tsx` |
| **Bất biến giữ nguyên** | `line_dwelling` giữ `crew = 0`; `100%` parity **`1,336`** khóa EN/VI; **`165`** `ErrorCode`s; `ERA_ADVANCE_ENABLED = false` mặc định trong `dist/`. | `src/i18n/locales/{en,vi}.ts`, `src/types/errors.ts` |

---

## 2. Kiến Trúc Chi Tiết Đã Triển Khai

### 2.1. Core, Migration `v11 → v12` (`civ v6 → v7`) & Coordinator
- **`src/core/civilization/buildingTypes.ts` & `pathPricing.ts`:** Bổ sung `PATH_ITEM_ID = 'path'`, `InventoryItemStack.unitEras?: readonly CivilizationEra[]`, `PathTileRecord.era` & `paidCoins`, `DraftPathTile`, `FqBuildDraftState` (`draftPaths`, `pathUndoStack`, `lastUpdated`), và bảng giá `PATH_UNIT_COST_BY_ERA` (`0 / 2 / 4 / 6 / 8 / 10 / 14 / 18 / 24 / 30 / 40`).
- **`src/core/civilization/pathRules.ts`:** Cài đặt `computePathBitmask` / `computePathBitmaskMap` (tính động trên `placedPaths ∪ draftPaths`, không lưu xuống storage), `interpolateManhattanPath` (supercover 4-hướng không đứt quãng chéo), `snapPathTargetCardinal` (`Shift`), `validatePathPlacementOnGrid`, và `getNextPathBrushEra`.
- **`src/core/civilization/inventoryAndShop.ts` & `buildDraft.ts`:** Mở rộng `PURCHASE_BUILDINGS` / `CONFIRM_PLACEMENTS` cho `'path'` FIFO (`unitEras`), hỗ trợ `applyPathDraftStroke`, `undoLastPathStroke`, `removeDraftPathTiles`, `removeDraftPathsUnderFootprint`, `reconcileBuildDraft` & `shouldLockMapPan` (khóa khi chọn item, Cọ Đường, hoặc Tẩy Đường).
- **`src/storage/migrations/v12_pathEraRetentionSchema.ts` & `migrationRunner.ts`:** Nâng `CURRENT_SCHEMA_VERSION = 12`, `CURRENT_CIVILIZATION_SCHEMA_VERSION = 7`; tự động backfill `era` & `unitEras` an toàn, idempotent và bảo vệ save hỏng.
- **`src/background/civilizationCoordinator.ts`, `messageHandler.ts`, `extensionClient.ts`, `src/types/{errors,messages}.ts`:** Hỗ trợ `CONFIRM_PLACEMENTS` hợp nhất (`placements[]` + `paths[]`, max `500`), nhà đè trả đường về Kho (`0C` hoàn), thêm `REMOVE_PATHS` (`expectedEra`, `clientTxId`), hoàn `100%` đường trong Kho khi `ADVANCE_ERA` nhưng giữ `PathTileRecord.era` đã đặt, và bổ sung 3 mã lỗi (`CIV_PATH_ERA_LOCKED`, `CIV_INVALID_REMOVE_PATHS_PAYLOAD`, `CIV_NO_PATHS_AT_COORDS`, tổng **`165`** mã).

### 2.2. Bảng Tra 16 Biến Thể Auto-Tiling `4-bit` (`PATH_BITMASK_VARIANTS`, lưới `4×4` `64×64px`)

Quy ước bit: **`N = 1` (`y - 1`), `E = 2` (`x + 1`), `S = 4` (`y + 1`), `W = 8` (`x - 1`)**.

| Bitmask | Slug | Cột (`col`) | Hàng (`row`) | Kết nối | Hình dạng ô (`16×16`) |
|---:|---|---:|---:|---|---|
| `0` | `isolated` | `0` | `0` | `None` | Ô đơn lẻ bo góc |
| `1` | `end_n` | `1` | `0` | `N` | Đầu cụt nối lên Bắc |
| `2` | `end_e` | `2` | `0` | `E` | Đầu cụt nối sang Đông |
| `3` | `corner_ne` | `3` | `0` | `N + E` | Góc cua Bắc–Đông |
| `4` | `end_s` | `0` | `1` | `S` | Đầu cụt nối xuống Nam |
| `5` | `straight_ns` | `1` | `1` | `N + S` | Đường thẳng Dọc |
| `6` | `corner_es` | `2` | `1` | `E + S` | Góc cua Đông–Nam |
| `7` | `tee_nes` | `3` | `1` | `N + E + S` | Ngã ba chữ T hướng Đông |
| `8` | `end_w` | `0` | `2` | `W` | Đầu cụt nối sang Tây |
| `9` | `corner_nw` | `1` | `2` | `N + W` | Góc cua Bắc–Tây |
| `10` | `straight_ew` | `2` | `2` | `E + W` | Đường thẳng Ngang |
| `11` | `tee_new` | `3` | `2` | `N + E + W` | Ngã ba chữ T hướng Bắc |
| `12` | `corner_sw` | `0` | `3` | `S + W` | Góc cua Nam–Tây |
| `13` | `tee_nsw` | `1` | `3` | `N + S + W` | Ngã ba chữ T hướng Tây |
| `14` | `tee_esw` | `2` | `3` | `E + S + W` | Ngã ba chữ T hướng Nam |
| `15` | `cross_nesw` | `3` | `3` | `N + E + S + W` | Ngã tư (Crossroad) |

### 2.3. Hook Thay Thế Spritesheet Vẽ Tay Cho `P8.4` (`PATH_ERA_SPRITESHEET_HOOKS`)
- Khai báo trong `src/ui/components/civilization/pathSprites.ts` với bố cục chuẩn `64×64 px` (`4×4` ô `16×16`, `bitmaskConvention: 'N1_E2_S4_W8'`) cho 5 Era nghệ thuật (`BRONZE_AGE..RENAISSANCE`, Era 7–11 fallback mượt về `RENAISSANCE`):
  - `BRONZE_AGE`: `/assets/sprites/paths/path_bronze_packed.png` (`bronze_sandstone_trail`)
  - `IRON_AGE`: `/assets/sprites/paths/path_iron_packed.png` (`iron_slate_flagstone`)
  - `CLASSICAL`: `/assets/sprites/paths/path_classical_packed.png` (`classical_marble_paving`)
  - `MEDIEVAL`: `/assets/sprites/paths/path_medieval_packed.png` (`medieval_dark_cobble`)
  - `RENAISSANCE`: `/assets/sprites/paths/path_renaissance_packed.png` (`renaissance_promenade`)
- `pathBitmapRenderer.ts` + `PathBitmapCanvas.tsx` tự dò & cache ảnh qua `loadOptionalPathEraSheet`; khi chưa có PNG vẽ tay sẽ vẽ bằng ma trận pixel chuẩn **26 màu `TINY_TOWN_PALETTE`** mà không cần sửa 1 dòng logic nào ở lõi hay UI.

### 2.4. Giao Diện Shop, Build Bar, Map Canvas, SpriteGallery & Đi Lại Dân Làng
- **`BuildingCatalogPanel.tsx`:** Thêm thẻ **`catalog-card-path`** (`Stone` hiển thị khóa mở ở Era 2, `Bronze+` hiện bộ chọn tới `200` ô, tổng giá & tồn Kho).
- **`HorizontalBuildBar.tsx`:** Nối công cụ **`Cọ Đường` (`build-bar-path-brush`)**, **`Tẩy Đường` (`build-bar-path-eraser`)**, và nút **`Hoàn tác nét` (`build-bar-undo-path-btn`)** gọn trên pop-up `400×600px`.
- **`MapGridView.tsx` & `CivilizationScreen.tsx`:** Render `PathBitmapCanvas` (`z-[1]`), xử lý Pointer Events rải kéo/tẩy + `Shift` khóa trục + `Ctrl+Z` / `Delete` / `Esc` / `Enter` + xem trước nét đang kéo, giữ Pan khóa khi Cọ/Tẩy Đường đang chọn, và ẩn hoàn toàn thanh `fq_build_draft` khi Confirm all-or-nothing.
- **`villagerWander.ts` & `useVillagerWander.ts`:** Dân làng ưu tiên đi trên ô Đường (chi phí bước thấp hơn) mà không ảnh hưởng kinh tế/chỉ số.
- **`SpriteGallery.tsx`:** Bổ sung Section 8 (`Path Tiles 4-Bit Auto-Tiling × Eras`) phục vụ kiểm tra trực quan ở `#sprites` Web Preview.
- **`src/i18n/locales/{en,vi}.ts`:** Bổ sung 19 khóa đối xứng EN/VI (tổng **`1,336`** khóa, 100% parity; sửa chữ `<string>` trong `MapGridView.tsx` để `fullBilingual` JSX audit pass sạch).

---

## 3. Bộ Kiểm Thử Mới, Hiệu Năng Render & Kết Quả Kiểm Định Toàn Diện

### 3.1. Bốn Bộ Test Mới (`+15` ca thực thi, `100% PASS`)
1. **`__tests__/core/pathSystem.test.ts` (`5` ca):** Giá/khóa Stone, bảng `16` bitmask `0..15` & kề động, nội suy Manhattan supercover + `Shift` snap, va chạm lưới/nhà/ghost/đường, `fq_build_draft` + Undo + Footprint overwrite + Pan lock + Zero Economy + `WanderWorld`.
2. **`__tests__/storage/v12Migration.test.ts` (`2` ca):** Nâng cấp `v11 → v12` backfill `era`/`unitEras`, lũy đẳng, bảo toàn Store khác & khôi phục an toàn save `v11` lỗi.
3. **`__tests__/background/pathTransactions.test.ts` (`3` ca):** `PURCHASE_BUILDINGS` khóa Stone (`CIV_PATH_ERA_LOCKED`) + batch `200` + idempotency; `CONFIRM_PLACEMENTS` rollback nguyên tử + FIFO đa Era + nhà đè/tẩy `REMOVE_PATHS` trả Kho `0C` hoàn ví; `ADVANCE_ERA` hoàn `100%` đường trong Kho & giữ nguyên `era` đường đã đặt.
4. **`__tests__/ui/pathUiAndPerf.test.ts` (`5` ca):** Parity **`1,336`** khóa EN/VI + `TINY_TOWN_PALETTE` + hooks `P8.4`; Shop Card Stone vs Bronze+ `200`-batch; `HorizontalBuildBar` / `MapGridView` / `CivilizationScreen` / `SpriteGallery` SSR; ưu tiên phím tắt (`Ctrl+Z`, `Delete`, `Esc`, `Enter`); benchmark render `250` & `500` ô `< 20ms`.

### 3.2. Kết Quả Benchmark & Lệnh Xác Thực Thực Đo

| Hạng mục kiểm chứng | Kết quả thực đo | Chi tiết |
|---|---|---|
| **Benchmark Canvas `PathBitmapCanvas`** | **PASS (`< 20 ms`)** | **`250` ô:** **`2.996 ms`** (`28,078 fillRects`) · **`500` ô:** **`9.306 ms`** (`57,340 fillRects`) · Lặp cùng `renderSignature` (pan/zoom): **`0` lần vẽ lại** |
| **`npm run lint` (`tsc --noEmit`)** | **`0` lỗi toàn repo** | Sạch trên `src/`, `src/dev/`, `__tests__/`, `scripts/`, `tools/` |
| **`npm test`** | **`984 / 984 PASS`** (`171` tệp, `0` fail, `0` skipped) | `980` tĩnh + `+4` runtime tại `lifecycleRecovery.test.ts` |
| **`./node_modules/.bin/tsx scripts/simulatePacing.ts`** | **`10 / 10 PASS (+0.0%)`** | Kinh tế & nhịp 11 Era bất biến hoàn toàn (`d4..d357`) |
| **`VITE_ERA_ADVANCE=true npm run build`** | **`PASS`** | Bản QA build thành công (`1,824` modules) |
| **`npm run clean && npm run build`** | **`PASS` (`33` tệp, `1,955,929 B`)** | **`ERA_ADVANCE_ENABLED = false`** mặc định trong `dist/`, `0` mã `GOD MODE`, `0` `jsxDEV` |
| **Xoay vòng & Tài liệu (`docs/WORKFLOW.md`)** | **Hoàn tất** | Chuyển `/respond.md` (`P7.8b-FIX2`) → `docs/reports/report_p7_8b_fix2.md`, lưu trữ `report_p8_2c_art3.md` → `docs/reports_archive/` (`79` bản lưu, `6` tệp trong `docs/reports/`); cập nhật `docs/design_shop_inventory_build.md`, `ARCHITECTURE.md`, `docs/QA_ERA_ADVANCE.md` (`Ca 10`), `docs/test_inventory.md`, `docs/ROADMAP.md`, `PROJECT_STATUS.md`, `docs/MILESTONE_DIGEST.md`, `docs/reports_archive/INDEX.md` |
