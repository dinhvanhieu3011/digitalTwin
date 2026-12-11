"""Cao độ mặt từng lô: trung vị cao độ mặt đường IFC tại các điểm đường gần ranh lô.

Lấy mẫu ranh lô mỗi `buoc` mét; mỗi mẫu tra cao độ tại điểm đường gần nhất trong `ban_kinh` (dò theo tia quanh mẫu, bước `BUOC_DO`,
nên điểm đường tìm được lệch tối đa `BUOC_DO` so với điểm gần nhất thật). `ZSampler` chỉ trả cao độ trong lòng slab, ngoài đó None.
"""
import math

import numpy as np
from shapely.geometry import shape

BUOC_DO = 2.0   # m: bước dò dọc mỗi tia
SO_TIA = 16
TOI_THIEU = 3   # số mẫu hợp lệ tối thiểu của một lô


def _ranh(geom, to_xy, buoc):
    """Điểm cách đều `buoc` mét trên ranh ngoài của mọi đa giác của lô (mét cục bộ)."""
    g = shape(geom)
    kq = []
    for poly in (g.geoms if hasattr(g, 'geoms') else [g]):
        x, y = to_xy(np.array([c[0] for c in poly.exterior.coords]), np.array([c[1] for c in poly.exterior.coords]))
        ring = np.column_stack([np.asarray(x, float), np.asarray(y, float)])
        doan = np.linalg.norm(np.diff(ring, axis=0), axis=1)
        tong = float(doan.sum())
        if tong <= 0:
            continue
        s = np.arange(0.0, tong, buoc)
        cum = np.r_[0.0, np.cumsum(doan)]
        i = np.clip(np.searchsorted(cum, s, side='right') - 1, 0, len(doan) - 1)
        t = np.where(doan[i] > 0, (s - cum[i]) / np.where(doan[i] > 0, doan[i], 1.0), 0.0)
        kq.append(ring[i] + (ring[i + 1] - ring[i]) * t[:, None])
    return np.vstack(kq) if kq else np.zeros((0, 2))


def _z_duong_gan(zs, mau, ban_kinh):
    """Với mỗi mẫu: cao độ đường tại điểm gần nhất trong `ban_kinh`; không có → NaN."""
    n = len(mau)
    kq = np.full(n, np.nan)
    if not n:
        return kq
    goc = np.linspace(0, 2 * math.pi, SO_TIA, endpoint=False)
    huong = np.column_stack([np.cos(goc), np.sin(goc)])
    ban = np.arange(0.0, ban_kinh + 1e-9, BUOC_DO)
    for r in ban:  # vòng nhỏ trước: gặp đường là dừng, các mẫu đã có kết quả không dò tiếp
        con = np.flatnonzero(np.isnan(kq))
        if not len(con):
            break
        dh = huong if r > 0 else huong[:1]
        pts = (mau[con][:, None, :] + r * dh[None, :, :]).reshape(-1, 2)
        z = np.array([np.nan if v is None else v for v in zs(pts)], float).reshape(len(con), len(dh))
        co = ~np.isnan(z)
        dong = co.any(axis=1)
        kq[con[dong]] = z[dong, co[dong].argmax(axis=1)]
    return kq


def tinh(lo, zs, to_xy, ban_kinh=40.0, buoc=10.0):
    """→ {mã lô: {'z': trung vị cao độ đường (m), 'n': số mẫu hợp lệ}}.

    `lo` = [{'ma', 'geom': GeoJSON Polygon/MultiPolygon}]; `to_xy(lon, lat)` đổi mảng toạ độ sang (x, y) mét cục bộ
    (cùng phép của `ifc_geo.make_local`). Lô có ít hơn 3 mẫu hợp lệ không có trong kết quả."""
    kq = {}
    for l in lo:
        if not l.get('geom'):
            continue
        z = _z_duong_gan(zs, _ranh(l['geom'], to_xy, buoc), ban_kinh)
        z = z[~np.isnan(z)]
        if len(z) >= TOI_THIEU:
            kq[l['ma']] = {'z': round(float(np.median(z)), 3), 'n': int(len(z))}
    return kq
