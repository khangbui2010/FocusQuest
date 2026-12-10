PHASE 7.9b — Đường: mảnh góc (PATH-CORNER)

> **Trạng thái:** Đã hoàn tất sửa triệt để lỗi "lỗ cỏ vuông giữa 4 ô gặp nhau" khi rải Đường song song `2×N` / `3×3` theo đúng Hướng B đã chốt (`16` tile nền khít góc + `4` mảnh góc phụ `NE/SE/SW/NW` tính động, **không đổi schema `v12 / civ v7`**). Đạt **`989 / 989` PASS (`172` tệp)**, **`npm run lint` (`0` lỗi)**, `simulatePacing.ts` **`10/10 (+0.0%)`**, QA build `VITE_ERA_ADVANCE=true` (`1,824` modules), và bản production sạch **`ERA_ADVANCE_ENABLED = false`** (`dist/` `33` tệp / **`1,963,328 B`**).

---

## 1. Đối Soát Chặng 0 & Nguyên Nhân Gốc Rễ

- **Nền đầu vào thực tế:** Sau `P7.9` có `984 / 984` PASS (`171` tệp), schema `v12` / `fq_civilization: v7`, `ERA_ADVANCE_ENABLED = false`, `dist/` `33` tệp (`1,955,929 B`).
- **Nguyên nhân triệu chứng:** Trong `isRoadMaskCell` (`pathSprites.ts`), `ROAD_MIN = 3, ROAD_MAX = 12` khiến `4` góc `3×3` ngoài cùng luôn trả `false`; khi 4 ô gặp nhau ở cấu trúc `2×N` hoặc `3×3`, mặt nạ 4-bit chỉ biết 4 hướng kề nên tự cắt bo góc và vẽ viền tối quanh một lỗ cỏ `6×6` lặp lại tại mỗi giao điểm.
- **Giải pháp đã cài đặt (Hướng B):**
  1. **16 tile nền khít góc (`Rows 0–3`):** Nếu hai hướng kề trực giao cùng nối (`N&&E`, `E&&S`, `S&&W`, `W&&N`), điền vuông góc phần tư góc chung (`[13..15, 0..2]` v.v.), bỏ vát chamfer và không vẽ viền/trim trên cạnh hoặc góc đã nối (`isCellFilled` kẹp tọa độ biên theo mảng `occupied` nên `bitmask = 15` tạo trọn `256` pixel mặt đường đặc).
  2. **4 mảnh góc đè (`cornerMask` — `NE=1, SE=2, SW=4, NW=8`, `Row 4`):** `computePathCornerMask` chỉ bật bit góc khi **cả hai hướng kề đều là Đường VÀ ô chéo tương ứng KHÔNG phải Đường**. Trên nền `PathBitmapCanvas`, mảnh góc vẽ viền/vát cong (`curbSpans`) nối khớp từng pixel với hàng xóm rồi đục rỗng phần cỏ (`cutoutSpans` dùng `clearRect`) để xuyên thấu nền địa hình bên dưới (tương thích luôn `P8.4`).

---

## 2. Layout Spritesheet `64×80 px` & Quy Tắc Vẽ (`P8.4` Ready)

### 2.1. Bố cục `PATH_ERA_SPRITESHEET_HOOKS` (`cols: 4`, `rows: 5`, `tileSize: 16`, `64×80 px`)

| Hàng (`y`) | Nội dung | Cột `0` (`x=0..15`) | Cột `1` (`x=16..31`) | Cột `2` (`x=32..47`) | Cột `3` (`x=48..63`) |
|---|---|---|---|---|---|
| **Hàng 0 (`y=0..15`)** | Base `0..3` | `0 · isolated` | `1 · end_n` | `2 · end_e` | `3 · corner_ne` |
| **Hàng 1 (`y=16..31`)** | Base `4..7` | `4 · end_s` | `5 · straight_ns` | `6 · corner_es` | `7 · tee_nes` |
| **Hàng 2 (`y=32..47`)** | Base `8..11` | `8 · end_w` | `9 · corner_nw` | `10 · straight_ew` | `11 · tee_new` |
| **Hàng 3 (`y=48..63`)** | Base `12..15` | `12 · corner_sw` | `13 · tee_nsw` | `14 · tee_esw` | `15 · cross_nesw` |
| **Hàng 4 (`y=64..79`)** | **4 Mảnh Góc (`P7.9b`)** | **`NE` (`bit=1`)** `corner_notch_ne` | **`SE` (`bit=2`)** `corner_notch_se` | **`SW` (`bit=4`)** `corner_notch_sw` | **`NW` (`bit=8`)** `corner_notch_nw` |

- **Tương thích PNG `P8.4`:** `renderPathBitmap` đọc `height >= 80` để đục `cutoutSpans` và ghép `Row 4`; nếu gặp sheet cũ `64×64` sẽ tự fallback chỉ vẽ `Rows 0..3` an toàn không lỗi; phần `contentKey` & `renderSignature` gắn kèm `cornerMask` + cờ `64`/`80`.
- **Phạm vi cập nhật cục bộ `3×3`:** `recomputePathNeighborhoodMasks` tính lại `bitmask` và `cornerMask` trong tối đa `9` ô (`center` + `8` ô xung quanh), đồng nhất tuyệt đối giữa Ghost (`draftPaths`) và Đường đã xác nhận (`placedPaths`), không lưu xuống storage.

---

## 3. Tệp Sửa Đổi, Hiệu Năng, Build & Kết Quả Kiểm Chứng

### 3.1. Các tệp đã sửa / thêm
- **Logic lõi:** `src/core/civilization/pathRules.ts` (`PATH_CORNER_NE/SE/SW/NW`, `PATH_CORNER_VARIANTS`, `computePathCornerMask`, `computePathCornerMaskMap`, `computePathAutoTileMasks`, `recomputePathNeighborhoodMasks`).
- **Sprite, Renderer & Gallery:** `src/ui/components/civilization/pathSprites.ts`, `src/ui/components/civilization/pathBitmapRenderer.ts`, `src/ui/components/civilization/SpriteGallery.tsx` (Section 8 thêm đủ 4 mảnh góc Row 4 theo 5 Era + cụm demo tương tác `2×5`, `3×3` đặc, `3×3` rỗng, `L-Turn + T-Junction`).
- **Kiểm thử & Tài liệu:** `__tests__/ui/pathCornerAutoTile.test.ts` (mới, `5` ca), `__tests__/ui/pathUiAndPerf.test.ts` (`hook.rows=5`), `docs/{design_shop_inventory_build,QA_ERA_ADVANCE,test_inventory,MILESTONE_DIGEST,ROADMAP}.md`, `ARCHITECTURE.md`, `PROJECT_STATUS.md`, `docs/reports_archive/INDEX.md` (xoay vòng `report_p7_9_path1.md` vào `docs/reports/` và `report_design_shop_p77.md` vào `docs/reports_archive/`).

### 3.2. Kết Quả Kiểm Định & Build Thực Đo

| Hạng mục | Cấu hình / Quy mô | Kết quả thực đo | Ghi chú |
|---|---|---|---|
| **Hiệu năng Canvas (`PathBitmapCanvas`)** | Mock `24×24` (`250` & `500` ô đa Era) | **`250` ô: `3.479 ms`** (`29,422 fillRects`) · **`500` ô: `6.297 ms`** (`60,172 fillRects`) | Mục tiêu `< 20 ms`; lặp `renderSignature`: **`0` lần vẽ lại** |
| **Test góc & Repro mới (`pathCornerAutoTile.test.ts`)** | `2×7` raster, `64×80` palette Tiny Town, `L / 3×3 / vòng rỗng / T / Ngã tư`, `3×3` incremental, `v12`, PNG `64×80`/`64×64`, `SpriteGallery` | **`5 / 5 PASS`** (chạy cùng `pathSystem` + `pathUiAndPerf` `15 / 15 PASS`) | Trước cài đặt đạt RED đúng repro; sau cài đặt xanh 100% |
| **`npm test`** | Toàn bộ `172` tệp (`985` tĩnh + `+4` runtime) | **`989 / 989 PASS`** (`0` fail, `0` skipped) | Khớp `docs/test_inventory.md` |
| **`npm run lint` (`tsc --noEmit`)** | Toàn repo (`src`, `src/dev`, `__tests__`, `scripts`, `tools`) | **`0` lỗi** | Không phá i18n (`1,336` khóa) hoặc JSX guard |
| **`simulatePacing.ts`** | Mô phỏng 11 Era | **`10 / 10 PASS (+0.0%)`** | **`0` đổi kinh tế / schema `v12` (`civ v7`)** |
| **`VITE_ERA_ADVANCE=true npm run build`** | Bản QA bật chuyển Era | **PASS (`1,824` modules)** | Sẵn sàng test đa Era |
| **`npm run clean && npm run build`** | Bản production mặc định (`ERA_ADVANCE_ENABLED = false`) | **PASS (`33` tệp · `1,963,328 B`)** | Tăng **`+7,399 B`** so với `1,955,929 B` của `P7.9` do logic góc `cornerMask`, `4` mảnh góc `5` Era & demo Section 8 |

---

## 4. Checklist Kiểm Tay Chrome (`>= 116`)
Xem đầy đủ trong **`docs/QA_ERA_ADVANCE.md` (Ca 10 — Mục P7.9b)**, trọng tâm:
1. Mở bản dựng `dist/` (hoặc `#sprites` ở Web Preview) kiểm tra cụm `2×5`/`2×7` & khối `3×3` đều liền mạch **`0` lỗ cỏ vuông** và **`0` viền tối**, cả lúc là **ghost nháp** lẫn **sau khi bấm Xác nhận**.
2. Kiểm tra vòng rỗng `3×3`, góc cua chữ `L` và ngã ba chữ `T` giữ đúng **bo góc trong tròn đều**; dùng Tẩy xóa 1 ô giữa khối rồi vẽ lại kiểm tra cập nhật góc tức thì.
3. Thử kết hợp hai Era cạnh nhau (`BRONZE + IRON`), zoom `100% / 125% / 150%`, và ban đêm `P8.1` để chắc không lộ khe pixel.
