"""PROP-N1-02 — Parked mine/tunnel locomotive (prop.n1.locomotive).

Builds the decorative locomotive per docs/blender/props/PROP-N1-02-locomotora.md
and exports public/models/props/n1-locomotive.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop02_locomotive.py

Prompt dims kept: 6.0 (X length) x 2.8 (Y width) x 3.6 (Z height), origin at
the base center. Placed as level dressing on the andén siding (LEVEL_01_KIT).
"""
import math

import bpy

OUT_GLB = 'public/models/props/n1-locomotive.glb'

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
RUST = mat('FUR_Mat_SteelRust', '#4A3B32', 0.7, 0.6)
GLASS = mat('FUR_Mat_GlassDark', '#22303A', 0.25, 0.3)
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)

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

LX, LY = 6.0, 2.8

root = bpy.data.objects.new('FUR_N1_02_Locomotive', None)
scene.collection.objects.link(root)

# ------------------------------------------------------------- LocoBody
body = bpy.data.objects.new('LocoBody', None)
body.location = (0, 0, 0)
scene.collection.objects.link(body)
deck = box('Deck', LX, LY, 0.7, (0, 0, 0.75), STEEL)
deck.parent = body
# Low front/rear hoods.
for tag, x in (('Front', -1.9), ('Rear', 1.9)):
    hood = box(f'Hood_{tag}', 1.9, LY - 0.3, 0.7, (x, 0, 1.45), STEEL)
    hood.parent = body
    cap = box(f'HoodCap_{tag}', 2.0, LY - 0.2, 0.08, (x, 0, 1.84), RUST)
    cap.parent = body
# Central cab, raised, brass-framed dark windows.
cab = box('Cab', 1.8, LY - 0.2, 1.3, (0, 0, 2.15), STEEL)
cab.parent = body
roof = box('CabRoof', 2.0, LY, 0.1, (0, 0, 2.85), RUST)
roof.parent = body
for s in (-1, 1):
    win = box(f'CabWindow_{s}', 1.2, 0.04, 0.6, (0, s * (LY / 2 - 0.1), 2.2), GLASS)
    win.parent = body
    for fx in (-0.62, 0.62):
        mull = box(f'CabMull_{s}_{fx}', 0.06, 0.06, 0.66, (fx, s * (LY / 2 - 0.1), 2.2), BRASS)
        mull.parent = body
    sill = box(f'CabSill_{s}', 1.3, 0.07, 0.06, (0, s * (LY / 2 - 0.1), 1.88), BRASS)
    sill.parent = body
# Riveted band around the deck.
band = box('DeckBand', LX + 0.04, LY + 0.04, 0.1, (0, 0, 0.5), RUST)
band.parent = body

# ------------------------------------------------------------- Pantographs
pans = bpy.data.objects.new('Pantographs', None)
pans.location = (0, 0, 0)
scene.collection.objects.link(pans)
for p, px in enumerate((-0.9, 0.9)):
    pan = bpy.data.objects.new(f'Pantograph_{p}', None)
    pan.location = (px, 0, 2.9)
    scene.collection.objects.link(pan)
    pan.parent = pans
    # Folded scissors: two crossed rods per side + closed knee.
    for s in (-1, 1):
        rod1 = box(f'PanRod_{p}_{s}_a', 0.5, 0.03, 0.03, (0.12, s * 0.5, 0.28), STEEL, rot=(0, 0.9, 0))
        rod1.parent = pan
        rod2 = box(f'PanRod_{p}_{s}_b', 0.5, 0.03, 0.03, (-0.12, s * 0.5, 0.28), STEEL, rot=(0, -0.9, 0))
        rod2.parent = pan
    knee = box(f'PanKnee_{p}', 0.1, 1.1, 0.06, (0, 0, 0.55), RUST)
    knee.parent = pan
    shoe = box(f'PanShoe_{p}', 0.5, 0.5, 0.04, (0, 0, 0.72), RUST)
    shoe.parent = pan

# ------------------------------------------------------------- Headlights
lights = bpy.data.objects.new('Headlights', None)
lights.location = (-LX / 2 - 0.08, 0, 2.0)
scene.collection.objects.link(lights)
lens_mat = mat('FUR_Mat_LensDim', '#D8B84A', 0.3, 0.2)
lens_mat.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (0.85, 0.72, 0.29, 1)
lens_mat.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0.4
for h, hy in enumerate((-0.35, 0.35)):
    ring = cyl(f'HeadRing_{h}', 0.16, 0.08, (0, hy, 0), BRASS, rot=(0, math.pi / 2, 0), verts=16)
    ring.parent = lights
    lens = cyl(f'HeadLens_{h}', 0.12, 0.06, (0.02, hy, 0), lens_mat, rot=(0, math.pi / 2, 0), verts=16)
    lens.parent = lights

# ------------------------------------------------------------- Bumpers
bumpers = bpy.data.objects.new('Bumpers', None)
bumpers.location = (0, 0, 0)
scene.collection.objects.link(bumpers)
for tag, x in (('Front', -1), ('Rear', 1)):
    b = bpy.data.objects.new(f'Bumper_{tag}', None)
    b.location = (x * (LX / 2 + 0.12), 0, 0.55)
    scene.collection.objects.link(b)
    b.parent = bumpers
    beam = box(f'BumperBeam_{tag}', 0.2, LY, 0.3, (0, 0, 0), RUST)
    beam.parent = b
    for c, cy in enumerate((-0.9, 0.0, 0.9)):
        chain = box(f'Chain_{tag}_{c}', 0.04, 0.04, 0.5, (x * 0.08, cy, -0.35), STEEL)
        chain.parent = b

# ------------------------------------------------------------- VentGrilles
grilles = bpy.data.objects.new('VentGrilles', None)
grilles.location = (0, 0, 0)
scene.collection.objects.link(grilles)
for i, x in enumerate((-2.6, -1.4, 1.4, 2.6)):
    for s in (-1, 1):
        g = box(f'Vent_{i}_{s}', 0.8, 0.04, 0.35, (x, s * (LY / 2 + 0.01), 1.1), RUST)
        g.parent = grilles
        for l in (-1, 0, 1):
            lam = box(f'VentLam_{i}_{s}_{l}', 0.72, 0.03, 0.06,
                      (x, s * (LY / 2 + 0.02), 1.1 + l * 0.1), STEEL)
            lam.parent = grilles

# ------------------------------------------------------------- Wheels
wheels = bpy.data.objects.new('Wheels', None)
wheels.location = (0, 0, 0)
scene.collection.objects.link(wheels)
for w, wx in enumerate((-2.1, -0.7, 0.7, 2.1)):
    axle = cyl(f'WheelAxle_{w}', 0.07, LY - 0.3, (wx, 0, 0.45), STEEL, rot=(math.pi / 2, 0, 0), verts=8)
    axle.parent = wheels
    for s in (-1, 1):
        wheel = cyl(f'WheelDisc_{w}_{s}', 0.45, 0.12, (wx, s * ((LY - 0.3) / 2), 0.45), RUST,
                    rot=(math.pi / 2, 0, 0))
        wheel.parent = wheels
        hub = cyl(f'WheelHub_{w}_{s}', 0.12, 0.16, (wx, s * ((LY - 0.3) / 2), 0.45), STEEL,
                  rot=(math.pi / 2, 0, 0), verts=8)
        hub.parent = wheels

# ------------------------------------------------------------- NumberPlate
plate_grp = bpy.data.objects.new('NumberPlate', None)
plate_grp.location = (-LX / 2 - 0.06, 0, 1.2)
scene.collection.objects.link(plate_grp)
plate = box('Plate', 0.06, 0.7, 0.3, (0, 0, 0), BRASS)
plate.parent = plate_grp
# Abstract digit relief: three raised blocks.
for d, dy in enumerate((-0.2, 0.0, 0.2)):
    digit = box(f'PlateDigit_{d}', 0.03, 0.1, 0.16, (-0.04, dy, 0), STEEL)
    digit.parent = plate_grp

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
print('PROP-N1-02 locomotive exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'locomotive tris: {tris}')
