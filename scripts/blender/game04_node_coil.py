"""GAME-04 — Nodo Bobina (game.node-coil).

Builds the compact induction coil per
docs/blender/sistemas/GAME-04-nodo-bobina.md and exports
public/models/game/node-coil.glb (Draco level 7).
Run: Blender -b -P scripts/blender/game04_node_coil.py

Prompt-faithful: 1.2 h x 0.6 w x 0.3 d, origin at base center, band-neutral.
Mount deviation (documented in the E08 plan notes): the prompt's wall-mount
plate doubles as a slim FLOOR STAND (standoff feet under the plate) because
the N1 receivers stand free on the level slabs, not on walls — the plate,
insulators and wall-bolt look stay intact, so the asset still reads as
wall-mountable in later levels. Front (InteractionNode) faces +Z.
Named nodes: CoreRod, DischargeCap (CapNode), WallMount, CircuitLever
(pivot at hinge), FieldRing, InteractionNode empty.
"""
import math

import bpy

OUT_GLB = 'public/models/game/node-coil.glb'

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


COPPER = mat('FUR_Mat_CopperWire', '#8A5A32', 0.45, 0.85)
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
CERAMIC = mat('FUR_Mat_CeramicWhite', '#D9D4C8', 0.6, 0.05)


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


def torus(name, R, r, loc, material, rot=(0, 0, 0), segs=20, minor=8):
    bpy.ops.mesh.primitive_torus_add(major_segments=segs, minor_segments=minor,
                                     major_radius=R, minor_radius=r,
                                     location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def empty(name, loc):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.12
    e.location = loc
    scene.collection.objects.link(e)
    return e


root = bpy.data.objects.new('FUR_GAME_04_NodeCoil', None)
scene.collection.objects.link(root)

# ---------------------------------------------------------------- WallMount
mount = bpy.data.objects.new('WallMount', None)
mount.location = (0, 0, 0)
scene.collection.objects.link(mount)
mount.parent = root

plate = box('MountPlate', 0.4, 1.0, 0.04, (0, 0.6, -0.1), BRASS)
plate.parent = mount
# Two ribbed ceramic insulators carrying the plate (floor standoff feet in
# the N1 free-standing mount; wall bolts on a real wall).
for tag, px in (('L', -0.14), ('R', 0.14)):
    ins = cyl(f'Insulator_{tag}', 0.045, 0.12, (px, 0.06, -0.1), CERAMIC)
    ins.parent = mount
    for i in range(3):
        rib = cyl(f'InsulatorRib_{tag}_{i}', 0.06, 0.02,
                  (px, 0.03 + i * 0.03, -0.1), CERAMIC)
        rib.parent = mount
    bolt = cyl(f'MountBolt_{tag}', 0.025, 0.06, (px, 1.08, -0.1), BRASS)
    bolt.parent = mount

# ---------------------------------------------------------------- CoreRod
core = bpy.data.objects.new('CoreRod', None)
core.location = (0, 0, 0)
scene.collection.objects.link(core)
core.parent = root

rod = cyl('CoreRodShaft', 0.025, 0.9, (0, 0.55, 0.02), BRASS)
rod.parent = core
# 10 copper rings (suggested winding).
for i in range(10):
    ring = torus(f'CoilRing_{i}', 0.125, 0.02,
                 (0, 0.2 + i * 0.075, 0.02), COPPER,
                 rot=(math.pi / 2, 0, 0))
    ring.parent = core

# ---------------------------------------------------------------- DischargeCap
cap_root = bpy.data.objects.new('DischargeCap', None)
cap_root.location = (0, 1.06, 0.02)
scene.collection.objects.link(cap_root)
cap_root.parent = root

bell = cyl('CapBell', 0.15, 0.12, (0, 0.04, 0), BRASS, verts=18)
bell.parent = cap_root
sphere = cyl('CapSphere', 0.06, 0.12, (0, 0.14, 0), BRASS, verts=14)
sphere.parent = cap_root
cap_node = empty('CapNode', (0, 0.14, 0))
cap_node.parent = cap_root

# ---------------------------------------------------------------- CircuitLever
lever_root = bpy.data.objects.new('CircuitLever', None)
lever_root.location = (0.17, 0.42, 0.04)
scene.collection.objects.link(lever_root)
lever_root.parent = root

quadrant = box('LeverQuadrant', 0.02, 0.16, 0.12, (0.06, 0.08, 0), BRASS)
quadrant.parent = lever_root
for i, a in enumerate((-0.5, 0.0, 0.5)):
    notch = box(f'LeverNotch_{i}', 0.015, 0.03, 0.03,
                (0.06, 0.12, 0.05 * a), COPPER)
    notch.parent = lever_root
# Hinge pivot at the lever base; engine flips it by phase.
lever = bpy.data.objects.new('CircuitLeverPivot', None)
lever.location = (0.0, 0.0, 0.0)
scene.collection.objects.link(lever)
lever.parent = lever_root
stick = box('LeverStick', 0.025, 0.18, 0.025, (0, 0.09, 0), BRASS,
            rot=(0, 0.5, 0))
stick.parent = lever
knob = cyl('LeverKnob', 0.025, 0.04, (0, 0.19, 0), COPPER)
knob.parent = lever

# ---------------------------------------------------------------- FieldRing
field = bpy.data.objects.new('FieldRing', None)
field.location = (0, 0.65, 0.02)
scene.collection.objects.link(field)
field.parent = root

ring = torus('FieldRingMesh', 0.25, 0.015, (0, 0, 0), BRASS,
             rot=(math.pi / 2, 0, 0), segs=24)
ring.parent = field
for i in range(3):
    a = 2 * math.pi * i / 3
    tie = box(f'FieldRingTie_{i}', 0.015, 0.06, 0.015,
              (0.25 * math.cos(a), 0.0, 0.25 * math.sin(a)), BRASS)
    tie.parent = field

# ---------------------------------------------------------------- Interaction
interaction = empty('InteractionNode', (0, 0.9, 0.28))
interaction.parent = root

# ---------------------------------------------------------------- export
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
print('GAME-04 node-coil exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'node-coil tris: {tris}')
