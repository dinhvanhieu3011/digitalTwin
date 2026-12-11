"""Trạng thái thi công của đối tượng ngầm: mảnh đường gần nhất (trong bán kính) quyết định.

`da-lam` / `hien-huu` → `da-lam`; `dang-lam` → `dang-lam`; không có mảnh nào trong bán kính → `chua-lam`.
"""
import numpy as np
import shapely
from shapely import STRtree

QUY_DOI = {'da-lam': 'da-lam', 'hien-huu': 'da-lam', 'dang-lam': 'dang-lam'}
_UU_TIEN = {'da-lam': 0, 'dang-lam': 1}  # hoà khoảng cách: da-lam thắng


def _tam(o):
    """Điểm đo khoảng cách: trung điểm trục (ống, co, cống) hoặc tâm đáy `vt` (thiết bị điểm)."""
    if 'truc' in o:
        a, b = o['truc'][0], o['truc'][-1]
        return (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    return o['vt'][0], o['vt'][1]


def gan(doi_tuong, manh, ban_kinh=30.0):
    """Thêm khoá `trangThai` vào từng đối tượng.

    `manh` = [(đa giác mét cục bộ, `trang_thai` gốc của mảnh đường)]. Nhiều mảnh trong bán kính: lấy mảnh gần nhất;
    cách đều: ưu tiên `da-lam` hơn `dang-lam`."""
    manh = [(g, QUY_DOI[s]) for g, s in manh if s in QUY_DOI]
    for o in doi_tuong:
        o['trangThai'] = 'chua-lam'
    if not manh or not doi_tuong:
        return
    hinh = [g for g, _ in manh]
    nhan = np.array([s for _, s in manh])
    uu_tien = np.array([_UU_TIEN[s] for _, s in manh])
    diem = shapely.points(np.array([_tam(o) for o in doi_tuong], float))
    q, ti = STRtree(hinh).query(diem, predicate='dwithin', distance=ban_kinh)
    if not len(q):
        return
    cach = shapely.distance(diem[q], np.array(hinh, dtype=object)[ti])
    thu_tu = np.lexsort((uu_tien[ti], np.round(cach, 6), q))  # theo đối tượng, rồi khoảng cách, rồi ưu tiên
    q, ti = q[thu_tu], ti[thu_tu]
    dau = np.r_[True, q[1:] != q[:-1]]
    for i, k in zip(q[dau].tolist(), ti[dau].tolist()):
        doi_tuong[i]['trangThai'] = str(nhan[k])
