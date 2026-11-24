"""PROP-N2-04 — master valve (prop.n2.master-valve).

Builds the PUZ-02-C master valve per
docs/blender/props/PROP-N2-04-valvula-maestra.md and exports
public/models/props/n2-master-valve.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop09_n2_master_valve.py

Manifold Ø1.2 m along X (4 m), valve body Ø1.6 m, vertical handwheel Ø1.8 m,
gauge Ø1.2 m on a tripod, 3.2 m total height, origin at the base center.
FRONT = +z (the MasterValve placement uses rotationY 0 facing the summit
platform). Named nodes: GaugeNeedle (pivot at the dial center), LockLever,
InjectionNode. Level-02 mounts it as the valve BODY dressing on the summit's
north edge; the animated governor (flywheel + alarm lamp) stays procedural in
MasterValve.tsx. Mesh carries no collision (RF-131: pure dressing).
"""
import math

import bpy

OUT_GLB = 'public/models/props/n2-master-valve.glb'

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0


def mat(name, hexcol, rough, metal, emissive=None, emit_strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emissive:
        bsdf.inputs['Emission Color'].default_value = [
            int(emissive[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
        bsdf.inputs['Emission Strength'].default_value = emit_strength
    return m


IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.6, 0.8)
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
GRED = mat('FUR_Mat_GaugeRed', '#C84B5A', 0.5, 0.1)
GAMBER = mat('FUR_Mat_GaugeAmber', '#E8A33D', 0.5, 0.1)
GGREEN = mat('FUR_Mat_GaugeGreen', '#4E8A6A', 0.5, 0.1)


def box(name, sx, sy, sz, loc, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob


def cyl(name, r, depth, loc, material, rot=(0, 0, 0), verts=20):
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


root = bpy.data.objects.new('FUR_N2_04_MasterValve', None)
scene.collection.objects.link(root)

# ------------------------------------------------------------ ManifoldPipes
# 3 converging pipes along X: central through-run + two angled inlets.
mid = cyl('ManifoldMid', 0.6, 4.0, (0, 0.6, 0), IRON, rot=(0, 0, math.pi / 2))
mid.parent = root
for side in (-1, 1):
    inlet = cyl(f'ManifoldInlet_{side}', 0.5, 1.6, (side * 1.4, 1.1, 0.9),
                IRON, rot=(math.pi / 4, 0, -side * math.pi / 2 + math.pi / 2))
    inlet.parent = root
    flange = cyl(f'ManifoldFlange_{side}', 0.65, 0.12, (side * 1.9, 0.6, 0),
                 BRASS, rot=(0, 0, math.pi / 2), verts=20)
    flange.parent = root
# End flanges.
for side in (-1, 1):
    end = cyl(f'ManifoldEnd_{side}', 0.68, 0.15, (side * 1.9, 0.6, 0), BRASS,
              rot=(0, 0, math.pi / 2), verts=20)
    end.parent = root
    for b in range(8):
        ba = b * math.pi * 2 / 8
        stud = cyl(f'ManifoldStud_{side}_{b}', 0.05, 0.2,
                   (side * 1.9, 0.6 + 0.6 * math.cos(ba), 0.6 * math.sin(ba)),
                   BRASS, rot=(0, 0, math.pi / 2), verts=6)
        stud.parent = root
# Drain plug under the mid pipe.
drain = cyl('ManifoldDrain', 0.12, 0.3, (0, 0.15, 0), BRASS, verts=10)
drain.parent = root

# ------------------------------------------------------------ ValveBody
body = cyl('ValveBody', 0.8, 1.6, (0, 1.7, 0), IRON, verts=24)
body.parent = root
# Ribs (relief boxes around the body).
for i in range(4):
    a = i * math.pi / 2
    rib = box(f'ValveRib_{i}', 0.12, 1.2, 0.12,
              (0.82 * math.cos(a), 1.7, 0.82 * math.sin(a)),
              IRON, rot=(0, -a, 0))
    rib.parent = root
for y in (1.0, 2.4):
    flange = cyl(f'ValveFlange_{y}', 0.9, 0.16, (0, y, 0), BRASS, verts=24)
    flange.parent = root

# ------------------------------------------------------------ Handwheel (vertical, front = Blender −Y)
wheel = bpy.data.objects.new('Handwheel', None)
scene.collection.objects.link(wheel)
# Wheel plane vertical (disc in the local XY plane, normal local Z); the
# wheel empty faces −Y (glTF +Z forward) via its rotation.
wheel.location = (0, -0.72, 2.7)
wheel.rotation_euler = (math.pi / 2, 0, 0)
wheel.parent = root
bpy.ops.mesh.primitive_torus_add(major_radius=0.9, minor_radius=0.07,
                                 major_segments=28, minor_segments=8,
                                 location=(0, 0, 0))
wt = bpy.context.active_object
wt.name = 'HandwheelRim'
wt.data.materials.append(BRASS)
wt.parent = wheel
for i in range(8):
    a = i * math.pi * 2 / 8
    spoke = box(f'HandwheelSpoke_{i}', 0.85, 0.05, 0.06,
                (0.425 * math.cos(a), 0.425 * math.sin(a), 0), BRASS,
                rot=(0, 0, a))
    spoke.parent = wheel
hub = cyl('HandwheelHub', 0.14, 0.2, (0, 0, 0.12), BRASS, verts=12)
hub.parent = wheel
# Stem linking body to wheel (along −Y).
stem = cyl('HandwheelStem', 0.1, 0.5, (0, -0.55, 2.5), IRON,
           rot=(math.pi / 2, 0, 0), verts=10)
stem.parent = root

# ------------------------------------------------------------ PressureGauge (front-left, on tripod)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.6, segments=24, ring_count=16,
                                     location=(-1.6, -0.7, 2.6))
gauge_sphere = bpy.context.active_object
gauge_sphere.name = 'PressureGaugeCase'
gauge_sphere.data.materials.append(BRASS)
gauge_sphere.parent = root
# Dial: 3 material bands (red top / amber middle / green bottom), flat discs
# proud of the case, facing −Y (glTF +Z).
band_mats = (GRED, GAMBER, GGREEN)
band_h = (0.32, 0.06, -0.22)
for bm, bh in zip(band_mats, band_h):
    band = cyl(f'GaugeBand_{bm.name}', 0.42 if bm is GAMBER else 0.5, 0.06,
               (-1.6, -1.18, 2.6 + bh), bm, rot=(math.pi / 2, 0, 0))
    band.parent = root
# Needle pivot group at the dial center (pivots about its local Z).
needle = bpy.data.objects.new('GaugeNeedle', None)
needle.location = (-1.6, -1.24, 2.6)
scene.collection.objects.link(needle)
needle.parent = root
nshaft = box('GaugeNeedleShaft', 0.03, 0.05, 0.4, (0, 0, 0.16), IRON)
nshaft.parent = needle
ntip = box('GaugeNeedleTip', 0.02, 0.03, 0.12, (0, 0, 0.4), IRON)
ntip.parent = needle
nbase = cyl('GaugeNeedleHub', 0.06, 0.06, (0, 0, 0), BRASS, verts=10)
nbase.parent = needle
# Tripod legs down to the manifold.
for tag, dx, dy in (('L', -0.35, -0.3), ('R', 0.35, -0.3), ('B', 0, 0.3)):
    leg = cyl(f'GaugeTripodLeg_{tag}', 0.05, 1.7,
              (-1.6 + dx, -0.7 + dy * 0.4, 1.7), IRON,
              rot=(0.35 * math.copysign(1, dy) if dy else 0,
                   -0.25 * math.copysign(1, dx) if dx else 0, 0), verts=8)
    leg.parent = root

# ------------------------------------------------------------ LockBolt (front-right of body)
bolt = box('LockBolt', 0.3, 0.12, 0.18, (0.6, -0.85, 1.7), BRASS)
bolt.parent = root
lever = bpy.data.objects.new('LockLever', None)
lever.location = (0.6, -0.9, 1.9)
scene.collection.objects.link(lever)
lever.parent = root
larm = box('LockLeverArm', 0.06, 0.06, 0.4, (0, 0, 0.18), BRASS)
larm.parent = lever
spring = cyl('LockSpring', 0.05, 0.25, (0.6, -0.9, 1.55), IRON, verts=8)
spring.parent = root

# ------------------------------------------------------------ InjectionNode
empty('InjectionNode', (-1.6, -1.7, 2.6)).parent = root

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
print('PROP-N2-04 master valve exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'master valve tris: {tris}')
