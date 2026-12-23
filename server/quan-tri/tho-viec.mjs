// Tiến trình con làm việc nặng cho trang quản lý: nhận việc qua IPC, gọi server/kho/, trả kết quả. Tiến trình duy nhất ghi vào kho.
import fs from 'node:fs/promises';
import path from 'node:path';
import { congBo, datLop, don, goLop, moDuAn, quayLai, sua, taoDuAn, tuCongBo, veLai, xuLy } from '../kho/lop.mjs';
import { docThu } from './doc-tep.mjs';
import { cachVeGoiY, napTep } from './nap-tep.mjs';

const DATA = path.resolve(process.env.TWIN_DATA ?? 'data'), TEP = id => { if (!/^[0-9a-f]{24}$/.test(id)) throw new Error('mã tệp không hợp lệ'); return path.join(DATA, 'quan-tri', 'tai-len', `${id}.bin`); };
/** Sau khi có bản nháp: tự công bố nếu lớp bật và không vướng phanh. */
const ket = async (da, ma, ban, nguoi, them = {}) => ({ ban: ban.ban, ...them, congBo: await tuCongBo(da, ma, { nguoi }) });

/** Mỗi việc: (đối số, { log }) → kết quả gửi về trang. */
export const VIEC = {
  async 'tao-du-an'({ duAn, thamSo }) { await taoDuAn(DATA, duAn, thamSo); return { ma: duAn }; },
  async 'doc-thu'({ duAn, thamSo: { tep, ...chon } }) {
    const da = duAn && await moDuAn(DATA, duAn), { docMoHinh, laMoHinh } = await import('./doc-mo-hinh.mjs');
    if (laMoHinh(TEP(tep))) { const { kieu, hinh, ...r } = await docMoHinh(TEP(tep), { tam: da ? [da.cauHinh.goc.lon, da.cauHinh.goc.lat] : null, trong: chon.trong ?? null }); return { ...r, kieu: 'mo-hinh', dinhDang: kieu }; }
    const r = docThu(TEP(tep), { tam: da ? [da.cauHinh.goc.lon, da.cauHinh.goc.lat] : null, ...chon });
    return r.tong ? { ...r, cachVe: cachVeGoiY(r) } : r;
  },
  async 'nap-tep'({ duAn, lop, nguoi, thamSo: { tep, thay, tenTep, tuDong, ...chon } }, { log }) {
    const da = await moDuAn(DATA, duAn), r = await napTep(da, TEP(tep), { ...chon, ma: lop }, { thay, tenTep, nguoi, log });
    if (tuDong) await datLop(da, lop, { tuDong });
    const ban = await xuLy(da, lop, { nguoi, log });
    await fs.rm(TEP(tep), { force: true });
    return ket(da, lop, ban, nguoi, { so: r.so, boQua: r.boQua });
  },
  /** Mô hình 3D → một vật trong lớp mô hình, hoặc thay mô hình của vật `thay`. */
  async 'nap-mo-hinh'({ duAn, lop, nguoi, thamSo: { tep, tenTep, ...chon } }, { log }) {
    const da = await moDuAn(DATA, duAn), { napMoHinh } = await import('./nap-mo-hinh.mjs'), { ban, khoa, anhThieu } = await napMoHinh(da, TEP(tep), { ...chon, ma: lop }, { tenTep, nguoi, log });
    await fs.rm(TEP(tep), { force: true });
    return chon.thay ? ket(da, lop, ban, nguoi, { khoa, anhThieu }) : { ban: ban.ban, khoa, anhThieu, congBo: null }; // vật mới còn phải kéo vào đúng chỗ: để người dùng tự công bố
  },
  async 'xu-ly'({ duAn, lop, nguoi }, { log }) { const da = await moDuAn(DATA, duAn); return ket(da, lop, await xuLy(da, lop, { nguoi, log }), nguoi); },
  async sua({ duAn, lop, nguoi, thamSo: { ds } }) { const da = await moDuAn(DATA, duAn), { ban, soO, nhac, khoa } = await sua(da, lop, ds, { nguoi }); return ket(da, lop, ban, nguoi, { soO, nhac, ...(khoa ? { khoa } : {}) }); },
  /** Đổi cài đặt; hình hoặc phương án đổi thì dựng lại ngay thành bản nháp. */
  async dat({ duAn, lop, nguoi, thamSo }, { log }) {
    const da = await moDuAn(DATA, duAn), { can } = await datLop(da, lop, thamSo);
    if (can === 've-lai') await veLai(da, lop);
    if (!can) return { ban: null };
    return ket(da, lop, await xuLy(da, lop, { nguoi, log }), nguoi);
  },
  async 'cong-bo'({ duAn, nguoi, thamSo: { lop, lyDo } }) { return congBo(await moDuAn(DATA, duAn), lop, { nguoi, lyDo }); },
  async 'quay-lai'({ duAn, lop, nguoi, thamSo: { ban, boNhap } }) { return quayLai(await moDuAn(DATA, duAn), lop, ban, { nguoi, boNhap }); },
  async go({ duAn, lop, nguoi, thamSo: { xoa } }) { return goLop(await moDuAn(DATA, duAn), lop, { nguoi, xoa }); },
  async don({ duAn }) { return don(await moDuAn(DATA, duAn)); },
};

if (process.send) {
  let hang = Promise.resolve();
  process.on('message', v => {
    hang = hang.then(async () => {
      try {
        if (!Object.hasOwn(VIEC, v.loai)) throw new Error(`không có loại việc ${v.loai}`);
        const xong = await VIEC[v.loai](v, { log: dong => process.send({ id: v.id, dong }) });
        process.send({ id: v.id, xong: xong ?? null, rss: process.memoryUsage.rss() });
      } catch (e) { process.send({ id: v.id, loi: e?.message ?? String(e), rss: process.memoryUsage.rss() }); if (!e?.message || e instanceof TypeError) console.error(e); }
    });
  });
  process.on('disconnect', () => process.exit(0));
}
