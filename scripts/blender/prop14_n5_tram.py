"""PROP-N5-03 — aerial tram cabin (prop.n5.tram).

Builds the PUZ-05-C hanging tram per
docs/blender/props/PROP-N5-03-tranvia.md and exports
public/models/props/n5-tram.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop14_n5_tram.py

6.0 m (X) × 2.4 m (Y) × 3.4 m (Z incl. the 0.6 m roof bogie), origin at the
center of the CABIN BASE (the PUZ-05-C carrier parks the cabin base at the
station deck level). Named nodes per the prompt: CabinBody, RailBogie (the
level-rail anchor empty at the bogie top), BellowsDoors, InteriorSeats,
EdgeLanterns, DestinationBoard, CouplingHook.

Front faces Blender −Y (= glTF +Z at rotationY 0, the project convention).
The bellows doors are separate named meshes so the engine can animate the
rear disembark; the drive cycle itself is engine-side (KinematicCarrier).
"""
import math

import bpy

OUT_GLB = 'public/models/props/n5-tram.glb'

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
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
WOOD = mat('FUR_Mat_WoodCrate', '#3E2F23', 0.7, 0.05)
GLASS = mat('FUR_Mat_GlassAmber', '#D8B84A', 0.3, 0.1,
            emissive='#D8B84A', emit_strength=1.2)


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


# --------------------------------------------------------------- CabinBody
# Cabin: y 0..1.8 body over a skirt; windows run along both sides (z ±1.2).
body = box('CabinBody', 6.0, 2.4, 1.5, (0, 0, 1.05), STEEL)
skirt = box('CabinBody_Skirt', 5.8, 2.3, 0.3, (0, 0, 0.15), STEEL)
roof = box('CabinBody_Roof', 6.0, 2.4, 0.16, (0, 0, 1.88), STEEL)
# Brass window frames + dark glazing strips along both sides.
for side in (-1.21, 1.21):
    sign = 1 if side > 0 else -1
    box(f'CabinBody_WindowBand_{side}', 5.2, 0.06, 0.62, (0, sign * 1.2, 1.25), BRASS)
    box(f'CabinBody_Glazing_{side}', 5.0, 0.04, 0.5, (0, sign * 1.22, 1.25), GLASS)
    for i in range(6):
        mullion = box(f'CabinBody_Mullion_{side}_{i}', 0.07, 0.1, 0.62,
                      (-2.1 + i * 0.84, sign * 1.24, 1.25), BRASS)

# -------------------------------------------------------------- RailBogie
# Roof bogie y 1.96..2.4: suspension arm + two Ø0.4 rollers on an implied
# rail; RailBogie empty marks the rail anchor (top center).
bogie = empty('RailBogie', (0, 0, 2.4))
arm = box('RailBogie_Arm', 0.3, 0.5, 0.5, (0, 0, -0.22), STEEL)
arm.parent = bogie
axle = cyl('RailBogie_Axle', 0.06, 1.6, (0, 0, -0.2), STEEL,
           rot=(0, math.pi / 2, 0), verts=10)
axle.parent = bogie
for sx in (-0.7, 0.7):
    roller = cyl(f'RailBogie_Roller_{sx}', 0.2, 0.24, (sx, 0, -0.2), BRASS,
                 rot=(0, math.pi / 2, 0), verts=18)
    roller.parent = bogie
# Roller fork arms up to the anchor.
for sx in (-0.7, 0.7):
    fork = box(f'RailBogie_Fork_{sx}', 0.1, 0.16, 0.28, (sx, 0, -0.02), STEEL)
    fork.parent = bogie

# ----------------------------------------------------------- BellowsDoors
# Accordion doors in both cabin end faces (front −Y = glTF +Z; rear +Y).
for name, yy in (('Front', -1.22), ('Rear', 1.22)):
    pivot = empty(f'BellowsDoors_{name}', (0, yy * 0.98, 0.9))
    for i in range(5):
        lam = box(f'BellowsDoors_{name}_Lam_{i}', 1.0 - i * 0.06, 0.07, 1.3,
                  (0, yy * (0.04 + 0.055 * i), 0.9), STEEL)
        lam.parent = pivot

# ---------------------------------------------------------- InteriorSeats
# 6 wooden seats visible through the windows (3 per side, back-to-back row).
for i, sx in enumerate((-1.9, 0.0, 1.9)):
    for zz in (-0.45, 0.45):
        seat = box(f'InteriorSeats_{i}_{zz}', 0.55, 0.5, 0.45, (sx, zz, 0.42), WOOD)
        back = box(f'InteriorSeats_Back_{i}_{zz}', 0.55, 0.08, 0.55,
                   (sx, zz + (0.3 if zz > 0 else -0.3), 0.7), WOOD)

# ----------------------------------------------------------- EdgeLanterns
for sx in (-2.85, 2.85):
    for zz in (-1.05, 1.05):
        lamp = box(f'EdgeLanterns_{sx}_{zz}'.replace('-', 'm'), 0.14, 0.14, 0.18,
                   (sx, zz, 1.55), GLASS)

# ------------------------------------------------------- DestinationBoard
board = box('DestinationBoard', 1.6, 0.1, 0.5, (0, -1.26, 1.55), BRASS)
# Abstract relief: raised bars (no real text per the prompt).
for i in range(4):
    bar = box(f'DestinationBoard_Relief_{i}', 1.2 - i * 0.25, 0.04, 0.08,
              (0, -1.32, 1.62 - i * 0.12), STEEL)

# ----------------------------------------------------------- CouplingHook
hook = cyl('CouplingHook_Hook', 0.09, 0.12, (0, -1.28, 0.5), BRASS,
           rot=(math.pi / 2, 0, 0), verts=12)
for i in range(4):
    link = cyl(f'CouplingHook_Chain_{i}', 0.025, 0.05, (0, -1.3 - i * 0.06, 0.42),
               STEEL, rot=(math.pi / 2, 0, 0), verts=8)

# ---------------------------------------------------------------- parent tree
root = bpy.data.objects.new('FUR_N5_03_Tram', None)
scene.collection.objects.link(root)
for ob in list(bpy.data.objects):
    if ob.name == root.name or ob.name.startswith('RailBogie'):
        continue
    if not ob.parent:
        ob.parent = root
bogie.parent = root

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
print('PROP-N5-03 tram exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'tram tris: {tris}')
