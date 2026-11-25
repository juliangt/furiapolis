"""KIT-05 — Art Deco monumental column (kit.column-artdeco).

Builds the 0.9x0.9x5.0 m stepped column per docs/blender/kit/KIT-05-columna-artdeco.md
and exports public/models/kit/column-artdeco.glb (Draco level 7).
Run: Blender -b -P scripts/blender/kit05_column_artdeco.py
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


STONE = mat('FUR_Mat_StoneWhite', '#D9D4C8', 0.7, 0.0)
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
SHADE = mat('FUR_Mat_StoneShade', '#B5AFA2', 0.75, 0.0)


def box(name, sx, sy, sz, loc, material):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob


def frustum(name, w0, w1, h, z0, material, taper_y=None):
    """Square frustum, base section w0 at z0, top section w1 at z0+h."""
    ty = taper_y if taper_y is not None else None
    def half(w, axis):
        return w / 2.0
    y0 = ty if ty is not None else w0
    y1 = ty if ty is not None else w1
    verts = [(-w0 / 2, -y0 / 2, z0), (w0 / 2, -y0 / 2, z0),
             (w0 / 2, y0 / 2, z0), (-w0 / 2, y0 / 2, z0),
             (-w1 / 2, -y1 / 2, z0 + h), (w1 / 2, -y1 / 2, z0 + h),
             (w1 / 2, y1 / 2, z0 + h), (-w1 / 2, y1 / 2, z0 + h)]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5),
             (2, 3, 7, 6), (3, 0, 4, 7)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    ob.data.materials.append(material)
    return ob


def fluted_shaft(name, w_bottom, w_top, h, z0, material, flutes=8, relief=0.02):
    """Prism with zigzag (V-flute) star cross-section, tapering upward."""
    n = flutes * 2
    ring = []
    for i in range(n):
        ang = 2 * math.pi * i / n
        # alternate out (fin crest) / in (valley), x scaled by taper per level
        pass
    levels = [z0, z0 + h]
    ws = [w_bottom, w_top]
    verts = []
    for li, z in enumerate(levels):
        w = ws[li]
        r_in = (w - relief) / 2.0
        r_out = w / 2.0
        for i in range(n):
            ang = 2 * math.pi * i / n
            r = r_out if i % 2 == 0 else r_in
            verts.append((r * math.cos(ang), r * math.sin(ang), z))
    faces = []
    for li in range(len(levels) - 1):
        base = li * n
        for i in range(n):
            j = (i + 1) % n
            faces.append((base + i, base + j, base + n + j, base + n + i))
    faces.append(tuple(range(n - 1, -1, -1)))
    faces.append(tuple(range(n, 2 * n)))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    ob.data.materials.append(material)
    return ob


def ring(name, outer, height, z0, material, sides=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=outer / 2,
                                        depth=height, location=(0, 0, z0 + height / 2))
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

# ------------------------------------------------- BasePedestal: 3 setbacks
# 0.9 -> 0.75 -> 0.6 m over 0.8 m, brass molding on top edge.
ped = [
    frustum('Pedestal_Step_01', 0.90, 0.90, 0.30, 0.00, STONE),
    frustum('Pedestal_Step_02', 0.75, 0.75, 0.25, 0.30, STONE),
    frustum('Pedestal_Step_03', 0.60, 0.60, 0.20, 0.55, SHADE),
    box('Pedestal_Molding', 0.62, 0.62, 0.05, (0.0, 0.0, 0.775), BRASS),
]
parts.append(group('BasePedestal', ped))

# ---------------------------------------------------- BrassInlay_Base
parts.append(group('BrassInlay_Base', [
    ring('BrassInlay_Base_Ring', 0.59, 0.06, 0.80, BRASS),
]))

# ---------------------------------------------- Shaft: 3.4 m, 0.55 -> 0.45
parts.append(group('Shaft', [
    fluted_shaft('Shaft_Fluted', 0.55, 0.45, 3.40, 0.80, STONE),
]))

# ---------------------------------------------------- BrassInlay_Top
# Sits at the shaft/capital junction (proud 2 cm beyond shaft section).
parts.append(group('BrassInlay_Top', [
    ring('BrassInlay_Top_Ring', 0.49, 0.06, 4.14, BRASS),
]))

# -------------------------------------------------- Capital: zigzag steps
# 0.8 m tall (4.20 -> 5.00), opens 0.45 -> 0.8 m in 3 beveled zigzag steps.
cap = [
    frustum('Capital_Step_01', 0.45, 0.57, 0.25, 4.20, STONE),
    frustum('Capital_Step_02', 0.51, 0.68, 0.25, 4.45, SHADE),
    frustum('Capital_Step_03', 0.62, 0.80, 0.30, 4.70, STONE),
]
parts.append(group('Capital', cap))

# ------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_05_ColumnArtDeco', None)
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
    filepath=out_path('public/models/kit/column-artdeco.glb'),
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_cameras=False,
    export_lights=False,
)
print('KIT-05 exported OK')
