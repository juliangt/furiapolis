"""PROP-N1-01 — Cargo wagon (prop.n1.wagon).

Builds the PUZ-01-A wagon per docs/blender/props/PROP-N1-01-vagon.md and
exports public/models/props/n1-wagon.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop01_wagon.py

GAMEPLAY ENVELOPE DEVIATION (documented in the E08 plan notes): the prompt's
8 m wagon is scaled to the PUZ-01-A gate envelope (body 2.6 x 3.2 x 1.6 m,
origin at the body CENTER — WagonPuzzle mounts it inside its RigidBody at
[-15, 0.9, 0] with a matching CuboidCollider). Wheels Ø0.8 sit below the body
so their bottoms land on the level floor (world y 0.1). All named nodes and
the structural reading (riveted ribs, ajar sliding door with visible cargo,
bogies, couplers, roof hatches, RoofAnchor) follow the prompt.
"""
import math

import bpy

OUT_GLB = 'public/models/props/n1-wagon.glb'

# ---------------------------------------------------------------- clean scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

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

STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.45, 0.85)
RUST = mat('FUR_Mat_SteelRust', '#4A3B32', 0.7, 0.6)
WOOD = mat('FUR_Mat_WoodCrate', '#3E2F23', 0.85, 0.0)

# ---------------------------------------------------------------- helpers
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
    e.empty_display_size = 0.2
    e.location = loc
    scene.collection.objects.link(e)
    return e

# Body envelope: center origin, x half 1.3, y half 1.6, z -0.8..0.8.
BX, BY, BZ = 2.6, 3.2, 1.6

# ---------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_N1_01_Wagon', None)
scene.collection.objects.link(root)

def parent_to_root(ob):
    ob.parent = root

# ---------------------------------------------------------------- WagonBody
body = bpy.data.objects.new('WagonBody', None)
body.location = (0, 0, 0)
scene.collection.objects.link(body)

core = box('WagonCore', BX, BY, BZ, (0, 0, 0), STEEL)
core.parent = body
# 10 vertical ribs per long side (relief 0.03 over y faces), spanning x.
for i in range(10):
    x = -BX / 2 + 0.13 + i * ((BX - 0.26) / 9)
    for side in (-1, 1):
        rib = box(f'Rib_{i}_{side}', 0.08, 0.06, BZ - 0.3, (x, side * (BY / 2 + 0.015), 0), STEEL)
        rib.parent = body
# 2 horizontal bands (rust) wrapping both y faces + ends.
for zc in (-0.45, 0.45):
    band = box(f'Band_{zc}', BX + 0.06, BY + 0.06, 0.12, (0, 0, zc), RUST)
    band.parent = body
# Riveted top plate rim.
rim = box('RoofRim', BX + 0.04, BY + 0.04, 0.06, (0, 0, BZ / 2 + 0.03), STEEL)
rim.parent = body

# ---------------------------------------------------------------- RoofHatches
hatches = bpy.data.objects.new('RoofHatches', None)
hatches.location = (0, 0, BZ / 2 + 0.08)
scene.collection.objects.link(hatches)
for i, x in enumerate((-0.8, 0.0, 0.8)):
    lid = box(f'Hatch_{i}', 0.6, 0.9, 0.06, (x, 0, 0.04), RUST, rot=(0, 0.12, 0))
    lid.parent = hatches
    hinge = cyl(f'HatchHinge_{i}', 0.03, 0.9, (x, 0, 0.0), STEEL, rot=(0, math.pi / 2, 0), verts=8)
    hinge.parent = hatches

# ---------------------------------------------------------------- SlidingDoor
# Ajar 0.25 along +y on the east-side face; rail + handle + padlock.
door_root = bpy.data.objects.new('SlidingDoor', None)
door_root.location = (0, 0, 0)
scene.collection.objects.link(door_root)
rail = box('DoorRail', 2.3, 0.05, 0.06, (0, BY / 2 + 0.05, 0.72), STEEL)
rail.parent = door_root
slide = bpy.data.objects.new('DoorSlide', None)
slide.location = (0.15, BY / 2 + 0.05, -0.05)  # ajar: shifted +x along the rail
scene.collection.objects.link(slide)
slide.parent = door_root
panel = box('DoorPanel', 1.4, 0.05, 1.2, (0, 0, 0.15), STEEL)
panel.parent = slide
handle = box('DoorHandle', 0.06, 0.12, 0.3, (0.55, 0.06, 0.15), RUST)
handle.parent = slide
lock = box('DoorLock', 0.1, 0.08, 0.12, (-0.6, 0.06, -0.25), RUST)
lock.parent = slide

# ---------------------------------------------------------------- CargoCrates
crates = bpy.data.objects.new('CargoCrates', None)
crates.location = (0.1, BY / 2 - 0.55, -0.3)
scene.collection.objects.link(crates)
sizes = [(0.45, 0.45, 0.45), (0.4, 0.4, 0.4), (0.5, 0.4, 0.4), (0.35, 0.35, 0.35), (0.42, 0.42, 0.42)]
offs = [(-0.45, 0, 0), (0.0, 0.05, 0.02), (0.45, -0.05, 0), (-0.2, 0, 0.48), (0.28, 0, 0.47)]
for i, (s, o) in enumerate(zip(sizes, offs)):
    crate = box(f'Crate_{i}', *s, o, WOOD, rot=(0, 0, (i % 3 - 1) * 0.1))
    crate.parent = crates
    strap = box(f'CrateStrap_{i}', s[0] + 0.02, s[1] + 0.02, 0.05, (o[0], o[1], o[2]), RUST)
    strap.parent = crates

# ---------------------------------------------------------------- Bogies
bogies = bpy.data.objects.new('Bogies', None)
bogies.location = (0, 0, 0)
scene.collection.objects.link(bogies)
for b, bx in enumerate((-0.8, 0.8)):
    bog = bpy.data.objects.new(f'Bogie_{b}', None)
    bog.location = (bx, 0, -0.8)
    scene.collection.objects.link(bog)
    bog.parent = bogies
    frame = box(f'BogieFrame_{b}', 0.9, 1.6, 0.14, (0, 0, 0.28), RUST)
    frame.parent = bog
    for a, ax in enumerate((-0.28, 0.28)):
        axle = cyl(f'Axle_{b}_{a}', 0.05, 2.2, (ax, 0, 0.0), STEEL, rot=(math.pi / 2, 0, 0), verts=8)
        axle.parent = bog
        for w, wy in enumerate((-0.7, 0.7)):
            wheel = cyl(f'Wheel_{b}_{a}_{w}', 0.4, 0.12, (ax, wy, 0), RUST, rot=(math.pi / 2, 0, 0))
            wheel.parent = bog
            hub = cyl(f'Hub_{b}_{a}_{w}', 0.1, 0.16, (ax, wy, 0), STEEL, rot=(math.pi / 2, 0, 0), verts=8)
            hub.parent = bog

# ---------------------------------------------------------------- Couplers
for tag, cx in (('Front', -1), ('Rear', 1)):
    coupler = bpy.data.objects.new(f'Coupler{tag}', None)
    coupler.location = (cx * (BX / 2 + 0.18), 0, -0.35)
    scene.collection.objects.link(coupler)
    shaft = box(f'CouplerShaft_{tag}', 0.36, 0.12, 0.12, (0, 0, 0), RUST)
    shaft.parent = coupler
    hook = box(f'CouplerHook_{tag}', 0.1, 0.16, 0.24, (cx * 0.2, 0, 0.08), STEEL)
    hook.parent = coupler
    spring = cyl(f'CouplerSpring_{tag}', 0.1, 0.18, (0, 0, -0.1), STEEL, verts=10)
    spring.parent = coupler

# ---------------------------------------------------------------- RoofAnchor
anchor = empty('RoofAnchor', (0, 0, BZ / 2 + 0.25))
anchor.parent = body

# ---------------------------------------------------------------- collect + export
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
print('PROP-N1-01 wagon exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'wagon tris: {tris}')
