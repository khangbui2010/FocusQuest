PHASE 7.7 — Thiết kế Shop/Inventory/Build mode/Path/Nền theo Era (DESIGN-SHOP)

> **Tóm tắt nhanh:** Đã hoàn tất tài liệu đặc tả & thiết kế đầy đủ tại [`docs/design_shop_inventory_build.md`](./docs/design_shop_inventory_build.md) (10 mục trọn vẹn) và kiểm chứng mô phỏng ngân sách chỉ-đọc. Toàn bộ mã sản phẩm (`src/`, `public/`, `__tests__/`, `tools/`) được giữ nguyên **100%** (`0` file sửa): **`941 / 941`** tests PASS (`161` tệp), `npm run lint` = **`0` lỗi**, `ERA_ADVANCE_ENABLED = false`, schema **`v10` (`civ v5`)**. **Di dời công trình đã xây** được ghi rõ ngoài phạm vi.

---

## 1. CHẶNG 0 — XÁC NHẬN HIỆN TRẠNG & PHẠM VI

| Hạng mục kiểm chứng | Kết quả thực tế | Đối chiếu đề bài |
|---|---|---|
| `npm test` | **`941 / 941 PASS`** (`161` tệp, `0` fail, `0` skipped) | Khớp tuyệt đối (`941 / 161`) |
| `npm run lint` (`tsc --noEmit`) | **`0` lỗi** toàn repo | Sạch |
| `npx tsx scripts/simulateEra5.ts` | `2h/d OPTIMAL_AGGRESSIVE`: `5.0d / +8.0d / +14.5d / +23.0d (d51) / +31.0d (d82) / +41.0d (d123)` | Baseline chuẩn nguyên vẹn |
| Mã sản phẩm (`src/`, `public/`, `__tests__/`, `tools/`) | **`0` dòng thay đổi** (chỉ soạn tài liệu & xoay vòng báo cáo) | Tuân thủ `DESIGN ONLY` |

---

## 2. TÓM TẮT KIẾN TRÚC & ĐIỂM NHẤN TRONG `docs/design_shop_inventory_build.md`

1. **Dữ liệu & Migration không mất dữ liệu (`v10 → v11`, `civ v5 → v6`):**
   - Bổ sung `inventory: readonly InventoryItemStack[]` (gom stack theo `definitionId`, lưu mảng **`paidUnitCoins: readonly number[]`** để hoàn chính xác 100% khi Smith đổi giá giữa các lần mua và gán đúng `totalCoinsSpent` khi đặt xuống đất), `paths: readonly PathTileRecord[]` (tọa độ `(x, y)` `1×1`, auto-reskin theo `state.era`), và `processedClientTxIds` chống double-submit.
   - Bổ sung khóa lưu trữ **`fq_build_draft`** (`STORAGE_KEYS.BUILD_DRAFT`) giữ nguyên ghost đặt thử qua đóng/mở popup `400×600px` hoặc đổi tab; tự dọn khi đổi Era.
2. **Giao dịch Nguyên tử (`StorageMutex`) & Chống Đếm Kép:**
   - **`PURCHASE_BUILDINGS`:** tính giá + giảm giá Smith hoàn toàn phía Service Worker, kiểm tra hạn mức thống nhất **`placedCount + inventoryCount`** (**không cộng thêm ghost** để tránh đếm kép).
   - **`CONFIRM_PLACEMENTS`:** đặt toàn bộ danh sách ghost **all-or-nothing** trên bản sao `GridMap`, tự bắt va chạm giữa 2 ghost cùng lô, đẩy job vào `assignJobsFifo` 1 lần giữ đúng **FIFO** và trần `360m / 480m`.
   - **`ADVANCE_ERA`:** tự động hoàn **100% tổng `paidUnitCoins` trong Kho**, xóa `fq_build_draft`, và cảnh báo số tiền hoàn ngay trong bước xác nhận 2 của `EraAdvanceModal`.
   - Bổ sung **`10` `ErrorCode` mới** (`156 → 166`) kèm dịch EN/VI đầy đủ.
3. **Giao diện `400×600px` & Khóa Pan thông minh:**
   - Header/Shop đổi CTA `"Build"` → **`Mua công trình / Purchase Buildings`** kèm bộ chọn số lượng `[-][qty][+][MAX]` và nút tắt **"Đặt ngay →"**.
   - Trên màn hình Map, nút **`Xây dựng (N)`** đặt chính giữa ngay trên nút `Map` của `Navbar`; bấm mở **Popup Xây dựng ngang sát đáy** (`HorizontalBuildBar`), tự nâng `map-controls-toolbar` lên `bottom-[112px]` để không che nút Zoom/Recenter.
   - **Khóa Pan:** khi `selectedItemKey !== null`, kéo chuột bị khóa pan (dùng để vẽ Đường hoặc bỏ qua an toàn khi đang cầm công trình); bấm lại vào thẻ đang chọn (`selectedItemKey = null`) hoặc bấm `Esc` thì trả lại pan bản đồ bình thường. Hỗ trợ đầy đủ phím tắt `Esc`, `Delete`/`Backspace`, `Enter`.
4. **Đường (`Path`) & Nền theo Era (`Hướng B`):**
   - Mở khóa từ **Era 2 (`BRONZE_AGE`)**, `1×1`, **`0s`, `0` thợ, `0` buff / `0` thu nhập**, dùng **`4-bit` bitmask (`N=1, E=2, S=4, W=8` → `16` mẫu)** + nội suy **Manhattan 4-hướng** khi kéo nhanh + vẽ trong `TerrainBitmapCanvas` nên **`0` seam** và chịu đúng ánh sáng ngày/đêm `P8.1`.
   - **Kinh tế Đường (mô phỏng chỉ-đọc từ `ERA_CONFIG_TABLE` & `simulateEra5.ts`):** Đề xuất **`2 / 4 / 6 / 8 / 10 C` / ô** cho Era 2–6 (tới Era 11: `14..40C`). Chi phí `20 / 50 / 100` ô chỉ chiếm **`0.26%–1.54%`** (`20–50` ô) ngân sách Era tại `2h/ngày`, bằng `0.10–0.54` phiên `60m`; **lệch đường tới hạn (Critical Path Delta) = `0.00%`**.
   - **Nền theo Era (`ERA_GROUND_REGISTRY`):** Tách bộ nền Era 1–6 (+ định hướng 7–11) hòa sắc với rừng khóa `0.44` và `26` màu `TINY_TOWN_PALETTE`.
   - **Ngân sách Art bổ sung sau này:** `5` tấm Đường `64×64` (`16` ô `16×16`/Era cho Era 2–6) + `~6–8` ô `16×16` nền/Era (có thể chạy trước bằng ma trận fallback `26` màu ở `P7.9` / `P8.4`).
5. **Phân kỳ Triển khai Đề xuất:** **`P7.8`** (Shop + Inventory + Build Mode + `v11`, chia gọn 2 chặng `P7.8a` backend/Shop & `P7.8b` Build Bar UI) → **`P7.9`** (Đường + Auto-tiling + Pan Lock) → **`P8.4`** (Nền theo Era).

---

## 3. CÁC ĐIỂM MỞ CẦN CHỦ DỰ ÁN CHỐT TRƯỚC KHI CODE `P7.8`

Chi tiết ưu/nhược điểm từng phương án nằm tại **Mục 10 của `docs/design_shop_inventory_build.md`**:
1. **Đặt công trình đè lên ô Đường (`Path`):** *(Khuyến nghị A)* cho đặt đè và tự động dọn ô Đường bên dưới khi Xác nhận Xây (hay *(B)* chặn đỏ buộc tẩy Đường trước)?
2. **Hoàn Coins khi Tẩy Đường / bị nhà đè:** *(Khuyến nghị 2B)* lưu `paidCoins` theo ô và hoàn `100%` giá đã trả để vừa thoải mái sửa phố vừa **chống tuyệt đối exploit mua rẻ Era cũ bán đắt ở Era mới** (hay *(2A)* hoàn `50%`, hay *(2C)* `0%`)?
3. **Điều kiện Coins khi Chuyển Era:** *(Khuyến nghị A)* kiểm tra `focusCoins + inventoryRefundCoins >= feeCoins` (tính gộp tiền hoàn Kho 100%) hay *(B)* đòi hỏi `focusCoins >= feeCoins` trước rồi mới cộng hoàn Kho?
4. **Cơ chế lưu Đường khi vẽ:** *(Khuyến nghị A)* live drag preview → commit ngay khi thả chuột `pointerup` (`PLACE_PATHS` / `REMOVE_PATHS`), hay *(B)* gom chung vào `fq_build_draft` chờ bấm `Xác nhận Xây`?
5. **Nền theo Era (`P8.4`):** *(Khuyến nghị A)* đổi nền toàn bản đồ hài hòa rừng tối `0.44` (`0` tile viền chuyển tiếp) hay *(B)* chỉ đổi trong các chunk đã mở khóa?
6. **Giá Đường (`2 / 4 / 6 / 8 / 10 C` Era 2–6) & Thứ tự ưu tiên:** Duyệt mức giá này không, chia `P7.8` thành `P7.8a/b` trong 1 milestone hay 2, và làm **`P7.6` (Era 6 Renaissance)** trước hay **`P7.8–P7.9`** trước?

---

## 4. ĐỒNG BỘ TÀI LIỆU & XOAY VÒNG BÁO CÁO (`docs/WORKFLOW.md`)

- Đã tạo: [`docs/design_shop_inventory_build.md`](./docs/design_shop_inventory_build.md).
- Đã cập nhật: `docs/ROADMAP.md` (thêm `P7.7 ✅`, `P7.8 ⏳`, `P7.9 ⏳`, `P8.4 ⏳`; giữ `P7.6 🔄`), `PROJECT_STATUS.md`, `docs/MILESTONE_DIGEST.md` (`[P7.7]`).
- Đã xoay vòng theo `docs/WORKFLOW.md`: chuyển `docs/reports/report_era5c1.md` → `docs/reports_archive/report_era5c1.md` (`73` bản lưu trong `INDEX.md`), chuyển báo cáo `P8.2c` → `docs/reports/report_p8_2c_art3.md` (giữ đúng `6` tệp trong `docs/reports/`), và lưu báo cáo mới tại `/respond.md`.
