"""CHR-04 — Tubo acústico de Clara (prop.voice-tube).

Builds the wall-mounted brass voice-tube station per
docs/blender/personajes/CHR-04-tubo-acustico.md and exports
public/models/props/voice-tube.glb (Draco level 7, same headless route as
chr02_diapason.py):

  - exact node names from the prompt: WallBracket, Horn, TubeRun,
    OpenLever, GuildPlate, VoiceNode (empty); single root
    FUR_CHR_04_VoiceTube;
  - origin at the base center of the wall bracket, asset faces +Y
    (mounts against a wall whose plane is Y = 0);
  - static meshes merged BY MATERIAL into one mesh per material (same perf
    route as chr02_diapason.py); the named nodes stay as empty transforms so
    the acceptance node list is intact and the engine can anchor audio/glow
    to VoiceNode.

Prompt deviations:
  - Draco level 7 always (established pipeline route) instead of the
    prompt's "draco: false if < 200 KB" note; registry draco: true.

Run:
  Blender -b -P scripts/blender/chr04_voice_tube.py              # build + export
  Blender -b -P scripts/blender/chr04_voice_tube.py -- --preview out.png
                                                                 # styled render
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
import bmesh
from mathutils import Vector

OUT_GLB = out_path('public/models/props/voice-tube.glb')

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW_OUT = None
if '--preview' in argv:
    PREVIEW_OUT = argv[argv.index('--preview') + 1]

# ---------------------------------------------------------------- clean scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

# ---------------------------------------------------------------- materials
def mat(name, hexcol, rough, metal, emission=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emission > 0.0:
        bsdf.inputs['Emission Color'].default_value = c
        bsdf.inputs['Emission Strength'].default_value = emission
    return m

M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
M_COPPER = mat('FUR_Mat_CopperWire', '#8A5A32', 0.4, 0.85)
M_IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.55, 0.7)

# ---------------------------------------------------------------- helpers
def box(name, sx, sy, sz, loc, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob


def cyl(name, r, depth, loc, material, rot=(0, 0, 0), verts=12, smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth,
                                        location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    if smooth:
        bpy.ops.object.shade_smooth()
    ob.data.materials.append(material)
    return ob


def cone(name, r1, r2, depth, loc, material, rot=(0, 0, 0), verts=16):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2,
                                    depth=depth, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    bpy.ops.object.shade_smooth()
    ob.data.materials.append(material)
    return ob


def torus(name, major, minor, loc, material, rot=(0, 0, 0),
          major_segments=16, minor_segments=6):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor,
                                     major_segments=major_segments,
                                     minor_segments=minor_segments,
                                     location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    bpy.ops.object.shade_smooth()
    ob.data.materials.append(material)
    return ob


def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.03
    e.empty_display_type = 'PLAIN_AXES'
    e.location = loc
    scene.collection.objects.link(e)
    if parent:
        e.parent = parent
        e.matrix_parent_inverse = parent.matrix_world.inverted()
    return e


def link(child, parent):
    """Parent keeping the child's world transform (offset parents)."""
    bpy.context.view_layer.update()
    child.parent = parent
    child.matrix_parent_inverse = parent.matrix_world.inverted()
    return child


def tube_mesh(name, points, radius, material, segments=8):
    """Swept tube along a polyline (catenary run of TubeRun)."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    up = None
    rings = []
    for i, p in enumerate(points):
        p = Vector(p)
        if i == 0:
            d = (Vector(points[1]) - p).normalized()
        elif i == len(points) - 1:
            d = (p - Vector(points[-2])).normalized()
        else:
            d = (Vector(points[i + 1]) - Vector(points[i - 1])).normalized()
        # stable frame: reference axis least aligned with the tangent
        ref = Vector((1, 0, 0))
        if abs(d.x) > 0.9:
            ref = Vector((0, 1, 0))
        u = d.cross(ref).normalized()
        v = d.cross(u).normalized()
        ring = []
        for s in range(segments):
            a = 2 * math.pi * s / segments
            vert = bm.verts.new(p + radius * (math.cos(a) * u + math.sin(a) * v))
            ring.append(vert)
        if up is not None:
            for s in range(segments):
                s2 = (s + 1) % segments
                bm.faces.new((up[s], up[s2], ring[s2], ring[s]))
        up = ring
        rings.append(ring)
    # end caps
    bm.faces.new(tuple(reversed(rings[0])))
    bm.faces.new(tuple(rings[-1]))
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    ob = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(ob)
    ob.data.materials.append(material)
    return ob


# Local frame: origin at base center of the wall bracket; wall plane Y = 0;
# asset faces +Y; height along +Z (total station ~0.9 m, ~0.6 m deep with
# the horn mouth at the +Y extreme).

# ---------------------------------------------------------------- WallBracket
bracket = empty('WallBracket')
# mural plate 0.25 (X) x 0.35 (Z) x 0.04, on the wall (y 0..0.04)
plate = box('BracketPlate', 0.25, 0.04, 0.35, (0, 0.02, 0.175), M_IRON)
plate.parent = bracket
for sx in (-1, 1):
    for sz in (-1, 1):
        bolt = cyl(f'BracketBolt_{sx}_{sz}', 0.012, 0.02,
                   (sx * 0.09, 0.045, 0.175 + sz * 0.13), M_IRON,
                   rot=(1.5708, 0, 0), verts=6)
        bolt.parent = bracket
# horizontal forged arm: plate -> horn throat, at horn axis height z = 0.5
arm = box('BracketArm', 0.045, 0.30, 0.045, (0, 0.19, 0.5), M_IRON)
arm.parent = bracket
# diagonal gusset for readability of the forged-iron look
gusset = box('BracketGusset', 0.03, 0.16, 0.03, (0, 0.10, 0.42), M_IRON,
             rot=(0, -0.85, 0))
gusset.parent = bracket

# ---------------------------------------------------------------- Horn
# Brass trumpet: Ø0.28 mouth -> Ø0.06 throat, 0.4 m long, axis +Y at z = 0.5.
horn = empty('Horn', loc=(0, 0.38, 0.5))
throat_y, mouth_y = 0.18, 0.58
bell = cone('HornBell', 0.14, 0.03, mouth_y - throat_y,
            (0, (throat_y + mouth_y) / 2, 0.5), M_BRASS,
            rot=(1.5708, 0, 0), verts=16)
link(bell, horn)
lip = torus('HornLipRing', 0.138, 0.012, (0, mouth_y - 0.004, 0.5), M_BRASS,
            rot=(0, 1.5708, 0))
link(lip, horn)
# throat collar joining the bell to the arm
collar = cyl('HornCollar', 0.038, 0.05, (0, throat_y - 0.02, 0.5), M_BRASS,
             rot=(1.5708, 0, 0), verts=12)
link(collar, horn)

# ---------------------------------------------------------------- TubeRun
# Copper Ø0.05 leaving behind the bell, rising in a catenary to a bronze
# socket against the wall (the tube "disappears" into the wall).
tube = empty('TubeRun')
run = tube_mesh('TubeCopper',
                [(0, 0.10, 0.52), (0, 0.15, 0.66), (0, 0.115, 0.78),
                 (0, 0.05, 0.87)],
                0.025, M_COPPER)
run.parent = tube
socket = cyl('TubeSocket', 0.045, 0.09, (0, 0.035, 0.90), M_BRASS,
             rot=(1.5708, 0, 0), verts=12)
socket.parent = tube

# ---------------------------------------------------------------- OpenLever
# Brass "open line" handle 0.18 over a quadrant with 2 notched positions,
# mounted on the mural plate at z ~ 0.28.
lever = empty('OpenLever', loc=(0, 0.07, 0.28))
quadrant = cyl('LeverQuadrant', 0.06, 0.015, (0, 0, 0), M_IRON,
               rot=(1.5708, 0, 0), verts=16)
quadrant.parent = lever
# notches (relief marks for ABIERTA / CERRADA)
for i, ang in enumerate((-0.5, 0.5)):
    notch = box(f'LeverNotch_{i}', 0.012, 0.02, 0.012,
                (math.sin(ang) * 0.048, -0.004, math.cos(ang) * 0.048),
                M_BRASS, rot=(0, -ang, 0))
    notch.parent = lever
handle = box('LeverHandle', 0.022, 0.03, 0.18, (0, 0.01, 0.09), M_BRASS,
             rot=(0.5, 0, 0))
handle.parent = lever
knob = cyl('LeverKnob', 0.018, 0.03, (0, 0.05, 0.17), M_BRASS,
                    verts=10)
knob.parent = lever

# ---------------------------------------------------------------- GuildPlate
# Ø0.14 engraved plate with the Guild tuning-fork emblem in relief (no text).
pl = empty('GuildPlate', loc=(0, 0.05, 0.42))
disc = cyl('PlateDisc', 0.07, 0.012, (0, 0, 0), M_BRASS,
           rot=(1.5708, 0, 0), verts=20)
disc.parent = pl
ring = torus('PlateRing', 0.06, 0.006, (0, 0.007, 0), M_BRASS,
             rot=(1.5708, 0, 0))
ring.parent = pl
# tuning-fork emblem: stem + two prongs, raised 0.008
stem = box('PlateEmblemStem', 0.012, 0.008, 0.05, (0, 0.009, -0.02), M_BRASS)
stem.parent = pl
for sx in (-1, 1):
    prong = box(f'PlateEmblemProng_{sx}', 0.012, 0.008, 0.04,
                (sx * 0.016, 0.009, 0.02), M_BRASS)
    prong.parent = pl
joiner = box('PlateEmblemJoin', 0.044, 0.008, 0.012, (0, 0.009, 0.002), M_BRASS)
joiner.parent = pl

# ---------------------------------------------------------------- VoiceNode
# Empty inside the bell mouth: audio + glow anchor when Clara speaks.
voice = empty('VoiceNode', loc=(0, 0.52, 0.5))

# ---------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_CHR_04_VoiceTube', None)
root.empty_display_size = 0.1
scene.collection.objects.link(root)
for node in (bracket, horn, tube, lever, pl, voice):
    node.parent = root


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


# ---------------------------------------------------------------- merge pass
# Same perf route as chr02_diapason.py: only VoiceNode stays a separate
# (empty) node; every static mesh merges BY MATERIAL into one mesh per
# material, parented to the root. The named prompt nodes remain as empty
# transforms so the acceptance node list is intact.
mergeable = [o for o in walk(root) if o.type == 'MESH']
by_material = {}
for o in mergeable:
    slot = o.data.materials[0].name if o.data.materials else 'default'
    by_material.setdefault(slot, []).append(o)

# Bake every mergeable mesh into world space first: clear parent keeping the
# visual transform, then apply it — transform_apply alone only clears the
# local channels and would lose the offset-parent transform on re-parent.
bpy.ops.object.select_all(action='DESELECT')
for o in mergeable:
    o.select_set(True)
bpy.context.view_layer.objects.active = mergeable[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.select_all(action='DESELECT')

for mat_name, objs in sorted(by_material.items()):
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    merged = bpy.context.active_object
    merged.name = f'VoiceTubeStatic_{mat_name}'
    bpy.ops.object.select_all(action='DESELECT')
    merged.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    merged.parent = root
    print(f'merge pass: {len(objs)} meshes -> 1 ({mat_name})')

bpy.ops.object.select_all(action='DESELECT')

# ---------------------------------------------------------------- export
for o in walk(root):
    o.select_set(True)

if PREVIEW_OUT:
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = 960
    scene.render.resolution_y = 720
    scene.render.filepath = PREVIEW_OUT
    world = bpy.data.worlds.new('PrevWorld')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.9, 0.89, 0.86, 1)
    scene.world = world
    sun_data = bpy.data.lights.new('PrevSun', type='SUN')
    sun_data.energy = 3.0
    sun = bpy.data.objects.new('PrevSun', sun_data)
    sun.rotation_euler = (0.8, 0.2, 0.6)
    scene.collection.objects.link(sun)
    cam_data = bpy.data.cameras.new('PrevCam')
    cam = bpy.data.objects.new('PrevCam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (1.3, -1.7, 1.0)
    cam_data.lens = 50
    target = bpy.data.objects.new('PrevTarget', None)
    target.location = (0, 0.3, 0.42)
    scene.collection.objects.link(target)
    con = cam.constraints.new(type='TRACK_TO')
    con.target = target
    scene.camera = cam
    bpy.ops.render.render(write_still=True)
    print(f'preview rendered to {PREVIEW_OUT}')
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
    )
    print('CHR-04 exported OK')

# report tri count of the source meshes
tris = 0
for o in walk(root):
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'VoiceTube tris (pre-export): {tris}')
