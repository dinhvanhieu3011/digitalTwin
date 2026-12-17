// Quyết định khi bấm cảnh: chọn hạ tầng, chọn tài sản (cột đèn, cây, kênh / hồ, công trình lớn của lô), bỏ qua, hay đi tiếp luồng
// nhà / lô cũ. Thuần JS: không THREE, không DOM — test trong Node.

/**
 * Tên vật liệu (do bộ dựng đặt, adopt.js giữ nguyên) → loại tài sản tìm theo điểm bấm. 'den': lampMaterial (src/scene/materials.js);
 * 'cay': tán + thân cây (src/scene/builders.js buildTrees; lớp cay-den IFC dùng lại vật liệu đó).
 */
export const VAT_LIEU_CAY_DEN = Object.freeze({ den: Object.freeze(['den']), cay: Object.freeze(['cay']) });
/** Tên vật liệu mặt nước (waterMaterial). */
export const VAT_LIEU_NUOC = 'nuoc';

const BAN_KINH = 3; // m: điểm bấm trên mesh đèn / cây cách mục quá xa → không phải mục đó (vd. bụi, cây ước tính)

/**
 * f1 = featureOf(h1) của tileset tat-ca | null; h1 = { vatLieu, diem: [x Đông, y Bắc] } | null; kho = taoKhoTaiSan(...) | null.
 * chiChonLo (màn Đất đai & Quy hoạch: chỉ bấm được lô): hạ tầng / tài sản / bỏ qua đều thành 'tiep' — luồng nhà / lô cũ lo phần còn lại.
 * → { kieu: 'ha-tang' } | { kieu: 'tai-san', muc } | { kieu: 'bo-qua' } | { kieu: 'tiep' }.
 */
export function viecChon({ f1 = null, h1 = null, kho = null, chiChonLo = false } = {}) {
  if (chiChonLo) return { kieu: 'tiep' };
  if (f1?.cls === 'ha_tang') return { kieu: 'ha-tang' };
  if (!kho) return { kieu: 'tiep' }; // bản dựng cũ: không có danh mục tài sản
  if (f1?.cls === 'cong_trinh') {
    const muc = kho.theoChoDat(f1.row?.ma_cho_dat);
    return muc ? { kieu: 'tai-san', muc } : { kieu: 'tiep' };
  }
  const vatLieu = h1?.vatLieu;
  const [x, y] = Array.isArray(h1?.diem) ? h1.diem : [];
  const coDiem = Number.isFinite(x) && Number.isFinite(y);
  if (typeof vatLieu === 'string' && Object.hasOwn(VAT_LIEU_CAY_DEN, vatLieu)) {
    const muc = coDiem ? kho.timGan(x, y, VAT_LIEU_CAY_DEN[vatLieu], BAN_KINH) : null;
    return muc ? { kieu: 'tai-san', muc } : { kieu: 'bo-qua' };
  }
  if (vatLieu === VAT_LIEU_NUOC && coDiem) {
    const muc = kho.timMatNuoc(x, y);
    if (muc) return { kieu: 'tai-san', muc };
  }
  return { kieu: 'tiep' };
}

/** Màn Đất đai (chỉ chọn lô): đối tượng bấm là nhà có mã lô → mã lô; còn lại (hạ tầng, công trình, lô...) → null (công trình rơi về tia lô). */
export function nhaThuocLo(f) {
  const ma = f?.cls === 'nha' ? f.row?.ma_lo : null;
  return ma != null && ma !== '' ? ma : null;
}
