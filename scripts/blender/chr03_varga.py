"""CHR-03 — Dr. Varga (char.varga).

Builds the rigged NPC per docs/blender/personajes/CHR-03-varga.md and exports
public/models/chars/varga.glb (Draco level 7, 5 in-place clips). Same
procedural headless route as chr01_juan.py, simpler: present-but-not-fought
NPC, so the rig is the minimal standard set from the prompt (no tool bones)
and only the 5 prompt clips are authored.

Identity reads (acceptance 1): the RIGHT arm is a brass/copper prosthetic —
rigid jointed tube segments, articulated fingers (ProstheticFingers bone
group) and a live pressure-gauge dial on the forearm. Over it: long grey lab
coat (open front, rust-stained bands using the copper material per the
prompt's ≤4 material rule), wild grey hair + messy beard, adjustable goggles
parked on the forehead (node GogglesUp), 3 seal rings on the left hand, and
the SpineTube copper hose running from the nape to a small boiler backpack
(catenary curve).

Run:
  Blender -b -P scripts/blender/chr03_varga.py                # build + export
  Blender -b -P scripts/blender/chr03_varga.py -- --silhouette out.png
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
OUT_GLB = out_path('public/models/chars/varga.glb')

# 'left' side of the character sits at world -X (faces -Y in Blender, so the
# glTF exporter hands it over facing +Z). The PROSTHETIC is the right arm.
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
# Exactly the 4 materials of the CHR-03 brief. The coat's rust stains use
# FUR_Mat_CopperWire (#8A5A32 — the prompt's stain tone #7A4A32 is close and
# the ≤4-material cap wins).
def mat(name, hexcol, rough, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return m

M_COAT = mat('FUR_Mat_LabCoat', '#5A5D60', 0.9, 0.0)
M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
M_COPPER = mat('FUR_Mat_CopperWire', '#8A5A32', 0.6, 0.8)
M_SKIN = mat('FUR_Mat_SkinTone', '#C9A182', 0.7, 0.0)

# ---------------------------------------------------------------- mesh parts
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
    """Elliptical tube from per-ring profiles (z, rx, ry[, xoff, yoff])."""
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

    if cap_top:
        cap(nr - 1, True)
    if cap_bottom:
        cap(0, False)
    return mesh_from(name, verts, faces, material, bone, blend, smooth)


def grid(name, rows, material, bone, blend=None, smooth=False, close=False):
    """Quad grid from equal-length vertex rows (front faces point -Y)."""
    ncols = len(rows[0])
    verts = [v for row in rows for v in row]
    faces = []
    for r in range(len(rows) - 1):
        for c in range(ncols - 1):
            faces.append((r * ncols + c, (r + 1) * ncols + c,
                          (r + 1) * ncols + c + 1, r * ncols + c + 1))
        if close:
            faces.append((r * ncols + ncols - 1, (r + 1) * ncols + ncols - 1,
                          r * ncols, r * ncols + ncols))
    return mesh_from(name, verts, faces, material, bone, blend, smooth)


# Coat skinning blend: coat body/panels follow spine + thighs (chr01 route).
COAT_BLEND = ('Chest', 'Spine', 'Hips', 'UpperLeg_L', 'UpperLeg_R')

# Character facing -Y. Heights (1.75 m, 8 heads): hips 0.92, waist 1.10,
# chest 1.26, shoulders 1.38, chin ~1.47, hair top ~1.72.
tube('CoatBody', 32, [
    (1.40, 0.175, 0.112),
    (1.36, 0.190, 0.120),
    (1.30, 0.200, 0.126),
    (1.24, 0.205, 0.130),
    (1.18, 0.198, 0.126),
    (1.12, 0.196, 0.124),
    (1.06, 0.206, 0.136),
    (1.00, 0.218, 0.148),
    (0.94, 0.228, 0.158),
    (0.88, 0.238, 0.168),
    (0.82, 0.246, 0.176),
    (0.74, 0.252, 0.182),
    (0.66, 0.256, 0.186),
    (0.58, 0.258, 0.188),
], M_COAT, 'Spine', blend=COAT_BLEND, cap_top=True)

# Front opening: 3 hanging panels flanking a center gap (chest → hem).
for pi, xc in enumerate((-0.125, -0.05, 0.06)):
    rows = []
    for ri in range(14):
        t = ri / 13.0
        z = 1.06 - 0.50 * t
        y = -(0.130 + 0.17 * (1.06 - z))
        hw = 0.028 + 0.011 * t
        rows.append([(xc - hw, y, z), (xc - hw / 3, y, z),
                     (xc + hw / 3, y, z), (xc + hw, y, z)])
    grid(f'CoatPanel_{pi + 1}', rows, M_COAT, 'Spine', blend=COAT_BLEND)

# Rust/charcoal stain bands over the coat hem + shoulder (CopperWire tone).
grid('CoatStain_Hem', [
    [(x, -(0.185 + 0.004 * abs(x)), z) for x in (-0.20, -0.10, 0.0, 0.10, 0.20)]
    for z in (0.78, 0.74, 0.70)
], M_COPPER, 'Spine', blend=COAT_BLEND)
grid('CoatStain_Shoulder', [
    [(x, -(0.205 + 0.006 * abs(x)), z) for x in (-0.17, -0.08, 0.02, 0.12)]
    for z in (1.32, 1.28)
], M_COPPER, 'Chest')

# Wool inner chest + raised collar visible in the open front.
tube('WoolChest', 20, [
    (1.24, 0.172, 0.112),
    (1.32, 0.166, 0.108),
    (1.38, 0.155, 0.102),
    (1.42, 0.140, 0.094),
], M_COAT, 'Spine', cap_top=True)
tube('Collar', 24, [
    (1.37, 0.175, 0.118),
    (1.43, 0.165, 0.112),
    (1.49, 0.150, 0.102),
], M_COAT, 'Neck', cap_top=True)

# ------------------------------------------------------------- head + face
# Head from a subdivided icosphere: sunken cheeks, brow ridge, nose hint,
# deep eye sockets (ojeras) — febrile intensity.
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1.0,
                                      location=(0, 0, 0))
head_ob = bpy.context.active_object
head_ob.name = 'Head'
HC = Vector((0.0, 0.005, 1.56))
for v in head_ob.data.vertices:
    d = v.co.normalized()
    x, y, z = d.x, d.y, d.z
    rx, ry, rz = 0.098, 0.110, 0.116
    f = max(0.0, -z)
    sx = 1.0 - 0.30 * f
    sy = 1.0 - 0.25 * f
    # sunken cheeks: pinch the sides at cheek height
    if 0.0 < z < 0.25 and abs(x) > 0.55:
        sx *= 0.88
    bump = 0.0
    if y < -0.25 and 0.05 < z < 0.42:     # brow ledge
        bump += 0.014 * (1.0 - abs(z - 0.22) / 0.2) * min(1.0, (-y - 0.25) / 0.35)
    if y < -0.45 and abs(x) < 0.32 and -0.4 < z < 0.2:   # nose hint
        bump += 0.034 * (1.0 - abs(x) / 0.32) \
            * max(0.0, 1.0 - abs(z + 0.1) / 0.3) \
            * min(1.0, (-y - 0.45) / 0.3)
    v.co = HC + Vector((x * rx * sx, y * ry * sy - bump, z * rz))
for p in head_ob.data.polygons:
    p.use_smooth = True
_register(head_ob, 'Head', None, M_SKIN)

# Neck
tube('NeckMesh', 16, [
    (1.38, 0.048, 0.048),
    (1.44, 0.052, 0.052),
    (1.475, 0.050, 0.050),
], M_SKIN, 'Neck')

# Wild grey hair: chaotic spikes (cones) around the scalp + a loose mane.
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1.0,
                                      location=(0, 0, 0))
hair_ob = bpy.context.active_object
hair_ob.name = 'Hair'
for v in hair_ob.data.vertices:
    d = v.co.normalized()
    v.co = HC + Vector((d.x * 0.105, d.y * 0.108, d.z * 0.095 + 0.02))
for p in hair_ob.data.polygons:
    p.use_smooth = True
_register(hair_ob, 'Head', None, M_COAT)
for i in range(10):
    a = 2 * math.pi * i / 10
    hx = 0.075 * math.cos(a)
    hy = 0.078 * math.sin(a)
    bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.02, depth=0.09,
                                    location=(hx, hy, 1.66),
                                    rotation=(0.3 * math.sin(a * 3), 0.3 * math.cos(a * 2), a))
    ob = bpy.context.active_object
    ob.name = f'HairTuft_{i + 1}'
    bpy.ops.object.shade_smooth()
    _register(ob, 'Head', None, M_COAT)

# Messy beard: a rough curved plate under the chin + tufts.
grid('Beard', [
    [(x * 0.09, -(0.088 - 0.02 * abs(x)), 1.45 - 0.045 * abs(x) + dz)
     for x in (-1.0, -0.5, 0.0, 0.5, 1.0)]
    for dz in (0.0, -0.05, -0.10)
], M_COAT, 'Head')
for i in range(5):
    a = -0.9 + 0.45 * i
    bpy.ops.mesh.primitive_cone_add(vertices=5, radius1=0.014, depth=0.06,
                                    location=(0.055 * math.sin(a), -0.085, 1.42),
                                    rotation=(0.7, 0, a))
    ob = bpy.context.active_object
    ob.name = f'BeardTuft_{i + 1}'
    _register(ob, 'Head', None, M_COAT)

# Goggles parked on the forehead (node GogglesUp): band + two lens rings.
torus_band = tube('GoggleBand', 20, [
    (1.615, 0.100, 0.102),
    (1.625, 0.098, 0.100),
], M_COPPER, 'Head')
for tag, side in (('L', L), ('R', R)):
    cyl(f'GoggleRim_{tag}', 0.032, 0.02, (side * 0.045, -0.095, 1.615),
        M_BRASS, 'Head', rot=(1.5708, 0, 0), verts=16)
    cyl(f'GoggleLens_{tag}', 0.024, 0.012, (side * 0.045, -0.102, 1.615),
        M_BRASS, 'Head', rot=(1.5708, 0, 0), verts=16)

# ------------------------------------------- boiler backpack + SpineTube
# Small boiler backpack between the shoulder blades.
box('BoilerTank', 0.16, 0.11, 0.24, (0, 0.19, 1.22), M_BRASS, 'Chest')
cyl('BoilerCap', 0.05, 0.03, (0, 0.19, 1.36), M_COPPER, 'Chest',
    rot=(1.5708, 0, 0), verts=12)
for i, x in enumerate((-0.05, 0.05)):
    box(f'BoilerStrap_{i + 1}', 0.03, 0.20, 0.03, (x, 0.12, 1.30), M_COAT, 'Chest')
# Live pressure gauge on the tank.
cyl('BoilerGauge', 0.035, 0.02, (0, 0.135, 1.26), M_BRASS, 'Chest',
    rot=(1.5708, 0, 0), verts=16)

# SpineTube: catenary copper hose from the nape to the tank top.
cat_rows = []
for i in range(9):
    t = i / 8.0
    z = 1.46 - 0.20 * t
    y = 0.05 + 0.16 * math.sin(math.pi * t)   # catenary sag behind the back
    r = 0.016
    cat_rows.append([(x, y, z) for x in (r * c / 2.0 for c in range(-2, 3))])
catenary_pts = []
NSEG = 9
for i in range(NSEG):
    t = i / (NSEG - 1.0)
    z = 1.48 - 0.24 * t
    y = 0.06 + 0.15 * math.sin(math.pi * t)
    catenary_pts.append((0.0, y, z))
verts = []
for (cx, cy, cz) in catenary_pts:
    for i in range(8):
        a = 2 * math.pi * i / 8
        verts.append((cx + 0.016 * math.cos(a), cy + 0.016 * math.sin(a), cz))
faces = []
for r in range(NSEG - 1):
    for i in range(8):
        j = (i + 1) % 8
        faces.append((r * 8 + i, (r + 1) * 8 + i, (r + 1) * 8 + j, r * 8 + j))
tube_hose = mesh_from('SpineTube', verts, faces, M_COPPER, 'Neck', smooth=True)
tube_hose['fur_mat'] = M_COPPER.name

# ------------------------------------------------- arms (left flesh / right
# PROSTHETIC). Sleeve on the left; exposed brass/copper segments on the right
# with visible joints — the identity read.
for tag, side in (('L', L), ('R', R)):
    box(f'ShoulderPad_{tag}', 0.13, 0.22, 0.09, (side * 0.24, 0, 1.36),
        M_COAT, f'Shoulder_{tag}')
    if tag == 'L':
        tube(f'UpperArm_{tag}', 16, [
            (1.34, 0.052, 0.052, side * 0.31),
            (1.28, 0.055, 0.055, side * 0.31),
            (1.20, 0.052, 0.052, side * 0.31),
            (1.10, 0.046, 0.046, side * 0.31),
        ], M_COAT, f'UpperArm_{tag}', cap_top=True)
        tube(f'LowerArm_{tag}', 16, [
            (1.10, 0.047, 0.047, side * 0.31),
            (1.02, 0.044, 0.044, side * 0.31),
            (0.94, 0.040, 0.040, side * 0.31),
            (0.88, 0.036, 0.036, side * 0.31),
        ], M_COAT, f'LowerArm_{tag}')
        # Flesh hand with the 3 seal rings (left hand only).
        tube(f'Hand_{tag}', 12, [
            (0.875, 0.042, 0.034, side * 0.31),
            (0.845, 0.046, 0.038, side * 0.31),
            (0.815, 0.048, 0.038, side * 0.31),
            (0.785, 0.040, 0.032, side * 0.31),
        ], M_SKIN, f'Hand_{tag}', cap_top=True, cap_bottom=True)
        for k, z in enumerate((0.865, 0.845, 0.825)):
            # seal ring: short brass band around the finger (two rings + wall)
            ring_rows = [(z + 0.012, 0.049, 0.056), (z - 0.012, 0.049, 0.056)]
            ring_v = []
            for (rz, rrx, rry) in ring_rows:
                for i in range(10):
                    a = 2 * math.pi * i / 10
                    ring_v.append((side * 0.31 + rrx * math.cos(a),
                                   rry * math.sin(a), rz))
            ring_faces = []
            for i in range(10):
                j = (i + 1) % 10
                ring_faces.append((i, 10 + i, 10 + j, j))
            mesh_from(f'SealRing_{k + 1}', ring_v, ring_faces, M_BRASS,
                      f'Hand_{tag}', smooth=True)
    else:
        # PROSTHETIC right arm: tapered brass segments + visible joint spheres.
        tube(f'UpperArm_{tag}', 16, [
            (1.34, 0.056, 0.056, side * 0.31),
            (1.28, 0.052, 0.052, side * 0.31),
            (1.20, 0.048, 0.048, side * 0.31),
            (1.10, 0.044, 0.044, side * 0.31),
        ], M_BRASS, f'UpperArm_{tag}', cap_top=True)
        cyl(f'ElbowJoint', 0.05, 0.05, (side * 0.31, 0, 1.10), M_COPPER,
            f'LowerArm_{tag}', rot=(1.5708, 0, 0), verts=14)
        tube(f'LowerArm_{tag}', 16, [
            (1.10, 0.046, 0.046, side * 0.31),
            (1.00, 0.044, 0.044, side * 0.31),
            (0.92, 0.042, 0.042, side * 0.31),
            (0.86, 0.040, 0.040, side * 0.31),
        ], M_BRASS, f'LowerArm_{tag}')
        # Pressure gauge incrustado in the forearm (live needle: separate
        # thin cylinder child, animated by the `work`/`idle` clips via bone).
        cyl('ForearmGauge', 0.034, 0.018, (side * 0.345, -0.02, 0.99),
            M_COPPER, f'LowerArm_{tag}', rot=(0, 1.5708, 0), verts=16)
        cyl('GaugeNeedle', 0.004, 0.03, (side * 0.358, -0.02, 0.99),
            M_BRASS, 'ProstheticFingers', rot=(0, 1.5708, 0), verts=6)
        # Articulated brass hand + finger group (ProstheticFingers bone).
        tube(f'Hand_{tag}', 12, [
            (0.875, 0.044, 0.036, side * 0.31),
            (0.845, 0.048, 0.040, side * 0.31),
            (0.815, 0.050, 0.040, side * 0.31),
            (0.785, 0.042, 0.034, side * 0.31),
        ], M_BRASS, f'Hand_{tag}', cap_top=True, cap_bottom=True)
        for k in range(3):
            fx = side * (0.30 + 0.02 * k)
            box(f'FingerSeg1_{k + 1}', 0.016, 0.018, 0.045, (fx, -0.052, 0.795),
                M_BRASS, 'ProstheticFingers')
            box(f'FingerSeg2_{k + 1}', 0.014, 0.016, 0.040, (fx, -0.062, 0.752),
                M_BRASS, 'ProstheticFingers')
        box('ThumbSeg', 0.016, 0.035, 0.02, (side * 0.27, -0.03, 0.79),
            M_BRASS, 'ProstheticFingers')

# ------------------------------------------------------- legs + shoes
for tag, side in (('L', L), ('R', R)):
    tube(f'UpperLeg_{tag}', 18, [
        (0.90, 0.076, 0.076, side * 0.11),
        (0.82, 0.072, 0.072, side * 0.11),
        (0.72, 0.068, 0.068, side * 0.11),
        (0.60, 0.064, 0.064, side * 0.11),
        (0.50, 0.062, 0.062, side * 0.11),
    ], M_COAT, f'UpperLeg_{tag}', cap_top=True)
    tube(f'LowerLeg_{tag}', 18, [
        (0.50, 0.060, 0.060, side * 0.11),
        (0.40, 0.054, 0.054, side * 0.11),
        (0.28, 0.048, 0.048, side * 0.11),
        (0.14, 0.044, 0.044, side * 0.11),
    ], M_COAT, f'LowerLeg_{tag}')
    box(f'Foot_{tag}', 0.12, 0.26, 0.09, (side * 0.11, -0.05, 0.05),
        M_SKIN, f'Foot_{tag}')
    box(f'Sole_{tag}', 0.13, 0.27, 0.03, (side * 0.11, -0.05, 0.02),
        M_COPPER, f'Foot_{tag}')

# ------------------------------------------------------------------ armature
ARMATURE_BONES = {
    # name: (head, tail, parent)
    'Hips': ((0, 0, 0.94), (0, 0, 1.10), None),
    'Spine': ((0, 0, 1.10), (0, 0, 1.24), 'Hips'),
    'Chest': ((0, 0, 1.24), (0, 0, 1.38), 'Spine'),
    'Neck': ((0, 0, 1.38), (0, 0, 1.48), 'Chest'),
    'Head': ((0, 0, 1.48), (0, 0, 1.70), 'Neck'),
}
for tag, side in (('L', L), ('R', R)):
    ARMATURE_BONES[f'Shoulder_{tag}'] = ((side * 0.15, 0, 1.37), (side * 0.28, 0, 1.36), 'Chest')
    ARMATURE_BONES[f'UpperArm_{tag}'] = ((side * 0.31, 0, 1.34), (side * 0.31, 0, 1.10), f'Shoulder_{tag}')
    ARMATURE_BONES[f'LowerArm_{tag}'] = ((side * 0.31, 0, 1.10), (side * 0.31, 0, 0.875), f'UpperArm_{tag}')
    ARMATURE_BONES[f'Hand_{tag}'] = ((side * 0.31, 0, 0.875), (side * 0.31, 0, 0.76), f'LowerArm_{tag}')
    ARMATURE_BONES[f'UpperLeg_{tag}'] = ((side * 0.11, 0, 0.90), (side * 0.11, 0, 0.50), 'Hips')
    ARMATURE_BONES[f'LowerLeg_{tag}'] = ((side * 0.11, 0, 0.50), (side * 0.11, 0, 0.10), f'UpperLeg_{tag}')
    ARMATURE_BONES[f'Foot_{tag}'] = ((side * 0.11, 0, 0.10), (side * 0.11, -0.15, 0.03), f'LowerLeg_{tag}')
# Prosthetic finger group (parented to the prosthetic hand — defined after
# the loop because it hangs off Hand_R).
ARMATURE_BONES['ProstheticFingers'] = ((R * 0.31, -0.04, 0.82), (R * 0.31, -0.06, 0.74), 'Hand_R')

arm_data = bpy.data.armatures.new('VargaRig')
arm_ob = bpy.data.objects.new('VargaRig', arm_data)
scene.collection.objects.link(arm_ob)
bpy.context.view_layer.objects.active = arm_ob
bpy.ops.object.mode_set(mode='EDIT')
for name, (head, tail, parent) in ARMATURE_BONES.items():
    b = arm_data.edit_bones.new(name)
    b.head, b.tail = head, tail
    b.roll = 0.0
    if parent:
        b.parent = arm_data.edit_bones[parent]
        b.use_connect = False
bpy.ops.object.mode_set(mode='OBJECT')

for pb in arm_ob.pose.bones:
    pb.rotation_mode = 'XYZ'

# ------------------------------------------------------------------- VargaMesh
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
            co = v.co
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
mesh.name = 'VargaMesh'
mesh.parent = arm_ob
mod = mesh.modifiers.new('Armature', 'ARMATURE')
mod.object = arm_ob

# ----------------------------------------------------------------- anchors
def anchor(name, bone, loc, rot=(0, 0, 0)):
    """Anchor empty bone-parented, placed at ARMATURE-space loc/rot."""
    from mathutils import Euler, Matrix

    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.04
    e.empty_display_type = 'PLAIN_AXES'
    scene.collection.objects.link(e)
    e.parent = arm_ob
    e.parent_type = 'BONE'
    e.parent_bone = bone
    bpy.context.view_layer.update()
    bone_world = e.matrix_world.copy()
    desired = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4()
    e.matrix_parent_inverse = bone_world.inverted() @ desired
    bpy.context.view_layer.update()
    return e


anchor('Head_Top', 'Head', (0, 0, 1.74))
anchor('HandL_Grip', 'Hand_L', (L * 0.31, -0.06, 0.78))
anchor('Chest_Anchor', 'Chest', (0, -0.14, 1.30))

# Node semantics: GogglesUp marker over the forehead goggles.
anchor('GogglesUp', 'Head', (0, -0.10, 1.62))

# --------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_CHR_03_Varga', None)
root.empty_display_size = 0.1
scene.collection.objects.link(root)
arm_ob.parent = root
mesh.parent = root
mesh.matrix_parent_inverse = arm_ob.matrix_world.inverted()

# --------------------------------------------------------------- animations
# Same full-pose keyframe route as chr01_juan.py. In place: Hips only bobs.
A = arm_ob


def key_pose(action_name, tables, frames):
    act = bpy.data.actions.new(action_name)
    act.use_fake_user = True
    A.animation_data_create()
    A.animation_data.action = act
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
        dy, dz = pose.get('__loc__', (0, 0))
        pb = A.pose.bones['Hips']
        pb.location = (0, dy, dz)
        pb.keyframe_insert('location', frame=frame)
    return act


def loop(name, poses, dur_s):
    n = max(2, round(dur_s * FPS))
    frames = list(range(n + 1))
    tables = [{round(i * n / len(poses)): p} for i, p in enumerate(poses)]
    tables.append({n: poses[0]})
    return key_pose(name, tables, frames)


zero = {}

# idle 3 s: rubbing the prosthetic forearm, glancing at instruments, head tic.
idle_rub1 = {'Chest': (0.03, -0.05, 0), 'Head': (0.06, -0.10, 0),
             'UpperArm_R': (-0.9, 0, -0.2), 'LowerArm_R': (-1.5, 0, 0),
             'UpperArm_L': (-0.7, 0, 0.3), 'LowerArm_L': (-1.2, 0, 0),
             'ProstheticFingers': (0, 0.2, 0), '__loc__': (0, 0)}
idle_rub2 = {'Chest': (0.02, -0.03, 0), 'Head': (-0.03, -0.05, 0.06),
             'UpperArm_R': (-0.8, 0, -0.2), 'LowerArm_R': (-1.4, 0, 0.2),
             'UpperArm_L': (-0.75, 0, 0.3), 'LowerArm_L': (-1.25, 0, 0.1),
             'ProstheticFingers': (0, -0.2, 0), '__loc__': (0, -0.008)}
idle_gaze = {'Chest': (-0.02, 0.06, 0), 'Head': (-0.08, 0.14, 0),
             'UpperArm_R': (-0.3, 0, -0.05), 'LowerArm_R': (-0.4, 0, 0),
             'UpperArm_L': (-0.2, 0, 0.1), '__loc__': (0, 0)}
loop('idle', [zero, idle_rub1, idle_rub2, idle_rub1, idle_gaze, zero], 3.0)

# talk 2 s loop: febrile gesticulation with the prosthetic, pointing.
talk_a = {'Chest': (0.02, -0.08, 0), 'Head': (0.04, -0.06, 0),
          'UpperArm_R': (-1.2, 0, -0.35), 'LowerArm_R': (-0.9, 0, 0),
          'ProstheticFingers': (0, 0.3, 0),
          'UpperArm_L': (-0.4, 0, 0.25), 'LowerArm_L': (-0.7, 0, 0), '__loc__': (0, 0.005)}
talk_b = {'Chest': (0.0, -0.04, 0.05), 'Head': (-0.02, 0.08, 0.04),
          'UpperArm_R': (-1.5, 0, -0.1), 'LowerArm_R': (-0.3, 0, 0),
          'ProstheticFingers': (0, -0.2, 0),
          'UpperArm_L': (-0.2, 0, 0.1), 'LowerArm_L': (-0.4, 0, 0), '__loc__': (0, 0)}
loop('talk', [talk_a, talk_b, talk_a], 2.0)

# gesture_reveal 1.5 s: arms opened wide, presenting the creation (one shot).
reveal_tables = [
    {0: {'UpperArm_L': (-0.3, 0, 0.2), 'UpperArm_R': (-0.3, 0, -0.2), '__loc__': (0, 0)}},
    {12: {'Chest': (-0.1, 0, 0), 'Head': (-0.12, 0, 0),
          'UpperArm_L': (-0.2, 0, 1.4), 'UpperArm_R': (-0.2, 0, -1.4),
          'LowerArm_L': (-0.2, 0, 0), 'LowerArm_R': (-0.2, 0, 0), '__loc__': (0, 0.01)}},
    {24: {'Chest': (-0.08, 0, 0), 'Head': (-0.10, 0, 0),
          'UpperArm_L': (-0.25, 0, 1.3), 'UpperArm_R': (-0.25, 0, -1.3), '__loc__': (0, 0)}},
    {36: zero},
]
key_pose('gesture_reveal', reveal_tables, range(37))

# work 2.5 s loop: levering / filing under the loupe, gauge needle twitch.
work_a = {'Chest': (0.12, -0.10, 0), 'Head': (0.15, -0.14, 0),
          'UpperArm_R': (-1.1, 0, -0.15), 'LowerArm_R': (-0.7, 0, 0),
          'ProstheticFingers': (0, 0.4, 0),
          'UpperArm_L': (-0.9, 0, 0.2), 'LowerArm_L': (-1.0, 0, 0), '__loc__': (0, -0.02)}
work_b = {'Chest': (0.15, -0.08, 0), 'Head': (0.18, -0.10, 0),
          'UpperArm_R': (-1.2, 0, -0.1), 'LowerArm_R': (-0.5, 0, 0),
          'ProstheticFingers': (0, -0.3, 0),
          'UpperArm_L': (-1.0, 0, 0.15), 'LowerArm_L': (-0.9, 0, 0), '__loc__': (0, -0.03)}
loop('work', [work_a, work_b, work_a], 2.5)

# collapse 1.5 s: falls to his knees as his creation fails (one shot).
collapse_tables = [
    {0: zero},
    {10: {'Chest': (0.25, 0, 0), 'Head': (0.2, 0, 0),
          'UpperArm_L': (-0.5, 0, 0.6), 'UpperArm_R': (-0.5, 0, -0.6),
          '__loc__': (0, -0.15)}},
    {22: {'Spine': (0.2, 0, 0), 'Chest': (0.3, 0, 0), 'Head': (0.3, 0, 0),
          'UpperLeg_L': (0.9, 0, 0), 'UpperLeg_R': (0.9, 0, 0),
          'LowerLeg_L': (1.4, 0, 0), 'LowerLeg_R': (1.4, 0, 0),
          'UpperArm_L': (-0.3, 0, 0.9), 'UpperArm_R': (-0.3, 0, -0.9),
          '__loc__': (0, -0.42)}},
    {34: {'Spine': (0.25, 0, 0), 'Chest': (0.35, 0, 0), 'Head': (0.45, 0.05, 0),
          'UpperLeg_L': (1.0, 0, 0), 'UpperLeg_R': (1.0, 0, 0),
          'LowerLeg_L': (1.6, 0, 0), 'LowerLeg_R': (1.6, 0, 0),
          'UpperArm_L': (-0.2, 0, 0.2), 'UpperArm_R': (-0.2, 0, -0.2),
          'LowerArm_L': (-0.5, 0, 0), 'LowerArm_R': (-0.5, 0, 0),
          '__loc__': (0, -0.5)}},
    {36: {'Spine': (0.25, 0, 0), 'Chest': (0.35, 0, 0), 'Head': (0.45, 0.05, 0),
          'UpperLeg_L': (1.0, 0, 0), 'UpperLeg_R': (1.0, 0, 0),
          'LowerLeg_L': (1.6, 0, 0), 'LowerLeg_R': (1.6, 0, 0),
          '__loc__': (0, -0.5)}},
]
key_pose('collapse', collapse_tables, range(37))

A.animation_data.action = None

# ------------------------------------------------------- rest pose restore
# The clip authoring leaves the scene on the last keyed frame (collapse's
# fallen pose). Reset to identity at frame 1 so the silhouette render and
# the exporter's bone rest state see the upright bind pose.
scene.frame_set(1)
for pb in A.pose.bones:
    pb.rotation_euler = (0, 0, 0)
    pb.location = (0, 0, 0)
bpy.context.view_layer.update()

# ------------------------------------------------------------------- export
bpy.ops.object.select_all(action='DESELECT')


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


for o in walk(root):
    o.select_set(True)

if SILHOUETTE_OUT:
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
    cam_data = bpy.data.cameras.new('SilCam')
    cam = bpy.data.objects.new('SilCam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (2.0, -3.0, 1.0)
    cam_data.lens = 40
    target = bpy.data.objects.new('SilTarget', None)
    target.location = (0, 0, 0.9)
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
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=7,
        export_cameras=False,
        export_lights=False,
        export_animation_mode='ACTIONS',
    )
    print('CHR-03 exported OK')

tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
print(f'VargaMesh tris (pre-export): {tris}')
