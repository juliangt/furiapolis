"""GAME-05 — Compuerta / puente levadizo (game.floodgate).

Builds the generic lift-gate receptor housing per
docs/blender/sistemas/GAME-05-compuerta.md and exports
public/models/game/floodgate.glb (Draco level 7).
Run: Blender -b -P scripts/blender/game05_floodgate.py

Prompt-faithful: panel 6.0 (X width) x 3.0 (Y height in Blender Y-up; the
prompt's "Z de alto" with Y-up export) x 0.6 (Z thickness), origin at the
panel BASE center (closed, resting on the floor); the crown mechanism adds
~1 m above. Modular: fits 6 m openings; N1 scales it non-uniformly (0.667 /
1.2 / 1.17) to the PUZ-01-C arch (4 wide x 3.6 high, 0.7 thick).
Named nodes: GatePanel, LiftChains, CrownPulleys (pivots at hubs),
Counterweights, PositionDial (PositionNeedle pivot), WinchBox, InjectionNode,
GateMove empty at the PANEL CENTER (0, 1.5, 0).
"""
import math

import bpy

OUT_GLB = 'public/models/game/floodgate.glb'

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
IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.75, 0.4)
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
    ob.name = name
    ob.data.materials.append(material)
    return ob


def empty(name, loc):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.2
    e.location = loc
    scene.collection.objects.link(e)
    return e


def torus(name, R, r, loc, material, rot=(0, 0, 0), segs=20, minor=8):
    bpy.ops.mesh.primitive_torus_add(major_segments=segs, minor_segments=minor,
                                     major_radius=R, minor_radius=r,
                                     location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


PW, PH, PT = 6.0, 3.0, 0.6  # panel width (X), height (Y), thickness (Z)

root = bpy.data.objects.new('FUR_GAME_05_Floodgate', None)
scene.collection.objects.link(root)

# ---------------------------------------------------------------- GatePanel
gate_move = empty('GateMove', (0, PH / 2, 0))
gate_move.parent = root

panel = bpy.data.objects.new('GatePanel', None)
panel.location = (0, 0, 0)
scene.collection.objects.link(panel)
panel.parent = gate_move

slab = box('GateSlab', PW, PH, PT, (0, PH / 2, 0), STEEL)
slab.parent = panel
# 4 horizontal ribs on both faces.
for i, py in enumerate((0.6, 1.2, 1.8, 2.4)):
    for side in (-1, 1):
        rib = box(f'GateRib_{i}_{side}', PW - 0.2, 0.18, 0.06,
                  (0, py, side * (PT / 2 + 0.03)), STEEL)
        rib.parent = panel
# Riveted border strips (both faces).
for side in (-1, 1):
    trim = box(f'GateTrim_{side}', PW, 0.14, 0.05,
               (0, PH - 0.1, side * (PT / 2 + 0.025)), STEEL)
    trim.parent = panel
# Toothed bottom edge (contact safety), sawtooth via angled boxes.
for i in range(12):
    x = -PW / 2 + 0.25 + i * (PW - 0.5) / 11
    tooth = box(f'GateTooth_{i}', 0.4, 0.16, PT - 0.1,
                (x, 0.08, 0), STEEL, rot=(0, 0.35, 0))
    tooth.parent = panel

# ---------------------------------------------------------------- LiftChains
chains = bpy.data.objects.new('LiftChains', None)
chains.location = (0, 0, 0)
scene.collection.objects.link(chains)
chains.parent = gate_move
for tag, px in (('L', -1.8), ('R', 1.8)):
    # Simplified chain: stacked link segments from panel top to the crown.
    for i in range(6):
        link = box(f'ChainLink_{tag}_{i}', 0.09, 0.16, 0.05,
                   (px, PH - 0.1 + i * 0.17, 0), IRON)
        link.parent = chains

# ---------------------------------------------------------------- CrownPulleys
crown = bpy.data.objects.new('CrownPulleys', None)
crown.location = (0, 0, 0)
scene.collection.objects.link(crown)
crown.parent = root

girder = box('CrownGirder', PW + 0.3, 0.18, 0.3, (0, PH + 0.55, 0), IRON)
girder.parent = crown
for tag, px in (('L', -1.8), ('R', 1.8)):
    post = box(f'CrownPost_{tag}', 0.14, 0.45, 0.14, (px, PH + 0.28, 0), IRON)
    post.parent = crown
    # Pulley: pivot IS the wheel object so the engine can spin it.
    pulley = cyl(f'CrownPulley_{tag}', 0.25, 0.1, (px, PH + 0.62, 0), IRON,
                 rot=(math.pi / 2, 0, 0), verts=18)
    pulley.name = f'CrownPulleyPivot_{tag}'
    pulley.parent = crown
    hub = cyl(f'CrownPulleyHub_{tag}', 0.06, 0.16, (px, PH + 0.62, 0), BRASS,
              rot=(math.pi / 2, 0, 0), verts=10)
    hub.parent = crown

# ---------------------------------------------------------------- Counterweights
weights = bpy.data.objects.new('Counterweights', None)
weights.location = (0, 0, 0)
scene.collection.objects.link(weights)
weights.parent = root
for tag, px in (('L', -2.6), ('R', 2.6)):
    guide = box(f'WeightGuide_{tag}', 0.12, PH, 0.1, (px, PH / 2, -PT / 2 - 0.14), IRON)
    guide.parent = weights
    weight = box(f'Counterweight_{tag}', 0.5, 0.9, 0.22,
                 (px, 1.35, -PT / 2 - 0.14), IRON)
    weight.parent = weights
    link = box(f'WeightLink_{tag}', 0.06, 0.5, 0.06,
               (px, 2.05, -PT / 2 - 0.14), IRON)
    link.parent = weights

# ---------------------------------------------------------------- WinchBox
winch = bpy.data.objects.new('WinchBox', None)
winch.location = (0, 0, 0)
scene.collection.objects.link(winch)
winch.parent = root

box_body = box('WinchBody', 1.2, 0.8, 0.5, (0, PH + 0.35, -PT / 2 - 0.35), IRON)
box_body.parent = winch
drum = cyl('WinchDrum', 0.18, 0.9, (0, PH + 0.4, -PT / 2 - 0.35), IRON,
           rot=(0, 0, math.pi / 2), verts=14)
drum.parent = winch
ratchet = cyl('WinchRatchet', 0.1, 0.1, (0.6, PH + 0.4, -PT / 2 - 0.35), BRASS,
              rot=(0, 0, math.pi / 2), verts=10)
ratchet.parent = winch
wheel = torus('WinchHandwheel', 0.22, 0.03, (0.85, PH + 0.55, -PT / 2 - 0.35),
              BRASS, rot=(math.pi / 2, 0, 0))
wheel.parent = winch

# ---------------------------------------------------------------- PositionDial
dial_root = bpy.data.objects.new('PositionDial', None)
dial_root.location = (-0.35, PH + 0.35, -PT / 2 - 0.61)
scene.collection.objects.link(dial_root)
dial_root.parent = root

dial_face = cyl('PositionDialFace', 0.2, 0.03, (0, 0, 0), BRASS,
                rot=(math.pi / 2, 0, 0), verts=18)
dial_face.parent = dial_root
for i, py in enumerate((-0.14, 0.14)):
    mark = box(f'PositionMark_{i}', 0.02, 0.05, 0.02, (0, py, 0.02), IRON)
    mark.parent = dial_root
needle = bpy.data.objects.new('PositionNeedle', None)
needle.location = (0, 0, 0.03)
scene.collection.objects.link(needle)
needle.parent = dial_root
needle_mesh = box('PositionNeedleMesh', 0.02, 0.14, 0.012, (0, 0.06, 0), IRON)
needle_mesh.parent = needle

injection = empty('InjectionNode', (0.35, PH + 0.35, -PT / 2 - 0.7))
injection.parent = root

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
print('GAME-05 floodgate exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'floodgate tris: {tris}')
