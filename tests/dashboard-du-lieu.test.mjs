import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tapDaXay, trangThaiLo, sinhDuLieu } from '../scripts/saban/dashboard-du-lieu-lib.mjs';

const sq = (lon, lat, d = 0.0002) => ({
  type: 'Polygon', coordinates: [[[lon, lat], [lon + d, lat], [lon + d, lat + d], [lon, lat + d], [lon, lat]]],
});
const lot = (id, ma, ha, phanLop, loaiDat) => ({
  id, ma, geom: sq(106.8, 21), chiTieu: { dienTichM2: ha * 10000, matDo: null, tangCao: null, loaiDat, phanLop },
});
const CN = 'DAT_SX_Congnghiep_HT';
const MAU = {
  lo: [
    lot('lo-a', 'CN-A', 2, CN, 'Đất sản xuất công nghiệp, kho bãi'),
    lot('lo-b', 'CN-B', 1.5, CN, 'Đất sản xuất công nghiệp, kho bãi'),
    lot('lo-c', 'CN-C', 3, CN, 'Đất sản xuất công nghiệp, kho bãi'),
    lot('lo-d', 'CN-D', 1, CN, 'Đất sản xuất công nghiệp, kho bãi'),
    lot('lo-e', 'HT-1', 0.5, 'DAT_HTKT_Hatangkhac_HT', 'Đất hạ tầng kỹ thuật'),
    lot('lo-f', 'CX-1', 0.8, 'DAT_HTXH_CayxanhCC_HT', 'Đất cây xanh sử dụng công cộng'),
  ],
  congTrinh: { rev: 1, ct: [{ lo: ['lo-a'] }, { lo: [] }] },
  khaoSat: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { lo: 'CN-B' }, geometry: null }] },
};

test('tapDaXay gộp công trình (id lô) và khảo sát (mã lô)', () => {
  assert.deepEqual([...tapDaXay(MAU)].sort(), ['CN-A', 'CN-B']);
});
test('tapDaXay không lỗi khi thiếu khảo sát / mã lạ', () => {
  const s = tapDaXay({ lo: MAU.lo, congTrinh: MAU.congTrinh, khaoSat: null });
  assert.deepEqual([...s], ['CN-A']);
  const t = tapDaXay({ lo: MAU.lo, congTrinh: { ct: [{ lo: ['lo-zzz'] }] }, khaoSat: { features: [{ properties: { lo: 'HC-03' } }] } });
  assert.ok(!t.has(undefined));
});
test('trangThaiLo: đã xây → da-thue, HT → ha-tang, cây xanh bị bỏ, chưa xây → trong|giu-cho', () => {
  const r = trangThaiLo({ lo: MAU.lo, daXay: tapDaXay(MAU), seed: 1 });
  const by = Object.fromEntries(r.map(x => [x.ma, x.trangThai]));
  assert.equal(by['CN-A'], 'da-thue'); assert.equal(by['CN-B'], 'da-thue'); assert.equal(by['HT-1'], 'ha-tang');
  assert.equal(by['CX-1'], undefined);
  for (const m of ['CN-C', 'CN-D']) assert.ok(['trong', 'giu-cho'].includes(by[m]));
});
test('không lô đã xây nào là trong/giu-cho (bất biến chính)', () => {
  const daXay = tapDaXay(MAU);
  for (let seed = 1; seed <= 50; seed++) {
    const r = trangThaiLo({ lo: MAU.lo, daXay, seed });
    const by = Object.fromEntries(r.map(x => [x.ma, x.trangThai]));
    for (const m of daXay) assert.equal(by[m], 'da-thue', `seed ${seed} lô ${m}`);
    assert.equal(by['HT-1'], 'ha-tang', `seed ${seed}`);
    assert.equal(by['CX-1'], undefined, `seed ${seed}`);
    for (const m of ['CN-C', 'CN-D']) assert.ok(['trong', 'giu-cho'].includes(by[m]), `seed ${seed} lô ${m}`);
    assert.ok(r.some(x => x.trangThai === 'trong'), `seed ${seed}: phải có ít nhất 1 lô trong`);
  }
});
test('cùng seed → cùng kết quả; khác seed có thể khác', () => {
  assert.deepEqual(sinhDuLieu({ ...MAU, seed: 7 }), sinhDuLieu({ ...MAU, seed: 7 }));
});
test('quy-dat cộng đủ diện tích và số lô', () => {
  const d = sinhDuLieu({ ...MAU, seed: 1 })['quy-dat'];
  assert.equal(d.nhom.reduce((s, n) => s + n.soLo, 0), 5);
  assert.ok(Math.abs(d.nhom.reduce((s, n) => s + n.ha, 0) - 8) < 1e-9);
  assert.deepEqual(d.nhom.map(n => n.trangThai), ['da-thue', 'trong', 'giu-cho', 'ha-tang']);
  assert.equal(d.tongHa, 8);
});
test('lo-trong chỉ gồm lô trong, mỗi lô có ma/ha/gia/sanSang', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const out = sinhDuLieu({ ...MAU, seed });
    const tt = out['thong-tin-lo'];
    const lt = out['lo-trong'];
    assert.ok(lt.length >= 1);
    for (const l of lt) {
      assert.equal(tt[l.ma].trangThai, 'trong');
      assert.ok(['CN-C', 'CN-D'].includes(l.ma));
      assert.equal(typeof l.ha, 'number');
      assert.ok(Number.isInteger(l.gia) && l.gia >= 95 && l.gia <= 125);
      assert.deepEqual(Object.keys(l.sanSang).sort(), ['dien', 'nuoc', 'nuocThai', 'vienThong']);
      for (const v of Object.values(l.sanSang)) assert.equal(typeof v, 'boolean');
      assert.match(l.kichThuoc, /^\d+ × \d+ m$/);
    }
    const dem = s => Object.values(s).filter(Boolean).length;
    for (let i = 1; i < lt.length; i++) {
      const a = lt[i - 1], b = lt[i];
      assert.ok(dem(a.sanSang) > dem(b.sanSang) || (dem(a.sanSang) === dem(b.sanSang) && a.ha >= b.ha));
    }
    assert.equal(lt.length, Object.values(tt).filter(x => x.trangThai === 'trong').length);
  }
});
test('thong-tin-lo: đủ trường, kichThuoc theo mét', () => {
  const tt = sinhDuLieu({ ...MAU, seed: 3 })['thong-tin-lo'];
  assert.deepEqual(Object.keys(tt).sort(), ['CN-A', 'CN-B', 'CN-C', 'CN-D', 'HT-1']);
  const x = tt['CN-A'];
  assert.equal(x.phiQuanLy, 0.65); assert.equal(x.han, '06/2068');
  assert.deepEqual(Object.fromEntries(Object.entries(tt).map(([k, v]) => [k, v.ha])), { 'CN-A': 2, 'CN-B': 1.5, 'CN-C': 3, 'CN-D': 1, 'HT-1': 0.5 }); // diện tích mọi lô, kể cả lô đã thuê / hạ tầng
  assert.ok(x.khachQuanTam >= 0 && x.khachQuanTam <= 3);
  // 0.0002° lat ≈ 22 m; lon ≈ 0.0002*111320*cos(21°) ≈ 21 m
  assert.equal(x.kichThuoc, '21 × 22 m');
});
test('dat-dai-kpi: tỷ lệ lấp đầy = ha da-thue / ha (CN+DV)', () => {
  const kpi = sinhDuLieu({ ...MAU, seed: 1 })['dat-dai-kpi'];
  assert.equal(kpi.length, 5);
  const [lapDay, trong, giuCho, gia, dam] = kpi;
  assert.equal(lapDay.donVi, '%');
  assert.equal(lapDay.giaTri, Math.round(3.5 / 7.5 * 10000) / 100); // 46.67
  assert.ok(Math.abs(lapDay.thanh - 3.5 / 7.5) < 0.005);
  assert.equal(lapDay.phu, '2 / 4 lô');
  assert.equal(trong.donVi, 'ha'); assert.equal(giuCho.donVi, 'ha');
  assert.ok(Math.abs(trong.giaTri + giuCho.giaTri - 4) < 1e-9);
  assert.equal(gia.donVi, 'USD/m²'); assert.equal(gia.phu, 'đến 2068 · chưa VAT');
  assert.equal(dam.donVi, 'khách hàng');
  const nGiu = Number(giuCho.phu.split(' ')[0]);
  assert.equal(dam.giaTri, nGiu + 2);
  for (const k of kpi) for (const f of ['nhan', 'giaTri', 'donVi', 'phu', 'mucDo', 'thanh']) assert.ok(f in k, f);
});
