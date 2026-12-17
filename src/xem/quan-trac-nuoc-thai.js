// Nhóm "Quan trắc nước thải tự động" của thẻ công trình XLNT — hàm thuần, không DOM.
// Phần thật (công suất, quy tắc tính lượng nước thải, tên trạm) lấy từ trang amatavn.com của chủ đầu tư; phần số đo trực tuyến là
// MINH HOẠ (sinh ổn định theo mã lô, không phải số đo thật). Không nêu QCVN, nơi nhận dữ liệu hay camera: nguồn không có các thông tin này.
import { hashSeed, rng } from '../geo.js';

const dinhDang = (soLe) => new Intl.NumberFormat('vi-VN', { minimumFractionDigits: soLe, maximumFractionDigits: soLe });
const fmtNguong = (n, c) => new Intl.NumberFormat('vi-VN', { minimumFractionDigits: c.soLeNguong ?? 0, maximumFractionDigits: 2 }).format(n);
const fmt0 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const hai = (n) => String(n).padStart(2, '0');

function nguongChu(c) {
  const g = c.nguong;
  if (!g) return '';
  if (g.min != null && g.max != null) return ` (${fmtNguong(g.min, c)}–${fmtNguong(g.max, c)})`;
  if (g.max != null) return ` (≤ ${fmtNguong(g.max, c)})`;
  if (g.min != null) return ` (≥ ${fmtNguong(g.min, c)})`;
  return '';
}

/**
 * Nhóm quan trắc nước thải của một công trình. `muc` = mục danh mục (khoá `lo:<mã>`, `l` = công năng), `du` = nội dung
 * quan-trac-nuoc-thai.json. Chỉ lô công năng `xlnt` CÓ tên trạm trong `du.tram` mới có nhóm; khác → [].
 * → [{ ten, nguon, minhHoa, dong: [[nhãn, giá trị]] }] — nhóm 1 phần thật (nguồn amatavn.com), nhóm 2 số đo minh hoạ.
 */
export function nhomQuanTrac(muc, du) {
  if (!muc || !du || typeof muc.k !== 'string' || !muc.k.startsWith('lo:') || muc.l !== 'xlnt') return [];
  const ma = muc.k.slice(3);
  const tram = Object.hasOwn(du.tram ?? {}, ma) ? du.tram[ma] : null;
  if (!tram?.ten) return [];
  const cs = du.thong?.congSuatToanKcm3Ngay, ty = du.thong?.tyLeNuocThaiTrenNuocCap;
  const that = [['Trạm', tram.ten]];
  if (typeof cs === 'number') that.push(['Công suất xử lý toàn KCN', `${fmt0.format(cs)} m³/ngày`]);
  if (typeof ty === 'number') that.push(['Lượng nước thải tính theo', `${fmt0.format(Math.round(ty * 100))} % lượng nước cấp sử dụng hàng tháng`]);
  const nhom = [{ ten: 'Quan trắc nước thải tự động', nguon: du.nguon?.ten ?? 'amatavn.com', minhHoa: false, dong: that }];

  const r = rng(hashSeed(`quan-trac-nuoc-thai:${ma}`));
  const dong = [];
  for (const c of Array.isArray(du.chiTieu) ? du.chiTieu : []) {
    const [lo, hi] = c.khoang;
    const soLe = c.soLe ?? 0;
    const v = Math.min(hi, Math.max(lo, Number(((lo + (hi - lo) * r())).toFixed(soLe))));
    dong.push([c.nhan, `${dinhDang(soLe).format(v)}${c.donVi ? ` ${c.donVi}` : ''}${nguongChu(c)}`]);
  }
  dong.push(['Cập nhật lần cuối', `hôm nay ${hai(6 + Math.floor(r() * 11))}:${hai(Math.floor(r() * 60))}`]);
  dong.push(['Số trong ngoặc', 'ngưỡng cảnh báo (minh hoạ)']);
  nhom.push({ ten: 'Số đo trực tuyến', nguon: 'minh hoạ', minhHoa: true, dong });
  return nhom;
}
