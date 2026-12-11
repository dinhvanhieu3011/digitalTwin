"""Đọc IFC hạ tầng (Revit, VN-2000, mm) → danh sách đối tượng trung gian: trục + bán kính (ống, co, cống) hoặc vị trí + kích thước (thiết bị).

Toạ độ ra: mét cục bộ của dự án (x Đông, y Bắc theo `ifc_geo.make_local`), z là cao độ thật (m).
Hình dựng lại, không dùng lưới IFC: hộp bao của hình gốc dùng chung (`IfcMappedItem.MappingSource`) tính một lần rồi nhân theo vị trí từng phần tử.
"""
import math
import re
import unicodedata
from collections import Counter
from functools import cached_property

import numpy as np
import ifcopenshell
import ifcopenshell.geom
import ifcopenshell.util.placement as up
import ifcopenshell.util.unit as uu

BO_MON = {
    'thoat-mua': '03_ThoatNuocMua.ifc',
    'cap-nuoc': '04_CapNuoc.ifc',
    'tai-su-dung': '05_CapNuocTaiSuDung.ifc',
    'thoat-thai': '06_ThoatNuocThai.ifc',
    'dien-trung-the': '07_CapDienTrungThe.ifc',
    'dien-ha-the': '08_CapDienHaThe.ifc',
    'chieu-sang': '09_ChieuSang.ifc',
    'thong-tin': '10_ThongTinLienLac.ifc',
    'cay-xanh': '02_CayXanh.ifc',
}

_DIEN = ('dien-trung-the', 'dien-ha-the', 'chieu-sang')
_NUOC = ('cap-nuoc', 'tai-su-dung')
_CO = ('IfcPipeFitting', 'IfcCableCarrierFitting')

# Quy tắc theo tên (tiền tố, chữ thường, trước dấu ':' đầu tiên) cho từng bộ môn; dòng đầu khớp thì lấy.
_TIEN_TO = {
    'thoat-mua': [(('cuaxa', 'cuara'), 'cua-xa'), (('hoga',), 'ho-ga'), (('cong', 'than_cong', 'thancong'), 'cong')],
    'thoat-thai': [(('hg',), 'ho-ga'), (('ong_hdpe',), 'cong'), (('tb',), 'tram-bom')],
    'cap-nuoc': [(('hongcuuhoa',), 'tru-cuu-hoa'), (('vanxacan',), 'van')],
    'tai-su-dung': [(('hongcuuhoa',), 'tru-cuu-hoa'), (('vanxacan',), 'van')],
    'thong-tin': [(('hoga_ttll',), 'ho-ga')],
}
for _bm in _DIEN:
    _TIEN_TO[_bm] = [(('rmu',), 'rmu'), (('tba',), 'tba'), (('tudien',), 'tu-dien'), (('cot',), 'cot')]


def _chuan(s):
    return unicodedata.normalize('NFC', s or '')


def phan_loai(bo_mon, lop, ten):
    """(bộ môn, lớp IFC, tên phần tử) → loại đối tượng; None = bỏ qua."""
    ten = _chuan(ten)
    day = ten.lower()
    dau = day.split(':')[0].strip()
    if lop == 'IfcPipeSegment':
        return 'ong'
    if lop in _CO:
        return 'co'
    if lop == 'IfcCableCarrierSegment':
        return 'ong-luon'
    if lop == 'IfcValve':
        return 'hop-tuoi' if 'hopvoituoicay' in day else 'van'
    if bo_mon == 'chieu-sang' and lop == 'IfcLightFixture':
        return 'den'
    if 'thảm cỏ' in day:  # đã có mảng xanh ở bộ dựng tile: bỏ ở mọi bộ môn
        return None
    if bo_mon == 'cay-xanh':
        return 'bui' if 'lvf-pl-043' in day else 'cay'
    for tien_to, loai in _TIEN_TO.get(bo_mon, []):
        if dau.startswith(tien_to):
            return loai
    if bo_mon in _NUOC and 'trạm bơm' in day:
        return 'tram-bom'
    if bo_mon in _DIEN and 'feed unit' in day:
        return 'tu-dien'
    return 'khac'


def doc_dn(ten_loai):
    """'HDPE_DN225' → 225, 'Cong:D1000' → 1000; không có → None."""
    m = re.search(r'(?:DN|D)\s*(\d{2,4})', _chuan(ten_loai))
    return int(m.group(1)) if m else None


def doc_vat_lieu(bo_mon, ten_loai):
    """Vật liệu suy từ tên loại: HDPE | uPVC | BTCT | Thép | PVC | None."""
    t = _chuan(ten_loai).lower()
    if not t:
        return None
    if 'hdpe' in t:
        return 'HDPE'
    if 'upvc' in t:
        return 'uPVC'
    if any(k in t for k in ('steel', 'thép', 'galvanized', 'cable tray')):
        return 'Thép'
    if bo_mon == 'thoat-mua':
        return 'BTCT'
    if bo_mon in _DIEN + ('thong-tin',) and any(k in t for k in ('conduit', 'rnc', 'pvc')):
        return 'PVC'
    return None


def ten_loai(ten):
    """'Pipe Types:HDPE_DN225:1829633' → 'HDPE_DN225'; 'Van cổng D250:250mm:7' → 'Van cổng D250'; 'Cong:D1000:5' → 'Cong:D1000'."""
    p = _chuan(ten).split(':')
    if len(p) > 1 and re.fullmatch(r'\d+', p[-1].strip()):
        p = p[:-1]
    if len(p) > 1 and p[0].strip() == 'Pipe Types':
        p = p[1:]
    if len(p) > 1 and (p[1].strip() in (p[0].strip(), 'Standard') or re.fullmatch(r'\d+\s*mm', p[1].strip())):
        p = p[:1]
    return ':'.join(x.strip() for x in p)


# ---------------------------------------------------------------- cổng nối

def _cong_theo_phan_tu(f):
    """id phần tử → danh sách IfcDistributionPort gắn vào nó (IfcRelNests)."""
    kq = {}
    for rel in f.by_type('IfcRelNests'):
        cho = [p for p in rel.RelatedObjects if p.is_a('IfcDistributionPort')]
        if cho and rel.RelatingObject is not None:
            kq.setdefault(rel.RelatingObject.id(), []).extend(cho)
    return kq


def cong_cua(f):
    """id phần tử → toạ độ thế giới (đơn vị IFC, mm) các cổng của nó, qua IfcRelNests."""
    return {eid: [tuple(float(v) for v in up.get_local_placement(p.ObjectPlacement)[:3, 3]) for p in ports]
            for eid, ports in _cong_theo_phan_tu(f).items()}


def do_thi_cong(f, local):
    """Cổng và quan hệ nối cổng của file IFC, toạ độ mét cục bộ (cùng phép đổi như `doc_doi_tuong`).

    → (cong, noi): `cong[id cổng] = (id phần tử, (x, y, z))`; `noi` = [(id cổng, id cổng)] mỗi IfcRelConnectsPorts."""
    d = _Doc(f, local)
    cong = {}
    for eid, ports in d.cong.items():
        for p in ports:
            w = up.get_local_placement(p.ObjectPlacement)[:3, 3] * d.scale
            cong[p.id()] = (eid, tuple(float(v) for v in d.cuc_bo(w)[0]))
    noi = [(rel.RelatingPort.id(), rel.RelatedPort.id()) for rel in f.by_type('IfcRelConnectsPorts')]
    return cong, noi


# ---------------------------------------------------------------- hình học

def _met(m, scale):
    """Ma trận 4×4 theo đơn vị IFC → mét (chỉ phần tịnh tiến)."""
    m = np.array(m, float)
    m[:3, 3] *= scale
    return m


def _hom(m, p):
    return (m @ np.append(np.asarray(p, float), 1.0))[:3]


class _HinhGoc:
    """Đỉnh của một hình gốc (mét, theo hệ của hình), gồm mọi phần (Items) của nó: hộp bao và trục chính, tính một lần."""

    def __init__(self, phan):
        self.phan = [np.asarray(p, float).reshape(-1, 3) for p in phan if len(p)]
        if not self.phan:
            raise ValueError('hình rỗng')
        self.dinh = np.vstack(self.phan)

    @cached_property
    def hop(self):
        return self.dinh.min(0), self.dinh.max(0)

    @cached_property
    def pca(self):
        """(tâm, 3 trục trực giao theo hàng, min, max theo từng trục)."""
        tam = self.dinh.mean(0)
        truc = np.linalg.svd(self.dinh - tam, full_matrices=False)[2] if len(self.dinh) > 2 else np.eye(3)
        if truc.shape[0] < 3:
            truc = np.eye(3)
        toa = (self.dinh - tam) @ truc.T
        return tam, truc, toa.min(0), toa.max(0)

    @cached_property
    def cac_phan(self):
        """Từng phần của hình gốc như một hình riêng (một phần: chính nó)."""
        return [self] if len(self.phan) == 1 else [_HinhGoc([p]) for p in self.phan]

    @cached_property
    def truc_dai(self):
        """(hai đầu theo hệ hình, bán kính theo cạnh ngang nhỏ nhất, độ lệch p95 của đỉnh so với trục): trục dài nhất của hộp bao có hướng."""
        tam, truc, lo, hi = self.pca
        dai = hi - lo
        k = int(np.argmax(dai))
        mid = (lo + hi) / 2
        diem = []
        for v in (lo[k], hi[k]):
            toa = mid.copy()
            toa[k] = v
            diem.append(tam + toa @ truc)
        ngang = np.delete((self.dinh - tam) @ truc.T - mid, k, axis=1)
        return diem, float(np.delete(dai, k).min()) / 2, float(np.percentile(np.hypot(ngang[:, 0], ngang[:, 1]), 95))

class _Doc:
    """Trạng thái đọc một file IFC: đơn vị, bộ nhớ đệm hình gốc, cổng nối."""

    def __init__(self, f, local):
        self.f = f
        self.local = local
        self.scale = uu.calculate_unit_scale(f)
        self.st = ifcopenshell.geom.settings()
        self.goc = {}
        self.cong = _cong_theo_phan_tu(f)
        self.chu_cong = {p.id(): eid for eid, ps in self.cong.items() for p in ps}
        self.noi = {}
        for rel in f.by_type('IfcRelConnectsPorts'):
            a, b = rel.RelatingPort, rel.RelatedPort
            self.noi.setdefault(a.id(), []).append(b.id())
            self.noi.setdefault(b.id(), []).append(a.id())
        self.ban_kinh = {}  # id phần tử → bán kính ống đã đọc (m)

    # --- vị trí
    def vi_tri(self, obj):
        return _met(up.get_local_placement(obj.ObjectPlacement), self.scale)

    def cuc_bo(self, pts):
        """Điểm thế giới (m) → [[x, y, z]] mét cục bộ."""
        p = np.atleast_2d(np.asarray(pts, float))
        x, y = self.local(p[:, 0], p[:, 1])
        return np.column_stack([x, y, p[:, 2]])

    def goc_xoay(self, o, huong):
        """Góc (rad) của hướng ngang `huong` tại điểm thế giới `o` (m), đo trong hệ cục bộ (x Đông, y Bắc)."""
        if math.hypot(huong[0], huong[1]) < 1e-9:
            return 0.0
        a, b = self.cuc_bo([o, np.asarray(o) + 10.0 * np.asarray(huong, float)])
        return math.atan2(b[1] - a[1], b[0] - a[0])

    # --- hình
    def _items(self, el):
        reps = el.Representation.Representations
        thân = [r for r in reps if r.RepresentationIdentifier == 'Body'] or list(reps)
        return [i for r in thân for i in r.Items]

    def _dinh_phan(self, rep):
        """Đỉnh (m) của từng phần (Item) của một representation."""
        kq = []
        for it in rep.Items:
            if it.is_a('IfcTessellatedFaceSet'):
                kq.append(np.array(it.Coordinates.CoordList, float) * self.scale)
            else:
                kq.append(np.array(ifcopenshell.geom.create_shape(self.st, it).verts, float).reshape(-1, 3))
        return kq

    def hinh(self, el):
        """→ (_HinhGoc, ma trận hình→phần tử). Hình gốc dùng chung chỉ dựng một lần."""
        for it in self._items(el):
            if it.is_a('IfcMappedItem'):
                src = it.MappingSource
                if src.id() not in self.goc:
                    self.goc[src.id()] = _HinhGoc(self._dinh_phan(src.MappedRepresentation))
                t = up.get_cartesiantransformationoperator3d(it.MappingTarget) @ np.linalg.inv(up.get_axis2placement(src.MappingOrigin))
                return self.goc[src.id()], _met(t, self.scale)
        return _HinhGoc([np.array(ifcopenshell.geom.create_shape(self.st, el).geometry.verts, float).reshape(-1, 3)]), np.eye(4)

    # --- trục
    def truc_dun(self, el, m):
        """Ống đùn tròn/chữ nhật → (hai đầu thế giới (m), bán kính (m)); không phải phép đùn → None."""
        for it in self._items(el):
            if not it.is_a('IfcExtrudedAreaSolid'):
                continue
            sa = it.SweptArea
            if sa.is_a('IfcCircleProfileDef'):
                r = sa.Radius * self.scale
            elif sa.is_a('IfcRectangleProfileDef'):
                r = max(sa.XDim, sa.YDim) * self.scale / 2
            else:
                continue
            xy = sa.Position.Location.Coordinates if sa.Position else (0.0, 0.0)
            dau = np.array([xy[0], xy[1], 0.0]) * self.scale
            h = np.array(it.ExtrudedDirection.DirectionRatios, float)
            cuoi = dau + h / np.linalg.norm(h) * it.Depth * self.scale
            a = m @ _met(up.get_axis2placement(it.Position), self.scale)
            return [_hom(a, dau), _hom(a, cuoi)], r
        return None

    def truc_hop(self, el, m):
        """Trục dài nhất của hộp bao có hướng (PCA mọi phần của hình gốc) → (hai đầu thế giới (m), bán kính theo cạnh ngang nhỏ nhất)."""
        hg, t = self.hinh(el)
        diem, r, _ = hg.truc_dai
        return [_hom(m @ t, p) for p in diem], r

    def truc_cac_phan(self, el, m):
        """Mỗi phần của hình gốc một trục → [(hai đầu thế giới (m), bán kính, độ lệch p95)]."""
        hg, t = self.hinh(el)
        return [([_hom(m @ t, p) for p in ph.truc_dai[0]], ph.truc_dai[1], ph.truc_dai[2]) for ph in hg.cac_phan]

def _lam_tron(v, n=4):
    return None if v is None else round(float(v), n)


def _dai(truc):
    return sum(math.dist(a, b) for a, b in zip(truc, truc[1:]))


def _doi_tuong_truc(el, loai, ten, bo_mon, truc, ban_kinh, dn, ma=None):
    ten_l = ten_loai(ten)
    dn = dn if dn is not None else doc_dn(ten_l)
    if dn is None:
        dn = round(2 * ban_kinh * 1000)
    cao_do_day = min(p[2] for p in truc) - ban_kinh  # luôn theo hình: InvertElevation lệch hệ cao độ ở file thoát thải
    return {
        'ma': ma or el.GlobalId, 'lop': el.is_a(), 'loai': loai, 'tenLoai': ten_l, 'dn': dn,
        'vatLieu': doc_vat_lieu(bo_mon, ten_l),
        'truc': [[_lam_tron(v) for v in p] for p in truc],
        'banKinh': _lam_tron(ban_kinh), 'dai': _lam_tron(_dai(truc), 3), 'caoDoDay': _lam_tron(cao_do_day),
    }


# ---------------------------------------------------------------- từng loại

def _ong(d, el, loai, ten, bo_mon):
    m = d.vi_tri(el)
    kq = d.truc_dun(el, m)
    if kq is None:
        kq = d.truc_hop(el, m)
    pts, r = kq
    truc = d.cuc_bo(pts)
    d.ban_kinh[el.id()] = r
    return [_doi_tuong_truc(el, loai, ten, bo_mon, truc, r, None)]

def _cong(d, el, ten, bo_mon, canh_bao):
    """Cống: mỗi phần dài của hình gốc một trục (`ma#1`, `ma#2`… khi còn nhiều phần).

    Phần ngắn hơn 4 × bán kính (đầu nối, vòng đệm) bỏ đi, trừ phần dài nhất; trả về (đối tượng, số phần phụ đã bỏ).
    Phần cong quá mức thì ghi cảnh báo, vẫn giữ."""
    dn = doc_dn(ten_loai(ten))
    cho_hop = 'than_cong' in _chuan(ten).lower() or 'thancong' in _chuan(ten).lower()
    phan = []
    for pts, r, lech in d.truc_cac_phan(el, d.vi_tri(el)):
        if dn is not None and not cho_hop:
            r = dn / 2000
        phan.append((pts, r, lech, math.dist(pts[0], pts[1])))
    dai_nhat = max(range(len(phan)), key=lambda i: phan[i][3])
    giu = [x for i, x in enumerate(phan) if i == dai_nhat or x[3] >= 4 * x[1]]
    kq = []
    for i, (pts, r, lech, _) in enumerate(giu, 1):
        if lech > max(3 * r, 1.0):
            canh_bao.append(f'{el.GlobalId} ({ten_loai(ten)}): hình không thẳng, độ lệch p95 {lech:.2f} m so với trục')
        ma = el.GlobalId if len(giu) == 1 else f'{el.GlobalId}#{i}'
        kq.append(_doi_tuong_truc(el, 'cong', ten, bo_mon, d.cuc_bo(pts), r, dn, ma=ma))
    d.ban_kinh[el.id()] = max(o['banKinh'] for o in kq)
    return kq, len(phan) - len(giu)

def _ban_kinh_noi(d, port):
    """Bán kính lớn nhất của các ống nối vào cổng này; không có → None."""
    rs = [d.ban_kinh[d.chu_cong[q]] for q in d.noi.get(port.id(), []) if d.chu_cong.get(q) in d.ban_kinh]
    return max(rs) if rs else None


def _co(d, el, ten, bo_mon):
    ports = d.cong.get(el.id(), [])
    if len(ports) < 2:
        return None
    toa = [up.get_local_placement(p.ObjectPlacement)[:3, 3] * d.scale for p in ports]
    if len(ports) == 2:
        doan = [(toa, [ports[0], ports[1]])]
    else:
        tam = np.mean(toa, axis=0)
        doan = [([t, tam], [p]) for t, p in zip(toa, ports)]
    theo_cong = [_ban_kinh_noi(d, p) for p in ports]
    chung = max((r for r in theo_cong if r is not None), default=None)
    if chung is None:
        hg, t = d.hinh(el)
        chung = float((hg.hop[1] - hg.hop[0]).min() * np.linalg.norm(t[:3, 0])) / 2
    kq = []
    for i, (pts, cac_cong) in enumerate(doan, 1):
        r = next((x for x in (_ban_kinh_noi(d, p) for p in cac_cong) if x is not None), chung)
        ma = el.GlobalId if len(doan) == 1 else f'{el.GlobalId}#{i}'
        kq.append(_doi_tuong_truc(el, 'co', ten, bo_mon, d.cuc_bo(pts), r, None, ma=ma))
    return kq


def _diem(d, el, loai, ten, bo_mon):
    hg, t = d.hinh(el)
    a = d.vi_tri(el) @ t
    lo, hi = hg.hop
    day = _hom(a, [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]])
    kt = (hi - lo) * np.linalg.norm(a[:3, :3], axis=0)
    ten_l = ten_loai(ten)
    return [{
        'ma': el.GlobalId, 'lop': el.is_a(), 'loai': loai, 'tenLoai': ten_l, 'dn': doc_dn(ten_l),
        'vatLieu': doc_vat_lieu(bo_mon, ten_l),
        'vt': [_lam_tron(v) for v in d.cuc_bo(day)[0]], 'kt': [_lam_tron(v) for v in kt],
        'xoay': _lam_tron(d.goc_xoay(day, a[:3, 0])),
    }]


def doc_doi_tuong(ifc_path, bo_mon, local):
    """File IFC → (danh sách đối tượng theo định dạng trung gian, chưa có `trangThai`; thongKe)."""
    f = ifcopenshell.open(ifc_path)
    d = _Doc(f, local)
    ket_qua, tru_hoan, bo_qua, canh_bao, phan_phu = [], [], 0, [], 0
    for el in f.by_type('IfcElement'):
        if el.is_a('IfcOpeningElement'):
            continue
        ten = el.Name or ''
        loai = phan_loai(bo_mon, el.is_a(), ten)
        if loai is None:
            continue
        if el.Representation is None:
            bo_qua += 1
            continue
        if loai == 'co':
            tru_hoan.append((el, ten))
            continue
        try:
            if loai in ('ong', 'ong-luon'):
                kq = _ong(d, el, loai, ten, bo_mon)
            elif loai == 'cong':
                kq, bo = _cong(d, el, ten, bo_mon, canh_bao)
                phan_phu += bo
            else:
                kq = _diem(d, el, loai, ten, bo_mon)
        except Exception as e:  # hình hỏng: bỏ phần tử, ghi cảnh báo
            kq = None
            canh_bao.append(f'{el.GlobalId} ({ten}): {e}')
        if kq is None:
            bo_qua += 1
        else:
            ket_qua += kq
    for el, ten in tru_hoan:  # co cần bán kính ống đã đọc ở trên
        try:
            kq = _co(d, el, ten, bo_mon)
        except Exception as e:
            kq = None
            canh_bao.append(f'{el.GlobalId} ({ten}): {e}')
        if kq is None:
            bo_qua += 1
        else:
            ket_qua += kq
    thong_ke = {'tong': len(ket_qua), 'theoLoai': dict(Counter(o['loai'] for o in ket_qua)),
                'theoTrangThai': {}, 'boQua': bo_qua, 'phanPhu': phan_phu, 'canhBao': canh_bao}
    return ket_qua, thong_ke
