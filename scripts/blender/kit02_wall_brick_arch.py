"""KIT-02 — Brick wall with arched doorway (kit.wall-brick-arch).

Builds the 4x0.5x4 m modular arch wall per docs/blender/kit/KIT-02-muro-arco.md
and exports public/models/kit/wall-brick-arch.glb (Draco level 7).
Run: Blender -b -P scripts/blender/kit02_wall_brick_arch.py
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

import bmesh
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


BRICK_DARK = mat('FUR_Mat_BrickDark', '#4A2E22', 0.9, 0.0)
BRICK_LIGHT = mat('FUR_Mat_BrickLight', '#6B3F2E', 0.9, 0.0)
STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.45, 0.85)

parts = []


def box(name, sx, sy, sz, loc, material):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    parts.append(ob)
    return ob


def rivet(name, loc, r=0.02):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=r, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    bpy.ops.object.shade_smooth()
    ob.data.materials.append(STEEL)
    parts.append(ob)
    return ob


# ------------------------------------------------------------ side walls
# Opening: 1.6 m wide (|x|<=0.8), 2.4 m tall to springing; wall 4.0 high.
# Side wall pieces get subtle brick courses via relief strips at the jamb
# edges only — kept simple: solid masses with 0.15 m course relief bands on
# the front face is skipped for tri budget; walls are clean masses.
box('WallLeft', 1.2, 0.5, 4.0, (-1.4, 0.0, 2.0), BRICK_DARK)
box('WallRight', 1.2, 0.5, 4.0, (1.4, 0.0, 2.0), BRICK_DARK)

# ---------------------------------------------------------------- WallTop
# Frieze above the arch crown: z 3.2 -> 4.0, spanning |x| <= 0.8.
box('WallTop', 1.6, 0.5, 0.8, (0.0, 0.0, 3.6), BRICK_LIGHT)

# ------------------------------------------------------- ArchDovetails
# 13 radial voussoirs, semicircle r_in=0.8 centered at (0, z=2.4),
# protruding 3 cm on both faces (depth 0.56). Keystone = index 6 (07).
CX, CZ, R_IN, R_OUT = 0.0, 2.4, 0.8, 1.25
N = 13
DEPTH = 0.56
arch_children = []
for i in range(N):
    a0 = math.pi * i / N
    a1 = math.pi * (i + 1) / N
    is_keystone = (i == 6)
    r_out = R_OUT + (0.02 if is_keystone else 0.0)
    depth = 0.60 if is_keystone else DEPTH
    bm = bmesh.new()
    vs = []
    for a in (a0, a1):
        vs.append([
            bm.verts.new((CX + R_IN * math.cos(a), -depth / 2, CZ + R_IN * math.sin(a))),
            bm.verts.new((CX + r_out * math.cos(a), -depth / 2, CZ + r_out * math.sin(a))),
            bm.verts.new((CX + r_out * math.cos(a), depth / 2, CZ + r_out * math.sin(a))),
            bm.verts.new((CX + R_IN * math.cos(a), depth / 2, CZ + R_IN * math.sin(a))),
        ])
    for k in range(4):
        bm.faces.new((vs[0][k], vs[0][(k + 1) % 4], vs[1][(k + 1) % 4], vs[1][k]))
    bm.faces.new(vs[0][::-1])
    bm.faces.new(vs[1])
    me = bpy.data.meshes.new(f'Dovetail_{i + 1:02d}')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(f'Dovetail_{i + 1:02d}', me)
    scene.collection.objects.link(ob)
    me.materials.append(BRICK_LIGHT)
    arch_children.append(ob)
    parts.append(ob)

# Keystone: separate node (dovela 07 position), slightly bigger and more
# salient (5 cm proud). Uses BrickLight (3-material budget); salience comes
# from the extra protrusion.
keystone = box('Keystone', 0.20, 0.62, 0.22, (0.0, 0.0, 3.62), BRICK_LIGHT)
arch_children.append(keystone)

# ------------------------------------------------------------ SteelLintel
# 0.2x0.2 steel beam under the arch at springing height (z ~ 2.3).
box('SteelLintel', 1.9, 0.2, 0.2, (0.0, 0.0, 2.3), STEEL)
for i, x in enumerate((-0.75, -0.25, 0.25, 0.75)):
    rivet(f'SteelLintel_Rivet_{i + 1:02d}', (x, -0.11, 2.3))

# ------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_02_WallArch', None)
scene.collection.objects.link(root)
for ob in parts:
    ob.parent = root

# ------------------------------------------- ArchDovetails parent grouping
# The prompt asks for ArchDovetails as a parent with Dovetail_01..13 children.
arch_parent = bpy.data.objects.new('ArchDovetails', None)
scene.collection.objects.link(arch_parent)
arch_parent.parent = root
for ob in arch_children:
    ob.parent = arch_parent

# ------------------------------------------------------------------ export
bpy.ops.object.select_all(action='DESELECT')


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


for o in walk(root):
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=out_path('public/models/kit/wall-brick-arch.glb'),
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_cameras=False,
    export_lights=False,
)
print('KIT-02 exported OK')
