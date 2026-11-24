"""PROP-N4-03 — hydraulic control panel (prop.n4.hydraulic-panel).

Builds the PUZ-04-B valve-station panel per
docs/blender/props/PROP-N4-03-panel-hidraulico.md and exports
public/models/props/n4-hydraulic-panel.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop12_n4_hydraulic_panel.py

2.4 m (X) × 0.7 m (Y depth) × 2.2 m tall, origin at the base center. Front
faces Blender −Y (= glTF +Z at rotationY 0, the N2 master-valve convention).
Named nodes per the prompt: ConsoleBody, Handwheel_01..03 (pivot empties on
the axle — the puzzle's receptor anchor points), PressureGauges,
SchematicPlate, BankLever, PilotLamps.

Minor documented deviation: the pilot lamps share one emissive red and one
emissive green material (2 red + 2 green lamps per prompt, sub-material
emissive — max 4 materials respected).

Placed at the three PUZ-04-B valve stations in level-04 (replacing the
kit.valve-giant stand-in); registry collider: solid conservative box
(verify 'fit'), lamps/pedestal dressing stays procedural in ValveCrossing.
"""
import math

import bpy

OUT_GLB = 'public/models/props/n4-hydraulic-panel.glb'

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


IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.55, 0.8)
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
WHITE = mat('FUR_Mat_GaugeWhite', '#EDEAE2', 0.4, 0.0)
RED = mat('FUR_Mat_PilotRed', '#C84B5A', 0.4, 0.0, emissive='#C84B5A', emit_strength=1.2)
GREEN = mat('FUR_Mat_PilotGreen', '#4E8A6A', 0.4, 0.0, emissive='#4E8A6A', emit_strength=1.2)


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


root = bpy.data.objects.new('FUR_N4_03_HydraulicPanel', None)
scene.collection.objects.link(root)

FRONT = -0.35  # front face plane (Blender −Y)

# ------------------------------------------------------------- ConsoleBody
box('ConsoleBody_Base', 2.4, 0.7, 0.9, (0, 0, 0.45), IRON)
# Vertical front riser + inclined top console plane (~20 deg).
box('ConsoleBody_Front', 2.4, 0.12, 0.7, (0, FRONT - 0.06, 1.0), IRON)
tilt = math.radians(20)
box('ConsoleBody_Deck', 2.4, 0.75, 0.1, (0, 0.05, 1.45), IRON,
    rot=(tilt, 0, 0))
# Side ribs.
for sx in (-1.14, 1.14):
    box(f'ConsoleBody_Rib_{sx:.2f}', 0.12, 0.5, 1.9, (sx, 0, 0.95), IRON)

# ------------------------------------------------------------- Handwheels
# 3 volantes Ø0.5 on the front face; each built around a pivot empty on the
# axle (Blender Z = wheel axis, pointing out of the front).
for i, wx in enumerate((-0.7, 0.0, 0.7)):
    hub_name = f'Handwheel_{i + 1:02d}'
    pivot = empty(hub_name, (wx, FRONT - 0.18, 1.55))
    bpy.ops.mesh.primitive_torus_add(major_radius=0.25, minor_radius=0.035,
                                     major_segments=16, minor_segments=6,
                                     location=(0, 0, 0))
    torus = bpy.context.active_object
    torus.name = f'{hub_name}_Rim'
    torus.data.materials.append(BRASS)
    torus.parent = pivot
    hub = cyl(f'{hub_name}_Hub', 0.06, 0.16, (0, 0, 0), BRASS)
    hub.parent = pivot
    for s in range(4):
        a = s * math.pi / 2
        spoke = box(f'{hub_name}_Spoke_{s}', 0.44, 0.04, 0.04, (0, 0, 0), BRASS,
                    rot=(0, 0, a))
        spoke.location = (0.22 * math.cos(a), 0.22 * math.sin(a), 0)
        spoke.parent = pivot
    axle = cyl(f'{hub_name}_Axle', 0.035, 0.25, (wx, FRONT - 0.06, 1.55), BRASS,
               rot=(math.pi / 2, 0, 0), verts=10)

# ------------------------------------------------------------- PressureGauges
for i, gx in enumerate((-0.7, 0.0, 0.7)):
    case = cyl(f'PressureGauges_Case_{i}', 0.15, 0.08, (gx, FRONT - 0.04, 1.95),
               BRASS, rot=(math.pi / 2, 0, 0), verts=16)
    face = cyl(f'PressureGauges_Face_{i}', 0.12, 0.02, (gx, FRONT - 0.10, 1.95),
               WHITE, rot=(math.pi / 2, 0, 0), verts=16)
    needle = box(f'PressureGauges_Needle_{i}', 0.02, 0.02, 0.1,
                 (gx, FRONT - 0.12, 1.97), IRON, rot=(0, 0.6, 0))

# ------------------------------------------------------------- SchematicPlate
box('SchematicPlate', 1.6, 0.04, 0.5, (0, FRONT - 0.02, 0.45), BRASS)
# Engraved relief: abstract pipe lines + 6 valve symbols (thin raised strips).
for j, (ly, lz, horizontal) in enumerate((
        (-0.55, 0.45, True), (0.55, 0.45, True), (0.0, 0.6, False),
        (-0.3, 0.3, True), (0.3, 0.3, True), (0.0, 0.45, False))):
    if horizontal:
        box(f'SchematicPlate_Line_{j}', 1.0, 0.02, 0.03, (0, FRONT - 0.05, lz), IRON)
    else:
        box(f'SchematicPlate_Line_{j}', 0.03, 0.02, 0.5, (0, FRONT - 0.05, lz), IRON)
for j in range(6):
    vx = -0.6 + j * 0.24
    box(f'SchematicPlate_Valve_{j}', 0.07, 0.03, 0.07, (vx, FRONT - 0.06, 0.45), IRON,
        rot=(0, 0, math.pi / 4))

# ------------------------------------------------------------- BankLever
box('BankLever_Quadrant', 0.3, 0.06, 0.5, (0.95, FRONT - 0.02, 1.2), BRASS)
pivot = empty('BankLever', (0.95, FRONT - 0.1, 1.35))
arm = box('BankLever_Arm', 0.05, 0.05, 0.6, (0.95, FRONT - 0.1, 1.65), IRON,
          rot=(-0.5, 0, 0))
arm.parent = pivot
knob = bpy.ops.mesh.primitive_uv_sphere_add(radius=0.06, segments=10, ring_count=8,
                                            location=(0.95, FRONT - 0.24, 1.9))
knob = bpy.context.active_object
knob.name = 'BankLever_Knob'
knob.data.materials.append(BRASS)
knob.parent = pivot

# ------------------------------------------------------------- PilotLamps
for i, (lx, m) in enumerate(((-1.0, RED), (-0.8, GREEN), (0.8, GREEN), (1.0, RED))):
    base = cyl(f'PilotLamps_Brace_{i}', 0.06, 0.06, (lx, FRONT - 0.06, 0.85), BRASS,
               rot=(math.pi / 2, 0, 0), verts=10)
    lamp = cyl(f'PilotLamps_Lamp_{i}', 0.045, 0.05, (lx, FRONT - 0.11, 0.85), m,
               rot=(math.pi / 2, 0, 0), verts=10)

# ---------------------------------------------------------------- parent tree
for ob in bpy.data.objects:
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
print('PROP-N4-03 hydraulic panel exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'hydraulic panel tris: {tris}')
