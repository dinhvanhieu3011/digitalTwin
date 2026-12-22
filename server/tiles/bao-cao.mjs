// Báo cáo một phiên bản (spec 2026-12-22 mục 6): số đo theo lớp và theo ô, dung lượng phải tải ở từng tình huống, chỗ vượt ngân sách.
// Dung lượng "nén" là tệp .br kèm theo, đúng thứ trình duyệt nhận.
import fs from 'node:fs/promises';
import path from 'node:path';

const docJson = async f => JSON.parse(await fs.readFile(f, 'utf8'));
const KB = b => Math.round(b / 102.4) / 10;
/** Vùng nhìn khi lại gần (m): ô nào chạm vùng này thì phải tải. */
const VUNG_GAN = 1400;

/** Phần JSON của một GLB (số byte) và số tam giác. */
function docGlb(buf) {
  const n = buf.readUInt32LE(12), j = JSON.parse(buf.toString('utf8', 20, 20 + n));
  let tamGiac = 0;
  for (const m of j.meshes ?? []) for (const p of m.primitives) if ((p.mode ?? 4) === 4 && p.indices != null) tamGiac += j.accessors[p.indices].count / 3;
  return { json: n, tamGiac };
}

/** `chan`: lỗi không cho công bố. `hong`: sản phẩm dẫn xuất làm không được. → nội dung bao-cao.json */
export async function lapBaoCao(ban, { nganSach, hong = [], gop = {}, mucXa = {}, chan = [] }) {
  const meta = await docJson(path.join(ban, 'meta.json'));
  const nen = async f => (await fs.stat(path.join(ban, `${f}.br`)).catch(() => fs.stat(path.join(ban, f)))).size;
  const lop = {}, o = [];
  for (const ten of Object.keys(meta.layers)) {
    const L = { o: 0, bytes: 0, nen: 0, json: 0, tamGiac: 0 };
    const ts = await docJson(path.join(ban, ten, 'tileset.json'));
    const di = async (n, xa) => {
      const uri = n.content?.uri;
      if (uri) {
        const buf = await fs.readFile(path.join(ban, ten, uri)), g = docGlb(buf), c = await nen(`${ten}/${uri}`), b = n.boundingVolume.box;
        L.o++; L.bytes += buf.length; L.nen += c; L.json += g.json; L.tamGiac += g.tamGiac;
        const [dx, dy] = [Math.max(Math.abs(b[3]), Math.abs(b[6])), Math.max(Math.abs(b[4]), Math.abs(b[7]))];
        o.push({ lop: ten, tep: uri, kb: KB(buf.length), nenKB: KB(c), hop: [b[0] - dx, b[1] - dy, b[0] + dx, b[1] + dy].map(Math.round), ...(xa ? { xa: true } : {}) });
      }
      for (const c of n.children ?? []) await di(c, false);
    };
    await di(ts.root, ts.root.content?.uri === 'xa.glb');
    lop[ten] = { o: L.o, kb: KB(L.bytes), nenKB: KB(L.nen), phanTramMoTa: L.bytes ? Math.round(100 * L.json / L.bytes) : 0, tamGiac: L.tamGiac, ...(gop[ten] ? { gop: gop[ten] } : {}), ...(mucXa[ten] ? { mucXa: mucXa[ten] } : {}) };
  }

  const goi = meta.goi ?? {}, tongNen = async ds => { let s = 0; for (const f of new Set(ds)) s += await nen(f); return s; };
  const manDau = ['meta.json', 'lop.json', 'tat-ca/tileset.json', ...(meta.tatCa ?? []).map(l => goi[l] ?? `${l}/tileset.json`)];
  const laNgam = l => /^(ngam|qh)-/.test(l) && l !== 'qh-thiet-bi', gan = o.filter(x => laNgam(x.lop) && !x.xa);
  // vùng nặng nhất: xét tâm mọi ô gần, đếm các ô chạm hình vuông VUNG_GAN quanh tâm đó
  let nang = { yeuCau: 0, kb: 0 };
  for (const t of gan) {
    const [cx, cy] = [(t.hop[0] + t.hop[2]) / 2, (t.hop[1] + t.hop[3]) / 2], r = VUNG_GAN / 2;
    const cham = gan.filter(x => x.hop[0] < cx + r && x.hop[2] > cx - r && x.hop[1] < cy + r && x.hop[3] > cy - r);
    const kb = cham.reduce((s, x) => s + x.nenKB, 0);
    if (kb > nang.kb) nang = { yeuCau: cham.length, kb: Math.round(kb), quanh: [Math.round(cx), Math.round(cy)] };
  }
  const xa = [...new Set(Object.entries(goi).filter(([l]) => laNgam(l)).map(([, f]) => f))];
  const tinhHuong = {
    manDau: { yeuCau: new Set(manDau).size, kb: Math.round(await tongNen(manDau) / 1024) },
    batNgamToanCanh: xa.length ? { yeuCau: xa.length, kb: Math.round(await tongNen(xa) / 1024) } : { yeuCau: gan.length, kb: Math.round(gan.reduce((s, x) => s + x.nenKB, 0)) },
    ngamLaiGan: nang,
  };

  const vuot = [];
  const so = (ten, gt, tran, donVi) => { if (gt > tran) vuot.push({ ten, giaTri: gt, tran, donVi }); };
  for (const x of o) so(`ô ${x.lop}/${x.tep}`, x.kb, nganSach.oLonNhatKB, 'KB');
  so('màn đầu', tinhHuong.manDau.kb, nganSach.manDauKB, 'KB');
  for (const [k, ten] of [['batNgamToanCanh', 'bật Ngầm ở toàn cảnh'], ['ngamLaiGan', 'Ngầm khi lại gần']]) {
    so(`${ten}: dung lượng`, tinhHuong[k].kb, nganSach.ngamKB, 'KB');
    so(`${ten}: số yêu cầu`, tinhHuong[k].yeuCau, nganSach.ngamYeuCau, 'yêu cầu');
  }
  return { phienBan: 1, rev: meta.rev, tho: meta.tho ?? null, lucLap: new Date().toISOString(), tinhHuong, nganSach, chan, hong, vuot, lop, o };
}
