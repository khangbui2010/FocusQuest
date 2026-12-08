# BÁO CÁO THIẾT KẾ & MÔ PHỎNG — MILESTONE ERA-4a

> **TRẠNG THÁI:** **HOÀN TẤT THIẾT KẾ + MÔ PHỎNG — DỪNG CHỜ CHỦ DỰ ÁN DUYỆT TRƯỚC KHI CODE (`ERA-4b`).**
> - **Phạm vi tuân thủ `100%`:** Không sửa bất kỳ tệp nào trong `src/`, `public/`, `__tests__/`, `ERA_ADVANCE_ENABLED = false` và schema `v8` / `civ v3` giữ nguyên.
> - **Kiểm định thực tế:** `npx tsx scripts/simulateEra4.ts` (**PASS**) · `npm run lint` (**`0` lỗi toàn repo**) · `npm test` (**`870 / 870` PASS** trên `141` tệp).
> - **Xoay vòng báo cáo (`docs/WORKFLOW.md`):** Chuyển `docs/reports/report_5g2.md` → `docs/reports_archive/report_5g2.md` (`62` tệp lưu trữ), chuyển báo cáo bản vá QA sau ERA-3 → `docs/reports/report_qa_era3.md` (`6` báo cáo tại `docs/reports/`).

---

## 1. CHẶNG 0 — XÁC NHẬN HIỆN TRẠNG (`src/` HIỆN HÀNH)

1. **Dân làng & Sức chứa:** Lưu trong 3 mảng tách biệt (`villagers / bronzeVillagers / ironVillagers`, `civilizationState.ts:59-63`) + `founderRole` (`0` slot nhưng tính `+1` vào công thức giá `25×1.35^n`, `villager.ts:273`). Tổng 9 vai trò (`crafter/elder/woodworker`, `smith/merchant/mason`, `metallurgist/broker/architect` + `Complete Tribe / Bronze Guild / Iron Guild`, `villagerBuffs.ts:1-160`). `line_dwelling` cấp `Lv.1–5` Stone, `Lv.6–10` Bronze, `Lv.11–15` Iron (`+2` slot/cấp mỗi bể, max `31` dân, `villager.ts:236-587`).
2. **Phút Focus cho Mở khóa & Chuyển Era:** Dùng `calculateCompletedLifetimeFocusMinutes` (`statsAggregator.ts:238-249`), tích lũy từ đầu game và **chỉ tính phiên `COMPLETED`** (`Give Up = 0m`), nối với `eraRules.ts:82-102` (`480m + 2,200C`, `2,100m + 12,000C`), `buildingUpgrade.ts:691-709` và `awardsEngine.ts:115`.
3. **Đặt mới `Lv.1` & Lỗ hổng chuẩn bị `ERA-4b`:** `10` dòng dùng `baseCost` `2C..180C` (`0s..14,400s`, `buildingCatalog.ts:96-912`). Khi kiểm toán để lên thiết kế Mục 2, ghi nhận sẵn 2 điểm cần vá trong code ở `ERA-4b`: `civilizationState.ts:311` đang chặn `b.level !== 1` với job `'place'`, và `jobs.ts:125-146` (`resolveUpgradeJobBand`) đang suy Band thời gian từ `currentLevel` thay vì tra `skinBands` (khiến `line_aqueduct`/`line_survey Lv.1..5` bị nhận thời gian Stone).

---

## 2. TÓM TẮT 3 HẠNG MỤC THIẾT KẾ (`docs/design_era_lifecycle.md`)

### Hạng mục 1 — Vòng đời Dân làng (`Villager Lifecycle`)
- **Quy tắc tuổi thọ:** Dùng `retiresAtFocusMinutes` & `graceStartedAtFocusMinutes` đo theo **Phút Focus hoàn tất** (giữ `Zero Passive Income`, `Give Up` không trừ tuổi thọ). Giữ `recruitedHistory[E]` để giá tuyển không thụt lùi khi dân nghỉ hưu. **Founder** thuộc nhóm Stone, ở lại qua Stone Age và nghỉ hưu **cuối cùng** trong đợt dân Stone (`founderRetired: true`).
- **So sánh Grace Mode (`simulateEra4.ts`):**
  - `FIXED_240` → `5d / +8d / +14d` (`DipS = -25%`, hơi gấp).
  - `FIXED_360` → `5d / +8d / +14d` (**`DipS = -4%`**, đơn giản nhưng toàn bộ dân cũ biến mất cùng 1 phiên).
  - `FIXED_480` → `5d / +8d / +14d` (`DipS = -4%`, sống quá nửa Bronze Age).
  - **`STAGGERED_240_420` (Đề xuất):** `240 + min(10, idx) × 20m` (Founder cuối cùng) → **`5d / +8d / +14d` (`DipS = -15%`, `DipB = -20%`)**, dịu tâm lý (mỗi ngày chỉ `1–2` lão làng chia tay).
- **Chống Softlock `Pop = 0` (phát hiện qua mô phỏng):** Nếu dân Stone nghỉ hưu hết khi `line_dwelling < Lv.6`, `Pop = 0` sẽ kẹt cứng mọi job `crew >= 1`. **Giải pháp bắt buộc:** `line_dwelling` (`place` & `upgrade` mọi cấp `Lv.1..15`) có **`crewRequired = 0`**; đồng thời dân trong grace ngồi tại **Elder Quarters (`0` chiếm slot Era mới)**.
- **UI, Settlement & `Awards` (`0` PNG mới):** Gắn badge `ELDER / Nghỉ hưu sau X phút Focus`, animation walk-off `1.5s` bằng `walk_left`/`walk_right` có sẵn + toast; chốt `coinBonusRateApplied` và `advanceJobs` **trước** khi gọi `settleVillagerRetirements`; nâng cấp `tribe` (cumulative) & `tribe_complete` (mở cho `Complete Tribe / Bronze Guild / Iron Guild`) để không mất thành tựu; cập nhật `docs/QA_ERA_ADVANCE.md`.

### Hạng mục 2 — Công trình Xây mới Đồng bộ Era (`Era-Matched Placement`)
- **Sinh cấp theo Era (`startLevel = band.minLevel`):** Tại `BRONZE_AGE`, 5 dòng gốc Stone đặt mới ở **`Lv.6`** (skin Bronze); tại `IRON_AGE`, 5 dòng gốc Stone đặt mới ở **`Lv.11`** (skin Iron), `line_survey/workshop` ở **`Lv.6`**, `line_council` ở **`Lv.2`**. Công trình có sẵn vẫn nâng cấp xuyên Era (`entryFloor = 1`).
- **Giá & Thời gian Anti-Exploit:** `grossPlaceCost = baseCost + sum(Lv.1..startLevel-1)` (áp dụng `BUILD_COST_DISCOUNT`) — **bằng 100% tổng phí tự nâng**, hoàn tiền phá dỡ 50% từ `calculateTotalBuildingCoinsSpent(def, startLevel)` không tạo chênh lệch kiếm lời (`netPaid >= 65% > 50%`); thời gian thi công = `roundToMin((placeSec + sum(upSec)) × 0.75)` (`60m..428m`), `crew >= 2` (`Lv.6..10`) / `crew >= 3` (`Lv.11..15`, trừ `line_dwelling = 0`).
- **Asset (`docs/ERA_ASSET_PLAN.md` Mục 4):** Không cần vẽ tay thêm sprite nào ngoài `12` sprite đã chốt; toàn bộ stage `0..3` của Band 2/3 (`kể cả line_hearth_bronze/iron`) sinh tự động từ `gen_bronze_construction.py` qua `getConstructionSprite(..., level)`.

### Hạng mục 3 — Tái cân bằng Nhịp độ (`5d / 8d / 14d` @ `2h/ngày Tối ưu`)
- **Điều chỉnh đề xuất (`docs/design_numbers.json` → `era4aProposed`, chưa sửa `src/`):**
  - `Stone → Bronze`: giữ nguyên **`2,200C + 480m`**.
  - `Bronze → Iron`: chỉnh **`12,000C + 2,100m` → `5,500C + 1,380m`**.
  - `Iron → Era 4 (Medieval dự kiến)`: **`12,100C + 2,820m`**.
  - Dân làng Bronze **`120×1.28^n → 60×1.24^n`**; Iron **`200×1.20^n → 100×1.20^n`** (để thời gian hoàn vốn `4.7d < 8d` và `7.9d < 14d`, tránh tối ưu bỏ qua dân mới).
- **Kết quả chạy thực tế `npx tsx scripts/simulateEra4.ts`:**
  - `2h/d OPTIMAL_AGGRESSIVE`: **`S→B = d5 (5.00d, 600m)`**, **`B→I = d13 (+8.00d, 1,560m)`**, **`I→E4 = d27 (+14.00d, 3,240m)`** — nhanh hơn `NO_INVEST` (`d7 / +18d / +39d`) **`28.6% / 55.6% / 64.1%`** (`>= 20%` PASS).
  - `1h/d OPTIMAL_AGGRESSIVE`: **`d10 (10.00d) / +15.00d / +29.00d`** (~`2.0×`, nhanh hơn `NO_INVEST` `23.1% / 51.6% / 58.0%`).
  - `4h/d OPTIMAL_AGGRESSIVE`: **`d3 (2.50d) / +4.00d / +6.50d`** (~`0.5×`, nhanh hơn `NO_INVEST` `33.3% / 59.0% / 70.1%`).
  - `Casual 1h/d [30,30, nghỉ 1/7]`: `d20 / +31d / +57d`; `Casual 2h/d`: `d11 / +16d / +30.25d`; `Pomodoro [25×5]`: `d6 / +10.2d / +18.4d`.
  - `DISCOUNT_ONLY_EXPLOIT (2h/d)`: `d15 / +32.5d / +76d`; `Anti-Skip (5/10/15/25m/d)`: bị `minTotalFocusMinutes` khóa cứng (`5m/d` → `d123` chỉ riêng `S→B`, `>365d` cho Bronze/Iron); `18/18` đường cong Q2 giữ `monotonic = YES`.

---

## 3. RỦI RO CHÚ Ý & CÂU HỎI CẦN DUYỆT TRƯỚC `ERA-4b`

- **Rủi ro chính khi triển khai `ERA-4b`:** (1) Bắt buộc đi kèm `line_dwelling crewRequired = 0` và `Elder Quarters` để tránh `Pop = 0`; (2) Migration `v8 → v9` cho save đã ở Bronze/Iron phải gán grace từ thời điểm mở app (`currentCompleted + grace`), không xóa dân ngay lập tức; (3) Cần vá đồng thời `civilizationState.ts:311` (`place` level check) và `jobs.ts:125` (`resolveUpgradeJobBand`).
- **3 điểm chờ Chủ dự án chốt:**
  1. Chọn **`STAGGERED_240_420`** (mượt `240..420m`, Founder đi sau cùng) hay **`FIXED_360`** (cả đợt về hưu sau `360m`, `DipS = 4%`)?
  2. Duyệt mức retune **`Bronze → Iron = 5,500C + 1,380m`**, `Bronze V = 60×1.24^n`, `Iron V = 100×1.20^n` để đạt chuẩn `5d / 8d / 14d` tại `2h/ngày`?
  3. Chốt giữ ngưỡng tham chiếu **`Iron → Era 4 = 12,100C + 2,820m`** trong `docs/design_numbers.json` làm chuẩn cân bằng cho Era 4 sau này?
