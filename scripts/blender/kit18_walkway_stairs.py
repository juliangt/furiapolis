"""KIT-18 — Metal walkway with stairs (kit.walkway-stairs).

Builds the 2x1.4x1.5 m stair module per docs/blender/kit/KIT-18-pasarela-escalones.md
and exports public/models/kit/walkway-stairs.glb (Draco level 7).
Origin at the base center of the lower end (module center sits at x=-1.0).
Run: Blender -b -P scripts/blender/kit18_walkway_stairs.py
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

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0


def mat(name, hexcol, rough, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = node_bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    node_bsdf.inputs['Base Color'].default_value = c
    node_bsdf.inputs['Roughness'].default_value = rough
    node_bsdf.inputs['Metallic'].default_value = metal
    return m


STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.5, 0.8)
IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.6, 0.75)


def box(name, sx, sy, sz, loc, material, rot=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc,
                                    rotation=rot or (0, 0, 0))
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    ob.data.materials.append(material)
    return ob


def cyl(name, r, depth, loc, material, verts=6):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth,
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


# Build coordinates: lower end base center at (0,0,0); module spans
# x [0, 2.0], y [-0.7, 0.7], z [0, 1.5]. Export origin = lower end center.
SLOPE = math.atan2(1.5, 1.4)  # stair rise over run
RUN = math.hypot(1.4, 1.5)
TREAD = 1.4 / 6  # 0.2333 m pitch per step
parts = []

# -------------------------------- StairStringers: sloped box beams + legs
stringers = []
for tag, y in (('L', -0.625), ('R', 0.625)):
    stringers.append(box(f'StairStringer_{tag}', 1.82, 0.15, 0.25,
                         (0.73, y, 0.75), STEEL, rot=(0, -SLOPE, 0)))
    # support leg for the landing outer end
    stringers.append(box(f'StringerLeg_{tag}', 0.15, 0.15, 1.46,
                         (1.9, y, 0.73), STEEL))
parts.append(group('StairStringers', stringers))

# ---------------------------------- Steps: 6 treads, 0.25 m rise (< 0.35 offset)
steps = []
for i in range(6):
    steps.append(box(f'Step_{i + 1:02d}', 0.27, 1.2, 0.04,
                     (TREAD * (i + 0.5) + 0.02, 0.0, 0.25 * (i + 1) - 0.02), STEEL))
parts.append(group('Steps', steps))

# ---------------------------------------------- Landing: top rest platform
parts.append(box('Landing', 0.6, 1.2, 0.04, (1.7, 0.0, 1.48), STEEL))

# --------------------------------------------- Rail_L / Rail_R: posts + rail
for tag, y in (('L', -0.6), ('R', 0.6)):
    rail = []
    for i, x in enumerate((0.15, 0.7, 1.25)):
        floor_z = 0.25 * (i + 1)
        rail.append(box(f'Rail_{tag}_Post_{i + 1:02d}', 0.04, 0.04, 1.05,
                        (x, y, floor_z + 0.52), IRON))
    rail.append(box(f'Rail_{tag}_Handrail', 1.95, 0.05, 0.05,
                    (0.71, y, 0.25 * 3 + 1.05), IRON, rot=(0, -SLOPE, 0)))
    # landing handrail segment
    rail.append(box(f'Rail_{tag}_Handrail_Landing', 0.6, 0.05, 0.05,
                    (1.7, y, 2.55), IRON))
    rail.append(box(f'Rail_{tag}_Post_Landing', 0.04, 0.04, 1.05,
                    (1.9, y, 1.5 + 0.52), IRON))
    parts.append(group(f'Rail_{tag}', rail))

# ------------------------------------- FootPads: 4 pads + anchor bolts
pads = []
for i, (x, y) in enumerate(((0.1, -0.6), (0.1, 0.6), (1.9, -0.6), (1.9, 0.6))):
    pads.append(box(f'FootPad_{i + 1:02d}', 0.2, 0.2, 0.03, (x, y, 0.015), STEEL))
    pads.append(cyl(f'FootPad_Bolt_{i + 1:02d}', 0.02, 0.04, (x, y, 0.05), IRON))
parts.append(group('FootPads', pads))

# ------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_18_WalkwayStairs', None)
scene.collection.objects.link(root)
root.empty_display_size = 0.2
for ob in parts:
    ob.parent = root
    ob.matrix_parent_inverse = root.matrix_world.inverted()

# ------------------------------------------------------------------ export
bpy.ops.object.select_all(action='DESELECT')


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


for o in walk(root):
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=out_path('public/models/kit/walkway-stairs.glb'),
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_cameras=False,
    export_lights=False,
)
print('KIT-18 exported OK')
