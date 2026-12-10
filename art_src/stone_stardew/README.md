# Stone Age — bản vẽ lại theo kiểu Stardew (thử nghiệm, CHƯA tích hợp)

Ánh sáng từ trên-trái, viền nâu sẫm, 3-4 sắc độ mỗi mặt, bóng đổ dưới chân, công trình CAO HƠN phần đất chiếm (neo đáy).

| sprite | footprint | phần đất (px) | kích thước sprite (px) | nhô lên trên footprint (px) |
|---|---|---|---|---|
| line_provisions_l1_5 | 2x2 | 32x32 | 32x48 | 16 |
| line_wisdom_l1_5 | 2x2 | 32x32 | 32x56 | 24 |
| line_dwelling_l1_5 | 3x3 | 48x48 | 48x64 | 16 |
| line_hearth_l1_5 | 1x1 | 16x16 | 16x16 | 0 |
| line_monument_l1_5 | 1x1 | 16x16 | 16x32 | 16 |

Số màu đã dùng: 37 (bảng 26 màu hiện tại KHÔNG đủ cho kiểu này, cần chủ dự án quyết định mở rộng bảng màu).

Lưu ý: sprite chỉ đúng khi renderer neo đáy sprite vào hàng ô cuối của footprint và cho phần nhô lên che các ô phía sau (y-sort với dân làng).
Mã nguồn vẽ: stone_sdv.py + sdvlib.py (chạy `python3 stone_sdv.py`).