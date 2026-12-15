"""Mặt nước (kênh, hồ điều hoà, trạm bơm) từ `04_HoDieuHoa_Kenh.ifc` → danh sách đối tượng cho hồ sơ tài sản.

Hình lưới của IFC (toạ độ thế giới, VN-2000, mét) chiếu xuống mặt phẳng, hợp các tam giác thành đa giác — có thể nhiều phần rời
(Kênh 8 có ba phần). Số đo theo cả phần tử (khớp GLB BIM của cả phần tử): `dienTich` = tổng diện tích các phần, `chuVi` = tổng chu vi
vành ngoài các phần, `vt` = tâm hộp bao 2D (mét cục bộ) của hợp các phần, `kt` = cạnh hộp bao của mọi đỉnh trong hệ lưới IFC
(VN-2000, cùng hệ với GLB BIM của `xuat_bim.py` → dòng "Kích thước" của thẻ = thước khung BIM; hệ cục bộ lệch hệ lưới một góc
hội tụ kinh tuyến nhỏ nên hộp bao cục bộ của kênh dài 3 km lệch tới ~15 m). `vanh` = vành ngoài phần lớn nhất (giữ tương thích);
`vanhPhu` = vành ngoài các phần còn lại (chỉ có khi phần tử nhiều phần), phần lớn trước.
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
    """Phần tử → (đỉnh [[x, y, z]] mét cục bộ, tam giác [[i, j, k]], cạnh hộp bao [dx, dy, dz] trong hệ lưới IFC)."""
    s = _tao_hinh(st, el, canh_bao)
    v = np.array(s.geometry.verts, float).reshape(-1, 3)
    t = np.array(s.geometry.faces, int).reshape(-1, 3)
    x, y = local(v[:, 0], v[:, 1])
    kt_luoi = (v.max(0) - v.min(0)) if len(v) else np.zeros(3)
    return np.column_stack([np.asarray(x, float), np.asarray(y, float), v[:, 2]]), t, kt_luoi


def _cac_da_giac(v, t):
    """Hợp các tam giác chiếu xuống 2D → các phần đa giác, lớn trước ([] nếu suy biến hết)."""
    xy = np.round(v[:, :2], _MM)
    tam = []
    for a, b, c in t:
        p = Polygon([xy[a], xy[b], xy[c]])
        if p.area > 1e-9:  # tam giác đứng (mặt bên hộp) chiếu thành đoạn: bỏ
            tam.append(p if p.is_valid else p.buffer(0))
    if not tam:
        return []
    hop = shapely.union_all(tam)
    cac = list(hop.geoms) if hasattr(hop, 'geoms') else [hop]
    return sorted((g for g in cac if g.geom_type == 'Polygon' and g.area > 0), key=lambda g: -g.area)


def _vanh(da):
    return [[_lam_tron(a), _lam_tron(b)] for a, b in da.exterior.coords]


def doi_tuong_tu_phan_tu(st, el, local, canh_bao=None):
    """Một phần tử IFC → đối tượng mặt nước, hoặc None khi hình rỗng / suy biến."""
    v, t, kt_luoi = _hinh_the_gioi(st, el, local, canh_bao)
    if not len(t):
        return None
    cac = _cac_da_giac(v, t)
    if not cac:
        return None
    x0, y0 = min(g.bounds[0] for g in cac), min(g.bounds[1] for g in cac)
    x1, y1 = max(g.bounds[2] for g in cac), max(g.bounds[3] for g in cac)
    z0, z1 = float(v[:, 2].min()), float(v[:, 2].max())
    ten = ten_doi_tuong(el.Name)
    o = {
        'ma': el.GlobalId, 'lop': el.is_a(), 'loai': phan_loai(el.Name), 'ten': ten, 'tenLoai': ten, 'khoaLoai': khoa_mat_nuoc(ten),
        'vt': [_lam_tron((x0 + x1) / 2), _lam_tron((y0 + y1) / 2), _lam_tron(z0)],
        'kt': [max(KT_TOI_THIEU, _lam_tron(c)) for c in kt_luoi],
        'xoay': 0,
        'vanh': _vanh(cac[0]),
        'dienTich': _lam_tron(sum(g.area for g in cac)), 'chuVi': _lam_tron(sum(g.exterior.length for g in cac)),
        'caoDo': _lam_tron(z1), 'trangThai': 'da-lam', 'thongSo': ho_so.thong_so(el),
    }
    if len(cac) > 1:
        o['vanhPhu'] = [_vanh(g) for g in cac[1:]]
    return o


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
    """Dịch `vanh` (và `vanhPhu`) cùng hiệu chỉnh toạ độ của `hieu_chinh.dich` (vt đã được dịch ở đó)."""
    dich = lambda r: [[round(p[0] + dx, 2), round(p[1] + dy, 2)] for p in r]
    for o in doi_tuong:
        o['vanh'] = dich(o['vanh'])
        if 'vanhPhu' in o:
            o['vanhPhu'] = [dich(r) for r in o['vanhPhu']]
