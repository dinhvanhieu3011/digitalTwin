"""Chạy cả chuỗi IFC hạ tầng → file trung gian cho bộ dựng tile (đợt 1).

Đầu vào (data/du-an/<id>/):  du-an.json, lo.json, ifc/giao-thong-hien-trang.json, ifc/goc/*.ifc
Đầu ra (chỉ thêm file mới): ifc/ha-tang/<bộ môn>.json (9) + mat-nuoc.json (kênh/hồ từ 04_HoDieuHoa_Kenh.ifc), ifc/ha-tang/mang-<bộ môn>.json (5), ifc/cao-do-lo.json

    python scripts/ifc/xuat_ha_tang.py --du-an songkhoai [--data data] [--bo-mon cap-nuoc thoat-mua …] [--ngo-ghep 1.0] [--ngo-thiet-bi 1.0]

Hiệu chỉnh toạ độ theo file IFC: `scripts/ifc/hieu-chinh.json` (xem `hieu_chinh.py`), áp trước khi gán trạng thái và dựng đồ thị.
Có `--bo-mon` thì chỉ xuất các bộ môn đó (không tính lại cao độ lô: đọc `cao-do-lo.json` đã có). Một file IFC không mở được → thoát mã 1;
file không có → cảnh báo, bỏ bộ môn.
Mỗi nút đồ thị mạng có `zMat` (cao độ mặt đất thật tại nút, xem `mang.z_mat`): mặt đường IFC, không thì cao độ lô chứa nút
(lô mặt nước không nâng, như bộ dựng tile), không thì `du-an.json` `ifc.caoDoGoc`.
"""
import argparse
import datetime
import json
import os
import sys
import time
from collections import Counter

import numpy as np
from shapely.geometry import Polygon, shape

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cao_do_lo
import ha_tang
import hieu_chinh
import ifc_geo
import mang
import mat_nuoc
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
    """lon, lat → mét cục bộ của cảnh (`ifc_geo.xy_ll`); nhận cả mảng numpy."""
    return ifc_geo.xy_ll(goc)[0]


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


LOP_NUOC = ('DAT_KHAC_Songsuoi_HT', 'DAT_KHAC_Honuoc_HT')  # = LOP_NUOC của server/tiles/publish.mjs: lô nước không nâng theo cao độ

def mat_dat_lo(lo, cao_do, to_xy):
    """[(đa giác shapely mét cục bộ, z thật)] của các lô có cao độ trong `cao_do` ({mã: {'z'}}), trừ lô mặt nước."""
    kq = []
    for l in lo:
        e = (cao_do or {}).get(l['ma'])
        if not e or not l.get('geom') or (l.get('chiTieu') or {}).get('phanLop') in LOP_NUOC:
            continue
        g = shape(l['geom'])
        for p in (g.geoms if hasattr(g, 'geoms') else [g]):
            vong = [list(zip(*to_xy(np.array([c[0] for c in r.coords]), np.array([c[1] for c in r.coords])))) for r in [p.exterior, *p.interiors]]
            poly = Polygon(vong[0], vong[1:])
            if not poly.is_valid:
                poly = poly.buffer(0)
            if not poly.is_empty:
                kq.append((poly, float(e['z'])))
    return kq

def diem_mat_dat(o):
    """Điểm (x, y) lấy cao độ mặt đất của đối tượng: thiết bị → `vt`; tuyến (ống, cống) → trung điểm trục theo chiều dài; không có → None."""
    if o.get('vt'):
        return float(o['vt'][0]), float(o['vt'][1])
    truc = o.get('truc') or []
    if len(truc) < 2:
        return None
    canh = [(a, b, float(np.hypot(b[0] - a[0], b[1] - a[1]))) for a, b in zip(truc, truc[1:])]
    con = sum(L for *_, L in canh) / 2
    for a, b, L in canh:
        if con <= L:
            t = con / L if L > 0 else 0.0
            return float(a[0] + (b[0] - a[0]) * t), float(a[1] + (b[1] - a[1]) * t)
        con -= L
    return float(truc[-1][0]), float(truc[-1][1])

def gan_z_mat(ds, mat_dat):
    """Thêm `zMat` (cao độ mặt đất thật, `mang.z_mat`) cho thiết bị (tại `vt`) và tuyến (tại trung điểm trục) — một lần gọi cho cả bộ môn."""
    co = [(o, p) for o in ds for p in [diem_mat_dat(o)] if p is not None]
    for (o, _), z in zip(co, mang.z_mat([p for _, p in co], *mat_dat)):
        o['zMat'] = z

def xuat_bo_mon(bo_mon, duong_ifc, local, manh, ngay, ra, ngo_ghep, ngo_thiet_bi, hc=None, mat_dat=None):
    """Một bộ môn: đọc IFC, hiệu chỉnh toạ độ, gán trạng thái, ghi `<bộ môn>.json` và (nếu có) `mang-<bộ môn>.json`. → dòng thống kê.
    `mat_dat` = (ZSampler | None, [(đa giác lô, z)], caoDoGoc): gán `zMat` cho thiết bị, tuyến và nút đồ thị; None → không gán."""
    ds, tk = ha_tang.doc_doi_tuong(duong_ifc, bo_mon, local)
    if hc:
        hieu_chinh.dich(ds, hc['dx'], hc['dy'])
    trang_thai.gan(ds, manh)
    if mat_dat:  # cao độ mặt đất tại thiết bị / trung điểm tuyến, một lần cho cả bộ môn
        gan_z_mat(ds, mat_dat)
    tk['theoTrangThai'] = dict(Counter(o['trangThai'] for o in ds))
    ghi_json(os.path.join(ra, f'{bo_mon}.json'),
             {'boMon': bo_mon, 'nguon': os.path.basename(duong_ifc), 'ngayXuat': ngay, 'hieuChinh': hc, 'doiTuong': ds, 'thongKe': tk})
    dong = {'boMon': bo_mon, 'thongKe': tk, 'mang': None}
    if bo_mon in MANG:
        g = mang.tu_hinh_hoc(ds, ngo_ghep, ngo_thiet_bi, bo_mon=bo_mon)
        if mat_dat:
            mang.gan_z_mat(g, *mat_dat)
        ghi_json(os.path.join(ra, f'mang-{bo_mon}.json'), g)
        dong['mang'] = {k: g[k] for k in ('thanhPhan', 'tach', 'thietBiRoi', 'vong')}
        dong['mang'].update(nut=len(g['nut']), canh=len(g['canh']), tyLe=mang.ty_le_lon_nhat(g))
    return dong


def xuat_mat_nuoc(duong_ifc, local, ngay, ra, hc=None):
    """Mặt nước: đọc IFC, hiệu chỉnh toạ độ, ghi `mat-nuoc.json` (luôn `da-lam`, không có zMat/mạng). → dòng thống kê."""
    ds, tk = mat_nuoc.doc_mat_nuoc(duong_ifc, local)
    if hc:
        hieu_chinh.dich(ds, hc['dx'], hc['dy'])
        mat_nuoc.dich_vanh(ds, hc['dx'], hc['dy'])
    tk['theoTrangThai'] = dict(Counter(o['trangThai'] for o in ds))
    ghi_json(os.path.join(ra, f'{mat_nuoc.BO_MON}.json'),
             {'boMon': mat_nuoc.BO_MON, 'nguon': os.path.basename(duong_ifc), 'ngayXuat': ngay, 'hieuChinh': hc, 'doiTuong': ds, 'thongKe': tk})
    return {'boMon': mat_nuoc.BO_MON, 'thongKe': tk, 'mang': None}


def to_arr_goc(goc):
    f = to_xy_goc(goc)
    return lambda lon, lat: f(np.asarray(lon, float), np.asarray(lat, float))

def tinh_cao_do_lo(base, goc, du_an, lo, zs):
    kq = cao_do_lo.tinh(lo, zs, to_arr_goc(goc))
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
        if tk.get('dienTichTheoLoai'):
            print('   diện tích (m²):', ', '.join(f'{k} {v:.0f}' for k, v in sorted(tk['dienTichTheoLoai'].items())))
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
    ap.add_argument('--bo-mon', nargs='+', choices=sorted([*ha_tang.BO_MON, mat_nuoc.BO_MON]), help='chỉ xuất các bộ môn này (mặc định: cả 9 + mat-nuoc, kèm cao độ lô)')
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
    # mặt đường IFC (một lần, ~100 s): cho cao độ lô và cho zMat của nút đồ thị mạng
    cao_do, tong_lo, zs = None, 0, None
    lo = doc_json(os.path.join(base, 'lo.json'))['lo']
    try:
        t1 = time.time()
        zs = ifc_geo.ZSampler(ifc_geo._slabs(os.path.join(base, 'ifc', 'goc', '02_GiaoThong.ifc'), local))
        print(f'mặt đường IFC: {len(zs.t)} tam giác, {time.time() - t1:.0f} s')
    except Exception as e:
        loi.append('mat-duong')
        print(f'LỖI: mặt đường IFC: {type(e).__name__}: {e}', file=sys.stderr)
    if not a.bo_mon and zs is not None:
        try:
            cao_do, tong_lo = tinh_cao_do_lo(base, goc, du_an, lo, zs)
        except Exception as e:
            loi.append('cao-do-lo')
            print(f'LỖI: cao độ lô: {type(e).__name__}: {e}', file=sys.stderr)
    if cao_do is None:  # --bo-mon hoặc lỗi: dùng cao độ lô đã xuất lần trước (nếu có)
        p_cdl = os.path.join(base, 'ifc', 'cao-do-lo.json')
        cdl = doc_json(p_cdl)['lo'] if os.path.exists(p_cdl) else {}
    else:
        cdl = cao_do
    mat_dat = (zs, mat_dat_lo(lo, cdl, to_xy_goc(goc)), du_an['ifc']['caoDoGoc'])
    for bo_mon in a.bo_mon or [*ha_tang.BO_MON, mat_nuoc.BO_MON]:
        duong_ifc = os.path.join(base, 'ifc', 'goc', mat_nuoc.FILE_IFC if bo_mon == mat_nuoc.BO_MON else ha_tang.BO_MON[bo_mon])
        if not os.path.exists(duong_ifc):
            print(f'CẢNH BÁO: không có {duong_ifc}, bỏ bộ môn {bo_mon}', file=sys.stderr)
            continue
        t1 = time.time()
        try:
            if bo_mon == mat_nuoc.BO_MON:
                dong.append(xuat_mat_nuoc(duong_ifc, local, ngay, ra, hieu_chinh.lay(bang_hc, bo_mon)))
            else:
                dong.append(xuat_bo_mon(bo_mon, duong_ifc, local, manh, ngay, ra, a.ngo_ghep, a.ngo_thiet_bi,
                                        hieu_chinh.lay(bang_hc, bo_mon), mat_dat))
        except Exception as e:  # file hỏng: làm nốt các bộ môn khác rồi thoát mã 1
            loi.append(bo_mon)
            print(f'LỖI: không đọc được {duong_ifc}: {type(e).__name__}: {e}', file=sys.stderr)
            continue
        print(f'{bo_mon}: xong trong {time.time() - t1:.0f} s')
    in_bang(dong, cao_do, tong_lo)
    print(f'\ntổng thời gian {time.time() - t0:.0f} s')
    return 1 if loi else 0


if __name__ == '__main__':
    sys.exit(main())
