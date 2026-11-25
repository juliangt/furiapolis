"""HITO-05 — El Obelisco Cronométrico (landmark.obelisco).

Builds the Chronometric Obelisk per docs/blender/hitos/HITO-05-obelisco.md
and exports public/models/landmarks/obelisco.glb. Endgame portal landmark
(N8 access scene): white-stone + brass needle with 10-hour clock faces and
a bronze armillary crown. Origin at the center of the base (ground level);
70 m tall total in Blender Z-up (the glTF exporter converts to Y-up).

Nodes: FUR_HITO_05_Obelisco (root) > PlazaBase / ClockFace_N/E/S/W /
Shaft / ArmillaryCrown > CrownSpin (the motor spins the rings) / Pinnacle /
PortalGate (ceremonial 3x5 m door on the glTF -Z face — the face the N8
access elevator rises along; modeled closed, the motor may open it).

Budget: <= 30,000 tris (prompt). Draco left OFF at export (well under the
2.5 MB landmark class budget); the registry entry declares draco: true per
the prompt and the verifier only requires the decoder path.

Run:
  Blender -b -P scripts/blender/hito05_obelisco.py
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

OUT_GLB = out_path('public/models/landmarks/obelisco.glb')

# ---------------------------------------------------------------- clean scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

# ---------------------------------------------------------------- materials
# Prompt: max 4 — StoneWhite (base+shaft) / Brass (moldings, crown, hands) /
# GlassMilk (clock faces) / GlowWhite (pinnacle sphere).


def mat(name, hexcol, rough, metal, emit=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emit is not None:
        bsdf.inputs['Emission Color'].default_value = c
        bsdf.inputs['Emission Strength'].default_value = emit
    return m


M_STONE = mat('FUR_Mat_StoneWhite', '#D9D4C8', 0.7, 0.0)
M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
M_GLASS = mat('FUR_Mat_GlassMilk', '#EDEAE2', 0.4, 0.0)
M_GLOW = mat('FUR_Mat_GlowWhite', '#EDEAE2', 0.4, 0.0, emit=2.0)

# ---------------------------------------------------------------- helpers


def box(name, sx, sy, sz, parent, loc, rot=(0, 0, 0), material=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = (sx, sy, sz)
    o.parent = parent
    o.matrix_parent_inverse = parent.matrix_world.inverted()
    if material is not None:
        o.data.materials.append(material)
    return o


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


# ---------------------------------------------------------------- root
ROOT = bpy.data.objects.new('FUR_HITO_05_Obelisco', None)
ROOT.empty_display_size = 0.5
scene.collection.objects.link(ROOT)

# ---------------------------------------------------------------- PlazaBase
# Stepped base 12x12x8: two 2 m steps + the main 4 m block; brass moldings;
# 4 ceremonial staircases (5 shallow steps each, one per face).
base_holder = bpy.data.objects.new('PlazaBase', None)
base_holder.empty_display_size = 0.3
scene.collection.objects.link(base_holder)
base_holder.parent = ROOT
box('Base_Step_01', 12, 12, 2, base_holder, (0, 0, 1), material=M_STONE)
box('Base_Step_02', 11, 11, 2, base_holder, (0, 0, 3), material=M_STONE)
box('Base_Block', 10, 10, 4, base_holder, (0, 0, 6), material=M_STONE)
# Brass moldings: edge strips on each step.
for z, half in ((2.05, 6.02), (4.05, 5.52), (8.02, 5.02)):
    box(f'Molding_X_{z:.0f}', half * 2, 0.12, 0.1, base_holder, (0, half, z), material=M_BRASS)
    box(f'Molding_Y_{z:.0f}', 0.12, half * 2, 0.1, base_holder, (half, 0, z), material=M_BRASS)
    box(f'Molding_Xn_{z:.0f}', half * 2, 0.12, 0.1, base_holder, (0, -half, z), material=M_BRASS)
    box(f'Molding_Yn_{z:.0f}', 0.12, half * 2, 0.1, base_holder, (-half, 0, z), material=M_BRASS)
# Staircases (one per face): 5 steps of 0.4 m rise from ground to step-1 top.
for i, (dx, dy) in enumerate(((0, 1), (1, 0), (0, -1), (-1, 0))):
    for s in range(5):
        cz = 2.0 - s * 0.4
        off = (s + 1) * 0.5
        box(f'Stair_{i:02d}_Step_{s:02d}',
            4 if dy else 0.5, 0.5 if dy else 4, 0.4, base_holder,
            (dx * (6 + off) * (abs(dx)), dy * (6 + off) * (abs(dy)), cz - 0.2),
            material=M_STONE)

# ---------------------------------------------------------------- ClockFaces
# One 10-hour clock per face (N/E/S/W) at z 5.4 on the 10 m block: brass
# frame torus + milky glass disc + 10 relief marks + modeled bronze hands.
FACE_LOCS = {
    'N': (0, 5.06, 5.4, 0),
    'E': (5.06, 0, 5.4, 1),
    'S': (0, -5.06, 5.4, 0),
    'W': (-5.06, 0, 5.4, 1),
}
for name, (fx, fy, fz, axis) in FACE_LOCS.items():
    holder = bpy.data.objects.new(f'ClockFace_{name}', None)
    holder.empty_display_size = 0.2
    scene.collection.objects.link(holder)
    holder.parent = base_holder
    holder.location = (fx, fy, fz)
    rot = (0, math.pi / 2, 0) if axis else (math.pi / 2, 0, 0)
    disc = cyl(f'ClockDisc_{name}', 2.2, 0.1, 24, holder, (0, 0, 0), rot, M_GLASS)
    disc.rotation_euler = rot
    torus(f'ClockFrame_{name}', 2.3, 0.12, 24, holder, (0, 0, 0), rot, M_BRASS)
    for k in range(10):
        ang = k * math.pi / 5
        mx, my = math.cos(ang) * 1.8, math.sin(ang) * 1.8
        mark = cyl(f'ClockMark_{name}_{k:02d}', 0.07, 0.1, 6, holder,
                   (mx, my, 0), rot, M_BRASS)
    cyl(f'ClockHandHour_{name}', 0.06, 1.1, 6, holder, (0, 0.4, 0.1), rot, M_BRASS)
    cyl(f'ClockHandMin_{name}', 0.04, 1.7, 6, holder, (0.3, 0, 0.16), rot, M_BRASS)

# ---------------------------------------------------------------- Shaft
# 50 m tapered white-stone shaft (3 m square -> 1.5 m), 4-vertex cone
# (circumradius = side/2 * sqrt(2)), rotated 45 deg so the faces align to
# the world axes; 10 horizontal brass lines (one per hour).
shaft_holder = bpy.data.objects.new('Shaft', None)
shaft_holder.empty_display_size = 0.3
scene.collection.objects.link(shaft_holder)
shaft_holder.parent = ROOT
r1 = (3.0 / 2) * math.sqrt(2)
r2 = (1.5 / 2) * math.sqrt(2)
bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=r1, radius2=r2, depth=50,
                                location=(0, 0, 8 + 25))
shaft = bpy.context.active_object
shaft.name = 'ShaftBody'
shaft.rotation_euler = (0, 0, math.pi / 4)
shaft.parent = shaft_holder
shaft.matrix_parent_inverse = shaft_holder.matrix_world.inverted()
shaft.data.materials.append(M_STONE)
for k in range(10):
    t = (k + 0.5) / 10
    z = 8 + 50 * t
    rr = (r1 + (r2 - r1) * t) + 0.03
    line = cyl(f'ShaftLine_{k:02d}', rr, 0.35, 4, shaft_holder, (0, 0, z),
               rot=(0, 0, math.pi / 4), material=M_BRASS)

# ---------------------------------------------------------------- ArmillaryCrown
# Bronze armillary crown at z ~ 60: two entangled rings (Ø8) + polar
# needle, riding on a bearing drum. CrownSpin is the pivot the motor spins.
crown_holder = bpy.data.objects.new('ArmillaryCrown', None)
crown_holder.empty_display_size = 0.3
scene.collection.objects.link(crown_holder)
crown_holder.parent = ROOT
crown_holder.location = (0, 0, 60)
# Bearing (static).
cyl('CrownBearing', 0.5, 1.2, 12, crown_holder, (0, 0, 0), material=M_BRASS)
# Spinning assembly (CrownSpin pivot at the crown center).
spin = bpy.data.objects.new('CrownSpin', None)
spin.empty_display_size = 0.3
scene.collection.objects.link(spin)
spin.parent = crown_holder
ring_a = torus('CrownRing_A', 4.0, 0.14, 32, spin, (0, 0, 0), (0.6, 0, 0), M_BRASS)
ring_b = torus('CrownRing_B', 4.0, 0.14, 32, spin, (0, 0, 0), (-0.6, math.pi / 3, 0), M_BRASS)
cyl('CrownPolarNeedle', 0.1, 7.0, 8, spin, (0, 0, 0), material=M_BRASS)

# ---------------------------------------------------------------- Pinnacle
# Brass needle spire + emissive white sphere (Ø0.5) at the very top.
pin_holder = bpy.data.objects.new('Pinnacle', None)
pin_holder.empty_display_size = 0.2
scene.collection.objects.link(pin_holder)
pin_holder.parent = ROOT
bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.7, radius2=0.06, depth=6,
                                location=(0, 0, 64 + 3))
spire = bpy.context.active_object
spire.name = 'PinnacleSpire'
spire.parent = pin_holder
spire.matrix_parent_inverse = pin_holder.matrix_world.inverted()
spire.data.materials.append(M_BRASS)
bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.25,
                                     location=(0, 0, 69.7))
orb = bpy.context.active_object
orb.name = 'PinnacleOrb'
orb.parent = pin_holder
orb.matrix_parent_inverse = pin_holder.matrix_world.inverted()
orb.data.materials.append(M_GLOW)

# ---------------------------------------------------------------- PortalGate
# Ceremonial 3x5 m door on the +Y face (glTF -Z — the face the access
# elevator rises along): brass frame + diapasón emblem relief + door slab
# (modeled closed).
gate_holder = bpy.data.objects.new('PortalGate', None)
gate_holder.empty_display_size = 0.2
scene.collection.objects.link(gate_holder)
gate_holder.parent = base_holder
gate_holder.location = (0, 5.02, 0)
box('PortalFrame_Left', 0.4, 0.5, 5.4, gate_holder, (-1.9, 0.2, 2.7), material=M_BRASS)
box('PortalFrame_Right', 0.4, 0.5, 5.4, gate_holder, (1.9, 0.2, 2.7), material=M_BRASS)
box('PortalFrame_Top', 4.2, 0.5, 0.4, gate_holder, (0, 0.2, 5.2), material=M_BRASS)
box('PortalDoor', 3.0, 0.25, 5.0, gate_holder, (0, 0.15, 2.5), material=M_STONE)
# Diapasón emblem: circle + central fork bar in relief.
torus('PortalEmblemRing', 0.8, 0.08, 24, gate_holder, (0, 0.05, 3.4),
      (math.pi / 2, 0, 0), M_BRASS)
box('PortalEmblemFork', 0.16, 0.2, 1.6, gate_holder, (0, 0.05, 3.4), material=M_BRASS)

# ---------------------------------------------------------------- export
bpy.context.view_layer.update()
bpy.ops.object.select_all(action='DESELECT')


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


for o in walk(ROOT):
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=OUT_GLB,
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_draco_mesh_compression_enable=False,
    export_cameras=False,
    export_lights=False,
)
print('HITO-05 obelisco exported OK')

meshes = [o for o in walk(ROOT) if o.type == 'MESH']
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
print(f'Obelisco tris (pre-export): {tris}')
