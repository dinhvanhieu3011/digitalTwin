import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import ha_tang
import ho_so
from conftest import local_tinh_tien


@pytest.mark.parametrize('vao, ra', [
    ('HG 1000x1000, D300- LOẠI 2:PH_TNM_1831947', 'HG 1000x1000, D300'),
    ('HG_Tee_ 1000x1000 LOẠI 2  - Copy', 'HG_Tee_ 1000x1000'),
    ('HG 1000x1000, D300- LOẠI 2_1_Đầu_rfa', 'HG 1000x1000, D300'),
    ('HoGaThuTham_TNM_D1000_Loai3A', 'HoGaThuTham_TNM_D1000'),
    ('HG_D400_Loai5-A', 'HG_D400'),
    ('HoGaTham_TNM_D1000_Loai1', 'HoGaTham_TNM_D1000'),
    ('Cot2Den', 'Cot2Den'),
    ('VanXaKhi:DN200', 'VanXaKhi:DN200'),
])
def test_chuan_ten_loai(vao, ra):
    assert ho_so.chuan_ten_loai(vao) == ra


def test_chuan_ten_loai_giu_phan_biet():
    assert ho_so.chuan_ten_loai('HoGaTham_TNM_D1000_Loai1') != ho_so.chuan_ten_loai('HoGaTham_TNM_D600_Loai1')
    assert ho_so.chuan_ten_loai('HG_GOC_ 1000x1000 LOẠI 2') != ho_so.chuan_ten_loai('HG_Tee_ 1000x1000 LOẠI 2')


def test_khoa_loai():
    assert ho_so.khoa_loai('chieu-sang', 'Cot2Den') == 'chieu-sang/Cot2Den'


def test_thong_so_van(ifc_mau):
    ds, _ = ha_tang.doc_doi_tuong(ifc_mau, 'cap-nuoc', local_tinh_tien)
    van = next(o for o in ds if o['tenLoai'] == 'Van cổng D250')
    ts = van['thongSo']
    assert ts['hangSX'] == 'Herz Valves UK Ltd'
    assert ts['namSX'] == '2015'
    assert ts['chatLieu'] == ['55555555', '777777']
    assert 'Please record' not in str(ts['pset'])
    assert all('id' not in p for p in ts['pset'].values())
    assert ts['pset']['Pset_ManufacturerTypeInformation']['Manufacturer'] == 'Herz Valves UK Ltd'


def test_doc_doi_tuong_co_khoa_loai(ifc_mau):
    ds, _ = ha_tang.doc_doi_tuong(ifc_mau, 'cap-nuoc', local_tinh_tien)
    assert ds
    for o in ds:
        assert o['khoaLoai'].startswith('cap-nuoc/')
        assert isinstance(o['thongSo'], dict)
