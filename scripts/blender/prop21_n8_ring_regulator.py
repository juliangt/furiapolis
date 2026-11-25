"""PROP-N8-03 — Regulador de anillo (prop.n8.ring-regulator).

Builds the boss Phase-1 ring regulator (frequency receiver) per
docs/blender/props/PROP-N8-03-regulador-anillo.md and exports
public/models/props/n8-ring-regulator.glb. Origin at the center of the
base; 3.0 m tall, Ø1.0 m max. `InjectionNode` marks the injection point in
front of the dial; `BellowsSqueeze` / `DialNeedle` / `CrownGlow` are the
animatable nodes the engine drives on sync.

Budget: <= 6,000 tris (prompt). Draco ON at the registry (prompt export
rule).

Run:
  Blender -b -P scripts/blender/prop21_n8_ring_regulator.py            # build + export
  Blender -b -P scripts/blender/prop21_n8_ring_regulator.py -- --silhouette out.png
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

OUT_GLB = out_path('public/models/props/n8-ring-regulator.glb')

# ---------------------------------------------------------------- clean scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0


def mat(name, hexcol, rough, metal, emissive=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if 'Emission Strength' in bsdf.inputs and 'Emission Color' in bsdf.inputs:
        bsdf.inputs['Emission Color'].default_value = c
        bsdf.inputs['Emission Strength'].default_value = emissive
    return m


# Prompt: max 3 — Brass (bellows/dial/crown) / IronCast (column) /
# GlowAmber (emissive 0, lit on sync).
M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
M_IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.6, 0.7)
M_GLOW = mat('FUR_Mat_GlowAmber', '#E8A33D', 0.4, 0.2, emissive=0.0)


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


def empty(name, parent, loc=(0, 0, 0), size=0.15):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = size
    scene.collection.objects.link(e)
    e.location = loc
    if parent:
        e.parent = parent
        e.matrix_parent_inverse = parent.matrix_world.inverted()
    return e


# ---------------------------------------------------------------- root
ROOT = empty('FUR_N8_03_RingRegulator', None, size=0.4)

# ---------------------------------------------------------------- BaseSleeve
# Pedestal Ø1 m with mounting flange + bolts.
BASE = empty('BaseSleeve', ROOT)
cyl('BasePedestal', 0.5, 0.35, 20, BASE, (0, 0, 0.175), material=M_IRON)
cyl('BaseFlange', 0.55, 0.08, 20, BASE, (0, 0, 0.04), material=M_IRON)
for i in range(6):
    a = 2 * math.pi * i / 6
    cyl(f'BaseBolt_{i + 1:02d}', 0.035, 0.1, 6, BASE,
        (math.cos(a) * 0.48, math.sin(a) * 0.48, 0.38), material=M_BRASS)

# ---------------------------------------------------------------- Bellows
# Brass bellows (5 folds), node `BellowsSqueeze` — the engine contracts it
# on sync. Sits y 0.35..0.95.
BELLOWS = empty('BellowsSqueeze', ROOT, (0, 0, 0.35))
for k in range(5):
    rr = 0.30 if k % 2 == 0 else 0.24
    torus(f'BellowsFold_{k + 1:02d}', rr, 0.05, 16, BELLOWS, (0, 0, 0.08 + k * 0.12),
          rot=(math.pi / 2, 0, 0), material=M_BRASS)
cyl('BellowsCore', 0.22, 0.6, 12, BELLOWS, (0, 0, 0.3), material=M_BRASS)

# ---------------------------------------------------------------- ValveColumn
# Column with 3 valve rings, each 6 radial mini-valves Ø0.08.
COL = empty('ValveColumn', ROOT)
cyl('ColumnShaft', 0.18, 1.9, 12, COL, (0, 0, 1.9), material=M_IRON)
for ring in range(3):
    z = 1.25 + ring * 0.55
    ring_h = empty(f'ValveRing_{ring + 1:02d}', COL, (0, 0, z))
    torus(f'ValveBand_{ring + 1:02d}', 0.28, 0.03, 18, ring_h, (0, 0, 0), material=M_IRON)
    for v in range(6):
        a = 2 * math.pi * v / 6
        cyl(f'Valve_{ring + 1:02d}_{v + 1:02d}', 0.04, 0.12, 6, ring_h,
            (math.cos(a) * 0.3, math.sin(a) * 0.3, 0), rot=(math.pi / 2, 0, a),
            material=M_BRASS)

# ---------------------------------------------------------------- SyncDial
# Front dial Ø0.6 m at z 2.4 with DEFASE scale + green zone relief;
# `DialNeedle` pivots at the dial center.
DIAL = empty('SyncDial', ROOT, (0, 0, 2.4))
dial_face = cyl('DialFace', 0.3, 0.05, 24, DIAL, (0.35, 0, 0), rot=(math.pi / 2, 0, 0),
                material=M_BRASS)
torus('DialBezel', 0.31, 0.02, 24, DIAL, (0.375, 0, 0), rot=(math.pi / 2, 0, 0),
      material=M_BRASS)
# Green-zone relief arc (top of the dial, static).
for i in range(5):
    a = math.radians(-30 + i * 15)
    cyl(f'DialGreenZone_{i + 1:02d}', 0.025, 0.02, 6, DIAL,
        (0.385, math.sin(a) * 0.2, math.cos(a) * 0.2),
        rot=(math.pi / 2, 0, -a), material=M_GLOW)
NEEDLE = empty('DialNeedle', DIAL, (0.35, 0, 0))
cyl('NeedleBlade', 0.012, 0.24, 6, NEEDLE, (0.04, 0, 0), rot=(0, math.radians(90), 0),
    material=M_IRON)

# ---------------------------------------------------------------- CrownNode
# Top crown with glow sphere Ø0.2 (emissive 0 by default; the engine lights
# it on sync).
CROWN = empty('CrownGlow', ROOT, (0, 0, 2.95))
cyl('CrownCollar', 0.16, 0.1, 12, CROWN, (0, 0, 0.02), material=M_BRASS)
bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.1,
                                     location=(0, 0, 0.16))
sphere = bpy.context.active_object
sphere.name = 'CrownSphere'
sphere.parent = CROWN
sphere.matrix_parent_inverse = CROWN.matrix_world.inverted()
sphere.data.materials.append(M_GLOW)

# ---------------------------------------------------------------- InjectionNode
# Empty in front of the dial (the injection point).
empty('InjectionNode', ROOT, (0.55, 0, 2.4))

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
    cam.location = (3, -3, 2)
    cam_data.lens = 35
    target = bpy.data.objects.new('SilTarget', None)
    target.location = (0, 0, 1.5)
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
    print('PROP-N8-03 exported OK')

meshes = [o for o in walk(ROOT) if o.type == 'MESH']
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
print(f'RingRegulator tris (pre-export): {tris}')
print('Anchors: BellowsSqueeze · DialNeedle · CrownGlow · InjectionNode')
