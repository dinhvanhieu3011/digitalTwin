// Các phương án hiển thị (spec 2026-12-23 mục 5): cách chia ô ghép với cách nhìn từ xa. Người dùng chọn tay được bất kỳ phương án nào hợp với lớp.

/** Thứ tự = từ đơn giản tới phức tạp: hai phương án nhanh ngang nhau thì máy lấy cái đứng trước. */
export const PHUONG_AN = Object.freeze([
  { ma: 'mot-tep', ten: 'Một tệp', chia: 'mot-tep', xa: null, moTa: 'Cả lớp trong một tệp. Hợp với lớp nhỏ.' },
  { ma: 'luoi', ten: 'Lưới', chia: 'luoi', xa: null, moTa: 'Chia ô đều, chỉ tải ô trong tầm nhìn. Nhìn xa phải tải mọi ô.' },
  { ma: 'to-truoc', ten: 'Vật to trước', chia: 'to-truoc', xa: null, moTa: 'Từ xa hiện vật to, lại gần thêm vật nhỏ.' },
  { ma: 'luoi+net', ten: 'Lưới + nét từ xa', chia: 'luoi', xa: 'net', moTa: 'Từ xa vẽ đường tim bằng nét mảnh (vật dạng điểm thì vẽ chấm), lại gần đổi sang hình thật. Hợp với ống, cáp, đường, camera, trạm.' },
  { ma: 'luoi+anh', ten: 'Lưới + ảnh từ trên', chia: 'luoi', xa: 'anh', moTa: 'Từ xa hiện ảnh nhìn từ trên, lại gần đổi sang hình thật. Hợp với nhiều vật dày đặc.' },
  { ma: 'to-truoc+anh', ten: 'Vật to trước + ảnh từ trên', chia: 'to-truoc', xa: 'anh', moTa: 'Ảnh nhìn từ trên làm nền, vật to nổi khối ngay từ xa. Hợp với thành phố.' },
].map(Object.freeze));

/** Các số của phương án; mỗi lớp đổi riêng được (mục nâng cao). */
export const THAM_SO = Object.freeze({
  canhM: 1400,   // lưới: cạnh ô gộp lớn nhất (m); rộng hơn thì toạ độ 16 bit lệch quá 1,1 cm
  tranKB: 512,   // lưới: tổng ước lượng của một ô gộp, trước khi nén
  tranSo: 1500,  // vật to trước: số đối tượng nhiều nhất mỗi ô
  pxTach: 6,     // vật to trước: tải ô con khi vật to nhất trong đó cao hơn mức này trên màn hình (điểm ảnh)
  doiNetM: 1000, // nét từ xa: camera gần hơn mức này thì đổi sang hình thật (m)
  boNganM: 2,    // nét từ xa: bỏ đoạn ngắn hơn (m)
  anhPx: 2048,   // ảnh từ trên: cạnh ảnh (điểm)
});

/** Lớp mô hình 3D chỉ có một cách hiển thị (lop-mo-hinh.mjs), nên không nằm trong danh sách để chọn. */
const MO_HINH = Object.freeze({ ma: 'mo-hinh', ten: 'Mô hình nhiều mức', chia: 'mo-hinh', xa: null, moTa: 'Mỗi mô hình có mức xa, mức vừa, mức gần; máy người xem chỉ tải mức vừa đủ cho tầm nhìn.' });
export function layPhuongAn(ma) {
  const p = ma === 'mo-hinh' ? MO_HINH : PHUONG_AN.find(x => x.ma === ma);
  if (!p) throw new Error(`không có phương án "${ma}" (có: ${PHUONG_AN.map(x => x.ma).join(', ')})`);
  return p;
}
/** Khoảng cho phép: người dùng gõ nhầm một số quá lớn thì báo ngay, không để máy hết bộ nhớ giữa chừng. */
export const KHOANG = Object.freeze({ canhM: [50, 5000], tranKB: [1, 8192], tranSo: [1, 100000], pxTach: [0.5, 200], doiNetM: [20, 50000], boNganM: [0, 1000], anhPx: [128, 4096] });
/** Phương án dùng được cho lớp: nét từ xa cần đường tim hoặc vật dạng điểm. */
export const hopVoi = ({ coDuongTim }) => PHUONG_AN.filter(p => p.xa !== 'net' || coDuongTim);
export function thamSoCua(rieng = {}) {
  for (const [k, v] of Object.entries(rieng)) {
    if (!Object.hasOwn(THAM_SO, k) || typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`tham số "${k}" không hợp lệ`);
    if (v < KHOANG[k][0] || v > KHOANG[k][1] || (k === 'anhPx' && v % 4)) throw new Error(`tham số "${k}" phải từ ${KHOANG[k][0]} đến ${KHOANG[k][1]}${k === 'anhPx' ? ', chia hết cho 4' : ''}`);
  }
  return { ...THAM_SO, ...rieng };
}
