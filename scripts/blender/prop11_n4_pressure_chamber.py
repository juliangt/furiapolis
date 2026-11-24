"""PROP-N4-02 — sealed water chamber (prop.n4.pressure-chamber).

Builds the PUZ-04-A playable sealed chamber per
docs/blender/props/PROP-N4-02-camara-sellada.md and exports
public/models/props/n4-pressure-chamber.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop11_n4_pressure_chamber.py

MAJOR DOCUMENTED DEVIATION from the prompt: the prompt describes a Ø8 m
cylindrical chamber, but the LIVE PUZ-04-A collision shell in level-04 is the
square tank x 36..44 / z −6..2 (walls 0.5 thick, y −3..3.2) with THREE carved
openings (south entry window, north mezzanine doorway above 2.62, east
submerged lower-passage mouth). This asset IS the chamber's VISUAL: it
rebuilds those exact wall boxes (local origin = world (40, −3, −2), the base
center) so the visual and the collision agree box-for-box — the puzzle's
colliders, water behavior and raycast results stay untouched (RigidBodies in
Puzzle04A.ChamberShell keep their CuboidColliders; the graybox box MESHES are
what this prop replaces, collider kind 'none' per RF-131).

Prompt dressing kept where it cannot interfere with the puzzle:
- Exterior reinforcement rings + rivet bands (outer faces only — the inner
  faces stay clean for the diegetic water-mark lines at y 2.5 / −1.0).
- Two Ø1 m glass observation portholes on the south flank.
- Two pump-valve assemblies (wheel + manometer) at the chamber floor by the
  receiver pedestal (west interior wall) — empties PumpValve_01/02.
- Empties: WaterPlaneNode (mid height), FloatNode (above the deck's path,
  center).

SideGates/BellDome/InnerColumns are intentionally OMITTED: the carved
openings are the puzzle's gates, the top must stay open (the floating deck
rides through the north doorway and the entry drop comes over the south
window), and interior columns would block the 3×3 floating deck.
"""
import math

import bpy

OUT_GLB = 'public/models/props/n4-pressure-chamber.glb'

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0


def mat(name, hexcol, rough, metal, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if alpha < 1.0:
        bsdf.inputs['Alpha'].default_value = alpha
        m.blend_method = 'BLEND'
    return m


IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.55, 0.8)
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
GLASS = mat('FUR_Mat_GlassClear', '#A8C8D8', 0.15, 0.1, alpha=0.3)
RIV = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.45, 0.85)


def box(name, sx, sy, sz, loc, material):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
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


root = bpy.data.objects.new('FUR_N4_02_PressureChamber', None)
scene.collection.objects.link(root)

# --------------------------------------------------- ChamberWalls (the shell)
# EXACT local copies of LEVEL_04_CHAMBER_WALLS (world − (40, −3, −2)), so the
# visual matches the puzzle colliders box-for-box. Origin at the base center.
WALLS = [
    ('WestWall',        [-4.25, 3.10,  0.000], [0.5, 6.2, 8.5]),
    ('EastWallUpper',   [ 4.25, 4.10,  0.000], [0.5, 4.2, 8.5]),
    ('EastWallLowerN',  [ 4.25, 1.05, -3.125], [0.5, 1.9, 2.25]),
    ('EastWallLowerS',  [ 4.25, 1.05,  3.125], [0.5, 1.9, 2.25]),
    ('NorthWallW',      [-3.125, 3.10, -4.25], [2.25, 6.2, 0.5]),
    ('NorthWallE',      [ 3.125, 3.10, -4.25], [2.25, 6.2, 0.5]),
    ('NorthWallLow',    [ 0.00, 2.81, -4.25],  [4.0, 5.62, 0.5]),
    ('SouthWallW',      [-2.625, 3.10,  4.25], [3.25, 6.2, 0.5]),
    ('SouthWallE',      [ 2.625, 3.10,  4.25], [3.25, 6.2, 0.5]),
    ('SouthWallLow',    [ 0.00, 1.55,  4.25],  [2.0, 3.1, 0.5]),
    ('SouthWallTop',    [ 0.00, 5.65,  4.25],  [2.0, 1.1, 0.5]),
    ('AlcoveSealN',     [ 6.00, 1.60, -2.25],  [3.5, 3.0, 0.5]),
    ('AlcoveSealS',     [ 6.00, 1.60,  2.25],  [3.5, 3.0, 0.5]),
    ('AlcoveSealE',     [ 8.00, 1.60,  0.00],  [0.5, 3.0, 4.0]),
]
walls = []
for name, loc, size in WALLS:
    walls.append(box(f'ChamberWalls_{name}', *size, loc, IRON))

# Top edge reinforcement ring (outset 0.15, thin band around the perimeter).
top = 6.2 + 0.08
box('ChamberWalls_CapRing_N', 9.3, 0.3, 0.16, (0, top, -4.4), RIV)
box('ChamberWalls_CapRing_S', 9.3, 0.3, 0.16, (0, top, 4.4), RIV)
box('ChamberWalls_CapRing_W', 0.3, 0.16, 8.9, (-4.4, top, 0), RIV)
box('ChamberWalls_CapRing_E', 0.3, 0.16, 8.9, (4.4, top, 0), RIV)

# Exterior rivet bands (outer faces only; two rows around the mid-height).
idx = 0
for zband in (1.6, 4.6):
    for s in range(36):
        a = s * math.pi * 2 / 36
        # Rivets on the four outer faces (skip corners), outset 0.06.
        # North face (z −4.5): x −4..4.
        if s < 9:
            x = -4.0 + s * (8.0 / 8)
            box(f'ChamberWalls_Rivet_{idx:02d}', 0.09, 0.12, 0.09, (x, zband, -4.56), RIV)
        elif s < 18:
            x = 4.0 - (s - 9) * (8.0 / 8)
            box(f'ChamberWalls_Rivet_{idx:02d}', 0.09, 0.12, 0.09, (x, zband, 4.56), RIV)
        elif s < 27:
            z = -4.0 + (s - 18) * (8.0 / 8)
            box(f'ChamberWalls_Rivet_{idx:02d}', 0.09, 0.12, 0.09, (-4.56, zband, z), RIV)
        else:
            z = 4.0 - (s - 27) * (8.0 / 8)
            box(f'ChamberWalls_Rivet_{idx:02d}', 0.09, 0.12, 0.09, (4.56, zband, z), RIV)
        idx += 1

# Two Ø1 m glass observation portholes on the south flank exterior.
for i, px in enumerate((-2.625, 2.625)):
    ring = cyl(f'ChamberWalls_PortholeRing_{i}', 0.55, 0.12, (px, 3.5, 4.62), BRASS,
               rot=(math.pi / 2, 0, 0), verts=20)
    glass = cyl(f'ChamberWalls_PortholeGlass_{i}', 0.45, 0.08, (px, 3.5, 4.60), GLASS,
                rot=(math.pi / 2, 0, 0), verts=20)

# ------------------------------------------------------- PumpValves (base, west)
# By the receiver pedestal (local (−2.5, 1.3, 2.5)), clear of the 3×3 deck
# (local x −1.5..1.5) and of the receiver node itself.
for i, (pz, pname) in enumerate(((2.5, 'PumpValve_01'), (1.5, 'PumpValve_02'))):
    base = cyl(f'{pname}_Body', 0.22, 0.5, (-3.75, 0.55, pz), BRASS, verts=14)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.16, minor_radius=0.03,
                                     major_segments=12, minor_segments=6,
                                     location=(-3.75, 0.95, pz))
    wheel = bpy.context.active_object
    wheel.name = f'{pname}_Wheel'
    wheel.rotation_euler = (0, math.pi / 2, 0)  # axle along +X (wall-mounted)
    wheel.data.materials.append(BRASS)
    gauge = cyl(f'{pname}_Manometer', 0.12, 0.08, (-3.75, 1.25, pz), BRASS, verts=14)
    empty(pname, (-3.75, 0.9, pz))

# ------------------------------------------------------------- guide empties
empty('WaterPlaneNode', (0, 3.0, 0))
empty('FloatNode', (0, 5.5, 0))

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
print('PROP-N4-02 pressure chamber exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'pressure chamber tris: {tris}')
