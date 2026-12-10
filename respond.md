PHASE 7.9c-DESIGN — Đường kiểu ray

> **Trạng thái:** Hoàn tất đặc tả thiết kế tại **`docs/design_path_rail.md`** (`CHỈ THIẾT KẾ, KHÔNG CODE`). **`0` thay đổi `src/`, `__tests__/`, `tools/`, `scripts/`, `public/`, hay schema.** Dừng chờ Chủ dự án duyệt `6` Điểm quyết để mở milestone code **`P7.9d`**.

---

## 1. Chặng 0 — Hiện trạng Thực tế trên Đĩa, Kiểm toán `P7.9b` & Khả thi Kiến trúc

- **Sai lệch thực tế vs tài liệu `P7.9b` cũ (đo trực tiếp trước khi viết tài liệu):**
  - **`npm run lint` (`tsc --noEmit`):** **FAIL (`21` lỗi TS)** *(không phải `0` lỗi)*.
  - **`npm test`:** **FAIL (`436 / 540` PASS · `104 FAIL`) trên `167` tệp** *(không phải `989/989` trên `172` tệp)*.
  - **`dist/`:** **Chưa tồn tại** trên đĩa; **thiếu `5` tệp mã nguồn Path** (`pathRules.ts`, `v12_pathEraStyleSchema.ts`, `pathSprites.ts`, `pathBitmapRenderer.ts`, `PathBitmapCanvas.tsx`), **thiếu `5` tệp test Đường**, và **còn sót file chết `src/ui/components/DurationPresetChips.tsx`** (`7` lỗi i18n).
- **Tình trạng `P7.9b` (`PATH-CORNER`):** Code lõi/renderer `P7.9b` không còn trên đĩa (do các tệp Path đang thiếu), nhưng dấu vết `P7.9b` vẫn đang nằm ở **`src/ui/components/civilization/SpriteGallery.tsx:1448–1660`** (`PATH_CORNER_VARIANTS`, `Row 4 Notches`, `64×80`, demo `2×5 / 3×3`). **Đề xuất chốt:** HỦY bỏ hoàn toàn `P7.9b` và gỡ sạch dấu vết trong Chặng 0 của `P7.9d` (đồng thời dọn `DurationPresetChips.tsx` và khôi phục `v12_pathEraStyleSchema.ts` để giữ liền mạch migration).
- **Khả thi `CONFIRM_PLACEMENTS`:** Đã kiểm toán `CivilizationCoordinator.confirmPlacements` (`src/background/civilizationCoordinator.ts:890–1255`): mọi thay đổi `inventory`, `buildings`, `paths` và xóa `fq_build_draft` đã chạy chung trong **1 `executeCivilizationTransaction` dưới `StorageMutex`**, nên bổ sung ghi `conn`/`blocked` + vá cạnh hàng xóm nguyên tử **khả thi 100%, không có điều kiện dừng**.

---

## 2. Tóm tắt Thiết kế Đã chốt (`docs/design_path_rail.md`)

- **Thuật toán nối theo nét kéo (`conn` 4-bit `N=1, E=2, S=4, W=8`):** Ghi dấu vết bước đi `rawTrace` liên tiếp 4-hướng (bao gồm cả ô Đường có sẵn mà con trỏ đi qua) tách biệt khỏi danh sách ô trống `addedCoords` tốn kho; chỉ các bước trực giao kế tiếp và các quy tắc auto-junction (`J1` bắt đầu/đâm xuyên ô cũ, `J2` click đơn nối tiếp đầu mút thẳng hàng, `J3` dừng mũi nét lao thẳng vuông góc vào đường, `J4` tôn trọng `blocked`) mới tạo cạnh đối xứng — **kéo `2` đường song song trên `2` hàng/cột kề nhau không bao giờ dính sang nhau**.
- **Công cụ `Cắt/Nối` (`Edge Toggle`) & `blocked`:** Nút thứ 3 cạnh Cọ/Tẩy trên `HorizontalBuildBar`; bắt cạnh chung giữa `2` ô Đường kề trong vùng `dist <= 0.42` (vùng bấm `~13.4px` ngay cả khi zoom `50%` trên `400×600`), đảo trạng thái nối + lưu bit `blocked` đối xứng để nét cọ sau không tự hàn lại; cạnh chạm `draftPaths` lưu vào `fq_build_draft` (Undo được), cạnh `placed ↔ placed` gọi nguyên tử `UPDATE_PATH_CONNECTIONS`.
- **Ghost Draft, Xóa & Migration `v13 / civ v8`:** `DraftPathTile.conn` tự mang bit hướng sang `placedPaths` nên `Undo` (`Ctrl+Z`), `Delete`, `Clear All` hoàn nguyên `0` rác; xóa/nhà đè trả Kho giữ nguyên `era`/`paidCoins` (`0C` hoàn ví) và xóa sạch bit `conn`/`blocked` ở 4 hàng xóm. Migration `v12 → v13` suy dẫn `conn` theo kề 4-hướng cho đường cũ (không đứt save cũ), `sanitizeCivilizationState` tự chữa lệch bit (`0` mất save).
- **Tile đường mảnh `8px` & Hook `P8.4` (`64×64 px`, `4×4` ô `16×16`):** Thân đường nằm gọn trong `[4..11]` (`6px` mặt + `1px` viền 2 bên), chừa **`8px` khe cỏ xanh (`50%` ô)** giữa `2` đường song song; dùng thuần `TINY_TOWN_PALETTE` Era 2–6; bỏ Row 4 `64×80`. Đã vẽ đủ `9` ca ASCII `(a..i)`, chứng minh render `O(1)/ô` (`< 20ms` cho `250/500` ô) và chia **`4` chặng `P7.9d` (`0 → A → B → C`)**.

---

## 3. `6` Điểm Cần Chủ dự án Quyết Trước Khi Code `P7.9d` (`docs/design_path_rail.md` §10)

| # | Vấn đề cần chốt | Khuyến nghị (Phương án A) | Phương án thay thế (B) |
|---:|---|---|---|
| **1** | Lưu thao tác `Cắt/Nối` giữa 2 ô đã xây (`placed ↔ placed`) | Commit ngay qua `UPDATE_PATH_CONNECTIONS` (như `REMOVE_PATHS`) | Gom vào `fq_build_draft`, chỉ lưu khi bấm `Xác nhận` |
| **2** | Cọ kéo băng qua cạnh đã `Cắt/Nối` (`blocked = 1`) | Giữ nguyên ngắt nối (`blocked` thắng cọ; bấm `Cắt/Nối` để nối lại) | Kéo đâm thẳng qua cạnh bị cắt thì tự gỡ `blocked` & nối lại |
| **3** | Click đơn `1` ô trống cạnh đường có sẵn | Chỉ tự nối khi gặp **đầu mút cụt thẳng hàng** (`popcount=1` cùng trục) | Click đơn `1` ô luôn tạo ô cô lập `conn = 0`; chỉ kéo mới nối |
| **4** | Bề rộng đường mảnh / khe cỏ giữa 2 đường song song | Tổng **`8px`** (`[4..11]`, khe cỏ **`8px`** = `50%` ô) | Tổng **`6px`** (`[5..10]`, khe cỏ **`10px`**, mảnh hơn ở zoom `50%`) |
| **5** | Quy tắc `J3` (thả chuột sớm `1` ô khi lao thẳng vào đường) | **Bật `J3`** (tự nối chữ `T`/đóng vòng khi mũi kéo chĩa thẳng vào ô cũ) | Tắt `J3` (bắt buộc con trỏ kéo vào tận ô đích mới nối) |
| **6** | Khi Tẩy ô ở giữa, giữ hay xóa vết `blocked` trên hàng xóm? | **Xóa sạch** `conn` & `blocked` trỏ về ô trống (tránh kẹt khi đặt lại) | Giữ nguyên `blocked` cũ trên các ô hàng xóm còn lại |

---

## 4. Báo cáo & Xác nhận Không Sửa Mã (`0` Code/Test/Schema)

- **Đã tạo/cập nhật tài liệu:** `docs/design_path_rail.md` *(mới)*, `docs/ROADMAP.md`, `PROJECT_STATUS.md`, `docs/MILESTONE_DIGEST.md`, `docs/reports_archive/INDEX.md`, `/respond.md`; đã xoay vòng `/respond.md` (`P7.9b`) → `docs/reports/report_p7_9b_path_corner.md` và đưa `4` báo cáo cũ (`report_p8_2a..c`, `report_design_shop_p77`) về đúng `docs/reports_archive/` (`docs/reports/` còn `3` tệp `<= 6`).
- **Xác nhận:** **`0` chỉnh sửa `src/`, `__tests__/`, `tools/`, `scripts/`, `public/`, `package.json`, hay phiên bản schema.** Kết quả kiểm lệnh nguyên trạng đĩa hiện tại: `npm run lint` → **`21` lỗi TS**; `npm test` → **`436 / 540` PASS (`104 FAIL`, `167` tệp)**; `dist/` chưa dựng.
