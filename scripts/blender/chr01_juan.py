"""CHR-01 — Juan, el Afinador (char.juan).

Builds the rigged playable character per docs/blender/personajes/CHR-01-juan.md
and exports public/models/chars/juan.glb (Draco level 7, 12 in-place clips).

Procedural production, same headless route as the E01/E06 kit scripts.
Issue #61 re-author of the mesh section: Juan now reads as a human artisan
(heavy clockmaker technician in a long leather coat), not a robot:
  - tapered limb segments (bicep/forearm bulge, wrist taper, thigh/calf/knee,
    ankle taper) built as multi-ring tubes instead of single cylinders;
  - the long coat is a shaped flared tube with raised collar, front opening
    with 4 hanging panels, extra edge loops for walk deformation;
  - head sculpted from a subdivided icosphere with jaw line, brow ridge, nose
    hint and ear hints; guild cap with short brim and brass emblem;
  - monocular visor (brass ring + amber lens, node VisorMonocle semantics),
    high insulating boots with thick soles and metal toe caps, knuckle
    gloves, 2 belt pouches, cable roll, chest plate with 3 brass buckles.
  - skinning: small attachments stay rigid (100 % one bone); the coat body
    and hanging panels use proximity weights blended across
    Chest/Spine/Hips/UpperLeg_L/R so the hem follows the legs when walking.

  - armature with the exact bone names from the prompt;
  - anchor empties ForkMount / HandL_Grip / HandR_Grip / Head_Top /
    VisorMonocle parented to bones;
  - 12 NLA actions (idle/walk/run/jump/fall/land/absorb/inject/pulse/hurt/
    calibrate/death), all in place (no root motion).

Run:
  Blender -b -P scripts/blender/chr01_juan.py                # build + export
  Blender -b -P scripts/blender/chr01_juan.py -- --silhouette out.png
                                                             # b/w silhouette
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
import os
import sys

import bpy
from mathutils import Vector

FPS = 24
OUT_GLB = out_path('public/models/chars/juan.glb')

# 'left' side of the character sits at world -X (it faces -Y in Blender, so
# the glTF exporter hands it over facing +Z as required by the prompt).
L = -1
R = 1

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SILHOUETTE_OUT = None
if '--silhouette' in argv:
    SILHOUETTE_OUT = argv[argv.index('--silhouette') + 1]

# ---------------------------------------------------------------- clean scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0
scene.render.fps = FPS

# ---------------------------------------------------------------- materials
# Exactly the 4 materials of the CHR-01 brief; the visor lens reuses brass
# (amber-toned metallic reads as the amber lens under flat colors).
# Issue #61 review: the materials must be APPENDED to each part's mesh data —
# storing only the name in a custom prop leaves the exported .glb with zero
# materials, so the engine renders Juan with three.js' default white material
# (the "pale cream coat" observed in-engine). Review-fix: real slots.
def mat(name, hexcol, rough, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return m

M_LEATHER = mat('FUR_Mat_LeatherDark', '#3E2F23', 0.65, 0.0)
M_WOOL = mat('FUR_Mat_WoolCharcoal', '#2A2D31', 0.9, 0.0)
M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
M_SKIN = mat('FUR_Mat_SkinTone', '#C9A182', 0.7, 0.0)

# ---------------------------------------------------------------- mesh parts
# Each entry is (object, rigid_bone_or_None, blend_bones_or_None). After the
# armature exists, all parts are joined into `JuanMesh`:
#   - rigid parts get 100 % of their verts in the bone's vertex group;
#   - blend parts get proximity weights across the listed bones.
PARTS = []


def _register(ob, bone, blend, material):
    ob['fur_mat'] = material.name
    ob.data.materials.append(material)
    PARTS.append((ob, bone, blend))
    return ob


def mesh_from(name, verts, faces, material, bone, blend=None, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    me.update()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    return _register(ob, bone, blend, material)


def box(name, sx, sy, sz, loc, material, bone, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    return _register(ob, bone, None, material)


def cyl(name, r, depth, loc, material, bone, rot=(0, 0, 0), verts=12):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth,
                                        location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    bpy.ops.object.shade_smooth()
    return _register(ob, bone, None, material)


def tube(name, segs, rings, material, bone, blend=None, smooth=True,
         cap_top=False, cap_bottom=False):
    """Elliptical tube from per-ring profiles (z, rx, ry[, xoff, yoff]).

    Multiple rings with varying radii give tapered limbs, flared coats and
    domed caps; smooth shading + extra rings let the coat deform when walking.
    """
    verts = []
    for ring in rings:
        z, rx, ry = ring[0], ring[1], ring[2]
        xo = ring[3] if len(ring) > 3 else 0.0
        yo = ring[4] if len(ring) > 4 else 0.0
        for i in range(segs):
            a = 2 * math.pi * i / segs
            verts.append((xo + rx * math.cos(a), yo + ry * math.sin(a), z))
    faces = []
    nr = len(rings)
    # Issue #61 review: winding flipped (faces pointed INWARD — inside-out
    # mesh). With inward normals the vision outline shell (a BackSide clone
    # grown along normals) rendered the tube's NEAR-side faces on top of the
    # ink fill, so under Visión Esquemática the player read as a white-filled
    # figure instead of an ink silhouette. (up_i, down_i, down_j, up_j) gives
    # outward normals.
    for r in range(nr - 1):
        for i in range(segs):
            j = (i + 1) % segs
            faces.append((r * segs + i, (r + 1) * segs + i,
                          (r + 1) * segs + j, r * segs + j))

    def cap(ring_index, flip):
        base = len(verts)
        ring = rings[ring_index]
        z, rx, ry = ring[0], ring[1], ring[2]
        xo = ring[3] if len(ring) > 3 else 0.0
        yo = ring[4] if len(ring) > 4 else 0.0
        verts.append((xo, yo, z))
        for i in range(segs):
            j = (i + 1) % segs
            faces.append((base, ring_index * segs + (j if flip else i),
                          ring_index * segs + (i if flip else j)))

    # Ring verts run CCW seen from +Z, so (center, i, j) points UP (flip
    # selects the DOWN normal). cap_top therefore uses flip=True.
    if cap_top:
        cap(nr - 1, True)
    if cap_bottom:
        cap(0, False)
    return mesh_from(name, verts, faces, material, bone, blend, smooth)


def grid(name, rows, material, bone, blend=None, smooth=False, close=False):
    """Quad grid from equal-length vertex rows; `close` wraps the last column.

    Rows run top-to-bottom (decreasing z) and front-to-back is -Y for the
    hanging panels: the winding below points the normals outward (-Y).
    """
    ncols = len(rows[0])
    verts = [v for row in rows for v in row]
    faces = []
    for r in range(len(rows) - 1):
        for c in range(ncols - 1):
            faces.append((r * ncols + c, (r + 1) * ncols + c,
                          (r + 1) * ncols + c + 1, r * ncols + c + 1))
        if close:
            faces.append((r * ncols + ncols - 1, (r + 1) * ncols + ncols - 1,
                          (r + 1) * ncols, r * ncols))
    return mesh_from(name, verts, faces, material, bone, blend, smooth)


# Coat skinning blend: the coat body and hanging panels share weights across
# the spine chain and both thighs so the hem follows leg swing (issue #61).
COAT_BLEND = ('Chest', 'Spine', 'Hips', 'UpperLeg_L', 'UpperLeg_R')

# ------------------------------------------------- torso / coat (leather over
# wool), character facing -Y. Landmark heights (8 heads, 1.8 m total):
# hips 0.95, waist 1.15, chest 1.32, shoulders 1.42, chin ~1.52, cap top ~1.86.
# Long coat: flared tube from the shoulders to below the knee, with extra
# rings so it reads as heavy cloth and deforms smoothly when walking.
tube('CoatBody', 40, [
    (1.46, 0.185, 0.115),
    (1.42, 0.200, 0.122),
    (1.36, 0.210, 0.128),
    (1.30, 0.215, 0.132),
    (1.24, 0.208, 0.130),
    (1.20, 0.202, 0.128),
    (1.16, 0.196, 0.126),
    (1.12, 0.206, 0.140),
    (1.08, 0.216, 0.150),
    (1.04, 0.226, 0.159),
    (1.00, 0.236, 0.168),
    (0.96, 0.243, 0.174),
    (0.92, 0.250, 0.180),
    (0.88, 0.256, 0.186),
    (0.84, 0.262, 0.190),
    (0.80, 0.267, 0.195),
    (0.76, 0.271, 0.198),
    (0.68, 0.277, 0.204),
    (0.60, 0.281, 0.208),
    (0.55, 0.283, 0.211),
], M_LEATHER, 'Spine', blend=COAT_BLEND, cap_top=True)

# Front opening: 4 hanging panels flanking a center gap, hanging from the
# chest to the hem with a slight outward flare.
for pi, xc in enumerate((-0.135, -0.055, 0.055, 0.135)):
    rows = []
    for ri in range(16):
        t = ri / 15.0
        z = 1.10 - 0.56 * t
        y = -(0.142 + 0.19 * (1.10 - z))
        hw = 0.030 + 0.012 * t
        rows.append([(xc - hw, y, z), (xc - hw / 3, y, z),
                     (xc + hw / 3, y, z), (xc + hw, y, z),
                     (xc + hw + 0.008 * t, y - 0.004 * t, z)])
    grid(f'CoatPanel_{pi + 1}', rows, M_LEATHER, 'Spine', blend=COAT_BLEND)

# Raised collar (leather, stands above the coat's shoulder line).
tube('Collar', 28, [
    (1.43, 0.185, 0.125),
    (1.50, 0.175, 0.118),
    (1.56, 0.160, 0.110),
    (1.60, 0.150, 0.104),
], M_LEATHER, 'Neck', cap_top=True)

# Wool inner chest visible in the collar opening.
tube('WoolChest', 24, [
    (1.30, 0.180, 0.115),
    (1.38, 0.175, 0.112),
    (1.44, 0.165, 0.108),
    (1.48, 0.150, 0.100),
], M_WOOL, 'Spine', cap_top=True)

# Shoulder seam yoke: leather strip across the top of the shoulders.
grid('CoatYoke', [
    [(x, y, 1.465) for x, y in ((-0.19, 0.02), (-0.10, 0.06), (0.0, 0.07),
                                (0.10, 0.06), (0.19, 0.02))],
    [(x, y, 1.455) for x, y in ((-0.20, -0.06), (-0.10, -0.03), (0.0, -0.02),
                                (0.10, -0.03), (0.20, -0.06))],
], M_LEATHER, 'Chest')

# Chest plate with 3 horizontal brass buckles (leather + brass), curved to
# follow the coat front.
def _plate_y(x):
    return -(0.124 * math.sqrt(max(0.05, 1.0 - (x / 0.225) ** 2)) + 0.02)


plate_rows = []
for z in (1.26, 1.32, 1.38, 1.44):
    plate_rows.append([(x * 0.17, _plate_y(x * 0.17), z)
                       for x in [i / 6.0 - 1.0 for i in range(13)]])
grid('ChestPlate', plate_rows, M_LEATHER, 'Chest')
for i, z in enumerate((1.30, 1.37, 1.44)):
    box(f'Buckle_{i + 1}', 0.26, 0.02, 0.035, (0, -0.155, z), M_BRASS, 'Chest')

# ------------------------------------------------------------- head + cap
# Head sculpted from a subdivided icosphere: jaw taper, brow ridge, nose hint
# and separate ear hints give a readable face silhouette.
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1.0,
                                      location=(0, 0, 0))
head_ob = bpy.context.active_object
head_ob.name = 'Head'
HC = Vector((0.0, 0.005, 1.64))
for v in head_ob.data.vertices:
    d = v.co.normalized()
    x, y, z = d.x, d.y, d.z
    rx, ry, rz = 0.105, 0.118, 0.125
    f = max(0.0, -z)                      # lower half -> jaw taper
    sx = 1.0 - 0.30 * f
    sy = 1.0 - 0.25 * f
    rz_s = rz * (1.0 - 0.08 * f)
    bump = 0.0
    if y < -0.25 and 0.05 < z < 0.42:     # brow ledge
        bump += 0.016 * (1.0 - abs(z - 0.22) / 0.2) * min(1.0, (-y - 0.25) / 0.35)
    if y < -0.45 and abs(x) < 0.32 and -0.4 < z < 0.2:   # nose hint
        bump += 0.036 * (1.0 - abs(x) / 0.32) \
            * max(0.0, 1.0 - abs(z + 0.1) / 0.3) \
            * min(1.0, (-y - 0.45) / 0.3)
    v.co = HC + Vector((x * rx * sx, y * ry * sy - bump, z * rz_s))
for p in head_ob.data.polygons:
    p.use_smooth = True
_register(head_ob, 'Head', None, M_SKIN)

# Ear hints (small leather-dark side plates keep the silhouette angular).
for tag, side in (('L', L), ('R', R)):
    box(f'Ear_{tag}', 0.02, 0.05, 0.055, (side * 0.105, 0.005, 1.66),
        M_SKIN, 'Head')

# Neck
tube('NeckMesh', 20, [
    (1.46, 0.052, 0.052),
    (1.52, 0.056, 0.056),
    (1.55, 0.054, 0.054),
    (1.575, 0.050, 0.050),
], M_SKIN, 'Neck')

# Guild cloth cap: domed crown + short visor + round brass emblem.
tube('CapCrown', 28, [
    (1.705, 0.130, 0.135),
    (1.755, 0.128, 0.130),
    (1.800, 0.118, 0.120),
    (1.835, 0.085, 0.088),
    (1.858, 0.032, 0.038),
], M_WOOL, 'Head', cap_top=True)
cap_rows = []
for iy, yv in enumerate((0.03, -0.04, -0.11, -0.165)):
    z = 1.790 - 0.012 * iy - (0.012 if iy == 3 else 0.0)
    cap_rows.append([(x * 0.11, yv, z) for x in [i / 3.0 - 1.0 for i in range(7)]])
grid('CapVisor', cap_rows, M_WOOL, 'Head')
cyl('CapEmblem', 0.038, 0.015, (0, -0.118, 1.815), M_BRASS, 'Head',
    rot=(1.5708, 0, 0), verts=20)

# ------------------------------------------------- monocular visor (left eye)
# Brass ring + amber lens, hinged; skinned to VisorBone so the `idle` clip
# can tic it and gameplay can flip it (VisorMonocle empty node).
box('VisorHinge', 0.03, 0.04, 0.08, (L * 0.11, -0.06, 1.66), M_BRASS, 'VisorBone')
cyl('VisorRing', 0.055, 0.03, (L * 0.10, -0.10, 1.66), M_BRASS, 'VisorBone',
    rot=(1.5708, 0, 0.35), verts=24)
cyl('VisorLens', 0.045, 0.02, (L * 0.10, -0.115, 1.66), M_BRASS, 'VisorBone',
    rot=(1.5708, 0, 0.35), verts=24)

# ------------------------------------------------------------- arms + gloves
# Tapered sleeve segments with a bicep bulge and elbow/wrist taper.
for tag, side in (('L', L), ('R', R)):
    box(f'ShoulderPad_{tag}', 0.14, 0.24, 0.10, (side * 0.26, 0, 1.44),
        M_LEATHER, f'Shoulder_{tag}')
    tube(f'UpperArm_{tag}', 22, [
        (1.42, 0.056, 0.056, side * 0.33),
        (1.38, 0.058, 0.058, side * 0.33),
        (1.32, 0.061, 0.061, side * 0.33),   # bicep bulge
        (1.26, 0.058, 0.058, side * 0.33),
        (1.19, 0.053, 0.053, side * 0.33),
        (1.13, 0.050, 0.050, side * 0.33),   # elbow
    ], M_WOOL, f'UpperArm_{tag}', cap_top=True)
    tube(f'LowerArm_{tag}', 22, [
        (1.13, 0.051, 0.051, side * 0.33),
        (1.09, 0.053, 0.053, side * 0.33),   # elbow bulge
        (1.02, 0.048, 0.048, side * 0.33),
        (0.95, 0.044, 0.044, side * 0.33),
        (0.90, 0.040, 0.040, side * 0.33),
        (0.855, 0.037, 0.037, side * 0.33),  # wrist taper
    ], M_LEATHER, f'LowerArm_{tag}')
    # Knuckle glove as a shaped mitt + brass reinforcement plates.
    tube(f'Hand_{tag}', 14, [
        (0.845, 0.046, 0.036, side * 0.33),
        (0.815, 0.050, 0.040, side * 0.33),
        (0.785, 0.052, 0.040, side * 0.33),
        (0.755, 0.044, 0.034, side * 0.33),
    ], M_LEATHER, f'Hand_{tag}', cap_top=True, cap_bottom=True)
    for k in range(3):
        box(f'Knuckle_{tag}_{k}', 0.025, 0.02, 0.025,
            (side * (0.31 + 0.025 * k), -0.055, 0.845), M_BRASS, f'Hand_{tag}')

# Right forearm: rigid fork mount (CHR-02 tool mounts here separately)
box('ForkMountPlate', 0.03, 0.12, 0.20, (R * 0.375, -0.02, 1.00), M_BRASS, 'LowerArm_R')
box('ForkMountStrap', 0.02, 0.13, 0.03, (R * 0.365, -0.02, 0.93), M_LEATHER, 'LowerArm_R')
box('ForkMountStrap2', 0.02, 0.13, 0.03, (R * 0.365, -0.02, 1.07), M_LEATHER, 'LowerArm_R')

# ------------------------------------------------- legs + insulating boots
# Wool thigh, leather boot shaft (high cane), thick sole + metal toe cap.
for tag, side in (('L', L), ('R', R)):
    tube(f'UpperLeg_{tag}', 22, [
        (0.95, 0.083, 0.083, side * 0.115),
        (0.88, 0.080, 0.080, side * 0.115),
        (0.80, 0.076, 0.076, side * 0.115),
        (0.72, 0.072, 0.072, side * 0.115),
        (0.62, 0.070, 0.070, side * 0.115),
        (0.52, 0.068, 0.068, side * 0.115),   # knee
    ], M_WOOL, f'UpperLeg_{tag}', cap_top=True)
    tube(f'BootShaft_{tag}', 22, [
        (0.46, 0.072, 0.072, side * 0.115),   # knee bulge / boot top
        (0.36, 0.066, 0.066, side * 0.115),
        (0.26, 0.058, 0.058, side * 0.115),
        (0.16, 0.052, 0.052, side * 0.115),
        (0.10, 0.055, 0.055, side * 0.115),   # ankle above the sole
    ], M_LEATHER, f'LowerLeg_{tag}', cap_top=True)
    box(f'Foot_{tag}', 0.14, 0.28, 0.10, (side * 0.115, -0.05, 0.05),
        M_LEATHER, f'Foot_{tag}')
    box(f'Sole_{tag}', 0.15, 0.29, 0.04, (side * 0.115, -0.05, 0.02),
        M_WOOL, f'Foot_{tag}')
    box(f'ToeCap_{tag}', 0.13, 0.05, 0.06, (side * 0.115, -0.18, 0.07),
        M_BRASS, f'Foot_{tag}')

# ------------------------------------------------- belt pouches + cable roll
tube('Belt', 40, [
    (1.00, 0.254, 0.178),
    (1.035, 0.252, 0.176),
], M_LEATHER, 'Hips')
for i, x in enumerate((L * 0.18, R * 0.20)):
    box(f'BeltPouch_{i + 1}', 0.09, 0.07, 0.11, (x, -0.13, 0.95),
        M_LEATHER, 'Hips')
    box(f'BeltPouchFlap_{i + 1}', 0.095, 0.02, 0.04, (x, -0.155, 0.99),
        M_LEATHER, 'Hips')
cyl('CableRoll', 0.09, 0.16, (0, 0.17, 1.30), M_LEATHER, 'Chest',
    rot=(1.5708, 0, 0), verts=20)

# ------------------------------------------------------------------ armature
ARMATURE_BONES = {
    # name: (head, tail, parent)
    'Hips': ((0, 0, 1.00), (0, 0, 1.16), None),
    'Spine': ((0, 0, 1.16), (0, 0, 1.30), 'Hips'),
    'Chest': ((0, 0, 1.30), (0, 0, 1.46), 'Spine'),
    'Neck': ((0, 0, 1.46), (0, 0, 1.56), 'Chest'),
    'Head': ((0, 0, 1.56), (0, 0, 1.82), 'Neck'),
    'VisorBone': ((L * 0.11, -0.06, 1.62), (L * 0.11, -0.16, 1.66), 'Head'),
}
for tag, side in (('L', L), ('R', R)):
    ARMATURE_BONES[f'Shoulder_{tag}'] = ((side * 0.17, 0, 1.45), (side * 0.30, 0, 1.44), 'Chest')
    ARMATURE_BONES[f'UpperArm_{tag}'] = ((side * 0.33, 0, 1.42), (side * 0.33, 0, 1.12), f'Shoulder_{tag}')
    ARMATURE_BONES[f'LowerArm_{tag}'] = ((side * 0.33, 0, 1.12), (side * 0.33, 0, 0.86), f'UpperArm_{tag}')
    ARMATURE_BONES[f'Hand_{tag}'] = ((side * 0.33, 0, 0.86), (side * 0.33, 0, 0.72), f'LowerArm_{tag}')
    ARMATURE_BONES[f'UpperLeg_{tag}'] = ((side * 0.115, 0, 0.95), (side * 0.115, 0, 0.53), 'Hips')
    ARMATURE_BONES[f'LowerLeg_{tag}'] = ((side * 0.115, 0, 0.53), (side * 0.115, 0, 0.10), f'UpperLeg_{tag}')
    ARMATURE_BONES[f'Foot_{tag}'] = ((side * 0.115, 0, 0.10), (side * 0.115, -0.16, 0.03), f'LowerLeg_{tag}')

arm_data = bpy.data.armatures.new('JuanRig')
arm_ob = bpy.data.objects.new('JuanRig', arm_data)
scene.collection.objects.link(arm_ob)
bpy.context.view_layer.objects.active = arm_ob
bpy.ops.object.mode_set(mode='EDIT')
for name, (head, tail, parent) in ARMATURE_BONES.items():
    b = arm_data.edit_bones.new(name)
    b.head, b.tail = head, tail
    b.roll = 0.0
    if parent:
        b.parent = arm_data.edit_bones[parent]
        # keep bones disconnected so local rotations behave predictably
        b.use_connect = False
bpy.ops.object.mode_set(mode='OBJECT')

for pb in arm_ob.pose.bones:
    pb.rotation_mode = 'XYZ'

# ------------------------------------------------------------------- JuanMesh
# Vertex-group skinning, re-targeted to the new geometry (issue #61):
#   - rigid parts (attachments, visor, extremities): 100 % to one bone;
#   - blend parts (coat body/panels): proximity weights over COAT_BLEND with
#     inverse-square falloff, normalized over the 3 closest bones, so every
#     vertex is weighted and the hem follows the legs.
def _seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (p - (a + ab * t)).length


blend_segs = {}
for bn in COAT_BLEND:
    eb = arm_data.bones[bn]
    blend_segs[bn] = (Vector(eb.head_local), Vector(eb.tail_local))

for ob, bone, blend in PARTS:
    if blend:
        for bn in blend:
            if ob.vertex_groups.get(bn) is None:
                ob.vertex_groups.new(name=bn)
        for v in ob.data.vertices:
            co = v.co  # parts are at identity transform -> armature space
            ws = {bn: 1.0 / (_seg_dist(co, h, t) + 0.03) ** 2
                  for bn, (h, t) in blend_segs.items()}
            top = sorted(ws.items(), key=lambda kv: -kv[1])[:3]
            total = sum(w for _, w in top)
            for bn, w in top:
                ob.vertex_groups[bn].add([v.index], w / total, 'ADD')
    else:
        vg = ob.vertex_groups.get(bone) or ob.vertex_groups.new(name=bone)
        vg.add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE')

bpy.ops.object.select_all(action='DESELECT')
for ob, _, _ in PARTS:
    ob.select_set(True)
bpy.context.view_layer.objects.active = PARTS[0][0]
bpy.ops.object.join()
mesh = bpy.context.active_object
mesh.name = 'JuanMesh'
mesh.parent = arm_ob
mod = mesh.modifiers.new('Armature', 'ARMATURE')
mod.object = arm_ob

# ----------------------------------------------------------------- anchors
def anchor(name, bone, loc, rot=(0, 0, 0)):
    """Anchor empty at an ARMATURE-space `loc`, bone-parented to `bone`.

    `loc`/`rot` are given in armature space (same coordinates as the mesh
    parts above). Bone parenting keeps the world placement (ops route with
    keep_transform) so the glTF export writes a correct bone-relative
    transform — a manual `parent_type='BONE'` + raw `location` would
    reinterpret the armature-space loc as bone-local and land ~1 m off.
    """
    from mathutils import Euler, Matrix

    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.04
    e.empty_display_type = 'PLAIN_AXES'
    scene.collection.objects.link(e)
    e.parent = arm_ob
    e.parent_type = 'BONE'
    e.parent_bone = bone
    bpy.context.view_layer.update()
    # With an identity basis the empty sits at the bone origin; solve the
    # parent inverse so the world placement is exactly `loc`/`rot` in
    # ARMATURE space (same coordinates as the mesh parts above).
    bone_world = e.matrix_world.copy()
    desired = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4()
    e.matrix_parent_inverse = bone_world.inverted() @ desired
    bpy.context.view_layer.update()
    return e

anchor('ForkMount', 'LowerArm_R', (R * 0.40, -0.02, 1.00), rot=(0, 0, -1.5708))  # local +Y out
anchor('HandL_Grip', 'Hand_L', (L * 0.33, -0.06, 0.76))
anchor('HandR_Grip', 'Hand_R', (R * 0.33, -0.06, 0.76))
anchor('Head_Top', 'Head', (0, 0, 1.86))
anchor('VisorMonocle', 'VisorBone', (L * 0.10, -0.12, 1.66))

# --------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_CHR_01_Juan', None)
root.empty_display_size = 0.1
scene.collection.objects.link(root)
arm_ob.parent = root
mesh.parent = root
mesh.matrix_parent_inverse = arm_ob.matrix_world.inverted()

# --------------------------------------------------------------- animations
# Every clip is a full-pose keyframe table {frame: {bone: (rx, ry, rz)}};
# bones absent from a table key to rest (0,0,0). In place: Hips only bobs
# vertically, never translates horizontally (no root motion).
A = arm_ob

def key_pose(action_name, tables, frames):
    """Keyframe `tables` (list of {frame: pose}) into action `action_name`."""
    act = bpy.data.actions.new(action_name)
    act.use_fake_user = True
    A.animation_data_create()
    A.animation_data.action = act
    # Union of the POSE BONE names across all tables (the tables themselves
    # are keyed by frame NUMBER — deriving bones from tables[0].keys() would
    # yield frame indices and key identity rotations, the defect shipped in
    # the original E07d export, fixed here and re-exported during issue #10).
    # Issue #61: widened to EVERY bone of the armature so all 20 bones carry
    # rotation channels in all 12 clips; bones absent from a table key
    # identity rotations (same visual result, complete fcurves).
    all_bones = sorted(pb.name for pb in A.pose.bones)
    for frame in frames:
        scene.frame_set(frame)
        pose = None
        for t in tables:
            if frame in t:
                pose = t[frame]
        if pose is None:
            continue
        for b in all_bones:
            pb = A.pose.bones[b]
            rx, ry, rz = pose.get(b, (0, 0, 0))
            pb.rotation_euler = (rx, ry, rz)
            pb.keyframe_insert('rotation_euler', frame=frame)
        # vertical bob only (in place)
        dy, dz = pose.get('__loc__', (0, 0))
        pb = A.pose.bones['Hips']
        pb.location = (0, dy, dz)
        pb.keyframe_insert('location', frame=frame)
    return act

def loop(name, poses, dur_s):
    """poses: list of keyframe poses evenly spread over the loop; the final
    frame repeats the first pose for a seamless wrap.
    Issue #54 defect note: the original implementation keyed pose `i` at
    frame `i`, collapsing every loop clip to a handful of frames (fall came
    out as a 0.04 s static T-pose that played for the whole dead window)."""
    n = max(2, round(dur_s * FPS))
    frames = list(range(n + 1))
    # Pose `i` lands at frame i·n/|poses|; the last pose slot wraps to the
    # first pose so frame n closes the cycle (the caller's pose list does not
    # need to end with a duplicate).
    tables = [{round(i * n / len(poses)): p} for i, p in enumerate(poses)]
    tables.append({n: poses[0]})
    return key_pose(name, tables, frames)

zero = {}

# idle 4 s: heavy breathing, weight shift, visor tic
idle_sw = {'Chest': (0.02, 0, 0), 'Spine': (0.015, 0, 0), 'Head': (-0.02, 0, 0),
           'UpperArm_L': (0, 0, 0.05), 'UpperArm_R': (0, 0, -0.05),
           'VisorBone': (0.25, 0, 0), '__loc__': (0, 0.0)}
idle_sw2 = {'Chest': (-0.02, 0.02, 0), 'Spine': (-0.015, 0, 0), 'Head': (0.02, 0.02, 0),
            'UpperArm_L': (0, 0, -0.05), 'UpperArm_R': (0, 0, 0.05),
            'VisorBone': (-0.15, 0, 0), '__loc__': (0, -0.012)}
loop('idle', [zero, idle_sw, zero, idle_sw2], 4.0)

# walk 1.2 s: measured work gait
swing_w = 0.45
walk1 = {'UpperLeg_L': (swing_w, 0, 0), 'UpperLeg_R': (-swing_w, 0, 0),
         'LowerLeg_L': (0, 0, 0), 'LowerLeg_R': (0.5, 0, 0),
         'Foot_L': (-0.15, 0, 0), 'Foot_R': (0.15, 0, 0),
         'UpperArm_L': (-0.3, 0, 0), 'UpperArm_R': (0.3, 0, 0),
         'Spine': (0.05, 0, 0.04), '__loc__': (0, -0.02)}
walk2 = {'UpperLeg_L': (-swing_w, 0, 0), 'UpperLeg_R': (swing_w, 0, 0),
         'LowerLeg_L': (0.5, 0, 0), 'LowerLeg_R': (0, 0, 0),
         'Foot_L': (0.15, 0, 0), 'Foot_R': (-0.15, 0, 0),
         'UpperArm_L': (0.3, 0, 0), 'UpperArm_R': (-0.3, 0, 0),
         'Spine': (0.05, 0, -0.04), '__loc__': (0, 0.01)}
mid = {'__loc__': (0, 0.03)}
loop('walk', [walk1, mid, walk2, mid], 1.2)

# run 0.7 s: heavy trot, forward lean, coat wind
swing_r = 0.85
run1 = {'Spine': (0.18, 0, 0.06), 'Chest': (0.08, 0, 0),
        'UpperLeg_L': (swing_r, 0, 0), 'UpperLeg_R': (-swing_r, 0, 0),
        'LowerLeg_L': (0.2, 0, 0), 'LowerLeg_R': (1.0, 0, 0),
        'Foot_L': (-0.2, 0, 0), 'Foot_R': (0.2, 0, 0),
        'UpperArm_L': (-0.9, 0, 0), 'UpperArm_R': (0.9, 0, 0),
        'LowerArm_L': (-0.5, 0, 0), 'LowerArm_R': (-0.5, 0, 0), '__loc__': (0, -0.03)}
run2 = dict(run1)
run2['UpperLeg_L'] = (-swing_r, 0, 0)
run2['UpperLeg_R'] = (swing_r, 0, 0)
run2['LowerLeg_L'] = (1.0, 0, 0)
run2['LowerLeg_R'] = (0.2, 0, 0)
run2['UpperArm_L'] = (0.9, 0, 0)
run2['UpperArm_R'] = (-0.9, 0, 0)
loop('run', [run1, run2], 0.7)

# jump 0.5 s: crouch -> impulse (one shot, in place)
jump_tables = [
    {0: {'Spine': (0.25, 0, 0), 'Chest': (0.1, 0, 0),
         'UpperLeg_L': (0.7, 0, 0), 'UpperLeg_R': (0.7, 0, 0),
         'LowerLeg_L': (0.9, 0, 0), 'LowerLeg_R': (0.9, 0, 0),
         '__loc__': (0, -0.22)}},
    {6: {'Spine': (-0.05, 0, 0), 'Chest': (0, 0, 0),
         'UpperArm_L': (0, 0, 0.6), 'UpperArm_R': (0, 0, -0.6),
         'UpperLeg_L': (0.05, 0, 0), 'UpperLeg_R': (0.05, 0, 0),
         'Foot_L': (0.4, 0, 0), 'Foot_R': (0.4, 0, 0), '__loc__': (0, 0.08)}},
    {12: zero},
]
key_pose('jump', jump_tables, range(13))

# fall 1 s: arms pressed by airflow, loop
fall_a = {'UpperArm_L': (0, 0, 1.5), 'UpperArm_R': (0, 0, -1.5),
          'LowerArm_L': (-0.2, 0, 0), 'LowerArm_R': (-0.2, 0, 0),
          'UpperLeg_L': (-0.15, 0, 0), 'UpperLeg_R': (0.25, 0, 0),
          'Spine': (-0.08, 0, 0), '__loc__': (0, 0)}
fall_b = dict(fall_a)
fall_b['UpperLeg_L'] = (0.25, 0, 0)
fall_b['UpperLeg_R'] = (-0.15, 0, 0)
loop('fall', [fall_a, fall_b], 1.0)

# land 0.4 s: bent-knee reception (one shot)
land_tables = [
    {0: {'Spine': (0.3, 0, 0), 'UpperLeg_L': (0.8, 0, 0), 'UpperLeg_R': (0.8, 0, 0),
         'LowerLeg_L': (1.0, 0, 0), 'LowerLeg_R': (1.0, 0, 0),
         'UpperArm_L': (0, 0, 0.5), 'UpperArm_R': (0, 0, -0.5), '__loc__': (0, -0.30)}},
    {4: {'Spine': (0.15, 0, 0), 'UpperLeg_L': (0.4, 0, 0), 'UpperLeg_R': (0.4, 0, 0),
         'LowerLeg_L': (0.5, 0, 0), 'LowerLeg_R': (0.5, 0, 0), '__loc__': (0, -0.15)}},
    {10: zero},
]
key_pose('land', land_tables, range(11))

# absorb 1 s: right arm forward, open palm, listening posture (loop)
absorb_a = {'UpperArm_R': (-1.35, 0, -0.15), 'LowerArm_R': (-0.15, 0, 0),
            'Hand_R': (0, 0, 0.2), 'Chest': (0.06, -0.08, 0), 'Head': (0.05, -0.10, 0),
            'VisorBone': (0.5, 0, 0), '__loc__': (0, 0)}
absorb_b = dict(absorb_a)
absorb_b['Chest'] = (0.02, -0.05, 0)
absorb_b['Head'] = (0.02, -0.06, 0)
loop('absorb', [absorb_a, absorb_b], 1.0)

# inject 0.4 s: right palm thrust (one shot)
inject_tables = [
    {0: {'UpperArm_R': (-0.5, 0, -0.1), 'LowerArm_R': (-1.2, 0, 0), '__loc__': (0, 0)}},
    {5: {'UpperArm_R': (-1.5, 0, 0), 'LowerArm_R': (0, 0, 0),
         'Chest': (0, -0.15, 0), 'Spine': (0, -0.1, 0), '__loc__': (0, 0)}},
    {10: {'UpperArm_R': (-1.4, 0, 0), 'LowerArm_R': (0, 0, 0),
          'Chest': (0, -0.12, 0), '__loc__': (0, 0)}},
]
key_pose('inject', inject_tables, range(11))

# pulse 0.8 s: open arms with torso contraction (one shot)
pulse_tables = [
    {0: {'UpperArm_L': (0, 0, 0.3), 'UpperArm_R': (0, 0, -0.3),
         'LowerArm_L': (-0.8, 0, 0), 'LowerArm_R': (-0.8, 0, 0),
         'Chest': (0.1, 0.1, 0), '__loc__': (0, 0)}},
    {10: {'UpperArm_L': (0, 0, 1.2), 'UpperArm_R': (0, 0, -1.2),
          'LowerArm_L': (-0.1, 0, 0), 'LowerArm_R': (-0.1, 0, 0),
          'Chest': (-0.08, -0.05, 0), 'Spine': (-0.05, 0, 0), '__loc__': (0, 0.02)}},
    {19: zero},
]
key_pose('pulse', pulse_tables, range(20))

# hurt 0.5 s: recoil with left-arm guard (one shot)
hurt_tables = [
    {0: {'Spine': (-0.2, 0.15, 0), 'Head': (-0.15, 0.1, 0),
         'UpperArm_L': (-0.9, 0, 0.4), 'LowerArm_L': (-1.5, 0, 0), '__loc__': (0, 0)}},
    {6: {'Spine': (-0.1, 0.08, 0), 'UpperArm_L': (-0.5, 0, 0.3),
         'LowerArm_L': (-1.2, 0, 0), '__loc__': (0, 0)}},
    {12: zero},
]
key_pose('hurt', hurt_tables, range(13))

# calibrate 2 s: leans the Diapason onto a pedestal (one shot)
cal_tables = [
    {0: zero},
    {14: {'UpperArm_R': (-1.1, 0, 0), 'LowerArm_R': (-0.9, 0, 0),
          'Spine': (0.12, -0.08, 0), '__loc__': (0, 0)}},
    {34: {'UpperArm_R': (-1.25, 0, 0), 'LowerArm_R': (-0.3, 0, 0),
          'Spine': (0.18, -0.10, 0), '__loc__': (0, -0.04)}},
    {44: {'UpperArm_R': (-0.6, 0, 0), 'LowerArm_R': (-0.6, 0, 0), '__loc__': (0, 0)}},
    {48: zero},
]
key_pose('calibrate', cal_tables, range(49))

# death 1.5 s: harmonic collapse to the knees (one shot; ends in rest pose)
death_tables = [
    {0: zero},
    {12: {'Spine': (0.25, 0, 0), 'Head': (0.2, 0, 0),
          'UpperLeg_L': (0.9, 0, 0), 'UpperLeg_R': (0.9, 0, 0),
          'LowerLeg_L': (1.3, 0, 0), 'LowerLeg_R': (1.3, 0, 0),
          'UpperArm_L': (0, 0, 0.8), 'UpperArm_R': (0, 0, -0.8), '__loc__': (0, -0.35)}},
    {24: {'Spine': (0.45, 0, 0), 'Head': (0.35, 0, 0),
          'UpperLeg_L': (1.3, 0, 0), 'UpperLeg_R': (1.3, 0, 0),
          'LowerLeg_L': (1.6, 0, 0), 'LowerLeg_R': (1.6, 0, 0),
          'UpperArm_L': (0, 0, 0.2), 'UpperArm_R': (0, 0, -0.2), '__loc__': (0, -0.55)}},
    {30: {'Spine': (0.5, 0.1, 0), 'Head': (0.5, 0.15, 0),
          'UpperArm_L': (-0.4, 0, 0.5), 'UpperArm_R': (-0.4, 0, -0.5),
          'LowerArm_L': (-0.8, 0, 0), 'LowerArm_R': (-0.8, 0, 0), '__loc__': (0, -0.6)}},
    {36: zero},
]
key_pose('death', death_tables, range(37))

A.animation_data.action = None

# ------------------------------------------------------------------- export
bpy.ops.object.select_all(action='DESELECT')

def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)

for o in walk(root):
    o.select_set(True)

if SILHOUETTE_OUT:
    # b/w silhouette gate (CHR-01 acceptance 1): workbench, flat black
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'FLAT'
    scene.display.shading.color_type = 'SINGLE'
    scene.display.shading.single_color = (0, 0, 0)
    scene.display.shading.background_type = 'WORLD'
    scene.render.film_transparent = False
    scene.render.resolution_x = 640
    scene.render.resolution_y = 960
    scene.render.filepath = SILHOUETTE_OUT
    scene.world = bpy.data.worlds.new('SilWhite')
    scene.world.color = (1, 1, 1)
    # camera framing the full figure from a front-quarter view
    cam_data = bpy.data.cameras.new('SilCam')
    cam = bpy.data.objects.new('SilCam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (2.0, -3.0, 1.0)
    cam_data.lens = 40
    target = bpy.data.objects.new('SilTarget', None)
    target.location = (0, 0, 0.95)
    scene.collection.objects.link(target)
    con = cam.constraints.new(type='TRACK_TO')
    con.target = target
    scene.camera = cam
    bpy.ops.render.render(write_still=True)
    print(f'silhouette rendered to {SILHOUETTE_OUT}')
elif os.environ.get('FUR_JUAN_NO_EXPORT') != '1':
    # chr01_juan_retarget.py (issue #58) execs this file to rebuild the Juan
    # scene in-process and swaps the locomotion actions before exporting
    # itself; the guard skips THIS script's export so only one .glb is written
    # per run. Default behaviour (no env var) is unchanged.
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=7,
        export_cameras=False,
        export_lights=False,
        export_animation_mode='ACTIONS',
    )
    print('CHR-01 exported OK')

# report tri count of the source mesh
tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
print(f'JuanMesh tris (pre-export): {tris}')
