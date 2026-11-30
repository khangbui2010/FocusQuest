# BÁO CÁO NGHIỆM THU — MILESTONE 5C — GIAI ĐOẠN 5C-2c-1b: ĐỐI SOÁT & VÁ THIẾT KẾ, HARDENING TEST (`+12`) VÀ KIỂM KÊ TOÀN BỘ BỘ KIỂM THỬ

> **Lưu trữ báo cáo cũ:** Bản báo cáo **Milestone 5C-2c-1** trước đó đã được sao lưu nguyên vẹn từng byte tại `respond_5c2c1b_prev.md` (`cmp -s respond.md respond_5c2c1b_prev.md` PASS); toàn bộ các tệp `respond_*_prev.md` trước đó (`respond_5c2c1_prev.md`, `respond_5c2a_prev.md`, `respond_5c2b_prev.md`, `respond_5g_prev.md`, v.v.) đều được giữ nguyên vẹn.
>
> **Trạng thái nghiệm thu:** Đã hoàn tất trọn vẹn **Milestone 5C — Giai đoạn 5C-2c-1b** (CHỈ đối soát thiết kế, cập nhật simulator, bổ sung hardening test & lập bảng kiểm kê test — **`0` sửa đổi mã nguồn sản phẩm `src/`**): giữ nguyên **`ERA_ADVANCE_ENABLED = false`** (`src/core/civilization/constants.ts:51`), giữ nguyên **3 vai trò dân làng Stone Age** (`['elder', 'crafter', 'woodworker']` tại `spriteRegistry.ts:89`), giữ nguyên **6 công trình Stone Age** (`maxLevel <= 5`), đồng bộ `docs/BRONZE_AGE_DESIGN.md` & `scripts/simulateBronzeAge.ts`, bổ sung **`3` tệp test hardening (`+12` tests)** không sửa test cũ, lập **`docs/test_inventory.md`** từ kết quả chạy cô lập toàn bộ **`124` tệp (`801` tĩnh / `805` thực tế)**, cập nhật **`PROJECT_STATUS.md`**, và vượt qua toàn bộ kiểm định (**`npx tsx scripts/simulateBronzeAge.ts` EXIT 0**, **`npm run lint` = `0` lỗi**, **`npm run clean && npm run build` = PASS** với **`34` tệp / `1,399,852 B`**, **`0` leak**, **`npm test` = `805 / 805 PASS` qua `3/3` lượt chạy liên tiếp**, **`compile_applet` + `lint_applet` PASS**).

---

## 1. Tuân Thủ Ràng Buộc Phạm Vi `5C-2c-1b`

- **Không thêm tính năng, không đổi cân bằng, không chạm mã `src/`:**
  - `src/`: **`0` tệp sửa đổi** (tất cả hằng số/hàm thuần cần cho simulator đã xuất sẵn ở `5C-2c-1`).
  - `ERA_ADVANCE_ENABLED` giữ nguyên **`false`** tại `src/core/civilization/constants.ts:51`.
  - Dân làng giữ nguyên `VILLAGER_ROLES = ['elder', 'crafter', 'woodworker']` (`src/ui/components/civilization/spriteRegistry.ts:89`); chưa triển khai `smith`/`merchant`/`mason` (`5C-2c-2`).
  - Trần `CoinBonus` Stone Age `+150%` (`STONE_AGE_COIN_BONUS_CAP = 1.5`) và Bronze Age `+250%` (`BRONZE_AGE_COIN_BONUS_CAP = 2.5`), Zero Passive Income, và mọi công trình Stone Age `maxLevel <= 5` giữ nguyên.
  - Không sửa bất kỳ tệp kiểm thử đang PASS nào trước đó.

---

## 2. Đối Soát & Vá Thiết Kế (`docs/BRONZE_AGE_DESIGN.md` & `scripts/simulateBronzeAge.ts`)

| Hạng mục đối soát | Sai lệch cũ | Đã sửa thành & Bằng chứng (`file:line`) |
|---|---|---|
| **Tổng công trình Bronze đặt mới tối đa** | Ghi nhầm `16` công trình trong §1.1 & Bảng D | Sửa thành **`17`** (`2+2+1+1+1+2+2+2+2+2 = 17` công trình, `108` ô; cộng `17` Stone `63` ô = `34` công trình / `171` ô) tại `docs/BRONZE_AGE_DESIGN.md:4, 28, 229` |
| **Tên công trình tiếng Việt (VI)** | Lệch tên ở 5 công trình so với `src/i18n/locales/vi.ts` | Đồng bộ 100%: **`Chòi Canh`**, **`Nhà Hội đồng`**, **`Sạp Chợ`**, **`Kho Thóc Đồng`**, **`Lò Rèn Đồng`** tại `docs/BRONZE_AGE_DESIGN.md:18, 21, 22, 24, 26` và `BRONZE_SIM_META_BY_ID` trong `scripts/simulateBronzeAge.ts` |
| **Tổng chi phí tuyển `10` dân Stone Age** | Ghi nhầm `2,850C` tại §2.1 | Sửa thành **`1,369C`** (`sum(round(25 × 1.35^n), n=0..9)`) tại `docs/BRONZE_AGE_DESIGN.md:103-104, 107` |
| **Preset Hội đồng Bronze (`bronze_town_hall`)** | Chỉ nêu `90m / 120m` | Cập nhật **`75m / 90m / 120m`** khớp `BRONZE_COUNCIL_PRESETS = [75, 90, 120]` (`src/ui/components/DurationPresetChips.tsx:5`) tại `docs/BRONZE_AGE_DESIGN.md:53, 267, 276` |
| **Trạng thái & Lộ trình §6** | Banner/§6 trộn chung kế hoạch chưa làm | Phân tách rõ **§6.1 (`5C-2c-1` đã xong)** vs **§6.2 (`5C-2c-2` kế tiếp)** + thêm mục `Các tệp dự kiến tác động ở 5C-2c-2` tại `docs/BRONZE_AGE_DESIGN.md:3-5, 271-288` |
| **Simulator đếm động từ hàng đợi thật** | `scripts/simulateBronzeAge.ts` hardcode chuỗi `16 place` | Thay bằng `placeCount`, `upgradeCount`, `expandCount` tính từ `qBase` (`scripts/simulateBronzeAge.ts:1454-1458`), xuất thực tế **`inc. 17 place + 94 upgrades + 7 exp`** |

---

## 3. Hardening Tests Mới (`+12` Tests Trên `3` Tệp)

1. **`__tests__/core/bronzeAgeInvariants5c2c1b.test.ts` (`4` tests):**
   - `Cross-Chunk & Negative Coords`: đặt footprint `4×3` (`bronze_town_hall`), `4×2` (`bronze_longhouse`), `3×3` (`bronze_irrigated_field`) vắt qua ranh giới chunk âm/dương (`x=0, x=4, y=0, y=4`), snapshot round-trip và giải phóng sạch `12` ô khi gỡ.
   - `Settlement Packing & Sanitizer`: đóng gói đầy **`17` Stone (`63` ô) + `17` Bronze (`108` ô) = `34` công trình / `171` ô** trên lưới `16×16` đạt `validateCivilizationState` & `sanitizeCivilizationState`; ép `stone_age_foraging_post` lên `Lv.6` trong `BRONZE_AGE` bị từ chối hợp lệ.
   - `Unlock Precedence & Stone Lv.5 Cap`: khóa nâng cấp Stone `Lv.5` trong `BRONZE_AGE` (`BUILDING_MAX_LEVEL`), thứ tự kiểm tra điều kiện mở khóa (`LEVEL → FOCUS → ERA → VILLAGERS → VILLAGER_ROLES → PREREQUISITE_BUILDING`), và đa tiền đề `bronze_town_hall` (`bronze_longhouse` + `bronze_scribe_hall`, từ chối khi còn `place` WIP) + `bronze_grain_silo`.
   - `Economy, Demolish, Awards & Quests`: giảm giá Elder `-30%` trên `bronze_forge` `Lv.1..10`, hoàn tiền phá hủy `50%` gồm cả upgrade queue, `countMaxedBuildings` (`master_builder` đếm `bronze_longhouse` Lv.5 & `bronze_forge` Lv.10, bỏ qua WIP/`Apiary`/`Town Hall`), CoinBonus hợp pháp `5C-2c-1` (`+220% > +150%` Stone) và trần Bronze **`+250%`** (`2.5`) chỉ nhân Focus Coins, **`0` tác động lên XP và Quest Claim**.
2. **`__tests__/background/bronzeBuildingsHardening5c2c1b.test.ts` (`5` tests):**
   - Migration `v6 → v7` (`CURRENT_SCHEMA_VERSION = 7`) qua `MigrationRunner` & `CivilizationCoordinator` bảo toàn công trình Bronze (`bronze_forge Lv.8`, `bronze_apiary`) và tọa độ âm.
   - `CivilizationCoordinator.placeBuilding` qua ranh giới chunk âm/dương + kiểm tra cổng `CIV_REQUIRES_VILLAGER_ROLES` (`bronze_craft_workshop`) & `CIV_REQUIRES_VILLAGERS` (`bronze_town_hall`).
   - `upgradeBuilding`: chặn Stone `Lv.5` (`BUILDING_MAX_LEVEL`) và áp Elder `-30%` trên `bronze_forge` dưới `StorageMutex`.
   - `cancelConstructionJob` (`100%` chưa làm / `50%` đã làm dở) & `removeBuilding` (`50%` refund, trả slot giới hạn đặt và khóa lại tiền đề `bronze_market_stall`).
   - Kill switch guard: `ERA_ADVANCE_ENABLED === false` và `coord.advanceEra` luôn trả `ERA_ADVANCE_DISABLED`.
3. **`__tests__/ui/bronzeBuildingsUiHardening5c2c1b.test.ts` (`3` tests):**
   - `BuildingDetailsModal`: hiển thị đúng slots `bronze_longhouse` `Lv.1→5` (`2 → 4 .. 8 → 10` ở EN/VI), khung `max-w-[340px]` vừa `400px` popup, và trạng thái tối đa `Already at max level` ở `Lv.5`.
   - `BuildingCatalogPanel`: đủ `10` thẻ Bronze, chống tràn `max-w-[165px] truncate`, giới hạn `1/1`, `0/2` và chuỗi đa tiền đề Town Hall EN/VI.
   - Gating `UNDER_CONSTRUCTION` vs `COMPLETED`: `bronze_scribe_hall` (`StatsView` `stats-era-productivity-card`) và `bronze_town_hall` (`TimerView` `75m / 90m / 120m`) giữ khóa khi đang xây và mở chính xác khi hoàn tất (`50m / session`, `75%`, `0` `NaN`).

---

## 4. Kiểm Kê Toàn Bộ Bộ Kiểm Thử (`docs/test_inventory.md`)

- **Kết quả đo từng tệp độc lập (`124` tệp `*.test.ts`):**
  - `__tests__/background/`: `30` tệp | `226` tĩnh | **`230` thực tế** (`+4`) | `230 / 230 PASS`
  - `__tests__/core/`: `38` tệp | `293` tĩnh | **`293` thực tế** (`0`) | `293 / 293 PASS`
  - `__tests__/storage/`: `11` tệp | `32` tĩnh | **`32` thực tế** (`0`) | `32 / 32 PASS`
  - `__tests__/integration/`: `2` tệp | `6` tĩnh | **`6` thực tế** (`0`) | `6 / 6 PASS`
  - `__tests__/ui/`: `43` tệp | `244` tĩnh | **`244` thực tế** (`0`) | `244 / 244 PASS`
  - **Tổng cộng:** **`124` tệp | `801` lệnh `^\s*test\s*\(` tĩnh | `805 / 805` ca chạy thực tế PASS (`0` fail)**.
- **Giải trình chênh lệch & Đối soát lịch sử:**
  - Độ lệch `+4` duy nhất nằm ở `__tests__/background/lifecycleRecovery.test.ts:719-769` (`for (const tc of downtimeCases) { test(...); }` với `5` phần tử → `16` tĩnh / `20` thực tế).
  - Lịch sử liên tiếp khớp 100%: **`5G`** (`117` tệp: `771` tĩnh / **`775`** thực tế) → **`5C-2b`** (`117` tệp: báo cáo ghi `771` tĩnh, thực tế vẫn **`775`**) → **`5C-2a`** (`119` tệp, `+9`: `780` tĩnh / **`784`** thực tế) → **`5C-2c-1`** (`121` tệp, `+9`: `789` tĩnh / **`793`** thực tế) → **`5C-2c-1b`** (`124` tệp, **`+12`**: **`801` tĩnh / `805` thực tế**).

---

## 5. Kết Quả Kiểm Định Thực Tế Sau Chỉnh Sửa Cuối

### 5.1. Simulator, Typecheck & Production Build (`dist/`)

| Hạng mục | Lệnh / Công cụ | Kết quả đo được thực tế | Ghi chú |
|---|---|---|---|
| **Typecheck & Lint** | `npm run lint` (`tsc --noEmit`) & `lint_applet` | **PASS (`0` lỗi)** | Sạch toàn bộ `src/`, `scripts/`, `__tests__/` |
| **Simulator CLI** | `npx tsx scripts/simulateBronzeAge.ts` | **PASS (`EXIT 0`)** | Bảng (D): **`TotalJobSec=285600s (79.33h, inc. 17 place + 94 upgrades + 7 exp)`** |
| **Production Build** | `npm run clean && npm run build` & `compile_applet` | **PASS (`34` tệp, `1,399,852 B`)** | `dist/background.js`: **`131,847 B`** · `dist/assets/popup-BRnz7UcZ.js`: **`713,578 B`** · `dist/assets/popup-BnjZHVpI.css`: **`121,764 B`** |
| **Kiểm tra sạch `dist/`** | Quét toàn bộ `dist/` | **PASS (`0` leak)** | **`0`** `DEV_*` (trừ `DEV_SERVER_MOCK_LIMITS`), **`0`** `GOD_MODE`, **`0`** `jsxDEV` / `validateDOMNesting`, **`0`** tệp audio/`.ts`/`.zip`/`.py` |

### 5.2. Toàn Bộ Bộ Kiểm Thử (`npm test` — `3` lượt chạy liên tiếp)

| Lượt chạy | Kết quả (`tests / pass / fail / skipped`) | Thời lượng (`duration_ms`) |
|---|---|---|
| **Run 1** | **`805 / 805 PASS` (`0` fail, `0` skipped)** | `36,767.39 ms` |
| **Run 2** | **`805 / 805 PASS` (`0` fail, `0` skipped)** | `36,474.79 ms` |
| **Run 3** | **`805 / 805 PASS` (`0` fail, `0` skipped)** | `36,581.34 ms` |

> **Phạm vi kiểm thử tự động:** Các bài kiểm thử chạy trên Node.js (`tsx --test`) với React SSR (`renderToString`), mock canvas 2D và mock Chrome storage/messaging adapters; **chưa chạy trực tiếp trong popup/Service Worker Chrome thật** vì môi trường headless không mở trình duyệt Chrome.

---

## 6. Checklist Nghiệm Thu Trước Khi Mở `5C-2c-2`

1. Kiểm tra `docs/BRONZE_AGE_DESIGN.md` (số lượng `17` công trình Bronze, tên VI khớp `vi.ts`, phí tuyển Stone `1,369C`, preset `[75, 90, 120]`, và ranh giới §6.1 vs §6.2) cùng output `npx tsx scripts/simulateBronzeAge.ts`.
2. Kiểm tra `docs/test_inventory.md` đối chiếu đầy đủ `124` tệp / `805` ca chạy thực tế (`+4` giải trình tại `lifecycleRecovery.test.ts:719-769`).
3. Xác nhận giữ nguyên **`ERA_ADVANCE_ENABLED = false`** (`src/core/civilization/constants.ts:51`) và **`VILLAGER_ROLES = ['elder', 'crafter', 'woodworker']`** trước khi phê duyệt triển khai **`5C-2c-2`**.

**DỪNG — CHỜ DUYỆT MILESTONE 5C — GIAI ĐOẠN 5C-2c-1b.**
