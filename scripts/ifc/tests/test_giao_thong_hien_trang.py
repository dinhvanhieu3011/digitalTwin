import os, sys, unittest
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import giao_thong_hien_trang as G

TIMS = [{'tim': 0, 'part': 0, 'logioi': 103, 'line': LineString([(0, 0), (400, 0)])}]
IFC = box(-10, -37.7, 410, 37.7)            # mặt đường IFC tô kín cả hành lang, kể cả dải giữa


def road(desc, lo, hi, x0, x1, kind='paved', w=None):
    return {'desc': desc, 'kind': kind, 'offsets_m': [lo, hi], 'edge_a': [[x0, lo], [x1, lo]], 'edge_b': [[x0, hi], [x1, hi]], 'width_m': w or abs(hi - lo)}


def cell(i, *pieces):
    return {'i': i, 'paved_real': list(pieces)}


def union(pieces, st=None):
    return unary_union([p['geom'] for p in pieces if st is None or p['trang_thai'] == st])


class TestBuild(unittest.TestCase):
    def test_dai_giua_khong_la_duong(self):
        cells = [cell(8, road('Bắc gom', 27.5, 38, 100, 300), road('Nam gom', -38, -27.5, 100, 300),
                      road('median fill', -20, 20, 100, 300, kind='earthwork'))]
        out = G.build(TIMS, IFC, cells, {8: {'x': 200, 'y': 0}})
        u = union(out)
        self.assertGreater(u.area, 3500)
        self.assertEqual(u.intersection(box(-1e3, -26, 1e3, 26)).area, 0)         # dải giữa trống
        self.assertLessEqual(u.bounds[3], 37.7 + 1e-6)                            # mép ngoài cắt theo IFC
        self.assertTrue(all(p['nguon'] == 'ifc+anh' and p['trang_thai'] == 'da-lam' for p in out))

    def test_dang_lam_theo_mat_cat_chuan(self):
        xong = [cell(i, road('Bắc gom', 27, 37, c - 60, c + 60)) for i, c in ((5, 60), (6, 120), (7, 180))]
        dang = cell(9, dict(road('nền đang thi công', 20, 45, 250, 400), trang_thai='đang thi công'))
        out = G.build(TIMS, IFC, xong + [dang], {5: {'x': 60, 'y': 0}, 6: {'x': 120, 'y': 0}, 7: {'x': 180, 'y': 0}, 9: {'x': 330, 'y': 0}})
        d = union(out, 'dang-lam')
        self.assertGreater(d.area, 1000)
        self.assertGreaterEqual(d.bounds[1], 26.5)
        self.assertLessEqual(d.bounds[3], 37.7 + 1e-6)
        self.assertTrue(all(p['nguon'] == 'mat-cat-chuan' for p in out if p['trang_thai'] == 'dang-lam'))

    def test_bo_san_nen_lang_tam(self):
        cells = [cell(1, road('fill', 27, 37, 100, 300, kind='earthwork')),
                 cell(2, road('Village concrete road', 27, 31, 100, 300)),
                 cell(3, road('Existing public road', 27, 31, 100, 300, w=4)),          # hiện hữu < 8 m = ngõ
                 cell(31, road('Single wide road bed', 27, 37, 100, 300))]               # đường tạm
        centres = {i: {'x': 200, 'y': 0} for i in (1, 2, 3, 31)}
        self.assertEqual(G.build(TIMS, IFC, cells, centres), [])

    def test_sua_them_va_bo(self):
        cells = [cell(8, road('Bắc gom', 27.5, 38, 100, 300))]
        sua = {'them': [{'trang_thai': 'da-lam', 'ring': [[500, 100], [520, 100], [520, 110], [500, 110]]}],
               'bo': [{'ring': [[150, 20], [200, 20], [200, 45], [150, 45]]}]}
        out = G.build(TIMS, IFC, cells, {8: {'x': 200, 'y': 0}}, sua)
        u = union(out)
        self.assertGreater(u.intersection(box(500, 100, 520, 110)).area, 190)
        self.assertEqual(u.intersection(box(150, 20, 200, 45)).area, 0)
        self.assertGreater(u.intersection(box(210, 20, 290, 45)).area, 700)

    def test_manh_cat_luoi_va_co_lo(self):
        ring = [[0, 100], [100, 100], [100, 200], [0, 200]]
        hole = [[40, 140], [60, 140], [60, 160], [40, 160]]
        sua = {'them': [], 'bo': [{'ring': hole}]}
        sua['them'] = [{'trang_thai': 'hien-huu', 'ring': ring}]
        out = G.build(TIMS, IFC, [], {1: {'x': 50, 'y': 150}}, sua)
        self.assertTrue(all(p['geom'].bounds[2] - p['geom'].bounds[0] <= G.CELL + 1e-6 for p in out))
        self.assertAlmostEqual(union(out).area, 100 * 100 - 20 * 20, delta=1.0)


class TestGeoJson(unittest.TestCase):
    def piece(self):
        return [{'trang_thai': 'da-lam', 'nguon': 'ifc+anh', 'o': 5, 'geom': Polygon([(0, 0), (10, 0), (10, 10), (0, 10)])}]

    def test_z_theo_dinh(self):
        fc = G.to_geojson(self.piece(), lambda x, y: (106.0 + x / 1e5, 21.0 + y / 1e5), lambda pts: [2.0 + 0.01 * p[0] for p in pts])
        ring = fc['features'][0]['geometry']['coordinates'][0]
        self.assertTrue(all(len(c) == 3 for c in ring))
        self.assertAlmostEqual(ring[1][2], 2.1, places=3)       # đỉnh (10, 0)
        self.assertAlmostEqual(fc['features'][0]['properties']['cao_do'], 2.05, delta=0.06)

    def test_thieu_z_thi_2d(self):
        fc = G.to_geojson(self.piece(), lambda x, y: (106.0, 21.0), lambda pts: [None] * len(pts))
        self.assertTrue(all(len(c) == 2 for c in fc['features'][0]['geometry']['coordinates'][0]))
        self.assertIsNone(fc['features'][0]['properties']['cao_do'])

    def test_dinh_thieu_z_lay_trung_vi(self):
        fc = G.to_geojson(self.piece(), lambda x, y: (106.0 + x, 21.0 + y), lambda pts: [3.0 if i == 0 else None for i in range(len(pts))])
        self.assertTrue(all(len(c) == 3 and c[2] == 3.0 for c in fc['features'][0]['geometry']['coordinates'][0]))


if __name__ == '__main__':
    unittest.main()
