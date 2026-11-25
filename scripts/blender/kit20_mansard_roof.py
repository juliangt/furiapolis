"""KIT-20 — Mansard roof (kit.mansard-roof).

Builds the 4x4x2.2 m porteño mansard per docs/blender/kit/KIT-20-mansarda.md
and exports public/models/kit/mansard-roof.glb (Draco level 7).
Footprint core is 4x4 m — matches KIT-19 facade module width so it stacks.
Run: Blender -b -P scripts/blender/kit20_mansard_roof.py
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


SLATE = mat('FUR_Mat_SlateDark', '#26292E', 0.7, 0.1)
COPPER = mat('FUR_Mat_CopperVerdigris', '#4E8A6A', 0.55, 0.6)
BRICK = mat('FUR_Mat_BrickDark', '#4A2E22', 0.8, 0.0)
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
GLASS = mat('FUR_Mat_GlassDark', '#22303A', 0.15, 0.1)


def box(name, sx, sy, sz, loc, material):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob


def frustum(name, w0, d0, w1, d1, h, z0, material):
    verts = [(-w0 / 2, -d0 / 2, z0), (w0 / 2, -d0 / 2, z0),
             (w0 / 2, d0 / 2, z0), (-w0 / 2, d0 / 2, z0),
             (-w1 / 2, -d1 / 2, z0 + h), (w1 / 2, -d1 / 2, z0 + h),
             (w1 / 2, d1 / 2, z0 + h), (-w1 / 2, d1 / 2, z0 + h)]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5),
             (2, 3, 7, 6), (3, 0, 4, 7)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    ob.data.materials.append(material)
    return ob


def cyl(name, radius, height, loc, material, verts=8):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius,
                                        depth=height, location=loc)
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


parts = []

# ------------------------- Cornice: copper 4.4x4.4x0.3 with denticles
cor = [box('Cornice_Slab', 4.4, 4.4, 0.3, (0, 0, 0.15), COPPER)]
for i in range(16):
    ang = 2 * math.pi * i / 16
    u = (i % 4 - 1.5) * 0.95
    if i < 4:
        x, y = u, 2.2
    elif i < 8:
        x, y = u, -2.2
    elif i < 12:
        x, y = 2.2, u
    else:
        x, y = -2.2, u
    cor.append(box(f'Cornice_Denticle_{i + 1:02d}', 0.3, 0.14, 0.12,
                   (x, y, 0.36), BRASS))
parts.append(group('Cornice', cor))

# --------------- MansardCore: truncated pyramid 4x4 -> 2.4x2.4, z .3..1.9
core = [frustum('MansardCore_Body', 4.0, 4.0, 2.4, 2.4, 1.6, 0.3, SLATE)]
# 3 slate course relief bands, proud 0.02, following the slope
for i, z in enumerate((0.75, 1.15, 1.55)):
    t = (z - 0.3) / 1.6
    w = 4.0 + (2.4 - 4.0) * t
    core.append(frustum(f'MansardCore_Course_{i + 1}', w + 0.04, w + 0.04,
                        w - 0.16, w - 0.16, 0.18, z, SLATE))
parts.append(group('MansardCore', core))

# --------------------- Dormers A/B on the +Y front slope, arched frames
for tag, cx in (('A', -0.9), ('B', 0.9)):
    # slope y at dormer mid-height (z ~1.35): t=(1.35-0.3)/1.6 -> half-depth
    t = (1.35 - 0.3) / 1.6
    y = 2.0 + (1.2 - 2.0) * t  # ~1.475
    members = [
        box(f'Dormer_{tag}_Frame', 0.6, 0.15, 0.9, (cx, y + 0.07, 1.35), COPPER),
        box(f'Dormer_{tag}_Arch', 0.72, 0.15, 0.22, (cx, y + 0.07, 1.86), COPPER),
        box(f'Dormer_{tag}_Glass', 0.5, 0.06, 0.8, (cx, y + 0.02, 1.35), GLASS),
        frustum(f'Dormer_{tag}_Roof', 0.8, 0.3, 0.3, 0.14, 0.22, 1.96, COPPER),
    ]
    parts.append(group(f'Dormer_{tag}', members))

# ------------------------- Chimneys A/B on the back (-Y) slope, brick
for tag, cx in (('A', -1.1), ('B', 1.1)):
    t = (1.6 - 0.3) / 1.6
    y = 2.0 + (1.2 - 2.0) * t  # slope y at chimney base height (~1.25)
    members = [
        box(f'Chimney_{tag}_Stack', 0.5, 0.5, 0.7, (cx, y, 1.6), BRICK),
        cyl(f'Chimney_{tag}_Cap', 0.3, 0.16, (cx, y, 2.03), BRASS, verts=8),
        box(f'Chimney_{tag}_Band', 0.54, 0.54, 0.05, (cx, y, 1.86), BRASS),
    ]
    parts.append(group(f'Chimney_{tag}', members))

# ---------------- RidgeCap: copper flat deck 2.4x2.4 at z 1.9 + railings
ridge = [
    frustum('RidgeCap_Deck', 2.5, 2.5, 2.4, 2.4, 0.16, 1.9, COPPER),
    box('RidgeCap_Floor', 2.4, 2.4, 0.04, (0, 0, 2.08), COPPER),
]
# brass railing: 4 rails + 12 posts around the deck perimeter (tops at 2.2)
for i, (rx, ry, sx, sy) in enumerate(((0, 1.2, 2.4, 0.05), (0, -1.2, 2.4, 0.05),
                                      (1.2, 0, 0.05, 2.4), (-1.2, 0, 0.05, 2.4))):
    ridge.append(box(f'RidgeCap_Rail_{i + 1}', sx, sy, 0.03, (rx, ry, 2.185), BRASS))
n = 0
for x in (-1.15, 0.0, 1.15):
    for y in (-1.15, 1.15):
        n += 1
        ridge.append(box(f'RidgeCap_Post_{n:02d}', 0.04, 0.04, 0.08, (x, y, 2.14), BRASS))
for y in (-0.55, 0.55):
    for x in (-1.15, 1.15):
        n += 1
        ridge.append(box(f'RidgeCap_Post_{n:02d}', 0.04, 0.04, 0.08, (x, y, 2.14), BRASS))
parts.append(group('RidgeCap', ridge))

# ------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_20_Mansard', None)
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
    filepath=out_path('public/models/kit/mansard-roof.glb'),
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_cameras=False,
    export_lights=False,
)
print('KIT-20 exported OK')
