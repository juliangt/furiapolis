"""GAME-03 — Nodo Turbina (game.node-turbine).

Builds the generic frequency emitter per
docs/blender/sistemas/GAME-03-nodo-turbina.md and exports
public/models/game/node-turbine.glb (Draco level 7).
Run: Blender -b -P scripts/blender/game03_node_turbine.py

Prompt-faithful: 1.8 h x 1.4 w x 0.6 d, origin at base center, band-neutral.
Mount deviation: the wheel AXIS faces +Z (wheel plane in XY) so the emitter
wheel reads head-on to the player; the fork legs still stand "en Y" on the
foundry base. Wheel axis at y 1.25 so EmitNode lands at the FrequencyNode
disc height (1.2 m) when the base sits on the floor.
Named nodes: SupportFork, TurbineWheel (WheelSpin pivot on the axle),
FrequencyDial (DialNeedle pivot at dial center), BeltDrive, MountArm,
EmitNode empty at the wheel center.
"""
import math

import bpy

OUT_GLB = 'public/models/game/node-turbine.glb'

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


BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.75, 0.4)
BELT = mat('FUR_Mat_LeatherBelt', '#3E2F23', 0.85, 0.0)


def box(name, sx, sy, sz, loc, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob


def cyl(name, r, depth, loc, material, rot=(0, 0, 0), verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth,
                                        location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def empty(name, loc):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.15
    e.location = loc
    scene.collection.objects.link(e)
    return e


AXIS_Y = 1.25  # wheel axle height (EmitNode ~ node disc 1.2 m)

root = bpy.data.objects.new('FUR_GAME_03_NodeTurbine', None)
scene.collection.objects.link(root)

# ---------------------------------------------------------------- SupportFork
support = bpy.data.objects.new('SupportFork', None)
support.location = (0, 0, 0)
scene.collection.objects.link(support)
support.parent = root

base_slab = box('BaseSlab', 1.2, 0.28, 0.6, (0, 0.14, 0), IRON)
base_slab.parent = support
for bx in (-0.5, -0.17, 0.17, 0.5):
    bolt = cyl(f'BaseBolt_{bx}', 0.03, 0.08, (bx, 0.3, 0.18), IRON, verts=8)
    bolt.parent = support
# Two fork legs (in Y depth) rising to the axle, plus the axle housing.
for tag, py in (('F', 0.18), ('B', -0.18)):
    leg = box(f'ForkLeg_{tag}', 0.12, 0.95, 0.1, (0, 0.75, py), IRON)
    leg.parent = support
housing = cyl('AxleHousing', 0.09, 0.42, (0, AXIS_Y, 0),
              IRON, rot=(0, 0, math.pi / 2), verts=12)
housing.parent = support

# ------------------------------------------------- TurbineWheel (WheelSpin)
wheel = bpy.data.objects.new('TurbineWheel', None)
wheel.location = (0, AXIS_Y, 0)
scene.collection.objects.link(wheel)
wheel.parent = root
# Spin pivot IS the wheel object (axle through Z) — engine rotates WheelSpin
# around its local Z; rename the node WheelSpin.
wheel.name = 'WheelSpin'

hub = cyl('WheelHub', 0.12, 0.16, (0, 0, 0), BRASS,
          rot=(math.pi / 2, 0, 0), verts=14)
hub.parent = wheel
axle = cyl('WheelAxle', 0.04, 0.5, (0, 0, 0), BRASS,
           rot=(math.pi / 2, 0, 0), verts=10)
axle.parent = wheel
rim = cyl('WheelRim', 0.58, 0.06, (0, 0, 0), BRASS,
          rot=(math.pi / 2, 0, 0), verts=24)
rim.parent = wheel
# 12 curved blades (simplified: slim twisted slabs, alternating pitch).
for i in range(12):
    a = 2 * math.pi * i / 12
    blade = box(f'Blade_{i}', 0.05, 0.44, 0.14,
                (0.33 * math.cos(a), 0.33 * math.sin(a), 0), BRASS,
                rot=(0, 0, a + math.pi / 2))
    blade.rotation_euler = (0.35, 0, a + math.pi / 2)
    blade.parent = wheel

emit = empty('EmitNode', (0, 0, 0))
emit.parent = wheel

# ---------------------------------------------------------------- FrequencyDial
dial_root = bpy.data.objects.new('FrequencyDial', None)
dial_root.location = (0.42, 0.95, 0.31)
scene.collection.objects.link(dial_root)
dial_root.parent = root

dial_face = cyl('DialFace', 0.175, 0.03, (0, 0, 0), BRASS,
                rot=(math.pi / 2, 0, 0), verts=18)
dial_face.parent = dial_root
for i in range(10):
    a = 2 * math.pi * i / 10
    mark = box(f'DialMark_{i}', 0.015, 0.035, 0.015,
               (0.13 * math.sin(a), 0.13 * math.cos(a), 0.022), IRON)
    mark.parent = dial_root
needle = bpy.data.objects.new('DialNeedle', None)
needle.location = (0, 0, 0.03)
scene.collection.objects.link(needle)
needle.parent = dial_root
needle_mesh = box('DialNeedleMesh', 0.02, 0.12, 0.012, (0, 0.05, 0), IRON)
needle_mesh.parent = needle

# ---------------------------------------------------------------- BeltDrive
belt = bpy.data.objects.new('BeltDrive', None)
belt.location = (0, 0, 0)
scene.collection.objects.link(belt)
belt.parent = root

gearbox = box('GearBox', 0.34, 0.3, 0.24, (0.62, 0.55, 0), IRON)
gearbox.parent = belt
pulley_drive = cyl('DrivePulley', 0.09, 0.06, (0.62, 0.7, 0.14), IRON,
                   rot=(math.pi / 2, 0, 0), verts=12)
pulley_drive.parent = belt
pulley_wheel = cyl('WheelPulley', 0.13, 0.06, (0.2, AXIS_Y, 0.14), IRON,
                   rot=(math.pi / 2, 0, 0), verts=12)
pulley_wheel.parent = belt
# Simplified belt: two taut slabs connecting the pulleys.
belt_run_a = box('BeltRun_A', 0.05, 0.62, 0.03, (0.38, 0.97, 0.15), BELT,
                 rot=(0, 0, 0.28))
belt_run_a.parent = belt
belt_run_b = box('BeltRun_B', 0.05, 0.62, 0.03, (0.48, 0.53, 0.15), BELT,
                 rot=(0, 0, 0.28))
belt_run_b.parent = belt

# ---------------------------------------------------------------- MountArm
mount = bpy.data.objects.new('MountArm', None)
mount.location = (0, 0, 0)
scene.collection.objects.link(mount)
mount.parent = root
arm = box('MountArmBar', 0.5, 0.07, 0.07, (-0.25, 1.72, -0.1), IRON)
arm.parent = mount
hook = box('MountArmHook', 0.08, 0.18, 0.08, (-0.52, 1.62, -0.1), IRON,
           rot=(0, 0, 0.6))
hook.parent = mount

# ---------------------------------------------------------------- export
def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)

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
)
print('GAME-03 node-turbine exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'node-turbine tris: {tris}')
