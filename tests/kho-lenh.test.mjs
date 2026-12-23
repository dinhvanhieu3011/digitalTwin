// Dòng lệnh của kho lớp: cả vòng xử lý → sửa → công bố → quay lại, và nhập từ một bản dựng cũ.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { main } from '../server/kho/lenh.mjs';
import { docBanDung, trungHinh } from '../server/kho/nhap-ban-dung.mjs';
import { docHienHanh, docLop, moDuAn, napLop, sua, taoDuAn, xuLy } from '../server/kho/lop.mjs';
import { writeGlb } from '../server/tiles/gltf-out.mjs';
import { hinhTru } from '../server/tiles/layer-ha-tang.mjs';
import * as THREE from 'three';
import { duAnMau, khuNha, LOP_NHA } from './helpers/kho-mau.mjs';

/** Chạy một lệnh, trả những gì in ra. */
async function chay(t, data, ...lenh) {
  const ra = [], giu = console.log;
  console.log = (...a) => ra.push(a.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
  try { await main([...lenh, '--data', data, '--du-an', 'thu']); } finally { console.log = giu; }
  return ra.join('\n');
}

test('dòng lệnh: xử lý, xem bảng chấm, chọn tay, sửa, công bố, quay lại, lịch sử, dọn', async t => {
  const { data, da } = await duAnMau(t, { lop: [[LOP_NHA, khuNha(20)]] });
  assert.match(await chay(t, data, 'tinh-trang'), /nha +– +chưa xử lý/);
  assert.match(await chay(t, data, 'xu-ly', 'nha'), /phương án: Một tệp[^]*Bản nháp 1/);
  assert.match(await chay(t, data, 'cong-bo'), /Đã công bố lần 1: nha/);
  assert.match(await chay(t, data, 'phuong-an', 'nha'), /→ Một tệp[^]*Máy chọn/);
  assert.match(await chay(t, data, 'phuong-an', 'nha', 'to-truoc', '--tham-so', 'tranSo=100'), /→ Vật to trước [^]*Bản nháp 2/);
  assert.match(await chay(t, data, 'sua', 'nha', 'nha-3-4', 'cao=12,5', 'loai=kho', '--nguoi', 'an'), /Dựng lại 1 ô[^]*bản nháp 3/);
  assert.match(await chay(t, data, 'xem', 'nha', 'nha-3-4'), /"loai":"kho"[^]*"cao":12.5/);
  assert.match(await chay(t, data, 'lich-su', 'nha'), /nha-3-4 {2}loai: "nha" → "kho", cao: \d+ → 12.5 {2}\(an\)/);
  assert.match(await chay(t, data, 'tinh-trang'), /nha +1 +3 +Vật to trước \(tay\)/);
  assert.match(await chay(t, data, 'cong-bo', 'nha', '--ly-do', 'thử'), /lần 2/);
  assert.match(await chay(t, data, 'quay-lai', 'nha', '1'), /dùng lại bản 1/);
  assert.deepEqual((await docHienHanh(da)).lop, { nha: 1 });
  assert.match(await chay(t, data, 'lich-su'), /cong-bo[^]*thử[^]*quay-lai/);
  assert.match(await chay(t, data, 'don'), /Không có gì để xoá|Đã xoá/);
  for (const [lenh, loi] of [[['sua', 'nha', 'nha-3-4'], /thứ cần sửa/], [['sua', 'nha', 'nha-3-4', 'cao'], /cột=giá trị/], [['quay-lai', 'nha'], /thiếu số bản/], [['la'], /không có việc "la"/], [['xem', 'nha', 'x'], /không có đối tượng x/]]) await assert.rejects(chay(t, data, ...lenh), loi);
});

test('hai hình trùng nhau trong sai số thì ống sửa được kích thước; lệch hoặc khác số tam giác thì giữ hình có sẵn', () => {
  const a = hinhTru([0, 0, 0], [10, 0, 0], 0.1);
  assert.ok(trungHinh(a, a.map(v => v + 0.01), 0.03));
  assert.ok(!trungHinh(a, hinhTru([0, 0, 0], [10, 0, 0], 0.2), 0.03));
  assert.ok(!trungHinh(a, a.subarray(9), 0.03));
});

test('nhập từ bản dựng: tách từng đối tượng, ghép hồ sơ, ống lấy lại được đường tim; thiết bị ở lớp khác vẫn tra được', async t => {
  const { data } = await duAnMau(t, { lop: [] }), tiles = path.join(data, 'tiles', 'sk'), viet = async (f, o) => { await fs.mkdir(path.dirname(path.join(tiles, f)), { recursive: true }); await fs.writeFile(path.join(tiles, f), typeof o === 'string' || Buffer.isBuffer(o) ? o : JSON.stringify(o)); };
  const T = { ma: 'STRING', bo_mon: 'STRING', loai: 'STRING', ten_loai: 'STRING', dn: 'INT32', vat_lieu: 'STRING', cao_do_day: 'FLOAT32', chieu_dai: 'FLOAT32', trang_thai: 'STRING' };
  const hang = (ma, loai, tt) => ({ ma, bo_mon: 'cap-nuoc', loai, ten_loai: 'x', dn: 200, vat_lieu: '', cao_do_day: 1, chieu_dai: 50, trang_thai: tt });
  const glb = async (ds, ten, vl) => { // một GLB nhiều đối tượng, như bộ dựng cũ
    const n = ds.reduce((s, d) => s + d.tg.length, 0), P = new Float32Array(n), C = new Float32Array(n).fill(0.5), F = new Float32Array(n / 3); let o = 0;
    ds.forEach((d, i) => { P.set(d.tg, o); F.fill(i, o / 3, (o + d.tg.length) / 3); o += d.tg.length; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('fIndex', new THREE.BufferAttribute(F, 1)); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true }); m.name = vl;
    return (await writeGlb([new THREE.Mesh(g, m)], { features: { name: ten, ids: 'fIndex', props: ds.map(d => d.hang), types: ten === 'lo' ? undefined : T } })).buf;
  };
  await viet('hien-hanh.json', { rev: 2 });
  await viet('v2/meta.json', { rev: 2, dang: 2, tho: 'v1', goc: { lon: 106.8, lat: 21 }, caoDo: { geoidN: -25, sanNen: 0 }, caoDoGoc: 2, vung: { tay: 106.79, nam: 20.99, dong: 106.81, bac: 21.01 }, layers: {} });
  await viet('v2/lop.json', { lop: [] });
  // ống a nằm trên hai ô; b (phụ kiện) không có hồ sơ; c đường tim lệch hình
  await viet('v1/ngam-cap-nuoc/t-0.glb', await glb([{ hang: hang('a', 'ong', 'da-lam'), tg: hinhTru([0, -1, 0], [50, -1, 0], 0.1) }, { hang: hang('b', 'co', 'da-lam'), tg: hinhTru([0, -1, 9], [1, -1, 9], 0.3) }], 'ha_tang', 'ngam'));
  await viet('v1/ngam-cap-nuoc/t-1.glb', await glb([{ hang: hang('a', 'ong', 'da-lam'), tg: hinhTru([50, -1, 0], [100, -1, 0], 0.1) }], 'ha_tang', 'ngam'));
  await viet('v1/qh-cap-nuoc/t-0.glb', await glb([{ hang: hang('c', 'ong', 'chua-lam'), tg: hinhTru([0, -1, 30], [40, -1, 30], 0.1) }], 'ha_tang', 'ngam-qh'));
  await viet('v2/tai-san/chi-tiet-cap-nuoc.json', { 'ifc:a': { truc: [[[0, 0, 1], [100, 0, 1]]], banKinh: 0.1, dn: 200 }, 'ifc:c': { truc: [[[0, -31, 1], [40, -31, 1]]], banKinh: 0.1 }, 'ifc:t': {} });
  const f = (khoa, loai, tt, geometry) => ({ type: 'Feature', id: khoa, geometry, properties: { khoa, loai, trangThai: tt, dn: 200 } });
  await viet('v2/doi-tuong/cap-nuoc.geojson', { features: [f('ifc:a', 'ong', 'da-lam', { type: 'LineString', coordinates: [[106.8, 21], [106.801, 21]] }), f('ifc:c', 'ong', 'chua-lam', null), f('ifc:t', 'tru-cuu-hoa', 'da-lam', { type: 'Point', coordinates: [106.8005, 21.0002] })] });
  await viet('v1/lo/t-0.glb', await glb([{ hang: { ma_lo: 'CN-1', loai_dat: 'Đất kho', mat_do: 60, tang_cao: -1 }, tg: Float32Array.of(0, 0, 0, 50, 0, 0, 50, 0, -50) }], 'lo', 'lo'));
  await viet('v2/doi-tuong/lo.geojson', { features: [{ type: 'Feature', id: 'CN-1', geometry: null, properties: { khoa: 'CN-1', loai: 'Đất kho', matDo: 60 } }] });

  const { cauHinh, lop } = await docBanDung(data, 'sk'), [mang, lo] = lop, theo = Object.fromEntries(mang.ds.map(d => [d.khoa, d]));
  assert.deepEqual([cauHinh.doCao, cauHinh.caoDoGoc, cauHinh.phang, cauHinh.nguon], [-25, 2, true, { ban: 'v2', tho: 'v1' }]);
  assert.deepEqual([mang.cauHinh.ma, mang.ds.length, mang.tomTat], ['cap-nuoc', 4, { ong: 1, hinhSan: 2, chiHoSo: 1 }]);
  assert.deepEqual(['a', 'b', 'c', 't'].map(k => [theo[`ifc:${k}`].kieu, theo[`ifc:${k}`].phan, !!theo[`ifc:${k}`].tt]), [['ong', 0, true], ['luoi', 0, false], ['luoi', 1, true], ['khong', -1, true]]);
  assert.deepEqual([theo['ifc:a'].truc, Math.round(theo['ifc:a'].co), lo.ds[0].hang, lo.ds[0].tt.matDo], [[[[0, 0, -1], [100, 0, -1]]], 100, { ma_lo: 'CN-1', loai_dat: 'Đất kho', mat_do: 60, tang_cao: -1 }, 60]);

  const da = await taoDuAn(data, 'sk', cauHinh);
  for (const l of lop) { await napLop(da, l.cauHinh, l.ds); await xuLy(da, l.cauHinh.ma); }
  const r = await sua(da, 'cap-nuoc', [{ khoa: 'ifc:a', thuocTinh: { dn: 400 } }, { khoa: 'ifc:c', thuocTinh: { dn: 300 } }, { khoa: 'ifc:t', thuocTinh: { ten: 'Trụ 1' } }]);
  assert.deepEqual([r.soO, r.nhac.length, /chỉ có hình sẵn/.test(r.nhac[0])], [2, 1, true]);
  await assert.rejects(sua(da, 'cap-nuoc', [{ khoa: 'ifc:t', dich: [1, 0, 0] }]), /nằm ở lớp khác/);
  await assert.rejects(moDuAn(data, 'khac'), /chưa có dự án khac/);
  await assert.rejects(docBanDung(data, 'sk', 'v1'), { code: 'ENOENT' });
  await assert.rejects(main(['nhap-ban-dung', '--data', data, '--du-an', 'sk']), /đã sửa trong kho; nhập lại sẽ mất/);
  // khởi động máy (`npm start`): kho có sửa đổi chưa công bố thì không bị ghi đè; thiếu ô thô thì chỉ nhắc, trang vẫn chạy
  const nhac = [], giu = console.warn, khoiDong = async () => { console.warn = m => nhac.push(m); try { await main(['neu-can', '--data', data, '--du-an', 'sk']); } finally { console.warn = giu; } };
  await khoiDong();
  assert.match(nhac.pop(), /đã sửa trong kho/);
  assert.equal((await docLop(da, 'cap-nuoc')).moi, 2);
  await fs.rm(path.join(tiles, 'v1'), { recursive: true });
  await assert.rejects(docBanDung(data, 'sk'), /thiếu ô thô v1/);
  await khoiDong();
  assert.match(nhac.pop(), /thiếu ô thô v1.*Trang vẫn chạy/);
});
