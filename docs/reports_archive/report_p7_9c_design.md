PHASE 7.9c-DESIGN — Đường kiểu ray

> **Trạng thái:** Hoàn tất **kiểm toán lại toàn bộ đĩa sau khi khôi phục snapshot** & **đặc tả thiết kế Đường kiểu "ray"** tại [`docs/design_path_rail.md`](./docs/design_path_rail.md). **`0` chỉnh sửa `src/`, `__tests__/`, `public/`, `tools/` hay schema `v12 / civ v7`** — **DỪNG CHỜ CHỦ DỰ ÁN DUYỆT 6 ĐIỂM QUYẾT** trước khi mở prompt code **`P7.9d`**.

---

## 1. Đối chiếu Đĩa Đã Khôi Phục vs Các Báo Cáo Trước (`P7.9b` / `P7.9` / `P4.x`)

Toàn bộ **`5` tệp nguồn Đường** (`pathRules.ts`, `v12_pathEraStyleSchema.ts`, `pathSprites.ts`, `pathBitmapRenderer.ts`, `PathBitmapCanvas.tsx`) và **`7` tệp test Đường/Ghost** (`172` tệp `.test.ts`) đã có đủ trên đĩa. Tuy nhiên, chạy kiểm định thực tế vẫn có **`4` điểm khác với báo cáo `P7.9b` (`report_p7_9b_path_corner.md`)**:

| Hạng mục | Báo cáo cũ (`P7.9b` / `P4.x`) | Thực tế đo trực tiếp trên đĩa sau khôi phục |
|---|---|---|
| **`npm run lint` (`tsc --noEmit`)** | `0` lỗi | **EXIT 1 — `5` lỗi `TS2345`**, toàn bộ nằm trong tệp chết **`src/ui/components/DurationPresetChips.tsx`** (`33, 61, 91, 122, 125` gọi 5 khóa `timer.setup.*Presets` đã xóa; `P4.x` từng ghi đã xóa nhưng vẫn sót trên đĩa). Toàn bộ mã Đường & Test đạt **`0` lỗi TS**. |
| **`npm test`** | `989 / 989 PASS` (`172` tệp) | **`985 / 989 PASS` (`4 FAIL`)** trên **`172`** tệp:<br>• **`985/985`** ca logic/UI/Migration/Đường (gồm cả `7/7` bộ test `P7.8b-FIX` / `P7.9` / `P7.9b`) **PASS**.<br>• `3` fail chỉ vì **thiếu `dist/`** (`musicPackaging.test.ts:31`, `devGodModeBuildIsolation5e2b.test.ts:63`, `eraAssets5g.test.ts:421`).<br>• `1` fail (`i18nStaticGuard.test.ts:104`) do chính `5` dòng sót trong `DurationPresetChips.tsx`. |
| **`dist/`** | `33` tệp / `1,963,328 B` | **Chưa tồn tại** thư mục `dist/` (chưa chạy `npm run build` trong snapshot đĩa). |
| **Tên migration `v12`** | `MILESTONE_DIGEST.md:444` ghi `v12_pathEraRetentionSchema.ts` | Tên thật trên đĩa (được `migrationRunner.ts:15` import) là **`src/storage/migrations/v12_pathEraStyleSchema.ts`** *(đã sửa tên trong `MILESTONE_DIGEST.md`)*. |
| **`docs/reports/`** | Tối đa `6` tệp (`WORKFLOW.md`) | Sau khôi phục bị dư thành **`9` tệp** *(đã xóa `2` bản trùng 100% SHA-256 #79/#80 và xoay vòng `report_pacing_p610.md` sang #81 → giữ đúng **`6`** tệp tới `report_p7_9b_path_corner.md`)*. |

- **Tình trạng `P7.9b (PATH-CORNER)` trên đĩa:** Đang cài đầy đủ trong `pathRules.ts`, `pathSprites.ts` (`64×80` Row 4, thân `10px` `[3..12]`, góc khít), `pathBitmapRenderer.ts`, `SpriteGallery.tsx` và `__tests__/ui/pathCornerAutoTile.test.ts`. Vì đi ngược yêu cầu **2 đường song song tách khe cỏ**, `P7.9d` Chặng 0 sẽ **xóa `DurationPresetChips.tsx` + gỡ sạch toàn bộ `P7.9b`** (giữ nguyên `v12_pathEraStyleSchema.ts` và hạ tầng mua/tẩy/kho/drag `P7.9`).

---

## 2. Tóm Tắt Thiết Kế Đường Kiểu "Ray" (`docs/design_path_rail.md`)

- **Nối theo nét kéo (`conn` 4-bit tường minh + `blocked?` 4-bit, `Schema v13 / civ v8`):** `rawTrace` ghi cả ô Đường cũ mà con trỏ lướt qua (`applyRailStroke`), chỉ nối các cặp bước liên tiếp + 4 quy tắc `J1–J4` (nối T/`+` khi cắt qua, nối dài đầu mút khi click đơn, đâm thẳng đầu mũi `Head-on Stop`, luôn tôn trọng `blocked`). Hai đường rải thành 2 nét trên 2 hàng kề **không bao giờ tự dính**.
- **Giao dịch nguyên tử & Undo an toàn:** `DraftPathTile` tự mang `conn`/`blocked` trong `fq_build_draft` (`civState.paths` không đổi cho tới khi bấm `Xác nhận`), nên `Undo Ctrl+Z` hay xóa nháp phục hồi đúng `100%` trạng thái ô cũ. `CONFIRM_PLACEMENTS` chạy nguyên tử trong `1` `StorageMutex` (`reconcileRailAdjacencyOnCommit`). Migration `v12 → v13` tự suy dẫn `conn` cũ theo kề 4-hướng (`0` đứt đường cũ).
- **Công cụ `Cắt/Nối` & Sprite `64×64` mảnh (`8px`):** Nút `Cắt/Nối` trên `HorizontalBuildBar` (vùng bấm ranh giới `dist <= 0.42`, khóa Pan, hover cam/xanh) cho phép cắt hoặc nối cầu 1 cú click. Spritesheet quay về **`64×64` (`16` ô `16×16`, bỏ Row 4)** với thân **`8px` (`[4..11]`)** chừa **`8px` khe cỏ (`50%` ô)** giữa 2 đường song song, thuần 26 màu `TINY_TOWN_PALETTE`, `< 20 ms` cho `250/500` ô, **`0` thay đổi giá (`2/4/6/8/10C`) / kinh tế / nhịp**.

---

## 3. `6` Điểm Cần Chủ Dự Án Quyết Trước Khi Mở `P7.9d`

1. **Lưu thao tác `Cắt/Nối` giữa 2 ô đã đặt (`placed ↔ placed`):** **(A — Khuyến nghị)** Gọi `UPDATE_PATH_CONNECTIONS` ngay lúc bấm (y hệt `Tẩy Đường`); hay **(B)** Gom vào Draft, chờ bấm `Xác nhận`.
2. **Kéo Cọ Đường xuyên qua cạnh đã `Cắt/Nối` (`blocked = 1`):** **(A — Khuyến nghị)** Giữ nguyên `blocked` (chống lỡ tay hàn dính 2 đường song song); hay **(B)** Kéo đè qua là tự nối lại.
3. **Click đơn `1` ô trống sát đường cũ:** **(A — Khuyến nghị)** Chỉ nối nếu ô cạnh là đầu mút cụt thẳng hàng (`popcount(conn) === 1`), không dính hông đường song song; hay **(B)** Click đơn luôn là ô cô lập `conn = 0`.
4. **Độ dày thân ray & khe cỏ song song (`16×16`):** **(A — Khuyến nghị)** Thân `8px` (`[4..11]`, khe cỏ **`8px`**); hay **(B)** Thân `6px` (`[5..10]`, khe cỏ **`10px`**).
5. **Tự nối đầu mũi nét (`J3 — Head-on Stop`):** **(A — Khuyến nghị)** Bật `J3` (thả tay ngay trước đường cắt vuông góc tự ghép T/vòng); hay **(B)** Bắt buộc kéo chạm vào ô đích.
6. **Tẩy một ô Đường ở giữa:** **(A — Khuyến nghị)** Xóa sạch cả `conn` lẫn `blocked` hướng về ô bị xóa trên 4 hàng xóm; hay **(B)** Giữ lại `blocked` cũ.
