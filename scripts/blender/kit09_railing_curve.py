"""KIT-09 — 90° curved riveted iron railing module (kit.railing-curve).

Quarter arc, passage radius R=1.5 at the top rail, height 1.05, arc between
+X and +Y; origin at the center of curvature (z=0). Section matches KIT-08
(Ø0.06 top rail at z=1.02, Ø0.03 mid rails at 0.25/0.50/0.75, Ø0.05 posts),
per docs/blender/kit/KIT-09-barandilla-curva.md. Arc start (R,0,·) has
tangent -X, arc end (0,R,·) tangent +Y, so it butts a straight module end.
Run: Blender -b -P scripts/blender/kit09_railing_curve.py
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
from math import cos, pi, sin

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

R_RAIL = 1.5
RAIL_Z = 1.02
RAIL_R = 0.03
CAP_R = 0.04
MID_R = 0.015
POST_R = 0.025
POST_H = 0.99


def mat(name, hexcol, rough, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return m


IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.6, 0.75)
STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.5, 0.8)


def arc_tube(name, r_bend, r_tube, z, seg=12, ring=8, material=IRON):
    """Quarter torus band in XY plane: centerline from (r_bend,0,z) to
    (0,r_bend,z); ends left open (hidden inside spherical caps)."""
    bm = bmesh.new()
    grid = []
    for i in range(seg + 1):
        t = pi / 2 * i / seg
        px, py = r_bend * cos(t), r_bend * sin(t)
        ux, uy = cos(t), sin(t)           # outward radial dir in XY
        row = []
        for j in range(ring):
            phi = 2 * pi * j / ring
            row.append(bm.verts.new((px + r_tube * cos(phi) * ux,
                                     py + r_tube * cos(phi) * uy,
                                     z + r_tube * sin(phi))))
        grid.append(row)
    for i in range(seg):
        for j in range(ring):
            j2 = (j + 1) % ring
            bm.faces.new((grid[i][j], grid[i][j2], grid[i + 1][j2],
                          grid[i + 1][j]))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    me.materials.append(material)
    return ob


def sphere(name, r, loc, material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=r,
                                         location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def cyl(name, r, depth, loc, material, verts=8, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r,
                                        depth=depth, location=loc,
                                        rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def box(name, sx, sy, sz, loc, material, rot_z=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc,
                                    rotation=(0, 0, rot_z))
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    ob.data.materials.append(material)
    return ob


def group(name, members):
    empty = bpy.data.objects.new(name, None)
    scene.collection.objects.link(empty)
    for ob in members:
        ob.parent = empty
    return empty


# --------------------------------- TopRailArc: Ø0.06 quarter arc, caps Ø0.08
rail = arc_tube('TopRailArc_Tube', R_RAIL, RAIL_R, RAIL_Z, seg=12, ring=8)
cap_a = sphere('TopRailArc_Cap_Start', CAP_R, (R_RAIL, 0, RAIL_Z), IRON)
cap_b = sphere('TopRailArc_Cap_End', CAP_R, (0, R_RAIL, RAIL_Z), IRON)
top = group('TopRailArc', [rail, cap_a, cap_b])

# -------------------------------- MidRailsArc: concentric Ø0.03 curved rails
mids = [arc_tube(f'MidRailArc_{i + 1:02d}', R_RAIL - 0.03 * (i + 1), MID_R,
                 0.25 * (i + 1), seg=10, ring=6) for i in range(3)]
mid = group('MidRailsArc', mids)

# ------------------------- Radial posts at 0° / 45° / 90° with foot plates
posts = []
for tag, ang in (('Start', 0.0), ('Mid45', pi / 4), ('End', pi / 2)):
    cx, cy = R_RAIL * cos(ang), R_RAIL * sin(ang)
    ux, uy = cos(ang), sin(ang)
    p = cyl(f'Post_{tag}', POST_R, POST_H, (cx, cy, POST_H / 2), IRON)
    plate = box(f'Post_{tag}_Foot', 0.12, 0.12, 0.02,
                (cx - 0.04 * ux, cy - 0.04 * uy, 0.01), STEEL, rot_z=ang)
    rivets = [cyl(f'Post_{tag}_Rivet_{k + 1:02d}', 0.008, 0.03,
                  (cx + dx * ux, cy + dx * uy, 0.025), STEEL, verts=4)
              for k, dx in enumerate((-0.04, 0.04))]
    posts.append(group(f'Post_{tag}', [p, plate] + rivets))

# ------------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_09_RailingCurve', None)
scene.collection.objects.link(root)
root.empty_display_size = 0.2
for ob in (top, mid) + tuple(posts):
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
    filepath=out_path('public/models/kit/railing-curve.glb'),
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
print(f'KIT-09 exported OK, tris={tris}')
