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
