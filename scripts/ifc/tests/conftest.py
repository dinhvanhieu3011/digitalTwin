"""Fixture dùng chung: một file IFC4 nhỏ (mm) dựng bằng ifcopenshell, mô phỏng đủ kiểu phần tử của IFC hạ tầng Revit."""
import math
import os
import sys

import pytest
import ifcopenshell
import ifcopenshell.api

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

# Gốc cục bộ của file mẫu (mm trong IFC): chỉ tịnh tiến, không méo, để so số chính xác đến mm.
GOC_E, GOC_N = 401200.0, 2320300.0


def local_tinh_tien(e, n):
    return e - GOC_E, n - GOC_N


def _diem(f, *v):
    return f.create_entity('IfcCartesianPoint', Coordinates=tuple(float(x) for x in v))


def _huong(f, *v):
    return f.create_entity('IfcDirection', DirectionRatios=tuple(float(x) for x in v))


def _truc(f, o, z=None, x=None):
    return f.create_entity('IfcAxis2Placement3D', Location=_diem(f, *o),
                           Axis=_huong(f, *z) if z else None, RefDirection=_huong(f, *x) if x else None)


def _vi_tri(f, o, goc=0.0):
    x = (math.cos(goc), math.sin(goc), 0.0)
    return f.create_entity('IfcLocalPlacement', RelativePlacement=_truc(f, o, (0, 0, 1), x))


def _hinh_dun(f, ctx, profile, pos, depth):
    solid = f.create_entity('IfcExtrudedAreaSolid', SweptArea=profile, Position=pos,
                            ExtrudedDirection=_huong(f, 0, 0, 1), Depth=float(depth))
    return f.create_entity('IfcShapeRepresentation', ContextOfItems=ctx, RepresentationIdentifier='Body',
                           RepresentationType='SweptSolid', Items=[solid])


def _them_ong(f, ctx, ten, o, huong, dai, ban_kinh, invert=None, cong=True):
    """Ống tròn đùn từ điểm `o` (mm) theo `huong`, bán kính mm. Trả về (ống, [cổng đầu, cổng cuối])."""
    h = [c / math.dist((0, 0, 0), huong) for c in huong]
    ref = (0, 0, 1) if abs(h[2]) < 0.9 else (1, 0, 0)
    pf = f.create_entity('IfcCircleProfileDef', ProfileType='AREA', ProfileName=ten, Radius=float(ban_kinh))
    ong = f.create_entity('IfcPipeSegment', GlobalId=ifcopenshell.guid.new(), Name=ten,
                          ObjectPlacement=_vi_tri(f, (0, 0, 0)),
                          Representation=f.create_entity('IfcProductDefinitionShape', Representations=[
                              _hinh_dun(f, ctx, pf, _truc(f, o, h, ref), dai)]))
    if invert is not None:
        ifcopenshell.api.run('pset.edit_pset', f, pset=ifcopenshell.api.run('pset.add_pset', f, product=ong, name='Pset_PipeSegmentOccurrence'),
                             properties={'InvertElevation': invert})
    ports = []
    if cong:
        for i, k in enumerate((0.0, dai)):
            p = f.create_entity('IfcDistributionPort', GlobalId=ifcopenshell.guid.new(), Name=f'Port_{ong.id()}_{i}',
                                ObjectPlacement=_vi_tri(f, [o[j] + h[j] * k for j in range(3)]))
            f.create_entity('IfcRelNests', GlobalId=ifcopenshell.guid.new(), RelatingObject=ong, RelatedObjects=[p])
            ports.append(p)
    return ong, ports


def _hop_gop(f, ctx, dx, dy, dz):
    """IfcRepresentationMap của hộp dx×dy×dz (mm), tâm mặt đáy ở gốc."""
    pf = f.create_entity('IfcRectangleProfileDef', ProfileType='AREA', XDim=float(dx), YDim=float(dy))
    rep = _hinh_dun(f, ctx, pf, _truc(f, (0, 0, 0)), dz)
    return f.create_entity('IfcRepresentationMap', MappingOrigin=_truc(f, (0, 0, 0)), MappedRepresentation=rep)


def _khoi(f, profile, o, depth):
    return f.create_entity('IfcExtrudedAreaSolid', SweptArea=profile, Position=_truc(f, o),
                           ExtrudedDirection=_huong(f, 0, 0, 1), Depth=float(depth))

def _hop_khoi(f, dx, dy, dz, o):
    """Phần hình là hộp dx×dy×dz (mm), tâm mặt đáy ở `o`."""
    return _khoi(f, f.create_entity('IfcRectangleProfileDef', ProfileType='AREA', XDim=float(dx), YDim=float(dy)), o, dz)

def _ban_do(f, ctx, phan):
    """IfcRepresentationMap gồm nhiều phần (IfcExtrudedAreaSolid), như hình gốc nhiều khối của Revit."""
    rep = f.create_entity('IfcShapeRepresentation', ContextOfItems=ctx, RepresentationIdentifier='Body',
                          RepresentationType='SweptSolid', Items=list(phan))
    return f.create_entity('IfcRepresentationMap', MappingOrigin=_truc(f, (0, 0, 0)), MappedRepresentation=rep)

def _them_mapped(f, cls, ten, ban_do, o, goc=0.0):
    tgt = f.create_entity('IfcCartesianTransformationOperator3D', LocalOrigin=_diem(f, 0, 0, 0), Scale=1.0)
    item = f.create_entity('IfcMappedItem', MappingSource=ban_do, MappingTarget=tgt)
    rep = f.create_entity('IfcShapeRepresentation', ContextOfItems=ban_do.MappedRepresentation.ContextOfItems,
                          RepresentationIdentifier='Body', RepresentationType='MappedRepresentation', Items=[item])
    return f.create_entity(cls, GlobalId=ifcopenshell.guid.new(), Name=ten, ObjectPlacement=_vi_tri(f, o, goc),
                           Representation=f.create_entity('IfcProductDefinitionShape', Representations=[rep]))


def _pset(f, el, ten, kv):
    ifcopenshell.api.run('pset.edit_pset', f, pset=ifcopenshell.api.run('pset.add_pset', f, product=el, name=ten), properties=kv)


def _chat_lieu(f, el, ten_cac):
    """Gán `IfcMaterialConstituentSet` gồm một thành phần cho mỗi tên."""
    tap = ifcopenshell.api.run('material.add_material_set', f, name='Chat lieu', set_type='IfcMaterialConstituentSet')
    for t in ten_cac:
        m = ifcopenshell.api.run('material.add_material', f, name=t)
        ifcopenshell.api.run('material.add_constituent', f, constituent_set=tap, material=m)
    ifcopenshell.api.run('material.assign_material', f, products=[el], material=tap)


def _khung():
    f = ifcopenshell.file(schema='IFC4')
    prj = ifcopenshell.api.run('root.create_entity', f, ifc_class='IfcProject', name='Mau')
    ifcopenshell.api.run('unit.assign_unit', f, units=[ifcopenshell.api.run('unit.add_si_unit', f, unit_type='LENGTHUNIT', prefix='MILLI')])
    model = ifcopenshell.api.run('context.add_context', f, context_type='Model')
    ctx = ifcopenshell.api.run('context.add_context', f, context_type='Model', context_identifier='Body',
                               target_view='MODEL_VIEW', parent=model)
    return f, ctx

@pytest.fixture
def ifc_mau(tmp_path):
    f, ctx = _khung()
    e0, n0 = GOC_E * 1000, GOC_N * 1000  # mm

    # ống nằm ngang HDPE_DN225, đùn 12 m về phía Đông, có InvertElevation
    ong, cong_ong = _them_ong(f, ctx, 'Pipe Types:HDPE_DN225:1', (e0, n0, 1101.1 + 112.5), (1, 0, 0), 12000, 112.5, invert=3626.1)  # pset lệch 2,525 m so với hình, như file thoát thải thật
    # ống thẳng đứng dài 800 mm, không InvertElevation, tên không có DN
    _them_ong(f, ctx, 'Pipe Types:uPVC_Tien Phong - PN8:2', (e0 + 20000, n0, 500.0), (0, 0, 1), 800, 50.0)
    # ống 50 mm
    _them_ong(f, ctx, 'Pipe Types:HDPE_DN160:3', (e0 + 30000, n0, 900.0), (1, 0, 0), 50, 80.0)
    # co hai cổng nối vào đầu cuối của ống đầu tiên
    co = _them_mapped(f, 'IfcPipeFitting', 'DSC_uPVC_Elbow_TienPhong:Standard:4', _hop_gop(f, ctx, 300, 300, 300), (e0 + 12000, n0, 1101.1))
    p0 = f.create_entity('IfcDistributionPort', GlobalId=ifcopenshell.guid.new(), Name='Co_0', ObjectPlacement=_vi_tri(f, (e0 + 12000, n0, 1101.1 + 112.5)))
    p1 = f.create_entity('IfcDistributionPort', GlobalId=ifcopenshell.guid.new(), Name='Co_1', ObjectPlacement=_vi_tri(f, (e0 + 12000, n0 + 400, 1101.1 + 112.5)))
    f.create_entity('IfcRelNests', GlobalId=ifcopenshell.guid.new(), RelatingObject=co, RelatedObjects=[p0, p1])
    f.create_entity('IfcRelConnectsPorts', GlobalId=ifcopenshell.guid.new(), RelatingPort=cong_ong[1], RelatedPort=p0)
    # van: hộp 550×560×790 mm xoay 30°
    van = _them_mapped(f, 'IfcValve', 'Van cổng D250:250mm:5', _hop_gop(f, ctx, 550, 560, 790), (e0 + 40000, n0 + 5000, 1000.0), math.radians(30))
    # thông số như Revit: hãng/năm SX, số seri chưa ghi, chất liệu là tập hai thành phần
    _pset(f, van, 'Pset_ManufacturerTypeInformation', {'Manufacturer': 'Herz Valves UK Ltd', 'ProductionYear': '2015'})
    _pset(f, van, 'Pset_ManufacturerOccurrence', {'SerialNumber': 'Please record at commissioning', 'BarCode': 'Please record at commissioning'})
    _chat_lieu(f, van, ['55555555', '777777'])
    # hố ga thoát mưa (proxy dùng hình gốc 1000×1000×1500)
    _them_mapped(f, 'IfcBuildingElementProxy', 'HoGaTham_TNM_D1000_Loai1:HoGaTham_TNM_D1000_Loai1:6', _hop_gop(f, ctx, 1000, 1000, 1500), (e0 + 50000, n0, 800.0))
    # thảm cỏ: bỏ qua; proxy không có hình: boQua
    _them_mapped(f, 'IfcBuildingElementProxy', 'Thảm cỏ trồng tập trung GD5:Thảm cỏ trồng tập trung GD5:7', _hop_gop(f, ctx, 1000, 1000, 100), (e0 + 60000, n0, 0.0))
    f.create_entity('IfcBuildingElementProxy', GlobalId=ifcopenshell.guid.new(), Name='Proxy rỗng:8', ObjectPlacement=_vi_tri(f, (0, 0, 0)))
    duong_dan = str(tmp_path / 'mau.ifc')
    f.write(duong_dan)
    return duong_dan


@pytest.fixture
def ifc_mau_nhieu_phan(tmp_path):
    """Hình gốc nhiều phần: cống chữ L hai khúc, cống một khối bị uốn chữ L, thiết bị xếp chồng hộp đế và cột."""
    f, ctx = _khung()
    e0, n0 = GOC_E * 1000, GOC_N * 1000
    # cống hai khúc vuông góc: khúc A dọc x (0..5 m), khúc B dọc y (0,2..5,2 m), mặt cắt 0,4×0,4 m
    chu_l = _ban_do(f, ctx, [_hop_khoi(f, 5000, 400, 400, (2500, 200, 0)), _hop_khoi(f, 400, 5000, 400, (4800, 2700, 0))])
    _them_mapped(f, 'IfcBuildingElementProxy', 'CongNgang_So99:CongNgang_So99:1', chu_l, (e0, n0, 500.0))
    # cống một khối nhưng đường bao chữ L (5×5 m) → trục thẳng không khớp
    pf = f.create_entity('IfcArbitraryClosedProfileDef', ProfileType='AREA', OuterCurve=f.create_entity(
        'IfcPolyline', Points=[_diem(f, *p) for p in ((0, 0), (5000, 0), (5000, 5000), (4600, 5000), (4600, 400), (0, 400), (0, 0))]))
    _them_mapped(f, 'IfcBuildingElementProxy', 'CongNgang_So98:CongNgang_So98:2', _ban_do(f, ctx, [_khoi(f, pf, (0, 0, 0), 400)]),
                 (e0 + 20000, n0, 500.0))
    # tủ điện: đế 0,5×0,5×1,0 m, cột 0,2×0,2×3,0 m chồng lên trên
    xep = _ban_do(f, ctx, [_hop_khoi(f, 500, 500, 1000, (0, 0, 0)), _hop_khoi(f, 200, 200, 3000, (0, 0, 1000))])
    _them_mapped(f, 'IfcBuildingElementProxy', 'TuDien:TuDien:3', xep, (e0 + 40000, n0, 800.0))
    # cống ống tròn thường: ống 7,0×1,0×1,0 m dọc x và hai đầu nối 1,0×1,3×1,3 m ở hai đầu
    ong_noi = _ban_do(f, ctx, [_hop_khoi(f, 7000, 1000, 1000, (3500, 0, 0)), _hop_khoi(f, 1000, 1300, 1300, (-500, 0, -150)),
                               _hop_khoi(f, 1000, 1300, 1300, (7500, 0, -150))])
    _them_mapped(f, 'IfcBuildingElementProxy', 'Cong:D1000:4', ong_noi, (e0 + 60000, n0, 500.0))
    # cống ngắn: phần dài nhất (1,6 m) còn ngắn hơn 4 × bán kính (2,0 m) nhưng vẫn giữ; vòng đệm nhỏ bỏ
    cut = _ban_do(f, ctx, [_hop_khoi(f, 1600, 1000, 1000, (800, 0, 0)), _hop_khoi(f, 300, 800, 800, (1750, 0, 100))])
    _them_mapped(f, 'IfcBuildingElementProxy', 'Cong:D1000:5', cut, (e0 + 80000, n0, 500.0))
    duong_dan = str(tmp_path / 'nhieu-phan.ifc')
    f.write(duong_dan)
    return duong_dan


@pytest.fixture
def ifc_mat_nuoc(tmp_path):
    """Hai proxy hộp chất liệu Water: `Kênh 1` 100×10×2 m (đáy z = 1,0 m) và `Hồ điều hoà số 1` 50×40×3 m (đáy z = 0,5 m)."""
    f, ctx = _khung()
    e0, n0 = GOC_E * 1000, GOC_N * 1000  # mm
    kenh = _them_mapped(f, 'IfcBuildingElementProxy', 'Kênh 1:Kênh 1:353013', _hop_gop(f, ctx, 100000, 10000, 2000), (e0, n0, 1000.0))
    ho = _them_mapped(f, 'IfcBuildingElementProxy', 'Hồ điều hoà số 1:Hồ điều hoà số 1:353014', _hop_gop(f, ctx, 50000, 40000, 3000),
                      (e0 + 200000, n0, 500.0))
    _chat_lieu(f, kenh, ['Water'])
    _chat_lieu(f, ho, ['Water'])
    duong_dan = str(tmp_path / 'mat-nuoc.ifc')
    f.write(duong_dan)
    return duong_dan


@pytest.fixture
def ifc_mat_nuoc_hai_phan(tmp_path):
    """`Kênh 8` hai phần rời (như Kênh 8 thật): khúc lớn 100×10×2 m tâm đáy (50; 0), khúc nhỏ 20×10×2 m tâm đáy (150; 30); đáy z = 1,0 m."""
    f, ctx = _khung()
    e0, n0 = GOC_E * 1000, GOC_N * 1000
    hai = _ban_do(f, ctx, [_hop_khoi(f, 100000, 10000, 2000, (50000, 0, 0)), _hop_khoi(f, 20000, 10000, 2000, (150000, 30000, 0))])
    kenh = _them_mapped(f, 'IfcBuildingElementProxy', 'Kênh 8:Kênh 8:355000', hai, (e0, n0, 1000.0))
    _chat_lieu(f, kenh, ['Water'])
    duong_dan = str(tmp_path / 'mat-nuoc-hai-phan.ifc')
    f.write(duong_dan)
    return duong_dan
