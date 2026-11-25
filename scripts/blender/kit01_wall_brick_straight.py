"""KIT-01 — Straight brick tunnel wall (kit.wall-brick-straight).

Builds the modular 4x0.5x4 m brick wall per docs/blender/kit/KIT-01-muro-ladrillo.md
and exports public/models/kit/wall-brick-straight.glb (Draco level 7).
Run: Blender -b -P scripts/blender/kit01_wall_brick_straight.py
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

# ---------------------------------------------------------------- clean scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

# ---------------------------------------------------------------- materials
def mat(name, hexcol, rough, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return m

BRICK_DARK = mat('FUR_Mat_BrickDark', '#4A2E22', 0.9, 0.0)
BRICK_MID = mat('FUR_Mat_BrickMid', '#6B3F2E', 0.9, 0.0)
STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.45, 0.85)

# ---------------------------------------------------------------- helpers
def box(name, sx, sy, sz, loc, material):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob

def rivet(name, loc, r=0.02):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=r, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    bpy.ops.object.shade_smooth()
    ob.data.materials.append(STEEL)
    return ob

parts = []

# ------------------------------------------------------- WallCore: 24 courses
# 4.0 (X) x 0.5 (Y) x 4.0 (Z); origin at base center (z=0).
# Courses are parented under a `WallCore` node (exact name from the prompt).
COURSES = 24
COURSE_H = 4.0 / COURSES  # ~0.1667 m
course_objs = []
for i in range(COURSES):
    z = COURSE_H * (i + 0.5)
    # subtle relief: alternating courses protrude ~1.5 cm per side
    depth = 0.53 if i % 2 else 0.50
    ob = box(f'Course_{i + 1:02d}', 4.0, depth, COURSE_H, (0.0, 0.0, z),
             BRICK_DARK if i % 2 else BRICK_MID)
    course_objs.append(ob)
wall_core = bpy.data.objects.new('WallCore', None)
scene.collection.objects.link(wall_core)
for ob in course_objs:
    ob.parent = wall_core
parts = [p for p in parts if p not in course_objs]
parts.append(wall_core)

# ------------------------------------------------- BrickPanel_Bottom (zócalo)
# 0.8 m high, 2 cm salient each side (0.54 deep), darker brick.
parts.append(box('BrickPanel_Bottom', 4.0, 0.54, 0.8, (0.0, 0.0, 0.4), BRICK_DARK))

# ------------------------------------------------------ SteelFrame_L / _R
# Pillars sit at the module ends, flush with X=±2.0, proud of the front face.
for tag, x in (('L', -1.875), ('R', 1.875)):
    parts.append(box(f'SteelFrame_{tag}', 0.25, 0.25, 4.0, (x, -0.30, 2.0), STEEL))
    # base plate + rivets (6 per pillar)
    parts.append(box(f'SteelFrame_{tag}_BasePlate', 0.24, 0.35, 0.04, (x, -0.30, 0.02), STEEL))
    for i, (dx, dy) in enumerate(((-0.10, -0.13), (0.10, -0.13), (-0.10, 0.13), (0.10, 0.13),
                                  (0.0, -0.13), (0.0, 0.13))):
        parts.append(rivet(f'SteelFrame_{tag}_Rivet_{i + 1:02d}',
                           (x + dx, -0.30 + dy, 0.06)))

# ---------------------------------------------------------- SteelBeam_Top
# Joins the pillar heads; spans the full 4.0 module (flush ends at X=±2.0).
parts.append(box('SteelBeam_Top', 4.0, 0.25, 0.25, (0.0, -0.30, 3.875), STEEL))
for i, x in enumerate((-1.5, -0.5, 0.5, 1.5)):
    parts.append(rivet(f'SteelBeam_Top_Rivet_{i + 1:02d}', (x, -0.44, 3.875)))

# ------------------------------------------------------------ CableBracket
# small L support at 2.8 m, centered on the wall, for future pipes/cables
parts.append(box('CableBracket', 0.30, 0.10, 0.04, (0.0, -0.32, 2.80), STEEL))
parts.append(box('CableBracket_Arm_R', 0.04, 0.30, 0.04, (0.13, -0.17, 2.80), STEEL))
parts.append(box('CableBracket_Arm_L', 0.04, 0.30, 0.04, (-0.13, -0.17, 2.80), STEEL))

# ------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_01_WallBrick', None)
scene.collection.objects.link(root)
root.empty_display_size = 0.2
for ob in parts:
    ob.parent = root
    ob.matrix_parent_inverse = root.matrix_world.inverted()

# ------------------------------------------------------------------ export
bpy.ops.object.select_all(action='DESELECT')
root.select_set(True)

def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)
for o in walk(root):
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=out_path('public/models/kit/wall-brick-straight.glb'),
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_cameras=False,
    export_lights=False,
)
print('KIT-01 exported OK')
