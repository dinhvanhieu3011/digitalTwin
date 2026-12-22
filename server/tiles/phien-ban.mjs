// Quản lý phiên bản tile (spec 2026-12-22 mục 5): bản nháp `nhap-<N>`, bản đã công bố `v<N>`, ô thô (v<N> cũ hoặc `tho-<N>`), con trỏ
// `hien-hanh.json`, sổ `so-phien-ban.jsonl`. Công bố và quay lại chỉ đổi tên thư mục và con trỏ, không dựng lại gì.
//   node server/tiles/phien-ban.mjs danh-sach | cong-bo <N> [--ly-do "…"] | quay-lai <N> | ghim <N> | bo-ghim <N> | don
//   chung: [--du-an songkhoai] [--data data] [--nguoi tên]
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { ID_RE, renameWithRetry } from '../store.mjs';
import { writeJsonAtomic } from './io.mjs';

const TEN_BAN = /^(v|nhap-|tho-)([1-9]\d*)$/;
const docNeuCo = async f => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
export const thuMucTile = (dataRoot, duAn) => { if (!ID_RE.test(duAn)) throw new Error(`mã dự án không hợp lệ: ${duAn}`); return path.join(dataRoot, 'tiles', duAn); };

/** Mọi thư mục phiên bản trên đĩa → [{ thuMuc, kieu: 'v' | 'nhap-' | 'tho-', rev }]. */
async function thuMucBan(dir) {
  const ds = await fs.readdir(dir, { withFileTypes: true }).catch(e => { if (e.code === 'ENOENT') return []; throw e; });
  return ds.filter(d => d.isDirectory() && TEN_BAN.test(d.name)).map(d => { const [, kieu, n] = TEN_BAN.exec(d.name); return { thuMuc: d.name, kieu, rev: Number(n) }; }).sort((a, b) => a.rev - b.rev);
}
/** Số cho bản sắp dựng: lớn hơn mọi bản trên đĩa và con trỏ (con trỏ hỏng thì coi như không có). */
export async function soBanMoi(dir) {
  const ct = await docNeuCo(path.join(dir, 'hien-hanh.json')).catch(() => null);
  return Math.max(0, Number.isInteger(ct?.rev) ? ct.rev : 0, ...(await thuMucBan(dir)).map(b => b.rev)) + 1;
}
const ghiSo = (dir, muc) => fs.appendFile(path.join(dir, 'so-phien-ban.jsonl'), JSON.stringify({ luc: new Date().toISOString(), ...muc }) + '\n');
async function docSo(dir) {
  const s = await fs.readFile(path.join(dir, 'so-phien-ban.jsonl'), 'utf8').catch(e => { if (e.code === 'ENOENT') return ''; throw e; });
  return s.split('\n').filter(Boolean).map(l => JSON.parse(l));
}

/** → { hienHanh: số bản | null, ban: [{ rev, thuMuc, loai: 'nhap' | 'cong-bo' | 'tho', dangDung, ghim, ngayDung, tho }] } mới nhất trước. */
export async function danhSach(dataRoot, duAn) {
  const dir = thuMucTile(dataRoot, duAn), ct = await docNeuCo(path.join(dir, 'hien-hanh.json'));
  const ghim = new Set();
  for (const m of await docSo(dir)) if (m.viec === 'ghim') ghim.add(m.rev); else if (m.viec === 'bo-ghim') ghim.delete(m.rev);
  const ban = [];
  for (const b of await thuMucBan(dir)) {
    const meta = await docNeuCo(path.join(dir, b.thuMuc, 'meta.json'));
    if (!meta) continue;
    ban.push({ rev: b.rev, thuMuc: b.thuMuc, loai: b.kieu === 'nhap-' ? 'nhap' : meta.dang === 2 ? 'cong-bo' : 'tho', dangDung: b.kieu === 'v' && ct?.rev === b.rev, ghim: ghim.has(b.rev), ngayDung: meta.ngayDung ?? null, toiUuLuc: meta.toiUuLuc ?? null, tho: meta.tho ?? null });
  }
  return { hienHanh: Number.isInteger(ct?.rev) ? ct.rev : null, ban: ban.reverse() };
}

async function datConTro(dir, rev, nguoi) {
  const meta = await docNeuCo(path.join(dir, `v${rev}`, 'meta.json'));
  if (!meta) throw new Error(`không có bản v${rev} trên đĩa`);
  await writeJsonAtomic(path.join(dir, 'hien-hanh.json'), { rev, ngayDung: meta.ngayDung, congBoLuc: new Date().toISOString(), ...(nguoi ? { nguoi } : {}) });
}

/**
 * Công bố bản nháp `rev`: nhap-<N> → v<N> rồi đổi con trỏ. Dừng giữa hai bước thì con trỏ vẫn ở bản cũ, gọi lại là làm tiếp.
 * Báo cáo có `chan` → từ chối. Có phần hỏng hoặc vượt ngân sách mà không có `lyDo` → từ chối, nêu rõ.
 */
export async function congBo(dataRoot, duAn, rev, { nguoi, lyDo } = {}) {
  const dir = thuMucTile(dataRoot, duAn), nhap = path.join(dir, `nhap-${rev}`), v = path.join(dir, `v${rev}`);
  const coNhap = !!await docNeuCo(path.join(nhap, 'meta.json'));
  if (!coNhap && !await docNeuCo(path.join(v, 'meta.json'))) throw new Error(`không có bản nháp ${rev}`);
  const bc = await docNeuCo(path.join(coNhap ? nhap : v, 'bao-cao.json'));
  if (bc?.chan?.length) throw new Error(`không công bố được: ${bc.chan[0]}`);
  const canh = [...(bc?.hong ?? []).map(h => `trang sẽ mất ${h.ten} (${h.loi})`), ...(bc?.vuot ?? []).map(x => `${x.ten} ${x.giaTri} ${x.donVi}, trần ${x.tran}`)];
  if (canh.length && !lyDo) throw new Error(`cần lý do để công bố: ${canh.join('; ')}`);
  if (coNhap && await docNeuCo(path.join(v, 'meta.json'))) throw new Error(`đã có v${rev}, không ghi đè; dựng lại bản nháp để lấy số mới`);
  if (coNhap) await renameWithRetry(nhap, v);
  await datConTro(dir, rev, nguoi);
  await ghiSo(dir, { viec: 'cong-bo', rev, nguoi, lyDo });
  return { rev, canh };
}

/** Đổi con trỏ về bản `v<rev>` còn trên đĩa. */
export async function quayLai(dataRoot, duAn, rev, { nguoi, lyDo } = {}) {
  const dir = thuMucTile(dataRoot, duAn);
  await datConTro(dir, rev, nguoi);
  await ghiSo(dir, { viec: 'quay-lai', rev, nguoi, lyDo });
  return { rev };
}
export async function ghimBan(dataRoot, duAn, rev, bat, { nguoi } = {}) { await ghiSo(thuMucTile(dataRoot, duAn), { viec: bat ? 'ghim' : 'bo-ghim', rev, nguoi }); }

/**
 * Dọn: giữ bản đang dùng, bản ghim, `giu` bản công bố mới nhất; nháp quá `nhapNgay` ngày bị xoá; ô thô chỉ xoá khi có bản tối ưu khác và
 * không bản nào còn trên đĩa lấy từ nó. → tên các thư mục đã xoá.
 */
export async function don(dataRoot, duAn, { giu = 5, nhapNgay = 14, homNay = Date.now(), nguoi } = {}) {
  const dir = thuMucTile(dataRoot, duAn), { ban } = await danhSach(dataRoot, duAn);
  const cong = ban.filter(b => b.loai === 'cong-bo'), giuLai = new Set(ban.filter(b => b.dangDung || b.ghim).map(b => b.thuMuc));
  cong.slice(0, giu).forEach(b => giuLai.add(b.thuMuc));
  for (const b of ban) if (b.loai === 'nhap' && homNay - Date.parse(b.toiUuLuc ?? 0) < nhapNgay * 86400e3) giuLai.add(b.thuMuc);
  for (const b of ban) if (giuLai.has(b.thuMuc) && b.tho) giuLai.add(b.tho);
  const tho = ban.filter(b => b.loai === 'tho');
  if (tho.length && !ban.some(b => giuLai.has(b.thuMuc) && b.loai !== 'tho')) giuLai.add(tho[0].thuMuc); // chưa có bản tối ưu nào: giữ ô thô mới nhất
  const xoa = ban.filter(b => !giuLai.has(b.thuMuc)).map(b => b.thuMuc);
  for (const t of xoa) await fs.rm(path.join(dir, t), { recursive: true, force: true, maxRetries: 5 });
  if (xoa.length) await ghiSo(dir, { viec: 'don', xoa, nguoi });
  return xoa;
}

const DUNG = 'dùng: node server/tiles/phien-ban.mjs danh-sach | cong-bo <N> [--ly-do "…"] | quay-lai <N> | ghim <N> | bo-ghim <N> | don   [--du-an <mã>] [--data <thư mục>] [--nguoi <tên>]';
async function main(argv) {
  const { values: v, positionals: [viec, so] } = parseArgs({ args: argv, allowPositionals: true, options: { 'du-an': { type: 'string', default: 'songkhoai' }, data: { type: 'string', default: 'data' }, nguoi: { type: 'string' }, 'ly-do': { type: 'string' } } });
  const a = [v.data, v['du-an']], rev = Number(so), nguoi = v.nguoi;
  if (['cong-bo', 'quay-lai', 'ghim', 'bo-ghim'].includes(viec) && !Number.isInteger(rev)) throw new Error(DUNG);
  if (viec === 'danh-sach') { const { ban } = await danhSach(...a); for (const b of ban) console.log(`${b.dangDung ? '→' : ' '} ${b.thuMuc.padEnd(9)} ${{ nhap: 'nháp', 'cong-bo': 'đã công bố', tho: 'ô thô' }[b.loai]}${b.ghim ? ', ghim' : ''}${b.tho ? `, từ ${b.tho}` : ''}  ${b.toiUuLuc ?? b.ngayDung ?? ''}`); return; }
  if (viec === 'cong-bo') { const r = await congBo(...a, rev, { nguoi, lyDo: v['ly-do'] }); console.log(`Đã công bố v${rev}.`); for (const c of r.canh) console.log(`  lưu ý: ${c}`); return; }
  if (viec === 'quay-lai') { await quayLai(...a, rev, { nguoi, lyDo: v['ly-do'] }); console.log(`Đang dùng lại v${rev}.`); return; }
  if (viec === 'ghim' || viec === 'bo-ghim') { await ghimBan(...a, rev, viec === 'ghim', { nguoi }); console.log(viec === 'ghim' ? `Đã ghim ${rev}.` : `Đã bỏ ghim ${rev}.`); return; }
  if (viec === 'don') { const x = await don(...a, { nguoi }); console.log(x.length ? `Đã xoá ${x.join(', ')}.` : 'Không có gì để xoá.'); return; }
  throw new Error(DUNG);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1; });
