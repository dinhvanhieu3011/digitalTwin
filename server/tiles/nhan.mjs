// Điểm đặt nhãn (đợt 2 rút gọn, spec 7.10 điểm 2): công trình đặc biệt, Trục chính / Cổng chính, lô công nghiệp → nhan.json cạnh meta.json.
// Toạ độ cảnh: x = Đông, z = −Bắc, y = cao độ mặt lô + NANG (chấm nhãn nằm trên mặt lô được nâng theo caoDoLo, không chìm dưới đất).
import { lotToLocal } from '../../src/saban/lots.js';

export const NANG = 0.15;
const PHAN_LOP_CONG_NGHIEP = 'DAT_SX_Congnghiep_HT';
const taoMa = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * lo: canh.lo; bang: lapBangCongTrinh / docBangCongTrinh (null được); proj: phép chiếu mét; caoDoLo: Map<mã lô, yCanh>.
 * → [{ id, loai: 'cong-trinh' | 'truc' | 'cong' | 'lo', ten, ma?, congNang?, x, y, z }]; thứ tự: công trình (theo mã), điểm (theo bảng), lô CN (theo mã).
 */
export function lapNhan({ lo, bang, proj, caoDoLo = null }) {
  const theoMa = new Map();
  for (const l of lo ?? []) if (l?.ma != null && !theoMa.has(String(l.ma))) theoMa.set(String(l.ma), l);
  const cao = ma => (caoDoLo?.get(String(ma)) ?? 0) + NANG;
  const nhan = [];

  const congTrinh = [...(bang?.congTrinh ?? [])].sort((a, b) => taoMa(a.ma, b.ma));
  const daCo = new Set();
  for (const c of congTrinh) {
    const l = theoMa.get(String(c.ma));
    if (!l || daCo.has(c.ma)) continue; // id duy nhất: mã lặp trong bảng lấy dòng đầu
    daCo.add(c.ma);
    const [x, bac] = lotToLocal(l, proj).center;
    nhan.push({ id: `ct:${c.ma}`, loai: 'cong-trinh', ten: c.ten, ma: c.ma, congNang: c.congNang, x, y: cao(c.ma), z: -bac });
  }
  (bang?.diem ?? []).forEach((d, i) => {
    const [x, bac] = proj.toXY(d.lon, d.lat);
    // điểm nhãn của nền không thuộc lô → nằm ở mặt đất (y = NANG)
    nhan.push({ id: `diem:${i}`, loai: d.loai, ten: d.ten, x, y: NANG, z: -bac });
  });
  const congNghiep = [...theoMa.values()].filter(l => l.chiTieu?.phanLop === PHAN_LOP_CONG_NGHIEP).sort((a, b) => taoMa(String(a.ma), String(b.ma)));
  for (const l of congNghiep) {
    const [x, bac] = lotToLocal(l, proj).center;
    nhan.push({ id: `lo:${l.ma}`, loai: 'lo', ten: String(l.ma), ma: String(l.ma), x, y: cao(l.ma), z: -bac });
  }
  return nhan;
}
