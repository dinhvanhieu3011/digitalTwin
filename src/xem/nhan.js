// Nhãn nổi trên trang xem (đợt 2 rút gọn, spec 7.10 điểm 2): công trình đặc biệt, Trục chính / Cổng chính, lô công nghiệp khi gần.
// `chonNhanHien` thuần (không DOM, không three) → test trong Node; `taoLopNhan` là lớp DOM tái dùng phần tử, chỉ đổi transform.

/** Màu chấm theo công năng; `khac`, `truc`, `cong`, `lo` có màu riêng. */
export const MAU_CONG_NANG = Object.freeze({
  xlnt: '#2fa6b5',
  dien: '#f2b134',
  'cap-nuoc': '#3b86f0',
  'ho-dieu-hoa': '#44b97f',
  'dieu-hanh': '#e5573d',
  'dich-vu': '#a56be0',
  'the-thao': '#7bc043',
  khac: '#8c939c',
  truc: '#ff7a45',
  cong: '#ff7a45',
  lo: '#c9ced6',
});

const UU_TIEN = Object.freeze({ 'cong-trinh': 0, truc: 1, cong: 1, lo: 2 });
const uuTien = loai => UU_TIEN[loai] ?? 2;
const CHE_DO_CHI_CONG_TRINH = new Set(['ngam', 'mat-cat']);

/**
 * Chọn nhãn hiện cho khung hình này.
 * chieu(x, y, z) → { x, y, z } NDC (three Vector3.project); kichThuoc { w, h } px; viTriCamera { x, y, z }.
 * Bỏ: chiếu z ≥ 1 (sau camera / quá xa) hoặc |x|, |y| > 1; nhãn `lo` xa ≥ `gan` m; Ngầm / Mặt cắt chỉ giữ công trình.
 * Chồng hộp chữ (ocChu) → giữ ưu tiên cao (công trình > trục / cổng > lô), cùng ưu tiên giữ nhãn gần camera hơn; hoà thì theo id (tất định).
 * → [{ id, sx, sy }] theo thứ tự ưu tiên; (sx, sy) = điểm neo (chấm) trên màn hình, px.
 */
export function chonNhanHien(nhan, { chieu, kichThuoc, viTriCamera, gan = 800, cheDo = '3d', ocChu = { w: 120, h: 22 } }) {
  if (!Array.isArray(nhan) || !nhan.length) return [];
  const chiCongTrinh = CHE_DO_CHI_CONG_TRINH.has(cheDo);
  const ung = [];
  for (const n of nhan) {
    if (chiCongTrinh && n.loai !== 'cong-trinh') continue;
    const kc = Math.hypot(n.x - viTriCamera.x, n.y - viTriCamera.y, n.z - viTriCamera.z);
    if (n.loai === 'lo' && !(kc < gan)) continue;
    const p = chieu(n.x, n.y, n.z);
    if (!(p.z < 1) || !(Math.abs(p.x) <= 1) || !(Math.abs(p.y) <= 1)) continue;
    ung.push({ id: n.id, sx: (p.x + 1) / 2 * kichThuoc.w, sy: (1 - p.y) / 2 * kichThuoc.h, kc, uu: uuTien(n.loai) });
  }
  ung.sort((a, b) => a.uu - b.uu || a.kc - b.kc || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const giu = [];
  for (const u of ung) {
    let chong = false;
    for (const g of giu) if (Math.abs(g.sx - u.sx) < ocChu.w && Math.abs(g.sy - u.sy) < ocChu.h) { chong = true; break; }
    if (!chong) giu.push(u);
  }
  return giu.map(({ id, sx, sy }) => ({ id, sx, sy }));
}

/**
 * Lớp DOM: một `div.xm-nhan` mỗi nhãn (dựng một lần, tái dùng), chỉ đổi `transform` / lớp `is-an`.
 * onBam(nhan) khi bấm ghim. capNhat(dsHien) nhận kết quả chonNhanHien; hien(false) ẩn cả lớp; huy() gỡ khỏi DOM.
 */
export function taoLopNhan({ host, nhan, onBam }) {
  const doc = host.ownerDocument;
  const lop = doc.createElement('div');
  lop.className = 'xm-nhan-lop';
  const phanTu = new Map(); // id → { el, x, y, hien }
  const frag = doc.createDocumentFragment();
  for (const n of nhan) {
    const el = doc.createElement('div');
    el.className = `xm-nhan xm-nhan--${n.loai} is-an`;
    el.dataset.id = n.id;
    el.dataset.loai = n.loai;
    if (n.ma != null) el.dataset.ma = n.ma;
    el.style.setProperty('--mau', MAU_CONG_NANG[n.congNang] ?? MAU_CONG_NANG[n.loai] ?? MAU_CONG_NANG.khac);
    const ten = doc.createElement('span');
    ten.className = 'xm-nhan__ten';
    ten.textContent = n.ten;
    ten.title = n.ten;
    const que = doc.createElement('i');
    que.className = 'xm-nhan__que';
    const cham = doc.createElement('i');
    cham.className = 'xm-nhan__cham';
    el.append(ten, que, cham);
    el.addEventListener('click', e => { e.stopPropagation(); onBam?.(n); });
    frag.appendChild(el);
    phanTu.set(n.id, { el, x: NaN, y: NaN, hien: false });
  }
  lop.appendChild(frag);
  host.appendChild(lop);
  let bat = true, soHien = 0;
  const an = p => { if (p.hien) { p.hien = false; p.el.classList.add('is-an'); } };
  return {
    capNhat(dsHien) {
      const co = new Set();
      if (bat) {
        for (const h of dsHien) {
          const p = phanTu.get(h.id);
          if (!p) continue;
          co.add(h.id);
          const x = Math.round(h.sx), y = Math.round(h.sy);
          if (x !== p.x || y !== p.y) { p.x = x; p.y = y; p.el.style.transform = `translate(${x}px, ${y}px)`; }
          if (!p.hien) { p.hien = true; p.el.classList.remove('is-an'); }
        }
      }
      for (const [id, p] of phanTu) if (!co.has(id)) an(p);
      soHien = co.size;
    },
    hien(b) {
      bat = !!b;
      lop.hidden = !bat;
      if (!bat) { for (const p of phanTu.values()) an(p); soHien = 0; }
    },
    soHien: () => soHien,
    huy() { lop.remove(); phanTu.clear(); soHien = 0; },
  };
}
