"""PROP-N2-01 — monumental boiler (prop.n2.boiler).

Builds the N2 steam boiler per docs/blender/props/PROP-N2-01-caldera.md and
exports public/models/props/n2-boiler.glb (Draco level 7).
Run: Blender -b -P scripts/blender/prop06_n2_boiler.py

Ø6.0 m × 9.0 m tall, origin at the base center. Named nodes per the prompt:
GaugeLevel, SteamVent, InjectionNode. Placed in level-02 as monumental hall
backdrop sunk into the north wall (walk-through sliver, same convention as
the HITO-03 silhouette card it replaces) — registry collider 'none'.
"""
import math

import bpy

OUT_GLB = 'public/models/props/n2-boiler.glb'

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


STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.45, 0.85)
BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
FIRE = mat('FUR_Mat_FireGlow', '#D86A2A', 0.6, 0.0, emissive='#D86A2A', emit_strength=1.5)


def box(name, sx, sy, sz, loc, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob


def cyl(name, r, depth, loc, material, rot=(0, 0, 0), verts=24):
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


root = bpy.data.objects.new('FUR_N2_01_Boiler', None)
scene.collection.objects.link(root)

# ------------------------------------------------------------- BoilerBody
body = cyl('BoilerBody', 3.0, 9.0, (0, 4.5, 0), STEEL, verts=32)
body.parent = root
# 3 reinforcement rings (relief 0.1).
for i, y in enumerate((2.2, 4.5, 6.8)):
    ring = cyl(f'ReinforceRing_{i}', 3.08, 0.22, (0, y, 0), STEEL, verts=32)
    ring.parent = root
# Rivet bands at the joints (low-poly hex studs, 2 rows per ring).
idx = 0
for y in (2.2, 4.5, 6.8):
    for s in range(20):
        a = s * math.pi * 2 / 20
        stud = cyl(f'Rivet_{idx}', 0.05, 0.08, (3.0 * math.cos(a), y + 0.12,
                                                3.0 * math.sin(a)), STEEL,
                   rot=(0, a, 0), verts=6)
        stud.parent = root
        idx += 1

# ------------------------------------------------------------- FireDoor (front = Blender −Y = glTF +Z)
door_rim = cyl('FireDoor', 1.0, 0.25, (0, -2.95, 1.3), STEEL,
               rot=(math.pi / 2, 0, 0), verts=24)
door_rim.parent = root
glow = cyl('FireDoorGlow', 0.85, 0.1, (0, -3.05, 1.3), FIRE,
           rot=(math.pi / 2, 0, 0), verts=24)
glow.parent = root
for i in range(5):
    bar = box(f'FireDoorBar_{i}', 0.08, 0.06, 1.6,
              (-0.6 + i * 0.3, -3.12, 1.3), STEEL)
    bar.parent = root

# ------------------------------------------------------------- WaterGauge (front)
gy = -3.02
for i, h in enumerate((1.15, 1.95)):
    fit = cyl(f'GaugeFitting_{i}', 0.09, 0.12, (0.95, gy, h), BRASS,
              rot=(math.pi / 2, 0, 0), verts=12)
    fit.parent = root
tube = cyl('GaugeGlass', 0.06, 0.8, (0.95, gy, 1.55), BRASS,
           rot=(math.pi / 2, 0, 0), verts=12)
tube.parent = root
frame = box('GaugeFrame', 0.24, 0.04, 1.0, (0.95, gy - 0.12, 1.55), BRASS)
frame.parent = root
empty('GaugeLevel', (0.95, gy - 0.14, 1.55)).parent = root
# Feed pipes from gauge into the body (along +y toward the shell).
for h in (1.15, 1.95):
    pipe = cyl(f'GaugePipe_{h}', 0.05, 2.1, (0.95, gy + 1.05, h), BRASS,
               rot=(math.pi / 2, 0, 0), verts=8)
    pipe.parent = root

# ------------------------------------------------------------- SafetyValves
sv1 = cyl('SafetyValve_0', 0.22, 0.5, (-1.1, 8.9, 0.6), BRASS, verts=12)
sv1.parent = root
sv2 = cyl('SafetyValve_1', 0.18, 0.4, (-1.1, 9.35, 0.6), BRASS, verts=12)
sv2.parent = root
arm = box('SafetyArm', 0.9, 0.06, 0.08, (-1.55, 9.6, 0.6), BRASS)
arm.parent = root
weight = box('SafetyWeight', 0.18, 0.18, 0.12, (-1.95, 9.66, 0.6), STEEL)
weight.parent = root

# ------------------------------------------------------------- MaintenanceLadder (−x side)
for i in range(11):
    y = 0.6 + i * 0.45
    rung = cyl(f'LadderRung_{i}', 0.03, 0.5, (-3.08, y, 0), BRASS,
               rot=(0, math.pi / 2, 0), verts=8)
    rung.parent = root
for side in (-0.25, 0.25):
    rail = cyl(f'LadderRail_{side}', 0.035, 5.0, (-3.08, 2.8, side), BRASS,
               verts=8)
    rail.parent = root
# Hoop guard (torus segment approximated by a low-poly torus).
hoop = bpy.ops.mesh.primitive_torus_add(major_radius=0.4, minor_radius=0.025,
                                        major_segments=12, minor_segments=6,
                                        location=(-3.08, 5.6, 0))
hoop_obj = bpy.context.active_object
hoop_obj.name = 'LadderHoop'
hoop_obj.rotation_euler = (math.pi / 2, 0, math.pi / 2)
hoop_obj.data.materials.append(BRASS)
hoop_obj.parent = root

# ------------------------------------------------------------- TopDome + chimney
bpy.ops.mesh.primitive_uv_sphere_add(radius=3.0, segments=24, ring_count=12,
                                     location=(0, 9.0, 0))
dome = bpy.context.active_object
dome.name = 'TopDome'
bpy.ops.object.shade_smooth()
bpy.ops.object.modifier_add(type='SUBSURF')
dome.data.materials.append(STEEL)
# Cut visual: half-dome via a clipping box is overkill; sink the sphere so the
# lower half is inside the body (body top closes it).
dome.location = (0, 8.6, 0)
dome.parent = root
chimney = cyl('SteamChimney', 0.4, 1.2, (0, 11.3, 0), STEEL, verts=16)
chimney.parent = root
empty('SteamVent', (0, 11.95, 0)).parent = root

# ------------------------------------------------------------- InjectionNode
empty('InjectionNode', (0.95, -3.6, 1.55)).parent = root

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
print('PROP-N2-01 boiler exported OK')

tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'boiler tris: {tris}')
