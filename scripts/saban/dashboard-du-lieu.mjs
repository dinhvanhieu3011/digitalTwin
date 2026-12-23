// Số liệu tĩnh của Dashboard, đếm từ bản dựng đang dùng: lô đất (quy hoạch) và mạng hạ tầng (IFC). Không sinh số nào.
//   node scripts/saban/dashboard-du-lieu.mjs [--du-an songkhoai] [--data data]   → src/xem/dashboard/du-lieu/{quy-hoach,ha-tang}.json
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

const RA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/xem/dashboard/du-lieu');
/** Mạng hiện ở Tổng quan, đúng thứ tự này. */
const MANG = ['cap-nuoc', 'tai-su-dung', 'thoat-mua', 'thoat-thai', 'dien-trung-the', 'dien-ha-the', 'chieu-sang', 'thong-tin'];
const tron = (v, n) => Math.round(v * 10 ** n) / 10 ** n;

/** Lô đất: loại, diện tích và các lô có công trình dựng theo ảnh vệ tinh. `lo`, `congTrinh`: thuộc tính của từng đối tượng trong doi-tuong/. */
export function soQuyHoach({ lo, congTrinh }) {
  const loai = [...new Set(lo.map((l) => l.loai))].sort((a, b) => a.localeCompare(b, 'vi'));
  const co = new Set(lo.map((l) => l.khoa));
  return {
    loai,
    lo: Object.fromEntries([...lo].sort((a, b) => a.khoa.localeCompare(b.khoa, 'vi', { numeric: true })).map((l) => [l.khoa, [loai.indexOf(l.loai), tron(l.dienTichM2 / 1e4, 2)]])),
    coCongTrinh: congTrinh.map((c) => /— (\S+)$/.exec(c.ten)?.[1]).filter((ma) => co.has(ma)).sort(),
  };
}

/** Từng mạng: km tuyến, số thiết bị, phần chiều dài đã làm (suy từ tiến độ đường khi dựng). `taiSan`: danh mục tài sản của bản dựng. */
export function soHaTang(taiSan) {
  const mang = MANG.map((ma) => {
    const ds = taiSan.filter((m) => m.b === ma), dai = (loc) => ds.filter(loc).reduce((s, m) => s + (m.d ?? 0), 0), km = dai(() => true);
    return { ma, km: tron(km / 1e3, 1), thietBi: ds.filter((m) => m.v).length, daLam: km ? tron(dai((m) => m.s === 'da-lam') / km, 2) : 0 };
  });
  const dem = (l) => taiSan.filter((m) => m.l === l).length;
  return { mang, km: tron(taiSan.reduce((s, m) => s + (m.d ?? 0), 0) / 1e3, 1), cay: dem('cay'), den: dem('den') };
}

function main() {
  const { values: v } = parseArgs({ options: { 'du-an': { type: 'string', default: 'songkhoai' }, data: { type: 'string', default: 'data' } } });
  const goc = path.join(v.data, 'tiles', v['du-an']), doc = (f) => JSON.parse(fs.readFileSync(path.join(goc, f), 'utf8'));
  const ban = `v${doc('hien-hanh.json').rev}`, tt = (ma) => doc(`${ban}/doi-tuong/${ma}.geojson`).features.map((f) => f.properties);
  for (const [ten, so] of [['quy-hoach', soQuyHoach({ lo: tt('lo'), congTrinh: tt('cong-trinh') })], ['ha-tang', soHaTang(doc(`${ban}/tai-san/danh-muc.json`).taiSan)]]) {
    fs.writeFileSync(path.join(RA, `${ten}.json`), JSON.stringify({ ban, ...so }, null, 1).replace(/\[\s+(\d+),\s+([\d.]+)\s+\]/g, '[$1, $2]') + '\n');
    console.log(`ghi ${ten}.json từ ${ban}`);
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
