# BÁO CÁO NGHIỆM THU MILESTONE 5G-2 — THAY BỘ ASSET BRONZE AGE (CẬN ĐÔNG) & ĐỒNG BỘ PHONG CÁCH DÂN LÀNG STONE AGE

> **Lưu ý sao lưu:** Báo cáo `respond.md` trước đó (`5C-3`, `16,722 B`) đã được sao lưu nguyên vẹn sang `respond_5g2_prev.md` (giữ nguyên toàn bộ `respond_5c3_prev.md`, `respond_5c2c3_prev.md`, `respond_5g_prev.md` và mọi tệp `respond_*_prev.md` khác trong repo).
> **Trạng thái nghiệm thu trình duyệt:** **Chưa kiểm chứng trên Chrome thật** *(toàn bộ kết quả dưới đây được xác minh qua kiểm toán pixel/SHA-256 nhị phân, Vite dev server `http://127.0.0.1:3000`, `tsc --noEmit`, `vite build`, kiểm toán gói `dist/` và `3` lượt chạy liên tiếp toàn bộ bộ kiểm thử `tsx --test`).*

---

## 1. Tóm tắt & Phạm vi Milestone 5G-2

- **Nguyên tắc giữ nguyên:** Không vẽ lại, không chỉnh sửa bất kỳ pixel hoặc ma trận nào từ gói `focusquest_villagers_buildings_assets.zip`; không đổi kinh tế, công thức thưởng, `schemaVersion` (`7`), `CURRENT_CIVILIZATION_SCHEMA_VERSION` (`2`), `ERA_ADVANCE_ENABLED = false`, giao thức `Message`, quyền `public/manifest.json`, asset công trình/công cụ Stone Age, hay asset Iron Age.
- **Kết quả tổng quan:** Đã giải nén nguyên bản toàn bộ `14` tệp từ `focusquest_villagers_buildings_assets.zip`, đồng bộ `#sprites` (`SpriteGallery.tsx`), bổ sung `__tests__/ui/eraAssets5g2.test.ts` (`4` test), cập nhật `5` tài liệu liên quan, build `dist/` sạch (`34` tệp, `1,510,800 B`) và đạt **`847 / 847 PASS`** trong **`3` lượt chạy `npm test` liên tiếp** với `0` lỗi lint.

---

## 2. Chặng 0 — Kiểm toán (trước khi tích hợp)

1. **Đối chiếu 14 đường dẫn trong `focusquest_villagers_buildings_assets.zip`:**
   - Cả `14/14` tệp khớp đúng đường dẫn repo (`13` tệp ghi đè + `1` tệp mới `docs/assets/era/villagers_stone_preview.png`):
     - `src/ui/components/civilization/bronzeSpriteData.ts` (`21,914 B`)
     - `src/ui/components/civilization/bronzeConstructionSpriteData.ts` (`94,283 B`)
     - `public/assets/sprites/era/tool_skins_16.png` (`1,353 B`)
     - `public/assets/sprites/villagers/{elder,crafter,woodworker,smith,merchant,mason}.png` (`1,130 B`, `1,144 B`, `1,147 B`, `1,082 B`, `1,221 B`, `1,140 B`)
     - `docs/assets/era/{villagers_stone_preview,bronze_buildings_preview,bronze_construction_stages_preview,tool_skins_preview,villagers_bronze_preview}.png` (`7,405 B`, `11,479 B`, `31,059 B`, `4,556 B`, `7,933 B`)
   - Xác minh toàn bộ `10` const `BRONZE_*_ROWS` và `BRONZE_BUILDING_SPRITES` giữ nguyên ID, kích thước, tên export và chỉ dùng ký tự hợp lệ trong bảng màu Tiny Town.

2. **Kiểm toán từng pixel `public/assets/sprites/era/tool_skins_16.png` (`64×48` RGBA):**
   - **Hàng 0 (Stone, `y=0..15`):** Giữ nguyên **bit-identical**, SHA-256 `03a952aa2783b8f739f3a23df9c06eabc90022319af9b9b9a1f74e63c36cd946` (`0` pixel khác biệt).
   - **Hàng 2 (Iron, `y=32..47`):** Giữ nguyên **bit-identical**, SHA-256 `23f5722fa4ec1087f2db4390df59fe76a2c0fe6f14232cd88317b4ab0ab51fec` (`0` pixel khác biệt).
   - **Hàng 1 (Bronze, `y=16..31`):** Cập nhật từ `db2cd020621901a676862a51df102980d578d96b1855f5939c06d119f86c7463` sang `4dd77ec00951330ea54075fbbfc0ce54974b1a6738f65e9d0221d774433c5d18` (`469` pixel khác biệt — đổi skin đồng mới mà không chạm hàng Stone hay Iron).

3. **Kiểm toán `reusedTiles: []` trên `10` công trình Bronze & `40` giai đoạn thi công:**
   - Tất cả `10` sprite Bronze đều là pixel art gốc với `reusedTiles: []`.
   - `SpriteGallery.tsx` (Mục 7 & 7b) và tài liệu `TILE_INDEX.md` / `CREDITS.md` cần cập nhật để hiển thị rõ swatches `1×`, `2× (grass)` (`#84c669`), `2× (dirt)` (`#bd6c4a`) và chú thích `Original pixel art (Tiny Town palette)` khi `reusedTiles.length === 0`.

4. **Kiểm toán tham chiếu dân làng Tiny Dungeon cũ (`#86`, `#88`, `#100`, `#99`):**
   - **Awards (`src/core/awards/awardsCatalog.ts` & `AwardIcon.tsx`):** Giữ nguyên icon `pack: 'tiny-dungeon'` (`#117` dòng 132, `#86` dòng 183 cho `tribe`, `#99` dòng 200 cho `tribe_complete`, `#96` dòng 251 cho `iron_guild`, `#109` dòng 273 cho `iron_master`).
   - **`FocusSceneArea` & hoạt ảnh vào hang `5E-3`:** Dùng `<VillagerSprite>` trỏ tới `/assets/sprites/villagers/{role}.png` nên tự động nhận sheet mới mà không cần sửa logic gameplay.
   - **`SpriteGallery.tsx` (Mục 5):** Còn chú thích cũ `Tile #100 / #88 / #86` — đã lên danh sách sửa thành bản vẽ đồng bộ phong cách `{role}.png`.

5. **Kiểm toán bố cục sheet `64×64` & tương thích Iron Age (`VillagerSprite.tsx`):**
   - Cả `6` sheet (`elder`, `crafter`, `woodworker`, `smith`, `merchant`, `mason`) đều là PNG `64×64` RGBA `8-bit ct=6`.
   - Hàng `0` (`idle`): chỉ có dữ liệu ở `2` cột đầu (`cols 0..1`), `cols 2..3` trong suốt hoàn toàn.
   - Hàng `2` (`walk_right`) & Hàng `3` (`walk_left`): `walk_left` là bản lật ngang **theo từng khung `16×16`** (`col * 16 + (15 - x)` khớp `col * 16 + x` trên từng cột `0..3`), không có công cụ gắn chết trong sprite dân làng.
   - `IRON_VILLAGER_SHEETS` tiếp tục dùng lại `smith/merchant/mason.png` kết hợp CSS `filter: hue-rotate(195deg) saturate(0.85) contrast(1.06)` trong `src/ui/components/civilization/VillagerSprite.tsx` (dòng 64).

---

## 3. Chặng 1 — Tích hợp & Xác minh kỹ thuật

- **Giải nén nguyên trạng:** Nạp cả `14` tệp từ `focusquest_villagers_buildings_assets.zip` vào đúng vị trí repo (giữ nguyên từng byte).
- **Đối chiếu sinh `bronzeConstructionSpriteData.ts` bằng `docs/assets/era/gen_bronze_construction.py`:**
  - Môi trường Python hệ thống không cài gói `PIL`/`Pillow` (`ModuleNotFoundError: No module named 'PIL'` khi gọi trực tiếp ở dòng `from PIL import Image`), nên phần sinh ảnh PNG preview qua `PIL` không chạy trực tiếp; thay vào đó đã chạy phần logic thuần Python sinh TypeScript (dòng 1–85 của `gen_bronze_construction.py`) trên `src/ui/components/civilization/bronzeSpriteData.ts` và xác minh đầu ra **trùng khớp từng byte (`True`)** với `src/ui/components/civilization/bronzeConstructionSpriteData.ts` trong gói zip (còn các tệp PNG preview trong `docs/assets/era/*.png` đã được sao chép nguyên bản từ gói zip).
- **Cập nhật `/src/ui/components/civilization/SpriteGallery.tsx`:**
  - Cập nhật Mục 5 (`Stone Age Villager Sprites & Animations (Custom Style-Synced)`), hiển thị đường dẫn `{role}.png` thay cho nhãn cũ `Tile #100/#88/#86`.
  - Cập nhật Mục 7 & 7b hiển thị bản xem trước `1×`, `2× (grass)` (`#84c669`), `2× (dirt)` (`#bd6c4a`) cùng chú thích `Original pixel art (Tiny Town palette)` khi `sprite.reusedTiles.length === 0`.
- **Kiểm tra Vite dev server (`http://127.0.0.1:3000`):** HTTP `200`, phục vụ đúng kích thước tệp cập nhật cho `tool_skins_16.png` (`1,353 B`) và `6` sheet dân làng (`1,130`, `1,144`, `1,147`, `1,082`, `1,221`, `1,140 B`).

---

## 4. Chặng 2 — Kiểm thử, Build, Lint & Đồng bộ tài liệu

- **Tạo bộ test mới `/__tests__/ui/eraAssets5g2.test.ts` (`4` test):**
  1. Kiểm tra cả `6` sheet dân làng (`64×64` RGBA PNG), `cols 2..3` hàng `idle` trong suốt, lật ngang chuẩn từng khung `16×16` giữa `walk_right` và `walk_left`.
  2. Ghim SHA-256 hàng Stone (`y=0..15`) và hàng Iron (`y=32..47`) trên `tool_skins_16.png` (`64×48`).
  3. Kiểm tra bảng màu Tiny Town và `reusedTiles: []` trên cả `10` công trình Bronze và `40` giai đoạn thi công.
  4. Kiểm tra SSR `#sprites`, `MapGridView`, `FocusSceneArea`, và hiệu ứng `hue-rotate(195deg)` cho dân làng Iron trên `VillagerSprite`.
- **Kết quả chạy toàn bộ test suite (`137` tệp, `843` lời gọi `test(...)` tĩnh, `847` runtime tests) — `3` lượt liên tiếp:**
  - **Lượt 1:** `tests 847` | `pass 847` | `fail 0` | `duration_ms 44663.74`
  - **Lượt 2:** `tests 847` | `pass 847` | `fail 0` | `duration_ms 39978.54`
  - **Lượt 3:** `tests 847` | `pass 847` | `fail 0` | `duration_ms 40238.80`
- **Lint (`npm run lint` / `tsc --noEmit`):** `0` lỗi.
- **Build (`npm run clean && npm run build`):** Thành công — `dist/` gồm `34` tệp (`1,510,800 B`), chứa đầy đủ `tool_skins_16.png` (`1,353 B`) và `6` sheet dân làng; **không** lọt `.zip`, `.py`, `.ts`, hay `villagers_stone_preview.png` vào `public/` hay `dist/`.
- **Tài liệu đã đồng bộ (`5` tệp):**
  - `docs/sprites/TILE_INDEX.md`
  - `public/assets/sprites/CREDITS.md`
  - `PROJECT_STATUS.md`
  - `README.md`
  - `docs/test_inventory.md` (`137` tệp / `843` static / `847` runtime + bổ sung `__tests__/ui/eraAssets5g2.test.ts`)

---

**DỪNG CHỜ DUYỆT.**
