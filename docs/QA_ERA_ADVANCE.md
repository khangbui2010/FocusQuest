# Checklist QA Toàn Diện Trên Google Chrome MV3 — Focus Quest

> **Mục đích:** Tài liệu kiểm thử thủ công & tự động đầu-cuối (E2E) trên Google Chrome thật (`400×600px` popup + MV3 Service Worker), cập nhật sau `P8.18` (`Beta Readiness`).
> **Hiện trạng code áp dụng:** `1.0.0-beta.1` (`version: "1.0.0"`) · Schema `v14 / fq_civilization v9` · Era 1–6 `implemented: true` (`STONE_AGE` → `RENAISSANCE`), Era 7–11 `implemented: false` · `30` skin placeholder còn lại (Medieval `14`, Renaissance `16`) · **`ERA_ADVANCE_ENABLED=true`, trần `RELEASE_MAX_ERA='CLASSICAL'`** (mặc định production beta).
> **Quy ước ghi biên bản:** Mọi ca đều có `Mục tiêu`, `Bước thực hiện`, `Kỳ vọng`, và dòng điền `Kết quả` / `Ghi chú`. Khi kiểm thử xong một ca, đánh dấu `[x] PASS`, `[x] FAIL`, hoặc `[x] SKIP` kèm mô tả nếu có lỗi/bỏ qua.

---

## Phần 1 — Chuẩn Bị Bản Build & Công Cụ Debug Chrome

### 1.1. Hai lệnh build chuẩn
1. **Bản Production Beta (mặc định — `ERA_ADVANCE_ENABLED=true`, trần `CLASSICAL`):**
   ```bash
   npm run clean && npm run build
   ```
   *(Hoặc đóng gói trọn bộ kèm kiểm tra artifact cấm & `README-BETA.md`: `npm run package:beta`)*
2. **Bản QA mở không trần Era (`VITE_ERA_ADVANCE=true`, mở cả Medieval & Renaissance):**
   ```bash
   npm run clean && VITE_ERA_ADVANCE=true npm run build
   ```

### 1.2. Nạp vào Google Chrome (`chrome://extensions`)
1. Mở `chrome://extensions`, bật **Developer mode** (góc trên bên phải).
2. Bấm **Load unpacked** và chọn thư mục `dist/` ở gốc repo.
3. Ghim icon **Focus Quest** lên thanh công cụ Chrome để mở popup ở đúng kích thước `400px` (`min-h-[580px] max-h-[600px]`).

### 1.3. Debug Service Worker & Storage trong Chrome DevTools
- **Reload bản build mới:** sau khi chạy lại `npm run build`, bấm nút **Reload (↻)** trên thẻ Focus Quest tại `chrome://extensions`.
- **Inspect Service Worker:** bấm liên kết **service worker** trên thẻ Focus Quest để xem log background, kiểm tra lỗi runtime và chạy lệnh Storage debug trong tab Console:
  - Xem toàn bộ save hiện tại: `await chrome.storage.local.get(null)`
  - Xóa sạch dữ liệu test (reset về lần mở đầu tiên): `await chrome.storage.local.clear()` rồi đóng và mở lại popup.
  - Bơm Coin / FocusMinutes / Save mẫu để kiểm tra Migration `v13 → v14` hoặc các Era 1–6: sửa trực tiếp qua `await chrome.storage.local.set({ ... })` (nhớ tắt popup trước khi ghi đè storage rồi bấm Reload SW).
- **Web Preview DevTools (khi test nhanh giao diện/Sky/Era preset trên trình duyệt thường):** mở bản chạy `vite` (cổng preview), dùng cột **GOD MODE** bên cạnh khung `400px Popup` (chỉ có trong web preview, không có trong `dist/` Chrome Extension).

---

## Phần 2 — Kiểm Chứng Nền Tảng, Khởi Động & Khóa Era (`ERA_ADVANCE_ENABLED`)

### Ca 1: Bản mặc định bật chuyển Era tới `CLASSICAL` và khóa từ `CLASSICAL → MEDIEVAL` (`P8.18`)
- **Mục tiêu:** Đảm bảo bản production beta (`npm run clean && npm run build`) cho chơi `Stone → Bronze → Iron → Classical`, chặn `Classical → Medieval` ở cả UI lẫn SW, nhưng vẫn đọc tốt các save QA đang ở `MEDIEVAL`/`RENAISSANCE`.
- **Bước thực hiện:**
  1. Nạp bản `dist/` mặc định (không đặt `VITE_ERA_ADVANCE=true`).
  2. Chuyển lần lượt `STONE_AGE → BRONZE_AGE → IRON_AGE → CLASSICAL` qua `EraAdvanceModal` và kiểm tra mở lại `EraAdvanceModal` tại `CLASSICAL`.
  3. Nạp thử một save đang ở `MEDIEVAL` hoặc `RENAISSANCE` vào `chrome.storage.local`, reload SW và mở lại popup.
- **Kỳ vọng:**
  - `Stone → Bronze → Iron → Classical` hoạt động đầy đủ; tại `CLASSICAL`, `EraAdvanceModal` hiện thông báo đã đạt giới hạn bản Beta, **không** có nút xác nhận và **không** hiện số phí `18,500`; gửi trực tiếp `ADVANCE_ERA` lên SW trả **`ERA_NOT_AVAILABLE_YET`**.
  - Khi mở save `MEDIEVAL` hoặc `RENAISSANCE`: popup không crash, toàn bộ công trình/dân/CoinBonus/Catalog/Awards hiện có hoạt động bình thường.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 2: Lần mở đầu tiên (`FounderPickerModal`) & Đổi ngôn ngữ qua Header `⚙`
- **Mục tiêu:** Xác nhận người chơi mới có thể chọn Founder mượt mà và luôn truy cập được Settings (đổi ngôn ngữ EN ↔ VI, bật/tắt chuông, xem Credits) ngay từ lần mở đầu.
- **Bước thực hiện:**
  1. Xóa sạch `chrome.storage.local`, mở popup lần đầu và chuyển sang tab **Bản đồ / Map**.
  2. Khi `FounderPickerModal` đang phủ bên trên vùng bản đồ, bấm nút bánh răng `⚙` (`settings-btn`) ở góc trên bên phải Header.
  3. Đổi ngôn ngữ `English ↔ Tiếng Việt` trong `SettingsModal`, đóng Settings rồi chọn 1 vai trò Founder và xác nhận.
- **Kỳ vọng:**
  - Nút `⚙` trên Header luôn bấm được vì `FounderPickerModal` nằm gọn trong `<main>` (`z-40`) còn `SettingsModal` nổi lên trên (`z-50`).
  - Mọi nhãn trong `FounderPickerModal` đổi ngôn ngữ tức thì `100%` theo Settings, không còn chữ cứng sai ngôn ngữ.
  - Chọn Founder xong không gây softlock: `BASE_VILLAGER_CAPACITY = 1` vẫn cho phép có thợ xử lý `line_dwelling`.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 3: Khung Popup `400×600px` toàn ứng dụng (Light & Dark, EN & VI)
- **Mục tiêu:** Đảm bảo không có tràn ngang, che chữ, hay cắt nút ở kích thước thật của Chrome Extension Popup (`w-[400px] min-h-[580px] max-h-[600px]`).
- **Bước thực hiện:**
  1. Lần lượt mở đủ 4 tab chính (`Focus`, `Map`, `Stats`, `Awards`) ở cả 2 ngôn ngữ EN & VI và chế độ Sáng/Tối.
  2. Mở từng modal/sheet lớn: `SettingsModal` (+ màn phụ `Credits`), `MusicPlayerSheet`, `RewardHelpModal`, `BuildingCatalogPanel` (đủ 6 tab Era + Đường), `BuildingDetailsModal`, `HorizontalBuildBar`, `EraAdvanceModal`.
  3. Kiểm tra bằng DevTools (`document.documentElement.scrollWidth <= 400`), đặc biệt rà các tên công trình Classical dài ở cả EN & VI (`Gymnasium & Academy`, `Học viện và nhà tập`, `Bronze Tripod Brazier`, `Đỉnh đồng đốt lửa`, `Xưởng gốm gạch La Mã`, `Nhà ở tập thể La Mã`) trên thẻ Catalog, Build Bar và `BuildingDetailsModal`.
- **Kỳ vọng:**
  - `scrollWidth <= 400` ở mọi tab và modal; không xuất hiện thanh cuộn ngang; tên dài tự xuống dòng hoặc thu gọn sạch sẽ không đè nút/số giá.
  - Nút **Xây dựng / Build (`N`)** nằm gọn trên tab Map và cụm Zoom/Recenter không che lấp nút hay nhãn bản đồ.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 4: Header gọn 2 hàng, Số Coins 12 chữ số, Thanh XP & Màu nhấn Era
- **Mục tiêu:** Kiểm chứng thiết kế Header mới (`P8.10`) hiển thị đầy đủ số lớn không viết tắt `K/M/B`, không rớt dòng và đổi màu nhấn tinh tế theo từng Era.
- **Bước thực hiện:**
  1. Bơm số dư Coins lên `999,999,999,999` (`12` chữ số) và kiểm tra lần lượt ở giao diện EN (`999,999,999,999`) và VI (`999.999.999.999`).
  2. Mở lần lượt các save qua tất cả **11 Era** (`STONE_AGE` → `INTERPLANETARY`), cùng kiểm tra thanh XP ở mức `0%`, `50%`, `100%`.
  3. Soi Header, `BuildingCatalogPanel`, `BuildingDetailsModal`, `EraAdvanceModal` và modal mua/nâng cấp.
- **Kỳ vọng:**
  - Header gồm đúng 2 hàng gọn gàng trong `400px`, **không** còn chữ `FOCUS QUEST`, **không** có nút đổi ngôn ngữ riêng trên thanh top và **không** còn chuỗi `header.xpLabel`; nút `⚙` nằm gọn góc trên phải.
  - Toàn bộ số Coins (`999,999,999,999` / `999.999.999.999`, `1,550`, `32,000`, `58,000`, `327,000`) hiện đầy đủ theo đúng định dạng EN (`,` ngăn nghìn) và VI (`.` ngăn nghìn), **tuyệt đối không** viết tắt `K/M/B` và không cắt lẹm chữ.
  - Thanh XP kẹp sạch trong `0..100%`; màu nhấn (`border`, badge Era, badge Lv, thanh XP) thay đổi rõ ràng qua Era 1–6 (đủ độ tương phản dễ đọc ở cả Sáng & Tối) và giữ tông trung tính sạch ở Era 7–11.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

---

## Phần 3 — Chuyển Era 1 → 6, Cổng Chặn Era 7 & Số Dư Tập Trung (`VITE_ERA_ADVANCE=true`)

### Ca 5: Chuyển `STONE_AGE → BRONZE_AGE` (`1,550C + 420m`) & Xác nhận 2 lớp
- **Mục tiêu:** Kiểm tra cổng tiến Era đầu tiên, bảo vệ 2 bước xác nhận và độ bền qua reload popup/Service Worker.
- **Bước thực hiện:**
  1. Bơm build `VITE_ERA_ADVANCE=true`. Ở `STONE_AGE` khi chưa đủ `420` phút / `1,550` Coins, mở `EraAdvanceModal`.
  2. Đáp ứng đủ `420m` + `1,550` Coins (kể cả trường hợp tiền mặt + tiền hoàn Inventory `100%` gộp lại đạt `1,550`), bấm Bước 1 để sang Bước 2.
  3. Đóng popup rồi mở lại giữa Bước 2; mở lại Bước 2 rồi giảm Coins ở storage trước khi xác nhận; cuối cùng bấm xác nhận hợp lệ.
- **Kỳ vọng:**
  - Khi chưa đủ điều kiện, nút Bước 1 khóa và hiển thị đúng 2 dòng checklist (EN/VI).
  - Đóng popup khi đang ở Bước 2 sẽ reset về Bước 1; nếu tiền bị thay đổi lúc mở Bước 2, bước xác nhận tự đặt lại và từ chối giao dịch lỗi thời.
  - Xác nhận thành công: hoàn `100%` Coins của mọi công trình & Đường còn nằm trong `Inventory`, xóa sạch `fq_build_draft`, trừ `1,550` Coins, chuyển `era` thành `BRONZE_AGE`, mở tab `BRONZE_AGE` trong Shop và giữ nguyên công trình cũ (`entryFloor = 1`, nâng lên tối đa `Lv.10`).
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 6: Chuyển `BRONZE_AGE → IRON_AGE` (`4,700C + 1,140m`)
- **Mục tiêu:** Xác nhận mở khóa Iron Age, nâng dải cấp thống nhất và bền vững qua Reload Service Worker.
- **Bước thực hiện:**
  1. Ở `BRONZE_AGE`, xác nhận tab `IRON_AGE` và thành tựu Iron Age đang bị ẩn.
  2. Đạt đủ `1,140` phút + `4,700` Coins, hoàn tất chuyển `BRONZE_AGE → IRON_AGE`.
  3. Vào `chrome://extensions` bấm **Reload** Service Worker rồi mở lại popup.
- **Kỳ vọng:**
  - Trừ đúng `4,700` Coins, mở khóa tab `IRON_AGE` trong Catalog, nâng trần CoinBonus lên `+350%`, nâng cấp các dòng thống nhất qua mốc `Lv.6` (Đồ Đồng) và `Lv.11` (Đồ Sắt).
  - Sau Reload Service Worker, mọi công trình, dân, Coins và Era vẫn giữ nguyên `100%` trong `chrome.storage.local`.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 7: Chuyển `IRON_AGE → CLASSICAL` (`10,400C + 2,340m`) & Nội dung Era 4
- **Mục tiêu:** Kiểm tra mở khóa Classical Age, cân lại `line_hearth` và chỉ số thống kê mới (không còn `DurationPresetChips / 90m Marathon`).
- **Bước thực hiện:**
  1. Kiểm tra `line_hearth` ở Stone `Lv.1` (`6C / 0s`, nâng `Lv.2 = 7C`), Bronze (`59C / 60m`), Iron (`192C / 338m`).
  2. Chuyển `IRON_AGE → CLASSICAL` (`10,400` Coins + `2,340` phút).
  3. Mở Catalog tab `CLASSICAL`, kiểm tra `line_amphitheater` (`2×3`, `180C / 180m`, CoinBonus + RecruitDiscount) và `line_academy` (`3×2`, `150C / 180m`, UpgradeDiscount + AllJobTime + CoinBonus + mở khóa `focus_metric_classical_consistency`).
  4. Mở tab `Stats`, tab `Awards`, và kiểm tra `TimerView` (chỉ có bộ chọn `HH : MM`, không có chip preset `90m`).
- **Kỳ vọng:**
  - Trần bản đồ tối đa `24` công trình / `114` ô; trần CoinBonus lên `+475%`.
  - Sau khi xây `line_academy`, thẻ **Nhịp Tập Trung 28 Ngày** hiển thị trong `StatsView` kèm biểu đồ `7` ngày trong tuần; tab `Awards` mở thêm `2` thành tựu Cổ Đại (`classical_patron`, `classical_scribe_master`, tổng `20` thành tựu).
  - Bảng tuyển dân tab `Cổ Đại` của `line_dwelling` khóa trước `Lv.16`, mở `Philosopher` / `Orator` / `Legion Engineer` (`140 × 1.14^n`) từ `Lv.16..22`.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 8: Chuyển `CLASSICAL → MEDIEVAL` (`18,500C + 4,200m`) & Nội dung Era 5
- **Mục tiêu:** Xác nhận mở khóa Medieval Age, Master Carpenter chỉ giảm thời gian nâng cấp và thẻ ROI 4 Tuần.
- **Bước thực hiện:**
  1. Thực hiện chuyển `CLASSICAL → MEDIEVAL` (`18,500` Coins + `4,200` phút).
  2. Kiểm tra Catalog tab `MEDIEVAL`: `line_windmill` (`2×2`, `220C / 240m`) và `line_keep` (`3×3`, `280C / 240m`, mở `focus_metric_medieval_roi`).
  3. Tuyển `Knight`, `Scribe`, `Master Carpenter` (`180 × 1.12^n`) khi `line_dwelling` đạt `Lv.23..30`.
  4. Đặt `line_keep` hoàn chỉnh rồi mở tab `Stats` và `Awards`.
- **Kỳ vọng:**
  - Trần bản đồ tối đa `27` công trình / `131` ô; trần CoinBonus lên `+625%`; Council `Lv.4` mở `8` slot xây dựng.
  - `Master Carpenter` giảm thời gian **nâng cấp**, không giảm thời gian đặt mới hoặc mở đất.
  - `StatsView` hiện thẻ **ROI 4 Tuần & Đóng góp theo Era (`stats-medieval-roi-card`)**; tab `Awards` mở thêm `2` thành tựu (`medieval_guild_lord`, `medieval_citadel`, tổng `22` thành tựu) và bậc 6 `focus_streak` (`100` ngày).
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 9: Chuyển `MEDIEVAL → RENAISSANCE` (`32,000C + 6,780m`) & Chặn Era 7 (`INDUSTRIAL`)
- **Mục tiêu:** Xác nhận Era 6 chạy đầy đủ và Era 7 (`INDUSTRIAL`, `58,000C + 10,200m`) bị chặn an toàn ở cả UI lẫn SW.
- **Bước thực hiện:**
  1. Có sẵn item/Đường trong `Inventory` và draft ghost trong `fq_build_draft`, xác nhận chuyển `MEDIEVAL → RENAISSANCE` (`32,000` Coins + `6,780` phút).
  2. Kiểm tra Catalog tab `RENAISSANCE`: `line_printing_press` (`2×2`, `280C / 280m`) và `line_observatory` (`3×3`, `340C / 300m`).
  3. Nâng `line_dwelling` đạt `Lv.31..39`, kiểm tra tuyển `Banker` / `Humanist` / `Inventor` (`230 × 1.10^n`) và màu dân `hue-rotate(305deg)`.
  4. Từ `RENAISSANCE` (khi `VITE_ERA_ADVANCE=true`), mở `EraAdvanceModal` và thử ép gửi `ADVANCE_ERA` tới `INDUSTRIAL`.
- **Kỳ vọng:**
  - Inventory được hoàn `100%` Coins trước khi trừ `32,000` Coins và `fq_build_draft` được dọn sạch.
  - Trần bản đồ `30` công trình / `148` ô; trần CoinBonus `+800%`; Council `Lv.5` mở `9` slot việc; tổng `24` thành tựu (`renaissance_polymath`, `renaissance_enlightenment`).
  - Tại `RENAISSANCE`, `EraAdvanceModal` báo `INDUSTRIAL` chưa mở (`implemented: false`) và SW trả mã lỗi `ERA_TARGET_INVALID`.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

---

## Phần 4 — Vòng Đời Dân, Chống Softlock, Nâng Nhiều Cấp & Focus Timer

### Ca 10: Vòng đời Dân gắn `line_dwelling`, `crew = 1`, `BASE_VILLAGER_CAPACITY = 1` & Luật B.3 (`P6.12`)
- **Mục tiêu:** Đảm bảo không bao giờ xảy ra kẹt `0` dân / không đủ thợ nâng Dwelling ở bất kỳ Era 1–6 nào.
- **Bước thực hiện:**
  1. Ở Era 2–6 với `line_dwelling` chưa đạt `minLevel` Era mới (`Lv.6/11/16/23/31`): đặt save có `0` dân Era hiện tại và kiểm tra bảng tuyển dân.
  2. Chuyển `STONE_AGE → BRONZE_AGE` khi `line_dwelling` mới ở `Lv.1..5`, quan sát trạng thái dân Stone trong `BuildingDetailsModal` và bảng thưởng trước/sau khi chạy quá `240–420m` Focus, rồi nâng `line_dwelling` lên `Lv.6` (với `1` thợ).
  3. Thử chuyển tiếp lần nữa lên `IRON_AGE` khi Dwelling vẫn `< Lv.6` (Luật B.3).
  4. Bỏ dở (Give Up) 1 phiên Countdown vs hoàn thành 1 phiên vượt `retiresAtFocusMinutes`.
- **Kỳ vọng:**
  - Dù `0` dân và chưa có/chưa nâng Dwelling, luôn có **`+1` slot cơ sở (`BASE_VILLAGER_CAPACITY = 1`)** tuyển được `1` dân Era hiện tại; mọi mức đặt mới & nâng cấp `line_dwelling` (`Lv.1..39`) luôn chỉ yêu cầu **`1` thợ (`crew = 1`)** kèm banner cảnh báo nhẹ khi đang `0` thợ.
  - Khi Dwelling chưa đạt `minLevel`, dân lứa liền kề giữ vai trò `crew` bình thường (khi quá `240–420m`, buff hết hạn nhưng vẫn làm thợ); ngay khi Dwelling đạt `minLevel`, cả lứa chuyển sang Elder Quarters `240–420m` (Founder cuối cùng).
  - Chuyển liên tiếp (Luật B.3) đẩy ngay lứa `<= targetEraIdx - 2` vào Elder Quarters và siết trần `<= now + 180m`.
  - Give Up không rút ngắn tuổi thọ Elder; hoàn thành phiên làm dân nghỉ hưu chạy animation rời map (`1.5s` / `300ms` reduced motion), hiện toast 1 lần và không giảm thành tựu / tăng lại ngưỡng giá rẻ.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 11: Nâng nhiều cấp (`+N`) & Bất biến không còn gợi ý Casual (`P7.5` + `P8.10`)
- **Mục tiêu:** Kiểm chứng chọn nâng nhiều cấp nối tầng an toàn trong `BuildingDetailsModal` và xác nhận `TimerView` đã gỡ hoàn toàn hộp gợi ý hiệu quả Casual (`duration-efficiency-hint`).
- **Bước thực hiện:**
  1. Mở `BuildingDetailsModal` của 1 công trình nâng được >= `2` cấp (ví dụ `line_provisions` ở `MEDIEVAL`), bấm `+1 / +5 / MAX`, thử chọn mức vượt ví để bấm `apply-max-affordable-btn`, rồi xác nhận nâng >= `2` cấp qua `multi-upgrade-confirm-box`.
  2. Reload Service Worker khi chuỗi job nối đuôi đang chạy; hủy job đầu hoặc job nối đuôi để kiểm tra tiền hoàn.
  3. Mở tab `Focus` → chế độ Countdown setup (`TimerView`) và mở `RewardHelpModal` (`?`).
- **Kỳ vọng:**
  - Tổng giá khớp nâng từng bước (gồm giảm giá Heavy `Lv.11+`), thời gian từng job không vượt `360m`, hiển thị đúng cảnh báo kẹp `O4` (`upgrade-clamp-warning`) khi vượt trần Era; không trừ tiền trước khi bấm xác nhận trong `multi-upgrade-confirm-box`.
  - Đóng popup / Reload SW không mất hay nhân đôi job; hủy job đang chạy hoàn `50%`, hủy job xếp sau trong chuỗi hoàn `100%`.
  - Trong `TimerView` (Countdown setup) và `RewardHelpModal`, **không còn** khung `duration-efficiency-hint` hay mẹo tối ưu thời lượng Casual (`P8.10` Chặng C).
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

---

## Phần 5 — Cửa Hàng, Kho, Build Bar Ngang & Hệ Thống Đường Ray (`P7.8` + `P7.9`)

### Ca 12: Cửa hàng vào Kho, Build Bar Ngang, Ghost `fq_build_draft` & Cổng dân
- **Mục tiêu:** Kiểm tra quy trình Mua vào Kho → đặt Ghost hàng loạt nguyên tử (`CONFIRM_PLACEMENTS`) và khóa Pan thông minh.
- **Bước thực hiện:**
  1. Mua nhiều công trình từ `BuildingCatalogPanel` (không có nút đặt ngay trên từng card; banner sau mua có `"Đặt ngay →"`).
  2. Mở Build Bar từ nút `Xây dựng (N)` trên tab Map, kéo bản đồ khi đang chọn item (`data-pan-locked="true"`) vs khi bấm bỏ chọn (`data-pan-locked="false"`).
  3. Thử đặt 2 ghost chồng nhau (`GHOST_OVERLAP`), thử dùng phím `Delete`, `Esc` (lần 1 bỏ chọn, lần 2 đóng bar), `Xóa hết`, đóng/mở lại popup Chrome rồi bấm `Xác nhận (K)`.
  4. Kiểm thử hồi quy `Crew 0/1` tại `IRON_AGE` (zoom `113%`): mua `Iron Senate` (`4` thợ) + `Iron Foundry` (`3` thợ) vs công trình `0` thợ (`Lửa trại`).
- **Kỳ vọng:**
  - Khi `data-pan-locked="true"`, kéo chuột trên bản đồ không làm trôi camera mà hiện preview Xanh/Đỏ; click lên nhà đã xây khi đang mở Build Bar không bật `BuildingDetailsModal`.
  - Ghost lưu bền trong `fq_build_draft` qua chuyển tab và đóng/mở lại popup Chrome.
  - Badge `Còn thợ` cập nhật tức thì khi đặt/xóa ghost; nhà cần nhiều thợ hơn số thợ khả dụng bị khóa rõ ràng và SW từ chối bằng `CIV_NOT_ENOUGH_VILLAGERS` nếu ép gửi.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 13: Đường (`Path`), Khóa Era 1, Kéo vẽ Manhattan, Cắt/Nối & Giữ Era Sau Chuyển Thời Đại
- **Mục tiêu:** Kiểm tra đầy đủ cơ chế Đường ray (`P7.9d`), không hoàn tiền khi tẩy và bảo toàn chất liệu Era cũ.
- **Bước thực hiện:**
  1. Ở `STONE_AGE`, mở Shop kiểm tra thẻ Đường (`catalog-card-path`).
  2. Lên `BRONZE_AGE`, mua Đường (`2C/ô`, tối đa `200`/lần), bật Cọ Đường (`build-bar-path-brush`) vẽ 2 hàng song song `2×7` bằng 2 nét chuột riêng, kéo giữ `Shift` thẳng trục, thử cắt 1 cạnh bằng công cụ `Cắt/Nối` (`build-bar-path-unlink-btn`) rồi kéo Cọ Đường đi ngang qua vết cắt đó.
  3. Bấm `Hoàn tác nét` (`Ctrl+Z`), dùng `Tẩy Đường` xóa `1` ô từng cắt rồi vẽ lại, xác nhận đặt nhà đè lên Đường đã đặt.
  4. Giữ `2` ô Đường Bronze trên bản đồ + `5` ô Bronze trong Kho rồi chuyển `BRONZE_AGE → IRON_AGE`, mua thêm Đường Iron (`4C/ô`) đặt nối cạnh Đường Bronze.
- **Kỳ vọng:**
  - Stone Age khóa mua Đường (`CIV_PATH_ERA_LOCKED`).
  - Hai hàng song song giữ **khe cỏ `8px`** rõ ràng ở cả Ghost và sau `Xác nhận`; vết cắt `blocked` giữ nguyên khi kéo Cọ Đường xuyên qua, chỉ nối lại khi bấm `Cắt/Nối` hoặc tẩy ô đó và vẽ mới.
  - Tẩy Đường đã đặt (`REMOVE_PATHS`) hoặc xây nhà đè lên Đường hoàn đúng số ô về Kho (**`0` Coin hoàn ví**) và giữ nguyên `era` + `paidCoins` gốc của ô Đường.
  - Sau chuyển Era, `5` ô Đường trong Kho hoàn `100%` (`+10C`), `2` ô trên bản đồ giữ nguyên gạch Bronze và nối bitmask 4-bit mượt mà với Đường Iron.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

---

## Phần 6 — Đồ Họa Sprite, Nền Bản Đồ, Chu Kỳ Trời Đêm & Migration `v13 → v14`

### Ca 14: Sprite Stone / Bronze / Iron / Classical Stardew V2 & Nền Placeholder Medieval/Renaissance
- **Mục tiêu:** Xác nhận hiển thị chuẩn tỉ lệ, pixel hit-test `overflowTop`, Y-Sort với dân làng và trạng thái `30` skin placeholder còn lại.
- **Bước thực hiện:**
  1. Mở `#sprites` (`SpriteGallery`): kiểm tra bảng màu V2 và các dải đối chiếu tỷ lệ `Stone`, `Bronze`, `Iron`, `Classical` cạnh dân làng `16×16` và ghi nhận danh sách placeholder (`Medieval: 14`, `Renaissance: 16`, tổng `30`).
  2. Trên bản đồ (`100% / 113% / 150%`), đặt các công trình cao sát biên Bắc `y = 0` (`Hang Trú Ẩn`, `Lều Trưởng Lão`, `Điện Hội Đồng`, `Cổng Cung Điện`, `Cột chiến thắng` `ov=32`, `Hải đăng Pharos` `ov=24`, `Viện nguyên lão` `ov=24`).
  3. Bấm vào phần đỉnh mái nhô lên (nằm ở ô phía Bắc), bấm vào bóng đổ `S` / nền trong suốt cạnh mái, quan sát dân đi phía Bắc và phía Nam nhà.
  4. Chuyển lên `MEDIEVAL` và `RENAISSANCE`, kiểm tra cách render `30` placeholder trong Shop, Build Bar, `BuildingDetailsModal`, và trên bản đồ (chỉ `line_provisions_medieval` / `line_hearth_medieval` hay các skin chưa thay nằm đúng trạng thái sạch).
- **Kỳ vọng:**
  - Không bị bóp méo về `1:1` ở Map, `FocusSceneArea`, Build Bar, `BuildingDetailsModal`; khung thi công tự động `_c0.._c3` phủ đủ chiều cao overflow.
  - Click đúng lên đỉnh nhô lên mở `BuildingDetailsModal`, click qua bóng `S` / nền `.` không chọn nhầm; dân đi phía Bắc bị mái che, dân đi phía Nam đè lên chân đế.
  - Toàn bộ `30` sprite placeholder Medieval (`14`) và Renaissance (`16`) hiển thị rõ khung/nhãn placeholder gọn gàng, không vỡ layout hay gãy ảnh.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 15: Chu kỳ Trời 24h (`fq_sky_clock`) & Đèn ban đêm từ Era 1 đến Era 6 (`P8.1` → `P7.6`)
- **Mục tiêu:** Xác nhận đồng hồ trời chỉ chạy khi mở popup, đèn công trình bật/tắt đúng quy tắc trên toàn bộ Era 1–6 và không còn nút `always_day` cũ.
- **Bước thực hiện:**
  1. Mở popup lần đầu kiểm tra HUD thời điểm góc bản đồ (`map-sky-hud`); đóng popup hoàn toàn `2` phút rồi mở lại để chắc đồng hồ trời không nhảy vọt theo giờ hệ thống; kiểm tra `SettingsModal` xác nhận không còn mục `always_day` hay nút `sky-mode-toggle-btn`.
  2. Chuyển qua các pha `Morning → Afternoon → Dusk → Evening → Night → Dawn` (qua DevTools Preview hoặc chạy thực):
     - **Era 1–3:** Lửa/Đèn Stone (`Lửa trại`, `Kho` tối, `Nhà ở` chỉ sáng khi có dân), Bronze (`8` nhà: `2` chậu lửa `Điện Hội Đồng`, `Lò Gốm`, `Xưởng Đúc`, `Edubba`, `Nhà Sân Trong` sáng; `Bia Đá` tối), Iron (`5` sáng: `Lò luyện sắt`, `Lò rèn sắt`, `Nhà Assyria` có dân, `Thư viện bảng đất sét`, `Cổng cung điện`; `5` tối).
     - **Era 4 (`CLASSICAL`):** đúng **`5` sáng** (`Đỉnh đồng đốt lửa`, `Hải đăng Pharos` quầng sáng rộng, `Xưởng gốm gạch La Mã`, `Nhà ở tập thể La Mã` có dân, `Viện nguyên lão` `2` chậu lửa) và **`7` tối** (`Kho thóc La Mã`, `Thư viện`, `Cột chiến thắng`, `Cầu máng La Mã`, `Bazilica`, `Đấu trường`, `Học viện và nhà tập`).
     - **Era 5 (`MEDIEVAL`) & Era 6 (`RENAISSANCE`):** kiểm tra `line_keep` (`evening+` torch), `line_printing_press` (`dusk+` lamp) và `line_observatory` (`evening+` lamp) sáng đúng vị trí, không phát sáng khi đang đặt mới (`place` trong hàng rào gỗ) hoặc khi `0` dân đối với Dwelling.
  3. Kiểm tra `FocusSceneArea` nền bầu trời đồng bộ theo pha, chip HUD vẫn tương phản rõ và **Coins / XP / Thời gian job không đổi 1 xu** giữa ngày và đêm.
- **Kỳ vọng:**
  - `fq_sky_clock` chỉ tiến khi popup mở; mở 2 popup không nhân đôi tốc độ.
  - Toàn bộ quy tắc sáng/tối Era 1–6 hoạt động chính xác như mô tả trên; công trình đang thi công không phát sáng.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 16: Migration `v13 → v14` (`fq_civilization v8 → v9`) & Dữ liệu cũ trước `P6.12`
- **Mục tiêu:** Bảo đảm người chơi nâng cấp từ save phiên bản cũ (`v13 / civ v8` hoặc cũ hơn) không bị mất công trình, dân, Đường ray, Inventory hay lịch sử tuyển.
- **Bước thực hiện:**
  1. Bơm vào `chrome.storage.local` một save mẫu ở schema `v13 / fq_civilization v8` (có sẵn `buildings`, `villagers` nhiều Era gồm `founderRole`, `paths` đã đặt có `conn`/`blocked`/`era`, `inventory[]`, `recruitedHistory`, `economy`).
  2. Reload Service Worker và mở popup.
  3. Inspect `chrome.storage.local` sau khi mở popup để xác nhận schema đã nâng cấp thành `v14` và `civilization.schemaVersion === 9`.
- **Kỳ vọng:**
  - Không crash hay văng về save trắng; `buildings`, `paths` (kèm `conn`/`blocked`/`era`), `inventory[]`, `villagers`, `founderRole`, `recruitedHistory` và `economy` bảo toàn `100%`.
  - Dân cũ nhận đầy đủ trường vòng đời `P6.12` hợp lệ (không bị nghỉ hưu oan nếu Dwelling chưa đạt ngưỡng Era mới).
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

---

## Phần 7 — Cài Đặt, Phiên Bản & Credits (`P8.9` + `P8.10`)

### Ca 17: Phiên bản `SettingsModal` khớp `manifest.json` (`1.0.0`)
- **Mục tiêu:** Xác nhận chân trang `SettingsModal` đọc động đúng số phiên bản extension thay vì chuỗi gán cứng lỗi thời.
- **Bước thực hiện:**
  1. Mở `public/manifest.json` (và `dist/manifest.json`) ghi nhận `"version": "1.0.0"`.
  2. Mở popup → bấm `⚙` (`settings-btn`) → kéo xuống chân `SettingsModal` (`settings-version-footer`) ở cả EN & VI.
- **Kỳ vọng:**
  - Hiện đúng `Version 1.0.0` (EN) và `Phiên bản 1.0.0` (VI), khớp `100%` với `manifest.json` và `package.json`.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 18: Credits trong Cài đặt, `attribution` nhiều dòng & Bảo vệ `<script>` / Offline (`P8.9` + `P8.10`)
- **Mục tiêu:** Kiểm tra trang Credits mới trong `SettingsModal`, đọc trường `attribution` từ `tracks.json` (cả chuỗi nhiều dòng lẫn đầu vào độc hại), giữ nguyên phát nhạc từ `MusicPlayerSheet`, và xử lý Offline sạch.
- **Bước thực hiện:**
  1. Khi có mạng bình thường: mở `SettingsModal → Credits` (`settings-credits-open-btn`) và thử bấm `Ghi công / Credits` từ chân `MusicPlayerSheet` trong khi nhạc đang phát; kiểm tra `MusicPlayerSheet` không còn khung *License & Attribution* cũ (`music-credits-section`).
  2. Kiểm tra danh sách bài nhạc: nhóm theo tác giả/giấy phép, link `https:` mở tab mới, bài `CC-BY*` / `CC-BY-SA*` có badge `Yêu cầu Ghi công` + chuỗi ghi công hiển thị xuống dòng chuẩn (`whitespace-pre-line`), bài `CC0-1.0` không hiện badge yêu cầu ghi công; nhóm *Pixel Art* hiện đủ Kenney (`CC0-1.0`) và Pixel Art gốc của Focus Quest.
  3. Test bảo mật & Fallback Offline:
     - Đổi tạm cache/response `tracks.json` trong DevTools để có 1 track chứa `attribution: "Line 1\nLine 2 <script>alert(1)</script>"` và 1 track thiếu `attribution`.
     - Xóa cache nhạc, bật **Offline** trong DevTools Network tab, mở lại `Settings → Credits`, sau đó tắt Offline và bấm `Tải lại danh sách`.
- **Kỳ vọng:**
  - Mở Credits từ `MusicPlayerSheet` không làm dừng hay tua lại bản nhạc đang phát; bấm `Quay lại` trở về màn chính `SettingsModal` gọn trong `400px` không tràn ngang.
  - Chuỗi `attribution` có `\n` xuống dòng tự nhiên; thẻ `<script>alert(1)</script>` được render thành văn bản thuần an toàn (tuyệt đối không thực thi script hay inject HTML); track thiếu `attribution` vẫn tự tạo ghi công hợp lệ không crash; mọi URL không phải `https:` bị bỏ qua an toàn.
  - Khi Offline chưa có cache: hiện thông báo chưa tải danh sách kèm liên kết kho nhạc và nút `Tải lại danh sách`; bật mạng lại và bấm nút đó tải ngay danh sách đầy đủ.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

---

## Phần 8 — Kiểm Chứng Bảo Mật, Đồng Hồ, Chặn Trang, Sleep Mode & Chống Lỗi UI (`P8.11`–`P8.13`)

> **Công cụ cần dùng thêm cho Phần 8:** Chrome DevTools **Service Worker Console** (`chrome://extensions` → liên kết `service worker`), Popup DevTools Console (kiểm ErrorBoundary), bảng chỉnh giờ/múi giờ hệ điều hành (OS Date & Time), và một tab web ngoài (ví dụ `http://localhost:5173`, `https://www.youtube.com`, `data:text/html,<h1>test</h1>`).

### Ca 19: Tạm dừng (`PAUSED`) ở Stopwatch & Countdown không cộng gian thời gian nghỉ (`AUD-006`, `AUD-007`)
- **Mục tiêu:** Đảm bảo bấm Finish khi Stopwatch đang `PAUSED` không cộng phút tạm dừng và Countdown đang `PAUSED` không thể tự hoàn thành sớm khi nhận alarm trễ.
- **Bước thực hiện:**
  1. *(Cần DevTools SW Console để rút ngắn thời gian chờ nếu không chờ thật)* Bắt đầu một phiên **Stopwatch**, tập trung `>= 5` phút (hoặc đặt `startedAt` lùi `5` phút bằng SW Console khi test nhanh), bấm **Pause** rồi chờ tiếp `>= 3` phút (hoặc đặt `pausedAt` lùi), sau đó bấm **Finish** ngay trong lúc đang `PAUSED`.
  2. Bắt đầu một phiên **Countdown `25` phút**, bấm **Pause**. Mở SW DevTools Console và kiểm tra xem alarm `COUNTDOWN_FINISH` đã được gỡ chưa; thử gọi giả lập alarm hoàn thành hoặc chờ quá mốc `targetFinishTime` ban đầu khi vẫn đang `PAUSED`.
- **Kỳ vọng:**
  - Phiên Stopwatch trả đúng số phút thực tập (`~5m`, **không** cộng `3m` lúc `PAUSED` vào Coins/XP/DailyStats).
  - Phiên Countdown đang `PAUSED` tuyệt đối không chuyển sang `COMPLETED` hay cộng thưởng; sau `5` phút tự auto-resume và chỉ hoàn thành sau khi chạy đủ thời gian còn lại.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 20: Nhảy đồng hồ OS, Lùi/Tiến giờ, Rollover Nửa Đêm & Ngủ máy / Ngủ SW (`AUD-008` + `B4` + `P8.13`)
- **Mục tiêu:** Kiểm chứng phản ứng của Countdown, Stopwatch và Pomodoro khi đồng hồ hệ thống bị lùi/tiến, qua nửa đêm `23:55 → 00:05`, hoặc laptop ngủ / Service Worker tắt lâu khi trình duyệt vẫn mở.
- **Bước thực hiện:**
  1. *(Cần chỉnh giờ OS hoặc chỉnh timestamp `fq_current_session` qua SW Console)* Đang chạy **Stopwatch `10m`**, lùi đồng hồ OS `-30` phút rồi bấm Pause/chờ `5` phút, sau đó chỉnh lại đúng giờ thực (`+30` phút) rồi Finish.
  2. Thử cho laptop Sleep thật đúng `<= 120` phút (hoặc kéo đồng hồ OS tiến `+2` giờ đúng với Stopwatch có `lastHeartbeatAt` ở mốc hiện tại, sau đó kiểm thêm `> 120` phút ở **Ca 28**) và kiểm với: (a) **Countdown `25m`**, (b) **Pomodoro `FOCUS`** đang chạy dở. Kiểm tra danh sách ngày ghi nhận khi bắt đầu lúc `23:55` và kết thúc lúc `00:05` hôm sau.
- **Kỳ vọng:**
  - Lùi rồi phục hồi đồng hồ **không** gây cộng trùng gấp đôi thời gian (`10m` vẫn giữ `~10m`, không nhảy thành `40m`) và không xuất hiện số âm trên bộ đếm.
  - Sau Sleep đúng `<= 120m` với Chrome đang mở: Countdown hoàn thành đúng `25m` (`37.5C / 125XP`); Pomodoro `FOCUS` chỉ chuyển **đúng 1 bước** sang `SHORT_BREAK` và gỡ chặn web; **Stopwatch** trong ngưỡng `<= 120m` giữ nguyên `RUNNING` và tính đủ `130m` (`10m + 120m`) khi Finish — còn khi vắng mặt **`> 120m`** (ví dụ `+121m` hay `+9h`), Stopwatch kích hoạt **Sleep Mode (`Ca 28`)** tự dừng tại `anchor + 120m` thay vì cộng vô hạn.
  - Phiên bắt đầu `23:55` và kết thúc `00:05`: toàn bộ phút tập trung, Coins/XP, chuỗi ngày và tiến độ Daily/Weekly Quest được cộng vào **ngày kết thúc (`00:05`)**.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 21: Hỏng hoặc Xóa Khóa `fq_schema_version` trên Save `v14` Đầy Đủ (`AUD-009` + `AUD-028`)
- **Mục tiêu:** Đảm bảo mọi giá trị lỗi ở `fq_schema_version` không bao giờ làm migration `v1..v8` chạy đè và xóa mất dữ liệu `v14`.
- **Bước thực hiện:**
  1. *(Cần SW DevTools Console)* Đảm bảo tài khoản đang ở save `v14` có công trình, dân làng, Đường ray, Coins, Quest và Thành tựu.
  2. Đóng popup, vào SW Console chạy: `await chrome.storage.local.set({ fq_schema_version: "corrupt" })` rồi bấm **Reload** Service Worker tại `chrome://extensions` và mở lại popup.
  3. Lặp lại với `await chrome.storage.local.remove("fq_schema_version")`, reload SW và mở popup.
- **Kỳ vọng:**
  - Popup mở bình thường không crash; chạy `await chrome.storage.local.get(null)` thấy `fq_schema_version` tự phục hồi về `14`.
  - `100%` `fq_civilization` (công trình, dân, Đường ray, kho), `fq_economy`, `fq_quests`, `fq_awards`, `fq_profiles`, và `fq_daily_stats` giữ nguyên không mất 1 trường.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 22: Bảo vệ Rollback Khi Khởi Tạo Phiên (`AUD-010`)
- **Mục tiêu:** Xác nhận luồng `START_SESSION` không để lại phiên `RUNNING` mồ côi gây softlock nếu bước phụ (alarm/DNR) lỗi giữa chừng.
- **Bước thực hiện:**
  1. Bắt đầu lần lượt Countdown, Stopwatch và Pomodoro từ Popup; kiểm tra ngay trong SW Console không có lỗi unhandled rejection và `fq_current_session.status === 'RUNNING'`.
  2. *(Kiểm tra nâng cao với SW Console)* Tạm spy/ném lỗi giả trên `chrome.alarms.create` (trong session debug SW Console) trước khi bấm **Start Focus**, sau đó khôi phục `chrome.alarms.create` và thử bấm Start lại.
- **Kỳ vọng:**
  - Khi bước tạo alarm/DNR ném lỗi, Popup báo lỗi thân thiện thay vì treo UI, `fq_current_session` trong `chrome.storage.local` được rollback sạch (`null`), nút **Start Focus** vẫn bấm lại bình thường sau khi khôi phục.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 23: Allowlist `localhost`, Không Khớp Chéo Loopback & Chống Bypass `@` / `\` (`AUD-012`, `AUD-029`, `A1`)
- **Mục tiêu:** Kiểm tra ngoại lệ `localhost` hoạt động đúng khi dev/làm việc cục bộ và mọi biến thể URL đánh lừa `@` / `\` đều bị chặn.
- **Bước thực hiện:**
  1. Khi `IDLE`, mở bảng Allowlist (`ProfileBottomSheet`), thử thêm các mẫu: `localhost`, `LocalHost` (xác nhận tự chuẩn hóa), `intranet` (không có dấu chấm, không phải `localhost`), `wikipedia.org`.
  2. Bật phiên Focus ở profile vừa chỉnh (`localhost`, `wikipedia.org`), thử mở lần lượt trong các tab:
     - `http://localhost:5173/dashboard` và `http://localhost:3000/`
     - `http://127.0.0.1:5173/` và `http://[::1]:5173/`
     - `https://localhost.evil.com/` (nếu có host giả) hoặc kiểm tra bằng rule/hosts
     - `https://www.youtube.com/@wikipedia.org`, `https://evil.com/login?next=user@wikipedia.org`, `https://evil.com\@wikipedia.org`
- **Kỳ vọng:**
  - Mẫu `localhost` được chấp nhận; các tên không dấu chấm khác như `intranet` bị từ chối với lỗi hợp lệ hóa.
  - `http://localhost:5173` và `http://localhost:3000` được **cho phép** (bỏ qua cổng); `127.0.0.1`, `[::1]`, và subdomain giả `localhost.evil.com` vẫn **bị chặn** (không khớp chéo).
  - Mọi URL giả mạo `@` hoặc `\@` (`https://www.youtube.com/@wikipedia.org`, `https://evil.com\@wikipedia.org`) đều **bị chuyển hướng sang `/blocked.html`**, tuyệt đối không lọt allowlist `wikipedia.org`.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 24: Giữ Miễn Scheme Nội Bộ & Non-HTTP (`data:`), URL Giả Mạo & Giữ Nguyên Iframe (`AUD-013`, `P8.17`)
- **Mục tiêu:** Xác nhận chính sách chặn chuẩn xác cho `http`/`https`, giữ nguyên toàn bộ scheme nội bộ/non-HTTP (bao gồm top-level `data:` do giới hạn tối thiểu `5` quyền không xin `"tabs"`), chặn URL giả mạo, và không phá vỡ nội dung nhúng `iframe` (`sub_frame`).
- **Bước thực hiện:**
  1. Thêm `wikipedia.org` vào allowlist và mở sẵn các tab: `chrome://extensions`, `about:blank`, một tab `file:///...` (hoặc trang PDF nội bộ), một tab top-level `data:text/html,<h1>DataTab</h1>`, và trang chứa `<iframe src="https://example.com">` trong trang được phép.
  2. Bắt đầu phiên Focus `RUNNING`, kiểm tra các tab nội bộ và `data:` có bị chạm hay chuyển hướng không; thử mở `https://www.youtube.com/?ref=chromewebstore.google.com` và `https://www.youtube.com/blocked.html`.
  3. Bấm **Pause** (hoặc chờ sang **Short Break** / **Give Up**) và kiểm tra lại trang web thường.
- **Kỳ vọng:**
  - Mọi scheme nội bộ và non-HTTP (`chrome://`, `chrome-extension://`, `about:`, `edge://`, `file:`, `view-source:`, `devtools:`, `chrome-search:`, `blob:`, `data:`) giữ nguyên `100%` ở mọi trạng thái — extension không xin quyền `"tabs"` nên không đọc/chuyển hướng tab ngoài phạm vi `http://*/*` và `https://*/*`.
  - Hai URL giả mạo `?ref=chromewebstore.google.com` và `/blocked.html` vẫn **bị chặn**; `iframe` (`sub_frame`) nhúng trên trang allowlisted không bị chặn bởi DNR.
  - Ở `PAUSED`, `SHORT_BREAK`, `LONG_BREAK`, và `IDLE`, mọi web ngoài đều không bị chặn.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `P8.17` đã gỡ bỏ đoạn code chuyển hướng `data:` không chạy được trên Chromium thật (do không có quyền `"tabs"`); giữ nguyên `5` quyền `public/manifest.json`.

### Ca 25: Pomodoro `FOCUS` Hết Hạn Khi SW Thức Dậy Vào Thẳng `SHORT_BREAK` (`AUD-014`)
- **Mục tiêu:** Xác nhận khi khoảng `FOCUS` của Pomodoro đã trôi qua trong lúc SW ngủ, việc đánh thức SW / mở popup không vô tình redirect tab của người dùng trước khi vào Break.
- **Bước thực hiện:**
  1. Bắt đầu **Pomodoro** với allowlist hạn chế, mở sẵn một tab bị chặn (ví dụ `https://www.youtube.com`) ở nền (hoặc mở sau khi Pause → chỉnh timestamp trong SW Console).
  2. *(Dùng SW Console)* Đặt `targetFinishTime` của phiên Pomodoro `FOCUS` đang chạy lùi về quá khứ (`Date.now() - 5000`), sau đó bấm mở Popup (hoặc kích hoạt `reconcileActiveSession` khi SW thức dậy).
- **Kỳ vọng:**
  - Hệ thống chuyển thẳng sang `SHORT_BREAK`, gỡ toàn bộ quy tắc DNR và **không** redirect tab `https://www.youtube.com` sang `blocked.html`.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 26: Chịu Lỗi Dữ Liệu Bất Thường (`NaN` / `Infinity` / `<= 0`) Trong Thưởng Phiên (`AUD-016`)
- **Mục tiêu:** Xác nhận Popup và Service Worker không bao giờ hiển thị `NaN`, `Infinity` hay tự nhảy lên trần `×2.5` nếu bản ghi phiên tạm bị sai lệch kiểu/giá trị.
- **Bước thực hiện:**
  1. *(Cần SW DevTools Console)* Khi đang có phiên tạm hoặc kiểm tra màn tổng kết / preview, thử kiểm trên một bản sao test hoặc bơm `lockedMultiplier: -1` / `targetMinutes: 0` tạm thời vào `fq_current_session` rồi mở Popup. *(Khôi phục save sạch sau bước này).*
- **Kỳ vọng:**
  - Giao diện `TimerView` và `RewardHelpModal` không hiển thị `NaN` hay `Infinity`; hệ số mặc định rơi về `×1.0` an toàn (không nhảy `×2.5`), và SW không cộng `NaN` làm hỏng số dư `fq_economy.focusCoins`.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 27: Hồi Quy `senderGuard` — Luồng Popup / Offscreen / `blocked.html` & Chặn Trang Web Ngoài (`AUD-003`)
- **Mục tiêu:** Xác nhận bộ lọc nguồn gửi `isTrustedExtensionSender` không làm hỏng bất kỳ tương tác hợp lệ nào của người dùng đồng thời chặn message từ nguồn ngoài extension.
- **Bước thực hiện:**
  1. Thực hiện đầy đủ chu trình từ Popup: Start phiên Focus → mở `MusicPlayerSheet` bấm **Play / Pause / Next / Chỉnh âm lượng** (xác nhận nhạc Lofi phát thật từ Offscreen Document) → Pause / Resume / Give Up hoặc Finish phiên.
  2. Truy cập một trang web bị chặn để điều hướng tới `blocked.html`, rồi bấm nút **Quay lại / Return** (và nút mở cài đặt/quay về nếu có) trên `blocked.html`.
  3. Mở **DevTools Console** trên một trang web bất kỳ (`https://example.com`), thử kiểm tra sự tồn tại / gửi message tới ID extension (`chrome.runtime?.sendMessage?.('<extension-id>', { action: 'GET_SESSION_STATE' })`).
- **Kỳ vọng:**
  - Phát/dừng/chuyển bài nhạc trong Offscreen Document, điều khiển Start/Pause/End từ Popup và thao tác trên `blocked.html` hoạt động `100%` trơn tru, `0` lỗi `UNAUTHORIZED_SENDER` ở SW Console.
  - Extension không chấp nhận thông điệp điều khiển phiên/nhạc từ tab web ngoài không phải nguồn `chrome-extension://<id>`.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 28: Stopwatch "Sleep Mode" — Dung Sai 120 Phút, Tự Pause + Banner EN/VI (`P8.13`, `AUD-031`)
- **Mục tiêu:** Xác nhận Stopwatch cho phép làm việc liên tục hoặc rời máy `<= 120` phút mà không hiện thông báo thừa, nhưng tự động chuyển sang `PAUSED` (`SLEEP_GAP`) khi vắng mặt `> 120` phút, giữ nguyên trạng thái qua đóng/mở popup và hỗ trợ Tiếp tục hoặc Kết thúc ngay.
- **Bước thực hiện:**
  1. Bắt đầu phiên **Stopwatch** với một allowlist hạn chế (ví dụ `wikipedia.org`). Mở **SW DevTools Console** xác nhận có alarm `FQ_ALARM_HEARTBEAT` (`periodInMinutes: 1`).
  2. *(Kiểm nhanh qua SW Console hoặc Sleep thật)* Chỉnh `startedAt` và `lastHeartbeatAt` lùi `90` phút (`<= 120m`) trong `fq_current_session`, đóng mở Popup hoặc gọi heartbeat: xác nhận phiên vẫn `RUNNING`, DNR vẫn chặn trang ngoài, **không** hiện banner `stopwatch-sleep-pause-banner`.
  3. Chỉnh `lastHeartbeatAt` & `lastCheckpointAt` lùi `121` phút (hoặc `540` phút = 9h ngủ qua đêm) rồi mở Popup (hoặc đợi alarm `FQ_ALARM_HEARTBEAT` kế tiếp):
     - Kiểm tra UI Stopwatch (cả EN & VI), tab bị chặn (`https://www.youtube.com`), và đóng Popup rồi mở lại sau `10` phút.
     - Kiểm tra mở `RewardHelpModal` (`?`) Mục 5 đọc quy tắc `120` phút ở EN & VI.
     - Thử cả 2 nhánh hành động từ banner: **(a)** bấm **Tiếp tục tập trung (`Resume`)**, kiểm tra DNR bật lại và `pauseCount` không bị tăng oan; **(b)** ở lượt test thứ 2, bấm **Kết thúc ngay (`Finish`)** trực tiếp từ banner và kiểm tra Coins/XP/DailyStats/Quests/Civilization.
- **Kỳ vọng:**
  - Ngưỡng `<= 120m` (kể cả vừa khớp `120m` hoặc ngồi học liên tục `3h` với heartbeat `1m`) không kích hoạt Sleep Mode và giữ nguyên thưởng tuyến tính (`×2.5` từ `180m+`).
  - Vượt `120m` (`121m` / `9h`): phiên tự chuyển `PAUSED` (`autoPause.reason = 'SLEEP_GAP'`), đồng hồ đóng băng ở mức đã cộng dung sai (`+120m`), **không** hiện banner đếm ngược `5` phút auto-resume, DNR tắt ngay (`https://www.youtube.com` mở lại được), đóng/mở popup vẫn giữ nguyên banner `SLEEP_GAP`.
  - Khi bấm **Kết thúc ngay**, Coins/XP, `DailyStats`, `Quests` và `Civilization` chỉ nhận đúng số phút trước khi Sleep dừng (tối đa `+120m` dung sai, tuyệt đối không tính `9h` ngủ vào thưởng hay tiến độ).
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 29: `ErrorBoundary` Cô Lập Lỗi Tab Bản Đồ & Dự Phòng Toàn Popup (`P8.13`, `AUD-030`)
- **Mục tiêu:** Xác nhận khi một component bên trong tab Bản đồ (`CivilizationScreen`) hoặc cấp gốc `<App />` gặp ngoại lệ render bất ngờ, `ErrorBoundary` hiển thị khung lỗi EN/VI thân thiện thay vì trắng trang, đồng thời giữ `Header` và `Navbar` vẫn bấm chuyển tab được khi lỗi xảy ra ở Bản đồ.
- **Bước thực hiện:**
  1. *(Có thể thử trên bản `npm run dev` hoặc giả lập lỗi component trong DevTools/test branch)* Gây lỗi render thử trong một component con của `CivilizationScreen` khi đang ở tab Bản đồ.
  2. Kiểm tra khung fallback `error-boundary-section` hiện đúng tiếng Anh / tiếng Việt theo ngôn ngữ đang chọn, bấm các tab `Focus` / `Quests` / `Stats` trên `Navbar` và nút `Cài đặt` / `?` trên `Header`, sau đó bấm nút **Thử tải lại mục này** (`error-boundary-reset-section`).
  3. Kiểm tra cấp gốc `<ErrorBoundary scope="app">` ở `src/main.tsx` hiển thị `error-boundary-app` kèm nút **Tải lại giao diện** (`error-boundary-reset-app`).
- **Kỳ vọng:**
  - Không bị trắng popup khi lỗi xảy ra; `Header` và `Navbar` vẫn hoạt động bình thường để chuyển sang tab khác khi `CivilizationScreen` lỗi.
  - Nút khôi phục/tải lại đưa giao diện hoạt động bình thường trở lại khi nguyên nhân lỗi đã hết, không ghi đè dữ liệu storage và không mở liên kết ngoài.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

---

## Phần 9 — Hướng Dẫn Tương Tác (`P8.14` — Phương án A)

### Ca 30: Luồng Tân Thủ Hoàn Chỉnh từ Save Trắng (`5m` Focus → `Campfire 6C` → `Standing Stone 25m` / `Rock Shelter 50m` → `Lv.1→2 = 7C`)
- **Mục tiêu:** Xác nhận luồng Guided Tutorial 19 bước tự mở trên profile trắng, khớp 100% giá, bonus Founder/công trình đang bật và yêu cầu thật của Phương án A, và tuyệt đối không tặng Coin/XP/công trình miễn phí.
- **Bước thực hiện:**
  1. Cài bản build sạch trên một Chrome profile mới (`0` Coins, `0` XP, `0` phút Focus, `0` công trình) và mở popup. (Hoặc dùng SW Console xóa sạch storage rồi mở lại).
  2. Đi qua **Phần 1** (`c1_welcome` → `c1_header_stats` → `c1_shop_preview` → `c1_nav_focus`) bằng nút Tiếp và bấm thẻ **Focus** ở thanh đáy; kiểm tra nếu chọn Vai trò Nhà sáng lập (`FounderPickerModal`) thì overlay tự nhường trước rồi mới hiện.
  3. Tại **Phần 2 (`c2_focus_setup`)**, xác nhận bộ chọn thời gian gợi ý sẵn **`00:05`** (`Countdown`): **`+7.5 Coins, +25 XP`** nếu không có CoinBonus, hoặc **`+7.88 Coins (+5%), +25 XP`** nếu vừa chọn Crafter Founder `+5%` (vẫn bấm `+`/`-` đổi thử được); đi qua `c2_active_profiles` (`6/19`), bấm **Start Focus**, kiểm tra bước running (`c2_running_overview`), hoàn thành phiên `5` phút (hoặc tua test nhanh ở SW Console trên profile QA) rồi bấm **Exit & Return to Map** (`c2_finish_session` → `c2_map_coins`) để xác nhận ví có đúng **`7.5`** hoặc **`7.88 Coins`**.
  4. Sang **Phần 3**: mở **Mua Công Trình** (`c3_reopen_shop`), mua **Lửa trại / Campfire** (`6 Coins`, `0s` xây, còn lại **`1.5`** hoặc **`1.88 Coins`** tùy bonus), bấm **Đặt ngay!** hoặc mở **Xây dựng** (`HorizontalBuildBar`), chọn Lửa trại, chạm một ô cỏ trống và bấm **Xác nhận** (`c3_buy_campfire` → `c3_repeat_loop`).
  5. Kiểm tra **`c3_next_goals`** nêu đúng **Đá dựng (`25` phút Focus)** và **Hang đá (`50` phút Focus)**; chạm lại **Lửa trại** vừa đặt trên bản đồ (`c3_select_campfire` → `c3_building_actions` → `c3_upgrade_cost`), xác nhận bước 17 ghi đúng chi phí nâng cấp **`Lv.1 → Lv.2 = 7 Coins`**.
  6. Đi hết **Phần 4** (`c4_quests` → `c4_awards_settings` → **Hoàn tất**). Đóng mở lại popup và xác nhận tutorial không tự mở lại (`fq_tutorial.status === 'done'`).
- **Kỳ vọng:**
  - Spotlight khoét đúng vùng bấm (`pointer-events` lọt xuống nút thật bên dưới), thẻ tooltip luôn gọn trong khung `400×600` không che mất mục tiêu và không tràn ngang.
  - Không phát sinh Coin/XP/nhà miễn phí trước hoặc trong tutorial; toàn bộ số liệu (`7.5C` hoặc `7.88C +5%`, `6C`, `0s`, `25m`, `50m`, `7C`) khớp 100% UI thật.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 31: Give Up Giữa Phiên Khi Đang Học Tutorial & Edge Case Thiếu Coin (Stopwatch ngắn / Tiêu bớt Coin)
- **Mục tiêu:** Xác nhận khi người chơi bấm **Bỏ qua / Give Up** giữa phiên Focus đầu tiên, hoàn thành phiên Stopwatch `5m` chỉ nhận `5C (< 6C)`, hoặc tiêu Coin ở Shop xuống `< 6C`, tutorial đều tự lùi an toàn về `c2_focus_setup` với thông báo rõ ràng, tuyệt đối không softlock.
- **Bước thực hiện:**
  1. Ở bước `c2_running_overview` hoặc `c2_finish_session` trong lúc phiên Focus đang chạy, bấm **Give Up / Bỏ cuộc** và xác nhận kết thúc sớm (`0 Coins / 0 XP`).
  2. Thử chạy một phiên **Stopwatch `5m`** (`5 Coins < 6 Coins`) rồi thoát tổng kết về Bản đồ, hoặc quay về Bản đồ ở bước `c3_reopen_shop` / `c3_buy_campfire` rồi tiêu bớt Coin xuống `< 6 Coins` trong ví.
- **Kỳ vọng:**
  - Sau Give Up: tutorial lùi đúng về `c2_focus_setup` (`retryReason = 'give_up'`) kèm nội dung `bodyGiveUpRetry` nhắc phiên vừa rồi chưa nhận Coin và gợi ý chọn thời lượng vừa sức để thử lại; không kẹt ở `c2_running_overview`.
  - Khi `< 6 Coins` và chưa có Lửa trại (từ Stopwatch `5m` hoặc tiêu bớt Coin): tutorial tự lùi về `c2_focus_setup` (`retryReason = 'insufficient_coins'`), chuyển sang tab Focus, đóng Shop đang mở, và hiển thị số dư hiện tại + phần thiếu + thời lượng Focus gợi ý để đủ mua `6 Coins`.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 32: Để Sau (`Later` / Resume), Bỏ Qua (`Skip` + Confirm), Xem Lại (`Replay`) & Không Có Nút Reset Data
- **Mục tiêu:** Kiểm tra đầy đủ cơ chế tạm ẩn, bỏ qua có xác nhận, mở lại từ Cài đặt, và đảm bảo không có nút xóa toàn bộ dữ liệu.
- **Bước thực hiện:**
  1. Khi tutorial đang mở, bấm **Để sau (`Later`)**, đóng mở lại popup và kiểm tra tutorial không tự bung lại; sau đó mở **Cài đặt (`SettingsModal`)**.
  2. Kiểm tra mục **Hướng dẫn tương tác (`settings-tutorial-section`)**: xác nhận có nút **Tiếp tục hướng dẫn (`Resume`)** và **Xem lại hướng dẫn (`Replay`)**, đồng thời kiểm tra kỹ **không có bất kỳ nút Reset / Xóa toàn bộ dữ liệu nào**.
  3. Bấm **Xem lại (`Replay`)** khi đang ở save đã chơi sẵn, rồi bấm **Bỏ qua (`Skip`)** trên tooltip (hoặc nhấn `Esc`) để kiểm tra khung xác nhận 2 bước trước khi đặt `status = 'skipped'`. Thử bấm **Xem lại** một lần nữa và đi tới bước `c3_buy_campfire` / `c3_select_campfire` để xác nhận chế độ Replay cho phép bấm Tiếp qua mượt mà ngay cả khi đã/chưa đặt Lửa trại.
- **Kỳ vọng:**
  - Nút `Later` giữ tiến độ bước hiện tại và mở lại đúng bước đó khi bấm `Resume` trong Cài đặt.
  - Tài khoản cũ đang có công trình/Coins sẵn khi mở extension không tự bật tutorial (`auto done`), nhưng bấm `Replay` luôn chạy mượt và không mất dữ liệu chơi thật.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 33: Đổi Ngôn Ngữ EN/VI Trực Tiếp & Đồng Bộ Offline / Mở Lại Popup
- **Mục tiêu:** Đảm bảo 100% chuỗi hướng dẫn đổi ngữ tức thì giữa EN và VI không vỡ layout `400×600`, và trạng thái bước hiện tại bền vững qua đóng/mở popup offline.
- **Bước thực hiện:**
  1. Mở Cài đặt khi tutorial đang tạm dừng hoặc đang chạy, chuyển đổi qua lại **English ↔ Tiếng Việt**, bật lại **Hướng dẫn** và đi qua vài bước (đặc biệt bước `c2_focus_setup`, `c3_buy_campfire`, `c3_next_goals`, `c3_upgrade_cost`).
  2. Ở một bước bất kỳ (ví dụ `c2_map_coins` hoặc `c3_repeat_loop`), tắt mạng (Offline), đóng hẳn popup rồi mở lại sau vài giây.
- **Kỳ vọng:**
  - Cả EN & VI hiển thị chuẩn dấu, đúng thuật ngữ thật trên UI (`Purchase Buildings`/`Mua Công Trình`, `Campfire`/`Lửa trại`, `Standing Stone`/`Đá dựng`, `Rock Shelter`/`Hang đá`), không cắt chữ hay lệch mũi tên spotlight.
  - Popup mở lại khi offline vẫn khôi phục chính xác bước đang dở từ `chrome.storage.local` (`fq_tutorial`).
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

---

## Phần 10 — Hoàn Thiện Tutorial (`19` Bước) & Chế Độ Giao Diện (`P8.15`)

### Ca 34: Tự Cuộn Vào Vùng Nhìn, Né Spotlight & Khóa Cứng `7` Bước Bắt Buộc (`P8.15` + `P8.15-FIX`)
- **Mục tiêu:** Xác nhận khi phần tử mục tiêu nằm ngoài khung nhìn (hoặc có danh sách dài như Shop / Quests / Build Bar), tutorial tự cuộn vào vùng thấy được và thẻ hướng dẫn không che đè spotlight; đồng thời các bước bắt buộc khóa cứng nút `Tiếp / Next` tới khi người chơi thao tác thật.
- **Bước thực hiện:**
  1. Ở bước `3/19` (`c1_shop_preview`), thử bấm **Next / Tiếp** khi chưa mở Cửa hàng, rồi bấm nút **Purchase Buildings / Mua Công Trình** thật và đóng Cửa hàng lại.
  2. Ở bước `4/19` (`c1_nav_focus`), thử bấm **Next / Tiếp** trước khi bấm tab **Focus** ở `Navbar`.
  3. Mở Shop / Quests có vùng cuộn dọc khi đang đi các bước spotlight phần tử nằm thấp hoặc cao trong khung `400×600`, quan sát chuyển động tự cuộn và vị trí thẻ hướng dẫn.
  4. Ở bước `9/19` (`c2_finish_session`) khi phiên Countdown/Stopwatch đang chạy (`RUNNING` hoặc `PAUSED`, cả onboarding lẫn Replay), kiểm tra nút **Next / Tiếp** và đóng mở lại popup.
- **Kỳ vọng:**
  - Tại `c1_shop_preview`, nút `Tiếp` hiển thị mờ (`disabled`) kèm dòng gợi ý thao tác thật; ngay khi mở Shop nút `Tiếp` mở khóa, và khi đóng Shop tự chuyển sang `c1_nav_focus`.
  - Tại `c2_finish_session`, khi phiên còn `RUNNING`/`PAUSED` (kể cả sau khi đóng/mở lại popup hoặc trong chế độ **Replay**), nút `Tiếp` bị khóa cứng (`disabled` + `aria-disabled="true"`) kèm gợi ý `finishSessionHint`; ngay khi phiên đạt `COMPLETED`, nút `Tiếp` mở khóa (bấm `Tiếp` hoặc `Exit & Return to Map` đều thoát tổng kết và sang `c2_map_coins`).
  - Tất cả `7` bước bắt buộc (`c1_shop_preview`, `c1_nav_focus`, `c2_start_focus`, `c2_finish_session`, `c3_reopen_shop`, `c3_buy_campfire`, `c3_select_campfire`) đều khóa `Next` tới khi thao tác xong; phần tử mục tiêu luôn tự cuộn vào vùng nhìn và thẻ hướng dẫn nằm trên/dưới rõ ràng, không đè lên viền sáng spotlight.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 35: Bước `6/19` Hồ Sơ Tập Trung (`c2_active_profiles`) & Tương Tác `ProfileBottomSheet` (`P8.15` Phần A2)
- **Mục tiêu:** Xác nhận bước `6/19` (`c2_active_profiles`, ngay trước `c2_start_focus`) tự mở `ProfileBottomSheet` thu gọn `390px` vừa khít khung `400×600`, cho phép bấm trực tiếp trên sheet mà không bị màn tối chặn, và không mở lặp nếu người dùng tự đóng `X`.
- **Bước thực hiện:**
  1. Từ bước `5/19` (`c2_focus_setup`), bấm **Tiếp / Next** sang bước `6/19` (`c2_active_profiles`).
  2. Thử cuộn bên trong `ProfileBottomSheet`, bấm chuyển hoặc tạo thử profile / xem allowlist, rồi bấm nút **X** đóng `ProfileBottomSheet`.
  3. Quan sát spotlight fallback sang nút **Edit Profiles / Sửa Hồ Sơ** trên `TimerView`, sau đó bấm **Next / Tiếp** sang `7/19` (`c2_start_focus`).
- **Kỳ vọng:**
  - `ProfileBottomSheet` cao tối đa `390px` nằm dưới, thẻ hướng dẫn nằm hoàn toàn phía trên không che nút `X` đóng sheet; bấm mọi nút trong `ProfileBottomSheet` hoạt động bình thường.
  - Khi bấm `X` đóng sheet, tutorial không bật mở lại vòng lặp mà chuyển spotlight sang `focus-edit-profiles-btn`; bấm `Back` / `Next` / `Later` / `Skip` đóng sheet gọn gàng.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 36: Chế Độ Giao Diện `Theo Hệ Thống | Sáng | Tối` Trên Popup & `blocked.html` (`P8.15` Phần B)
- **Mục tiêu:** Xác nhận chọn giao diện hoạt động tức thì trên Popup, không nháy sáng/tối khi mở mới (MV3 CSP), đồng bộ live sang trang chặn `blocked.html`, và giữ nguyên hoàn toàn màu bản đồ & chu kỳ ngày/đêm `skyClock`.
- **Bước thực hiện:**
  1. Mở **Cài đặt (`SettingsModal`)** → mục **Giao diện (`Theme`)**, kiểm tra mặc định là **Theo hệ thống (`System`)**; thử chuyển giữa **Sáng (`Light`)**, **Tối (`Dark`)**, rồi đóng mở lại popup nhiều lần.
  2. Đặt chế độ **Theo hệ thống (`System`)**, rồi đổi theme Sáng/Tối ở hệ điều hành Windows/Chrome khi Popup hoặc `blocked.html` đang mở.
  3. Bắt đầu 1 phiên Focus ở chế độ **Tối (`Dark`)** rồi truy cập 1 trang bị chặn để kiểm tra `blocked.html`; đổi chế độ trong Popup khi `blocked.html` đang mở; cuối cùng mở tab **Bản đồ** & khung **Cảnh Focus**.
- **Kỳ vọng:**
  - Không có chớp nháy trắng khi mở Popup/trang chặn ở chế độ Tối (`assets/theme-init.js` chạy đồng bộ trước mount, 0 lỗi CSP trên DevTools Console).
  - `blocked.html` hiển thị nền/chữ tương phản rõ ràng ở cả Sáng và Tối, cập nhật trực tiếp theo `chrome.storage.onChanged` lẫn `matchMedia` hệ điều hành.
  - Bảng màu pixel art bản đồ và bầu trời Ngày/Đêm (`FocusSceneArea` + `skyClock`) giữ nguyên tự nhiên, không bị biến màu theo UI Sáng/Tối.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 37: Chống Softlock Khác Biệt Coin, Bản Đồ Đầy & Khớp Thưởng Động `+5%` (`P8.15-FIX`)
- **Mục tiêu:** Xác nhận lỗi thực tế Chrome QA (`03:53` Countdown cho phép bấm Next và `7.88 Coin (+5%), 25 XP` lệch văn bản `7.5 Coin`) đã được xử lý triệt để, đồng thời bản đồ đầy `0` ô trống không chặn kẹt bước đặt Lửa trại.
- **Bước thực hiện:**
  1. Từ save mới chọn **Crafter Founder (`+5%`)**, tới bước `c2_focus_setup` và `c3_buy_campfire` (với `7.88 Coins`), đối chiếu số Coin/bonus/số dư còn lại (`1.88 Coins`) trên TutorialOverlay với `TimerView`, Outcome, và Header.
  2. Bắt đầu Countdown `5m`, khi đồng hồ đang đếm ngược (ví dụ `03:53`), thử bấm Next ở bước `9/19` (`c2_finish_session`) và lặp lại trong chế độ **Replay** từ `SettingsModal`.
  3. Trên save test có bản đồ phủ kín toàn bộ `64/64` ô, có `1` Lửa trại trong Inventory và ở `c3_buy_campfire` / `c3_select_campfire`: xác nhận thẻ chuyển sang thông báo không còn ô trống (`map_full_no_space`) và cho phép bấm `Tiếp`.
- **Kỳ vọng:**
  - Mọi con số tutorial khớp 100% thưởng thực tế (`+7.88 Coins (+5%), +25 XP`, dư `1.88 Coins`); nút `Next` bị vô hiệu hoàn toàn khi phiên đang chạy `03:53` cả ở onboarding lẫn Replay; tình huống hết chỗ trên bản đồ không gây kẹt luồng.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

---

## Phần 11 — Tương Tác Bản Đồ & Khóa Điều Kiện Bắt Buộc Tutorial (`P8.16`)

### Ca 38: Chọn Công Trình Theo 3 Tầng Hit-Test (`_c0.._c3`, Footprint `2×2`/`3×3`, Vùng Chạm `44×44 px` Theo Zoom)
- **Mục tiêu:** Xác nhận chọn công trình trên bản đồ hoạt động ổn định với công trình đang xây (`_c0.._c3`), vùng trong suốt bên trong footprint, bản đồ zoom xa/gần (`50%`, `75%`, `100%`, `112.5%`, `150%`), lỗ spotlight `c3_select_campfire`, đồng thời không phá chế độ Build / Path / Expansion và kéo bản đồ (`Pan > 4px`).
- **Bước thực hiện:**
  1. Đặt 1 công trình đang xây có thời gian hoàn thành > 0 (ví dụ *Khu dân cư* `3×3`, trạng thái `ACTIVE` khung `_c0`), rồi bấm vào phần khoảng trống cỏ nằm giữa khung giàn giáo và các góc footprint.
  2. Đặt 1 công trình `1×1` (*Lửa trại*) cạnh hoặc phía trước 1 công trình `2×2`/`3×3`:
     - Bấm vào mái nhô lên (`overflowTop`) có pixel đục của công trình phía trước khi chồng lên footprint công trình sau.
     - Bấm vào bóng đổ `'S'` ngoài footprint hoặc vùng rìa mở rộng `44×44 px` ở các mức zoom `50%`, `75%`, `100%`, `112.5%`, `150%`.
  3. Khi Tutorial đang ở bước `15/19` (`c3_select_campfire`), bấm sát mép trong của khung spotlight vàng quanh *Lửa trại*.
  4. Mở lần lượt **Build Bar** (có item đang chọn), **Path Tool**, và **Expansion Mode** rồi bấm đè lên công trình; ngoài ra nhấn giữ trên công trình và kéo `> 4px`.
- **Kỳ vọng:**
  - Khung thi công `_c0.._c3` và vùng rìa/trong suốt trong footprint chọn đúng công trình để mở `BuildingDetailsModal`; pixel đục tầng Y-sort trên luôn thắng footprint tầng dưới.
  - Ở mọi mức zoom, vùng chạm tối thiểu `44×44 px` ngoài màn hình hoạt động mượt nhưng không cướp ô footprint của công trình kề bên; mọi điểm bên trong lỗ spotlight `c3_select_campfire` đều mở chi tiết Lửa trại.
  - Chế độ Build / Path / Expansion xuyên click bình thường xuống lưới (`pointer-events-none`); kéo chuột `> 4px` trên công trình thực hiện Pan bản đồ và không mở nhầm modal.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 39: Whitelist Khóa `Next` Tại 7 Bước Bắt Buộc & Lùi Tức Thì Khi Give Up Ngay Trên Màn Kết Quả (`ABANDONED`)
- **Mục tiêu:** Xác nhận mọi bước bắt buộc (`requiresInteraction = true`) khóa cứng `Next` theo whitelist tới khi điều kiện thành công đạt thật (kể cả Replay), không hiển thị nhầm chữ `"Finish your active session"` khi không có phiên chạy, và khi **Give Up** giữa phiên ở `8/19` hoặc `9/19` thì tutorial lùi NGAY về `c2_focus_setup` trước khi bấm Thoát.
- **Bước thực hiện:**
  1. Ở bước `7/19` (`c2_start_focus`, kiểm tra cả onboarding lẫn **Replay** từ Cài đặt): kiểm tra trạng thái nút `Next` trước khi bấm *Start Focus Session*, và thử đóng/mở bằng `Skip` hoặc `Later`.
  2. Bắt đầu 1 phiên Focus, đi qua `8/19` (`c2_running_overview`) sang `9/19` (`c2_finish_session`) rồi bấm **Give Up / Bỏ cuộc** và xác nhận dừng phiên để hiện **màn kết quả 0 Coin (`ABANDONED`)** (chưa bấm Exit).
  3. Quan sát ngay thẻ Tutorial đang hiện trên màn kết quả `ABANDONED`: kiểm tra số bước, vị trí spotlight, trạng thái `Next`, nội dung văn bản, và bấm thử cả nút phụ **Thoát / Exit** trên tooltip lẫn nút **Exit** thật của màn kết quả.
  4. Kiểm tra lại luồng chuẩn: chạy hết phiên thật đạt `COMPLETED` ở `9/19` → xác nhận `Next` mở khóa và bấm **Exit & Return to Map** → kiểm tra bước chuyển sạch sang `10/19` (`c2_map_coins`) rồi `RESET_SESSION` về `null`.
- **Kỳ vọng:**
  - Tại `7/19` (`c2_start_focus`), nút `Next` bị khóa (`disabled`) cả ở onboarding và Replay cho tới khi phiên chuyển `RUNNING` (tự sang `c2_running_overview`); nếu không muốn chạy phiên khi đang Replay có thể thoát bằng `Later` / `Skip`.
  - Ngay khi phiên sang `ABANDONED` (vẫn đang đứng trên màn kết quả, chưa bấm Exit): tutorial **không** ở lại bước `9/19` và **không** hiện câu `"Finish your active session"`, mà lùi ngay về `5/19` (`c2_focus_setup`, `retryReason = 'give_up'`), khóa `Next`, spotlight nút Exit của màn kết quả với thông báo phiên chưa nhận Coin + nút phụ **Thoát / Exit** thoát về chọn lại thời gian gọn gàng.
  - Khi đạt `COMPLETED` ở `9/19`, bấm `Exit & Return to Map` hoặc `Next` đều tiến đúng sang `10/19` (`c2_map_coins`) rồi reset phiên về rỗng.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

---

## Ghi Nhận Vòng QA Tự Động Lần 1 (`P9.1` Playwright/Chromium → Đã xử lý ở `P8.17`)

- **Kết quả tổng quan `P9.1` (`58` mục):** `48 PASS` / `0 FAIL` / `2 BLOCKED` / `8 NEEDS-OWNER` (`0` lỗi `S0/S1`).
- **Đã xử lý ở `P8.17`:**
  1. **`QA-001` (`S2`):** `PathBitmapCanvas` không còn gửi request `assets/sprites/paths/path_{bronze,iron,classical,medieval,renaissance}_packed.png` khi chưa có PNG thật (`hasAuthoredSheet: false` → `0` `ERR_FILE_NOT_FOUND`, `0` `console.error`), giữ nguyên hình đường thủ tục + thêm cổng kiểm tra asset `dist/` trong `__tests__/integration/spriteAssetsDistP817.test.ts`.
  2. **`QA-002` (`S3`):** `tabs.onUpdated` kiểm tra trạng thái chặn đang hoạt động trước khi tra profile và xử lý an toàn `NO_PROFILES_IN_STORAGE` (`0` ngoại lệ, tối đa `1` cảnh báo/SW) qua `src/background/tabUpdateWatcher.ts`.
  3. **`Ca 24` (`BLOCKED` vì giới hạn quyền Chromium):** Đã chuẩn hóa theo thiết kế `5` quyền `public/manifest.json` (không xin `"tabs"`): top-level `data:` nằm ngoài phạm vi chặn `http://*/*` & `https://*/*`.
  4. **Đã xác minh sạch (`0` lỗi app):** `fq_build_draft.era === "IRON_AGE"` ở Ca 12 là do save giả lập của bộ test QA bơm vào `chrome.storage.local`; `RewardHelpModal` & `TimerView` sạch `100%` gợi ý Casual ở cả EN & VI.

---

## Phần 12 — Kiểm Thử Bản Beta (`P8.18`: Trần Era, Backup/Restore, ID Ổn Định, Chẩn Đoán & Gói `.zip`)

### Ca 40: Chuyển Era trong bản Production Beta (`Stone → Classical`) & chặn `Classical → Medieval`
- **Mục tiêu:** Xác nhận bản build mặc định cho phép tiến đến `CLASSICAL` và khóa gọn `MEDIEVAL` ở cả UI và SW (`ERA_NOT_AVAILABLE_YET`).
- **Bước thực hiện:** Nạp bản build từ `npm run package:beta`, tiến từ `STONE_AGE` đến `CLASSICAL`, mở `EraAdvanceModal` ở `CLASSICAL`, sau đó thử gọi `ADVANCE_ERA` trực tiếp trong DevTools SW.
- **Kỳ vọng:** UI hiện view giới hạn Beta (`era-beta-cap-view`), không nút xác nhận, không hiện số phí `18,500`; SW trả `ERA_NOT_AVAILABLE_YET` và không trừ Coins.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 41: Xuất & Nhập save (`backup.html`) trên Chrome profile mới
- **Mục tiêu:** Xác nhận mở `backup.html` không cần quyền `"tabs"`, tải file `.json` không cần quyền `"downloads"`, và khôi phục nguyên vẹn save sang profile Chrome mới.
- **Bước thực hiện:** Từ `SettingsModal`, bấm **Sao lưu & Khôi phục** → **Xuất bản sao lưu (.json)**; xác nhận cảnh báo Allowlist; mở Chrome profile mới cài cùng bản Beta → nhập lại tệp `.json` qua xác nhận 2 bước.
- **Kỳ vọng:** Toàn bộ `11` khóa export được khôi phục chính xác (Coins, XP, Era, công trình, Inventory, Đường, dân, Quests, Awards, Settings, Allowlist); `fq_tutorial` tự chuyển `done` với save đã có tiến độ; không mang theo phiên Focus cũ.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 42: Chặn tệp sao lưu hỏng, sai checksum, quá 5 MB & schema tương lai
- **Mục tiêu:** Đảm bảo không bao giờ ghi đè save thật bằng tệp lỗi hoặc độc hại.
- **Bước thực hiện:** Thử nhập tệp JSON sửa tay `1` ký tự, tệp sai checksum, tệp `> 5 MB`, và tệp có `schemaVersion: 99`.
- **Kỳ vọng:** Bị từ chối rõ ràng bằng thông báo EN/VI tương ứng (`BACKUP_INVALID_FILE`, `BACKUP_CHECKSUM_MISMATCH`, `BACKUP_FILE_TOO_LARGE`, `BACKUP_UNSUPPORTED_VERSION`); dữ liệu đang có giữ nguyên `100%`.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 43: Khóa Import khi phiên Focus đang chạy (`BACKUP_SESSION_ACTIVE`)
- **Mục tiêu:** Ngăn ghi đè save làm hỏng phiên/DNR đang hoạt động.
- **Bước thực hiện:** Bắt đầu 1 phiên Focus (`RUNNING` hoặc `PAUSED`), mở `backup.html` và thử nhập tệp hợp lệ.
- **Kỳ vọng:** Hiện cảnh báo phiên đang chạy và chặn Import (`BACKUP_SESSION_ACTIVE`); kết thúc phiên rồi nhập lại thành công.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 44: Hoàn tác 1 lần (`Undo`) sau Import (`fq_pre_import_backup`)
- **Mục tiêu:** Khôi phục đúng trạng thái trước lần Import gần nhất.
- **Bước thực hiện:** Đang có save A, nhập save B thành công; bấm **Hoàn tác lần nhập trước** trên `backup.html`.
- **Kỳ vọng:** Trở về đúng save A (Coins, Era, công trình, dân, Settings); nút Undo biến mất sau khi dùng (1 khe dùng 1 lần).
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 45: Nút Sao chép thông tin chẩn đoán (bảo mật quyền riêng tư) & nhãn `1.0.0-beta.1`
- **Mục tiêu:** Kiểm tra footer phiên bản và nội dung clipboard không rò rỉ dữ liệu nhạy cảm.
- **Bước thực hiện:** Mở `SettingsModal` (có sẵn Allowlist `example.com` và tên profile riêng), kiểm tra footer phiên bản, bấm **Sao chép thông tin chẩn đoán** rồi dán vào Notepad.
- **Kỳ vọng:** Footer hiện `1.0.0-beta.1`; văn bản dán ra có version, schema, Era, số công trình/dân, kích thước storage, chế độ build, browser/OS và mã lỗi đã lọc; **tuyệt đối không** có `example.com`, URL hay tên profile.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`

### Ca 46: Quy trình cài đặt gói `.zip` beta & ID extension ổn định (`key`)
- **Mục tiêu:** Xác nhận bạn bè cài được từ `release/focusquest-beta-1.0.0-beta.1.zip` theo `README-BETA.md` và (nếu chủ dự án bật `key`) thứ tự **Export → thêm `key` → rebuild/reload → Import** bảo toàn dữ liệu.
- **Bước thực hiện:** Giải nén `.zip` ra thư mục cố định, kiểm tra không có `.map`/`.pem`, làm theo `README-BETA.md` tải `Load unpacked` trên Chrome sạch.
- **Kỳ vọng:** Extension nạp không lỗi, không có inline script error ở `backup.html`, mọi tính năng Beta hoạt động trơn tru.
- **Kết quả:** `[ ] PASS` / `[ ] FAIL` / `[ ] SKIP`
- **Ghi chú:** `_`
