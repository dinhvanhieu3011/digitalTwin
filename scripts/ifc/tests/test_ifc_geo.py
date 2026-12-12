import os, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import ifc_geo

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
GOC = {'lon': 106.82580466, 'lat': 20.98035842}
IFC = os.path.join(ROOT, 'data', 'du-an', 'songkhoai', 'ifc', 'goc', '02_GiaoThong.ifc')


class TestIfcGeo(unittest.TestCase):
    def test_xy_ll_khop_proj_js(self):
        # Giá trị đo từ JS: makeEllipsoidProjection(20.9803584185, 106.82580465999999).toXY(lon0 + 0.01, lat0 + 0.01)
        g = {'lon': 106.82580465999999, 'lat': 20.9803584185}
        to_xy, to_ll = ifc_geo.xy_ll(g)
        x, y = to_xy(g['lon'] + 0.01, g['lat'] + 0.01)
        self.assertAlmostEqual(x, 1039.8399696102347, delta=1e-6)
        self.assertAlmostEqual(y, 1107.1677227825703, delta=1e-6)
        lon, lat = to_ll(x, y)
        self.assertAlmostEqual(lon, g['lon'] + 0.01, delta=1e-9)
        self.assertAlmostEqual(lat, g['lat'] + 0.01, delta=1e-9)
        # nhận mảng numpy
        import numpy as np
        xs, ys = to_xy(np.array([g['lon'], g['lon'] + 0.01]), np.array([g['lat'], g['lat'] + 0.01]))
        self.assertAlmostEqual(float(xs[1]), x, delta=1e-9)
        self.assertAlmostEqual(float(ys[0]), 0.0, delta=1e-9)

    def test_make_local_known_point(self):
        x, y = ifc_geo.make_local(GOC)(403710.791, 2321062.315)
        self.assertLess(abs(x), 5)
        self.assertLess(abs(y - 3.0), 1.0)

    @unittest.skipUnless(os.path.exists(IFC), 'thiếu 02_GiaoThong.ifc')
    def test_slab_footprints_real_file(self):
        sl = ifc_geo.slab_footprints(IFC, ifc_geo.make_local(GOC))
        duong = [s for s in sl if s['loai'] == 'duong']
        he = [s for s in sl if s['loai'] == 'he']
        self.assertEqual(len(duong), 1)
        # 940861 ở hệ cầu cũ; hệ ellipsoid (= cảnh) ngắn Bắc–Nam ~0,54 % → 940861 × 0,9946 × 1,0004 ≈ 936169
        self.assertLess(abs(duong[0]['poly'].area - 936169), 100)
        self.assertEqual(len(he), 11)
        self.assertTrue(2.0 <= duong[0]['z_median'] <= 2.3)

    @unittest.skipUnless(os.path.exists(IFC), 'thiếu 02_GiaoThong.ifc')
    def test_z_at_road_surface(self):
        local = ifc_geo.make_local(GOC)
        sl = ifc_geo.slab_footprints(IFC, local)
        zs = ifc_geo.z_at(IFC, local, [(-1800.0, 60.0), (9e5, 9e5)])
        self.assertIsNone(zs[1])
        if zs[0] is not None:
            self.assertTrue(1.5 < zs[0] < 5.5)


if __name__ == '__main__':
    unittest.main()
