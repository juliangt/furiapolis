"""GAME-06 — generic lift platform (game.lift-platform).

Builds the generic lift/receiver platform per
docs/blender/sistemas/GAME-06-plataforma-ascensor.md and exports
public/models/game/lift-platform.glb (Draco level 7).
Run: Blender -b -P scripts/blender/game06_lift_platform.py

Deck 3×3 m × 0.35 m + 0.4 m motor skirt; ORIGIN at the center of the deck's
TOP face (cinematic-carry convention: a mechanism mounts this mesh inside its
own KinematicCarrier body, so the mesh itself never collides). Front = Blender
−Y (glTF +Z). Named nodes: CableAnchor, LevelNeedle, InjectionNode.
"""
import math

import bpy

OUT_GLB = 'public/models/game/lift-platform.glb'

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
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)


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


def empty(name, loc):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    scene.collection.objects.link(e)
    return e


root = bpy.data.objects.new('FUR_GAME_06_LiftPlatform', None)
scene.collection.objects.link(root)

# ------------------------------------------------------------ PlatformDeck (origin = top-face center)
deck = box('PlatformDeck', 3.0, 3.0, 0.35, (0, 0, -0.175), STEEL)
deck.parent = root
# Striated floor grooves.
for i in range(6):
    groove = box(f'DeckGroove_{i}', 2.7, 0.1, 0.02, (-0.95 + i * 0.38, 0, 0.005),
                 IRON)
    groove.parent = root
# U perimeter frame (front lip open).
for tag, (sx, sy, x, y) in {
    'Back': (3.1, 0.12, 0, 1.5),
    'Left': (0.12, 3.1, -1.5, 0),
    'Right': (0.12, 3.1, 1.5, 0),
}.items():
    frame = box(f'DeckFrame_{tag}', sx, sy, 0.12, (x, y, -0.05), IRON)
    frame.parent = root
# Serrated anti-slip front edge.
for i in range(8):
    tooth = box(f'DeckTooth_{i}', 0.14, 0.08, 0.05, (-1.12 + i * 0.32, -1.5, 0.01),
                IRON)
    tooth.parent = root

# ------------------------------------------------------------ GuideShoes (4 corners, double rollers)
for sx in (-1, 1):
    for sy in (-1, 1):
        shoe = box(f'GuideShoe_{sx}_{sy}', 0.22, 0.22, 0.5,
                   (sx * 1.45, sy * 1.45, -0.25), IRON)
        shoe.parent = root
        for r in (-0.12, 0.12):
            roller = cyl(f'GuideRoller_{sx}_{sy}_{r}', 0.125, 0.16,
                         (sx * 1.45 + sx * 0.14, sy * 1.45, -0.25 + r), BRASS,
                         rot=(0, math.pi / 2, 0), verts=12)
            roller.parent = root

# ------------------------------------------------------------ LiftCable + CableAnchor
cable = cyl('LiftCable', 0.04, 1.8, (0, 0, 1.1), IRON, verts=8)
cable.parent = root
tensor = box('CableTensor', 0.3, 0.3, 0.25, (0, 0, 0.35), BRASS)
tensor.parent = root
shackle = cyl('CableShackle', 0.1, 0.12, (0, 0, 1.9), BRASS,
              rot=(0, math.pi / 2, 0), verts=10)
shackle.parent = root
empty('CableAnchor', (0, 0, 2.0)).parent = root

# ------------------------------------------------------------ MotorSkirt
skirt = box('MotorSkirt', 2.2, 2.2, 0.4, (0, 0, -0.55), IRON)
skirt.parent = root
for i in range(6):
    fin = box(f'SkirtFin_{i}', 0.08, 2.1, 0.3, (-1.0 + i * 0.4, 0, -0.55), IRON)
    fin.parent = root
grille = box('SkirtGrille', 1.6, 1.6, 0.05, (0, 0, -0.76), STEEL)
grille.parent = root

# ------------------------------------------------------------ LevelDial (front-left corner)
dial = cyl('LevelDial', 0.15, 0.06, (-1.2, -1.28, 0.16), BRASS,
           rot=(math.pi / 2, 0, 0))
dial.parent = root
needle = bpy.data.objects.new('LevelNeedle', None)
needle.location = (-1.2, -1.32, 0.16)
scene.collection.objects.link(needle)
needle.parent = root
nshaft = box('LevelNeedleShaft', 0.02, 0.02, 0.1, (0, 0, 0.05), IRON)
nshaft.parent = needle
nbase = cyl('LevelNeedleHub', 0.03, 0.03, (0, 0, 0), BRASS, verts=8)
nbase.parent = needle

# ------------------------------------------------------------ InjectionNode
empty('InjectionNode', (-1.1, -1.1, 0.05)).parent = root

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
print('GAME-06 lift platform exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'lift platform tris: {tris}')
