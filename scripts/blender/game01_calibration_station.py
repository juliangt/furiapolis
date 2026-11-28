"""GAME-01 — Estación de Calibración (game.calibration-station).

Builds the calibration checkpoint altar per
docs/blender/sistemas/GAME-01-estacion-calibracion.md and exports
public/models/game/calibration-station.glb (Draco level 7).
Run: Blender -b -P scripts/blender/game01_calibration_station.py

Prompt-faithful: 2.0 m tall x 1.2 m base diameter, origin at base center.
Named nodes: AltarBase, MasterFork (ForkNode empty), HarmonyDial
(DialNeedle pivot at dial center), Chimes (pivots at the chains), ReadyGlow
(GlowNode — emissive OFF by default), InteractionNode empty.
"""
import math

import bpy

OUT_GLB = 'public/models/game/calibration-station.glb'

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


BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
STONE = mat('FUR_Mat_StoneDark', '#3A3D40', 0.8, 0.1)
GLOW = mat('FUR_Mat_GlowAmber', '#E8A33D', 0.4, 0.2,
           emissive='#E8A33D', emit_strength=0.0)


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


def torus(name, R, r, loc, material, rot=(0, 0, 0), segs=24, minor=10):
    bpy.ops.mesh.primitive_torus_add(major_segments=segs, minor_segments=minor,
                                     major_radius=R, minor_radius=r,
                                     location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def gear_mini(name, r, thickness, loc, material, teeth=8):
    """Tiny kit-style gear: cylinder + teeth boxes (simplified)."""
    g = cyl(name, r, thickness, loc, material, rot=(math.pi / 2, 0, 0), verts=12)
    for i in range(teeth):
        a = 2 * math.pi * i / teeth
        t = box(f'{name}_tooth_{i}', 0.035, thickness, 0.045,
                (loc[0] + (r + 0.02) * math.cos(a),
                 loc[2] + (r + 0.02) * math.sin(a),
                 loc[1]), material)
        t.parent = g
    return g


def empty(name, loc):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.15
    e.location = loc
    scene.collection.objects.link(e)
    return e


root = bpy.data.objects.new('FUR_GAME_01_CalibrationStation', None)
scene.collection.objects.link(root)

# ---------------------------------------------------------------- AltarBase
base = bpy.data.objects.new('AltarBase', None)
base.location = (0, 0, 0)
scene.collection.objects.link(base)
base.parent = root

# 3 stepped tiers (tapering up): r 0.6 -> 0.5 -> 0.4, then the concave bowl.
t1 = cyl('Tier_1', 0.6, 0.25, (0, 0.125, 0), STONE, verts=20)
t1.parent = base
t2 = cyl('Tier_2', 0.5, 0.25, (0, 0.375, 0), STONE, verts=20)
t2.parent = base
t3 = cyl('Tier_3', 0.4, 0.3, (0, 0.65, 0), STONE, verts=18)
t3.parent = base
# Concave bowl: ring wall + inner dish (GlowNode surface sits inside).
bowl = torus('BowlRim', 0.34, 0.05, (0, 0.84, 0), BRASS,
             rot=(math.pi / 2, 0, 0))
bowl.parent = base
dish = cyl('BowlDish', 0.32, 0.06, (0, 0.8, 0), STONE, verts=20)
dish.parent = base

# Offering: 5 mini gears stacked on the base rim (offset cluster).
offs = [(0.42, 0.1, 0.28, 0.1, 9), (0.5, -0.05, 0.35, 0.09, 8),
        (0.34, 0.0, 0.42, 0.08, 10), (0.46, 0.18, 0.5, 0.07, 8),
        (-0.44, -0.08, 0.36, 0.09, 9)]
for i, (x, z, y, r, teeth) in enumerate(offs):
    g = gear_mini(f'OfferGear_{i}', r, 0.05, (x, y, z), BRASS, teeth)
    g.parent = base

# ------------------------------------------------- MasterFork (diapasón maestro)
fork = bpy.data.objects.new('MasterFork', None)
fork.location = (0, 0, 0)
scene.collection.objects.link(fork)
fork.parent = root

# Yoke over the bowl: two arms + crossbar holding the fork stem.
yoke_l = box('YokeArm_L', 0.05, 0.5, 0.05, (-0.3, 1.0, 0), BRASS)
yoke_l.parent = fork
yoke_r = box('YokeArm_R', 0.05, 0.5, 0.05, (0.3, 1.0, 0), BRASS)
yoke_r.parent = fork
yoke_top = box('YokeTop', 0.65, 0.06, 0.06, (0, 1.26, 0), BRASS)
yoke_top.parent = fork
stem = cyl('ForkStem', 0.05, 0.4, (0, 1.08, 0), BRASS)
stem.parent = fork
hub = cyl('ForkHub', 0.09, 0.18, (0, 1.3, 0), BRASS, verts=14)
hub.parent = fork
ring = torus('ForkEngravedRing', 0.11, 0.025, (0, 1.42, 0), BRASS,
             rot=(math.pi / 2, 0, 0))
ring.parent = fork
# Two brass prongs (1.2 m tall total fork: prongs reach y ~2.0, tip 2.0 ->
# total prop height 2.0 per prompt... prongs 0.6 above hub -> tip at 1.9;
# stem base 0.88 -> fork reads ~1.2 m). Copper coil at the stem base.
for tag, px in (('L', -0.12), ('R', 0.12)):
    prong = box(f'ForkProng_{tag}', 0.09, 0.62, 0.09, (px, 1.7, 0), BRASS)
    prong.parent = fork
coil = cyl('ForkCoil', 0.1, 0.22, (0, 1.0, 0), BRASS, verts=14)
coil.parent = fork
# Juan anchors HIS diapason here during `calibrate`.
fork_node = empty('ForkNode', (0, 1.62, 0))
fork_node.parent = fork

# ---------------------------------------------------------------- HarmonyDial
dial_root = bpy.data.objects.new('HarmonyDial', None)
dial_root.location = (0, 0.62, 0.41)  # front face of tier 3
scene.collection.objects.link(dial_root)
dial_root.parent = root

dial_face = cyl('DialFace', 0.25, 0.04, (0, 0, 0), BRASS,
                rot=(math.pi / 2, 0, 0), verts=20)
dial_face.parent = dial_root
# 10 clock-style marks around the face.
for i in range(10):
    a = 2 * math.pi * i / 10
    mark = box(f'DialMark_{i}', 0.02, 0.05, 0.02,
               (0.19 * math.sin(a), 0.19 * math.cos(a), 0.03), STONE)
    mark.parent = dial_root
# Needle — pivot at dial center (DialNeedle), engine animates it.
needle = bpy.data.objects.new('DialNeedle', None)
needle.location = (0, 0, 0.045)
scene.collection.objects.link(needle)
needle.parent = dial_root
needle_mesh = box('DialNeedleMesh', 0.025, 0.17, 0.015, (0, 0.07, 0), STONE)
needle_mesh.parent = needle
pin = cyl('DialPin', 0.02, 0.03, (0, 0, 0.05), BRASS,
          rot=(math.pi / 2, 0, 0), verts=10)
pin.parent = dial_root

# ---------------------------------------------------------------- Chimes
chimes = bpy.data.objects.new('Chimes', None)
chimes.location = (0, 1.26, 0)
scene.collection.objects.link(chimes)
chimes.parent = root
for tag, px in (('L', -0.42), ('R', 0.42)):
    # Curved side arm (simplified: 2 segments) + hanging bell on a chain.
    arm_a = box(f'ChimeArm_{tag}_a', 0.18, 0.04, 0.04,
                (px * 0.62, 0.0, 0), BRASS)
    arm_a.parent = chimes
    arm_b = box(f'ChimeArm_{tag}_b', 0.16, 0.04, 0.04,
                (px * 1.0, -0.08, 0), BRASS, rot=(0, 0, 0.5))
    arm_b.parent = chimes
    pivot = bpy.data.objects.new(f'ChimePivot_{tag}', None)
    pivot.location = (px * 1.08, -0.14, 0)
    scene.collection.objects.link(pivot)
    pivot.parent = chimes
    chain = cyl(f'ChimeChain_{tag}', 0.008, 0.22, (0, -0.11, 0), BRASS, verts=6)
    chain.parent = pivot
    bell = cyl(f'ChimeBell_{tag}', 0.055, 0.12, (0, -0.28, 0), BRASS, verts=12)
    bell.parent = pivot

# ---------------------------------------------------------------- ReadyGlow
glow = bpy.data.objects.new('ReadyGlow', None)
glow.location = (0, 0.835, 0)
scene.collection.objects.link(glow)
glow.parent = root
glow_disc = cyl('GlowNode', 0.3, 0.02, (0, 0, 0), GLOW, verts=20)
glow_disc.parent = glow

# ---------------------------------------------------------------- Interaction
interaction = empty('InteractionNode', (0, 1.0, 0.7))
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
print('GAME-01 calibration-station exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'calibration-station tris: {tris}')
