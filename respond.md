PHASE 7.4 — Era 5 Medieval (ERA-5c-2)

> **Trạng thái nghiệm thu:** **HOÀN TẤT CODE, TEST & BUILD — CHƯA KIỂM CHỨNG THỦ CÔNG TRÊN CHROME THẬT (`ERA_ADVANCE_ENABLED = false` MẶC ĐỊNH).**
> - **Kiểm định thực tế:** `npm run lint` (`tsc --noEmit`) = **`0` lỗi** · `compile_applet` = **PASS** · `npm test` = **`925 / 925 PASS` trên `155` tệp** (`0` fail, `0` skipped; `+2` tệp mới `medievalEra5c2.test.ts` + `medievalEra5c2Ui.test.ts`) · `VITE_ERA_ADVANCE=true npm run build` = **PASS (`1810` modules)** · `npm run clean && npm run build` (`ERA_ADVANCE=false` mặc định) = **PASS (`33` tệp / `1,778,116 B` trong `dist/`, `0 B` mã `src/dev/` & `jsxDEV`, `0` audio cục bộ)**.
> - **Bất biến giữ nguyên 100%:** Không sửa công thức thưởng, giá/thời gian/kinh tế Era 1–4 (`era1to3GoldenBaseline.json` không đổi), `Zero Passive Income`, `All-or-Nothing`, Schema **`v10`** (`fq_civilization: v5`), và `ERA_ADVANCE_ENABLED = false` mặc định.

---

## 1. ĐỐI SOÁT HIỆN TRẠNG & PHẠM VI TRIỂN KHAI (`CHẶNG 0 → CHẶNG 3`)

### 1.1. Kết quả đối soát với tài liệu thiết kế (`docs/design_era_4_6.md`, `ERA_ASSET_PLAN.md`, `design_numbers.json`)
- **Phí & thông số Era 5 (`MEDIEVAL`):**
  - Chuyển `CLASSICAL → MEDIEVAL`: **`24,500 Coins + 5,100 phút Focus hoàn tất`**; `MEDIEVAL → RENAISSANCE`: **`37,500 Coins + 8,280 phút`** lưu ở dữ liệu tham chiếu (`RENAISSANCE` giữ `implemented: false`).
  - Trần `CoinBonus`: **`+625%`**; bề rộng Band 5 = **`8` cấp**; hệ số trần phụ công trình `bScale = 1.30`; các trần làn `O4` Era 5: `UPGRADE_COST 55%`, `IRON_HEAVY 60%`, `BUILD_COST 45%`, `LAND_COST 55%`, `RECRUIT_COST 45%`, `JOB_TIME 60%` (giữ sàn `60s`).
- **Điểm chênh nhỏ giữa tài liệu `docs/design_era_4_6.md` & triển khai chốt (đã kiểm tra & giữ đồng bộ):**
  - Bảng §3.1 của `docs/design_era_4_6.md` từng ghi tóm tắt `maxPaid = 10` trong tiêu đề chung Era 4–6, khớp với sức chứa thực tế Band 5 của `line_dwelling` tại §2.2 (`Lv.23–30`, lịch `[2, 2, 1, 1, 1, 1, 1, 1]` = **`10` chỗ dân Medieval**, `maxPerRole = 4` cho mỗi vai trò `knight`, `scribe`, `master_carpenter`).
  - Ở `docs/ERA_ASSET_PLAN.md` §5.2 từng đề xuất 2 lựa chọn (ghép Tiny Town trực tiếp hoặc dùng placeholder theo `UNIFIED_LINE_SPRITE_BANDS`); trong bản Beta `ERA-5c-2`, toàn bộ **`14` skin Medieval** (12 dòng kế thừa Band 5 + `line_windmill`, `line_keep`) được nối qua `PLACEHOLDER_BUILDING_SKINS` bảo đảm khớp footprint `1:1` (`38` slot giữ chỗ tổng catalog, `0` lỗi tải), còn `3` vai trò dân Trung Cổ tái sử dụng sheet `64×64` với filter CSS `hue-rotate(15deg)` + role badge (`0` file PNG mới).

---

## 2. CHI TIẾT THAY ĐỔI THEO TỪNG CHẶNG

### 2.1. Chặng 1 — Lõi & Dữ liệu Era 5 (`src/core/`, `src/background/`, `src/storage/`, `src/types/`)
- **Kích hoạt `MEDIEVAL` trong `ERA_CONFIG_TABLE` (`src/core/civilization/eraRules.ts`, `constants.ts`):**
  - Chuyển `MEDIEVAL.implemented` từ `false` → **`true`**; giữ `RENAISSANCE` trở lên là `implemented: false` (`getEraAdvanceRequirements('MEDIEVAL')` trả `null`, `ADVANCE_ERA` tại `MEDIEVAL` trả `ERA_TARGET_INVALID`).
  - Giữ nguyên `ERA_ADVANCE_ENABLED = false` mặc định qua `__FQ_ERA_ADVANCE_ENABLED__`.
- **14 Dòng Công trình & Band 5 (`src/core/civilization/buildingCatalog.ts`, `src/core/visuals/buildingLights.ts`):**
  - Mở Band 5 cho `12` dòng sẵn có (`Lv.23–30` cho 5 dòng Stone, `Lv.18–25` Survey/Workshop, `Lv.4` `line_council` mở **`8` slot job** và `baseCost 998C / 480m`, `Lv.13–20` Aqueduct/Guildhouse, `Lv.8–15` Amphitheater/Academy; `line_provisions` giữ `4/4/4/4/4`, `line_dwelling` giữ `crewRequired = 0`).
  - Bổ sung **`line_windmill`** (`2×2`, `lim = 2`, `maxLv = 8`, `baseCost = 220C`, `240m`, `*COIN_BONUS + BUILD_COST_DISCOUNT + BUILD_TIME_REDUCTION`) và **`line_keep`** (`3×3`, `lim = 1`, `maxLv = 8`, `baseCost = 280C`, `240m`, `*ALL_JOB_TIME_REDUCTION + IRON_HEAVY_UPGRADE_DISCOUNT + LAND_COST_DISCOUNT + COIN_BONUS`, gắn `lightSource` tương thích `P8.1`). Tổng toàn bản đồ tối đa **`14` dòng / `27` công trình / `131` ô**.
- **Dân làng Trung Cổ & Cô lập `master_carpenter` (`src/core/civilization/villager.ts`, `villagerBuffs.ts`, `civilizationBonusHelper.ts`, `jobs.ts`):**
  - Bổ sung vai trò `knight` (`+5%/người`, trần `+20% CoinBonus`), `scribe` (`-5%/người`, trần `-20% BuildCost`), **`master_carpenter` (`-5%/người`, trần `-20% UPGRADE_TIME_REDUCTION` — tách riêng tuyệt đối, KHÔNG giảm thời gian `place` hay `expand`)**, cộng thưởng **Hội Trung Cổ (`+15% CoinBonus`)**; thang tuyển `180 × 1.12^n`; `VILLAGER_ERA_REGISTRY.MEDIEVAL` đọc đúng `dwellingMinLevel = 23`, `dwellingMaxLevel = 30`, `slotsPerLevelSchedule = [2, 2, 1, 1, 1, 1, 1, 1]`.
- **Thống kê ROI, Mở khóa & Thành tựu (`src/core/stats/medievalRoi.ts`, `src/ui/utils/focusStatUnlock.ts`, `src/core/awards/{awardsCatalog,awardsEngine}.ts`):**
  - Thêm `computeMedievalRollingRoi` tính ROI 4 tuần gần nhất & phân rã đóng góp theo từng Era, mở khóa khi xây xong `line_keep` (`MEDIEVAL_ROI_STAT_ID = 'focus_metric_medieval_roi'`).
  - Thêm `2` thành tựu Trung Cổ (`medieval_guild_lord`, `medieval_citadel` → **`22` thành tựu tổng cộng**) + mở rộng `focus_streak` tier `6` (`100` ngày, `availableFrom: 'MEDIEVAL'`).

### 2.2. Chặng 2 — Giao diện, Sprite, Stats, i18n & DevTools (`src/ui/`, `src/i18n/`, `src/dev/`)
- **Catalog, Chi tiết & Chuyển Era (`BuildingCatalogPanel.tsx`, `BuildingDetailsModal.tsx`, `EraAdvanceModal.tsx`, `CivilizationScreen.tsx`):**
  - Thêm tab thứ `5` (`MEDIEVAL`) trên `BuildingCatalogPanel` (với icon `Wind`/`Castle` và thẻ mở khóa `MEDIEVAL_ROI_STAT_ID`) và trên `BuildingDetailsModal` (`line_dwelling`, khóa ở `< Lv.23` kèm xem trước slot `Lv.22→23`, tuyển `knight`/`scribe`/`master_carpenter`, bảng `medieval-hall-buff-summary`, chặn phá khi còn dân Trung Cổ).
  - `EraAdvanceModal` hỗ trợ `CLASSICAL → MEDIEVAL` (`24,500C + 5,100m`) và hiển thị màn đã đạt đỉnh bản phát hành hiện tại (`civ.era.renaissanceComingLater`) khi ở `MEDIEVAL`.
- **Asset Placeholder, VillagerSprite & Gallery (`spriteRegistry.ts`, `VillagerSprite.tsx`, `SpriteGallery.tsx`):**
  - Thêm `MEDIEVAL` vào `BuildingSpriteBand` & `UNIFIED_LINE_SPRITE_BANDS` với `14` slot giữ chỗ khớp `1:1` footprint (`38` tổng `PLACEHOLDER_BUILDING_SKINS`), `VillagerSprite` áp tint `hue-rotate(15deg)`, và `SpriteGallery` bổ sung Mục `7f` (`gallery-medieval-villagers-section`).
- **Thống kê, Trợ giúp, Song ngữ & DevTools (`StatsView.tsx`, `App.tsx`, `RewardHelpModal.tsx`, `src/i18n/`, `src/dev/`):**
  - `App.tsx` truyền `civilizationState` vào `StatsView.tsx` để render `stats-medieval-roi-card` khi đủ điều kiện `line_keep`.
  - `RewardHelpModal.tsx` cập nhật quy tắc dân Trung Cổ & trần `+625%`.
  - Đồng bộ `1,271 / 1,271` khóa EN/VI qua `src/i18n/locales/{en,vi}.ts` (`i18nStaticGuard` `5/5` PASS).
  - `src/dev/` bổ sung preset `medieval_ready` & `medieval_started`, mở rộng `DEV_MEET_ERA_REQUIREMENTS` tới `'MEDIEVAL'`, `applyDevRecruitFree` với `'mv_dev'`, nút tuyển dân Trung Cổ và badge sẵn sàng trong `DevGodModePanel.tsx`.

### 2.3. Chặng 3 — Mô phỏng, Tài liệu, Build QA/Prod & Xoay vòng Báo cáo
- **Kiểm định Script Mô phỏng (`npx tsx scripts/simulateEra5.ts`, `simulateEra4.ts`, `simulateEra2.ts`):**
  - `simulateEra5.ts` xác nhận `Lv.110` hợp lệ, `Era 4–6 Max Step Ratio = 1.15× <= 1.30×`, `All Monotonic = YES`; ở `2h/ngày`: `OPTIMAL_BALANCED` đạt `C→M: +24.0d (d54)` / `M→R: +31.5d (d86)`, `OPTIMAL_AGGRESSIVE` đạt `C→M: +23.0d (d51)` / `M→R: +31.0d (d82)`; `RetireDip MEDI = 10%`; anti-skip `5–25m/d` đều `d>600`.
  - `simulateEra4.ts` (`d5 / +8d / +14d`) và `simulateEra2.ts` giữ nguyên xanh, `0` sai lệch Era 1–4.
- **Xoay vòng báo cáo (`docs/WORKFLOW.md`) & Đồng bộ tài liệu:**
  - Chuyển `/respond.md` (`P8.1 / VIS-1`) → `docs/reports/report_p8_1_vis1.md`; lưu trữ `docs/reports/report_qa_era3.md` → `docs/reports_archive/report_qa_era3.md` (`#68` trong `docs/reports_archive/INDEX.md`; khối digest `[P6.7]` đã có sẵn tại `docs/MILESTONE_DIGEST.md`).
  - Cập nhật `docs/ROADMAP.md`, `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `docs/MILESTONE_DIGEST.md` (`[P7.4]`), `docs/QA_ERA_ADVANCE.md` (`Ca 7`), và giữ `docs/design_numbers.json` ở trạng thái `MEDIEVAL_IMPLEMENTED_IN_ERA5C2`.

---

## 3. BẢNG KIỂM ĐỊNH KỸ THUẬT CUỐI CÙNG

| Hạng mục | Lệnh / Phạm vi đo | Kết quả | Chi tiết |
|---|---|---|---|
| **Typecheck / Lint** | `npm run lint` (`tsc --noEmit`) & `lint_applet` | **PASS (`0` lỗi)** | Sạch toàn bộ `src/`, `src/dev/`, `__tests__/`, `scripts/` |
| **Compile Applet** | `compile_applet` | **PASS** | Biên dịch sạch không lỗi |
| **Full Test Suite** | `npm test` | **PASS (`925 / 925`)** | **`155` tệp** (`+10` ca mới `medievalEra5c2` + `medievalEra5c2Ui`), `0` fail, `0` skipped |
| **i18n & ErrorCodes** | `i18nStaticGuard` + `errorCodesAndTranslator` | **PASS (`100%`)** | **`1,271` khóa EN/VI** (`5/5` subtests), **`155` `ErrorCode`s** |
| **QA Flag Build** | `npm run clean && VITE_ERA_ADVANCE=true npm run build` | **PASS (`1810` modules)** | Tạo gói QA bật công tắc Era cho `Ca 1–7` |
| **Production Build (`dist/`)** | `npm run clean && npm run build` | **PASS (`ERA_ADVANCE=false`)** | **`33` tệp / `1,778,116 B`**; xác minh trực tiếp trong `dist/background.js` & chunks `_e = () => !1` (`false`), `0` chuỗi `GOD MODE`, `0` `jsxDEV`, `0` MP3 |
| **Simulators** | `simulateEra5.ts`, `simulateEra4.ts`, `simulateEra2.ts` | **PASS (`EXIT 0`)** | Nhịp Medieval `+23.0d–+24.0d` (vào) / `+31.0d–+31.5d` (ra), chống nhảy cóc đạt chuẩn |
