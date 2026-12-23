// Tra bảng dữ liệu trong một luồng riêng: tìm chữ trên lớp một triệu dòng mất cả giây, không được làm đứng máy chủ.
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { docLop, moDuAn } from '../kho/lop.mjs';
import { docDong } from '../kho/tra-dong.mjs';

/** → { dong(duAn, lop, câu hỏi của docDong, req): Promise, tat() }. Lần lượt từng câu; người hỏi đã bỏ đi (gõ tiếp chữ khác) thì câu đó không chạy nữa. */
export function moTra(dataRoot) {
  let tho = null, dang = null;
  const cho = [];
  const mo = () => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { traDong: dataRoot }, execArgv: ['--no-warnings'], resourceLimits: { maxOldGenerationSizeMb: 512 } });
    w.unref();
    w.on('message', ({ r, loi }) => { const v = dang; dang = null; if (loi != null) v?.loi(new Error(loi)); else v?.ok(r); chay(); });
    const gay = e => { if (tho !== w) return; tho = null; const v = dang; dang = null; v?.loi(e); chay(); };
    w.on('error', gay); w.on('exit', () => gay(new Error('luồng tra dữ liệu dừng đột ngột, thử lại')));
    return w;
  };
  const chay = () => { if (dang) return; for (let v; (v = cho.shift());) { if (v.req?.socket?.destroyed || v.req?.destroyed && !v.req.complete) { v.loi(Object.assign(new Error('người hỏi đã bỏ đi'), { code: 'ABORT_ERR' })); continue; } dang = v; (tho ??= mo()).postMessage(v.cau); return; } };
  return {
    dong: (duAn, lop, q, req) => new Promise((ok, loi) => { cho.push({ cau: { duAn, lop, q }, req, ok, loi }); chay(); }),
    tat() { const w = tho; tho = null; return w?.terminate(); },
  };
}

if (!isMainThread && workerData?.traDong && parentPort) parentPort.on('message', async ({ duAn, lop, q }) => {
  try { const da = await moDuAn(workerData.traDong, duAn); parentPort.postMessage({ r: await docDong(da, await docLop(da, lop), q) }); } catch (e) { parentPort.postMessage({ loi: e?.message ?? String(e) }); }
});
