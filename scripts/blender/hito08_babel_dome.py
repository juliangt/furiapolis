"""HITO-08 — La Cúpula de Babel (landmark.babel-dome).

Builds the Babel Dome ENVELOPE per docs/blender/hitos/HITO-08-babel.md and
exports public/models/landmarks/babel-dome.glb. NO playable interior (the
boss arena composes its own graybox solids + ENM-05 rings): dome shell,
suspension chains and the platform edge, plus the ceremonial entry stair on
the glTF +Z face (the side the obelisk elevator arrives from). Origin at
the center of the platform base (Blender Z-up; exporter converts Y-up).
Platform ring Ø100 x 2 m (z 0..2), dome Ø90 x 45 m on top.

Nodes: FUR_HITO_08_BabelDome (root) > PlatformRing / DomeShell /
LanternApex / Chain_01..16 / EntryStair / VantageNode (camera anchor).

Budget: <= 50,000 tris (prompt). Draco left OFF at export; the registry
entry declares draco: true per the prompt.

Run:
  Blender -b -P scripts/blender/hito08_babel_dome.py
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

import bmesh
import bpy

OUT_GLB = out_path('public/models/landmarks/babel-dome.glb')

# ---------------------------------------------------------------- clean scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

# ---------------------------------------------------------------- materials
# Prompt: max 4 — Brass (nerves/balustrades/inlay) / StoneWhite (platform) /
# GlassFrost (dome panes) / SteelRiveted (chains).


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
        m.blend_method = 'BLEND'
    return m


M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
M_STONE = mat('FUR_Mat_StoneWhite', '#D9D4C8', 0.7, 0.0)
M_GLASS = mat('FUR_Mat_GlassFrost', '#D8D8D0', 0.5, 0.0, alpha=0.3)
M_STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.5, 0.85)

# ---------------------------------------------------------------- helpers


def box(name, sx, sy, sz, parent, loc, rot=(0, 0, 0), material=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = (sx, sy, sz)
    o.parent = parent
    o.matrix_parent_inverse = parent.matrix_world.inverted()
    if material is not None:
        o.data.materials.append(material)
    return o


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


def torus(name, major, minor, segs, parent, loc, rot=(0, 0, 0), material=None):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=segs, minor_segments=6, major_radius=major, minor_radius=minor,
        location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.parent = parent
    o.matrix_parent_inverse = parent.matrix_world.inverted()
    if material is not None:
        o.data.materials.append(material)
    return o


def meridian_arc(name, radius, segs, parent, azimuth, z0, material):
    """A dome meridian rib as chord cylinders along a vertical great circle
    (stylized art-deco faceting). azimuth = rotation of the arc plane."""
    pts = []
    for i in range(segs + 1):
        ang = math.pi * i / segs  # 0..180 deg from +Z pole down to -Z pole
        x = radius * math.sin(ang)
        z = z0 + radius * math.cos(ang)
        pts.append((x * math.cos(azimuth), x * math.sin(azimuth), z))
    holder = bpy.data.objects.new(name, None)
    holder.empty_display_size = 0.1
    scene.collection.objects.link(holder)
    holder.parent = parent
    for i in range(segs):
        a, b = pts[i], pts[i + 1]
        mx, my, mz = ((a[k] + b[k]) / 2 for k in range(3))
        d = math.dist(a, b)
        # Cylinder default axis +Z; orient from a to b.
        dz, dx = b[2] - a[2], b[0] - a[0]
        dy = b[1] - a[1]
        rot_y = math.acos(max(-1, min(1, dz / d)))
        rot_z = math.atan2(dy, dx)
        cyl(f'{name}_Seg_{i:02d}', 0.18, d, 6, holder, (mx, my, mz),
            rot=(0, rot_y, rot_z), material=material)
    return holder


# ---------------------------------------------------------------- root
ROOT = bpy.data.objects.new('FUR_HITO_08_BabelDome', None)
ROOT.empty_display_size = 1.0
scene.collection.objects.link(ROOT)

# ---------------------------------------------------------------- PlatformRing
# Ø100 x 2 m circular platform: clear stone floor + brass clock-face radial
# inlay + balustraded edge (1.1 m, bronze).
platform_holder = bpy.data.objects.new('PlatformRing', None)
platform_holder.empty_display_size = 0.5
scene.collection.objects.link(platform_holder)
platform_holder.parent = ROOT
cyl('PlatformSlab', 50, 2, 64, platform_holder, (0, 0, 1), material=M_STONE)
# 10 radial brass inlay strips (10-hour clock pattern).
for k in range(10):
    ang = k * math.pi / 5
    box(f'PlatformInlay_{k:02d}', 0.3, 46, 0.06, platform_holder,
        (math.sin(ang) * 23, math.cos(ang) * 23, 2.03),
        rot=(0, 0, -ang), material=M_BRASS)
torus('PlatformInlayRing', 8, 0.12, 48, platform_holder, (0, 0, 2.03),
      (math.pi / 2, 0, 0), M_BRASS)
# Balustrade: 48 posts + top rail ring.
for k in range(48):
    ang = k * math.pi / 24
    cyl(f'BalustradePost_{k:02d}', 0.09, 1.1, 6, platform_holder,
        (math.sin(ang) * 49.3, math.cos(ang) * 49.3, 2.55), material=M_BRASS)
torus('BalustradeRail', 49.3, 0.09, 64, platform_holder, (0, 0, 3.1),
      (math.pi / 2, 0, 0), M_BRASS)

# ---------------------------------------------------------------- DomeShell
# Half-sphere Ø90 x 45 (r45, base at z 2) of frosted-glass panes; 16 brass
# meridian ribs + 3 horizontal reinforcement rings.
dome_holder = bpy.data.objects.new('DomeShell', None)
dome_holder.empty_display_size = 0.5
scene.collection.objects.link(dome_holder)
dome_holder.parent = ROOT
bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=12, radius=45,
                                     location=(0, 0, 2))
dome = bpy.context.active_object
dome.name = 'DomeGlass'
bm = bmesh.new()
bm.from_mesh(dome.data)
for v in bm.verts:
    if v.co.z < 0.5:
        v.select_set(True)
for f in bm.faces:
    if all(v.select for v in f.verts):
        f.select_set(True)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.select], context='FACES_ONLY')
bm.to_mesh(dome.data)
bm.free()
dome.parent = dome_holder
dome.matrix_parent_inverse = dome_holder.matrix_world.inverted()
dome.data.materials.append(M_GLASS)
# 16 meridian ribs.
for k in range(16):
    meridian_arc(f'DomeRib_{k:02d}', 45.0, 6, dome_holder, k * math.pi / 8, 2, M_BRASS)
# 3 horizontal reinforcement rings.
for k, (rr, zz) in enumerate(((12.0, 43.2), (28.0, 36.9), (40.5, 23.2))):
    torus(f'DomeBand_{k:02d}', rr, 0.2, 48, dome_holder, (0, 0, zz),
          (math.pi / 2, 0, 0), M_BRASS)

# ---------------------------------------------------------------- LanternApex
# Top lantern Ø10 x 8 + brass ring + 6 m spire (the storm ray enters here).
lantern_holder = bpy.data.objects.new('LanternApex', None)
lantern_holder.empty_display_size = 0.3
scene.collection.objects.link(lantern_holder)
lantern_holder.parent = ROOT
lantern_holder.location = (0, 0, 47)
cyl('LanternBody', 5, 8, 16, lantern_holder, (0, 0, 4), material=M_GLASS)
cyl('LanternBaseRing', 5.3, 0.5, 16, lantern_holder, (0, 0, 0.25), material=M_BRASS)
cyl('LanternTopRing', 5.3, 0.5, 16, lantern_holder, (0, 0, 7.75), material=M_BRASS)
bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.8, radius2=0.05, depth=6,
                                location=(0, 0, 11))
spire = bpy.context.active_object
spire.name = 'LanternSpire'
spire.parent = lantern_holder
spire.matrix_parent_inverse = lantern_holder.matrix_world.inverted()
spire.data.materials.append(M_BRASS)

# ---------------------------------------------------------------- SuspensionChains
# 16 steel chains from the dome cornice ring down-and-out to the platform
# edge (slight slant), each its own node Chain_01..16.
for k in range(16):
    ang = k * math.pi / 8
    holder = bpy.data.objects.new(f'Chain_{k + 1:02d}', None)
    holder.empty_display_size = 0.1
    scene.collection.objects.link(holder)
    holder.parent = ROOT
    holder.location = (math.sin(ang) * 45, math.cos(ang) * 45, 2)
    x1, y1, z1 = 0, 0, 40  # local: up toward the cornice ring (r 40.5, z 23..42)
    x2, y2, z2 = (math.sin(ang) * 4.3, math.cos(ang) * 4.3, 0)  # out to r 49.3
    d = math.dist((x1, y1, z1), (x2, y2, z2))
    dx, dy, dz = x2 - x1, y2 - y1, z2 - z1
    rot_y = math.acos(max(-1, min(1, dz / d)))
    rot_z = math.atan2(dy, dx)
    cyl(f'ChainRun_{k + 1:02d}', 0.05, d, 5, holder,
        ((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2), rot=(0, rot_y, rot_z),
        material=M_STEEL)

# ---------------------------------------------------------------- EntryStair
# Ceremonial access stair (8 x 5, 6 steps) at the glTF +Z edge (Blender -Y
# face — the side the obelisk elevator arrives from) + brass portal frame.
stair_holder = bpy.data.objects.new('EntryStair', None)
stair_holder.empty_display_size = 0.3
scene.collection.objects.link(stair_holder)
stair_holder.parent = ROOT
stair_holder.location = (0, -48.5, 0)
for s in range(6):
    box(f'EntryStep_{s:02d}', 8, 0.8, 0.33, stair_holder,
        (0, s * 0.8, 2 - s * 0.33 + 0.165), material=M_STONE)
box('EntryPortal_Left', 0.5, 0.6, 6, stair_holder, (-4.2, 0.3, 5), material=M_BRASS)
box('EntryPortal_Right', 0.5, 0.6, 6, stair_holder, (4.2, 0.3, 5), material=M_BRASS)
box('EntryPortal_Top', 8.9, 0.6, 0.5, stair_holder, (0, 0.3, 7.75), material=M_BRASS)

# ---------------------------------------------------------------- VantageNode
# Cinematic-camera anchor: semi-spherical lookout embedded in the cornice
# (one of 4; only this one needs a node).
vantage = bpy.data.objects.new('VantageNode', None)
vantage.empty_display_size = 0.3
scene.collection.objects.link(vantage)
vantage.parent = ROOT
vantage.location = (31.8, 31.8, 33)
torus('VantagePort', 3, 0.2, 20, ROOT, (31.8, 31.8, 33), (0, 1.2, 0.785), M_BRASS)

# ---------------------------------------------------------------- export
bpy.context.view_layer.update()
bpy.ops.object.select_all(action='DESELECT')


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


for o in walk(ROOT):
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=OUT_GLB,
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_draco_mesh_compression_enable=False,
    export_cameras=False,
    export_lights=False,
)
print('HITO-08 babel-dome exported OK')

meshes = [o for o in walk(ROOT) if o.type == 'MESH']
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
print(f'BabelDome tris (pre-export): {tris}')
