"""PROP-N6-03 — Stage rig / gear pit mechanism (prop.n6.stage-rig).

Builds the theatrical machinery per
docs/blender/props/PROP-N6-03-tramoya.md and exports
public/models/props/n6-stage-rig.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop18_n6_stage_rig.py

DIMENSIONS: 8.0 m (X) x 3.0 m (Y) x 2.5 m (Z). Origin at the mechanism's
BASE center. Gear module DEVIATION (documented): the prompt's Ø5/Ø2/Ø0.8
trio cannot mesh at one module with teeth 36/24/16 — the acceptance criteria
(module consistency, ratio 36/24/16) win, so module 0.125 gives Ø4.5 (36t) +
Ø3.0 (24t) + Ø2.0 (16t), all axes along Z, centers spaced at radius sums so
the teeth really engage. `GearBig`/`GearMid`/`GearSmall` carry pivot-at-axle
empties (the engine links + spins them). Pure dressing: no collision in game
(RF-131) — the rideable rotating stage disc is a KinematicCarrier above it.
"""
import math

import bpy

OUT_GLB = 'public/models/props/n6-stage-rig.glb'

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
WOOD = mat('FUR_Mat_WoodCrate', '#3E2F23', 0.7, 0.1)
IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.6, 0.8)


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
    ob.data.materials.append(material)
    return ob


def empty(name, loc):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.3
    e.location = loc
    scene.collection.objects.link(e)
    return e


# Gear geometry: module 0.125 -> radius = teeth * module / 2. Axles along Z
# (horizontal, depth 0.35), centers on y 1.2, meshing at radius sums.
MODULE = 0.125
GEARS = [
    # (name, teeth, axle X, phase offset rad)
    ('GearBig', 36, -2.25, 0.0),
    ('GearMid', 24, -2.25 + (36 + 24) * MODULE / 2, math.pi / 24),
    ('GearSmall', 16, -2.25 + (36 + 24) * MODULE / 2 + (24 + 16) * MODULE / 2, math.pi / 16),
]
GEAR_R = [t * MODULE / 2 for _, t, _, _ in GEARS]
AXLE_Y = 1.2
AXLE_Z = 0.0

root = bpy.data.objects.new('FUR_N6_03_StageRig', None)
scene.collection.objects.link(root)

# --------------------------------------------------------------- GearTrain
train = bpy.data.objects.new('GearTrain', None)
train.location = (0, 0, 0)
scene.collection.objects.link(train)
train.parent = root
for gi, (name, teeth, ax, phase) in enumerate(GEARS):
    r = GEAR_R[gi]
    gear = bpy.data.objects.new(name, None)
    gear.location = (ax, AXLE_Y, AXLE_Z)
    scene.collection.objects.link(gear)
    gear.parent = train
    disc = cyl(f'{name}_Disc', r - 0.09, 0.3, (0, 0, 0), BRASS,
               rot=(math.pi / 2, 0, 0), verts=32)
    disc.parent = gear
    hub = cyl(f'{name}_Hub', 0.16, 0.4, (0, 0, 0), IRON,
              rot=(math.pi / 2, 0, 0), verts=14)
    hub.parent = gear
    for t in range(teeth):
        a = phase + t * 2 * math.pi / teeth
        tooth = box(f'{name}_Tooth_{t}', 0.14, 0.12, 0.28,
                    ((r + 0.02) * math.cos(a), (r + 0.02) * math.sin(a), 0),
                    BRASS, rot=(0, 0, a))
        tooth.parent = gear
    # Spoke cutouts read as lightening holes (thin iron washers).
    for k in range(4):
        a = phase + k * math.pi / 2
        hole = cyl(f'{name}_Lighten_{k}', r * 0.16, 0.34,
                   (r * 0.5 * math.cos(a), r * 0.5 * math.sin(a), 0), IRON,
                   rot=(math.pi / 2, 0, 0), verts=12)
        hole.parent = gear
    # Pivot-at-axle empty (engine spins this node).
    pivot = empty(f'{name}_Pivot', (ax, AXLE_Y, AXLE_Z))
    pivot.parent = train

# ------------------------------------------------------------ AxleBearings
bearings = bpy.data.objects.new('AxleBearings', None)
bearings.location = (0, 0, 0)
scene.collection.objects.link(bearings)
bearings.parent = root
for gi, (_, _, ax, _) in enumerate(GEARS):
    for sz in (-0.55, 0.55):
        pillar = box(f'BearingPillar_{gi}_{sz}', 0.28, AXLE_Y, 0.28,
                     (ax, AXLE_Y / 2, sz), BRASS)
        pillar.parent = bearings
        cap = box(f'BearingCap_{gi}_{sz}', 0.36, 0.14, 0.36,
                  (ax, AXLE_Y + 0.12, sz), BRASS)
        cap.parent = bearings
        # Pinned lube cup on top.
        cup = cyl(f'BearingCup_{gi}_{sz}', 0.05, 0.1,
                  (ax, AXLE_Y + 0.24, sz), IRON, verts=10)
        cup.parent = bearings

# ----------------------------------------------------- CounterweightPulleys
pulleys = bpy.data.objects.new('CounterweightPulleys', None)
pulleys.location = (0, 0, 0)
scene.collection.objects.link(pulleys)
pulleys.parent = root
for i, ax in enumerate((-3.4, 3.4)):
    frame = box(f'PulleyFrame_{i}', 0.16, 0.9, 0.16, (ax, 2.55, -0.6), IRON)
    frame.parent = pulleys
    sheave = cyl(f'PulleySheave_{i}', 0.28, 0.1, (ax, 2.9, -0.6), IRON,
                 rot=(0, math.pi / 2, 0), verts=18)
    sheave.parent = pulleys
    # Rope down to a canvas sandbag (tapered trapezoid via scaled cube).
    rope = box(f'PulleyRope_{i}', 0.03, 1.3, 0.03, (ax, 2.2, -0.6), IRON)
    rope.parent = pulleys
    bpy.ops.mesh.primitive_cube_add(size=1, location=(ax, 1.35, -0.6))
    bag = bpy.context.active_object
    bag.name = f'PulleySandbag_{i}'
    bag.scale = (0.35, 0.7, 0.35)
    bpy.ops.object.transform_apply(scale=True)
    bag.data.materials.append(WOOD)
    bag.parent = pulleys

# --------------------------------------------------------------- StageApron
apron = bpy.data.objects.new('StageApron', None)
apron.location = (0, 0, 0)
scene.collection.objects.link(apron)
apron.parent = root
# Front stage plank band with 2 trap doors + brass edge.
plank = box('ApronPlank', 8.0, 0.9, 0.5, (0, 0.55, 1.0), WOOD)
plank.parent = apron
for i, tx in enumerate((-1.6, 1.6)):
    trap = box(f'ApronTrap_{i}', 0.8, 0.06, 0.6, (tx, 1.02, 1.0), IRON)
    trap.parent = apron
    hinge = cyl(f'ApronHinge_{i}', 0.04, 0.7, (tx - 0.4, 1.0, 1.0), BRASS,
                rot=(0, math.pi / 2, 0), verts=10)
    hinge.parent = apron
edge = box('ApronEdge', 8.0, 0.08, 0.56, (0, 1.0, 1.0), BRASS)
edge.parent = apron

# ------------------------------------------------------------- SafetyCrank
crank = bpy.data.objects.new('SafetyCrank', None)
crank.location = (4.3, AXLE_Y, 0.0)
scene.collection.objects.link(crank)
crank.parent = root
# Giant Ø0.8 flywheel with spokes + handle, ratchet at the axle.
wheel = cyl('CrankWheel', 0.4, 0.08, (0, 0, 0), IRON, rot=(0, math.pi / 2, 0), verts=24)
wheel.parent = crank
for k in range(4):
    a = k * math.pi / 2
    spoke = box(f'CrankSpoke_{k}', 0.36, 0.05, 0.05,
                (0, 0.18 * math.sin(a), 0.18 * math.cos(a)), IRON, rot=(-a, 0, 0))
    spoke.parent = crank
handle = box('CrankHandle', 0.06, 0.06, 0.3, (0, 0, 0.45), BRASS)
handle.parent = crank
grip = cyl('CrankGrip', 0.05, 0.16, (0, 0, 0.62), WOOD, rot=(math.pi / 2, 0, 0), verts=10)
grip.parent = crank
ratchet = cyl('CrankRatchet', 0.1, 0.12, (-0.12, 0, 0), BRASS, rot=(0, math.pi / 2, 0), verts=12)
ratchet.parent = crank

# ------------------------------------------------------- ResonanceChamber
chamber = bpy.data.objects.new('ResonanceChamber', None)
chamber.location = (0, 0, 0)
scene.collection.objects.link(chamber)
chamber.parent = root
# Semi-embedded resonance box under the apron with a visible circular mouth.
body = box('ChamberBody', 3.0, 0.9, 1.4, (0, 0.45, -0.7), WOOD)
body.parent = chamber
mouth = cyl('ChamberMouth', 0.35, 0.1, (0, 0.9, -0.35), BRASS,
            rot=(math.pi / 2, 0, 0), verts=20)
mouth.parent = chamber
grille = cyl('ChamberGrille', 0.28, 0.06, (0, 0.9, -0.3), IRON,
             rot=(math.pi / 2, 0, 0), verts=16)
grille.parent = chamber

# ------------------------------------------------------------------ export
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
print('PROP-N6-03 stage-rig exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'stage-rig tris: {tris}')
