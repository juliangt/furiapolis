"""PROP-N6-01 — Mobile opera box / box-seat platform (prop.n6.box-seat).

Builds the auditorium's rideable hanging balcony per
docs/blender/props/PROP-N6-01-palco-movil.md and exports
public/models/props/n6-box-seat.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop16_n6_box_seat.py

DIMENSIONS (from the prompt): 4.0 m (X) x 1.6 m (Z floor depth) x 3.2 m
total height with the mini dome. Origin at the BASE-floor center: the game
mounts the prop INSIDE a KinematicCarrier whose deck box is [4, 0.3, 1.6] —
the carrier's CuboidCollider is the only collision (RF-131, prop.n1.funicular
convention); every named node here is visual. `RailAnchor` (empty, at the
trolley axle) marks the rail anchor for level dressing.
"""
import math

import bpy

OUT_GLB = 'public/models/props/n6-box-seat.glb'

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


WOOD = mat('FUR_Mat_WoodCrate', '#3E2F23', 0.7, 0.1)
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
VELVET = mat('FUR_Mat_VelvetRed', '#6E2A2A', 0.9, 0.0)
COPPER = mat('FUR_Mat_CopperVerdigris', '#4E8A6A', 0.5, 0.7)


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
    ob.data.materials.append(material)
    return ob


def empty(name, loc):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.2
    e.location = loc
    scene.collection.objects.link(e)
    return e


# Floor slab: 4.0 x 0.15 x 1.6, top at y 0.15 (origin = base center).
FLOOR_TOP = 0.15
W, D = 4.0, 1.6

root = bpy.data.objects.new('FUR_N6_01_BoxSeat', None)
scene.collection.objects.link(root)

# --------------------------------------------------------------- BoxFloor
floor = bpy.data.objects.new('BoxFloor', None)
floor.location = (0, 0, 0)
scene.collection.objects.link(floor)
floor.parent = root
slab = box('FloorSlab', W, FLOOR_TOP, D, (0, FLOOR_TOP / 2, 0), WOOD)
slab.parent = floor
# Carpet runner (dark red strip down the middle).
carpet = box('FloorCarpet', W - 0.8, 0.02, 0.7, (0, FLOOR_TOP + 0.01, 0), VELVET)
carpet.parent = floor
# Front lip trim in brass.
lip = box('FloorLip', W, 0.04, 0.05, (0, FLOOR_TOP + 0.02, D / 2 - 0.025), BRASS)
lip.parent = floor

# ------------------------------------------------------------- FrontFrieze
frieze = bpy.data.objects.new('FrontFrieze', None)
frieze.location = (0, 0, 0)
scene.collection.objects.link(frieze)
frieze.parent = root
# Carved apron under the front edge: base panel + geometric wave/sun relief
# (0.05 m deep relief approximated with shallow brass studs and wave slats).
apron = box('FriezeApron', W, 0.45, 0.06, (0, 0.225, D / 2 + 0.03), WOOD)
apron.parent = frieze
for i in range(7):  # wave slats
    x = -1.5 + i * 0.5
    wave = box(f'FriezeWave_{i}', 0.34, 0.08, 0.02,
               (x, 0.22 + 0.08 * math.sin(i * math.pi / 3), D / 2 + 0.07), BRASS)
    wave.parent = frieze
sun = cyl('FriezeSun', 0.12, 0.03, (0, 0.34, D / 2 + 0.08), BRASS, rot=(math.pi / 2, 0, 0), verts=12)
sun.parent = frieze

# ---------------------------------------------------------------- RailArp
rail = bpy.data.objects.new('RailArp', None)
rail.location = (0, 0, 0)
scene.collection.objects.link(rail)
rail.parent = root
# Brass handrail around front + sides (RAIL_H above the floor top).
RAIL_H = 0.95
for seg, (sx, sy, sz, loc) in enumerate([
    (W, 0.04, 0.04, (0, FLOOR_TOP + RAIL_H, D / 2 - 0.05)),
    (0.04, 0.04, D, (-W / 2 + 0.02, FLOOR_TOP + RAIL_H, 0)),
    (0.04, 0.04, D, (W / 2 - 0.02, FLOOR_TOP + RAIL_H, 0)),
]):
    bar = box(f'RailBar_{seg}', sx, sy, sz, loc, BRASS)
    bar.parent = rail
# Harp-motif lattice: 6 curved motifs along the front (thin brass slats
# approximating the curve with 3 segments each).
for i in range(6):
    x = -1.6 + i * 0.64
    motif = bpy.data.objects.new(f'HarpMotif_{i}', None)
    motif.location = (x, FLOOR_TOP, D / 2 - 0.05)
    scene.collection.objects.link(motif)
    motif.parent = rail
    for k in range(3):
        ang = math.pi / 6 * (k - 1)
        seg = box(f'HarpString_{i}_{k}', 0.03, 0.5, 0.02,
                  (0.12 * math.sin(ang), 0.25, 0.05 * math.cos(ang)), BRASS,
                  rot=(ang, 0, 0))
        seg.parent = motif
# Rail posts.
for sx in (-W / 2 + 0.06, -W / 6, W / 6, W / 2 - 0.06):
    post = box(f'RailPost_{sx:.2f}', 0.05, RAIL_H, 0.05, (sx, FLOOR_TOP + RAIL_H / 2, D / 2 - 0.05), BRASS)
    post.parent = rail

# ------------------------------------------------------------------ Seats
seats = bpy.data.objects.new('Seats', None)
seats.location = (0, 0, 0)
scene.collection.objects.link(seats)
seats.parent = root
for i, x in enumerate((-1.2, 0.0, 1.2)):
    chair = bpy.data.objects.new(f'Seat_{i}', None)
    chair.location = (x, FLOOR_TOP, -0.35)
    scene.collection.objects.link(chair)
    chair.parent = seats
    base = box(f'SeatBase_{i}', 0.55, 0.1, 0.5, (0, 0.45, 0), VELVET)
    base.parent = chair
    back = box(f'SeatBack_{i}', 0.55, 0.6, 0.08, (0, 0.75, -0.21), VELVET)
    back.parent = chair
    for sx in (-0.26, 0.26):
        arm = box(f'SeatArm_{i}_{sx:.2f}', 0.06, 0.3, 0.45, (sx, 0.6, 0), WOOD)
        arm.parent = chair

# --------------------------------------------------------------- MiniDome
dome = bpy.data.objects.new('MiniDome', None)
dome.location = (0, 0, 0)
scene.collection.objects.link(dome)
dome.parent = root
# Four slim posts up to the dome ring at y 2.1.
for sx in (-W / 2 + 0.08, W / 2 - 0.08):
    for sz in (-D / 2 + 0.08, D / 2 - 0.08):
        post = box(f'DomePost_{sx:.2f}_{sz:.2f}', 0.05, 2.1 - FLOOR_TOP, 0.05,
                   (sx, (FLOOR_TOP + 2.1) / 2, sz), BRASS)
        post.parent = dome
# Copper half-dome (sphere slice) on a ring, apex ~ y 3.1.
ring = cyl('DomeRing', 0.95, 0.06, (0, 2.12, 0), COPPER, verts=24)
ring.parent = dome
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.95, segments=20, ring_count=10,
                                     location=(0, 2.15, 0))
sphere = bpy.context.active_object
sphere.name = 'DomeShell'
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='DESELECT')
bpy.ops.object.mode_set(mode='OBJECT')
# Keep only the top half: delete verts below the dome base.
mesh = sphere.data
for v in list(mesh.vertices):
    if v.co.z < 2.12:
        v.select = True
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.delete(type='VERT')
bpy.ops.object.mode_set(mode='OBJECT')
sphere.data.materials.append(COPPER)
sphere.parent = dome
# Tassel finial.
tassel = cyl('DomeTassel', 0.05, 0.25, (0, 3.15, 0), BRASS, verts=8)
tassel.parent = dome
ball = cyl('DomeTasselBall', 0.09, 0.1, (0, 3.28, 0), BRASS, verts=10)
ball.parent = dome

# ------------------------------------------------------------ RailTrolley
trolley = bpy.data.objects.new('RailTrolley', None)
trolley.location = (0, 0, 0)
scene.collection.objects.link(trolley)
trolley.parent = root
# Top beam bridging the posts with 4 rollers (2 per side) on an implied rail
# at y 3.35 — pivot-correct: each roller spins about its own X axis.
beam = box('TrolleyBeam', W - 0.1, 0.1, 0.12, (0, 3.35, 0), BRASS)
beam.parent = trolley
roller_i = 0
for sx in (-1.2, 1.2):
    for sy in (3.28, 3.42):
        roller = cyl(f'TrolleyRoller_{roller_i}', 0.15, 0.08,
                     (sx, sy, 0), BRASS, rot=(0, math.pi / 2, 0), verts=12)
        roller.parent = trolley
        roller_i += 1
# Hangers from the beam down to the dome ring.
for sx in (-W / 2 + 0.08, W / 2 - 0.08):
    hang = box(f'TrolleyHanger_{sx:.2f}', 0.04, 3.35 - 2.12, 0.04,
               (sx, (3.35 + 2.12) / 2, 0), BRASS)
    hang.parent = trolley

# RailAnchor empty at the trolley axle center (level rail anchor).
anchor = empty('RailAnchor', (0, 3.35, 0))
anchor.parent = trolley

# ------------------------------------------------------------- CurtainSets
curtains = bpy.data.objects.new('CurtainSets', None)
curtains.location = (0, 0, 0)
scene.collection.objects.link(curtains)
curtains.parent = root
# 2 side curtains: gathered cloth approximated by 4 tapered slats each.
for i, sx in enumerate((-W / 2 + 0.35, W / 2 - 0.35)):
    for k in range(4):
        slat = box(f'Curtain_{i}_{k}', 0.16, 1.6, 0.05,
                   (sx + (k - 1.5) * 0.07, FLOOR_TOP + 0.8, D / 2 - 0.22), VELVET)
        slat.parent = curtains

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
print('PROP-N6-01 box-seat exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'box-seat tris: {tris}')
