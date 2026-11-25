"""PROP-N8-01 — Anillo pasarela de servicio (prop.n8.ring-walkway).

Builds the arena perimeter SERVICE ring per
docs/blender/props/PROP-N8-01-anillo-pasarela.md and exports
public/models/props/n8-ring-walkway.glb. Annular walkway Ø24 m outer /
18 m inner (3 m band), 0.5 m thick; origin at the RING CENTER with Z as
the spin axis (glTF Y-up keeps it the engine spin axis). Pendulum +
regulator socket empties mark the mount points.

NOTE (documented deviation, E16 part 3 / issue #17): the boss's OWN rings
(a..d, radii 6-9/13-16/20-23/27-30) are the ENM-05 assets; THIS prop is the
outer SERVICE ring where the perimeter pendulums hang — mounted OUTSIDE
ring D (radius >= 31) in the arena, not at the prompt's Ø24-over-nothing
position (the prompt predates the ENM-05 §6 geometry reconciliation).

Budget: <= 8,000 tris (prompt). Draco ON at the registry.

Run:
  Blender -b -P scripts/blender/prop22_n8_ring_walkway.py            # build + export
  Blender -b -P scripts/blender/prop22_n8_ring_walkway.py -- --silhouette out.png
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
import bmesh

OUT_GLB = out_path('public/models/props/n8-ring-walkway.glb')

R_IN = 9.0
R_OUT = 12.0
DECK_TOP = 0.5  # thickness 0.5, deck top at +0.5, origin at ring center.

# ---------------------------------------------------------------- clean scene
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


# Prompt: max 3 — SteelRiveted (deck) / IronCast (sockets) / Brass (marks).
M_RIVETED = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.5, 0.8)
M_IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.6, 0.7)
M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)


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


def empty(name, parent, loc=(0, 0, 0), size=0.2):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = size
    scene.collection.objects.link(e)
    e.location = loc
    if parent:
        e.parent = parent
        e.matrix_parent_inverse = parent.matrix_world.inverted()
    return e


ROOT = empty('FUR_N8_01_RingWalkway', None, size=0.5)

# ---------------------------------------------------------------- RingDeck
# Annular deck built with a bmesh ring of quads (two caps + side walls).
def build_deck():
    mesh = bpy.data.meshes.new('RingDeck')
    bm = bmesh.new()
    segs = 96
    z_hi, z_lo = DECK_TOP, 0.0
    outer_hi, inner_hi, outer_lo, inner_lo = [], [], [], []
    for i in range(segs):
        a = 2 * math.pi * i / segs
        c, s = math.cos(a), math.sin(a)
        outer_hi.append(bm.verts.new((c * R_OUT, s * R_OUT, z_hi)))
        inner_hi.append(bm.verts.new((c * R_IN, s * R_IN, z_hi)))
        outer_lo.append(bm.verts.new((c * R_OUT, s * R_OUT, z_lo)))
        inner_lo.append(bm.verts.new((c * R_IN, s * R_IN, z_lo)))
    bm.verts.ensure_lookup_table()
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((outer_hi[i], outer_hi[j], inner_hi[j], inner_hi[i]))   # top
        bm.faces.new((inner_lo[i], inner_lo[j], outer_lo[j], outer_lo[i]))   # bottom
        bm.faces.new((outer_lo[i], outer_lo[j], outer_hi[j], outer_hi[i]))   # outer wall
        bm.faces.new((inner_hi[i], inner_hi[j], inner_lo[j], inner_lo[i]))   # inner wall
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new('RingDeck', mesh)
    scene.collection.objects.link(obj)
    obj.parent = ROOT
    obj.data.materials.append(M_RIVETED)
    return obj


build_deck()
# Ribbed joint plate every 30 deg (brass position marks).
for i in range(12):
    a = 2 * math.pi * i / 12
    r_mid = (R_IN + R_OUT) / 2
    cyl(f'DeckJoint_{i + 1:02d}', 0.06, R_OUT - R_IN - 0.4, 6, ROOT,
        (math.cos(a) * r_mid, math.sin(a) * r_mid, DECK_TOP - 0.015),
        rot=(0, math.pi / 2, a), material=M_BRASS)

# ---------------------------------------------------------------- Railings
# Both edges: iron posts every ~1.5 m + top rails (KIT-08 style).
for edge_r, tag in ((R_IN + 0.15, 'In'), (R_OUT - 0.15, 'Out')):
    n = 36
    for i in range(n):
        a = 2 * math.pi * i / n
        cyl(f'RailPost_{tag}_{i + 1:02d}', 0.035, 0.9, 6, ROOT,
            (math.cos(a) * edge_r, math.sin(a) * edge_r, DECK_TOP + 0.45),
            material=M_IRON)
    torus(f'RailTop_{tag}', edge_r, 0.04, 72, ROOT, (0, 0, DECK_TOP + 0.9),
          material=M_IRON)

# ---------------------------------------------------------------- SupportSpokes
# 8 radial supports outward with bearings.
for i in range(8):
    a = 2 * math.pi * i / 8
    cyl(f'SupportSpoke_{i + 1:02d}', 0.09, 1.2, 8, ROOT,
        (math.cos(a) * (R_OUT + 0.6), math.sin(a) * (R_OUT + 0.6), DECK_TOP - 0.25),
        rot=(0, math.pi / 2, a), material=M_IRON)
    cyl(f'SpokeBearing_{i + 1:02d}', 0.16, 0.2, 10, ROOT,
        (math.cos(a) * (R_OUT + 1.2), math.sin(a) * (R_OUT + 1.2), DECK_TOP - 0.25),
        material=M_BRASS)

# ---------------------------------------------------------------- PendulumSockets
# 4 pivot plates Ø1.5 at 0/90/180/270 deg — PendulumSocket_01..04 empties.
for i in range(4):
    a = math.radians(90 * i)
    holder = empty(f'PendulumSocket_{i + 1:02d}', ROOT,
                   (math.cos(a) * R_OUT, math.sin(a) * R_OUT, DECK_TOP))
    cyl(f'PendulumPlate_{i + 1:02d}', 0.75, 0.12, 18, holder, (0, 0, 0.06),
        material=M_IRON)
    cyl(f'PendulumPivotStud_{i + 1:02d}', 0.1, 0.3, 10, holder, (0, 0, 0.25),
        material=M_BRASS)

# ---------------------------------------------------------------- RegulatorSockets
# 4 recessed pedestals Ø1.2 (PROP-N8-03 mounts here) — RegulatorSocket empties.
for i in range(4):
    a = math.radians(90 * i + 45)
    holder = empty(f'RegulatorSocket_{i + 1:02d}', ROOT,
                   (math.cos(a) * R_OUT, math.sin(a) * R_OUT, DECK_TOP))
    cyl(f'RegulatorRecess_{i + 1:02d}', 0.6, 0.1, 18, holder, (0, 0, 0.05),
        material=M_IRON)

# ---------------------------------------------------------------- MaintenanceRail
# Recessed 30 deg maintenance rail arc (inner side).
rail = empty('MaintenanceRail', ROOT)
arc = torus('RailArc', R_IN + 0.35, 0.05, 12, rail,
            (math.cos(math.radians(15)) * 0, 0, DECK_TOP - 0.02), material=M_BRASS)
arc.rotation_euler = (math.pi / 2, 0, 0)

# ---------------------------------------------------------------- export
bpy.context.view_layer.update()
bpy.ops.object.select_all(action='DESELECT')


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


for o in walk(ROOT):
    o.select_set(True)

if '--silhouette' in sys.argv:
    out_png = sys.argv[sys.argv.index('--silhouette') + 1]
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'FLAT'
    scene.display.shading.color_type = 'SINGLE'
    scene.display.shading.single_color = (0, 0, 0)
    scene.display.shading.background_type = 'WORLD'
    scene.render.resolution_x = 960
    scene.render.resolution_y = 960
    scene.render.filepath = out_png
    scene.world = bpy.data.worlds.new('SilWhite')
    scene.world.color = (1, 1, 1)
    cam_data = bpy.data.cameras.new('SilCam')
    cam = bpy.data.objects.new('SilCam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (16, -16, 10)
    cam_data.lens = 35
    target = bpy.data.objects.new('SilTarget', None)
    target.location = (0, 0, 0)
    scene.collection.objects.link(target)
    con = cam.constraints.new(type='TRACK_TO')
    con.target = target
    scene.camera = cam
    bpy.ops.render.render(write_still=True)
    print(f'silhouette rendered to {out_png}')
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
    print('PROP-N8-01 exported OK')

meshes = [o for o in walk(ROOT) if o.type == 'MESH']
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
print(f'RingWalkway tris (pre-export): {tris}')
print('Anchors: PendulumSocket_01..04 · RegulatorSocket_01..04')
