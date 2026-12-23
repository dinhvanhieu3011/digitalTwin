// Khoá ghi của một thư mục dữ liệu: bộ dựng tile, kho lớp và lệnh sao lưu cùng dùng. Tách riêng để máy chủ quản lý không phải nạp cả bộ dựng.
import fs from 'node:fs/promises';
import path from 'node:path';

/** Khoá hỏng/rỗng (không đọc được pid) trẻ hơn mức này coi như đang giữ (tiến trình kia vừa tạo, chưa ghi xong). */
export const LOCK_FRESH_MS = 30_000;
/** Khoá có pid còn sống nhưng ghi thời điểm cũ hơn mức này coi như mồ côi (pid đã bị tái dùng sau khi tiến trình dựng chết đột ngột). */
export const LOCK_MAX_AGE_MS = 2 * 60 * 60_000;

/** pid còn sống? (EPERM: có tiến trình nhưng không được phép báo hiệu → còn sống.) */
function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

/**
 * Khoá dựng của dự án: `<tilesDir>/.khoa` = { pid, batDau, token }, tạo bằng open 'wx' (nguyên tử). Đã có khoá:
 * - pid trong khoá còn sống và khoá trẻ hơn `maxAgeMs` (theo `batDau`; thiếu/hỏng thì theo mtime tệp) → đang giữ → null. Một lần
 *   dựng kéo dài vài phút (validator tối đa 10 phút) nên trần mặc định 2 giờ dư nhiều; quá trần → coi là mồ côi: pid đã bị hệ điều
 *   hành cấp lại cho tiến trình khác sau khi tiến trình dựng chết đột ngột (nếu không, dự án bị kẹt vĩnh viễn);
 * - pid đã chết → khoá mồ côi, cướp (xoá nếu nội dung chưa đổi kể từ lúc đọc, rồi tạo lại);
 * - không đọc được pid (rỗng / hỏng): trẻ hơn LOCK_FRESH_MS → đang giữ (tiến trình kia đang ghi), cũ hơn → cướp.
 * → { release() } | null. release chỉ xoá khoá còn mang token của chính mình.
 * Còn một khe hẹp: hai tiến trình cùng cướp một khoá mồ côi trong cùng vài micro giây — chấp nhận (cần tiến trình chết + hai lần
 * dựng khởi động cùng lúc).
 */
export async function acquireLock(tilesDir, { maxAgeMs = LOCK_MAX_AGE_MS } = {}) {
  await fs.mkdir(tilesDir, { recursive: true });
  const file = path.join(tilesDir, '.khoa');
  const token = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    let fh;
    try {
      fh = await fs.open(file, 'wx');
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let text, st;
      try { [text, st] = await Promise.all([fs.readFile(file, 'utf8'), fs.stat(file)]); } catch (e2) { if (e2.code === 'ENOENT') continue; throw e2; }
      let held;
      try {
        const k = JSON.parse(text);
        const t = Date.parse(k.batDau);
        held = pidAlive(k.pid) && Date.now() - (Number.isFinite(t) ? t : st.mtimeMs) < maxAgeMs;
      } catch { held = Date.now() - st.mtimeMs < LOCK_FRESH_MS; }
      if (held) return null;
      const again = await fs.readFile(file, 'utf8').catch(() => null);
      if (again === text) await fs.rm(file, { force: true });
      continue;
    }
    try { await fh.writeFile(JSON.stringify({ pid: process.pid, batDau: new Date().toISOString(), token })); } finally { await fh.close(); }
    return {
      async release() {
        const cur = await fs.readFile(file, 'utf8').catch(() => null);
        try { if (cur && JSON.parse(cur).token === token) await fs.rm(file, { force: true }); } catch { /* khoá hỏng: không phải của mình */ }
      },
    };
  }
  return null;
}
