"""ENM-01 — Autómata Vigía (enemy.watcher).

Builds the rigged watcher enemy per docs/blender/enemigos/ENM-01-automata-vigia.md
and exports public/models/enemies/watcher.glb (Draco level 7, 6 in-place clips).

Procedural production, same headless route as scripts/blender/chr01_juan.py:
  - stylized Maschinenmensch automaton (2.2 m) assembled from boxes/cylinders/
    spheres: polished steel plates with brass joints, ultra-thin articulated
    waist ball, spherical shoulders, lantern-head sphere with amber visor and
    a crown of 6 fin-lanterns, chest gauge + padlocked access hatch, back coil
    backpack, stilt legs with metal heels;
  - armature with the exact bone names from the prompt (rigid per-part vertex
    groups, same route/limitations as CHR-01);
  - anchor empties Chest_Anchor / Head_Top parented to bones. The detection
    cone (Part 2) originates at the `LampHead` BONE node (head center,
    tail pointing -Y = forward); the engine projects the cone from that node.
  - 6 NLA actions (idle/patrol/alert/shriek/stunned/recover), all in place.

PROMPT DEVIATIONS (documented in docs/plan/etapa-09-automata-sigilo.md):
  - The prompt lists 8 animations; E09 part 1 scope (issue #10 task list)
    fixes the v1 set to 6 FSM clips. `chase` and `search` are DEFERRED to the
    FSM part (they reuse the patrol gait at a faster tempo); everything else
    in the prompt is honored.
  - The braided cable to the head is suggested with a single slanted thin
    tube (procedural route, no curve hair).

Run:
  Blender -b -P scripts/blender/enm01_watcher.py                # build + export
  Blender -b -P scripts/blender/enm01_watcher.py -- --silhouette out.png
                                                                 # b/w silhouette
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
OUT_GLB = out_path('public/models/enemies/watcher.glb')

# 'left' side of the character sits at world -X (it faces -Y in Blender, so
# the glTF exporter hands it over facing +Z as required by the prompt).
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
# Prompt: max 3 — SteelPolished / Brass / GlassAmber.
def mat(name, hexcol, rough, metal, emissive=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    # Blender 4.x emission inputs (guarded for older builds).
    if 'Emission Strength' in bsdf.inputs and 'Emission Color' in bsdf.inputs:
        bsdf.inputs['Emission Color'].default_value = c
        bsdf.inputs['Emission Strength'].default_value = emissive
    return m

M_STEEL = mat('FUR_Mat_SteelPolished', '#8A9096', 0.2, 1.0)
M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
M_GLASS = mat('FUR_Mat_GlassAmber', '#D8B84A', 0.15, 0.0, emissive=1.5)

# ---------------------------------------------------------------- mesh parts
# Each part records (object, bone); after the armature exists, all parts are
# joined into `WatcherMesh` and each part's verts go 100 % into its bone's
# vertex group (rigid skinning — same route as CHR-01).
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


def sphere(name, r, loc, material, bone, verts=16, rings=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=verts, ring_count=rings,
                                         radius=r, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    PARTS.append((ob, bone))
    return ob


# Landmark heights (2.2 m total): pelvis ball 1.32, waist 1.47, chest 1.66-1.86,
# shoulders 1.84, head center 2.06 (Ø 0.35), head top 2.235 -> ~2.2 m figure.

# ------------------------------------------------------------- torso (steel)
sphere('PelvisBall', 0.14, (0, 0, 1.32), M_STEEL, 'Hips')
# Ultra-thin articulated waist ball (brass joint)
sphere('WaistBall', 0.075, (0, 0, 1.47), M_BRASS, 'Waist')
# Chest: two tapered plates (upper wider) + collar
box('ChestLower', 0.34, 0.22, 0.14, (0, 0, 1.60), M_STEEL, 'Chest')
box('ChestUpper', 0.42, 0.24, 0.14, (0, 0, 1.74), M_STEEL, 'Chest')
box('Collar', 0.22, 0.20, 0.10, (0, 0, 1.88), M_BRASS, 'Neck')

# Chest circular gauge (brass ring + engraved scale ring + needle)
cyl('GaugeRing', 0.075, 0.03, (0, -0.125, 1.72), M_BRASS, 'Chest',
    rot=(1.5708, 0, 0), verts=16)
cyl('GaugeFace', 0.058, 0.012, (0, -0.135, 1.72), M_STEEL, 'Chest',
    rot=(1.5708, 0, 0), verts=16)
box('GaugeNeedle', 0.012, 0.015, 0.05, (0.015, -0.145, 1.725), M_BRASS, 'Chest',
    rot=(0, 0.5, 0))

# Abdominal access hatch + brass padlock
box('AccessHatch', 0.18, 0.02, 0.16, (0, -0.115, 1.55), M_STEEL, 'Waist')
box('PadlockBody', 0.05, 0.02, 0.06, (0, -0.128, 1.51), M_BRASS, 'Waist')
cyl('PadlockShackle', 0.018, 0.012, (0, -0.128, 1.545), M_BRASS, 'Waist',
    rot=(1.5708, 0, 0), verts=10)

# --------------------------------------------------- back coil backpack (2
# copper-colored coils -> brass material, cable suggested with one thin tube)
for i, x in enumerate((L * 0.10, R * 0.10)):
    cyl(f'Coil_{i + 1}', 0.075, 0.26, (x, 0.13, 1.72), M_BRASS, 'Chest', verts=14)
    cyl(f'CoilCore_{i + 1}', 0.02, 0.30, (x, 0.13, 1.72), M_STEEL, 'Chest', verts=8)
cyl('CableToHead', 0.018, 0.30, (0, 0.10, 1.94), M_BRASS, 'Head',
    rot=(0.45, 0, 0), verts=8)

# ------------------------------------------------- head-lantern (Ø 0.35 m)
sphere('HeadSphere', 0.175, (0, 0, 2.06), M_STEEL, 'Head')
# Central circular amber visor (facing forward, -Y)
cyl('VisorRing', 0.075, 0.03, (0, -0.165, 2.06), M_BRASS, 'LampHead',
    rot=(1.5708, 0, 0), verts=16)
cyl('VisorLens', 0.06, 0.025, (0, -0.172, 2.06), M_GLASS, 'LampHead',
    rot=(1.5708, 0, 0), verts=16)
# Crown of 6 fin-lanterns around the top of the head (brass), parented to
# LampHead so the engine can drive the flicker/tilt from one node.
for i in range(6):
    a = i * math.pi / 3
    x = 0.10 * math.cos(a)
    y = 0.10 * math.sin(a)
    box(f'Fin_{i + 1}', 0.028, 0.10, 0.055, (x, y, 2.21), M_BRASS, 'LampHead',
        rot=(0, 0.35, a))
# Neck tube
cyl('NeckMesh', 0.05, 0.10, (0, 0, 1.93), M_BRASS, 'Neck')

# ------------------------------------------------------- spherical shoulders
for tag, side in (('L', L), ('R', R)):
    sphere(f'ShoulderBall_{tag}', 0.085, (side * 0.24, 0, 1.84), M_BRASS,
           f'Shoulder_{tag}')
    # Long thin arms (elegant, non-military)
    cyl(f'UpperArm_{tag}', 0.048, 0.40, (side * 0.34, 0, 1.62), M_STEEL, f'UpperArm_{tag}')
    sphere(f'ElbowBall_{tag}', 0.055, (side * 0.34, 0, 1.42), M_BRASS, f'LowerArm_{tag}')
    cyl(f'LowerArm_{tag}', 0.042, 0.32, (side * 0.34, 0, 1.26), M_STEEL, f'LowerArm_{tag}')
    box(f'Hand_{tag}', 0.07, 0.08, 0.15, (side * 0.34, 0, 1.02), M_STEEL, f'Hand_{tag}')
    # 4 articulated fingers of precision (simple slabs, parented to Fingers)
    for k in range(4):
        dx = side * 0.34 + (k - 1.5) * 0.017
        box(f'Finger_{tag}_{k + 1}', 0.014, 0.03, 0.07, (dx, -0.045, 0.945),
            M_BRASS, f'Fingers_{tag}')

# ---------------------------------------------------- stilt legs with heels
for tag, side in (('L', L), ('R', R)):
    cyl(f'Thigh_{tag}', 0.06, 0.44, (side * 0.11, 0, 1.06), M_STEEL, f'UpperLeg_{tag}')
    sphere(f'KneeBall_{tag}', 0.065, (side * 0.11, 0, 0.84), M_BRASS, f'LowerLeg_{tag}')
    cyl(f'Shin_{tag}', 0.05, 0.54, (side * 0.11, 0, 0.57), M_STEEL, f'LowerLeg_{tag}')
    # Stylized wading foot with metal heel (elegant, heavy walk); the stilt
    # heel is a full-height column ankle->floor (ankle joint sits at 0.30 m).
    box(f'Heel_{tag}', 0.05, 0.07, 0.28, (side * 0.11, 0.075, 0.16), M_BRASS, f'Foot_{tag}')
    box(f'FootPlate_{tag}', 0.10, 0.32, 0.045, (side * 0.11, -0.06, 0.025),
        M_STEEL, f'Foot_{tag}')
    box(f'ToeCap_{tag}', 0.09, 0.06, 0.05, (side * 0.11, -0.21, 0.055),
        M_BRASS, f'Foot_{tag}')

# ------------------------------------------------------------------ armature
ARMATURE_BONES = {
    # name: (head, tail, parent)
    'Root': ((0, 0, 0.0), (0, 0, 1.30), None),
    'Hips': ((0, 0, 1.30), (0, 0, 1.44), 'Root'),
    'Waist': ((0, 0, 1.44), (0, 0, 1.56), 'Hips'),
    'Chest': ((0, 0, 1.56), (0, 0, 1.86), 'Waist'),
    'Neck': ((0, 0, 1.86), (0, 0, 1.96), 'Chest'),
    'Head': ((0, 0, 1.96), (0, 0, 2.20), 'Neck'),
    # LampHead: CONE-ORIGIN NODE (Part 2 projects the stroboscopic detection
    # cone from this node). Head center, tail pointing forward (-Y).
    'LampHead': ((0, 0, 2.06), (0, -0.30, 2.06), 'Head'),
}
for tag, side in (('L', L), ('R', R)):
    ARMATURE_BONES[f'Shoulder_{tag}'] = ((side * 0.17, 0, 1.85), (side * 0.28, 0, 1.84), 'Chest')
    ARMATURE_BONES[f'UpperArm_{tag}'] = ((side * 0.34, 0, 1.82), (side * 0.34, 0, 1.42), f'Shoulder_{tag}')
    ARMATURE_BONES[f'LowerArm_{tag}'] = ((side * 0.34, 0, 1.42), (side * 0.34, 0, 1.10), f'UpperArm_{tag}')
    ARMATURE_BONES[f'Hand_{tag}'] = ((side * 0.34, 0, 1.10), (side * 0.34, 0, 0.96), f'LowerArm_{tag}')
    ARMATURE_BONES[f'Fingers_{tag}'] = ((side * 0.34, 0, 0.96), (side * 0.34, -0.10, 0.90), f'Hand_{tag}')
    ARMATURE_BONES[f'UpperLeg_{tag}'] = ((side * 0.11, 0, 1.28), (side * 0.11, 0, 0.84), 'Hips')
    ARMATURE_BONES[f'LowerLeg_{tag}'] = ((side * 0.11, 0, 0.84), (side * 0.11, 0, 0.30), f'UpperLeg_{tag}')
    ARMATURE_BONES[f'Foot_{tag}'] = ((side * 0.11, 0, 0.30), (side * 0.11, -0.26, 0.06), f'LowerLeg_{tag}')

arm_data = bpy.data.armatures.new('WatcherRig')
arm_ob = bpy.data.objects.new('WatcherRig', arm_data)
scene.collection.objects.link(arm_ob)
bpy.context.view_layer.objects.active = arm_ob
bpy.ops.object.mode_set(mode='EDIT')
for name, (head, tail, parent) in ARMATURE_BONES.items():
    b = arm_data.edit_bones.new(name)
    b.head, b.tail = head, tail
    b.roll = 0.0
    if parent:
        b.parent = arm_data.edit_bones[parent]
        # keep bones disconnected so local rotations behave predictably
        b.use_connect = False
bpy.ops.object.mode_set(mode='OBJECT')

for pb in arm_ob.pose.bones:
    pb.rotation_mode = 'XYZ'

# --------------------------------------------------------------- WatcherMesh
for ob, bone in PARTS:
    vg = ob.vertex_groups.new(name=bone)
    vg.add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE')

bpy.ops.object.select_all(action='DESELECT')
for ob, _ in PARTS:
    ob.select_set(True)
bpy.context.view_layer.objects.active = PARTS[0][0]
bpy.ops.object.join()
mesh = bpy.context.active_object
mesh.name = 'WatcherMesh'
mesh.parent = arm_ob
mod = mesh.modifiers.new('Armature', 'ARMATURE')
mod.object = arm_ob

# ----------------------------------------------------------------- anchors
def anchor(name, bone, loc, rot=(0, 0, 0)):
    """Anchor empty at an ARMATURE-space `loc`, bone-parented to `bone`.

    Same route as CHR-01 (see chr01_juan.py): ops-level bone parenting keeps
    the world placement and the parent inverse is solved so the empty lands
    exactly at `loc`/`rot` in armature space.
    """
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

anchor('Chest_Anchor', 'Chest', (0, 0, 1.72))
anchor('Head_Top', 'Head', (0, 0, 2.26))

# --------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_ENM_01_Watcher', None)
root.empty_display_size = 0.1
scene.collection.objects.link(root)
arm_ob.parent = root
mesh.parent = root
mesh.matrix_parent_inverse = arm_ob.matrix_world.inverted()

# --------------------------------------------------------------- animations
# Same keyframe-table route as CHR-01: every clip is a full-pose keyframe
# table {frame: {bone: (rx, ry, rz)}}; bones absent from a table key to rest.
# In place: Hips only bobs vertically, never translates (no root motion — the
# FSM drives translation later). Rotations are XYZ Euler radians; +X pitch
# raises a limb forward here (limbs point DOWN, same convention as CHR-01).

A = arm_ob


def key_pose(action_name, tables, frames):
    """Keyframe `tables` (list of {frame: pose}) into action `action_name`."""
    act = bpy.data.actions.new(action_name)
    act.use_fake_user = True
    A.animation_data_create()
    A.animation_data.action = act
    # Union of the POSE BONE names across all tables (the tables themselves
    # are keyed by frame NUMBER — deriving bones from tables[0].keys() would
    # yield frame indices and key identity rotations, the latent chr01 bug).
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
        # vertical bob only (in place)
        dy, dz = pose.get('__loc__', (0, 0))
        pb = A.pose.bones['Hips']
        pb.location = (0, dy, dz)
        pb.keyframe_insert('location', frame=frame)
    return act


def loop(name, poses, dur_s):
    """Poses spread EVENLY over the loop; the last frame duplicates the first
    pose for a seamless wrap. NOTE: this fixes the chr01_juan.py helper,
    which keyed the poses at frames 0..len(poses)-1 (micro-loops) — flagged
    for CHR-01 in the E09 plan notes."""
    n = max(2, round(dur_s * FPS))
    frames = list(range(n + 1))
    step = n / len(poses)
    tables = [{round(i * step): p} for i, p in enumerate(poses)]
    tables.append({n: poses[0]})
    return key_pose(name, tables, frames)


zero = {}

# idle 3 s loop: slow head scan (±17 deg), waist sway, faint fin tilt flicker
idle_a = {'Head': (0, 0.30, 0), 'LampHead': (0, 0, 0.03), 'Waist': (0, 0, 0.04),
          'Chest': (0, -0.06, 0), '__loc__': (0, 0.0)}
idle_b = {'Head': (0, -0.22, 0), 'LampHead': (0, 0, -0.02), 'Waist': (0, 0, -0.04),
          'Chest': (0, 0.04, 0), '__loc__': (0, -0.01)}
idle_c = {'Head': (0, 0.12, 0.06), 'LampHead': (0, 0, 0.05), 'Waist': (0, 0, 0.02),
          '__loc__': (0, 0.005)}
loop('idle', [zero, idle_a, idle_b, idle_c], 3.0)

# patrol 1.6 s loop: measured elegant wading gait (heeled), upright posture
swing_p = 0.38
patrol1 = {'UpperLeg_L': (swing_p, 0, 0), 'UpperLeg_R': (-swing_p, 0, 0),
           'LowerLeg_L': (0.1, 0, 0), 'LowerLeg_R': (0.45, 0, 0),
           'Foot_L': (-0.10, 0, 0), 'Foot_R': (0.22, 0, 0),
           'UpperArm_L': (-0.22, 0, 0.04), 'UpperArm_R': (0.22, 0, -0.04),
           'Waist': (0, 0, 0.06), 'Chest': (0.03, 0, -0.03),
           'Head': (0, 0.10, -0.04), '__loc__': (0, -0.02)}
patrol2 = {'UpperLeg_L': (-swing_p, 0, 0), 'UpperLeg_R': (swing_p, 0, 0),
           'LowerLeg_L': (0.45, 0, 0), 'LowerLeg_R': (0.1, 0, 0),
           'Foot_L': (0.22, 0, 0), 'Foot_R': (-0.10, 0, 0),
           'UpperArm_L': (0.22, 0, 0.04), 'UpperArm_R': (-0.22, 0, -0.04),
           'Waist': (0, 0, -0.06), 'Chest': (0.03, 0, 0.03),
           'Head': (0, -0.06, 0.04), '__loc__': (0, 0.01)}
patrol_mid = {'__loc__': (0, 0.02)}
loop('patrol', [patrol1, patrol_mid, patrol2, patrol_mid], 1.6)

# alert 0.8 s one-shot: sharp head turn + full straighten, fins at full alert
alert_tables = [
    {0: {'Head': (0, 0.4, 0), '__loc__': (0, 0)}},
    {8: {'Head': (0, -0.55, 0), 'LampHead': (0.12, 0, 0), 'Neck': (0, 0.15, 0),
         'Chest': (-0.04, 0, 0), 'Waist': (-0.03, 0, 0),
         'UpperArm_L': (0, 0, 0.10), 'UpperArm_R': (0, 0, -0.10), '__loc__': (0, 0.01)}},
    {19: {'Head': (0, -0.35, 0), 'LampHead': (0.06, 0, 0), 'Neck': (0, 0.08, 0),
          '__loc__': (0, 0)}},
]
key_pose('alert', alert_tables, range(20))

# shriek 1.2 s one-shot: head thrown back, arms opened in a wide arc
shriek_tables = [
    {0: zero},
    {10: {'Head': (-0.45, 0, 0), 'LampHead': (-0.15, 0, 0), 'Neck': (-0.10, 0, 0),
          'Chest': (-0.08, 0, 0), 'Waist': (-0.05, 0, 0),
          'UpperArm_L': (0, 0, 0.55), 'UpperArm_R': (0, 0, -0.55),
          'LowerArm_L': (0, 0, 0.25), 'LowerArm_R': (0, 0, -0.25),
          'Fingers_L': (0.3, 0, 0), 'Fingers_R': (0.3, 0, 0), '__loc__': (0, 0.02)}},
    {18: {'Head': (-0.55, 0, 0), 'LampHead': (-0.18, 0, 0), 'Neck': (-0.12, 0, 0),
          'Chest': (-0.10, 0, 0), 'Waist': (-0.06, 0, 0),
          'UpperArm_L': (0, 0, 0.75), 'UpperArm_R': (0, 0, -0.75),
          'LowerArm_L': (0, 0, 0.35), 'LowerArm_R': (0, 0, -0.35),
          'Fingers_L': (0.4, 0, 0), 'Fingers_R': (0.4, 0, 0), '__loc__': (0, 0.03)}},
    {28: zero},
]
key_pose('shriek', shriek_tables, range(29))

# stunned 2 s loop: head dropped, hunched spark-shaking posture, fins dead
stun_base = {'Head': (0.65, 0, 0), 'LampHead': (0.20, 0, 0), 'Neck': (0.15, 0, 0),
             'Chest': (0.30, 0, 0), 'Waist': (0.18, 0, 0),
             'UpperArm_L': (0.15, 0, 0.10), 'UpperArm_R': (0.15, 0, -0.10),
             'LowerArm_L': (-0.25, 0, 0), 'LowerArm_R': (-0.25, 0, 0),
             'Fingers_L': (0.5, 0, 0), 'Fingers_R': (0.5, 0, 0),
             'UpperLeg_L': (0.12, 0, 0), 'UpperLeg_R': (-0.10, 0, 0),
             'LowerLeg_L': (-0.15, 0, 0), 'LowerLeg_R': (0.12, 0, 0), '__loc__': (0, -0.08)}
stun_shake_a = dict(stun_base)
stun_shake_a.update({'Chest': (0.32, 0.03, 0), 'Head': (0.63, 0.02, 0),
                     'UpperArm_L': (0.18, 0, 0.12), 'UpperArm_R': (0.12, 0, -0.08)})
stun_shake_b = dict(stun_base)
stun_shake_b.update({'Chest': (0.28, -0.03, 0), 'Head': (0.67, -0.02, 0.02),
                     'UpperArm_L': (0.12, 0, 0.08), 'UpperArm_R': (0.18, 0, -0.12)})
loop('stunned', [stun_base, stun_shake_a, stun_base, stun_shake_b], 2.0)

# recover 1 s one-shot: progressive straighten back to the idle stance
recover_tables = [
    {0: dict(stun_base)},
    {10: {'Head': (0.30, 0, 0), 'LampHead': (0.10, 0, 0), 'Neck': (0.08, 0, 0),
          'Chest': (0.15, 0, 0), 'Waist': (0.08, 0, 0),
          'UpperArm_L': (0.08, 0, 0.05), 'UpperArm_R': (0.08, 0, -0.05),
          'LowerArm_L': (-0.12, 0, 0), 'LowerArm_R': (-0.12, 0, 0),
          'Fingers_L': (0.2, 0, 0), 'Fingers_R': (0.2, 0, 0), '__loc__': (0, -0.04)}},
    {24: zero},
]
key_pose('recover', recover_tables, range(25))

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
    # b/w silhouette gate (ENM-01 acceptance 4): the figure must read as an
    # elegant ink silhouette — lantern-head crown + stilt legs, NOT military.
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'FLAT'
    scene.display.shading.color_type = 'SINGLE'
    scene.display.shading.single_color = (0, 0, 0)
    scene.display.shading.background_type = 'WORLD'
    scene.render.film_transparent = False
    scene.render.resolution_x = 640
    scene.render.resolution_y = 960
    scene.render.filepath = SILHOUETTE_OUT
    scene.world = bpy.data.worlds.new('SilWhite')
    scene.world.color = (1, 1, 1)
    cam_data = bpy.data.cameras.new('SilCam')
    cam = bpy.data.objects.new('SilCam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (2.4, -3.4, 1.2)
    cam_data.lens = 40
    target = bpy.data.objects.new('SilTarget', None)
    target.location = (0, 0, 1.15)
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
    print('ENM-01 exported OK')

# report tri count of the source mesh
tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
print(f'WatcherMesh tris (pre-export): {tris}')
