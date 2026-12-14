// Lập data/du-an/<id>/cong-trinh-dac-biet.json từ dữ liệu thật rồi in bảng. Không ghi đè tệp đã có (chủ dự án sửa tay) trừ khi --ghi-de.
// --cap-nhat-hien-trang: chỉ thêm / sửa trường hienTrang của các dòng đã có (theo chỗ đặt), giữ nguyên mọi trường khác (tên chủ dự án đã sửa).
// Dùng: node scripts/dot-2/lap-cong-trinh-dac-biet.mjs --du-an <id> [--data data] [--ghi-de | --cap-nhat-hien-trang]
import fs from 'node:fs/promises';
import path from 'node:path';
import { createStore } from '../../server/store.mjs';
import { writeJsonAtomic } from '../../server/tiles/io.mjs';
import { lapBangCongTrinh, hienTrangTheoLo, GHI_CHU, TEN_TEP } from '../../server/tiles/cong-trinh-dac-biet.mjs';

const args = process.argv.slice(2);
const val = ten => { const i = args.indexOf(ten); return i >= 0 ? args[i + 1] : undefined; };
const duAn = val('--du-an');
const data = val('--data') ?? 'data';
const ghiDe = args.includes('--ghi-de');
const capNhatHienTrang = args.includes('--cap-nhat-hien-trang');
if (!duAn) { console.error('Thiếu --du-an <id>. Dùng: node scripts/dot-2/lap-cong-trinh-dac-biet.mjs --du-an <id> [--data data] [--ghi-de | --cap-nhat-hien-trang]'); process.exit(2); }

const file = path.join(data, 'du-an', duAn, TEN_TEP);
const coSan = await fs.stat(file).then(() => true, () => false);
const canh = await createStore(data).readCanh(duAn);
let bang = { ghiChu: GHI_CHU, ...lapBangCongTrinh(canh) };

if (capNhatHienTrang) {
  if (!coSan) { console.error(`${file} chưa có — chạy không kèm cờ trước.`); process.exit(2); }
  const cu = JSON.parse(await fs.readFile(file, 'utf8'));
  const ht = hienTrangTheoLo(canh.congTrinh);
  let dem = 0;
  for (const c of cu.congTrinh) if (ht[c.ma] && c.hienTrang !== ht[c.ma]) { c.hienTrang = ht[c.ma]; dem++; }
  await writeJsonAtomic(file, cu);
  console.log(`Đã cập nhật hienTrang cho ${dem} dòng của ${file} (không đổi trường khác)`);
  bang = cu;
} else if (coSan && !ghiDe) {
  console.log(`${file} đã có — không ghi đè (thêm --ghi-de để ghi lại). Bảng sinh mới, chưa ghi:`);
} else {
  await writeJsonAtomic(file, bang);
  console.log(`Đã ghi ${file}`);
}

const cot = ['ma', 'ten', 'congNang', 'moHinh', 'nguon', 'hienTrang'];
const dong = bang.congTrinh.map(c => cot.map(k => String(c[k] ?? '—')));
const rong = cot.map((k, i) => Math.max(k.length, ...dong.map(d => [...d[i]].length)));
const in1 = d => d.map((s, i) => s + ' '.repeat(rong[i] - [...s].length)).join('  ');
console.log([in1(cot), ...dong.map(in1)].join('\n'));
console.log(`${bang.congTrinh.length} công trình; điểm: ${bang.diem.map(d => `${d.ten} (${d.lon.toFixed(6)}, ${d.lat.toFixed(6)})`).join('; ') || 'không có'}`);
