import math
import os
import random
import sys
import time
from collections import Counter

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import mang


def ong(ma, a, b, dn=100, r=0.05, loai='ong', tt='da-lam'):
    return {'ma': ma, 'loai': loai, 'dn': dn, 'banKinh': r, 'trangThai': tt,
            'truc': [list(a), list(b)], 'dai': round(math.dist(a, b), 3)}


def thiet_bi(ma, loai, vt, kt=(0.3, 0.3, 0.5)):
    return {'ma': ma, 'loai': loai, 'vt': list(vt), 'kt': list(kt), 'xoay': 0.0, 'trangThai': 'da-lam'}


def bac(g):
    b = Counter()
    for c in g['canh']:
        b[c['a']] += 1
        b[c['b']] += 1
    return b


def nut_loai(g, loai):
    return [n for n in g['nut'] if n['loai'] == loai]


def test_ba_ong_qua_te_co_va_van_tren_mot_nhanh():
    # te: ba chân co từ cổng đến trọng tâm (0, 0,5); ba ống nối vào cổng; van nằm trên ống A
    cong = [(-1.5, 0, 1), (1.5, 0, 1), (0, 1.5, 1)]
    tam = (0, 0.5, 1)
    ds = [ong(f'co#{i}', p, tam, loai='co') for i, p in enumerate(cong, 1)]
    ds += [ong('A', (-11.5, 0, 1), cong[0]), ong('B', cong[1], (11.5, 0, 1)), ong('C', cong[2], (0, 11.5, 1)),
           thiet_bi('V', 'van', (-6, 0, 0.8))]
    g = mang.tu_hinh_hoc(ds)
    assert g['nguon'] == 'hinh-hoc' and g['ngoGhep'] == 1.0 and g['ngoThietBi'] == 1.0
    assert len(g['canh']) == 4  # A bị van chia hai; co không thành cạnh
    assert not any(c['ma'].startswith('co') for c in g['canh'])
    b = bac(g)
    noi = nut_loai(g, 'noi')
    assert len(noi) == 1 and b[noi[0]['id']] == 3
    assert (noi[0]['x'], noi[0]['y']) == pytest.approx((0, 0.5), abs=1e-3)
    van = nut_loai(g, 'van')
    assert len(van) == 1 and b[van[0]['id']] == 2 and van[0]['ma'] == 'V' and van[0]['maKhac'] == []
    assert len(nut_loai(g, 'cuoi')) == 3
    assert g['thanhPhan'] == 1 == mang.thanh_phan(g)
    assert g['thietBiRoi'] == 0 and g['vong'] == 0


def test_dau_ong_cham_than_ong_dai_thi_tach():
    ds = [ong('dai', (0, 0, 1), (60, 0, 1)), ong('nhanh', (30, 0.4, 1), (30, 20, 1))]
    g = mang.tu_hinh_hoc(ds)
    assert g['tach'] == 1 and g['thanhPhan'] == 1
    dai = [c for c in g['canh'] if c['ma'] == 'dai']
    assert len(dai) == 2 and len(g['canh']) == 3
    noi = nut_loai(g, 'noi')
    assert len(noi) == 1 and bac(g)[noi[0]['id']] == 3
    assert sum(c['dai'] for c in dai) == pytest.approx(60.0, abs=1e-2)


def test_dau_ong_xa_than_ong_hon_nguong_thi_khong_noi():
    ds = [ong('dai', (0, 0, 1), (60, 0, 1)), ong('nhanh', (30, 1.2, 1), (30, 20, 1))]
    g = mang.tu_hinh_hoc(ds)
    assert g['thanhPhan'] == 2 and g['tach'] == 0 and len(g['canh']) == 2
    assert mang.thanh_phan(mang.tu_hinh_hoc(ds, ngo_ghep=1.5)) == 1  # ngưỡng lớn hơn thì nối


def test_hai_dau_gan_nhau_thi_ghep_khong_tach():
    ds = [ong('a', (0, 0, 1), (10, 0, 1)), ong('b', (10.6, 0, 1), (20, 0, 1))]
    g = mang.tu_hinh_hoc(ds)
    assert g['thanhPhan'] == 1 and g['tach'] == 0 and len(g['nut']) == 3
    assert bac(g)[nut_loai(g, 'noi')[0]['id']] == 2


def test_cheo_nhau_lech_z_3m_khong_noi():
    x = ong('x', (-20, 0, 0), (20, 0, 0))
    lech = ong('y', (0, 0.3, 3), (0, 20, 3))
    assert mang.tu_hinh_hoc([x, lech])['thanhPhan'] == 2
    cung_z = ong('y', (0, 0.3, 0), (0, 20, 0))
    assert mang.tu_hinh_hoc([x, cung_z])['thanhPhan'] == 1


def test_ho_ga_tren_than_ong_chia_ong_va_bac_hai():
    ds = [ong('c', (0, 0, 1), (20, 0, 1), loai='cong', dn=600, r=0.3), thiet_bi('H', 'ho-ga', (10, 0, -1), kt=(1.2, 1.2, 2.0))]
    g = mang.tu_hinh_hoc(ds)
    assert len(g['canh']) == 2 and {c['ma'] for c in g['canh']} == {'c'}
    ga = nut_loai(g, 'ho-ga')
    assert len(ga) == 1 and bac(g)[ga[0]['id']] == 2 and ga[0]['ma'] == 'H'
    assert g['thanhPhan'] == 1 and g['thietBiRoi'] == 0
    assert ga[0]['x'] == pytest.approx(10.0, abs=0.01)


def test_tru_cuu_hoa_ben_canh_ong_va_thiet_bi_roi():
    ds = [ong('o', (0, 0, 1), (30, 0, 1)),
          thiet_bi('T', 'tru-cuu-hoa', (15, 0.9, 0.5), kt=(1.0, 1.5, 1.0)),   # bán kính 0,9 + 1,0
          thiet_bi('R', 'van', (15, 5, 1))]                                    # cách 5 m: rời
    g = mang.tu_hinh_hoc(ds)
    t = nut_loai(g, 'tru-cuu-hoa')[0]
    assert bac(g)[t['id']] == 2
    assert g['thietBiRoi'] == 1
    roi = nut_loai(g, 'van')[0]
    assert roi['ma'] == 'R' and bac(g)[roi['id']] == 0
    assert g['thanhPhan'] == 1 == mang.thanh_phan(g)  # thiết bị rời không phải thành phần


def test_hai_thiet_bi_cung_cho_mot_nut_ma_khac():
    ds = [ong('o', (0, 0, 1), (30, 0, 1)), thiet_bi('V1', 'van', (15, 0, 1)), thiet_bi('V2', 'van', (15.1, 0, 1))]
    g = mang.tu_hinh_hoc(ds)
    van = nut_loai(g, 'van')
    assert len(van) == 1 and van[0]['ma'] == 'V1' and van[0]['maKhac'] == ['V2']
    assert len(g['canh']) == 2 and bac(g)[van[0]['id']] == 2


def test_thiet_bi_gan_dau_ong_nhap_vao_nut_dau():
    ds = [ong('o', (0, 0, 1), (30, 0, 1)), thiet_bi('V', 'van', (0.5, 0, 1))]
    g = mang.tu_hinh_hoc(ds)
    assert len(g['canh']) == 1 and g['tach'] == 0
    van = nut_loai(g, 'van')[0]
    assert bac(g)[van['id']] == 1  # đầu ống mang thiết bị; không chia ống


def test_do_thi_rong():
    g = mang.tu_hinh_hoc([])
    assert g['nut'] == [] and g['canh'] == [] and g['thanhPhan'] == 0
    assert (g['tach'], g['thietBiRoi'], g['vong']) == (0, 0, 0)
    assert mang.thanh_phan({'nut': [], 'canh': []}) == 0
    assert mang.ty_le_lon_nhat(g) == 0.0
    assert mang.tu_hinh_hoc([thiet_bi('V', 'van', (0, 0, 0))])['thietBiRoi'] == 1


def test_truong_canh_va_noi_suy_z_khi_tach():
    ds = [ong('d', (0, 0, 0), (20, 0, 2), dn=225, tt='dang-lam'), ong('n', (10, 0.2, 1), (10, 10, 1))]
    g = mang.tu_hinh_hoc(ds)
    for c in g['canh']:
        assert c['a'] != c['b'] and c['dai'] > 0
        assert c['trangThai'] in ('dang-lam', 'da-lam')
        assert set(c) == {'id', 'ma', 'a', 'b', 'dn', 'dai', 'zA', 'zB', 'trangThai'}
    d = sorted((c for c in g['canh'] if c['ma'] == 'd'), key=lambda c: c['zA'])
    assert (d[0]['dn'], d[0]['trangThai']) == (225, 'dang-lam')
    assert (d[0]['zA'], d[0]['zB'], d[1]['zA'], d[1]['zB']) == pytest.approx((0, 1, 1, 2), abs=0.02)
    assert d[0]['dai'] + d[1]['dai'] == pytest.approx(math.dist((0, 0, 0), (20, 0, 2)), abs=0.01)
    n = next(c for c in g['canh'] if c['ma'] == 'n')
    assert n['dai'] == ds[1]['dai'] and n['zA'] == n['zB'] == 1


def test_canh_khong_tach_giu_nguyen_dai_va_z():
    ds = [ong('a', (0, 0, 1.25), (12.31, 0, 1.1))]
    c = mang.tu_hinh_hoc(ds)['canh'][0]
    assert (c['dai'], c['zA'], c['zB']) == (ds[0]['dai'], 1.25, 1.1)


def test_vong_bi_bo():
    # ống ngắn 0,5 m: hai đầu rơi cùng một nút (ống khác chạm cả hai) → bỏ, đếm vong
    ds = [ong('dai', (-10, 0, 1), (10, 0, 1)), ong('ngan', (0, 0.2, 1), (0.5, 0.2, 1))]
    g = mang.tu_hinh_hoc(ds)
    assert g['vong'] == 1 and not any(c['ma'] == 'ngan' for c in g['canh'])
    assert all(n['loai'] != 'noi' or bac(g)[n['id']] >= 2 for n in g['nut'])


def test_thanh_phan_va_ty_le_theo_chieu_dai():
    g = {'nut': [{'id': i} for i in range(6)],
         'canh': [{'a': 0, 'b': 1, 'dai': 1.0}, {'a': 1, 'b': 2, 'dai': 1.0}, {'a': 3, 'b': 4, 'dai': 8.0}]}
    assert mang.thanh_phan(g) == 2  # {0,1,2}, {3,4}; nút 5 rời không tính
    assert mang.ty_le_lon_nhat(g) == pytest.approx(0.8)


def test_300_doan_ngau_nhien_duoi_5s():
    rnd = random.Random(7)
    ds = []
    for i in range(300):
        x, y = rnd.uniform(0, 400), rnd.uniform(0, 400)
        a = rnd.uniform(0, 2 * math.pi)
        d = rnd.uniform(3, 40)
        ds.append(ong(f'o{i}', (x, y, 1), (x + d * math.cos(a), y + d * math.sin(a), 1.2)))
    ds += [thiet_bi(f'v{i}', 'van', (rnd.uniform(0, 400), rnd.uniform(0, 400), 1)) for i in range(30)]
    t = time.time()
    g = mang.tu_hinh_hoc(ds)
    assert time.time() - t < 5
    assert g['canh'] and all(c['a'] != c['b'] for c in g['canh'])
    assert g['thanhPhan'] == mang.thanh_phan(g)

def test_thiet_bi_rat_lon_khong_noi_va_khong_gop_ong():
    # nhà trạm bơm 100 × 54 m (kt cạnh > 20 m): ba đầu ống quanh nó không bị hút vào một nút, nó là thiết bị rời
    ds = [ong('a', (-30, 0, 1), (-10, 0, 1)), ong('b', (10, 0, 1), (30, 0, 1)), ong('c', (0, 12, 1), (0, 40, 1)),
          thiet_bi('TB', 'tram-bom', (0, 0, 0), kt=(100.0, 54.0, 35.0))]
    g = mang.tu_hinh_hoc(ds)
    tb = nut_loai(g, 'tram-bom')
    assert len(tb) == 1 and bac(g)[tb[0]['id']] == 0 and g['thietBiRoi'] == 1
    assert len(g['canh']) == 3 and g['thanhPhan'] == 3 and g['tach'] == 0
    assert len(nut_loai(g, 'cuoi')) == 6  # mỗi ống giữ hai đầu riêng

def test_ban_kinh_noi_thiet_bi_toi_da_5m():
    # cửa xả 18 × 5 m (cạnh < 20 m: vẫn nối) — bán kính theo đường chéo là 10,3 m nhưng chỉ nối trong 5 m
    xa = [ong('o', (-30, 7, 1), (30, 7, 1)), thiet_bi('X', 'cua-xa', (0, 0, 0), kt=(18.0, 5.0, 3.0))]
    g = mang.tu_hinh_hoc(xa)
    assert bac(g)[nut_loai(g, 'cua-xa')[0]['id']] == 0 and g['thietBiRoi'] == 1
    gan = [ong('o', (-30, 4.5, 1), (30, 4.5, 1)), thiet_bi('X', 'cua-xa', (0, 0, 0), kt=(18.0, 5.0, 3.0))]
    g = mang.tu_hinh_hoc(gan)
    assert bac(g)[nut_loai(g, 'cua-xa')[0]['id']] == 2 and g['thietBiRoi'] == 0
    # đầu ống cách cửa xả 7 m (> 5 m) không bị ghép vào cửa xả
    dau = [ong('o', (7, 0, 1), (40, 0, 1)), thiet_bi('X', 'cua-xa', (0, 0, 0), kt=(18.0, 5.0, 3.0))]
    assert mang.tu_hinh_hoc(dau)['thietBiRoi'] == 1

def test_thiet_bi_nho_canh_ong_van_noi():
    ds = [ong('o', (0, 0, 1), (30, 0, 1)), thiet_bi('V', 'van', (15, 1.5, 1), kt=(1.5, 1.5, 1.0))]  # bán kính 1,06 + 1
    g = mang.tu_hinh_hoc(ds)
    v = nut_loai(g, 'van')[0]
    assert bac(g)[v['id']] == 2 and g['thietBiRoi'] == 0 and len(g['canh']) == 2

# --- zMat: cao độ mặt đất tại nút (đường IFC → lô → caoDoGoc)
import numpy as np
from shapely.geometry import box as hop

def duong_gia(pts):
    """Mặt đường giả: dải y ∈ [0, 10], z = 2 + 0,01·x; ngoài dải → None."""
    return [2 + 0.01 * x if 0 <= y <= 10 else None for x, y in np.asarray(pts, float).reshape(-1, 2)]

LO = [(hop(0, 20, 50, 60), 2.6), (hop(60, 20, 100, 60), 3.0)]

def test_z_mat_nut_tren_duong():
    assert mang.z_mat([(30, 5)], duong_gia, LO, 2.1) == [pytest.approx(2.3)]

def test_z_mat_nut_trong_lo():
    assert mang.z_mat([(10, 30), (80, 59.9)], duong_gia, LO, 2.1) == [2.6, 3.0]

def test_z_mat_nut_ngoai_duong_va_lo():
    assert mang.z_mat([(55, 40), (10, 200)], duong_gia, LO, 2.1) == [2.1, 2.1]

def test_z_mat_duong_uu_tien_hon_lo_va_khong_co_nguon():
    # lô chồng lên đường: lấy cao độ đường; không có mặt đường, không lô → caoDoGoc
    assert mang.z_mat([(10, 5)], duong_gia, [(hop(0, 0, 50, 60), 9.0)], 2.1) == [pytest.approx(2.1)]
    assert mang.z_mat([(10, 5), (0, 0)], None, [], 2.1) == [2.1, 2.1]
    assert mang.z_mat([], duong_gia, LO, 2.1) == []

def test_gan_z_mat_vao_do_thi():
    ds = [ong('a', (0, 5, 1), (30, 5, 1)), ong('b', (30, 5, 1), (30, 40, 1))]
    g = mang.tu_hinh_hoc(ds)
    mang.gan_z_mat(g, duong_gia, LO, 2.1)
    z = {(n['x'], n['y']): n['zMat'] for n in g['nut']}
    assert z[(0, 5)] == pytest.approx(2.0) and z[(30, 5)] == pytest.approx(2.3) and z[(30, 40)] == 2.6
    assert all(isinstance(n['zMat'], float) for n in g['nut'])
