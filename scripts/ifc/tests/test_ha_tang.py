import math
import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import ha_tang
from conftest import local_tinh_tien

KHOA_TRUC = {'ma', 'lop', 'loai', 'tenLoai', 'dn', 'vatLieu', 'truc', 'banKinh', 'dai', 'caoDoDay', 'khoaLoai', 'thongSo'}
KHOA_DIEM = {'ma', 'lop', 'loai', 'tenLoai', 'dn', 'vatLieu', 'vt', 'kt', 'xoay', 'khoaLoai', 'thongSo'}


def _doc(ifc):
    return ha_tang.doc_doi_tuong(ifc, 'cap-nuoc', local_tinh_tien)


def _theo_ten(ds, ten):
    kq = [o for o in ds if o['tenLoai'] == ten]
    assert len(kq) == 1, (ten, [o['tenLoai'] for o in ds])
    return kq[0]


def test_phan_loai_bang():
    bang = [
        ('cap-nuoc', 'IfcPipeSegment', 'Pipe Types:HDPE_DN225:1', 'ong'),
        ('dien-ha-the', 'IfcCableCarrierFitting', 'M_Conduit Elbow:Standard:2', 'co'),
        ('cap-nuoc', 'IfcPipeFitting', 'DSC_uPVC_Elbow_TienPhong:Standard:3', 'co'),
        ('thong-tin', 'IfcCableCarrierSegment', 'Conduit with Fittings:RNC:4', 'ong-luon'),
        ('tai-su-dung', 'IfcValve', 'HopVoiTuoiCay:DN200:5', 'hop-tuoi'),
        ('cap-nuoc', 'IfcValve', 'Van cổng D250:250mm:6', 'van'),
        ('thoat-mua', 'IfcBuildingElementProxy', 'Cong:D1000:7', 'cong'),
        ('thoat-mua', 'IfcBuildingElementProxy', 'Than_Cong_30:Than_Cong_30:8', 'cong'),
        ('thoat-mua', 'IfcBuildingElementProxy', 'HoGaTham_TNM_D1000_Loai1:x:9', 'ho-ga'),
        ('thoat-mua', 'IfcBuildingElementProxy', 'CuaXa_D1000:CuaXa_D1000:10', 'cua-xa'),
        ('thoat-thai', 'IfcBuildingElementProxy', 'HG_D400_Loai1:HG_D400_Loai1:11', 'ho-ga'),
        ('thoat-thai', 'IfcBuildingElementProxy', 'Ong_HDPE:D400:12', 'cong'),
        ('thoat-thai', 'IfcBuildingElementProxy', 'TB1_2:TB1_2:13', 'tram-bom'),
        ('cap-nuoc', 'IfcBuildingElementProxy', 'HongCuuHoa:HongCuuHoa:14', 'tru-cuu-hoa'),
        ('cap-nuoc', 'IfcBuildingElementProxy', 'VanXaCan:VanXaCan:15', 'van'),
        ('tai-su-dung', 'IfcBuildingElementProxy', 'TRẠM BƠM NƯỚC CẤP:x:16', 'tram-bom'),
        ('dien-trung-the', 'IfcBuildingElementProxy', 'RMU:RMU:17', 'rmu'),
        ('dien-ha-the', 'IfcBuildingElementProxy', 'TBA:TBA:18', 'tba'),
        ('dien-ha-the', 'IfcBuildingElementProxy', 'TuDien:TuDien:19', 'tu-dien'),
        ('dien-ha-the', 'IfcBuildingElementProxy', 'DSC_End Feed Unit_R19:1250A:20', 'tu-dien'),
        ('dien-trung-the', 'IfcBuildingElementProxy', 'Cot2_Loai2:Cot2_Loai2:21', 'cot'),
        ('chieu-sang', 'IfcLightFixture', 'CotDen:CotDen:22', 'den'),
        ('thong-tin', 'IfcBuildingElementProxy', 'HoGa_TTLL:HoGa_TTLL:23', 'ho-ga'),
        ('cay-xanh', 'IfcBuildingElementProxy', 'Thảm cỏ trồng tập trung GD5:x:24', None),
        ('cay-xanh', 'IfcGeographicElement', 'LVF-PL-043:LVF-PL-043:25', 'bui'),
        ('cay-xanh', 'IfcBuildingElementProxy', 'Cây xanh vỉa hè:x:26', 'cay'),
        ('cap-nuoc', 'IfcBuildingElementProxy', 'Gì đó lạ:x:27', 'khac'),
        ('thoat-mua', 'IfcBuildingElementProxy', 'hogatham_tnm:x:28', 'ho-ga'),
    ]
    for bo_mon, lop, ten, mong_doi in bang:
        assert ha_tang.phan_loai(bo_mon, lop, ten) == mong_doi, (bo_mon, lop, ten)


def test_doc_dn():
    for ten, dn in [('HDPE_DN225', 225), ('Cong:D1000', 1000), ('CuaXa_D1200', 1200), ('Van cổng D250', 250),
                    ('uPVC_Tien Phong - PN8', None), ('HG 1000x1000, D300- LOẠI 2', 300), ('', None)]:
        assert ha_tang.doc_dn(ten) == dn, ten


def test_doc_vat_lieu():
    assert ha_tang.doc_vat_lieu('cap-nuoc', 'HDPE_DN225') == 'HDPE'
    assert ha_tang.doc_vat_lieu('cap-nuoc', 'uPVC_Tien Phong - PN8') == 'uPVC'
    assert ha_tang.doc_vat_lieu('thoat-mua', 'Cong:D1000') == 'BTCT'
    assert ha_tang.doc_vat_lieu('thoat-mua', 'HoGaTham_TNM_D1000_Loai1') == 'BTCT'
    assert ha_tang.doc_vat_lieu('dien-ha-the', 'Conduit with Fittings:Rigid PVC Conduit (RNC Sch 40)') == 'PVC'
    assert ha_tang.doc_vat_lieu('cap-nuoc', 'Gì đó lạ') is None
    assert ha_tang.doc_vat_lieu('cap-nuoc', '') is None


def test_ong_nam_ngang(ifc_mau):
    ds, _ = _doc(ifc_mau)
    o = _theo_ten(ds, 'HDPE_DN225')
    a, b = o['truc']
    assert math.dist(a, b) == pytest.approx(12.0, abs=1e-3)
    assert b[0] - a[0] == pytest.approx(12.0, abs=1e-3)
    assert abs(b[1] - a[1]) < 1e-6
    assert o['banKinh'] == pytest.approx(0.1125, abs=1e-6)
    assert o['dn'] == 225
    # pset InvertElevation trong file mẫu cố ý lệch (3626,1 mm): caoDoDay luôn theo hình học
    assert o['caoDoDay'] == pytest.approx(1.1011, abs=1e-3)
    assert o['dai'] == pytest.approx(12.0, abs=1e-3)
    assert o['loai'] == 'ong' and o['vatLieu'] == 'HDPE'
    assert a[0] == pytest.approx(0.0, abs=1e-3) and a[1] == pytest.approx(0.0, abs=1e-3)
    assert a[2] == pytest.approx(1.2136, abs=1e-3)


def test_ong_dung_va_ong_ngan(ifc_mau):
    ds, _ = _doc(ifc_mau)
    dung = _theo_ten(ds, 'uPVC_Tien Phong - PN8')
    a, b = dung['truc']
    assert abs(b[2] - a[2]) == pytest.approx(0.8, abs=1e-6)
    assert math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6
    assert dung['dn'] == 100  # không có DN trong tên: 2 × bán kính (50 mm) × 1000
    assert dung['caoDoDay'] == pytest.approx(0.45, abs=1e-6)  # không InvertElevation: min z − bán kính
    ngan = _theo_ten(ds, 'HDPE_DN160')
    assert ngan['dai'] == pytest.approx(0.05, abs=1e-6)
    for o in (dung, ngan):
        for k in ('truc', 'banKinh', 'dai', 'caoDoDay'):
            vals = o[k] if k != 'truc' else [c for p in o[k] for c in p]
            assert all(math.isfinite(v) for v in (vals if isinstance(vals, list) else [vals])), (o['tenLoai'], k)


def test_co_hai_cong(ifc_mau):
    ds, _ = _doc(ifc_mau)
    co = _theo_ten(ds, 'DSC_uPVC_Elbow_TienPhong')
    assert co['loai'] == 'co' and len(co['truc']) == 2
    assert co['dai'] == pytest.approx(0.4, abs=1e-3)
    assert co['banKinh'] == pytest.approx(0.1125, abs=1e-6)  # bán kính ống nối vào


def test_van_hop_bao_va_goc_xoay(ifc_mau):
    ds, _ = _doc(ifc_mau)
    v = _theo_ten(ds, 'Van cổng D250')
    assert v['kt'] == pytest.approx([0.55, 0.56, 0.79], abs=1e-3)
    assert v['xoay'] == pytest.approx(math.radians(30), abs=1e-3)
    assert v['vt'][2] == pytest.approx(1.0, abs=1e-3)
    assert v['vt'][0] == pytest.approx(40.0, abs=1e-3) and v['vt'][1] == pytest.approx(5.0, abs=1e-3)
    assert v['dn'] == 250 and v['loai'] == 'van'


def test_bo_qua_va_thong_ke(ifc_mau):
    ds, tk = _doc(ifc_mau)
    ten = [o['tenLoai'] for o in ds]
    assert not any('Thảm cỏ' in t for t in ten)
    assert not any('Proxy' in t for t in ten)
    assert tk['boQua'] == 1
    assert tk['tong'] == len(ds)
    assert tk['theoLoai']['ong'] == 3 and tk['theoLoai']['van'] == 1 and tk['theoLoai']['co'] == 1
    assert tk['canhBao'] == []


def test_moi_doi_tuong_du_truong(ifc_mau):
    ds, _ = _doc(ifc_mau)
    assert ds
    for o in ds:
        assert set(o) == (KHOA_TRUC if 'truc' in o else KHOA_DIEM), o['tenLoai']
        for k, v in o.items():
            if k == 'thongSo':  # dict lồng, kiểm ở test_ho_so
                continue
            vals = v if isinstance(v, list) else [v]
            vals = [c for x in vals for c in (x if isinstance(x, list) else [x])]
            assert all(x is None or isinstance(x, str) or math.isfinite(x) for x in vals), (o['tenLoai'], k)


def test_cong_cua(ifc_mau):
    import ifcopenshell
    f = ifcopenshell.open(ifc_mau)
    ong = [e for e in f.by_type('IfcPipeSegment') if 'DN225' in e.Name][0]
    c = ha_tang.cong_cua(f)[ong.id()]
    assert len(c) == 2
    assert c[1][0] - c[0][0] == pytest.approx(12000.0, abs=1e-3)


def test_cong_nhieu_khuc_tach_theo_phan(ifc_mau_nhieu_phan):
    ds, tk = ha_tang.doc_doi_tuong(ifc_mau_nhieu_phan, 'thoat-mua', local_tinh_tien)
    chu_l = sorted((o for o in ds if o['tenLoai'] == 'CongNgang_So99'), key=lambda o: o['ma'])
    assert [o['ma'].split('#')[1] for o in chu_l] == ['1', '2']
    assert len({o['ma'].split('#')[0] for o in chu_l}) == 1
    a, b = chu_l[0]['truc'], chu_l[1]['truc']
    assert abs(a[1][0] - a[0][0]) == pytest.approx(5.0, abs=0.05) and abs(a[1][1] - a[0][1]) < 0.05
    assert abs(b[1][1] - b[0][1]) == pytest.approx(5.0, abs=0.05) and abs(b[1][0] - b[0][0]) < 0.05
    assert not [c for c in tk['canhBao'] if 'CongNgang_So99' in c]
    assert len(chu_l) == 2
    assert all(len(o['truc']) == 2 for o in chu_l)


def test_cong_mot_khoi_bi_uon_co_canh_bao(ifc_mau_nhieu_phan):
    ds, tk = ha_tang.doc_doi_tuong(ifc_mau_nhieu_phan, 'thoat-mua', local_tinh_tien)
    uon = [o for o in ds if o['tenLoai'] == 'CongNgang_So98']
    assert len(uon) == 1 and '#' not in uon[0]['ma']  # một phần: giữ ma nguyên
    assert len(tk['canhBao']) == 1
    assert uon[0]['ma'] in tk['canhBao'][0] and 'CongNgang_So98' in tk['canhBao'][0]


def test_hop_bao_diem_gom_moi_phan_cua_hinh_goc(ifc_mau_nhieu_phan):
    ds, _ = ha_tang.doc_doi_tuong(ifc_mau_nhieu_phan, 'dien-ha-the', local_tinh_tien)
    tu = _theo_ten(ds, 'TuDien')
    assert tu['kt'][2] == pytest.approx(4.0, abs=0.01)
    assert tu['kt'][0] == pytest.approx(0.5, abs=0.01)
    assert tu['vt'][2] == pytest.approx(0.8, abs=0.01)


def test_cong_bo_dau_noi_giu_ong_chinh(ifc_mau_nhieu_phan):
    ds, tk = ha_tang.doc_doi_tuong(ifc_mau_nhieu_phan, 'thoat-mua', local_tinh_tien)
    ong = [o for o in ds if o['tenLoai'] == 'Cong:D1000' and o['dai'] > 3]
    assert len(ong) == 1 and '#' not in ong[0]['ma']
    a, b = ong[0]['truc']
    assert ong[0]['dai'] == pytest.approx(7.0, abs=0.05)
    assert abs(b[1] - a[1]) < 0.05 and abs(b[0] - a[0]) == pytest.approx(7.0, abs=0.05)
    assert ong[0]['banKinh'] == pytest.approx(0.5)
    assert tk['phanPhu'] == 3  # hai đầu nối của ống 7 m + một vòng đệm của cống ngắn
    assert tk['boQua'] == 0


def test_cong_phan_dai_nhat_ngan_van_giu(ifc_mau_nhieu_phan):
    ds, _ = ha_tang.doc_doi_tuong(ifc_mau_nhieu_phan, 'thoat-mua', local_tinh_tien)
    ngan = [o for o in ds if o['tenLoai'] == 'Cong:D1000' and o['dai'] < 3]
    assert len(ngan) == 1 and '#' not in ngan[0]['ma']
    assert ngan[0]['dai'] == pytest.approx(1.6, abs=0.05)  # < 4 × bán kính nhưng là phần dài nhất
