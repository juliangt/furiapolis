"""PROP-N2-03 — giant steam piston (prop.n2.piston).

Builds the PUZ-02-A piston-climb platform per
docs/blender/props/PROP-N2-03-piston.md and exports
public/models/props/n2-piston.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop08_n2_piston.py

GAMEPLAY ENVELOPE DEVIATION (documented in the E10 plan notes, same route as
PROP-N1-01's wagon): the prompt's 4×4 m platform is built at the PUZ-02-A
carrier envelope (deck 2×2×0.5, LEVEL_02_PISTONS.size) and the ORIGIN sits at
the DECK CENTER (not the cylinder base) so the mesh drops straight into the
KinematicCarrier body — KinematicCarrier's CuboidCollider (from `size`) is the
only collision; the rod/guides are visual and hang below the deck inside the
pit. Railings keep the prompt's 1 m front opening. Named node: MoveNode.
"""
import math

import bpy

OUT_GLB = 'public/models/props/n2-piston.glb'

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


IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.6, 0.8)
STEEL_P = mat('FUR_Mat_SteelPolished', '#8A9096', 0.25, 0.95)
STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.45, 0.85)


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


root = bpy.data.objects.new('FUR_N2_03_Piston', None)
scene.collection.objects.link(root)

# Deck top at +0.25 (origin = deck center; LEVEL_02_PISTONS size 2×0.5×2).
TOP = 0.25

# ------------------------------------------------------------ Platform
deck = box('Platform', 2.0, 0.5, 2.0, (0, 0, 0), STEEL)
deck.parent = root
# Striated floor: shallow groove strips (visual, flush).
for i in range(5):
    groove = box(f'DeckGroove_{i}', 1.8, 0.02, 0.08, (-0.8 + i * 0.4, TOP, 0),
                 IRON)
    groove.parent = root
# Perimeter frame (U-shape: back + sides, front open).
for tag, (sx, sz, x, z) in {
    'Back': (2.1, 0.08, 0, -1.02),
    'Left': (0.08, 2.1, -1.02, 0),
    'Right': (0.08, 2.1, 1.02, 0),
}.items():
    frame = box(f'PlatformFrame_{tag}', sx, 0.14, sz, (x, TOP, z), IRON)
    frame.parent = root
# Serrated anti-slip edge on the front lip.
for i in range(6):
    tooth = box(f'DeckTooth_{i}', 0.12, 0.05, 0.1, (-0.85 + i * 0.34, TOP, 1.02),
                IRON)
    tooth.parent = root

# ------------------------------------------------------------ Railings (KIT-08 style)
RH = 0.95  # rail height above deck top
for tag, x, z, sx, sz in (
    ('Back', 0, -0.98, 2.0, 0.05),
    ('Left', -0.98, 0, 0.05, 2.0),
    ('Right', 0.98, 0, 0.05, 2.0),
):
    rail = box(f'RailingTop_{tag}', sx if sx > 0.1 else 0.05,
               0.05, sz if sz > 0.1 else 0.05, (x, TOP + RH, z), IRON)
    rail.parent = root
    mid = box(f'RailingMid_{tag}', sx if sx > 0.1 else 0.03,
              0.03, sz if sz > 0.1 else 0.03, (x, TOP + RH / 2, z), IRON)
    mid.parent = root
    # Posts at the rail ends (or single center post for the sides).
    ends = [(x - sx / 2, z - sz / 2), (x + sx / 2, z + sz / 2)]
    for e, (ex, ez) in enumerate(ends):
        post = box(f'RailingPost_{tag}_{e}', 0.05, RH, 0.05,
                   (ex, TOP + RH / 2, ez), IRON)
        post.parent = root
# Front opening (1 m wide, +z): two short corner posts only.
for tag, x in (('FrontL', -0.6), ('FrontR', 0.6)):
    post = box(f'RailingPost_{tag}', 0.05, RH, 0.05, (x, TOP + RH / 2, 0.98),
               IRON)
    post.parent = root

# ------------------------------------------------------------ PistonRod
rod = cyl('PistonRod', 0.25, 2.2, (0, -1.35, 0), STEEL_P, verts=20)
rod.parent = root
for i, y in enumerate((-0.6, -2.1)):
    ring = cyl(f'RodGuideRing_{i}', 0.3, 0.1, (0, y, 0), IRON, verts=20)
    ring.parent = root

# ------------------------------------------------------------ GuideColumns (short shoe pair)
for side in (-1, 1):
    shoe = box(f'GuideShoe_{side}', 0.16, 1.2, 0.4, (side * 1.12, -0.4, 0), IRON)
    shoe.parent = root
    roller = cyl(f'GuideRoller_{side}', 0.12, 0.3, (side * 1.12, 0.3, 0), STEEL_P,
                 rot=(math.pi / 2, 0, 0), verts=12)
    roller.parent = root

# ------------------------------------------------------------ SteamManifold
manifold = box('SteamManifold', 0.9, 0.3, 0.5, (0, -2.6, 0.55), IRON)
manifold.parent = root
for i, x in enumerate((-0.25, 0.25)):
    valve = cyl(f'ManifoldValve_{i}', 0.1, 0.16, (x, -2.6, 0.85), IRON,
                rot=(math.pi / 2, 0, 0), verts=10)
    valve.parent = root
    wheellet = cyl(f'ManifoldWheel_{i}', 0.09, 0.05, (x, -2.6, 0.95), IRON,
                   rot=(math.pi / 2, 0, 0), verts=10)
    wheellet.parent = root
for side in (-1, 1):
    feed = cyl(f'ManifoldFeed_{side}', 0.07, 0.6, (side * 0.3, -2.6, 0.3),
               IRON, rot=(math.pi / 2, 0, 0), verts=8)
    feed.parent = root

# ------------------------------------------------------------ MoveNode
empty('MoveNode', (0, 0, 0)).parent = root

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
print('PROP-N2-03 piston exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'piston tris: {tris}')
