PHASE 7.8b-FIX — Ghost luôn không hợp lệ

> **Trạng thái:** Đã cô lập nguyên nhân gốc rễ kép (`P7.8b` UI + `P7.8a` SW), sửa triệt để và xác thực xanh toàn bộ **`966 / 966`** test (`166` tệp), **`npm run lint` (`0` lỗi)**, `simulatePacing.ts` (`10/10` `+0.0%`), bản build QA `VITE_ERA_ADVANCE=true`, và bản production sạch **`ERA_ADVANCE_ENABLED = false`** (`dist/` `33` tệp / **`1,899,318 B`**).

---

## 1. Kết quả Chặng 0 & Chặng 1 — Tái hiện Đỏ (RED) Trước Khi Sửa

- **Kiểm tra trạng thái đầu vào & dọn tệp dư lỗi thời (`09:58`):**
  - Kiểm tra đĩa phát hiện `6` tệp dư sót từ bản nháp `09:58` đã bị bản chính thức `10:00` (`P7.8a/P7.8b`) thay thế (`src/core/civilization/shopInventory.ts`, `src/storage/buildDraftStorage.ts`, `3` file test tham chiếu `PATH_DEFINITION_ID` không tồn tại, và `docs/reports/report_p7_7_design_shop.md` trùng byte với `report_design_shop_p77.md`), cùng `3` lỗi `tsc --noEmit` trong mã nguồn (`EARLY_MODERN` trong `constants.ts:299`, `instanceTotalCoinsSpent` trong `BuildingDetailsModal.tsx:433`, khóa `line_path` trong `buildingI18n.ts:24,68`).
- **Tái hiện lỗi chính xác theo trạng thái QA (`__tests__/ui/buildGhostInvalidFix.test.ts`):**
  - Thiết lập đúng bối cảnh: `IRON_AGE`, `4` chunks (`8×8` mở), `0` buildings, **`Crew 0/1`** (`founderRole: 'crafter'`, `villagers: []`), `999.99M` Coins, zoom `113%` (`snapZoomToIntegerPixels(1.13) = 1.125`), Kho có `1 × line_council` (`4×3`, `crewRequired = 4`) + `2 × line_workshop` (`3×2`, `crewRequired = 3`), đặt `3` ghost sát nhau không chồng lấn tại `(0,0)`, `(4,0)`, `(4,2)`.
  - Chạy test **RED** trước khi chạm `src/`: thất bại ngay tại assertion đầu với output:
    `Expected 0 invalid positions, got {"conflictingGhostIds":["g_senate","g_foundry_1","g_foundry_2"],"crewInsufficient":true}`.

---

## 2. Chặng 2 — Thẩm định 6 Giả thuyết & Nguyên nhân Gốc rễ Kép (`P7.8b` UI + `P7.8a` SW)

| # | Giả thuyết | Kết luận | Chi tiết kỹ thuật xác minh |
|---|---|---|---|
| 1 | Ghost tự va chạm chính nó trong `buildDraftGridMap` / `revalidateAllDraftGhosts` | **Loại (nhưng bổ sung đánh dấu cặp trùng)** | `revalidateAllDraftGhosts` không đưa ghost trùng vào lại `tempMap`, nhưng phiên bản cũ chỉ gắn cờ ghost thứ 2 khi 2 ghost chồng lên nhau; đã nâng cấp dùng bản đồ ô `cellToGhostIds` để **cả 2 ghost chồng nhau đều đỏ (`GHOST_OVERLAP`)** còn ghost thứ 3 ở xa vẫn xanh. |
| 2 | Lệch hit-testing / render tọa độ tại zoom `113%` (`1.125`) & `pan != 0` | **Loại** | `GridCell` và `map-draft-ghosts-layer` nằm cùng stage `translate(round(pan.x), round(pan.y)) scale(zoom)`, cùng hệ tọa độ `(coord - renderBox.minX/Y) * 32`; `snapZoomToIntegerPixels(1.13) = 1.125` (`36px/ô`). |
| 3 | Hoán đổi `width` / `height` footprint | **Loại** | `line_council` `4×3`, `line_workshop` `3×2`, `getFootprintCoordinates` lặp `dy < height, dx < width` nhất quán. |
| **4** | **Trộn quy tắc nghiệp vụ (`totalCrew < crewRequired`) vào `conflictingGhostIds` + khóa nút Confirm + SW `CONFIRM_PLACEMENTS` từ chối hàng đợi** | **ĐÚNG — NGUYÊN NHÂN GỐC RỄ KÉP (`P7.8b` UI + `P7.8a` SW)** | Xem phân tích chi tiết bên dưới. |
| 5 | Kẹt cờ đỏ trong `fq_build_draft` | **Loại** | `DraftBuildingGhost` không lưu cờ conflict; mọi trạng thái conflict được tính thuần từ `revalidateAllDraftGhosts`. |
| 6 | Async race ghi đè `civState` cũ | **Loại** | `CivilizationScreen` đối soát `reconcileBuildDraft` trên state mới nhất trả về từ SW. |

### Phân tích rõ nguyên nhân kép across UI (`P7.8b`) và Service Worker (`P7.8a`)
1. **Phía UI & Helper (`P7.8b`):**
   - `src/core/civilization/buildDraft.ts:378-381`: `revalidateAllDraftGhosts` gán `if (totalCrew < placeSpec.crewRequired) { crewInsufficient = true; conflictingGhostIds.push(ghost.ghostId); }`. Với **`Crew 0/1`** ở `IRON_AGE`, mọi công trình `crewRequired = 3` (`Iron Foundry`) hoặc `4` (`Iron Senate`) đều **vô điều kiện bị đẩy vào `conflictingGhostIds`**. Vì vậy cả 3 ghost luôn tô viền đỏ nét đứt (`data-ghost-conflict="true"`), xóa `1` ghost thì `2` ghost còn lại vẫn đỏ, bấm `Clear All` rồi đặt lại `1` ghost vẫn đỏ ngay lập tức, và cảnh báo `"3 draft position(s) invalid — remove or adjust"` che khuất hoàn toàn cảnh báo thiếu thợ (`crewShortWarning`).
   - `src/ui/components/civilization/HorizontalBuildBar.tsx:51` & `CivilizationScreen.tsx:1134,1307`: Khóa nút **`Confirm (3)`** và phím `Enter` whenever `crewInsufficient === true`.
2. **Phía Service Worker & Simulator (`P7.8a` — Điều kiện dừng bắt buộc nêu rõ):**
   - `CivilizationCoordinator.confirmPlacements` (`src/background/civilizationCoordinator.ts:904-913`) và giả lập preview `extensionClient.ts` (`2759-2769`) cũng **từ chối `CONFIRM_PLACEMENTS` bằng lỗi `CIV_NOT_ENOUGH_VILLAGERS`** khi `totalCrew < placeSpec.crewRequired`.
   - Trong khi `PURCHASE_BUILDINGS` (`P7.8a`) đã cho phép mua công trình vào `inventory[]` không cần đủ thợ, và `assignJobsFifo` (`src/core/civilization/jobs.ts:668`) đã được thiết kế để tự giữ các job vượt `totalCrew` ở trạng thái **`PENDING`** theo thứ tự **FIFO** và tự kích hoạt **`ACTIVE`** ngay khi người chơi tuyển thêm dân! Giữ lỗi `CIV_NOT_ENOUGH_VILLAGERS` ở `CONFIRM_PLACEMENTS` sẽ khiến người chơi sửa UI xong vẫn bị SW chặn nút Confirm ở `Crew 0/1`. *(Lệnh cũ `PLACE_BUILDING` vẫn giữ nguyên kiểm tra `CIV_NOT_ENOUGH_VILLAGERS` để bảo toàn hành vi & test nền cũ.)*

---

## 3. Chặng 3 — Các Thay Đổi Đã Thực Hiện

- **`src/core/civilization/buildDraft.ts` (`revalidateAllDraftGhosts`):**
  - Tách bạch hoàn toàn `crewInsufficient` (chỉ để thông tin nhắc nhở) khỏi `conflictingGhostIds` (chỉ chứa vị trí/tồn kho không hợp lệ).
  - Dùng `cellToGhostIds` kiểm tra giao footprint giữa các ghost trong draft: khi `2` ghost đè lên nhau (`GHOST_OVERLAP`), **chỉ đúng `2` ghost đó** vào `conflictingGhostIds`, ghost thứ `3` ở xa giữ nguyên hợp lệ; xóa `1` trong `2` ghost trùng lập tức hết đỏ.
- **`src/ui/components/civilization/HorizontalBuildBar.tsx`:**
  - `hasValidationBlocker = conflictingCount > 0` — thiếu thợ **không** vô hiệu hóa nút `Confirm (K)`.
  - Tách riêng banner lỗi vị trí/reconcile (`data-testid="build-bar-warning-banner"`) và banner nhắc nhở thiếu thợ (`data-testid="build-bar-crew-warning"`, `civ.buildBar.crewShortWarning`) để **không bao giờ bị che khuất** khi vừa có ghost lỗi vừa thiếu thợ, và không bao giờ báo `"position(s) invalid"` chỉ vì thiếu thợ.
- **`src/ui/components/civilization/CivilizationScreen.tsx`:**
  - Gỡ chặn `check.crewInsufficient` trong `handleConfirmBuildDraft`, gỡ `draftValidation.crewInsufficient` khỏi `hasValidationBlocker` của phím `Enter`, và dọn import `getTotalVillagerCount` dư.
- **`src/background/civilizationCoordinator.ts` & `src/ui/services/extensionClient.ts` (`CONFIRM_PLACEMENTS`):**
  - Gỡ ném/trả `CIV_NOT_ENOUGH_VILLAGERS` trong `confirmPlacements`; các job vượt `totalCrew` đi qua `assignJobsFifo` thành **`PENDING`** gọn gàng và tự thúc đẩy `ACTIVE` khi đủ thợ. Giữ nguyên `100%` toàn bộ kiểm tra thật: `CELL_LOCKED`, `OUT_OF_BOUNDS`, `CELL_OCCUPIED`, `GHOST_OVERLAP`, hết tồn kho, sai Era (`CIV_CONFIRM_ERA_MISMATCH`), `StorageMutex` + rollback nguyên tử.
- **Sửa 3 lỗi TypeScript pre-existing & Dọn 6 tệp nháp `09:58`:**
  - `src/core/civilization/constants.ts:299`: `EARLY_MODERN` → `ELECTRIC` trong `PATH_PRICES_BY_ERA`.
  - `src/ui/components/civilization/BuildingDetailsModal.tsx:433`: `instanceTotalCoinsSpent` → `buildingTotalCoinsSpent`.
  - `src/ui/utils/buildingI18n.ts`: gỡ `line_path` chưa tồn tại ở dòng `24, 68`.
  - Xóa 6 tệp dư lỗi thời từ nháp `09:58` (`shopInventory.ts`, `buildDraftStorage.ts`, 3 file test chết trên `PATH_DEFINITION_ID`, và `report_p7_7_design_shop.md` trùng byte với `report_design_shop_p77.md`).
- **Mở rộng Regression Suite (`__tests__/ui/buildGhostInvalidFix.test.ts` — `+5` ca):**
  1. Tái hiện nguyên trạng QA (`IRON_AGE`, `4` chunks, `0` buildings, `Crew 0/1`, `999.99M` Coins, zoom `113%`, `3` ghost Senate+Foundry sát nhau) → xanh sạch `conflictingGhostIds = []`, hiện riêng `build-bar-crew-warning`, `Confirm (3)` bật, `CONFIRM_PLACEMENTS` tạo `3` job `PENDING` FIFO, và `assignJobsFifo(..., 4, 4)` tự thúc đẩy `ACTIVE`.
  2. `2` ghost chồng nhau + `1` ghost xa → **chỉ `2` ghost chồng nhau** mang `data-ghost-conflict="true"` (`GHOST_OVERLAP`), ghost thứ 3 giữ `false`; xóa `1` ghost trùng xóa sạch đỏ.
  3. Zoom `100% / 113% (1.125) / 150%` (`36px/ô` ở `113%`) + `pan != 0` bất biến tọa độ `GridCell` ↔ `draft-ghost-*`.
  4. Các lỗi thật (`CELL_LOCKED` trên map chữ L & chunk chưa mở khóa, `OUT_OF_BOUNDS`, `CELL_OCCUPIED`, hết tồn kho, draft Era cũ, SW `CIV_CONFIRM_ERA_MISMATCH`) vẫn báo lỗi chính xác.
  5. Simulator `extensionClient.ts` đồng bộ: xác nhận dưới crew thiếu vẫn xếp hàng `PENDING` FIFO thay vì `CIV_NOT_ENOUGH_VILLAGERS`.

---

## 4. Chặng 4 — Kiểm định Toàn Diện & Đồng bộ Tài liệu

| Hạng mục kiểm chứng | Kết quả thực đo | Chi tiết |
|---|---|---|
| **`npm run lint` (`tsc --noEmit`)** | **`0` lỗi toàn repo** | Sạch trên `src/`, `src/dev/`, `__tests__/`, `scripts/`, `tools/` |
| **`npx tsx --test __tests__/ui/buildGhostInvalidFix.test.ts`** | **`5 / 5 PASS`** | Đủ 5 nhóm ca hồi quy bắt buộc |
| **`npm test`** | **`966 / 966 PASS`** (`166` tệp, `0` fail, `0` skipped) | `962` lệnh `test(` tĩnh + `+4` vòng lặp tại `lifecycleRecovery.test.ts` |
| **`./node_modules/.bin/tsx scripts/simulatePacing.ts`** | **`10 / 10 PASS (+0.0%)`** | Kinh tế & nhịp 11 Era bất biến (`d4..d357`) |
| **`VITE_ERA_ADVANCE=true npm run build`** | **`PASS`** | Bản QA build thành công |
| **`npm run clean && npm run build`** | **`PASS` (`33` tệp, `1,899,318 B`)** | **`ERA_ADVANCE_ENABLED = false`** mặc định trong `dist/` |
| **Xoay vòng & Tài liệu (`docs/WORKFLOW.md`)** | **Hoàn tất** | Chuyển `/respond.md` (`P7.8b`) → `docs/reports/report_p7_8b_build_bar.md`, lưu trữ `report_p8_2a_art1.md` → `docs/reports_archive/` (`77` bản lưu, `6` tệp trong `docs/reports/`); cập nhật `docs/QA_ERA_ADVANCE.md` (Ca 9), `docs/test_inventory.md`, `PROJECT_STATUS.md`, `docs/MILESTONE_DIGEST.md`, `docs/reports_archive/INDEX.md` |
