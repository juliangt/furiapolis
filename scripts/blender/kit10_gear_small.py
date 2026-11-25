"""KIT-10 — Small brass gear (kit.gear-small).

16-tooth solid disc, Ø0.8 x 0.15 m, square-axle hub, per
docs/blender/kit/KIT-10-engranaje-s.md. Origin at disc center (rotation axis).
Run: Blender -b -P scripts/blender/kit10_gear_small.py
"""

import sys as _sys, os as _os
try:
    _path_dir = _os.path.dirname(_os.path.abspath(__file__))
except NameError:  # exec()ed in-process by another script (no __file__)
    _path_dir = _os.path.dirname(_os.path.abspath(_sys.argv[-1]))
if _path_dir not in _sys.path:
    _sys.path.insert(0, _path_dir)
from paths import out_path
import math
import bmesh
import bpy
from math import cos, sin, tau

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

TEETH = 16
R_TIP = 0.40          # outer radius (Ø0.8 nominal pitch diameter)
TOOTH_H = 0.09
R_ROOT = R_TIP - TOOTH_H
THICK = 0.15


def mat(name, hexcol, rough, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return m


BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
BRASS_DARK = mat('FUR_Mat_BrassDark', '#8A6B2C', 0.5, 0.9)


def outline_points(n, r_root, r_tip):
    """Trapezoidal teeth centered at angle k*tau/n."""
    pts = []
    for k in range(n):
        a = tau * k / n
        p = tau / n
        pts.append((r_root, a - 0.50 * p))
        pts.append((r_root, a - 0.20 * p))
        pts.append((r_tip, a - 0.10 * p))
        pts.append((r_tip, a + 0.10 * p))
        pts.append((r_root, a + 0.20 * p))
    return pts


def prism(name, pts, thickness, material):
    """Closed prism from a 2D outline (r, angle), centered on z=0."""
    bm = bmesh.new()
    z0, z1 = -thickness / 2, thickness / 2
    rings = []
    for r, a in pts:
        rings.append((bm.verts.new((r * cos(a), r * sin(a), z0)),
                      bm.verts.new((r * cos(a), r * sin(a), z1))))
    bm.faces.new([v[0] for v in reversed(rings)])
    bm.faces.new([v[1] for v in rings])
    n = len(rings)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((rings[i][0], rings[j][0], rings[j][1], rings[i][1]))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    me.materials.append(material)
    return ob


def boolean_diff(target, cutter):
    md = target.modifiers.new('bool', 'BOOLEAN')
    md.operation = 'DIFFERENCE'
    md.object = cutter
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier='bool')
    bpy.data.objects.remove(cutter, do_unlink=True)


def cyl(name, r, depth, loc, material, verts=24, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r,
                                        depth=depth, location=loc, rotation=rot)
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


def sphere(name, r, loc, material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=r,
                                         location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def group(name, members):
    empty = bpy.data.objects.new(name, None)
    scene.collection.objects.link(empty)
    for ob in members:
        ob.parent = empty
    return empty


# ------------------------------------------------------- GearBody: toothed disc
body = prism('GearBody', outline_points(TEETH, R_ROOT, R_TIP), THICK, BRASS)
body.data.materials.clear()
body.data.materials.append(BRASS_DARK)  # worn teeth per prompt

# ------------------------------------------------------------------- Hub + hole
hub = cyl('Hub', 0.08, THICK + 0.10, (0, 0, 0), BRASS)
square_hole = box('Cutter', 0.06, 0.06, THICK + 0.3, (0, 0, 0), BRASS)
boolean_diff(hub, square_hole)

# ----------------------------------------------------------------- HubRivets x4
rivets = []
for i in range(4):
    a = tau * i / 4
    rivets.append(sphere(f'HubRivets_Rivet_{i + 1:02d}', 0.015,
                         (0.12 * cos(a), 0.12 * sin(a), THICK / 2), BRASS))
rivets_grp = group('HubRivets', rivets)

# ------------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_10_GearSmall', None)
scene.collection.objects.link(root)
root.empty_display_size = 0.2
for ob in (body, hub, rivets_grp):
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
    filepath=out_path('public/models/kit/gear-small.glb'),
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
print(f'KIT-10 exported OK, tris={tris}')
