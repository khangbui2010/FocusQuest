PHASE 6.12 — Villager lifecycle gated by Dwelling

> **Trạng thái:** **HOÀN TẤT & NGHIỆM THU 100%** · `npm test` **`1,035 / 1,035 PASS`** (`182` tệp, `0` FAIL) · `npm run lint` **`0` lỗi** · `npx tsx scripts/simulatePacing.ts` **`10/10 +0.0%` (`357d`, `RetireDip = 0%`)** · Schema **`v14 / civ v9`** · **`ERA_ADVANCE_ENABLED = false`** trong production `dist/` (`33` tệp / **`2,121,519 B`**; `VITE_ERA_ADVANCE=true` cũng `PASS`).
> *(Ghi chú tiết kiệm kiểm tra: Phần mã nguồn lõi `src/`, migration `v14`, simulator và retune cổng Era đã được triển khai trên snapshot trước đó và giữ nguyên; phiên hoàn thiện này rà soát đối chiếu 100%, chuẩn hóa trọn bộ `4` tệp test mới `P6.12`, đồng bộ tài liệu, xoay vòng `docs/reports/`, và kiểm định lại toàn bộ build + test.)*

---

## 1. Quyết Định Chủ Dự Án Đã Chốt & Phạm Vi Triển Khai

1. **`line_dwelling` yêu cầu `crew = 1` (`DWELLING_CREW_REQUIRED = 1`):** Áp dụng đồng bộ cho đặt mới (`getPlaceJobSpec`, `getEraMatchedPlaceJobSpec`) lẫn mọi cấp nâng `Lv.1–39` (`getUpgradeJobSpec` / `buildJobSpecForLevel`).
2. **Sức chứa cơ sở `BASE_VILLAGER_CAPACITY = 1` (độc lập với Dwelling):** Tài khoản có `0` dân (dù chưa xây hoặc chưa nâng Dwelling lên tier Era mới) luôn có tối thiểu `1` slot cơ sở để tuyển `1` dân thuộc Era hiện tại làm thợ xây/nâng Dwelling, triệt tiêu softlock ở cả 6 Era đang mở (`STONE_AGE → RENAISSANCE`).
3. **Mô hình Full — Tách suy giảm Buff khỏi Elder Quarters gắn Dwelling:**
   - Khi chuyển Era (`applyEraAdvance`), dân thuộc các Era trước bắt đầu đếm lùi **hết hạn buff** theo lịch so le `STAGGERED_240_420` (`buffExpiresAtFocusMinutes`, Founder luôn nhận mốc muộn nhất).
   - Riêng thế hệ dân **liền kề trước** tiếp tục giữ tư cách thợ (`crew`) trên bản đồ cho tới khi `line_dwelling` đạt `minLevel` của Era mới (`findDwellingForEra`), lúc đó `triggerDwellingElderTransitionIfReady` mới chuyển họ sang **Elder Quarters** (`graceStartedAtFocusMinutes` / `retiresAtFocusMinutes` so le `240–420m`, Founder cuối) và ghi idempotent vào `elderTriggeredEras[targetEra] = true`.
4. **Luật B.3 (Chuyển tiếp Era liên tiếp khi Dwelling chưa xong tier mới):** Khi `applyEraAdvance` chạy trong lúc dân lứa cũ vẫn đang chờ Dwelling hoàn thành tier trung gian, mọi lứa `eraIdx <= targetEraIdx - 2` (gồm Founder từ Iron trở lên) được chuyển thẳng vào Elder Quarters (`240–420m`), và mọi timer Elder đang đếm sẵn được siết về `min(existing, now + min(180, grace))`.
5. **Điểm chủ ý GIỮ NGUYÊN theo quyết định chủ dự án (không sửa code):**
   - **Kiểm tra phá Dwelling (`removeBuilding` trong `src/background/civilizationCoordinator.ts` & `extensionClient.ts`):** Giữ nguyên nguyên trạng không thêm thay đổi ngoài phạm vi; nếu phá Dwelling vẫn kiểm tra theo luồng đang có trên repo.
   - **Cách tính Founder trong công thức giá tuyển dân Stone (`founderCountsForCost` trong `src/core/civilization/villager.ts`):** Giữ nguyên đúng hành vi đang cài sẵn để bảo toàn giá tuyển Stone Age (`n=1..10`, tổng `1,843C`) và toàn bộ test/baseline hiện hữu.
6. **Chặng E — Retune Chỉ Cổng Era (`feeCoins` Era 5–10):** Chỉ chỉnh `feeCoins` của Era 5–10 trong `src/core/civilization/eraRules.ts` (`MEDIEVAL: 32,000`, `RENAISSANCE: 58,000`, `INDUSTRIAL: 92,500`, `ELECTRIC: 143,000`, `MODERN: 218,000`, `FUTURISTIC: 327,000`); giữ nguyên 100% `minTotalFocusMinutes`, `baseCost`, `costMultiplier`, bảng trần `O4`, giá tuyển dân, thưởng Focus và Quest.

---

## 2. Kết Quả Mô Phỏng Nhịp Chơi (`npx tsx scripts/simulatePacing.ts`)

### 2.1. Đối chiếu mục tiêu `2h/ngày [60, 60] OPTIMAL_AGGRESSIVE` (`10/10` Era)

| Chặng chuyển Era | Phí (`feeCoins`) | Mốc Focus (`m`) | Mục tiêu `PACE-2a` | Thực đo `P6.12` | Sai lệch | `RetireDip` | Trạng thái |
|---|---:|---:|---|---:|---:|---:|---|
| `STONE_AGE → BRONZE_AGE` | `1,550 C` | `420 m` | `4d ±7%` | **`4.0d` (`d4`)** | **`+0.0%`** | `0%` | PASS |
| `BRONZE_AGE → IRON_AGE` | `4,700 C` | `1,140 m` | `+7d ±7%` | **`+7.0d` (`d11`)** | **`+0.0%`** | `0%` | PASS |
| `IRON_AGE → CLASSICAL` | `10,400 C` | `2,340 m` | `+12d ±7%` | **`+12.0d` (`d23`)** | **`+0.0%`** | `0%` | PASS |
| `CLASSICAL → MEDIEVAL` | `18,500 C` | `4,200 m` | `+18d ±7%` | **`+18.0d` (`d41`)** | **`+0.0%`** | `0%` | PASS |
| `MEDIEVAL → RENAISSANCE` | **`32,000 C`** | `6,780 m` | `+25d ±7%` | **`+25.0d` (`d66`)** | **`+0.0%`** | `0%` | PASS |
| `RENAISSANCE → INDUSTRIAL` | **`58,000 C`** | `10,200 m` | `+34d ±7%` | **`+34.0d` (`d100`)** | **`+0.0%`** | `0%` | PASS |
| `INDUSTRIAL → ELECTRIC` | **`92,500 C`** | `14,820 m` | `+45d ±10%` | **`+45.0d` (`d145`)** | **`+0.0%`** | `0%` | PASS |
| `ELECTRIC → MODERN` | **`143,000 C`** | `20,640 m` | `+57d ±10%` | **`+57.0d` (`d202`)** | **`+0.0%`** | `0%` | PASS |
| `MODERN → FUTURISTIC` | **`218,000 C`** | `27,720 m` | `+70d ±10%` | **`+70.0d` (`d272`)** | **`+0.0%`** | `0%` | PASS |
| `FUTURISTIC → INTERPLANETARY` | **`327,000 C`** | `36,420 m` | `+85d ±10%` | **`+85.0d` (`d357`)** | **`+0.0%`** | `0%` | PASS |

### 2.2. Tất cả Hồ sơ Người chơi & Chiến lược (`scripts/simulatePacing.ts`)

| Hồ sơ / Chiến lược | `S→B` | `B→I` | `I→C` | `C→M` | `M→R` | `R→Ind` | `Ind→Ele` | `Ele→Mod` | `Mod→Fut` | `Fut→Int` |
|---|---|---|---|---|---|---|---|---|---|---|
| `2h/d [60,60] OPT_AGG` | `4.0d` (`d4`) | `+7.0d` (`d11`) | `+12.0d` (`d23`) | `+18.0d` (`d41`) | `+25.0d` (`d66`) | `+34.0d` (`d100`) | `+45.0d` (`d145`) | `+57.0d` (`d202`) | `+70.0d` (`d272`) | `+85.0d` (`d357`) |
| `2h/d [60,60] OPT_BAL` | `4.0d` (`d4`) | `+8.0d` (`d12`) | `+13.0d` (`d25`) | `+19.0d` (`d44`) | `+25.0d` (`d69`) | `+34.5d` (`d104`) | `+45.5d` (`d149`) | `+57.5d` (`d207`) | `+70.0d` (`d277`) | `+86.0d` (`d363`) |
| `2h/d [60,60] NO_INVEST` | `5.0d` (`d5`) | `+15.5d` (`d21`) | `+33.5d` (`d54`) | `+60.0d` (`d114`) | `+103.5d` (`d218`) | `+188.5d` (`d406`) | `+299.5d` (`d706`) | `-` | `-` | `-` |
| `2h/d [60,60] DISCOUNT_ONLY` | `11.5d` (`d12`) | `+30.5d` (`d42`) | `+74.5d` (`d117`) | `+111.5d` (`d228`) | `+132.5d` (`d361`) | `+149.5d` (`d510`) | `+155.5d` (`d666`) | `+207.0d` (`d873`) | `-` | `-` |
| `1h/d [60] OPT_AGG` | `8.0d` (`d8`) | `+14.0d` (`d22`) | `+25.0d` (`d47`) | `+36.0d` (`d83`) | `+49.0d` (`d132`) | `+69.0d` (`d201`) | `+90.0d` (`d291`) | `+114.0d` (`d405`) | `+140.0d` (`d545`) | `+176.0d` (`d721`) |
| `4h/d [60×4] OPT_AGG` | `2.0d` (`d2`) | `+3.5d` (`d6`) | `+5.5d` (`d11`) | `+9.3d` (`d20`) | `+12.5d` (`d33`) | `+17.5d` (`d50`) | `+23.0d` (`d73`) | `+28.8d` (`d102`) | `+34.8d` (`d137`) | `+41.0d` (`d178`) |
| `Pomodoro 2h [25×5=125m]` | `4.8d` (`d5`) | `+10.0d` (`d15`) | `+18.0d` (`d33`) | `+25.0d` (`d58`) | `+32.8d` (`d91`) | `+48.8d` (`d139`) | `+74.4d` (`d214`) | `+106.0d` (`d320`) | `+114.4d` (`d434`) | `+135.6d` (`d570`) |
| `Casual 1h/d [30,30 skp 1/7]` | `16.5d` (`d17`) | `+29.0d` (`d46`) | `+55.0d` (`d101`) | `+72.5d` (`d173`) | `+69.5d` (`d243`) | `+98.5d` (`d341`) | `+117.5d` (`d459`) | `+163.0d` (`d622`) | `+371.5d` (`d993`) | `-` |
| `Casual 2h/d [30×4 skp 1/7]` | `8.8d` (`d9`) | `+15.0d` (`d24`) | `+28.8d` (`d53`) | `+39.0d` (`d92`) | `+36.0d` (`d128`) | `+50.8d` (`d178`) | `+60.3d` (`d239`) | `+82.3d` (`d321`) | `+453.3d` (`d774`) | `+308.8d` (`d1083`) |

---

## 3. Thay Đổi Chi Tiết Trong Codebase, Schema, UI & Tests

- **Lõi & Vòng đời (`src/core/civilization/`):** `constants.ts` (`DWELLING_CREW_REQUIRED = 1`, `BASE_VILLAGER_CAPACITY = 1`), `jobs.ts` (Dwelling `crew = 1` mọi cấp), `villager.ts` + `villagerBuffs.ts` (tách `buffExpiresAtFocusMinutes`, `founderBuffExpiresAtFocusMinutes`, `founderGraceStartedAtFocusMinutes`, tổng sức chứa gồm slot cơ sở, lọc buff hết hạn nhưng vẫn giữ `crew`), `eraRules.ts` (`triggerDwellingElderTransitionIfReady`, Luật B.3, retune Era 5–10), `civilizationState.ts` (`elderTriggeredEras`).
- **Storage Migration `v14 / civ v9` & Coordinators:** `src/storage/migrations/v14_p612LifecycleSchema.ts` (backfill `buffExpiresAtFocusMinutes` & `elderTriggeredEras` idempotent), `civilizationCoordinator.ts` + `sessionCoordinator.ts` + `src/ui/services/extensionClient.ts` (kích hoạt chuyển Elder khi `line_dwelling` hoàn thành cấp tier mới và cuối phiên Focus; cho phép `ADVANCE_ERA` hoàn 100% Kho kể cả ở `0` dân).
- **UI & Bản địa hóa (`1,428` khóa EN/VI, `+14` khóa mới):** `BuildingDetailsModal.tsx` (trạng thái *Đang chờ Nhà ở*, *Hết buff (còn thợ)*, slot cơ sở `1` khi `0` dân, banner cảnh báo không chặn thiếu thợ), `EraAdvanceModal.tsx`, `RewardHelpModal.tsx`.
- **Kiểm thử mới (`+4` tệp, `+9` ca → `1,035` ca toàn repo):**
  - `__tests__/core/p612LifecycleAndAntiSoftlock.test.ts` (`3` ca)
  - `__tests__/background/p612AntiSoftlockCoordinator.test.ts` (`2` ca)
  - `__tests__/storage/v14Migration.test.ts` (`2` ca)
  - `__tests__/ui/p612LifecycleUi.test.ts` (`2` ca)
- **Tài liệu & Xoay vòng báo cáo (`docs/WORKFLOW.md`):** Cập nhật `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/MILESTONE_DIGEST.md`, `docs/test_inventory.md`, `docs/design_numbers.json`, `docs/design_era_lifecycle.md`, `docs/design_pacing_v2.md`, `docs/design_era_4_6.md`, `docs/QA_ERA_ADVANCE.md` (thêm **Ca 15**), `scripts/simulateEra5.ts`; dọn bản sao trùng đã lưu trữ ở `docs/reports/` và chuyển `report_p7_9b_path_corner.md` sang `docs/reports_archive/` (`INDEX.md` `#88`), giữ đúng `6` báo cáo tại `docs/reports/`.

---

## 4. Kết Quả Kiểm Định Cuối (`EXIT 0`)

- `npm run lint` (`tsc --noEmit`): **0 lỗi (PASS)**.
- `npx tsx scripts/simulatePacing.ts`: **EXIT 0 · 10/10 chặng `+0.0%` (`RetireDip = 0%`)**.
- `npm test`: **`1,035 / 1,035 PASS` (`0 FAIL`, `182` tệp = `1,031` `test(` tĩnh + `+4` `lifecycleRecovery`)**.
- `VITE_ERA_ADVANCE=true npm run build`: **PASS** (đã kiểm bản QA).
- `npm run clean && npm run build`: **PASS** (`ERA_ADVANCE_ENABLED = false`, `dist/` **`33` tệp / `2,121,519 B`**).
