# Checklist QA Chuyển Era Trên Chrome Thật — Focus Quest

> Lưu ý: Tài liệu này dùng để kiểm chứng thủ công trên Google Chrome MV3 thật trước khi bật `ERA_ADVANCE_ENABLED` ra production.

## 1. Chuẩn bị bản build QA
1. Build bản mặc định (production lock, `ERA_ADVANCE_ENABLED=false`):
   ```bash
   npm run clean && npm run build
   ```
2. Build bản QA bật switch chuyển Era (không sửa mã nguồn):
   ```bash
   npm run clean && VITE_ERA_ADVANCE=true npm run build
   ```
3. Mở `chrome://extensions`, bật **Developer mode**, chọn **Load unpacked** và trỏ vào thư mục `dist/`.

## 2. Kịch bản kiểm chứng Popup `400px` & MV3 Service Worker

### Ca 1: Bản mặc định (`ERA_ADVANCE_ENABLED=false`)
- [ ] Mở popup (`400px`), không có thanh cuộn ngang, không tràn chữ ở Header / CivilizationHeader.
- [ ] Khi đủ điều kiện Stone Age, nút chuyển Era hiển thị trạng thái khóa / banner báo tính năng chưa bật.
- [ ] Gửi `ADVANCE_ERA` (hoặc cố bấm nếu bị ép) luôn trả về `ERA_ADVANCE_DISABLED`, không trừ Coins, không đổi `era`.
- [ ] Nếu nạp một save đang ở `BRONZE_AGE` hoặc `IRON_AGE` khi switch tắt: mở popup không crash, toàn bộ công trình/dân làng/CoinBonus/catalog/awards đã mở vẫn hiển thị và hoạt động bình thường; chỉ thao tác lên Era mới bị khóa.

### Ca 2: Bản QA (`VITE_ERA_ADVANCE=true`) — Chuyển Stone → Bronze
- [ ] Từ trạng thái chưa đủ điều kiện: mở `EraAdvanceModal`, thanh tiến độ và đúng 2 dòng checklist (`Phút tập trung tích lũy`, `Xu cần thiết`) hiển thị đúng (EN & VI), nút Bước 1 bị vô hiệu hóa.
- [ ] Đáp ứng đủ 2 điều kiện Stone → Bronze (`420` phút tập trung tích lũy + `1.550` Coins): nút Bước 1 sáng lên.
- [ ] Bấm Bước 1 → hiện bước xác nhận 2 lớp; đóng popup Chrome giữa chừng rồi mở lại → quay về Bước 1 (không tự xác nhận, không lưu confirm state).
- [ ] Mở lại Bước 2, chuyển tab/giảm Coins ở background trong lúc modal mở → Bước 2 tự reset, không cho xác nhận với trạng thái cũ.
- [ ] Xác nhận chuyển Era → Coins trừ đúng `1.550`, `era` thành `BRONZE_AGE`, màn hình chúc mừng hiển thị đúng Era, catalog mở thêm tab `BRONZE_AGE`, toàn bộ công trình thống nhất giữ nguyên vị trí và cấp hiện tại (`entryFloor = 1`), nâng cấp tối đa lên `Lv.10`.
- [ ] Đổi ngôn ngữ EN ↔ VI: 100% nhãn, checklist, thông báo lỗi đều được dịch không còn khóa thô.

### Ca 3: Chuyển Bronze → Iron (`VITE_ERA_ADVANCE=true`)
- [ ] Khi đang ở `BRONZE_AGE`: modal chuyển Era hiển thị hướng `BRONZE_AGE → IRON_AGE` với đúng 2 điều kiện (`1.140` phút tập trung tích lũy + `4.700` Coins) cùng ghi chú ân hạn dân làng Era cũ (`240–420m` Focus).
- [ ] Trước khi lên `IRON_AGE`: tab `IRON_AGE` trong Catalog (`Cống Dẫn Nước`, `Hội Quán Công Nghiệp`) và các thành tựu riêng của Iron Age được ẩn hoàn toàn.
- [ ] Sau khi xác nhận chuyển `BRONZE_AGE → IRON_AGE`: trừ đúng `4.700` Coins, mở khóa tab `IRON_AGE` trong Catalog, nâng trần nâng cấp các dòng công trình sang dải Sắt (`Lv.15` / `Lv.10` / `Lv.2` tùy dòng) và trần CoinBonus lên `+350%`.
- [ ] Kiểm chứng nâng cấp dòng thống nhất (ví dụ `line_provisions`, `line_dwelling`, `line_wisdom`, `line_hearth`, `line_monument`): qua mốc `Lv.6` đổi sang diện mạo/tên Đồ Đồng, qua `Lv.11` đổi sang diện mạo/tên Đồ Sắt; hiển thị cảnh báo O4 khi CoinBonus tổng vượt ngưỡng cap Era.
- [ ] Reload Extension Service Worker (`chrome://extensions` → Reload / Inspect service worker): dữ liệu vẫn bền vững trong `chrome.storage.local`, không mất Era/Coins/dân làng/công trình.

### Ca 4: Vòng đời Dân làng (`STAGGERED_240_420`), Elder Quarters, Đặt mới Đồng bộ Era & Nền Đa Era (`ERA-4b` → `ERA-5b`)
- [ ] **Đặt mới theo Band Era (`startLevel`):** Ở `BRONZE_AGE`, thẻ Catalog của 5 dòng gốc Stone hiển thị `Lv.6`, chi phí gộp `Lv.1..6`, giảm giá bởi `Smith` (`BUILD_COST_DISCOUNT`) và thời gian thi công 75% (`line_hearth = 60m`, không còn `0s`); ở `IRON_AGE`, 5 dòng Stone đặt tại `Lv.11`, `line_survey/workshop` tại `Lv.6`, `line_council` tại `Lv.2`. Phá dỡ chỉ hoàn `50%` thực chi (không phát sinh chênh lệch lãi).
- [ ] **Chống kẹt `line_dwelling` (`0` thợ):** Đặt mới và nâng cấp `line_dwelling` ở mọi cấp `Lv.1..15` luôn hiển thị và thực thi với **`0` thợ**; ngay cả khi `Pop = 0` vẫn có thể nâng cấp `line_dwelling` để tuyển dân Era mới.
- [ ] **Khu Elder Quarters & Khóa tuyển Era cũ:** Sau khi lên `BRONZE_AGE` (hoặc `IRON_AGE`), mở `BuildingDetailsModal` của `line_dwelling` kiểm tra mục `Khu trưởng lão (Ân hạn)`: dân Era cũ (và Founder ở Bronze) hiện đếm ngược `Nghỉ hưu sau Xm Tập trung`, Founder luôn có mốc nghỉ hưu cuối cùng trong đợt Stone; nút tuyển dân Stone ở Bronze/Iron và dân Bronze ở Iron bị khóa với thông báo rõ ràng (`CIV_VILLAGER_ERA_LOCKED`); phá dỡ `line_dwelling` không bị chặn bởi dân Elder Quarters (chỉ kiểm tra dân Era hiện tại).
- [ ] **Hoạt ảnh rời bản đồ & Bất biến Focus:** Cho **Give Up** phiên Countdown → tuổi thọ dân Elder Quarters **không** đổi; hoàn thành phiên Focus vượt ngưỡng `retiresAtFocusMinutes` → dân chạy hoạt ảnh đi bộ ra rìa bản đồ (`1.5s`, hoặc mờ dần `300ms` khi bật `prefers-reduced-motion`) kèm toast chia tay; đóng/mở lại popup không phát lại toast cũ.
- [ ] **Không tụt Awards & Giá tuyển đơn điệu:** Sau khi dân Stone/Bronze nghỉ hưu, giá tuyển dân còn lại không giảm (`recruitedHistory` theo `CivilizationEra`) và thành tựu `Bộ tộc` / `Bộ tộc Đủ vai trò` vẫn giữ nguyên trạng thái đã mở.
- [ ] **Migration `v9 → v10` (`fq_civilization: v5`) & Rào Era 4–11 (`ERA-5b`):** Nâng cấp save cũ đang có `villagers` + `bronzeVillagers` + `ironVillagers` sang Schema `v10` gộp 1 mảng `villagers[]` mang `era` mà không mất dân, không đổi mốc ân hạn, không sai `CoinBonus` hay số thợ.

### Ca 5: Chuyển Iron → Classical (`VITE_ERA_ADVANCE=true`) & Nội dung Era 4 (`ERA-5c-1`)
- [ ] **Cân lại giá `line_hearth`:** Ở Stone `Lv.1`, `Lửa trại` hiển thị giá **`6C`** (`baseCost = 6`, nâng `Lv.2 = 7C`, `mult = 1.20`), vẫn đặt tức thì `0s`; khi đặt mới ở Bronze (`Lv.6`) giá gộp `59C / 60m`, Iron (`Lv.11`) giá `192C / 338m`.
- [ ] **Chuyển `IRON_AGE → CLASSICAL` (`10,400C + 2,340m`):** Ở `IRON_AGE`, `EraAdvanceModal` (hoặc preset DevTools `classical_ready` / `classical_started`) hiển thị hướng `IRON_AGE → CLASSICAL` với đúng `2` điều kiện (`2,340` phút tập trung tích lũy + `10,400` Coins) và nhắc ân hạn `STAGGERED_240_420`. Sau xác nhận trừ đúng `10,400` Coins, `era` thành `CLASSICAL`, dân Iron vào **Elder Quarters** và Founder/dân cũ không chiếm slot Era 4.
- [ ] **Catalog & Mở khóa Era 4 (`CLASSICAL`):** Tab thứ 4 `CLASSICAL` chỉ mở khi `era === 'CLASSICAL'`; mở khóa `line_amphitheater` (*Đấu Trường Cổ*, `2×3`, `180C / 180m`, `COIN_BONUS + RECRUIT_COST_DISCOUNT`) và `line_academy` (*Học Viện Cổ Điển*, `3×2`, `150C / 180m`, `UPGRADE_COST_DISCOUNT + EXPAND_TIME_REDUCTION`); các dòng cũ mở Band 4 (`Lv.16–22` / `Lv.11–17` / `Lv.3` / `Lv.6–12`), tổng bản đồ tối đa `24` công trình / `114` ô.
- [ ] **Tab thứ 4 `line_dwelling` & Dân Cổ Đại:** Trước `Lv.16`, tab `Cổ Đại` của `line_dwelling` hiển thị khóa nâng `Lv.16` kèm preview `+2 slot/cấp` (`Lv.15→16`). Khi đạt `Lv.16..22`, mở tuyển `Philosopher` (`+5%/+20% CoinBonus`), `Orator` (`-5%/-20% UpgradeCost`), `Legion Engineer` (`-5%/-20% AllJobTime`), thang giá `140 × 1.14^n` (`max 12` paid / `4` per role), **Hội Cổ Đại (`+10% CoinBonus`)**, và trần `CoinBonus` lên **`+475%`**.
- [ ] **Tính năng Focus & Thành tựu mới:** Sau khi xây xong `line_amphitheater`, `DurationPresetChips` mở khóa mốc **`90m` Marathon** (Countdown/Pomodoro); sau khi xây `line_academy`, `StatsView` mở khóa thẻ **Nhịp Tập Trung 28 Ngày (Classical Focus Consistency)** kèm biểu đồ `7` ngày trong tuần; tab `Awards` mở thêm `2` thành tựu Cổ Đại (`classical_patron`, `classical_scribe_master`, tổng `20` thành tựu).
- [ ] **Chặn Era 5 (`MEDIEVAL`) an toàn:** Khi đang ở `CLASSICAL` (kể cả khi `VITE_ERA_ADVANCE=true`), `EraAdvanceModal` hiển thị trạng thái Era 5 (`MEDIEVAL`) sắp ra mắt / chưa mở và `ADVANCE_ERA` bị chặn bằng `ERA_TARGET_INVALID`.

### Ca 6: Chu kỳ Ngày/Đêm & Nguồn sáng công trình (`P8.1 / VIS-1`)
- [ ] **Mở lần đầu ở ban ngày sáng (`morning`):** Bản đồ và `FocusSceneArea` hiển thị nền ban ngày sáng (`darkness = 0%`), góc phải bản đồ hiển thị HUD thời điểm `Buổi sáng` / `Morning` không che chữ hay đẩy nút `Mở rộng` / `Xây dựng`.
- [ ] **6 thời điểm & tua nhanh bằng DevTools (`Web Preview`):** Trong `GOD MODE → Sky Preview (P8.1)`, bấm lần lượt `Morning → Afternoon → Dusk → Evening → Night → Dawn` hoặc `+2m Sky` / `+6m Sky` → kiểm tra bầu trời, độ tối nền (`<= 60%`, chữ và ô đất vẫn đọc rõ), chuyển pha mượt `smoothstep`, và đồng bộ màu khí quyển trên `FocusSceneArea` (các chip HUD `Working/Rest` và nút chuông vẫn tương phản rõ).
- [ ] **Nguồn sáng 7 công trình & điều kiện loại trừ:** Đặt `Lửa trại` (`line_hearth`), `Đá dựng` (`line_monument`), `Nhà ở` (`line_dwelling`), `Xưởng` (`line_workshop`), `Hội quán` (`line_guildhouse`), `Đấu trường` (`line_amphitheater`), `Học viện` (`line_academy`) và bật sang `Evening`/`Night`:
  - Công trình đang thi công (`place` trong hàng rào gỗ) **không** phát sáng cho tới khi hoàn thành.
  - `line_dwelling` khi `0` dân hoạt động **không** phát sáng; sau khi tuyển `1` dân hoặc chọn Founder thì cửa sổ/cửa hang sáng lên.
  - Dân làng bước vào vùng sáng quanh lửa trại/xưởng sáng rõ hơn vùng tối xung quanh (`data-lit="true"`).
  - Các công trình không có đèn (`line_provisions`, `line_wisdom`, `line_survey`, `line_council`, `line_aqueduct`) giữ tối dịu hòa vào nền đêm.
- [ ] **Đồng hồ `fq_sky_clock` chỉ chạy khi Popup mở:** Đóng popup hoàn toàn `2` phút rồi mở lại trên Chrome thật → pha bầu trời **không** nhảy tới theo giờ thật, tiếp tục đúng tại thời điểm trước khi đóng; mở `2` popup song song không làm đồng hồ chạy nhanh gấp đôi.
- [ ] **Chế độ `Luôn ban ngày` (`always_day`) & Cài đặt:** Bấm nút chuyển nhanh trên bản đồ (`sky-mode-toggle-btn`) hoặc vào Cài đặt (`settings-btn` → `Chu kỳ Bầu trời` → `Luôn ban ngày`), kể cả khi đang chạy phiên Focus → ánh tối/đèn tắt ngay lập tức; tải lại popup vẫn giữ cài đặt `always_day`; xác nhận **Coins / XP / Thời gian job / Giá công trình không đổi 1 xu** giữa ngày và đêm.

### Ca 7: Chuyển Classical → Medieval (`VITE_ERA_ADVANCE=true`) & Nội dung Era 5 (`P7.4 / ERA-5c-2`)
- [ ] **Chuyển `CLASSICAL → MEDIEVAL` (`18,500C + 4,200m`):** Ở `CLASSICAL`, `EraAdvanceModal` (hoặc preset DevTools `medieval_ready` / `medieval_started`) hiển thị hướng `CLASSICAL → MEDIEVAL` với đúng `2` điều kiện (`4,200` phút tập trung tích lũy + `18,500` Coins). Sau xác nhận trừ đúng `18,500` Coins, `era` thành `MEDIEVAL`, dân Classical vào **Elder Quarters** (`STAGGERED_240_420`) và không chiếm slot Era 5.
- [ ] **Catalog & Mở khóa Era 5 (`MEDIEVAL`):** Tab thứ 5 `MEDIEVAL` chỉ mở khi `era === 'MEDIEVAL'`; mở khóa `line_windmill` (*Cối Xay Gió Trung Cổ*, `2×2`, `220C / 240m`, `COIN_BONUS + BUILD_COST_DISCOUNT + BUILD_TIME_REDUCTION`) và `line_keep` (*Thành Trì Trung Cổ*, `3×3`, `280C / 240m`, `ALL_JOB_TIME_REDUCTION + IRON_HEAVY_UPGRADE_DISCOUNT + LAND_COST_DISCOUNT + COIN_BONUS`, có `lightSource`); `12` dòng cũ mở Band 5 (`Lv.23–30` / `Lv.18–25` / `Lv.4` Council cho `8` slot việc / `Lv.13–20` / `Lv.8–15`), tổng tối đa `27` công trình / `131` ô.
- [ ] **Tab thứ 5 `line_dwelling` & Dân Trung Cổ:** Trước `Lv.23`, tab `Trung Cổ` của `line_dwelling` hiển thị khóa nâng `Lv.23` kèm preview `Lv.22→23` (`+2` slot). Khi đạt `Lv.23..30`, mở tuyển `Knight` (`+5%/+20% CoinBonus`), `Scribe` (`-5%/-20% BuildCost`), `Master Carpenter` (`-5%/-20% UPGRADE_TIME_REDUCTION` — **chỉ giảm thời gian nâng cấp, KHÔNG giảm thời gian xây mới hoặc mở đất**), thang giá `180 × 1.12^n`, **Hội Trung Cổ (`+15% CoinBonus`)**, và trần `CoinBonus` lên **`+625%`**.
- [ ] **Thống kê ROI & Thành tựu mới:** Xây xong `line_keep` mở khóa thẻ **ROI 4 Tuần & Đóng góp theo Era (`stats-medieval-roi-card`)** trong `StatsView`; tab `Awards` mở thêm `2` thành tựu Trung Cổ (`medieval_guild_lord`, `medieval_citadel`, tổng `22` thành tựu) và bậc `6` của `focus_streak` (`100` ngày).
- [ ] **Chặn Era 6 (`RENAISSANCE`) an toàn:** Khi đang ở `MEDIEVAL`, `EraAdvanceModal` hiển thị trạng thái Thời kỳ Phục Hưng sẽ có sau (`civ.era.renaissanceComingLater`) và `ADVANCE_ERA` bị chặn bằng `ERA_TARGET_INVALID`.

### Ca 8: Nâng nhiều cấp (`+N`) & Gợi ý Hiệu quả thu nhập Casual (`P7.5 / ERA-5d`)
- [ ] **Bộ chọn `"Nâng tới Lv.X"` & Phím nhanh `+1 / +5 / MAX` (`BuildingDetailsModal`):** Mở công trình có thể nâng >= 2 cấp (ví dụ `line_provisions` ở `MEDIEVAL`), kiểm tra bảng xem trước hiện đúng giá từng cấp + tổng giá (giảm giá bậc Heavy `Lv.11+` khớp nâng từng bước), tổng thời gian (không vượt qua trần `360m` từng job), số thợ cao nhất cần, hiệu ứng trước → sau, và cảnh báo kẹp trần `O4` (`upgrade-clamp-warning`) nếu vượt ngưỡng Era.
- [ ] **Xác nhận 1 bước & Đề xuất `"Nâng tối đa trong khả năng"`:** Chọn mức `+N` vượt ví hiện có → hiển thị rõ số Coins thiếu và nút áp dụng cấp cao nhất mua được (`apply-max-affordable-btn`). Chọn mức hợp lệ (với `steps >= 2`) → bấm `Nâng tới Lv.X` phải mở hộp xác nhận 1 bước (`multi-upgrade-confirm-box`), chưa trừ tiền cho tới khi xác nhận; bấm xác nhận tạo đủ `N` job nối tầng tuần tự, đóng/mở lại popup hoặc reload Service Worker không bị trùng hay mất job, và hủy job đầu hoàn `50%` (nếu đã chạy) + `100%` các job nối đuôi phía sau.
- [ ] **Gợi ý hiệu quả thu nhập cho nhóm Casual (`TimerView` & `RewardHelpModal`):** Ở màn Countdown setup (`TimerView`), kiểm tra hộp `duration-efficiency-hint` hiển thị đúng bậc nhân hiện tại `M(T)` (`×1.0..×2.5`), dòng *"Còn X phút nữa để lên bậc kế tiếp (×Y)"* (kèm nút nhảy nhanh khi còn bậc kế tiếp), làm nổi bật mốc có Coins/phút cao nhất đang mở khóa (gồm `90m` sau khi xây `line_amphitheater`), đổi EN/VI sạch `100%`, và xác nhận **không thay đổi** công thức thưởng hay cơ chế bảo vệ Streak.

### Ca 9: Chế độ Xây dựng Ngang, Ghost `fq_build_draft` & Khóa Pan Thông minh (`P7.8b / BUILD-BAR`)
- [ ] **Mua vào Kho & Gỡ cầu nối tạm (`BuildingCatalogPanel`):** Mua công trình từ Shop chỉ cộng vào Kho (`In Inventory: N` / `Trong Kho: N`), **không** hiện nút `"Đặt ngay"` trên thẻ công trình; banner sau khi mua vẫn có `"Đặt ngay →"` mở thẳng Build Bar với công trình vừa mua đang chọn.
- [ ] **Nút `Xây dựng (N)` & `HorizontalBuildBar` (`400×600` & zoom `125%/150%`):** Trên tab Map thấy nút `Xây dựng (N)` (`Build (N)`) nằm giữa ngay trên tab `Map` của `Navbar`; khi chưa mở và khi đã mở `HorizontalBuildBar`, cụm nút Zoom/Thu gọn/Recenter góc phải tự nhấc lên (`bottom-12` / `bottom-[118px]`), **không đè chữ hay bị che khuất** trên EN & VI; đầu bản đồ **không** còn banner `"Đang đặt công trình"` cũ.
- [ ] **Tự chọn & Cuộn ngang:** Mở Build Bar khi có đồ trong Kho → tự chọn item đầu tiên (`aria-pressed="true"`); bấm lại item đang chọn → bỏ chọn (`null`); cuộn ngang các thẻ item không kéo trôi bản đồ; khi đặt bản sao cuối cùng của một dòng → tự nhảy sang dòng còn tồn đầu tiên (hoặc `null` nếu hết).
- [ ] **Khóa Pan thông minh & Hover 2 bước:** Khi đang chọn một item trên Build Bar (`data-pan-locked="true"`), kéo chuột trên lưới bản đồ **không** làm trôi camera (chỉ hiện preview xanh / đỏ `CELL_OCCUPIED` / `GHOST_OVERLAP` / `OUT_OF_BOUNDS`), nút Zoom/Recenter vẫn hoạt động; bấm bỏ chọn (`selectedItemKey = null`, `data-pan-locked="false"`) → kéo chuột pan map mượt mà bình thường; click lên công trình đã xây khi đang ở Build Mode không mở `BuildingDetailsModal`.
- [ ] **Ghost `fq_build_draft`, Xóa & Phím tắt:** Đặt `2–3` ghost lên bản đồ → đóng popup Chrome hoàn toàn rồi mở lại (hoặc chuyển sang tab `Focus`/`Stats` rồi quay lại `Map`) → tất cả ghost vẫn còn nguyên ở đúng tọa độ; bấm nút `×` góc ghost, bấm phím `Delete`/`Backspace` (xóa ghost đang chọn/mới nhất), bấm `Esc` (lần 1 bỏ chọn item, lần 2 đóng Build Bar nhưng giữ nguyên ghost), bấm `Xóa hết` (xóa hết ghost, Kho giữ nguyên), bấm `Enter` hoặc `Xác nhận (K)` (`CONFIRM_PLACEMENTS`) → đặt hàng loạt nguyên tử all-or-nothing (`Lửa trại` Stone `0s` xong ngay, các công trình khác xếp hàng `FIFO`), dọn sạch `fq_build_draft`, và trừ tồn kho tương ứng.
- [ ] **Hồi quy `P7.8b-FIX` & `P7.8b-FIX2` — Cổng dân khi đặt ghost (`Crew 0/1`, `113%` zoom, `GHOST_OVERLAP`, `0` thợ):**
  1. Ở `IRON_AGE` (`4` chunks, `0` buildings, **`Crew 0/1`**, zoom `113%`), mua `1 × Iron Senate` (`4` dân) + `2 × Iron Foundry` (`3` dân) vào Kho rồi mở Build Bar → badge **`Còn thợ: 1/1`** hiện ở dải trên, cả 2 thẻ đều **mờ/khóa** kèm nhãn `Cần 4 · còn 1` / `Cần 3 · còn 1`, pan bản đồ vẫn kéo tự do và **không** đặt được ghost xuống đất; thử ép `CONFIRM_PLACEMENTS` qua SW bị từ chối bằng `CIV_NOT_ENOUGH_VILLAGERS`.
  2. Khi có đủ dân (vd `10` dân ở `IRON_AGE` hoặc `2` dân ở `STONE_AGE` với `2 × Đá dựng` [`1` dân] + `1 × Lều Trưởng Lão` [`2` dân] + `1 × Bếp Lửa Trại` [`0` dân]): đặt ghost thứ nhất (`1` dân) → ghost **viền xanh**, badge nhảy **`Còn thợ: 1/2`** và `Lều Trưởng Lão` (`2` dân) tự khóa; đặt ghost thứ hai (`1` dân) → **`Còn thợ: 0/2`**, tự chuyển sang `Bếp Lửa Trại` (`0` dân, đặt được ngay cả khi còn `0/2` hoặc `0/0` dân); bấm `×` xóa `1` ghost trả ngay dân vào badge & mở khóa lại thẻ tương ứng; cố đặt `2` ghost chồng nhau (`GHOST_OVERLAP`) chỉ làm đỏ đúng cặp trùng và bật riêng `build-bar-warning-banner`, xóa `1` ghost trùng lập tức hết đỏ.

### Ca 10: Đường (`Path`), Kho FIFO, Kéo vẽ 4-bit, Khóa Pan & Giữ Era Sau Khi Đặt (`P7.9 / PATH-1`)
- [ ] **Khóa Era 1 (`STONE_AGE`):** Mở Cửa hàng (`catalog-card-path`) khi đang ở `STONE_AGE` → thẻ Đường hiển thị khóa ở Era 1 (`Mở ở Đồ Đồng / Unlocks in Bronze Age`), `0` nút mua; ép `PURCHASE_BUILDINGS` qua SW trả về `CIV_PATH_ERA_LOCKED`.
- [ ] **Mua Đường vào Kho (`BRONZE_AGE+`, `2/4/6/8/10 C`, max `200`/lần):** Lên `BRONZE_AGE`, mở Shop → thấy giá **`2C / ô`**, nhãn `1×1 · 0s · 0 thợ · Trang trí`, bộ chọn `+/-/MAX` mua tối đa `200` ô vào `inventory['path']` (không bị chặn khi `Crew 0/0`), hiện đúng `Trong Kho: N`.
- [ ] **Rải kéo Manhattan, `Shift` khóa trục & Khóa Pan thông minh:** Mở `HorizontalBuildBar` và bấm **Cọ Đường** (`build-bar-path-brush`, có badge số lượng trong Kho + giá hiện tại):
  - `data-pan-locked="true"` — kéo chuột trên lưới bản đồ **không** trôi camera mà rải liên tục qua các ô liền kề 4-hướng (không rớt ô khi kéo nhanh chéo), giữ **`Shift`** kéo thẳng ngang/dọc theo trục chính, tự bỏ qua ô khóa/nhà/ghost/đường sẵn và dừng khi hết tồn kho.
  - Tự nối **bitmask 4-bit (`0..15`)** theo thời gian thực giữa đường đã đặt + đường nháp (`0` đường nứt seam khi zoom `0.5×..2×`, nằm dưới nhà/dân và chịu tối/đèn `P8.1`).
- [ ] **Hoàn tác (`Ctrl+Z`), Tẩy (`REMOVE_PATHS`) & Xóa sạch (`0` Coin hoàn ví):**
  - Bấm `Hoàn tác nét` (`Undo Stroke`) hoặc nhấn `Ctrl+Z` → rút đúng nét vừa vẽ trả về Kho nháp; nhấn `Delete` xóa ô nháp mới nhất; chuyển qua **Tẩy Đường** (`build-bar-path-eraser`, vẫn khóa pan) kéo xóa các ô nháp và ô đã đặt.
  - Đổi `CONFIRM_PLACEMENTS` khi có sẵn Đường nháp + Ghost công trình (`Lửa trại` / `Kho lương`): xác nhận tất cả trong 1 batch; đặt nhà đè lên đường đã đặt hoặc dùng Tẩy xóa đường đã đặt (`REMOVE_PATHS`) → **hoàn trả đúng số ô vào Kho (`0` Coin cộng lại vào ví)** và giữ nguyên `era` + `paidCoins` của ô đường đó.
- [ ] **Chuyển Era với Đường đa thời kỳ (`VITE_ERA_ADVANCE=true`):** Có `2` ô Đường Bronze đã đặt trên bản đồ + `5` ô Đường Bronze chưa đặt trong Kho → chuyển `BRONZE_AGE → IRON_AGE` → **`5` ô trong Kho hoàn 100% Coins (`+10C`)**, còn **`2` ô đã đặt giữ nguyên chất liệu Bronze**, và mua thêm Đường mới ở Iron Age (`4C/ô`) đặt nối cạnh nhau vẫn nối bitmask 4-bit mượt mà giữa 2 Era.
- [ ] **Mảnh góc Đường `P7.9b` (`PATH-CORNER` — kiểm cả Ghost lẫn sau Xác nhận):**
  1. **Dải song song `2×5..2×7` & Khối đặc `3×3`:** Rải `2` hàng sát nhau ở cùng Era hoặc trộn `BRONZE + IRON` → mặt đường liền 1 mảng đặc, **`0` lỗ cỏ vuông** và **`0` viền tối** giữa 4 ô gặp nhau; ghost nháp và sau bấm `Xác nhận` hiển thị hình dạng khớp 100%.
  2. **Vòng rỗng `3×3` & Góc cua chữ L / Ngã ba chữ T:** Xóa `1` ô giữa của khối `3×3` (hoặc rải 8 ô xung quanh) → `4` góc chéo hướng vào ô rỗng hiện **bo góc cỏ tròn có viền đều**; cua chữ `L` và ngã ba chữ `T` giữ đúng lề góc trong, không vuông cùn.
  3. **Tẩy / Đục lỗ giữa dải & Phóng thu `0.5×..2×`:** Dùng `Tẩy Đường` xóa `1` ô giữa dải `3×5`, sau đó kéo vẽ lại → phần xung quanh cập nhật góc trong/lấp kín tức thì; đổi zoom `100% / 125% / 150%` và bật đêm `P8.1` kiểm tra không còn vết hở hay khe pixel ở góc nối.


