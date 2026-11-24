"""PROP-N1-05 — Railway turntable (prop.n1.turntable).

Builds the rotating-track disc per docs/blender/props/PROP-N1-05-via-giratoria.md
and exports public/models/props/n1-turntable.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop05_turntable.py

SCALE DEVIATION (documented in the E08 plan notes): the prompt's Ø12 m disc is
built at Ø6.8 m so it dresses the N1 pit floor (pit x 4..11, 7 m wide) instead
of a full depot yard. Origin at the disc CENTER (rotation axis = local Z),
thickness 0.4 m; placed at the pit bottom so the top plate protrudes 0.1 m
above the pit floor. Decorative only (inside the kill volume): no collider.
"""
import math

import bpy

OUT_GLB = 'public/models/props/n1-turntable.glb'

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

STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.45, 0.85)
IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.6, 0.8)
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)

def box(name, sx, sy, sz, loc, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob

def cyl(name, r, depth, loc, material, rot=(0, 0, 0), verts=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth,
                                        location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob

def empty(name, loc):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.3
    e.location = loc
    scene.collection.objects.link(e)
    return e

R = 3.4          # disc radius (Ø6.8)
TH = 0.4         # disc thickness (z -0.2..0.2, origin at center)

root = bpy.data.objects.new('FUR_N1_05_Turntable', None)
scene.collection.objects.link(root)

# ------------------------------------------------------------- TurntableDisc
disc = bpy.data.objects.new('TurntableDisc', None)
disc.location = (0, 0, 0)
scene.collection.objects.link(disc)
plate = cyl('DiscPlate', R, TH, (0, 0, 0), STEEL)
plate.parent = disc
# Radial joints every 30 deg (thin surface lines).
for i in range(12):
    a = i * math.pi / 6
    joint = box(f'RadialJoint_{i}', R - 0.3, 0.03, 0.02,
                ((R - 0.3) / 2 * math.cos(a), (R - 0.3) / 2 * math.sin(a), 0.2),
                IRON, rot=(0, 0, a))
    joint.parent = disc
# Center pivot plate with bolts.
pivot = cyl('PivotPlate', 0.5, 0.05, (0, 0, 0.21), IRON)
pivot.parent = disc
for b in range(6):
    a = b * math.pi / 3
    bolt = cyl(f'PivotBolt_{b}', 0.04, 0.03,
               (0.35 * math.cos(a), 0.35 * math.sin(a), 0.24), BRASS, verts=8)
    bolt.parent = disc

# ------------------------------------------------------------- TrackInlays
inlays = bpy.data.objects.new('TrackInlays', None)
inlays.location = (0, 0, 0)
scene.collection.objects.link(inlays)
GAUGE = 1.435
for axis in range(2):
    ang = axis * math.pi / 2
    for s in (-1, 1):
        rail = box(f'InlayRail_{axis}_{s}', 2 * (R - 0.25), 0.07, 0.12,
                   (0, 0, 0.2), IRON, rot=(0, 0, ang))
        rail.location = ((R - 0.25) * math.sin(ang) * 0 + s * GAUGE / 2 * math.cos(ang),
                         s * GAUGE / 2 * math.sin(ang), 0.2)
        rail.parent = inlays
        # Sleepers under each rail pair.
        for sl in range(5):
            sx = -R + 0.5 + sl * ((2 * R - 1.0) / 4)
            sleeper = box(f'InlaySleeper_{axis}_{s}_{sl}', 0.5, 0.5, 0.06,
                          (sx * math.cos(ang) - s * GAUGE / 2 * math.sin(ang),
                           sx * math.sin(ang) + s * GAUGE / 2 * math.cos(ang), 0.14),
                          IRON, rot=(0, 0, ang))
            sleeper.parent = inlays

# ------------------------------------------------------------- GearRing
gear = bpy.data.objects.new('GearRing', None)
gear.location = (0, 0, 0)
scene.collection.objects.link(gear)
ring = cyl('GearRingBase', R + 0.04, TH * 0.8, (0, 0, -0.02), IRON, verts=48)
ring.parent = gear
for t in range(72):
    a = t * math.pi / 36
    tooth = box(f'GearTooth_{t}', 0.14, 0.08, 0.18,
                ((R + 0.04) * math.cos(a), (R + 0.04) * math.sin(a), -0.02),
                IRON, rot=(0, 0, a))
    tooth.parent = gear

# ------------------------------------------------------------- PitBeams
beams = bpy.data.objects.new('PitBeams', None)
beams.location = (0, 0, 0)
scene.collection.objects.link(beams)
for i in range(8):
    a = i * math.pi / 4
    beam = box(f'PitBeam_{i}', R + 0.5, 0.12, 0.1,
               ((R + 0.5) / 2 * math.cos(a), (R + 0.5) / 2 * math.sin(a), -0.3),
               IRON, rot=(0, 0, a))
    beam.parent = beams

# ------------------------------------------------------------- DriveMotor
motor = bpy.data.objects.new('DriveMotor', None)
motor.location = (R - 0.55, 0.6, -0.05)
scene.collection.objects.link(motor)
mbox = box('MotorBox', 0.8, 0.6, 0.7, (0, 0, -0.05), IRON)
mbox.parent = motor
for f in range(4):
    fin = box(f'MotorFin_{f}', 0.7, 0.03, 0.6, (0, -0.2 + f * 0.13, -0.05), IRON)
    fin.parent = motor
polea = cyl('MotorPulley', 0.18, 0.06, (-0.3, 0, -0.05), STEEL, rot=(math.pi / 2, 0, 0), verts=14)
polea.parent = motor
chain = box('MotorChain', 0.05, 0.6, 0.04, (-0.3, 1.4, -0.05), STEEL)
chain.parent = motor

# ------------------------------------------------------------- OrientationArrow
arrow = bpy.data.objects.new('OrientationArrow', None)
arrow.location = (1.3, 0, 0.225)
scene.collection.objects.link(arrow)
shaft = box('ArrowShaft', 0.6, 0.08, 0.02, (-0.1, 0, 0), BRASS)
shaft.parent = arrow
head = box('ArrowHead', 0.2, 0.24, 0.02, (0.25, 0, 0), BRASS, rot=(0, 0, math.pi / 4))
head.parent = arrow

# ------------------------------------------------------------- SpinNode
spin = empty('SpinNode', (0, 0, 0))
spin.parent = root

# ------------------------------------------------------------- export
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
print('PROP-N1-05 turntable exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'turntable tris: {tris}')
