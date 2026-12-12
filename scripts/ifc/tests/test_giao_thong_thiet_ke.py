import os, sys, unittest
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import giao_thong_thiet_ke as T


def hop(pieces, loai):
    return unary_union([p['geom'] for p in pieces if p['loai'] == loai])


class TestBuild(unittest.TestCase):
    def test_cat_luoi(self):
        out = T.build([{'loai': 'duong', 'poly': box(0, 0, 50, 10)}])
        self.assertTrue(out)
        self.assertTrue(all(p['loai'] == 'duong' for p in out))
        for p in out:
            x0, y0, x1, y1 = p['geom'].bounds
            k = int(x0 // 20 + 1e-9)
            self.assertTrue(k * 20 - 1e-6 <= x0 and x1 <= (k + 1) * 20 + 1e-6)
            k = int(y0 // 20 + 1e-9)
            self.assertTrue(k * 20 - 1e-6 <= y0 and y1 <= (k + 1) * 20 + 1e-6)
        self.assertAlmostEqual(sum(p['geom'].area for p in out), 500, delta=0.5)

    def test_he_tru_duong(self):
        out = T.build([{'loai': 'duong', 'poly': box(0, 0, 40, 10)}, {'loai': 'he', 'poly': box(0, 8, 40, 14)}])
        he, duong = hop(out, 'he'), hop(out, 'duong')
        self.assertAlmostEqual(he.area, 160, delta=1)         # 240 − phần chồng 80 thuộc đường
        self.assertLess(he.intersection(duong).area, 0.01)

    def test_thu_tu_on_dinh(self):
        slabs = [{'loai': 'he', 'poly': box(0, 10, 45, 14)}, {'loai': 'duong', 'poly': box(0, 0, 45, 10)},
                 {'loai': 'duong', 'poly': box(60, 0, 80, 10)}]
        a = T.build(slabs)
        b = T.build(slabs[::-1])
        key = lambda out: [(p['loai'], round(p['geom'].centroid.x, 1), round(p['geom'].centroid.y, 1)) for p in out]
        self.assertEqual(key(a), key(b))
        loai = [p['loai'] for p in a]
        self.assertEqual(loai, sorted(loai, key=lambda v: v != 'duong'))
        self.assertIn('he', loai)

    def test_bo_vun(self):
        out = T.build([{'loai': 'duong', 'poly': box(0, 0, 20.3, 10)}])
        self.assertEqual(len(out), 2)                          # mảnh 3 m² giữ
        out2 = T.build([{'loai': 'duong', 'poly': box(0, 0, 20.03, 10)}])
        self.assertEqual(len(out2), 1)                         # vụn 0,3 m² bỏ
        self.assertTrue(all(p['geom'].area >= 0.5 for p in out + out2))


class TestGeoJson(unittest.TestCase):
    def piece(self):
        return [{'loai': 'duong', 'geom': box(0, 0, 10, 10)}]

    def test_to_geojson_z(self):
        ll = lambda x, y: (106.0 + x / 1e5, 21.0 + y / 1e5)
        zl = lambda pts: [2.0, None, 2.2] + [2.0] * (len(pts) - 3)
        fc = T.to_geojson(self.piece(), ll, zl)
        ring = fc['features'][0]['geometry']['coordinates'][0]
        self.assertTrue(all(len(c) == 3 for c in ring))
        med = ring[1][2]
        self.assertEqual(med, 2.0)                             # trung vị 2,0 / 2,2 / 2,0 …
        pr = fc['features'][0]['properties']
        self.assertEqual(set(pr), {'loai', 'cao_do', 'dien_tich_m2'})
        self.assertEqual(pr['loai'], 'duong')
        self.assertAlmostEqual(pr['dien_tich_m2'], 100, delta=0.1)
        fc2 = T.to_geojson(self.piece(), ll, None)
        self.assertTrue(all(len(c) == 2 for c in fc2['features'][0]['geometry']['coordinates'][0]))
        self.assertIsNone(fc2['features'][0]['properties']['cao_do'])


class TestTimNgoaiMat(unittest.TestCase):
    TIMS = [{'line': LineString([(0, 0), (100, 0)])}]
    MAT = box(-5, -5, 60, 5)

    def test_tim_ngoai_mat(self):
        self.assertAlmostEqual(T.tim_ngoai_mat(self.TIMS, self.MAT, box(-10, -10, 200, 10)), 40, delta=4)
        self.assertAlmostEqual(T.tim_ngoai_mat(self.TIMS, self.MAT, box(70, -10, 200, 10)), 40, delta=4)
        self.assertEqual(T.tim_ngoai_mat(self.TIMS, self.MAT, box(-10, -10, 50, 10)), 0)


if __name__ == '__main__':
    unittest.main()
