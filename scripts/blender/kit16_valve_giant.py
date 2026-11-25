"""KIT-16 — Giant manual valve (kit.valve-giant).

Cast-iron Y-body on Ø0.5 pedestal, brass toothed handwheel Ø1.2 (YZ plane,
0.9 m off the body axis on X), threaded spindle, position plate, lock hasp,
per docs/blender/kit/KIT-16-valvula-gigante.md. Origin at the pedestal base
center (z=0). Handwheel/Handwheel_Spin are named pivots for future animation.
Run: Blender -b -P scripts/blender/kit16_valve_giant.py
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
import math
from math import cos, sin, tau, pi

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

BODY_CZ = 1.0          # valve body center height (Ø0.8 -> z 0.6..1.4)
WHEEL_X = 0.9          # handwheel plane offset from body axis
WHEEL_Z = 1.0          # handwheel center height (Ø1.2 -> top at 1.6)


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
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
RUST = mat('FUR_Mat_SteelRust', '#4A3B32', 0.8, 0.3)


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
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=r,
                                         location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def group(name, members):
    empty = bpy.data.objects.new(name, None)
    scene.collection.objects.link(empty)
    empty.location = (0, 0, 0)
    for ob in members:
        ob.parent = empty
    return empty


# ------------------------------------- PipeStub: Ø0.5 x 0.6 + bottom flange
stub = [cyl('PipeStub_Tube', 0.25, 0.6, (0, 0, 0.3), IRON, verts=24)]
stub.append(cyl('PipeStub_Flange', 0.34, 0.08, (0, 0, 0.04), IRON, verts=32))
stub.append(cyl('PipeStub_FlangeBolt_1', 0.03, 0.1, (0.26, 0, 0.05), IRON, verts=6))
stub.append(cyl('PipeStub_FlangeBolt_2', 0.03, 0.1, (-0.26, 0, 0.05), IRON, verts=6))
stub.append(cyl('PipeStub_FlangeBolt_3', 0.03, 0.1, (0, 0.26, 0.05), IRON, verts=6))
stub.append(cyl('PipeStub_FlangeBolt_4', 0.03, 0.1, (0, -0.26, 0.05), IRON, verts=6))
stub_grp = group('PipeStub', stub)

# --------------------------------- ValveBody: Ø0.8 Y-body + 4 ribs + X flanges
body_parts = [sphere('ValveBody_Body', 0.4, (0, 0, BODY_CZ), IRON)]
# 4 cast ribs (vertical, radial)
for i in range(4):
    a = tau * i / 4 + pi / 4
    body_parts.append(box(f'ValveBody_Rib_{i + 1:02d}', 0.08, 0.08, 0.7,
                          (0.26 * cos(a), 0.26 * sin(a), BODY_CZ), IRON))
# lateral flanges Ø0.6 on the X axis
body_parts.append(cyl('ValveBody_Flange_L', 0.30, 0.10, (-0.45, 0, BODY_CZ),
                      IRON, verts=32, rot=(0, pi / 2, 0)))
body_parts.append(cyl('ValveBody_Flange_R', 0.30, 0.10, (0.45, 0, BODY_CZ),
                      IRON, verts=32, rot=(0, pi / 2, 0)))
body_grp = group('ValveBody', body_parts)

# --------------------------------------------- Spindle: Ø0.08 threaded (16 ribs)
spindle_parts = [cyl('Spindle_Core', 0.04, WHEEL_X - 0.35,
                     ((WHEEL_X + 0.35) / 2, 0, WHEEL_Z), BRASS, verts=12,
                     rot=(0, pi / 2, 0))]
for i in range(16):
    t = i / 16
    x = 0.38 + t * (WHEEL_X - 0.40)
    spindle_parts.append(box(f'Spindle_Thread_{i + 1:02d}', 0.02, 0.10, 0.02,
                             (x, 0, WHEEL_Z), BRASS))
spindle_grp = group('Spindle', spindle_parts)

# --------------------------- Handwheel: Ø1.2 brass, 24 bevel teeth, 6 spokes
# NOTE: parts are built in the LOCAL space of Handwheel_Spin (pivot at the
# wheel center); the pivot itself is placed at (WHEEL_X, 0, WHEEL_Z).
wheel_parts = []
rim = cyl('Handwheel_Rim', 0.56, 0.08, (0, 0, 0), BRASS, verts=48,
          rot=(pi / 2, 0, 0))
wheel_parts.append(rim)
for i in range(24):
    a = tau * i / 24
    wheel_parts.append(box(f'Handwheel_Tooth_{i + 1:02d}', 0.05, 0.03, 0.06,
                           (0.02, 0.56 * cos(a), 0.56 * sin(a)), BRASS))
for i in range(6):
    a = tau * i / 6
    wheel_parts.append(cyl(f'Handwheel_Spoke_{i + 1:02d}', 0.02, 0.44,
                           (0, 0.24 * cos(a), 0.24 * sin(a)), BRASS,
                           verts=8, rot=(a - pi / 2, 0, 0)))
wheel_parts.append(cyl('Handwheel_Hub', 0.09, 0.22, (0, 0, 0),
                       BRASS, verts=20, rot=(pi / 2, 0, 0)))
spin = bpy.data.objects.new('Handwheel_Spin', None)
scene.collection.objects.link(spin)
spin.location = (WHEEL_X, 0, WHEEL_Z)
spin.empty_display_size = 0.15
for ob in wheel_parts:
    ob.parent = spin
handwheel = bpy.data.objects.new('Handwheel', None)
scene.collection.objects.link(handwheel)
handwheel.location = (0, 0, 0)
spin.parent = handwheel

# ------------------------- PositionPlate: 0.2x0.3, arrow relief + 5 notches
plate_parts = [box('PositionPlate_Plate', 0.02, 0.2, 0.3, (0.41, 0, BODY_CZ), RUST)]
plate_parts.append(box('PositionPlate_Arrow', 0.03, 0.04, 0.14,
                       (0.425, 0, BODY_CZ + 0.03), RUST))
for i in range(5):
    plate_parts.append(box(f'PositionPlate_Notch_{i + 1:02d}', 0.03, 0.03, 0.03,
                           (0.425, -0.06 + 0.03 * i, BODY_CZ - 0.10), RUST))
plate_grp = group('PositionPlate', plate_parts)

# ----------------------------------------------- LockHasp: hasp + padlock Ø0.1
hasp_parts = [bpy.ops.mesh.primitive_torus_add(major_radius=0.05, minor_radius=0.012,
                                               major_segments=16, minor_segments=6,
                                               location=(WHEEL_X - 0.04, 0.0, WHEEL_Z + 0.42),
                                               rotation=(0, pi / 2, 0))]
hasp = bpy.context.active_object
hasp.name = 'LockHasp_Arc'
hasp.data.materials.append(RUST)
hasp_parts = [hasp]
hasp_parts.append(box('LockHasp_Padlock', 0.06, 0.03, 0.09,
                      (WHEEL_X - 0.04, 0, WHEEL_Z + 0.34), RUST))
hasp_grp = group('LockHasp', hasp_parts)

# ------------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_16_ValveGiant', None)
scene.collection.objects.link(root)
root.empty_display_size = 0.3
for ob in (stub_grp, body_grp, spindle_grp, handwheel, plate_grp, hasp_grp):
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
    filepath=out_path('public/models/kit/valve-giant.glb'),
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
print(f'KIT-16 exported OK, tris={tris}')
