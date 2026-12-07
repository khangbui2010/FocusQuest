# QUY ƯỚC QUẢN LÝ TÀI LIỆU & BÁO CÁO (FOCUS QUEST)

Từ **Milestone DOC-1** trở đi (và chuẩn hóa nhãn Phase theo [`docs/ROADMAP.md`](./ROADMAP.md)), toàn bộ repo tuân theo quy ước gọn sạch sau (không còn tạo chuỗi `respond_*_prev.md` ở thư mục gốc):

1. **Thư mục gốc chỉ giữ đúng `1` báo cáo hiện tại:**
   - `/respond.md` luôn là báo cáo của **mốc vừa hoàn thành gần nhất** (tiêu đề dùng mã chuẩn `P<phase>.<bước>` + mã cũ trong ngoặc nếu cần, kèm cập nhật `docs/ROADMAP.md` sau mỗi milestone). Không giữ bất kỳ tệp `respond_*_prev.md` nào ở thư mục gốc.

2. **`docs/reports/` chỉ giữ tối đa `6` báo cáo gần nhất (ngoài `/respond.md`):**
   - Đặt tên theo **nội dung mốc thật** dạng `report_<mã mốc>.md` (ví dụ `report_5c3.md`, `report_5g2.md`, `report_era2.md`).

3. **Quy trình xoay vòng khi bắt đầu / kết thúc một mốc mới:**
   - **Bước 1 — Lưu báo cáo mốc trước vào `docs/reports/`:** Di chuyển `/respond.md` hiện tại sang `docs/reports/report_<mã mốc trước>.md` (đặt tên đúng theo nội dung bên trong báo cáo đó).
   - **Bước 2 — Chốt digest trước khi lưu trữ:** Nếu `docs/reports/` vượt quá `6` tệp, lấy tệp cũ nhất trong `docs/reports/`:
     - Thêm khối tóm tắt của mốc đó vào [`docs/MILESTONE_DIGEST.md`](./MILESTONE_DIGEST.md) (nếu chưa có).
     - Di chuyển tệp đó sang `docs/reports_archive/` và cập nhật bảng ánh xạ trong [`docs/reports_archive/INDEX.md`](./reports_archive/INDEX.md).
   - **Bước 3 — Ghi báo cáo mới:** Viết báo cáo của mốc vừa làm vào `/respond.md`.

4. **`PROJECT_STATUS.md` luôn là Snapshot hiện tại (`<= ~20 KB`):**
   - Chỉ ghi trạng thái mốc hiện tại, kết quả kiểm định mới nhất, cờ/kill switch đang bật/tắt, việc chủ dự án cần làm tay, backlog và liên kết tài liệu.
   - Mọi lịch sử quyết định và chi tiết kỹ thuật các mốc cũ ghi vào `docs/MILESTONE_DIGEST.md` (không nhồi dài vào `PROJECT_STATUS.md`).

5. **Không lọt vào gói phát hành Chrome (`dist/`):**
   - `vite.config.ts` chỉ đóng gói từ `index.html`, `src/` và `public/`; mọi tài liệu trong `docs/` (`reports/`, `reports_archive/`, `MILESTONE_DIGEST.md`, `WORKFLOW.md`) không bao giờ được sao chép vào `dist/`.
