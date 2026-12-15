// Khu dịch vụ CC-02, CC-03 (scripts/lap-lo/dich-vu.mjs): spec thiết kế hợp lệ, thuần hàm gắn dữ liệu; dữ liệu thật (bỏ qua nếu không có).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { chuanHoa } from '../scripts/lap-lo/lo-anh/dung.mjs';
import { taiCanh, loTheoMa } from '../scripts/lap-lo/lo-anh/canh.mjs';
import { LO_DICH_VU, themChoDatDichVu, suaBangDichVu } from '../scripts/lap-lo/sua-mo-hinh.mjs';

const docSpec = ma => fs.readFile(new URL(`../scripts/lap-lo/lo-anh/spec/${ma}.json`, import.meta.url), 'utf8').then(JSON.parse);
const KIEU = new Set(['nha', 'be_tron', 'be', 'ho', 'san', 'co', 'bai_xe', 'duong', 'mai_che']);
const kcDoan = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const trong = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

test('spec CC-02/CC-03: mã, tên, kiểu hợp lệ, nền cỏ + rào, có khối nhà', async () => {
  for (const ma of LO_DICH_VU) {
    const s = await docSpec(ma);
    assert.equal(s.ma, ma); assert.ok(s.ten && !/neon/i.test(s.ten)); assert.equal(s.nen, 'co'); assert.equal(s.rao, true);
    for (const k of s.khoi) { assert.ok(KIEU.has(k.kieu), `${ma} ${k.ten}: kiểu ${k.kieu}`); assert.ok(k.vanh || k.hcn || k.tron, `${ma} ${k.ten}: thiếu hình`); }
    assert.ok(s.khoi.some(k => k.kieu === 'nha' && k.cao >= 18), `${ma}: có nhà cao tầng`);
  }
  assert.ok((await docSpec('CC-03')).khoi.some(k => k.kieu === 'mai_che'), 'CC-03: bãi xe máy có mái che');
});

test('themChoDatDichVu: thêm chỗ đặt tất định, đúng thuocTinh; lô đã có → ném; đầu vào không đổi', () => {
  const ct = [{ id: 'ct-x', lo: ['lo-1'], thuocTinh: { lo: 'CN-01' } }];
  const kq = [{ ma: 'CC-02', loId: 'lo-285', moHinh: 'mh-a', ten: 'T — CC-02', lon: 1, lat: 2, z: 0, mauGoc: 'T', ngay: 'n' }];
  const r = themChoDatDichVu(ct, kq), r2 = themChoDatDichVu(ct, kq);
  assert.equal(ct.length, 1); assert.equal(r.ct.length, 2); assert.deepEqual(r.them, r2.them); assert.match(r.them[0], /^ct-[0-9a-f]{8}$/);
  const c = r.ct[1];
  assert.deepEqual(c.thuocTinh, { nguon: 'demo-tu-dong', quyTac: 'dich-vu:CC-02', thayLo: true, lo: 'CC-02', hienTrang: 'chua-gpmb', mau_goc: 'T' });
  assert.deepEqual([c.xoay, c.tiLe, c.lo, c.moHinh, c.trangThai], [0, 1, ['lo-285'], 'mh-a', 'da-dat']);
  assert.throws(() => themChoDatDichVu(r.ct, kq), /đã có chỗ đặt/);
});

test('suaBangDichVu: đặt moHinh + hienTrang, giữ ten', () => {
  const b = { congTrinh: [{ ma: 'CC-02', ten: 'Khu dịch vụ (chủ đặt)', congNang: 'dich-vu', moHinh: null, nguon: 'minh-hoa' }, { ma: 'CC-01', ten: 'x', moHinh: 'm' }], diem: [] };
  const r = suaBangDichVu(b, { 'CC-02': 'mh-a' });
  assert.deepEqual(r.bang.congTrinh[0], { ma: 'CC-02', ten: 'Khu dịch vụ (chủ đặt)', congNang: 'dich-vu', moHinh: 'mh-a', nguon: 'minh-hoa', hienTrang: 'chua-gpmb' });
  assert.deepEqual(r.bang.congTrinh[1], b.congTrinh[1]); assert.deepEqual(r.doi, ['CC-02']); assert.equal(b.congTrinh[0].moHinh, null);
});

test('dữ liệu thật: mọi khối nằm trong ranh lô, lùi ≥ 8 m (bỏ qua nếu không có data)', { skip: !existsSync(new URL('../data/du-an/songkhoai/lo.json', import.meta.url)) }, async () => {
  const C = await taiCanh('data', 'songkhoai');
  for (const ma of LO_DICH_VU) {
    const s = await docSpec(ma), L = loTheoMa(C, ma);
    for (const k of chuanHoa(s)) for (const p of k.vanh) {
      assert.ok(trong(p, L.local), `${ma} ${k.ten}: đỉnh ${p.map(v => v.toFixed(1))} ngoài lô`);
      const d = Math.min(...L.local.map((a, i) => kcDoan(p, a, L.local[(i + 1) % L.local.length])));
      assert.ok(d >= 8, `${ma} ${k.ten}: đỉnh cách ranh ${d.toFixed(1)} m < 8`);
    }
  }
});
