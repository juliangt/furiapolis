"""ENM-05 — MOLOCH-DEL-PLATA (final boss: core + 4 ring walkways).

Builds the boss per docs/blender/enemigos/ENM-05-moloch.md and exports the
5 glb files of the issue-#17 Part 1 asset:

  public/models/boss/moloch-core.glb      (armillary heart, <= 40k tris)
  public/models/boss/moloch-ring-a..d.glb (walkway rings, <= 6k tris each)

GEOMETRY NOTE (normative SPEC 08 §6 reconciliation): the prompt's variant
diameters (18/26/34/42, band 3 m) leave only ~1 m clear slots between ring
edges, but SPEC 08 §6 rule 1 is NORMATIVE per issue #17: the clear jump gap
between consecutive ring edges must be 4 m (at the 4.16 m run-jump limit,
"rings are never the path"). With the Ø12 core flush at ring A's inner edge
and a constant 3 m band, the only consistent layout is:

  ring A radii 6-9  · gap 4 · B 13-16 · gap 4 · C 20-23 · gap 4 · D 27-30

so the rings are exported at their TRUE sizes (constant band, NOT scaled
copies of one base — a scaled base would widen the band beyond walkable
width). The engine mounts each ring 1:1 (scale 1, the Blender-export
convention).

Node hierarchy (prompt-exact names):
  FUR_ENM_05_MolochCore → CoreSphere / HeartPulse (empty) / HeartNode
  (empty, center) / SuspensionNode (empty, top) / ArmillaryBand_A/B/C /
  ValveRing (Valve_01..12) / LaserEmitters (Laser_01/02) / CageFrame
  FUR_ENM_05_MolochRing → RingWalkway / Railings / SupportSpokes /
  RegulatorSocket (at angle 0°, +X)

Ring origin: ring CENTER, Blender Z = spin axis (glTF Y-up conversion keeps
it the engine spin axis). Core origin: sphere center.

Run:
  Blender -b -P scripts/blender/enm05_moloch.py                # build + export
  Blender -b -P scripts/blender/enm05_moloch.py -- --silhouette out.png
"""

import math
import os
import sys

import bmesh
import bpy

try:
    _path_dir = os.path.dirname(os.path.abspath(__file__))
except NameError:  # exec()ed in-process (no __file__)
    _path_dir = os.path.dirname(os.path.abspath(sys.argv[-1]))
if _path_dir not in sys.path:
    sys.path.insert(0, _path_dir)
from paths import out_path


OUT_DIR = out_path('public/models/boss/')

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SILHOUETTE_OUT = argv[argv.index('--silhouette') + 1] if '--silhouette' in argv else None

RING_SPECS = (
    # (suffix, inner radius, outer radius) — band 3 m, 4 m clear gaps.
    ('a', 6.0, 9.0),
    ('b', 13.0, 16.0),
    ('c', 20.0, 23.0),
    ('d', 27.0, 30.0),
)
BAND = 3.0


# ---------------------------------------------------------------- scene reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0


# ---------------------------------------------------------------- materials
def mat(name, hexcol, rough, metal, alpha=1.0, emissive=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1.0]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if 'Alpha' in bsdf.inputs:
        bsdf.inputs['Alpha'].default_value = alpha
    if alpha < 1.0:
        m.blend_method = 'BLEND'
    if emissive > 0 and 'Emission Strength' in bsdf.inputs:
        bsdf.inputs['Emission Strength'].default_value = emissive
        bsdf.inputs['Emission Color'].default_value = c
    return m


M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
M_IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.5, 0.8)
M_GLASS = mat('FUR_Mat_GlassMolten', '#E8A33D', 0.15, 0.0, alpha=0.5, emissive=1.2)
M_STEEL = mat('FUR_Mat_SteelPolished', '#8A9096', 0.2, 1.0)
M_RIVETED = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.45, 0.85)


# ---------------------------------------------------------------- helpers
def link(parent, o, loc=(0, 0, 0)):
    if parent is not None:
        o.parent = parent
        o.matrix_parent_inverse = parent.matrix_world.inverted()
    o.location = loc
    return o


def cyl(name, r, depth, verts, parent, loc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.rotation_euler = rot
    return link(parent, o)


def torus(name, major, minor, segs, parent, loc, rot):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=segs, minor_segments=8, major_radius=major, minor_radius=minor,
        location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    return link(parent, o)


def ico(name, r, subdiv, parent, loc):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=r, location=loc)
    o = bpy.context.active_object
    o.name = name
    return link(parent, o)


def empty(name, parent, loc=(0, 0, 0), size=0.1):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = size
    scene.collection.objects.link(e)
    return link(parent, e, loc)


def annulus_mesh(name, r_in, r_out, thickness, segs, parent):
    """Flat annular walkway band (top + bottom + walls) via bmesh."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    top_outer = []
    top_inner = []
    for i in range(segs):
        a0 = 2 * math.pi * i / segs
        a1 = 2 * math.pi * (i + 1) / segs
        top_outer.append(bm.verts.new((math.cos(a0) * r_out, math.sin(a0) * r_out, thickness / 2)))
        top_inner.append(bm.verts.new((math.cos(a0) * r_in, math.sin(a0) * r_in, thickness / 2)))
    # top ring faces
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((top_outer[i], top_outer[j], top_inner[j], top_inner[i]))
    bm.faces.ensure_lookup_table()
    face = bm.faces[0]
    ret = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, verts=[v for v in ret['geom'] if isinstance(v, bmesh.types.BMVert)],
                        vec=(0, 0, -thickness))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(o)
    return link(parent, o)


def export(root, filepath, label):
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')

    def walk(o):
        yield o
        for c in o.children:
            yield from walk(c)

    for o in walk(root):
        o.select_set(True)

    if SILHOUETTE_OUT:
        return  # silhouettes rendered once at the end
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_draco_mesh_compression_enable=False,
        export_cameras=False,
        export_lights=False,
    )
    meshes = [o for o in walk(root) if o.type == 'MESH']
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
    print(f'{label}: {tris} tris -> {filepath}')


def count_tris(root):
    def walk(o):
        yield o
        for c in o.children:
            yield from walk(c)

    meshes = [o for o in walk(root) if o.type == 'MESH']
    return sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)


# ================================================================ PART A — CORE
def build_core():
    root = empty('FUR_ENM_05_MolochCore', None, size=0.5)

    # HeartNode: exact center (the game absorbs the chaotic frequency here).
    empty('HeartNode', root, (0, 0, 0), 0.25)

    # CoreSphere: translucent molten-glass heart Ø6 m with geometric fracture
    # reliefs (12 small inset brass plates glued to the surface).
    sphere = ico('CoreSphere', 3.0, 2, root, (0, 0, 0))
    sphere.data.materials.append(M_GLASS)
    for i in range(12):
        a = 2 * math.pi * i / 12
        plate = ico(f'Fracture_{i + 1:02d}', 0.3, 1, root,
                    (math.cos(a) * 3.05, math.sin(a) * 3.05, 0))
        plate.data.materials.append(M_BRASS)

    # HeartPulse: empty the beat animation drives (scale pulsation).
    empty('HeartPulse', root, (0, 0, 0), 0.4)

    # SuspensionNode: top anchor toward the dome.
    empty('SuspensionNode', root, (0, 0, 6.5), 0.3)
    susp = cyl('SuspensionRod', 0.1, 1.2, 8, root, (0, 0, 6.0))
    susp.data.materials.append(M_IRON)

    # ArmillaryBand_A/B/C: interlocked brass bands Ø9 m (meridian, equator,
    # diagonal), engraved look via 8 rivet cubes per band.
    band_planes = (
        ('ArmillaryBand_A', (math.pi / 2, 0, 0)),  # XZ meridian
        ('ArmillaryBand_B', (0, 0, 0)),            # XY equator
        ('ArmillaryBand_C', (0, math.pi / 4, 0)),  # diagonal
    )
    for name, rot in band_planes:
        band = torus(name, 4.5, 0.18, 48, root, (0, 0, 0), rot)
        band.data.materials.append(M_BRASS)
        for b in range(8):
            ang = b * math.pi / 4
            rivet = cyl(f'{name}_Rivet_{b + 1:02d}', 0.06, 0.12, 6, root,
                        (math.cos(ang) * 4.5, math.sin(ang) * 4.5, 0),
                        (ang, 0, 0))
            rivet.data.materials.append(M_IRON)

    # ValveRing: 12 steam valves (Ø0.6 m) around the equator.
    valve_ring = empty('ValveRing', root, (0, 0, 0))
    for i in range(12):
        a = 2 * math.pi * i / 12
        holder = empty(f'Valve_{i + 1:02d}', valve_ring,
                       (math.cos(a) * 4.5, math.sin(a) * 4.5, 0), 0.15)
        body = cyl(f'ValveBody_{i + 1:02d}', 0.3, 0.5, 10, holder,
                   (0.45, 0, 0), (0, math.pi / 2, 0))
        body.data.materials.append(M_IRON)
        wheel = torus(f'ValveWheel_{i + 1:02d}', 0.28, 0.05, 12, holder,
                      (0.7, 0, 0), (0, math.pi / 2, 0))
        wheel.data.materials.append(M_STEEL)

    # LaserEmitters: 2 opposed front emitters Ø0.4 m on the equatorial band.
    lasers = empty('LaserEmitters', root, (0, 0, 0))
    for i in range(2):
        a = math.pi * i  # 0° and 180°, opposed
        holder = empty(f'Laser_{i + 1:02d}', lasers,
                       (math.cos(a) * 4.5, math.sin(a) * 4.5, 0), 0.15)
        lens = cyl(f'LaserLens_{i + 1:02d}', 0.2, 0.6, 10, holder,
                   (0.5, 0, 0), (0, math.pi / 2, 0))
        lens.data.materials.append(M_STEEL)

    # CageFrame: 8 slightly tilted structural rods (Ø0.08 m) with bearings
    # top and bottom holding the whole armillary.
    cage = empty('CageFrame', root, (0, 0, 0))
    for i in range(8):
        a = 2 * math.pi * i / 8
        tilt = 0.12
        rod = cyl(f'CageRod_{i + 1:02d}', 0.04, 11.0, 6, cage,
                  (math.cos(a) * 5.2 * 0.5 * 2 * 0.25 + math.cos(a) * 1.0, math.sin(a) * 1.0, 0),
                  (tilt * math.sin(a), tilt * math.cos(a), 0))
        rod.data.materials.append(M_IRON)
        for y in (-4.5, 4.5):
            bearing = cyl(f'CageBearing_{i + 1:02d}_{"T" if y > 0 else "B"}', 0.12, 0.3, 8,
                          cage, (math.cos(a) * 1.0, math.sin(a) * 1.0, y))
            bearing.data.materials.append(M_STEEL)
    return root


# ================================================================ PART B — RING
def build_ring(suffix, r_in, r_out):
    root = empty(f'FUR_ENM_05_MolochRing_{suffix.upper()}', None, size=0.5)
    r_mid = (r_in + r_out) / 2
    deck_top = 0.3  # thickness 0.6

    # RingWalkway: annular ribbed band (joint plate every 30°).
    walk = annulus_mesh('RingWalkway', r_in, r_out, 0.6, 64, root)
    walk.data.materials.append(M_RIVETED)
    for i in range(12):
        a = 2 * math.pi * i / 12
        rib = cyl(f'WalkRib_{i + 1:02d}', 0.08, r_out - r_in - 0.3, 6, walk,
                  (math.cos(a) * r_mid, math.sin(a) * r_mid, deck_top - 0.02),
                  (0, math.pi / 2, a))
        rib.data.materials.append(M_IRON)

    # Railings: iron posts + top rails on both edges (36 posts each).
    railings = empty('Railings', root, (0, 0, 0))
    for edge_r in (r_in + 0.15, r_out - 0.15):
        tag = 'In' if edge_r == r_in + 0.15 else 'Out'
        for i in range(36):
            a = 2 * math.pi * i / 36
            post = cyl(f'RailPost_{tag}_{i + 1:02d}', 0.035, 0.9, 6, railings,
                       (math.cos(a) * edge_r, math.sin(a) * edge_r, deck_top + 0.45))
            post.data.materials.append(M_IRON)
        rail = torus(f'RailTop_{tag}', edge_r, 0.04, 64, railings, (0, 0, deck_top + 0.9), (0, 0, 0))
        rail.data.materials.append(M_IRON)

    # SupportSpokes: 8 short radial stubs with bearings (the core sits flush
    # at ring A's inner edge, so spokes are stubs, not full-radial beams).
    spokes = empty('SupportSpokes', root, (0, 0, 0))
    for i in range(8):
        a = 2 * math.pi * i / 8
        spoke = cyl(f'Spoke_{i + 1:02d}', 0.09, 0.7, 6, spokes,
                    (math.cos(a) * (r_in - 0.35), math.sin(a) * (r_in - 0.35), 0),
                    (0, math.pi / 2, a))
        spoke.data.materials.append(M_IRON)
        bearing = cyl(f'SpokeBearing_{i + 1:02d}', 0.16, 0.2, 8, spokes,
                      (math.cos(a) * (r_in - 0.7), math.sin(a) * (r_in - 0.7), 0))
        bearing.data.materials.append(M_STEEL)

    # RegulatorSocket: Ø1.2 m pedestal sunk in the deck at angle 0° (+X).
    socket = empty('RegulatorSocket', root, (r_mid, 0, 0), 0.3)
    base = cyl('RegulatorSocketBase', 0.6, 0.25, 12, socket, (0, 0, deck_top + 0.125))
    base.data.materials.append(M_IRON)
    collar = cyl('RegulatorSocketCollar', 0.4, 0.3, 12, socket, (0, 0, deck_top + 0.4))
    collar.data.materials.append(M_STEEL)
    return root


# ---------------------------------------------------------------- build + export
core_root = build_core()
ring_roots = [build_ring(s, ri, ro) for (s, ri, ro) in RING_SPECS]

if SILHOUETTE_OUT:
    # One overview silhouette: hide the rings, frame the core.
    for r in ring_roots:
        for o in r.children:
            o.hide_render = True
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'FLAT'
    scene.display.shading.color_type = 'SINGLE'
    scene.display.shading.single_color = (0, 0, 0)
    scene.display.shading.background_type = 'WORLD'
    scene.render.resolution_x = 960
    scene.render.resolution_y = 640
    scene.render.filepath = SILHOUETTE_OUT
    scene.world = bpy.data.worlds.new('SilWhite')
    scene.world.color = (1, 1, 1)
    cam_data = bpy.data.cameras.new('SilCam')
    cam = bpy.data.objects.new('SilCam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (9, -11, 6)
    cam_data.lens = 50
    target = bpy.data.objects.new('SilTarget', None)
    target.location = (0, 0, 0)
    scene.collection.objects.link(target)
    con = cam.constraints.new(type='TRACK_TO')
    con.target = target
    scene.camera = cam
    bpy.ops.render.render(write_still=True)
    print(f'silhouette rendered to {SILHOUETTE_OUT}')
    raise SystemExit(0)

os.makedirs(OUT_DIR, exist_ok=True)
export(core_root, OUT_DIR + 'moloch-core.glb', 'MolochCore')
print(f'Core tris: {count_tris(core_root)} (budget 40000)')
for root, (suffix, _ri, _ro) in zip(ring_roots, RING_SPECS):
    export(root, OUT_DIR + f'moloch-ring-{suffix}.glb', f'MolochRing{suffix.upper()}')
    print(f'Ring {suffix} tris: {count_tris(root)} (budget 6000)')
total = count_tris(core_root) + sum(count_tris(r) for r in ring_roots)
print(f'Boss total tris: {total} (issue budget 60000)')
