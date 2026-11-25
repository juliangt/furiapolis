"""KIT-06 — Cast-iron foundry column (kit.column-foundry).

Builds the 0.6x4.0 m industrial column per docs/blender/kit/KIT-06-columna-fundicion.md
and exports public/models/kit/column-foundry.glb (Draco level 7).
Run: Blender -b -P scripts/blender/kit06_column_foundry.py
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

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0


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
WORN = mat('FUR_Mat_IronWorn', '#3A3F44', 0.7, 0.5)


def box(name, sx, sy, sz, loc, material, rot_z=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=(0, 0, rot_z))
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    ob.data.materials.append(material)
    return ob


def cyl(name, r1, r2, depth, loc, material, verts=16):
    if abs(r1 - r2) < 1e-6:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r1,
                                            depth=depth, location=loc)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2,
                                        depth=depth, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    bpy.ops.object.shade_smooth()
    ob.data.materials.append(material)
    return ob


def rivet(name, loc, r=0.02):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=6, ring_count=4, radius=r, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    bpy.ops.object.shade_smooth()
    ob.data.materials.append(IRON)
    return ob


def group(name, members):
    empty = bpy.data.objects.new(name, None)
    scene.collection.objects.link(empty)
    for ob in members:
        ob.parent = empty
    return empty


parts = []

# ------------------------------------------- BasePlate: 0.7x0.7x0.1 + 4 bolts
base = [box('BasePlate_Plate', 0.7, 0.7, 0.1, (0.0, 0.0, 0.05), IRON)]
for i, (dx, dy) in enumerate(((-0.28, -0.28), (0.28, -0.28), (-0.28, 0.28), (0.28, 0.28))):
    base.append(cyl(f'BasePlate_Bolt_{i + 1:02d}', 0.03, 0.03, 0.04,
                    (dx, dy, 0.12), IRON, verts=6))
parts.append(group('BasePlate', base))

# ------------------------------------ ShaftFluted: cylinder + 12 soft flutes
shaft = [cyl('ShaftFluted_Core', 0.3, 0.3, 3.4, (0.0, 0.0, 1.8), IRON)]
import math
for i in range(12):
    a = math.tau * i / 12
    x = 0.3 * math.cos(a)
    y = 0.3 * math.sin(a)
    shaft.append(box(f'ShaftFluted_Flute_{i + 1:02d}', 0.045, 0.03, 3.2,
                     (x, y, 1.8), IRON, rot_z=a))
parts.append(group('ShaftFluted', shaft))

# --------------------------------- Collar_Lower (z=0.9) / Collar_Upper (z=2.6)
for tag, z in (('Lower', 0.9), ('Upper', 2.6)):
    parts.append(cyl(f'Collar_{tag}', 0.36, 0.36, 0.12, (0.0, 0.0, z), WORN))

# ----------------------------------- CapitalCone: truncated cone 0.6 -> 0.85
parts.append(cyl('CapitalCone', 0.425, 0.3, 0.5, (0.0, 0.0, 3.75), IRON))

# ------------------------------------- BoltRing: 6 rivets under the capital
ring = []
for i in range(6):
    a = math.tau * i / 6
    ring.append(rivet(f'BoltRing_Rivet_{i + 1:02d}',
                      (0.31 * math.cos(a), 0.31 * math.sin(a), 3.44)))
parts.append(group('BoltRing', ring))

# ------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_06_ColumnFoundry', None)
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
    filepath=out_path('public/models/kit/column-foundry.glb'),
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_cameras=False,
    export_lights=False,
)
print('KIT-06 exported OK')
