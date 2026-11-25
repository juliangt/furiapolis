"""PROP-N7-02 — Pasarela de cristal (prop.n7.glass-walkway).

Builds the see-through glass walkway module per
docs/blender/props/PROP-N7-02-pasarela-cristal.md and exports
public/models/props/n7-glass-walkway.glb. Static prop, origin at the
center of the base: 8.0 m (X) x 2.4 m (Y), glass deck slab at 0.25 m
with REAL transparency (alpha 0.35, glTF alphaMode BLEND) so the void
below reads through; 7 steel I-ribs underneath, minimal thin railings,
standardized ends for chaining modules.

Budget: <= 6,000 tris (prompt). Draco ON at the registry.

Run:
  Blender -b -P scripts/blender/prop21_n7_glass_walkway.py            # build + export
  Blender -b -P scripts/blender/prop21_n7_glass_walkway.py -- --silhouette out.png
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
import sys

import bpy

OUT_GLB = out_path('public/models/props/n7-glass-walkway.glb')

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SILHOUETTE_OUT = None
if '--silhouette' in argv:
    SILHOUETTE_OUT = argv[argv.index('--silhouette') + 1]

# ---------------------------------------------------------------- clean scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

# ---------------------------------------------------------------- materials
# Prompt: max 3 — GlassClear (translucent deck) / SteelRiveted (ribs/beams) /
# Brass (handrails/warning strip).


def mat(name, hexcol, rough, metal, alpha=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if alpha is not None:
        bsdf.inputs['Alpha'].default_value = alpha
        m.blend_method = 'BLEND'  # glTF alphaMode BLEND — see-through deck
    return m


M_GLASS = mat('FUR_Mat_GlassClear', '#A8C8D8', 0.1, 0.1, alpha=0.35)
M_STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.55, 0.6)
M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)

# ---------------------------------------------------------------- helpers


def cyl(name, r, depth, verts, parent, loc, rot=(0, 0, 0), material=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.rotation_euler = rot
    o.parent = parent
    o.matrix_parent_inverse = parent.matrix_world.inverted()
    if material is not None:
        o.data.materials.append(material)
    return o


def box(name, sx, sy, sz, parent, loc, rot=(0, 0, 0), material=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = (sx, sy, sz)
    o.rotation_euler = rot
    o.parent = parent
    o.matrix_parent_inverse = parent.matrix_world.inverted()
    if material is not None:
        o.data.materials.append(material)
    return o


# ---------------------------------------------------------------- root
ROOT = bpy.data.objects.new('FUR_N7_02_GlassWalkway', None)
ROOT.empty_display_size = 0.2
scene.collection.objects.link(ROOT)

LX, LY = 8.0, 2.4
DECK_TOP = 0.25
DECK_TH = 0.08

# ---------------------------------------------------------------- GlassDeck
deck_holder = bpy.data.objects.new('GlassDeck', None)
deck_holder.empty_display_size = 0.1
scene.collection.objects.link(deck_holder)
deck_holder.parent = ROOT
box('GlassSlab', LX, LY, DECK_TH, deck_holder, (0, 0, DECK_TOP - DECK_TH / 2), material=M_GLASS)
# 7 steel I-ribs under the slab (transverse, every 1 m): web + 2 flanges.
for i in range(7):
    x = -3.0 + i * 1.0
    box(f'DeckRib_{i + 1:02d}_Web', 0.05, LY - 0.3, 0.12, deck_holder, (x, 0, 0.11), material=M_STEEL)
    for k, sy in enumerate((-1, 1)):
        box(f'DeckRib_{i + 1:02d}_Flange_{k:02d}', 0.08, LY - 0.3, 0.02, deck_holder,
            (x, 0, 0.11 + sy * 0.07), material=M_STEEL)

# ---------------------------------------------------------------- EdgeBeams
edge_holder = bpy.data.objects.new('EdgeBeams', None)
edge_holder.empty_display_size = 0.1
scene.collection.objects.link(edge_holder)
edge_holder.parent = ROOT
for k, sy in enumerate((-1, 1)):
    y = sy * (LY / 2 - 0.1)
    box(f'EdgeBeam_{k:02d}', LX, 0.15, 0.2, edge_holder, (0, y, 0.15), material=M_STEEL)
    # Tornapuntas (brackets) every 2 m under each edge beam.
    for i in range(4):
        x = -3.0 + i * 2.0
        box(f'EdgeBeam_{k:02d}_Bracket_{i:02d}', 0.08, 0.08, 0.2, edge_holder,
            (x, y, 0.02), rot=(sy * 0.5, 0, 0), material=M_STEEL)
    # End joint plates (standardized splice for chaining modules).
    for sx in (-1, 1):
        box(f'EdgeBeam_{k:02d}_Splice_{sx:+d}'.replace('-', 'm').replace('+', 'p'),
            0.02, 0.3, 0.3, edge_holder, (sx * (LX / 2 - 0.01), y, 0.15), material=M_BRASS)

# ---------------------------------------------------------------- Railings
rail_holder = bpy.data.objects.new('Railings', None)
rail_holder.empty_display_size = 0.1
scene.collection.objects.link(rail_holder)
rail_holder.parent = ROOT
RAIL_H = 1.05
for k, sy in enumerate((-1, 1)):
    y = sy * (LY / 2 - 0.12)
    for i in range(9):  # posts every 1 m (minimal: the void must read)
        cyl(f'Railing_{k:02d}_Post_{i:02d}', 0.015, RAIL_H, 6, rail_holder,
            (-3.5 + i, y, DECK_TOP + RAIL_H / 2), material=M_STEEL)
    cyl(f'Railing_{k:02d}_Handrail', 0.02, LX, 8, rail_holder,
        (0, y, DECK_TOP + RAIL_H), rot=(0, math.pi / 2, 0), material=M_BRASS)

# ---------------------------------------------------------------- AnchorShoes
shoe_holder = bpy.data.objects.new('AnchorShoes', None)
shoe_holder.empty_display_size = 0.1
scene.collection.objects.link(shoe_holder)
shoe_holder.parent = ROOT
for i, sx in enumerate((-1, 1)):
    for k, sy in enumerate((-1, 1)):
        nm = f'AnchorShoe_{i:02d}_{k:02d}'
        box(nm + '_Pad', 0.3, 0.3, 0.06, shoe_holder, (sx * 3.5, sy * (LY / 2 - 0.35), 0.03),
            material=M_STEEL)
        cyl(nm + '_Bolt', 0.02, 0.12, 6, shoe_holder,
            (sx * 3.5, sy * (LY / 2 - 0.35), 0.09), material=M_BRASS)
# Expansion hinges on the deck ends (splice alignment).
for sx in (-1, 1):
    cyl(f'ExpansionHinge_{sx:+d}'.replace('-', 'm').replace('+', 'p'), 0.04, 0.35, 8,
        shoe_holder, (sx * 3.85, 0, 0.12), rot=(0, math.pi / 2, 0), material=M_BRASS)

# ---------------------------------------------------------------- WarningStrip
strip_holder = bpy.data.objects.new('WarningStrip', None)
strip_holder.empty_display_size = 0.1
scene.collection.objects.link(strip_holder)
strip_holder.parent = ROOT
box('WarningStripPlate', LX - 0.2, 0.2, 0.02, strip_holder, (0, 0, DECK_TOP + 0.01),
    material=M_BRASS)

# ---------------------------------------------------------------- export
bpy.context.view_layer.update()

bpy.ops.object.select_all(action='DESELECT')


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


for o in walk(ROOT):
    o.select_set(True)

if SILHOUETTE_OUT:
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'FLAT'
    scene.display.shading.color_type = 'SINGLE'
    scene.display.shading.single_color = (0, 0, 0)
    scene.display.shading.background_type = 'WORLD'
    scene.render.resolution_x = 960
    scene.render.resolution_y = 960
    scene.render.filepath = SILHOUETTE_OUT
    scene.world = bpy.data.worlds.new('SilWhite')
    scene.world.color = (1, 1, 1)
    cam_data = bpy.data.cameras.new('SilCam')
    cam = bpy.data.objects.new('SilCam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (10, -10, 6)
    cam_data.lens = 35
    target = bpy.data.objects.new('SilTarget', None)
    target.location = (0, 0, 0.5)
    scene.collection.objects.link(target)
    con = cam.constraints.new(type='TRACK_TO')
    con.target = target
    scene.camera = cam
    bpy.ops.render.render(write_still=True)
    print(f'silhouette rendered to {SILHOUETTE_OUT}')
else:
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_draco_mesh_compression_enable=False,
        export_cameras=False,
        export_lights=False,
    )
    print('PROP-N7-02 exported OK')

meshes = [o for o in walk(ROOT) if o.type == 'MESH']
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
print(f'GlassWalkway tris (pre-export): {tris}')
