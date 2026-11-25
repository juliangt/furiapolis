"""KIT-15 — Monumental avenue lamp (kit.lamp-monumental).

4.5 m total height; stepped pedestal with moldings, fluted tapered shaft,
curved brass arm 0.5 m toward +X, amber glass octagonal lantern with brass
cap and finial, per docs/blender/kit/KIT-15-farola.md. Origin at base
center (z=0). GlowNode empty at the lantern center for engine light.
Run: Blender -b -P scripts/blender/kit15_lamp_monumental.py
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

GLOBE_CX, GLOBE_Z = 0.5, 3.6   # lantern center: 0.5 m out on +X, at 3.6 m
GLOBE_W = 0.36
GLOBE_H = 0.5
SHAFT_Z0, SHAFT_Z1 = 0.6, 3.2
ARM_R = 0.5


def mat(name, hexcol, rough, metal, emission=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emission:
        bsdf.inputs['Emission Color'].default_value = c
        bsdf.inputs['Emission Strength'].default_value = emission
        bsdf.inputs['Alpha'].default_value = 0.85
    return m


IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.6, 0.75)
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
GLASS = mat('FUR_Mat_GlassAmber', '#D8B84A', 0.2, 0.0, emission=2.0)


def cyl(name, r1, r2, depth, loc, material, verts=16):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2,
                                    depth=depth, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def sphere(name, r, loc, material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=r,
                                         location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def box(name, sx, sy, sz, loc, material):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob


def arc_tube_xz(name, cx, cz, r_bend, r_tube, seg=10, ring=8, material=BRASS):
    """Quarter arc in XZ, concave up: center of curvature at (cx, cz),
    centerline from (cx - r_bend, cz) to (cx, cz + r_bend); vertical at the
    shaft end, horizontal (+X) at the lantern end."""
    bm = bmesh.new()
    grid = []
    for i in range(seg + 1):
        t = pi / 2 * i / seg
        px = cx - r_bend * cos(t)
        pz = cz + r_bend * sin(t)
        ux, uz = sin(t), cos(t)   # outward radial dir
        row = []
        for j in range(ring):
            phi = 2 * pi * j / ring
            row.append(bm.verts.new((px + r_tube * cos(phi) * ux,
                                     r_tube * sin(phi),
                                     pz + r_tube * cos(phi) * uz)))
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


def group(name, members, loc=(0, 0, 0)):
    empty = bpy.data.objects.new(name, None)
    empty.location = loc
    scene.collection.objects.link(empty)
    for ob in members:
        ob.parent = empty
        ob.matrix_parent_inverse = empty.matrix_world.inverted()
    return empty


# --------------------------------------------------- Pedestal: stepped + moldings
ped_parts = [
    box('Pedestal_Step1', 0.50, 0.50, 0.20, (0, 0, 0.10), IRON),
    box('Pedestal_Step2', 0.42, 0.42, 0.16, (0, 0, 0.28), IRON),
    box('Pedestal_Molding1', 0.46, 0.46, 0.06, (0, 0, 0.39), IRON),
    box('Pedestal_Step3', 0.36, 0.36, 0.14, (0, 0, 0.49), IRON),
    box('Pedestal_Molding2', 0.38, 0.38, 0.05, (0, 0, 0.575), IRON),
    cyl('Pedestal_Collar', 0.11, 0.11, 0.05, (0, 0, 0.625), IRON),
]
pedestal = group('Pedestal', ped_parts)

# ------------------------------------------- PostShaft: fluted taper Ø0.14→0.10
shaft_parts = [cyl('PostShaft_Taper', 0.07, 0.05, SHAFT_Z1 - SHAFT_Z0,
                   (0, 0, (SHAFT_Z0 + SHAFT_Z1) / 2), IRON, verts=16)]
for i in range(8):
    a = 2 * pi * i / 8
    z_lo = SHAFT_Z0 + 0.02
    z_hi = SHAFT_Z1 - 0.02
    flute = box(f'PostShaft_Flute_{i + 1:02d}', 0.012, 0.012,
                z_hi - z_lo, (0, 0, 0), IRON)
    flute.rotation_euler = (0, 0, -a)
    flute.location = (0.062 * cos(a), 0.062 * sin(a), (z_lo + z_hi) / 2)
    shaft_parts.append(flute)
shaft_parts.append(cyl('PostShaft_TopCollar', 0.06, 0.05, 0.08,
                       (0, 0, SHAFT_Z1 + 0.02), BRASS))
shaft = group('PostShaft', shaft_parts)

# ------------------------------- ArmBracket: quarter arc R=0.5 toward +X + brass connector
# curvature center at (ARM_R, ARM_Z0); arc leaves the shaft vertically at
# (0, ARM_Z0) and ends horizontal at the lantern center (ARM_R, 3.6)
ARM_Z0 = GLOBE_Z - ARM_R
arm = arc_tube_xz('ArmBracket_Arc', ARM_R, ARM_Z0, ARM_R, 0.03)
connector = cyl('ArmBracket_Connector', 0.045, 0.045, 0.09,
                (0.055, 0, ARM_Z0), BRASS)
arm_grp = group('ArmBracket', [arm, connector])

# --------------------------------------- LampGlobe: octagonal amber glass prism
globe = cyl('LampGlobe_Glass', GLOBE_W / 2, GLOBE_W / 2, GLOBE_H,
            (GLOBE_CX, 0, GLOBE_Z), GLASS, verts=8)
frame_parts = []
for i in range(4):  # brass frame on 4 alternating vertical edges
    a = pi / 4 + pi / 2 * i
    frame_parts.append(box(f'LampGlobe_Frame_{i + 1:02d}', 0.02, 0.02, GLOBE_H,
                           (GLOBE_CX + (GLOBE_W / 2) * cos(a),
                            (GLOBE_W / 2) * sin(a), GLOBE_Z), BRASS))
frame_parts.append(box('LampGlobe_Frame_Bottom', GLOBE_W + 0.03,
                       GLOBE_W + 0.03, 0.03, (GLOBE_CX, 0,
                                              GLOBE_Z - GLOBE_H / 2), BRASS))
globe_grp = group('LampGlobe', [globe] + frame_parts,
                  loc=(0, 0, 0))

# ------------------------------------ LampCap: brass cone + spherical finial
cap = cyl('LampCap_Cone', GLOBE_W / 2 + 0.02, 0.03, 0.55,
          (GLOBE_CX, 0, GLOBE_Z + GLOBE_H / 2 + 0.275), BRASS, verts=8)
finial = sphere('LampCap_Finial', 0.04,
                (GLOBE_CX, 0, GLOBE_Z + GLOBE_H / 2 + 0.58), BRASS)
cap_grp = group('LampCap', [cap, finial])

# ------------------------------------------------- GlowNode: light anchor empty
glow = bpy.data.objects.new('GlowNode', None)
glow.empty_display_size = 0.1
glow.location = (GLOBE_CX, 0, GLOBE_Z)
scene.collection.objects.link(glow)

# ------------------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_KIT_15_LampMonumental', None)
scene.collection.objects.link(root)
root.empty_display_size = 0.2
for ob in (pedestal, shaft, arm_grp, globe_grp, cap_grp, glow):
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
    filepath=out_path('public/models/kit/lamp-monumental.glb'),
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
print(f'KIT-15 exported OK, tris={tris}')
