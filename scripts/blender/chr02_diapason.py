"""CHR-02 — Diapasón Cronométrico (tool.diapason).

Builds Kael's forearm tool per docs/blender/personajes/CHR-02-diapason.md and
exports public/models/chars/diapason.glb (Draco level 7).

Procedural production, same headless route as chr01_kael.py:
  - monumental-watchmaker instrument (brass body, leather+steel bracelet,
    amber slot crystals, copper coil) assembled from primitives;
  - exact node names from the prompt: Bracelet, Body, SlotIndicators
    (children IndicatorSlot0/1/2), ActiveSlotFlag, TuningBars, CoilWrap,
    VibrationDiaphragm, GlowNode; single root FUR_CHR_02_Diapason;
  - asset +Y points toward the hand (TuningBars forward), origin at the
    bracelet center — mounts on Kael's ForkMount (internal radius 0.055 m)
    with no manual adjustment.

Run:
  Blender -b -P scripts/blender/chr02_diapason.py              # build + export
  Blender -b -P scripts/blender/chr02_diapason.py -- --preview out.png
                                                               # styled render
"""

import sys as _sys, os as _os
try:
    _path_dir = _os.path.dirname(_os.path.abspath(__file__))
except NameError:  # exec()ed in-process by another script (no __file__)
    _path_dir = _os.path.dirname(_os.path.abspath(_sys.argv[-1]))
if _path_dir not in _sys.path:
    _sys.path.insert(0, _path_dir)
from paths import out_path
import sys

import bpy

OUT_GLB = out_path('public/models/chars/diapason.glb')

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW_OUT = None
if '--preview' in argv:
    PREVIEW_OUT = argv[argv.index('--preview') + 1]

# ---------------------------------------------------------------- clean scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

# ---------------------------------------------------------------- materials
def mat(name, hexcol, rough, metal, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if alpha < 1.0:
        bsdf.inputs['Alpha'].default_value = alpha
        m.blend_method = 'BLEND'
    return m

M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.3, 0.9)
M_STEEL = mat('FUR_Mat_SteelPolished', '#8A9096', 0.15, 1.0)
M_COPPER = mat('FUR_Mat_CopperWire', '#8A5A32', 0.4, 0.85)
# Slot crystals: neutral translucent base — the engine assigns the band color
# (prompt CHR-02, materials section).
M_CRYSTAL = mat('FUR_Mat_SlotCrystal', '#D9D4C8', 0.1, 0.0, alpha=0.55)
M_LEATHER = mat('FUR_Mat_LeatherDark', '#3E2F23', 0.65, 0.0)

# ---------------------------------------------------------------- helpers
def box(name, sx, sy, sz, loc, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob


def cyl(name, r, depth, loc, material, rot=(0, 0, 0), verts=16, smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth,
                                        location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    if smooth:
        bpy.ops.object.shade_smooth()
    ob.data.materials.append(material)
    return ob


def torus(name, major, minor, loc, material, rot=(0, 0, 0),
          major_segments=16, minor_segments=8):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor,
                                     major_segments=major_segments,
                                     minor_segments=minor_segments,
                                     location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    bpy.ops.object.shade_smooth()
    ob.data.materials.append(material)
    return ob


def sphere(name, r, loc, material, segments=12, ring_count=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=ring_count,
                                         radius=r, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    bpy.ops.object.shade_smooth()
    ob.data.materials.append(material)
    return ob


def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.02
    e.empty_display_type = 'PLAIN_AXES'
    e.location = loc
    scene.collection.objects.link(e)
    if parent:
        e.parent = parent
        e.matrix_parent_inverse = parent.matrix_world.inverted()
    return e

# Tool local frame: origin at bracelet center, wrist axis = +Y (+Y points to
# the hand), +Z = out of the forearm (toward the viewer / face side).
BRACELET_R = 0.062          # outer radius (internal 0.055 fits the forearm)
BRACELET_W = 0.08           # width along Y
BODY_Y = 0.02               # body center along Y (spans -0.07..0.11)
BODY_Z = BRACELET_R + 0.03  # body sits on top of the bracelet (h 0.06)

# ---------------------------------------------------------------- Bracelet
bracelet_root = empty('Bracelet')
band = cyl('BraceletBand', BRACELET_R, BRACELET_W, (0, 0, 0), M_LEATHER,
           rot=(1.5708, 0, 0), verts=24)
buckle = box('BraceletBuckle', 0.045, 0.02, 0.02, (0, -BRACELET_W / 2, BRACELET_R + 0.008), M_BRASS)
# 3 crossing straps (thin full cylinders slightly over the band radius)
for i, y in enumerate((-0.024, 0.0, 0.024)):
    s = cyl(f'BraceletStrap_{i}', BRACELET_R + 0.0035, 0.014, (0, y, 0), M_BRASS,
            rot=(1.5708, 0, 0), verts=24)
    s.parent = bracelet_root
band.parent = bracelet_root
buckle.parent = bracelet_root

# ---------------------------------------------------------------- Body
body_root = empty('Body')
body = box('BodyCore', 0.09, 0.18, 0.06, (0, BODY_Y, BODY_Z), M_BRASS)
# chamfered top edges via a slim beveled plate look: a thin darker seam
seam = box('BodySeam', 0.092, 0.182, 0.004, (0, BODY_Y, BODY_Z - 0.028), M_STEEL)
# corner rivets Ø0.008
for sx in (-1, 1):
    for sy in (-1, 1):
        riv = cyl(f'BodyRivet_{sx}_{sy}', 0.004, 0.008,
                  (sx * 0.038, BODY_Y + sy * 0.082, BODY_Z + 0.022), M_STEEL,
                  verts=8)
        riv.parent = body_root
body.parent = body_root
seam.parent = body_root

# ---------------------------------------------------------- SlotIndicators
# 3 windows (0.03 x 0.02) in a row along Y on the body top; each is its own
# node (IndicatorSlotN) so the engine can rotate it toward the active slot.
slot_root = empty('SlotIndicators', parent=body_root)
for i in range(3):
    y = BODY_Y + (i - 1) * 0.048
    pivot = empty(f'IndicatorSlot{i}', loc=(0, y, BODY_Z + 0.03), parent=slot_root)
    frame = box(f'IndicatorFrame_{i}', 0.034, 0.024, 0.006, (0, 0, 0), M_STEEL)
    crystal = box(f'IndicatorCrystal_{i}', 0.026, 0.018, 0.004, (0, 0, 0.004), M_CRYSTAL)
    for part in (frame, crystal):
        part.parent = pivot

# ActiveSlotFlag: brass pointer that the engine rotates 45 deg when a slot is
# active (prompt CHR-02: "nodo ActiveSlotFlag que rota 45°").
flag_pivot = empty('ActiveSlotFlag', loc=(0, BODY_Y, BODY_Z + 0.038), parent=slot_root)
flag = box('ActiveSlotFlagMesh', 0.006, 0.034, 0.004, (0, 0.014, 0.002), M_BRASS)
flag.parent = flag_pivot

# ---------------------------------------------------------------- TuningBars
bars_root = empty('TuningBars', parent=body_root)
BAR_Y0 = BODY_Y + 0.09  # bars emerge from the body's +Y face
for sx, tag in ((-1, 'L'), (1, 'R')):
    bar = box(f'TuningBar_{tag}', 0.012, 0.22, 0.02,
              (sx * 0.015, BAR_Y0 + 0.11, BODY_Z), M_STEEL)
    tip = sphere(f'TuningBarWeight_{tag}', 0.01,
                 (sx * 0.015, BAR_Y0 + 0.22, BODY_Z), M_STEEL)
    bar.parent = bars_root
    tip.parent = bars_root

# ---------------------------------------------------------------- CoilWrap
coil_root = empty('CoilWrap', parent=body_root)
for i in range(8):  # 8 visible turns around both bars at their base
    t = torus(f'CoilTurn_{i}', 0.046, 0.0055,
              (0, BAR_Y0 + 0.006 + i * 0.0065, BODY_Z), M_COPPER,
              rot=(1.5708, 0, 0), major_segments=16, minor_segments=8)
    t.parent = coil_root

# ------------------------------------------------------ VibrationDiaphragm
# Perforated brass plate Ø0.06 on the body's front face (+Z).
diaph_root = empty('VibrationDiaphragm', loc=(0, BODY_Y - 0.045, BODY_Z + 0.03),
                   parent=body_root)
plate = cyl('DiaphragmPlate', 0.03, 0.006, (0, 0, 0), M_BRASS, verts=24)
plate.parent = diaph_root
# radial hole pattern faked cheaply with dark inset studs (read as perforation)
for k in range(8):
    a = k * (3.14159 / 4)
    hole = cyl(f'DiaphragmHole_{k}', 0.0035, 0.004,
               (0.018 * __import__('math').cos(a), 0.018 * __import__('math').sin(a), 0.003),
               M_LEATHER, verts=6, smooth=False)
    hole.parent = diaph_root
pin = cyl('DiaphragmPin', 0.005, 0.01, (0, 0, 0.004), M_STEEL, verts=8)
pin.parent = diaph_root

# ---------------------------------------------------------------- GlowNode
glow = empty('GlowNode', loc=(0, BAR_Y0 + 0.22, BODY_Z), parent=body_root)

# ---------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_CHR_02_Diapason', None)
root.empty_display_size = 0.05
scene.collection.objects.link(root)
for node in (bracelet_root, body_root):
    node.parent = root

def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


# ---------------------------------------------------------------- merge pass
# Perf (#46): the runtime drew ~40 rigid meshes per pass (coil turns, rivets,
# straps, diaphragm holes...). Only the animated subtrees need separate
# meshes: each `IndicatorSlot{i}` pivot (frame + crystal) and the
# `ActiveSlotFlag` pointer. Everything else is static relative to the root —
# merge those meshes BY MATERIAL into one mesh per material (glTF splits
# multi-material meshes into primitives per material anyway, so joining
# across materials buys nothing at runtime).
ANIMATED_PREFIXES = ('IndicatorSlot', 'ActiveSlotFlag')


def under_animated(o):
    p = o
    while p is not None:
        if p.name.startswith(ANIMATED_PREFIXES):
            return True
        p = p.parent
    return False


mergeable = [o for o in walk(root) if o.type == 'MESH' and not under_animated(o)]
by_material = {}
for o in mergeable:
    slot = o.data.materials[0].name if o.data.materials else 'default'
    by_material.setdefault(slot, []).append(o)

bpy.ops.object.select_all(action='DESELECT')
for mat_name, objs in sorted(by_material.items()):
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    merged = bpy.context.active_object
    merged.name = f'DiapasonStatic_{mat_name}'
    # Bake the world transform into the mesh and re-parent to the root.
    bpy.ops.object.select_all(action='DESELECT')
    merged.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    merged.parent = root
    print(f'merge pass: {len(objs)} meshes -> 1 ({mat_name})')

bpy.ops.object.select_all(action='DESELECT')

# ---------------------------------------------------------------- export
for o in walk(root):
    o.select_set(True)

if PREVIEW_OUT:
    import math
    # Styled composite preview: showcase render with slot 1 active (middle
    # window flush, others yawed 60 deg; flag rotated 45 deg) — mirrors what
    # the runtime mounting component does (DiapasonTool.tsx).
    for i in range(3):
        node = bpy.data.objects[f'IndicatorSlot{i}']
        node.rotation_euler = (0, 0, 0 if i == 1 else math.radians(60))
    bpy.data.objects['ActiveSlotFlag'].rotation_euler = (0, 0, math.radians(45))
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = 960
    scene.render.resolution_y = 720
    scene.render.filepath = PREVIEW_OUT
    world = bpy.data.worlds.new('PrevWorld')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.9, 0.89, 0.86, 1)
    scene.world = world
    sun_data = bpy.data.lights.new('PrevSun', type='SUN')
    sun_data.energy = 3.0
    sun = bpy.data.objects.new('PrevSun', sun_data)
    sun.rotation_euler = (0.8, 0.2, 0.6)
    scene.collection.objects.link(sun)
    cam_data = bpy.data.cameras.new('PrevCam')
    cam = bpy.data.objects.new('PrevCam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (0.28, -0.38, 0.22)
    cam_data.lens = 50
    target = bpy.data.objects.new('PrevTarget', None)
    target.location = (0, 0.05, 0.08)
    scene.collection.objects.link(target)
    con = cam.constraints.new(type='TRACK_TO')
    con.target = target
    scene.camera = cam
    bpy.ops.render.render(write_still=True)
    print(f'preview rendered to {PREVIEW_OUT}')
else:
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=7,
        export_cameras=False,
        export_lights=False,
    )
    print('CHR-02 exported OK')

# report tri count of the source meshes
tris = 0
for o in walk(root):
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'Diapason tris (pre-export): {tris}')
