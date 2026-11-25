"""CHR-01 — Kael, el Afinador (char.kael).

Builds the rigged playable character per docs/blender/personajes/CHR-01-kael.md
and exports public/models/chars/kael.glb (Draco level 7, 12 in-place clips).

Procedural production, same headless route as the E01/E06 kit scripts:
  - stylized 8-heads figure (1.8 m) assembled from boxes/cylinders in a heavy
    watchmaker silhouette (long coat, high collar, boots, monocular visor);
  - armature with the exact bone names from the prompt (rigid per-part
    vertex groups — see limitations in docs/plan execution notes);
  - anchor empties ForkMount / HandL_Grip / HandR_Grip / Head_Top /
    VisorMonocle parented to bones;
  - 12 NLA actions (idle/walk/run/jump/fall/land/absorb/inject/pulse/hurt/
    calibrate/death), all in place (no root motion).

Run:
  Blender -b -P scripts/blender/chr01_kael.py                # build + export
  Blender -b -P scripts/blender/chr01_kael.py -- --silhouette out.png
                                                             # b/w silhouette
"""
import sys

import bpy

FPS = 24
OUT_GLB = '/Users/juliangarciatunon/proyectos/furiapolis/public/models/chars/kael.glb'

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
def mat(name, hexcol, rough, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return m

M_LEATHER = mat('FUR_Mat_LeatherDark', '#3E2F23', 0.65, 0.0)
M_WOOL = mat('FUR_Mat_WoolCharcoal', '#2A2D31', 0.9, 0.0)
M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
M_SKIN = mat('FUR_Mat_SkinTone', '#C9A182', 0.7, 0.0)
M_GLASS = mat('FUR_Mat_VisorGlass', '#D89A2B', 0.15, 0.0)

# ---------------------------------------------------------------- mesh parts
# Each part records (object, bone) ; after the armature exists, all parts are
# joined into `KaelMesh` and each part's verts go 100 % into its bone's
# vertex group (rigid skinning, adequate for the stylized figure).
PARTS = []


def _part(ob, bone):
    ob.data.materials.append(bone and _mat_for(ob) or M_WOOL)
    PARTS.append((ob, bone))
    return ob


def _mat_for(ob):
    """Material chosen at creation time via ob['fur_mat']."""
    return bpy.data.materials[ob['fur_mat']]


def box(name, sx, sy, sz, loc, material, bone, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob['fur_mat'] = material.name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    PARTS.append((ob, bone))
    return ob


def cyl(name, r, depth, loc, material, bone, rot=(0, 0, 0), verts=12):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth,
                                        location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob['fur_mat'] = material.name
    bpy.ops.object.shade_smooth()
    PARTS.append((ob, bone))
    return ob


# ------------------------------------------------------- torso / coat (wool +
# leather), character facing -Y. Key landmark heights (8 heads, 1.8 m total):
# hips 0.95, waist 1.15, chest 1.32, shoulders 1.42, chin 1.55, head top 1.80.
box('Torso', 0.40, 0.24, 0.42, (0, 0, 1.18), M_WOOL, 'Spine')
box('Chest', 0.44, 0.26, 0.30, (0, 0, 1.38), M_WOOL, 'Chest')
# High collar
box('Collar', 0.30, 0.22, 0.14, (0, -0.01, 1.55), M_LEATHER, 'Neck')
# Chest plate with 3 horizontal brass buckles (leather + brass)
box('ChestPlate', 0.34, 0.03, 0.24, (0, -0.14, 1.36), M_LEATHER, 'Chest')
for i, z in enumerate((1.30, 1.37, 1.44)):
    box(f'Buckle_{i + 1}', 0.26, 0.02, 0.035, (0, -0.155, z), M_BRASS, 'Chest')
# Heavy knee-length coat skirt (rigid on Hips; modest leg swing avoids poke)
box('CoatSkirt', 0.50, 0.34, 0.62, (0, 0.01, 0.68), M_LEATHER, 'Hips')
box('CoatTail', 0.46, 0.30, 0.20, (0, 0.10, 0.94), M_LEATHER, 'Hips')

# ------------------------------------------------------------- head + cap
cyl('NeckMesh', 0.055, 0.10, (0, 0, 1.50), M_SKIN, 'Neck')
box('Head', 0.22, 0.24, 0.26, (0, 0, 1.66), M_SKIN, 'Head')
box('Jaw', 0.18, 0.20, 0.08, (0, -0.02, 1.53), M_SKIN, 'Head')
# Angled brows (strong features for the schematic vision)
for tag, x in (('L', -0.055), ('R', 0.055)):
    box(f'Brow_{tag}', 0.07, 0.02, 0.015, (x, -0.115, 1.70), M_LEATHER, 'Head')
# Guild cloth cap: crown + short visor + round brass emblem (stylized tuning fork)
cyl('CapCrown', 0.125, 0.10, (0, 0, 1.80), M_WOOL, 'Head', verts=16)
box('CapVisor', 0.18, 0.12, 0.02, (0, -0.13, 1.775), M_WOOL, 'Head')
cyl('CapEmblem', 0.038, 0.015, (0, -0.115, 1.815), M_BRASS, 'Head', rot=(1.5708, 0, 0), verts=12)

# ------------------------------------------------- monocular visor (left eye)
# Brass ring + amber glass lens, hinged; skinned to VisorBone so the `idle`
# clip can tic it and gameplay can flip it (VisorMonocle empty node).
box('VisorHinge', 0.03, 0.04, 0.08, (L * 0.11, -0.06, 1.66), M_BRASS, 'VisorBone')
cyl('VisorRing', 0.055, 0.03, (L * 0.10, -0.10, 1.66), M_BRASS, 'VisorBone',
    rot=(1.5708, 0, 0.35), verts=16)
cyl('VisorLens', 0.045, 0.02, (L * 0.10, -0.115, 1.66), M_GLASS, 'VisorBone',
    rot=(1.5708, 0, 0.35), verts=16)

# ------------------------------------------------------------- arms + gloves
for tag, side in (('L', L), ('R', R)):
    box(f'ShoulderPad_{tag}', 0.14, 0.24, 0.10, (side * 0.26, 0, 1.44), M_LEATHER, f'Shoulder_{tag}')
    cyl(f'UpperArm_{tag}', 0.055, 0.30, (side * 0.33, 0, 1.27), M_WOOL, f'UpperArm_{tag}')
    cyl(f'LowerArm_{tag}', 0.05, 0.27, (side * 0.33, 0, 0.99), M_LEATHER, f'LowerArm_{tag}')
    # Work glove with reinforced knuckles
    box(f'Hand_{tag}', 0.10, 0.09, 0.14, (side * 0.33, 0, 0.79), M_LEATHER, f'Hand_{tag}')
    for k in range(3):
        box(f'Knuckle_{tag}_{k}', 0.025, 0.02, 0.025,
            (side * (0.31 + 0.025 * k), -0.055, 0.845), M_BRASS, f'Hand_{tag}')

# Right forearm: rigid fork mount (CHR-02 tool mounts here separately)
box('ForkMountPlate', 0.03, 0.12, 0.20, (R * 0.375, -0.02, 1.00), M_BRASS, 'LowerArm_R')

# ------------------------------------------------------- legs + insulating boots
for tag, side in (('L', L), ('R', R)):
    cyl(f'UpperLeg_{tag}', 0.075, 0.42, (side * 0.115, 0, 0.74), M_WOOL, f'UpperLeg_{tag}')
    cyl(f'LowerLeg_{tag}', 0.065, 0.38, (side * 0.115, 0, 0.33), M_WOOL, f'LowerLeg_{tag}')
    box(f'Foot_{tag}', 0.14, 0.28, 0.10, (side * 0.115, -0.05, 0.05), M_LEATHER, f'Foot_{tag}')
    box(f'Sole_{tag}', 0.15, 0.29, 0.04, (side * 0.115, -0.05, 0.02), M_WOOL, f'Foot_{tag}')
    box(f'ToeCap_{tag}', 0.13, 0.05, 0.06, (side * 0.115, -0.18, 0.07), M_BRASS, f'Foot_{tag}')

# ------------------------------------------------- belt pouches + cable roll
for i, x in enumerate((L * 0.18, R * 0.20)):
    box(f'BeltPouch_{i + 1}', 0.09, 0.07, 0.11, (x, -0.13, 0.97), M_LEATHER, 'Hips')
cyl('CableRoll', 0.09, 0.16, (0, 0.17, 1.30), M_LEATHER, 'Chest', rot=(1.5708, 0, 0), verts=14)
box('Belt', 0.42, 0.30, 0.05, (0, 0, 0.99), M_LEATHER, 'Hips')

# ------------------------------------------------------------------ armature
ARMATURE_BONES = {
    # name: (head, tail, parent)
    'Hips': ((0, 0, 1.00), (0, 0, 1.16), None),
    'Spine': ((0, 0, 1.16), (0, 0, 1.30), 'Hips'),
    'Chest': ((0, 0, 1.30), (0, 0, 1.46), 'Spine'),
    'Neck': ((0, 0, 1.46), (0, 0, 1.56), 'Chest'),
    'Head': ((0, 0, 1.56), (0, 0, 1.82), 'Neck'),
    'VisorBone': ((L * 0.11, -0.06, 1.62), (L * 0.11, -0.16, 1.66), 'Head'),
}
for tag, side in (('L', L), ('R', R)):
    ARMATURE_BONES[f'Shoulder_{tag}'] = ((side * 0.17, 0, 1.45), (side * 0.30, 0, 1.44), 'Chest')
    ARMATURE_BONES[f'UpperArm_{tag}'] = ((side * 0.33, 0, 1.42), (side * 0.33, 0, 1.12), f'Shoulder_{tag}')
    ARMATURE_BONES[f'LowerArm_{tag}'] = ((side * 0.33, 0, 1.12), (side * 0.33, 0, 0.86), f'UpperArm_{tag}')
    ARMATURE_BONES[f'Hand_{tag}'] = ((side * 0.33, 0, 0.86), (side * 0.33, 0, 0.72), f'LowerArm_{tag}')
    ARMATURE_BONES[f'UpperLeg_{tag}'] = ((side * 0.115, 0, 0.95), (side * 0.115, 0, 0.53), 'Hips')
    ARMATURE_BONES[f'LowerLeg_{tag}'] = ((side * 0.115, 0, 0.53), (side * 0.115, 0, 0.10), f'UpperLeg_{tag}')
    ARMATURE_BONES[f'Foot_{tag}'] = ((side * 0.115, 0, 0.10), (side * 0.115, -0.16, 0.03), f'LowerLeg_{tag}')

arm_data = bpy.data.armatures.new('KaelRig')
arm_ob = bpy.data.objects.new('KaelRig', arm_data)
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

# ------------------------------------------------------------------- KaelMesh
# Assign each part's verts fully to its bone's vertex group, then join.
for ob, bone in PARTS:
    vg = ob.vertex_groups.new(name=bone)
    vg.add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE')

bpy.ops.object.select_all(action='DESELECT')
for ob, _ in PARTS:
    ob.select_set(True)
bpy.context.view_layer.objects.active = PARTS[0][0]
bpy.ops.object.join()
mesh = bpy.context.active_object
mesh.name = 'KaelMesh'
mesh.parent = arm_ob
mod = mesh.modifiers.new('Armature', 'ARMATURE')
mod.object = arm_ob

# ----------------------------------------------------------------- anchors
def anchor(name, bone, loc, rot=(0, 0, 0)):
    """Anchor empty at an ARMATURE-space `loc`, bone-parented to `bone`.

    `loc`/`rot` are given in armature space (same coordinates as the mesh
    parts above). Bone parenting keeps the world placement (ops route with
    keep_transform) so the glTF export writes a correct bone-relative
    transform — a manual `parent_type='BONE'` + raw `location` would
    reinterpret the armature-space loc as bone-local and land ~1 m off.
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
    # With an identity basis the empty sits at the bone origin; solve the
    # parent inverse so the world placement is exactly `loc`/`rot` in
    # ARMATURE space (same coordinates as the mesh parts above).
    bone_world = e.matrix_world.copy()
    desired = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4()
    e.matrix_parent_inverse = bone_world.inverted() @ desired
    bpy.context.view_layer.update()
    return e

anchor('ForkMount', 'LowerArm_R', (R * 0.40, -0.02, 1.00), rot=(0, 0, -1.5708))  # local +Y out
anchor('HandL_Grip', 'Hand_L', (L * 0.33, -0.06, 0.76))
anchor('HandR_Grip', 'Hand_R', (R * 0.33, -0.06, 0.76))
anchor('Head_Top', 'Head', (0, 0, 1.86))
anchor('VisorMonocle', 'VisorBone', (L * 0.10, -0.12, 1.66))

# --------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_CHR_01_Kael', None)
root.empty_display_size = 0.1
scene.collection.objects.link(root)
arm_ob.parent = root
mesh.parent = root
mesh.matrix_parent_inverse = arm_ob.matrix_world.inverted()

# --------------------------------------------------------------- animations
# Every clip is a full-pose keyframe table {frame: {bone: (rx, ry, rz)}};
# bones absent from a table key to rest (0,0,0). In place: Hips only bobs
# vertically, never translates horizontally (no root motion).
A = arm_ob

def key_pose(action_name, tables, frames):
    """Keyframe `tables` (list of {frame: pose}) into action `action_name`."""
    act = bpy.data.actions.new(action_name)
    act.use_fake_user = True
    A.animation_data_create()
    A.animation_data.action = act
    # Union of the POSE BONE names across all tables (the tables themselves
    # are keyed by frame NUMBER — deriving bones from tables[0].keys() would
    # yield frame indices and key identity rotations, the defect shipped in
    # the original E07d export, fixed here and re-exported during issue #10).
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
    """poses: list of keyframe poses evenly spread over the loop; the final
    frame repeats the first pose for a seamless wrap.
    Issue #54 defect note: the original implementation keyed pose `i` at
    frame `i`, collapsing every loop clip to a handful of frames (fall came
    out as a 0.04 s static T-pose that played for the whole dead window)."""
    n = max(2, round(dur_s * FPS))
    frames = list(range(n + 1))
    # Pose `i` lands at frame i·n/|poses|; the last pose slot wraps to the
    # first pose so frame n closes the cycle (the caller's pose list does not
    # need to end with a duplicate).
    tables = [{round(i * n / len(poses)): p} for i, p in enumerate(poses)]
    tables.append({n: poses[0]})
    return key_pose(name, tables, frames)

zero = {}

# idle 4 s: heavy breathing, weight shift, visor tic
idle_sw = {'Chest': (0.02, 0, 0), 'Spine': (0.015, 0, 0), 'Head': (-0.02, 0, 0),
           'UpperArm_L': (0, 0, 0.05), 'UpperArm_R': (0, 0, -0.05),
           'VisorBone': (0.25, 0, 0), '__loc__': (0, 0.0)}
idle_sw2 = {'Chest': (-0.02, 0.02, 0), 'Spine': (-0.015, 0, 0), 'Head': (0.02, 0.02, 0),
            'UpperArm_L': (0, 0, -0.05), 'UpperArm_R': (0, 0, 0.05),
            'VisorBone': (-0.15, 0, 0), '__loc__': (0, -0.012)}
loop('idle', [zero, idle_sw, zero, idle_sw2], 4.0)

# walk 1.2 s: measured work gait
swing_w = 0.45
walk1 = {'UpperLeg_L': (swing_w, 0, 0), 'UpperLeg_R': (-swing_w, 0, 0),
         'LowerLeg_L': (0, 0, 0), 'LowerLeg_R': (0.5, 0, 0),
         'Foot_L': (-0.15, 0, 0), 'Foot_R': (0.15, 0, 0),
         'UpperArm_L': (-0.3, 0, 0), 'UpperArm_R': (0.3, 0, 0),
         'Spine': (0.05, 0, 0.04), '__loc__': (0, -0.02)}
walk2 = {'UpperLeg_L': (-swing_w, 0, 0), 'UpperLeg_R': (swing_w, 0, 0),
         'LowerLeg_L': (0.5, 0, 0), 'LowerLeg_R': (0, 0, 0),
         'Foot_L': (0.15, 0, 0), 'Foot_R': (-0.15, 0, 0),
         'UpperArm_L': (0.3, 0, 0), 'UpperArm_R': (-0.3, 0, 0),
         'Spine': (0.05, 0, -0.04), '__loc__': (0, 0.01)}
mid = {'__loc__': (0, 0.03)}
loop('walk', [walk1, mid, walk2, mid], 1.2)

# run 0.7 s: heavy trot, forward lean, coat wind
swing_r = 0.85
run1 = {'Spine': (0.18, 0, 0.06), 'Chest': (0.08, 0, 0),
        'UpperLeg_L': (swing_r, 0, 0), 'UpperLeg_R': (-swing_r, 0, 0),
        'LowerLeg_L': (0.2, 0, 0), 'LowerLeg_R': (1.0, 0, 0),
        'Foot_L': (-0.2, 0, 0), 'Foot_R': (0.2, 0, 0),
        'UpperArm_L': (-0.9, 0, 0), 'UpperArm_R': (0.9, 0, 0),
        'LowerArm_L': (-0.5, 0, 0), 'LowerArm_R': (-0.5, 0, 0), '__loc__': (0, -0.03)}
run2 = dict(run1)
run2['UpperLeg_L'] = (-swing_r, 0, 0)
run2['UpperLeg_R'] = (swing_r, 0, 0)
run2['LowerLeg_L'] = (1.0, 0, 0)
run2['LowerLeg_R'] = (0.2, 0, 0)
run2['UpperArm_L'] = (0.9, 0, 0)
run2['UpperArm_R'] = (-0.9, 0, 0)
loop('run', [run1, run2], 0.7)

# jump 0.5 s: crouch -> impulse (one shot, in place)
jump_tables = [
    {0: {'Spine': (0.25, 0, 0), 'Chest': (0.1, 0, 0),
         'UpperLeg_L': (0.7, 0, 0), 'UpperLeg_R': (0.7, 0, 0),
         'LowerLeg_L': (0.9, 0, 0), 'LowerLeg_R': (0.9, 0, 0),
         '__loc__': (0, -0.22)}},
    {6: {'Spine': (-0.05, 0, 0), 'Chest': (0, 0, 0),
         'UpperArm_L': (0, 0, 0.6), 'UpperArm_R': (0, 0, -0.6),
         'UpperLeg_L': (0.05, 0, 0), 'UpperLeg_R': (0.05, 0, 0),
         'Foot_L': (0.4, 0, 0), 'Foot_R': (0.4, 0, 0), '__loc__': (0, 0.08)}},
    {12: zero},
]
key_pose('jump', jump_tables, range(13))

# fall 1 s: arms pressed by airflow, loop
fall_a = {'UpperArm_L': (0, 0, 1.5), 'UpperArm_R': (0, 0, -1.5),
          'LowerArm_L': (-0.2, 0, 0), 'LowerArm_R': (-0.2, 0, 0),
          'UpperLeg_L': (-0.15, 0, 0), 'UpperLeg_R': (0.25, 0, 0),
          'Spine': (-0.08, 0, 0), '__loc__': (0, 0)}
fall_b = dict(fall_a)
fall_b['UpperLeg_L'] = (0.25, 0, 0)
fall_b['UpperLeg_R'] = (-0.15, 0, 0)
loop('fall', [fall_a, fall_b], 1.0)

# land 0.4 s: bent-knee reception (one shot)
land_tables = [
    {0: {'Spine': (0.3, 0, 0), 'UpperLeg_L': (0.8, 0, 0), 'UpperLeg_R': (0.8, 0, 0),
         'LowerLeg_L': (1.0, 0, 0), 'LowerLeg_R': (1.0, 0, 0),
         'UpperArm_L': (0, 0, 0.5), 'UpperArm_R': (0, 0, -0.5), '__loc__': (0, -0.30)}},
    {4: {'Spine': (0.15, 0, 0), 'UpperLeg_L': (0.4, 0, 0), 'UpperLeg_R': (0.4, 0, 0),
         'LowerLeg_L': (0.5, 0, 0), 'LowerLeg_R': (0.5, 0, 0), '__loc__': (0, -0.15)}},
    {10: zero},
]
key_pose('land', land_tables, range(11))

# absorb 1 s: right arm forward, open palm, listening posture (loop)
absorb_a = {'UpperArm_R': (-1.35, 0, -0.15), 'LowerArm_R': (-0.15, 0, 0),
            'Hand_R': (0, 0, 0.2), 'Chest': (0.06, -0.08, 0), 'Head': (0.05, -0.10, 0),
            'VisorBone': (0.5, 0, 0), '__loc__': (0, 0)}
absorb_b = dict(absorb_a)
absorb_b['Chest'] = (0.02, -0.05, 0)
absorb_b['Head'] = (0.02, -0.06, 0)
loop('absorb', [absorb_a, absorb_b], 1.0)

# inject 0.4 s: right palm thrust (one shot)
inject_tables = [
    {0: {'UpperArm_R': (-0.5, 0, -0.1), 'LowerArm_R': (-1.2, 0, 0), '__loc__': (0, 0)}},
    {5: {'UpperArm_R': (-1.5, 0, 0), 'LowerArm_R': (0, 0, 0),
         'Chest': (0, -0.15, 0), 'Spine': (0, -0.1, 0), '__loc__': (0, 0)}},
    {10: {'UpperArm_R': (-1.4, 0, 0), 'LowerArm_R': (0, 0, 0),
          'Chest': (0, -0.12, 0), '__loc__': (0, 0)}},
]
key_pose('inject', inject_tables, range(11))

# pulse 0.8 s: open arms with torso contraction (one shot)
pulse_tables = [
    {0: {'UpperArm_L': (0, 0, 0.3), 'UpperArm_R': (0, 0, -0.3),
         'LowerArm_L': (-0.8, 0, 0), 'LowerArm_R': (-0.8, 0, 0),
         'Chest': (0.1, 0.1, 0), '__loc__': (0, 0)}},
    {10: {'UpperArm_L': (0, 0, 1.2), 'UpperArm_R': (0, 0, -1.2),
          'LowerArm_L': (-0.1, 0, 0), 'LowerArm_R': (-0.1, 0, 0),
          'Chest': (-0.08, -0.05, 0), 'Spine': (-0.05, 0, 0), '__loc__': (0, 0.02)}},
    {19: zero},
]
key_pose('pulse', pulse_tables, range(20))

# hurt 0.5 s: recoil with left-arm guard (one shot)
hurt_tables = [
    {0: {'Spine': (-0.2, 0.15, 0), 'Head': (-0.15, 0.1, 0),
         'UpperArm_L': (-0.9, 0, 0.4), 'LowerArm_L': (-1.5, 0, 0), '__loc__': (0, 0)}},
    {6: {'Spine': (-0.1, 0.08, 0), 'UpperArm_L': (-0.5, 0, 0.3),
         'LowerArm_L': (-1.2, 0, 0), '__loc__': (0, 0)}},
    {12: zero},
]
key_pose('hurt', hurt_tables, range(13))

# calibrate 2 s: leans the Diapason onto a pedestal (one shot)
cal_tables = [
    {0: zero},
    {14: {'UpperArm_R': (-1.1, 0, 0), 'LowerArm_R': (-0.9, 0, 0),
          'Spine': (0.12, -0.08, 0), '__loc__': (0, 0)}},
    {34: {'UpperArm_R': (-1.25, 0, 0), 'LowerArm_R': (-0.3, 0, 0),
          'Spine': (0.18, -0.10, 0), '__loc__': (0, -0.04)}},
    {44: {'UpperArm_R': (-0.6, 0, 0), 'LowerArm_R': (-0.6, 0, 0), '__loc__': (0, 0)}},
    {48: zero},
]
key_pose('calibrate', cal_tables, range(49))

# death 1.5 s: harmonic collapse to the knees (one shot; ends in rest pose)
death_tables = [
    {0: zero},
    {12: {'Spine': (0.25, 0, 0), 'Head': (0.2, 0, 0),
          'UpperLeg_L': (0.9, 0, 0), 'UpperLeg_R': (0.9, 0, 0),
          'LowerLeg_L': (1.3, 0, 0), 'LowerLeg_R': (1.3, 0, 0),
          'UpperArm_L': (0, 0, 0.8), 'UpperArm_R': (0, 0, -0.8), '__loc__': (0, -0.35)}},
    {24: {'Spine': (0.45, 0, 0), 'Head': (0.35, 0, 0),
          'UpperLeg_L': (1.3, 0, 0), 'UpperLeg_R': (1.3, 0, 0),
          'LowerLeg_L': (1.6, 0, 0), 'LowerLeg_R': (1.6, 0, 0),
          'UpperArm_L': (0, 0, 0.2), 'UpperArm_R': (0, 0, -0.2), '__loc__': (0, -0.55)}},
    {30: {'Spine': (0.5, 0.1, 0), 'Head': (0.5, 0.15, 0),
          'UpperArm_L': (-0.4, 0, 0.5), 'UpperArm_R': (-0.4, 0, -0.5),
          'LowerArm_L': (-0.8, 0, 0), 'LowerArm_R': (-0.8, 0, 0), '__loc__': (0, -0.6)}},
    {36: zero},
]
key_pose('death', death_tables, range(37))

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
    # b/w silhouette gate (CHR-01 acceptance 1): workbench, flat black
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
    # camera framing the full figure from a front-quarter view
    cam_data = bpy.data.cameras.new('SilCam')
    cam = bpy.data.objects.new('SilCam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (2.0, -3.0, 1.0)
    cam_data.lens = 40
    target = bpy.data.objects.new('SilTarget', None)
    target.location = (0, 0, 0.95)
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
    print('CHR-01 exported OK')

# report tri count of the source mesh
tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
print(f'KaelMesh tris (pre-export): {tris}')
