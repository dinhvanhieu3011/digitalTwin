import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import mat_nuoc
import ho_so
from conftest import local_tinh_tien


def doc(ifc):
    ds, tk = mat_nuoc.doc_mat_nuoc(ifc, local_tinh_tien)
    return {o['ten']: o for o in ds}, tk


def test_hai_doi_tuong_dung_loai(ifc_mat_nuoc):
    ds, tk = doc(ifc_mat_nuoc)
    assert set(ds) == {'Kênh 1', 'Hồ điều hoà số 1'}
    assert ds['Kênh 1']['loai'] == 'kenh' and ds['Hồ điều hoà số 1']['loai'] == 'ho'
    assert tk['tong'] == 2 and tk['theoLoai'] == {'kenh': 1, 'ho': 1}


def test_kenh_dien_tich_chu_vi_cao_do(ifc_mat_nuoc):
    k = doc(ifc_mat_nuoc)[0]['Kênh 1']
    assert k['dienTich'] == pytest.approx(1000, abs=1)
    assert k['chuVi'] == pytest.approx(220, abs=0.5)
    assert k['caoDo'] == pytest.approx(3.0, abs=0.01)  # đỉnh hộp: đáy 1,0 + cao 2,0
    assert k['vt'] == pytest.approx([0, 0, 1.0], abs=0.01)  # tâm hộp bao 2D (hộp tâm đáy ở gốc), z = đáy


def test_ho_dien_tich(ifc_mat_nuoc):
    h = doc(ifc_mat_nuoc)[0]['Hồ điều hoà số 1']
    assert h['dienTich'] == pytest.approx(2000, abs=1)
    assert h['caoDo'] == pytest.approx(3.5, abs=0.01)


def test_vanh_kt_xoay_trang_thai_khoa(ifc_mat_nuoc):
    ds = doc(ifc_mat_nuoc)[0]
    k = ds['Kênh 1']
    assert len(k['vanh']) >= 4
    assert all(len(p) == 2 for p in k['vanh'])
    assert k['kt'] == pytest.approx([100, 10, 2], abs=0.01)
    assert k['xoay'] == 0 and k['trangThai'] == 'da-lam'
    assert k['tenLoai'] == 'Kênh 1' and k['khoaLoai'] == 'mat-nuoc/Kênh 1'
    assert k['khoaLoai'] == mat_nuoc.khoa_mat_nuoc('Kênh 1') == ho_so.khoa_loai('mat-nuoc', 'Kênh 1')
    assert k['lop'] == 'IfcBuildingElementProxy' and k['ma']


def test_mot_phan_khong_co_vanh_phu(ifc_mat_nuoc):
    assert all('vanhPhu' not in o for o in doc(ifc_mat_nuoc)[0].values())


def test_nhieu_phan_so_do_theo_ca_phan_tu(ifc_mat_nuoc_hai_phan):
    """Kênh hai phần rời: diện tích / chu vi = tổng các phần; kt, vt theo hộp bao hợp; vanh = phần lớn, vanhPhu = phần còn lại."""
    k = doc(ifc_mat_nuoc_hai_phan)[0]['Kênh 8']
    assert k['dienTich'] == pytest.approx(1000 + 200, abs=1)
    assert k['chuVi'] == pytest.approx(220 + 60, abs=0.5)
    assert k['kt'] == pytest.approx([160, 40, 2], abs=0.01)  # x 0..160, y −5..35
    assert k['vt'] == pytest.approx([80, 15, 1.0], abs=0.01)
    xs = [p[0] for p in k['vanh']]
    assert min(xs) == pytest.approx(0, abs=0.01) and max(xs) == pytest.approx(100, abs=0.01)
    assert len(k['vanhPhu']) == 1
    xp = [p[0] for p in k['vanhPhu'][0]]
    yp = [p[1] for p in k['vanhPhu'][0]]
    assert (min(xp), max(xp), min(yp), max(yp)) == pytest.approx((140, 160, 25, 35), abs=0.01)


def test_kt_theo_he_luoi_ifc_khong_theo_he_cuc_bo(ifc_mat_nuoc):
    """`local` xoay 90° (như góc hội tụ, phóng đại): vanh / vt theo hệ cục bộ, kt vẫn theo hệ lưới IFC (khớp hộp bao GLB BIM)."""
    def xoay(e, n):
        x, y = local_tinh_tien(e, n)
        return -y, x
    k = {o['ten']: o for o in mat_nuoc.doc_mat_nuoc(ifc_mat_nuoc, xoay)[0]}['Kênh 1']
    assert k['kt'] == pytest.approx([100, 10, 2], abs=0.01)
    xs, ys = [p[0] for p in k['vanh']], [p[1] for p in k['vanh']]
    assert max(xs) - min(xs) == pytest.approx(10, abs=0.01) and max(ys) - min(ys) == pytest.approx(100, abs=0.01)


def test_dich_vanh_ca_vanh_phu():
    ds = [{'vanh': [[0, 0], [1, 0], [1, 1]], 'vanhPhu': [[[5, 5], [6, 5], [6, 6]]]}, {'vanh': [[0, 0], [1, 0], [1, 1]]}]
    mat_nuoc.dich_vanh(ds, 10, -2)
    assert ds[0]['vanh'][1] == [11, -2] and ds[0]['vanhPhu'][0][2] == [16, 4]
    assert 'vanhPhu' not in ds[1]


def test_thong_so_chat_lieu_nuoc(ifc_mat_nuoc):
    for o in doc(ifc_mat_nuoc)[0].values():
        assert o['thongSo']['chatLieu'] == ['Water']


@pytest.mark.parametrize('ten,loai', [('Kênh 3:Kênh 3:1', 'kenh'), ('Hồ điều hoà số 2:x:2', 'ho'), ('Trạm bơm số 3:x:3', 'tram-bom'), ('Bờ kè:x:4', 'khac')])
def test_loai_theo_tien_to(ten, loai):
    assert mat_nuoc.phan_loai(ten) == loai


def test_nhan_du_phong_khi_opencascade_hong(ifc_mat_nuoc, monkeypatch):
    """opencascade hỏng (như `Kênh 3B3` thật) → thử cgal: đối tượng vẫn có, diện tích đúng, ghi cảnh báo."""
    goc = mat_nuoc.ifcopenshell.geom.create_shape
    goi = []

    def gia(st, el, *a, geometry_library='opencascade', **k):
        goi.append(geometry_library)
        if geometry_library == 'opencascade':
            raise RuntimeError('Failed to process shape')
        return goc(st, el, *a, geometry_library=geometry_library, **k)

    monkeypatch.setattr(mat_nuoc.ifcopenshell.geom, 'create_shape', gia)
    ds, tk = mat_nuoc.doc_mat_nuoc(ifc_mat_nuoc, local_tinh_tien)
    assert len(ds) == 2 and tk['boQua'] == 0
    assert {o['ten']: o['dienTich'] for o in ds}['Kênh 1'] == pytest.approx(1000, abs=1)
    assert len(tk['canhBao']) == 2 and all('cgal' in c for c in tk['canhBao'])
    assert goi == ['opencascade', 'cgal'] * 2


def test_het_nhan_thi_bo_qua_va_canh_bao(ifc_mat_nuoc, monkeypatch):
    def hong(*a, **k):
        raise RuntimeError('hỏng')

    monkeypatch.setattr(mat_nuoc.ifcopenshell.geom, 'create_shape', hong)
    ds, tk = mat_nuoc.doc_mat_nuoc(ifc_mat_nuoc, local_tinh_tien)
    assert ds == [] and tk['boQua'] == 2 and len(tk['canhBao']) == 2
