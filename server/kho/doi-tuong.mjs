// Sửa một đối tượng: kiểm giá trị theo khai báo cột của lớp, tính lại hình, hàng thuộc tính trong ô và phần hiển thị. Thuần, không ghi gì.
import { doHinh, khoi, luoi, ong, tamGiac } from './hinh.mjs';
import { cotCuaCachVe, veHinh } from './ve-hinh.mjs';

const json = b => JSON.parse(Buffer.from(b).toString('utf8'));

/** Phần hiển thị của một đối tượng: phần đầu tiên có `khi` khớp thuộc tính, không phần nào khớp → phần cuối. `phan[].khi`: { cột: [giá trị, …] } | không có. */
export function phanCua(lop, tt) {
  const i = lop.phan.findIndex(p => !p.khi || Object.entries(p.khi).every(([k, ds]) => ds.includes(tt?.[k])));
  return i < 0 ? lop.phan.length - 1 : i;
}

/** Giá trị người dùng gõ cho cột `ten` → [cột, giá trị đúng kiểu | null]. */
export function kiemGiaTri(lop, ten, v) {
  const c = lop.cot.find(x => x.ten === ten);
  if (!c) throw new Error(`lớp ${lop.ma} không có cột "${ten}" (có: ${lop.cot.map(x => x.ten).join(', ')})`);
  if (c.chiDoc) throw new Error(`cột "${ten}" không sửa được`);
  if (v === null || v === '') { if (c.batBuoc) throw new Error(`cột "${ten}" không được để trống`); return [c, null]; }
  if (c.kieu === 'so') { const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.')); if (!Number.isFinite(n)) throw new Error(`cột "${ten}" phải là số`); v = n; } else v = String(v);
  if (c.chon && !c.chon.includes(v)) throw new Error(`cột "${ten}" chỉ nhận: ${c.chon.join(', ')}`);
  return [c, v];
}

/**
 * `d`: đối tượng đọc từ kho. `doi`: { thuocTinh: { cột: giá trị | null }, dich: [x Đông, y Bắc, cao] m }. `he`: hệ toạ độ của dự án (moDuAn().he). Lớp từ tệp (có `cachVe`)
 * vẽ lại từ hình gốc, nên vật nằm trên mặt đất dời sang chỗ cao thấp khác vẫn nằm trên mặt đất.
 * → { moi: đối tượng đủ cột, doiHinh: hình hoặc vị trí có đổi, nhac: [lời nhắc] }
 */
export function apSua(lop, d, { thuocTinh = {}, dich = null }, he) {
  const moi = { ...d }, nhac = [], { toLL } = he, tuGoc = lop.cachVe && d.hinh ? cotCuaCachVe(lop.cachVe) : null; // cột nào làm đổi hình khi vẽ lại từ hình gốc
  let doiHinh = false;
  if (Object.keys(thuocTinh).length) {
    if (!d.tt) throw new Error(`${d.khoa} là phụ kiện, không có hồ sơ: chỉ dời hoặc xoá được`);
    moi.tt = { ...d.tt };
    if (d.hang) moi.hang = { ...d.hang };
    for (const [ten, tho] of Object.entries(thuocTinh)) {
      const [c, v] = kiemGiaTri(lop, ten, tho);
      if (v === null) delete moi.tt[ten]; else moi.tt[ten] = v;
      if (c.hang && moi.hang) moi.hang[c.hang] = v;
      if (tuGoc) { if (tuGoc.has(ten) && (v ?? null) !== (d.tt[ten] ?? null)) doiHinh = true; continue; }
      if (!(c.duongKinh || c.chieuCao) || v === null || v === d.tt[ten]) continue;
      if (d.kieu !== (c.duongKinh ? 'ong' : 'khoi')) { nhac.push(`${d.khoa}: chỉ có hình sẵn, đổi ${ten} không làm đổi hình`); continue; }
      const h = json(moi.dang), r = v / 2000;
      if (c.chieuCao) { // số tầng thì nhân với chiều cao một tầng; chân khối giữ nguyên
        const heSo = c.chieuCao === true ? 1 : c.chieuCao;
        Object.assign(moi, khoi(h.vanh, d.tt[ten] == null ? (h.day ?? 0) + v * heSo : h.cao + (v - d.tt[ten]) * heSo, h.day, h)); doiHinh = true; continue;
      }
      if (lop.cotCaoDay && moi.hang?.[lop.cotCaoDay] > -9999) moi.hang[lop.cotCaoDay] -= r - h.r; // đáy ống xuống theo bán kính
      Object.assign(moi, ong(h.truc, r));
      doiHinh = true;
    }
  }
  if (dich) {
    if (dich.length !== 3 || !dich.every(Number.isFinite)) throw new Error('độ dời phải là ba số: x Đông, y Bắc, cao (m)');
    if (d.phan < 0) throw new Error(`hình của ${d.khoa} nằm ở lớp khác, chưa dời được từ lớp ${lop.ma}`);
    const [a, b, c] = dich, diem = p => [p[0] + a, p[1] + b, p[2] + c], h = d.kieu === 'luoi' ? null : json(moi.dang);
    if (d.kieu === 'ong') Object.assign(moi, ong(h.truc.map(t => t.map(diem)), h.r));
    else if (d.kieu === 'khoi') { const v = r => r.map(([x, y]) => [x + a, y + b]); Object.assign(moi, khoi(v(h.vanh), h.cao + c, (h.day ?? 0) + c, { lo: h.lo?.map(v), them: h.them?.map(p => ({ vanh: v(p.vanh), lo: p.lo?.map(v) })) })); }
    else Object.assign(moi, luoi(tamGiac(d).map((v, i) => v + (i % 3 === 0 ? a : i % 3 === 1 ? c : -b))));
    if (d.truc) moi.truc = d.truc.map(t => t.map(diem));
    if (lop.cotCaoDay && moi.hang?.[lop.cotCaoDay] > -9999) moi.hang = { ...moi.hang, [lop.cotCaoDay]: moi.hang[lop.cotCaoDay] + c };
    if (d.hinh) {
      const [o, p] = [toLL(0, 0), toLL(a, b)], dl = p[0] - o[0], dv = p[1] - o[1], di = q => (typeof q[0] === 'number' ? [Math.round((q[0] + dl) * 1e8) / 1e8, Math.round((q[1] + dv) * 1e8) / 1e8, ...q.slice(2)] : q.map(di));
      moi.hinh = { ...d.hinh, coordinates: di(d.hinh.coordinates) }; // Z trong hình gốc giữ nguyên: phần nâng lên nằm ở `dich`
    }
    moi.dich = (d.dich ?? [0, 0, 0]).map((v, i) => Math.round((v + dich[i]) * 1000) / 1000);
    doiHinh = true;
  }
  if (doiHinh) Object.assign(moi, tuGoc ? veHinh(moi.hinh, moi.tt ?? {}, lop.cachVe, he, moi.dich?.[2] ?? 0) : doHinh(moi));
  if (d.phan >= 0 && moi.tt) moi.phan = phanCua(lop, moi.tt);
  return { moi, doiHinh, nhac };
}

/** Phần hồ sơ tài sản phải đè lên bản dựng sẵn khi đối tượng đã sửa: { muc, chiTiet, dich } theo `cot[].hoSo` ('muc.t', 'chiTiet.dn', …). */
export function hoSoDe(lop, d) {
  const ra = {}, dat = (duong, v) => { const k = duong.split('.'), cuoi = k.pop(); let o = ra; for (const x of k) o = o[x] ??= {}; o[cuoi] = v; };
  for (const c of lop.cot) for (const duong of c.hoSo ?? []) dat(duong, d.tt[c.ten] ?? null);
  if (lop.cotCaoDay && d.hang?.[lop.cotCaoDay] > -9999) dat('chiTiet.caoDoDay', Math.round(d.hang[lop.cotCaoDay] * 100) / 100);
  if (d.kieu === 'ong') dat('chiTiet.banKinh', Math.round(json(d.dang).r * 1000) / 1000);
  if (d.dich) ra.dich = d.dich;
  return ra;
}
