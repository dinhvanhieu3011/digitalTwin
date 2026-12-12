"""Đọc IFC giao thông (Revit, VN-2000 TM3 107°45', mm) → hình học mét cục bộ của dự án (x Đông, y Bắc).

Công thức cục bộ ĐÚNG như src/saban/proj.js makeEllipsoidProjection (bán kính cục bộ ellipsoid WGS84), hệ của cảnh:
mọi toạ độ x, y ghi ra từ IFC trùng khít các lớp tile / lô / đường của cảnh.
"""
import math
import numpy as np
import ifcopenshell
import ifcopenshell.geom
from pyproj import Transformer
from shapely.geometry import Polygon
from shapely.ops import unary_union

VN2000 = ('+proj=tmerc +lat_0=0 +lon_0=107.75 +k=0.9999 +x_0=500000 +y_0=0 +ellps=WGS84 '
          '+towgs84=-191.90441429,-39.30318279,-111.45032835,-0.00928836,0.01975479,-0.00427372,0.252906278 '
          '+units=m +no_defs')
_A = 6378137.0
_F = 1 / 298.257223563
_E2 = _F * (2 - _F)
_D2R = math.pi / 180


def _he_so(goc):
    """(kx, ky) mét / độ kinh, mét / độ vĩ tại goc — như localRadii + makeEllipsoidProjection của src/saban/proj.js."""
    phi = goc['lat'] * _D2R
    w = 1 - _E2 * math.sin(phi) ** 2
    m = _A * (1 - _E2) / (w * math.sqrt(w))
    n = _A / math.sqrt(w)
    return _D2R * n * math.cos(phi), _D2R * m


def xy_ll(goc):
    """goc = {'lon','lat'} → (to_xy, to_ll): to_xy(lon, lat) → (x Đông, y Bắc) mét; to_ll(x, y) → (lon, lat). Nhận cả mảng numpy."""
    kx, ky = _he_so(goc)
    return (lambda lon, lat: ((lon - goc['lon']) * kx, (lat - goc['lat']) * ky),
            lambda x, y: (goc['lon'] + x / kx, goc['lat'] + y / ky))


def make_local(goc):
    """goc = {'lon','lat'} → hàm (E, N mét VN-2000) → (x, y) mét cục bộ. Nhận cả mảng numpy."""
    tr = Transformer.from_crs(VN2000, 'EPSG:4326', always_xy=True)
    to_xy = xy_ll(goc)[0]

    def local(e, n):
        lon, lat = tr.transform(e, n)
        return to_xy(np.asarray(lon), np.asarray(lat))
    return local


def _slabs(ifc_path, local):  # noqa: D401
    f = ifcopenshell.open(ifc_path)
    st = ifcopenshell.geom.settings()
    st.set('use-world-coords', True)
    out = []
    for el in f.by_type('IfcSlab'):
        s = ifcopenshell.geom.create_shape(st, el)
        v = np.array(s.geometry.verts).reshape(-1, 3)
        fc = np.array(s.geometry.faces).reshape(-1, 3)
        x, y = local(v[:, 0], v[:, 1])
        xyz = np.column_stack([x, y, v[:, 2]])
        n = np.cross(xyz[fc[:, 1]] - xyz[fc[:, 0]], xyz[fc[:, 2]] - xyz[fc[:, 0]])
        up = n[:, 2] > 0
        out.append((el, xyz, fc[up]))
    return out


def slab_footprints(ifc_path, local, _slabs=None):
    """→ [{guid, ten, loai: 'duong'|'he', poly (mét cục bộ), z_median (m, mặt hướng lên)}]; bỏ IfcOpeningElement (không phải IfcSlab)."""
    res = []
    for el, xyz, fc in (_slabs if _slabs is not None else globals()['_slabs'](ifc_path, local)):
        tris = [p for p in (Polygon(xyz[t, :2]) for t in fc) if p.is_valid and p.area > 1e-4]
        if not tris:
            continue
        poly = unary_union(tris).buffer(0.01).buffer(-0.01)
        if poly.is_empty:
            continue
        res.append({'guid': el.GlobalId, 'ten': el.Name or '', 'loai': 'duong' if 'Duong' in (el.Name or '') else 'he',
                    'poly': poly, 'z_median': float(np.median(xyz[fc.ravel(), 2]))})
    return res


class ZSampler:
    """Cao độ mặt IFC (m) tại điểm (x, y) mét cục bộ, nội suy trên các tam giác hướng lên của mọi slab; ngoài IFC → None."""

    def __init__(self, slabs):
        import shapely
        tri = [xyz[fc] for _, xyz, fc in slabs if len(fc)]
        self.t = np.concatenate(tri) if tri else np.zeros((0, 3, 3))
        if len(self.t):
            u = self.t[:, 1, :2] - self.t[:, 0, :2]
            w = self.t[:, 2, :2] - self.t[:, 0, :2]
            keep = np.abs(u[:, 0] * w[:, 1] - u[:, 1] * w[:, 0]) > 1e-6
        else:
            keep = np.zeros(0, bool)
        self.t = self.t[keep]
        self.tree = shapely.STRtree(shapely.polygons(self.t[:, :, :2])) if len(self.t) else None

    def __call__(self, points):
        import shapely
        pts = np.asarray(points, float).reshape(-1, 2)
        out = [None] * len(pts)
        if self.tree is None or not len(pts):
            return out
        q, ti = self.tree.query(shapely.points(pts), predicate='intersects')
        done = set()
        for qi, k in zip(q.tolist(), ti.tolist()):
            if qi in done:
                continue
            a, b, c = self.t[k]
            d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            l1 = ((b[1] - c[1]) * (pts[qi, 0] - c[0]) + (c[0] - b[0]) * (pts[qi, 1] - c[1])) / d
            l2 = ((c[1] - a[1]) * (pts[qi, 0] - c[0]) + (a[0] - c[0]) * (pts[qi, 1] - c[1])) / d
            out[qi] = float(l1 * a[2] + l2 * b[2] + (1 - l1 - l2) * c[2])
            done.add(qi)
        return out


def load(ifc_path, local):
    """Đọc IFC một lần → (slab_footprints, ZSampler). Dùng khi cần cả hai."""
    sl = _slabs(ifc_path, local)
    return slab_footprints(ifc_path, local, _slabs=sl), ZSampler(sl)


def z_at(ifc_path, local, points):
    return ZSampler(_slabs(ifc_path, local))(points)
