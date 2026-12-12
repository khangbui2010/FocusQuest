PHASE 6.12 — Villager lifecycle gated by Dwelling

> **Trạng thái:** **DỪNG tại cổng kiểm chứng `simulatePacing` (chưa chỉnh sửa `src/`, `__tests__/`, `scripts/`, `docs/`, hay `dist/`).** Mô hình tách buff khỏi sự hiện diện của dân + giữ `line_dwelling crew = 1` + `sức chứa gốc = 1` + luật B.3 **không đạt đồng thời mục tiêu `10/10` Era trong ngưỡng `PACE-2a` và Era 1–6 lệch không quá `~1%` khi giữ nguyên kinh tế** (`RENAISSANCE -> INDUSTRIAL` rút xuống **`30.0d` / `-11.8%` FAIL** trên ngưỡng `±7%`; `MEDIEVAL -> RENAISSANCE` lệch **`-4.0%`**; hồ sơ `Pomodoro` tăng **`+89.6d` / `+92.2d`**).

---

## 1. Cấu Hình Đã Kiểm Chứng Trên `simulatePacing` (Không Đổi Kinh Tế)

- **Tách buff khỏi sự hiện diện của dân:** Buff của dân Era cũ hết hạn theo lịch cũ so le `240 + min(10, idx) × 20` phút tập trung tính từ lúc chuyển Era (đã thử cả tách toàn bộ buff lẫn chỉ tách `CoinBonus` + `Guild` — kết quả giống hệt nhau trên `2h/d` và `Pomodoro`).
- **Vòng đời gắn với `line_dwelling`:** Dân Era cũ vẫn đứng trên bản đồ và vẫn làm `crew` cho tới khi `line_dwelling` nâng đạt `minLevel` của band Era mới, sau đó mới chuyển sang Trưởng lão (`Elder`) và nghỉ hưu so le `240 + min(10, idx) × 20` phút.
- **Tham số khác giữ đúng quyết định:** `line_dwelling crew = 1` (đặt mới & mọi cấp nâng ở mọi Era), `sức chứa gốc = 1`, giữ luật **B.3** (chuyển tiếp liên tiếp nhiều Era khi chưa nâng Dwelling đẩy thẳng dân `eraIdx <= targetEraIdx - 2` và Founder ở Iron+ sang Trưởng lão), giữ nguyên kiểm tra phá Dwelling trong `removeBuilding`, giữ nguyên hành vi đếm Founder ở giá tuyển Stone.

---

## 2. Bảng 1 — `2h/d [60,60] OPTIMAL_AGGRESSIVE` (Tách Độ Lệch Do `crew = 1` Và Luật Vòng Đời)

| Chuyển Era | Target (`PACE-2a`) | `Base` (hiện tại) | Chỉ `baseCap=1` | Chỉ `crew=1` (vòng đời cũ) | `Vòng đời + baseCap=1` (`crew=0`) | `Full` (`+ crew=1`) | Biên do `crew=1` (`Full - c0`) | Tổng lệch `Full` vs `Base` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `STONE -> BRONZE` | `4d ±7%` | `4.0d` (d4.0) | `4.0d` | `4.5d` (FAIL) | `4.0d` | `4.0d` (d4.0) | `+0.0d` | **`0.0%` (OK)** |
| `BRONZE -> IRON` | `7d ±7%` | `7.0d` (d11.0) | `7.0d` | `7.0d` | `7.0d` | `7.0d` (d11.0) | `+0.0d` | **`0.0%` (OK)** |
| `IRON -> CLASSICAL` | `12d ±7%` | `12.0d` (d23.0) | `12.0d` | `11.0d` (FAIL) | `12.5d` (+4.2%) | `12.0d` (d23.0) | `-0.5d` | **`0.0%` (OK)** |
| `CLASSICAL -> MEDIEVAL` | `18d ±7%` | `18.0d` (d41.0) | `18.5d` | `18.0d` | `18.0d` (0.0%) | `18.0d` (d41.0) | `+0.0d` | **`0.0%` (OK)** |
| `MEDIEVAL -> RENAISSANCE` | `25d ±7%` | `25.0d` (d66.0) | `25.0d` | `29.5d` (FAIL) | `24.0d` (-4.0%) | `24.0d` (d65.0) | `+0.0d` | **`-4.0%` (OK, >1%)** |
| `RENAISSANCE -> INDUSTRIAL` | `34d ±7%` | `34.0d` (d100.0) | `34.0d` | `46.5d` (FAIL) | `29.5d` (**FAIL** -13.2%) | `30.0d` (d95.0) | `+0.5d` | **`-11.8%` (FAIL)** |
| `INDUSTRIAL -> ELECTRIC` | `45d ±10%` | `45.0d` (d145.0) | `45.0d` | `76.0d` (FAIL) | `37.5d` (**FAIL** -16.7%) | `40.5d` (d135.5) | `+3.0d` | **`-10.0%` (OK)** |
| `ELECTRIC -> MODERN` | `57d ±10%` | `56.0d` (d201.0) | `56.0d` | `118.5d` (FAIL) | `49.0d` (**FAIL** -14.0% Tgt) | `52.5d` (d188.0) | `+3.5d` | `-6.3%` (`-7.9%` Tgt, OK) |
| `MODERN -> FUTURISTIC` | `70d ±10%` | `68.0d` (d269.0) | `67.5d` | `185.5d` (FAIL) | `66.5d` (-2.2%) | `65.0d` (d253.0) | `-1.5d` | `-4.4%` (`-7.1%` Tgt, OK) |
| `FUTURISTIC -> INTERPLANETARY` | `85d ±10%` | `81.0d` (d350.0) | `80.5d` | `UNREACHED` | `104.5d` (**FAIL** +22.9% Tgt) | `81.0d` (d334.0) | `-23.5d` | **`0.0%` (`-4.7%` Tgt, OK)** |
| **Tổng kết `PACE-2a`** | **10/10** | **PASS (10/10)** | **PASS (10/10)** | **FAIL** | **FAIL (6/10)** | **FAIL (9/10)** | — | **DỪNG** |

---

## 3. Bảng 2 — Tất Cả Hồ Sơ Người Chơi (Ngày Tích Lũy Tới `INTERPLANETARY` Hoặc Era Cuối)

| Hồ sơ | `Base` | Chỉ `baseCap=1` | Chỉ `crew=1` | `Vòng đời + baseCap=1` (`crew=0`) | `Full` (`+ crew=1`) | Lệch do vòng đời (`c0 - Base`) | Lệch biên do `crew=1` (`Full - c0`) |
|---|---:|---:|---:|---:|---:|---:|---:|
| `2h/d OPT_AGG` | `d350.0` | `d349.5` | `FUT d496.5` (INT -) | `d352.5` | `d334.0` | `+2.5d` | `-18.5d` |
| `2h/d OPT_BAL` | `d353.0` | `d352.5` | `FUT d527.0` (INT -) | `d365.0` | `d338.5` | `+12.0d` | `-26.5d` |
| `1h/d OPT_AGG` | `d699.0` | `d688.0` | `FUT d970.0` (INT -) | `d836.0` | `d672.0` | `+137.0d` | `-164.0d` |
| `4h/d OPT_AGG` | `d181.3` | `d181.0` | `d519.8` | `d159.8` | `d168.0` | `-21.5d` | `+8.2d` |
| **`Pomodoro [25x5]`** | **`d434.6`** | `d436.6` | `d1114.6` | **`d526.8`** | **`d524.2`** | **`+92.2d`** | **`-2.6d`** |
| `Casual 1h/d` (`MOD` / `INT`) | `MOD d1124.5` | `MOD d1122.0` | `FUT d929.5` | `MOD d1124.5` | `MOD d561.0` / `INT d1039.5` | `+0.0d` | `-563.5d` (ở `MOD`) |
| `Casual 2h/d` (`INT`) | `d1128.0` | `d1125.0` | `d735.8` | `d1138.8` | `d507.0` | `+10.8d` | `-631.8d` |

*(Ghi chú: chạy cô lập `chỉ vòng đời`, không `baseCap=1` và không `crew=1`, đã cho `Pomodoro d527` và `2h/d REN -> IND 29.5d`.)*

---

## 4. Nguyên Nhân Gốc Của Các Độ Lệch

1. **Phần lớn độ lệch đến từ việc giữ dân Era cũ làm `crew` (luật vòng đời), không phải từ `crew = 1` hay `baseCap = 1`:**
   - **Tại sao `MED -> REN` (`-4.0%`) và `REN -> IND` (`-11.8%` FAIL) nhanh hơn:** Ở `Base`, sau khi chuyển Era, dân cũ nghỉ hưu sau `240..420m`, khiến `activeVillagers = 0` suốt `10–16` ngày chờ nâng `line_dwelling` lên band mới (ví dụ Renaissance `d68 -> d84`). Toàn bộ job công trình `crew >= 1` bị kẹt trong hàng đợi (`q=15`), nên `CoinBonus` cuối Renaissance chỉ đạt `721%` (chưa chạm trần `800%`). Khi giữ dân cũ làm `crew`, `activeVillagers` duy trì `3–4` người suốt giai đoạn chuyển giao nên các công trình `CoinBonus` xây xong liên tục và chạm trần sớm hơn (`29.5d–30.0d`).
   - **Tại sao `Pomodoro` tăng `+92.2d` (`crew=0`) / `+89.6d` (`Full`):** Trong `Base`, khoảng dừng `activeVillagers = 0` giữ `b.upgradingTo !== null` trên `line_academy` và `line_wisdom`, gián tiếp chặn bot nâng cấp tiếp và giúp dồn Coins qua cổng Era. Khi giữ dân cũ làm `crew`, mọi job kết thúc ngay trong phiên (`q=0..4`), nên bot tiếp tục mua thêm ~15–20 cấp `academy` và `wisdom` (tổng Coins kiếm & tiêu đến `INTERPLANETARY` tăng từ `1,071,548C` lên `1,367,848C`, tức chi thêm **`+296,300C`**), đẩy tổng thời gian lên `+89.6d..+92.2d`.
2. **Tác động riêng của `crew = 1` trên `line_dwelling`:**
   - Khi chạy cùng vòng đời mới + `baseCap = 1`, `crew = 1` không gây softlock và không làm lệch Era 1–4 (`0.0d`), làm `REN -> IND` chậm lại thêm `+0.5d`, `IND -> ELE` `+3.0d`, `ELE -> MOD` `+3.5d`, và ở cuối game (`FUT -> INT`, `Casual 2h/d`) tạo độ trễ hàng đợi nhẹ giúp bot bớt đốt Coins vào nâng cấp phụ. Riêng trên `Pomodoro`, tác động biên của `crew = 1` chỉ là `-2.6d`.

---

## 5. Phương Án Đề Xuất Chờ Quyết Định (Không Tự Quyết)

1. **Chấp nhận bảng số trên và triển khai trọn Chặng A–D của P6.12 ngay** (giữ nguyên kinh tế hiện tại; điều chỉnh lại cổng/ngưỡng `PACE-2a` ở một task cân bằng riêng sau).
2. **Giữ luật vòng đời + tách buff + `crew = 1`, nhưng giới hạn số dân cũ được giữ lại làm `crew` cầu nối** (ví dụ tối đa `1–2` dân cũ làm `crew` hoặc tổng `crew` hoạt động không vượt sức chứa band hiện tại) để thử giữ `10/10 PASS` và Era 1–6 `~1%` mà không đổi giá Coins.
3. **Điều chỉnh cổng Coins/thời gian của `RENAISSANCE -> INDUSTRIAL`** rồi chạy lại `simulatePacing`.
