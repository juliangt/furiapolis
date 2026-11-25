"""Stride-speed measurement for Kael's locomotion clips (issue #58, part 3).

Headless-Blender FK measurement of the retargeted Mixamo clips inside the
exported `kael.glb`. Same method as E07d part 5: play each loop clip, sample
both feet's world positions per frame, and measure the horizontal (XY)
displacement of each foot RELATIVE to the armature root (Hips) over one full
loop. The mean of the two feet's path-length-per-loop over the loop duration
is the clip's native stride speed (m/s) — the ground speed a body would need
so the feet do not slide.

The clips are baked in place (no root motion), so the Hips never travel
horizontally and the relative foot motion is exactly the would-be stride.

Usage:
  blender --background --python scripts/blender/chr01_kael_measure_stride.py -- \
      <path/to/kael.glb> [clip ...]

With no clip names, measures the two loop gaits (`walk`, `run`). Prints one
JSON line per clip: {"clip", "durationS", "cycleS", "footPathM", "nativeMps"}.
"""

import json
import sys

import bpy


def import_glb(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    armature = next(
        o for o in set(bpy.data.objects) - before if o.type == 'ARMATURE'
    )
    return armature


def measure_clip(armature, clip_name):
    action = bpy.data.actions.get(clip_name)
    if action is None:
        return {'clip': clip_name, 'error': 'action not found'}

    scene = bpy.context.scene
    scene.frame_start = int(round(action.frame_range[0]))
    scene.frame_end = int(round(action.frame_range[1]))
    fps = scene.render.fps / scene.render.fps_base

    # Slot the action onto the armature (Blender 4.4 action slots; fall back
    # to legacy assignment on older APIs).
    try:
        slot = action.slots[0] if getattr(action, 'slots', None) else None
        armature.animation_data.action = action
        if slot is not None:
            armature.animation_data.action_slot = slot
    except AttributeError:
        armature.animation_data.action = action

    hips = armature.pose.bones['Hips']
    feet = (armature.pose.bones['Foot_L'], armature.pose.bones['Foot_R'])

    # Per-foot horizontal (XY) path length relative to the root, in m.
    paths = [0.0, 0.0]
    prev = None
    for frame in range(scene.frame_start, scene.frame_end + 1):
        scene.frame_set(frame)
        root = (armature.matrix_world @ hips.matrix).translation.copy()
        root.z = 0.0  # horizontal plane only
        cur = [(armature.matrix_world @ foot.matrix).translation.copy() for foot in feet]
        for p in cur:
            p.z = 0.0
        if prev is not None:
            for i in range(2):
                paths[i] += (cur[i] - prev[i]).length
        prev = cur

    duration_s = (scene.frame_end - scene.frame_start) / fps
    # A gait loop = one full cycle (two steps): mean of both feet's paths.
    cycle_path_m = sum(paths) / len(paths)
    return {
        'clip': clip_name,
        'durationS': round(duration_s, 4),
        'cycleS': round(duration_s, 4),
        'footPathM': round(cycle_path_m, 4),
        'nativeMps': round(cycle_path_m / duration_s, 4),
    }


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if not argv:
        print('usage: blender --background --python chr01_kael_measure_stride.py -- <kael.glb> [clips...]')
        sys.exit(2)
    glb_path, clips = argv[0], (argv[1:] or ['walk', 'run'])

    armature = import_glb(glb_path)
    results = [measure_clip(armature, name) for name in clips]
    for r in results:
        print('STRIDE_MEASURE ' + json.dumps(r))


main()
