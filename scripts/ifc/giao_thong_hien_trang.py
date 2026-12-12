"""Dựng lớp giao thông HIỆN TRẠNG Sông Khoai: mảnh lòng đường đã trải mặt (đo trên ảnh Apple) + mép ngoài IFC + cao độ IFC.

Đầu vào (data/du-an/<id>/):  du-an.json, nen.json, ifc/goc/02_GiaoThong.ifc, ifc/do-anh/{danh-gia-*.json, sua.json, o.json}
Đầu ra:                      ifc/giao-thong-hien-trang.json  (GeoJSON lon/lat; đỉnh có z (m, cao độ IFC) nếu mặt IFC phủ tới đó)

Quy tắc đã chốt với người dùng (2026-12-10): chỉ lòng đường đã trải mặt; dải giữa hai đường song song KHÔNG phải đường;
đoạn đang thi công vẽ theo mặt cắt đoạn đã làm cùng tuyến/cùng phía; bỏ san nền, đường làng, đường tạm (ô 31–32).

    python -I -X utf8 scripts/ifc/giao_thong_hien_trang.py --du-an songkhoai [--data data]
"""
import argparse
import json
import math
import os
import re
import statistics as stt
import sys

from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import substring, unary_union

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

ORDER = ['da-lam', 'hien-huu', 'dang-lam']          # ưu tiên khi chồng nhau
NGUON = {'da-lam': 'ifc+anh', 'dang-lam': 'mat-cat-chuan', 'hien-huu': 'anh'}
O_TAM = (31, 32)                                    # nền 21 m giữa trục: đường tạm → bỏ
CELL = 20.0                                         # m: cắt mảnh theo lưới này để mỗi đỉnh có z riêng


# ---------------------------------------------------------------- phân loại mô tả của người duyệt ảnh
def phan_loai(p, o):
    """→ 'da-lam' | 'dang-lam' | 'hien-huu' | None (bỏ: kết cấu, hè, san nền, đường làng, đường tạm)."""
    if o in O_TAM:
        return None
    t = (p.get('trang_thai') or p.get('kind') or '').lower()
    d = (p.get('mo_ta') or p.get('desc') or '').lower()
    w = p['rong_m'] if p.get('rong_m') is not None else p.get('width_m')
    if 'structure' in t or 'viaduct' in d or 'culvert' in d or 'box drain' in d:
        return None
    if 'sidewalk' in d or 'footpath' in d or 'curb strip' in d or 'vỉa hè' in d:
        return None
    if 'earthwork' in t or (('fill' in d or 'san' in t) and 'paved' not in t and 'đã' not in t):
        return None
    if 'village' in d or 'làng' in d or re.search(r'\blane\b', d):
        return None
    if 'existing' in d or 'hiện hữu' in d or 'public' in d or 'công cộng' in t:
        return None if isinstance(w, (int, float)) and w < 8 else 'hien-huu'
    if 'base_course' in t or 'đang' in t or 'nền' in t or 'gần xong' in t or 'chưa chắc' in t or 'không rõ' in t:
        return 'da-lam' if 'đã xong/đang đổ' in t else 'dang-lam'
    return 'da-lam'


def _is_pl(v):
    return (isinstance(v, list) and len(v) >= 2
            and all(isinstance(q, list) and len(q) == 2 and all(isinstance(t, (int, float)) for t in q) for q in v))


# ---------------------------------------------------------------- hình học dọc tim
def tims_from_nen(nen, to_xy):
    """nen.duong (GeoJSON lon/lat) → [{tim, part, logioi, line (mét cục bộ)}]."""
    out = []
    for ti, f in enumerate(nen['duong']['features']):
        gm = f['geometry']
        parts = [gm['coordinates']] if gm['type'] == 'LineString' else gm['coordinates']
        for k, p in enumerate(parts):
            out.append({'tim': ti, 'part': k, 'logioi': f['properties'].get('logioi'), 'line': LineString([to_xy(c) for c in p])})
    return out


def so(line, p):
    """(trạm dọc tim, lệch có dấu — dương = bên trái chiều vẽ tim)."""
    s = line.project(Point(p))
    a = line.interpolate(max(0, s - 2)); b = line.interpolate(min(line.length, s + 2))
    dx, dy = b.x - a.x, b.y - a.y
    n = math.hypot(dx, dy) or 1
    q = line.interpolate(s)
    return s, ((p[0] - q.x) * -dy + (p[1] - q.y) * dx) / n


def _one(g):
    """offset_curve có thể trả MultiLineString ở chỗ tim cong gắt → lấy phần dài nhất."""
    if g.is_empty:
        return None
    return max(g.geoms, key=lambda q: q.length) if hasattr(g, 'geoms') else g


def band(line, s0, s1, lo, hi):
    """Dải giữa hai đường lệch lo..hi (m) của tim, từ trạm s0 tới s1."""
    s0, s1 = max(0, s0), min(line.length, s1)
    if s1 - s0 < 1:
        return None
    seg = substring(line, s0, s1)
    if seg.length < 1:
        return None
    a = _one(seg.offset_curve(lo, join_style=2))
    b = _one(seg.offset_curve(hi, join_style=2))
    if a is None or b is None:
        return None
    p = Polygon(list(a.coords) + list(b.coords)[::-1])
    return p if p.is_valid else p.buffer(0)


# ---------------------------------------------------------------- dùng chung với giao_thong_thiet_ke.py
def cat_luoi(poly, cell=CELL, min_area=0.5):
    """Cắt Polygon theo lưới cell m (gx ngoài, gy trong) → các Polygon có diện tích >= min_area."""
    x0, y0, x1, y1 = poly.bounds
    for gx in range(int(math.floor(x0 / cell)), int(math.ceil(x1 / cell))):
        for gy in range(int(math.floor(y0 / cell)), int(math.ceil(y1 / cell))):
            cut = poly.intersection(box(gx * cell, gy * cell, (gx + 1) * cell, (gy + 1) * cell))
            for q in getattr(cut, 'geoms', [cut]):
                if q.geom_type == 'Polygon' and q.area >= min_area:
                    yield q


def coords_co_z(geom, to_ll, zs=None):
    """Polygon (mét cục bộ) → (coordinates GeoJSON, trung vị z hoặc None). Đỉnh [lon, lat, z] khi zs(điểm) có cao độ;
    đỉnh thiếu z lấy trung vị z của mảnh; mảnh không có z nào → toạ độ 2D."""
    rings = [list(geom.exterior.coords)] + [list(r.coords) for r in geom.interiors]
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
    return coords, med


# ---------------------------------------------------------------- dựng mảnh
def build(tims, ifc_duong, cells, centres, sua=None):
    """tims: [{tim, part, logioi, line}] (mét cục bộ); ifc_duong: shapely mặt đường IFC; cells: danh-gia-*.json gộp;
    centres: {ô: {'x','y'}}; sua: {'them': [{trang_thai, ring}], 'bo': [{ring}]}.
    → [{trang_thai, nguon, o, geom: Polygon (mét cục bộ, đã cắt lưới CELL m)}], thứ tự cố định."""
    sua = sua or {}
    pieces = []
    for c in cells:
        i = c['i']
        ce = centres[i]
        cp = (ce['x'], ce['y'])
        tl = min(tims, key=lambda t: t['line'].distance(Point(cp)))
        s_c, _ = so(tl['line'], cp)
        for p in c.get('paved_real') or []:
            st = phan_loai(p, i)
            if st is None:
                continue
            edges = [v for k, v in p.items() if _is_pl(v) and k not in ('axis', 'edge_centre', 'edge')]
            if len(edges) < 2:
                continue  # chỉ có mô tả chữ → phải đo bằng tay trong sua.json
            e1, e2 = edges[0], edges[1]
            so1 = [so(tl['line'], q) for q in e1]
            so2 = [so(tl['line'], q) for q in e2]
            o1 = stt.median(o for _, o in so1); o2 = stt.median(o for _, o in so2)
            lim = (tl['logioi'] or 60) / 2 + 15
            song_song = (abs(o1) <= lim and abs(o2) <= lim
                         and max(abs(a[1] - b[1]) for a, b in zip(so1, so2)) < 30
                         and max(abs(q[1] - o1) for q in so1) < 6 and max(abs(q[1] - o2) for q in so2) < 6)
            ss = [s for s, _ in so1 + so2]
            rec = {'o': i, 'tim': tl['tim'], 'part': tl['part'], 'st': st, 'line': tl['line']}
            if song_song:
                rec.update(kieu='dai', s0=max(min(ss), s_c - 118), s1=min(max(ss), s_c + 118), lo=min(o1, o2), hi=max(o1, o2))
            else:
                poly = Polygon(e1 + e2[::-1]).buffer(0)
                if poly.area < 1:
                    poly = Polygon(e1 + e2).buffer(0)
                rec.update(kieu='da-giac', poly=poly)
            pieces.append(rec)

    # mặt cắt chuẩn mỗi (tim, phía) = trung vị các đoạn ĐÃ LÀM
    chuan = {}
    for p in pieces:
        if p['kieu'] == 'dai' and p['st'] == 'da-lam':
            chuan.setdefault((p['tim'], p['part'], 1 if p['lo'] + p['hi'] > 0 else -1), []).append((p['lo'], p['hi']))
    chuan = {k: (stt.median(a for a, _ in v), stt.median(b for _, b in v)) for k, v in chuan.items()}

    by = {st: [] for st in ORDER}
    for p in pieces:
        if p['kieu'] == 'da-giac':
            g = p['poly']
        else:
            side = 1 if p['lo'] + p['hi'] > 0 else -1
            lo, hi = p['lo'], p['hi']
            ch = chuan.get((p['tim'], p['part'], side))
            if p['st'] in ('da-lam', 'dang-lam') and ch and abs((ch[0] + ch[1]) / 2 - (lo + hi) / 2) < 8:
                lo, hi = ch
            g = band(p['line'], p['s0'], p['s1'], lo, hi)
            if g is None:
                continue
            if p['st'] in ('da-lam', 'dang-lam'):
                bx = band(p['line'], p['s0'], p['s1'], lo - (3 if side < 0 else 0), hi + (3 if side > 0 else 0))
                cut = bx.intersection(ifc_duong) if bx is not None else None
                if cut is not None and cut.area >= 0.6 * g.area:
                    g = cut  # mép ngoài theo IFC
        for poly in getattr(g, 'geoms', [g]):
            if poly.geom_type == 'Polygon' and poly.area >= 5:
                by[p['st']].append(poly)

    lop = {}
    for st in ORDER:
        if by[st]:
            lop[st] = unary_union([x.buffer(1.5, join_style=2) for x in by[st]]).buffer(-1.5, join_style=2)
    for t in sua.get('them', []):
        pg = Polygon(t['ring']).buffer(0)
        lop[t['trang_thai']] = pg if t['trang_thai'] not in lop else lop[t['trang_thai']].union(pg)
    if sua.get('bo'):
        bo = unary_union([Polygon(b['ring']).buffer(0) for b in sua['bo']])
        lop = {k: v.difference(bo) for k, v in lop.items()}

    out, taken = [], None
    keys = sorted(centres)
    for st in ORDER:
        if st not in lop:
            continue
        gm = lop[st] if taken is None else lop[st].difference(taken)
        taken = lop[st] if taken is None else taken.union(lop[st])
        for poly in getattr(gm, 'geoms', [gm]):
            if poly.geom_type != 'Polygon' or poly.area < 5:
                continue
            poly = poly.simplify(0.2)
            for q in cat_luoi(poly):
                c = q.centroid
                o = min(keys, key=lambda k: math.hypot(centres[k]['x'] - c.x, centres[k]['y'] - c.y))
                out.append({'trang_thai': st, 'nguon': NGUON[st], 'o': o, 'geom': q})
    out.sort(key=lambda r: (ORDER.index(r['trang_thai']), round(r['geom'].centroid.x, 1), round(r['geom'].centroid.y, 1)))
    return out


# ---------------------------------------------------------------- xuất GeoJSON (lon/lat, đỉnh có z)
def to_geojson(pieces, to_ll, zs=None):
    """Mỗi đỉnh [lon, lat, z] khi zs(điểm) có cao độ; đỉnh thiếu z lấy trung vị z của mảnh; mảnh không có z nào → toạ độ 2D.
    properties: trang_thai, nguon, o, cao_do (trung vị z hoặc null), dien_tich_m2."""
    feats = []
    for p in pieces:
        coords, med = coords_co_z(p['geom'], to_ll, zs)
        feats.append({'type': 'Feature', 'geometry': {'type': 'Polygon', 'coordinates': coords},
                      'properties': {'trang_thai': p['trang_thai'], 'nguon': p['nguon'], 'o': p['o'],
                                     'cao_do': round(med, 3) if med is not None else None, 'dien_tich_m2': round(p['geom'].area, 1)}})
    return {'type': 'FeatureCollection', 'features': feats}


# ---------------------------------------------------------------- dòng lệnh
def main(argv=None):
    import ifc_geo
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
    ifc_duong = unary_union([s['poly'] for s in slabs if s['loai'] == 'duong'])
    da = os.path.join(base, 'ifc', 'do-anh')
    cells = []
    for fn in sorted(os.listdir(da)):
        if fn.startswith('danh-gia-'):
            cells += json.load(open(os.path.join(da, fn), encoding='utf-8'))
    centres = {c['i']: c for c in json.load(open(os.path.join(da, 'o.json'), encoding='utf-8'))}
    sp = os.path.join(da, 'sua.json')
    sua = json.load(open(sp, encoding='utf-8')) if os.path.exists(sp) else {}

    pieces = build(tims_from_nen(nen, to_xy), ifc_duong, cells, centres, sua)
    fc = to_geojson(pieces, to_ll, lambda pts: zs(pts))
    fc['ghi_chu'] = 'Sinh bởi scripts/ifc/giao_thong_hien_trang.py; đỉnh [lon, lat, z IFC (m)]; không sửa tay'
    out = os.path.join(base, 'ifc', 'giao-thong-hien-trang.json')
    tmp = out + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(fc, f, ensure_ascii=False)
    os.replace(tmp, out)
    ha = {st: round(sum(p['geom'].area for p in pieces if p['trang_thai'] == st) / 1e4, 2) for st in ORDER}
    n3 = sum(1 for f in fc['features'] if len(f['geometry']['coordinates'][0][0]) == 3)
    print(f'{len(pieces)} mảnh ({n3} có z IFC) → {out}\ndiện tích (ha): {ha}')


if __name__ == '__main__':
    main()
