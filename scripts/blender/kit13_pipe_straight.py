"""KIT-13 — Straight modular pipe (kit.pipe-straight).

Ø0.4 x 4.0 m steel pipe along X, riveted flanges both ends, central
reinforce ring, hanger collar, ID plate, per docs/blender/kit/KIT-13-tuberia-recta.md.
Origin centered on the pipe axis.
Run: Blender -b -P scripts/blender/kit13_pipe_straight.py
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
import bpy
from math import cos, sin, tau

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

R_PIPE = 0.20
LENGTH = 4.0
R_FLANGE = 0.28
FLANGE_T = 0.06


def mat(name, hexcol, rough, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return m


STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.45, 0.85)
RUST = mat('FUR_Mat_SteelRust', '#4A3B32', 0.8, 0.3)


def cyl_x(name, r, depth, loc, material, verts=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r,
                                        depth=depth, location=loc,
                                        rotation=(0, math.pi / 2, 0))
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


# --------------------------------- PipeCore: cylinder along X with chamfer ring
pipe = cyl_x('PipeCore', R_PIPE, LENGTH, (0, 0, 0), STEEL)

# ------------------------------------------------ Flange_L / Flange_R + 8 bolts
for tag, x in (('L', -1.0), ('R', 1.0)):
    cx = x * (LENGTH / 2 - FLANGE_T / 2)  # flange outer face flush with end
    flange = cyl_x(f'Flange_{tag}', R_FLANGE, FLANGE_T, (cx, 0, 0), RUST, verts=32)
    bolts = []
    for i in range(8):
        a = tau * i / 8
        bolts.append(cyl_x(f'Flange_{tag}_Bolt_{i + 1:02d}', 0.025, 0.06,
                           (cx, 0.24 * cos(a), 0.24 * sin(a)), RUST, verts=6))
    group(f'Flange_{tag}', [flange] + bolts)

# ------------------------------------------------------- ReinforceRing: Ø0.46
ring = cyl_x('ReinforceRing', 0.23, 0.10, (0, 0, 0), RUST, verts=32)
ring_hole = cyl_x('Cutter', R_PIPE, 0.3, (0, 0, 0), STEEL)
md = ring.modifiers.new('bool', 'BOOLEAN')
md.operation = 'DIFFERENCE'
md.object = ring_hole
bpy.context.view_layer.objects.active = ring
bpy.ops.object.modifier_apply(modifier='bool')
bpy.data.objects.remove(ring_hole, do_unlink=True)

# ------------------------------------------- HangerCollar: top (Y+) + perch
collar = bpy.ops.mesh.primitive_torus_add(
    major_radius=0.215, minor_radius=0.03, major_segments=24, minor_segments=8,
    location=(0, 0, 0), rotation=(math.pi / 2, 0, 0))
collar = bpy.context.active_object
collar.name = 'HangerCollar_Band'
collar.data.materials.append(RUST)
perch = box('HangerCollar_Perch', 0.3, 0.1, 0.15, (0, 0.30, 0.10), RUST)
hbolts = []
for k, dx in enumerate((-0.10, 0.10)):
    hbolts.append(cyl_x(f'HangerCollar_Bolt_{k + 1:02d}', 0.02, 0.05,
                        (dx, 0.30, 0.19), RUST, verts=6))
hanger = group('HangerCollar', [collar, perch] + hbolts)

# ----------------------------------------- IDPlate: top-frontal, 3 relief lines
plate = box('IDPlate', 0.16, 0.02, 0.10, (0.55, 0.16, 0.16), RUST)
lines = []
for k, dz in enumerate((-0.03, 0.0, 0.03)):
    lines.append(box(f'IDPlate_Line_{k + 1:02d}', 0.12, 0.008, 0.008,
                     (0.55, 0.171, 0.16 + dz), RUST))
idplate = group('IDPlate', [plate] + lines)

# ------------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_13_PipeStraight', None)
scene.collection.objects.link(root)
root.empty_display_size = 0.2
for ob in (pipe, scene.objects['Flange_L'], scene.objects['Flange_R'], ring,
           hanger, idplate):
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
    filepath=out_path('public/models/kit/pipe-straight.glb'),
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
print(f'KIT-13 exported OK, tris={tris}')
