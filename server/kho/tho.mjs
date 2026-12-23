// Thợ dựng: đọc kho (chỉ đọc), dựng một ô hoặc một ảnh nhìn từ trên, ghi tệp. Chạy ngay trong tiến trình chính khi ít việc, chia ra nhiều luồng khi nhiều.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import * as THREE from 'three';
import { Kho } from './csdl.mjs';
import { tamGiac } from './hinh.mjs';
import { ghiTheoBam, glbO } from './dung.mjs';
import { glbAnh, taoTam, thuNho, xuatWebp } from './xa.mjs';
import { heToaDo } from './toa-do.mjs';

/** `kho`: đường dẫn kho.db; `dir`: thư mục lớp; `lop`: cấu hình lớp; `duAn`: { goc, doCao, phang }. */
export function moTho({ kho: tep, dir, lop, duAn }) {
  const kho = new Kho(tep, { chiDoc: true }), he = heToaDo(duAn), dirO = path.join(dir, 'o'), chung = new THREE.Color(lop.mau ?? '#c9ccd1').toArray();
  return {
    /** Dựng ô `o` của phần `phan` → { ten, bytes, br, hop, so, co }. Ô hết đối tượng → ten null. */
    async o({ phan, o }) {
      const ds = kho.cuaO(phan, o);
      if (!ds.length) return { ten: null, bytes: 0, br: 0, hop: null, so: 0, co: 0 };
      const { buf, hop } = await glbO(ds, lop, lop.phan[phan].vatLieu, he);
      return { ...await ghiTheoBam(dirO, buf, 'glb'), hop, so: ds.length, co: ds.reduce((m, d) => Math.max(m, d.co), 0) };
    },
    /** Ảnh nhìn từ trên của hình vuông (x, y, c). `du`: nửa cỡ vật to nhất. `thu`: kèm bản thu nhỏ `thu` lần để ghép ảnh tầng trên. Trống → ten null. */
    async anh({ phan, x, y, c, P, cao, du, thu = 0 }) {
      const tam = taoTam({ x, y, c, P });
      let n = 0;
      for (const d of kho.cau('SELECT kieu, dang, mau FROM dt INDEXED BY theo_vung WHERE phan=? AND x BETWEEN ? AND ? AND y BETWEEN ? AND ?').iterate(phan, x - du, x + c + du, y - du, y + c + du)) { tam.ve(tamGiac(d, { chiMatTren: true }), d.mau ? JSON.parse(d.mau) : chung); n++; }
      return n ? { ...await ghiAnh(dir, he, tam, cao, lop.phan[phan].vatLieu.doDuc), ...(thu ? { nho: thuNho(tam, thu) } : {}) } : { ten: null };
    },
    dong: () => kho.dong(),
  };
}
/** Tấm đã vẽ → GLB ảnh đặt đúng chỗ, ghi vào `o/` của lớp ở `dir`. */
export async function ghiAnh(dir, he, tam, cao, doDuc = 1) {
  const { x, y, c } = tam, T = he.dat(x + c / 2, y + c / 2);
  const buf = await glbAnh(await xuatWebp(tam), tam, { cao, n: he.phang ? 1 : Math.max(1, Math.ceil(c / 600)), doi: p => he.doi(p, T), doDuc });
  return ghiTheoBam(path.join(dir, 'o'), buf, 'glb');
}

/**
 * Đội thợ. `chay({ viec: 'o' | 'anh', … })` → Promise kết quả; `dong()` khi xong hết. `luong` ≤ 1: làm lần lượt ngay trong luồng này (ít việc thì khởi động
 * luồng tốn hơn việc phải làm).
 */
export function moDoi(cauHinh, luong) {
  if (luong <= 1) {
    const tho = moTho(cauHinh);
    let truoc = Promise.resolve();
    return { chay: v => { const p = truoc.then(() => tho[v.viec](v)); truoc = p.catch(() => {}); return p; }, dong: async () => { await truoc; tho.dong(); } };
  }
  const cho = [], ranh = [];
  let hong = null;
  const giao = () => { while (cho.length && ranh.length) { const w = ranh.pop(); w.viec = cho.shift(); w.tho.postMessage(w.viec.v); } };
  const gay = e => { hong ??= e; for (const w of doi) w.viec?.loi(e); for (const v of cho.splice(0)) v.loi(e); };
  const doi = Array.from({ length: luong }, () => {
    // Chặn bộ nhớ mỗi luồng: không chặn thì V8 để rác dồn tới vài trăm MB mỗi luồng rồi mới dọn
    const w = { tho: new Worker(fileURLToPath(import.meta.url), { workerData: cauHinh, execArgv: ['--no-warnings'], resourceLimits: { maxOldGenerationSizeMb: 192, maxYoungGenerationSizeMb: 24 } }), viec: null };
    w.tho.on('message', ({ r, loi }) => { const v = w.viec; w.viec = null; if (loi) v.loi(new Error(loi)); else v.ok(r); ranh.push(w); giao(); });
    w.tho.on('error', gay);
    w.tho.on('exit', m => { if (!w.dong) gay(new Error(`luồng dựng dừng đột ngột (mã ${m})`)); });
    ranh.push(w);
    return w;
  });
  return {
    chay: v => new Promise((ok, loi) => { if (hong) loi(hong); else { cho.push({ v, ok, loi }); giao(); } }),
    dong: () => Promise.all(doi.map(w => { w.dong = true; return w.tho.terminate(); })),
  };
}

if (!isMainThread && workerData?.kho && parentPort) {
  const tho = moTho(workerData);
  parentPort.on('message', async v => { try { parentPort.postMessage({ r: await tho[v.viec](v) }); } catch (e) { parentPort.postMessage({ loi: e?.stack ?? String(e) }); } });
}
