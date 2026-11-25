"""PROP-N7-01 — Escalera helicoidal (prop.n7.spiral-stairs).

Builds the Barolo-Rotwang tower helical stair module per
docs/blender/props/PROP-N7-01-escalera-helicoidal.md and exports
public/models/props/n7-spiral-stairs.glb. Static prop, origin at the
CORE AXIS center on the base plane (Z = rotation axis): 3/4 turn (270
deg) rising 8 m around a Ø2.4 m core; 26 radial steps at 0.3 m rise
(walkable without jumping, < 0.35 m); modules STACK vertically (each
adds exactly 8 m of rise + 270 deg of turn) for the tower ascent.

Budget: <= 10,000 tris (prompt). Draco ON at the registry.

Run:
  Blender -b -P scripts/blender/prop20_n7_spiral_stairs.py            # build + export
  Blender -b -P scripts/blender/prop20_n7_spiral_stairs.py -- --silhouette out.png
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

OUT_GLB = out_path('public/models/props/n7-spiral-stairs.glb')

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
# Prompt: max 3 — SteelRiveted (steps/stringers) / IronCast (core/rail) /
# Brass (cap rings/windows).


def mat(name, hexcol, rough, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return m


M_STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.55, 0.6)
M_IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.7, 0.4)
M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)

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


# ---------------------------------------------------------------- root
ROOT = bpy.data.objects.new('FUR_N7_01_SpiralStairs', None)
ROOT.empty_display_size = 0.2
scene.collection.objects.link(ROOT)

# ---------------------------------------------------------------- geometry constants
TOTAL_TURN = math.radians(270.0)
N_STEPS = 26
STEP_RISE = 0.3
R_INNER = 2.4
R_OUTER = 3.6
R_MID = (R_INNER + R_OUTER) / 2  # 3.0
STEP_LEN = R_OUTER - R_INNER - 0.2  # 1.0 radial, small gap to stringers
STEP_W = 0.5
RAIL_H = 1.05

# ---------------------------------------------------------------- CoreColumn
core_holder = bpy.data.objects.new('CoreColumn', None)
core_holder.empty_display_size = 0.1
scene.collection.objects.link(core_holder)
core_holder.parent = ROOT
cyl('CoreShaft', 1.2, 8.0, 24, core_holder, (0, 0, 4.0), material=M_IRON)
# Arrow windows: 6 brass arrow slats spiraling up the core (cheap inlays).
for k in range(6):
    ang = TOTAL_TURN * k / 5
    box(f'CoreWindow_{k:02d}', 0.1, 0.5, 1.1, core_holder,
        (math.cos(ang) * 1.18, math.sin(ang) * 1.18, 1.2 + k * 1.1),
        rot=(0, 0, ang), material=M_BRASS)
# Stepped access door frames at base and top (stacking alignment cues).
for k, z in enumerate((0.0, 7.6)):
    ang = 0.0 if k == 0 else TOTAL_TURN
    frame = bpy.data.objects.new(f'CoreDoor_{k:02d}', None)
    frame.empty_display_size = 0.1
    scene.collection.objects.link(frame)
    frame.parent = core_holder
    frame.location = (math.cos(ang) * 1.15, math.sin(ang) * 1.15, z)
    frame.rotation_euler = (0, 0, ang)
    frame.matrix_parent_inverse = core_holder.matrix_world.inverted()
    box(f'CoreDoor_{k:02d}_JambL', 0.12, 0.25, 2.2, frame, (-0.6, 0, 1.1), material=M_BRASS)
    box(f'CoreDoor_{k:02d}_JambR', 0.12, 0.25, 2.2, frame, (0.6, 0, 1.1), material=M_BRASS)
    box(f'CoreDoor_{k:02d}_Lintel', 1.3, 0.25, 0.15, frame, (0, 0, 2.25), material=M_BRASS)

# ---------------------------------------------------------------- BottomCap / TopCap
for cap_name, z, in (('BottomCap', 0.0), ('TopCap', 8.0)):
    cap_holder = bpy.data.objects.new(cap_name, None)
    cap_holder.empty_display_size = 0.1
    scene.collection.objects.link(cap_holder)
    cap_holder.parent = ROOT
    cyl(f'{cap_name}_Ring', 1.3, 0.12, 24, cap_holder, (0, 0, z + 0.06), material=M_BRASS)
    torus(f'{cap_name}_Collar', 1.22, 0.05, 24, cap_holder, (0, 0, z + 0.15),
          (math.pi / 2, 0, 0), material=M_BRASS)

# ---------------------------------------------------------------- Steps
# 26 radial treads, top at 0.3*(i+1); top tread 7.8 + the 0.2 TopCap ring
# completes the 8 m module rise (stacking step documented in the registry).
steps_holder = bpy.data.objects.new('Steps', None)
steps_holder.empty_display_size = 0.1
scene.collection.objects.link(steps_holder)
steps_holder.parent = ROOT
STEP_ANGLES = []
for i in range(N_STEPS):
    ang = TOTAL_TURN * (i + 1) / N_STEPS
    STEP_ANGLES.append(ang)
    z_top = STEP_RISE * (i + 1)
    box(f'Step_{i + 1:02d}', STEP_LEN, STEP_W, 0.06, steps_holder,
        (math.cos(ang) * R_MID, math.sin(ang) * R_MID, z_top - 0.03),
        rot=(0, 0, ang), material=M_STEEL)
    # Ribbed plate detail: 2 cross grooves (thin brass strips on the tread).
    box(f'Step_{i + 1:02d}_Grip', STEP_LEN * 0.9, 0.06, 0.02, steps_holder,
        (math.cos(ang) * R_MID, math.sin(ang) * R_MID, z_top + 0.005),
        rot=(0, 0, ang), material=M_BRASS)

# ---------------------------------------------------------------- StringerArcs
# Helical box beams inside/outside the treads; 30 segments per arc, pitched
# to follow the slope (euler Y-pitch then Z-yaw — local pitch first).
TURN_PER_STEP = TOTAL_TURN / N_STEPS
for side, r in (('L', R_INNER + 0.1), ('R', R_OUTER - 0.1)):
    holder = bpy.data.objects.new(f'StringerArc_{side}', None)
    holder.empty_display_size = 0.1
    scene.collection.objects.link(holder)
    holder.parent = ROOT
    segs = 30
    for s in range(segs):
        a0 = TOTAL_TURN * s / segs
        a1 = TOTAL_TURN * (s + 1) / segs
        am = (a0 + a1) / 2
        z0 = (STEP_RISE * N_STEPS) * s / segs
        z1 = (STEP_RISE * N_STEPS) * (s + 1) / segs
        chord = 2 * r * math.sin((a1 - a0) / 2)
        pitch = math.atan2(z1 - z0, chord)
        box(f'Stringer_{side}_{s:02d}', chord * 1.15, 0.15, 0.25, holder,
            (math.cos(am) * r, math.sin(am) * r, (z0 + z1) / 2),
            rot=(0, -pitch, am), material=M_STEEL)

# ---------------------------------------------------------------- RestLanding
# Halfway rest: platform tangent to the tread line at 135 deg + small bench.
land_ang = TOTAL_TURN / 2
land_holder = bpy.data.objects.new('RestLanding', None)
land_holder.empty_display_size = 0.1
scene.collection.objects.link(land_holder)
land_holder.parent = ROOT
land_holder.location = (math.cos(land_ang) * R_OUTER, math.sin(land_ang) * R_OUTER,
                        STEP_RISE * (N_STEPS / 2))
land_holder.rotation_euler = (0, 0, land_ang)
land_holder.matrix_parent_inverse = ROOT.matrix_world.inverted()
box('LandingPlate', 1.2, 1.5, 0.08, land_holder, (0.8, 0, 0.0), material=M_STEEL)
box('LandingBenchSeat', 0.35, 0.9, 0.06, land_holder, (0.8, 0, 0.45), material=M_IRON)
for sy in (-0.35, 0.35):
    box(f'LandingBenchLeg_{sy:+.0f}'.replace('.', '_'), 0.3, 0.05, 0.45, land_holder,
        (0.8, sy, 0.22), material=M_IRON)

# ---------------------------------------------------------------- OuterRail
rail_holder = bpy.data.objects.new('OuterRail', None)
rail_holder.empty_display_size = 0.1
scene.collection.objects.link(rail_holder)
rail_holder.parent = ROOT
for i in range(0, N_STEPS, 2):  # 13 posts on even treads
    ang = STEP_ANGLES[i]
    x, y = math.cos(ang) * (R_OUTER - 0.05), math.sin(ang) * (R_OUTER - 0.05)
    cyl(f'RailPost_{i // 2:02d}', 0.02, RAIL_H, 8, rail_holder,
        (x, y, STEP_RISE * (i + 1) + RAIL_H / 2), material=M_IRON)
# Handrail: thin helical box segments joining the post tops.
segs = 26
for s in range(segs):
    a0 = TOTAL_TURN * s / segs
    a1 = TOTAL_TURN * (s + 1) / segs
    am = (a0 + a1) / 2
    r = R_OUTER - 0.05
    z0 = (STEP_RISE * N_STEPS) * s / segs + RAIL_H
    z1 = (STEP_RISE * N_STEPS) * (s + 1) / segs + RAIL_H
    chord = 2 * r * math.sin((a1 - a0) / 2)
    pitch = math.atan2(z1 - z0, chord)
    box(f'RailHand_{s:02d}', chord * 1.2, 0.05, 0.05, rail_holder,
        (math.cos(am) * r, math.sin(am) * r, (z0 + z1) / 2),
        rot=(0, -pitch, am), material=M_IRON)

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
    cam.location = (12, -12, 10)
    cam_data.lens = 35
    target = bpy.data.objects.new('SilTarget', None)
    target.location = (0, 0, 4)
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
    print('PROP-N7-01 exported OK')

meshes = [o for o in walk(ROOT) if o.type == 'MESH']
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
print(f'SpiralStairs tris (pre-export): {tris}')
print(f'stack: rise {STEP_RISE * N_STEPS + 0.2:.1f} m, turn {math.degrees(TOTAL_TURN):.0f} deg')
