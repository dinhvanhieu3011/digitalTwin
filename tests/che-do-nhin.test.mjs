// che-do-nhin.js: hàm thuần của bốn chế độ nhìn (2D / 3D / Ngầm / Mặt cắt), lớp tile ngầm cần nạp, thẻ thông tin đối tượng hạ tầng.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHE_DO_NHIN, BO_MON, cauHinhCanh, lopCanTai, hangDoiTuong, phaiBoChon } from '../src/xem/che-do-nhin.js';

const HA_TANG = {
  boMon: ['thoat-mua', 'cap-nuoc', 'tai-su-dung', 'thoat-thai', 'dien-trung-the', 'dien-ha-the', 'thong-tin'],
  quyHoach: ['thoat-mua', 'cap-nuoc', 'tai-su-dung', 'thoat-thai', 'dien-trung-the', 'dien-ha-the', 'thong-tin'],
};
const TAT = Object.fromEntries(BO_MON.map(b => [b.ma, false]));
const dong = (h, nhan) => h.dong.find(d => d[0] === nhan)?.[1];

test('hằng: bốn chế độ; 7 bộ môn đúng thứ tự, nhãn, màu', () => {
  assert.deepEqual(CHE_DO_NHIN, ['3d', '2d', 'ngam', 'mat-cat']);
  assert.deepEqual(BO_MON.map(b => [b.ma, b.nhan, b.mau]), [
    ['thoat-mua', 'Thoát nước mưa', '#2BB3B1'],
    ['cap-nuoc', 'Cấp nước', '#3B82F6'],
    ['tai-su-dung', 'Nước tái sử dụng', '#8B5CF6'],
    ['thoat-thai', 'Thoát nước thải', '#8B5E3C'],
    ['dien-trung-the', 'Điện trung thế', '#E5484D'],
    ['dien-ha-the', 'Điện hạ thế & chiếu sáng', '#F59E0B'],
    ['thong-tin', 'Thông tin liên lạc', '#F97316'],
  ]);
});

test('cauHinhCanh: bốn chế độ đúng bảng; giá trị lạ như 3d', () => {
  const k = (matDatMo, hienNha, trucGiao, gocNghiengToiDa, hienNgam, catPhang, bong = true, hienCay = true) => ({ matDatMo, hienNha, hienCay, trucGiao, gocNghiengToiDa, hienNgam, catPhang, bong });
  assert.deepEqual(cauHinhCanh('3d'), k(1, true, false, 1.38, false, false));
  assert.deepEqual(cauHinhCanh('2d'), k(1, true, true, 0, false, false));
  assert.deepEqual(cauHinhCanh('ngam'), k(0.25, false, false, 1.75, true, false, false, false)); // Ngầm: mặt đất 25 %, nhà + cây ẩn → bóng đổ không mang thông tin, tắt (tốn ~1/3 khung hình)
  assert.deepEqual(cauHinhCanh('mat-cat'), k(1, true, false, 1.38, true, true));
  for (const la of ['xyz', '', null, undefined, 3, 'toString', '__proto__']) assert.deepEqual(cauHinhCanh(la), cauHinhCanh('3d'), String(la));
  // mỗi lần gọi một đối tượng mới: sửa kết quả không làm hỏng bảng
  cauHinhCanh('3d').matDatMo = 0;
  assert.equal(cauHinhCanh('3d').matDatMo, 1);
});

test('lopCanTai: 3d không tải lớp ngầm nào', () => {
  const lopNgam = Object.fromEntries(BO_MON.map(b => [b.ma, true]));
  assert.deepEqual(lopCanTai({ cheDoNhin: '3d', lopNgam, quyHoach: false }, HA_TANG), []);
  assert.deepEqual(lopCanTai({ cheDoNhin: '2d', lopNgam, quyHoach: false }, HA_TANG), []);
});

test('lopCanTai: ngam + 2 bộ môn bật → đúng 2 lớp ngam-', () => {
  const lopNgam = { ...TAT, 'cap-nuoc': true, 'thoat-thai': true };
  assert.deepEqual(lopCanTai({ cheDoNhin: 'ngam', lopNgam, quyHoach: false }, HA_TANG), ['ngam-cap-nuoc', 'ngam-thoat-thai']);
  assert.deepEqual(lopCanTai({ cheDoNhin: 'mat-cat', lopNgam, quyHoach: false }, HA_TANG), ['ngam-cap-nuoc', 'ngam-thoat-thai']);
});

test('lopCanTai: quyHoach thêm qh- của bộ môn bật và qh-thiet-bi', () => {
  const lopNgam = { ...TAT, 'cap-nuoc': true, 'thoat-thai': true };
  assert.deepEqual(lopCanTai({ cheDoNhin: 'ngam', lopNgam, quyHoach: true }, HA_TANG),
    ['ngam-cap-nuoc', 'ngam-thoat-thai', 'qh-cap-nuoc', 'qh-thoat-thai', 'qh-thiet-bi']);
  // ngoài chế độ có lớp ngầm: chỉ thiết bị quy hoạch (nổi trên mặt đất)
  assert.deepEqual(lopCanTai({ cheDoNhin: '3d', lopNgam, quyHoach: true }, HA_TANG), ['qh-thiet-bi']);
  assert.deepEqual(lopCanTai({ cheDoNhin: '2d', lopNgam, quyHoach: true }, HA_TANG), ['qh-thiet-bi']);
});

test('lopCanTai: bộ môn không có trong meta bị bỏ; haTang null → []', () => {
  const lopNgam = Object.fromEntries(BO_MON.map(b => [b.ma, true]));
  const ht = { boMon: ['cap-nuoc', 'khong-co'], quyHoach: ['thoat-mua'] };
  assert.deepEqual(lopCanTai({ cheDoNhin: 'ngam', lopNgam: { ...lopNgam, 'khong-co': true }, quyHoach: true }, ht), ['ngam-cap-nuoc', 'qh-thoat-mua', 'qh-thiet-bi']);
  assert.deepEqual(lopCanTai({ cheDoNhin: 'ngam', lopNgam, quyHoach: true }, null), []);
  assert.deepEqual(lopCanTai({ cheDoNhin: 'ngam', lopNgam, quyHoach: true }, undefined), []);
  assert.deepEqual(lopCanTai({ cheDoNhin: 'ngam', lopNgam, quyHoach: false }, {}), []);
});

test('hangDoiTuong: ống đủ thuộc tính', () => {
  const h = hangDoiTuong({ ma: '2xYz$abc', bo_mon: 'cap-nuoc', loai: 'ong', ten_loai: 'HDPE_DN225', dn: 225, vat_lieu: 'HDPE', cao_do_day: 1.101, chieu_dai: 12.31, trang_thai: 'da-lam' });
  assert.equal(h.tieuDe, 'Ống · HDPE_DN225');
  assert.deepEqual(h.dong, [
    ['Bộ môn', 'Cấp nước'],
    ['Đường kính', 'DN 225'],
    ['Vật liệu', 'HDPE'],
    ['Cao độ đáy', '+1,10 m'],
    ['Chiều dài', '12,3 m'],
    ['Trạng thái', 'Đã thi công'],
    ['Mã IFC', '2xYz$abc'],
  ]);
});

test('hangDoiTuong: thiếu dn, vật liệu, cao độ → "—"; không có "-1", "-9999", "NaN", "undefined"', () => {
  const h = hangDoiTuong({ ma: 'A1', bo_mon: 'thoat-mua', loai: 'cong', ten_loai: 'Cong', dn: -1, vat_lieu: '', cao_do_day: -9999, chieu_dai: -1, trang_thai: 'chua-lam' });
  assert.equal(dong(h, 'Đường kính'), '—');
  assert.equal(dong(h, 'Vật liệu'), '—');
  assert.equal(dong(h, 'Cao độ đáy'), '—');
  assert.equal(dong(h, 'Chiều dài'), '—');
  assert.equal(dong(h, 'Trạng thái'), 'Theo quy hoạch');
  const h2 = hangDoiTuong({ loai: 'ho-ga', dn: null, vat_lieu: null, cao_do_day: NaN });
  for (const x of [h, h2]) {
    const chu = [x.tieuDe, ...x.dong.flat()].join(' | ');
    for (const cam of ['-1', '-9999', 'NaN', 'undefined', 'null']) assert.ok(!chu.includes(cam), `"${cam}" trong: ${chu}`);
  }
  assert.equal(h2.tieuDe, 'Hố ga');
  assert.equal(dong(h2, 'Mã IFC'), '—');
  assert.equal(dong(hangDoiTuong({ loai: 'van', trang_thai: 'dang-lam' }), 'Trạng thái'), 'Đang thi công');
  // điện hạ thế gộp chiếu sáng: hàng có bo_mon chieu-sang
  assert.equal(dong(hangDoiTuong({ loai: 'tu-dien', bo_mon: 'chieu-sang' }), 'Bộ môn'), 'Chiếu sáng');
  // loại lạ: giữ giá trị thô
  assert.equal(hangDoiTuong({ loai: 'xyz', ten_loai: 'T' }).tieuDe, 'xyz · T');
});

test('hangDoiTuong: van không có dòng Chiều dài', () => {
  const h = hangDoiTuong({ ma: 'V1', bo_mon: 'cap-nuoc', loai: 'van', ten_loai: 'Van cổng D250', dn: 250, vat_lieu: '', cao_do_day: 0.9, chieu_dai: -1, trang_thai: 'da-lam' });
  assert.equal(h.tieuDe, 'Van · Van cổng D250');
  assert.equal(dong(h, 'Chiều dài'), undefined);
  assert.deepEqual(h.dong.map(d => d[0]), ['Bộ môn', 'Đường kính', 'Vật liệu', 'Cao độ đáy', 'Trạng thái', 'Mã IFC']);
  for (const loai of ['ong', 'co', 'cong', 'ong-luon']) assert.ok(dong(hangDoiTuong({ loai, chieu_dai: 5 }), 'Chiều dài'), loai);
});

test('hangDoiTuong: cao độ âm hiện dấu trừ: "−3,39 m"', () => {
  assert.equal(dong(hangDoiTuong({ loai: 'ong', cao_do_day: -3.3899 }), 'Cao độ đáy'), '−3,39 m');
  assert.equal(dong(hangDoiTuong({ loai: 'ong', cao_do_day: 1.1 }), 'Cao độ đáy'), '+1,10 m');
  assert.equal(dong(hangDoiTuong({ loai: 'ong', chieu_dai: 1234.56 }), 'Chiều dài'), '1.234,6 m');
});

// Quyết định bỏ chọn khi lớp ngầm bị gỡ — chỉ theo trạng thái chọn HIỆN HÀNH của cầu nối (doiTuongChon), không theo con trỏ cũ.
test('phaiBoChon: đối tượng ngầm đang chọn, lớp của nó bị gỡ → bỏ chọn', () => {
  const chon = { cls: 'ha_tang', lop: 'ngam-cap-nuoc', row: { ma: 'A' } };
  assert.equal(phaiBoChon(chon, ['ngam-thoat-mua', 'ngam-thoat-thai']), true);
  assert.equal(phaiBoChon(chon, []), true, 'về 3D: không còn lớp ngầm nào');
  assert.equal(phaiBoChon({ cls: 'ha_tang', lop: 'qh-thiet-bi', row: {} }, new Set(['ngam-cap-nuoc'])), true, 'nhận cả Set');
});

test('phaiBoChon: đối tượng ngầm đang chọn, lớp khác bị gỡ → giữ', () => {
  const chon = { cls: 'ha_tang', lop: 'ngam-cap-nuoc', row: { ma: 'A' } };
  assert.equal(phaiBoChon(chon, ['ngam-cap-nuoc']), false);
  assert.equal(phaiBoChon(chon, new Set(['ngam-thoat-mua', 'ngam-cap-nuoc'])), false);
});

test('phaiBoChon: chọn lô sau khi đã chọn đối tượng ngầm (doiTuongChon về null), gỡ lớp ngầm đó → giữ lô', () => {
  // chonLo / chọn lô trên bản đồ / chọn nhà có lô đều đặt doiTuongChon: null — lô là lựa chọn hiện hành
  assert.equal(phaiBoChon(null, []), false);
  assert.equal(phaiBoChon(null, ['ngam-thoat-mua']), false);
});

test('phaiBoChon: không chọn gì → không làm gì', () => {
  assert.equal(phaiBoChon(null, []), false);
  assert.equal(phaiBoChon(undefined, []), false);
  assert.equal(phaiBoChon({ cls: 'ha_tang', row: {} }, []), false, 'không rõ lớp: không tự bỏ');
});

test('phaiBoChon: thiết bị lớp thiet-bi (thuộc tat-ca, không bao giờ bị gỡ) → giữ khi đổi chế độ', () => {
  const chon = { cls: 'ha_tang', lop: 'tat-ca', row: { loai: 'tru-cuu-hoa' } };
  for (const con of [[], ['ngam-cap-nuoc'], ['qh-thiet-bi']]) assert.equal(phaiBoChon(chon, con), false, JSON.stringify(con));
});
