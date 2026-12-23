// Sao lưu kho lớp: mỗi dự án một tệp .tgz theo ngày, nén trong lúc giữ khoá ghi nên không bao giờ chép phải kho đang ghi dở. Chạy hằng đêm bằng systemd timer.
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { ID_RE } from '../store.mjs';
import { acquireLock } from '../tiles/khoa.mjs';

const nghi = ms => new Promise(r => setTimeout(r, ms));
/** `tar -cz <mục>` chạy ở `cwd`, ghi ra `tep` (ghi tạm rồi đổi tên). Đọc qua đường ống nên không vướng cách hiểu tên ổ đĩa của từng bản tar. */
async function nen(cwd, muc, tep, bo = []) {
  const tam = `${tep}.dang-ghi`, tar = spawn('tar', ['-cz', ...bo.map(b => `--exclude=${b}`), ...muc], { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  let loi = '';
  tar.stderr.on('data', d => { loi = (loi + d).slice(-2000); });
  const xong = new Promise((ok, hong) => { tar.on('error', hong); tar.on('close', ma => (ma === 0 ? ok() : hong(new Error(`tar hỏng (mã ${ma}): ${loi.trim()}`)))); });
  try { await Promise.all([pipeline(tar.stdout, createWriteStream(tam, { mode: 0o600 })), xong]); await fs.rename(tam, tep); } catch (e) { await fs.rm(tam, { force: true }); throw e; }
  return (await fs.stat(tep)).size;
}

/** → [{ ma, tep, bytes, xoa: số bản cũ đã xoá }]. `giu`: số bản giữ lại của mỗi dự án; `choMs`: chờ việc đang chạy trên dự án tối đa bao lâu. */
export async function saoLuu(dataRoot, ra, { giu = 14, choMs = 15 * 60e3, luc = new Date() } = {}) {
  const goc = path.join(dataRoot, 'kho'), dau = luc.toISOString().replace(/[-:]|\.\d+Z$/g, '').replace('T', '-'), kq = [];
  await fs.mkdir(ra, { recursive: true, mode: 0o700 });
  const donCu = async ma => { // chỉ đụng tới tệp do chính lệnh này đặt tên
    const cu = (await fs.readdir(ra)).filter(f => f.startsWith(`${ma}-`) && /^\d{8}-\d{6}\.tgz$/.test(f.slice(ma.length + 1))).sort().slice(0, -giu);
    for (const f of cu) await fs.rm(path.join(ra, f), { force: true });
    return cu.length;
  };
  for (const d of (await fs.readdir(goc, { withFileTypes: true }).catch(() => [])).filter(d => d.isDirectory() && ID_RE.test(d.name))) {
    let khoa;
    for (const het = Date.now() + choMs; !(khoa = await acquireLock(path.join(goc, d.name)));) { if (Date.now() > het) throw new Error(`dự án ${d.name} bận quá lâu, chưa sao lưu được`); await nghi(2000); }
    const tep = path.join(ra, `${d.name}-${dau}.tgz`);
    let bytes;
    try { bytes = await nen(goc, [d.name], tep, ['.khoa', 'da-xoa', '*.moi.db', '*.tmp']); } finally { await khoa.release(); }
    kq.push({ ma: d.name, tep, bytes, xoa: await donCu(d.name) });
  }
  const qt = path.join(dataRoot, 'quan-tri'), muc = (await fs.readdir(qt).catch(() => [])).filter(f => ['tai-khoan.json', 'cai-dat.json'].includes(f)); // có mã băm mật khẩu: tệp ra cũng chỉ chủ đọc được
  if (muc.length) { const tep = path.join(ra, `quan-tri-${dau}.tgz`); kq.push({ ma: 'quan-tri', tep, bytes: await nen(qt, muc, tep), xoa: await donCu('quan-tri') }); }
  return kq;
}
