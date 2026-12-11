import os
import sys

from shapely.geometry import box

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import trang_thai

# mảnh 'da-lam' 10×10 tại gốc (x, y ∈ [0, 10]) và mảnh 'dang-lam' cách 100 m
DA_LAM = box(0, 0, 10, 10)
DANG_LAM = box(100, 0, 110, 10)


def _ong(x, y, ma='o'):
    """Ống ngang 2 m có trung điểm (x, y)."""
    return {'ma': ma, 'loai': 'ong', 'truc': [[x - 1, y, 0.0], [x + 1, y, 0.0]]}


def _gan(o, manh=None, **kw):
    trang_thai.gan([o], [(DA_LAM, 'da-lam'), (DANG_LAM, 'dang-lam')] if manh is None else manh, **kw)
    return o['trangThai']


def test_trong_ban_kinh_lay_manh_gan_nhat():
    # trung điểm cách cạnh phải của mảnh da-lam 12 m; mảnh dang-lam ở xa hơn 70 m
    assert _gan(_ong(22, 5)) == 'da-lam'
    # gần mảnh dang-lam hơn (cách 8 m) dù mảnh da-lam cũng trong bán kính → mảnh gần nhất
    o = {'ma': 'o', 'loai': 'ong', 'truc': [[49, 5, 0], [51, 5, 0]]}
    trang_thai.gan([o], [(box(0, 0, 10, 10), 'da-lam'), (box(58, 0, 68, 10), 'dang-lam')])
    assert o['trangThai'] == 'dang-lam'


def test_ngoai_30m_la_chua_lam():
    assert _gan(_ong(41, 5)) == 'chua-lam'    # cách 31 m
    assert _gan(_ong(39.9, 5)) == 'da-lam'    # cách 29,9 m
    assert _gan(_ong(5, 5)) == 'da-lam'       # nằm trong mảnh


def test_ban_kinh_tuy_chinh():
    assert _gan(_ong(25, 5), ban_kinh=10.0) == 'chua-lam'
    assert _gan(_ong(25, 5), ban_kinh=20.0) == 'da-lam'


def test_hien_huu_tinh_la_da_lam():
    assert _gan(_ong(5, 5), manh=[(DA_LAM, 'hien-huu')]) == 'da-lam'


def test_hoa_nhau_uu_tien_da_lam():
    # hai mảnh chồng nhau hoàn toàn: cách đều → da-lam, bất kể thứ tự
    for manh in ([(DA_LAM, 'dang-lam'), (DA_LAM, 'da-lam')], [(DA_LAM, 'da-lam'), (DA_LAM, 'dang-lam')]):
        assert _gan(_ong(5, 5), manh=manh) == 'da-lam'
    # cách đều qua hai mảnh đối xứng hai bên
    manh = [(box(0, 0, 10, 10), 'dang-lam'), (box(30, 0, 40, 10), 'da-lam')]
    assert _gan(_ong(20, 5), manh=manh) == 'da-lam'


def test_khong_co_manh_nao():
    ds = [_ong(0, 0), {'ma': 'v', 'loai': 'van', 'vt': [1, 1, 0], 'kt': [1, 1, 1], 'xoay': 0}]
    trang_thai.gan(ds, [])
    assert [o['trangThai'] for o in ds] == ['chua-lam', 'chua-lam']
    trang_thai.gan([], [(DA_LAM, 'da-lam')])  # danh sách rỗng không ném


def test_manh_trang_thai_la_bi_bo_qua():
    assert _gan(_ong(5, 5), manh=[(DA_LAM, 'khong-biet')]) == 'chua-lam'


def test_doi_tuong_diem_dung_vt():
    van = {'ma': 'v', 'loai': 'van', 'vt': [20, 5, 1.0], 'kt': [0.5, 0.5, 0.8], 'xoay': 0}
    # ống dài: đầu gần mảnh nhưng trung điểm (x = 100) xa → chua-lam; trung điểm mới được tính
    ong = {'ma': 'o', 'loai': 'ong', 'truc': [[0, 5, 0], [200, 5, 0]]}
    xa = {'ma': 'v2', 'loai': 'van', 'vt': [60, 5, 1.0], 'kt': [1, 1, 1], 'xoay': 0}
    ds = [van, ong, xa]
    trang_thai.gan(ds, [(DA_LAM, 'da-lam')])
    assert van['trangThai'] == 'da-lam'    # vt cách mảnh 10 m
    assert ong['trangThai'] == 'chua-lam'  # trung điểm (100, 5) cách 90 m
    assert xa['trangThai'] == 'chua-lam'


def test_nhieu_doi_tuong_cung_luc():
    ds = [_ong(5, 5, 'a'), _ong(105, 5, 'b'), _ong(300, 300, 'c'), _ong(105, 25, 'd')]
    trang_thai.gan(ds, [(DA_LAM, 'da-lam'), (DANG_LAM, 'dang-lam')])
    assert [o['trangThai'] for o in ds] == ['da-lam', 'dang-lam', 'chua-lam', 'dang-lam']
