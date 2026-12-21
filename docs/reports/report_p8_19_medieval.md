PHASE 8.19 — Medieval Age sprites (ART-8)

## 1. Tóm tắt kết quả
- **Trạng thái:** ✅ Hoàn tất tích hợp trọn **14 / 14 sprite Medieval (Era 5, châu Âu Trung Cổ)** từ nguồn chuẩn duy nhất `art_src/medieval_stardew/medieval_matrices.md` (chuyển từ `public/assets/aistudio/medieval_matrices_bb8c3b7c.md`, đã dọn sạch `public/assets/aistudio/`). **0 pixel tự sinh/tự vẽ**, **0 file generator được tạo**.
- **SHA-256 RGBA:** **14 / 14 khớp bit-for-bit** với hash gốc (8 ký tự đầu, `transparent = 0,0,0,0`, bóng `S = 34,60,26,90`).
- **Bảng màu V2 (`BUILDING_PALETTE_V2`):** **`82 → 90` entries** (+8 màu Medieval mới, 0 trùng lặp, **chỉ còn `3` ký tự ASCII in được chưa dùng**).
- **Placeholder còn lại:** **`30 → 16`** (`STONE/BRONZE/IRON/CLASSICAL/MEDIEVAL = 0`, chỉ còn `RENAISSANCE = 16`). Tổng band hoàn tất: **`49 / 65`**.
- **Ánh sáng ban đêm Medieval:** Đúng **`6` slot sáng** (`hearth`, `survey`, `workshop`, `dwelling`, `council`, `keep`) và **`8` slot tối** (`provisions`, `wisdom`, `monument`, `aqueduct`, `guildhouse`, `amphitheater`, `academy`, `windmill`).
- **Không đổi:** Kinh tế (`simulatePacing`: `10/10 +0.0%`, `Dip = 0%`), footprints, build limits, villager logic, `RELEASE_MAX_ERA = 'CLASSICAL'`, `ERA_ADVANCE_ENABLED = true`, Schema **`v14 / fq_civilization v9`**, **`5` quyền manifest**, và hash sprite **Stone / Bronze / Iron / Classical** giữ nguyên 100%.

---

## 2. Lưu ý quan trọng: Va chạm ký tự `'S'` trong nguồn & Dung lượng ASCII còn lại
1. **Va chạm ký tự `'S'` (`6` ma trận nguồn: `provisions`, `dwelling`, `aqueduct`, `amphitheater`, `windmill`, `keep`):**
   - Trong bảng chú giải của `medieval_matrices.md`, `'S'` vừa gán màu gỗ vàng **`#cda26c`**, vừa được quy ước là bóng đổ đất **`RGBA(34, 60, 26, 90)`**.
   - **Quy tắc chuẩn hóa đã chứng minh 14/14 hash khớp tuyệt đối:**
     - `y === height - 1` (dòng đáy): `'S'` → bóng đổ `'S'` (`RGBA(34, 60, 26, 90)`).
     - `y < height - 1` (thân công trình): `'S'` → màu gỗ vàng `'n'` có sẵn trong `PILOT_V2_EXTRA_PALETTE` (`#cda26c`).
2. **Cảnh báo dung lượng ASCII cho Renaissance (`P8.3`):**
   - Trong `93` ký tự ASCII in được không khoảng trắng (trừ `'.'`), `BUILDING_PALETTE_V2` hiện đã dùng **`90`**, chỉ còn đúng **`3` ký tự trống**: **`'`**, **`` ` ``**, **`\`**.
   - Đợt `RENAISSANCE` (`16` sprite) cần tái sử dụng màu hiện có hoặc thiết kế bảng mã mở rộng (ví dụ 2 ký tự/token) nếu phát sinh > 3 màu mới.
   - Đã dùng `JSON.stringify(row)` khi ghi `medievalStardewSpriteData.ts` để ký tự `"` (`#d3d6d6`) an toàn cú pháp TS/JS 100%.

---

## 3. 8 màu Medieval mới thêm vào `BUILDING_PALETTE_V2` (`MEDIEVAL_V2_EXTRA_PALETTE`)
| Key V2 | Hex | Nhóm màu |
|---|---|---|
| `,` | `#34414e` | Ngói đá phiến tối |
| `[` | `#4a5a6a` | Ngói đá phiến đậm |
| `]` | `#666d72` | Đá xám tối |
| `_` | `#66798a` | Ngói đá phiến trung |
| `{` | `#8396a6` | Ngói đá phiến sáng |
| `|` | `#8c9396` | Đá vôi xám trung |
| `}` | `#b4b9bc` | Đá vôi xám sáng |
| `"` | `#d3d6d6` | Viền/bề mặt đá sáng |

*(37 màu còn lại trong bộ Medieval tái sử dụng trực tiếp từ `BUILDING_PALETTE_V2` — tổng 45 màu đục.)*

---

## 4. Bảng chi tiết 14 sprite Medieval (`MEDIEVAL_STARDEW_SPRITE_DATA`)
| Line | Sprite ID | Footprint | Kích thước | `ov` | Band | Tên EN | Tên VI | SHA-256 RGBA (8) | Trạng thái đèn |
|---|---|---|---|---:|---|---|---|---|---|
| `line_provisions` | `medieval_line_provisions_l23_30` | 2×2 | 32×40 | 8 | L23–30 | Tithe Barn | Kho thóc thuế | `dc99d5a7` | Tối |
| `line_dwelling` | `medieval_line_dwelling_l23_30` | 3×3 | 48×64 | 16 | L23–30 | Half-timbered Townhouse | Nhà phố khung gỗ | `5ac6f927` | **Sáng** `(20,49)`, `r=0.5` |
| `line_wisdom` | `medieval_line_wisdom_l23_30` | 2×2 | 32×48 | 16 | L23–30 | Scriptorium | Phòng chép sách | `52876729` | Tối (`excluded 23..30`) |
| `line_hearth` | `medieval_line_hearth_l23_30` | 1×1 | 16×24 | 8 | L23–30 | Iron Cresset | Giỏ lửa sắt | `e3997a73` | **Sáng** `(8,5)`, `r=0.75` |
| `line_monument` | `medieval_line_monument_l23_30` | 1×1 | 16×40 | 24 | L23–30 | Wayside Cross | Thập tự bên đường | `b504e00d` | Tối (`excluded 23..30`) |
| `line_survey` | `medieval_line_survey_l18_25` | 2×3 | 32×72 | 24 | L18–25 | Beacon Tower | Tháp lửa hiệu | `94232530` | **Sáng** `(16,8)`, **`r=1.375`** *(lớn nhất)* |
| `line_workshop` | `medieval_line_workshop_l18_25` | 3×2 | 48×40 | 8 | L18–25 | Smithy | Lò rèn | `6be48450` | **Sáng** `(15,31)`, `r=0.875` |
| `line_aqueduct` | `medieval_line_aqueduct_l13_20` | 3×2 | 48×48 | 16 | L13–20 | Water Mill | Cối xay nước | `73eb1bee` | Tối |
| `line_guildhouse` | `medieval_line_guildhouse_l13_20` | 3×3 | 48×64 | 16 | L13–20 | Guildhall | Hội quán | `97f6618a` | Tối (`excluded 13..20`) |
| `line_amphitheater` | `medieval_line_amphitheater_l8_15` | 2×3 | 32×56 | 8 | L8–15 | Tourney Lists | Trường đấu kỵ sĩ | `6b0b55d2` | Tối (`excluded 8..15`) |
| `line_academy` | `medieval_line_academy_l8_15` | 3×2 | 48×48 | 16 | L8–15 | Cathedral School | Trường thánh đường | `e818aafa` | Tối (`excluded 8..15`) |
| `line_council` | `medieval_line_council_l4` | 4×3 | 64×72 | 24 | L4 | Town Hall | Tòa thị chính | `580e3b1c` | **Sáng đôi** `(22,56)` & `(43,56)`, `r=0.5` |
| `line_windmill` | `medieval_line_windmill_l1_8` | 2×2 | 32×64 | 32 | L1–8 | Post Mill | Cối xay gió trụ | `990a312d` | Tối |
| `line_keep` | `medieval_line_keep_l1_8` | 3×3 | 48×80 | 32 | L1–8 | Norman Keep | Tháp thành Norman | `5384763f` | **Sáng đôi** `(15,50)` & `(32,50)`, `r=0.5` |

### Điều chỉnh tọa độ neo sáng đã xác minh trên pixel thật
- `line_hearth` `(8,5)` = `0:#ffc84a` (cạnh `4:#fff3b0`, Δ 0px)
- `line_survey` `(16,8)` = `h:#ff8a2a` (trên `4:#fff3b0`, Δ 0px; mở `maxLevel` `17 → 25`)
- `line_workshop` `(15,31)` = `h:#ff8a2a` *(chỉnh −2px X từ `(17,31)` vốn rơi vào đá `H:#746f66`)*
- `line_dwelling` `(20,49)` = `0:#ffc84a` *(chỉnh −1px Y đúng tâm đèn lồng)*
- `line_council` `(22,56)` & `(43,56)` = cả hai đều `4:#fff3b0` (Δ 0px; mở `maxLevel` `3 → 4`)
- `line_keep` `(15,50)` & `(32,50)` = cả hai đều `4:#fff3b0` (Δ 0px; thêm `bandAnchors` cho Lv.1–8)

---

## 5. Kết quả kiểm chứng (chạy thực tế)
- **`npm run lint` (`tsc --noEmit`):** **PASS (`0` lỗi)**.
- **`npm test`:** **`1,176 / 1,176 PASS` (`0` FAIL, `215` tệp, `EXIT=0`)**.
  - Thêm mới `__tests__/ui/medievalStardewP819.test.ts` (`+7` ca).
  - Đồng bộ `5` suite cũ (`spriteBatch1Art2`, `bronzeStardewP86`, `ironStardewP87`, `classicalStardewP88`, `constructionGenerator`, `buildingLights`) theo `90` màu, `16` placeholders, `49` final bands, và `6` đèn Medieval.
- **`npx tsx scripts/simulatePacing.ts`:** **`EXIT 0` (`10/10 +0.0%`, `Dip = 0%`)**.
- **`VITE_ERA_ADVANCE=true npm run build`:** **PASS**.
- **`npm run clean && npm run build` (final `dist/`):** **PASS — `40` tệp / `2,348,193 B`**, `version: 1.0.0`, `version_name: 1.0.0-beta.1`, `5` quyền manifest gốc (`storage`, `alarms`, `notifications`, `declarativeNetRequest`, `offscreen`), `ERA_ADVANCE_ENABLED = true`, `RELEASE_MAX_ERA = 'CLASSICAL'`.
- **Code cleanliness:** `0` `: any`, `as any`, `@ts-ignore`, `@ts-nocheck`, `eslint-disable` trong mã mới.

---

## 6. Kiểm tra tài liệu & Xoay vòng báo cáo (`docs/WORKFLOW.md`)
- Xoay vòng `docs/reports/report_p8_12_audit_followup.md` → `docs/reports_archive/report_p8_12_audit_followup.md` (`#98`).
- Lưu bản `P8.18` cũ → `docs/reports/report_p8_18_beta_readiness.md` (giữ đúng `6` báo cáo tại `docs/reports/`).
- Ghi mới `/respond.md` (`PHASE 8.19 — Medieval Age sprites (ART-8)` — khi xoay vòng ở mốc sau sẽ đổi thành `report_p8_19_medieval.md`).
- Đã cập nhật `docs/ART_DIRECTION.md`, `docs/ERA_ASSET_PLAN.md`, `PROJECT_STATUS.md`, `docs/ROADMAP.md`, `docs/MILESTONE_DIGEST.md`, `docs/test_inventory.md`, và `docs/reports_archive/INDEX.md`.

---

## 7. Mục chủ dự án cần kiểm tay trên Chrome thật
1. Build QA (`VITE_ERA_ADVANCE=true npm run build`), load unpacked và kiểm tra `14` công trình Medieval ở **ban ngày & ban đêm**:
   - Đặc biệt các công trình cao (`keep 48×80 ov=32`, `windmill 32×64 ov=32`, `survey 32×72 ov=24`, `council 64×72 ov=24`) không bị cắt nóc, neo đáy khớp footprint, và dân đi phía trước/sau Y-sort chuẩn.
   - Đèn đêm bật đúng 6 công trình (Beacon Tower rộng nhất, đôi đuốc Town Hall & Norman Keep cân đối), 8 công trình còn lại tắt đèn tự nhiên.
   - Chọn công trình trên footprint + khung thi công `_c0.._c3` mượt.
2. Kiểm tra bản `dist/` production mặc định: `Classical → Medieval` vẫn bị khóa trần beta `CLASSICAL` (`ERA_NOT_AVAILABLE_YET`).
3. **Rủi ro lưu ý:** Chỉ còn `3` ký tự ASCII in được trong `BUILDING_PALETTE_V2` (`'`, `` ` ``, `\`). Khi chuẩn bị `16` sprite **Renaissance (`P8.3`)**, nên chốt bảng màu trước khi chuyển đổi.
