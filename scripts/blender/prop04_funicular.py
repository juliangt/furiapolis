"""PROP-N1-04 — Cargo funicular car (prop.n1.funicular).

Builds the PUZ-01-D exit vehicle per docs/blender/props/PROP-N1-04-funicular.md
and exports public/models/props/n1-funicular.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop04_funicular.py

GAMEPLAY ENVELOPE DEVIATION (documented in the E08 plan notes): the prompt's
4 x 3.5 m car is fitted to the KinematicCarrier gameplay envelope — X 3.4
(deck length), Y 2.4 (width), cage deck top at +0.1, origin at the DECK SLAB
CENTER (FunicularPuzzle mounts it inside the carrier body at dock [68, 0, 0];
deck collider + interior wall colliders come from the puzzle, NOT the mesh).
The west door is the named `DoorSlide` node (pivot at local y 0 — the engine
slides it up through the open west bay; the roof shed covers only the east
bay so the panel never pokes through geometry).
"""
import math

import bpy

OUT_GLB = 'public/models/props/n1-funicular.glb'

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
AMBER = mat('FUR_Mat_GlassAmber', '#D8B84A', 0.3, 0.2)
amber_bsdf = AMBER.node_tree.nodes['Principled BSDF']
amber_bsdf.inputs['Emission Color'].default_value = (0.85, 0.72, 0.29, 1)
amber_bsdf.inputs['Emission Strength'].default_value = 0.8

def box(name, sx, sy, sz, loc, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob

def cyl(name, r, depth, loc, material, rot=(0, 0, 0), verts=12):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth,
                                        location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob

HX, HY = 1.7, 1.2   # half length / half width (deck 3.4 x 2.4)
DECK_TOP = 0.1
WALL_TOP = 1.9

root = bpy.data.objects.new('FUR_N1_04_Funicular', None)
scene.collection.objects.link(root)

# ------------------------------------------------------------- CabinPlatform
platform = bpy.data.objects.new('CabinPlatform', None)
platform.location = (0, 0, 0)
scene.collection.objects.link(platform)
slab = box('DeckSlab', 3.4, 2.4, 0.2, (0, 0, 0), STEEL)
slab.parent = platform
# Tread plate ribs + skirting plinth.
for i in range(6):
    rib = box(f'DeckRib_{i}', 3.3, 0.04, 0.02, (0, -0.9 + i * 0.36, 0.11), IRON)
    rib.parent = platform
skirt = box('DeckSkirt', 3.3, 2.3, 0.08, (0, 0, -0.14), IRON)
skirt.parent = platform

# ------------------------------------------------------------- Cage
cage = bpy.data.objects.new('Cage', None)
cage.location = (0, 0, 0)
scene.collection.objects.link(cage)
# U-frame beams: two side frames + front frame (west bay stays open for DoorSlide).
for s in (-1, 1):
    post_f = box(f'CagePostFront_{s}', 0.06, 0.06, WALL_TOP - DECK_TOP,
                 (-HX + 0.03, s * (HY - 0.03), (DECK_TOP + WALL_TOP) / 2), IRON)
    post_f.parent = cage
    post_b = box(f'CagePostBack_{s}', 0.06, 0.06, WALL_TOP - DECK_TOP,
                 (HX - 0.03, s * (HY - 0.03), (DECK_TOP + WALL_TOP) / 2), IRON)
    post_b.parent = cage
    rail = box(f'CageRailTop_{s}', 3.4, 0.06, 0.06, (0, s * (HY - 0.03), WALL_TOP - 0.03), IRON)
    rail.parent = cage
    rail_b = box(f'CageRailMid_{s}', 3.4, 0.05, 0.05, (0, s * (HY - 0.03), 1.15), IRON)
    rail_b.parent = cage
# Front (east) wall frame + bars.
front = box('CageFrontBeam', 0.06, 2.4, 0.06, (HX - 0.03, 0, WALL_TOP - 0.03), IRON)
front.parent = cage
n_bars = 10
for b in range(n_bars):
    y = -HY + 0.12 + b * ((2 * HY - 0.24) / (n_bars - 1))
    bar = cyl(f'CageBar_{b}', 0.02, WALL_TOP - DECK_TOP - 0.1,
              (HX - 0.06, y, (DECK_TOP + WALL_TOP) / 2), IRON, verts=6)
    bar.parent = cage
# Side bars (both sides).
n_side = 14
for s in (-1, 1):
    for b in range(n_side):
        x = -HX + 0.12 + b * ((2 * HX - 0.24) / (n_side - 1))
        bar = cyl(f'CageSideBar_{s}_{b}', 0.02, WALL_TOP - DECK_TOP - 0.1,
                  (x, s * (HY - 0.06), (DECK_TOP + WALL_TOP) / 2), IRON, verts=6)
        bar.parent = cage

# West guide posts (DoorSlide travels between them, above the open bay).
for s in (-1, 1):
    post = box(f'GuidePost_{s}', 0.08, 0.08, 3.8, (-HX + 0.06, s * (HY - 0.1), 1.9), IRON)
    post.parent = cage
    cap = box(f'GuideCap_{s}', 0.2, 0.2, 0.08, (-HX + 0.06, s * (HY - 0.1), 3.82), IRON)
    cap.parent = cage

# ------------------------------------------------------------- DoorSlide
# Pivot at local origin (center of the closed panel); engine translates +y_up.
door = bpy.data.objects.new('DoorSlide', None)
door.location = (-HX + 0.08, 0, 0.95)
scene.collection.objects.link(door)
panel = box('DoorPanel', 0.08, 2.3, 1.7, (0, 0, 0), STEEL)
panel.parent = door
stiff = box('DoorStiffener', 0.1, 2.2, 0.08, (0, 0, 0.5), IRON)
stiff.parent = door
handle = box('DoorHandle', 0.05, 0.14, 0.3, (-0.08, 0.7, -0.2), IRON)
handle.parent = door

# ------------------------------------------------------------- RoofShed
roof = bpy.data.objects.new('RoofShed', None)
roof.location = (0, 0, 0)
scene.collection.objects.link(roof)
# Single-slope sheet over the EAST bay (x -0.6..1.7), high edge toward +x.
sheet = box('RoofSheet', 2.3, 2.5, 0.06, (0.55, 0, 2.45), STEEL, rot=(0, -0.1, 0))
sheet.parent = roof
gutter = box('RoofGutter', 2.3, 0.08, 0.08, (0.55, -HY - 0.05, 2.3), IRON)
gutter.parent = roof
for s in (-1, 1):
    rpost = box(f'RoofPost_{s}', 0.07, 0.07, 0.62, (HX - 0.1, s * (HY - 0.15), 2.2), IRON)
    rpost.parent = roof
# Hanging lamp (amber, dim — the puzzle lights its own cab lamps on power).
lamp = cyl('RoofLamp', 0.08, 0.12, (0.4, 0, 2.1), AMBER, verts=10)
lamp.parent = roof
wire = cyl('RoofLampWire', 0.008, 0.25, (0.4, 0, 2.28), IRON, verts=6)
wire.parent = roof

# ------------------------------------------------------------- WheelAssemblies
assemblies = bpy.data.objects.new('WheelAssemblies', None)
assemblies.location = (0, 0, 0)
scene.collection.objects.link(assemblies)
for w, wx in enumerate((-1.2, 1.2)):
    for s in (-1, 1):
        asm = bpy.data.objects.new(f'WheelAsm_{w}_{s}', None)
        asm.location = (wx, s * (HY + 0.06), -0.15)
        scene.collection.objects.link(asm)
        asm.parent = assemblies
        axle = cyl(f'AsmAxle_{w}_{s}', 0.04, 0.3, (0, 0, 0), IRON, rot=(0, math.pi / 2, 0), verts=8)
        axle.parent = asm
        wheel = cyl(f'AsmWheel_{w}_{s}', 0.25, 0.08, (0, s * 0.12, 0), IRON, rot=(0, math.pi / 2, 0))
        wheel.parent = asm
        hub = cyl(f'AsmHub_{w}_{s}', 0.06, 0.14, (0, s * 0.12, 0), STEEL, rot=(0, math.pi / 2, 0), verts=8)
        hub.parent = asm

# ------------------------------------------------------------- CableTensioner
tensioner = bpy.data.objects.new('CableTensioner', None)
tensioner.location = (HX - 0.25, 0, 0.5)
scene.collection.objects.link(tensioner)
pulley = cyl('TensionerPulley', 0.3, 0.08, (0, 0, 0.4), IRON, rot=(0, math.pi / 2, 0), verts=16)
pulley.parent = tensioner
cable = cyl('TensionerCable', 0.015, 0.7, (-0.35, 0, 0.4), IRON, rot=(0, math.pi / 2, 0), verts=6)
cable.parent = tensioner
weight = box('TensionerWeight', 0.25, 0.25, 0.3, (0.3, 0, -0.15), IRON)
weight.parent = tensioner

# ------------------------------------------------------------- SignalLamp
lamp_grp = bpy.data.objects.new('SignalLamp', None)
lamp_grp.location = (HX - 0.1, 0, WALL_TOP + 0.15)
scene.collection.objects.link(lamp_grp)
body_m = box('SignalLampBody', 0.1, 0.3, 0.16, (0, 0, 0), IRON)
body_m.parent = lamp_grp
red_mat = mat('FUR_Mat_LampRed', '#B33A2B', 0.3, 0.1)
red_mat.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (0.7, 0.23, 0.17, 1)
red_mat.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0.5
eye_r = cyl('SignalLampEyeRed', 0.05, 0.04, (-0.06, -0.1, 0), red_mat, rot=(0, math.pi / 2, 0), verts=10)
eye_r.parent = lamp_grp
eye_a = cyl('SignalLampEyeAmber', 0.05, 0.04, (-0.06, 0.1, 0), AMBER, rot=(0, math.pi / 2, 0), verts=10)
eye_a.parent = lamp_grp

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
print('PROP-N1-04 funicular exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'funicular tris: {tris}')
