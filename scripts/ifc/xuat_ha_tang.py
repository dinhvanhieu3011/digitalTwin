"""Chạy cả chuỗi IFC hạ tầng → file trung gian cho bộ dựng tile (đợt 1).

Đầu vào (data/du-an/<id>/):  du-an.json, lo.json, ifc/giao-thong-hien-trang.json, ifc/goc/*.ifc
Đầu ra (chỉ thêm file mới): ifc/ha-tang/<bộ môn>.json (9), ifc/ha-tang/mang-<bộ môn>.json (5), ifc/cao-do-lo.json

    python scripts/ifc/xuat_ha_tang.py --du-an songkhoai [--data data] [--bo-mon cap-nuoc thoat-mua …] [--ngo-ghep 1.0] [--ngo-thiet-bi 1.0]

Hiệu chỉnh toạ độ theo file IFC: `scripts/ifc/hieu-chinh.json` (xem `hieu_chinh.py`), áp trước khi gán trạng thái và dựng đồ thị.
Có `--bo-mon` thì chỉ xuất các bộ môn đó (không tính lại cao độ lô). Một file IFC không mở được → thoát mã 1; file không có → cảnh báo, bỏ bộ môn.
"""
import argparse
import datetime
import json
import math
import os
import sys
import time
from collections import Counter

import numpy as np
from shapely.geometry import Polygon

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cao_do_lo
import ha_tang
import hieu_chinh
import ifc_geo
import mang
import trang_thai

MANG = ('thoat-mua', 'cap-nuoc', 'tai-su-dung', 'thoat-thai', 'dien-trung-the')
TRANG_THAI = ('da-lam', 'dang-lam', 'chua-lam')
NGUON_CAO_DO = 'nội suy từ mặt đường IFC, bán kính 40 m'


def ghi_json(duong_dan, noi_dung):
    """Ghi qua file tạm rồi đổi tên: không để lại file dở nếu bị ngắt giữa chừng."""
    os.makedirs(os.path.dirname(duong_dan), exist_ok=True)
    tam = duong_dan + '.tmp'
    with open(tam, 'w', encoding='utf-8') as fh:
        json.dump(noi_dung, fh, ensure_ascii=False, separators=(',', ':'))
    os.replace(tam, duong_dan)


def doc_json(duong_dan):
    with open(duong_dan, encoding='utf-8') as fh:
        return json.load(fh)


def to_xy_goc(goc):
    """Công thức equirectangular của `ifc_geo.make_local` (lon, lat → mét cục bộ); nhận cả mảng numpy."""
    kx = math.cos(goc['lat'] * math.pi / 180) * math.pi / 180 * 6378137
    ky = math.pi / 180 * 6378137
    return lambda lon, lat: ((lon - goc['lon']) * kx, (lat - goc['lat']) * ky)


def doc_manh(fc, to_xy):
    """GeoJSON mảnh đường (lon, lat, z) → [(đa giác mét cục bộ, trang_thai gốc)]."""
    kq = []
    for ft in fc['features']:
        g = ft['geometry']
        polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []
        for p in polys:
            vong = [[to_xy(c[0], c[1]) for c in r] for r in p]
            poly = Polygon(vong[0], vong[1:])
            if not poly.is_valid:
                poly = poly.buffer(0)
            if not poly.is_empty:
                kq.append((poly, ft['properties'].get('trang_thai')))
    return kq


def xuat_bo_mon(bo_mon, duong_ifc, local, manh, ngay, ra, ngo_ghep, ngo_thiet_bi, hc=None):
    """Một bộ môn: đọc IFC, hiệu chỉnh toạ độ, gán trạng thái, ghi `<bộ môn>.json` và (nếu có) `mang-<bộ môn>.json`. → dòng thống kê."""
    ds, tk = ha_tang.doc_doi_tuong(duong_ifc, bo_mon, local)
    if hc:
        hieu_chinh.dich(ds, hc['dx'], hc['dy'])
    trang_thai.gan(ds, manh)
    tk['theoTrangThai'] = dict(Counter(o['trangThai'] for o in ds))
    ghi_json(os.path.join(ra, f'{bo_mon}.json'),
             {'boMon': bo_mon, 'nguon': os.path.basename(duong_ifc), 'ngayXuat': ngay, 'hieuChinh': hc, 'doiTuong': ds, 'thongKe': tk})
    dong = {'boMon': bo_mon, 'thongKe': tk, 'mang': None}
    if bo_mon in MANG:
        g = mang.tu_hinh_hoc(ds, ngo_ghep, ngo_thiet_bi, bo_mon=bo_mon)
        ghi_json(os.path.join(ra, f'mang-{bo_mon}.json'), g)
        dong['mang'] = {k: g[k] for k in ('thanhPhan', 'tach', 'thietBiRoi', 'vong')}
        dong['mang'].update(nut=len(g['nut']), canh=len(g['canh']), tyLe=mang.ty_le_lon_nhat(g))
    return dong


def tinh_cao_do_lo(base, goc, local, du_an):
    lo = doc_json(os.path.join(base, 'lo.json'))['lo']
    to_arr = lambda lon, lat: to_xy_goc(goc)(np.asarray(lon, float), np.asarray(lat, float))
    zs = ifc_geo.ZSampler(ifc_geo._slabs(os.path.join(base, 'ifc', 'goc', '02_GiaoThong.ifc'), local))
    kq = cao_do_lo.tinh(lo, zs, to_arr)
    ghi_json(os.path.join(base, 'ifc', 'cao-do-lo.json'),
             {'nguon': NGUON_CAO_DO, 'caoDoGoc': du_an['ifc']['caoDoGoc'], 'lo': kq})
    return kq, len(lo)


def in_bang(dong, cao_do, tong_lo):
    print('\n=== Thống kê theo bộ môn ===')
    for d in dong:
        tk = d['thongKe']
        print(f"{d['boMon']}: tổng {tk['tong']}, boQua {tk['boQua']}, phanPhu {tk['phanPhu']}, canhBao {len(tk['canhBao'])}")
        print('   theo loại:', ', '.join(f'{k} {v}' for k, v in sorted(tk['theoLoai'].items())))
        tt = tk['theoTrangThai']
        print('   theo trạng thái:', ', '.join(f'{k} {tt.get(k, 0)}' for k in TRANG_THAI))
        m = d['mang']
        if m:
            print(f"   mạng: nút {m['nut']}, cạnh {m['canh']}, thành phần {m['thanhPhan']}, tách {m['tach']}, "
                  f"thiết bị rời {m['thietBiRoi']}, vòng {m['vong']}, thành phần lớn nhất {m['tyLe']:.1%} chiều dài")
    if cao_do is not None:
        zs = [v['z'] for v in cao_do.values()]
        khoang = f'z {min(zs):.2f} … {max(zs):.2f} m' if zs else 'không có'
        print(f'\ncao độ lô: {len(cao_do)}/{tong_lo} lô có giá trị, {khoang}')


def main(argv=None):
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--du-an', required=True)
    ap.add_argument('--data', default='data')
    ap.add_argument('--bo-mon', nargs='+', choices=sorted(ha_tang.BO_MON), help='chỉ xuất các bộ môn này (mặc định: cả 9, kèm cao độ lô)')
    ap.add_argument('--ngo-ghep', type=float, default=1.0, help='ngưỡng ghép đầu ống với ống khác (m)')
    ap.add_argument('--ngo-thiet-bi', type=float, default=1.0, help='ngưỡng thiết bị chạm ống, cộng nửa đường chéo đáy (m)')
    a = ap.parse_args(argv)
    t0 = time.time()
    base = os.path.join(a.data, 'du-an', a.du_an)
    du_an = doc_json(os.path.join(base, 'du-an.json'))
    goc = du_an['goc']
    local = ifc_geo.make_local(goc)
    manh = doc_manh(doc_json(os.path.join(base, 'ifc', 'giao-thong-hien-trang.json')), to_xy_goc(goc))
    ra = os.path.join(base, 'ifc', 'ha-tang')
    try:
        bang_hc = hieu_chinh.doc()
    except ValueError as e:
        print(f'LỖI: file hiệu chỉnh: {e}', file=sys.stderr)
        return 1
    ngay = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    dong, loi = [], []
    for bo_mon in a.bo_mon or ha_tang.BO_MON:
        duong_ifc = os.path.join(base, 'ifc', 'goc', ha_tang.BO_MON[bo_mon])
        if not os.path.exists(duong_ifc):
            print(f'CẢNH BÁO: không có {duong_ifc}, bỏ bộ môn {bo_mon}', file=sys.stderr)
            continue
        t1 = time.time()
        try:
            dong.append(xuat_bo_mon(bo_mon, duong_ifc, local, manh, ngay, ra, a.ngo_ghep, a.ngo_thiet_bi,
                                  hieu_chinh.lay(bang_hc, bo_mon)))
        except Exception as e:  # file hỏng: làm nốt các bộ môn khác rồi thoát mã 1
            loi.append(bo_mon)
            print(f'LỖI: không đọc được {duong_ifc}: {type(e).__name__}: {e}', file=sys.stderr)
            continue
        print(f'{bo_mon}: xong trong {time.time() - t1:.0f} s')
    cao_do, tong_lo = None, 0
    if not a.bo_mon:
        try:
            cao_do, tong_lo = tinh_cao_do_lo(base, goc, local, du_an)
        except Exception as e:
            loi.append('cao-do-lo')
            print(f'LỖI: cao độ lô: {type(e).__name__}: {e}', file=sys.stderr)
    in_bang(dong, cao_do, tong_lo)
    print(f'\ntổng thời gian {time.time() - t0:.0f} s')
    return 1 if loi else 0


if __name__ == '__main__':
    sys.exit(main())
