import os
import sys

import numpy as np
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import cao_do_lo


def zs_gia(pts):
    """Mặt đường giả: z = 2 + 0,001·x trên dải y ∈ [0, 10]; ngoài dải → None."""
    pts = np.asarray(pts, float).reshape(-1, 2)
    return [2 + 0.001 * x if 0 <= y <= 10 else None for x, y in pts]


def dong(x, y):  # mét cục bộ sẵn: không đổi
    return np.asarray(x, float), np.asarray(y, float)


def vuong(x0, y0, x1, y1):
    return {'type': 'Polygon', 'coordinates': [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]]}


def test_lo_sat_duong():
    # lô 100×100 có cạnh nam y = 15 cách dải đường (y ≤ 10) 5 m
    kq = cao_do_lo.tinh([{'ma': 'A', 'geom': vuong(0, 15, 100, 115)}], zs_gia, dong)
    assert set(kq) == {'A'}
    assert kq['A']['n'] >= 10
    # các mẫu gần đường nhất là cạnh nam (x từ 0 đến 100) và hai cạnh bên đến y = 50 → z theo x của mẫu; trung vị trong [2, 2,1]
    assert 2.0 <= kq['A']['z'] <= 2.1
    # thử đối xứng: ranh chỉ gồm cạnh nam nằm trong 40 m → trung vị theo x ≈ 2,05 ± 0,02
    assert kq['A']['z'] == pytest.approx(2.05, abs=0.02)


def test_lo_xa_duong_khong_co():
    assert cao_do_lo.tinh([{'ma': 'A', 'geom': vuong(0, 210, 100, 310)}], zs_gia, dong) == {}


def test_lo_it_mau():
    # lô 10×1 chỉ có 2 mẫu ranh (chu vi 22 m, bước 10 m → 3 mẫu) nên đặt bước 15 m → 2 mẫu
    lo = [{'ma': 'A', 'geom': vuong(0, 12, 10, 13)}]
    assert cao_do_lo.tinh(lo, zs_gia, dong, buoc=15.0) == {}
    assert 'A' in cao_do_lo.tinh(lo, zs_gia, dong, buoc=5.0)


def test_nhieu_lo_va_multipolygon_va_doi_toa_do():
    # to_xy nhân đôi để chắc chắn phép đổi được dùng: lô (0..50) → (0..100)
    def gap_doi(lon, lat):
        return np.asarray(lon, float) * 2, np.asarray(lat, float) * 2
    mp = {'type': 'MultiPolygon', 'coordinates': [vuong(0, 7.5, 50, 57.5)['coordinates'], vuong(100, 300, 120, 320)['coordinates']]}
    kq = cao_do_lo.tinh([{'ma': 'M', 'geom': mp}, {'ma': 'R', 'geom': None}], zs_gia, gap_doi)
    assert set(kq) == {'M'}
    assert kq['M']['z'] == pytest.approx(2.05, abs=0.03)


def test_mau_nam_tren_duong():
    # lô nằm trọn trên dải đường: mẫu tra thẳng tại chỗ
    kq = cao_do_lo.tinh([{'ma': 'A', 'geom': vuong(0, 2, 100, 8)}], zs_gia, dong)
    assert kq['A']['z'] == pytest.approx(2.05, abs=0.02)
