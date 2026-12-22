// Công thức tối ưu tile (spec 2026-12-22 mục 6): gộp ô nhẹ, mức nhìn xa, gói, sản phẩm dẫn xuất, ngân sách. Đọc từ
// data/du-an/<dự án>/cong-thuc.json; không có tệp → mặc định dưới đây.
import fs from 'node:fs/promises';
import path from 'node:path';

const bang = o => { for (const v of Object.values(o)) if (v && typeof v === 'object') bang(v); return Object.freeze(o); };
const NGAM = () => ({ lop: ['ngam-*', 'qh-*'], tru: ['qh-thiet-bi'] });

export const CONG_THUC_MAC_DINH = bang({
  phienBan: 1,
  // tranKB: tổng dung lượng ô thô của một ô gộp. canhToiDaM: ô rộng hơn thì toạ độ 16 bit lệch quá 1,1 cm.
  gop: [{ ...NGAM(), tranKB: 512, canhToiDaM: 1400 }],
  // doiOM: camera gần lớp hơn mức này thì thay nét bằng ống thật. boDoanNganM: bỏ đoạn quá ngắn, từ xa không thấy.
  mucXa: { ...NGAM(), doiOM: 1000, boDoanNganM: 2 },
  // mỗi lớp một gói; tuyến nhìn xa của các lớp ngầm tự vào chung một gói, ống thật tải rời theo tầm nhìn
  goi: ['cong-trinh', 'duong-nuoc', 'cay-den', 'lo', 'mat-phang', 'thiet-bi', 'qh-thiet-bi'],
  danXuat: { pho: true, caoDo: true, ngap: true, chiTietThietBi: true, chinhMauXuong: true },
  nganSach: { oLonNhatKB: 1024, ngamYeuCau: 60, ngamKB: 5000, manDauKB: 2500 },
});

const TEN = /^[a-z0-9-]+\*?$/;

/** Tên lớp khớp một mẫu trong `lop` (dấu * chỉ ở cuối) và không khớp mẫu nào trong `tru`. */
export function lopKhop(ten, { lop, tru = [] }) {
  const co = ds => ds.some(m => (m.endsWith('*') ? ten.startsWith(m.slice(0, -1)) : ten === m));
  return co(lop) && !co(tru);
}

/** Kiểm công thức → bản sao; sai → Error nêu đúng trường. */
export function kiemCongThuc(ct) {
  const sai = (cho, can) => { throw new Error(`cong-thuc.json: ${cho} phải là ${can}`); };
  const obj = (v, cho) => { if (!v || typeof v !== 'object' || Array.isArray(v)) sai(cho, 'object'); };
  const so = (v, cho) => { if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) sai(cho, 'số lớn hơn 0'); };
  const ten = (v, cho) => {
    if (!Array.isArray(v)) sai(cho, 'danh sách tên lớp');
    v.forEach((x, i) => { if (typeof x !== 'string' || !TEN.test(x)) sai(`${cho}[${i}]`, 'tên lớp, có thể kết thúc bằng *'); });
  };
  const chon = (v, cho) => { obj(v, cho); ten(v.lop, `${cho}.lop`); if (v.tru !== undefined) ten(v.tru, `${cho}.tru`); };
  obj(ct, 'nội dung');
  if (ct.phienBan !== 1) sai('phienBan', '1');
  if (!Array.isArray(ct.gop)) sai('gop', 'danh sách');
  ct.gop.forEach((g, i) => { chon(g, `gop[${i}]`); so(g.tranKB, `gop[${i}].tranKB`); so(g.canhToiDaM, `gop[${i}].canhToiDaM`); });
  if (ct.mucXa !== null) { chon(ct.mucXa, 'mucXa'); so(ct.mucXa.doiOM, 'mucXa.doiOM'); so(ct.mucXa.boDoanNganM, 'mucXa.boDoanNganM'); }
  ten(ct.goi, 'goi');
  obj(ct.danXuat, 'danXuat');
  for (const k of Object.keys(CONG_THUC_MAC_DINH.danXuat)) if (typeof ct.danXuat[k] !== 'boolean') sai(`danXuat.${k}`, 'true hoặc false');
  obj(ct.nganSach, 'nganSach');
  for (const k of Object.keys(CONG_THUC_MAC_DINH.nganSach)) so(ct.nganSach[k], `nganSach.${k}`);
  return JSON.parse(JSON.stringify(ct));
}

export async function docCongThuc(dataRoot, duAn) {
  let chu;
  try { chu = await fs.readFile(path.join(dataRoot, 'du-an', duAn, 'cong-thuc.json'), 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') return kiemCongThuc(CONG_THUC_MAC_DINH);
    throw e;
  }
  let ct;
  try { ct = JSON.parse(chu); } catch { throw new Error('cong-thuc.json: không phải JSON hợp lệ'); }
  return kiemCongThuc(ct);
}
