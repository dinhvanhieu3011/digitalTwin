// Chép lõi trang xem + dashboard + bộ dựng tile + script IFC từ working tree của tinymap sang dự án này, theo bao đóng import.
//   node scripts/mang-sang.mjs --nguon <thư mục tinymap> [--thu] [--ghi-de]
// Nguồn CHỈ ĐỌC. Đường dẫn tương đối giữ nguyên. File đích đã có và khác nội dung: bỏ qua (trừ --ghi-de). Ghi MANG-SANG.md.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DICH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIEM_VAO = ['src/xem/main.js', 'server/tiles/worker.mjs', 'server/tiles/kiem.mjs', 'scripts/saban/dashboard-du-lieu.mjs'];
const THU_MUC = ['scripts/ifc', 'tests/helpers', 'tests/fixtures'];
const BO = new Set(['__pycache__', 'node_modules', '.pytest_cache']);
const IMPORT_RE = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]/g;
const DUOI = ['', '.js', '.jsx', '.mjs', '/index.js', '/index.jsx', '/index.mjs'];

const rel = (goc, f) => path.relative(goc, f).split(path.sep).join('/');

function phanGiai(tu, spec) {
  const p = path.resolve(path.dirname(tu), spec);
  for (const d of DUOI) {
    const c = p + d;
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}

/** Các import tương đối của một file mã (đã phân giải); import không phân giải được → đẩy vào `thieu`. */
function importCua(f, thieu) {
  if (!/\.(m?js|jsx)$/.test(f)) return [];
  const out = [];
  for (const m of fs.readFileSync(f, 'utf8').matchAll(IMPORT_RE)) {
    const spec = m[1] || m[2] || m[3];
    if (!spec.startsWith('.')) continue;
    const r = phanGiai(f, spec);
    if (r) out.push(r); else thieu.push({ file: f, spec });
  }
  return out;
}

function baoDong(diemVao, thieu, tap = new Set()) {
  const hang = [...diemVao];
  while (hang.length) {
    const f = hang.pop();
    if (tap.has(f)) continue;
    tap.add(f);
    hang.push(...importCua(f, thieu));
  }
  return tap;
}

function lietKe(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (BO.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) lietKe(p, out); else if (e.isFile()) out.push(p);
  }
  return out;
}

function git(nguon, ...args) {
  try { return execFileSync('git', ['-C', nguon, ...args], { encoding: 'utf8' }).trimEnd(); } catch { return '(không đọc được git)'; }
}

function main() {
  const a = process.argv.slice(2);
  const i = a.indexOf('--nguon');
  const nguon = i >= 0 && a[i + 1] ? path.resolve(a[i + 1]) : null;
  const thu = a.includes('--thu'), ghiDe = a.includes('--ghi-de');
  if (!nguon || !fs.existsSync(path.join(nguon, 'package.json'))) {
    console.error('Dùng: node scripts/mang-sang.mjs --nguon <thư mục tinymap> [--thu] [--ghi-de]');
    process.exit(2);
  }
  if (nguon === DICH) { console.error('Nguồn trùng đích.'); process.exit(2); }

  const thieu = [];
  for (const d of DIEM_VAO) if (!fs.existsSync(path.join(nguon, d))) thieu.push({ file: '(điểm vào)', spec: d });
  const chon = baoDong(DIEM_VAO.map(d => path.join(nguon, d)).filter(f => fs.existsSync(f)), thieu);
  for (const d of THU_MUC) for (const f of lietKe(path.join(nguon, d))) chon.add(f);
  if (thieu.length) {
    for (const t of thieu) console.error(`MISSING ${t.file === '(điểm vào)' ? t.file : rel(nguon, t.file)} → ${t.spec}`);
    process.exit(1);
  }

  // test: chép khi mọi import tương đối (đệ quy) nằm trong tập đã chọn hoặc là file trong tests/ cũng được chọn
  const testChep = [], testBo = [];
  for (const t of lietKe(path.join(nguon, 'tests')).filter(f => /^[^/\\]+\.test\.mjs$/.test(path.relative(path.join(nguon, 'tests'), f)))) {
    const th = [];
    const bd = baoDong([t], th);
    const ngoai = [...bd].filter(f => f !== t && !chon.has(f)).map(f => rel(nguon, f));
    const khongCo = th.map(x => x.spec);
    if (ngoai.length || khongCo.length) testBo.push({ test: rel(nguon, t), thieu: [...ngoai, ...khongCo] });
    else testChep.push(t);
  }
  for (const t of testChep) chon.add(t);

  const ds = [...chon].map(f => rel(nguon, f)).sort();
  const boQua = [], daChep = [];
  for (const r of ds) {
    const tu = path.join(nguon, r), den = path.join(DICH, r);
    if (fs.existsSync(den)) {
      if (fs.readFileSync(tu).equals(fs.readFileSync(den))) { daChep.push(r); continue; }
      if (!ghiDe) { boQua.push(r); continue; }
    }
    if (!thu) { fs.mkdirSync(path.dirname(den), { recursive: true }); fs.copyFileSync(tu, den); }
    daChep.push(r);
  }

  console.log(`${thu ? '[thử] ' : ''}Chọn ${ds.length} file (${testChep.length} test); bỏ ${testBo.length} test thiếu import; ${boQua.length} file đích khác nội dung bị giữ nguyên.`);
  for (const d of DIEM_VAO) console.log(`  ${d}: ${baoDong([path.join(nguon, d)], []).size} file`);
  for (const r of boQua) console.log(`  GIỮ (khác nguồn): ${r}`);
  if (thu) { for (const r of ds) console.log('  ' + r); return; }

  const md = [
    '# Mã mang sang từ tinymap',
    '',
    'Sinh bởi `scripts/mang-sang.mjs`. Nguồn chỉ đọc; sau khi chép, mã ở đây được sửa độc lập.',
    '',
    `- Nguồn: \`${nguon.split(path.sep).join('/')}\``,
    `- Nhánh: \`${git(nguon, 'rev-parse', '--abbrev-ref', 'HEAD')}\` · HEAD: \`${git(nguon, 'rev-parse', 'HEAD')}\``,
    `- Chép theo **working tree** (có file sửa dở và file chưa track), ngày ${new Date().toISOString().slice(0, 10)}.`,
    '',
    '## File nguồn đang sửa dở lúc chép (`git status --short`)',
    '',
    '```', git(nguon, 'status', '--short'), '```',
    '',
    `## File đã chép (${daChep.length})`,
    '',
    ...daChep.map(r => `- \`${r}\``),
    '',
    `## File đích khác nguồn, giữ nguyên (${boQua.length})`,
    '',
    ...(boQua.length ? boQua.map(r => `- \`${r}\``) : ['(không có)']),
    '',
    `## Test không chép vì import ngoài phần đã chép (${testBo.length})`,
    '',
    ...testBo.map(t => `- \`${t.test}\` — thiếu: ${t.thieu.map(x => `\`${x}\``).join(', ')}`),
    '',
    '## Hỏng sẵn ở nguồn',
    '',
    '(không có)',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(DICH, 'MANG-SANG.md'), md);
}

main();
