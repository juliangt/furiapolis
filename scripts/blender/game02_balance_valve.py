"""GAME-02 — Válvula de Distribución Principal (game.balance-valve).

Builds the level-end decision machine per
docs/blender/sistemas/GAME-02-valvula-balanza.md and exports
public/models/game/balance-valve.glb (Draco level 7).
Run: Blender -b -P scripts/blender/game02_balance_valve.py

Prompt-faithful: console 3.0 (X width) x 2.2 (Y height, Blender Y-up — the
prompt's "alto") x 1.0 (Z depth), origin at the BASE center, front facing
+Y (the prompt's orientation; the glTF export maps Blender +Y to -Z, the
entity applies the final yaw). Prompt deviation: the outlet gates are read
as TOP-left ("torres") and BOTTOM-right ("subsuelo") on the console FRONT
(±Y face), rendered as brass-framed gate plates with indicator flags —
placed on the front face instead of literal up/down offsets so both stay
visible at eye height.
Named nodes (pivots per prompt): ConsoleBody, WheelCrystal (spins on its
axis), WheelIron, BalanceDial group with BalanceNeedle (pivot at center),
OutletGates group with GateCrystal/GateIron (indicator flags, pivot at
hinge), InstructionPlate, InteractNode_Crystal / InteractNode_Iron empties
in front of each wheel.
"""
import math

import bpy

OUT_GLB = 'public/models/game/balance-valve.glb'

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


IRONCAST = mat('FUR_Mat_IronCast', '#2B2E33', 0.75, 0.4)
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
GLASS = mat('FUR_Mat_GlassAmber', '#E8A33D', 0.2, 0.3)
STEEL = mat('FUR_Mat_SteelRaw', '#5A5D60', 0.5, 0.8)


def box(name, sx, sy, sz, loc, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob


def cyl(name, r, depth, loc, material, rot=(0, 0, 0), verts=14):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth,
                                        location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def torus(name, R, r, loc, material, rot=(0, 0, 0), segs=18, minor=7):
    bpy.ops.mesh.primitive_torus_add(major_segments=segs, minor_segments=minor,
                                     major_radius=R, minor_radius=r,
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


W = 3.0   # console width  (X)
H = 2.2   # console height (Y)
D = 1.0   # console depth  (Z)
FRONT = D / 2  # front face at +Y

root = bpy.data.objects.new('FUR_GAME_02_BalanceValve', None)
scene.collection.objects.link(root)

# ------------------------------------------------------------ ConsoleBody
body = bpy.data.objects.new('ConsoleBody', None)
body.location = (0, 0, 0)
scene.collection.objects.link(body)
body.parent = root

# Stepped front: base plinth, mid desk, upper cabinet.
plinth = box('BodyPlinth', W, 0.35, D, (0, 0.175, 0), IRONCAST)
plinth.parent = body
desk = box('BodyDesk', W - 0.2, 0.8, D - 0.15, (0, 0.85, -0.05), IRONCAST)
desk.parent = body
cabinet = box('BodyCabinet', W - 0.5, 1.0, D - 0.3, (0, 1.7, -0.1), IRONCAST)
cabinet.parent = body
# Front ribs (casting fins) on the desk face.
for i, px in enumerate((-1.1, -0.55, 0.55, 1.1)):
    rib = box(f'BodyRib_{i}', 0.1, 0.6, 0.06, (px, 0.85, FRONT - 0.02), IRONCAST)
    rib.parent = body
# City-emblem frieze strip across the cabinet front.
frieze = box('BodyFrieze', W - 0.7, 0.16, 0.05, (0, 2.05, FRONT - 0.17), BRASS)
frieze.parent = body
# Twin outlet pipes leaving the back, one per side (decision conduits).
for tag, px in (('Crystal', -0.9), ('Iron', 0.9)):
    pipe = cyl(f'OutletPipe_{tag}', 0.14, 1.2, (px, 1.6, -FRONT - 0.4),
               STEEL, rot=(math.pi / 2, 0, 0), verts=12)
    pipe.parent = body

# ------------------------------------------------------------ Wheels (levers)
# Each wheel: rim torus + 4 spokes + hub, pivot AT the wheel center so the
# engine can spin it on its axis (axis = Z after the front-facing build —
# the wheel plane lies in XY, facing the front).


def wheel(tag, px, rim_material, inset_mesh):
    pivot = bpy.data.objects.new(f'Wheel{tag}', None)
    pivot.location = (px, 1.45, FRONT + 0.12)
    scene.collection.objects.link(pivot)
    pivot.parent = root
    rim = torus(f'WheelRim_{tag}', 0.55, 0.07, (0, 0, 0), BRASS,
                rot=(math.pi / 2, 0, 0))
    rim.parent = pivot
    for i in range(4):
        ang = math.pi / 2 * i
        spoke = box(f'WheelSpoke_{tag}_{i}', 0.07, 1.0, 0.05, (0, 0, 0), BRASS,
                    rot=(0, 0, ang))
        spoke.parent = pivot
    hub = cyl(f'WheelHub_{tag}', 0.12, 0.18, (0, 0, 0), BRASS,
              rot=(math.pi / 2, 0, 0), verts=12)
    hub.parent = pivot
    inset_mesh.parent = pivot
    return pivot


# Crystal wheel (LEFT, x negative): amber gem Ø0.3 on the hub.
gem = cyl('WheelCrystalGem', 0.15, 0.1, (0, 0, 0.14), GLASS,
          rot=(math.pi / 2, 0, 0), verts=12)
wheel('Crystal', -0.95, BRASS, gem)
# Iron wheel (RIGHT, x positive): raw-iron ingot prism on the hub.
ingot = box('WheelIronIngot', 0.3, 0.14, 0.1, (0, 0, 0.14), STEEL)
wheel('Iron', 0.95, BRASS, ingot)

# ------------------------------------------------------------ BalanceDial
dial_root = bpy.data.objects.new('BalanceDial', None)
dial_root.location = (0, 1.7, FRONT - 0.14)
scene.collection.objects.link(dial_root)
dial_root.parent = root

dial_face = cyl('BalanceDialFace', 0.35, 0.04, (0, 0, 0), BRASS,
                rot=(math.pi / 2, 0, 0), verts=20)
dial_face.parent = dial_root
# Relief marks: cristal mark left, hierro mark right.
for tag, px in (('Crystal', -0.22), ('Iron', 0.22)):
    mark = box(f'BalanceMark_{tag}', 0.06, 0.08, 0.02, (px, 0.03, 0.02), IRONCAST)
    mark.parent = dial_root

needle = bpy.data.objects.new('BalanceNeedle', None)
needle.location = (0, 0, 0.04)
scene.collection.objects.link(needle)
needle.parent = dial_root
needle_mesh = box('BalanceNeedleMesh', 0.03, 0.56, 0.012, (0, 0.2, 0), IRONCAST)
needle_mesh.parent = needle

# ------------------------------------------------------------ OutletGates
gates = bpy.data.objects.new('OutletGates', None)
gates.location = (0, 0, 0)
scene.collection.objects.link(gates)
gates.parent = root

# Two gate plates with brass frames + hinged indicator flags (pivot at the
# hinge edge so the engine can raise the chosen side's flag).
for tag, px, py in (('Crystal', -0.95, 0.6), ('Iron', 0.95, 0.6)):
    frame = box(f'GateFrame_{tag}', 0.55, 0.4, 0.06, (px, py, FRONT - 0.02), BRASS)
    frame.parent = gates
    plate = box(f'GatePlate_{tag}', 0.4, 0.28, 0.03, (px, py, FRONT + 0.01), STEEL)
    plate.parent = gates
    flag = bpy.data.objects.new(f'Gate{tag}', None)
    flag.location = (px - 0.2, py + 0.14, FRONT + 0.05)
    scene.collection.objects.link(flag)
    flag.parent = gates
    flag_mesh = box(f'GateFlag_{tag}', 0.24, 0.12, 0.015, (0.12, -0.06, 0), GLASS)
    flag_mesh.parent = flag

# ------------------------------------------------------------ InstructionPlate
plate = box('InstructionPlate', 0.7, 0.45, 0.04, (0, 0.6, FRONT - 0.01), BRASS)
plate.parent = body
# Two relief icons: tower (cristal) / gear (hierro).
tower = box('PlateIcon_Tower', 0.08, 0.2, 0.02, (-0.18, 0.62, FRONT + 0.02), IRONCAST)
tower.parent = plate
gear = torus('PlateIcon_Gear', 0.07, 0.03, (0.18, 0.62, FRONT + 0.02), IRONCAST,
             rot=(math.pi / 2, 0, 0), segs=10, minor=6)
gear.parent = plate

# ------------------------------------------------------------ InteractionNodes
empty('InteractNode_Crystal', (-0.95, 1.2, FRONT + 0.7)).parent = root
empty('InteractNode_Iron', (0.95, 1.2, FRONT + 0.7)).parent = root

# ---------------------------------------------------------------- export
def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)

for o in walk(root):
    o.select_set(True)

tris = 0
for o in walk(root):
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'[game02] total triangles: {tris} (budget 8000)')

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
print(f'[game02] exported {OUT_GLB}')
