// Lập data/du-an/<id>/cong-trinh-dac-biet.json từ dữ liệu thật rồi in bảng. Không ghi đè tệp đã có (chủ dự án sửa tay) trừ khi --ghi-de.
// Dùng: node scripts/dot-2/lap-cong-trinh-dac-biet.mjs --du-an <id> [--data data] [--ghi-de]
import fs from 'node:fs/promises';
import path from 'node:path';
import { createStore } from '../../server/store.mjs';
import { writeJsonAtomic } from '../../server/tiles/io.mjs';
import { lapBangCongTrinh, GHI_CHU, TEN_TEP } from '../../server/tiles/cong-trinh-dac-biet.mjs';

const args = process.argv.slice(2);
const val = ten => { const i = args.indexOf(ten); return i >= 0 ? args[i + 1] : undefined; };
const duAn = val('--du-an');
const data = val('--data') ?? 'data';
const ghiDe = args.includes('--ghi-de');
if (!duAn) { console.error('Thiếu --du-an <id>. Dùng: node scripts/dot-2/lap-cong-trinh-dac-biet.mjs --du-an <id> [--data data] [--ghi-de]'); process.exit(2); }

const file = path.join(data, 'du-an', duAn, TEN_TEP);
const coSan = await fs.stat(file).then(() => true, () => false);
const bang = { ghiChu: GHI_CHU, ...lapBangCongTrinh(await createStore(data).readCanh(duAn)) };

if (coSan && !ghiDe) {
  console.log(`${file} đã có — không ghi đè (thêm --ghi-de để ghi lại). Bảng sinh mới, chưa ghi:`);
} else {
  await writeJsonAtomic(file, bang);
  console.log(`Đã ghi ${file}`);
}

const cot = ['ma', 'ten', 'congNang', 'moHinh', 'nguon'];
const dong = bang.congTrinh.map(c => cot.map(k => String(c[k] ?? '—')));
const rong = cot.map((k, i) => Math.max(k.length, ...dong.map(d => [...d[i]].length)));
const in1 = d => d.map((s, i) => s + ' '.repeat(rong[i] - [...s].length)).join('  ');
console.log([in1(cot), ...dong.map(in1)].join('\n'));
console.log(`${bang.congTrinh.length} công trình; điểm: ${bang.diem.map(d => `${d.ten} (${d.lon.toFixed(6)}, ${d.lat.toFixed(6)})`).join('; ') || 'không có'}`);
