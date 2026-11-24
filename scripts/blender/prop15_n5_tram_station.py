"""PROP-N5-04 — aerial tram station (prop.n5.tram-station).

Builds the PUZ-05-C disembark station per
docs/blender/props/PROP-N5-04-estacion-tranvia.md and exports
public/models/props/n5-tram-station.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop15_n5_tram_station.py

12 m (X) × 4 m deck height (Y) × 5.5 m (Z with the marquise at 4.5 m and the
inlaid aerial rail at ~4.2 m deck center — the tram's RailBogie anchors there
when parked), origin at the center of the column base. Named nodes per the
prompt: PlatformDeck, Marquise, SupportColumns, RailInlay, BoardingGates,
TicketKiosk, StationClock, StairsDown.

Front faces Blender −Y (= glTF +Z at rotationY 0): gates + stairs + kiosk
read from the front. The 12 × 0.25 m steps stay within the game's 0.35 m
autostep (acceptance #2).
"""
import math

import bpy

OUT_GLB = 'public/models/props/n5-tram-station.glb'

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


STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.5, 0.7)
IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.55, 0.8)
GLASS = mat('FUR_Mat_GlassAmber', '#D8B84A', 0.3, 0.1,
            emissive='#D8B84A', emit_strength=1.0)
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
WOOD = mat('FUR_Mat_WoodCrate', '#3E2F23', 0.7, 0.05)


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


# ---------------------------------------------------------- SupportColumns
# 4 cast-iron columns with capitals, 4 m to the deck underside.
for cx in (-5.2, 5.2):
    for cz in (-1.6, 1.6):
        col = cyl(f'SupportColumns_{cx}_{cz}'.replace('-', 'm'), 0.22, 3.8,
                  (cx, cz, 1.9), IRON, verts=12)
        base = cyl(f'SupportColumns_Base_{cx}_{cz}'.replace('-', 'm'), 0.3, 0.2,
                   (cx, cz, 0.1), IRON, verts=12)
        cap = cyl(f'SupportColumns_Cap_{cx}_{cz}'.replace('-', 'm'), 0.28, 0.16,
                  (cx, cz, 3.86), IRON, verts=12)

# ----------------------------------------------------------- PlatformDeck
# Ribbed deck: y 3.8..4.0 (top at 4.0), 12 × 4 m, toothed edge + skirt.
deck = box('PlatformDeck', 12.0, 4.0, 0.2, (0, 0, 3.9), STEEL)
skirt = box('PlatformDeck_Skirt', 11.8, 3.8, 0.25, (0, 0, 3.68), IRON)
for i in range(11):
    rib = box(f'PlatformDeck_Rib_{i}', 0.1, 0.12, 0.06,
              (-5.0 + i, -2.02, 3.98), IRON)

# --------------------------------------------------------------- RailInlay
# Inverted-I rail inlaid along the deck center (z 0), top at 4.2.
web = box('RailInlay_Web', 12.0, 0.12, 0.12, (0, 0, 4.12), BRASS)
for yy in (-0.06, 0.06):
    flange = box(f'RailInlay_Flange_{yy}', 12.0, 0.3, 0.05, (0, yy, 4.02), BRASS)
for i in range(7):
    sep = box(f'RailInlay_Separator_{i}', 0.1, 0.4, 0.1, (-4.8 + i * 1.6, 0, 4.14), IRON)

# --------------------------------------------------------------- Marquise
# Amber glass roof over a curved iron frame, roof plane at 4.5..4.7.
marq = empty('Marquise', (0, 0, 4.5))
glass_roof = box('Marquise_Glass', 11.4, 4.6, 0.08, (0, 0, 0.2), GLASS)
glass_roof.parent = marq
ridge = box('Marquise_RidgeBeam', 11.4, 0.16, 0.16, (0, 0, 0.28), IRON)
ridge.parent = marq
for i in range(8):
    nerv = box(f'Marquise_Nerve_{i}', 0.08, 4.4, 0.14, (-4.9 + i * 1.4, 0, 0.14), IRON)
    nerv.parent = marq
# Side posts from the deck up to the marquise.
for sx in (-5.5, 5.5):
    for yy in (-1.9, 1.9):
        post = box(f'Marquise_Post_{sx}_{yy}'.replace('-', 'm'), 0.1, 0.1, 0.4,
                   (sx, yy, 0.2), IRON)
        post.parent = marq

# ----------------------------------------------------------- BoardingGates
# Two 1.4 × 2 m deck gates with hinge pivots, front face (Blender −Y).
for i, gx in enumerate((-3.0, 3.0)):
    pivot = empty(f'BoardingGates_{i + 1:02d}', (gx, -1.9, 4.0))
    gate = box(f'BoardingGates_{i + 1:02d}_Leaf', 1.4, 0.06, 2.0,
               (0, 0.03, 1.0), IRON)
    gate.parent = pivot
    for cxx in (-0.45, 0.45):
        chain = cyl(f'BoardingGates_{i + 1:02d}_Chain_{cxx}', 0.02, 0.5,
                    (cxx, 0.1, 1.6), STEEL, rot=(math.pi / 2, 0, 0), verts=8)
        chain.parent = pivot

# ------------------------------------------------------------- TicketKiosk
# Kiosk on the deck's south side with awning + counter + Guild plate.
kiosk_body = box('TicketKiosk_Body', 1.8, 1.6, 2.2, (4.6, 0.9, 5.1), STEEL)
awning = box('TicketKiosk_Awning', 2.0, 0.9, 0.08, (4.6, 0.4, 6.3), GLASS,
             rot=(0.35, 0, 0))
counter = box('TicketKiosk_Counter', 1.6, 0.4, 0.1, (4.6, 0.15, 5.6), WOOD)
plate = box('TicketKiosk_Plate', 0.9, 0.04, 0.4, (4.6, 0.14, 6.0), BRASS)

# ----------------------------------------------------------- StationClock
# Ø0.8 m 10-hour clock under the marquise, static hands.
case = cyl('StationClock_Case', 0.4, 0.12, (-4.2, 1.9, 5.6), BRASS,
           rot=(math.pi / 2, 0, 0), verts=20)
face = cyl('StationClock_Face', 0.34, 0.03, (-4.2, 1.83, 5.6), mat(
    'FUR_Mat_ClockWhite', '#EDEAE2', 0.4, 0.0), rot=(math.pi / 2, 0, 0), verts=20)
hand_h = box('StationClock_HandHour', 0.03, 0.02, 0.18, (-4.2, 1.8, 5.6), IRON,
             rot=(0, math.radians(300), 0))
hand_m = box('StationClock_HandMinute', 0.02, 0.02, 0.28, (-4.2, 1.8, 5.66), IRON,
             rot=(0, math.radians(60), 0))

# -------------------------------------------------------------- StairsDown
# 12 steps × 0.25 m with handrails, descending on the front face (−Y).
STEPS = 12
for i in range(STEPS):
    h = 4.0 - (i + 1) * 0.25
    step = box(f'StairsDown_Step_{i:02d}', 2.4, 0.45, max(h, 0.25),
               (-1.0, -2.0 - i * 0.45, h / 2), IRON)
for sx in (-2.3, 0.3):
    rail = box(f'StairsDown_Rail_{sx}', 0.06, 6.0, 0.06, (sx, -4.3, 4.6), BRASS,
               rot=(0.36, 0, 0))

# ---------------------------------------------------------------- parent tree
root = bpy.data.objects.new('FUR_N5_04_TramStation', None)
scene.collection.objects.link(root)
for ob in list(bpy.data.objects):
    if ob.name != root.name:
        ob.parent = root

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
print('PROP-N5-04 tram station exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'tram station tris: {tris}')
