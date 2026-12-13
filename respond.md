PHASE 8.8 — Classical Age sprites (ART-7)

Chào bạn, mình đã hoàn tất việc tích hợp toàn bộ **12 sprite Classical Age (Era 4, Hy Lạp–La Mã) phong cách Stardew V2** từ nguồn chuẩn `classical_matrices.md` + `sprites/*.png` lên snapshot `P8.9` (`schema v14 / fq_civilization v9`), bảo toàn nguyên vẹn kinh tế, vòng đời dân `P6.12`, `line_dwelling crew = 1`, footprint, nhịp `PACE-2b`, và khóa mặc định **`ERA_ADVANCE_ENABLED = false`** trong `dist/`.

---

## 1. Xác Thực Nguồn Chuẩn (`0` Tự Vẽ) & Bảng SHA-256 RGBA

- Toàn bộ `12` PNG gốc + `classical_matrices.md` + `comparison.png` đã được lưu tại `art_src/classical_stardew/` và dọn sạch `public/assets/aistudio/` (`0` tệp sinh sprite tự vẽ, `0 B` rác lọt vào `dist/`).
- Chuyển đổi trực tiếp qua `npx tsx tools/png-to-matrix.ts --classical-stardew` vào `src/ui/components/civilization/classicalStardewSpriteData.ts`: **`12/12` sprite đạt `0` pixel lượng tử hóa (`outOfPaletteCount = 0`)** và khớp **100% từng pixel / từng byte RGBA SHA-256** với `classical_matrices.md`:

| # | `spriteId` (`CLASSICAL_STARDEW_SPRITE_DATA`) | `width×height` | `overflowTop` | SHA-256 RGBA (`width×height×4` bytes) |
|---:|---|---:|---:|---|
| 1 | `classical_line_provisions_l16_22` | `32×40` | `8` | `c5874e3555fd5ffcd26c454c92ddbae75b51172d22d16f3c26cee4e8e562c5af` |
| 2 | `classical_line_dwelling_l16_22` | `48×64` | `16` | `2b1b80efdbf8736207539dc3d7753a6d05ffdd391c53b4e0dd0aed22aa747a5d` |
| 3 | `classical_line_wisdom_l16_22` | `32×48` | `16` | `f5d9485d2899d72b96ec390e252e3fcf38d398293b9fbc51e64601250545dd09` |
| 4 | `classical_line_hearth_l16_22` | `16×24` | `8` | `db3c04994932893b5f909c4e6510334656df902de2fb82b2dcdd3c8302010656` |
| 5 | `classical_line_monument_l16_22` | `16×48` | `32` | `221fcba0e87e5da59826a08650561b05714b8f0ca6e3fd98bf1a667ca5248d4e` |
| 6 | `classical_line_survey_l11_17` | `32×72` | `24` | `4165e2623d6c294a8d81aae45695a721f6f831b79dca3d018d8b3b19dda2ef58` |
| 7 | `classical_line_workshop_l11_17` | `48×40` | `8` | `8690889ad43c00da6ba08176bbb1b00e02bd04e51f37c67df8caaf314e34330f` |
| 8 | `classical_line_aqueduct_l6_12` | `48×56` | `24` | `7efd2335e5b1b46ac841de62e5c730027b6314c7d27d1c1453dbbb492d77cf0f` |
| 9 | `classical_line_guildhouse_l6_12` | `48×64` | `16` | `8e3b75f290ebfd176ab1e5c7b6d775a6815015c51ecafa8a81ed616dbfeab3d3` |
| 10 | `classical_line_academy_l1_7` | `48×40` | `8` | `fdf4a17c550fa592f19e9c5c60586ae384825a68376cd03c4a0661a66ce38f87` |
| 11 | `classical_line_amphitheater_l1_7` | `32×56` | `8` | `abe45390c5a560d7311dad0bc021055923ea0cc09dd15933d3450683bf2fe4ae` |
| 12 | `classical_line_council_l3` | `64×72` | `24` | `68d5f0f4d55cc93347ed2ac4bdf0a05f13d5964d8b5ef9d352eb7e27d1f0e323` |

---

## 2. Mở Rộng `BUILDING_PALETTE_V2` (`73 → 82` Entries)

- Bảo toàn toàn bộ `26` hex `TINY_TOWN_PALETTE` (`S → Z`), bóng `S` (`RGBA(34, 60, 26, 90)`), `37` màu Stone, `3` màu Bronze, `6` màu Iron, và bổ sung **`9` màu mới trong `CLASSICAL_V2_EXTRA_PALETTE`** (không trùng giá trị màu):
  - `'(': '#3c2822'` · `')': '#46342c'` · `'+': '#6e2e26'` · `'-': '#963428'` · `'/': '#968260'` · `':': '#be4634'` · `'<': '#c85438'` · `'>': '#ec7850'` · `'?': '#ece4d0'`
- Đã kiểm tra giữ nguyên toàn bộ dict và SHA-256 của `STONE_STARDEW_SPRITE_DATA`, `BRONZE_STARDEW_SPRITE_DATA`, `IRON_STARDEW_SPRITE_DATA`, cùng các dict di sản `STONE_AGE`, `BRONZE_AGE`, `IRON_AGE`, `BATCH1`.

---

## 3. Registry, Khung Thi Công `_c0.._c3` & Kiểm Toán Ánh Sáng Đêm (`5` Sáng / `7` Tối)

- **Registry & Thi công (`spriteRegistry.ts`, `tools/lib/registryBridge.ts`):** Nối trọn `12/12` Band `CLASSICAL` trong `UNIFIED_LINE_SPRITE_BANDS` sang `CLASSICAL_STARDEW_SPRITE_DATA` với `constructionMode: 'generated'` → **`65` Band Slots = `64` `generated` / `0` `hand_drawn` / `1` `instant`** (`line_hearth:STONE`). Tổng số placeholder toàn catalog giảm từ **`42 → 30`** (`CLASSICAL: 0`, `MEDIEVAL: 14`, `RENAISSANCE: 16`).
- **Ánh sáng Đêm Chính Xác `5` Sáng / `7` Tối (`buildingCatalog.ts`, `buildingLights.ts`):**

| Dòng (`lineId`) | Trạng thái đêm ở Classical | Chi tiết neo pixel (`bandAnchors`) / Điều kiện tắt |
|---|---|---|
| `line_hearth` | **SÁNG** | `{ x: 8, y: 8, overflowTopPx: 8 }`, bán kính gốc `12/16` (`scaleWithLevel: true` → `1.03125` ở `Lv.16`) |
| `line_survey` (*Pharos*) | **SÁNG (Rộng nhất Era 4)** | `minLevel: 11, maxLevel: 17`, `{ x: 15, y: 7, overflowTopPx: 24 }`, bán kính `20/16 = 1.25` (`scaleWithLevel: false`) |
| `line_workshop` | **SÁNG** | `{ x: 37, y: 33, overflowTopPx: 8 }`, bán kính gốc `14/16` (`scaleWithLevel: true` → `1.09375` ở `Lv.11`) |
| `line_dwelling` | **SÁNG (Khi có dân)** | `{ x: 24, y: 58, overflowTopPx: 16 }`, bán kính gốc `8/16` (`scaleWithLevel: true` → `0.6875` ở `Lv.16`, `requiresResidents: true`) |
| `line_council` (*Curia* Lv.3) | **SÁNG (Chậu lửa đôi)** | `maxLevel: 3`, 2 điểm `{ x: 17, y: 63, overflowTopPx: 24 }` & `{ x: 48, y: 63, overflowTopPx: 24 }`, bán kính `8/16` |
| `line_provisions` | **TỐI** | Không cấu hình `lightSource` |
| `line_wisdom` | **TỐI** | `excludedLevelRanges: [{ minLevel: 16, maxLevel: 22 }]` |
| `line_monument` | **TỐI** | `excludedLevelRanges: [11..15, 16..22]` |
| `line_aqueduct` | **TỐI** | Không cấu hình `lightSource` |
| `line_guildhouse` | **TỐI** | `excludedLevelRanges: [1..5, 6..12]` |
| `line_amphitheater` | **TỐI** | `minLevel: 8` (tắt ở Classical `Lv.1–7`) |
| `line_academy` | **TỐI** | `minLevel: 8` (tắt ở Classical `Lv.1–7`) |

---

## 4. Tên Lịch Sử Hy–La EN/VI, Gallery & Xuất Asset

- **Tên & Mô tả Lịch sử EN/VI (`src/i18n/locales/{en,vi}.ts`):** Cập nhật trọn `12` cặp `name` / `desc` band Classical (*Classical Horreum / Kho Ngũ Cốc Horreum*, *Classical Villa / Biệt Thự Cổ Đại*, *Classical Great Library / Đại Thư Viện Cổ Đại*, *Classical Brazier Shrine / Đài Lửa Thiêng Cổ Đại*, *Classical Victory Column / Cột Chiến Thắng Cổ Đại*, *Classical Pharos Beacon / Tháp Hải Đăng Cổ Đại*, *Classical Stone & Forge Yard / Xưởng Rèn & Đá Cổ Đại*, *Classical Curia / Nguyên Lão Viện Cổ Đại*, *Classical Grand Aqueduct / Đại Cầu Dẫn Nước Cổ Đại*, *Classical Forum Collegium / Đại Sảnh Diễn Đàn Cổ Đại*, *Classical Amphitheater / Đấu Trường Cổ*, *Classical Academy / Học Viện Cổ Điển*), sạch hoàn toàn chữ `"Thương Hội"`, `"Hội Quán"`, `"đá phiến"`, `"slate"`, `"guild"`, giữ **`1,448` khóa EN/VI `100%` parity**.
- **UI & Exports:** Thêm khu `gallery-classical-stardew-scale` (`82 entries`) trên `SpriteGallery.tsx`; `npx tsx tools/export-sprites.ts` xuất **`728` entries / `1,456` PNGs / `0` zero-pixel / `30` placeholders**, gói nén `exports/focusquest_sprites.zip` (`1,564,026 B`).

---

## 5. Kết Quả Kiểm Định Toàn Diện & QA Chrome Thật

| Lệnh kiểm định | Kết quả |
|---|---|
| `npm run lint` (`tsc --noEmit`) | **`PASS` (`0` lỗi)** |
| `npm test` (`184` tệp) | **`1,047 / 1,047 PASS` (`0` FAIL)** (`1,043` tĩnh + `+4` `lifecycleRecovery`; gồm `+7` ca mới `classicalStardewP88.test.ts` + cập nhật `5` tệp liên quan) |
| `npx tsx scripts/simulatePacing.ts` | **`EXIT 0` (`10/10` Era PASS `+0.0%`, `RetireDip = 0%`)** |
| `VITE_ERA_ADVANCE=true npm run build` | **`PASS` (`1,831` modules)** |
| `npm run clean && npm run build` | **`PASS` (`33` tệp / `2,166,291 B`, `ERA_ADVANCE_ENABLED = false`)** |

- Đã cập nhật đầy đủ `docs/reports/report_p8_8_classical.md`, xoay vòng `report_p8_5_overflow.md` sang `docs/reports_archive/` (`6` báo cáo ở `docs/reports/`, `90` báo cáo lưu trữ tại `docs/reports_archive/INDEX.md`), đồng bộ `ART_DIRECTION.md`, `ERA_ASSET_PLAN.md`, `MILESTONE_DIGEST.md`, `PROJECT_STATUS.md`, `ROADMAP.md`, `test_inventory.md`, và bổ sung **Ca 17** vào `docs/QA_ERA_ADVANCE.md` để bạn kiểm tay trực tiếp trên Chrome Unpacked (`>= 116`).
