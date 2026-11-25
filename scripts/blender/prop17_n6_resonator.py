"""PROP-N6-02 — Monumental acoustic resonator (prop.n6.resonator).

Builds the "harp-oven" resonator per
docs/blender/props/PROP-N6-02-resonador.md and exports
public/models/props/n6-resonator.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop17_n6_resonator.py

DIMENSIONS: 2.5 m tall x 1.6 m wide x 0.8 m deep. Origin at the BASE center.
The Resonator entity mounts the mesh as pure visual (the FrequencyNode
runtime owns targeting/injection — RF-131): no collision in game. `EchoRing`
(the suspended brass ring in front of the strings) is the node the engine
drives for the decaying echo glow; `InjectionNode` (empty) marks the
injection point in front of the strings.
"""
import math

import bpy

OUT_GLB = 'public/models/props/n6-resonator.glb'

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
STEEL = mat('FUR_Mat_SteelPolished', '#8A9096', 0.25, 0.9)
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
    ob.data.materials.append(material)
    return ob


def empty(name, loc):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.2
    e.location = loc
    scene.collection.objects.link(e)
    return e


root = bpy.data.objects.new('FUR_N6_02_Resonator', None)
scene.collection.objects.link(root)

W, D = 1.6, 0.8
H = 2.5

# ------------------------------------------------------------ ResonanceBox
resbox = bpy.data.objects.new('ResonanceBox', None)
resbox.location = (0, 0, 0)
scene.collection.objects.link(resbox)
resbox.parent = root
# Harp-curved sound box: center column + two curving wings (3 tapered slats
# per side approximate the harp silhouette), base plinth, carved round mouth.
plinth = box('BoxPlinth', W, 0.22, D, (0, 0.11, 0), WOOD)
plinth.parent = resbox
column = box('BoxColumn', 0.3, 2.3, D * 0.6, (0, 1.35, -0.05), WOOD)
column.parent = resbox
for i, sx in enumerate((-1, 1)):
    for k, (dx, hh, dy) in enumerate([(0.45, 1.5, 0.95), (0.3, 0.9, 1.7), (0.12, 0.45, 2.15)]):
        wing = box(f'BoxWing_{i}_{k}', 0.14, hh, D * 0.5,
                   (sx * (0.15 + dx), dy, -0.05), WOOD, rot=(0, 0, sx * -0.35 * (k + 1) / 3))
        wing.parent = resbox
# Carved circular sound mouth on the front face.
mouth_ring = cyl('BoxMouthRing', 0.22, 0.04, (0, 1.0, D / 2 - 0.16), BRASS,
                 rot=(math.pi / 2, 0, 0), verts=20)
mouth_ring.parent = resbox
mouth = cyl('BoxMouth', 0.16, 0.05, (0, 1.0, D / 2 - 0.14), WOOD,
            rot=(math.pi / 2, 0, 0), verts=20)
mouth.parent = resbox

# ----------------------------------------------------------------- Strings
strings = bpy.data.objects.new('Strings', None)
strings.location = (0, 0, 0)
scene.collection.objects.link(strings)
strings.parent = root
# 6 thick steel strings fanning from the base crossbar up to the neck.
crossbar = box('StringCrossbar', W - 0.3, 0.06, 0.06, (0, 0.5, 0.12), STEEL)
crossbar.parent = strings
neck = box('StringNeck', W - 0.1, 0.09, 0.09, (0, 2.3, 0.1), WOOD)
neck.parent = strings
for i in range(6):
    x0 = -0.55 + i * 0.22
    x1 = -0.7 + i * 0.28
    length = math.dist((x0, 0.5), (x1, 2.25))
    ang = math.atan2(x1 - x0, 2.25 - 0.5)
    s = cyl(f'String_{i}', 0.015, length,
            ((x0 + x1) / 2, 1.375, 0.12), STEEL, rot=(ang, 0, 0), verts=6)
    s.parent = strings
    # Top tensioner peg.
    peg = cyl(f'StringPeg_{i}', 0.03, 0.08, (x1, 2.4, 0.1), BRASS,
              rot=(math.pi / 2, 0, 0), verts=8)
    peg.parent = strings

# ----------------------------------------------------------------- BellTop
bell = bpy.data.objects.new('BellTop', None)
bell.location = (0, 0, 0)
scene.collection.objects.link(bell)
bell.parent = root
# Inverted brass bell crown Ø0.6 on top of the column (y 2.5..2.95).
bpy.ops.mesh.primitive_cone_add(radius1=0.3, radius2=0.05, depth=0.45,
                                vertices=20, location=(0, 2.72, -0.05))
bellbody = bpy.context.active_object
bellbody.name = 'BellBody'
bellbody.data.materials.append(BRASS)
bellbody.parent = bell
knob = cyl('BellKnob', 0.05, 0.1, (0, 3.0, -0.05), BRASS, verts=10)
knob.parent = bell

# ------------------------------------------------------------------ Pedals
pedals = bpy.data.objects.new('Pedals', None)
pedals.location = (0, 0, 0)
scene.collection.objects.link(pedals)
pedals.parent = root
# 3 tensioner pedals with ratchet wheels, pivoting about their rear axle.
for i, x in enumerate((-0.5, 0.0, 0.5)):
    pedal = bpy.data.objects.new(f'Pedal_{i}', None)
    pedal.location = (x, 0.3, D / 2 - 0.05)
    scene.collection.objects.link(pedal)
    pedal.parent = pedals
    plate = box(f'PedalPlate_{i}', 0.24, 0.05, 0.4, (0, 0, 0.1), STEEL,
                rot=(-0.35, 0, 0))
    plate.parent = pedal
    ratchet = cyl(f'PedalRatchet_{i}', 0.09, 0.05, (0, 0.05, -0.1), BRASS,
                  rot=(math.pi / 2, 0, 0), verts=12)
    ratchet.parent = pedal

# --------------------------------------------------------------- EchoMeter
meter = bpy.data.objects.new('EchoMeter', None)
meter.location = (0, 0, 0)
scene.collection.objects.link(meter)
meter.parent = root
# Round echo gauge Ø0.3 on the front face at y 1.5.
case = cyl('MeterCase', 0.15, 0.05, (0, 1.5, D / 2 - 0.13), BRASS,
           rot=(math.pi / 2, 0, 0), verts=20)
case.parent = meter
face = cyl('MeterFace', 0.12, 0.02, (0, 1.5, D / 2 - 0.1), STEEL,
           rot=(math.pi / 2, 0, 0), verts=20)
face.parent = meter
# Needle (points up at rest) + tick marks.
needle = box('MeterNeedle', 0.012, 0.1, 0.012, (0, 1.53, D / 2 - 0.08), BRASS)
needle.parent = meter
for k in range(5):
    ang = math.radians(-60 + k * 30)
    tick = box(f'MeterTick_{k}', 0.01, 0.03, 0.01,
               (0.1 * math.sin(ang), 1.5 + 0.1 * math.cos(ang), D / 2 - 0.09),
               BRASS, rot=(0, 0, -ang))
    tick.parent = meter

# --------------------------------------------------------------- EchoRing
echo = bpy.data.objects.new('EchoRing', None)
echo.location = (0, 0, 0)
scene.collection.objects.link(echo)
echo.parent = root
# Suspended brass ring Ø1.2 in front of the strings on two thin arms.
bpy.ops.mesh.primitive_torus_add(major_radius=0.6, minor_radius=0.035,
                                 major_segments=28, minor_segments=8,
                                 location=(0, 1.45, 0.35))
ring = bpy.context.active_object
ring.name = 'EchoRingTorus'
ring.rotation_mode = 'XYZ'
ring.rotation_euler = (math.pi / 2, 0, 0)
ring.data.materials.append(BRASS)
ring.parent = echo
for sx in (-0.45, 0.45):
    arm = box(f'EchoRingArm_{sx:.2f}', 0.03, 0.03, 0.32,
              (sx, 1.45, 0.15), BRASS)
    arm.parent = echo

# InjectionNode empty in front of the strings.
node = empty('InjectionNode', (0, 1.45, 0.45))
node.parent = root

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
print('PROP-N6-02 resonator exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'resonator tris: {tris}')
