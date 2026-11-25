"""KIT-07 — Verdigris copper dome (kit.dome-copper).

Builds the 6x6x6.5 m porteño dome per docs/blender/kit/KIT-07-cupula-cobre.md
and exports public/models/kit/dome-copper.glb (Draco level 7).
Run: Blender -b -P scripts/blender/kit07_dome_copper.py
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


VERDIGRIS = mat('FUR_Mat_CopperVerdigris', '#4E8A6A', 0.55, 0.6)
COPPER_DARK = mat('FUR_Mat_CopperDark', '#3E7A5E', 0.6, 0.6)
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


def cyl(name, radius, height, loc, material, verts=12):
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

# --------------------------------------------- Drum: 6x6x1.2, 4 arch windows
drum_members = [box('Drum_Core', 6.0, 6.0, 1.2, (0, 0, 0.6), VERDIGRIS)]
# Windows 1.0 x 1.5 (rect 0..1.2 + arched top 1.2..1.45), one per face.
# Radial axis: X for E/W faces, Y for N/S faces. Frame proud 0.12 at r=2.985,
# glass recessed at r=2.95. Everything stays within the cornice footprint.
for face, (ax, sign) in enumerate((('x', 1), ('x', -1), ('y', 1), ('y', -1))):
    tag = 'ESWN'[face]
    r_f, r_g = sign * 2.985, sign * 2.95
    if ax == 'x':  # frame thickness along X
        frame = box(f'Drum_Window_{tag}_Frame', 0.14, 1.2, 1.45,
                    (r_f, 0.0, 0.725), COPPER_DARK)
        glass = box(f'Drum_Window_{tag}_Glass', 0.08, 1.0, 1.2,
                    (r_g, 0.0, 0.6), GLASS)
        arch = box(f'Drum_Window_{tag}_Arch', 0.08, 1.0, 0.25,
                   (r_g, 0.0, 1.325), GLASS)
    else:
        frame = box(f'Drum_Window_{tag}_Frame', 1.2, 0.14, 1.45,
                    (0.0, r_f, 0.725), COPPER_DARK)
        glass = box(f'Drum_Window_{tag}_Glass', 1.0, 0.08, 1.2,
                    (0.0, r_g, 0.6), GLASS)
        arch = box(f'Drum_Window_{tag}_Arch', 1.0, 0.08, 0.25,
                   (0.0, r_g, 1.325), GLASS)
    drum_members += [frame, glass, arch]
parts.append(group('Drum', drum_members))

# ------------------------------------------------- Cornice 6.4x6.4x0.25
# Denticles suggested by alternating proud blocks on the rim.
cor = [box('Cornice_Slab', 6.4, 6.4, 0.25, (0, 0, 1.325), VERDIGRIS)]
for i in range(20):
    ang = 2 * math.pi * i / 20
    # place denticle blocks only near the square rim edges
    u = (i % 5 - 2) * 1.3
    if i < 5:
        x, y, rot = u, 3.2, 0.0
    elif i < 10:
        x, y, rot = u, -3.2, 0.0
    elif i < 15:
        x, y, rot = 3.2, u, 0.0
    else:
        x, y, rot = -3.2, u, 0.0
    cor.append(box(f'Cornice_Denticle_{i + 1:02d}', 0.35, 0.15, 0.12,
                   (x, y, 1.46), COPPER_DARK))
parts.append(group('Cornice', cor))

# --------------------------- DomeShell: pointed hemisphere 5.6 x 3.6 + ribs
# Ellipsoid of revolution, 16 radial segments x 6 rings, pointed (ogive) top.
SEG, RINGS = 16, 6
verts = []
for ri in range(RINGS + 1):
    t = ri / RINGS
    z = 3.6 * t
    # radius profile: full at base, tapering to a point at the top (ogive)
    r = 2.8 * math.sqrt(max(0.0, 1.0 - t ** 2)) * (1.0 - 0.18 * t)
    for si in range(SEG):
        ang = 2 * math.pi * si / SEG
        verts.append((r * math.cos(ang), r * math.sin(ang), 1.2 + z))
faces = []
for ri in range(RINGS):
    base = ri * SEG
    for si in range(SEG):
        j = (si + 1) % SEG
        faces.append((base + si, base + j, base + SEG + j, base + SEG + si))
faces.append(tuple(range((RINGS + 1) * SEG - 1, RINGS * SEG - 1, -1)))
faces.append(tuple(range(RINGS * SEG, (RINGS + 1) * SEG)))
me = bpy.data.meshes.new('DomeShell')
me.from_pydata(verts, [], faces)
shell = bpy.data.objects.new('DomeShell_Shell', me)
scene.collection.objects.link(shell)
shell.data.materials.append(VERDIGRIS)
ribs = []
HALF_W = 0.045  # rib half-width, 9 cm wide radial ribbon
for si in range(SEG):
    ang = 2 * math.pi * si / SEG
    ca, sa = math.cos(ang), math.sin(ang)
    # profile points along the dome curve, offset radially by +/- HALF_W
    pts = []
    for ri in range(RINGS + 1):
        t = ri / RINGS
        r = 2.8 * math.sqrt(max(0.0, 1.0 - t ** 2)) * (1.0 - 0.18 * t)
        z = 1.2 + 3.6 * t
        pts.append(((r + HALF_W) * ca, (r + HALF_W) * sa, z))
        pts.append(((r - HALF_W) * ca, (r - HALF_W) * sa, z))
    # pts[2i] = outer edge, pts[2i+1] = inner edge at level i
    verts = pts
    faces = []
    for ri in range(RINGS):
        o0, i0 = 2 * ri, 2 * ri + 1
        o1, i1 = 2 * (ri + 1), 2 * (ri + 1) + 1
        faces.append((o0, o1, i1, i0))
    # end caps
    faces.append((0, 1, 3, 2))
    n = len(pts)
    faces.append((n - 2, n - 4, n - 3, n - 1))
    name = f'DomeShell_Rib_{si + 1:02d}'
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    ob.data.materials.append(COPPER_DARK)
    ribs.append(ob)
parts.append(group('DomeShell', [shell] + ribs))

# --------------------------------------- Lantern: cyl 1.2 x 1.2, 8 columns
lan = [
    box('Lantern_Base', 1.4, 1.4, 0.15, (0, 0, 4.875), VERDIGRIS),
    cyl('Lantern_Ring_Bottom', 0.62, 0.08, (0, 0, 4.99), BRASS),
    cyl('Lantern_Core', 0.55, 1.0, (0, 0, 5.53), GLASS, verts=16),
    cyl('Lantern_Ring_Top', 0.62, 0.08, (0, 0, 6.07), BRASS),
]
for i in range(8):
    ang = 2 * math.pi * i / 8
    lan.append(cyl(f'Lantern_Column_{i + 1:02d}', 0.05, 1.0,
                   (0.52 * math.cos(ang), 0.52 * math.sin(ang), 5.53), VERDIGRIS, verts=6))
lan.append(box('Lantern_Roof', 1.3, 1.3, 0.12, (0, 0, 6.17), VERDIGRIS))
parts.append(group('Lantern', lan))

# ------------------------------------------- Finial: 0.5 spike + brass ball
fin = [
    cyl('Finial_Spike', 0.05, 0.3, (0, 0, 6.38), VERDIGRIS, verts=6),
]
bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=0.06,
                                     location=(0, 0, 6.57))
sphere = bpy.context.active_object
sphere.name = 'Finial_Ball'
bpy.ops.object.shade_smooth()
sphere.data.materials.append(BRASS)
parts.append(group('Finial', fin + [sphere]))

# ------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_07_DomeCopper', None)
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
    filepath=out_path('public/models/kit/dome-copper.glb'),
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_cameras=False,
    export_lights=False,
)
print('KIT-07 exported OK')
