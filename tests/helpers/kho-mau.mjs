// Dữ liệu mẫu cho các test của kho: một mạng ống có hai trạng thái và một khu nhà.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { napLop, taoDuAn } from '../../server/kho/lop.mjs';
import { doHinh, khoi, luoi, ong, tamGiac } from '../../server/kho/hinh.mjs';

export const GOC = { lon: 106.8258, lat: 20.98036 };
export const LOP_ONG = {
  ma: 'cap-nuoc', ten: 'Cấp nước', nhom: 'ngam', mau: '#3B82F6', cotCaoDay: 'cao_do_day', hoSo: ['cap-nuoc'],
  phan: [
    { ma: 'ngam-cap-nuoc', trangThai: 'da-lam', khi: { trangThai: ['da-lam'] }, vatLieu: { ten: 'ngam', haiMat: true } },
    { ma: 'qh-cap-nuoc', trangThai: 'quy-hoach', vatLieu: { ten: 'ngam-qh', haiMat: true } },
  ],
  bang: { ten: 'ha_tang', cot: { ma: 'STRING', loai: 'STRING', dn: 'INT32', cao_do_day: 'FLOAT32', trang_thai: 'STRING' } },
  cot: [
    { ten: 'khoa', kieu: 'chu', chiDoc: true }, { ten: 'loai', kieu: 'chu', chiDoc: true }, { ten: 'ten', kieu: 'chu', hoSo: ['muc.t'] },
    { ten: 'trangThai', kieu: 'chu', chon: ['da-lam', 'dang-lam', 'chua-lam'], batBuoc: true, hang: 'trang_thai', hoSo: ['muc.s'] },
    { ten: 'dn', kieu: 'so', hang: 'dn', duongKinh: true, hoSo: ['chiTiet.dn'] },
  ],
};
/** Lưới ống `n` × `n` ngả, cạnh 100 m; một phần ba chưa làm; mỗi ngả một phụ kiện chỉ có hình. */
export function mangOng(n = 12) {
  const ds = [];
  const them = (a, b) => {
    const i = ds.length, truc = [[[...a, -1], [...b, -1]]], tt = i % 3 ? 'da-lam' : 'chua-lam', h = ong(truc, 0.1), khoa = `ong-${i}`;
    ds.push({ khoa, phan: i % 3 ? 0 : 1, ...h, ...doHinh(h), truc, hang: { ma: khoa, loai: 'ong', dn: 200, cao_do_day: 1, trang_thai: tt }, tt: { khoa, loai: 'ong', ten: `Ống ${i}`, trangThai: tt, dn: 200 }, hinh: { type: 'LineString', coordinates: [GOC, GOC].map(g => [g.lon, g.lat]) } });
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const p = [i * 100 - 600, j * 100 - 600];
    if (i + 1 < n) them(p, [p[0] + 100, p[1]]);
    if (j + 1 < n) them(p, [p[0], p[1] + 100]);
    const h = luoi(tamGiac(khoi([[p[0] - 0.2, p[1] - 0.2], [p[0] + 0.2, p[1] - 0.2], [p[0] + 0.2, p[1] + 0.2], [p[0] - 0.2, p[1] + 0.2]], -0.8, -1.2)));
    ds.push({ khoa: `co-${i}-${j}`, phan: 0, ...h, ...doHinh(h), hang: { ma: `co-${i}-${j}`, loai: 'co', dn: -1, cao_do_day: -9999, trang_thai: 'da-lam' } });
  }
  return ds;
}
export const LOP_NHA = {
  ma: 'nha', ten: 'Nhà', nhom: 'mat-bang', phan: [{ ma: 'nha', vatLieu: { ten: 'nha-khoi' } }],
  bang: { ten: 'nha', cot: { khoa: 'STRING', loai: 'STRING', cao: 'FLOAT32', tang: 'INT32' } },
  cot: [{ ten: 'khoa', kieu: 'chu', chiDoc: true }, { ten: 'loai', kieu: 'chu' }, { ten: 'cao', kieu: 'so', chieuCao: true }, { ten: 'tang', kieu: 'so' }],
};
/** `n` × `n` nhà cách nhau `buoc` m, giữa khu có vài tháp. */
export function khuNha(n = 40, buoc = 25) {
  const ds = [], r = n * buoc / 2;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = i * buoc - r, y = j * buoc - r, thap = (i * 7 + j * 13) % 97 === 0, w = thap ? 20 : 8 + (i * j) % 5, cao = thap ? 80 : 4 + (i + j) % 9, khoa = `nha-${i}-${j}`;
    const h = khoi([[x, y], [x + w, y], [x + w, y + w], [x, y + w]], cao);
    ds.push({ khoa, phan: 0, ...h, ...doHinh(h), mau: [0.7, 0.4 + (i % 3) / 10, 0.3], tt: { khoa, loai: thap ? 'thap' : 'nha', cao, tang: Math.round(cao / 3.5) } });
  }
  return ds;
}
/** Dự án tạm trong thư mục tạm, tự xoá sau test. `dong`: các việc phải làm trước khi xoá (tắt máy chủ đang mở tệp; Windows không cho xoá tệp đang mở). */
export async function duAnMau(t, { phang = true, lop = [[LOP_ONG, mangOng()]], ...them } = {}) {
  const data = await fs.mkdtemp(path.join(os.tmpdir(), 'kho-lop-'));
  const dong = [];
  t.after(async () => { for (const f of dong) await f(); await fs.rm(data, { recursive: true, force: true, maxRetries: 5 }); });
  const da = await taoDuAn(data, 'thu', { ten: 'Khu thử', goc: GOC, doCao: -25, phang, ...them });
  for (const [cauHinh, ds] of lop) await napLop(da, cauHinh, ds);
  return { data, da, dong };
}
