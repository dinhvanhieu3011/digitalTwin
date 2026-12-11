import test from 'node:test';
import assert from 'node:assert/strict';
import { layDuLieu } from '../src/xem/dashboard/du-lieu.js';
import { ghepKpiTongQuan, demTheoMucDo, locCanhBao, caTrucCua, optionDongThoiGian, MAU_CAM, MAU_XANH_COT } from '../src/xem/dashboard/tong-quan.js';

test('ghepKpiTongQuan = 2 chỉ số đầu đất đai + 5 chỉ số tổng quan', () => {
  const k = ghepKpiTongQuan();
  assert.equal(k.length, 7);
  assert.equal(k[0].nhan, layDuLieu('dat-dai-kpi')[0].nhan);
  assert.equal(k[1].nhan, layDuLieu('dat-dai-kpi')[1].nhan);
  assert.equal(k[2].nhan, layDuLieu('tong-quan-kpi')[0].nhan);
  assert.equal(k[6].nhan, layDuLieu('tong-quan-kpi')[4].nhan);
});

test('demTheoMucDo / locCanhBao', () => {
  const ds = layDuLieu('canh-bao');
  assert.deepEqual(demTheoMucDo(ds), { 'tat-ca': 5, khan: 1, 'canh-bao': 3, 'theo-doi': 1 });
  assert.deepEqual(demTheoMucDo([]), { 'tat-ca': 0, khan: 0, 'canh-bao': 0, 'theo-doi': 0 });
  assert.equal(locCanhBao(ds, 'tat-ca').length, 5);
  assert.equal(locCanhBao(ds, 'khan').length, 1);
  assert.equal(locCanhBao(ds, 'canh-bao').length, 3);
  assert.equal(locCanhBao(ds, 'theo-doi').length, 1);
  assert.equal(locCanhBao(ds, 'khong-co').length, 5); // lọc lạ → tất cả
  assert.equal(locCanhBao(ds, 'khan')[0].phanHe, 'Cấp nước');
  assert.equal(ds.length, 5); // không đổi mảng gốc
});

test('caTrucCua: có thì lấy, không thì null', () => {
  assert.equal(caTrucCua(layDuLieu('canh-bao')), null);
  assert.equal(caTrucCua([{ mucDo: 'tot' }, { caTruc: 'Ca 2' }]), 'Ca 2');
  assert.equal(caTrucCua(null), null);
});

test('optionDongThoiGian: 96 cột, null sau giờ hiện tại, cam cho cảnh báo/khẩn, markLine', () => {
  const d = layDuLieu('dong-thoi-gian');
  const o = optionDongThoiGian(d);
  const cot = o.series.find((s) => s.type === 'bar');
  assert.equal(cot.data.length, 96);
  assert.equal(o.xAxis[0].data.length, 96);
  const hetCo = Math.floor(d.gioHienTai * 4); // 14,43 giờ → ô 57 là ô cuối có dữ liệu
  assert.equal(hetCo, 57);
  for (let i = 0; i <= hetCo; i++) assert.notEqual(cot.data[i], null, `ô ${i}`);
  for (let i = hetCo + 1; i < 96; i++) assert.equal(cot.data[i], null, `ô ${i}`);
  const mauO = (i) => cot.data[i].itemStyle?.color;
  // 9,58 giờ → ô 38; 13,67 → 54; 13,97 → 55; 14,13 → 56; 14,25 → 57 (đều canh-bao)
  for (const i of [38, 54, 55, 56, 57]) assert.equal(mauO(i), MAU_CAM, `ô ${i}`);
  // 'theo-doi' (7,17 → ô 28) và 'tot' (2,25 → ô 9) không tô cam
  assert.equal(mauO(28), MAU_XANH_COT);
  assert.equal(mauO(9), MAU_XANH_COT);
  assert.equal(cot.data[0].value, d.luuLuong[0]);
  // markLine dọc tại giờ hiện tại
  const ml = o.series.map((s) => s.markLine).find(Boolean);
  assert.ok(ml);
  assert.equal(ml.data[0].xAxis, d.gioHienTai);
  // trục giờ 0–24 mỗi 3 giờ
  const gio = o.xAxis[1];
  assert.equal(gio.type, 'value');
  assert.equal(gio.position, 'bottom'); // mặc định trục x thứ hai nằm trên → nhãn bị cắt
  assert.equal(gio.min, 0);
  assert.equal(gio.max, 24);
  assert.equal(gio.interval, 3);
  assert.equal(gio.axisLabel.formatter(24), '24:00');
  assert.equal(gio.axisLabel.formatter(3), '03:00');
});

test('optionDongThoiGian: sự kiện khẩn cũng tô cam; dữ liệu thiếu không ném', () => {
  const o = optionDongThoiGian({ gioHienTai: 1, luuLuong: [1, 2, 3, 4, 5], suKien: [{ gio: 0.3, mucDo: 'khan' }, { gio: 5, mucDo: 'canh-bao' }] });
  const cot = o.series.find((s) => s.type === 'bar');
  assert.equal(cot.data.length, 96);
  assert.equal(cot.data[1].itemStyle.color, MAU_CAM);
  assert.equal(cot.data[5], null); // sau giờ hiện tại
  assert.doesNotThrow(() => optionDongThoiGian({}));
});
