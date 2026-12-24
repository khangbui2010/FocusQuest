#!/usr/bin/env node
/**
 * Beta Release Packager for Focus Quest (P8.18 Part D).
 * 1. Runs default production build (`npm run clean && npm run build`) with NO QA flag.
 * 2. Scans `dist/` to ensure zero `*.map`, `*.pem`, `GOD MODE`, or `DEV_` code leaks.
 * 3. Creates `release/focusquest-beta-<version_name>.zip` containing `dist/` files + `README-BETA.md`.
 * 4. Verifies the generated zip archive entries before exiting 0.
 */

import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const FORBIDDEN_EXTENSIONS = ['.map', '.pem', '.key'];
const FORBIDDEN_CODE_PATTERNS = [
  { label: 'GOD MODE UI marker', regex: /GOD MODE/ },
  { label: 'DEV_ background action marker', regex: /\bDEV_[A-Z_]{3,}\b/ },
  { label: 'Private key header', regex: /BEGIN (?:RSA )?PRIVATE KEY/ },
];

export function collectFilesRecursive(dirPath) {
  const results = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

export function scanDistForForbiddenArtifacts(distDir) {
  const violations = [];
  const files = collectFilesRecursive(distDir);
  for (const filePath of files) {
    const rel = path.relative(distDir, filePath).replace(/\\/g, '/');
    const ext = path.extname(filePath).toLowerCase();
    if (FORBIDDEN_EXTENSIONS.includes(ext)) {
      violations.push(`Forbidden extension in dist/: ${rel}`);
      continue;
    }
    if (['.js', '.mjs', '.html', '.json', '.css'].includes(ext)) {
      const content = fs.readFileSync(filePath, 'utf8');
      for (const pattern of FORBIDDEN_CODE_PATTERNS) {
        if (pattern.regex.test(content)) {
          violations.push(`Forbidden ${pattern.label} found in dist/${rel}`);
        }
      }
    }
  }
  return violations;
}

export function buildBetaReadmeContent(versionName) {
  return `# Focus Quest Beta (${versionName})

## Tiếng Việt — Hướng dẫn cài đặt & cập nhật (Load unpacked)

### Cài đặt lần đầu
1. Giải nén tệp \`focusquest-beta-${versionName}.zip\` vào một thư mục cố định (ví dụ: \`Documents/FocusQuestBeta\`).
   - **Không di chuyển, đổi tên hoặc xóa thư mục này** sau khi đã cài vào Chrome (bản \`Load unpacked\` chưa có \`key\` nên ID và dữ liệu gắn chặt với đường dẫn thư mục; đổi đường dẫn sẽ mất dữ liệu).
2. Mở Chrome và truy cập \`chrome://extensions\`.
3. Bật **Chế độ dành cho nhà phát triển (Developer mode)** ở góc trên bên phải.
4. Bấm **Tải tiện ích đã giải nén (Load unpacked)** và chọn thư mục vừa giải nén (nơi có \`manifest.json\`).
5. **Lưu ý Chrome trên Windows:** Chrome có thể hiện thông báo "Tắt tiện ích ở chế độ nhà phát triển" mỗi khi khởi động lại trình duyệt — chỉ cần bấm **Hủy (Cancel)** để giữ Focus Quest hoạt động.

### Cập nhật lên bản Beta mới (giữ nguyên dữ liệu)
1. Mở Focus Quest → **Cài đặt** → **Sao lưu & Khôi phục** → **Xuất bản sao lưu (.json)** để giữ dữ liệu an toàn trước khi cập nhật.
2. Giải nén bản mới và **ghi đè vào đúng thư mục cũ** (giữ nguyên đường dẫn để Chrome giữ nguyên ID và dữ liệu cũ; nếu giải nén sang thư mục mới khác đường dẫn, Chrome sẽ tạo ID mới và dữ liệu cũ không tự chuyển sang).
3. Vào \`chrome://extensions\` → bấm biểu tượng **Tải lại (Reload)** trên thẻ Focus Quest.
4. Nếu bạn chuyển sang thư mục/máy khác hoặc ID mới, hãy mở **Sao lưu & Khôi phục** → **Nhập bản sao lưu (.json)** để khôi phục dữ liệu.

### Phạm vi bản Beta & Báo lỗi
- Bản beta mở đầy đủ đến **Thời đại Phục Hưng (Renaissance — Era 6)** với 65/65 sprite công trình hoàn chỉnh, chu kỳ ngày/đêm, bóng đổ, khí quyển và animation công trình.
- Các Thời đại từ **Industrial (Era 7)** trở đi sẽ có trong bản cập nhật kế tiếp (hiện bị chặn với thông báo giới hạn bản Beta).
- Để báo lỗi: mở **Cài đặt** → bấm **Sao chép thông tin chẩn đoán (Copy diagnostics)** và gửi kèm mô tả lỗi (nút này **không** sao chép Allowlist, URL hay tên hồ sơ của bạn).

---

## English — Install & Update Guide (Load unpacked)

### First-Time Install
1. Extract \`focusquest-beta-${versionName}.zip\` into a permanent folder (e.g., \`Documents/FocusQuestBeta\`).
   - **Do not move, rename, or delete this folder** after loading it into Chrome (without a fixed \`key\`, the unpacked extension ID and saved data are tied to the folder path; changing the path creates a new ID and loses access to old data).
2. Open \`chrome://extensions\` in Chrome.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the extracted folder (containing \`manifest.json\`).
5. **Windows Chrome note:** Chrome may display a "Disable developer mode extensions" prompt on restart — click **Cancel** to keep Focus Quest enabled.

### Updating to a Newer Beta (Preserve Data)
1. Open Focus Quest → **Settings** → **Backup & Restore** → **Export Save (.json)** before updating.
2. Extract the new release and **overwrite the existing folder** in the exact same path (keeps the same ID and data; loading from a different path loses access to old data).
3. Visit \`chrome://extensions\` and click **Reload** on Focus Quest.
4. If moving to another PC, folder path, or extension ID, import your saved \`.json\` via **Backup & Restore**.

### Beta Scope & Bug Reports
- This beta includes full progression up to the **Renaissance Era (Era 6)**; **Industrial (Era 7)** and later Eras are coming in future updates.
- To report a bug: open **Settings** → click **Copy Diagnostic Info** (this **never** includes your Allowlist, URLs, or profile names).
`;
}

function createAndVerifyZip(distDir, readmePath, zipPath) {
  const pyScript = `
import os, sys, zipfile

dist_dir, readme_path, zip_path = sys.argv[1], sys.argv[2], sys.argv[3]
forbidden_ext = ('.map', '.pem', '.key')

with zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
    for root, dirs, files in os.walk(dist_dir):
        dirs.sort()
        for name in sorted(files):
            full = os.path.join(root, name)
            rel = os.path.relpath(full, dist_dir).replace('\\\\', '/')
            zf.write(full, rel)
    zf.write(readme_path, 'README-BETA.md')

with zipfile.ZipFile(zip_path, 'r') as zf:
    names = zf.namelist()
    bad = [n for n in names if n.lower().endswith(forbidden_ext)]
    if bad:
        print('FORBIDDEN_IN_ZIP:' + ','.join(bad), file=sys.stderr)
        sys.exit(2)
    print(f'ZIP_OK:{len(names)}')
`;
  const output = execFileSync('python3', ['-c', pyScript, distDir, readmePath, zipPath], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return output.trim();
}

function main() {
  const rootDir = process.cwd();
  const distDir = path.join(rootDir, 'dist');
  const releaseDir = path.join(rootDir, 'release');

  console.log('1) Building default production bundle (capped at Renaissance, no QA flags)...');
  const cleanEnv = { ...process.env };
  delete cleanEnv.VITE_ERA_ADVANCE;
  execSync('npm run clean && npm run build', { stdio: 'inherit', env: cleanEnv });

  const manifestPath = path.join(distDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    console.error('Missing dist/manifest.json after build.');
    process.exit(1);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const rawVersion = String(manifest.version_name || manifest.version || '1.0.0').trim();
  const safeVersion = rawVersion.replace(/[^A-Za-z0-9._-]/g, '-');

  console.log(`2) Scanning dist/ for forbidden artifacts (*.map, *.pem, dev code)...`);
  const violations = scanDistForForbiddenArtifacts(distDir);
  if (violations.length > 0) {
    console.error('Packaging aborted due to violations:');
    for (const v of violations) {
      console.error(`  - ${v}`);
    }
    process.exit(1);
  }

  fs.mkdirSync(releaseDir, { recursive: true });
  const readmePath = path.join(releaseDir, 'README-BETA.md');
  const zipPath = path.join(releaseDir, `focusquest-beta-${safeVersion}.zip`);

  fs.writeFileSync(readmePath, buildBetaReadmeContent(rawVersion), 'utf8');
  if (fs.existsSync(zipPath)) {
    fs.rmSync(zipPath);
  }

  console.log(`3) Creating and verifying ${path.relative(rootDir, zipPath)}...`);
  const zipResult = createAndVerifyZip(distDir, readmePath, zipPath);
  const zipSize = fs.statSync(zipPath).size;
  console.log(`Done! ${zipResult} | ${zipPath} (${zipSize.toLocaleString('en-US')} bytes)`);
  console.log(`Companion README: ${readmePath}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main();
}
