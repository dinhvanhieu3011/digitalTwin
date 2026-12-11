import json
import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import hieu_chinh


def _ds():
    return [
        {'ma': 'o', 'loai': 'ong', 'truc': [[1.0, 2.0, 3.0], [11.0, 2.0, 3.5]], 'banKinh': 0.1, 'dai': 10.01, 'caoDoDay': 2.9},
        {'ma': 'v', 'loai': 'van', 'vt': [5.0, 6.0, 1.0], 'kt': [0.5, 0.6, 0.8], 'xoay': 0.3},
    ]


def test_dich_truc_va_vt_dung_dx_dy():
    ds = _ds()
    hieu_chinh.dich(ds, 15.5, -203.0)
    assert ds[0]['truc'] == [[16.5, -201.0, 3.0], [26.5, -201.0, 3.5]]
    assert ds[1]['vt'] == [20.5, -197.0, 1.0]


def test_dich_khong_doi_z_kt_xoay_dai_ban_kinh():
    ds = _ds()
    hieu_chinh.dich(ds, 15.5, -203.0)
    assert (ds[0]['banKinh'], ds[0]['dai'], ds[0]['caoDoDay']) == (0.1, 10.01, 2.9)
    assert (ds[1]['kt'], ds[1]['xoay']) == ([0.5, 0.6, 0.8], 0.3)


def test_lay_bo_mon_vang_khong_dich(tmp_path):
    bang = hieu_chinh.doc(str(tmp_path / 'khong-co.json'))  # thiếu file → rỗng
    assert bang == {}
    assert hieu_chinh.lay(bang, 'cap-nuoc') is None
    p = tmp_path / 'hc.json'
    p.write_text(json.dumps({'cap-nuoc': {'dx': 15.5, 'dy': -203.0, 'ghiChu': 'x'}}), encoding='utf-8')
    bang = hieu_chinh.doc(str(p))
    assert hieu_chinh.lay(bang, 'cap-nuoc') == {'dx': 15.5, 'dy': -203.0}
    assert hieu_chinh.lay(bang, 'thoat-mua') is None


def test_file_sai_dinh_dang_bao_loi_ro_ten_file(tmp_path):
    p = tmp_path / 'hc.json'
    p.write_text(json.dumps({'cap-nuoc': {'dx': 'mười', 'dy': 1.0}}), encoding='utf-8')
    with pytest.raises(ValueError, match='hc.json') as e:
        hieu_chinh.doc(str(p))
    assert 'cap-nuoc' in str(e.value) and 'dx' in str(e.value)
    p.write_text('{khong phai json', encoding='utf-8')
    with pytest.raises(ValueError, match='hc.json'):
        hieu_chinh.doc(str(p))
    p.write_text(json.dumps({'cap-nuoc': {'dx': 1.0}}), encoding='utf-8')  # thiếu dy
    with pytest.raises(ValueError, match='dy'):
        hieu_chinh.doc(str(p))
