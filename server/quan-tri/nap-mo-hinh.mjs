// Tệp mô hình 3D tải lên + lựa chọn của người dùng → vật trong lớp mô hình: đọc, dựng ba mức, ghi tệp hình theo mã băm, rồi đặt vào chỗ.
import path from 'node:path';
import { themMoHinh } from '../kho/lop.mjs';
import { ghiTheoBam } from '../kho/dung.mjs';
import { dungMuc } from '../kho/mo-hinh.mjs';
import { docMoHinh } from './doc-mo-hinh.mjs';
import { maTuTen } from './nap-tep.mjs';

/**
 * `chon`: { ma: mã lớp, tenLop?, mau?, ngam?, tuDong? (khi lớp chưa có), ten: tên vật, tiLe?, lat? (đơn vị và trục đứng, bỏ trống thì theo máy đoán), trong?: tệp trong zip,
 *   dat?: chỗ đặt { ll, huong, kieuCao, soCao } (bỏ trống: theo toạ độ trong tệp, không có thì tâm dự án), thay?: khoá của vật được thay mô hình }. → { ban, khoa, tamGiac, anhThieu }
 */
export async function napMoHinh(da, tep, chon, { tenTep = null, nguoi = null, log = () => {} } = {}) {
  const { lon, lat } = da.cauHinh.goc, r = await docMoHinh(tep, { tam: [lon, lat], trong: chon.trong ?? null });
  if (r.nhieu) throw new Error(`tệp zip có ${r.nhieu.length} mô hình, phải chọn một: ${r.nhieu.join(', ')}`);
  const donVi = { tiLe: chon.tiLe ?? r.tiLe, lat: chon.lat ?? r.lat };
  if (!(donVi.tiLe >= 1e-4 && donVi.tiLe <= 1e4)) throw new Error('cỡ phải là số từ 0,0001 đến 10.000');
  if (![0, 90, 180, 270].includes(donVi.lat)) throw new Error('lật chỉ nhận 0, 90, 180, 270 độ');
  log(`đọc được ${r.tamGiac.toLocaleString('vi-VN')} tam giác, ${r.soVatLieu} vật liệu, ${r.soAnh} ảnh${r.anhThieu.length ? `; thiếu ${r.anhThieu.join(', ')}` : ''}`);
  const { hop, tamGiac, muc } = await dungMuc(r.hinh, { ...donVi, log }), dir = path.join(da.lopDir(chon.ma), 'o'), tepMuc = [];
  for (const { buf, saiSo, tamGiac } of muc) { const { ten, bytes, br } = await ghiTheoBam(dir, buf, 'glb'); tepMuc.push({ ten, saiSo, tamGiac, bytes, br }); }
  const kieu = { ten: chon.trong?.split('/').pop() ?? tenTep ?? chon.ten ?? 'mô hình', hop, tamGiac, muc: tepMuc, ...(r.anhThieu.length ? { anhThieu: r.anhThieu } : {}), nguon: { tep: tenTep, kieu: r.kieu, ...donVi, luc: new Date().toISOString(), nguoi } };
  const san = r.viTri && { ll: r.viTri.ll, huong: r.viTri.huong, kieuCao: 'moc', soCao: r.viTri.caoDo }, dat = chon.thay ? chon.dat : { ll: [lon, lat], ...san, ...chon.dat };
  const { ban, khoa } = await themMoHinh(da, { ma: chon.ma, ten: chon.tenLop, mau: chon.mau, ngam: chon.ngam, tuDong: chon.tuDong }, { kieu, vat: { ten: chon.ten, khoa: maTuTen(chon.ten ?? 'mo-hinh'), thay: chon.thay, dat } }, { nguoi });
  return { ban, khoa, tamGiac, anhThieu: r.anhThieu };
}
