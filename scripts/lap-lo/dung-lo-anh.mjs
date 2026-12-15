// Sửa mô hình công trình sai / thiếu (chủ dự án, 2026-12-15). Ghi THẲNG vào data/ (không qua HTTP), như lap-lo-trong.mjs.
//   node scripts/lap-lo/dung-lo-anh.mjs [<MÃ…>] [--du-an songkhoai] [--data data] [--ra tests/out/lo-anh] [--chay-thu]
// Không ghi mã → làm hết: 16 lô khoanh theo ảnh + 4 lô đặc biệt có GLB sẵn + bỏ mô hình CC-02/03.
//   - lô có spec scripts/lap-lo/lo-anh/spec/<MÃ>.json (chép từ tinymap): dựng GLB "theo ảnh" (lo-anh/dung.mjs, màu mái từ ảnh Esri
//     nếu có mạng / bộ đệm), lưu data/mo-hinh/<sha256>.glb + ảnh nhỏ <sha256>.png, thêm mục thư viện "<spec.ten> — <MÃ>", rồi THAY
//     moHinh/z của chỗ đặt hiện có của lô (giữ id, ten, thuocTinh, lon/lat). Ảnh kiểm <ra>/<MÃ>-kiem.png (ảnh | GLB | GLB chồng ảnh).
//   - lô trong MAU_SAN_CO (HT-01, HT-06, HT-02, CC-01): moHinh → mẫu khớp lô sẵn có, z theo bbox, thuocTinh như HT-04/HT-08.
//   - lô trong LO_BO_MO_HINH (CC-02, CC-03): xoá chỗ đặt; bảng công trình đặc biệt moHinh → null.
// Trước khi ghi: bản lưu *.bak-2026-12-15.json (không ghi đè bản đã có); kiểm rev (đổi trong lúc chạy → dừng, chưa ghi gì).
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { getIO } from './fit-template.mjs';
import { getBounds } from '@gltf-transform/core';
import { createStore } from '../../server/store.mjs';
import { taiCanh, loTheoMa } from './lo-anh/canh.mjs';
// sharp: bản chung với @gltf-transform/functions (xem lo-anh/anh.mjs) — không import 'sharp' trực tiếp
import { nen, polySvg, ghiKiem, mauTrongVanh, luoiSvg, sharp } from './lo-anh/anh.mjs';
import { dungGlb } from './lo-anh/dung.mjs';
import { sha256, thongSoGlb, svgTuGlb, nenXam, anhNho } from './glb-tien-ich.mjs';
import { MAU_SAN_CO, LO_BO_MO_HINH, chonMauSanCo, zTuBbox, thayMoHinh, xoaChoDatLo, suaBangDacBiet } from './sua-mo-hinh.mjs';

const BAK = 'bak-2026-12-15';
const SPEC_DIR = new URL('./lo-anh/spec/', import.meta.url);

const { values: o, positionals } = parseArgs({ allowPositionals: true, options: {
  'du-an': { type: 'string', default: 'songkhoai' }, data: { type: 'string', default: 'data' },
  ra: { type: 'string', default: 'tests/out/lo-anh' }, 'chay-thu': { type: 'boolean', default: false }, le: { type: 'string', default: '20' },
} });


async function docSpec(ma) {
  try { return JSON.parse(await fs.readFile(new URL(`${ma}.json`, SPEC_DIR), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}

async function main() {
  const duAn = o['du-an'], data = o.data, chayThu = o['chay-thu'];
  const store = createStore(data);
  const C = await taiCanh(data, duAn);
  const { canh } = C;
  const tatCaSpec = (await fs.readdir(SPEC_DIR)).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort();
  const dsMa = positionals.length ? positionals : [...tatCaSpec, ...Object.keys(MAU_SAN_CO), ...LO_BO_MO_HINH];
  console.log(`Dự án ${duAn}: ${canh.congTrinh.length} chỗ đặt (rev ${canh.revCongTrinh}), ${canh.thuVien.length} mẫu (rev ${canh.revThuVien}). Lô: ${dsMa.join(' ')}${chayThu ? ' (chạy thử — không ghi data/)' : ''}`);
  await fs.mkdir(o.ra, { recursive: true });

  const ngay = new Date().toISOString();
  let ct = canh.congTrinh.slice();
  const mhMoi = [], tep = [], bang = [], sua = [], doiBang = {};
  let daXoa = [];
  for (const ma of dsMa) {
    if (LO_BO_MO_HINH.includes(ma)) {
      const r = xoaChoDatLo(ct, [ma]);
      ct = r.ct; daXoa = daXoa.concat(r.daXoa); doiBang[ma] = null;
      bang.push({ ma, viec: `xoá ${r.daXoa.length} chỗ đặt (${r.daXoa.map(c => `${c.id} "${c.ten}"`).join(', ') || '—'})` });
      continue;
    }
    if (MAU_SAN_CO[ma]) {
      const a = chonMauSanCo(ma, canh.thuVien);
      const cu = ct.find(c => c?.thuocTinh?.lo === ma);
      const L = loTheoMa(C, ma);
      const [x, y] = cu ? C.proj.toXY(cu.lon, cu.lat) : [NaN, NaN];
      const lech = Math.hypot(x - L.org[0], y - L.org[1]);
      if (!(lech <= 2)) throw new Error(`lô ${ma}: chỗ đặt lệch tâm lô ${lech.toFixed(2)} m > 2 m — kiểm tay`);
      const r = thayMoHinh(ct, ma, { moHinh: a.id, z: zTuBbox(a.bbox), thuocTinh: { nguon: 'demo-tu-dong', quyTac: `lo-dac-biet:${ma}`, thayLo: true, lo: ma }, ngaySua: ngay });
      ct = r.ct; sua.push(r.id); doiBang[ma] = a.id;
      bang.push({ ma, viec: `${cu.moHinh} → ${a.id} "${a.ten}" (GLB sẵn có), z ${cu.z} → ${zTuBbox(a.bbox)}, lệch tâm ${lech.toFixed(2)} m` });
      continue;
    }
    const spec = await docSpec(ma);
    if (!spec) throw new Error(`lô ${ma}: không có spec ${ma}.json và không phải lô đặc biệt`);
    const L = loTheoMa(C, ma);
    const le = Number(o.le), truc = spec.truc ?? L.truc;
    const cs = Math.cos(truc * Math.PI / 180), sn = Math.sin(truc * Math.PI / 180);
    const uvLo = L.local.map(p => [p[0] * cs + p[1] * sn, -p[0] * sn + p[1] * cs]);
    const box = [Math.min(...uvLo.map(p => p[0])) - le, Math.min(...uvLo.map(p => p[1])) - le, Math.max(...uvLo.map(p => p[0])) + le, Math.max(...uvLo.map(p => p[1])) + le].map(v => Math.round(v));
    let N = null, nguonAnh = 'Esri';
    try { N = await nen(C.proj, L.org, box, { k: 4, truc }); } catch (e) { console.warn(`  ${ma}: không lấy được ảnh Esri (${e.message}) — màu mặc định, nền xám`); }
    if (!N) { N = nenXam(box, { k: 4, truc }); nguonAnh = 'xám'; }
    const buf = await dungGlb(spec, L.local, nguonAnh === 'Esri' ? { mauTuAnh: ring => mauTrongVanh(N, ring) } : {});
    const glbSvg = await svgTuGlb(buf, N);
    const lotSvg = polySvg(N, L.local, 'fill="none" stroke="#ff2020" stroke-width="2"');
    await ghiKiem(N, glbSvg, luoiSvg(N, box, { buoc: 10, dam: 50 }) + lotSvg, path.join(o.ra, `${ma}-kiem.png`));
    const png = await anhNho(N, glbSvg, lotSvg);
    const sha = sha256(buf), shaPng = sha256(png);
    const ts = await thongSoGlb(buf);
    const id = 'mh-' + sha.slice(0, 8);
    const cu = ct.find(c => c?.thuocTinh?.lo === ma);
    if (cu) {
      const [x, y] = C.proj.toXY(cu.lon, cu.lat);
      const lech = Math.hypot(x - L.org[0], y - L.org[1]);
      if (lech > 2) throw new Error(`lô ${ma}: chỗ đặt lệch gốc GLB (tâm lô) ${lech.toFixed(2)} m > 2 m — kiểm tay`);
    }
    if (!canh.thuVien.some(m => m.id === id) && !mhMoi.some(m => m.id === id)) {
      if (canh.thuVien.some(m => m.file === `${sha}.glb`)) throw new Error(`lô ${ma}: tệp ${sha}.glb đã có trong thư viện với id khác`);
      mhMoi.push({ id, ten: `${spec.ten || 'Hiện trạng'} — ${ma}`, loai: 'cong-trinh', file: `${sha}.glb`, anh: `${shaPng}.png`, bbox: ts.bbox, heSo: 1,
        dungLuong: { goc: buf.length, toiUu: buf.length }, nodes: ts.nodes, tris: ts.tris, ngayNhap: ngay, ghiChu: '' });
      tep.push({ rel: `mo-hinh/${sha}.glb`, buf }, { rel: `mo-hinh/${shaPng}.png`, buf: png });
    }
    const r = thayMoHinh(ct, ma, { moHinh: id, z: zTuBbox(ts.bbox), ngaySua: ngay });
    ct = r.ct; sua.push(r.id); doiBang[ma] = id;
    bang.push({ ma, viec: `${cu.moHinh} → ${id} (dựng từ spec, ${spec.khoi?.length || 0} khối, ${Math.round(buf.length / 1024)} KB, ${ts.tris} tam giác, màu ${nguonAnh}), z ${cu.z} → ${zTuBbox(ts.bbox)}` });
  }

  console.log('\n===== TÓM TẮT =====');
  for (const b of bang) console.log(`  ${b.ma.padEnd(9)} ${b.viec}`);
  const ids = new Set([...canh.thuVien, ...mhMoi].map(m => m.id));
  const thieu = ct.filter(c => !ids.has(c.moHinh));
  console.log(`  Sau sửa: ${ct.length} chỗ đặt, thiếu mẫu ${thieu.length}${thieu.length ? ': ' + thieu.map(c => c.thuocTinh?.lo || c.id).join(' ') : ''}; ${mhMoi.length} mẫu mới.`);
  if (chayThu) return;

  // ghi: kiểm rev → bản lưu → GLB/PNG → thư viện → công trình → bảng đặc biệt → nhật ký
  const relCt = `du-an/${duAn}/cong-trinh.json`, relTv = 'mo-hinh/thu-vien.json', relBang = `du-an/${duAn}/cong-trinh-dac-biet.json`;
  const revNay = async rel => { const d = await store.readJsonSafe(rel); return Number.isFinite(d?.rev) ? d.rev : 0; };
  const [rc, rt] = [await revNay(relCt), await revNay(relTv)];
  if (rc !== canh.revCongTrinh || rt !== canh.revThuVien) {
    console.error(`DỪNG: dữ liệu đổi trong lúc chạy (cong-trinh rev ${canh.revCongTrinh} → ${rc}, thu-vien rev ${canh.revThuVien} → ${rt}). Chưa ghi gì; chạy lại.`);
    process.exit(1);
  }
  const bakOf = async rel => {
    const dst = rel.replace(/\.json$/, `.${BAK}.json`);
    const abs = path.resolve(data, dst);
    try { await fs.access(abs); console.log(`  bản lưu đã có, giữ nguyên: ${dst}`); } catch { await fs.copyFile(path.resolve(data, rel), abs); console.log(`  đã lưu ${dst}`); }
  };
  const bangCu = await store.readJsonSafe(relBang);
  await bakOf(relCt); await bakOf(relTv); if (bangCu) await bakOf(relBang);
  for (const t of tep) await store.writeBytes(t.rel, t.buf);
  if (mhMoi.length) await store.writeJson(relTv, { rev: canh.revThuVien + 1, mh: [...canh.thuVien, ...mhMoi] });
  const revCt = canh.revCongTrinh + 1;
  await store.writeJson(relCt, { rev: revCt, ct });
  if (bangCu) {
    const r = suaBangDacBiet(bangCu, doiBang);
    if (r.doi.length) { await store.writeJson(relBang, r.bang); console.log(`  bảng công trình đặc biệt: đổi moHinh ${r.doi.join(', ')}`); }
  }
  await store.appendLog(duAn, { lenh: 'ct.loat', du_lieu: { them: [], sua, xoa: daXoa.map(c => c.id), daXoa, nguon: 'scripts/lap-lo/dung-lo-anh.mjs', rev: revCt } });
  console.log(`Đã ghi: cong-trinh rev ${revCt} (sửa ${sua.length}, xoá ${daXoa.length}), thu-vien ${mhMoi.length ? `rev ${canh.revThuVien + 1} (+${mhMoi.length} mẫu)` : 'không đổi'}, ${tep.length} tệp.`);
}

main().catch(e => { console.error(e); process.exit(1); });
