"""ENM-03 — Torreta Reflectora (enemy.searchlight-turret).

Builds the NON-rigged searchlight turret per
docs/blender/enemigos/ENM-03-torreta-reflectora.md and exports
public/models/enemies/searchlight-turret.glb (no armature — the game FSM
rotates the Object3D joints: BaseYaw (yaw) / ArmPitch (pitch)).

Exact node hierarchy (prompt): FUR_ENM_03_Turret → WallMount → BaseYaw →
ArmPitch → Searchlight → LensNode, plus MotorHousing (under BaseYaw, the
absorbable ~48 Hz emitter anchor). LensNode sits at the front-face center:
the game raycasts the real beam from it along the lens forward (-Y in
Blender = +Z in glTF, watcher convention).

No clips: the sweep is procedural (FSM + rotor nodes), per the prompt.

Run:
  Blender -b -P scripts/blender/enm03_searchlight_turret.py                # build + export
  Blender -b -P scripts/blender/enm03_searchlight_turret.py -- --silhouette out.png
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

OUT_GLB = out_path('public/models/enemies/searchlight-turret.glb')

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SILHOUETTE_OUT = None
if '--silhouette' in argv:
    SILHOUETTE_OUT = argv[argv.index('--silhouette') + 1]

# ---------------------------------------------------------------- clean scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

# ---------------------------------------------------------------- materials
# Prompt: max 3 — BronzeDark (foco) / IronCast (base+motor) / GlassAmber
# (lente+visor, emissive 2).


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


M_BRONZE = mat('FUR_Mat_BronzeDark', '#6E5A28', 0.4, 0.85)
M_IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.45, 0.9)
M_GLASS = mat('FUR_Mat_GlassAmber', '#D8B84A', 0.15, 0.0, emissive=2.0)

# ------------------------------------------------------------------ helpers
# Local frames: forward = -Y, up = +Z (Blender). Wall plane behind +Y.
PART_NAMES = []
PIVOTS = []


def box(name, sx, sy, sz, loc, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    PART_NAMES.append(name)
    return ob


def cyl(name, r, depth, loc, material, rot=(0, 0, 0), verts=14):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth,
                                        location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    PART_NAMES.append(name)
    return ob


def pivot(name, loc):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.06
    e.empty_display_type = 'PLAIN_AXES'
    scene.collection.objects.link(e)
    e.location = loc
    PIVOTS.append(e)
    return e


# Pivot chain at their JOINT centers (prompt acceptance 1):
#   BaseYaw   — yaw joint, drum axis center (up off the plate, off the wall)
#   ArmPitch  — pitch joint, top of the yaw drum
#   Searchlight — trunnion axis center (front end of the C-yoke)
#   LensNode  — front-face center of the focus (beam origin)
WALL_Y = 0.1          # wall plate front face
# ABSOLUTE joint positions (documented); child pivots store the offset
# RELATIVE to their parent (the hierarchy nests them — absolute locations
# would double-count):
#   WallMount  (0, 0, 0)   plate center, wall plane
#   BaseYaw    (0, 0.45, 0.42)   yaw joint, drum axis center
#   ArmPitch   (0, 0.45, 0.72)   pitch joint, top of the drum  → rel (0, 0, 0.30)
#   Searchlight (0, -0.28, 0.72)  trunnion center              → rel (0, -0.73, 0)
#   LensNode   (0, -0.82, 0.72)  front-face center            → rel (0, -0.54, 0)
#   MotorHousing (0.3, 0.45, 0.42) motor axis                 → rel (0.3, 0, 0)
BASE_YAW = pivot('BaseYaw', (0.0, 0.45, 0.42))
ARM_PITCH = pivot('ArmPitch', (0.0, 0.0, 0.30))
SEARCHLIGHT = pivot('Searchlight', (0.0, -0.73, 0.0))
LENS_NODE = pivot('LensNode', (0.0, -0.54, 0.0))
MOTOR = pivot('MotorHousing', (0.3, 0.0, 0.0))

# ---------------------------------------------------------------- WallMount
# Mural plate 0.6×0.6×0.1 with 6 bolts + fan reinforcing ribs.
box('MountPlate', 0.6, 0.1, 0.6, (0.0, 0.05, 0.72), M_IRON)
for bx in (-0.22, 0.0, 0.22):
    for bz in (0.5, 0.94):
        cyl(f'MountBolt_{bx}_{bz}'.replace('-', 'm').replace('.', '_'), 0.03, 0.05,
            (bx, WALL_Y + 0.02, bz), M_IRON, rot=(1.5708, 0, 0), verts=8)
# Fan ribs: 5 thin slabs spreading down from the plate to the wall.
for i, ang in enumerate((-0.6, -0.3, 0.0, 0.3, 0.6)):
    box(f'MountRib_{i}', 0.05, 0.5, 0.06,
        (math.sin(ang) * 0.28, 0.1, 0.42 - abs(math.sin(ang)) * 0.1),
        M_IRON, rot=(0, ang, 0))
# Neck: short bracket plate → yaw joint.
box('MountNeck', 0.16, 0.3, 0.14, (0.0, 0.32, 0.5), M_IRON, rot=(1.2, 0, 0))
box('MountNeckTop', 0.16, 0.16, 0.1, (0.0, 0.36, 0.6), M_IRON)

# ---------------------------------------------------------------- CableRun
# Armored cable: 3 segments wall → base + 2 clamp rings.
cyl('CableSeg1', 0.03, 0.42, (0.14, 0.14, 0.6), M_IRON, rot=(0.9, -0.5, 0), verts=8)
cyl('CableSeg2', 0.03, 0.4, (0.2, 0.3, 0.5), M_IRON, rot=(1.4, -0.3, 0), verts=8)
cyl('CableClamp1', 0.045, 0.04, (0.13, 0.12, 0.66), M_BRONZE, rot=(0.9, -0.5, 0), verts=8)
cyl('CableClamp2', 0.045, 0.04, (0.2, 0.3, 0.5), M_BRONZE, rot=(1.4, -0.3, 0), verts=8)

# ---------------------------------------------------------------- BaseYaw (drum)
# Drum Ø0.4 × 0.35 with radiator ribs + visible motor (MotorHousing node).
cyl('YawDrum', 0.2, 0.35, (0.0, 0.45, 0.42), M_IRON, verts=16)
for i, z in enumerate((0.3, 0.42, 0.54)):
    cyl(f'YawRib_{i}', 0.215, 0.03, (0.0, 0.45, z), M_BRONZE, verts=16)
cyl('YawCapTop', 0.21, 0.04, (0.0, 0.45, 0.62), M_BRONZE, verts=16)
# Motor: finned cylinder + small inspection handwheel at +X of the drum.
cyl('MotorBody', 0.09, 0.24, (0.3, 0.45, 0.42), M_IRON, rot=(0, 1.5708, 0), verts=12)
for i in range(5):
    a = i * math.tau / 5
    box(f'MotorFin_{i}', 0.22, 0.02, 0.05,
        (0.3 + math.cos(a) * 0.1, 0.45 + math.sin(a) * 0.1, 0.42),
        M_IRON, rot=(0, 0, a))
cyl('MotorWheelRim', 0.055, 0.02, (0.42, 0.45, 0.42), M_BRONZE, rot=(0, 1.5708, 0), verts=12)
cyl('MotorWheelHub', 0.02, 0.05, (0.44, 0.45, 0.42), M_BRONZE, rot=(0, 1.5708, 0), verts=8)
for i in range(3):
    a = i * math.tau / 3
    box(f'MotorSpoke_{i}', 0.05, 0.02, 0.015,
        (0.43, 0.45 + math.sin(a) * 0.03, 0.42 + math.cos(a) * 0.03),
        M_BRONZE, rot=(a, 1.5708, 0))

# ---------------------------------------------------------------- ArmPitch (C-yoke)
# Yoke base on the drum cap + two side arms (0.7 m) straddling the focus.
box('YokeBase', 0.26, 0.26, 0.08, (0.0, 0.45, 0.68), M_BRONZE)
box('YokeArmL', 0.05, 0.62, 0.14, (-0.335, -0.06, 0.72), M_BRONZE, rot=(0, 0.18, 0))
box('YokeArmR', 0.05, 0.62, 0.14, (0.335, -0.06, 0.72), M_BRONZE, rot=(0, -0.18, 0))
box('YokeGussetL', 0.04, 0.2, 0.2, (-0.24, 0.2, 0.7), M_BRONZE, rot=(0.4, 0.3, 0))
box('YokeGussetR', 0.04, 0.2, 0.2, (0.24, 0.2, 0.7), M_BRONZE, rot=(0.4, -0.3, 0))
# Trunnion pins (pivot axles for the focus, X axis).
cyl('TrunnionL', 0.04, 0.08, (-0.315, -0.28, 0.72), M_IRON, rot=(0, 1.5708, 0), verts=10)
cyl('TrunnionR', 0.04, 0.08, (0.315, -0.28, 0.72), M_IRON, rot=(0, 1.5708, 0), verts=10)

# ---------------------------------------------------------------- Searchlight
# Focus Ø1.2: short cylindrical housing (0.5 deep), ventilated back, 24
# louver slats as concentric rings (8 rings × 3 slats), amber eye lens Ø0.15.
cyl('FocusHousing', 0.6, 0.5, (0.0, -0.53, 0.72), M_BRONZE, rot=(1.5708, 0, 0), verts=24)
cyl('FocusBackPlate', 0.55, 0.06, (0.0, -0.31, 0.72), M_IRON, rot=(1.5708, 0, 0), verts=24)
# Back ventilation: 8 angled fins radiating behind the back plate.
for i in range(8):
    a = i * math.tau / 8
    box(f'FocusVent_{i}', 0.02, 0.12, 0.18,
        (math.cos(a) * 0.42, -0.26, 0.72 + math.sin(a) * 0.42),
        M_IRON, rot=(a, 0.35, 0))
# Front bezel ring + 24 louver slats: 8 concentric rings × 3 staggered slats.
cyl('FocusBezel', 0.62, 0.05, (0.0, -0.79, 0.72), M_IRON, rot=(1.5708, 0, 0), verts=24)
ring_r = (0.16, 0.24, 0.32, 0.40, 0.48, 0.55)
for ri, r in enumerate(ring_r):
    for s in range(3):
        y = -0.775 - s * 0.022
        cyl(f'Louver_{ri}_{s}', r, 0.018, (0.0, y, 0.72), M_IRON,
            rot=(1.5708, 0, 0), verts=24)
# Central amber eye lens (Ø0.15 = the visible "ocular" visor) + glass ring.
cyl('LensEye', 0.075, 0.02, (0.0, -0.81, 0.72), M_GLASS, rot=(1.5708, 0, 0), verts=16)
cyl('LensGlass', 0.13, 0.015, (0.0, -0.805, 0.72), M_GLASS, rot=(1.5708, 0, 0), verts=24)

# ---------------------------------------------------------------- pivots/parents
# Join each joint group into ONE mesh (draw-call budget) and bind it to its
# joint pivot, keeping world transforms (identity-rotation parents).
WALL_MOUNT = pivot('WallMount', (0.0, 0.0, 0.0))
MOTOR.parent = BASE_YAW
PIVOTS[1].parent = BASE_YAW
PIVOTS[2].parent = ARM_PITCH
PIVOTS[3].parent = SEARCHLIGHT
BASE_YAW.parent = WALL_MOUNT


def join_group(prefixes, mesh_name):
    parts = [bpy.data.objects[n] for n in PART_NAMES if n.startswith(prefixes)]
    bpy.ops.object.select_all(action='DESELECT')
    for ob in parts:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    mesh = bpy.context.active_object
    mesh.name = mesh_name
    return mesh


def bind(mesh, parent):
    mesh.parent = parent
    mesh.matrix_parent_inverse = parent.matrix_world.inverted()


mount_mesh = join_group(('Mount', 'Cable'), 'WallMountMesh')
yaw_mesh = join_group(('Yaw', 'Motor'), 'BaseYawMesh')
pitch_mesh = join_group(('Yoke', 'Trunnion'), 'ArmPitchMesh')
light_mesh = join_group(('Focus', 'Louver', 'Lens'), 'SearchlightMesh')

bind(mount_mesh, WALL_MOUNT)
bind(yaw_mesh, BASE_YAW)
bind(pitch_mesh, ARM_PITCH)
bind(light_mesh, SEARCHLIGHT)

# Root: single empty root per the naming convention.
root = bpy.data.objects.new('FUR_ENM_03_Turret', None)
root.empty_display_size = 0.1
scene.collection.objects.link(root)
WALL_MOUNT.parent = root

# Apply transforms (identity scales already; rotations baked in meshes).
bpy.context.view_layer.update()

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
    scene.render.resolution_x = 960
    scene.render.resolution_y = 640
    scene.render.filepath = SILHOUETTE_OUT
    scene.world = bpy.data.worlds.new('SilWhite')
    scene.world.color = (1, 1, 1)
    cam_data = bpy.data.cameras.new('SilCam')
    cam = bpy.data.objects.new('SilCam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (2.2, -2.4, 1.4)
    cam_data.lens = 50
    target = bpy.data.objects.new('SilTarget', None)
    target.location = (0, 0, 0.6)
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
        export_draco_mesh_compression_enable=False,
        export_draco_mesh_compression_level=7,
        export_cameras=False,
        export_lights=False,
    )
    print('ENM-03 exported OK')

tris = sum(len(o.data.polygons) for o in (mount_mesh, yaw_mesh, pitch_mesh, light_mesh))
print(f'Turret tris (pre-export): {tris}')
print('Nodes:', [o.name for o in (WALL_MOUNT, BASE_YAW, ARM_PITCH, SEARCHLIGHT, LENS_NODE, MOTOR)])
