"""CHR-01 retarget — Mixamo mocap -> Juan armature (issue #58, part 2).

Rebuilds the Juan scene by exec()ing scripts/blender/chr01_juan.py in-process
(with FUR_JUAN_NO_EXPORT=1 so the base script skips its own export), imports
the 5 Mixamo locomotion FBX clips from assets-src/mixamo/, retargets their
animation onto the existing JuanRig armature and replaces the 5 canonical
locomotion actions (idle, walk, run, jump, fall) before exporting the SAME
public/models/chars/juan.glb with the SAME exporter settings (Draco 7,
ACTIONS mode).

Why exec() instead of importing the exported .glb: the builder is the single
source of truth for the rig (bone rest matrices, anchors, materials); reusing
it guarantees the armature/mesh/anchors stay byte-compatible and avoids
glTF import round-trip artifacts on the skin weights. The guard added to
chr01_juan.py keeps its default behaviour unchanged. Animation data only:
the armature, hierarchy, skinning, mesh, materials and anchor nodes are
NEVER touched by this script.

Method (per-frame WORLD-SPACE MOTION DELTA transfer, issue #81 fix):
  for every mapped bone pair (source s -> target t) and every output frame:
      q_t = (q_s * inverse(q_stance_s)) * q_rest_t   (quaternions, world space)
  where q_s is the source bone's current WORLD rotation (sampled by setting
  the scene frame; the Mixamo object matrix baked into the FBX — scale 0.01
  cm->m and Rx(+90) Y-up->Z-up — is included via matrix_world decompose) and
  q_stance_s is the source's world rotation in the neutral standing pose
  sampled from the idle clip's mid frame (capture_stance). The parenthesized
  factor is therefore the source bone's WORLD-SPACE motion delta away from
  the stance, which is applied DIRECTLY to the target bone's rest world
  rotation: at the stance the target reproduces its rest pose, and every
  delta keeps its WORLD axis (a forward leg swing about world X stays about
  world X) regardless of the roll conventions of either rig.
  (Issue #81: the previous transfer composed q_align @ q_s with
  q_align = q_rest_t * inverse(q_stance_s) — a full FRAME transform between
  the two bones. Juan's leg bones carry an edit roll ~175 deg apart from the
  Mixamo legs (both point down, rolled half a turn), so that q_align is a
  ~180 deg yaw: conjugating each frame's world delta through it inverted the
  horizontal leg swing and Juan walked with the legs stepping BACKWARDS.
  Applying the delta without the frame transform keeps the swing direction.)
  Both rigs face -Y in Blender, so the world deltas transfer unmirrored.
  The stance reference (not the FBX bind rest) is still what makes this
  work: the Mixamo bind rest is a T-pose while every clip poses the arms
  down, so a bind-rest reference would bake the "lower the arms from
  T-pose" delta into the target. Chest also absorbs the delta of
  mixamorig:Spine2 (Juan has one fewer spine bone).
  Local rotations + the Hips translation are solved from the desired
  armature-space matrices (top-down, parents first) and keyed as XYZ euler,
  matching the convention of the 12 procedural clips in chr01_juan.py.

Bone map (documented; Mixamo source -> Juan target):
  mixamorig:Hips        -> Hips
  mixamorig:Spine       -> Spine
  mixamorig:Spine1      -> Chest      (+ extra delta of mixamorig:Spine2)
  mixamorig:Neck        -> Neck
  mixamorig:Head        -> Head
  mixamorig:LeftShoulder  -> Shoulder_R   }
  mixamorig:LeftArm       -> UpperArm_R   }
  mixamorig:LeftForeArm   -> LowerArm_R   }  NOTE: Juan's L/R bone labels are
  mixamorig:LeftHand      -> Hand_R       }  mirrored with respect to the
  mixamorig:RightShoulder -> Shoulder_L   }  anatomical sides (chr01_juan.py
  mixamorig:RightArm      -> UpperArm_L   }  authors L at world -X while the
  mixamorig:RightForeArm  -> LowerArm_L   }  character faces -Y, whose left
  mixamorig:RightHand     -> Hand_L       }  is world +X). The map is BY
                                             WORLD SIDE (Mixamo Left is at
                                             world +X -> Juan *_R), so the
                                             motion transfers unmirrored.
  mixamorig:LeftUpLeg   -> UpperLeg_R     } same side swap for the legs
  mixamorig:LeftLeg     -> LowerLeg_R     }
  mixamorig:LeftFoot    -> Foot_R         }
  mixamorig:RightUpLeg  -> UpperLeg_L     }
  mixamorig:RightLeg    -> LowerLeg_L     }
  mixamorig:RightFoot   -> Foot_L         }
Unmapped: VisorBone (keyed at identity, like the procedural clips) and all
Mixamo-only bones (fingers, eyes, skirt, Toe/HeadTop ends, ...).

In-place correction: the Hips armature-space position is forced to
(x=0, y=0) every frame (no root motion — the controller moves the body);
only the vertical bob survives, offset over the Juan Hips rest height
(z = 1.00 + delta_bob). Facing and scale are inherited from the FBX object
matrix handling above (both characters face -Y in Blender; Juan's -Y facing
is what the glTF exporter converts to the engine-facing +Z).

Frame rate/duration: source clips are 30 fps; output frames are resampled at
the scene rate (24 fps, same as every existing clip): n = round(duration_s *
24). idle/walk/run are closed loops (the first pose is re-keyed on the last
frame); jump is a one-shot (trimmed to the takeoff); fall is a loop
trimmed to the airborne segment of Mixamo's "Falling to Landing" (the
touchdown is the procedural `land` clip's job). VisorBone carries identity
rotations in all 5 new clips so all 20 bones keep complete fcurves (same
convention as the
procedural clips after issue #61).

Run:
  Blender -b -P scripts/blender/chr01_juan_retarget.py
Idempotent: every run wipes the scene via read_factory_settings, rebuilds
from scratch and overwrites the same .glb.
"""
import os
from statistics import median

# Skip the base script's export BEFORE exec()ing it (it reads the env at its
# export block, but setting it early is harmless and self-documenting).
os.environ['FUR_JUAN_NO_EXPORT'] = '1'

import bpy  # noqa: E402
from mathutils import Matrix, Quaternion  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SRC_SCRIPT = os.path.join(HERE, 'chr01_juan.py')
MIXAMO_DIR = os.path.join(HERE, '..', '..', 'assets-src', 'mixamo')

SRC_FPS = 30

# (mixamo bone, juan bone) rotation transfers. The *_L/*_R crossing is the
# documented world-side mapping (see module docstring).
BONE_MAP = [
    ('mixamorig:Hips', 'Hips'),
    ('mixamorig:Spine', 'Spine'),
    ('mixamorig:Spine1', 'Chest'),
    ('mixamorig:Neck', 'Neck'),
    ('mixamorig:Head', 'Head'),
    ('mixamorig:LeftShoulder', 'Shoulder_R'),
    ('mixamorig:LeftArm', 'UpperArm_R'),
    ('mixamorig:LeftForeArm', 'LowerArm_R'),
    ('mixamorig:LeftHand', 'Hand_R'),
    ('mixamorig:RightShoulder', 'Shoulder_L'),
    ('mixamorig:RightArm', 'UpperArm_L'),
    ('mixamorig:RightForeArm', 'LowerArm_L'),
    ('mixamorig:RightHand', 'Hand_L'),
    ('mixamorig:LeftUpLeg', 'UpperLeg_R'),
    ('mixamorig:LeftLeg', 'LowerLeg_R'),
    ('mixamorig:LeftFoot', 'Foot_R'),
    ('mixamorig:RightUpLeg', 'UpperLeg_L'),
    ('mixamorig:RightLeg', 'LowerLeg_L'),
    ('mixamorig:RightFoot', 'Foot_L'),
]

# Clip name -> (fbx stem, close loop by re-keying frame 0 on the last frame,
# max duration cap in seconds, start-trim mode). idle's Mixamo source is
# ~10 s; the canonical idle cadence (chr01_juan.py / SPEC 06 §1.3) is 4 s, so
# it is trimmed and loop-closed. Feet that sink below the floor are corrected
# per clip by a vertical hips offset (see GROUND_CONTACT_Z). The jump's start
# trim ('launch') cuts the crouch anticipation: the Mixamo jump spends 0.4 s
# sinking into a crouch before leaving the ground, and playing that at the
# speed needed to fit the controller's 0.35 s rise window was frantic
# (issue #58 review round 2). Starting the baked clip at the crouch bottom
# lets the rise play at ~natural speed and still reach its apex inside the
# controller's rise window.
CLIPS = {
    'idle': ('idle', True, 4.0, None),
    'walk': ('walk', True, None, None),
    'run': ('run', True, None, None),
    'jump': ('jump_start', False, None, 'launch'),
    # fall_loop.fbx is Mixamo's "Falling to Landing" (issue #58 review
    # round 3; supersedes the first fall.fbx, whose motion was a collapse
    # to the floor): an airborne fall that ends with the touchdown. Only
    # the AIRBORNE segment is baked (start-trim 'airborne', loop-closed) —
    # the touchdown is covered by the procedural `land` clip.
    'fall': ('fall_loop', True, None, 'airborne'),
}

# Ankle height at proper ground contact (rest ankle is 0.10 m; the sole is
# 0.10 m thick, so ~0.06 m reads as planted). Every clip is shifted up by
# (GROUND_CONTACT_Z - min foot z), clamped to [0, 0.15] m so contact frames
# touch the floor without inflating the jump apex unrealistically.
GROUND_CONTACT_Z = 0.06

# Lower-foot world height below which the fall source counts as touching
# down (the 'airborne' start trim cuts just before this).
GROUND_PROXIMITY_M = 0.2

# ------------------------------------------------------------------ rebuild
# exec() the builder in this namespace: we inherit scene, arm_ob, FPS,
# OUT_GLB, the exporter settings and the 12 procedural actions.
with open(SRC_SCRIPT, encoding='utf-8') as f:
    exec(compile(f.read(), SRC_SCRIPT, 'exec'))

juan = bpy.data.objects['JuanRig']
hips_rest_z = juan.data.bones['Hips'].head_local.z  # 1.00

# ------------------------------------------------------- retarget machinery
def rot_quat(m):
    """Rotation quaternion of a 4x4 matrix (safe for non-uniform input)."""
    return m.decompose()[1]


CANONICAL_CLIPS = set(CLIPS) | {
    'land', 'absorb', 'inject', 'pulse', 'hurt', 'calibrate', 'death'}


def clear_mixamo_data():
    """Remove imported Mixamo objects/actions so nothing leaks into the glb."""
    for ob in list(bpy.data.objects):
        if ob.type != 'EMPTY' and ob.name not in ('JuanRig', 'JuanMesh'):
            bpy.data.objects.remove(ob, do_unlink=True)
    for act in list(bpy.data.actions):
        if act.name not in CANONICAL_CLIPS:
            bpy.data.actions.remove(act)
    bpy.data.orphans_purge(do_recursive=True)


def capture_stance(fbx_name):
    """Sample the source's NEUTRAL STANCE world rotations from the idle clip.

    The Mixamo bind rest is a T-pose (LeftArm bone Y along world +X), while
    every clip poses the arms down (bone Y along world -Z at frame 1 of the
    idle). Aligning the retarget to the BIND rest would compose the "lower
    the arms from T-pose" world delta onto Juan's arms-down rest and swing
    the arms backwards/outwards (review defect of issue #58). The idle clip's
    mid frame is a natural standing pose shared by all Mixamo clips, so it is
    the correct neutral: at the stance the target reproduces its rest.
    """
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=os.path.join(MIXAMO_DIR, fbx_name + '.fbx'))
    src_ob = next(o for o in set(bpy.data.objects) - before if o.type == 'ARMATURE')
    f_start, f_end = src_ob.animation_data.action.frame_range
    frame = (f_start + f_end) / 2
    scene.frame_set(frame=int(frame), subframe=frame - int(frame))
    names = [s for s, _ in BONE_MAP] + ['mixamorig:Spine2']
    stance = {
        n: (src_ob.matrix_world @ src_ob.pose.bones[n].matrix).decompose()[1]
        for n in names
    }
    src_ob.animation_data_clear()
    clear_mixamo_data()
    return stance


def retarget_clip(clip_name, fbx_name, close_loop, dur_cap, stance_q):
    """Import one Mixamo FBX, bake a retargeted Juan action, clean up."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=os.path.join(MIXAMO_DIR, fbx_name + '.fbx'))
    src_ob = next(o for o in set(bpy.data.objects) - before if o.type == 'ARMATURE')
    src_arm = src_ob.data

    # Sanity: the source skeleton must be the Mixamo naming we map from.
    missing = [s for s, _ in BONE_MAP if src_arm.bones.get(s) is None]
    if missing:
        raise RuntimeError(f'{fbx_name}.fbx: missing Mixamo bones {missing}')

    # Per-target rest world rotation (armature space == world: the Juan
    # armature object has an identity matrix). The transfer applies the
    # source's world-space motion delta straight onto this rest orientation
    # (issue #81: do NOT route the delta through a frame transform — the
    # rigs' bone rolls differ by ~180 deg on the legs, which inverted the
    # horizontal swing).
    q_rest_t = {}
    for _, t_name in BONE_MAP:
        q_rest_t[t_name] = rot_quat(juan.data.bones[t_name].matrix_local)

    # Chest additionally absorbs the own-delta of mixamorig:Spine2 (Juan has
    # one fewer spine segment), measured FROM THE STANCE so the neutral pose
    # maps to Juan's rest with zero extra twist.
    q_s2_stance_w = stance_q['mixamorig:Spine2']
    s2_pb = src_ob.pose.bones['mixamorig:Spine2']

    # Rest local translation of each target bone (head in parent bone space)
    # so bone lengths stay exactly at rest.
    rest_head_local = {}
    for _, t_name in BONE_MAP:
        bone = juan.data.bones[t_name]
        if bone.parent:
            m = bone.parent.matrix_local.inverted() @ bone.matrix_local
        else:
            m = bone.matrix_local
        rest_head_local[t_name] = m.to_translation()

    # Output frame count from the source action range (30 fps -> scene 24 fps,
    # capped per clip).
    f_start, f_end = src_ob.animation_data.action.frame_range
    start_mode = CLIPS[clip_name][3]
    if start_mode == 'launch':
        # Trim the crouch anticipation: start the baked clip at the hips
        # minimum (crouch bottom / takeoff) before the apex, so the rise can
        # play near natural speed and still reach its apex inside the
        # controller's rise window (issue #58 review round 2).
        zs = []
        for f in range(int(f_start), int(f_end) + 1):
            scene.frame_set(frame=f)
            bpy.context.view_layer.update()
            zs.append((src_ob.matrix_world
                       @ src_ob.pose.bones['mixamorig:Hips'].matrix
                       ).translation.z)
        apex_i = max(range(len(zs)), key=zs.__getitem__)
        launch_i = min(range(apex_i + 1), key=zs.__getitem__)
        f_start += launch_i
        print(f'{clip_name}: trimmed to launch (source frame {launch_i}, '
              f'hips {zs[launch_i]:.2f} -> apex {zs[apex_i]:.2f})')
    elif start_mode == 'airborne':
        # Trim to the AIRBORNE segment (issue #58 review round 3): cut at the
        # last frame before the LOWER foot approaches ground contact, so the
        # baked loop never contains the touchdown (the procedural `land`
        # clip owns it). Detected, not hardcoded: contact threshold 0.2 m on
        # the lower foot's world height.
        feet = []
        for f in range(int(f_start), int(f_end) + 1):
            scene.frame_set(frame=f)
            bpy.context.view_layer.update()
            feet.append(min(
                (src_ob.matrix_world @ src_ob.pose.bones[n].matrix
                 ).translation.z
                for n in ('mixamorig:LeftFoot', 'mixamorig:RightFoot')))
        contact_i = next(
            (i for i, z in enumerate(feet) if z < GROUND_PROXIMITY_M),
            len(feet))
        cut_i = max(0, contact_i - 1)
        f_end = f_start + cut_i
        print(f'{clip_name}: trimmed to airborne (source frames '
              f'{int(f_start)}..{int(f_end)}, lower foot '
              f'{feet[cut_i]:.2f} m, contact from {feet[contact_i]:.2f} m '
              f'at frame {int(f_start) + contact_i})')
    dur_s = (f_end - f_start) / SRC_FPS
    if dur_cap:
        dur_s = min(dur_s, dur_cap)
    n = max(2, round(dur_s * FPS))
    scene.frame_start = 0
    scene.frame_end = n

    def bake(ground_offset):
        """Bake the retargeted action with the given vertical hips offset."""
        act = bpy.data.actions.new(clip_name)
        act.use_fake_user = True
        juan.animation_data_create()
        juan.animation_data.action = act

        for i in range(n + (1 if close_loop else 0)):
            # Close-loop clips re-sample frame 0 on the last key so the cycle
            # wraps seamlessly (same convention as key_pose/loop in the
            # builder).
            src_frame = f_start if (close_loop and i == n) \
                else f_start + i * (f_end - f_start) / n
            scene.frame_set(frame=int(src_frame),
                            subframe=src_frame - int(src_frame))

            # Sample source world rotations (object matrix included).
            q_src = {}
            for s_name, t_name in BONE_MAP:
                q_src[t_name] = (src_ob.matrix_world
                                 @ src_ob.pose.bones[s_name].matrix
                                 ).decompose()[1]
            q_s2 = (src_ob.matrix_world @ s2_pb.matrix).decompose()[1]

            # Top-down bake on the Juan rig.
            new_m = {}
            for s_name, t_name in BONE_MAP:
                pb = juan.pose.bones[t_name]
                # World-space motion delta from the stance, applied to the
                # target's rest world rotation (keeps the delta's world axis).
                q = (q_src[t_name] @ stance_q[s_name].inverted()) @ q_rest_t[t_name]
                if t_name == 'Chest':
                    # extra own-delta of mixamorig:Spine2 (world space),
                    # relative to its stance rotation so the neutral maps to
                    # Juan's rest.
                    q = q @ (q_s2_stance_w.inverted() @ q_s2)
                if t_name == 'Hips':
                    # In place: cancel horizontal motion; vertical bob only,
                    # offset over the Juan rest height. Source bob is already
                    # in meters (world) — amplitude used 1:1 (proportions
                    # match).
                    bob = (src_ob.matrix_world @ src_ob.pose.bones[s_name].matrix
                           ).translation.z - (src_ob.matrix_world
                                              @ src_arm.bones[s_name].matrix_local
                                              ).translation.z
                    m = (Matrix.Translation((0.0, 0.0,
                                             hips_rest_z + ground_offset + bob))
                         @ q.to_matrix().to_4x4())
                else:
                    # Desired armature-space matrix: parent's NEW matrix
                    # applied to the bone's rest head offset, then the desired
                    # world rotation (parent-new-rotation solved out of the
                    # local rot).
                    parent_bone = juan.data.bones[t_name].parent
                    parent_m = new_m[parent_bone.name] if parent_bone \
                        else Matrix.Identity(4)
                    parent_q = rot_quat(parent_m)
                    local_q = parent_q.inverted() @ q
                    m = (parent_m
                         @ Matrix.Translation(rest_head_local[t_name])
                         @ local_q.to_matrix().to_4x4())
                pb.matrix = m
                # Update immediately: pb.matrix decomposes into local euler
                # against the DEPSGRAPH-evaluated parent pose. Without this
                # update the parent is stale (previous frame's pose), so the
                # keyed locals carry the parent's frame delta — most visible
                # as broken loop-closure keys (issue #58 review round 3).
                bpy.context.view_layer.update()
                new_m[t_name] = m  # m is the new armature-space matrix
                pb.keyframe_insert('rotation_euler', frame=i)
                if t_name == 'Hips':
                    pb.keyframe_insert('location', frame=i)

            # VisorBone: identity rotations every frame (complete fcurves,
            # same convention as the procedural clips).
            vpb = juan.pose.bones['VisorBone']
            vpb.rotation_euler = (0.0, 0.0, 0.0)
            vpb.keyframe_insert('rotation_euler', frame=i)
        return act

    act = bake(0.0)

    # Ground-contact correction, measured ON THE JUAN RIG (its leg
    # proportions differ from the Mixamo character, so poses can sink the
    # ankles below the floor). Metric: per-frame lower ankle, MEDIAN over the
    # clip (= the stance/neutral height; a min-based metric would lift the
    # whole clip because of single deep kick/crouch frames). Shift the hips
    # so the median stance reaches GROUND_CONTACT_Z, clamped to [0, 0.2] m.
    stance = []
    for i in range(n + 1):
        scene.frame_set(i)
        bpy.context.view_layer.update()
        stance.append(min((juan.matrix_world
                           @ juan.pose.bones[f].matrix).translation.z
                          for f in ('Foot_L', 'Foot_R')))
    ground_offset = min(0.2, max(0.0, GROUND_CONTACT_Z - median(stance)))
    if ground_offset > 0.0:
        juan.animation_data.action = None
        bpy.data.actions.remove(act)
        act = bake(ground_offset)

    # drop the source action reference and the imported rig
    src_ob.animation_data_clear()
    print(f'{clip_name}: {n + 1} frames @ {FPS} fps '
          f'({(n) / FPS:.2f}s) from {fbx_name}.fbx ({dur_s:.2f}s @ {SRC_FPS}) '
          f'ground_offset={ground_offset:.3f} (median stance {median(stance):.3f})')
    clear_mixamo_data()
    return act


# Replace the 5 locomotion actions; keep the other 7 procedural ones as-is.
juan.animation_data_clear()
for name in ('idle', 'walk', 'run', 'jump', 'fall'):
    old = bpy.data.actions.get(name)
    if old:
        bpy.data.actions.remove(old)

stance_q = capture_stance(CLIPS['idle'][0])

for clip_name, (fbx_name, close_loop, dur_cap, _start_mode) in CLIPS.items():
    retarget_clip(clip_name, fbx_name, close_loop, dur_cap, stance_q)

juan.animation_data.action = None

# Measurement gate: feet world height oscillation + hips in-place check for
# every new clip (the retarget is only correct if the feet stay near z=0 and
# the hips never travel horizontally).
print('--- FK measurement (armature space, meters) ---')
for clip_name in CLIPS:
    juan.animation_data.action = bpy.data.actions[clip_name]
    fr = bpy.data.actions[clip_name].frame_range
    zs, xz = [], []
    for f in range(int(fr[0]), int(fr[1]) + 1):
        scene.frame_set(f)
        bpy.context.view_layer.update()
        zs.append(juan.matrix_world @ juan.pose.bones['Foot_L'].matrix)
        xz.append((juan.matrix_world @ juan.pose.bones['Hips'].matrix).translation)
    foot_min = min(m.translation.z for m in zs)
    foot_max = max(m.translation.z for m in zs)
    hx = [v.x for v in xz]
    hy = [v.y for v in xz]
    hz = [v.z for v in xz]
    print(f'{clip_name}: frames {int(fr[0])}..{int(fr[1])} '
          f'foot_L z [{foot_min:.3f}, {foot_max:.3f}] '
          f'hips x [{min(hx):.4f},{max(hx):.4f}] '
          f'y [{min(hy):.4f},{max(hy):.4f}] '
          f'z [{min(hz):.3f},{max(hz):.3f}]')
juan.animation_data.action = None

# Reset to the rest pose before export: the anchor empties are bone-parented,
# so their exported node transforms are baked from the evaluated pose —
# exporting with a sampled pose would shift them by float epsilon (and
# semantically detach them from the previous export). Animation data only:
# this resets pose channels, never the rest armature.
for pb in juan.pose.bones:
    pb.rotation_euler = (0.0, 0.0, 0.0)
    pb.location = (0.0, 0.0, 0.0)
bpy.context.view_layer.update()

# Restore the scene frame rate before exporting: importing a Mixamo FBX
# silently switches scene.render.fps to the FBX's 30 fps, and the glTF
# exporter converts keyframe frames to seconds using the SCENE rate — with
# 30 fps every clip (the 5 new ones AND the 7 kept procedural ones) was
# exported time-compressed to 24/30 = 0.8x, making the whole animation set
# play 1.25x too fast in the engine (review round 2 of issue #58).
scene.render.fps = FPS
scene.render.fps_base = 1.0

# ------------------------------------------------------------------- export
bpy.ops.object.select_all(action='DESELECT')


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


root = bpy.data.objects['FUR_CHR_01_Juan']
for o in walk(root):
    o.select_set(True)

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
print('CHR-01 retargeted export OK')
