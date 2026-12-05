# FOCUS QUEST — CHECKLIST QA TRÊN CHROME THẬT (SAU ERA-3)

Mục đích: kiểm chứng trên Chrome thật mọi thứ chưa được kiểm chứng từ mốc 5C-1 đến ERA-3 (test tự động không thay thế được). Bổ sung cho `docs/QA_ERA_ADVANCE.md` do AI Studio viết; nếu hai bên lệch nhau thì làm cả hai.

Ký hiệu mức ưu tiên: **P0** = hỏng là không phát hành (mất dữ liệu/ Coins, kẹt, sai thưởng); **P1** = lỗi rõ ràng ảnh hưởng chơi; **P2** = thẩm mỹ/ nhỏ. Đánh dấu `[x]` khi đạt, ghi số bước vào mẫu báo lỗi ở cuối nếu hỏng.

---

## 0. CHUẨN BỊ (làm trước khi test)

- [ ] **P0** Sao lưu profile Chrome đang chơi (hoặc xuất dữ liệu game nếu có chức năng xuất). Dùng **profile Chrome riêng** cho QA.
- [ ] Lấy **save cũ thật** (schema v7, đang ở Stone, có công trình, dân làng, awards, quest dở) để thử migration. Nếu có, lấy thêm save đã ở Bronze (cờ bật).
- [ ] Hai bản build: **(A) bản mặc định** (`ERA_ADVANCE_ENABLED=false`) và **(B) bản QA** (cờ bật, `VITE_ERA_ADVANCE`). Kiểm tra bản (A) vẫn là bản phát hành chuẩn.
- [ ] Nạp unpacked từ `dist/`. Ghi lại: số tệp, dung lượng `dist/`, phiên bản Chrome, hệ điều hành, tỉ lệ hiển thị (100%/125%/150%).
- [ ] Mở sẵn 3 cửa sổ console: popup, service worker (chrome://extensions → Inspect), offscreen (nếu có).

## 1. CÀI ĐẶT & KHỞI ĐỘNG

- [ ] **P0** Không có lỗi đỏ trong console popup/ service worker/ offscreen khi cài mới và khi mở lại.
- [ ] **P0** Manifest không đòi quyền lạ so với bản trước (kiểm tra chrome://extensions → Chi tiết).
- [ ] Mở popup lần đầu (profile mới): onboarding/ màn hình mặc định đúng, không trắng.
- [ ] Tắt/ bật extension rồi mở lại: dữ liệu còn nguyên.
- [ ] Cập nhật từ bản cũ lên bản mới (Reload extension trên cùng profile): dữ liệu còn nguyên.
- [ ] **P1** Thời gian mở popup nhanh (cảm giác dưới ~1 giây), không nháy trắng.

## 2. MIGRATION v7 → v8 (RẤT QUAN TRỌNG, dùng save cũ thật)

- [ ] **P0** Nâng cấp từ save v7: mở game, **không mất công trình, dân làng, awards, quest, Coins, XP, đất đã mở**.
- [ ] **P0** `foraging_post` + `food_cache` đã gộp thành `line_provisions` (2×2); không chồng lấn, không nằm ngoài đất.
- [ ] **P0** Công trình bị loại/ dư được **hoàn Coins đúng một lần**; số Coins hoàn khớp bảng migration trong báo cáo ERA-3; không tạo thêm Coins ngoài hoàn.
- [ ] **P0** Job đang chạy dở (đặt/ nâng cấp/ mở đất) trước khi nâng cấp: vẫn tiếp tục hoặc được hoàn rõ ràng, không kẹt.
- [ ] Đóng/ mở popup, reload extension sau migration: không migration lần hai, không hoàn lần hai.
- [ ] Awards đã đạt trước đó **vẫn còn đạt**; award mới không tự đạt sai.
- [ ] Save rỗng/ save mới tinh: không lỗi. Save Stone-only, Bronze-only: đúng nội dung.
- [ ] **P1** Công trình Elder's Hut (Lều Trưởng Lão) không còn kẹt Lv.1; nâng được theo thiết kế.

## 3. FOCUS CỐT LÕI (phải đúng công thức)

Công thức: **Countdown 1,5 Coins + 5 XP/phút; Stopwatch 1,0 Coins + 3 XP/phút; CoinBonus chỉ cộng vào Coins, không vào XP.**

- [ ] **P0** Chạy 1 phiên Countdown hoàn tất (nên chạy ngắn, ví dụ 5 phút nếu có preset): Coins/XP nhận đúng công thức, có tính CoinBonus từ công trình; con số trên màn hình tổng kết khớp số trong ví.
- [ ] **P0** Chạy 1 phiên Stopwatch: Coins/XP đúng công thức (1,0/3).
- [ ] **P0** **All-or-Nothing:** Give Up/ thoát giữa chừng → **không nhận phần thưởng**.
- [ ] **P0** **Zero Passive Income:** để game mở không chơi 30 phút → Coins không tăng.
- [ ] Làm đúng như trên **trước** và **sau** khi chuyển Era (công thức không đổi).
- [ ] **P0** Service worker bị tắt giữa phiên (chrome://serviceworker-internals → Stop) → bật lại: phiên không mất, thời gian đúng.
- [ ] **P0** Máy Sleep/ đóng nắp laptop giữa phiên → mở lại: kết quả đúng (theo quy tắc game), không nhận thưởng sai.
- [ ] Đóng popup giữa phiên → phiên vẫn chạy; mở lại thấy đúng thời gian.
- [ ] Hai cửa sổ Chrome cùng mở popup: không chạy hai phiên song song, không nhận thưởng đôi.
- [ ] Màn hình tổng kết phiên: Give Up ở màn tổng kết hoạt động đúng (đã sửa trước đây).
- [ ] Thông báo hệ thống khi hết phiên: hiện đúng, bấm vào mở đúng chỗ, EN/VI đúng.
- [ ] Đổi giờ hệ thống / múi giờ / qua nửa đêm giữa phiên: không lỗi thưởng, quest hằng ngày reset đúng.

## 4. CHẶN WEB (ALLOWLIST)

- [ ] **P0** Trong phiên: trang không có trong allowlist bị chặn, trang có trong allowlist vào được.
- [ ] **P0** Hết phiên/ Give Up: chặn được gỡ ngay.
- [ ] Subdomain, đường dẫn con, trang chuyển hướng, trang tải bằng SPA/ không reload: đúng như mong đợi.
- [ ] **P0** Cửa sổ **ẩn danh** (nếu extension được bật ở ẩn danh): xử lý đúng như thiết kế; ghi lại hành vi thực tế.
- [ ] Mở nhiều tab/ nhiều cửa sổ: đều bị chặn.
- [ ] Trang chặn hiển thị đúng ngôn ngữ, nút quay lại hoạt động, không vòng lặp.
- [ ] Gỡ/ vô hiệu extension giữa phiên: ghi lại hành vi.

## 5. CÔNG TRÌNH THỐNG NHẤT (ERA-3b)

- [ ] **P0** Catalog Stone chỉ hiện đúng 5 dòng (Provisions, Dwelling, Wisdom, Hearth, Monument); Bronze thêm 3 (Survey, Workshop, Council); Iron thêm 2 (Aqueduct, Guildhouse); catalog Era cũ biến mất sau khi chuyển Era.
- [ ] **P0** Đặt công trình: footprint đúng, không chồng lấn, không đặt được ra ngoài đất; kéo/ bấm trên bản đồ mượt.
- [ ] **P0** Mọi job (đặt/ nâng cấp/ mở đất) **chỉ tiến khi đang Focus**, không tiến khi không Focus; thời gian job tính bằng giây Focus (tối thiểu 60 giây).
- [ ] **P0** Giá hiển thị trên nút = giá thực trừ đi (đã tính giảm giá); sau khi bấm, số Coins bị trừ đúng bằng giá đó.
- [ ] Mỗi công trình hiện **1–3 hiệu ứng từ Lv.1**, nhãn Primary/Secondary đúng, hiện `+X% → +Y%` khi nâng cấp.
- [ ] **P0** Đường cong hiệu ứng tăng đều theo cấp, không có cấp hiệu ứng bằng 0 hay giảm.
- [ ] Giới hạn xây (`lim`) đúng: ví dụ `line_provisions` 4 ở mọi Era; nút đặt bị khóa khi đủ, có lý do hiển thị.
- [ ] **Skin theo dải cấp:** skin đổi tại Lv.6 và Lv.11, **không đổi khi chuyển Era**; tên hiển thị đổi theo dải (ví dụ Kho Lương Sàn → Kho Ngũ Cốc Đồng → Xưởng Tiếp Tế Sắt).
- [ ] Công trình đặt mới ở Era sau bắt đầu Lv.1 với skin dải đầu; nút xem trước các dải hoạt động.
- [ ] **P0** Khi tổng hiệu ứng chạm **trần kết hợp** (ví dụ CoinBonus), UI báo "đã chạm trần"; Coins thực nhận không vượt trần.
- [ ] Số lớn hiển thị gọn (K/M/B), không tràn khung.
- [ ] Sprite thiếu/ placeholder không làm crash; ghi lại sprite nào đang là tạm.

## 6. KIỂM TRA TỪNG LOẠI HIỆU ỨNG (12 lane)

Với mỗi loại, đo **trước và sau** khi có/ nâng công trình tương ứng, so với mức ghi trên UI.

- [ ] CoinBonus (`line_provisions`): Coins phiên tăng đúng %, XP không đổi.
- [ ] Giảm giá tuyển dân (`line_survey`, `line_guildhouse`): giá tuyển dân giảm đúng.
- [ ] Giảm giá xây (`line_hearth`): giá đặt giảm đúng.
- [ ] Giảm giá nâng cấp (`line_wisdom`, `line_workshop`, `line_guildhouse` cấp cao): giá nâng cấp giảm đúng.
- [ ] Giảm giá mở đất (`line_survey`, `line_aqueduct`): giá mở đất giảm đúng.
- [ ] Giảm thời gian xây (`line_monument`, `line_hearth`, `line_workshop`): job xây ngắn đúng.
- [ ] Giảm thời gian nâng cấp (`line_workshop`, `line_wisdom`): job nâng cấp ngắn đúng.
- [ ] Giảm thời gian mở đất (`line_monument`, `line_survey`): job mở đất ngắn đúng.
- [ ] Giảm thời gian mọi job (`line_aqueduct`): đúng, không dưới sàn 60 giây.
- [ ] Giảm giá nâng cấp nặng cấp cao (`line_guildhouse`, Lv.11–15): đúng.
- [ ] Sức chứa dân (`line_dwelling`): +2 dân mỗi cấp, đúng.
- [ ] Ô job song song (`line_council`): số job chạy cùng lúc đúng (5 ở Bronze, 6 ở Iron).
- [ ] Preset Focus mở khóa (Cave Retreat từ Lv.1; Bronze Council 75/90/120 phút): đúng điều kiện và đúng thời lượng.
- [ ] Focus Stats mở khóa đúng điều kiện (`line_wisdom`).
- [ ] **P0** Không loại hiệu ứng nào chạm công thức phần thưởng gốc (chỉ CoinBonus cộng Coins).

## 7. DÂN LÀNG, FOCUSSCENEAREA

- [ ] Tuyển dân: giá, tối đa theo sức chứa, vai trò theo dải (Stone/Bronze/Iron) đúng; buff dân đúng.
- [ ] Sprite dân làng **không cầm công cụ**; công cụ do FocusSceneArea tự đặt khi làm việc, đúng loại theo nghề.
- [ ] FocusSceneArea chạy mượt, dân đi lại bình thường; **tab ẩn/ popup đóng không rò interval** (kiểm tra CPU trong Task Manager của Chrome).
- [ ] Dân làng Era cũ không biến mất sau chuyển Era.

## 8. CHUYỂN ERA (ERA-3c)

- [ ] **P0** Điều kiện sẵn sàng: cần **đủ Coins phí** VÀ **đủ tổng phút Focus tối thiểu**; thiếu một trong hai thì không chuyển được, UI nói rõ còn thiếu gì.
- [ ] Phút Focus được tính đúng: phiên hoàn tất có tính, **phiên Give Up/ thất bại không tính**.
- [ ] Modal 2 bước: hiển thị đúng phí, tiến độ phút; **hủy ở bước 1**, **hủy ở bước 2** không mất Coins.
- [ ] **P0** Đóng popup giữa hai bước; mở 2 popup/ tab cùng lúc bấm chuyển; bấm đúp: Coins chỉ bị trừ **một lần**, Era chỉ đổi một lần.
- [ ] **P0** Coins đổi giữa hai bước (ví dụ tiêu bớt): kiểm tra lại, không cho chuyển nếu thiếu.
- [ ] **P0** Save lỗi/ service worker chết đúng lúc chuyển: không mất Coins, không nửa vời (rollback hoặc hoàn tất).
- [ ] Sau khi sang Bronze: catalog đổi, `maxLv` và giới hạn xây tăng, cap buff cập nhật, công trình cũ **giữ nguyên skin** cho tới khi vượt dải; Awards, Quests, Stats, Map, thông báo đúng.
- [ ] Không nhảy cách Era; Bronze→Iron chỉ khi đã ở Bronze.
- [ ] **P0** **Cờ tắt (bản A):** không thấy nút/ modal/ nội dung Era sau ở bất cứ đâu.
- [ ] **P0** Đường lui: tắt cờ sau khi đã sang Bronze → dữ liệu và công trình Bronze không mất, UI không vỡ.

## 9. BẢN ĐỒ & MỞ ĐẤT

- [ ] Chọn chunk kề đất đã mở, bước xác nhận trước khi trả tiền, mở xong có hiệu ứng rung nhẹ và cây bị chặt.
- [ ] Giá mở đất tăng đúng quy luật, bị giới hạn theo level người chơi.
- [ ] Zoom/ kéo bản đồ, nhiều công trình (≥ 15): vẫn mượt.
- [ ] Đặt công trình gần mép đất, chunk mới mở: không lệch tọa độ.

## 10. QUESTS, AWARDS, STATS, REWARDHELP

- [ ] Quest: tiến độ cập nhật đúng sau phiên, nhận thưởng đúng, reset hằng ngày đúng.
- [ ] Awards: ngưỡng `builder` (1/3/6/10/15), `master_builder` (1/3/5/7/9) đúng theo tổng 23 công trình; award Iron (5 cái) kích hoạt đúng điều kiện; icon hiển thị (ghi lại icon nào còn là tạm).
- [ ] StatsView: số liệu khớp thực tế (tổng phút, Coins, số phiên); Focus Stats mở đúng điều kiện.
- [ ] RewardHelpModal: bảng hằng số và trần khớp với số thật trong game.

## 11. NGÔN NGỮ & GIAO DIỆN

- [ ] Chuyển EN ↔ VI: không còn key thô (ví dụ `building.xxx`), không chuỗi hardcode tiếng Anh/ Việt lẫn lộn.
- [ ] Chuỗi dài (tên công trình theo dải) không tràn nút/ khung ở EN và VI.
- [ ] Tỉ lệ hiển thị 100%/125%/150%: popup không vỡ, pixel art sắc nét (không nhòe).
- [ ] Màu/ tương phản đọc được; hover/ focus bàn phím cơ bản.

## 12. DỮ LIỆU & ĐỘ BỀN

- [ ] Xuất/ nhập dữ liệu (nếu có): nhập lại save xuất ra cho kết quả y hệt.
- [ ] Cài lại extension (gỡ rồi cài): ghi lại hành vi dữ liệu theo thiết kế.
- [ ] **P0** Không dữ liệu game nào nằm trong `localStorage`; chỉ dùng `chrome.storage`.
- [ ] Dung lượng lưu trữ hợp lý sau nhiều ngày chơi; không phình bất thường.
- [ ] Dữ liệu hỏng giả lập (sửa tay một trường): game xử lý an toàn, không crash vòng lặp.

## 13. HIỆU NĂNG & TÀI NGUYÊN

- [ ] CPU/ RAM khi để Focus 30–60 phút với popup mở và đóng (Task Manager của Chrome).
- [ ] Không có interval/ timer chạy khi popup đóng ngoài cái cần thiết (service worker).
- [ ] Map lớn + nhiều dân: không giật; không rò bộ nhớ khi chuyển tab nhiều lần.

## 14. HỒI QUY CÁC MỐC TRƯỚC (từ 5C-1 trở đi)

- [ ] Mọi mục ở `docs/QA_ERA_ADVANCE.md` (bản của AI Studio).
- [ ] Các luồng cũ vẫn chạy: Quest wiring, QuestView/ StatsView, Awards tab, thanh điều hướng Quests – Focus – Map – Awards – Stats.
- [ ] Dev God Mode **không có dấu vết trong bản dist** (bản phát hành): mở `dist/`, tìm chuỗi `God Mode`/ preset dev → không thấy.

---

## TIÊU CHÍ PASS/ FAIL ĐỢT QA

- **PASS:** 0 lỗi P0; lỗi P1 còn lại đã được ghi vào backlog và chủ dự án chấp nhận; P2 tùy ý.
- **FAIL:** bất kỳ lỗi P0 (mất dữ liệu/ Coins, kẹt state, sai thưởng, phiên chạy đôi, lộ nội dung khi cờ tắt).
- Sau khi PASS: mới đổi hằng số `ERA_ADVANCE_ENABLED` theo `docs/RELEASE_ERA_ADVANCE.md`.

## MẪU BÁO LỖI

```
Mã mục: (ví dụ 8-3)        Mức: P0/P1/P2
Bản build: A (cờ tắt) / B (cờ bật)     Chrome: __   Hệ điều hành: __   Tỉ lệ hiển thị: __
Save dùng: (v7 cũ / mới tinh / đã ở Bronze)
Các bước tái hiện:
1.
2.
Kết quả mong đợi:
Kết quả thực tế:
Console (dán lỗi đỏ nếu có):
Ảnh/ video:
```
