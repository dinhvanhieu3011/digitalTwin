"""Mở 1 file GLB, in thống kê (số tam giác, vật liệu, kích thước) và chụp ảnh xem trước.

Cách chạy:
  blender -b -P scripts/blender/xem-truoc.py -- <vao.glb> <ra.png> [tiền tố tên nút để khung hình, vd. factory_building_01]
"""
import sys
import math
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
src, out = argv[0], argv[1]
khung = argv[2] if len(argv) > 2 else None

# Cảnh trống
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
deps = bpy.context.evaluated_depsgraph_get()
tris = 0
mats = set()
lo, hi = Vector((1e18,) * 3), Vector((-1e18,) * 3)
for o in meshes:
    m = o.evaluated_get(deps).to_mesh()
    m.calc_loop_triangles()
    tris += len(m.loop_triangles)
    for s in o.material_slots:
        if s.material:
            mats.add(s.material.name)
    if khung is None or o.name.startswith(khung):
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    o.evaluated_get(deps).to_mesh_clear()

size = hi - lo
print("=== THONG KE ===")
print(f"file      : {src}")
print(f"doi tuong : {len(meshes)}")
print(f"tam giac  : {tris:,}")
print(f"vat lieu  : {len(mats)}")
print(f"kich thuoc: {size.x:.1f} x {size.y:.1f} x {size.z:.1f} m")

# Camera nhìn chéo 3/4 từ trên xuống
center = (lo + hi) / 2
r = max(size.length, 1.0)
cam_data = bpy.data.cameras.new("cam")
cam_data.lens = 35
cam_data.clip_end = r * 20
cam = bpy.data.objects.new("cam", cam_data)
bpy.context.scene.collection.objects.link(cam)
k = 0.55 if khung else 0.9
cam.location = center + Vector((r * k, -r * k, r * k * 0.75))
cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()
bpy.context.scene.camera = cam

# Ánh sáng mặt trời + bầu trời
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy = 3.5
sun.rotation_euler = (math.radians(50), 0, math.radians(35))
bpy.context.scene.collection.objects.link(sun)
world = bpy.data.worlds.new("w")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.75, 0.85, 1.0, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
bpy.context.scene.world = world

sc = bpy.context.scene
sc.render.resolution_x, sc.render.resolution_y = 1280, 800
sc.render.filepath = out
sc.render.image_settings.file_format = "PNG"
try:
    sc.render.engine = "BLENDER_EEVEE"
except TypeError:
    sc.render.engine = "BLENDER_EEVEE_NEXT"
bpy.ops.render.render(write_still=True)
print(f"anh       : {out}")
