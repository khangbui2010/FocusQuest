// Append NEEDS-OWNER entries for aesthetic items that cannot be machine-judged.
import { record, setRunTag, ART, SHOTS } from './qa-lib.mjs';
import fs from 'node:fs';
setRunTag('owner');
const shots = fs.existsSync(SHOTS) ? fs.readdirSync(SHOTS).filter(f => f.endsWith('.png')).sort() : [];
const shotList = shots.map(f => 'qa-artifacts/shots/' + f).join(', ');
record('4-accent', 'NEEDS-OWNER', 'Soi màu nhấn (border, badge Era, badge Lv, thanh XP) qua 11 Era ở Sáng/Tối',
  'Máy đo được định dạng số & kẹp XP (xem Ca 4); màu nhấn cần mắt chủ dự án.',
  'Không đánh giá đẹp/xấu theo yêu cầu nhiệm vụ.');
record('12-feel', 'NEEDS-OWNER', 'Cảm giác kéo bản đồ khi data-pan-locked=true/false, preview xanh/đỏ',
  'Message-level ghost/crew đã kiểm ở Ca 12; cảm giác kéo thả cần tay người.', '');
record('13-path-feel', 'NEEDS-OWNER', 'Khe cỏ 8px giữa 2 hàng đường, nét cắt/nối, giữ gạch Era cũ sau chuyển đại',
  'Logic path (khóa Era, đặt, cắt, xóa) kiểm bằng machine ở Ca 13; hiển thị khe cỏ cần mắt.', '');
record('14-sprites', 'NEEDS-OWNER', 'Tỉ lệ sprite, Y-sort, 30 placeholder Medieval/Renaissance',
  'Ảnh chụp hệ thống: ' + (shotList || 'chưa có'), 'Không đánh giá đẹp/xấu.');
record('15-lights', 'NEEDS-OWNER', 'Quy tắc sáng/tối từng công trình Era 1–6, quầng sáng Hải đăng Pharos',
  'Đếm [data-lit] bằng máy ở Ca 15; ảnh day/night cho 6 Era.', '');
record('34-spotlight', 'NEEDS-OWNER', 'Tự cuộn mượt, thẻ tooltip không đè spotlight, căn chỉnh mũi tên',
  'Trạng thái disabled/aria-disabled 7 bước kiểm máy ở Ca 34.', '');
record('36-contrast', 'NEEDS-OWNER', 'Tương phản Sáng/Tối, không chớp trắng khi mở popup/blocked.html',
  'EmulateMedia + reload kiểm máy ở Ca 36; cảm nhận thị giácNeed owner.', '');
record('38-touch', 'NEEDS-OWNER', 'Cảm giác chạm vùng 44×44, mép spotlight, zoom 50/75/100/112.5/150%',
  'Click tâm footprint kiểm máy ở Ca 38; các điểm biên cần tay người.', '');
console.log('DONE mark-owner');
