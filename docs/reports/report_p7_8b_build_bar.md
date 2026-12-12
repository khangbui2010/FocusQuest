PHASE 7.8b — Chế độ Xây dựng (BUILD-BAR)

> **Trạng thái:** Hoàn tất mã nguồn, kiểm thử tự động & đóng gói (`ERA_ADVANCE_ENABLED = false` mặc định trong production `dist/`); sẵn sàng nghiệm thu thủ công trên Chrome >= 116 và bước tiếp sang `P7.9` (Đường 4-bit) hoặc `P7.6` (Era 6 Renaissance).

---

## 1. Kết quả Chặng 0 — Khảo sát Snapshot & Điểm Cần Lưu Ý

- **Snapshot nền xác nhận trực tiếp:** `955 / 955 PASS` (`164` tệp trước khi thêm `horizontalBuildBar.test.ts`), Schema **`v11`** / `fq_civilization: v6`, `ERA_ADVANCE_ENABLED = false`, `fq_sky_clock` v2 (`HH:MM`, luôn bật ngày/đêm), Focus Preset đã gỡ bỏ hoàn toàn.
- **Tái sử dụng chuẩn P7.8a sẵn có:** `STORAGE_KEYS.BUILD_DRAFT` (`fq_build_draft`), `readBuildDraft` / `writeBuildDraft` / `clearBuildDraft` / `reconcileBuildDraft` trong `src/core/civilization/buildDraft.ts`, `PURCHASE_BUILDINGS` / `CONFIRM_PLACEMENTS` (`CivilizationCoordinator.ts`), và `BuildingCatalogPanel.tsx` đã mua vào `inventory[]` nhưng đang giữ nút tạm `"Đặt ngay"` trên từng thẻ Kho (`shop-place-now-${def.id}`) + banner `"Đang đặt công trình"` ở `CivilizationHeader`.
- **Ràng buộc bố cục `400×600px`:** `.map-controls-toolbar` ở góc dưới phải (~`165px` bề rộng) có thể va chạm với nút `Xây dựng (N)` căn giữa hoặc thanh `HorizontalBuildBar` khi mở nếu giữ `bottom-2.5` cố định → đã giải quyết bằng tọa độ nâng linh hoạt theo trạng thái thanh.

---

## 2. Kiến trúc UI & Thành phần Mới / Cập nhật

### 2.1. Nút `Xây dựng (N)` & `HorizontalBuildBar`
- **`src/ui/components/civilization/CivilizationScreen.tsx`:**
  - Hiển thị nút **`open-build-bar-btn`** (`Xây dựng (N)` / `Build (N)`) căn giữa ngay phía trên tab `Map` của `Navbar` khi không ở Expansion Mode và thanh Xây dựng đang đóng; hiển thị tổng tồn kho `inventoryTotalCount` kèm huy hiệu số ghost nháp đang đặt (`+G` nếu `draftGhosts.length > 0`).
  - Loại bỏ banner đặt công trình cũ trên header (truyền `isPlacementMode={false}` và `selectedBuildingDef={null}` vào `CivilizationHeader`, vẫn giữ nguyên props trên `CivilizationHeader.tsx` để tương thích ngược các test cũ).
- **`src/ui/components/civilization/HorizontalBuildBar.tsx`:**
  - Popup ngang (`role="toolbar"`) đặt sát phía trên `Navbar`, cuộn ngang mượt các dòng công trình trong Kho (`inventoryCount - ghostCount`).
  - **Tự chọn & điều khiển chọn:** Mở thanh khi còn đồ trong Kho sẽ tự chọn item đầu tiên còn bản sao (`pickInitialBuildBarSelection`); bấm lại vào thẻ đang chọn để bỏ chọn (`null`, trả lại quyền kéo pan bản đồ); khi đặt bản sao cuối cùng của một dòng sẽ tự nhảy sang dòng tiếp theo còn tồn (`pickNextBuildBarSelectionAfterPlace`) hoặc `null` nếu hết.
  - **An toàn `P7.9`:** Lọc an toàn `PATH_ITEM_ID` (không lookup `getBuildingDefinition(PATH_ITEM_ID)`) và chừa sẵn prop `extraToolSlot` cho nút Đường/Tẩy của `P7.9`.
  - **Trạng thái & Hành động:** Trạng thái rỗng hiện CTA mở `BuildingCatalogPanel` (`build-bar-open-shop-btn`), cảnh báo thiếu thợ (`crewInsufficientForDraft`), cảnh báo conflict (`conflictingCount > 0`), thông báo dọn ghost khi reconcile (`reconcileDroppedCount`), cùng các nút **Xóa hết** (`Clear All`), **Đóng** (giữ nguyên `fq_build_draft`), và **Xác nhận (K)** (`Confirm (K)`).

### 2.2. Quyết định Xử lý `"Đặt ngay"` trên Shop & Kiểm thử
- **Gỡ cầu nối tạm trên thẻ Kho (`src/ui/components/civilization/BuildingCatalogPanel.tsx`):** Gỡ hoàn toàn nút `"Đặt ngay"` (`shop-place-now-${def.id}`) ở từng thẻ công trình trong Shop; chỉ giữ badge số lượng trong Kho (`shop-inventory-badge-${def.id}`).
- **Giữ nút tiện ích sau khi mua (`shop-banner-place-now-btn`):** Theo `docs/design_shop_inventory_build.md` §4.1, giữ nút `"Đặt ngay →"` trên banner thông báo ngay sau khi bấm Mua thành công: bấm nút này sẽ đóng Shop và mở `HorizontalBuildBar` với công trình vừa mua đang được chọn sẵn (không dùng luồng đặt 1 chạm cũ).
- **Cập nhật `__tests__/background/shopInventoryAndConfirm.test.ts:464`:** Đổi khẳng định cũ `shopHtml.includes('shop-place-now-line_hearth')` sang kiểm chứng nút tạm trên thẻ đã được gỡ bỏ (`=== false`).

### 2.3. Hợp nhất Pointer Events, Khóa Pan Thông minh & Bàn phím
- **`src/ui/components/civilization/mapPointerController.ts` (`shouldLockMapPan`, `reduceMapPointerPan`, `MAP_DRAG_THRESHOLD_PX = 4`):**
  - Hợp nhất xử lý kéo/nhả/hover trên `MapGridView.tsx` sang Unified Pointer Events (`onPointerDown`, `onPointerMove`, `onPointerUp`, `onPointerCancel`, `onPointerLeave`, `GridCell` `onPointerEnter`), chỉ gọi `setPointerCapture` khi khoảng cách vượt `4px` để click đặt/chọn ghost vẫn ăn chính xác.
  - **Khóa Pan thông minh:** `selectedBuildDef !== null` (hoặc `isPathToolActive` ở `P7.9`) đặt `data-pan-locked="true"` — kéo chuột trên bản đồ **không** làm đổi `pan.x / pan.y`, nhưng Zoom/Recenter và hover preview 2 bước vẫn hoạt động; bấm bỏ chọn item (`null`) trả `data-pan-locked="false"` cho phép kéo pan bình thường.

| Tương tác Chuột / Pointer | Khi đang chọn item (`selectedBuildDef !== null`) | Khi không chọn item (`selectedBuildDef === null`) |
|---|---|---|
| Kéo chuột trên lưới bản đồ | Khóa pan (`pan` giữ nguyên), hiện hover footprint | Kéo pan bản đồ mượt mà (`>= 4px`) |
| Click ô đất hợp lệ | Tạo ghost đặt thử mới vào `fq_build_draft` | Không đặt; giữ nguyên bản đồ |
| Hover ô không hợp lệ | Viền/nền đỏ kèm nhãn (`CELL_LOCKED` / `CELL_OCCUPIED` / `GHOST_OVERLAP` / `OUT_OF_BOUNDS`) | Không hiện preview |
| Click ghost / nút `×` trên ghost | Chọn ghost (`selectedGhostId`) / Xóa riêng ghost đó | Chọn ghost / Xóa riêng ghost đó |
| Click công trình đã xây | Chặn mở `BuildingDetailsModal` khi Build Mode đang bật | Mở `BuildingDetailsModal` bình thường |

- **`src/ui/components/civilization/buildKeyboardController.ts` (`resolveBuildKeyAction`, `isTypingElementTarget`):**

| Phím tắt | Bỏ qua khi đang mở Modal hoặc đang nhập `<input>` | Hành vi ưu tiên |
|---|---|---|
| **`Escape`** | Có | Có item đang chọn → bỏ chọn về `null` (mở khóa pan); nếu `selectedItem === null` → đóng Build Bar (giữ nguyên ghost) |
| **`Delete` / `Backspace`** | Có | Xóa ghost đang chọn (`selectedGhostId`), hoặc ghost mới nhất nếu chưa chọn cụ thể |
| **`Enter`** | Có | Khi `draftGhosts.length > 0`, không conflict, không đang gửi → kích hoạt `CONFIRM_BUILD_DRAFT` |

---

## 3. Lưu bền `fq_build_draft`, Đối soát & Xác nhận Nguyên tử

- **`src/core/civilization/buildDraft.ts`:** Bổ sung `countDraftGhostsByDefinition`, `getBuildBarInventoryItems`, `pickInitialBuildBarSelection`, `pickNextBuildBarSelectionAfterPlace`, `buildDraftGridMap`, `validateDraftGhostAt`, và `revalidateAllDraftGhosts` (kiểm tra đồng thời va chạm bản đồ thật + `GHOST_OVERLAP` giữa các ghost trong draft).
- **Persistence & Sync (`src/ui/services/extensionClient.ts` & `CivilizationScreen.tsx`):**
  - Ghi `fq_build_draft` (`STORAGE_KEYS.BUILD_DRAFT`, `schemaVersion: 1`) với debounce `150ms` kèm flush khi unmount để đóng popup Chrome hoặc đổi tab (`Focus` / `Stats`) xong mở lại vẫn còn nguyên ghost.
  - `extensionClient.onStorageChange` chuyển danh sách `changedKeys` thực tế để `CivilizationScreen` lọc bỏ các thay đổi chỉ chạm `BUILD_DRAFT` hoặc `SKY_CLOCK`, tránh vòng lặp tải lại state.
  - Khi nhận `CivilizationState` mới (mở popup, tab/cửa sổ khác đặt trước, tồn kho giảm hoặc đổi Era), `reconcileBuildDraft` + `revalidateAllDraftGhosts` tự dọn bản nháp quá hạn (khác Era xóa trắng, giảm tồn kho giữ đúng `N` ghost đầu tiên, đánh dấu conflict ghost trùng ô vừa bị chiếm).
- **Xác nhận Nguyên tử (`CONFIRM_PLACEMENTS`):** Gửi tuần tự đúng thứ tự đặt ghost lên `CivilizationCoordinator.confirmPlacements`; giao dịch all-or-nothing kiểm tra va chạm + tồn kho + thợ (`line_hearth` Stone `0s` xong ngay lập tức, các công trình khác vào hàng đợi `FIFO`), dọn sạch `fq_build_draft`, rồi nạp lại `CivilizationState` mới.

---

## 4. Tương thích `400×600px` & Bản địa hóa EN/VI

- **Khoảng trống không chồng lấn trên `MapGridView.tsx`:** `.map-controls-toolbar` (Zoom `-` / `+`, Thu gọn, Recenter) tự nâng bằng `transition-[bottom] duration-150`:
  - `bottom-[118px]` khi `HorizontalBuildBar` đang mở.
  - `bottom-12` (`48px`) khi `open-build-bar-btn` đang đóng ở đáy bản đồ (`hasClosedBuildTrigger = true`).
  - `bottom-2.5` khi ẩn nút Build (Expansion Mode hoặc test cô lập).
- **i18n (`src/i18n/locales/{en,vi}.ts`):** Bổ sung `civ.map.placeGhostOverlap` và `21` khóa `civ.buildBar.*` (`1,313` khóa EN/VI đạt **`100%` parity**, `0` chuỗi hardcode).

---

## 5. Kiểm định Toàn Hệ thống, Build & Đồng bộ Tài liệu

| Hạng mục kiểm chứng | Kết quả thực đo | Chi tiết chính |
|---|---|---|
| **`npx tsx --test __tests__/ui/horizontalBuildBar.test.ts`** | **`6 / 6 PASS`** | Helpers, `fq_build_draft` persistence/reconciliation, Smart Pan Lock & Pointer, Keyboard priority, Atomic `CONFIRM_PLACEMENTS` (`0s` Hearth + FIFO + conflict), UI SSR EN/VI |
| **`npm test`** | **`961 / 961 PASS`** (`165` tệp, `0` fail, `0` skipped) | Bao gồm `shopInventoryAndConfirm`, `fullBilingual`, `i18nStaticGuard`, `civilizationView`, `horizontalBuildBar` (`957` tĩnh + `+4` tại `lifecycleRecovery.test.ts`) |
| **`npm run lint` (`tsc --noEmit`)** | **`0` lỗi toàn repo** | Sạch trên toàn bộ `src/`, `src/dev/`, `__tests__/`, `scripts/`, `tools/` |
| **`VITE_ERA_ADVANCE=true npm run build`** | **`PASS`** (`1,819` modules, `1.26s`) | Bản QA build thành công trước khi clean |
| **`npm run clean && npm run build`** | **`PASS`** (`33` tệp, **`1,897,664 B`**, `1.24s`) | **`ERA_ADVANCE_ENABLED = false`** mặc định trong `src/` & `dist/` |
| **Đồng bộ Tài liệu (`docs/WORKFLOW.md`)** | **Hoàn tất** | Xoay vòng báo cáo trước → `docs/reports/report_p611_p78a_p81b_focus_preset.md` & lưu trữ `report_era5d.md` → `docs/reports_archive/` (`76` bản lưu, đúng `6` tệp trong `docs/reports/`); cập nhật `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/MILESTONE_DIGEST.md`, `docs/design_shop_inventory_build.md`, `docs/QA_ERA_ADVANCE.md`, `docs/test_inventory.md`, `docs/reports_archive/INDEX.md` |

---

## 6. Checklist QA Thủ công Chrome (`>= 116`) — Khuyến nghị (Chi tiết tại `docs/QA_ERA_ADVANCE.md` Ca 9)

1. Mở Shop mua `×2` công trình → xác nhận không còn nút `"Đặt ngay"` trên từng thẻ Kho; kiểm tra banner sau khi mua mở thẳng `HorizontalBuildBar`.
2. Trên tab `Map`, kiểm tra nút `Xây dựng (N)` căn giữa trên tab `Map` và cụm Zoom/Recenter nâng gọn ở `400×600px` + zoom `125%/150%` cả EN và VI.
3. Chọn item → kéo chuột xác nhận bản đồ **không trôi** (`data-pan-locked="true"`), hover hiện đúng xanh/đỏ (`CELL_OCCUPIED` / `GHOST_OVERLAP`); bấm lại item để bỏ chọn → kéo pan bình thường.
4. Đặt `2–3` ghost → đóng popup Chrome hoặc đổi tab → mở lại kiểm tra ghost còn nguyên; thử `×`, `Delete`, `Esc` (2 bước), `Xóa hết`, và `Enter`/`Xác nhận (K)` xác nhận trừ Kho và xếp job `FIFO` (`Lửa trại` `0s` xong ngay).
