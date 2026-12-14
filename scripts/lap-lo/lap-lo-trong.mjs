// Lấp lô xây dựng trống bằng mẫu GLB khớp lô (spec §7.11). Ghi THẲNG vào data/ (không qua HTTP) — tắt máy chủ hoặc chắc chắn không ai
// đang sửa dự án. Chạy lại an toàn: bỏ qua lô đã có chỗ đặt (tất định, không nhân đôi).
//   node scripts/lap-lo/lap-lo-trong.mjs --du-an songkhoai [--data data] [--chay-thu]
// Trước khi ghi: chép data/du-an/<id>/cong-trinh.json và data/mo-hinh/thu-vien.json → *.bak-2026-12-14.json (không ghi đè bản đã có).
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { getBounds } from '@gltf-transform/core';
import { createStore } from '../../server/store.mjs';
import { makeEllipsoidProjection } from '../../src/saban/proj.js';
import { lotToLocal } from '../../src/saban/lots.js';
import { ringWidthOf } from '../../src/saban/duong-noi-bo.js';
import { ringArea } from '../../src/geo.js';
import { roadLines } from './hinh-hoc.mjs';
import { assetByName, fittedName, ringsToAttr } from './fit-template-lib.mjs';
import { fitTemplateGlb, getIO } from './fit-template.mjs';
import { keHoachLapLo, ganVaoDuLieu, quyTacOf } from './ke-hoach.mjs';

const BAK = 'bak-2026-12-14';
const r1 = v => Math.round(v * 10) / 10;
const r4 = v => Math.round(v * 10000) / 10000;

/** thuocTinh.day: đáy các khối lõi (≤ 3000 ký tự — thuocTinh tối đa 4 KB): bỏ khối nhỏ nhất tới khi vừa. */
function dayAttr(rings, origin) {
  let rs = rings.slice().sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a)));
  let s = ringsToAttr(rs, origin);
  while (s.length > 3000 && rs.length > 1) { rs = rs.slice(0, -1); s = ringsToAttr(rs, origin); }
  return s.length > 3000 ? '' : s;
}

async function thongSoGlb(buf) {
  const doc = await (await getIO()).readBinary(buf);
  const root = doc.getRoot();
  const b = getBounds(root.getDefaultScene() || root.listScenes()[0]);
  let tris = 0;
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += p.getIndices() ? p.getIndices().getCount() / 3 : p.getAttribute('POSITION').getCount() / 3;
  const bbox = { x: r4(b.max[0] - b.min[0]), y: r4(b.max[1] - b.min[1]), z: r4(b.max[2] - b.min[2]), min: b.min.map(r4), max: b.max.map(r4) };
  return { bbox, nodes: root.listNodes().length, tris: Math.round(tris) };
}

/** Khớp một lô: thử lần lượt các mẫu (xưởng: chỉ mẫu cuối được thu nhỏ đều); không được thì thử lại với sàn thu nhỏ 0,5. */
async function khop(job, lot, roads, thuVien, docMau) {
  let part = lot.rings[0];
  for (const p of lot.rings) if (Math.abs(ringArea(p[0])) > Math.abs(ringArea(part[0]))) part = p;
  const ly = [];
  for (const [giaiDoan, extra] of [['', {}], ['tỉ lệ ≥ 0,5: ', { minScale: 0.5 }]]) {
    for (let k = 0; k < job.tries.length; k++) {
      const a = assetByName(thuVien, job.tries[k]);
      const xuong = /^CN-/.test(job.ma);
      const duongNoiBo = xuong || /^CC-/.test(job.ma) ? ringWidthOf(job.ma) : 0;
      const r = await fitTemplateGlb(await docMau(a), { ma: job.ma, rings: part }, roads, { mauGoc: a.ten, noScale: xuong && k < job.tries.length - 1, duongNoiBo, ...extra });
      if (r.ok) return { a, r, giaiDoan: giaiDoan.trim() };
      ly.push(`${giaiDoan}${a.ten}: ${r.lyDo}`);
    }
  }
  return { lyDo: ly.join('; ') };
}

async function main() {
  const arg = k => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : null; };
  const duAn = arg('--du-an'), data = arg('--data') || 'data', chayThu = process.argv.includes('--chay-thu');
  if (!duAn) { console.error('thiếu --du-an <id>'); process.exit(1); }
  const store = createStore(data);
  const canh = await store.readCanh(duAn);
  const kh = keHoachLapLo({ duAn: canh.duAn, lo: canh.lo, congTrinh: canh.congTrinh }, canh.thuVien);
  console.log(`Dự án ${duAn}: ${canh.lo.length} lô, ${canh.congTrinh.length} chỗ đặt (rev ${canh.revCongTrinh}), ${canh.thuVien.length} mẫu (rev ${canh.revThuVien}).`);
  console.log(`Kế hoạch: ${kh.length} lô trống${chayThu ? ' (chạy thử — không ghi)' : ''}.`);
  for (const k of kh) console.log(`  ${k.ma.padEnd(9)} ${k.hienTrang || '—'.padEnd(9)} ${k.lyDo ? `BỎ — ${k.lyDo}` : k.tries.join(' → ')}`);
  if (!kh.length) return;

  const proj = makeEllipsoidProjection(canh.duAn.goc.lat, canh.duAn.goc.lon);
  const roads = roadLines(canh.nen, proj, { rongMacDinh: 12, heSoLoGioi: 1, rongMin: 6, rongMax: 120 });
  const lotById = new Map(canh.lo.map(l => [l.id, l]));
  const cache = new Map();
  const docMau = async a => {
    if (!cache.has(a.file)) cache.set(a.file, await store.readBytes(`mo-hinh/${a.file}`));
    return cache.get(a.file);
  };
  const ngayNhap = new Date().toISOString();
  const ketQua = [], glb = [], bang = [];
  for (const job of kh) {
    if (job.lyDo) { bang.push({ ma: job.ma, hienTrang: job.hienTrang, bo: job.lyDo }); continue; }
    const ll = lotToLocal(lotById.get(job.loId), proj);
    if (!ll?.rings.length) { bang.push({ ma: job.ma, hienTrang: job.hienTrang, bo: 'lô rỗng' }); continue; }
    const f = await khop(job, ll, roads, canh.thuVien, docMau);
    if (!f.r) { bang.push({ ma: job.ma, hienTrang: job.hienTrang, bo: f.lyDo }); continue; }
    const { a, r } = f;
    const sha = createHash('sha256').update(r.buf).digest('hex');
    const ts = await thongSoGlb(r.buf);
    const [lon, lat] = proj.toLL(r.origin[0], r.origin[1]);
    glb.push({ sha, buf: r.buf });
    ketQua.push({
      ma: job.ma, loId: job.loId, quyTac: quyTacOf(job.ma, a.ten), hienTrang: job.hienTrang, mauGoc: a.ten, anh: a.anh, sha, bytes: r.buf.length, ...ts,
      lon, lat, z: Math.min(0, Math.round(ts.bbox.min[1] * 100) / 100), xoayMau: r1(r.extras.xoay), tiLeMau: r.extras.tiLe, cayMoi: r.extras.cay_moi,
      boNha: r.bo.nha.join(', ') || '—', boCay: r.bo.cay, day: dayAttr(r.coreRings, r.origin), ngayNhap,
    });
    bang.push({ ma: job.ma, hienTrang: job.hienTrang, mau: a.ten, xoay: r1(r.extras.xoay), tiLe: r.extras.tiLe, ghiChu: f.giaiDoan, kb: Math.round(r.buf.length / 1024) });
  }

  console.log('\n===== TÓM TẮT =====');
  console.log(`  ${'Lô'.padEnd(9)} ${'Mẫu'.padEnd(30)} xoay°   tỉ lệ  hiện trạng`);
  for (const b of bang) console.log(b.mau
    ? `  ${b.ma.padEnd(9)} ${b.mau.slice(0, 30).padEnd(30)} ${String(b.xoay.toFixed(1)).padStart(5)}  ${String(b.tiLe).padStart(5)}  ${b.hienTrang || '—'}${b.ghiChu ? `  [${b.ghiChu}]` : ''}  ${b.kb} KB`
    : `  ${b.ma.padEnd(9)} BỎ — ${b.hienTrang || '—'} — ${b.bo}`);
  const bo = bang.filter(b => !b.mau);
  console.log(`  Khớp ${ketQua.length}/${kh.length} lô; bỏ ${bo.length}.`);
  if (chayThu || !ketQua.length) return;

  // ghi: bản lưu → GLB → thư viện → công trình (nguyên tử: tmp + rename qua store)
  const bakOf = async rel => {
    const dst = rel.replace(/\.json$/, `.${BAK}.json`);
    const abs = path.resolve(data, dst);
    try { await fs.access(abs); console.log(`  bản lưu đã có, giữ nguyên: ${dst}`); } catch { await fs.copyFile(path.resolve(data, rel), abs); console.log(`  đã lưu ${dst}`); }
  };
  const relCt = `du-an/${duAn}/cong-trinh.json`, relTv = 'mo-hinh/thu-vien.json';
  // rev đọc lúc đầu (khớp mất ~ vài phút): ai đó (máy chủ, người dùng) sửa trong lúc chạy thì dừng, không ghi đè
  const revNay = async rel => { const d = await store.readJsonSafe(rel); return Number.isFinite(d?.rev) ? d.rev : 0; };
  const [rc, rt] = [await revNay(relCt), await revNay(relTv)];
  if (rc !== canh.revCongTrinh || rt !== canh.revThuVien) {
    console.error(`DỪNG: dữ liệu đổi trong lúc chạy (cong-trinh rev ${canh.revCongTrinh} → ${rc}, thu-vien rev ${canh.revThuVien} → ${rt}). Chưa ghi gì; chạy lại.`);
    process.exit(1);
  }
  await bakOf(relCt); await bakOf(relTv);
  const moi = ganVaoDuLieu({ congTrinh: { rev: canh.revCongTrinh, ct: canh.congTrinh }, thuVien: { rev: canh.revThuVien, mh: canh.thuVien } }, ketQua);
  for (const g of glb) await store.writeBytes(`mo-hinh/${g.sha}.glb`, g.buf);
  await store.writeJson(relTv, moi.thuVien);
  await store.writeJson(relCt, moi.congTrinh);
  // nhật ký dự án (cùng dạng ct.loat của máy chủ): một dòng liệt kê id chỗ đặt đã thêm
  const idCu = new Set(canh.congTrinh.map(c => c.id));
  const themId = moi.congTrinh.ct.filter(c => !idCu.has(c.id)).map(c => c.id);
  await store.appendLog(duAn, { lenh: 'ct.loat', du_lieu: { them: themId, nguon: 'scripts/lap-lo/lap-lo-trong.mjs', rev: moi.congTrinh.rev } });
  console.log(`Đã ghi: ${moi.congTrinh.ct.length - canh.congTrinh.length} chỗ đặt (rev ${moi.congTrinh.rev}), ${moi.thuVien.mh.length - canh.thuVien.length} mẫu (rev ${moi.thuVien.rev}), ${glb.length} GLB.`);
}

main().catch(e => { console.error(e); process.exit(1); });
