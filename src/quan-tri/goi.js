// Gọi API và theo dõi việc trong hàng đợi.
import { useSyncExternalStore } from 'react';

/** Phần đường dẫn đứng trước trang: '' khi chạy ở gốc máy chủ, '/quan-tri' khi nằm dưới bansaoso.c2tech.vn/quan-tri/. */
export const GOC = new URL('.', location.href).pathname.replace(/\/$/, '');

export class LoiGoi extends Error { constructor(status, m) { super(m); this.status = status; } }
let hetPhien = () => {};
export const khiHetPhien = f => { hetPhien = f; };

/** `than` bỏ trống: đọc (GET); có: gửi (POST). → JSON | ném LoiGoi có lời giải thích cho người dùng. */
export async function goi(dia, than, { signal } = {}) {
  let r;
  try { r = await fetch(GOC + dia, than === undefined ? { signal } : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Quan-Tri': '1' }, body: JSON.stringify(than), signal }); } catch (e) { if (e.name === 'AbortError') throw e; throw new LoiGoi(0, 'mất kết nối tới máy chủ'); }
  const j = await r.json().catch(() => null);
  if (r.status === 401 && dia !== '/api/dang-nhap') hetPhien();
  if (!r.ok) throw new LoiGoi(r.status, j?.loi ?? `máy chủ trả ${r.status}`);
  return j;
}
/** Tải một tệp lên, báo tiến độ 0–1. → { tep, ten, co } */
export function taiLen(tep, tienDo) {
  return new Promise((ok, loi) => {
    const x = new XMLHttpRequest();
    x.open('POST', `${GOC}/api/tep?ten=${encodeURIComponent(tep.name)}`);
    x.setRequestHeader('X-Quan-Tri', '1'); x.setRequestHeader('Content-Type', 'application/octet-stream');
    x.upload.onprogress = e => { if (e.lengthComputable) tienDo?.(e.loaded / e.total); };
    x.onload = () => { let j = null; try { j = JSON.parse(x.responseText); } catch { /* không phải JSON */ } if (x.status === 200) ok(j); else loi(new LoiGoi(x.status, j?.loi ?? (x.status === 413 ? 'tệp quá lớn' : `máy chủ trả ${x.status}`))); };
    x.onerror = () => loi(new LoiGoi(0, 'mất kết nối khi đang tải tệp'));
    x.send(tep);
  });
}

// ---------------- việc trong hàng đợi ----------------
const cac = new Map(), nghe = new Set(), khiXong = new Set();
let anh = [];
const CHUA = v => v.trangThai === 'cho' || v.trangThai === 'chay';
function nhan(v, imLang = false) {
  const cu = cac.get(v.id);
  if (cu && !CHUA(cu)) return;
  cac.set(v.id, v);
  anh = [...cac.values()].sort((a, b) => b.taoLuc.localeCompare(a.taoLuc)).slice(0, 80);
  for (const f of nghe) f();
  if (!CHUA(v) && !imLang) for (const f of khiXong) f(v);
}
/** Nối kênh sự kiện; mất kết nối thì trình duyệt tự nối lại và lấy bù danh sách. → hàm đóng */
export function theoDoi() {
  const s = new EventSource(`${GOC}/api/su-kien`);
  let lanDau = true;
  s.addEventListener('viec', e => nhan(JSON.parse(e.data)));
  s.onopen = () => { const im = lanDau; lanDau = false; goi('/api/viec').then(ds => ds.reverse().forEach(v => nhan(v, im)), () => {}); };
  return () => { s.close(); cac.clear(); anh = []; };
}
export const useViec = () => useSyncExternalStore(f => { nghe.add(f); return () => nghe.delete(f); }, () => anh);
/** Gọi `f(việc)` mỗi khi một việc kết thúc. → hàm gỡ */
export const ngheXong = f => { khiXong.add(f); return () => khiXong.delete(f); };

/** Chờ một việc xong → việc đó, kèm `ketQua` hoặc `loi`. */
export async function choViec(id) {
  for (;;) {
    const v = await goi(`/api/viec/${id}`);
    if (!CHUA(v)) return v;
    await new Promise(ok => { const go = ngheXong(x => { if (x.id === id) xong(); }), hen = setTimeout(() => xong(), 5000); function xong() { go(); clearTimeout(hen); ok(); } }); // kênh sự kiện có thể đang đứt: 5 giây hỏi lại một lần
  }
}
/** Gửi một yêu cầu tạo việc rồi chờ xong. → { …trả lời, ketQua } ; việc hỏng hoặc bị huỷ → LoiGoi có `viec` (App đã báo lỗi này từ kênh sự kiện). */
export async function lam(dia, than = {}) {
  const r = await goi(dia, than), v = await choViec(r.viec);
  if (v.trangThai !== 'xong') throw Object.assign(new LoiGoi(0, v.loi ?? 'việc này đã bị huỷ'), { viec: true });
  return { ...r, ketQua: v.ketQua };
}

/** fetch cho bộ dùng lớp: dữ liệu trong trang quản lý chỉ gửi ra khi có phiên đăng nhập. */
export const taiCoPhien = (u, o) => fetch(u, { ...o, credentials: 'same-origin' });
