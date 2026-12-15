"""Hồ sơ tài sản từ IFC: khoá loại (gom biến thể cùng loại) và thông số (Pset, chất liệu, hãng/năm sản xuất)."""
import re
import unicodedata

import ifcopenshell.util.element as ue

CHUA_GHI = 'Please record at commissioning'  # giá trị mẫu Revit để trống, không phải dữ liệu thật

_HAU_PH = re.compile(r':PH_.*$')
_HAU_COPY = re.compile(r'\s*-\s*Copy\s*$', re.I)
_HAU_RFA = re.compile(r'_\d+_Đầu_rfa$')
_HAU_BIEN_THE = re.compile(r'[-_ ,]*(loai|loại)\s*\d[0-9a-z-]*$', re.I)
_THUA = ' -_,'


def chuan_ten_loai(ten_loai):
    """Tên loại → tên đã gom biến thể: bỏ `:PH_…`, ` - Copy`, `_<n>_Đầu_rfa`, `Loai <n>[chữ]` và `-_ ,` thừa ở cuối.
    Giữ nguyên cỡ (`D1000`, `1000x1000`) và dạng (`GOC`, `Tee`) để khác loại vẫn khác khoá."""
    s = unicodedata.normalize('NFC', ten_loai or '')
    s = _HAU_PH.sub('', s)
    s = _HAU_COPY.sub('', s)
    s = _HAU_RFA.sub('', s.rstrip())
    s = _HAU_BIEN_THE.sub('', s.rstrip())
    return s.rstrip(_THUA)


def khoa_loai(bo_mon, ten_loai):
    return f'{bo_mon}/{chuan_ten_loai(ten_loai)}'


def _gon(v):
    """Giá trị JSON được: str/số/bool giữ nguyên, còn lại thành chuỗi; rỗng hoặc chưa ghi → None."""
    if v is None:
        return None
    if not isinstance(v, (str, int, float, bool)):
        v = str(v)
    if isinstance(v, str):
        v = v.strip()
        if not v or v == CHUA_GHI:
            return None
    return v


def _chat_lieu(el):
    ten = []
    for m in ue.get_materials(el) or []:
        n = getattr(m, 'Name', None)
        if n and n != '<Unnamed>' and n not in ten:
            ten.append(n)
    return ten


def thong_so(el):
    """{'pset': {tên: {khoá: giá trị}}, 'chatLieu': [tên], 'hangSX': str|None, 'namSX': str|None}."""
    pset = {}
    for ten, kv in ue.get_psets(el).items():
        loc = {k: g for k, v in kv.items() if k != 'id' and (g := _gon(v)) is not None}
        if loc:
            pset[ten] = loc
    tt = pset.get('Pset_ManufacturerTypeInformation', {})
    hang, nam = tt.get('Manufacturer'), tt.get('ProductionYear')
    return {'pset': pset, 'chatLieu': _chat_lieu(el),
            'hangSX': None if hang is None else str(hang), 'namSX': None if nam is None else str(nam)}
