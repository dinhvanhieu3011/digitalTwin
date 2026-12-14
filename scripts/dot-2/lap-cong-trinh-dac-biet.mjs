// Lập data/du-an/<id>/cong-trinh-dac-biet.json từ dữ liệu thật rồi in bảng. Không ghi đè tệp đã có (chủ dự án sửa tay) trừ khi --ghi-de.
// --cap-nhat-hien-trang: chỉ thêm / sửa trường hienTrang của các dòng đã có (theo chỗ đặt) và điền moHinh cho dòng đang null mà lô nay đã có chỗ đặt;
// giữ nguyên mọi trường khác (tên chủ dự án đã sửa). Tệp được kiểm bằng docBangCongTrinh; không có thay đổi thì không ghi lại.
// Dùng: node scripts/dot-2/lap-cong-trinh-dac-biet.mjs --du-an <id> [--data data] [--ghi-de | --cap-nhat-hien-trang]
import fs from 'node:fs/promises';
import path from 'node:path';
import { createStore } from '../../server/store.mjs';
import { writeJsonAtomic } from '../../server/tiles/io.mjs';
import { lapBangCongTrinh, docBangCongTrinh, hienTrangTheoLo, GHI_CHU, TEN_TEP } from '../../server/tiles/cong-trinh-dac-biet.mjs';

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
  let cu;
  try { cu = await docBangCongTrinh(data, duAn); } catch (e) { console.error(e.message); process.exit(2); }
  const ht = hienTrangTheoLo(canh.congTrinh);
  const moHinhTheoLo = new Map();
  for (const c of canh.congTrinh) { const ma = c?.thuocTinh?.lo; if (typeof ma === 'string' && typeof c.moHinh === 'string' && !moHinhTheoLo.has(ma)) moHinhTheoLo.set(ma, c.moHinh); }
  let dem = 0, demMoHinh = 0;
  for (const c of cu.congTrinh) {
    if (ht[c.ma] && c.hienTrang !== ht[c.ma]) { c.hienTrang = ht[c.ma]; dem++; }
    if (c.moHinh == null && moHinhTheoLo.has(c.ma)) { c.moHinh = moHinhTheoLo.get(c.ma); demMoHinh++; }
  }
  if (dem || demMoHinh) {
    await writeJsonAtomic(file, cu);
    console.log(`Đã cập nhật ${file}: hienTrang ${dem} dòng, moHinh ${demMoHinh} dòng (không đổi trường khác)`);
  } else console.log(`${file}: không có gì đổi — không ghi lại`);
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
