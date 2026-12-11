// CLI: node scripts/saban/dashboard-du-lieu.mjs [--du-an songkhoai]
// Đọc data/du-an/<id>/{lo,cong-trinh,khao-sat}.json → ghi src/xem/dashboard/du-lieu/*.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashSeed } from '../../src/geo.js';
import { sinhDuLieu } from './dashboard-du-lieu-lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const i = process.argv.indexOf('--du-an');
const duAn = i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : 'songkhoai';
const dirIn = path.join(ROOT, 'data', 'du-an', duAn);
const dirOut = path.join(ROOT, 'src', 'xem', 'dashboard', 'du-lieu');

const doc = (ten, rong = false) => {
  const f = path.join(dirIn, ten + '.json');
  if (!fs.existsSync(f)) { if (rong) return null; throw new Error('Thiếu ' + f); }
  return JSON.parse(fs.readFileSync(f, 'utf8'));
};

const lo = doc('lo').lo;
const congTrinh = doc('cong-trinh', true) || { ct: [] };
const khaoSat = doc('khao-sat', true) || { features: [] };
const out = sinhDuLieu({ lo, congTrinh, khaoSat, seed: hashSeed('dashboard:' + duAn) });
out['du-an'] = duAn === 'songkhoai'
  ? { ten: 'KCN Sông Khoai', phu: 'Quảng Yên, Quảng Ninh' }
  : { ten: duAn, phu: '' };

fs.mkdirSync(dirOut, { recursive: true });
for (const [ten, v] of Object.entries(out)) {
  const f = path.join(dirOut, ten + '.json');
  fs.writeFileSync(f, JSON.stringify(v, null, 2) + '\n');
  console.log('ghi', path.relative(ROOT, f));
}
