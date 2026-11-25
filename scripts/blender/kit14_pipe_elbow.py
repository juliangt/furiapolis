"""KIT-14 — 90° pipe elbow (kit.pipe-elbow).

Quarter torus Ø0.4, bend radius R=0.6 on the axis; inlet mouth faces -X,
outlet mouth faces +Z; origin at the center of curvature, per
docs/blender/kit/KIT-14-tuberia-codo.md. Sections/flanges match KIT-13.
Run: Blender -b -P scripts/blender/kit14_pipe_elbow.py
"""

import sys as _sys, os as _os
try:
    _path_dir = _os.path.dirname(_os.path.abspath(__file__))
except NameError:  # exec()ed in-process by another script (no __file__)
    _path_dir = _os.path.dirname(_os.path.abspath(_sys.argv[-1]))
if _path_dir not in _sys.path:
    _sys.path.insert(0, _path_dir)
from paths import out_path
import bmesh
import bpy
import math
from math import cos, sin, pi, tau

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

R_BEND = 0.6
R_PIPE = 0.20
R_FLANGE = 0.28
FLANGE_T = 0.06


def mat(name, hexcol, rough, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return m


STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.45, 0.85)
RUST = mat('FUR_Mat_SteelRust', '#4A3B32', 0.8, 0.3)


def quarter_torus(name, r_bend, r_tube, seg=12, ring=16):
    """Quarter torus: centerline from (-r_bend,0,0) to (0,0,r_bend), mouths on -X/+Z."""
    bm = bmesh.new()
    grid = []
    for i in range(seg + 1):
        t = pi / 2 * i / seg
        px, pz = -r_bend * cos(t), r_bend * sin(t)
        ux, uz = -cos(t), sin(t)          # outward radial dir in XZ
        row = []
        for j in range(ring):
            phi = tau * j / ring
            row.append(bm.verts.new((px + r_tube * cos(phi) * ux,
                                     r_tube * sin(phi),
                                     pz + r_tube * cos(phi) * uz)))
        grid.append(row)
    for i in range(seg):
        for j in range(ring):
            j2 = (j + 1) % ring
            bm.faces.new((grid[i][j], grid[i][j2], grid[i + 1][j2], grid[i + 1][j]))
    # cap the two mouths
    bm.faces.new([grid[0][j] for j in reversed(range(ring))])
    bm.faces.new([grid[seg][j] for j in range(ring)])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    me.materials.append(STEEL)
    return ob


def cyl(name, r, depth, loc, material, verts=24, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r,
                                        depth=depth, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def sphere(name, r, loc, material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=r,
                                         location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def group(name, members):
    empty = bpy.data.objects.new(name, None)
    scene.collection.objects.link(empty)
    for ob in members:
        ob.parent = empty
    return empty


# --------------------------------------------------- ElbowCore: quarter torus
core = quarter_torus('ElbowCore', R_BEND, R_PIPE, seg=12, ring=16)

# --------------------------------------- Flange_In (-X mouth) / Flange_Out (+Z)
fl_in = cyl('Flange_In', R_FLANGE, FLANGE_T,
            (-R_BEND - FLANGE_T / 2, 0, 0), RUST, verts=32,
            rot=(0, pi / 2, 0))
bolts_in = []
for i in range(8):
    a = tau * i / 8
    bolts_in.append(cyl(f'Flange_In_Bolt_{i + 1:02d}', 0.025, 0.06,
                        (-R_BEND - FLANGE_T / 2, 0.24 * cos(a), 0.24 * sin(a)),
                        RUST, verts=6, rot=(0, pi / 2, 0)))
fl_in_grp = group('Flange_In', [fl_in] + bolts_in)

fl_out = cyl('Flange_Out', R_FLANGE, FLANGE_T,
             (0, 0, R_BEND + FLANGE_T / 2), RUST, verts=32)
bolts_out = []
for i in range(8):
    a = tau * i / 8
    bolts_out.append(cyl(f'Flange_Out_Bolt_{i + 1:02d}', 0.025, 0.06,
                         (0.24 * cos(a), 0.24 * sin(a), R_BEND + FLANGE_T / 2),
                         RUST, verts=6))
fl_out_grp = group('Flange_Out', [fl_out] + bolts_out)

# ---------------------- CornerSupport: L rod bracing toward both mouths (Ø0.02)
sup = []
# vertical-ish leg along +Z above the corner, horizontal-ish leg along -X
sup.append(cyl('CornerSupport_Leg_Z', 0.01, 0.55,
               (-R_BEND - 0.15, 0, R_BEND + 0.15), RUST, verts=6))
sup.append(cyl('CornerSupport_Leg_X', 0.01, 0.55,
               (-R_BEND - 0.15, 0, R_BEND + 0.15), RUST, verts=6,
               rot=(0, pi / 2, 0)))
# corner joint + tension rods to each flange
sup.append(sphere('CornerSupport_Joint', 0.03, (-R_BEND - 0.15, 0, R_BEND + 0.15), RUST))
sup.append(cyl('CornerSupport_Tensor_In', 0.01, 0.62,
               (-R_BEND - 0.29, 0, (R_BEND + 0.15) / 2), RUST, verts=6))
sup[-1].rotation_euler = (math.radians(21.0), 0, 0)
sup.append(cyl('CornerSupport_Tensor_Out', 0.01, 0.62,
               ((-R_BEND - 0.15) / 2, 0, R_BEND + 0.29), RUST, verts=6,
               rot=(math.radians(69.0), 0, 0)))
support = group('CornerSupport', sup)

# -------------------------------------- DrainPlug: lowest point of the curve
plug_body = cyl('DrainPlug_Body', 0.04, 0.07, (-0.38, 0, 0.10), RUST, verts=12)
plug_hex = cyl('DrainPlug_Head', 0.025, 0.03, (-0.38, 0, 0.05), RUST, verts=6)
drain = group('DrainPlug', [plug_body, plug_hex])

# ------------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_14_PipeElbow', None)
scene.collection.objects.link(root)
root.empty_display_size = 0.2
for ob in (core, fl_in_grp, fl_out_grp, support, drain):
    ob.parent = root

# ------------------------------------------------------------------------ export
bpy.ops.object.select_all(action='DESELECT')


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


for o in walk(root):
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=out_path('public/models/kit/pipe-elbow.glb'),
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_cameras=False,
    export_lights=False,
)
tris = sum(len(p.vertices) - 2 for ob in bpy.context.scene.objects
           if ob.type == 'MESH' for p in ob.data.polygons)
print(f'KIT-14 exported OK, tris={tris}')
