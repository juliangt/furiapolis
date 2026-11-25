"""KIT-19 — Art Deco facade panel (kit.facade-artdeco).

Builds the 4x0.6x8 m modular facade panel per docs/blender/kit/KIT-19-fachada-artdeco.md
and exports public/models/kit/facade-artdeco.glb (Draco level 7).
The 4 m (X) module matches KIT-20 mansard footprint so panels stack/abut.
Run: Blender -b -P scripts/blender/kit19_facade_artdeco.py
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


CONCRETE = mat('FUR_Mat_ConcreteLight', '#C9C2B4', 0.75, 0.0)
BRONZE = mat('FUR_Mat_BronzeDark', '#6E5A28', 0.4, 0.85)
GLASS = mat('FUR_Mat_GlassDark', '#22303A', 0.15, 0.1)
STONE = mat('FUR_Mat_StoneWhite', '#D9D4C8', 0.7, 0.0)

FRONT = 0.30  # facade plane at y = +0.3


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


parts = []

# ------------------------------------- WallCore: 4x0.6x8 with 3 grooves
# Back slab (front face at y=0.25) + 4 raised panels (to y=0.30), leaving
# three 0.2 m wide, 0.05 m deep vertical grooves at x=-1/0/+1.
wall = [box('WallCore_Slab', 4.0, 0.55, 8.0, (0.0, -0.025, 4.0), CONCRETE)]
panel_x = [(-1.55, 0.9), (-0.5, 0.8), (0.5, 0.8), (1.55, 0.9)]
for i, (cx, w) in enumerate(panel_x):
    wall.append(box(f'WallCore_Panel_{i + 1}', w, 0.05, 8.0,
                    (cx, 0.275, 4.0), CONCRETE))
parts.append(group('WallCore', wall))

# --------------------------------------- Windows (sill 1.2 / 5.2, h 2.8)
def window(tag, z0):
    zc = z0 + 1.4
    members = [
        # dark glass pane at the wall plane
        box(f'Window_{tag}_Glass', 1.6, 0.04, 2.8, (0.0, 0.28, zc), GLASS),
        # stepped bronze frame border (open center, glass visible):
        # outer proud 0.12 (y to 0.42), inner proud 0.07
        box(f'Window_{tag}_Frame_Outer_L', 0.15, 0.12, 3.1,
            (-0.875, 0.36, zc), BRONZE),
        box(f'Window_{tag}_Frame_Outer_R', 0.15, 0.12, 3.1,
            (0.875, 0.36, zc), BRONZE),
        box(f'Window_{tag}_Frame_Outer_Bot', 1.9, 0.12, 0.15,
            (0.0, 0.36, zc - 1.475), BRONZE),
        box(f'Window_{tag}_Frame_Outer_Top', 1.9, 0.12, 0.15,
            (0.0, 0.36, zc + 1.475), BRONZE),
        box(f'Window_{tag}_Frame_Inner_L', 0.1, 0.1, 2.94,
            (-0.8, 0.34, zc), BRONZE),
        box(f'Window_{tag}_Frame_Inner_R', 0.1, 0.1, 2.94,
            (0.8, 0.34, zc), BRONZE),
        box(f'Window_{tag}_Frame_Inner_Bot', 1.72, 0.1, 0.11,
            (0.0, 0.34, zc - 1.415), BRONZE),
        box(f'Window_{tag}_Frame_Inner_Top', 1.72, 0.1, 0.11,
            (0.0, 0.34, zc + 1.415), BRONZE),
    ]
    # 3 vertical mullions (Ø0.03 bars) over the glass
    for i, mx in enumerate((-0.4, 0.0, 0.4)):
        members.append(box(f'Window_{tag}_Mullion_{i + 1}', 0.03, 0.06, 2.8,
                           (mx, 0.31, zc), BRONZE))
    return members


parts.append(group('Window_A', window('A', 1.2)))
parts.append(group('Window_B', window('B', 4.8)))

# --------------------------------------------- Spandrels: zigzag relief
# Two panels in the band between the windows (z 4.0..5.2), 1.6 x 0.9.
span = []
for i, cx in enumerate((-0.9, 0.9)):
    span.append(box(f'Spandrel_{i + 1}_Panel', 1.5, 0.08, 0.9,
                    (cx, 0.30, 4.6), CONCRETE))
    for k, zz in enumerate((4.35, 4.6, 4.85)):
        span.append(box(f'Spandrel_{i + 1}_Zigzag_{k + 1}', 1.3, 0.06, 0.08,
                        (cx, 0.32, zz), STONE))
parts.append(group('Spandrels', span))

# --------------------------------------------------- Coping: 3 setbacks
# 0.4 m tall cap at the top (z 7.6..8.0) with drip lip underneath.
# Widths stay within the 4.0 m X module so facades abut seamlessly.
cop = [
    box('Coping_Step_01', 4.0, 0.68, 0.16, (0.0, 0.0, 7.68), STONE),
    box('Coping_Step_02', 3.4, 0.62, 0.12, (0.0, 0.0, 7.82), STONE),
    box('Coping_Step_03', 2.8, 0.56, 0.12, (0.0, 0.0, 7.94), STONE),
    box('Coping_Drip', 4.0, 0.7, 0.04, (0.0, 0.0, 7.58), STONE),
]
parts.append(group('Coping', cop))

# ------------------------------------- MullionFrame: central jamb, proud
parts.append(group('MullionFrame', [
    box('MullionFrame_Jamb', 0.3, 0.16, 7.6, (0.0, 0.34, 3.8), STONE),
    box('MullionFrame_Cap', 0.42, 0.2, 0.1, (0.0, 0.35, 7.6), BRONZE),
    box('MullionFrame_Base', 0.42, 0.2, 0.1, (0.0, 0.35, 0.05), BRONZE),
]))

# ------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_19_FacadeArtDeco', None)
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
    filepath=out_path('public/models/kit/facade-artdeco.glb'),
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_cameras=False,
    export_lights=False,
)
print('KIT-19 exported OK')
