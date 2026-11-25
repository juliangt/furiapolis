"""PROP-N8-02 — Péndulo perimetral (prop.n8.pendulum).

Builds the boss Phase-1 pendulum emitter per
docs/blender/props/PROP-N8-02-pendulo.md and exports
public/models/props/n8-pendulum.glb. Origin at the PIVOT (top, swing axis);
the engine swings the `SwingNode` empty; `EmitNode` sits at the bob center
(the 20 Hz pulse anchor the frequency machinery reads).

Budget: <= 5,000 tris (prompt). Draco ON at the registry (prompt export
rule); the file is well under the draco threshold regardless.

Run:
  Blender -b -P scripts/blender/prop20_n8_pendulum.py            # build + export
  Blender -b -P scripts/blender/prop20_n8_pendulum.py -- --silhouette out.png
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

OUT_GLB = out_path('public/models/props/n8-pendulum.glb')


# ---------------------------------------------------------------- clean scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0


def mat(name, hexcol, rough, metal, emissive=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if 'Emission Strength' in bsdf.inputs and 'Emission Color' in bsdf.inputs:
        bsdf.inputs['Emission Color'].default_value = c
        bsdf.inputs['Emission Strength'].default_value = emissive
    return m


# Prompt: max 3 — Brass (bob/bearing) / SteelPolished (rod) / IronCast (arm).
M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
M_STEEL = mat('FUR_Mat_SteelPolished', '#8A9096', 0.25, 1.0)
M_IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.6, 0.7)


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


def empty(name, parent, loc=(0, 0, 0), size=0.2):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = size
    scene.collection.objects.link(e)
    e.location = loc
    if parent:
        e.parent = parent
        e.matrix_parent_inverse = parent.matrix_world.inverted()
    return e


# ---------------------------------------------------------------- root
ROOT = empty('FUR_N8_02_Pendulum', None, size=0.5)

# ---------------------------------------------------------------- ArmBracket
# Horizontal L-arm from the ring socket to the pivot, 2.5 m, cast iron.
ARM = empty('ArmBracket', ROOT)
cyl('ArmBeam', 0.09, 2.5, 10, ARM, (1.25, 0, 0), rot=(0, math.pi / 2, 0), material=M_IRON)
cyl('ArmGusset', 0.16, 0.5, 8, ARM, (0.25, 0, -0.15), material=M_IRON)
cyl('ArmSocket', 0.22, 0.4, 12, ARM, (0.05, 0, 0), material=M_IRON)

# ---------------------------------------------------------------- SwingNode
# THE pivot empty: the engine oscillates this node; everything below hangs
# from it (origin of the asset = swing axis, prompt acceptance #1).
SWING = empty('SwingNode', ROOT, (2.5, 0, 0))

# PivotBearing: brass hub with caps + bolt studs (the visual pivot).
PIVOT = empty('PivotBearing', SWING)
cyl('PivotHub', 0.2, 0.36, 14, PIVOT, (0, 0, 0), rot=(0, math.pi / 2, 0), material=M_BRASS)
for x in (-0.2, 0.2):
    cyl(f'PivotCap_{"A" if x < 0 else "B"}', 0.24, 0.05, 14, PIVOT, (x, 0, 0),
        rot=(0, math.pi / 2, 0), material=M_BRASS)
for i in range(4):
    a = i * math.pi / 2 + math.pi / 4
    cyl(f'PivotBolt_{i + 1:02d}', 0.03, 0.1, 6, PIVOT,
        (0.14, math.cos(a) * 0.13, math.sin(a) * 0.13), rot=(0, math.pi / 2, 0),
        material=M_STEEL)

# ---------------------------------------------------------------- PendulumRod
# Steel rod Ø0.1 m, 6 m long, hanging -Z with two collar rings.
ROD = empty('PendulumRod', SWING)
cyl('RodShaft', 0.05, 6.0, 10, ROD, (0, 0, -3.0), material=M_STEEL)
for z in (-2.0, -4.0):
    torus(f'RodCollar_{"1" if z == -2.0 else "2"}', 0.08, 0.02, 12, ROD, (0, 0, z),
          material=M_STEEL)

# ---------------------------------------------------------------- BobSphere
# Brass counterweight Ø1.2 m with 3 reinforcement rings + rivets.
BOB = empty('BobSphere', SWING)
bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=14, radius=0.6,
                                     location=(0, 0, -6.0))
bob = bpy.context.active_object
bob.name = 'BobWeight'
bob.parent = BOB
bob.matrix_parent_inverse = BOB.matrix_world.inverted()
bob.data.materials.append(M_BRASS)
for k, z in enumerate((-5.55, -6.0, -6.45)):
    rr = 0.62 if k == 1 else 0.585
    torus(f'BobRing_{k + 1:02d}', rr, 0.025, 20, BOB, (0, 0, z), material=M_BRASS)
for i in range(8):
    a = 2 * math.pi * i / 8
    cyl(f'BobRivet_{i + 1:02d}', 0.025, 0.05, 6, BOB,
        (math.cos(a) * 0.58, math.sin(a) * 0.58, -6.0),
        rot=(math.pi / 2, 0, a), material=M_STEEL)

# EmitNode: bob CENTER (the 20 Hz pulse anchor, prompt acceptance #2).
empty('EmitNode', BOB, (0, 0, 0))

# ---------------------------------------------------------------- FrequencyMeter
# Circular dial Ø0.35 m on the pivot, relief 20 Hz mark (static needle).
METER = empty('FrequencyMeter', SWING)
dial = cyl('MeterDial', 0.175, 0.04, 20, METER, (0.2, 0, 0.12), rot=(math.pi / 2, 0, 0),
           material=M_IRON)
cyl('MeterNeedle', 0.012, 0.14, 6, METER, (0.2, 0.035, 0.16), rot=(0, math.radians(30), 0),
    material=M_BRASS)
torus('MeterBezel', 0.18, 0.015, 20, METER, (0.218, 0, 0.12), rot=(math.pi / 2, 0, 0),
      material=M_BRASS)

# ---------------------------------------------------------------- export
bpy.context.view_layer.update()
bpy.ops.object.select_all(action='DESELECT')


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


for o in walk(ROOT):
    o.select_set(True)

if '--silhouette' in sys.argv:
    out_png = sys.argv[sys.argv.index('--silhouette') + 1]
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'FLAT'
    scene.display.shading.color_type = 'SINGLE'
    scene.display.shading.single_color = (0, 0, 0)
    scene.display.shading.background_type = 'WORLD'
    scene.render.resolution_x = 960
    scene.render.resolution_y = 960
    scene.render.filepath = out_png
    scene.world = bpy.data.worlds.new('SilWhite')
    scene.world.color = (1, 1, 1)
    cam_data = bpy.data.cameras.new('SilCam')
    cam = bpy.data.objects.new('SilCam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (6, -6, 1)
    cam_data.lens = 35
    target = bpy.data.objects.new('SilTarget', None)
    target.location = (2, 0, -3)
    scene.collection.objects.link(target)
    con = cam.constraints.new(type='TRACK_TO')
    con.target = target
    scene.camera = cam
    bpy.ops.render.render(write_still=True)
    print(f'silhouette rendered to {out_png}')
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
    print('PROP-N8-02 exported OK')

meshes = [o for o in walk(ROOT) if o.type == 'MESH']
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
print(f'Pendulum tris (pre-export): {tris}')
print('Anchors:', SWING.name, '(swing pivot) ·', 'EmitNode (bob center)')
