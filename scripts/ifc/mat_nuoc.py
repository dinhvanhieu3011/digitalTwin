"""Mặt nước (kênh, hồ điều hoà, trạm bơm) từ `04_HoDieuHoa_Kenh.ifc` → danh sách đối tượng cho hồ sơ tài sản.

Hình lưới của IFC (toạ độ thế giới, VN-2000, mét) chiếu xuống mặt phẳng, hợp các tam giác thành đa giác; lấy đa giác lớn nhất.
Toạ độ ra: mét cục bộ của dự án (`ifc_geo.make_local`), z là cao độ thật (m). `vt` = tâm hộp bao 2D, z = đáy; `caoDo` = z lớn nhất (mặt nước).
"""
import unicodedata
from collections import Counter

import numpy as np
import shapely
from shapely.geometry import Polygon

import ifcopenshell
import ifcopenshell.geom

import ho_so

BO_MON = 'mat-nuoc'
FILE_IFC = '04_HoDieuHoa_Kenh.ifc'
TIEN_TO = (('kênh', 'kenh'), ('hồ', 'ho'), ('trạm bơm', 'tram-bom'))
KT_TOI_THIEU = 0.01
_MM = 3  # làm tròn đỉnh tới mm trước khi hợp tam giác: tránh vụn do sai số số thực


def _chuan(s):
    return unicodedata.normalize('NFC', s or '').strip()


def ten_doi_tuong(ten):
    """'Kênh 1:Kênh 1:353013' → 'Kênh 1' (phần trước dấu ':' đầu tiên, NFC)."""
    return _chuan(_chuan(ten).split(':')[0])


def phan_loai(ten):
    """Theo tiền tố tên: Kênh → kenh, Hồ → ho, Trạm bơm → tram-bom; còn lại 'khac'."""
    t = ten_doi_tuong(ten).lower()
    for tien_to, loai in TIEN_TO:
        if t.startswith(tien_to):
            return loai
    return 'khac'


def khoa_mat_nuoc(ten):
    """Khoá loại của mặt nước: 'mat-nuoc/<ten>'. Một nguồn cho Task 3."""
    return ho_so.khoa_loai(BO_MON, ten)


def _lam_tron(v, n=2):
    return round(float(v), n)


NHAN_HINH = ('opencascade', 'cgal')  # thử lần lượt: hồ sơ cong lạ (IfcTrimmedCurve lẫn độ / rad) làm opencascade hỏng mà cgal vẫn dựng được


def _tao_hinh(st, el, canh_bao=None):
    """`create_shape` với nhân mặc định; hỏng thì thử nhân kế tiếp (ghi một dòng vào `canh_bao`); hết nhân → ném lỗi đầu tiên."""
    loi = None
    for nhan in NHAN_HINH:
        try:
            s = ifcopenshell.geom.create_shape(st, el, geometry_library=nhan)
        except Exception as e:
            loi = loi or e
            continue
        if nhan != NHAN_HINH[0] and canh_bao is not None:
            canh_bao.append(f'{el.GlobalId} ({el.Name}): nhân {NHAN_HINH[0]} không dựng được, dùng nhân {nhan}')
        return s
    raise loi


def _hinh_the_gioi(st, el, local, canh_bao=None):
    """Phần tử → (đỉnh [[x, y, z]] mét cục bộ, tam giác [[i, j, k]])."""
    s = _tao_hinh(st, el, canh_bao)
    v = np.array(s.geometry.verts, float).reshape(-1, 3)
    t = np.array(s.geometry.faces, int).reshape(-1, 3)
    x, y = local(v[:, 0], v[:, 1])
    return np.column_stack([np.asarray(x, float), np.asarray(y, float), v[:, 2]]), t


def _da_giac_lon_nhat(v, t):
    """Hợp các tam giác chiếu xuống 2D → đa giác lớn nhất (None nếu suy biến hết)."""
    xy = np.round(v[:, :2], _MM)
    tam = []
    for a, b, c in t:
        p = Polygon([xy[a], xy[b], xy[c]])
        if p.area > 1e-9:  # tam giác đứng (mặt bên hộp) chiếu thành đoạn: bỏ
            tam.append(p if p.is_valid else p.buffer(0))
    if not tam:
        return None
    hop = shapely.union_all(tam)
    cac = list(hop.geoms) if hasattr(hop, 'geoms') else [hop]
    cac = [g for g in cac if g.geom_type == 'Polygon']
    return max(cac, key=lambda g: g.area) if cac else None


def doi_tuong_tu_phan_tu(st, el, local, canh_bao=None):
    """Một phần tử IFC → đối tượng mặt nước, hoặc None khi hình rỗng / suy biến."""
    v, t = _hinh_the_gioi(st, el, local, canh_bao)
    if not len(t):
        return None
    da = _da_giac_lon_nhat(v, t)
    if da is None:
        return None
    x0, y0, x1, y1 = da.bounds
    z0, z1 = float(v[:, 2].min()), float(v[:, 2].max())
    ten = ten_doi_tuong(el.Name)
    return {
        'ma': el.GlobalId, 'lop': el.is_a(), 'loai': phan_loai(el.Name), 'ten': ten, 'tenLoai': ten, 'khoaLoai': khoa_mat_nuoc(ten),
        'vt': [_lam_tron((x0 + x1) / 2), _lam_tron((y0 + y1) / 2), _lam_tron(z0)],
        'kt': [max(KT_TOI_THIEU, _lam_tron(x1 - x0)), max(KT_TOI_THIEU, _lam_tron(y1 - y0)), max(KT_TOI_THIEU, _lam_tron(z1 - z0))],
        'xoay': 0,
        'vanh': [[_lam_tron(a), _lam_tron(b)] for a, b in da.exterior.coords],
        'dienTich': _lam_tron(da.area), 'chuVi': _lam_tron(Polygon(da.exterior).length),
        'caoDo': _lam_tron(z1), 'trangThai': 'da-lam', 'thongSo': ho_so.thong_so(el),
    }


def doc_mat_nuoc(ifc_path, local):
    """File IFC → (danh sách đối tượng, thongKe cùng dạng với `ha_tang.doc_doi_tuong`)."""
    f = ifcopenshell.open(ifc_path)
    st = ifcopenshell.geom.settings()
    st.set('use-world-coords', True)
    kq, bo_qua, canh_bao = [], 0, []
    for el in f.by_type('IfcElement'):
        if el.is_a('IfcOpeningElement'):
            continue
        if el.Representation is None:
            bo_qua += 1
            continue
        try:
            o = doi_tuong_tu_phan_tu(st, el, local, canh_bao)
        except Exception as e:  # hình hỏng: bỏ phần tử, ghi cảnh báo
            o = None
            canh_bao.append(f'{el.GlobalId} ({el.Name}): {e}')
        if o is None:
            bo_qua += 1
        else:
            kq.append(o)
    dien_tich = {}
    for o in kq:
        dien_tich[o['loai']] = dien_tich.get(o['loai'], 0.0) + o['dienTich']
    tk = {'tong': len(kq), 'theoLoai': dict(Counter(o['loai'] for o in kq)), 'theoTrangThai': {}, 'boQua': bo_qua, 'phanPhu': 0,
          'canhBao': canh_bao, 'dienTichTheoLoai': {k: round(v, 2) for k, v in dien_tich.items()}}
    return kq, tk


def dich_vanh(doi_tuong, dx, dy):
    """Dịch `vanh` cùng hiệu chỉnh toạ độ của `hieu_chinh.dich` (vt đã được dịch ở đó)."""
    for o in doi_tuong:
        o['vanh'] = [[round(p[0] + dx, 2), round(p[1] + dy, 2)] for p in o['vanh']]
