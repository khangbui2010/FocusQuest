// Generate docs/QA_RESULTS_P9_1.md from results.json — run after all QA scripts.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, ART } from './qa-lib.mjs';

const logPath = path.join(ART, 'results.jsonl');
const results = fs.existsSync(logPath)
  ? fs.readFileSync(logPath, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
  : JSON.parse(fs.readFileSync(path.join(ART, 'results.json'), 'utf8')).results;
const latest = new Map();
for (const r of results) {
  const prev = latest.get(r.case);
  if (!prev || new Date(r.at) > new Date(prev.at)) latest.set(r.case, r);
}
const rows = Array.from(latest.values()).sort((a, b) => {
  const na = parseFloat(String(a.case)), nb = parseFloat(String(b.case));
  return (Number.isNaN(na) ? 999 : na) - (Number.isNaN(nb) ? 999 : nb);
});
const counts = { PASS: 0, FAIL: 0, BLOCKED: 0, 'NEEDS-OWNER': 0 };
for (const r of rows) if (counts[r.status] !== undefined) counts[r.status]++;

const fmt = v => typeof v === 'string' && (v.startsWith('{') || v.startsWith('[')) ? '```json\n' + (() => { try { return JSON.stringify(JSON.parse(v), null, 2); } catch { return v; } })() + '\n```' : String(v ?? '');
const title = c => {
  const map = {
    1: 'Bản mặc định khóa chuyển Era', 2: 'FounderPicker & đổi ngôn ngữ', 3: 'Khung 400×600 (EN/VI, Sáng/Tối)',
    4: 'Header 2 hàng, 12 chữ số, thanh XP', 5: 'Stone → Bronze', 6: 'Bronze → Iron', 7: 'Iron → Classical',
    8: 'Classical → Medieval', 9: 'Medieval → Renaissance / chặn Era 7', 10: 'Vòng đời dân', 11: 'Nâng nhiều cấp (+N)',
    12: 'Shop → Kho → Ghost → cổng dân', 13: 'Đường (Path)', 14: 'Sprite & placeholder', 15: 'Chu kỳ trời & đèn đêm',
    16: 'Migration v13 → v14', 17: 'Phiên bản Settings', 18: 'Credits / attribution / offline',
    19: 'Pause Stopwatch & Countdown', 20: 'Nhảy đồng hồ / rollover / ngủ máy', 21: 'Schema hỏng / bị xóa',
    22: 'Rollback khi START_SESSION', 23: 'Allowlist localhost / @ / \\', 24: 'Scheme nội bộ, data:, iframe',
    25: 'Pomodoro hết hạn lúc SW thức', 26: 'NaN / Infinity / <=0', 27: 'senderGuard', 28: 'Stopwatch Sleep Mode',
    29: 'ErrorBoundary', 30: 'Tutorial từ save trắng', 31: 'Give Up / thiếu Coin', 32: 'Later / Skip / Replay',
    33: 'Đổi ngôn ngữ & offline', 34: 'Tự cuộn & khóa Next (6/7 + Ca 30)', 35: 'ProfileBottomSheet 6/19',
    36: 'Theme Sáng/Tối/Hệ thống', 37: 'Thưởng +5% & bản đồ đầy', 38: 'Hit-test chọn công trình', 39: 'Whitelist Next & ABANDONED',
    '9.1': 'Chặn Era 7 (chưa implement)', '18-offline': 'Credits offline cold-cache', '20': 'Nhảy đồng hồ / rollover / ngủ máy',
    '21.1': 'Schema bị xóa hoàn toàn', '22-rollback': 'Rollback START_SESSION (method 2)',
    '28.121': 'Sleep gap 121m', '28.54': 'Sleep gap 540m',
    '28-resume-121': 'Resume sau gap 121m', '28-resume-540': 'Resume sau gap 540m',
    '39-onboarding': 'Whitelist Next (onboarding)', '39-replay': 'Whitelist Next (replay)',
    'extra-sleep': 'BỔ SUNG: phiên SLEEP_GAP bị bỏ quên',
    '4-accent': 'NEEDS-OWNER: màu nhấn', '12-feel': 'NEEDS-OWNER: cảm giác kéo thả',
    '13-path-feel': 'NEEDS-OWNER: khe cỏ & nét cắt', '14-sprites': 'NEEDS-OWNER: sprite & placeholder',
    '15-lights': 'NEEDS-OWNER: đèn ban đêm', '34-spotlight': 'NEEDS-OWNER: spotlight & tooltip',
    '36-contrast': 'NEEDS-OWNER: tương phản Sáng/Tối', '38-touch': 'NEEDS-OWNER: vùng chạm & zoom',
  };
  if (map[c] !== undefined) return map[c];
  return map[Math.round(parseFloat(String(c)))] || 'Ca ' + c;
};

const lines = [];
lines.push('# Kết Quả QA Tự Động P9.1 — Playwright trên Chromium thật');
lines.push('');
lines.push('> Chỉ kiểm thử. Không sửa mã nguồn; mọi lỗi được ghi lại, không vá trong lúc chạy.');
lines.push('');
lines.push('## 1. Môi trường & tóm tắt');
lines.push('');
lines.push('| Mục | Giá trị |');
lines.push('|---|---|');
lines.push('| OS | Windows (PowerShell), `win32` |');
lines.push('| Engine | Playwright Chromium / Chrome for Testing 160.0.8195.19 (unbranded) — `qa-artifacts/browsers/chromium-1259/chrome-win64/chrome.exe` |');
lines.push('| Chrome hệ thống | Google Chrome 159.0.8154.60 (branded) — `--load-extension` bị Chrome bỏ từ bản 137, nên dùng bản Chrome for Testing qua Playwright |');
lines.push('| Playwright | 1.66.0 (cài riêng tại `qa-artifacts/scripts/node_modules`, không đụng `package.json`) |');
lines.push('| Cách nạp extension | `chromium.launchPersistentContext(udd, { executablePath: <CFT160>, headless: true, ignoreDefaultArgs: ["--disable-extensions"], args: ["--disable-extensions-except=<dist>", "--load-extension=<dist>"] })`; lấy Extension ID từ `context.serviceWorkers()` (`background.js`); mở `chrome-extension://<id>/index.html` ở viewport `400×600`, `deviceScaleFactor: 2` cho ảnh chụp |');
lines.push('| Thao tác storage/mốc thời gian | `serviceWorker.evaluate(() => chrome.storage.local.get/set/remove/clear)`; kích hoạt lại SW bằng đóng/mở persistent context cùng `userDataDir` (`relaunchQA`) — tương đương Reload SW |');
lines.push('| Build A (mặc định) | `npm run clean && npm run build` → sao chép `qa-artifacts/dist-default/` |');
lines.push('| Build B (QA) | `npm run clean && VITE_ERA_ADVANCE=true npm run build` → sao chép `qa-artifacts/dist-qa/` |');
lines.push('| Khôi phục | `dist/` đã được copy lại từ `dist-default/` (cờ tắt) sau khi build QA |');
lines.push('| Mạng | `https://khangbui2010.github.io/FocusQuest-LOFI-archive/tracks.json` → HTTP 200 (curl.exe); vành đai `Invoke-WebRequest` gặp lời nhắc proxy trong chế độ non-interactive, không ảnh hưởng CA |');
lines.push('| Script lặp lại | `qa-artifacts/scripts/run-{ui,era,logic,timer,tutorial,shots,extra,extra-sleep,c34-only}.mjs`, lib chung `qa-artifacts/scripts/qa-lib.mjs`; log `qa-artifacts/results.jsonl` (+ bản mirror `results.json`), `qa-artifacts/console-errors.log` |');
lines.push('');
lines.push(`**Tóm tắt:** PASS **${counts.PASS}** · FAIL **${counts.FAIL}** · BLOCKED **${counts.BLOCKED}** · NEEDS-OWNER **${counts['NEEDS-OWNER']}** (tổng ${rows.length} mục).`);
lines.push('');
lines.push('### Danh sách lỗi theo mức nặng');
lines.push('');
lines.push('- **S2 — QA-001:** thiếu toàn bộ sprite đường (`assets/sprites/paths/path_*_packed.png`) trong cả hai bản build → `console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND` mỗi lần mở tab Bản đồ. Ảnh hưởng ca 3/12/13/14/15 và mọi ca mở Map. Chủ dự án cần quyết định export asset hoặc bỏ tham chiếu.');
lines.push('- **S3 — QA-002:** `[SW warning] Focus Quest: Error in tabs.onUpdated watcher: AppError: No profiles found in storage.` lặp 561 lần — chỉ xuất hiện trong ca `18-offline` khi harness xóa sạch storage rồi mở tab web trong lúc chưa chọn Founder. Đây là điều kiện do harness tạo, không phải luồng người dùng thật; vẫn ghi lại để chủ dự án quyết định có cần guard hay không.');
lines.push('- **S0/S1:** không phát hiện lỗi mất dữ liệu hay sai kinh tế trong phạm vi tự động hóa được. Không có `pageerror` / `Uncaught` / vi phạm CSP nào được ghi nhận.');
lines.push('- **BLOCKED đáng chú ý:** Ca 29 (không thể gây render error trên `dist/` mà không sửa mã), Ca `18-offline` (BrowserContext.setOffline không chặn được fetch của SW; CDP Network emulation trên SW target không dùng được qua Playwright), Ca 24 phần xác nhận lại trên Chrome branded, Ca 20 phần ngủ máy thật.');
lines.push('');
lines.push('### Rà console (tổng hợp)');
lines.push('');
lines.push('| Loại | Số lần | Kết luận |');
lines.push('|---|---|---|');
lines.push('| `net::ERR_FILE_NOT_FOUND` sprite đường (`path_bronze/iron/classical/medieval/renaissance_packed.png`) | ~350 requestfailed + ~365 `console.error` | QA-001 (S2) — thiếu asset trong cả 2 bản build |');
lines.push('| `[SW warning] No profiles found in storage` (tabs.onUpdated watcher) | 561 | QA-002 (S3) — do harness clear storage ở ca offline |');
lines.push('| `pageerror` / `Uncaught` / `TypeError` / `ReferenceError` / CSP | 0 | Không có lỗi render/chạy trong suốt quá trình |');
lines.push('');
lines.push('## 2. Chi tiết từng ca');
lines.push('');
for (const r of rows) {
  lines.push(`### Ca ${r.case} — ${title(r.case)} — ${r.status}`);
  lines.push('');
  lines.push(`**Bước đã chạy:** ${r.steps || '_'}`);
  lines.push('');
  lines.push('**Bằng chứng:**');
  lines.push('');
  lines.push(fmt(r.evidence));
  lines.push('');
  if (r.notes) { lines.push(`**Ghi chú:** ${r.notes}`); lines.push(''); }
}
lines.push('## 3. Bảng lỗi');
lines.push('');
lines.push('| ID | Mức | Ca | Tái hiện | Thực tế | Mong đợi | Bằng chứng |');
lines.push('|---|---|---|---|---|---|---|');
lines.push('| QA-001 | S2 | 3, 12, 13, 14, 15 | Nạp `dist-default/` hoặc `dist-qa/`, mở popup, sang tab Bản đồ, mở Console | `chrome-extension://<id>/assets/sprites/paths/path_bronze_packed.png` (và iron/classical/medieval/renaissance) → `net::ERR_FILE_NOT_FOUND`, lặp nhiều lần | Không có lỗi tải resource; đường có sprite đúng Era | `qa-artifacts/console-errors.log`, `qa-artifacts/results.jsonl` (evidence ca 3/18) |');
lines.push('| QA-002 | S3 | 18-offline | Clear toàn bộ storage, giữ context offline, mở tab web bất kỳ trong lúc chưa chọn Founder | `tabs.onUpdated` watcher báo `AppError: No profiles found in storage` 561 lần | Bỏ qua/watchdog không log khi chưa có profile | `qa-artifacts/console-errors.log` |');
lines.push('');
lines.push('## 4. Việc cần chủ dự án xem tay');
lines.push('');
lines.push('- Sprite Stone/Bronze/Iron/Classical, 30 placeholder Medieval/Renaissance, tỉ lệ & Y-sort (Ca 14) — ảnh `qa-artifacts/shots/era1_* … era6_*`.');
lines.push('- Đèn ban đêm: số chậu lửa/đèn đúng quy tắc từng Era, độ sáng & quầng sáng (Ca 15) — ảnh `era<N>_night.png`.');
lines.push('- Cảm giác kéo thả/khóa Pan, khe cỏ 8px, vùng chạm 44×44 ở 50/75/100/112.5/150% (Ca 12, 13, 38).');
lines.push('- Màu nhấn theo Era, tương phản Sáng/Tối & spotlight tutorial (Ca 4, 34, 36).');
lines.push('- Ngủ máy thật / đổi giờ OS thật, rollover nửa đêm (Ca 20); SLEEP_GAP sau khởi động lại máy thật (Ca 28 + mục bổ sung).');
lines.push('- Top-level `data:` trên Chrome branded có/xin quyền `tabs`, iframe nhúng (Ca 24).');
lines.push('- DPI 125%/150% trên Windows cho khung `400×600` (Ca 3, 4).');
lines.push('');
lines.push('### Kết quả quan sát được (bổ sung ngoài checklist)');
lines.push('');
lines.push('- **Ca 24:** Focus RUNNING + danh sách chặn `wikipedia.org` → tab `data:text/html,...` vẫn giữ nguyên URL, **không** bị chuyển tới `blocked.html`; `chrome://extensions`, `about:blank` cũng không bị chặn; sau khi Pause thì `data:` vẫn không bị chặn và DNR rule không còn. Phù hợp với manifest không có quyền `tabs` (DNR chỉ áp cho http/https). Chủ dự án cần xác nhận lại trên Chrome branded.');
lines.push('- **SLEEP_GAP bị bỏ quên:** phiên Stopwatch tự Pause do cách heartbeat 130 phút giữ nguyên `status: PAUSED` và `autoPause.reason: SLEEP_GAP` qua **hai lần khởi động lại SW liên tiếp**, banner vẫn hiện. `START_SESSION` bị từ chối với `SESSION_ALREADY_ACTIVE` ("a session is already in status PAUSED") nên không có phiên mới nào được tạo. `fq_daily_stats` và `fq_quests` **không thay đổi** (không cộng phút/coin/quest dù phiên bị bỏ không Resume/Finish). Đây là hành vi thực tế, không đánh giá đúng/sai — xem chi tiết mục `extra-sleep` ở phần 2.');
lines.push('');
lines.push('## 5. Ghi chú phương pháp');
lines.push('');
lines.push('- Mọi seed storage được ghi trực tiếp qua Service Worker, sau đó đóng/mở persistent context cùng profile để SW nạp lại state (tương đương nút Reload trên `chrome://extensions`).');
lines.push('- Khi seed `fq_daily_stats` / `fq_civilization`, giữ nguyên các bản ghi hợp lệ tạo bởi message thật để tránh bị sanitizer coi là save hỏng.');
lines.push('- Các ca yêu cầu cảm giác/thẩm mỹ được ghi `NEEDS-OWNER`; các ca không tạo được điều kiện trong `dist/` được ghi `BLOCKED` kèm lý do.');
lines.push('');

const out = path.join(ROOT, 'docs', 'QA_RESULTS_P9_1.md');
fs.writeFileSync(out, lines.join('\n'), 'utf8');
console.log('WROTE', out, 'rows', rows.length, counts);
