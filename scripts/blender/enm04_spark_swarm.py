"""ENM-04 — Enjambre de Chispa (enemy.spark-swarm).

Builds the NON-rigged spark swarm CORE per
docs/blender/enemigos/ENM-04-enjambre-chispa.md and exports
public/models/enemies/spark-swarm.glb (no armature — the game engine adds
plasma/arc/particle VFX; the FSM spins the ContainmentRings gyroscopically
and the GroundClaws anchor the arc flickers).

Exact node hierarchy (prompt): FUR_ENM_04_SparkSwarm → CoreSphere /
ContainmentRings (3 independent ring centers, gyroscopic) / Electrode /
Claw_01..06 / PlasmaNode (empty, engine plasma anchor).

Budget: <= 6,000 tris (prompt); well under the 'prop' class gate for this
id (see scripts/verify-assets.mjs ASSET_OVERRIDES).

Run:
  Blender -b -P scripts/blender/enm04_spark_swarm.py                # build + export
  Blender -b -P scripts/blender/enm04_spark_swarm.py -- --silhouette out.png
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

OUT_GLB = out_path('public/models/enemies/spark-swarm.glb')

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
# Prompt: max 3 — GlassCore (translucent α 0.4) / CopperWire (metallic 0.85) /
# SteelPolished (electrode).


def mat(name, hexcol, rough, metal, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if 'Alpha' in bsdf.inputs:
        bsdf.inputs['Alpha'].default_value = alpha
    if alpha < 1.0:
        m.blend_method = 'BLEND'
    return m


M_GLASS = mat('FUR_Mat_GlassCore', '#EDEAE2', 0.15, 0.0, alpha=0.4)
M_COPPER = mat('FUR_Mat_CopperWire', '#8A5A32', 0.35, 0.85)
M_STEEL = mat('FUR_Mat_SteelPolished', '#8A9096', 0.2, 1.0)

# ---------------------------------------------------------------- helpers


def cyl(name, r, depth, verts, parent, loc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.rotation_euler = rot
    o.parent = parent
    o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o


def torus(name, major, minor, segs, parent, loc, rot):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=segs, minor_segments=8, major_radius=major, minor_radius=minor,
        location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.parent = parent
    o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o


def ico(name, r, subdiv, parent, loc):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=r, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.parent = parent
    o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o


# ---------------------------------------------------------------- empties (anchors)
ROOT = bpy.data.objects.new('FUR_ENM_04_SparkSwarm', None)
ROOT.empty_display_size = 0.1
scene.collection.objects.link(ROOT)

PLASMA = bpy.data.objects.new('PlasmaNode', None)
PLASMA.empty_display_size = 0.08
scene.collection.objects.link(PLASMA)
PLASMA.parent = ROOT

# ---------------------------------------------------------------- CoreSphere
# Faceted glass sphere Ø0.5 m (subdiv 1 icosphere — deliberately low-poly:
# the plasma fill hides the facets, budget stays trivial).
core = ico('CoreSphere', 0.25, 1, ROOT, (0, 0, 0))
core.data.materials.append(M_GLASS)

# ---------------------------------------------------------------- ContainmentRings
# 3 interlocked copper rings Ø0.8 m — independent centers (gyroscope). Each
# ring: torus + 4 tension bolts (tiny cubes) on the ring plane.
ring_axes = (
    ((0, 0, 0), (0, 0, 0)),            # XY plane
    ((0, 0, 0), (math.pi / 2, 0, 0)),  # XZ plane
    ((0, 0, 0), (0, math.pi / 2, 0)),  # YZ plane
)
ring_meshes = []
for i, (loc, rot) in enumerate(ring_axes, start=1):
    holder = bpy.data.objects.new(f'Ring_{i:02d}', None)
    holder.empty_display_size = 0.05
    scene.collection.objects.link(holder)
    holder.parent = ROOT
    holder.matrix_parent_inverse = ROOT.matrix_world.inverted()
    holder.location = loc
    holder.rotation_euler = rot
    t = torus(f'RingMesh_{i:02d}', 0.4, 0.02, 24, holder, (0, 0, 0), (0, 0, 0))
    t.data.materials.append(M_COPPER)
    # 4 tension bolts on the ring circumference (join into the ring mesh via
    # parenting — kept as separate small cylinders, still cheap).
    for b in range(4):
        ang = b * math.pi / 2
        bolt = cyl(
            f'RingBolt_{i:02d}_{b:02d}', 0.015, 0.05, 6, holder,
            (math.cos(ang) * 0.4, math.sin(ang) * 0.4, 0),
            (ang, 0, 0))
        bolt.data.materials.append(M_STEEL)
    ring_meshes.append(holder)

# ---------------------------------------------------------------- Electrode
# Central polished-steel electrode Ø0.08 m on a vertical radial support.
elec_holder = bpy.data.objects.new('Electrode', None)
elec_holder.empty_display_size = 0.05
scene.collection.objects.link(elec_holder)
elec_holder.parent = ROOT
elec_holder.matrix_parent_inverse = ROOT.matrix_world.inverted()
support = cyl('ElectrodeSupport', 0.012, 0.3, 6, elec_holder, (0, 0, 0), (0, math.pi / 2, 0))
support.data.materials.append(M_STEEL)
bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.04, location=(0.15, 0, 0))
tip = bpy.context.active_object
tip.name = 'ElectrodeTip'
tip.parent = elec_holder
tip.matrix_parent_inverse = elec_holder.matrix_world.inverted()
tip.data.materials.append(M_STEEL)

# ---------------------------------------------------------------- GroundClaws
# 6 hanging ground claws: curved rods with a claw tip, hanging from the
# rings (engine flickers arcs from these nodes).
for i in range(6):
    ang = i * math.pi / 3
    claw = bpy.data.objects.new(f'Claw_{i + 1:02d}', None)
    claw.empty_display_size = 0.05
    scene.collection.objects.link(claw)
    claw.parent = ROOT
    claw.matrix_parent_inverse = ROOT.matrix_world.inverted()
    claw.location = (math.cos(ang) * 0.38, math.sin(ang) * 0.38, 0)
    rod = cyl(f'ClawRod_{i + 1:02d}', 0.008, 0.22, 5, claw, (0, 0, -0.13))
    rod.data.materials.append(M_COPPER)
    hook = cyl(f'ClawHook_{i + 1:02d}', 0.008, 0.06, 5, claw, (0.02, 0, -0.25), (0, math.pi / 2.5, 0))
    hook.data.materials.append(M_COPPER)

# ---------------------------------------------------------------- export prep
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
    scene.render.resolution_y = 640
    scene.render.filepath = SILHOUETTE_OUT
    scene.world = bpy.data.worlds.new('SilWhite')
    scene.world.color = (1, 1, 1)
    cam_data = bpy.data.cameras.new('SilCam')
    cam = bpy.data.objects.new('SilCam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (1.1, -1.3, 0.6)
    cam_data.lens = 50
    target = bpy.data.objects.new('SilTarget', None)
    target.location = (0, 0, 0)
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
    print('ENM-04 exported OK')

meshes = [o for o in walk(ROOT) if o.type == 'MESH']
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
print(f'SparkSwarm tris (pre-export): {tris}')
print('Nodes:', [o.name for o in (ROOT, core, PLASMA, elec_holder)])
