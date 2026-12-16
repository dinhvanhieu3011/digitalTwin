"""Xuất GLB BIM thô (chưa nén) mỗi loại thiết bị và mỗi kênh / hồ từ IFC gốc → `data/du-an/<id>/bim/`.

Cách A: mỗi LOẠI (khoá `ho_so.khoa_loai`) một GLB lấy từ phần tử đại diện thật (nhiều tam giác nhất mà ≤ 300 000);
mọi đối tượng cùng loại mở chung GLB đó. Tên node = tên phần (style IFC / chất liệu) để trình xem liệt kê bộ phận.
Mặt nước: mỗi phần tử của `04_HoDieuHoa_Kenh.ifc` một GLB (khoá `mat-nuoc/<tên>`).
Cống không có cỡ DN trong tên loại (`CongNgang_*`, `Than_Cong*` …: `la_cong_phan_tu`): mỗi PHẦN TỬ một GLB hình IFC thật →
`bim/phan-tu/<tệp>`, gốc = tâm đáy hộp bao trong toạ độ cục bộ cảnh (`goc` [x Đông, y Bắc, z cao độ IFC], cùng `make_local` +
`hieu-chinh.json` như ha_tang) → danh mục `phanTu: {'ifc:<GlobalId>': {tep, goc, kt, boPhan, boMon, …}}`; in bảng khớp với trục ha-tang.

    python scripts/ifc/xuat_bim.py --du-an songkhoai [--data data] [--bo-mon cap-nuoc mat-nuoc …] [--chi-phan-tu]

Đầu ra: bim/<ten_tep>.glb + bim/phan-tu/*.glb + bim/danh-muc.json (gộp vào danh mục cũ khi chỉ xuất vài bộ môn). Một loại hỏng → ghi `loi`, làm tiếp.
Trục GLB: (x, y, z) IFC → (x, z, −y), tâm hộp bao 2D về 0, đáy về y = 0. Nén meshopt do bước Node sau đó làm.
"""
import argparse
import datetime
import hashlib
import json
import os
import re
import struct
import sys
import unicodedata
from collections import defaultdict

import numpy as np
import ifcopenshell
import ifcopenshell.geom

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import ha_tang
import hieu_chinh
import ho_so
import ifc_geo
import mat_nuoc

BO_QUA = ('ong', 'ong-luon', 'cong', 'co', 'cay', 'bui')  # loại dựng bằng trục / mảng xanh: không có hồ sơ BIM
TOI_DA_TAM_GIAC = 300_000
UNG_VIEN_TOI_DA = 20  # phần tử không dùng hình chung: chỉ thử ngần này phần tử đầu
TEN_TEP_TOI_DA = 100
XAM = (0.8, 0.8, 0.8, 1.0)
_STYLE_MAC_DINH = re.compile(r'^(IfcSurfaceStyleRendering-\d+|DefaultMaterial)$')

def _nfc(s):
    return unicodedata.normalize('NFC', s or '')

def _khong_dau(s):
    s = unicodedata.normalize('NFD', s.replace('đ', 'd').replace('Đ', 'D'))
    return ''.join(c for c in s if not unicodedata.combining(c))

def ten_tep(khoa):
    """'cap-nuoc/Van cổng D250' → 'cap-nuoc--van-cong-d250-<8 hex sha1(khoá)>.glb' (≤ 100 ký tự, duy nhất theo khoá)."""
    khoa = _nfc(khoa)
    bo, _, ten = khoa.partition('/')
    bo = re.sub(r'[^a-z0-9-]+', '-', _khong_dau(bo).lower()).strip('-')
    slug = re.sub(r'[^a-z0-9]+', '-', _khong_dau(ten).lower()).strip('-')
    ma = hashlib.sha1(khoa.encode('utf-8')).hexdigest()[:8]
    dau, duoi = f'{bo}--', f'-{ma}.glb'
    slug = slug[:max(0, TEN_TEP_TOI_DA - len(dau) - len(duoi))].strip('-')
    return f'{dau}{slug}{duoi}' if slug else f'{dau}{ma}.glb'

# ---------------------------------------------------------------- lưới từ IFC

def _ten_style(f, item_id, cache):
    """Tên style của hình con (item): StyledByItem → tên chất liệu nếu không phải tên máy sinh → None."""
    if item_id not in cache:
        ten = None
        try:
            it = f.by_id(int(item_id))
            for sty in getattr(it, 'StyledByItem', None) or []:
                for s in sty.Styles or []:
                    n = getattr(s, 'Name', None)
                    if n and not _STYLE_MAC_DINH.match(n):
                        ten = _nfc(n)
                        break
                if ten:
                    break
        except Exception:
            ten = None
        cache[item_id] = ten
    return cache[item_id]

def _mau(m):
    try:
        c = m.get_color()
        a = 1.0 - float(m.transparency) if m.has_transparency() else 1.0
        return (round(float(c.r()), 4), round(float(c.g()), 4), round(float(c.b()), 4), round(max(0.0, min(1.0, a)), 4))
    except Exception:
        return XAM

def _ten_vat_lieu(m):
    n = getattr(m, 'name', None)
    return None if not n or _STYLE_MAC_DINH.match(n) else _nfc(n)

def luoi_phan(st, el, canh_bao=None):
    """Phần tử IFC → [Phan] theo (tên, màu), toạ độ cục bộ của phần tử (không placement), mét.
    Phan = {ten, mau (r, g, b, a), dinh (N, 3), tamGiac (M, 3)}. Hình hỏng với nhân mặc định → thử cgal (`mat_nuoc._tao_hinh`)."""
    g = mat_nuoc._tao_hinh(st, el, canh_bao).geometry
    v = np.array(g.verts, float).reshape(-1, 3)
    t = np.array(g.faces, int).reshape(-1, 3)
    if not len(t):
        raise ValueError('hình rỗng')
    mats = list(g.materials)
    mid = np.array(g.material_ids, int)
    iid = np.array(g.item_ids, int)
    f_ifc, cache = el.file, {}
    nhom = {}  # (tên, màu) → danh sách chỉ số tam giác, theo thứ tự xuất hiện
    for (i, m), idx in _nhom_tam_giac(iid, mid).items():
        mau = _mau(mats[m]) if 0 <= m < len(mats) else XAM
        ten = _ten_style(f_ifc, i, cache) or (_ten_vat_lieu(mats[m]) if 0 <= m < len(mats) else None)
        nhom.setdefault((ten, mau), []).append(idx)
    ket, dem_ten = [], defaultdict(int)
    for (ten, mau), ds in nhom.items():
        sel = np.concatenate(ds)
        sel.sort()
        tg = t[sel]
        dung = np.unique(tg)
        moi = np.zeros(len(v), int)
        moi[dung] = np.arange(len(dung))
        ket.append({'ten': ten, 'mau': mau, 'dinh': v[dung], 'tamGiac': moi[tg]})
    for n, p in enumerate(ket, 1):  # đặt tên: có tên thì giữ (trùng khác màu → thêm số), không thì 'Phần <n>'
        if p['ten'] is None:
            p['ten'] = f'Phần {n}'
        dem_ten[p['ten']] += 1
        if dem_ten[p['ten']] > 1:
            p['ten'] = f"{p['ten']} ({dem_ten[p['ten']]})"
    return ket

def _nhom_tam_giac(iid, mid):
    """{(item, material): mảng chỉ số tam giác}."""
    kq = defaultdict(list)
    khoa = np.stack([iid, mid], 1)
    uniq, inv = np.unique(khoa, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    for k, (i, m) in enumerate(uniq):
        kq[(int(i), int(m))] = np.nonzero(inv == k)[0]
    return kq

def ve_goc(phan):
    """Tâm hộp bao 2D về 0, đáy về z = 0, đổi trục IFC (x, y, z) → glTF (x, z, −y)."""
    v = np.vstack([p['dinh'] for p in phan])
    lo, hi = v.min(0), v.max(0)
    d = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]])
    ra = []
    for p in phan:
        a = p['dinh'] - d
        ra.append({**p, 'dinh': np.column_stack([a[:, 0], a[:, 2], -a[:, 1]])})
    return ra

def kich_thuoc(phan):
    v = np.vstack([p['dinh'] for p in phan])
    return [round(float(x), 3) for x in v.max(0) - v.min(0)]

# ---------------------------------------------------------------- GLB

def _pad(b, ky_tu=b'\x00'):
    return b + ky_tu * (-len(b) % 4)

def ghi_glb(phan, duong_dan, ten_goc):
    """GLB 2.0 tối thiểu: node gốc `ten_goc`, mỗi phần một node con + mesh (POSITION, NORMAL phẳng, indices uint32) + vật liệu PBR."""
    khoi, view, acc, meshes, mats, nodes = [], [], [], [], [], []
    vi_tri = 0
    for k, p in enumerate(phan):
        tg = np.asarray(p['tamGiac'], int)
        tri = np.asarray(p['dinh'], np.float32)[tg]  # (M, 3, 3): mỗi tam giác đỉnh riêng để pháp tuyến phẳng
        n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        d = np.linalg.norm(n, axis=1, keepdims=True)
        n = np.where(d > 1e-12, n / np.where(d > 1e-12, d, 1), np.array([0, 1, 0], np.float32)).astype(np.float32)
        pos = np.ascontiguousarray(tri.reshape(-1, 3), np.float32)
        nor = np.ascontiguousarray(np.repeat(n, 3, axis=0), np.float32)
        idx = np.arange(len(pos), dtype=np.uint32)
        for du_lieu, dich in ((pos, 34962), (nor, 34962), (idx, 34963)):
            b = du_lieu.tobytes()
            view.append({'buffer': 0, 'byteOffset': vi_tri, 'byteLength': len(b), 'target': dich})
            khoi.append(_pad(b))
            vi_tri += len(_pad(b))
        va = len(view) - 3
        acc.append({'bufferView': va, 'componentType': 5126, 'count': len(pos), 'type': 'VEC3',
                    'min': [float(x) for x in pos.min(0)], 'max': [float(x) for x in pos.max(0)]})
        acc.append({'bufferView': va + 1, 'componentType': 5126, 'count': len(nor), 'type': 'VEC3'})
        acc.append({'bufferView': va + 2, 'componentType': 5125, 'count': len(idx), 'type': 'SCALAR'})
        meshes.append({'name': p['ten'], 'primitives': [{'attributes': {'POSITION': 3 * k, 'NORMAL': 3 * k + 1},
                                                           'indices': 3 * k + 2, 'material': k, 'mode': 4}]})
        m = {'name': p['ten'], 'pbrMetallicRoughness': {'baseColorFactor': [float(c) for c in p['mau']], 'metallicFactor': 0.0, 'roughnessFactor': 0.7}}
        if p['mau'][3] < 1:
            m['alphaMode'] = 'BLEND'
        mats.append(m)
        nodes.append({'name': p['ten'], 'mesh': k})
    nodes.append({'name': ten_goc, 'children': list(range(len(phan)))})
    nhan = {'asset': {'version': '2.0', 'generator': 'digitalTwin xuat_bim'}, 'scene': 0, 'scenes': [{'nodes': [len(nodes) - 1]}],
            'nodes': nodes, 'meshes': meshes, 'materials': mats, 'accessors': acc, 'bufferViews': view,
            'buffers': [{'byteLength': vi_tri}]}
    js = _pad(json.dumps(nhan, ensure_ascii=False, separators=(',', ':')).encode('utf-8'), b' ')
    bin_ = b''.join(khoi)
    tong = 12 + 8 + len(js) + 8 + len(bin_)
    os.makedirs(os.path.dirname(os.path.abspath(duong_dan)), exist_ok=True)
    tam = duong_dan + '.tmp'
    with open(tam, 'wb') as fh:
        fh.write(struct.pack('<4sII', b'glTF', 2, tong))
        fh.write(struct.pack('<I4s', len(js), b'JSON') + js)
        fh.write(struct.pack('<I4s', len(bin_), b'BIN\x00') + bin_)
    os.replace(tam, duong_dan)

# ---------------------------------------------------------------- chọn đại diện

def chon_dai_dien(cac_el, dem_tam_giac):
    """Phần tử nhiều tam giác nhất mà ≤ 300 000; không có phần tử nào đạt → ValueError."""
    tot = None
    for el in cac_el:
        n = dem_tam_giac(el)
        if n <= TOI_DA_TAM_GIAC and (tot is None or n > tot[0]):
            tot = (n, el)
    if tot is None:
        raise ValueError(f'mọi phần tử đều > {TOI_DA_TAM_GIAC} tam giác')
    return tot[1]

def _khoa_hinh_chung(el):
    """Bộ id MappingSource của phần tử (cùng bộ = cùng hình); None nếu hình riêng."""
    ids = set()
    for rep in (el.Representation.Representations if el.Representation else []) or []:
        for it in rep.Items or []:
            if it.is_a('IfcMappedItem'):
                ids.add(it.MappingSource.id())
            else:
                return None
    return tuple(sorted(ids)) or None

def ung_vien(cac_el):
    """Mỗi hình chung một phần tử; phần tử hình riêng chỉ lấy 20 cái đầu."""
    thay, rieng, kq = set(), 0, []
    for el in cac_el:
        k = _khoa_hinh_chung(el)
        if k is None:
            if rieng < UNG_VIEN_TOI_DA:
                kq.append(el)
            rieng += 1
        elif k not in thay:
            thay.add(k)
            kq.append(el)
    return kq

def _xuat_loai(khoa, cac_el, st, ra, nguon, canh_bao):
    """Một loại → GLB + dòng danh mục."""
    luu = {}
    def phan_cua(el):
        if el.id() not in luu:
            luu[el.id()] = luoi_phan(st, el, canh_bao)
        return luu[el.id()]
    def dem(el):
        try:
            return sum(len(p['tamGiac']) for p in phan_cua(el))
        except Exception:
            return TOI_DA_TAM_GIAC + 1  # hình hỏng: không chọn
    cand = ung_vien(cac_el)
    dd = chon_dai_dien(cand, dem)
    phan = ve_goc(phan_cua(dd))
    tep = ten_tep(khoa)
    ghi_glb(phan, os.path.join(ra, tep), khoa)
    return {'tep': tep, 'nguon': nguon, 'ma': dd.GlobalId, 'soPhanTu': len(cac_el), 'tamGiac': sum(len(p['tamGiac']) for p in phan),
            'kt': kich_thuoc(phan), 'boPhan': [p['ten'] for p in phan]}

def xuat_bo_mon(bo_mon, ifc_path, ra, canh_bao=None):
    """Một IFC hạ tầng → GLB mỗi loại điểm (bỏ ống, cống, co, cây, bụi). → {'loai': {khoá: dòng}, 'loi': [{khoa, loi}]}."""
    f = ifcopenshell.open(ifc_path)
    st = ifcopenshell.geom.settings()
    nhom = defaultdict(list)
    for el in f.by_type('IfcElement'):
        if el.is_a('IfcOpeningElement') or el.Representation is None:
            continue
        ten = el.Name or ''
        loai = ha_tang.phan_loai(bo_mon, el.is_a(), ten)
        if loai is None or loai in BO_QUA:
            continue
        nhom[ho_so.khoa_loai(bo_mon, ha_tang.ten_loai(ten))].append(el)
    return _xuat_nhom(nhom, st, ra, os.path.basename(ifc_path), canh_bao)

def xuat_mat_nuoc(ifc_path, ra, canh_bao=None):
    """`04_HoDieuHoa_Kenh.ifc` → mỗi phần tử một GLB, khoá `mat-nuoc/<tên>`."""
    f = ifcopenshell.open(ifc_path)
    st = ifcopenshell.geom.settings()
    nhom = defaultdict(list)
    for el in f.by_type('IfcElement'):
        if el.is_a('IfcOpeningElement') or el.Representation is None:
            continue
        nhom[mat_nuoc.khoa_mat_nuoc(mat_nuoc.ten_doi_tuong(el.Name))].append(el)
    return _xuat_nhom(nhom, st, ra, os.path.basename(ifc_path), canh_bao)

def _xuat_nhom(nhom, st, ra, nguon, canh_bao):
    kq = {'loai': {}, 'loi': []}
    for khoa in sorted(nhom):
        try:
            kq['loai'][khoa] = _xuat_loai(khoa, nhom[khoa], st, ra, nguon, canh_bao)
        except Exception as e:
            kq['loi'].append({'khoa': khoa, 'loi': str(e)})
    return kq

# ---------------------------------------------------------------- cống theo hình IFC thật (mỗi phần tử một GLB)

THU_MUC_PHAN_TU = 'phan-tu'

def la_cong_phan_tu(loai, ten_loai):
    """Cống không có cỡ DN trong tên loại (cống hộp ngang đường, thân cống): vẽ theo hình IFC thật, không dựng trụ tròn."""
    return loai == 'cong' and ha_tang.doc_dn(ten_loai) is None

def _phan_cuc_bo(phan, local, hc):
    """Đỉnh thế giới (VN-2000, m) của các phần → mét cục bộ cảnh (x Đông, y Bắc, z cao độ IFC), cộng hiệu chỉnh (dx, dy)."""
    dx, dy = (hc['dx'], hc['dy']) if hc else (0.0, 0.0)
    ra = []
    for p in phan:
        v = p['dinh']
        x, y = local(v[:, 0], v[:, 1])
        ra.append({**p, 'dinh': np.column_stack([np.asarray(x, float) + dx, np.asarray(y, float) + dy, v[:, 2]])})
    return ra

def xuat_phan_tu_cong(bo_mon, ifc_path, ra, local, hc=None, canh_bao=None):
    """Mỗi cống `la_cong_phan_tu` một GLB hình IFC thật → `<ra>/phan-tu/<tệp>`. Gốc GLB = tâm đáy hộp bao của phần tử trong toạ độ
    cục bộ cảnh (`goc` [x, y, z]), trục glTF (x, z, −y) như `ve_goc`. → {'phanTu': {'ifc:<GlobalId>': dòng}, 'loi': [{khoa, loi}]}."""
    f = ifcopenshell.open(ifc_path)
    st = ifcopenshell.geom.settings()
    st.set('use-world-coords', True)
    kq = {'phanTu': {}, 'loi': []}
    for el in f.by_type('IfcElement'):
        if el.is_a('IfcOpeningElement') or el.Representation is None:
            continue
        ten = el.Name or ''
        tl = ha_tang.ten_loai(ten)
        if not la_cong_phan_tu(ha_tang.phan_loai(bo_mon, el.is_a(), ten), tl):
            continue
        k = f'ifc:{el.GlobalId}'
        try:
            phan = _phan_cuc_bo(luoi_phan(st, el, canh_bao), local, hc)
            v = np.vstack([p['dinh'] for p in phan])
            lo, hi = v.min(0), v.max(0)
            goc = [round(float(x), 4) for x in ((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2])]
            phan = ve_goc(phan)
            tep = ten_tep(f'{bo_mon}/{tl} {el.GlobalId}')
            ghi_glb(phan, os.path.join(ra, THU_MUC_PHAN_TU, tep), f'{bo_mon}/{tl}')
            kq['phanTu'][k] = {'tep': tep, 'boMon': bo_mon, 'nguon': os.path.basename(ifc_path), 'goc': goc, 'kt': kich_thuoc(phan),
                               'tamGiac': sum(len(p['tamGiac']) for p in phan), 'boPhan': [p['ten'] for p in phan]}
        except Exception as e:
            kq['loi'].append({'khoa': k, 'loi': str(e)})
    return kq

def bang_khop(phan_tu, doi_tuong):
    """Kiểm khớp vị trí GLB phần tử với trục của ha-tang: mỗi phần tử → {k, tenLoai, soDoan, lechTam, lechTruc}.
    lechTam = khoảng cách 2D tâm hộp bao GLB ↔ tâm hộp bao các đỉnh trục (cống chữ L / nhiều nhánh: trung bình trung điểm các đoạn dồn
    về một phía nên không dùng); lechTruc = lớn nhất (qua các trung điểm đoạn) của khoảng cách 3D tới hộp bao GLB (0 khi nằm trong).
    Trục PCA của ha_tang lấy theo hộp bao có hướng từng khối nên ngắn / lệch hơn mép hình thật vài dm — tâm có thể lệch tới ~1 m."""
    nhom = defaultdict(list)
    for o in doi_tuong:
        if o.get('truc'):
            nhom['ifc:' + o['ma'].split('#')[0]].append(o)
    dong = []
    for k, m in sorted(phan_tu.items()):
        ds = nhom.get(k)
        if not ds:
            dong.append({'k': k, 'tenLoai': None, 'soDoan': 0, 'lechTam': None, 'lechTruc': None})
            continue
        gx, gy = m['goc'][0], m['goc'][1]
        nx, nz = m['kt'][0] / 2, m['kt'][2] / 2  # glTF: x Đông, z = −Bắc
        tg = np.array([[(a + b) / 2 for a, b in zip(o['truc'][0][:3], o['truc'][-1][:3])] for o in ds])
        dau = np.array([p[:2] for o in ds for p in o['truc']], float)
        tam = (dau.min(0) + dau.max(0)) / 2
        z0, z1 = m['goc'][2], m['goc'][2] + m['kt'][1]  # glTF y = cao
        ngoai = np.sqrt(np.maximum(np.abs(tg[:, 0] - gx) - nx, 0) ** 2 + np.maximum(np.abs(tg[:, 1] - gy) - nz, 0) ** 2
                        + np.maximum(np.maximum(z0 - tg[:, 2], tg[:, 2] - z1), 0) ** 2)
        dong.append({'k': k, 'tenLoai': ds[0].get('tenLoai'), 'soDoan': len(ds), 'lechTam': round(float(np.hypot(tam[0] - gx, tam[1] - gy)), 3),
                     'lechTruc': round(float(ngoai.max()), 3)})
    return dong

def ghi_json(duong_dan, noi_dung):
    os.makedirs(os.path.dirname(duong_dan), exist_ok=True)
    tam = duong_dan + '.tmp'
    with open(tam, 'w', encoding='utf-8') as fh:
        json.dump(noi_dung, fh, ensure_ascii=False, separators=(',', ':'))
    os.replace(tam, duong_dan)

def gop_danh_muc(cu, moi, bo_mon_da_xuat, ngay, chi_phan_tu=False):
    """Danh mục cũ trừ các bộ môn vừa xuất lại (khoá bắt đầu `<bộ môn>/`; phần tử theo `boMon`) + kết quả mới.
    `chi_phan_tu`: lần xuất chỉ có GLB phần tử → giữ nguyên `loai` / `loi` cũ."""
    cu = cu or {}
    tien_to = tuple(f'{b}/' for b in bo_mon_da_xuat)
    if chi_phan_tu:
        loai, loi = dict(cu.get('loai', {})), list(cu.get('loi', []))
    else:
        loai = {k: v for k, v in cu.get('loai', {}).items() if not k.startswith(tien_to)}
        loi = [e for e in cu.get('loi', []) if not e['khoa'].startswith(tien_to)]
        loai.update(moi['loai'])
        loi += moi['loi']
    phan_tu = {k: v for k, v in cu.get('phanTu', {}).items() if v.get('boMon') not in bo_mon_da_xuat}
    phan_tu.update(moi.get('phanTu', {}))
    return {'ngayXuat': ngay, 'loai': dict(sorted(loai.items())), 'loi': loi, 'phanTu': dict(sorted(phan_tu.items()))}

NGUONG_KHOP = 0.5  # m: tâm GLB phần tử ↔ trung điểm trục ha-tang

def in_bang_khop(base, phan_tu):
    """In bảng khớp vị trí GLB phần tử ↔ trục `ifc/ha-tang/<bộ môn>.json` (cần chạy xuat_ha_tang trước). Lệch = trung điểm một đoạn
    trục nằm ngoài hộp bao GLB > 0,5 m (lechTruc: GLB không phủ chỗ trụ cũ); lệch tâm chỉ in để tham khảo. → số phần tử lệch."""
    theo_bm = defaultdict(dict)
    for k, m in phan_tu.items():
        theo_bm[m['boMon']][k] = m
    lech = 0
    print(f'\n=== Khớp GLB phần tử ↔ trục ha-tang (ngưỡng {NGUONG_KHOP} m) ===')
    print(f'{"khoá":34} {"tên loại":24} {"đoạn":>4} {"lệch tâm":>9} {"trục ra ngoài":>13}')
    for bm, pt in sorted(theo_bm.items()):
        p = os.path.join(base, 'ifc', 'ha-tang', f'{bm}.json')
        if not os.path.exists(p):
            print(f'[bỏ] {bm}: không có {p}')
            continue
        with open(p, encoding='utf-8') as fh:
            doi_tuong = json.load(fh)['doiTuong']
        for d in bang_khop(pt, doi_tuong):
            hong = d['lechTruc'] is None or d['lechTruc'] > NGUONG_KHOP
            lech += hong
            lt = '—' if d['lechTam'] is None else f"{d['lechTam']:.3f}"
            lr = '—' if d['lechTruc'] is None else f"{d['lechTruc']:.3f}"
            print(f"{d['k'][:34]:34} {str(d['tenLoai'])[:24]:24} {d['soDoan']:>4} {lt:>9} {lr:>13}{'  ← LỆCH' if hong else ''}")
    print(f'{len(phan_tu)} phần tử, {lech} có trục ra ngoài hộp bao GLB > {NGUONG_KHOP} m')
    return lech

def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--du-an', required=True)
    ap.add_argument('--data', default='data')
    ap.add_argument('--bo-mon', nargs='+', choices=sorted([*ha_tang.BO_MON, mat_nuoc.BO_MON]), help='chỉ xuất các bộ môn này (mặc định: tất cả)')
    ap.add_argument('--chi-phan-tu', action='store_true', help='chỉ xuất GLB phần tử cống (bim/phan-tu/), giữ GLB loại cũ')
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
    base = os.path.join(a.data, 'du-an', a.du_an)
    ra = os.path.join(base, 'bim')
    ds = a.bo_mon or [*ha_tang.BO_MON, mat_nuoc.BO_MON]
    with open(os.path.join(base, 'du-an.json'), encoding='utf-8') as fh:
        local = ifc_geo.make_local(json.load(fh)['goc'])
    bang_hc = hieu_chinh.doc()
    ket_qua, canh_bao = {'loai': {}, 'loi': [], 'phanTu': {}}, []
    for bm in ds:
        duong = os.path.join(base, 'ifc', 'goc', mat_nuoc.FILE_IFC if bm == mat_nuoc.BO_MON else ha_tang.BO_MON[bm])
        if not os.path.exists(duong):
            print(f'[bỏ] {bm}: không có {duong}', file=sys.stderr)
            continue
        if bm != mat_nuoc.BO_MON:  # cống không DN: mỗi phần tử một GLB (chỉ thoát nước mưa có, nhưng xét mọi bộ môn)
            r = xuat_phan_tu_cong(bm, duong, ra, local, hieu_chinh.lay(bang_hc, bm), canh_bao)
            ket_qua['phanTu'].update(r['phanTu'])
            ket_qua['loi'] += r['loi']
            if r['phanTu'] or r['loi']:
                print(f'{bm}: {len(r["phanTu"])} phần tử cống, {len(r["loi"])} lỗi', flush=True)
        if a.chi_phan_tu:
            continue
        if bm == mat_nuoc.BO_MON:
            r = xuat_mat_nuoc(duong, ra, canh_bao)
        else:
            r = xuat_bo_mon(bm, duong, ra, canh_bao)
        ket_qua['loai'].update(r['loai'])
        ket_qua['loi'] += r['loi']
        print(f'{bm}: {len(r["loai"])} loại, {len(r["loi"])} lỗi', flush=True)
    dm = os.path.join(ra, 'danh-muc.json')
    cu = None
    if os.path.exists(dm):
        with open(dm, encoding='utf-8') as fh:
            cu = json.load(fh)
    if a.chi_phan_tu:  # lỗi phần tử không vào `loi` của loại
        ket_qua['loi'] = []
    ghi_json(dm, gop_danh_muc(cu, ket_qua, ds, datetime.date.today().isoformat(), chi_phan_tu=a.chi_phan_tu))
    print(f'{"khoá":70} {"tam giác":>9} {"KB":>8}')
    for k, d in ket_qua['loai'].items():
        kb = os.path.getsize(os.path.join(ra, d['tep'])) / 1024
        print(f'{k[:70]:70} {d["tamGiac"]:>9} {kb:>8.0f}')
    tong_pt = sum(os.path.getsize(os.path.join(ra, THU_MUC_PHAN_TU, d['tep'])) for d in ket_qua['phanTu'].values())
    print(f'phần tử cống: {len(ket_qua["phanTu"])} GLB, {tong_pt / 2 ** 20:.1f} MB thô, '
          f'{sum(d["tamGiac"] for d in ket_qua["phanTu"].values())} tam giác')
    in_bang_khop(base, ket_qua['phanTu'])
    for e in ket_qua['loi']:
        print(f'[lỗi] {e["khoa"]}: {e["loi"]}', file=sys.stderr)
    for c in canh_bao:
        print(f'[cảnh báo] {c}', file=sys.stderr)

if __name__ == '__main__':
    main()
