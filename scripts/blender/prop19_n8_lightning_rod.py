"""PROP-N8-04 — Pararrayos (prop.n8.lightning-rod).

Builds the lightning rod (Swarm dissipator) per
docs/blender/props/PROP-N8-04-pararrayos.md and exports
public/models/props/n8-lightning-rod.glb. Static prop, origin at the
center of the base; 12 m tall; CatchNode empty centered in the catch ring
at 4 m (the swarm dissipation radius is measured from this node).

Budget: <= 5,000 tris (prompt). Draco ON at the registry (rule of the
prompt export; file well under the draco threshold regardless).

Run:
  Blender -b -P scripts/blender/prop19_n8_lightning_rod.py            # build + export
  Blender -b -P scripts/blender/prop19_n8_lightning_rod.py -- --silhouette out.png
"""

import sys as _sys, os as _os
try:
    _path_dir = _os.path.dirname(_os.path.abspath(__file__))
except NameError:  # exec()ed in-process by another script (no __file__)
    _path_dir = _os.path.dirname(_os.path.abspath(_sys.argv[-1]))
if _path_dir not in _sys.path:
    _sys.path.insert(0, _path_dir)
from paths import out_path
import math
import sys

import bpy

OUT_GLB = out_path('public/models/props/n8-lightning-rod.glb')

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SILHOUETTE_OUT = None
if '--silhouette' in argv:
    SILHOUETTE_OUT = argv[argv.index('--silhouette') + 1]

# ---------------------------------------------------------------- clean scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

# ---------------------------------------------------------------- materials
# Prompt: max 3 — CopperWire (coil+chain) / SteelPolished (spire) /
# CeramicWhite (insulators).


def mat(name, hexcol, rough, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return m


M_COPPER = mat('FUR_Mat_CopperWire', '#8A5A32', 0.35, 0.85)
M_STEEL = mat('FUR_Mat_SteelPolished', '#8A9096', 0.25, 1.0)
M_CERAMIC = mat('FUR_Mat_CeramicWhite', '#D9D4C8', 0.6, 0.0)

# ---------------------------------------------------------------- helpers


def cyl(name, r, depth, verts, parent, loc, rot=(0, 0, 0), material=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.rotation_euler = rot
    o.parent = parent
    o.matrix_parent_inverse = parent.matrix_world.inverted()
    if material is not None:
        o.data.materials.append(material)
    return o


def torus(name, major, minor, segs, parent, loc, rot=(0, 0, 0), material=None):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=segs, minor_segments=6, major_radius=major, minor_radius=minor,
        location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.parent = parent
    o.matrix_parent_inverse = parent.matrix_world.inverted()
    if material is not None:
        o.data.materials.append(material)
    return o


# ---------------------------------------------------------------- root + anchors
ROOT = bpy.data.objects.new('FUR_N8_04_LightningRod', None)
ROOT.empty_display_size = 0.2
scene.collection.objects.link(ROOT)

CATCH = bpy.data.objects.new('CatchNode', None)
CATCH.empty_display_size = 0.2
scene.collection.objects.link(CATCH)
CATCH.parent = ROOT
CATCH.location = (0, 0, 4.0)

# ---------------------------------------------------------------- InsulatorBase
# Cast plate 2 m Ø + 4 ribbed ceramic insulators.
base_holder = bpy.data.objects.new('InsulatorBase', None)
base_holder.empty_display_size = 0.1
scene.collection.objects.link(base_holder)
base_holder.parent = ROOT
plate = cyl('BasePlate', 1.0, 0.15, 24, base_holder, (0, 0, 0.075), material=M_STEEL)
for i in range(4):
    ang = i * math.pi / 2 + math.pi / 4
    x, y = math.cos(ang) * 0.6, math.sin(ang) * 0.6
    # Ribbed insulator: 3 stacked discs of decreasing radius.
    for k, rr in enumerate((0.18, 0.15, 0.12)):
        cyl(f'Insulator_{i:02d}_Rib_{k:02d}', rr, 0.22, 12, base_holder,
            (x, y, 0.15 + 0.22 * (k + 1)), material=M_CERAMIC)
    cyl(f'Insulator_{i:02d}_Post', 0.05, 0.9, 8, base_holder, (x, y, 0.45), material=M_STEEL)

# Deck the insulators carry (coils stand on it).
deck = cyl('BaseDeck', 0.55, 0.08, 16, base_holder, (0, 0, 0.9), material=M_STEEL)

# ---------------------------------------------------------------- InductionCoil
# 12 copper rings Ø0.4 m stacked 1.5 m high (from y 1.1 to 2.6).
coil_holder = bpy.data.objects.new('InductionCoil', None)
coil_holder.empty_display_size = 0.1
scene.collection.objects.link(coil_holder)
coil_holder.parent = ROOT
core_post = cyl('CoilCorePost', 0.06, 1.7, 8, coil_holder, (0, 0, 1.75), material=M_STEEL)
for i in range(12):
    torus(f'CoilRing_{i:02d}', 0.2, 0.02, 16, coil_holder, (0, 0, 1.1 + i * (1.5 / 11)),
          material=M_COPPER)

# ---------------------------------------------------------------- MainSpire
# Steel cone Ø0.3 → Ø0.05 m, 12 m total height; segment joints every 2 m.
spire_holder = bpy.data.objects.new('MainSpire', None)
spire_holder.empty_display_size = 0.1
scene.collection.objects.link(spire_holder)
spire_holder.parent = ROOT
bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.15, radius2=0.025, depth=9.4,
                                location=(0, 0, 2.6 + 9.4 / 2))
cone = bpy.context.active_object
cone.name = 'SpireCone'
cone.parent = spire_holder
cone.matrix_parent_inverse = spire_holder.matrix_world.inverted()
cone.data.materials.append(M_STEEL)
for k in range(1, 5):
    z = 2.6 + 2.0 * k
    rr = 0.15 + (0.025 - 0.15) * (z - 2.6) / 9.4
    torus(f'SpireJoint_{k:02d}', rr + 0.02, 0.015, 12, spire_holder, (0, 0, z), material=M_STEEL)

# ---------------------------------------------------------------- UpperForks
# 3 fork arms near the top with ball tips.
fork_holder = bpy.data.objects.new('UpperForks', None)
fork_holder.empty_display_size = 0.1
scene.collection.objects.link(fork_holder)
fork_holder.parent = ROOT
for i in range(3):
    ang = i * 2 * math.pi / 3
    arm = cyl(f'ForkArm_{i:02d}', 0.02, 0.7, 6, fork_holder,
              (0, 0, 11.55), rot=(0, math.pi / 2 - 0.5, ang), material=M_STEEL)
    arm.location = (math.cos(ang) * 0.22, math.sin(ang) * 0.22, 11.55)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.05,
                                         location=(math.cos(ang) * 0.42, math.sin(ang) * 0.42, 11.85))
    tip = bpy.context.active_object
    tip.name = f'ForkTip_{i:02d}'
    tip.parent = fork_holder
    tip.matrix_parent_inverse = fork_holder.matrix_world.inverted()
    tip.data.materials.append(M_STEEL)

# ---------------------------------------------------------------- CatchRing
# Bronze-ish (copper material) ring Ø1.5 m at 4 m with 3 fork arms toward
# the spire. CatchNode (empty above) marks its center.
ring_holder = bpy.data.objects.new('CatchRing', None)
ring_holder.empty_display_size = 0.1
scene.collection.objects.link(ring_holder)
ring_holder.parent = ROOT
ring_holder.location = (0, 0, 4.0)
ring = torus('CatchRingMesh', 0.75, 0.03, 32, ring_holder, (0, 0, 0), (math.pi / 2, 0, 0),
             material=M_COPPER)
for i in range(3):
    ang = i * 2 * math.pi / 3
    arm = cyl(f'CatchFork_{i:02d}', 0.018, 0.75, 6, ring_holder, (0, 0, 0),
              rot=(0, math.pi / 2, ang), material=M_COPPER)
    arm.location = (math.cos(ang) * 0.375, math.sin(ang) * 0.375, 0)

# ---------------------------------------------------------------- DownChain
# Copper drop chain with turnbuckle + ground anchor.
chain_holder = bpy.data.objects.new('DownChain', None)
chain_holder.empty_display_size = 0.1
scene.collection.objects.link(chain_holder)
chain_holder.parent = ROOT
cyl('ChainRun', 0.02, 3.6, 6, chain_holder, (0.8, 0, 2.0), material=M_COPPER)
cyl('ChainTurnbuckle', 0.035, 0.3, 8, chain_holder, (0.8, 0, 0.5), material=M_STEEL)
cyl('ChainAnchor', 0.12, 0.1, 12, chain_holder, (0.8, 0, 0.05), material=M_STEEL)
# Crossbar connecting spire to the chain top.
cyl('ChainCrossbar', 0.018, 0.8, 6, chain_holder, (0.4, 0, 3.8), rot=(0, math.pi / 2, 0),
    material=M_COPPER)

# ---------------------------------------------------------------- export
bpy.context.view_layer.update()

bpy.ops.object.select_all(action='DESELECT')


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


for o in walk(ROOT):
    o.select_set(True)

if SILHOUETTE_OUT:
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'FLAT'
    scene.display.shading.color_type = 'SINGLE'
    scene.display.shading.single_color = (0, 0, 0)
    scene.display.shading.background_type = 'WORLD'
    scene.render.resolution_x = 960
    scene.render.resolution_y = 960
    scene.render.filepath = SILHOUETTE_OUT
    scene.world = bpy.data.worlds.new('SilWhite')
    scene.world.color = (1, 1, 1)
    cam_data = bpy.data.cameras.new('SilCam')
    cam = bpy.data.objects.new('SilCam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (10, -10, 6)
    cam_data.lens = 35
    target = bpy.data.objects.new('SilTarget', None)
    target.location = (0, 0, 5)
    scene.collection.objects.link(target)
    con = cam.constraints.new(type='TRACK_TO')
    con.target = target
    scene.camera = cam
    bpy.ops.render.render(write_still=True)
    print(f'silhouette rendered to {SILHOUETTE_OUT}')
else:
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_draco_mesh_compression_enable=False,
        export_cameras=False,
        export_lights=False,
    )
    print('PROP-N8-04 exported OK')

meshes = [o for o in walk(ROOT) if o.type == 'MESH']
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
print(f'LightningRod tris (pre-export): {tris}')
print('Anchors:', ROOT.name, CATCH.name, 'at z=4')
