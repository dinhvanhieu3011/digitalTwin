import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import xuat_ha_tang


def dong(x, y):
    return np.asarray(x, float), np.asarray(y, float)


def vuong(x0, y0, x1, y1):
    return {'type': 'Polygon', 'coordinates': [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]]}


def test_mat_dat_lo_bo_lo_nuoc_va_lo_khong_cao_do():
    lo = [{'ma': 'A', 'geom': vuong(0, 0, 10, 10), 'chiTieu': {'phanLop': 'DAT_SX_Congnghiep_HT'}},
          {'ma': 'S', 'geom': vuong(20, 0, 30, 10), 'chiTieu': {'phanLop': 'DAT_KHAC_Songsuoi_HT'}},
          {'ma': 'K', 'geom': vuong(40, 0, 50, 10), 'chiTieu': {}},
          {'ma': 'M', 'geom': {'type': 'MultiPolygon', 'coordinates': [vuong(60, 0, 70, 10)['coordinates'], vuong(80, 0, 90, 10)['coordinates']]}}]
    kq = xuat_ha_tang.mat_dat_lo(lo, {'A': {'z': 2.4}, 'S': {'z': 1.0}, 'M': {'z': 3.1}}, dong)
    assert [z for _, z in kq] == [2.4, 3.1, 3.1]
    assert kq[0][0].area == 100 and kq[2][0].bounds == (80, 0, 90, 10)


def test_gan_z_mat_tuyen_lay_trung_diem_truc():
    """Thiết bị: tại vt; tuyến (ống, cống): tại trung điểm trục theo chiều dài; một lần gọi z_mat cho cả bộ môn."""
    from shapely.geometry import box
    lo = [(box(0, -1, 6, 1), 3.0), (box(100, 100, 110, 110), 4.5)]
    ds = [{'ma': 'A', 'vt': [105, 105, 1.0]},
          {'ma': 'B', 'truc': [[0, 0, 1.0], [10, 0, 1.2]]},           # trung điểm (5, 0) trong lô 3,0
          {'ma': 'C', 'truc': [[0, 50, 1], [4, 50, 1], [4, 56, 1]]},  # dài 10 → trung điểm (4, 51): ngoài lô → caoDoGoc
          {'ma': 'D'}]                                                # không vt, không trục: không gán
    xuat_ha_tang.gan_z_mat(ds, (None, lo, 2.1))
    assert [o.get('zMat') for o in ds] == [4.5, 3.0, 2.1, None]
    assert xuat_ha_tang.diem_mat_dat({'truc': [[0, 50, 1], [4, 50, 1], [4, 56, 1]]}) == (4.0, 51.0)
