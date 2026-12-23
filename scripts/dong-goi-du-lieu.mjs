#!/usr/bin/env node
// Đóng gói thư mục data/ (không nằm trong git) để chạy ở máy khác.
//
//   node scripts/dong-goi-du-lieu.mjs                 → du-lieu-chay.tar.gz  (đủ để chạy trang: tile hiện hành + GLB được tham chiếu + kho lớp)
//   node scripts/dong-goi-du-lieu.mjs --day-du        → du-lieu-day-du.tar.gz (cả data/: IFC gốc, thư viện GLB, bản tile cũ… ~500 MB)
//   node scripts/dong-goi-du-lieu.mjs --du-an khac    → dự án khác trong data/tiles/ (mặc định songkhoai)
//   node scripts/dong-goi-du-lieu.mjs --ra duong/dan.tar.gz
//
//   node scripts/dong-goi-du-lieu.mjs --git          → không tạo tệp nén: `git add -f` đúng phần "chạy" (data/ vẫn bị .gitignore), và gỡ khỏi git
//                                                      các bản tile / GLB cũ đã track mà không còn được dùng. Không commit.
//
// Ở máy đích: clone repo, `npm install`, giải nén ở gốc dự án (`tar -xzf du-lieu-chay.tar.gz`), `npm start`.
// Dùng lệnh `tar` có sẵn (Windows 10+, macOS, Linux). Đường dẫn trong file nén luôn tương đối gốc dự án (data/…).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const lay = (c) => { const i = args.indexOf(c); return i >= 0 ? args[i + 1] : undefined; };
const dayDu = args.includes('--day-du');
const vaoGit = args.includes('--git');
if (vaoGit && dayDu) { console.error('Lỗi: --git không đi với --day-du'); process.exit(1); }
const duAn = lay('--du-an') ?? 'songkhoai';
const ra = path.resolve(lay('--ra') ?? path.join(ROOT, dayDu ? 'du-lieu-day-du.tar.gz' : 'du-lieu-chay.tar.gz'));

const rel = (...p) => p.join('/');
const co = (p) => fs.existsSync(path.join(ROOT, p));
const thieu = (m) => { console.error('Lỗi: ' + m); process.exit(1); };

let muc;
if (dayDu) {
  if (!co('data')) thieu('không có thư mục data/');
  muc = ['data'];
} else {
  const thuMucTile = rel('data', 'tiles', duAn);
  const conTro = rel(thuMucTile, 'hien-hanh.json');
  if (!co(conTro)) thieu(`không thấy ${conTro}`);
  const { rev } = JSON.parse(fs.readFileSync(path.join(ROOT, conTro), 'utf8'));
  const banTile = rel(thuMucTile, `v${rev}`);
  if (!co(banTile)) thieu(`con trỏ hien-hanh.json trỏ tới v${rev} nhưng không có ${banTile}`);
  muc = [conTro, banTile];

  // GLB / PNG dùng chung (băm 64 hex) mà bản tile tham chiếu bằng /mo-hinh/<băm>.<đuôi>.
  const bam = new Set();
  const quet = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) quet(f);
      else if (e.name.endsWith('.json')) {
        for (const m of fs.readFileSync(f, 'utf8').matchAll(/\/mo-hinh\/([0-9a-f]{64}\.[a-z0-9]+)/g)) bam.add(m[1]);
      }
    }
  };
  quet(path.join(ROOT, banTile));
  const khongCo = [];
  for (const b of [...bam].sort()) (co(rel('data', 'mo-hinh', b)) ? muc : khongCo).push(co(rel('data', 'mo-hinh', b)) ? rel('data', 'mo-hinh', b) : b);
  console.log(`Bản tile v${rev}, ${bam.size - khongCo.length}/${bam.size} tệp mo-hinh được tham chiếu`);
  if (khongCo.length) console.warn('Cảnh báo: thiếu trong data/mo-hinh/: ' + khongCo.join(', '));
  // Kho lớp (server/kho/): chạy `npm run kho -- don` trước cho nhẹ. Không đưa vào git: máy kia tự nhập lại từ ô thô.
  if (!vaoGit && co(rel('data', 'kho', duAn))) muc.push(rel('data', 'kho', duAn));
}

if (vaoGit) {
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
  const giu = new Set(muc);
  const dangTheoDoi = git('ls-files', '-z', '--', 'data').split('\0').filter(Boolean);
  // Tệp đã track dưới data/ mà không thuộc bộ "chạy" hiện tại → gỡ khỏi chỉ mục (không xoá trên đĩa).
  const cu = dangTheoDoi.filter((f) => !muc.some((m) => f === m || f.startsWith(m + '/')));
  if (cu.length) git('rm', '-r', '-q', '--cached', '--', ...cu);
  git('add', '-f', '--', ...giu);
  console.log(`git: thêm bộ "chạy" (${muc.length} mục), gỡ ${cu.length} tệp cũ khỏi chỉ mục. Chưa commit: xem \`git status --short | head\`.`);
  process.exit(0);
}

fs.rmSync(ra, { force: true });
// Tên tệp qua tệp danh sách để khỏi vượt giới hạn dòng lệnh.
const ds = `.ds-dong-goi-${process.pid}.txt`;
fs.writeFileSync(path.join(ROOT, ds), muc.join('\n') + '\n');
try {
  // Chạy tar ở gốc dự án với đường dẫn tương đối: GNU tar (Git Bash) hiểu 'e:\...' là máy từ xa.
  // data/quan-tri: tài khoản và tệp đang tải lên của trang quản lý, không rời khỏi máy
  execFileSync('tar', ['-czf', path.relative(ROOT, ra) || ra, '--exclude=data/quan-tri', '-T', ds], { cwd: ROOT, stdio: 'inherit' });
} finally { fs.rmSync(path.join(ROOT, ds), { force: true }); }
const mb = (fs.statSync(ra).size / 1048576).toFixed(1);
console.log(`Xong: ${ra} (${mb} MB)\nMáy đích: giải nén ở gốc dự án → tar -xzf ${path.basename(ra)}`);
