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
 * Mở nguồn. `may`: địa chỉ máy chủ ('' = cùng trang). Chỉ `meta.json` phải hỏi lại máy chủ mỗi lần mở; mọi thứ khác nằm dưới
 * `/3d/<dự án>/v<N>/`, bản đã công bố không bao giờ sửa nên trình duyệt giữ vĩnh viễn.
 */
export async function moNguon({ duAn = 'songkhoai', may = '', tai } = {}) {
  const day = `${may}/3d/${encodeURIComponent(duAn)}`;
  const meta = await layJson(`${day}/meta.json`, tai);
  if (!meta?.goc || !meta?.vung || !Number.isInteger(meta.rev)) throw new Error('meta.json thiếu goc/vung/rev');
  if (Number.isInteger(meta.dang) && meta.dang > 2) throw new Error('trang đã cũ so với dữ liệu, hãy tải lại trang');
  const goc = `${day}/v${meta.rev}`;
  const json = ten => layJson(`${goc}/${ten}`, tai);
  const goi = khoGoi(Object.fromEntries(Object.entries(meta.goi ?? {}).map(([lop, f]) => [lop, `${goc}/${f}`])), tai);
  let dm = null;
  const danhMuc = () => (dm ??= json('lop.json').catch(e => { dm = null; throw e; }));
  const ogc = `${may}/ogc/${encodeURIComponent(duAn)}/collections`;
  const doiTuong = d => ({ ...d.properties, hinh: d.geometry });

  return {
    duAn, meta, goc, goi, json, danhMuc,
    /** Bản dựng có đủ gói và sản phẩm dẫn xuất (đã qua bước tối ưu). */
    toiUu: meta.dang === 2,
    /**
     * Tra đối tượng của lớp `ma`. `khung`: [tây, nam, đông, bắc] (độ); `loc`: { cột: giá trị }. → { tong, doiTuong: [{ khoa, …, hinh }] }
     */
    async tim(ma, { khung, loc = {}, toiDa = 100, tu = 0 } = {}) {
      const q = new URLSearchParams({ limit: toiDa, offset: tu, ...(khung ? { bbox: khung.join(',') } : {}), ...loc });
      const r = await layJson(`${ogc}/${encodeURIComponent(ma)}/items?${q}`, tai);
      return { tong: r.numberMatched, doiTuong: r.features.map(doiTuong) };
    },
    /** Một đối tượng kèm hồ sơ đầy đủ (`chiTiet`) | null. */
    async xem(ma, khoa) {
      try { return doiTuong(await layJson(`${ogc}/${encodeURIComponent(ma)}/items/${encodeURIComponent(khoa)}`, tai)); } catch (e) { if (e instanceof KhongThay) return null; throw e; }
    },
  };
}
