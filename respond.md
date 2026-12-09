PHASE 7.8b-FIX2 — Cổng dân khi đặt ghost

> **Trạng thái:** Đã triển khai đầy đủ cổng dân từng công trình & cộng dồn theo nháp đặt thử (theo đúng các quyết định **`1A, 2A, 3A, 4A, 5A`** đã chốt sau Chặng 0 STOP), giữ nguyên toàn bộ sửa lỗi không gian/zoom/cặp trùng `GHOST_OVERLAP` của `P7.8b-FIX`, và xác thực xanh **`969 / 969`** test (`167` tệp), **`npm run lint` (`0` lỗi)**, `simulatePacing.ts` (`10/10` `+0.0%`), QA build `VITE_ERA_ADVANCE=true`, và bản production sạch **`ERA_ADVANCE_ENABLED = false`** (`dist/` `33` tệp / **`1,904,174 B`**).

---

## 1. Chặng 0 STOP & Các Quyết Định Đã Chốt (`1A–5A`)

1. **`1A` — Đồng bộ UI + SW/Simulator & Cập nhật 2 test nền cũ:** Khóa dân cộng dồn `sum(crewRequired) <= totalCrew` tại **cả UI Build Bar** lẫn **`CONFIRM_PLACEMENTS`** (SW `CivilizationCoordinator` + giả lập `extensionClient.ts`), ném/trả **`CIV_NOT_ENOUGH_VILLAGERS`** (`{ requiredCrew, totalVillagers }`) khi tổng batch vượt `totalCrew`, và cập nhật `2` bài test nền của `P7.8a/P7.8b` (`shopInventoryAndConfirm.test.ts`, `horizontalBuildBar.test.ts`) cùng `buildGhostInvalidFix.test.ts` theo quy tắc mới.
2. **`2A` — Công thức dân nền (`availableCrew`):** `availableCrew = totalCrew - sum(draftGhost.crewRequired)` với `totalCrew = getTotalVillagerCount(villagers, founderRole, founderRetired)`. **Không trừ `busyCrew`** đang chạy `ACTIVE` job hiện có để đồng nhất với `PLACE_BUILDING`, `UPGRADE_BUILDING`, `EXPAND_LAND`, Shop, và giữ cơ chế `PENDING` FIFO khi đặt nối tiếp.
3. **`3A` — Tự chọn thông minh:** `pickInitialBuildBarSelection` và `pickNextBuildBarSelectionAfterPlace` tự bỏ qua cả thẻ hết tồn lẫn thẻ đang `isCrewInsufficient === true` (rơi về `null` mở khóa pan nếu không còn thẻ nào đủ dân/tồn kho).
4. **`4A` — UI Build Bar & Thẻ thiếu dân:** Dải trên của `HorizontalBuildBar` hiển thị badge **`Crew left: {available}/{total}`** / **`Còn thợ: {available}/{total}`** (`data-testid="build-bar-crew-badge"`) cập nhật trực tiếp mỗi khi đặt/xóa ghost; thẻ không đủ `availableCrew` mờ/vô hiệu (`data-crew-locked="true"`) kèm nhãn **`Need {req} · {avail} left`** (`data-testid="build-bar-crew-lock-{id}"`).
5. **`5A` — Lệnh cũ `PLACE_BUILDING`:** Giữ nguyên kiểm tra từng công trình `totalCrew >= placeSpec.crewRequired` và toàn bộ bộ test nền liên quan.

---

## 2. Chi Tiết Thay Đổi Đã Thực Hiện

### 2.1. Lõi Nháp & Tính Dân Cộng Dồn (`src/core/civilization/buildDraft.ts`)
- Bổ sung `DraftCrewSummary`, `getDraftCrewSummary(civState, ghosts)` và `getPlacementBatchRequiredCrew(placements, era)`.
- Cập nhật `BuildBarInventoryItem` bổ sung `availableCrew` và `isCrewInsufficient` (`remainingCount > 0 && availableCrew < crewRequired`); cập nhật `pickInitialBuildBarSelection` & `pickNextBuildBarSelectionAfterPlace` bỏ qua các mục `isCrewInsufficient` (`3A`).
- Cập nhật `validateDraftGhostAt(..., id)` kiểm tra `'CREW_INSUFFICIENT'` sau các lỗi không gian (`CELL_LOCKED`, `OUT_OF_BOUNDS`, `CELL_OCCUPIED`, `GHOST_OVERLAP`) để lỗi vị trí vẫn ưu tiên báo đúng và mọi ghost đã đặt thành công **luôn xanh** (không bao giờ tô đỏ chỉ vì dân).
- Cập nhật `revalidateAllDraftGhosts` giữ `conflictingGhostIds` thuần về không gian/tồn kho (bảo toàn cặp trùng `GHOST_OVERLAP` & 3rd ghost xanh từ `P7.8b-FIX`), và cập nhật `reconcileBuildDraft` cắt ghost vượt quá `totalCrew` theo thứ tự đặt (giữ sớm nhất, tăng `droppedCount` cho banner thông báo) kèm xóa `selectedItemKey` về `null` nếu không còn đủ dân.

### 2.2. Giao diện Build Bar, Map Preview & Bản Địa Hóa
- **`src/ui/components/civilization/HorizontalBuildBar.tsx`:** Hiển thị `build-bar-crew-badge`, khóa/làm mờ thẻ thiếu dân (`(isDepleted || isCrewLocked) && !isSelected`), gắn `data-crew-locked="true"`, nhãn `build-bar-crew-lock-{id}`, và aria/tooltip giải thích rõ số dân cần / còn.
- **`src/ui/components/civilization/MapGridView.tsx`:** Nối `CREW_INSUFFICIENT` trong `getPlacementPreviewLabel` và tooltip hover (`civ.map.placeCrewInsufficient`).
- **`src/ui/components/civilization/CivilizationScreen.tsx`:** Nối `draftCrewSummary` vào `HorizontalBuildBar`, chặn `selectedBuildDef`, `handleSelectBuildBarItem`, `handlePlaceGhost` khi thiếu dân (`availableCrew < crewRequired`), và cho phép `line_hearth` / `line_dwelling` (`crewRequired === 0`) chọn/đặt/xác nhận bình thường ngay cả ở `Crew 0/0`.
- **`src/i18n/locales/{en,vi}.ts`:** Bổ sung `4` khóa đối xứng EN/VI (`civ.map.placeCrewInsufficient`, `civ.buildBar.crewLeftBadge`, `civ.buildBar.cardCrewLockedBadge`, `civ.buildBar.itemCrewLockedAria`) nâng tổng từ khóa bản địa hóa lên **`1,317`** khóa (`100%` parity).

### 2.3. Backend Coordinator & Preview Simulator (`CONFIRM_PLACEMENTS`)
- **`src/background/civilizationCoordinator.ts` & `src/ui/services/extensionClient.ts`:** Khôi phục kiểm tra cổng dân cộng dồn `totalCrew < getPlacementBatchRequiredCrew(payload.placements, currentEra)` trước mọi đột biến trong `CONFIRM_PLACEMENTS`, trả/ném **`CIV_NOT_ENOUGH_VILLAGERS`** với `{ requiredCrew, totalVillagers }` nguyên tử (vẫn giữ **`PURCHASE_BUILDINGS`** cho phép mua vào Kho khi thiếu dân, và giữ `0` dân cho `line_hearth` / `line_dwelling`).

### 2.4. Bộ Kiểm Thử Mới & Cập Nhật (`4` tệp test)
1. **`__tests__/ui/buildGhostInvalidFix2.test.ts` *(+3 ca mới)*:**
   - Ca 1 (`IRON_AGE`, `Crew 0/1`): Senate(4) & Foundry(3) đều `isCrewInsufficient`, auto-select = `null`, badge EN/VI `Crew left: 1/1` / `Còn thợ: 1/1` & `Need 4 · 1 left` / `Cần 4 · còn 1`, thẻ `disabled`, map hover trả `CREW_INSUFFICIENT`, SW `CONFIRM_PLACEMENTS` trả `CIV_NOT_ENOUGH_VILLAGERS` & không đổi `buildings`/`inventory`.
   - Ca 2 (`STONE_AGE`, `totalCrew = 2` + `1 ACTIVE` job sẵn có): chứng minh `2A` (`availableCrew = 2`), đặt Đá dựng #1 giảm còn `1/2` & khóa Lều Trưởng Lão(`2`), đặt Đá dựng #2 giảm còn `0/2` & tự nhảy sang Lửa trại(`0`), cả 2 ghost giữ **xanh**, xóa ghost #1 trả ngay `1/2` & mở khóa lại khi dọn sạch, `Crew 0/0` vẫn đặt/xác nhận Lửa trại bình thường, và SW confirm khi đang có `ACTIVE` job xếp `1 ACTIVE + 1 PENDING` FIFO cleanly.
   - Ca 3: `reconcileBuildDraft` tự cắt ghost thừa khi giảm dân kèm banner `build-bar-warning-banner` EN/VI + đối chiếu `extensionClient.ts` (`PURCHASE_BUILDINGS` vẫn mua được, `CONFIRM_PLACEMENTS` chặn Monument nhưng cho qua Hearth).
2. **`__tests__/ui/buildGhostInvalidFix.test.ts`:** Cập nhật Ca 1 (`IRON_AGE`, zoom `113%`, `3` ghost Senate+Foundry) lên `10` dân (`founder` + `9` dân hợp lệ trong `StorageManager`) và Ca 5 simulator kiểm tra `CIV_NOT_ENOUGH_VILLAGERS` cho Monument + cho qua Hearth `0` dân.
3. **`__tests__/background/shopInventoryAndConfirm.test.ts`:** Chú thích rõ tổng batch `3 <= totalCrew 3` + `1` job `ACTIVE` sẵn sàng xếp FIFO (`2A`), giữ nguyên kiểm tra all-or-nothing rollback & Path overwrite.
4. **`__tests__/ui/horizontalBuildBar.test.ts`:** Bổ sung khẳng định từ chối batch vượt `totalCrew` (`Requires at least 2 villagers`) và tách batch `1` Monument thành 2 đợt (`1 ACTIVE` + `1 PENDING` FIFO).

---

## 3. Kiểm Định Toàn Diện & Xoay Vòng Tài Liệu

| Hạng mục kiểm chứng | Kết quả thực đo | Chi tiết |
|---|---|---|
| **`npm run lint` (`tsc --noEmit`)** | **`0` lỗi toàn repo** | Sạch trên `src/`, `src/dev/`, `__tests__/`, `scripts/`, `tools/` |
| **Targeted P7.8 tests (`4` tệp)** | **`18 / 18 PASS`** | `buildGhostInvalidFix2` (`3`), `buildGhostInvalidFix` (`5`), `shopInventoryAndConfirm` (`4`), `horizontalBuildBar` (`6`) |
| **`npm test`** | **`969 / 969 PASS`** (`167` tệp, `0` fail, `0` skipped) | `965` lệnh `test(` tĩnh + `+4` vòng lặp tại `lifecycleRecovery.test.ts` |
| **`./node_modules/.bin/tsx scripts/simulatePacing.ts`** | **`10 / 10 PASS (+0.0%)`** | Kinh tế & nhịp 11 Era bất biến (`d4..d357`) |
| **`VITE_ERA_ADVANCE=true npm run build`** | **`PASS`** | Bản QA build thành công (`1,819` modules) |
| **`npm run clean && npm run build`** | **`PASS` (`33` tệp, `1,904,174 B`)** | **`ERA_ADVANCE_ENABLED = false`** mặc định trong `dist/` (`0` lần xuất hiện trong bundle) |
| **Xoay vòng & Tài liệu (`docs/WORKFLOW.md`)** | **Hoàn tất** | Chuyển `/respond.md` (`P7.8b-FIX`) → `docs/reports/report_p7_8b_fix.md`, lưu trữ `report_p8_2b_art2.md` → `docs/reports_archive/` (`78` bản lưu, `6` tệp trong `docs/reports/`); cập nhật `docs/design_shop_inventory_build.md`, `docs/QA_ERA_ADVANCE.md` (Ca 9), `docs/test_inventory.md`, `docs/ROADMAP.md`, `PROJECT_STATUS.md`, `docs/MILESTONE_DIGEST.md`, `docs/reports_archive/INDEX.md` |
