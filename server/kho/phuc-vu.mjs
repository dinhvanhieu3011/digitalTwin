// Phần kho của máy chủ công khai: chỉ đọc. Mọi thứ trang cần đã tính sẵn lúc công bố (lop.mjs ghep), ở đây chỉ ghép vào meta.json, gửi tệp tên theo mã
// băm, và tra đối tượng từ bản chụp SQLite. Máy chủ 105 chỉ có thư mục server/, không có src/ và node_modules: tệp này chỉ được dùng built-in của Node.
import fs from 'node:fs/promises';
import path from 'node:path';

/** Đường dẫn được phép gửi ra ngoài dưới /3d/<dự án>/: chỉ tệp tên theo mã băm. Kho đang sửa, bản nháp, cấu hình lớp không bao giờ lọt ra. */
export const TEP_KHO = /^(?:lop\/[a-z0-9][a-z0-9-]{0,63}\/(?:o|muc-luc|thay-doi)|goi|danh-muc)\/[0-9a-f]{2}\/[0-9a-f]{16}\.(?:glb|json|tiles)$/;
/** Lớp đông hơn mức này chỉ lọc được theo cột có chỉ mục (cột ít giá trị khác nhau, lập lúc công bố) hoặc kèm khung toạ độ. */
export const LOC_NHANH = 20000;
const DEM_TOI = 10000; // lớp đông: chỉ đếm tới đây. Máy chủ một luồng, đếm cả triệu dòng là mọi người xem khác phải chờ

const docNeuCo = async f => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

/** Ghép kho vào meta.json của bản dựng (null: dự án chỉ có trong kho). `hh`: hien-hanh.json hoặc nhap.json của kho; `duAn`: du-an.json. */
export function ghepMeta(meta, hh, duAn) {
  const { so, tile, goi, them, danhMuc, thayDoi, nhap } = hh, cua = new Set(hh.phan), kho = { so, tile, goi, them, danhMuc, thayDoi, phang: !!duAn.phang, ...(nhap ? { nhap: true } : {}) };
  if (!meta) return { rev: 0, dang: 2, ten: duAn.ten, goc: duAn.goc, caoDo: { geoidN: duAn.doCao ?? 0, sanNen: 0 }, vung: duAn.vung ?? hh.vung, layers: hh.layers, goi: {}, kho };
  const bo = o => Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => !cua.has(k))), ra = { ...meta, layers: { ...bo(meta.layers), ...hh.layers }, goi: bo(meta.goi), kho };
  if (meta.haTang) { // mạng nào có phần đã làm, phần quy hoạch: đổi trạng thái đối tượng có thể làm một phần trống đi hoặc mới có
    const co = (cu, tien) => [...new Set([...(cu ?? []), ...hh.phan.filter(p => p.startsWith(tien)).map(p => p.slice(tien.length))])].filter(ma => ra.layers[tien + ma]);
    ra.haTang = { ...meta.haTang, boMon: co(meta.haTang.boMon, 'ngam-'), quyHoach: co(meta.haTang.quyHoach, 'qh-') };
  }
  return ra;
}

/** `nhap`: phục vụ mọi bản nháp như thể đã công bố (xem thử). Node cũ không có node:sqlite → `doc` luôn trả null, trang chạy hoàn toàn bằng bản dựng. */
export async function moKhoCongKhai(dataRoot, { nhap = false, log = console.error } = {}) {
  const sqlite = await import('node:sqlite').catch(() => null);
  const nho = new Map(); // dự án → { dau: dấu của tệp con trỏ, dir, hh, duAn }
  let daBao = false;
  return {
    /** → { dir, hh, duAn, dau } | null (dự án không có trong kho, hoặc chưa công bố gì). */
    async doc(ma) {
      const dir = path.join(dataRoot, 'kho', ma), f = path.join(dir, nhap ? 'nhap.json' : 'hien-hanh.json');
      const st = await fs.stat(f).catch(() => null);
      if (!st) return null;
      if (!sqlite) { if (!daBao) { daBao = true; log(`Bỏ qua kho lớp: Node ${process.versions.node} không có node:sqlite, cần từ 22.13.`); } return null; }
      const dau = `${st.mtimeMs}-${st.size}`, cu = nho.get(ma);
      if (cu?.dau === dau) return cu;
      const [hh, duAn] = await Promise.all([docNeuCo(f), docNeuCo(path.join(dir, 'du-an.json'))]);
      if (!hh || !duAn) return null;
      cu?.tra?.dong();
      const k = { dir, hh, duAn, dau, tra: taoTraCuu(sqlite, dir, hh, duAn, !nhap) };
      nho.set(ma, k);
      return k;
    },
    dong() { for (const k of nho.values()) k.tra.dong(); nho.clear(); },
  };
}

/** Hình GeoJSON của một dòng trong kho: có sẵn, không thì suy từ hình 3D (khối → vành đáy, ống → đường tim), không suy được thì lấy tâm. `ll`: [x, y] → [kinh, vĩ]. */
export function hinhDoiTuong(r, ll) {
  if (r.hinh) return JSON.parse(r.hinh);
  if (r.kieu !== 'khoi' && r.kieu !== 'ong') return { type: 'Point', coordinates: ll([r.x, r.y]) };
  const d = JSON.parse(Buffer.from(r.dang).toString('utf8'));
  if (r.kieu === 'khoi') { const kin = r => { const v = r.map(ll); return [...v, v[0]]; }, vung = p => [p.vanh, ...(p.lo ?? [])].map(kin); return d.them ? { type: 'MultiPolygon', coordinates: [d, ...d.them].map(vung) } : { type: 'Polygon', coordinates: vung(d) }; }
  return d.truc.length === 1 ? { type: 'LineString', coordinates: d.truc[0].map(ll) } : { type: 'MultiLineString', coordinates: d.truc.map(t => t.map(ll)) };
}

/** Tra đối tượng của các lớp trong kho, từ bản chụp `ban/<n>.db` (bản nháp: kho đang sửa, mở rồi đóng ngay để không cản việc ghi). `giu`: giữ tệp mở. */
function taoTraCuu({ DatabaseSync }, dir, hh, duAn, giu) {
  const mo = new Map(), { kx, ky } = hh.chieu, toXY = (lon, lat) => [(lon - duAn.goc.lon) * kx, (lat - duAn.goc.lat) * ky];
  let danhMuc = null;
  async function kho(ma) {
    if (!mo.has(ma)) {
      const chup = path.join(dir, 'lop', ma, 'ban', `${hh.lop[ma]}.db`), f = await fs.access(chup).then(() => chup, () => path.join(dir, 'lop', ma, 'kho.db')), db = new DatabaseSync(f, { readOnly: true }), cau = new Map();
      db.exec('PRAGMA busy_timeout=2000');
      mo.set(ma, { db, cau: sql => { let c = cau.get(sql); if (!c) cau.set(sql, c = db.prepare(sql)); return c; }, nua: db.prepare('SELECT max(co) c FROM dt').get().c / 2, chiMuc: new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'loc\\_%' ESCAPE '\\'").all().map(r => r.name.slice(4))) });
    }
    return mo.get(ma);
  }
  const dongHet = () => { for (const { db } of mo.values()) db.close(); mo.clear(); }, xong = v => { if (!giu) dongHet(); return v; };
  const ll = ([x, y]) => [Math.round((duAn.goc.lon + x / kx) * 1e7) / 1e7, Math.round((duAn.goc.lat + y / ky) * 1e7) / 1e7];
  const doiTuong = r => ({ type: 'Feature', id: r.khoa, geometry: hinhDoiTuong(r, ll), properties: JSON.parse(r.tt) }), COT = 'khoa, tt, hinh, kieu, dang, x, y';
  return {
    /** Mục của các lớp trong kho, cùng dạng với lop.json của bản dựng. */
    danhMuc: () => (danhMuc ??= docNeuCo(path.join(dir, hh.danhMuc)).then(d => d.lop)),
    co: ma => Object.hasOwn(hh.lop, ma),
    async mot(ma, khoa) { const r = (await kho(ma)).cau(`SELECT ${COT} FROM dt WHERE khoa=? AND tt IS NOT NULL`).get(khoa); return xong(r ? doiTuong(r) : null); },
    /** Phần hồ sơ đã sửa của lớp: { khoá: { muc?, chiTiet?, dich? } | null }. */
    thayDoi: ma => (hh.thayDoi[ma] ? docNeuCo(path.join(dir, hh.thayDoi[ma])) : null),
    /**
     * `khung`: [tây, nam, đông, bắc] độ | null; `loc`: [[cột, giá trị]]. → { tong, ds }; `tong` null: nhiều hơn DEM_TOI, không đếm hết. Cột không lọc nhanh
     * được trên lớp đông → { chuaDuoc: tên cột }.
     */
    async tim(l, { khung, loc, limit, offset }) {
      const k = await kho(l.ma), dk = ['tt IS NOT NULL'], ts = [];
      if (khung) {
        const [x0, y0] = toXY(khung[0], khung[1]), [x1, y1] = toXY(khung[2], khung[3]);
        dk.push('x BETWEEN ? AND ?', 'y BETWEEN ? AND ?', 'x1 >= ?', 'x0 <= ?', 'y1 >= ?', 'y0 <= ?');
        ts.push(x0 - k.nua, x1 + k.nua, y0 - k.nua, y1 + k.nua, x0, x1, y0, y1);
      } else { const cham = loc.find(([c]) => l.soDoiTuong > LOC_NHANH && !k.chiMuc.has(c)); if (cham) return xong({ chuaDuoc: cham[0] }); }
      for (const [c, v] of loc) { dk.push(`json_extract(tt, '$."${c.replace(/["']/g, '')}"') = ?`); ts.push(v); }
      const o = `FROM dt WHERE ${dk.join(' AND ')}`, dong = l.soDoiTuong > LOC_NHANH;
      let tong = ts.length ? k.cau(`SELECT count(*) n FROM (SELECT 1 ${o} LIMIT ?)`).get(...ts, dong ? DEM_TOI + 1 : -1).n : l.soDoiTuong;
      if (dong && ts.length && tong > DEM_TOI) tong = null;
      return xong({ tong, ds: k.cau(`SELECT ${COT} ${o} ORDER BY id LIMIT ? OFFSET ?`).all(...ts, limit, offset).map(doiTuong) });
    },
    dong: dongHet,
  };
}
