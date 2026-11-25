"""KIT-12 — Large brass gear (kit.gear-large).

36-tooth open ring Ø5.0 x 0.5 m, 8 spokes, massive octagonal-axle hub,
inner teeth ring, 2 maintenance walkways with railings, per
docs/blender/kit/KIT-12-engranaje-l.md. Origin at disc center (rotation axis).
Run: Blender -b -P scripts/blender/kit12_gear_large.py
"""

import sys as _sys, os as _os
try:
    _path_dir = _os.path.dirname(_os.path.abspath(__file__))
except NameError:  # exec()ed in-process by another script (no __file__)
    _path_dir = _os.path.dirname(_os.path.abspath(_sys.argv[-1]))
if _path_dir not in _sys.path:
    _sys.path.insert(0, _path_dir)
from paths import out_path
import bmesh
import bpy
from math import cos, sin, tau

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

TEETH = 36
R_TIP = 2.50          # outer radius (Ø5.0 nominal pitch diameter)
TOOTH_H = 0.22
R_ROOT = R_TIP - TOOTH_H
R_RING_IN = 2.05      # inner edge of toothed ring
THICK = 0.50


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
STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.45, 0.85)


def outline_points(n, r_root, r_tip):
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


def cyl(name, r, depth, loc, material, verts=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r,
                                        depth=depth, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def box(name, sx, sy, sz, loc, material, rot_z=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=(0, 0, rot_z))
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    ob.data.materials.append(material)
    return ob


def group(name, members):
    empty = bpy.data.objects.new(name, None)
    scene.collection.objects.link(empty)
    for ob in members:
        ob.parent = empty
    return empty


# ------------------------------------------ GearRing: toothed ring (36 teeth)
ring = prism('GearRing', outline_points(TEETH, R_ROOT, R_TIP), THICK,
             BRASS_DARK)  # dark = worn teeth per prompt
hole = cyl('Cutter', R_RING_IN, THICK + 0.2, (0, 0, 0), BRASS)
boolean_diff(ring, hole)

# --------------------------------- InnerTeeth: 36 inward notches on ring bore
inner = []
for i in range(36):
    a = tau * i / 36
    inner.append(box(f'InnerTeeth_{i + 1:02d}', 0.09, 0.08, THICK - 0.06,
                     ((R_RING_IN - 0.04) * cos(a), (R_RING_IN - 0.04) * sin(a), 0),
                     BRASS, rot_z=a))
inner_grp = group('InnerTeeth', inner)

# -------------------------------------------------------- Spokes: 8 crosses
spokes = []
for i in range(8):
    a = tau * i / 8
    mid_r = (0.3 + R_RING_IN) / 2
    length = R_RING_IN - 0.3
    spokes.append(box(f'Spokes_{i + 1:02d}', length, 0.2, 0.2,
                      (mid_r * cos(a), mid_r * sin(a), 0), BRASS, rot_z=a))
spokes_grp = group('Spokes', spokes)

# --------------------------------------------------- Hub: octagonal axle hole
hub = cyl('Hub', 0.30, THICK + 0.24, (0, 0, 0), BRASS, verts=32)
oct_hole = cyl('Cutter', 0.10, THICK + 0.5, (0, 0, 0), BRASS, verts=8)
boolean_diff(hub, oct_hole)

# ------------------------------------------- Walkways: 2 platforms + railings
walkways = []
for tag, a in (('A', 0.0), ('B', tau / 2)):
    cx, cy = (R_TIP + 0.35) * cos(a), (R_TIP + 0.35) * sin(a)
    parts = [box(f'Walkway{tag}_Deck', 0.8, 1.2, 0.06, (cx, cy, 0.30), STEEL)]
    for k, s in ((1, -0.55), (2, 0.55)):
        parts.append(box(f'Walkway{tag}_Post_{k}', 0.04, 0.04, 0.5,
                         (cx + 0.35 * cos(a), cy + s, 0.58), STEEL))
    parts.append(box(f'Walkway{tag}_Rail', 0.04, 1.2, 0.05,
                     (cx + 0.35 * cos(a), cy, 0.85), STEEL))
    walkways.append(group(f'Walkway{tag}', parts))

# ------------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_12_GearLarge', None)
scene.collection.objects.link(root)
root.empty_display_size = 0.3
for ob in (ring, inner_grp, spokes_grp, hub) + tuple(walkways):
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
    filepath=out_path('public/models/kit/gear-large.glb'),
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
print(f'KIT-12 exported OK, tris={tris}')
