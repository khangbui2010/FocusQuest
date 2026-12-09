PHASE 6.10 — Retune nhịp Era 1–11 (PACE-2a)

> **Tóm tắt nhanh:** Đã hoàn tất thiết kế & mô phỏng lại toàn bộ nhịp tiến độ **Era 1–11** tại [`docs/design_pacing_v2.md`](./docs/design_pacing_v2.md) và [`scripts/simulatePacing.ts`](./scripts/simulatePacing.ts). Bộ cổng đề xuất (`feeCoins + minTotalFocusMinutes`) đạt chính xác **`+0.0%` sai lệch** trên cả `10` mốc chuyển Era ở `2h/ngày [60, 60]` Countdown (`4 / 7 / 12 / 18 / 25 / 34 / 45 / 57 / 70 / 85` ngày, tổng **`357` ngày** tới `INTERPLANETARY`), giữ nguyên `100%` mã sản phẩm (`src/`, `public/`, `__tests__/`, `tools/`): **`941 / 941`** tests PASS (`161` tệp), `npm run lint` = **`0` lỗi**, schema **`v10`**, **`ERA_ADVANCE_ENABLED = false`**.

---

## 1. CHẶNG 0 — XÁC NHẬN HIỆN TRẠNG & PHẠM VI

| Hạng mục kiểm chứng | Kết quả thực tế | Đối chiếu yêu cầu |
|---|---|---|
| `npm test -- --run` | **`941 / 941 PASS`** (`161` tệp, `0` fail, `0` skipped) | Nguyên vẹn 100% |
| `npm run lint` (`tsc --noEmit`) | **`0` lỗi** toàn repo (gồm `scripts/simulatePacing.ts`) | Sạch |
| `npx tsx scripts/simulatePacing.ts` | **`EXIT 0`**, `10/10` chặng **`+0.0%` sai số** (`PASS`) | Đạt ngưỡng `±7%` (Era 1–6) & `±10%` (Era 7–11) |
| Mã sản phẩm (`src/`, `public/`, `__tests__/`, `tools/`) | **`0` byte thay đổi** | Tuân thủ tuyệt đối `DESIGN + SIMULATION ONLY` |

---

## 2. BẢNG CỔNG ĐỀ XUẤT & ĐỐI CHIẾU HIỆN HÀNH (`2h/ngày [60, 60]` COUNTDOWN)

> **Nguyên tắc cổng mới:** Hạ `minTotalFocusMinutes` về **`84.8%–87.5%`** tổng phút tối đa tại mốc mục tiêu để **Coins là nút thắt chính**, đồng thời vẫn chặn tuyệt đối chiến thuật nhảy cóc (`5–25m/ngày`) và lạm dụng giảm giá (`DISCOUNT_ONLY_EXPLOIT`). Toàn bộ giá công trình, công thức thưởng, `M(T)`, Zero Passive Income, `STAGGERED_240_420`, Quest caps và trần `O4` giữ nguyên. Era 6 (`RENAISSANCE`) dùng số liệu đã duyệt từ `docs/design_era_4_6.md`; Era 7–11 (`INDUSTRIAL..INTERPLANETARY`) dùng ngoại suy tham số tách biệt rõ trong `scripts/simulatePacing.ts`.

| # | Chặng chuyển Era | Hiện hành (`ERA-5c-2`) (`AGG` / `BAL`) | Đề xuất `PACE-2a` (`feeCoins + minTotalFocusMinutes`) | `%` Max Focus | Mục tiêu (`Dung sai`) | Thực đo `AGG` (`Sai số`) | Thực đo `BAL` | `CB@Adv` (`raw`) | `RetireDip` |
|---:|---|---|---|---|---|---|---|---|---|
| 1 | `STONE_AGE → BRONZE_AGE` | `2,200C + 480m` (`5.0d / 5.5d`) | **`1,550C + 420m`** | `87.5%` | `4d` (`d4`, `±7%`) | **`4.0d` (`d4`, `+0.0%`)** | `4.0d` (`d4`) | `+150%/150%` (`+167%`) | `0%` |
| 2 | `BRONZE_AGE → IRON_AGE` | `5,500C + 1,380m` (`+7.5d / +8.5d`) | **`4,700C + 1,140m`** | `86.4%` | `7d` (`d11`, `±7%`) | **`+7.0d` (`d11`, `+0.0%`)** | `+8.0d` (`d12`) | `+250%/250%` (`+278%`) | `5%` |
| 3 | `IRON_AGE → CLASSICAL` | `12,100C + 2,820m` (`+14.0d / +14.5d`) | **`10,400C + 2,340m`** | `84.8%` | `12d` (`d23`, `±7%`) | **`+12.0d` (`d23`, `+0.0%`)** | `+12.5d` (`d25`) | `+350%/350%` (`+374%`) | `20%` |
| 4 | `CLASSICAL → MEDIEVAL` | `24,500C + 5,100m` (`+22.5d / +23.5d`) | **`18,500C + 4,200m`** | `85.4%` | `18d` (`d41`, `±7%`) | **`+18.0d` (`d41`, `+0.0%`)** | `+18.5d` (`d43`) | `+475%/475%` (`+503%`) | `15%` |
| 5 | `MEDIEVAL → RENAISSANCE` | `37,500C + 8,280m` (`+28.5d / +28.5d`) | **`30,500C + 6,780m`** | `85.6%` | `25d` (`d66`, `±7%`) | **`+25.0d` (`d66`, `+0.0%`)** | `+25.5d` (`d69`) | `+611%/625%` (`+611%`) | `20%` |
| 6 | `RENAISSANCE → INDUSTRIAL` | `55,000C + 12,480m` (`+36.0d / +35.5d`) | **`48,500C + 10,200m`** | `85.0%` | `34d` (`d100`, `±7%`) | **`+34.0d` (`d100`, `+0.0%`)** | `+33.5d` (`d102`) | `+721%/800%` (`+721%`) | `20%` |
| 7 | `INDUSTRIAL → ELECTRIC` *(mới)* | *(Chưa cài)* | **`79,000C + 14,820m`** | `85.2%` | `45d` (`d145`, `±10%`) | **`+45.0d` (`d145`, `+0.0%`)** | `+45.0d` (`d147`) | `+899%/1000%` (`+899%`) | `20%` |
| 8 | `ELECTRIC → MODERN` | *(Chưa cài)* | **`123,000C + 20,640m`** | `85.1%` | `57d` (`d202`, `±10%`) | **`+57.0d` (`d202`, `+0.0%`)** | `+57.5d` (`d205`) | `+1161%/1250%` (`+1161%`) | `20%` |
| 9 | `MODERN → FUTURISTIC` | *(Chưa cài)* | **`193,000C + 27,720m`** | `84.9%` | `70d` (`d272`, `±10%`) | **`+70.0d` (`d272`, `+0.0%`)** | `+70.0d` (`d275`) | `+1550%/1550%` (`+1561%`) | `20%` |
| 10 | `FUTURISTIC → INTERPLANETARY` | *(Chưa cài)* | **`309,000C + 36,420m`** | `85.0%` | `85d` (`d357`, `±10%`) | **`+85.0d` (`d357`, `+0.0%`)** | `+87.0d` (`d362`) | `+1900%/1900%` (`+2078%`) | `20%` |

---

## 3. PHÂN TÍCH `[120]` VS `[60, 60]`, PROFILE NGƯỜI CHƠI & ANTI-SKIP

### 3.1. Chia phiên `2h/ngày` (do thanh trượt tới `3h` và sắp bỏ Quick Presets)
| Kiểu chia `2h/d` (`OPTIMAL_AGG`) | `M(T)` | S→B | B→I | I→C | C→M | M→R | R→Ind | Ind→Ele | Ele→Mod | Mod→Fut | Fut→Int | Tổng (`Lệch`) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`[60, 60]` *(Chuẩn)*** | `1.4×` | `4.0d` | `7.0d` | `12.0d` | `18.0d` | `25.0d` | `34.0d` | `45.0d` | `57.0d` | `70.0d` | `85.0d` | **`357d` (`0.0%`)** |
| **`[120]` (`1×120m`)** | `1.8×` | `4.0d` | `7.0d` | `11.0d` | `16.0d` | `20.0d` | `30.0d` | `42.0d` | `54.0d` | `64.0d` | `80.0d` | **`328d` (`-8.1%`)** |
| **`[90, 30]`** | `1.6×+1.2×` | `3.5d` | `7.5d` | `10.5d` | `17.0d` | `24.0d` | `33.5d` | `44.5d` | `56.0d` | `68.0d` | `84.0d` | **`349d` (`-2.2%`)** |
| **`[40, 40, 40]`** / **`[30×4]`** | `1.2×` | `4.3d` | `8.0d` | `14.7d` | `21.0d` | `29.3d` | `38.7d` | `49.0d` | `61.0d` | `74.3d` | `92.3d` | **`393d` (`+10.1%`)** |

- **Đánh giá `[120]`:** Ở Stone & Bronze `[120]` bị cổng Focus `420m / 1,140m` giữ nguyên `0%` chênh (`4d / 7d`); cả hành trình `11` Era chỉ nhanh hơn **`-8.1%`** (`328d` vs `357d`, tối đa `-20%` tại Medieval `20d` vs `25d`). Vì một phiên `120m` liên tục có độ khó kỷ luật & rủi ro All-or-Nothing cao gấp đôi hai phiên `60m`, đây là **phần thưởng công bằng cho Deep Work**. Khuyến nghị **Phương án A: giữ nguyên `M(T)` & bộ cổng `PACE-2a`** (chi tiết 3 phương án A/B/C tại Mục 4.2 của `docs/design_pacing_v2.md`).

### 3.2. Các Profile & Chiến lược khác (`simulatePacing.ts`)
- **Profile theo thời lượng:** `1h/d [60] AGG` = **`718d`** (`2.01×`, chặng đầu `8 / 14 / 25 / 37 / 50d`), `1h/d BAL` = **`721d`**; `4h/d [60×4] AGG` = **`185d`** (`0.52×`, `2 / 3.5 / 5.8 / 9.3 / 13.3d`); `Pomodoro 2h [25×5=125m]` = **`430d`** (`1.20×`, `4.6 / 10.0 / 17.4 / 24.8 / 32.6d`); `Casual 2h/d [30×4 skip 1/7]` = **`1,128d`** (`8.3 / 15.3 / 29.0 / 48.3 / 72.3d`); `Casual 1h/d [30,30 skip 1/7]` = `16 / 29 / 55.5 / 93 / 140.5d` (`d1125` tới Modern).
- **Chiến lược đối kháng & Anti-skip (`NO_INVEST`):** `NO_INVEST 2h/d` chậm `d5 / +15.5d / +33.5d / +60d / +99d / +157.5d`; `DISCOUNT_ONLY_EXPLOIT` chậm **`2.88×–5.50×`** (`d12 / +30.5d / +74.5d / +109d / +141.5d`); `5m/d` mất `87d` (Stone) & `244d` (Bronze); `25m/d` mất `28d / +79d / +181d` → chặn hoàn toàn nhảy cóc Era.

---

## 4. RÀ SOÁT KỸ THUẬT (`unlockRequirements`, ĐỔI TÊN ERA 8, TÁC ĐỘNG & ENDGAME)

1. **Bắt buộc hạ `unlockRequirements` (`src/core/civilization/buildingCatalog.ts`) trong `PACE-2b`:** Nhiều mốc hiện tại đặt theo nhịp cũ sẽ khóa công trình sau khi người chơi đã sang Era mới (đặc biệt `line_guildhouse 2,400m` cao hơn cổng Classical mới `2,340m`, `line_windmill 5,100m` cao hơn cổng Medieval mới `4,200m`). Đề xuất hạ `9` công trình Era 2–5 (`Survey Lv6/420m`, `Workshop Lv8/480m`, `Council Lv9/600m`, `Aqueduct Lv13/1,140m`, `Guildhouse Lv14/1,320m`, `Amphitheater Lv18/2,340m`, `Academy Lv19/2,520m`, `Windmill Lv21/4,200m`, `Keep Lv22/4,500m`) + Era 6 (`Printing Press 6,780m`, `Observatory 7,200m`).
2. **Đổi tên Era 8 (`EARLY_MODERN → ELECTRIC`, "Thời Điện khí" / "Electric Era"):** Đã kiểm kê đủ **`7` tệp `src/`** (`buildingTypes.ts`, `constants.ts`, `jobs.ts`, `Header.tsx`, `buildingI18n.ts`, `en.ts`, `vi.ts`), **`4` tệp `__tests__/`** (`eraRules`, `era5bMultiEraFramework`, `ironAgeCore5c3`, `eraAssets5g`), và các file `docs/` / `scripts/`. Không có rủi ro cho user do Era 8 chưa cài (`implemented: false`) và game chưa phát hành; vẫn gắn nhánh chuẩn hóa `'EARLY_MODERN' → 'ELECTRIC'` phòng vệ cho save dev cũ.
3. **Tác động `P7.6`, `P7.7–P7.9`, `Lv.110` & Save cũ:**
   - Giá Đường `P7.7` (`2/4/6/8/10C`) sau khi rút ngắn Era 2–6 chỉ chiếm **`0.83%–2.00%`** ngân sách Era cho `50` ô (`< 0.5` phiên `60m`, lệch đường tới hạn **`0.00%`**) → giữ nguyên bảng giá `P7.7`.
   - Tại `d357` (`INTERPLANETARY`), người chơi `2h/d` đạt **`Player Lv.84`**, còn phần đuôi `Lv.85 → 110` (`~604d` tổng) khớp hoàn toàn với `stoneMaxLv = 110` (`maxStep = 15,224C`, `5.92e+11×` dưới `MAX_SAFE_INTEGER`). Trong Phase 10 sẽ tách UI `INTERPLANETARY` thành màn Endgame thay cho nhãn "Coming soon" tại `EraAdvanceModal.tsx:302–326`.
   - Save đang chơi dở (`Era 1–5`) an toàn 100% vì toàn bộ điều chỉnh đều **giảm ngưỡng (nới lỏng đơn điệu)** và chuyển Era là thao tác bấm tay.

---

## 5. CÁC ĐIỂM MỞ CẦN CHỦ DỰ ÁN DUYỆT TRƯỚC KHI CODE `PACE-2b`

1. **Bộ cổng `feeCoins + minTotalFocusMinutes` cho `10` chuyển Era:** Duyệt toàn bộ bảng tại Mục 2 (`1,550C+420m` → `309,000C+36,420m`)? *(Khuyến nghị: **Duyệt** — sai số `0.0%`).*
2. **Xử lý `[120]` (`328d`, `-8.1%`) vs `[60, 60]` (`357d`):** Chọn **(A) Giữ nguyên `M(T)` & bộ cổng `PACE-2a`** *(Khuyến nghị)*, hay (B) nâng cổng Focus lên `~90%`, hay (C) hạ hệ số `M(120)`?
3. **Hạ `unlockRequirements` trong `buildingCatalog.ts`:** Duyệt hạ cho `9` công trình Era 2–5 + Era 6 theo Mục 5 của `docs/design_pacing_v2.md`? *(Khuyến nghị: **Duyệt**).*
4. **Đổi tên `EARLY_MODERN` → `ELECTRIC` (*Thời Điện khí / Electric Era*):** Duyệt gộp vào `PACE-2b` kèm normalizer fallback? *(Khuyến nghị: **Duyệt**).*
5. **Thứ tự triển khai:** Duyệt làm **`PACE-2b` (`P6.11`) trước `P7.6` (Era 6 Renaissance)** để Era 6 dùng thẳng cổng `30,500C+6,780m` / `48,500C+10,200m`? *(Khuyến nghị: **Duyệt**).*

---

## 6. ĐỒNG BỘ TÀI LIỆU & XOAY VÒNG BÁO CÁO (`docs/WORKFLOW.md`)

- Đã tạo: [`docs/design_pacing_v2.md`](./docs/design_pacing_v2.md) và [`scripts/simulatePacing.ts`](./scripts/simulatePacing.ts).
- Đã cập nhật: `docs/ROADMAP.md` (`P6.10 ✅`, `P6.11 ⏳`), `PROJECT_STATUS.md`, `docs/MILESTONE_DIGEST.md` (`[P6.10]`).
- Đã xoay vòng theo `docs/WORKFLOW.md`: chuyển `/respond.md` (`P7.7`) → `docs/reports/report_design_shop_p77.md`, chuyển `docs/reports/report_p8_1_vis1.md` → `docs/reports_archive/report_p8_1_vis1.md` (`74` bản lưu trong `INDEX.md`), giữ đúng `6` tệp trong `docs/reports/`, và ghi báo cáo `P6.10` tại `/respond.md`.
