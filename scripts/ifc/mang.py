"""Đồ thị mạng dựng từ HÌNH HỌC của đối tượng hạ tầng (không dùng quan hệ cổng: Revit cho quan hệ cổng vỡ vụn).

Cạnh = một đoạn `ong` / `ong-luon` / `cong` (bị chia ở chỗ có đầu ống khác hoặc thiết bị chạm vào thân); nút = chỗ nối, thiết bị, đầu hở.
`co` (chân co, te) chỉ để nối: sau khi ghép, mỗi chân co co lại thành một điểm, không thành cạnh.
Toạ độ mét cục bộ như file trung gian của `ha_tang`. Chỉ cần numpy + shapely.
"""
import math
from collections import Counter

import numpy as np
import shapely

LOAI_CANH = ('ong', 'ong-luon', 'cong')
THIET_BI = ('van', 'ho-ga', 'cua-xa', 'tru-cuu-hoa', 'hop-tuoi', 'tram-bom', 'rmu', 'tba')
DU_Z = 1.0  # m: khoảng nới thêm (ngoài bán kính ống) của khoảng cao độ khi xét đầu ống chạm thân ống khác
BAN_KINH_THIET_BI_TOI_DA = 5.0  # m: trần bán kính nối thiết bị (cũng là ngưỡng ghép thiết bị vào đầu ống)
# m: thiết bị có cạnh đáy (kt[0] hoặc kt[1]) lớn hơn số này không nối vào ống (nhà trạm bơm 100 × 54 m hút mọi ống trong ~58 m
# vào một nút). Cùng ngưỡng với TRAM_BOM_LON ở server/tiles/layer-ha-tang.mjs (bộ dựng tile bỏ hình nhà trạm bơm lớn hơn số này).
CANH_THIET_BI_TOI_DA = 20.0


class _Nhom:
    """Union-find trên các điểm thô."""

    def __init__(self):
        self.cha = []

    def them(self):
        self.cha.append(len(self.cha))
        return len(self.cha) - 1

    def goc(self, k):
        c = self.cha
        while c[k] != k:
            c[k] = c[c[k]]
            k = c[k]
        return k

    def gop(self, a, b):
        a, b = self.goc(a), self.goc(b)
        if a != b:
            self.cha[max(a, b)] = min(a, b)  # gốc nhỏ nhất: thứ tự ổn định


def _chieu(p, a, b):
    """Hình chiếu 2D của các điểm p (m,2) lên đoạn a→b (n,2), từng cặp: (t trong [0,1], khoảng cách 2D)."""
    d = b - a
    l2 = (d * d).sum(axis=1)
    t = np.where(l2 > 1e-12, ((p - a) * d).sum(axis=1) / np.where(l2 > 1e-12, l2, 1.0), 0.0)
    t = np.clip(t, 0.0, 1.0)
    gan = a + d * t[:, None]
    return t, np.hypot(*(p - gan).T), np.sqrt(l2)


def _lam_tron(v, n=4):
    return round(float(v), n)


def tu_hinh_hoc(doi_tuong, ngo_ghep=1.0, ngo_thiet_bi=1.0, bo_mon=None):
    """Đồ thị từ hình học (`nguon: "hinh-hoc"`), định dạng `mang-*.json`.

    - Đầu của mỗi đoạn (cạnh hoặc chân co) nối với đoạn khác nếu cách ≤ `ngo_ghep` (2D, và cao độ trong khoảng của đoạn kia):
      gần một đầu thì ghép hai đầu; ngược lại (vào thân) thì chia đoạn kia tại hình chiếu (`tach`).
    - Thiết bị nối với mọi đoạn đi qua trong bán kính `min(hypot(kt[0], kt[1]) / 2 + ngo_thiet_bi, 5)` (2D), tại điểm gần nhất;
      thiết bị có cạnh đáy > 20 m (nhà trạm bơm) không nối (vẫn là nút, bậc 0).
    - Chân co co lại thành một điểm; nút: vị trí = trung bình các điểm gộp; cạnh hai đầu cùng nút bị bỏ (`vong`)."""
    doan = [o for o in doi_tuong if o['loai'] in LOAI_CANH or (o['loai'] == 'co' and 'truc' in o)]
    tb = [o for o in doi_tuong if o['loai'] in THIET_BI and 'vt' in o]
    n = len(doan)
    nhom = _Nhom()
    A = np.array([o['truc'][0] for o in doan], float).reshape(-1, 3)
    B = np.array([o['truc'][-1] for o in doan], float).reshape(-1, 3)
    r = np.array([o.get('banKinh') or 0.0 for o in doan], float)
    z_thap, z_cao = np.minimum(A[:, 2], B[:, 2]) - r - DU_Z, np.maximum(A[:, 2], B[:, 2]) + r + DU_Z
    vi_tri = []  # toạ độ điểm thô (None: điểm trung gian không tính vào trung bình)
    for k in range(2 * n):  # điểm thô 2i = đầu A, 2i+1 = đầu B
        nhom.them()
        vi_tri.append((A if k % 2 == 0 else B)[k // 2])
    cat = [[] for _ in range(n)]  # đoạn i → [(t, điểm thô cần ghép vào chỗ cắt)]
    tach = 0

    def vao_doan(j, t, l2, diem_tho, nguong, dem_tach):
        """Điểm thô nối vào đoạn j tại tham số t: gần đầu thì ghép với đầu, ngược lại ghi nhận chỗ cắt."""
        nonlocal tach
        if t * l2 <= nguong:
            nhom.gop(diem_tho, 2 * j)
        elif (1 - t) * l2 <= nguong:
            nhom.gop(diem_tho, 2 * j + 1)
        else:
            cat[j].append((float(t), diem_tho))
            tach += dem_tach

    if n:
        cay = shapely.STRtree(shapely.linestrings(np.stack([A[:, :2], B[:, :2]], axis=1)))
        # --- đầu đoạn chạm đoạn khác
        diem_dau = np.vstack([A, B])[np.argsort(np.r_[np.arange(n) * 2, np.arange(n) * 2 + 1])]  # theo thứ tự điểm thô
        q, j = cay.query(shapely.points(diem_dau[:, :2]), predicate='dwithin', distance=ngo_ghep)
        giu = q // 2 != j
        q, j = q[giu], j[giu]
        if len(q):
            t, kc, l2 = _chieu(diem_dau[q, :2], A[j, :2], B[j, :2])
            zq = diem_dau[q, 2]
            ok = (kc <= ngo_ghep + 1e-9) & (zq >= z_thap[j]) & (zq <= z_cao[j])
            for qi, ji, ti, li in zip(q[ok].tolist(), j[ok].tolist(), t[ok].tolist(), l2[ok].tolist()):
                vao_doan(ji, ti, li, qi, ngo_ghep, 1)
    # --- thiết bị
    hub = []  # điểm thô của từng thiết bị (không có vị trí tính trung bình)
    for o in tb:
        hub.append(nhom.them())
        vi_tri.append(None)
    cham = [False] * len(tb)
    noi_duoc = [i for i, o in enumerate(tb) if max(o['kt'][0], o['kt'][1]) <= CANH_THIET_BI_TOI_DA]
    if n and noi_duoc:
        vt = np.array([tb[i]['vt'][:2] for i in noi_duoc], float)
        ban = np.array([min(math.hypot(tb[i]['kt'][0], tb[i]['kt'][1]) / 2 + ngo_thiet_bi, BAN_KINH_THIET_BI_TOI_DA)
                        for i in noi_duoc], float)
        q, j = cay.query(shapely.points(vt), predicate='dwithin', distance=ban)
        if len(q):
            t, _, l2 = _chieu(vt[q], A[j, :2], B[j, :2])
            for qi, ji, ti, li in zip(q.tolist(), j.tolist(), t.tolist(), l2.tolist()):
                cham[noi_duoc[qi]] = True
                vao_doan(ji, ti, li, hub[noi_duoc[qi]], ban[qi], 0)

    # --- chia đoạn tại các chỗ cắt (chỗ cắt cách nhau ≤ ngo_ghep dọc đoạn gộp làm một)
    manh = []  # (chỉ số đoạn, điểm thô a, điểm thô b, t0, t1)
    for i in range(n):
        dai3 = float(np.linalg.norm(B[i] - A[i]))
        nhom_cat = []
        for t, dt in sorted(cat[i]):
            if nhom_cat and (t - nhom_cat[-1][-1][0]) * dai3 <= ngo_ghep:
                nhom_cat[-1].append((t, dt))
            else:
                nhom_cat.append([(t, dt)])
        moc = [(0.0, 2 * i)]
        for g in nhom_cat:
            t = sum(x[0] for x in g) / len(g)
            k = nhom.them()
            vi_tri.append(A[i] + (B[i] - A[i]) * t)
            for _, dt in g:
                nhom.gop(k, dt)
            moc.append((t, k))
        moc.append((1.0, 2 * i + 1))
        manh += [(i, a[1], b[1], a[0], b[0]) for a, b in zip(moc, moc[1:])]

    # --- co lại chân co; chỉ còn cạnh của ống / cống / ống luồn
    canh_tho = []
    for i, ka, kb, t0, t1 in manh:
        if doan[i]['loai'] == 'co':
            nhom.gop(ka, kb)
        else:
            canh_tho.append((i, ka, kb, t0, t1))

    # --- nút
    cac_nhom = {}
    for k in range(len(nhom.cha)):
        cac_nhom.setdefault(nhom.goc(k), []).append(k)
    ds_canh, vong, bac = [], 0, Counter()
    for i, ka, kb, t0, t1 in canh_tho:
        a, b = nhom.goc(ka), nhom.goc(kb)
        if a == b:
            vong += 1
            continue
        o = doan[i]
        bac[a] += 1
        bac[b] += 1
        dai = o['dai'] if (t0, t1) == (0.0, 1.0) else _lam_tron((t1 - t0) * o['dai'], 3)
        z0, z1 = o['truc'][0][2], o['truc'][-1][2]
        ds_canh.append((o, a, b, dai, z0 + (z1 - z0) * t0, z0 + (z1 - z0) * t1))
    thiet_bi_cua = {}
    for h, o in zip(hub, tb):
        thiet_bi_cua.setdefault(nhom.goc(h), []).append(o)
    id_nut, nut, roi = {}, [], 0
    for goc in sorted(set(bac) | set(thiet_bi_cua)):
        ds_tb = thiet_bi_cua.get(goc, [])
        diem = [vi_tri[k] for k in cac_nhom[goc] if vi_tri[k] is not None]
        p = np.mean(diem, axis=0) if diem else np.array([ds_tb[0]['vt'][0], ds_tb[0]['vt'][1], ds_tb[0]['vt'][2] + ds_tb[0]['kt'][2] / 2])
        if ds_tb:
            loai, ma, khac = ds_tb[0]['loai'], ds_tb[0]['ma'], [o['ma'] for o in ds_tb[1:]]
            if not bac[goc]:
                roi += len(ds_tb)
        else:
            loai, ma, khac = ('noi' if bac[goc] >= 2 else 'cuoi'), None, []
        id_nut[goc] = len(nut)
        nut.append({'id': len(nut), 'loai': loai, 'ma': ma, 'maKhac': khac, 'x': _lam_tron(p[0]), 'y': _lam_tron(p[1]), 'z': _lam_tron(p[2])})
    canh = [{'id': i, 'ma': o['ma'], 'a': id_nut[a], 'b': id_nut[b], 'dn': o.get('dn'), 'dai': dai,
             'zA': _lam_tron(za), 'zB': _lam_tron(zb), 'trangThai': o.get('trangThai')}
            for i, (o, a, b, dai, za, zb) in enumerate(ds_canh)]
    g = {'boMon': bo_mon, 'nguon': 'hinh-hoc', 'ngoGhep': ngo_ghep, 'ngoThietBi': ngo_thiet_bi,
         'nut': nut, 'canh': canh, 'tach': tach, 'thietBiRoi': roi, 'vong': vong}
    g['thanhPhan'] = thanh_phan(g)
    return g


def z_mat(diem, zs, lo, cao_do_goc):
    """Cao độ mặt đất thật (m) tại từng điểm (x, y) mét cục bộ: mặt đường / hè IFC (`zs` = `ifc_geo.ZSampler`, trả None ngoài
    slab) nếu điểm nằm trên slab; không thì cao độ của lô chứa điểm (`lo` = [(đa giác shapely mét cục bộ, z)], cùng giá trị
    `cao-do-lo.json`); không thì `cao_do_goc`. `zs` None → bỏ bước đường. → list float, làm tròn mm."""
    pts = np.asarray(diem, float).reshape(-1, 2)
    if not len(pts):
        return []
    kq = [None] * len(pts)
    if zs is not None:
        kq = list(zs(pts))
    con = [i for i, v in enumerate(kq) if v is None]
    if con and lo:
        cay = shapely.STRtree([p for p, _ in lo])
        q, k = cay.query(shapely.points(pts[con]), predicate='intersects')
        for qi, ki in sorted(zip(q.tolist(), k.tolist())):  # nhiều lô chứa một điểm (ranh chung): lô chỉ số nhỏ nhất
            if kq[con[qi]] is None:
                kq[con[qi]] = lo[ki][1]
    return [_lam_tron(cao_do_goc if v is None else v, 3) for v in kq]

def gan_z_mat(g, zs, lo, cao_do_goc):
    """Thêm `zMat` (cao độ mặt đất thật tại nút, xem `z_mat`) vào mọi nút của đồ thị `g`; trả `g`."""
    for n, z in zip(g['nut'], z_mat([(n['x'], n['y']) for n in g['nut']], zs, lo, cao_do_goc)):
        n['zMat'] = z
    return g

def _thanh_phan_canh(g):
    """{gốc: tổng chiều dài} cho các thành phần liên thông có ít nhất một cạnh."""
    cha = {}

    def goc(x):
        while cha.setdefault(x, x) != x:
            cha[x] = cha[cha[x]]
            x = cha[x]
        return x
    for c in g['canh']:
        cha[goc(c['a'])] = goc(c['b'])
    dai = Counter()
    for c in g['canh']:
        dai[goc(c['a'])] += c.get('dai') or 0.0
    return dai


def thanh_phan(g):
    """Số thành phần liên thông có ít nhất một cạnh (nút rời, thiết bị rời không tính); đồ thị rỗng → 0."""
    return len(_thanh_phan_canh(g))


def ty_le_lon_nhat(g):
    """Thành phần dài nhất chiếm bao nhiêu phần tổng chiều dài cạnh (0 khi không có cạnh)."""
    dai = _thanh_phan_canh(g)
    tong = sum(dai.values())
    return max(dai.values()) / tong if tong > 0 else 0.0
