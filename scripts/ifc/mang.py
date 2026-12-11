"""Đồ thị mạng từ đối tượng hạ tầng: cạnh = ống / ống luồn / cống, nút = chỗ nối, thiết bị điểm, đầu hở.

Hai nguồn: quan hệ nối cổng (`tu_cong`, mạng có `IfcRelConnectsPorts`) và hình học (`tu_hinh_hoc`, thoát nước mưa không có quan hệ cổng).
Toạ độ mét cục bộ như file trung gian của `ha_tang`.
"""
import math
from collections import Counter

import numpy as np
import shapely

import ha_tang

LOAI_CANH = ('ong', 'ong-luon', 'cong')
# loại đối tượng điểm thành nút có `ma`; hộp tưới cây là van
THIET_BI = {'van': 'van', 'hop-tuoi': 'van', 'ho-ga': 'ho-ga', 'cua-xa': 'cua-xa', 'tru-cuu-hoa': 'tru-cuu-hoa',
            'tram-bom': 'tram-bom', 'rmu': 'rmu', 'tba': 'tba'}


class _Nhom:
    """Union-find trên các đầu mối (đầu cạnh, thiết bị, co); không gộp hai đầu của cùng một cạnh, không gộp hai thiết bị."""

    def __init__(self):
        self.cha, self.canh, self.tb = {}, {}, {}

    def them(self, k, canh=None, thiet_bi=False):
        self.cha[k] = k
        self.canh[k] = {canh} if canh is not None else set()
        self.tb[k] = 1 if thiet_bi else 0

    def goc(self, k):
        while self.cha[k] != k:
            self.cha[k] = self.cha[self.cha[k]]
            k = self.cha[k]
        return k

    def gop(self, a, b):
        """True nếu gộp được (hai nhóm khác nhau và không vi phạm ràng buộc)."""
        a, b = self.goc(a), self.goc(b)
        if a == b or self.canh[a] & self.canh[b] or (self.tb[a] and self.tb[b]):
            return False
        self.cha[b] = a
        self.canh[a] |= self.canh[b]
        self.tb[a] += self.tb[b]
        return True


def _tb_tam(o):
    """Tâm thiết bị điểm: giữa hộp bao theo chiều cao (vt là tâm mặt đáy)."""
    return [o['vt'][0], o['vt'][1], o['vt'][2] + o['kt'][2] / 2]


def _lam_tron(p):
    return [round(float(v), 4) for v in p]


def _xuat(ten_bo_mon, nguon, nhom, canh, thiet_bi, vt_dau, vt_tb, vt_hub, ghep, ngo_ghep):
    """Nhóm đầu mối → định dạng `mang-*.json`.

    canh: [đối tượng]; thiet_bi: {khoá: đối tượng}; vt_dau[(i, 0|1)] / vt_tb[khoá] / vt_hub[khoá] là toạ độ."""
    nhom_nut = {}
    for k in nhom.cha:  # thứ tự thêm vào: đầu cạnh, thiết bị, co
        nhom_nut.setdefault(nhom.goc(k), []).append(k)
    nut, id_nut = [], {}
    for goc, ks in nhom_nut.items():
        dau = [k for k in ks if k[0] == 'e']
        tb = [k for k in ks if k[0] == 'd']
        hub = [k for k in ks if k[0] == 'h']
        if not dau and not tb:
            continue
        if tb:
            o = thiet_bi[tb[0]]
            loai, ma, p = THIET_BI[o['loai']], o['ma'], vt_tb[tb[0]]
        else:
            loai, ma = ('cuoi' if len(dau) == 1 else 'noi'), None
            p = np.mean([vt_hub[k] for k in hub], axis=0) if hub else np.mean([vt_dau[(k[1], k[2])] for k in dau], axis=0)
        id_nut[goc] = len(nut)
        nut.append({'id': len(nut), 'loai': loai, 'ma': ma, **dict(zip('xyz', _lam_tron(p)))})
    ds_canh = []
    for i, o in enumerate(canh):
        ds_canh.append({'id': i, 'ma': o['ma'], 'a': id_nut[nhom.goc(('e', i, 0))], 'b': id_nut[nhom.goc(('e', i, 1))],
                        'dn': o.get('dn'), 'dai': o['dai'], 'zA': o['truc'][0][2], 'zB': o['truc'][-1][2],
                        'trangThai': o.get('trangThai')})
    g = {'boMon': ten_bo_mon, 'nguon': nguon, 'nut': nut, 'canh': ds_canh, 'ghep': ghep, 'ngoGhep': ngo_ghep}
    g['thanhPhan'] = thanh_phan(g)
    return g


def _khoi_tao(doi_tuong, bo_mon):
    canh = [o for o in doi_tuong if o['loai'] in LOAI_CANH]
    thiet_bi = {('d', o['ma']): o for o in doi_tuong if o['loai'] in THIET_BI}
    nhom = _Nhom()
    vt_dau, vt_tb = {}, {}
    for i, o in enumerate(canh):
        for e, p in enumerate((o['truc'][0], o['truc'][-1])):
            nhom.them(('e', i, e), canh=i)
            vt_dau[(i, e)] = p
    for k, o in thiet_bi.items():
        nhom.them(k, thiet_bi=True)
        vt_tb[k] = _tb_tam(o)
    return canh, thiet_bi, nhom, vt_dau, vt_tb


def tu_cong(f, doi_tuong, local, bo_mon=None):
    """Đồ thị từ `IfcRelConnectsPorts` (`nguon: "cong"`).

    Nút `noi` tại mỗi chỗ nối (co không thành cạnh: các ống qua co gặp nhau tại một nút đặt ở trọng tâm cổng của co);
    thiết bị điểm là nút mang `ma`; đầu ống không nối gì là nút `cuoi`."""
    canh, thiet_bi, nhom, vt_dau, vt_tb = _khoi_tao(doi_tuong, bo_mon)
    cong, noi = ha_tang.do_thi_cong(f, local)
    cong_cua = {}
    for pid, (eid, p) in cong.items():
        cong_cua.setdefault(eid, []).append((pid, p))
    dau_cua = {}   # id phần tử → [(chỉ số cạnh)] của ống/cống thuộc phần tử đó
    for i, o in enumerate(canh):
        try:
            dau_cua.setdefault(f.by_guid(o['ma'].split('#')[0]).id(), []).append(i)
        except RuntimeError:
            continue
    tb_cua = {}
    for k in thiet_bi:
        try:
            tb_cua[f.by_guid(k[1]).id()] = k
        except RuntimeError:
            continue
    vt_hub = {}
    khoa = {}  # id cổng → đầu mối
    for eid, ports in cong_cua.items():
        if eid in dau_cua:
            for pid, p in ports:  # cổng gắn vào đầu trục gần nhất của phần tử
                kc = min(((i, e) for i in dau_cua[eid] for e in (0, 1)), key=lambda ie: math.dist(p, vt_dau[ie]))
                khoa[pid] = ('e',) + kc
        elif eid in tb_cua:
            for pid, _ in ports:
                khoa[pid] = tb_cua[eid]
            vt_tb[tb_cua[eid]] = list(np.mean([p for _, p in ports], axis=0))
        else:
            k = ('h', eid)
            for pid, _ in ports:
                khoa[pid] = k
            vt_hub[k] = list(np.mean([p for _, p in ports], axis=0))
    for k in vt_hub:
        nhom.them(k)
    for a, b in noi:
        if a in khoa and b in khoa:
            nhom.gop(khoa[a], khoa[b])
    return _xuat(bo_mon, 'cong', nhom, canh, thiet_bi, vt_dau, vt_tb, vt_hub, 0, None)


def tu_hinh_hoc(doi_tuong, ngo_ghep=0.5, bo_mon=None):
    """Đồ thị ghép đầu trục với nhau và với tâm thiết bị điểm trong `ngo_ghep` mét (3D) (`nguon: "hinh-hoc"`).

    Cặp gần nhất ghép trước; hai đầu cùng một cạnh và hai thiết bị không ghép với nhau. `ghep` = số lần ghép."""
    canh, thiet_bi, nhom, vt_dau, vt_tb = _khoi_tao(doi_tuong, bo_mon)
    khoa = [('e', i, e) for i in range(len(canh)) for e in (0, 1)] + list(thiet_bi)
    toa = np.array([vt_dau[(k[1], k[2])] if k[0] == 'e' else vt_tb[k] for k in khoa], float).reshape(-1, 3)
    ghep = 0
    if len(khoa) > 1:
        diem = shapely.points(toa[:, :2])
        q, t = shapely.STRtree(diem).query(diem, predicate='dwithin', distance=ngo_ghep)
        giu = q < t
        q, t = q[giu], t[giu]
        cach = np.linalg.norm(toa[q] - toa[t], axis=1)
        for j in np.argsort(cach, kind='stable'):
            if cach[j] <= ngo_ghep and nhom.gop(khoa[q[j]], khoa[t[j]]):
                ghep += 1
    return _xuat(bo_mon, 'hinh-hoc', nhom, canh, thiet_bi, vt_dau, vt_tb, {}, ghep, ngo_ghep)


def thanh_phan(g):
    """Số thành phần liên thông (nút rời tính là một thành phần); đồ thị rỗng → 0."""
    cha = {}

    def goc(x):
        while cha[x] != x:
            cha[x] = cha[cha[x]]
            x = cha[x]
        return x
    for n in g['nut']:
        cha[n['id']] = n['id']
    for c in g['canh']:
        cha.setdefault(c['a'], c['a'])
        cha.setdefault(c['b'], c['b'])
        cha[goc(c['a'])] = goc(c['b'])
    return len({goc(x) for x in cha})


def ty_le_lon_nhat(g):
    """Thành phần nhiều cạnh nhất chiếm bao nhiêu phần số cạnh (0 khi không có cạnh)."""
    if not g['canh']:
        return 0.0
    cha = {}

    def goc(x):
        while cha.setdefault(x, x) != x:
            cha[x] = cha[cha[x]]
            x = cha[x]
        return x
    for c in g['canh']:
        cha[goc(c['a'])] = goc(c['b'])
    dem = Counter(goc(c['a']) for c in g['canh'])
    return max(dem.values()) / len(g['canh'])
