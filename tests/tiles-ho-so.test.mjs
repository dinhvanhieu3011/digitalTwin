// ho-so.mjs: hồ sơ lắp đặt & bảo trì minh hoạ — hàm thuần, hạt giống cố định theo khoá đối tượng.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHU_KY_MAC_DINH, nhomBaoTri, docChuKy, sinhHoSo } from '../server/tiles/ho-so.mjs';

const HOM_NAY = '2026-12-15';
const CK = docChuKy(null);
const doi = (o) => ({ boMon: 'thoat-mua', loai: 'van', tenLoai: 'Van', trangThai: 'da-lam', ...o });
const sinh = (o) => sinhHoSo(doi(o), { homNay: HOM_NAY, chuKy: CK });

test('cùng đầu vào hai lần → kết quả y hệt; khoá khác → khác', () => {
  assert.deepStrictEqual(sinh({ khoa: 'a-1' }), sinh({ khoa: 'a-1' }));
  const dau = new Set();
  for (let i = 0; i < 20; i++) { const h = sinh({ khoa: `k-${i}` }); dau.add(`${h.ngayLap}|${h.donViLap}`); }
  assert.ok(dau.size > 1);
});

test('ngayLap theo trạng thái', () => {
  for (let i = 0; i < 50; i++) {
    const a = sinh({ khoa: `d-${i}`, trangThai: 'da-lam' });
    assert.ok(a.ngayLap >= '2024-01-01' && a.ngayLap <= '2025-12-31', a.ngayLap);
    const b = sinh({ khoa: `d-${i}`, trangThai: 'dang-lam' });
    assert.ok(b.ngayLap.startsWith('2026-') && b.ngayLap <= HOM_NAY, b.ngayLap);
  }
  const c = sinh({ khoa: 'c', trangThai: 'chua-lam' });
  assert.equal(c.tinhTrang, 'chua-lap');
  assert.equal(c.ngayLap, null);
  assert.equal(c.donViLap, null);
  assert.equal(c.hanKeTiep, null);
  assert.equal(c.lanGanNhat, null);
  assert.equal(c.lichSu.length, 0);
});

test('1000 van đã làm: tỉ lệ quá hạn, hạn kế tiếp, lịch sử', () => {
  let qua = 0;
  for (let i = 0; i < 1000; i++) {
    const h = sinh({ khoa: `van-${i}` });
    if (h.tinhTrang === 'qua-han') { qua++; assert.ok(h.hanKeTiep < HOM_NAY, `${i} ${h.hanKeTiep}`); }
    else assert.ok(h.hanKeTiep >= HOM_NAY, `${i} ${h.hanKeTiep}`);
    assert.ok(['tot', 'can-kiem-tra', 'qua-han'].includes(h.tinhTrang));
    assert.ok(h.lichSu.length >= 2 && h.lichSu.length <= 5, String(h.lichSu.length));
    for (let k = 1; k < h.lichSu.length; k++) assert.ok(h.lichSu[k].ngay >= h.lichSu[k - 1].ngay);
    assert.equal(h.lichSu[0].viec, 'Lắp đặt');
    assert.equal(h.lichSu[0].ngay, h.ngayLap);
    assert.deepStrictEqual(h.viec, [{ viec: 'Vận hành thử', thang: 6 }, { viec: 'Thay gioăng', thang: 36 }]);
  }
  assert.ok(qua / 1000 >= 0.03 && qua / 1000 <= 0.10, `tỉ lệ quá hạn ${qua / 1000}`);
});

test('hố ga: mốc nạo vét luôn ngày 01/04; hố ga thông tin → nhóm khac', () => {
  assert.equal(nhomBaoTri({ boMon: 'thoat-mua', loai: 'ho-ga' }), 'ho-ga');
  assert.equal(nhomBaoTri({ boMon: 'thong-tin', loai: 'ho-ga' }), 'khac');
  for (let i = 0; i < 100; i++) {
    const h = sinh({ khoa: `hg-${i}`, boMon: 'thoat-mua', loai: 'ho-ga' });
    for (const m of h.lichSu.slice(2)) assert.ok(m.ngay.endsWith('-04-01'), m.ngay);
    if (h.lanGanNhat) assert.ok(h.lanGanNhat.endsWith('-04-01'));
    assert.ok(h.hanKeTiep.endsWith('-04-01'));
  }
});

test('đèn: công suất, giờ chạy, thay bóng', () => {
  const den = (khoa, tenLoai) => sinh({ khoa, boMon: 'cay-den', loai: 'den', tenLoai });
  let coThayBong = 0;
  for (let i = 0; i < 100; i++) {
    const a = den(`den-${i}`, 'CotDen');
    assert.equal(a.den.congSuat, 'LED 150 W');
    assert.ok(a.den.gioChay > 0);
    assert.equal(den(`den-${i}`, 'Cot2Den').den.congSuat, 'LED 250 W');
    assert.equal(den(`den-${i}`, 'Dien3Den').den.congSuat, 'LED 250 W');
    if (a.den.lanThayBong) {
      coThayBong++;
      assert.ok(a.den.lanThayBong > a.ngayLap && a.den.lanThayBong <= HOM_NAY);
      assert.ok(a.lichSu.some((x) => x.viec === 'Thay bóng LED' && x.ngay === a.den.lanThayBong));
    } else assert.equal(a.den.lanThayBong, null);
    assert.ok(a.lichSu.length <= 5);
  }
  assert.ok(coThayBong > 0);
  assert.equal(sinh({ khoa: 'x' }).den, undefined);
});

test('nhomBaoTri', () => {
  assert.equal(nhomBaoTri({ boMon: 'mat-nuoc', loai: 'kenh' }), 'mat-nuoc');
  assert.equal(nhomBaoTri({ boMon: 'mat-nuoc', loai: 'ho' }), 'mat-nuoc');
  assert.equal(nhomBaoTri({ boMon: 'mat-nuoc', loai: 'tram-bom' }), 'tram-bom'); // "Trạm bơm số 3" của file kênh / hồ
  assert.equal(nhomBaoTri({ boMon: 'cong-trinh', loai: 'lo', congNang: 'dien' }), 'dien');
  assert.equal(nhomBaoTri({ boMon: 'cong-trinh', loai: 'lo', congNang: 'xlnt' }), 'tram-bom');
  assert.equal(nhomBaoTri({ boMon: 'cong-trinh', loai: 'lo', congNang: 'cap-nuoc' }), 'tram-bom');
  assert.equal(nhomBaoTri({ boMon: 'cong-trinh', loai: 'lo', congNang: 'ho-dieu-hoa' }), 'mat-nuoc');
  assert.equal(nhomBaoTri({ boMon: 'cong-trinh', loai: 'lo' }), 'khac');
  assert.equal(nhomBaoTri({ boMon: 'dien', loai: 'rmu' }), 'dien');
  assert.equal(nhomBaoTri({ boMon: 'dien', loai: 'tba' }), 'dien');
  assert.equal(nhomBaoTri({ boMon: 'dien', loai: 'tu-dien' }), 'dien');
  assert.equal(nhomBaoTri({ boMon: 'cay-den', loai: 'den' }), 'den');
  assert.equal(nhomBaoTri({ boMon: 'cay-den', loai: 'cay' }), 'cay');
  assert.equal(nhomBaoTri({ boMon: 'cap-nuoc', loai: 'tru-cuu-hoa' }), 'van');
  assert.equal(nhomBaoTri({ boMon: 'thoat-thai', loai: 'cua-xa' }), 'ho-ga');
  assert.equal(nhomBaoTri({ boMon: 'thoat-thai', loai: 'tram-bom' }), 'tram-bom');
  assert.equal(nhomBaoTri({ boMon: 'thoat-thai', loai: 'gi-do' }), 'khac');
});

test('docChuKy', () => {
  assert.throws(() => docChuKy({ van: [{ viec: 'X', thang: 0 }] }), (e) => /chu-ky-bao-tri\.json/.test(e.message) && /van/.test(e.message));
  assert.throws(() => docChuKy({ den: 'x' }), /chu-ky-bao-tri\.json.*den/);
  assert.throws(() => docChuKy({ den: [{ viec: 5, thang: 3 }] }), /den/);
  assert.throws(() => docChuKy({ den: [] }), /den/);
  const ck = docChuKy({ van: [{ viec: 'X', thang: 4 }] });
  assert.equal(ck.van[0].thang, 4);
  assert.deepStrictEqual(ck.den, CHU_KY_MAC_DINH.den);
  assert.deepStrictEqual(docChuKy(null), CHU_KY_MAC_DINH);
  const b = docChuKy(null); b.den[0].thang = 99; b.den.push(1);
  assert.equal(CHU_KY_MAC_DINH.den[0].thang, 6);
  assert.equal(CHU_KY_MAC_DINH.den.length, 2);
  assert.ok(Object.isFrozen(CHU_KY_MAC_DINH));
});

test('chu kỳ tuỳ chỉnh đổi hạn kế tiếp', () => {
  const ck = docChuKy({ van: [{ viec: 'X', thang: 120 }] });
  const h = sinhHoSo(doi({ khoa: 'v1' }), { homNay: HOM_NAY, chuKy: ck });
  assert.deepStrictEqual(h.viec, [{ viec: 'X', thang: 120 }]);
  assert.equal(h.lanGanNhat, null);
  assert.ok(h.hanKeTiep > '2033-12-31');
});
