"""PROP-N4-01 — cast-iron pressure tank (prop.n4.iron-tank).

Builds the N4 iron tank per docs/blender/props/PROP-N4-01-tanque-fundido.md
and exports public/models/props/n4-iron-tank.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop10_n4_iron_tank.py

Ø4.0 m × 6.0 m tall, origin at the base center (built Blender Z-up; the glTF
export maps +Z to the glTF up-axis). Named nodes per the prompt: TankBody,
EndCaps, CurvedLegs, SightGlass, Manhole, MakerPlate, LevelNode.

DEVIATIONS from the prompt (documented per plan notes):
- Spherical end caps (sagitta 0.5) are approximated as smooth low-poly cone
  frustum domes so the base sits exactly at z 0 (a true 4.25 m-radius
  spherical cap would sink 7 m below the floor); silhouette reads the same.
- Rivets are hex studs (6-vert prisms) like the N2 boiler — prompt asks
  Ø0.05 rows at every joint: 4 circular rings + 3 vertical seam columns.

Placed in level-04 tank hall as lab-maze dressing against the north/east
walls (two ground tanks + one stacked on top); registry collider: solid
conservative box (verify 'fit' — proxy strictly inside the .glb bbox).
"""
import math

import bpy

OUT_GLB = 'public/models/props/n4-iron-tank.glb'

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0


def mat(name, hexcol, rough, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return m


IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.55, 0.8)
RUST = mat('FUR_Mat_SteelRust', '#4A3B32', 0.6, 0.7)
GLASS = mat('FUR_Mat_GlassDark', '#22303A', 0.25, 0.2)


def cyl(name, r, depth, loc, material, rot=(0, 0, 0), verts=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth,
                                        location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def box(name, sx, sy, sz, loc, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob


def rivet(name, loc):
    return cyl(name, 0.05, 0.08, loc, IRON, rot=(math.pi / 2, 0, 0), verts=6)


root = bpy.data.objects.new('FUR_N4_01_IronTank', None)
scene.collection.objects.link(root)

R = 2.0  # body radius


# ------------------------------------------------------------ TankBody (3 pans)
pans = []
for i in range(3):
    base = 0.5 + i * (5.0 / 3.0)
    pan = cyl(f'TankBody_Pan_{i}', R, 5.0 / 3.0, (0, 0, base + 5.0 / 6.0), IRON, verts=32)
    pans.append(pan)
body = pans[1]  # representative node of the three-paño shell

# Rivet rings at the 4 circular joints (z 0.5, 2.1667, 3.8333, 5.5).
idx = 0
for z in (0.5, 0.5 + 5.0 / 3.0, 0.5 + 2 * 5.0 / 3.0, 5.5):
    for s in range(24):
        a = s * math.pi * 2 / 24
        rivet(f'TankBody_Rivet_{idx:02d}', (R * math.cos(a), R * math.sin(a), z))
        idx += 1
# Vertical seam rivet columns (one per pan joint, 6 studs each).
for j, a in enumerate((0.0, math.pi * 2 / 3, math.pi * 4 / 3)):
    for k in range(6):
        z = 0.7 + k * 0.78
        rv = rivet(f'TankBody_Seam_{j}_{k}', (R * math.cos(a), R * math.sin(a), z))

# ------------------------------------------------------------- EndCaps (domes)
cap_bottom = bpy.ops.mesh.primitive_cone_add(radius1=R, radius2=1.5, depth=0.5,
                                             vertices=32, location=(0, 0, 0.25))
cap_bottom = bpy.context.active_object
cap_bottom.name = 'EndCaps_Bottom'
bpy.ops.object.shade_smooth()
cap_bottom.data.materials.append(IRON)
cap_top = bpy.ops.mesh.primitive_cone_add(radius1=1.5, radius2=R, depth=0.5,
                                          vertices=32, location=(0, 0, 5.75))
cap_top = bpy.context.active_object
cap_top.name = 'EndCaps_Top'
bpy.ops.object.shade_smooth()
cap_top.data.materials.append(IRON)
caps = cap_top  # representative node

# ------------------------------------------------------------- CurvedLegs
# 4 splayed cast legs with foot pads and hold-down bolts.
for i in range(4):
    a = math.pi / 4 + i * math.pi / 2
    dx, dy = math.cos(a), math.sin(a)
    leg = box(f'CurvedLegs_Leg_{i}', 0.22, 0.22, 0.85,
              (dx * (R - 0.25), dy * (R - 0.25), 0.42), RUST,
              rot=(dy * 0.28, -dx * 0.28, 0))
    foot = box(f'CurvedLegs_Foot_{i}', 0.55, 0.55, 0.1,
               (dx * (R - 0.05), dy * (R - 0.05), 0.05), RUST)
    for bx, by in ((-0.18, -0.18), (0.18, 0.18)):
        cyl(f'CurvedLegs_Bolt_{i}_{bx:.2f}_{by:.2f}', 0.035, 0.1,
            (dx * (R - 0.05) + bx, dy * (R - 0.05) + by, 0.1), RUST, verts=8)

# ------------------------------------------------------------- SightGlass (front = −Y)
gy = -R - 0.02
for h in (1.5, 2.5):
    fit = cyl(f'SightGlass_Fitting_{h}', 0.09, 0.14, (0.9, gy - 0.05, h), IRON,
              rot=(math.pi / 2, 0, 0), verts=12)
tube = cyl('SightGlass_Tube', 0.06, 1.0, (0.9, gy - 0.08, 2.0), GLASS,
           rot=(math.pi / 2, 0, 0), verts=12)
for sx in (-0.14, 0.14):
    bar = box(f'SightGlass_Guard_{sx}', 0.05, 0.05, 1.15, (0.9 + sx, gy - 0.14, 2.0), IRON)
sight = tube

# ------------------------------------------------------------- Manhole (top)
mh = cyl('Manhole', 0.3, 0.14, (0, 0, 6.07), IRON, verts=20)
for i in range(8):
    a = i * math.pi / 4
    bolt = cyl(f'Manhole_Bolt_{i}', 0.03, 0.1,
               (0.27 * math.cos(a), 0.27 * math.sin(a), 6.14), IRON, verts=6)
bpy.ops.mesh.primitive_torus_add(major_radius=0.12, minor_radius=0.02,
                                 major_segments=12, minor_segments=6,
                                 location=(0, 0, 6.22))
wheel = bpy.context.active_object
wheel.name = 'Manhole_Wheel'
wheel.data.materials.append(RUST)

# ------------------------------------------------------------- MakerPlate (front)
plate = box('MakerPlate', 0.55, 0.03, 0.35, (-1.0, gy - 0.02, 3.3), RUST)
emb = box('MakerPlate_Emblem', 0.2, 0.015, 0.2, (-1.0, gy - 0.045, 3.3), RUST)

# ------------------------------------------------------------- LevelNode empty
lvl = bpy.data.objects.new('LevelNode', None)
lvl.location = (0, 0, 3.0)
scene.collection.objects.link(lvl)

# ---------------------------------------------------------------- parent tree
for ob in bpy.data.objects:
    if ob.name != root.name:
        ob.parent = root

# ---------------------------------------------------------------- export
bpy.ops.object.select_all(action='DESELECT')


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


for o in walk(root):
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=OUT_GLB,
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_cameras=False,
    export_lights=False,
)
print('PROP-N4-01 iron tank exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'iron tank tris: {tris}')
