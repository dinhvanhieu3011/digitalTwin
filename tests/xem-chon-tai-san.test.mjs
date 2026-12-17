import test from 'node:test';
import assert from 'node:assert/strict';
import { viecChon, nhaThuocLo, VAT_LIEU_CAY_DEN, VAT_LIEU_NUOC } from '../src/xem/chon-tai-san.js';
import { taoKhoTaiSan } from '../src/xem/tai-san.js';

const DEN = { k: 'ifc:DEN1', b: 'chieu-sang', l: 'den', t: 'Cột đèn 8 m', v: [0, 0, 2.5] };
const CAY = { k: 'ifc:CAY1', b: 'cay-xanh', l: 'cay', t: 'Cây sao', v: [50, 0, 2.4] };
const KENH = { k: 'ifc:KENH1', b: 'mat-nuoc', l: 'kenh', ten: 'Kênh A', v: [105, 5, 1.1], vanh: [[100, 0], [110, 0], [110, 10], [100, 10]] };
const LO = { k: 'lo:CT-01', b: 'cong-trinh', l: 'xlnt', ten: 'Trạm XLNT', v: [300, 300, 0], cd: ['ct-1'] };
const kho = taoKhoTaiSan({ phienBan: 1, homNay: '2026-12-15', taiSan: [DEN, CAY, KENH, LO] }, { layChiTiet: async () => ({}) });

const hit = (vatLieu, x, y) => ({ vatLieu, diem: [x, y] });
const CT = row => ({ cls: 'cong_trinh', id: 0, row });

test('hằng số tên vật liệu', () => {
  assert.deepEqual(VAT_LIEU_CAY_DEN, { den: ['den'], cay: ['cay'] });
  assert.equal(VAT_LIEU_NUOC, 'nuoc');
});

test('viecChon: bảng trường hợp', () => {
  const ca = [
    ['hạ tầng (có kho)', { f1: { cls: 'ha_tang', row: {} }, h1: hit('ngam', 0, 0), kho }, { kieu: 'ha-tang' }],
    ['hạ tầng (kho null)', { f1: { cls: 'ha_tang', row: {} }, h1: hit('ngam', 0, 0), kho: null }, { kieu: 'ha-tang' }],
    ['công trình thuộc lô có hồ sơ', { f1: CT({ ma_cho_dat: 'ct-1' }), h1: hit('x', 300, 300), kho }, { kieu: 'tai-san', muc: LO }],
    ['công trình không có hồ sơ', { f1: CT({ ma_cho_dat: 'ct-9' }), h1: hit('x', 300, 300), kho }, { kieu: 'tiep' }],
    ['công trình, kho null', { f1: CT({ ma_cho_dat: 'ct-1' }), h1: hit('x', 300, 300), kho: null }, { kieu: 'tiep' }],
    ['cột đèn cách 1,4 m', { f1: null, h1: hit('den', 1, 1), kho }, { kieu: 'tai-san', muc: DEN }],
    ['cột đèn cách 5 m', { f1: null, h1: hit('den', 5, 0), kho }, { kieu: 'bo-qua' }],
    ['mesh Cây cách cây 2 m', { f1: null, h1: hit('cay', 52, 0), kho }, { kieu: 'tai-san', muc: CAY }],
    ['mesh Cây cách cây 5 m', { f1: null, h1: hit('cay', 55, 0), kho }, { kieu: 'bo-qua' }],
    ['mesh Cây gần đèn (loại khác) → bỏ qua', { f1: null, h1: hit('cay', 0.5, 0), kho }, { kieu: 'bo-qua' }],
    ['mặt nước trong kênh', { f1: null, h1: hit('nuoc', 104, 3), kho }, { kieu: 'tai-san', muc: KENH }],
    ['mặt nước ngoài mọi vành', { f1: null, h1: hit('nuoc', 200, 3), kho }, { kieu: 'tiep' }],
    ['kho null + mesh Cột đèn', { f1: null, h1: hit('den', 0, 0), kho: null }, { kieu: 'tiep' }],
    ['kho null + mặt nước', { f1: null, h1: hit('nuoc', 104, 3), kho: null }, { kieu: 'tiep' }],
    ['nhà', { f1: { cls: 'nha', row: { ma_lo: 'CN-A' } }, h1: hit('nha', 0, 0), kho }, { kieu: 'tiep' }],
    ['vật liệu khác', { f1: null, h1: hit('duong', 0, 0), kho }, { kieu: 'tiep' }],
    ['không trúng gì', { f1: null, h1: null, kho }, { kieu: 'tiep' }],
    ['vật liệu thiếu tên', { f1: null, h1: hit(undefined, 0, 0), kho }, { kieu: 'tiep' }],
  ];
  for (const [ten, vao, mong] of ca) assert.deepEqual(viecChon(vao), mong, ten);
});

test('viecChon: điểm bấm hỏng không ném', () => {
  assert.deepEqual(viecChon({ f1: null, h1: { vatLieu: 'den', diem: null }, kho }), { kieu: 'bo-qua' });
  assert.deepEqual(viecChon({}), { kieu: 'tiep' });
});

test('viecChon chiChonLo (màn Đất đai): hạ tầng / tài sản / bỏ qua → tiếp; nhà, lô, mặt nước ngoài vành vẫn tiếp', () => {
  const ca = [
    ['hạ tầng', { f1: { cls: 'ha_tang', row: {} }, h1: hit('ngam', 0, 0), kho }],
    ['hạ tầng, kho null', { f1: { cls: 'ha_tang', row: {} }, h1: hit('ngam', 0, 0), kho: null }],
    ['công trình có hồ sơ', { f1: CT({ ma_cho_dat: 'ct-1' }), h1: hit('x', 300, 300), kho }],
    ['cột đèn', { f1: null, h1: hit('den', 1, 1), kho }],
    ['cây', { f1: null, h1: hit('cay', 52, 0), kho }],
    ['cây quá xa (trước là bo-qua)', { f1: null, h1: hit('cay', 55, 0), kho }],
    ['mặt nước trong kênh', { f1: null, h1: hit('nuoc', 104, 3), kho }],
    ['nhà', { f1: { cls: 'nha', row: { ma_lo: 'CN-A' } }, h1: hit('nha', 0, 0), kho }],
    ['không trúng gì', { f1: null, h1: null, kho }],
  ];
  for (const [ten, v] of ca) assert.deepEqual(viecChon({ ...v, chiChonLo: true }), { kieu: 'tiep' }, ten);
  // không truyền chiChonLo: hành vi cũ giữ nguyên
  assert.deepEqual(viecChon({ f1: null, h1: hit('den', 1, 1), kho, chiChonLo: false }), { kieu: 'tai-san', muc: DEN });
});

test('nhaThuocLo: chỉ đối tượng nhà có ma_lo mới dẫn tới lô khi chỉ chọn lô', () => {
  assert.equal(nhaThuocLo({ cls: 'nha', row: { ma_lo: 'CN-A' } }), 'CN-A');
  assert.equal(nhaThuocLo({ cls: 'nha', row: { ma_lo: '' } }), null);
  assert.equal(nhaThuocLo({ cls: 'ha_tang', row: { ma_lo: 'CN-A' } }), null);
  assert.equal(nhaThuocLo({ cls: 'cong_trinh', row: { ma_cho_dat: 'ct-1' } }), null);
  assert.equal(nhaThuocLo({ cls: 'lo', row: { ma_lo: 'CN-A' } }), null); // lô đi đường tia lô riêng
  assert.equal(nhaThuocLo(null), null);
});
