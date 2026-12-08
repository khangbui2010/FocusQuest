PHASE 8.2c — Khung thi công tự động (ART-3)

> **Tóm tắt nhanh:** Đã xây dựng bộ sinh khung thi công 4 giai đoạn thuần xác định `generateConstructionStages` (`src/ui/components/civilization/constructionGenerator.ts`) chỉ dùng đúng `26` màu `TINY_TOWN_PALETTE`, nối vào `spriteRegistry.ts` cho toàn bộ **`12` slot Batch 1** (khắc phục `10` slot sai khung cũ và bổ sung `line_hearth` Bronze/Iron) cùng **`26` placeholder Era 4–5** (`38` slot Band / `21` sprite gốc duy nhất), trong khi giữ nguyên **`10`** slot vẽ tay di sản và **`line_hearth:STONE`** (`0s` tức thì). Đã xuất và kiểm tra thị giác trực tiếp `exports/sheets/construction_generated.png` (`21` hàng × `5` cột `_c0.._c3 + Final`). Toàn bộ `941 / 941` tests (`161` tệp), `npm run lint` (`0` lỗi), `npm run build` (`33` tệp / `1,839,446 B`, `ERA_ADVANCE_ENABLED = false`) và `VITE_ERA_ADVANCE=true npm run build` đều xanh.

---

## 1. CHẶNG 0 — KIỂM KÊ CŨ & QUYẾT ĐỊNH PHẠM VI

### 1.1. Kiểm kê hiện trạng trước ART-3
- **Ma trận thi công vẽ tay hiện có:** `100` ma trận (`25` công trình × `4` giai đoạn) trong `constructionSpriteData.ts` (`5` Stone; `stone_age_campfire` tức thì nên không có), `bronzeConstructionSpriteData.ts` (`10` Bronze) và `ironConstructionSpriteData.ts` (`10` Iron). Toàn bộ ma trận di sản được **giữ nguyên** (không xóa).
- **Mọi nơi gọi UI & helper:**
  - `getConstructionSprite(buildingId, remaining, total, level = 1)` tại `src/ui/components/civilization/spriteRegistry.ts` dùng `getConstructionStageIndex(remaining, total)` (`floor(clamp(1 - remaining/total, 0, 0.999999) * 4)`).
  - Các UI sử dụng: `MapGridView.tsx` (`placeJob` hiển thị `_c0.._c3` trong khung `<ConstructionFence />`, còn `upgradeJobs` giữ sprite hoàn thiện + giàn giáo nâng cấp), `BuildingDetailsModal.tsx` (thumbnail đặt mới), `FocusJobAssignmentCard.tsx`, `FocusSceneArea.tsx` (thẻ work-crew khi `job.kind === 'place'`), và `SpriteGallery.tsx`.

### 1.2. Quyết định phạm vi `49` Band Slots (`14` dòng)
| Nhóm slot (`49` tổng) | Số lượng | Cách xử lý trong P8.2c |
|---|---:|---|
| **Batch 1 (Era 1–3 vừa thay sprite cuối ở P8.2b)** | **`12`** | **`constructionMode: 'generated'`** (sửa `10` slot trước đây trỏ nhầm khung cũ + bổ sung mới `line_hearth:BRONZE` & `line_hearth:IRON`) |
| **Placeholder Era 4–5 (`CLASSICAL: 12`, `MEDIEVAL: 14`)** | **`26`** | **`constructionMode: 'generated'`** (sinh đúng từ `fallbackSpriteId` đang hiển thị, chuẩn bị sẵn cho Era 4–6 khi thay art mới) |
| **Slot pre-Batch-1 có sprite cuối không đổi & đã có stage vẽ tay** | **`10`** | **Giữ nguyên** `constructionSourceId` vẽ tay (`line_dwelling:STONE`, `line_wisdom:STONE`, `line_monument:STONE`, `line_survey:BRONZE`, `line_workshop:BRONZE/IRON`, `line_council:BRONZE/IRON`, `line_aqueduct:IRON`, `line_guildhouse:IRON`) |
| **Lửa trại Stone (`line_hearth:STONE`, `0s` tức thì)** | **`1`** | **Giữ nguyên trả `null`** (`mode: 'instant'`, không sinh khung thi công) |

---

## 2. THIẾT KẾ BỘ SINH & THAM SỐ CẤU HÌNH (`DEFAULT_CONSTRUCTION_GENERATOR_CONFIG`)

- **Tệp nguồn:** `src/ui/components/civilization/constructionGenerator.ts`
- **Nguyên tắc xác định & hộp bao thực tế (`analyzeOpaqueBounds`):** Tính vùng pixel đục `[minX..maxX, minY..maxY]` trước khi cắt từ đáy lên, giúp các sprite có viền trời trống phía trên/dưới (như `bronze_line_hearth_l6_10` `16×16`) luôn hiện đúng phần đế ở `_c0` chứ không bị cắt vào khoảng trống.
- **Tỉa pixel lơ lửng (`copyRevealedAndPruneOverhangs`):** Với `_c0.._c2`, BFS 8-hướng xuất phát từ dải neo sát đáy loại bỏ mọi pixel cô lập không nối xuống khối nền bên dưới, đảm bảo không có pixel mái/xà trôi lơ lửng giữa không trung.
- **Bảo toàn đơn điệu nghiêm ngặt (`enforceMonotonicPreservation`):** Bảo đảm trên mọi kích thước (`16×16` → `64×48`) và dáng thưa:
  - Cả 4 stage `_c0.._c3` và sprite cuối đều khác nhau đôi một.
  - Số pixel gốc giữ nguyên không bị che tăng nghiêm ngặt `preserved(_c0) < preserved(_c1) < preserved(_c2) < preserved(_c3)`.
- **Bảng màu hợp lệ 100% `TINY_TOWN_PALETTE`:** Chỉ dùng `'k'`, `'d'`, `'b'`, `'c'`, `'t'`, `'S'`, `'g'`, `'s'`, `'p'` và `'.'` (`0` màu ngoài bảng).
- **Thông số chính trong `DEFAULT_CONSTRUCTION_GENERATOR_CONFIG` (dễ tinh chỉnh 1 chỗ):**
  - `compactMaxPx: 16` (`1×1` dùng hồ sơ gọn `compact1x1`, giảm nhiễu ở `16×16`).
  - `standard`: `revealRatios = [0.14, 0.42, 0.76, 1.0]`, `snapWindowRows = 2`, `anchorFraction = 0.25`, `stage0StakeHeightRatio = 0.48`, `stage1ScaffoldHeightRatio = 0.76`, `stage2ScaffoldBaseRatio = 0.44`, `stage3LadderHeight = 10`, `stage3ShowCornerTarp = true`, `useDarkJointOutlines = true`.
  - `compact1x1`: `revealRatios = [0.20, 0.48, 0.78, 1.0]`, `snapWindowRows = 1`, `anchorFraction = 0.28`, `stage0StakeHeightRatio = 0.44`, `stage1ScaffoldHeightRatio = 0.75`, `stage2ScaffoldBaseRatio = 0.45`, `stage3LadderHeight = 5`, `stage3ShowCornerTarp = false`, `useDarkJointOutlines = false`.
  - `maxStage3OverlayFraction = 0.16` (giữ ít nhất `84%` pixel công trình hoàn thiện hiển thị rõ ở `_c3`).

---

## 3. BẢNG ĐỐI CHIẾU TRƯỚC → SAU (`12` BATCH 1 + `26` PLACEHOLDER)

| Slot (`lineId : Band`) | Sprite cuối đang dùng | Trước ART-3 | Sau ART-3 |
|---|---|---|---|
| `line_provisions : STONE` | `stone_line_provisions_l1_5` (`32×32`) | `stone_age_foraging_post_construction_*` (lệch dáng) | Tự sinh **`stone_line_provisions_l1_5_construction_0..3`** |
| `line_provisions : BRONZE` | `bronze_line_provisions_l6_10` (`32×32`) | `stone_age_foraging_post_construction_*` (lệch dáng) | Tự sinh **`bronze_line_provisions_l6_10_construction_0..3`** |
| `line_provisions : IRON` | `iron_line_provisions_l11_15` (`32×32`) | `stone_age_foraging_post_construction_*` (lệch dáng) | Tự sinh **`iron_line_provisions_l11_15_construction_0..3`** |
| `line_dwelling : BRONZE` | `bronze_line_dwelling_l6_10` (`48×48`) | `stone_age_study_cave_construction_*` (lệch dáng) | Tự sinh **`bronze_line_dwelling_l6_10_construction_0..3`** |
| `line_dwelling : IRON` | `iron_line_dwelling_l11_15` (`48×48`) | `stone_age_study_cave_construction_*` (lệch dáng) | Tự sinh **`iron_line_dwelling_l11_15_construction_0..3`** |
| `line_wisdom : BRONZE` | `bronze_line_wisdom_l6_10` (`32×32`) | `stone_age_elder_hut_construction_*` (lệch dáng) | Tự sinh **`bronze_line_wisdom_l6_10_construction_0..3`** |
| `line_wisdom : IRON` | `iron_line_wisdom_l11_15` (`32×32`) | `stone_age_elder_hut_construction_*` (lệch dáng) | Tự sinh **`iron_line_wisdom_l11_15_construction_0..3`** |
| `line_hearth : BRONZE` | `bronze_line_hearth_l6_10` (`16×16`) | **`undefined` / `null`** (thiếu hoàn toàn, chỉ có hàng rào) | Tự sinh **`bronze_line_hearth_l6_10_construction_0..3`** |
| `line_hearth : IRON` | `iron_line_hearth_l11_15` (`16×16`) | **`undefined` / `null`** (thiếu hoàn toàn, chỉ có hàng rào) | Tự sinh **`iron_line_hearth_l11_15_construction_0..3`** |
| `line_monument : BRONZE` | `bronze_line_monument_l6_10` (`16×16`) | `stone_age_totem_construction_*` (lệch dáng) | Tự sinh **`bronze_line_monument_l6_10_construction_0..3`** |
| `line_monument : IRON` | `iron_line_monument_l11_15` (`16×16`) | `stone_age_totem_construction_*` (lệch dáng) | Tự sinh **`iron_line_monument_l11_15_construction_0..3`** |
| `line_survey : IRON` | `iron_line_survey_l6_10` (`32×48`) | `bronze_scribe_hall_construction_*` (lệch dáng) | Tự sinh **`iron_line_survey_l6_10_construction_0..3`** |
| `26` Placeholder Era 4–5 (`CLASSICAL: 12`, `MEDIEVAL: 14`) | `fallbackSpriteId` tương ứng | Trỏ cố định tới khung Stone/Bronze/Iron cũ | **`constructionMode: 'generated'`** sinh từ đúng sprite hiển thị |
| `10` slot pre-Batch-1 + `line_hearth:STONE` | Sprite di sản | Khung vẽ tay (`10`) + `null` (`line_hearth:STONE`) | **Giữ nguyên 100%** |

---

## 4. XUẤT SPRITE & KIỂM TRA THỊ GIÁC CONTACT SHEET (`tools/export-sprites.ts`)

- **Contact sheet tổng hợp:** [`exports/sheets/construction_generated.png`](./exports/sheets/construction_generated.png) (`21` hàng × `5` cột: `Stage 0` → `Stage 1` → `Stage 2` → `Stage 3` → `Final` cho tất cả `12` Batch 1 và `9` fallback sprite duy nhất đại diện `26` placeholder).
- **Thống kê xuất mới (`npm run export:sprites`):**
  - Tổng mục manifest: **`577`** (`1,154` PNG cả `1×` & `x4/`, **`0`** file rỗng `0px`), **`15`** contact sheets, gói nén `exports/focusquest_sprites.zip` (**`1,100,920 B`**, **`1,172`** tệp).
  - Tách bạch hoàn toàn giữa khung vẽ tay (**`100`** khung tại `buildings/_construction/`, `group: 'building_construction'`, `status: 'final'`) và khung tự sinh (**`84`** khung duy nhất tại `buildings/_construction_generated/`, phủ `38` slot Band, `group: 'building_construction_generated'`, `status: 'derived'`).
- **Kết quả soát mắt trực tiếp `exports/sheets/construction_generated.png`:**
  - Mọi kích thước từ `16×16` (`bronze_line_hearth_l6_10`, `iron_line_hearth_l11_15`, `bronze_line_monument_l6_10`, `iron_line_monument_l11_15`) tới `32×32`, `32×48`, `48×32`, `48×48`, `64×48` đều đọc rõ cả `4` giai đoạn, chuyển tiếp từ móng+cọc → tường+giàn giáo → mái+giàn cao → hoàn thiện+thang/bạt mượt mà, nằm gọn trong footprint, không trôi pixel và không sai màu.

---

## 5. KIỂM ĐỊNH KỸ THUẬT & BẤT BIẾN SẢN PHẨM

| Kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| **TDD & Unit/UI Tests (`npm test`)** | **PASS (`941 / 941`)** | `161` tệp (`+1` `__tests__/ui/constructionGenerator.test.ts` xác nhận fail đỏ trước khi viết code, phủ 49 Band, `MapGridView` ngày/đêm P8.1, `ConstructionFence`, `upgradeJobs`, `BuildingDetailsModal`, `FocusJobAssignmentCard`, `FocusSceneArea`, `SpriteGallery`; cập nhật `__tests__/ui/constructionJobsUi.test.ts` & `__tests__/integration/spriteExport.test.ts`). `0` fail, `0` skipped. |
| **TypeScript (`npm run lint`)** | **PASS (`0` lỗi)** | `tsc --noEmit` sạch toàn repo (`src/`, `tools/`, `__tests__/`). |
| **Production Build (`npm run build`)** | **PASS (`ERA_ADVANCE=false`)** | `33` tệp trong `dist/`, **`1,839,446 B`** (`+7,820 B` so với P8.2b), **`0`** tệp từ `art_src/` hay `exports/`. |
| **QA Build (`VITE_ERA_ADVANCE=true`)** | **PASS (`1,813` modules)** | Build thành công. |
| **Bất biến giữ nguyên** | **100% nguyên vẹn** | Không đổi logic game, thời gian/giá job, schema `v10` (`civ v5`), footprint, level band, nguồn sáng `P8.1`, hay cờ mặc định `ERA_ADVANCE_ENABLED = false`. |

---

## 6. RỦI RO & CHECKLIST KIỂM CHỨNG THỦ CÔNG TRÊN CHROME

- **Rủi ro / Hạn chế đã biết:**
  - `SpriteGallery` mục Section 6/7b–7c hiện vẫn giữ danh sách di sản để đối chiếu regression; các bộ tự sinh mới xem tập trung nhanh nhất qua `exports/sheets/construction_generated.png` hoặc trên map thực tế trong game.
  - Chuỗi `Stage 5C-1 → P8.2c` chưa chạy kiểm chứng thủ công trực tiếp trên Chrome Unpacked (`>= 116`).
- **Checklist kiểm tay trên Chrome (`VITE_ERA_ADVANCE=true npm run build`):**
  1. Đặt mới `line_provisions` (Stone Lv.1), `line_hearth` (Bronze Lv.6 / Iron Lv.11), `line_dwelling` (Bronze/Iron) và `line_survey` (Iron): quan sát khung `_c0 → _c1 → _c2 → _c3` chuyển đúng theo % giây Focus trong `<ConstructionFence />`, khớp dáng công trình khi xây xong.
  2. Chuyển chế độ Ngày/Đêm (`P8.1`) khi có công trình đang `place` và `upgrade`: xác nhận công trình đang xây mới không phát sáng sớm và ánh sáng các công trình hoàn thiện vẫn bình thường.
  3. Mở `BuildingDetailsModal`, `FocusJobAssignmentCard` và `FocusSceneArea` khi đang chạy phiên Focus có job `place`: xác nhận thumbnail đều khớp stage thi công tự sinh của Batch 1.

---

## 7. ĐỒNG BỘ TÀI LIỆU & XOAY VÒNG BÁO CÁO

- Đã cập nhật: `docs/ERA_ASSET_PLAN.md`, `docs/ROADMAP.md` (`P8.2c ✅🧪`, `941/941`), `PROJECT_STATUS.md`, `docs/MILESTONE_DIGEST.md` (`[P8.2c]`).
- Đã xoay vòng theo `docs/WORKFLOW.md`: chuyển `docs/reports/report_era5b.md` → `docs/reports_archive/report_era5b.md` (`72` bản lưu trong `INDEX.md`), chuyển báo cáo `P8.2b` → `docs/reports/report_p8_2b_art2.md` (giữ đúng `6` tệp trong `docs/reports/`), và lưu báo cáo mới tại `/respond.md`.
