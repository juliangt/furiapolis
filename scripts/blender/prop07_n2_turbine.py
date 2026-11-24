"""PROP-N2-02 — 20 m hydraulic turbine (prop.n2.turbine).

Builds the Usina's turbine wheel per docs/blender/props/PROP-N2-02-turbina.md
and exports public/models/props/n2-turbine.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop07_n2_turbine.py

Ø20 m wheel × 3.0 m wide, horizontal axis along Z, origin at the axis CENTER
(axis sits 10.5 m above the support base: supports span y −10.5..−0.4).
Named nodes: SpinNode, EmitNode. Level-02 mounts it as a monumental backdrop
against the north wall (registry proxy covers only the support pillars).
"""
import math

import bpy

OUT_GLB = 'public/models/props/n2-turbine.glb'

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


STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.45, 0.85)
IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.6, 0.8)
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)


def box(name, sx, sy, sz, loc, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob


def cyl(name, r, depth, loc, material, rot=(0, 0, 0), verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth,
                                        location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    return ob


def empty(name, loc):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    scene.collection.objects.link(e)
    return e


root = bpy.data.objects.new('FUR_N2_02_Turbine', None)
scene.collection.objects.link(root)

# ------------------------------------------------------------ TurbineWheel
# The disc is built in the XY plane (normal +Z), then the wheel empty is
# rotated +90 deg about X so the disc stands in the XZ plane with its axis
# along Blender Y = glTF +Z (horizontal forward axis, per the prompt).
wheel = bpy.data.objects.new('TurbineWheel', None)
scene.collection.objects.link(wheel)
wheel.rotation_euler = (math.pi / 2, 0, 0)
wheel.parent = root
# Main ring (Ø20: r 9.85 + tube 0.15 -> outer 10.0).
bpy.ops.mesh.primitive_torus_add(major_radius=9.85, minor_radius=0.15,
                                 major_segments=48, minor_segments=8,
                                 location=(0, 0, 0))
ring = bpy.context.active_object
ring.name = 'WheelRing'
ring.data.materials.append(STEEL)
ring.parent = wheel
# 48 metal buckets on the circumference (curved read via two angled boxes).
for i in range(48):
    a = i * math.pi * 2 / 48
    bx = 9.85 * math.cos(a)
    by = 9.85 * math.sin(a)
    bucket = box(f'Bucket_{i}', 1.15, 0.5, 1.4, (bx, by, 0), STEEL,
                 rot=(0, 0, a + math.pi / 2))
    bucket.parent = wheel
    lip = box(f'BucketLip_{i}', 0.9, 0.14, 1.4,
              (bx * 1.02 - 0.5 * math.sin(a), by * 1.02 + 0.5 * math.cos(a), 0),
              STEEL, rot=(0, 0, a))
    lip.parent = wheel
# 12 cross spokes of variable section (two tapered boxes per spoke).
for i in range(12):
    a = i * math.pi * 2 / 12
    ca, sa = math.cos(a), math.sin(a)
    for seg, (r0, r1) in enumerate(((1.0, 5.5), (5.5, 9.7))):
        mid = (r0 + r1) / 2
        length = r1 - r0
        w = 0.34 if seg == 0 else 0.22
        spoke = box(f'Spoke_{i}_{seg}', length, w, 0.24,
                    (mid * ca, mid * sa, 0), IRON, rot=(0, 0, a))
        spoke.parent = wheel

# ------------------------------------------------------------ HubMassive
# Hub parts use LOCAL coords inside the wheel (local Z = spin axis).
hub = cyl('HubMassive', 1.0, 2.6, (0, 0, 0), IRON, verts=16)
hub.parent = wheel
for side in (-1, 1):
    cap = cyl(f'HubCap_{side}', 1.1, 0.25, (0, 0, side * 1.4), BRASS, verts=8)
    cap.parent = wheel
    for b in range(8):
        ba = b * math.pi * 2 / 8
        bolt = cyl(f'HubBolt_{side}_{b}', 0.06, 0.12,
                   (0.75 * math.cos(ba), 0.75 * math.sin(ba), side * 1.55),
                   BRASS, verts=6)
        bolt.parent = wheel

# ------------------------------------------------------------ SupportBearings
# Pillars flank the wheel along its axis (Blender Y = glTF forward).
for side in (-1, 1):
    ay = side * 2.25
    pillar = box(f'BearingPillar_{side}', 1.5, 1.5, 10.0, (0, ay, -5.6), IRON)
    pillar.parent = root
    shaft = cyl(f'BearingShaft_{side}', 0.55, 0.5, (0, ay, 0), BRASS,
                rot=(math.pi / 2, 0, 0), verts=16)
    shaft.parent = root
    lube = box(f'BearingLube_{side}', 0.5, 0.3, 0.3, (0, ay, 0.6), BRASS)
    lube.parent = root
    foot = box(f'BearingFoot_{side}', 1.9, 1.9, 0.4, (0, ay, -10.3), IRON)
    foot.parent = root

# ------------------------------------------------------------ FeedChute (top, dumps onto the wheel from the front)
chute = box('FeedChute', 2.5, 6.0, 1.0, (0, -2.0, 9.5), STEEL)
chute.parent = root
for i in range(6):
    slat = box(f'ChuteSlat_{i}', 2.3, 0.5, 0.08, (0, -4.4 + i * 0.95, 9.2),
               IRON)
    slat.parent = root
gate = box('ChuteGate', 2.4, 0.15, 0.9, (0, 1.1, 9.5), IRON)
gate.parent = root

# ------------------------------------------------------------ DrainLaunders
for i in range(3):
    launder = box(f'DrainLaunder_{i}', 0.6, 2.5, 0.3,
                  ((i - 1) * 1.6, 1.6, -8.6), IRON, rot=(0, -0.35, 0))
    launder.parent = root

# ------------------------------------------------------------ Spin/Emit nodes
empty('SpinNode', (0, 0, 0)).parent = wheel
empty('EmitNode', (0, 0, 0)).parent = root

# ---------------------------------------------------------------- export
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
print('PROP-N2-02 turbine exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'turbine tris: {tris}')
