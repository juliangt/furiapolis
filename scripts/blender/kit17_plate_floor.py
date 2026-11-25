"""KIT-17 — Steel floor plate module (kit.plate-floor).

Builds the 2x2x0.1 m seamless-tiling floor module per docs/blender/kit/KIT-17-placa-suelo.md
and exports public/models/kit/plate-floor.glb (Draco level 7).
Run: Blender -b -P scripts/blender/kit17_plate_floor.py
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
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return m


STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.5, 0.8)
RUST = mat('FUR_Mat_SteelRust', '#4A3B32', 0.8, 0.3)


def box(name, sx, sy, sz, loc, material, rot_z=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=(0, 0, rot_z))
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    ob.data.materials.append(material)
    return ob


def rivet(name, loc, r=0.015):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=6, ring_count=4, radius=r, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    bpy.ops.object.shade_smooth()
    ob.data.materials.append(STEEL)
    return ob


def group(name, members):
    empty = bpy.data.objects.new(name, None)
    scene.collection.objects.link(empty)
    for ob in members:
        ob.parent = empty
    return empty


parts = []

# ------------------------------------------------ PlateCore: 2x2x0.08 slab
core = [box('PlateCore_Slab', 2.0, 2.0, 0.08, (0.0, 0.0, 0.04), STEEL)]
# Anti-slip bars: ~5 bars/m in a 45-degree diamond pattern, alternating
# direction, 8 mm relief. Short clipped bars keep everything inside the
# 2x2 footprint so modules tile edge-to-edge with no protrusions.
bar_i = 0
for row in range(8):
    y = -0.7 + row * 0.2
    for col in range(8):
        x = -0.7 + col * 0.2
        angle = 45 if (row + col) % 2 == 0 else -45
        bar_i += 1
        core.append(box(f'PlateCore_Bar_{bar_i:03d}', 0.035, 0.24, 0.008,
                        (x, y, 0.084), STEEL, rot_z=math.radians(angle)))
parts.append(group('PlateCore', core))

# ------------------------------ EdgeFrames: L-profile border, flush with 2x2
# Lip top at z=0.1 keeps modules tileable: outer faces exactly at +/-1.0.
frames = []
for tag, loc, dims in (
    ('N', (0.0, 0.97, 0.07), (2.0, 0.06, 0.06)),
    ('S', (0.0, -0.97, 0.07), (2.0, 0.06, 0.06)),
    ('E', (0.97, 0.0, 0.07), (0.06, 1.88, 0.06)),
    ('W', (-0.97, 0.0, 0.07), (0.06, 1.88, 0.06)),
):
    frames.append(box(f'EdgeFrames_{tag}', *dims, loc, STEEL))
for i, x in enumerate((-0.75, -0.25, 0.25, 0.75)):
    # rivets sit on the outer vertical faces, inside the 2x2x0.1 envelope
    frames.append(rivet(f'EdgeFrames_Rivet_N{i + 1:02d}', (x, 0.983, 0.07)))
    frames.append(rivet(f'EdgeFrames_Rivet_S{i + 1:02d}', (x, -0.983, 0.07)))
    frames.append(rivet(f'EdgeFrames_Rivet_E{i + 1:02d}', (0.983, x, 0.07)))
    frames.append(rivet(f'EdgeFrames_Rivet_W{i + 1:02d}', (-0.983, x, 0.07)))
parts.append(group('EdgeFrames', frames))

# ---------------------------------- AccessCovers: 2 recessed covers + rings
covers = []
for i, (cx, cy) in enumerate(((-0.45, 0.45), (0.45, -0.15))):
    covers.append(box(f'AccessCovers_Cover_{i + 1:02d}', 0.3, 0.3, 0.02,
                      (cx, cy, 0.07), RUST))
    covers.append(box(f'AccessCovers_Ring_{i + 1:02d}', 0.1, 0.02, 0.015,
                      (cx, cy, 0.09), RUST))
parts.append(group('AccessCovers', covers))

# ------------------------------- DrainGrate: sunken corner grid, 0.3x0.3
grate = [box('DrainGrate_Frame', 0.3, 0.3, 0.02, (0.75, 0.75, 0.075), RUST)]
for i in range(5):
    t = 0.63 + i * 0.06
    grate.append(box(f'DrainGrate_Slat_X_{i + 1:02d}', 0.28, 0.012, 0.01,
                     (0.75, t, 0.068), RUST))
    grate.append(box(f'DrainGrate_Slat_Y_{i + 1:02d}', 0.012, 0.28, 0.01,
                     (t, 0.75, 0.068), RUST))
parts.append(group('DrainGrate', grate))

# ------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_17_PlateFloor', None)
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
    filepath=out_path('public/models/kit/plate-floor.glb'),
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_cameras=False,
    export_lights=False,
)
print('KIT-17 exported OK')
