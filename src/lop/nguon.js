// Nguồn dữ liệu của bộ dùng lớp: hỏi máy chủ bản đang dùng, danh mục lớp, tra đối tượng. Thuần JS, chạy được trong Node.
import { khoGoi } from './goi.js';

/** 404 của máy chủ; `loi` = mã trong thân JSON ('chua-dung-tile' | 'thieu-ban-tile') nếu có. */
export class KhongThay extends Error { constructor(loi = null) { super('không tìm thấy'); this.loi = loi; } }

export async function layJson(url, tai = (...a) => fetch(...a)) {
  let r;
  try { r = await tai(url, { credentials: 'omit' }); } catch { throw new Error('mất kết nối tới máy chủ'); }
  if (r.status === 404) throw new KhongThay(await r.json().then(j => (typeof j?.loi === 'string' ? j.loi : null), () => null));
  if (!r.ok) throw new Error(`máy chủ trả ${r.status}`);
  return r.json();
}

/**
 * Mở nguồn. `may`: địa chỉ máy chủ ('' = cùng trang). `tai`: hàm thay cho fetch (trang quản lý gửi kèm phiên đăng nhập). Chỉ `meta.json` phải hỏi lại máy chủ mỗi lần mở; mọi thứ khác trình duyệt giữ vĩnh viễn:
 * lớp nền nằm dưới `/3d/<dự án>/v<N>/` (bản đã công bố không bao giờ sửa), lớp trong kho (`meta.kho`, server/kho/) là các tệp tên theo nội dung.
 */
export async function moNguon({ duAn = 'songkhoai', may = '', tai = (...a) => fetch(...a) } = {}) {
  const day = `${may}/3d/${encodeURIComponent(duAn)}`;
  const meta = await layJson(`${day}/meta.json`, tai);
  if (!meta?.goc || !meta?.vung || !Number.isInteger(meta.rev)) throw new Error('meta.json thiếu goc/vung/rev');
  if (Number.isInteger(meta.dang) && meta.dang > 2) throw new Error('trang đã cũ so với dữ liệu, hãy tải lại trang');
  const goc = `${day}/v${meta.rev}`, kho = meta.kho ?? null;
  const json = ten => layJson(`${goc}/${ten}`, tai);
  const diaChiGoi = (ds, dau) => Object.entries(ds ?? {}).map(([lop, f]) => [lop, `${dau}/${f}`]);
  const goi = khoGoi(Object.fromEntries([...diaChiGoi(meta.goi, goc), ...diaChiGoi(kho?.goi, day)]), tai);
  const trongKho = ten => !!kho && Object.hasOwn(kho.tile, ten);
  let dm = null;
  const danhMuc = () => (dm ??= (async () => { // lớp nền của bản dựng + lớp trong kho (cùng mã thì lấy trong kho)
    const [nen, cuaKho] = await Promise.all([meta.rev > 0 ? json('lop.json') : { lop: [] }, kho ? layJson(`${day}/${kho.danhMuc}`, tai).then(d => d.lop) : []]);
    const theoMa = new Map(cuaKho.map(l => [l.ma, l]));
    return { ...nen, goc: meta.goc, lop: [...nen.lop.map(l => theoMa.get(l.ma) ?? l), ...cuaKho.filter(l => !nen.lop.some(n => n.ma === l.ma))] };
  })().catch(e => { dm = null; throw e; }));
  const ogc = `${may}/ogc/${encodeURIComponent(duAn)}/collections`;
  const doiTuong = d => ({ ...d.properties, khoa: d.id, hinh: d.geometry });

  return {
    duAn, meta, goc, day, goi, json, danhMuc, trongKho, tai,
    /** Địa chỉ mục lục 3D Tiles của lớp tile `ten`. */
    diaChi: ten => (trongKho(ten) ? `${day}/${kho.tile[ten]}` : `${goc}/${ten}/tileset.json`),
    /** Hồ sơ các đối tượng đã sửa trong kho, gộp mọi lớp: { [khoá]: { muc?, chiTiet?, dich? } | null } (server/kho/ho-so-de.mjs). */
    async thayDoi() { return Object.assign({}, ...await Promise.all(Object.values(kho?.thayDoi ?? {}).map(f => layJson(`${day}/${f}`, tai)))); },
    /** Bản dựng có đủ gói và sản phẩm dẫn xuất (đã qua bước tối ưu). */
    toiUu: meta.dang === 2,
    /**
     * Tra đối tượng của lớp `ma`. `khung`: [tây, nam, đông, bắc] (độ); `loc`: { cột: giá trị }. → { tong, doiTuong: [{ khoa, …, hinh }] }
     * `tong` null: lớp đông và quá nhiều đối tượng khớp, máy chủ không đếm hết.
     */
    async tim(ma, { khung, loc = {}, toiDa = 100, tu = 0 } = {}) {
      const q = new URLSearchParams({ limit: toiDa, offset: tu, ...(khung ? { bbox: khung.join(',') } : {}), ...loc });
      const r = await layJson(`${ogc}/${encodeURIComponent(ma)}/items?${q}`, tai);
      return { tong: r.numberMatched ?? null, doiTuong: r.features.map(doiTuong) };
    },
    /** Một đối tượng kèm hồ sơ đầy đủ (`chiTiet`) | null. */
    async xem(ma, khoa) {
      try { return doiTuong(await layJson(`${ogc}/${encodeURIComponent(ma)}/items/${encodeURIComponent(khoa)}`, tai)); } catch (e) { if (e instanceof KhongThay) return null; throw e; }
    },
  };
}
