"""KIT-03 — Tunnel vault segment (kit.vault-tunnel).

Builds the 4 m modular barrel-vault roof per docs/blender/kit/KIT-03-boveda-tunel.md
and exports public/models/kit/vault-tunnel.glb (Draco level 7).
Origin at base-center of the segment (z=0 at springing, atop 4 m walls).
Run: Blender -b -P scripts/blender/kit03_vault_tunnel.py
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
BRICK_MID = mat('FUR_Mat_BrickMid', '#6B3F2E', 0.9, 0.0)
STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.45, 0.85)

parts = []


def box(name, sx, sy, sz, loc, material, rot=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    if rot:
        ob.rotation_euler = rot
    bpy.ops.object.transform_apply(scale=True, rotation=True)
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


# ------------------------------------------------------------- VaultCore
# Half barrel: axis along X (length 4), inner radius 2.0 (4 m luz),
# thickness 0.4. Rings alternate subtle radial relief (1.2%).
LEN, R_IN, R_OUT = 4.0, 2.0, 2.4
ANG_SEGS, LEN_SEGS = 12, 6


def ring_points(x, r_scale):
    pts_in, pts_out = [], []
    for i in range(ANG_SEGS + 1):
        a = math.pi * i / ANG_SEGS
        ca, sa = math.cos(a), math.sin(a)
        rin = R_IN
        rout = R_OUT * r_scale
        pts_in.append((x, rin * ca, rin * sa))
        pts_out.append((x, rout * ca, rout * sa))
    return pts_in, pts_out


bm = bmesh.new()
mat_faces_mid = []  # faces -> BrickMid
xs = [(-LEN / 2) + LEN * i / LEN_SEGS for i in range(LEN_SEGS + 1)]
rings = []
for i, x in enumerate(xs):
    scale = 1.006 if i % 2 else 1.0
    pts_in, pts_out = ring_points(x, scale)
    rings.append(([bm.verts.new(p) for p in pts_in], [bm.verts.new(p) for p in pts_out]))

for si in range(LEN_SEGS):
    odd_band = si % 2 == 0  # band between even/odd ring gets BrickMid
    for ai in range(ANG_SEGS):
        lo_i, lo_o = rings[si]
        hi_i, hi_o = rings[si + 1]
        f_out = bm.faces.new((lo_o[ai], lo_o[ai + 1], hi_o[ai + 1], hi_o[ai]))
        f_in = bm.faces.new((lo_i[ai], hi_i[ai], hi_i[ai + 1], lo_i[ai + 1]))
        if odd_band:
            mat_faces_mid += [f_out, f_in]
        # end caps at x = -2 and x = +2
        if si == 0:
            bm.faces.new((lo_i[ai], lo_o[ai], lo_o[ai + 1], lo_i[ai + 1]))
        if si == LEN_SEGS - 1:
            bm.faces.new((hi_i[ai], hi_i[ai + 1], hi_o[ai + 1], hi_o[ai]))

me = bpy.data.meshes.new('VaultCore')
bm.to_mesh(me)
bm.free()
ob = bpy.data.objects.new('VaultCore', me)
scene.collection.objects.link(ob)
me.materials.append(BRICK_DARK)
me.materials.append(BRICK_MID)
for f in me.polygons:
    f.material_index = 0
# tag alternating length bands (by band index recovered from face x center)
band_w = LEN / LEN_SEGS
for f in me.polygons:
    cx = sum(me.vertices[v].co.x for v in f.vertices) / len(f.vertices)
    si = min(int((cx + LEN / 2) / band_w), LEN_SEGS - 1)
    if si % 2 == 1:
        f.material_index = 1
parts.append(ob)

# ------------------------------------------------------- SteelRib_01..03
# T-section ribs perpendicular to the barrel at x = -1.5, 0, +1.5, 0.3 m tall
# (radial depth), protruding inwards, 5 rivets each near the crown.
for tag, x in (('01', -1.5), ('02', 0.0), ('03', 1.5)):
    web = bmesh.new()
    ANG = 14
    r_near, r_far = 2.40, 2.10
    hw = 0.035
    ring_n, ring_f = [], []
    for i in range(ANG + 1):
        a = math.pi * i / ANG
        ca, sa = math.cos(a), math.sin(a)
        ring_n.append(((x - hw, r_near * ca, r_near * sa), (x + hw, r_near * ca, r_near * sa)))
        ring_f.append(((x - hw, r_far * ca, r_far * sa), (x + hw, r_far * ca, r_far * sa)))
    verts = [[web.verts.new(p) for p in pair] for pair in ring_n]
    verts_f = [[web.verts.new(p) for p in pair] for pair in ring_f]
    for i in range(ANG):
        web.faces.new((verts[i][0], verts[i][1], verts[i + 1][1], verts[i + 1][0]))
        web.faces.new((verts_f[i][0], verts_f[i + 1][0], verts_f[i + 1][1], verts_f[i][1]))
        web.faces.new((verts[i][0], verts[i + 1][0], verts_f[i + 1][0], verts_f[i][0]))
        web.faces.new((verts[i][1], verts_f[i][1], verts_f[i + 1][1], verts[i + 1][1]))
    mweb = bpy.data.meshes.new(f'SteelRib_{tag}')
    web.to_mesh(mweb)
    web.free()
    ribob = bpy.data.objects.new(f'SteelRib_{tag}', mweb)
    scene.collection.objects.link(ribob)
    mweb.materials.append(STEEL)
    parts.append(ribob)
    # crown rivets on the rib (5, along the crown arc)
    for i, a in enumerate((math.pi / 2, math.pi / 2 - 0.28, math.pi / 2 + 0.28,
                           math.pi / 2 - 0.56, math.pi / 2 + 0.56)):
        ca, sa = math.cos(a), math.sin(a)
        rivet(f'SteelRib_{tag}_Rivet_{i + 1:02d}', (x - hw - 0.015, 2.46 * ca, 2.46 * sa))

# ------------------------------------------------------------- VentGrate
# 0.6 x 0.4 m grate embedded at the crown center, steel frame + cross slats.
# Crown outer surface at z ~ 2.4; grate lies on the outside, horizontal.
box('VentGrate', 0.60, 0.40, 0.06, (0.0, 0.0, 2.44), STEEL)
box('VentGrate_Inner', 0.46, 0.26, 0.07, (0.0, 0.0, 2.44), BRICK_DARK)
box('VentGrate_Slat_H', 0.50, 0.03, 0.08, (0.0, 0.0, 2.44), STEEL)
box('VentGrate_Slat_V', 0.03, 0.30, 0.08, (0.0, 0.0, 2.44), STEEL)

# ------------------------------------------------------- AnchorPlate_L/R
# Bearing plates 0.4x0.6 at each X end, against the wall inner faces (|y|=2).
# Centered at x=±1.8 so the outer edge stays flush with the 4.0 m module.
for tag, x in (('L', -1.8), ('R', 1.8)):
    box(f'AnchorPlate_{tag}', 0.40, 0.05, 0.60, (x, -2.03, 0.30), STEEL)
    box(f'AnchorPlate_{tag}_N', 0.40, 0.05, 0.60, (x, 2.03, 0.30), STEEL)
    rivet(f'AnchorPlate_{tag}_Bolt_01', (x - 0.12, -2.06, 0.08), r=0.03)
    rivet(f'AnchorPlate_{tag}_Bolt_02', (x + 0.12, -2.06, 0.52), r=0.03)
    rivet(f'AnchorPlate_{tag}_Bolt_03', (x - 0.12, 2.06, 0.08), r=0.03)
    rivet(f'AnchorPlate_{tag}_Bolt_04', (x + 0.12, 2.06, 0.52), r=0.03)

# ------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_03_VaultTunnel', None)
scene.collection.objects.link(root)
for ob in parts:
    ob.parent = root

# ------------------------------------------------------------------ export
bpy.ops.object.select_all(action='DESELECT')


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


for o in walk(root):
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=out_path('public/models/kit/vault-tunnel.glb'),
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_cameras=False,
    export_lights=False,
)
print('KIT-03 exported OK')
