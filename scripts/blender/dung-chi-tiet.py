"""Dựng chi tiết nhà xưởng mẫu từ khung (scripts/blender/khung-xuong.mjs) → GLB chỉ gồm chi tiết.

  blender -b --factory-startup -P scripts/blender/dung-chi-tiet.py -- <khung.json> <ra.glb>

Toạ độ khung và GLB ra: hệ cục bộ của factory_building_01, glTF Y lên, mét. Mỗi nhóm (solar, mai, tuong, cua; nhóm
rỗng thì bỏ) là một đối tượng `factory_building_01_details_<nhóm>`. Vật liệu đặt đúng tên vật liệu có sẵn của mẫu
(ghep-chi-tiet.mjs thay bằng vật liệu gốc), trừ `solar_panel` (mới, ảnh lưới tấm pin). Hướng mặt tính theo tâm khối
(khối lồi) nên không cần recalc normal. In một dòng `KET_QUA {json}` cho lam-dep-xuong.mjs.
"""
import json
import math
import sys

import bpy

argv = sys.argv[sys.argv.index('--') + 1:]
with open(argv[0], encoding='utf-8') as f:
    K = json.load(f)
RA = argv[1]
T, M = K['tuong'], K['mai']
DOC = K['kieuMai'] == 'doc'
TIEN_TO = 'factory_building_01_details_'
UV_M = 2.0                  # vật liệu có normal map: 1 đơn vị UV = 2 m
HANG, KHOI, LOI = 2.0, 3, 1.0   # pin mái dốc: hàng 2 m theo dốc, 3 hàng rồi lối đi 1 m
CANH = ('+x', '-x', '+z', '-z')
SAU_HOP = {'+x': '-x', '-x': '+x', '+z': '-z', '-z': '+z'}   # mặt hộp áp vào tường


# ───────── lưới ─────────
MAT_HOP = {'-x': (0, 4, 6, 2), '+x': (1, 3, 7, 5), '-y': (0, 1, 5, 4), '+y': (2, 6, 7, 3), '-z': (0, 2, 3, 1), '+z': (4, 5, 7, 6)}


class Nhom:
    def __init__(self, ten):
        self.ten, self.v, self.f, self.m, self.uv = ten, [], [], [], []

    def dinh(self, pts):
        i = len(self.v)
        self.v.extend(pts)
        return list(range(i, i + len(pts)))

    def mat(self, idx, vl, tam, uv=None):
        """Thêm mặt; đảo vòng nếu pháp tuyến (Newell) không hướng ra xa `tam`."""
        p = [self.v[i] for i in idx]
        nx = ny = nz = 0.0
        for k in range(len(p)):
            (x0, y0, z0), (x1, y1, z1) = p[k], p[(k + 1) % len(p)]
            nx += (y0 - y1) * (z0 + z1)
            ny += (z0 - z1) * (x0 + x1)
            nz += (x0 - x1) * (y0 + y1)
        c = [sum(q[a] for q in p) / len(p) for a in range(3)]
        if nx * (c[0] - tam[0]) + ny * (c[1] - tam[1]) + nz * (c[2] - tam[2]) < 0:
            idx = list(reversed(idx))
            uv = list(reversed(uv)) if uv else None
        self.f.append(tuple(idx))
        self.m.append(vl)
        self.uv.append(uv)

    def hop(self, a, b, vl, bo=()):
        """Hộp trục [a, b]; `bo`: tên mặt bỏ ('-x', '+y', …)."""
        g = self.dinh([(b[0] if i & 1 else a[0], b[1] if i & 2 else a[1], b[2] if i & 4 else a[2]) for i in range(8)])
        tam = [(a[k] + b[k]) / 2 for k in range(3)]
        for ten, q in MAT_HOP.items():
            if ten not in bo:
                self.mat([g[i] for i in q], vl, tam)

    def tru(self, x, y, z, r, h, vl, n=8, r_tren=None, nap=True):
        rt = r if r_tren is None else r_tren
        goc = [2 * math.pi * i / n for i in range(n)]
        d = self.dinh([(x + r * math.cos(g), y, z + r * math.sin(g)) for g in goc])
        t = self.dinh([(x + rt * math.cos(g), y + h, z + rt * math.sin(g)) for g in goc])
        tam = (x, y + h / 2, z)
        for i in range(n):
            j = (i + 1) % n
            self.mat([d[i], d[j], t[j], t[i]], vl, tam)
        if nap:
            self.mat(t, vl, (x, y, z))

    def tam_pin(self, tren, uv):
        """Tấm pin: mặt trên `tren` (4 góc theo vòng) + gờ dày 0,05 m ở cạnh thấp nhất."""
        i = self.dinh(tren)
        tam = [sum(p[a] for p in tren) / 4 for a in range(3)]
        tam[1] -= 0.025
        self.mat(i, 'solar_panel', (tam[0], tam[1] - 1, tam[2]), uv)
        k = min(range(4), key=lambda e: tren[e][1] + tren[(e + 1) % 4][1])
        a, b = tren[k], tren[(k + 1) % 4]
        j = self.dinh([(a[0], a[1] - 0.05, a[2]), (b[0], b[1] - 0.05, b[2])])
        self.mat([i[k], i[(k + 1) % 4], j[1], j[0]], 'solar_panel', tam)

    def tri(self):
        return sum(len(f) - 2 for f in self.f)


def uv_tu_dong(pts):
    """Chiếu hộp: bỏ trục pháp tuyến trội, 1 đơn vị UV = UV_M mét."""
    (ax, ay, az), (bx, by, bz), (cx, cy, cz) = pts[0], pts[1], pts[2]
    ux, uy, uz, vx, vy, vz = bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az
    n = (abs(uy * vz - uz * vy), abs(uz * vx - ux * vz), abs(ux * vy - uy * vx))
    a, b = [(1, 2), (0, 2), (0, 1)][n.index(max(n))]
    return [(p[a] / UV_M, p[b] / UV_M) for p in pts]


# ───────── vật liệu ─────────
VL = {}


def bsdf_cua(m):
    if m.node_tree is None:   # Blender 5.x: vật liệu mới đã có node_tree; use_nodes sắp bị bỏ
        m.use_nodes = True
    nt = m.node_tree
    b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b is None:
        b = nt.nodes.new('ShaderNodeBsdfPrincipled')
        out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None) or nt.nodes.new('ShaderNodeOutputMaterial')
        nt.links.new(b.outputs['BSDF'], out.inputs['Surface'])
    return b


def anh_pin():
    w, h = 64, 128   # một ảnh = một tấm 1 m (u) × 2 m (v)
    img = bpy.data.images.new('solar_panel_cells', w, h, alpha=False)
    px = []
    for j in range(h):
        for i in range(w):
            if i < 2 or i >= w - 2 or j < 2 or j >= h - 2:
                c = (0.55, 0.57, 0.60)      # khung nhôm
            elif i % 10 == 1 or j % 10 == 1:
                c = (0.10, 0.13, 0.22)      # khe giữa tế bào
            else:
                c = (0.03, 0.05, 0.12)      # tế bào
            px.extend((c[0], c[1], c[2], 1.0))
    img.pixels = px
    try:
        img.pack()
    except RuntimeError:
        pass
    return img


def vat_lieu(ten):
    if ten not in VL:
        m = bpy.data.materials.new(ten)
        b = bsdf_cua(m)
        if ten == 'solar_panel':
            b.inputs['Metallic'].default_value = 0.3
            b.inputs['Roughness'].default_value = 0.25
            tex = m.node_tree.nodes.new('ShaderNodeTexImage')
            tex.image = anh_pin()
            m.node_tree.links.new(tex.outputs['Color'], b.inputs['Base Color'])
        VL[ten] = m
    return VL[ten]


def tao(n):
    if not n.f:
        return
    dung = sorted({i for f in n.f for i in f})
    moi = {c: k for k, c in enumerate(dung)}
    me = bpy.data.meshes.new(TIEN_TO + n.ten)
    me.from_pydata([(x, -z, y) for (x, y, z) in (n.v[i] for i in dung)], [], [tuple(moi[i] for i in f) for f in n.f])
    ds = sorted(set(n.m))
    for t in ds:
        me.materials.append(vat_lieu(t))
    lop = me.uv_layers.new(name='UVMap')
    for poly in me.polygons:
        k = poly.index
        poly.material_index = ds.index(n.m[k])
        uv = n.uv[k] or uv_tu_dong([n.v[i] for i in n.f[k]])
        for li, u in zip(poly.loop_indices, uv):
            lop.data[li].uv = u
    me.update()
    ob = bpy.data.objects.new(TIEN_TO + n.ten, me)
    bpy.context.scene.collection.objects.link(ob)


# ───────── bố trí ─────────
def tru_doan(a, b, cat):
    ds = [(a, b)]
    for c0, c1 in cat:
        moi = []
        for s0, s1 in ds:
            if c1 <= s0 or c0 >= s1:
                moi.append((s0, s1))
                continue
            if c0 > s0:
                moi.append((s0, c0))
            if c1 < s1:
                moi.append((c1, s1))
        ds = moi
    return ds


def chia_doan(a, b, dai, khe):
    if b - a <= 0:
        return []
    n = max(1, math.ceil((b - a + khe) / (dai + khe)))
    l = (b - a - khe * (n - 1)) / n
    return [(a + i * (l + khe), a + i * (l + khe) + l) for i in range(n)]


def xep_hang(a, b):
    out, x = [], a
    while b - x >= HANG - 1e-6:
        w = min(KHOI * HANG, math.floor((b - x + 1e-6) / HANG) * HANG)
        out.append((x, x + w))
        x += w + LOI
    return out


def y_mai(x):
    nua = (M['x1'] - M['x0']) / 2
    return M['yNoc'] - (M['yNoc'] - M['yDiem']) * abs(x - M['xNoc']) / nua


def pin_doc(n):
    xN, dt = M['xNoc'], 0.0
    zs = chia_doan(M['z0'] + 1.5, M['z1'] - 1.5, 30.0, 1.0)
    cat = [(s['x0'] - 1.0, s['x1'] + 1.0) for s in K['sang']]
    for lo, hi in ((xN + 5.5, M['x1'] - 3.0), (M['x0'] + 3.0, xN - 5.5)):
        for a, b in tru_doan(lo, hi, cat):
            for xa, xb in xep_hang(a, b):
                ya, yb = y_mai(xa) + 0.2, y_mai(xb) + 0.2
                for za, zb in zs:
                    uv = [(0, 0), (0, (xb - xa) / HANG), (zb - za, (xb - xa) / HANG), (zb - za, 0)]
                    n.tam_pin([(xa, ya, za), (xb, yb, za), (xb, yb, zb), (xa, ya, zb)], uv)
                    dt += (xb - xa) * (zb - za)
    return dt


def pin_bang(n):
    y, dt = M['y'], 0.0
    sau, cao = 2.0 * math.cos(math.radians(10)), 2.0 * math.sin(math.radians(10))
    cam = [(c['x0'] - 2, c['x1'] + 2, c['z0'] - 2, c['z1'] + 2) for c in K['cam']]
    z = T['z0'] + 2.5
    while z + sau <= T['z1'] - 2.5:
        cat = [(a0, a1) for a0, a1, b0, b1 in cam if b0 < z + sau and z < b1]
        for a, b in tru_doan(T['x0'] + 2.5, T['x1'] - 2.5, cat):
            for xa, xb in chia_doan(a, b, 90.0, 1.0):
                if xb - xa < 4:
                    continue
                lo, hi = y + 0.3, y + 0.3 + cao     # mép thấp phía +z
                uv = [(0, 0), (xb - xa, 0), (xb - xa, 1), (0, 1)]
                n.tam_pin([(xa, hi, z), (xb, hi, z), (xb, lo, z + sau), (xa, lo, z + sau)], uv)
                dt += (xb - xa) * sau
        z += 3.0
    return dt


def mai_doc(n):
    xN, yN = M['xNoc'], M['yNoc']
    L, zc = M['z1'] - M['z0'], (M['z0'] + M['z1']) / 2
    za, zb = zc - 0.3 * L, zc + 0.3 * L
    # mái gió (cửa trời) dọc nóc: thân hộp + mũ hai mái
    n.hop((xN - 1.5, yN - 0.25, za), (xN + 1.5, yN + 0.9, zb), 'galvanized', bo=('-y',))
    yb = yN + 0.9
    i = n.dinh([(xN - 1.9, yb, za), (xN + 1.9, yb, za), (xN + 1.9, yb, zb), (xN - 1.9, yb, zb), (xN, yb + 0.5, za), (xN, yb + 0.5, zb)])
    tam = (xN, yb + 0.2, zc)
    for q in ((0, 4, 5, 3), (1, 2, 5, 4), (0, 1, 4), (3, 5, 2), (0, 3, 2, 1)):
        n.mat([i[k] for k in q], 'galvanized', tam)
    # máy lạnh / quạt hút ở hai đầu dải nóc
    zm = (M['z0'] + 4, M['z1'] - 4)
    for z in zm:
        for s in (-1, 1):
            xc = xN + s * 3.5
            yc = y_mai(xc)
            # đáy hở: hạ 0,25 m để mép phía dốc xuống vẫn ngập trong mái (dốc ~10%, nửa rộng 1,2 m)
            n.hop((xc - 1.2, yc - 0.25, z - 1.5), (xc + 1.2, yc + 1.4, z + 1.5), 'cabinet_grey', bo=('-y',))
            n.tru(xc, yc + 1.4, z, 0.55, 0.15, 'galvanized')
    # quả cầu thông gió: cổ + đầu hình nón cụt
    z = M['z0'] + 8
    while z <= M['z1'] - 8:
        if all(abs(z - q) >= 4 for q in zm):
            for s in (-1, 1):
                x = xN + s * 4.0
                y = y_mai(x)
                n.tru(x, y - 0.05, z, 0.15, 0.45, 'galvanized', n=6, nap=False)
                n.tru(x, y + 0.4, z, 0.38, 0.5, 'galvanized', n=6, r_tren=0.2)
        z += 12


def doan_mat(mat):
    return (T['z0'], T['z1']) if mat in ('+x', '-x') else (T['x0'], T['x1'])


def dinh_tuong(mat, a):
    if DOC and mat in ('+z', '-z'):
        nua = (T['x1'] - T['x0']) / 2
        return T['cao'] + (T['dinh'] - T['cao']) * max(0.0, 1 - abs(a - M['xNoc']) / nua)
    return T['cao']


def hop_mat(n, mat, a0, a1, o0, o1, y0, y1, vl, bo=()):
    """Hộp bám mặt tường `mat`: dọc tường a0..a1, ra ngoài o0..o1 (m từ mặt tường), cao y0..y1."""
    if mat == '+x':
        n.hop((T['x1'] + o0, y0, a0), (T['x1'] + o1, y1, a1), vl, bo)
    elif mat == '-x':
        n.hop((T['x0'] - o1, y0, a0), (T['x0'] - o0, y1, a1), vl, bo)
    elif mat == '+z':
        n.hop((a0, y0, T['z1'] + o0), (a1, y1, T['z1'] + o1), vl, bo)
    else:
        n.hop((a0, y0, T['z0'] - o1), (a1, y1, T['z0'] - o0), vl, bo)


def diem_mat(mat, a, o):
    return {'+x': (T['x1'] + o, a), '-x': (T['x0'] - o, a), '+z': (a, T['z1'] + o), '-z': (a, T['z0'] - o)}[mat]


def vuong(mat, a0, a1, le=0.3):
    return any(v['mat'] == mat and v['a0'] - le < a1 and a0 < v['a1'] + le for v in K['vatCan'])


def bien():
    """Biển tên ở mặt tiền: (mặt, a0, a1, y0, y1)."""
    mat = K['matTien']
    a0, a1 = doan_mat(mat)
    c, w = (a0 + a1) / 2, min(24.0, 0.25 * (a1 - a0))
    y1 = T['cao'] - (0.8 if DOC else 2.5)
    return mat, c - w / 2, c + w / 2, y1 - 3.0, y1


def tuong(n):
    bm, b0, b1, by0, by1 = bien()
    for mat in CANH:   # cột thép lộ ~7,5 m (mặt ±z bỏ hai cột góc — đã có của mặt ±x)
        a0, a1 = doan_mat(mat)
        so = max(1, round((a1 - a0) / 7.5))
        buoc = (a1 - a0) / so
        for i in range(so + 1):
            if mat in ('+z', '-z') and i in (0, so):
                continue
            p = a0 + i * buoc
            if vuong(mat, p - 0.3, p + 0.3):
                continue
            tren = dinh_tuong(mat, p) - 0.1
            # cột sau biển tên: cắt làm hai, đầu cắt nằm trong biển (biển sâu 0,4 > cột 0,35)
            khuc = [(1.2, by0), (by1, tren)] if mat == bm and b0 < p + 0.3 and p - 0.3 < b1 else [(1.2, tren)]
            for y0, y1 in khuc:
                if y1 - y0 > 0.1:
                    hop_mat(n, mat, p - 0.3, p + 0.3, 0, 0.35, y0, y1, 'panel_grey', ('-y', '+y', SAU_HOP[mat]))
    if DOC:   # máng xối dọc hai mép mái
        yD = M['yDiem']
        n.hop((M['x1'], yD - 0.35, M['z0']), (M['x1'] + 0.3, yD - 0.05, M['z1']), 'galvanized')
        n.hop((M['x0'] - 0.3, yD - 0.35, M['z0']), (M['x0'], yD - 0.05, M['z1']), 'galvanized')
        mats, buoc, dinh = ('+x', '-x'), 15.0, yD - 0.2
    else:
        mats, buoc, dinh = CANH, 20.0, T['cao'] - 0.3
    for mat in mats:   # ống thoát nước đứng
        a0, a1 = doan_mat(mat)
        p = a0 + 3
        while p <= a1 - 3:
            sau_bien = mat == bm and b0 - 0.3 < p + 0.08 and p - 0.08 < b1 + 0.3
            if not sau_bien and not vuong(mat, p - 0.08, p + 0.08):
                hop_mat(n, mat, p - 0.08, p + 0.08, 0.4, 0.56, 0.2, dinh, 'galvanized', ('-y', '+y', SAU_HOP[mat]))
            p += buoc


def cua(n):
    for c in K['cua']:
        mat, a0, a1, cao = c['mat'], c['a0'], c['a1'], c['cao']
        if not c['maiChe']:
            hop_mat(n, mat, a0 - 0.5, a1 + 0.5, 0, 1.5, cao + 0.3, cao + 0.5, 'panel_grey', (SAU_HOP[mat],))
        for b0, b1 in ((a0 - 0.35, a0 - 0.1), (a1 + 0.1, a1 + 0.35)):   # đệm cao su chắn xe
            hop_mat(n, mat, b0, b1, 0, 0.25, 0.6, 1.4, 'door_dark', ('-y', SAU_HOP[mat]))
        for a in (a0 - 0.7, a1 + 0.7):   # cột chắn thép
            x, z = diem_mat(mat, a, 1.0)
            n.tru(x, 0, z, 0.12, 1.1, 'galvanized', n=6)
    mat, a0, a1, y0, y1 = bien()   # biển tên, nhô 0,4 m để phủ cột tường (0,35 m)
    hop_mat(n, mat, a0, a1, 0, 0.4, y0, y1, 'door_dark', (SAU_HOP[mat],))
    hop_mat(n, mat, a0 + 0.3, a1 - 0.3, 0.4, 0.48, y0 + 0.3, y1 - 0.3, 'glass_blue', (SAU_HOP[mat],))


# ───────── chạy ─────────
bpy.ops.wm.read_factory_settings(use_empty=True)
nhom = {t: Nhom(t) for t in ('solar', 'mai', 'tuong', 'cua')}
if DOC:
    pin, mai_m2 = pin_doc(nhom['solar']), (M['x1'] - M['x0']) * (M['z1'] - M['z0'])
    mai_doc(nhom['mai'])
else:
    pin, mai_m2 = pin_bang(nhom['solar']), (T['x1'] - T['x0']) * (T['z1'] - T['z0'])
tuong(nhom['tuong'])
cua(nhom['cua'])
for n in nhom.values():
    tao(n)
bpy.ops.export_scene.gltf(filepath=RA, export_format='GLB', export_yup=True, use_selection=False,
                          export_cameras=False, export_lights=False, export_extras=False,
                          export_texcoords=True, export_normals=True, export_materials='EXPORT')
print('KET_QUA ' + json.dumps({
    'nhom': {t: n.tri() for t, n in nhom.items() if n.f},
    'tris': sum(n.tri() for n in nhom.values()),
    'pin_m2': round(pin, 1), 'mai_m2': round(mai_m2, 1), 'phu': round(pin / mai_m2, 3),
}))
