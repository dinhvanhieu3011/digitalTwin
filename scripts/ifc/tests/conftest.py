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


def _them_mapped(f, cls, ten, ban_do, o, goc=0.0):
    tgt = f.create_entity('IfcCartesianTransformationOperator3D', LocalOrigin=_diem(f, 0, 0, 0), Scale=1.0)
    item = f.create_entity('IfcMappedItem', MappingSource=ban_do, MappingTarget=tgt)
    rep = f.create_entity('IfcShapeRepresentation', ContextOfItems=ban_do.MappedRepresentation.ContextOfItems,
                          RepresentationIdentifier='Body', RepresentationType='MappedRepresentation', Items=[item])
    return f.create_entity(cls, GlobalId=ifcopenshell.guid.new(), Name=ten, ObjectPlacement=_vi_tri(f, o, goc),
                           Representation=f.create_entity('IfcProductDefinitionShape', Representations=[rep]))


@pytest.fixture
def ifc_mau(tmp_path):
    f = ifcopenshell.file(schema='IFC4')
    prj = ifcopenshell.api.run('root.create_entity', f, ifc_class='IfcProject', name='Mau')
    ifcopenshell.api.run('unit.assign_unit', f, units=[ifcopenshell.api.run('unit.add_si_unit', f, unit_type='LENGTHUNIT', prefix='MILLI')])
    model = ifcopenshell.api.run('context.add_context', f, context_type='Model')
    ctx = ifcopenshell.api.run('context.add_context', f, context_type='Model', context_identifier='Body',
                               target_view='MODEL_VIEW', parent=model)
    e0, n0 = GOC_E * 1000, GOC_N * 1000  # mm

    # ống nằm ngang HDPE_DN225, đùn 12 m về phía Đông, có InvertElevation
    ong, cong_ong = _them_ong(f, ctx, 'Pipe Types:HDPE_DN225:1', (e0, n0, 1101.1 + 112.5), (1, 0, 0), 12000, 112.5, invert=1101.1)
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
    _them_mapped(f, 'IfcValve', 'Van cổng D250:250mm:5', _hop_gop(f, ctx, 550, 560, 790), (e0 + 40000, n0 + 5000, 1000.0), math.radians(30))
    # hố ga thoát mưa (proxy dùng hình gốc 1000×1000×1500)
    _them_mapped(f, 'IfcBuildingElementProxy', 'HoGaTham_TNM_D1000_Loai1:HoGaTham_TNM_D1000_Loai1:6', _hop_gop(f, ctx, 1000, 1000, 1500), (e0 + 50000, n0, 800.0))
    # thảm cỏ: bỏ qua; proxy không có hình: boQua
    _them_mapped(f, 'IfcBuildingElementProxy', 'Thảm cỏ trồng tập trung GD5:Thảm cỏ trồng tập trung GD5:7', _hop_gop(f, ctx, 1000, 1000, 100), (e0 + 60000, n0, 0.0))
    f.create_entity('IfcBuildingElementProxy', GlobalId=ifcopenshell.guid.new(), Name='Proxy rỗng:8', ObjectPlacement=_vi_tri(f, (0, 0, 0)))
    duong_dan = str(tmp_path / 'mau.ifc')
    f.write(duong_dan)
    return duong_dan
