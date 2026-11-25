"""PROP-N7-04 — Laboratorio de Varga / emisor de pulsos (prop.n7.pulse-emitter).

Builds the pulse emitter (PUZ-07-D objective) per
docs/blender/props/PROP-N7-04-laboratorio-varga.md and exports
public/models/props/n7-pulse-emitter.glb. Static prop, origin at the
center of the base (4.0 x 3.0 x 2.5 m): iron work bench, central glass
sphere (CoreGlobe empty — the engine rotates/illuminates the mechanical
heart inside), 3 copper antenna arms, THREE regulator banks (the 3
disconnection steps: Regulator_01..03 pivots at their handwheels +
InjectionNode_01..03 in front), cable trunk and the observation scope.

Budget: <= 12,000 tris (prompt). Draco ON at the registry.

Run:
  Blender -b -P scripts/blender/prop23_n7_pulse_emitter.py            # build + export
  Blender -b -P scripts/blender/prop23_n7_pulse_emitter.py -- --silhouette out.png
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

OUT_GLB = out_path('public/models/props/n7-pulse-emitter.glb')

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
# Prompt: max 4 — IronCast / Brass / CopperWire / GlassClear.


def mat(name, hexcol, rough, metal, alpha=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if alpha is not None:
        bsdf.inputs['Alpha'].default_value = alpha
        m.blend_method = 'BLEND'
    return m


M_IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.7, 0.4)
M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
M_COPPER = mat('FUR_Mat_CopperWire', '#8A5A32', 0.35, 0.85)
M_GLASS = mat('FUR_Mat_GlassClear', '#A8C8D8', 0.1, 0.1, alpha=0.3)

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


def box(name, sx, sy, sz, parent, loc, rot=(0, 0, 0), material=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = (sx, sy, sz)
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
ROOT = bpy.data.objects.new('FUR_N7_04_PulseEmitter', None)
ROOT.empty_display_size = 0.2
scene.collection.objects.link(ROOT)

# CoreGlobe: sphere center — the engine rotates + lights the inner heart.
GLOBE = bpy.data.objects.new('CoreGlobe', None)
GLOBE.empty_display_size = 0.2
scene.collection.objects.link(GLOBE)
GLOBE.parent = ROOT
GLOBE.location = (0, 0.2, 1.95)

# ---------------------------------------------------------------- WorkBench
bench_holder = bpy.data.objects.new('WorkBench', None)
bench_holder.empty_display_size = 0.1
scene.collection.objects.link(bench_holder)
bench_holder.parent = ROOT
BENCH_TOP = 1.0
box('BenchTop', 4.0, 3.0, 0.12, bench_holder, (0, 0, BENCH_TOP - 0.06), material=M_IRON)
# Brass edge trims.
box('BenchTrim_Front', 4.0, 0.05, 0.14, bench_holder, (0, -1.5 + 0.03, BENCH_TOP - 0.07),
    material=M_BRASS)
box('BenchTrim_Back', 4.0, 0.05, 0.14, bench_holder, (0, 1.5 - 0.03, BENCH_TOP - 0.07),
    material=M_BRASS)
for k, (x, y) in enumerate(((-1.8, -1.3), (1.8, -1.3), (-1.8, 1.3), (1.8, 1.3))):
    box(f'BenchLeg_{k:02d}', 0.16, 0.16, BENCH_TOP - 0.12, bench_holder,
        (x, y, (BENCH_TOP - 0.12) / 2), material=M_IRON)
    cyl(f'BenchFoot_{k:02d}', 0.14, 0.06, 10, bench_holder, (x, y, 0.03), material=M_IRON)

# ---------------------------------------------------------------- GlassSphere
sphere_holder = bpy.data.objects.new('GlassSphere', None)
sphere_holder.empty_display_size = 0.1
scene.collection.objects.link(sphere_holder)
sphere_holder.parent = ROOT
bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=0.6,
                                     location=(0, 0.2, 1.95))
globe = bpy.context.active_object
globe.name = 'GlassSphereShell'
globe.parent = sphere_holder
globe.matrix_parent_inverse = sphere_holder.matrix_world.inverted()
globe.data.materials.append(M_GLASS)
# Bronze support ring + 4 shims under the sphere.
torus('SphereSupportRing', 0.55, 0.05, 24, sphere_holder, (0, 0.2, 1.42),
      (math.pi / 2, 0, 0), material=M_BRASS)
for i in range(4):
    ang = i * math.pi / 2
    box(f'SphereShim_{i:02d}', 0.1, 0.08, 0.14, sphere_holder,
        (math.cos(ang) * 0.5, 0.2 + math.sin(ang) * 0.5, 1.3),
        rot=(0, 0, ang), material=M_BRASS)
# Mechanical heart: brass sphere + fins + tubes (engine rotates via CoreGlobe).
bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.2,
                                     location=(0, 0.2, 1.95))
heart = bpy.context.active_object
heart.name = 'MechanicalHeart'
heart.parent = GLOBE
heart.matrix_parent_inverse = GLOBE.matrix_world.inverted()
heart.data.materials.append(M_BRASS)
for i in range(6):
    ang = i * math.pi / 3
    box(f'HeartFin_{i:02d}', 0.05, 0.02, 0.35, GLOBE,
        (math.cos(ang) * 0.22, 0.2 + math.sin(ang) * 0.22, 1.95),
        rot=(0, ang, 0), material=M_COPPER)
cyl('HeartTube_A', 0.03, 0.4, 8, GLOBE, (0, 0.2, 2.25), material=M_COPPER)
cyl('HeartTube_B', 0.025, 0.3, 8, GLOBE, (0.18, 0.2, 2.1), rot=(0, math.pi / 3, 0),
    material=M_COPPER)

# ---------------------------------------------------------------- AntennaArms
arms_holder = bpy.data.objects.new('AntennaArms', None)
arms_holder.empty_display_size = 0.1
scene.collection.objects.link(arms_holder)
arms_holder.parent = ROOT
for i in range(3):
    ang = i * 2 * math.pi / 3 + math.pi / 6
    arm = bpy.data.objects.new(f'Antenna_{i + 1:02d}', None)
    arm.empty_display_size = 0.1
    scene.collection.objects.link(arm)
    arm.parent = arms_holder
    arm.location = (0, 0.2, 0)
    arm.rotation_euler = (0, 0, ang)
    arm.matrix_parent_inverse = arms_holder.matrix_world.inverted()
    # Base joint on the bench, lower segment, elbow, upper segment, tip sphere.
    cyl(f'Antenna_{i + 1:02d}_Joint', 0.07, 0.1, 10, arm, (0.9, 0, BENCH_TOP + 0.05),
        material=M_COPPER)
    cyl(f'Antenna_{i + 1:02d}_Lower', 0.03, 0.7, 8, arm, (0.9, 0, BENCH_TOP + 0.4),
        rot=(math.radians(20), 0, 0), material=M_COPPER)
    cyl(f'Antenna_{i + 1:02d}_Upper', 0.025, 0.55, 8, arm, (0.72, 0, BENCH_TOP + 1.0),
        rot=(math.radians(-35), 0, 0), material=M_COPPER)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.06,
                                         location=(0.6, 0, BENCH_TOP + 1.22))
    tip = bpy.context.active_object
    tip.name = f'Antenna_{i + 1:02d}_Tip'
    tip.parent = arm
    tip.matrix_parent_inverse = arm.matrix_world.inverted()
    tip.data.materials.append(M_BRASS)

# ---------------------------------------------------------------- RegulatorBanks
# 3 vertical regulator units along the bench FRONT edge — the 3 disconnection
# steps. Each Regulator_NN empty sits at its HANDWHEEL (the pivot the engine
# turns); InjectionNode_NN floats in front of each unit.
for i in range(3):
    x = -1.2 + i * 1.2
    reg = bpy.data.objects.new(f'Regulator_{i + 1:02d}', None)
    reg.empty_display_size = 0.2
    scene.collection.objects.link(reg)
    reg.parent = ROOT
    reg.location = (x, -1.15, BENCH_TOP + 1.0)  # pivot at the handwheel
    reg.matrix_parent_inverse = ROOT.matrix_world.inverted()
    # Body standing on the bench (1.2 m tall total).
    box(f'Regulator_{i + 1:02d}_Body', 0.5, 0.35, 1.2, reg, (0, 0.3, -0.55),
        material=M_IRON)
    # Pressure gauge.
    cyl(f'Regulator_{i + 1:02d}_Gauge', 0.14, 0.05, 14, reg, (0, 0.12, -0.2),
        rot=(math.pi / 2, 0, 0), material=M_BRASS)
    # Handwheel (torus + 3 spokes) centered on the empty pivot.
    torus(f'Regulator_{i + 1:02d}_Wheel', 0.16, 0.02, 16, reg, (0, 0, 0),
          (math.pi / 2, 0, 0), material=M_BRASS)
    for s in range(3):
        sa = s * 2 * math.pi / 3
        box(f'Regulator_{i + 1:02d}_Spoke_{s:02d}', 0.03, 0.02, 0.16, reg,
            (math.cos(sa) * 0.08, math.sin(sa) * 0.08, 0),
            rot=(0, math.pi / 2, sa), material=M_BRASS)
    # Ratchet pawl.
    box(f'Regulator_{i + 1:02d}_Ratchet', 0.06, 0.04, 0.2, reg, (0.2, 0.05, -0.3),
        rot=(0, 0, 0.4), material=M_COPPER)
    # Injection anchor in front of the unit.
    inj = bpy.data.objects.new(f'InjectionNode_{i + 1:02d}', None)
    inj.empty_display_size = 0.2
    scene.collection.objects.link(inj)
    inj.parent = ROOT
    inj.location = (x, -1.85, BENCH_TOP + 0.9)

# ---------------------------------------------------------------- CableTrunk
cable_holder = bpy.data.objects.new('CableTrunk', None)
cable_holder.empty_display_size = 0.1
scene.collection.objects.link(cable_holder)
cable_holder.parent = ROOT
for i in range(3):
    cyl(f'CableRun_{i:02d}', 0.035, BENCH_TOP - 0.1, 8, cable_holder,
        (-0.3 + i * 0.3, -0.6, (BENCH_TOP - 0.1) / 2), material=M_COPPER)
for k, z in enumerate((0.4, 0.8)):
    box(f'CableClamp_{k:02d}', 1.0, 0.08, 0.06, cable_holder, (0, -0.6, z), material=M_IRON)
# Floor junction box.
box('CableJunctionBox', 0.5, 0.4, 0.2, cable_holder, (0, -0.6, 0.1), material=M_IRON)

# ---------------------------------------------------------------- ObservationScope
scope_holder = bpy.data.objects.new('ObservationScope', None)
scope_holder.empty_display_size = 0.1
scene.collection.objects.link(scope_holder)
scope_holder.parent = ROOT
scope_holder.location = (1.6, 0.8, 0)
# Tripod.
for i in range(3):
    ang = i * 2 * math.pi / 3
    cyl(f'ScopeLeg_{i:02d}', 0.02, 1.1, 6, scope_holder,
        (math.cos(ang) * 0.25, math.sin(ang) * 0.25, 0.5),
        rot=(0.35 * math.cos(ang + math.pi / 2), 0.35 * math.sin(ang + math.pi / 2), 0),
        material=M_IRON)
# Tube pointing +Y with eyepiece + objective ring.
cyl('ScopeTube', 0.075, 1.0, 12, scope_holder, (0, 0, 1.15), rot=(0, math.pi / 2, 0),
    material=M_BRASS)
cyl('ScopeObjective', 0.09, 0.08, 12, scope_holder, (0, 0.48, 1.15), rot=(0, math.pi / 2, 0),
    material=M_GLASS)
cyl('ScopeEyepiece', 0.04, 0.12, 10, scope_holder, (0, -0.55, 1.15), rot=(0, math.pi / 2, 0),
    material=M_IRON)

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
    cam.location = (6, -6, 4)
    cam_data.lens = 35
    target = bpy.data.objects.new('SilTarget', None)
    target.location = (0, 0, 1.2)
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
    print('PROP-N7-04 exported OK')

meshes = [o for o in walk(ROOT) if o.type == 'MESH']
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
print(f'PulseEmitter tris (pre-export): {tris}')
print('Anchors:', GLOBE.name, 'at (0, 0.2, 1.95); Regulator_01..03 pivots at wheels')
