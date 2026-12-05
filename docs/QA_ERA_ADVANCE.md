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
- [ ] Đáp ứng đủ 2 điều kiện Stone → Bronze (`480` phút tập trung tích lũy + `2.200` Coins): nút Bước 1 sáng lên.
- [ ] Bấm Bước 1 → hiện bước xác nhận 2 lớp; đóng popup Chrome giữa chừng rồi mở lại → quay về Bước 1 (không tự xác nhận, không lưu confirm state).
- [ ] Mở lại Bước 2, chuyển tab/giảm Coins ở background trong lúc modal mở → Bước 2 tự reset, không cho xác nhận với trạng thái cũ.
- [ ] Xác nhận chuyển Era → Coins trừ đúng `2.200`, `era` thành `BRONZE_AGE`, màn hình chúc mừng hiển thị đúng Era, catalog mở thêm tab `BRONZE_AGE`, toàn bộ công trình thống nhất giữ nguyên vị trí và cấp hiện tại (`entryFloor = 1`), nâng cấp tối đa lên `Lv.10`.
- [ ] Đổi ngôn ngữ EN ↔ VI: 100% nhãn, checklist, thông báo lỗi đều được dịch không còn khóa thô.

### Ca 3: Chuyển Bronze → Iron (`VITE_ERA_ADVANCE=true`)
- [ ] Khi đang ở `BRONZE_AGE`: modal chuyển Era hiển thị hướng `BRONZE_AGE → IRON_AGE` với đúng 2 điều kiện (`2.100` phút tập trung tích lũy + `12.000` Coins) và định dạng gọn (`12K`).
- [ ] Trước khi lên `IRON_AGE`: tab `IRON_AGE` trong Catalog (`Cống Dẫn Nước`, `Hội Quán Công Nghiệp`) và các thành tựu riêng của Iron Age được ẩn hoàn toàn.
- [ ] Sau khi xác nhận chuyển `BRONZE_AGE → IRON_AGE`: trừ đúng `12.000` Coins, mở khóa tab `IRON_AGE` trong Catalog, nâng trần nâng cấp các dòng công trình sang dải Sắt (`Lv.15` / `Lv.10` / `Lv.2` tùy dòng) và trần CoinBonus lên `+350%`.
- [ ] Kiểm chứng nâng cấp dòng thống nhất (ví dụ `line_provisions`, `line_dwelling`, `line_wisdom`, `line_hearth`, `line_monument`): qua mốc `Lv.6` đổi sang diện mạo/tên Đồ Đồng, qua `Lv.11` đổi sang diện mạo/tên Đồ Sắt; hiển thị cảnh báo O4 khi CoinBonus tổng vượt ngưỡng cap Era.
- [ ] Reload Extension Service Worker (`chrome://extensions` → Reload / Inspect service worker): dữ liệu vẫn bền vững trong `chrome.storage.local`, không mất Era/Coins/dân làng/công trình.
