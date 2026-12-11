"""Hiệu chỉnh toạ độ theo file IFC: `scripts/ifc/hieu-chinh.json` = { "<bộ môn>": { "dx": m, "dy": m, "ghiChu": … } }.

Cộng (dx, dy) vào x, y cục bộ của mọi đối tượng của bộ môn; z không đổi. Thiếu file hoặc thiếu bộ môn: không dịch.
"""
import json
import math
import os

MAC_DINH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hieu-chinh.json')


def doc(duong_dan=MAC_DINH):
    """File hiệu chỉnh → {bộ môn: {'dx', 'dy', …}}; thiếu file → {}; sai định dạng → ValueError nêu tên file."""
    if not os.path.exists(duong_dan):
        return {}
    ten = os.path.basename(duong_dan)
    try:
        with open(duong_dan, encoding='utf-8') as fh:
            bang = json.load(fh)
    except ValueError as e:
        raise ValueError(f'{ten}: không phải JSON hợp lệ ({e})') from e
    if not isinstance(bang, dict):
        raise ValueError(f'{ten}: phải là đối tượng {{ "<bộ môn>": {{"dx", "dy"}} }}')
    for bo_mon, hc in bang.items():
        if not isinstance(hc, dict):
            raise ValueError(f'{ten}: "{bo_mon}" phải là đối tượng có dx, dy')
        for k in ('dx', 'dy'):
            v = hc.get(k)
            if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
                raise ValueError(f'{ten}: "{bo_mon}".{k} phải là số hữu hạn, nhận {v!r}')
    return bang


def lay(bang, bo_mon):
    """→ {'dx', 'dy'} của bộ môn hoặc None."""
    hc = bang.get(bo_mon)
    return None if hc is None else {'dx': float(hc['dx']), 'dy': float(hc['dy'])}


def dich(doi_tuong, dx, dy):
    """Dịch tại chỗ x, y của `truc` và `vt` (z, kt, xoay, dai, banKinh giữ nguyên)."""
    for o in doi_tuong:
        if 'truc' in o:
            o['truc'] = [[round(p[0] + dx, 4), round(p[1] + dy, 4), p[2]] for p in o['truc']]
        if 'vt' in o:
            o['vt'] = [round(o['vt'][0] + dx, 4), round(o['vt'][1] + dy, 4), o['vt'][2]]
