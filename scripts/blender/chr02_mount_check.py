"""CHR-02 mount check — composite Kael + Diapasón on the ForkMount.

Imports both .glb files, parents FUR_CHR_02_Diapason to Kael's ForkMount
anchor keeping its world transform, applies the indicator rotation state for
a given active slot (same rule as src/scene/DiapasonTool.tsx), and renders a
verification image (acceptance: "the active slot is readable on the model").

Run:
  Blender -b -P scripts/blender/chr02_mount_check.py -- \
      --active 1 --out docs/blender/personajes/CHR-02-diapason-mount.png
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
from mathutils import Matrix

ROOT = out_path('public/models/chars')

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ACTIVE = int(argv[argv.index('--active') + 1]) if '--active' in argv else 0
OUT = argv[argv.index('--out') + 1] if '--out' in argv else '/tmp/diapason_mount.png'

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# import character + tool
bpy.ops.import_scene.gltf(filepath=f'{ROOT}/kael.glb')
bpy.ops.import_scene.gltf(filepath=f'{ROOT}/diapason.glb')

kael_root = next(o for o in scene.objects if o.name.startswith('FUR_CHR_01'))
tool_root = next(o for o in scene.objects if o.name.startswith('FUR_CHR_02'))
fork_mount = next(o for o in scene.objects if o.name == 'ForkMount')

# Place the tool at the ForkMount anchor's world transform (geometric mount;
# parenting to a bone-parented empty uses bone-relative space, which the
# runtime does not need — three.js attaches by world matrices).
bpy.context.view_layer.update()
print('ForkMount world pos:', tuple(round(v, 3) for v in fork_mount.matrix_world.translation))
# ForkMount's local +Y points OUT of the forearm (chr01_kael.py); the tool's
# +Y points toward the hand — correct with a -90 deg rotation about the
# anchor's local X (documented for the E07d part 4 runtime mount).
tool_root.matrix_world = fork_mount.matrix_world @ Matrix.Rotation(-math.pi / 2, 4, 'X')
bpy.context.view_layer.update()
print('tool world pos:', tuple(round(v, 3) for v in tool_root.matrix_world.translation))
plate = next((o for o in scene.objects if 'ForkMountPlate' in o.name), None)
if plate:
    print('plate world pos:', tuple(round(v, 3) for v in plate.matrix_world.translation),
          'dims:', tuple(round(v, 3) for v in plate.dimensions))
print('tool bbox:', tuple((round(a, 3), round(b, 3)) for a, b in zip(*[list(v) for v in
      (tool_root.matrix_world.translation, tool_root.matrix_world.translation)])))
from mathutils import Vector


def walko(o):
    yield o
    for c in o.children:
        yield from walko(c)


pts = []
for o in walko(tool_root):
    if o.type == 'MESH':
        pts += [o.matrix_world @ Vector(c) for c in o.bound_box]
mins = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
maxs = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
print('tool world bbox min/max:', tuple(round(v, 3) for v in mins), tuple(round(v, 3) for v in maxs))

# indicator state: active window flush, inactive yawed 60 deg; flag at 45 deg
for i in range(3):
    node = scene.objects[f'IndicatorSlot{i}']
    node.rotation_euler = (0, 0, 0 if i == ACTIVE else math.radians(60))
scene.objects['ActiveSlotFlag'].rotation_euler = (0, 0, math.radians(45))

# world + light + camera
world = bpy.data.worlds.new('W')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.85, 0.85, 0.85, 1)
world.node_tree.nodes['Background'].inputs[1].default_value = 0.5
scene.world = world
scene.render.engine = 'BLENDER_EEVEE'
scene.render.film_transparent = False
scene.render.resolution_x = 800
scene.render.resolution_y = 1000
sun_data = bpy.data.lights.new('Sun', type='SUN')
sun_data.energy = 2.5
sun = bpy.data.objects.new('Sun', sun_data)
sun.rotation_euler = (0.7, 0.15, 0.5)
scene.collection.objects.link(sun)

cam_data = bpy.data.cameras.new('Cam')
cam = bpy.data.objects.new('Cam', cam_data)
scene.collection.objects.link(cam)
cam.location = (1.6, -0.5, 1.25)
cam_data.lens = 55
target = bpy.data.objects.new('Target', None)
target.location = (0.35, 0.3, 0.95)  # right forearm area
scene.collection.objects.link(target)
con = cam.constraints.new(type='TRACK_TO')
con.target = target
scene.camera = cam

scene.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print(f'mount check rendered to {OUT}')
