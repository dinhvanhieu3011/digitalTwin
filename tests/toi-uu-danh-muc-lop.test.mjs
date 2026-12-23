import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lapDanhMucLop, vienVung } from '../server/tiles/danh-muc-lop.mjs';

const p = (x, y) => ({ k: `${x},${y}`, x, y, cao: 0 });
const vuong = (x0, y0, x1, y1) => [[p(x0, y0), p(x1, y0), p(x1, y1)], [p(x0, y0), p(x1, y1), p(x0, y1)]];

test('viền vùng: bỏ cạnh chung, chiều nào cũng được, tách phần rời, nhận lỗ', () => {
  const mot = vienVung(vuong(0, 0, 10, 10));
  assert.equal(mot.length, 1);
  assert.equal(mot[0][0].length, 4);
  assert.deepEqual(vienVung(vuong(0, 0, 10, 10).map(t => [...t].reverse())).map(v => v.length), [1]);
  assert.equal(vienVung([...vuong(0, 0, 10, 10), ...vuong(20, 0, 30, 10)]).length, 2);
  // khung vuông 0..30 có lỗ 10..20 ở giữa
  const khung = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== 1 || j !== 1) khung.push(...vuong(i * 10, j * 10, i * 10 + 10, j * 10 + 10));
  const k = vienVung(khung);
  assert.deepEqual([k.length, k[0].length], [1, 2]);
});

const V53 = 'data/tiles/songkhoai/v53';
test('v53: mỗi tài sản đúng một lần, 293 lô khép kín, kinh vĩ nằm trong khu', { skip: !existsSync(V53) }, async t => {
  const ban = await fs.mkdtemp(path.join(os.tmpdir(), 'dm-'));
  t.after(() => fs.rm(ban, { recursive: true, force: true }));
  for (const f of ['meta.json', 'tai-san', 'lo', 'cong-trinh']) await fs.cp(path.join(V53, f), path.join(ban, f), { recursive: true });
  const dm = await lapDanhMucLop(ban);
  const meta = JSON.parse(await fs.readFile(path.join(V53, 'meta.json'), 'utf8'));
  assert.deepEqual(dm.lop.map(l => l.ma), ['lo', 'cong-trinh', 'duong-nuoc', 'cay-xanh', 'thiet-bi', 'mat-phang', 'thoat-mua', 'cap-nuoc', 'tai-su-dung', 'thoat-thai', 'dien-trung-the', 'dien-ha-the', 'thong-tin']);
  const doc = async ma => JSON.parse(await fs.readFile(path.join(ban, 'doi-tuong', `${ma}.geojson`), 'utf8')).features;
  const taiSan = JSON.parse(await fs.readFile(path.join(V53, 'tai-san', 'danh-muc.json'), 'utf8')).taiSan.filter(m => m.b !== 'cong-trinh').map(m => m.k);
  const co = [];
  for (const l of dm.lop) if (l.soDoiTuong && !['lo', 'cong-trinh'].includes(l.ma)) co.push(...(await doc(l.ma)).map(d => d.id));
  assert.deepEqual(co.sort(), taiSan.sort());
  const lo = await doc('lo'), v = meta.vung;
  assert.equal(lo.length, 293);
  assert.equal(new Set(lo.map(l => l.id)).size, 293);
  for (const l of lo) for (const da of l.geometry.type === 'Polygon' ? [l.geometry.coordinates] : l.geometry.coordinates) for (const r of da) {
    assert.deepEqual(r[0], r.at(-1));
    for (const [lon, lat] of r) assert.ok(lon >= v.tay - .002 && lon <= v.dong + .002 && lat >= v.nam - .002 && lat <= v.bac + .002, `${l.id} ngoài khu`);
  }
  const cn = dm.lop.find(l => l.ma === 'cap-nuoc');
  assert.deepEqual(cn.tile, [{ ma: 'ngam-cap-nuoc', trangThai: 'da-lam' }, { ma: 'qh-cap-nuoc', trangThai: 'quy-hoach' }]);
  assert.deepEqual(cn.cot.find(c => c.ten === 'loai').giaTri, ['ong', 'tram-bom', 'tru-cuu-hoa', 'van']);
  assert.deepEqual(cn.cot.map(c => c.ten).filter(t => /tinhTrang|ngayLapDat|hanBaoTri/.test(t)), [], 'không có cột số tự sinh');
  assert.equal(cn.soDoiTuong, 830);
});
