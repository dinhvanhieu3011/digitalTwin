"""Dựng lớp giao thông THEO THIẾT KẾ Sông Khoai: mảnh mặt đường + hè lấy thẳng từ các slab của 02_GiaoThong.ifc (spec 7.9).

Đầu vào (data/du-an/<id>/):  du-an.json, nen.json, ifc/goc/02_GiaoThong.ifc
Đầu ra:                      ifc/giao-thong-thiet-ke.json  (GeoJSON lon/lat; đỉnh [lon, lat, z IFC (m)], properties: loai, cao_do, dien_tich_m2)

Đường = hợp slab 'duong'; hè = hợp slab 'he' trừ đường (phần chồng thuộc đường). Mỗi loại cắt lưới CELL m để mỗi đỉnh có z riêng.
Thứ tự mảnh cố định: mọi 'duong' rồi 'he', trong mỗi loại theo (tâm x, tâm y) làm tròn 0,1 m.

    python -I -X utf8 scripts/ifc/giao_thong_thiet_ke.py --du-an songkhoai [--data data] [--ifc 02_GiaoThong.ifc]
"""
import argparse
import json
import math
import os
import statistics as stt
import sys

from shapely.geometry import box
from shapely.ops import unary_union

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

CELL = 20.0                                         # m: cắt mảnh theo lưới này để mỗi đỉnh có z riêng
LOAI = ('duong', 'he')


# ---------------------------------------------------------------- dựng mảnh
def build(slabs, cell=CELL):
    """slabs: [{loai: 'duong'|'he', poly: shapely (mét cục bộ)}] → [{loai, geom: Polygon đã cắt lưới cell m}], thứ tự cố định."""
    hop = {k: unary_union([s['poly'] for s in slabs if s['loai'] == k]) for k in LOAI}
    hop['he'] = hop['he'].difference(hop['duong'])
    out = []
    for k in LOAI:
        g = hop[k].simplify(0.2)
        for poly in getattr(g, 'geoms', [g]):
            if poly.geom_type != 'Polygon' or poly.is_empty:
                continue
            x0, y0, x1, y1 = poly.bounds
            for gx in range(int(math.floor(x0 / cell)), int(math.ceil(x1 / cell))):
                for gy in range(int(math.floor(y0 / cell)), int(math.ceil(y1 / cell))):
                    cut = poly.intersection(box(gx * cell, gy * cell, (gx + 1) * cell, (gy + 1) * cell))
                    for q in getattr(cut, 'geoms', [cut]):
                        if q.geom_type == 'Polygon' and q.area >= 0.5:
                            out.append({'loai': k, 'geom': q})
    out.sort(key=lambda r: (LOAI.index(r['loai']), round(r['geom'].centroid.x, 1), round(r['geom'].centroid.y, 1)))
    return out


# ---------------------------------------------------------------- xuất GeoJSON (lon/lat, đỉnh có z)
def to_geojson(pieces, to_ll, zs=None):
    """Mỗi đỉnh [lon, lat, z] khi zs(điểm) có cao độ; đỉnh thiếu z lấy trung vị z của mảnh; mảnh không có z nào → toạ độ 2D.
    properties: loai, cao_do (trung vị z hoặc null), dien_tich_m2."""
    feats = []
    for p in pieces:
        rings = [list(p['geom'].exterior.coords)] + [list(r.coords) for r in p['geom'].interiors]
        pts = [q for r in rings for q in r]
        z = list(zs(pts)) if zs else [None] * len(pts)
        have = [v for v in z if v is not None]
        med = stt.median(have) if have else None
        coords, k = [], 0
        for r in rings:
            ring = []
            for (x, y) in r:
                zv = z[k] if z[k] is not None else med
                k += 1
                lon, lat = to_ll(x, y)
                ring.append([round(lon, 8), round(lat, 8)] + ([round(zv, 3)] if zv is not None else []))
            coords.append(ring)
        feats.append({'type': 'Feature', 'geometry': {'type': 'Polygon', 'coordinates': coords},
                      'properties': {'loai': p['loai'], 'cao_do': round(med, 3) if med is not None else None,
                                     'dien_tich_m2': round(p['geom'].area, 1)}})
    return {'type': 'FeatureCollection', 'features': feats}


# ---------------------------------------------------------------- đối chiếu tim quy hoạch với mặt IFC
def tim_ngoai_mat(tims, mat, ranh, tol=3.0):
    """Tổng chiều dài (m) phần tim (tims[i]['line']) không nằm trong mat.buffer(tol) mà tâm phần đó nằm trong ranh.buffer(30)."""
    mb, rb = mat.buffer(tol), ranh.buffer(30)
    tong = 0.0
    for t in tims:
        d = t['line'].difference(mb)
        for q in getattr(d, 'geoms', [d]):
            if not q.is_empty and q.length > 0 and rb.contains(q.interpolate(0.5, normalized=True)):
                tong += q.length
    return tong


# ---------------------------------------------------------------- dòng lệnh
def main(argv=None):
    import ifc_geo
    from giao_thong_hien_trang import tims_from_nen
    from shapely.geometry import Polygon
    ap = argparse.ArgumentParser()
    ap.add_argument('--du-an', required=True)
    ap.add_argument('--data', default='data')
    ap.add_argument('--ifc', default='02_GiaoThong.ifc')
    a = ap.parse_args(argv)
    base = os.path.join(a.data, 'du-an', a.du_an)
    rd = lambda *p: json.load(open(os.path.join(base, *p), encoding='utf-8'))
    du_an, nen = rd('du-an.json'), rd('nen.json')
    g = du_an['goc']
    kx = math.cos(math.radians(g['lat'])) * math.pi / 180 * 6378137
    ky = math.pi / 180 * 6378137
    to_xy = lambda c: ((c[0] - g['lon']) * kx, (c[1] - g['lat']) * ky)
    to_ll = lambda x, y: (g['lon'] + x / kx, g['lat'] + y / ky)

    local = ifc_geo.make_local(g)
    slabs, zs = ifc_geo.load(os.path.join(base, 'ifc', 'goc', a.ifc), local)
    pieces = build(slabs)
    fc = to_geojson(pieces, to_ll, lambda pts: zs(pts))
    fc['ghi_chu'] = 'Sinh bởi scripts/ifc/giao_thong_thiet_ke.py; đỉnh [lon, lat, z IFC (m)]; không sửa tay'
    out = os.path.join(base, 'ifc', 'giao-thong-thiet-ke.json')
    tmp = out + '.tmp'
    json.dump(fc, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False)
    os.replace(tmp, out)

    for k in LOAI:
        ps = [p for p in pieces if p['loai'] == k]
        print(f'{k}: {len(ps)} mảnh, {sum(p["geom"].area for p in ps) / 1e4:.2f} ha')
    gm = nen['ranh']                                    # geometry Polygon | MultiPolygon lon/lat
    polys = [gm['coordinates']] if gm['type'] == 'Polygon' else gm['coordinates']
    ranh = unary_union([Polygon([to_xy(c) for c in p[0]]).buffer(0) for p in polys])
    mat = unary_union([p['geom'] for p in pieces if p['loai'] == 'duong'])
    print(f'tim quy hoạch trong ranh không có mặt IFC: {tim_ngoai_mat(tims_from_nen(nen, to_xy), mat, ranh):.0f} m')
    print(f'→ {out}')


if __name__ == '__main__':
    main()
