"""KIT-04 — Riveted steel I-beam (kit.beam-riveted).

Builds the 4x0.25x0.45 m modular I-beam per docs/blender/kit/KIT-04-viga-acero.md
and exports public/models/kit/beam-riveted.glb (Draco level 7).
Run: Blender -b -P scripts/blender/kit04_beam_riveted.py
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


STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.45, 0.85)
RUST = mat('FUR_Mat_SteelRust', '#4A3B32', 0.8, 0.3)


def box(name, sx, sy, sz, loc, material):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob


def rivet(name, loc, r=0.02):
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

# ---------------------------------------------------- BeamCore: I profile, 4 m
# Flanges 0.25x0.03, web 0.39 tall x 0.03 thick; body centered at z=0
# (prompt exception: structural piece, origin at volume center).
beam = [
    box('Flange_Top', 4.0, 0.25, 0.03, (0.0, 0.0, 0.21), STEEL),
    box('Flange_Bottom', 4.0, 0.25, 0.03, (0.0, 0.0, -0.21), STEEL),
    box('Web', 4.0, 0.03, 0.39, (0.0, 0.0, 0.0), STEEL),
]
parts.append(group('BeamCore', beam))

# ------------------------------------- EndPlate_L / _R (flush with x = +/-2.0)
for tag, x in (('L', -1.99), ('R', 1.99)):
    members = [box(f'EndPlate_{tag}_Plate', 0.02, 0.4, 0.5, (x, 0.0, 0.0), RUST)]
    for i, z in enumerate((-0.18, -0.06, 0.06, 0.18)):
        for j, y in enumerate((-0.13, 0.13)):
            members.append(rivet(f'EndPlate_{tag}_Rivet_{i * 2 + j + 1:02d}',
                                 (x + (0.02 if tag == 'L' else -0.02), y, z)))
    parts.append(group(f'EndPlate_{tag}', members))

# ------------------------------------------------------------- Rivets (flanges)
rivets = []
for i, x in enumerate((-1.75, -1.25, -0.75, -0.25, 0.25, 0.75, 1.25, 1.75)):
    rivets.append(rivet(f'Rivet_TopFlange_{i + 1:02d}', (x, 0.0, 0.235)))
    rivets.append(rivet(f'Rivet_BottomFlange_{i + 1:02d}', (x, 0.0, -0.235)))
parts.append(group('Rivets', rivets))

# ---------------------------------------------------- GussetPlate: top anchor
# Triangular prism 0.3 x 0.3 sitting on the top flange.
verts = [(-0.15, 0, 0), (0.15, 0, 0), (0, 0.28, 0),
         (-0.15, 0, 0.06), (0.15, 0, 0.06), (0, 0.28, 0.06)]
faces = [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]
me = bpy.data.meshes.new('GussetPlate')
me.from_pydata(verts, [], faces)
gusset = bpy.data.objects.new('GussetPlate', me)
scene.collection.objects.link(gusset)
gusset.location = (0.0, 0.0, 0.225)
gusset.data.materials.append(STEEL)
parts.append(gusset)

# ------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_04_BeamRiveted', None)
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
    filepath=out_path('public/models/kit/beam-riveted.glb'),
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_cameras=False,
    export_lights=False,
)
print('KIT-04 exported OK')
