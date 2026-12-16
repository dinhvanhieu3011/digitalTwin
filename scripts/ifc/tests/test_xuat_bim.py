import json
import os
import re
import struct
import sys

import numpy as np
import pytest
import ifcopenshell
import ifcopenshell.geom

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import xuat_bim

def _van(f):
    return next(e for e in f.by_type('IfcValve'))

def _mo(duong_dan):
    return ifcopenshell.open(duong_dan), ifcopenshell.geom.settings()

def test_ten_tep():
    t = xuat_bim.ten_tep('cap-nuoc/Van cổng D250')
    assert re.fullmatch(r'cap-nuoc--van-cong-d250-[0-9a-f]{8}\.glb', t)
    assert xuat_bim.ten_tep('cap-nuoc/Van cổng D250') == t
    assert xuat_bim.ten_tep('tai-su-dung/Van cổng D250') != t
    assert len(xuat_bim.ten_tep('cap-nuoc/' + 'Đ' * 300)) <= 100

def test_luoi_phan_toa_do_cuc_bo(ifc_mau):
    f, st = _mo(ifc_mau)
    phan = xuat_bim.luoi_phan(st, _van(f))
    assert len(phan) >= 1
    v = np.vstack([p['dinh'] for p in phan])
    # hộp 550 x 560 x 790 mm, không xoay 30° (placement không áp), đơn vị mét
    assert np.ptp(v[:, 0]) == pytest.approx(0.55, abs=1e-6)
    assert np.ptp(v[:, 1]) == pytest.approx(0.56, abs=1e-6)
    assert np.ptp(v[:, 2]) == pytest.approx(0.79, abs=1e-6)
    assert all(p['tamGiac'].shape[1] == 3 and len(p['mau']) == 4 for p in phan)
    assert phan[0]['ten'].startswith('Phần ') or phan[0]['ten']

def test_ve_goc(ifc_mau):
    f, st = _mo(ifc_mau)
    g = xuat_bim.ve_goc(xuat_bim.luoi_phan(st, _van(f)))
    v = np.vstack([p['dinh'] for p in g])
    assert v[:, 1].min() == pytest.approx(0, abs=1e-6)
    assert v[:, 1].max() == pytest.approx(0.79, abs=1e-6)
    assert (v[:, 0].min() + v[:, 0].max()) / 2 == pytest.approx(0, abs=1e-6)
    assert (v[:, 2].min() + v[:, 2].max()) / 2 == pytest.approx(0, abs=1e-6)

def test_ghi_glb(ifc_mau, tmp_path):
    f, st = _mo(ifc_mau)
    g = xuat_bim.ve_goc(xuat_bim.luoi_phan(st, _van(f)))
    ra = str(tmp_path / 'van.glb')
    xuat_bim.ghi_glb(g, ra, 'cap-nuoc/Van cổng D250')
    b = open(ra, 'rb').read()
    assert b[:4] == b'glTF'
    ma, ver, dai = struct.unpack('<4sII', b[:12])
    assert ver == 2 and dai == len(b)
    n = struct.unpack('<I', b[12:16])[0]
    assert b[16:20] == b'JSON'
    j = json.loads(b[20:20 + n].decode('utf-8'))
    assert len(j['meshes']) == len(g)
    nut_goc = j['nodes'][j['scenes'][0]['nodes'][0]]
    assert nut_goc['name'] == 'cap-nuoc/Van cổng D250'
    assert len(nut_goc['children']) == len(g)
    assert j['asset']['version'] == '2.0'
    assert j['materials'][0]['pbrMetallicRoughness']['roughnessFactor'] == 0.7

def test_ghi_glb_trong_suot(tmp_path):
    p = {'ten': 'Kính', 'mau': (0.5, 0.6, 0.7, 0.4), 'dinh': np.array([[0, 0, 0], [1, 0, 0], [0, 1, 0]], float),
         'tamGiac': np.array([[0, 1, 2]])}
    ra = str(tmp_path / 'k.glb')
    xuat_bim.ghi_glb([p], ra, 'k')
    b = open(ra, 'rb').read()
    j = json.loads(b[20:20 + struct.unpack('<I', b[12:16])[0]].decode('utf-8'))
    assert j['materials'][0]['alphaMode'] == 'BLEND'

def test_chon_dai_dien():
    dem = {'a': 10, 'b': 500, 'c': 400_000, 'd': 300}
    assert xuat_bim.chon_dai_dien(['a', 'b', 'c', 'd'], dem.get) == 'b'
    assert xuat_bim.chon_dai_dien(['a', 'c'], dem.get) == 'a'

def test_xuat_mat_nuoc_cgal(ifc_mat_nuoc, tmp_path):
    ra = str(tmp_path / 'bim')
    kq = xuat_bim.xuat_mat_nuoc(ifc_mat_nuoc, ra)
    assert set(kq['loai']) == {'mat-nuoc/Kênh 1', 'mat-nuoc/Hồ điều hoà số 1'}
    m = kq['loai']['mat-nuoc/Kênh 1']
    assert m['kt'] == pytest.approx([100, 2, 10], abs=1e-3)  # x, cao, sâu (glTF)
    assert os.path.exists(os.path.join(ra, m['tep']))

def test_xuat_bo_mon_ifc_mau(ifc_mau, tmp_path):
    ra = str(tmp_path / 'bim')
    kq = xuat_bim.xuat_bo_mon('cap-nuoc', ifc_mau, ra)
    assert 'cap-nuoc/Van cổng D250' in kq['loai']
    m = kq['loai']['cap-nuoc/Van cổng D250']
    assert m['soPhanTu'] == 1 and m['tamGiac'] == 12 and m['kt'][1] == pytest.approx(0.79, abs=1e-3)
    assert 'cap-nuoc/HoGaTham_TNM_D1000' in kq['loai']  # proxy 'khac' vẫn là loại điểm
    assert not any(k.startswith('cap-nuoc/HDPE') or 'Elbow' in k for k in kq['loai'])  # ống, co bỏ
    assert kq['loi'] == []

def _doc_glb(duong_dan):
    b = open(duong_dan, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n].decode('utf-8'))
    mn = np.min([a['min'] for a in j['accessors'] if 'min' in a], axis=0)
    mx = np.max([a['max'] for a in j['accessors'] if 'max' in a], axis=0)
    return j, mn, mx

def test_la_cong_phan_tu():
    assert xuat_bim.la_cong_phan_tu('cong', 'CongNgang_So11')
    assert xuat_bim.la_cong_phan_tu('cong', 'Than_Cong_3000x3000')
    assert not xuat_bim.la_cong_phan_tu('cong', 'Cong:D1000')
    assert not xuat_bim.la_cong_phan_tu('cong', 'CONG_D600:Cong_D600')
    assert not xuat_bim.la_cong_phan_tu('ong', 'CongNgang_So11')

def test_xuat_phan_tu_cong(ifc_mau_nhieu_phan, tmp_path):
    """Mỗi cống không có DN một GLB hình IFC thật; gốc = tâm đáy hộp bao trong toạ độ cục bộ (+ hiệu chỉnh), trục glTF (x, z, −y)."""
    from conftest import local_tinh_tien
    ra = str(tmp_path / 'bim')
    f = ifcopenshell.open(ifc_mau_nhieu_phan)
    gid = {e.Name.split(':')[0]: e.GlobalId for e in f.by_type('IfcBuildingElementProxy')}
    kq = xuat_bim.xuat_phan_tu_cong('thoat-mua', ifc_mau_nhieu_phan, ra, local_tinh_tien)
    assert set(kq['phanTu']) == {'ifc:' + gid['CongNgang_So99'], 'ifc:' + gid['CongNgang_So98']}  # Cong:D1000 có DN → giữ trụ
    assert kq['loi'] == []
    m = kq['phanTu']['ifc:' + gid['CongNgang_So99']]
    # chữ L: khúc A x 0..5, y 0..0,4; khúc B x 4,6..5, y 0,2..5,2; z 0,5..0,9
    assert m['goc'] == pytest.approx([2.5, 2.6, 0.5], abs=1e-3)
    assert m['kt'] == pytest.approx([5.0, 0.4, 5.2], abs=1e-3)  # glTF: x, cao, sâu
    assert m['boMon'] == 'thoat-mua' and m['nguon'] == 'nhieu-phan.ifc' and m['boPhan']
    assert re.fullmatch(r'thoat-mua--congngang-so99-[a-z0-9-]+\.glb', m['tep'])
    j, mn, mx = _doc_glb(os.path.join(ra, 'phan-tu', m['tep']))
    assert mn == pytest.approx([-2.5, 0, -2.6], abs=1e-3) and mx == pytest.approx([2.5, 0.4, 2.6], abs=1e-3)
    # khúc B (Bắc) nằm ở z glTF âm: điểm (4,8; 5,2) cục bộ → (2,3; −2,6)
    # hiệu chỉnh toạ độ dịch gốc
    kq2 = xuat_bim.xuat_phan_tu_cong('thoat-mua', ifc_mau_nhieu_phan, str(tmp_path / 'b2'), local_tinh_tien, hc={'dx': 10, 'dy': -3})
    assert kq2['phanTu']['ifc:' + gid['CongNgang_So99']]['goc'] == pytest.approx([12.5, -0.4, 0.5], abs=1e-3)

def test_gop_danh_muc_phan_tu():
    cu = {'loai': {'thoat-mua/A': {'tep': 'a'}}, 'loi': [],
          'phanTu': {'ifc:X': {'boMon': 'thoat-mua', 'tep': 'x'}, 'ifc:Y': {'boMon': 'thoat-thai', 'tep': 'y'}}}
    moi = {'loai': {}, 'loi': [], 'phanTu': {'ifc:Z': {'boMon': 'thoat-mua', 'tep': 'z'}}}
    dm = xuat_bim.gop_danh_muc(cu, moi, ['thoat-mua'], '2026-12-16', chi_phan_tu=True)
    assert dm['loai'] == cu['loai'], 'chỉ xuất phần tử: giữ danh mục loại cũ'
    assert set(dm['phanTu']) == {'ifc:Y', 'ifc:Z'}
    dm2 = xuat_bim.gop_danh_muc(cu, {'loai': {}, 'loi': []}, ['cap-nuoc'], '2026-12-16')
    assert set(dm2['phanTu']) == {'ifc:X', 'ifc:Y'}

def test_bang_khop():
    pt = {'ifc:A': {'goc': [10, 20, 0], 'kt': [4, 1, 2]}, 'ifc:B': {'goc': [0, 0, 0], 'kt': [1, 1, 1]}}
    ds = [{'ma': 'A#1', 'tenLoai': 'CongNgang_So1', 'truc': [[9, 20, 0], [11, 20, 0]]},
          {'ma': 'A#2', 'tenLoai': 'CongNgang_So1', 'truc': [[12, 19, 0], [14, 19, 0]]},  # trung điểm (13, 19): ra ngoài hộp 1 m theo x
          {'ma': 'A#3', 'tenLoai': 'CongNgang_So1', 'truc': [[10, 20, 3], [10, 20, 3]]},  # trung điểm trên đỉnh hộp (cao 1) 2 m
          {'ma': 'C', 'vt': [0, 0, 0]}]
    a, b = xuat_bim.bang_khop(pt, ds)
    assert a['k'] == 'ifc:A' and a['soDoan'] == 3 and a['tenLoai'] == 'CongNgang_So1'
    assert a['lechTam'] == pytest.approx(np.hypot(1.5, 0.5), abs=1e-3)  # hộp bao đỉnh trục x 9..14, y 19..20 → tâm (11,5; 19,5)
    assert a['lechTruc'] == pytest.approx(2.0, abs=1e-3)
    assert b['soDoan'] == 0 and b['lechTam'] is None
