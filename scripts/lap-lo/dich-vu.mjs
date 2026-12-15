// GLB "khu dịch vụ" CC-02, CC-03 (chủ dự án, 2026-12-15): dựng từ spec thiết kế, lưu thư viện, THÊM chỗ đặt (2 lô đang trống).
//   node scripts/lap-lo/dich-vu.mjs [--du-an songkhoai] [--data data] [--ra tests/out/lo-anh] [--chay-thu] [--chi-dung]
// --chi-dung: chỉ dựng GLB + ảnh kiểm vào --ra (không đụng data/). Chạy lại an toàn: lô đã có chỗ đặt thì bỏ qua (không nhân đôi).
// Trước khi ghi: bản lưu *.bak-2026-12-15b.json (không ghi đè); kiểm rev; nhật ký ct.loat { them, sua, xoa, daXoa }. Không xoá gì.
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createStore } from '../../server/store.mjs';
import { taiCanh, loTheoMa } from './lo-anh/canh.mjs';
import { nen, polySvg, ghiKiem, mauTrongVanh, luoiSvg } from './lo-anh/anh.mjs';
import { dungGlb } from './lo-anh/dung.mjs';
import { sha256, thongSoGlb, svgTuGlb, nenXam, anhNho } from './glb-tien-ich.mjs';
import { LO_DICH_VU, zTuBbox, themChoDatDichVu, suaBangDichVu } from './sua-mo-hinh.mjs';

const BAK = 'bak-2026-12-15b';
const SPEC_DIR = new URL('./lo-anh/spec/', import.meta.url);
const { values: o } = parseArgs({ options: {
  'du-an': { type: 'string', default: 'songkhoai' }, data: { type: 'string', default: 'data' }, ra: { type: 'string', default: 'tests/out/lo-anh' },
  'chay-thu': { type: 'boolean', default: false }, 'chi-dung': { type: 'boolean', default: false },
} });

async function main() {
  const duAn = o['du-an'], data = o.data;
  const store = createStore(data);
  const C = await taiCanh(data, duAn);
  const { canh } = C;
  await fs.mkdir(o.ra, { recursive: true });
  console.log(`Dự án ${duAn}: ${canh.congTrinh.length} chỗ đặt (rev ${canh.revCongTrinh}), ${canh.thuVien.length} mẫu (rev ${canh.revThuVien}).`);
  const ngay = new Date().toISOString();
  const mhMoi = [], tep = [], ketQua = [];
  for (const ma of LO_DICH_VU) {
    const spec = JSON.parse(await fs.readFile(new URL(`${ma}.json`, SPEC_DIR), 'utf8'));
    const L = loTheoMa(C, ma);
    const truc = spec.truc ?? L.truc, cs = Math.cos(truc * Math.PI / 180), sn = Math.sin(truc * Math.PI / 180);
    const uvLo = L.local.map(p => [p[0] * cs + p[1] * sn, -p[0] * sn + p[1] * cs]);
    const box = [Math.min(...uvLo.map(p => p[0])) - 20, Math.min(...uvLo.map(p => p[1])) - 20, Math.max(...uvLo.map(p => p[0])) + 20, Math.max(...uvLo.map(p => p[1])) + 20].map(Math.round);
    const N = nenXam(box, { k: 4, truc }); // thiết kế: nền xám, không lấy màu từ ảnh
    const buf = await dungGlb(spec, L.local, {});
    const glbSvg = await svgTuGlb(buf, N);
    const lotSvg = polySvg ? polySvg(N, L.local, 'fill="none" stroke="#ff2020" stroke-width="2"') : '';
    await ghiKiem(N, glbSvg, luoiSvg(N, box, { buoc: 10, dam: 50 }) + lotSvg, path.join(o.ra, `${ma}-kiem.png`));
    const png = await anhNho(N, glbSvg, lotSvg);
    const sha = sha256(buf), shaPng = sha256(png), ts = await thongSoGlb(buf);
    const id = 'mh-' + sha.slice(0, 8), ten = `${spec.ten} — ${ma}`;
    if (!canh.thuVien.some(m => m.id === id)) {
      if (canh.thuVien.some(m => m.file === `${sha}.glb`)) throw new Error(`lô ${ma}: tệp ${sha}.glb đã có trong thư viện với id khác`);
      mhMoi.push({ id, ten, loai: 'cong-trinh', file: `${sha}.glb`, anh: `${shaPng}.png`, bbox: ts.bbox, heSo: 1, dungLuong: { goc: buf.length, toiUu: buf.length }, nodes: ts.nodes, tris: ts.tris, ngayNhap: ngay, ghiChu: '' });
      tep.push({ rel: `mo-hinh/${sha}.glb`, buf }, { rel: `mo-hinh/${shaPng}.png`, buf: png });
    }
    const [lon, lat] = C.proj.toLL(L.org[0], L.org[1]);
    ketQua.push({ ma, loId: L.lot.id, moHinh: id, ten, lon, lat, z: zTuBbox(ts.bbox), mauGoc: spec.ten, ngay });
    console.log(`  ${ma} ${id} ${spec.khoi.length} khối, ${Math.round(buf.length / 1024)} KB, ${ts.tris} tam giác, bbox ${ts.bbox.x}×${ts.bbox.y}×${ts.bbox.z}, z ${zTuBbox(ts.bbox)}`);
  }
  if (o['chay-thu'] || o['chi-dung']) return;

  const relCt = `du-an/${duAn}/cong-trinh.json`, relTv = 'mo-hinh/thu-vien.json', relBang = `du-an/${duAn}/cong-trinh-dac-biet.json`;
  const revNay = async rel => { const d = await store.readJsonSafe(rel); return Number.isFinite(d?.rev) ? d.rev : 0; };
  if (await revNay(relCt) !== canh.revCongTrinh || await revNay(relTv) !== canh.revThuVien) { console.error('DỪNG: dữ liệu đổi trong lúc chạy. Chưa ghi gì.'); process.exit(1); }
  const r = themChoDatDichVu(canh.congTrinh, ketQua); // ném nếu lô đã có chỗ đặt
  const bakOf = async rel => {
    const dst = rel.replace(/\.json$/, `.${BAK}.json`), abs = path.resolve(data, dst);
    try { await fs.access(abs); console.log(`  bản lưu đã có, giữ nguyên: ${dst}`); } catch { await fs.copyFile(path.resolve(data, rel), abs); console.log(`  đã lưu ${dst}`); }
  };
  const bangCu = await store.readJsonSafe(relBang);
  await bakOf(relCt); await bakOf(relTv); if (bangCu) await bakOf(relBang);
  for (const t of tep) await store.writeBytes(t.rel, t.buf);
  if (mhMoi.length) await store.writeJson(relTv, { rev: canh.revThuVien + 1, mh: [...canh.thuVien, ...mhMoi] });
  const revCt = canh.revCongTrinh + 1;
  await store.writeJson(relCt, { rev: revCt, ct: r.ct });
  if (bangCu) {
    const b = suaBangDichVu(bangCu, Object.fromEntries(ketQua.map(k => [k.ma, k.moHinh])));
    if (b.doi.length) { await store.writeJson(relBang, b.bang); console.log(`  bảng công trình đặc biệt: đổi ${b.doi.join(', ')}`); }
  }
  await store.appendLog(duAn, { lenh: 'ct.loat', du_lieu: { them: r.them, sua: [], xoa: [], daXoa: [], nguon: 'scripts/lap-lo/dich-vu.mjs', rev: revCt } });
  console.log(`Đã ghi: cong-trinh rev ${revCt} (thêm ${r.them.length}: ${r.them.join(' ')}), thu-vien ${mhMoi.length ? `rev ${canh.revThuVien + 1} (+${mhMoi.length})` : 'không đổi'}, ${tep.length} tệp.`);
}
main().catch(e => { console.error(e); process.exit(1); });
