// Làm đẹp nhà xưởng mẫu bằng Blender (spec docs/superpowers/specs/2026-12-21-blender-lam-dep-xuong-design.md).
//   node scripts/blender/lam-dep-xuong.mjs [--mau S,M,L,XL] [--blender <blender.exe>] [--ra <thư mục>] [--chay-thu]
// Mỗi mẫu: đo khung (khung-xuong.mjs) → Blender dựng chi tiết (dung-chi-tiet.py) → ghép (ghep-chi-tiet.mjs) → kiểm ngân sách →
// ghi <ra>/factory_template_<mẫu>.glb (mặc định models/, ghi đè; bản cũ còn trong git). Vượt ngân sách: báo lỗi, không ghi.
// --chay-thu: chạy đủ, không ghi. Blender: --blender, biến môi trường BLENDER, hoặc BLENDER_MAC_DINH.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getIO } from '../lap-lo/fit-template.mjs';
import { doKhung } from './khung-xuong.mjs';
import { ghepChiTiet, xoaChiTiet, donDep } from './ghep-chi-tiet.mjs';

export const BLENDER_MAC_DINH = 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
/** Blender treo quá 5 phút cho một mẫu → coi là lỗi (spawnSync trả error ETIMEDOUT). */
export const BLENDER_HET_GIO = 5 * 60 * 1000;
export const NGAN_SACH = { tris: 8000, kb: 250, vatLieuMoi: ['solar_panel'], phu: [0.5, 0.6] };
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PY = path.join(GOC, 'scripts/blender/dung-chi-tiet.py');

/** phu (độ phủ pin / diện tích mái) chỉ kiểm khi có truyền vào. */
export function kiemNganSach({ tris, vatLieuMoi, tangByte, phu }) {
  const loi = [];
  if (tris > NGAN_SACH.tris) loi.push(`${tris} tam giác > ${NGAN_SACH.tris}`);
  if (JSON.stringify(vatLieuMoi) !== JSON.stringify(NGAN_SACH.vatLieuMoi)) loi.push(`vật liệu mới ${JSON.stringify(vatLieuMoi)} ≠ ${JSON.stringify(NGAN_SACH.vatLieuMoi)}`);
  if (tangByte > NGAN_SACH.kb * 1024) loi.push(`tăng ${Math.round(tangByte / 1024)} KB > ${NGAN_SACH.kb} KB`);
  if (phu != null && !(phu >= NGAN_SACH.phu[0] && phu <= NGAN_SACH.phu[1])) loi.push(`phủ pin ${phu} ngoài [${NGAN_SACH.phu.join(', ')}]`);
  return loi;
}

export function chayBlender(blender, khungJson, raGlb) {
  const r = spawnSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '-P', PY, '--', khungJson, raGlb], { encoding: 'utf8', maxBuffer: 64 << 20, timeout: BLENDER_HET_GIO });
  const ket = /^KET_QUA (.+)$/m.exec(r.stdout || '');
  if (r.status !== 0 || !ket) throw new Error(`Blender lỗi (mã ${r.status}): ${String(r.stderr || r.stdout || r.error).slice(-2000)}`);
  return JSON.parse(ket[1]);
}

/** buf: GLB mẫu (đã làm đẹp hay chưa đều được) → { buf, khung, blender, them, tris, vatLieuMoi, tangByte, loi }. */
export async function lamDepMau(buf, { mau, blender = process.env.BLENDER || BLENDER_MAC_DINH } = {}) {
  const io = await getIO();
  const tho = await io.readBinary(buf);
  xoaChiTiet(tho);
  await donDep(tho);
  const coBan = (await io.writeBinary(tho)).byteLength;
  const doc = await io.readBinary(buf);
  const khung = doKhung(doc, { mau });
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), `lam-dep-${mau}-`));
  try {
    const kj = path.join(dir, 'khung.json'), ra = path.join(dir, 'chi-tiet.glb');
    await fs.writeFile(kj, JSON.stringify(khung));
    const bk = chayBlender(blender, kj, ra);
    const kq = await ghepChiTiet(doc, await io.read(ra));
    const out = await io.writeBinary(doc);
    const tangByte = out.byteLength - coBan;
    return { buf: out, khung, blender: bk, ...kq, tangByte, loi: kiemNganSach({ tris: kq.tris, vatLieuMoi: kq.vatLieuMoi, tangByte, phu: bk.phu }) };
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

const CO = new Set(['--mau', '--blender', '--ra', '--chay-thu']);

async function main() {
  const la = process.argv.slice(2).filter((a, i, ds) => a.startsWith('--') && !CO.has(a) && !(i > 0 && ['--mau', '--blender', '--ra'].includes(ds[i - 1])));
  if (la.length) { console.error(`cờ không biết: ${la.join(' ')} (có: ${[...CO].join(', ')})`); process.exit(2); }
  const arg = k => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : null; };
  const maus = (arg('--mau') || 'S,M,L,XL').split(',').map(s => s.trim()).filter(Boolean);
  const blender = arg('--blender') || process.env.BLENDER || BLENDER_MAC_DINH;
  const ra = path.resolve(arg('--ra') || path.join(GOC, 'models'));
  const chayThu = process.argv.includes('--chay-thu');
  console.log(`Mẫu  nhóm (tam giác)                                    tổng   phủ pin  +KB`);
  for (const mau of maus) {
    const src = path.join(GOC, 'models', `factory_template_${mau}.glb`);
    let r;
    try { r = await lamDepMau(await fs.readFile(src), { mau, blender }); } catch (e) { console.error(`  ${mau}: LỖI — ${e.message} — không ghi`); process.exitCode = 1; continue; }
    const nhom = Object.entries(r.blender.nhom).map(([k, v]) => `${k} ${v}`).join(', ');
    console.log(`${mau.padEnd(4)} ${nhom.padEnd(50)} ${String(r.tris).padStart(5)}  ${(r.blender.phu * 100).toFixed(0).padStart(5)} %  ${Math.round(r.tangByte / 1024)}`);
    if (r.loi.length) { console.error(`  ${mau}: VƯỢT NGÂN SÁCH — ${r.loi.join('; ')} — không ghi`); process.exitCode = 1; continue; }
    if (chayThu) continue;
    await fs.mkdir(ra, { recursive: true });
    await fs.writeFile(path.join(ra, `factory_template_${mau}.glb`), r.buf);
  }
  if (chayThu) console.log('(chạy thử — không ghi)');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e); process.exit(1); });
