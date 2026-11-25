"""KIT-08 — Straight riveted iron railing module (kit.railing-straight).

2.0 x 0.12 x 1.05 m module along X; tubular top rail with spherical end
caps, 3 mid rails, 3 vertical posts with riveted foot plates, per
docs/blender/kit/KIT-08-barandilla-recta.md. Origin at base center (z=0).
Module ends at x=+-1.0 so contiguous modules share a post implicitly.
Run: Blender -b -P scripts/blender/kit08_railing_straight.py
"""

import sys as _sys, os as _os
try:
    _path_dir = _os.path.dirname(_os.path.abspath(__file__))
except NameError:  # exec()ed in-process by another script (no __file__)
    _path_dir = _os.path.dirname(_os.path.abspath(_sys.argv[-1]))
if _path_dir not in _sys.path:
    _sys.path.insert(0, _path_dir)
from paths import out_path
import bpy
from math import pi

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

RAIL_Z = 1.02          # top rail centerline -> rail top at 1.05
RAIL_R = 0.03
CAP_R = 0.04
MID_R = 0.015
POST_R = 0.025
POST_H = 0.99          # up to underside of top rail
LENGTH = 2.0


def mat(name, hexcol, rough, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return m


IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.6, 0.75)
STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.5, 0.8)


def cyl_x(name, r, depth, loc, material, verts=10):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r,
                                        depth=depth, location=loc,
                                        rotation=(0, pi / 2, 0))
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def cyl_z(name, r, depth, loc, material, verts=8):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r,
                                        depth=depth, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def sphere(name, r, loc, material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=r,
                                         location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def box(name, sx, sy, sz, loc, material):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob


def group(name, members):
    empty = bpy.data.objects.new(name, None)
    scene.collection.objects.link(empty)
    for ob in members:
        ob.parent = empty
    return empty


# -------------------------------- TopRail: Ø0.06 tube, spherical caps Ø0.08
rail = cyl_x('TopRail_Tube', RAIL_R, LENGTH, (0, 0, RAIL_Z), IRON)
cap_a = sphere('TopRail_Cap_Start', CAP_R, (-LENGTH / 2, 0, RAIL_Z), IRON)
cap_b = sphere('TopRail_Cap_End', CAP_R, (LENGTH / 2, 0, RAIL_Z), IRON)
top = group('TopRail', [rail, cap_a, cap_b])

# ------------------------------------------- MidRails: 3 tubes Ø0.03
mids = [cyl_x(f'MidRail_{i + 1:02d}', MID_R, LENGTH, (0, 0, 0.25 * (i + 1)),
              IRON, verts=8) for i in range(3)]
mid = group('MidRails', mids)

# ------------------------ Posts with riveted foot plates at x = -1 / 0 / +1
posts = []
for tag, x in (('Start', -LENGTH / 2), ('Mid', 0.0), ('End', LENGTH / 2)):
    p = cyl_z(f'Post_{tag}', POST_R, POST_H, (x, 0, POST_H / 2), IRON)
    plate = box(f'Post_{tag}_Foot', 0.12, 0.12, 0.02, (x, 0, 0.01), STEEL)
    rivets = [cyl_z(f'Post_{tag}_Rivet_{k + 1:02d}', 0.008, 0.03,
                    (x + dx, 0, 0.025), STEEL, verts=4)
              for k, dx in enumerate((-0.04, 0.04))]
    posts.append(group(f'Post_{tag}', [p, plate] + rivets))

# ------------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_08_RailingStraight', None)
scene.collection.objects.link(root)
root.empty_display_size = 0.2
for ob in (top, mid) + tuple(posts):
    ob.parent = root

# ------------------------------------------------------------------------ export
bpy.ops.object.select_all(action='DESELECT')


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


for o in walk(root):
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=out_path('public/models/kit/railing-straight.glb'),
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_cameras=False,
    export_lights=False,
)
tris = sum(len(p.vertices) - 2 for ob in bpy.context.scene.objects
           if ob.type == 'MESH' for p in ob.data.polygons)
print(f'KIT-08 exported OK, tris={tris}')
