"""PROP-N1-03 — Underground substation panel (prop.n1.substation).

Builds the PUZ-01-C receiver housing per
docs/blender/props/PROP-N1-03-subestacion.md and exports
public/models/props/n1-substation.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop03_substation.py

Prompt dims kept: 6.0 (X length) x 0.8 (Y depth) x 3.2 (Z height), origin at
the base center, front face +Y (Blender). Placed behind the PUZ-01-C receiver
row in LEVEL_01_KIT (rotated so the 6 m run follows the row's Z axis).
"""
import math

import bpy

OUT_GLB = 'public/models/props/n1-substation.glb'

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

MARBLE = mat('FUR_Mat_MarbleBlack', '#1E2022', 0.3, 0.1)
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
COPPER = mat('FUR_Mat_CopperWire', '#8A5A32', 0.4, 0.9)
CERAMIC = mat('FUR_Mat_CeramicWhite', '#D9D4C8', 0.5, 0.0)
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
    e.empty_display_size = 0.2
    e.location = loc
    scene.collection.objects.link(e)
    return e

LX, D, H = 6.0, 0.8, 3.2

root = bpy.data.objects.new('FUR_N1_03_Substation', None)
scene.collection.objects.link(root)

# ------------------------------------------------------------- PanelBody
body = bpy.data.objects.new('PanelBody', None)
body.location = (0, 0, 0)
scene.collection.objects.link(body)
slab = box('MarbleSlab', LX, D, H - 0.5, (0, 0, (H - 0.5) / 2), MARBLE)
slab.parent = body
frieze = box('Frieze', LX, D + 0.08, 0.5, (0, 0, H - 0.25), MARBLE)
frieze.parent = body
# Brass moldings (vertical at the ends + horizontal base/crown).
for s in (-1, 1):
    mold = box(f'Molding_{s}', 0.1, D + 0.06, H - 0.4, (s * (LX / 2 - 0.06), 0, (H - 0.4) / 2), BRASS)
    mold.parent = body
base = box('BaseMolding', LX + 0.06, D + 0.1, 0.14, (0, 0, 0.07), BRASS)
base.parent = body
crown = box('CrownMolding', LX + 0.06, D + 0.12, 0.1, (0, 0, H - 0.04), BRASS)
crown.parent = body
# Guild-emblem relief on the frieze (abstract rosette: 4 petals).
for i in range(4):
    petal = box(f'Emblem_{i}', 0.16, 0.05, 0.3, (0, D / 2 + 0.02, H - 0.25),
                BRASS, rot=(0, i * math.pi / 4, 0))
    petal.parent = body

# ------------------------------------------------------------- SwitchUnits
switches = bpy.data.objects.new('SwitchUnits', None)
switches.location = (0, 0, 0)
scene.collection.objects.link(switches)
for i, sx in enumerate((-1.8, 0.0, 1.8)):
    unit = bpy.data.objects.new(f'Switch_{i + 1:02d}', None)
    unit.location = (sx, D / 2, 0)
    scene.collection.objects.link(unit)
    unit.parent = switches
    face = box(f'SwitchFace_{i}', 0.9, 0.12, 1.8, (0, 0.06, 1.35), MARBLE)
    face.parent = unit
    frame = box(f'SwitchFrame_{i}', 0.96, 0.06, 1.86, (0, 0.02, 1.35), BRASS)
    frame.parent = unit
    # Notch plate (ratchet).
    notches = box(f'SwitchPlate_{i}', 0.5, 0.04, 0.9, (0, 0.16, 1.5), STEEL)
    notches.parent = unit
    for n in range(5):
        notch = box(f'SwitchNotch_{i}_{n}', 0.5, 0.03, 0.03, (0, 0.18, 1.2 + n * 0.16), STEEL)
        notch.parent = unit
    # D-handle (pivot at its base — the engine pivots here if animated).
    handle = bpy.data.objects.new(f'SwitchHandle_{i}', None)
    handle.location = (0, 0.18, 1.15)
    scene.collection.objects.link(handle)
    handle.parent = unit
    dbar = box(f'HandleD_{i}', 0.4, 0.05, 0.05, (0, 0.1, 0.3), STEEL)
    dbar.parent = handle
    grip = box(f'HandleGrip_{i}', 0.05, 0.14, 0.5, (0.2, 0.1, 0.3), STEEL)
    grip.parent = handle
    stem = box(f'HandleStem_{i}', 0.06, 0.1, 0.1, (0, 0, 0), STEEL)
    stem.parent = handle

# ------------------------------------------------------------- Meters
meters = bpy.data.objects.new('Meters', None)
meters.location = (0, 0, 0)
scene.collection.objects.link(meters)
for m, (mx, mz) in enumerate([(-2.7, 1.6), (-0.9, 1.6), (0.9, 1.6), (2.7, 1.6),
                              (-1.8, 2.6), (1.8, 2.6)]):
    rim = cyl(f'MeterRim_{m}', 0.1, 0.05, (mx, D / 2 + 0.02, mz), BRASS,
              rot=(math.pi / 2, 0, 0), verts=16)
    rim.parent = meters
    face = cyl(f'MeterFace_{m}', 0.08, 0.03, (mx, D / 2 + 0.03, mz), CERAMIC,
               rot=(math.pi / 2, 0, 0), verts=16)
    face.parent = meters
    needle = box(f'MeterNeedle_{m}', 0.015, 0.02, 0.07, (mx + 0.03, D / 2 + 0.05, mz), STEEL,
                 rot=(0, 0.5, 0))
    needle.parent = meters

# ------------------------------------------------------------- BusBars
bars = bpy.data.objects.new('BusBars', None)
bars.location = (0, 0, 0)
scene.collection.objects.link(bars)
for b in range(3):
    bar = box(f'BusBar_{b}', LX - 0.5, 0.05, 0.05, (0, -0.15 + b * 0.15, H + 0.18), COPPER)
    bar.parent = bars
    for s in (-1, 1):
        insul = cyl(f'Insulator_{b}_{s}', 0.06, 0.14,
                    (s * (LX / 2 - 0.6), -0.15 + b * 0.15, H + 0.06), CERAMIC, verts=10)
        insul.parent = bars
        skirt = cyl(f'InsulSkirt_{b}_{s}', 0.09, 0.03,
                    (s * (LX / 2 - 0.6), -0.15 + b * 0.15, H + 0.03), CERAMIC, verts=10)
        skirt.parent = bars

# ------------------------------------------------------------- GroundPlate
ground = bpy.data.objects.new('GroundPlate', None)
ground.location = (0, D / 2 + 0.05, 0)
scene.collection.objects.link(ground)
plate = box('GroundPlateMesh', 0.7, 0.05, 0.5, (0, 0, 0.25), BRASS)
plate.parent = ground
gsym = box('GroundSymbol', 0.4, 0.06, 0.04, (0, 0.01, 0.32), STEEL)
gsym.parent = ground
for s in (-1, 1):
    gline = box(f'GroundLine_{s}', 0.24, 0.06, 0.04, (s * 0.1, 0.01, 0.22), STEEL)
    gline.parent = ground
for p, px in enumerate((-0.28, 0.28)):
    bolt = cyl(f'GroundBolt_{p}', 0.03, 0.06, (px, 0, 0.05), STEEL, verts=8)
    bolt.parent = ground

# ------------------------------------------------------------- InjectionNodes
for i, sx in enumerate((-1.8, 0.0, 1.8)):
    node = empty(f'InjectionNode_{i + 1:02d}', (sx, D / 2 + 0.5, 1.4))
    node.parent = root

# FIX (E12 props pass): the five group nodes were never parented to the root,
# so the root-only selection exported a 28-tri stub instead of the panel —
# the registered RF-131 'contains' proxy never matched the real bbox (surfaced
# when verify-assets gained norm-based registry lookup). Parent them now.
for group in (body, switches, meters, bars, ground):
    group.parent = root

# ------------------------------------------------------------- export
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
print('PROP-N1-03 substation exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'substation tris: {tris}')
