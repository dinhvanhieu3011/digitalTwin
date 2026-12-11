import os
import sys
from collections import Counter

import pytest
import ifcopenshell

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import ha_tang
import mang
from conftest import GOC_E, GOC_N, _khung, _hop_gop, _them_mapped, _them_ong, _vi_tri, local_tinh_tien


@pytest.fixture
def ifc_te(tmp_path):
    """Co chữ T (3 cổng) tại x = 10 m; ống A, B, C đi ra ba nhánh; nhánh Đông có van rồi ống D.

        A ──(W)  T  (E)── B ──[van]── D        C đi lên phía Bắc từ cổng N của T
    Cổng nối: A.1–T.W, B.0–T.E, C.0–T.N, B.1–van.0, D.0–van.1. Đầu hở: A.0, C.1, D.1."""
    f, ctx = _khung()
    e0, n0, z = GOC_E * 1000, GOC_N * 1000, 1000.0
    ten = 'Pipe Types:HDPE_DN100:1'
    a, pa = _them_ong(f, ctx, ten, (e0, n0, z), (1, 0, 0), 9800, 50.0)
    b, pb = _them_ong(f, ctx, ten, (e0 + 10200, n0, z), (1, 0, 0), 4800, 50.0)
    c, pc = _them_ong(f, ctx, ten, (e0 + 10000, n0 + 200, z), (0, 1, 0), 6000, 50.0)
    d, pd = _them_ong(f, ctx, ten, (e0 + 15200, n0, z), (1, 0, 0), 5000, 50.0)
    te = _them_mapped(f, 'IfcPipeFitting', 'Te_HDPE:Standard:2', _hop_gop(f, ctx, 300, 300, 300), (e0 + 10000, n0, z - 150))
    van = _them_mapped(f, 'IfcValve', 'Van cổng D100:100mm:3', _hop_gop(f, ctx, 200, 200, 200), (e0 + 15100, n0, z - 100))

    def cong(chu, o):
        p = f.create_entity('IfcDistributionPort', GlobalId=ifcopenshell.guid.new(), Name='P', ObjectPlacement=_vi_tri(f, o))
        f.create_entity('IfcRelNests', GlobalId=ifcopenshell.guid.new(), RelatingObject=chu, RelatedObjects=[p])
        return p

    tw, te_e, tn = cong(te, (e0 + 9800, n0, z)), cong(te, (e0 + 10200, n0, z)), cong(te, (e0 + 10000, n0 + 200, z))
    v0, v1 = cong(van, (e0 + 15000, n0, z)), cong(van, (e0 + 15200, n0, z))
    for p, q in ((pa[1], tw), (pb[0], te_e), (pc[0], tn), (pb[1], v0), (pd[0], v1)):
        f.create_entity('IfcRelConnectsPorts', GlobalId=ifcopenshell.guid.new(), RelatingPort=p, RelatedPort=q)
    duong_dan = str(tmp_path / 'te.ifc')
    f.write(duong_dan)
    return duong_dan


def _bac(g):
    b = Counter()
    for c in g['canh']:
        b[c['a']] += 1
        b[c['b']] += 1
    return b


def _tu_cong(ifc):
    ds, _ = ha_tang.doc_doi_tuong(ifc, 'cap-nuoc', local_tinh_tien)
    for o in ds:
        o['trangThai'] = 'da-lam'
    return ds, mang.tu_cong(ifcopenshell.open(ifc), ds, local_tinh_tien)


def test_tu_cong_ba_ong_qua_te(ifc_te):
    ds, g = _tu_cong(ifc_te)
    assert g['nguon'] == 'cong' and g['ghep'] == 0
    bac = _bac(g)
    # A, B, C nối vào T; D nối qua van: bốn ống (van chia nhánh Đông làm hai ống) và 5 nút
    assert len(g['canh']) == 4 and len(g['nut']) == 5
    noi = [n for n in g['nut'] if n['loai'] == 'noi']
    assert len(noi) == 1 and bac[noi[0]['id']] == 3
    assert (noi[0]['x'], noi[0]['y'], noi[0]['z']) == pytest.approx((10.0, 0.0667, 1.0), abs=1e-3)  # trọng tâm ba cổng của co
    van = [n for n in g['nut'] if n['loai'] == 'van']
    assert len(van) == 1 and bac[van[0]['id']] == 2
    assert van[0]['ma'] == next(o['ma'] for o in ds if o['loai'] == 'van')
    assert sorted(n['loai'] for n in g['nut']) == ['cuoi', 'cuoi', 'cuoi', 'noi', 'van']
    assert all(n['ma'] is None for n in g['nut'] if n['loai'] in ('noi', 'cuoi'))
    assert g['thanhPhan'] == 1 == mang.thanh_phan(g)


def test_canh_co_dn_dai_z(ifc_te):
    ds, g = _tu_cong(ifc_te)
    ong = {o['ma']: o for o in ds if o['loai'] == 'ong'}
    assert {c['ma'] for c in g['canh']} == set(ong)
    for c in g['canh']:
        o = ong[c['ma']]
        assert c['a'] != c['b']
        assert c['dn'] == o['dn'] == 100
        assert c['dai'] == o['dai']
        assert (c['zA'], c['zB']) == (o['truc'][0][2], o['truc'][1][2])
        assert c['trangThai'] == 'da-lam'
    assert sorted(c['id'] for c in g['canh']) == [0, 1, 2, 3]
    assert sorted(n['id'] for n in g['nut']) == [0, 1, 2, 3, 4]


def test_tu_cong_khong_co_cong_noi_thi_moi_ong_roi_nhau(ifc_te):
    # bỏ hết quan hệ nối: mỗi ống một thành phần với hai đầu 'cuoi'; van là nút lẻ; co không có nút
    f = ifcopenshell.open(ifc_te)
    for rel in f.by_type('IfcRelConnectsPorts'):
        f.remove(rel)
    ds, _ = ha_tang.doc_doi_tuong(ifc_te, 'cap-nuoc', local_tinh_tien)
    g = mang.tu_cong(f, ds, local_tinh_tien)
    assert len(g['canh']) == 4
    assert Counter(n['loai'] for n in g['nut']) == {'cuoi': 8, 'van': 1}
    assert g['thanhPhan'] == 5 == mang.thanh_phan(g)


# ---------------------------------------------------------------- hình học

def _cong(ma, a, b, **kw):
    return {'ma': ma, 'loai': 'cong', 'dn': 600, 'truc': [list(a), list(b)], 'dai': round(((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2) ** 0.5, 3),
            'trangThai': 'da-lam', **kw}


def _ho_ga(ma, vt, kt=(1.0, 1.0, 1.0)):
    return {'ma': ma, 'loai': 'ho-ga', 'vt': list(vt), 'kt': list(kt), 'xoay': 0.0, 'trangThai': 'da-lam'}


def test_tu_hinh_hoc_ghep_trong_nguong():
    # hai cống có đầu cách nhau 0,3 m; hố ga (tâm cao 0,5 m trên vt) cách đầu cống 1 là 0,4 m
    ds = [_cong('c1', (0, 0, 0), (10, 0, 0)), _cong('c2', (10.3, 0, 0), (20, 0, 0)), _ho_ga('h', (9.6, 0, -0.5))]
    g = mang.tu_hinh_hoc(ds)
    assert g['nguon'] == 'hinh-hoc' and g['ngoGhep'] == 0.5
    assert g['thanhPhan'] == 1 == mang.thanh_phan(g)
    assert g['ghep'] == 2
    assert len(g['canh']) == 2 and len(g['nut']) == 3
    ga = [n for n in g['nut'] if n['loai'] == 'ho-ga']
    assert len(ga) == 1 and ga[0]['ma'] == 'h'
    assert _bac(g)[ga[0]['id']] == 2
    assert sorted(n['loai'] for n in g['nut']) == ['cuoi', 'cuoi', 'ho-ga']


def test_tu_hinh_hoc_khong_ghep_ngoai_nguong():
    ds = [_cong('c1', (0, 0, 0), (10, 0, 0)), _cong('c2', (10.6, 0, 0), (20, 0, 0))]
    g = mang.tu_hinh_hoc(ds)
    assert g['thanhPhan'] == 2 and g['ghep'] == 0 and len(g['nut']) == 4
    assert mang.thanh_phan(mang.tu_hinh_hoc(ds, ngo_ghep=1.0)) == 1  # tăng ngưỡng thì ghép


def test_tu_hinh_hoc_tinh_theo_3d():
    ds = [_cong('c1', (0, 0, 0), (10, 0, 0)), _cong('c2', (10.0, 0, 0.6), (20, 0, 0.6))]  # chồng lên nhau 0,6 m
    assert mang.tu_hinh_hoc(ds)['thanhPhan'] == 2


def test_tu_hinh_hoc_hai_dau_cung_ong_khong_tu_ghep():
    # cống ngắn 0,3 m: hai đầu gần nhau hơn ngưỡng nhưng vẫn là hai nút, cạnh a != b
    ds = [_cong('c', (0, 0, 0), (0.3, 0, 0))]
    g = mang.tu_hinh_hoc(ds)
    assert len(g['nut']) == 2 and g['canh'][0]['a'] != g['canh'][0]['b'] and g['ghep'] == 0


def test_tu_hinh_hoc_nut_noi_va_canh():
    ds = [_cong('a', (0, 0, 1), (10, 0, 1.2)), _cong('b', (10, 0.2, 1.2), (10, 10, 1.0)), _cong('c', (10.2, 0, 1.2), (20, 0, 1.4))]
    g = mang.tu_hinh_hoc(ds)
    noi = [n for n in g['nut'] if n['loai'] == 'noi']
    assert len(noi) == 1 and _bac(g)[noi[0]['id']] == 3
    assert g['ghep'] == 2 and g['thanhPhan'] == 1
    ca = next(c for c in g['canh'] if c['ma'] == 'a')
    assert (ca['dn'], ca['dai'], ca['zA'], ca['zB'], ca['trangThai']) == (600, 10.002, 1, 1.2, 'da-lam')


def test_tu_hinh_hoc_bo_qua_co_va_diem_khac():
    ds = [_cong('c', (0, 0, 0), (10, 0, 0)), {'ma': 'k', 'loai': 'co', 'truc': [[10, 0, 0], [10, 1, 0]], 'trangThai': 'da-lam'},
          {'ma': 'x', 'loai': 'khac', 'vt': [10, 0, 0], 'kt': [1, 1, 1], 'xoay': 0, 'trangThai': 'da-lam'}]
    g = mang.tu_hinh_hoc(ds)
    assert len(g['canh']) == 1 and len(g['nut']) == 2


def test_thanh_phan_do_thi_rong():
    assert mang.thanh_phan({'nut': [], 'canh': []}) == 0
    g = mang.tu_hinh_hoc([])
    assert g['thanhPhan'] == 0 and g['nut'] == [] and g['canh'] == []
    assert mang.ty_le_lon_nhat(g) == 0.0


def test_thanh_phan_dem_nut_roi():
    g = {'nut': [{'id': i} for i in range(5)], 'canh': [{'a': 0, 'b': 1}, {'a': 1, 'b': 2}]}
    assert mang.thanh_phan(g) == 3  # {0,1,2}, {3}, {4}
    assert mang.ty_le_lon_nhat(g) == 1.0
