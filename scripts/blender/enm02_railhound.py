"""ENM-02 — Sabueso de Riel (enemy.railhound).

Builds the rigged railhound enemy per docs/blender/enemigos/ENM-02-sabueso-riel.md
and exports public/models/enemies/railhound.glb (Draco level 7, 6 in-place clips).

Procedural production, same headless route as scripts/blender/enm01_watcher.py:
  - stylized mechanical canine drone (1.6 m long, 0.8 m tall over the rail):
    wedge head with amber circular visor + 2 pincer jaws + fin-antennae,
    ribbed horizontal boiler body with riveted end caps, 3 cooling fins and a
    small siren horn on the back, 4 short ornamental mechanical legs over 2
    rail bogies (the REAL rail contact), signal tail with metal pennant and a
    red tail lantern, work lamp under the head;
  - armature with the exact bone names from the prompt (rigid per-part vertex
    groups, same route/limitations as ENM-01);
  - anchor empties Head_Top / LampFront (frontal work beam) / Rail_Contact
    (base hitch point) parented to bones;
  - 6 NLA actions (idle/run/brake/stalled/divert/alert), all in place — the
    FSM drives translation (no root motion).

Run:
  Blender -b -P scripts/blender/enm02_railhound.py                # build + export
  Blender -b -P scripts/blender/enm02_railhound.py -- --silhouette out.png
                                                                   # silhouette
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

FPS = 24
OUT_GLB = out_path('public/models/enemies/railhound.glb')

# Faces -Y in Blender (the glTF exporter hands it over facing +Z, watcher
# convention). 'left' side of the body sits at world -X.
L = -1
R = 1

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SILHOUETTE_OUT = None
if '--silhouette' in argv:
    SILHOUETTE_OUT = argv[argv.index('--silhouette') + 1]

# ---------------------------------------------------------------- clean scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0
scene.render.fps = FPS

# ---------------------------------------------------------------- materials
# Prompt: max 3 — SteelRiveted / Brass / GlassAmber (the red tail lantern
# rides on GlassAmber's emission to keep the count at 3 — documented use of
# the prompt's "sub-material" allowance).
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

M_STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.35, 0.95)
M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
M_GLASS = mat('FUR_Mat_GlassAmber', '#D8B84A', 0.15, 0.0, emissive=1.5)

# ---------------------------------------------------------------- mesh parts
PARTS = []


def box(name, sx, sy, sz, loc, material, bone, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    PARTS.append((ob, bone))
    return ob


def cyl(name, r, depth, loc, material, bone, rot=(0, 0, 0), verts=12):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth,
                                        location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    PARTS.append((ob, bone))
    return ob


# Body frame (1.6 m long along -Y forward, boiler axis height 0.52; rail top
# at y 0): bogies 0.14 tall, boiler Ø 0.44, head wedge in front, tail back.

# ---------------------------------------------------------------- bogies (steel)
# The REAL rail contacts: two 4-wheel bogies under the frame (gauge 1.435 m
# between inner faces → wheel centers ±0.16 in X keeps the bogies inside a
# standard track). Front bogie under the head, rear under the tail.
for tag, y in (('Front', -0.52), ('Rear', 0.52)):
    box(f'BogieFrame_{tag}', 0.42, 0.5, 0.1, (0, y, 0.19), M_STEEL, f'Bogie{tag}')
    for sx in (L * 0.16, R * 0.16):
        for dy in (-0.16, 0.16):
            cyl(f'Wheel_{tag}_{sx}_{dy}', 0.09, 0.06,
                (sx, y + dy, 0.09), M_STEEL, f'Bogie{tag}', rot=(1.5708, 0, 0), verts=10)

# ---------------------------------------------------------------- boiler body
cyl('Boiler', 0.22, 1.0, (0, 0, 0.52), M_STEEL, 'Body', rot=(1.5708, 0, 0), verts=14)
# Riveted end caps
cyl('CapFront', 0.23, 0.05, (0, -0.52, 0.52), M_STEEL, 'Body', rot=(1.5708, 0, 0), verts=14)
cyl('CapRear', 0.23, 0.05, (0, 0.52, 0.52), M_STEEL, 'Body', rot=(1.5708, 0, 0), verts=14)
# Ribs (3 brass rings)
for i, y in enumerate((-0.22, 0.0, 0.22)):
    cyl(f'Rib_{i + 1}', 0.235, 0.035, (0, y, 0.52), M_BRASS, 'Body', rot=(1.5708, 0, 0), verts=14)
# Cooling fins on the back (3 brass plates)
for i, x in enumerate((-0.07, 0.0, 0.07)):
    box(f'Fin_{i + 1}', 0.02, 0.16, 0.16, (x, 0.05, 0.76), M_BRASS, 'Body')
# Siren horn (small brass cone → cylinder pair)
cyl('SirenBase', 0.045, 0.06, (0.06, -0.1, 0.74), M_BRASS, 'Body', rot=(0.9, 0, 0), verts=10)
cyl('SirenBell', 0.07, 0.08, (0.06, -0.16, 0.80), M_BRASS, 'Body', rot=(0.9, 0, 0), verts=10)

# ---------------------------------------------------------------- head (brass)
# Wedge head with circular amber visor, 2 pincer jaws, fin-antennae.
box('HeadWedge', 0.34, 0.42, 0.26, (0, -0.72, 0.60), M_BRASS, 'Head', rot=(0.18, 0, 0))
cyl('VisorRing', 0.085, 0.03, (0, -0.90, 0.66), M_BRASS, 'Head', rot=(1.5708, 0, 0), verts=16)
cyl('VisorLens', 0.065, 0.025, (0, -0.915, 0.66), M_GLASS, 'Head', rot=(1.5708, 0, 0), verts=16)
# Pincer jaws (upper/lower, toothed slabs)
box('JawUpper', 0.16, 0.16, 0.03, (0, -0.94, 0.585), M_STEEL, 'JawUpper', rot=(0.15, 0, 0))
box('JawLower', 0.16, 0.16, 0.03, (0, -0.94, 0.50), M_STEEL, 'JawLower', rot=(-0.1, 0, 0))
for k in range(3):
    box(f'ToothUp_{k + 1}', 0.035, 0.03, 0.035, ((k - 1) * 0.05, -0.99, 0.56), M_STEEL, 'JawUpper')
    box(f'ToothLow_{k + 1}', 0.035, 0.03, 0.035, ((k - 1) * 0.05, -0.99, 0.53), M_STEEL, 'JawLower')
# Fin-antennae (2 swept brass fins)
for tag, side in (('L', L), ('R', R)):
    box(f'Antenna_{tag}', 0.02, 0.14, 0.12, (side * 0.14, -0.66, 0.80), M_BRASS,
        f'Antenna_{tag}', rot=(0, side * 0.5, side * 0.25))
# Work lamp under the head (frontal beam anchor rides on LampFront)
cyl('WorkLamp', 0.045, 0.05, (0, -0.80, 0.42), M_GLASS, 'Head', rot=(1.5708, 0, 0), verts=10)

# ---------------------------------------------------------------- ornamental legs
# 4 short mechanical legs ending in rail shoes (kinetic ornament — the bogies
# are the real contact).
for tag, y in (('F', -0.38), ('B', 0.38)):
    for stag, side in (('L', L), ('R', R)):
        bone = f'Leg{tag}{stag}'
        cyl(f'LegUpper_{tag}_{stag}', 0.035, 0.22, (side * 0.14, y, 0.40), M_STEEL,
            bone, rot=(0.5, 0, 0), verts=8)
        cyl(f'LegLower_{tag}_{stag}', 0.028, 0.18, (side * 0.14, y - 0.06, 0.20), M_STEEL,
            bone, verts=8)
        box(f'RailShoe_{tag}_{stag}', 0.08, 0.12, 0.04, (side * 0.14, y - 0.08, 0.05),
            M_BRASS, bone)

# ---------------------------------------------------------------- signal tail
cyl('TailRod', 0.02, 0.34, (0, 0.66, 0.66), M_STEEL, 'Tail', rot=(0.7, 0, 0), verts=8)
box('Pennant', 0.01, 0.14, 0.09, (0, 0.74, 0.80), M_BRASS, 'Tail', rot=(0.2, 0, 0))
cyl('TailLamp', 0.035, 0.05, (0, 0.60, 0.60), M_GLASS, 'Tail', rot=(1.5708, 0, 0), verts=10)

# ------------------------------------------------------------------ armature
ARMATURE_BONES = {
    # name: (head, tail, parent)
    'Root': ((0, 0, 0.0), (0, 0, 0.30), None),
    'Body': ((0, 0, 0.30), (0, 0, 0.62), 'Root'),
    'Head': ((0, -0.52, 0.58), (0, -0.92, 0.66), 'Body'),
    'JawUpper': ((0, -0.86, 0.60), (0, -1.02, 0.60), 'Head'),
    'JawLower': ((0, -0.86, 0.50), (0, -1.02, 0.50), 'Head'),
    'Tail': ((0, 0.52, 0.58), (0, 0.78, 0.82), 'Body'),
    'BogieFront': ((0, -0.78, 0.16), (0, -0.28, 0.16), 'Root'),
    'BogieRear': ((0, 0.28, 0.16), (0, 0.78, 0.16), 'Root'),
}
for tag, side in (('L', L), ('R', R)):
    ARMATURE_BONES[f'Antenna_{tag}'] = ((side * 0.10, -0.62, 0.74), (side * 0.20, -0.70, 0.86), 'Head')

# Legs parent to their bogie (kinetic ornament follows the bogie vibration).
for tag, y, bogie in (('F', -0.40, 'BogieFront'), ('B', 0.40, 'BogieRear')):
    for stag, side in (('L', L), ('R', R)):
        name = f'Leg{tag}{stag}'
        ARMATURE_BONES[name] = ((side * 0.14, y, 0.44), (side * 0.14, y - 0.06, 0.06), bogie)



arm_data = bpy.data.armatures.new('RailhoundRig')
arm_ob = bpy.data.objects.new('RailhoundRig', arm_data)
scene.collection.objects.link(arm_ob)
bpy.context.view_layer.objects.active = arm_ob
bpy.ops.object.mode_set(mode='EDIT')
for name, (head, tail, parent) in ARMATURE_BONES.items():
    b = arm_data.edit_bones.new(name)
    b.head, b.tail = head, tail
    b.roll = 0.0
    if parent:
        b.parent = arm_data.edit_bones[parent]
        b.use_connect = False
bpy.ops.object.mode_set(mode='OBJECT')

for pb in arm_ob.pose.bones:
    pb.rotation_mode = 'XYZ'

# --------------------------------------------------------------- RailhoundMesh
for ob, bone in PARTS:
    vg = ob.vertex_groups.new(name=bone)
    vg.add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE')

bpy.ops.object.select_all(action='DESELECT')
for ob, _ in PARTS:
    ob.select_set(True)
bpy.context.view_layer.objects.active = PARTS[0][0]
bpy.ops.object.join()
mesh = bpy.context.active_object
mesh.name = 'RailhoundMesh'
mesh.parent = arm_ob
mod = mesh.modifiers.new('Armature', 'ARMATURE')
mod.object = arm_ob

# ----------------------------------------------------------------- anchors
def anchor(name, bone, loc, rot=(0, 0, 0)):
    """Anchor empty at an ARMATURE-space `loc`, bone-parented to `bone`."""
    from mathutils import Euler, Matrix

    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.04
    e.empty_display_type = 'PLAIN_AXES'
    scene.collection.objects.link(e)
    e.parent = arm_ob
    e.parent_type = 'BONE'
    e.parent_bone = bone
    bpy.context.view_layer.update()
    bone_world = e.matrix_world.copy()
    desired = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4()
    e.matrix_parent_inverse = bone_world.inverted() @ desired
    bpy.context.view_layer.update()
    return e

anchor('Head_Top', 'Head', (0, -0.72, 0.86))
anchor('LampFront', 'Head', (0, -0.94, 0.42))
anchor('Rail_Contact', 'Root', (0, 0, 0.0))

# --------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_ENM_02_Railhound', None)
root.empty_display_size = 0.1
scene.collection.objects.link(root)
arm_ob.parent = root
mesh.parent = root
mesh.matrix_parent_inverse = arm_ob.matrix_world.inverted()

# --------------------------------------------------------------- animations
# Keyframe-table route (ENM-01): {frame: {bone: (rx, ry, rz)}}; in place — no
# root motion, the FSM drives translation. Limbs point down; +X pitch swings
# a leg forward.

A = arm_ob


def key_pose(action_name, tables, frames):
    act = bpy.data.actions.new(action_name)
    act.use_fake_user = True
    A.animation_data_create()
    A.animation_data.action = act
    all_bones = sorted({b for t in tables for p in t.values() for b in p.keys() if b != '__loc__'})
    for frame in frames:
        scene.frame_set(frame)
        pose = None
        for t in tables:
            if frame in t:
                pose = t[frame]
        if pose is None:
            continue
        for b in all_bones:
            pb = A.pose.bones[b]
            rx, ry, rz = pose.get(b, (0, 0, 0))
            pb.rotation_euler = (rx, ry, rz)
            pb.keyframe_insert('rotation_euler', frame=frame)
        dy, dz = pose.get('__loc__', (0, 0))
        pb = A.pose.bones['Body']
        pb.location = (0, dy, dz)
        pb.keyframe_insert('location', frame=frame)
    return act


def loop(name, poses, dur_s):
    n = max(2, round(dur_s * FPS))
    frames = list(range(n + 1))
    step = n / len(poses)
    tables = [{round(i * step): p} for i, p in enumerate(poses)]
    tables.append({n: poses[0]})
    return key_pose(name, tables, frames)


zero = {}

# idle 2 s: boiler breathing (tiny body bob), siren flicker (antenna tremble)
idle_a = {'Body': (0.02, 0, 0), 'Antenna_L': (0, 0, 0.08), 'Antenna_R': (0, 0, -0.08), '__loc__': (0, 0.01)}
idle_b = {'Body': (-0.02, 0, 0), 'Antenna_L': (0, 0, -0.06), 'Antenna_R': (0, 0, 0.06), '__loc__': (0, -0.01)}
loop('idle', [zero, idle_a, zero, idle_b], 2.0)

# run 0.5 s: mechanical gallop — front legs lead, rear legs follow, bogie vibe
run1 = {'LegFL': (0.45, 0, 0), 'LegFR': (0.30, 0, 0), 'LegBL': (-0.30, 0, 0), 'LegBR': (-0.45, 0, 0),
        'BogieFront': (0.04, 0, 0), 'BogieRear': (-0.04, 0, 0), 'Head': (0.10, 0, 0),
        'Tail': (-0.15, 0, 0), '__loc__': (0, 0.02)}
run2 = {'LegFL': (-0.30, 0, 0), 'LegFR': (-0.45, 0, 0), 'LegBL': (0.45, 0, 0), 'LegBR': (0.30, 0, 0),
        'BogieFront': (-0.04, 0, 0), 'BogieRear': (0.04, 0, 0), 'Head': (0.06, 0, 0),
        'Tail': (0.12, 0, 0), '__loc__': (0, 0.0)}
run_mid = {'__loc__': (0, 0.03)}
loop('run', [run1, run_mid, run2, run_mid], 0.5)

# brake 0.8 s one-shot: legs forward, head rears back, body dips (sparks
# under the bogies are the level's VFX, not the clip)
brake_tables = [
    {0: zero},
    {6: {'LegFL': (0.7, 0, 0), 'LegFR': (0.7, 0, 0), 'LegBL': (-0.6, 0, 0), 'LegBR': (-0.6, 0, 0),
         'Head': (-0.35, 0, 0), 'Body': (-0.10, 0, 0), 'Tail': (0.4, 0, 0), '__loc__': (0, -0.03)}},
    {19: {'LegFL': (0.85, 0, 0), 'LegFR': (0.85, 0, 0), 'LegBL': (-0.75, 0, 0), 'LegBR': (-0.75, 0, 0),
          'Head': (-0.45, 0, 0), 'Body': (-0.14, 0, 0), 'Tail': (0.5, 0, 0), '__loc__': (0, -0.05)}},
]
key_pose('brake', brake_tables, range(20))

# stalled 2 s: crouched tremble, visor dim (glass is material-side), jaws slack
stall_base = {'LegFL': (0.55, 0, 0), 'LegFR': (0.55, 0, 0), 'LegBL': (-0.45, 0, 0), 'LegBR': (-0.45, 0, 0),
              'Head': (0.25, 0, 0), 'Body': (-0.08, 0, 0), 'JawLower': (0.25, 0, 0),
              'Tail': (0.3, 0, 0), '__loc__': (0, -0.05)}
stall_a = dict(stall_base)
stall_a.update({'Head': (0.27, 0.02, 0), 'Body': (-0.09, 0.01, 0)})
stall_b = dict(stall_base)
stall_b.update({'Head': (0.23, -0.02, 0), 'Body': (-0.07, -0.01, 0)})
loop('stalled', [stall_base, stall_a, stall_base, stall_b], 2.0)

# divert 1 s one-shot: head + body swing toward the switch branch, bogies take
# the new alignment (the entity yaws the body; the clip sells the jerk)
divert_tables = [
    {0: zero},
    {8: {'Head': (0, 0.4, 0), 'Body': (0, 0.12, 0), 'Tail': (0, -0.3, 0), '__loc__': (0, 0)}},
    {16: {'Head': (0, 0.55, 0), 'Body': (0, 0.18, 0), 'Tail': (0, -0.45, 0), '__loc__': (0, 0.01)}},
    {24: zero},
]
key_pose('divert', divert_tables, range(25))

# alert 0.6 s one-shot: straighten + siren blast posture (antennae up, jaws open)
alert_tables = [
    {0: zero},
    {5: {'Body': (0.06, 0, 0), 'Antenna_L': (-0.2, 0, 0.15), 'Antenna_R': (-0.2, 0, -0.15),
         'JawUpper': (-0.3, 0, 0), 'JawLower': (0.3, 0, 0), 'Head': (-0.12, 0, 0), '__loc__': (0, 0.02)}},
    {14: zero},
]
key_pose('alert', alert_tables, range(15))

A.animation_data.action = None

# ------------------------------------------------------------------- export
bpy.ops.object.select_all(action='DESELECT')


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


for o in walk(root):
    o.select_set(True)

if SILHOUETTE_OUT:
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'FLAT'
    scene.display.shading.color_type = 'SINGLE'
    scene.display.shading.single_color = (0, 0, 0)
    scene.display.shading.background_type = 'WORLD'
    scene.render.film_transparent = False
    scene.render.resolution_x = 960
    scene.render.resolution_y = 640
    scene.render.filepath = SILHOUETTE_OUT
    scene.world = bpy.data.worlds.new('SilWhite')
    scene.world.color = (1, 1, 1)
    cam_data = bpy.data.cameras.new('SilCam')
    cam = bpy.data.objects.new('SilCam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (2.6, -2.6, 1.0)
    cam_data.lens = 50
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
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=7,
        export_cameras=False,
        export_lights=False,
        export_animation_mode='ACTIONS',
    )
    print('ENM-02 exported OK')

tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
print(f'RailhoundMesh tris (pre-export): {tris}')
