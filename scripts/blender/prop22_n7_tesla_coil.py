"""PROP-N7-03 — Bobina eléctrica gigante (prop.n7.tesla-coil).

Builds the monumental Tesla coil per
docs/blender/props/PROP-N7-03-bobina-gigante.md and exports
public/models/props/n7-tesla-coil.glb. Static prop, origin at the
center of the base, 6 m tall: copper primary helix, ring-wound ivory
secondary column, polished torus terminal (FieldNode empty at its
center — the gravity-field/arc anchor), discharge cage, capacitor bank
and ceramic insulator feet. Arcs + gravity field are engine-side.

Budget: <= 10,000 tris (prompt). Draco ON at the registry.

Run:
  Blender -b -P scripts/blender/prop22_n7_tesla_coil.py               # build + export
  Blender -b -P scripts/blender/prop22_n7_tesla_coil.py -- --silhouette out.png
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

OUT_GLB = out_path('public/models/props/n7-tesla-coil.glb')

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
# Prompt: max 4 — CopperWire / SteelPolished / CeramicWhite / GlassDark.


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


M_COPPER = mat('FUR_Mat_CopperWire', '#8A5A32', 0.35, 0.85)
M_STEEL = mat('FUR_Mat_SteelPolished', '#8A9096', 0.2, 1.0)
M_CERAMIC = mat('FUR_Mat_CeramicWhite', '#D9D4C8', 0.6, 0.0)
M_GLASS = mat('FUR_Mat_GlassDark', '#22303A', 0.15, 0.3, alpha=0.6)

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
ROOT = bpy.data.objects.new('FUR_N7_03_TeslaCoil', None)
ROOT.empty_display_size = 0.2
scene.collection.objects.link(ROOT)

# FieldNode: centered in the torus terminal (gravity field / arc anchor).
FIELD = bpy.data.objects.new('FieldNode', None)
FIELD.empty_display_size = 0.2
scene.collection.objects.link(FIELD)
FIELD.parent = ROOT
FIELD.location = (0, 0, 5.6)

# InjectionNode: in front of the capacitor bank (absorb/inject point).
INJECT = bpy.data.objects.new('InjectionNode', None)
INJECT.empty_display_size = 0.2
scene.collection.objects.link(INJECT)
INJECT.parent = ROOT
INJECT.location = (1.6, -1.6, 1.3)

# ---------------------------------------------------------------- InsulatorFeet
feet_holder = bpy.data.objects.new('InsulatorFeet', None)
feet_holder.empty_display_size = 0.1
scene.collection.objects.link(feet_holder)
feet_holder.parent = ROOT
for i in range(4):
    ang = i * math.pi / 2 + math.pi / 4
    x, y = math.cos(ang) * 1.0, math.sin(ang) * 1.0
    for k, rr in enumerate((0.16, 0.13, 0.10)):
        cyl(f'Insulator_{i:02d}_Rib_{k:02d}', rr, 0.1, 12, feet_holder,
            (x, y, 0.12 + 0.1 * k), material=M_CERAMIC)

# ---------------------------------------------------------------- base (2 m, Ø3)
base_holder = bpy.data.objects.new('Base', None)
base_holder.empty_display_size = 0.1
scene.collection.objects.link(base_holder)
base_holder.parent = ROOT
cyl('BaseLower', 1.5, 0.8, 24, base_holder, (0, 0, 0.4 + 0.4), material=M_STEEL)
cyl('BaseUpper', 1.2, 1.2, 24, base_holder, (0, 0, 1.4 + 0.6), material=M_STEEL)

# ---------------------------------------------------------------- PrimaryCoil
# 6 visible copper turns (stacked fat toruses) on a beam frame, z 2.2–3.4.
primary_holder = bpy.data.objects.new('PrimaryCoil', None)
primary_holder.empty_display_size = 0.1
scene.collection.objects.link(primary_holder)
primary_holder.parent = ROOT
for i in range(4):  # support beams
    ang = i * math.pi / 2 + math.pi / 4
    box(f'PrimaryPost_{i:02d}', 0.08, 0.08, 1.3, primary_holder,
        (math.cos(ang) * 1.05, math.sin(ang) * 1.05, 2.7),
        rot=(0, 0, ang), material=M_STEEL)
for i in range(6):
    r = 1.0 - i * 0.04
    torus(f'PrimaryTurn_{i + 1:02d}', r, 0.06, 24, primary_holder, (0, 0, 2.25 + i * 0.22),
          (math.pi / 2, 0, 0), material=M_COPPER)

# ---------------------------------------------------------------- SecondaryColumn
# Ivory column Ø1.2 with copper ring windings every ~0.15 m, z 3.5–5.2.
secondary_holder = bpy.data.objects.new('SecondaryColumn', None)
secondary_holder.empty_display_size = 0.1
scene.collection.objects.link(secondary_holder)
secondary_holder.parent = ROOT
cyl('SecondaryCore', 0.6, 1.7, 20, secondary_holder, (0, 0, 3.5 + 0.85), material=M_CERAMIC)
for i in range(11):
    torus(f'SecondaryRing_{i:02d}', 0.61, 0.02, 20, secondary_holder,
          (0, 0, 3.6 + i * 0.15), (math.pi / 2, 0, 0), material=M_COPPER)

# ---------------------------------------------------------------- TorusTerminal
terminal_holder = bpy.data.objects.new('TorusTerminal', None)
terminal_holder.empty_display_size = 0.1
scene.collection.objects.link(terminal_holder)
terminal_holder.parent = ROOT
torus('TerminalTorus', 1.0, 0.15, 32, terminal_holder, (0, 0, 5.6), (math.pi / 2, 0, 0),
      material=M_STEEL)
cyl('TerminalStem', 0.12, 0.4, 10, terminal_holder, (0, 0, 5.35), material=M_STEEL)

# ---------------------------------------------------------------- DischargeCage
cage_holder = bpy.data.objects.new('DischargeCage', None)
cage_holder.empty_display_size = 0.1
scene.collection.objects.link(cage_holder)
cage_holder.parent = ROOT
for i in range(4):
    ang = i * math.pi / 2
    x, y = math.cos(ang) * 1.25, math.sin(ang) * 1.25
    cyl(f'CageRod_{i:02d}', 0.015, 0.9, 6, cage_holder, (x, y, 5.35),
        rot=(0.35 * math.cos(ang + math.pi / 2), 0.35 * math.sin(ang + math.pi / 2), 0),
        material=M_STEEL)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.05,
                                         location=(x * 1.15, y * 1.15, 5.85))
    tip = bpy.context.active_object
    tip.name = f'CageTip_{i:02d}'
    tip.parent = cage_holder
    tip.matrix_parent_inverse = cage_holder.matrix_world.inverted()
    tip.data.materials.append(M_STEEL)

# ---------------------------------------------------------------- CapacitorBank
bank_holder = bpy.data.objects.new('CapacitorBank', None)
bank_holder.empty_display_size = 0.1
scene.collection.objects.link(bank_holder)
bank_holder.parent = ROOT
bank_holder.location = (1.7, -1.4, 0)
bank_holder.rotation_euler = (0, 0, math.radians(-45))
for lvl in range(2):  # 2-level shelf
    box(f'BankShelf_{lvl:02d}', 1.6, 0.5, 0.05, bank_holder, (0, 0, 0.5 + lvl * 0.55),
        material=M_STEEL)
for k in range(4):  # shelf legs
    box(f'BankLeg_{k:02d}', 0.06, 0.06, 1.1, bank_holder,
        (-0.7 + (k % 2) * 1.4, -0.2 + (k // 2) * 0.4, 0.55), material=M_STEEL)
for i in range(12):  # glass jars with brass caps, 6 per shelf
    lvl = i // 6
    x = -0.65 + (i % 6) * 0.26
    z = 0.58 + lvl * 0.55
    cyl(f'BankJar_{i:02d}', 0.09, 0.35, 8, bank_holder, (x, 0, z + 0.2), material=M_GLASS)
    cyl(f'BankJar_{i:02d}_Cap', 0.05, 0.05, 8, bank_holder, (x, 0, z + 0.4), material=M_COPPER)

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
    cam.location = (9, -9, 5)
    cam_data.lens = 35
    target = bpy.data.objects.new('SilTarget', None)
    target.location = (0, 0, 3)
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
    print('PROP-N7-03 exported OK')

meshes = [o for o in walk(ROOT) if o.type == 'MESH']
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
print(f'TeslaCoil tris (pre-export): {tris}')
print('Anchors:', FIELD.name, 'at z=5.6;', INJECT.name, 'at (1.6, -1.6, 1.3)')
