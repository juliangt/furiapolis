"""PROP-N5-01 — monumental anti-air searchlight (prop.n5.searchlight).

Builds the PUZ-05-A shadow-tool reflector per
docs/blender/props/PROP-N5-01-reflector.md and exports
public/models/props/n5-searchlight.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop13_n5_searchlight.py

Focal housing Ø1.2 × 1.0 m on a tripod mount up to 1.4 m tall, origin at the
base-platform center. Named nodes per the prompt:
RoofPlate → TripodMount → YawJoint → PitchYoke → ParabolicFocus → LensNode,
plus MotorHousing (the level mounts its governance RECEIVER as a FrequencyNode
pedestal nearby — here the housing is the readable motor) and JunctionBox.

Front faces Blender −Y (= glTF +Z at rotationY 0, the N4 panel convention):
the game yaw 0 aims the beam along +Z and ShadowCaster writes the live yaw
onto the `YawJoint` node each frame.

No armature — rotation happens on the named joint nodes (prompt rule).
"""
import math

import bpy

OUT_GLB = 'public/models/props/n5-searchlight.glb'

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0


def mat(name, hexcol, rough, metal, emissive=None, emit_strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emissive:
        e = [int(emissive[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
        bsdf.inputs['Emission Color'].default_value = e
        bsdf.inputs['Emission Strength'].default_value = emit_strength
    return m


BRONZE = mat('FUR_Mat_BronzeDark', '#6E5A28', 0.45, 0.85)
IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.55, 0.8)
AMBER = mat('FUR_Mat_GlassAmber', '#D8B84A', 0.3, 0.1,
            emissive='#D8B84A', emit_strength=1.5)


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
    e.location = loc
    scene.collection.objects.link(e)
    return e


# ---------------------------------------------------------------- RoofPlate
box('RoofPlate', 1.2, 1.2, 0.1, (0, 0, 0.05), IRON)
# Anchor bolts + drainage channel.
for bx in (-0.5, 0.5):
    for by in (-0.5, 0.5):
        cyl(f'RoofPlate_Bolt_{bx}_{by}'.replace('-', 'm'), 0.03, 0.06,
            (bx, by, 0.12), IRON, verts=8)
box('RoofPlate_Channel', 1.0, 0.08, 0.04, (0, 0.52, 0.11), IRON)

# ------------------------------------------------------------- TripodMount
# Three splayed legs into a central ball joint at y 0.75.
for i in range(3):
    a = i * 2 * math.pi / 3 + math.pi / 6
    foot = (0.55 * math.cos(a), 0.55 * math.sin(a))
    leg = cyl(f'TripodMount_Leg_{i}', 0.045, 0.95, (0, 0, 0), IRON, verts=10)
    # Angle the leg from the foot toward the hub (0,0,0.75).
    leg.location = ((foot[0] + 0) / 2, (foot[1] + 0) / 2, 0.42)
    dx, dy = -foot[0], -foot[1]
    ll = math.hypot(dx, dy)
    # Tilt: rotate about the horizontal axis perpendicular to the leg.
    leg.rotation_euler = (math.atan2(ll, 0.7) * dy / ll if ll else 0,
                          -math.atan2(ll, 0.7) * dx / ll if ll else 0, 0)
    leg.location = (foot[0] / 2, foot[1] / 2, 0.42)
hub = bpy.ops.mesh.primitive_uv_sphere_add(radius=0.09, segments=12,
                                           ring_count=8, location=(0, 0, 0.75))
hub = bpy.context.active_object
hub.name = 'TripodMount_Hub'
hub.data.materials.append(IRON)

# ---------------------------------------------------------------- YawJoint
# Joint pivot at the hub top (0, 0, 0.82); everything above parents here.
yaw_pivot = empty('YawJoint', (0, 0, 0.82))
turret = cyl('YawJoint_Turret', 0.16, 0.22, (0, 0, 0.1), IRON)
turret.parent = yaw_pivot
# Manual handwheel Ø0.3 (side-mounted) + finned motor body.
wheel = cyl('YawJoint_Handwheel', 0.15, 0.03, (0.3, 0, 0.1), BRONZE,
            rot=(0, math.pi / 2, 0), verts=16)
wheel.parent = yaw_pivot
motor = box('YawJoint_Motor', 0.22, 0.3, 0.26, (-0.22, 0, 0.1), IRON)
motor.parent = yaw_pivot
for i in range(4):
    fin = box(f'YawJoint_Motor_Fin_{i}', 0.02, 0.26, 0.2,
              (-0.34 - 0.035 * i, 0, 0.1), IRON)
    fin.parent = yaw_pivot

# --------------------------------------------------------------- PitchYoke
# C-yoke rising from the yaw turret; elevation pivot at y 0.45 (local).
pitch_pivot = empty('PitchYoke', (0, 0, 0.45))
pitch_pivot.parent = yaw_pivot
for sx in (-0.16, 0.16):
    arm = box(f'PitchYoke_Arm_{sx}', 0.05, 0.12, 0.5, (sx, 0, -0.15), IRON)
    arm.parent = pitch_pivot
counter = box('PitchYoke_Counterweight', 0.14, 0.2, 0.16, (0, 0.16, -0.3), IRON)
counter.parent = pitch_pivot

# ---------------------------------------------------------- ParabolicFocus
# Focus built pointing Blender −Y (front = −Y → glTF +Z), local to the pitch
# pivot: housing center 0.5 m forward of the joint.
focus_pivot = empty('ParabolicFocus', (0, -0.1, 0))
focus_pivot.parent = pitch_pivot
shell = cyl('ParabolicFocus_Shell', 0.6, 1.0, (0, -0.4, 0), BRONZE,
            rot=(math.pi / 2, 0, 0), verts=24)
shell.parent = focus_pivot
# Rear radiator: 8 concentric fins behind the housing.
for i in range(8):
    fin = cyl(f'ParabolicFocus_RadiatorFin_{i}', 0.58 - 0.03 * i, 0.03,
              (0, 0.06 + 0.035 * i, 0), IRON, rot=(math.pi / 2, 0, 0), verts=20)
    fin.parent = focus_pivot
# Front louvres: 6 shallow concentric lamilla rings.
for i in range(6):
    ring = cyl(f'ParabolicFocus_Louvre_{i}', 0.56 - 0.07 * i, 0.03,
               (0, -0.88 - 0.02 * i, 0), BRONZE,
               rot=(math.pi / 2, 0, 0), verts=20)
    ring.parent = focus_pivot
# Emissive front glass between the lamillas.
glass = cyl('ParabolicFocus_Glass', 0.2, 0.02, (0, -0.86, 0), AMBER,
            rot=(math.pi / 2, 0, 0), verts=16)
glass.parent = focus_pivot
# LensNode: empty at the front-face center (the game's real light origin).
lens = empty('LensNode', (0, -0.92, 0))
lens.parent = focus_pivot

# ------------------------------------------------------------ MotorHousing
# Apuntable motor box on the yaw turret's side (readable emitter housing).
motor_box = box('MotorHousing', 0.24, 0.24, 0.2, (0.26, -0.05, 0.1), IRON)
motor_box.parent = yaw_pivot
for i in range(3):
    mfin = box(f'MotorHousing_Fin_{i}', 0.02, 0.2, 0.16,
               (0.4 + 0.035 * i, -0.05, 0.1), IRON)
    mfin.parent = yaw_pivot

# ------------------------------------------------------------- JunctionBox
jbox = box('JunctionBox', 0.18, 0.14, 0.22, (0.4, 0.35, 0.16), IRON)
# Flexible armored cable: short chamfered segments down to the plate.
prev = (0.4, 0.35, 0.05)
for i, (cx, cy, cz) in enumerate(((0.42, 0.28, 0.06), (0.44, 0.2, 0.04),
                                  (0.45, 0.12, 0.03))):
    seg = cyl(f'JunctionBox_Cable_{i}', 0.02, 0.1, (cx, cy, cz), IRON,
              rot=(math.pi / 2, 0, 0), verts=8)

# ---------------------------------------------------------------- parent tree
# Joint subtrees are already parented; plate/tripod parts hang off the root.
root = bpy.data.objects.new('FUR_N5_01_Searchlight', None)
scene.collection.objects.link(root)
for ob in list(bpy.data.objects):
    if ob.name == root.name or ob is yaw_pivot:
        continue
    if ob.name.startswith(('YawJoint_', 'PitchYoke', 'ParabolicFocus',
                           'LensNode', 'MotorHousing')):
        continue  # already under the joints
    ob.parent = root
yaw_pivot.parent = root

# ---------------------------------------------------------------- export
bpy.ops.object.select_all(action='DESELECT')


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
print('PROP-N5-01 searchlight exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'searchlight tris: {tris}')
