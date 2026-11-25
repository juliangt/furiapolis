"""CHR-05 — Pantalla de proyección de Vance (prop.vance-screen).

Builds the monumental Art-Deco facade projection screen per
docs/blender/personajes/CHR-05-pantalla-vance.md and exports
public/models/props/vance-screen.glb (Draco level 7, same headless route as
chr02_diapason.py):

  - exact node names from the prompt: ScreenSurface, FrameDeco, BackTruss,
    ProjectorPods, StatusLamps, ScreenNode (empty); single root
    FUR_CHR_05_VanceScreen;
  - 4.0 m (X) x 3.0 m (Z) panel, 0.5 m deep; origin at the center of the
    back face (wall plane Y = 0, the screen faces +Y) — fits the KIT-19
    facade module (4 m) with no adjustment;
  - ScreenSurface is a single flat/curved mesh with a neutral dark glass
    material — the engine overlays Vance's face/text content on it;
  - static meshes merged BY MATERIAL into one mesh per material (same perf
    route as chr02_diapason.py); named nodes stay as empty transforms.

Prompt deviations: none of substance (the "3.0 m (Z) high" wording is read
as height along Blender +Z, depth along +Y per the origin clause).

Run:
  Blender -b -P scripts/blender/chr05_vance_screen.py              # build + export
  Blender -b -P scripts/blender/chr05_vance_screen.py -- --preview out.png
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

OUT_GLB = out_path('public/models/props/vance-screen.glb')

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

M_BRONZE = mat('FUR_Mat_BronzeDark', '#6E5A28', 0.4, 0.85)
M_STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.5, 0.7)
M_GLASS = mat('FUR_Mat_GlassScreen', '#D8D4C8', 0.9, 0.0, emission=0.1)
M_AMBER = mat('FUR_Mat_GlassAmber', '#D8B84A', 0.3, 0.0, emission=2.0)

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


def sphere(name, r, loc, material, segments=12, ring_count=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=ring_count,
                                         radius=r, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    bpy.ops.object.shade_smooth()
    ob.data.materials.append(material)
    return ob


def link(child, parent):
    """Parent keeping the child's world transform (offset parents)."""
    bpy.context.view_layer.update()
    child.parent = parent
    child.matrix_parent_inverse = parent.matrix_world.inverted()
    return child


def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.05
    e.empty_display_type = 'PLAIN_AXES'
    e.location = loc
    scene.collection.objects.link(e)
    if parent:
        e.parent = parent
        e.matrix_parent_inverse = parent.matrix_world.inverted()
    return e


# Local frame: origin at the center of the back face; wall plane Y = 0;
# screen faces +Y; width X 4.0 m (x -2..2), height Z 3.0 m (z -1.5..1.5),
# depth Y 0..0.5 m.
W, H, D = 4.0, 3.0, 0.5
FRAME = 0.3
CURVE = 0.15  # sagitta of the curved glass

# ---------------------------------------------------------------- ScreenSurface
# Curved frosted-glass panel: circular arc segment of sagitta 0.15 m over the
# 3.4 m inner aperture. Single flat-ish mesh — the engine overlays Vance.
surface = empty('ScreenSurface')
aperture_w = W - 2 * FRAME  # 3.4 m
aperture_h = H - 2 * FRAME  # 2.4 m
# arc: vertical section on the Y-Z mid plane... no — curve is horizontal
# (sagitta along +Y over the X width). Radius from chord/sagitta:
radius = ((aperture_w / 2) ** 2 + CURVE ** 2) / (2 * CURVE)
half_ang = math.asin((aperture_w / 2) / radius)
# back face center of the panel at y = D (panel occupies y 0.2..0.5 incl.
# truss; glass at the front region)
seg_n, ring_n = 8, 2  # 8x2 grid -> 32 tris, cheap and smooth
bm = bmesh.new()
grid = []
for j in range(ring_n + 1):
    z = -aperture_h / 2 + aperture_h * j / ring_n
    row = []
    for i in range(seg_n + 1):
        a = -half_ang + 2 * half_ang * i / seg_n
        x = radius * math.sin(a)
        y = D - CURVE + radius * (math.cos(a) - math.cos(half_ang))
        row.append(bm.verts.new((x, y, z)))
    grid.append(row)
for j in range(ring_n):
    for i in range(seg_n):
        a, b, c, d = grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]
        bm.faces.new((a, b, c, d))
sm = bpy.data.meshes.new('ScreenGlass')
bm.to_mesh(sm)
bm.free()
glass = bpy.data.objects.new('ScreenGlass', sm)
scene.collection.objects.link(glass)
for poly in sm.polygons:
    poly.use_smooth = True
glass.data.materials.append(M_GLASS)
glass.parent = surface

# ---------------------------------------------------------------- FrameDeco
# Bronze perimeter frame 0.3 m wide with zigzag corner steps + rivets.
frame = empty('FrameDeco')
fw = W / 2      # outer half-width
fh = H / 2      # outer half-height
y0 = 0.04       # frame front/depth band 0.04..0.54? keep frame y 0..0.46
for sx in (-1, 1):
    side = box(f'FrameSide_{sx}', FRAME, 0.42, H, (sx * (fw - FRAME / 2), 0.21, 0), M_BRONZE)
    side.parent = frame
top = box('FrameTop', W, 0.42, FRAME, (0, 0.21, fh - FRAME / 2), M_BRONZE)
top.parent = frame
bot = box('FrameBottom', W, 0.42, FRAME, (0, 0.21, -fh + FRAME / 2), M_BRONZE)
bot.parent = frame
# zigzag corner steps (Déco motif): 3 shrinking stepped boxes per corner
STEP = 0.14
for sx in (-1, 1):
    for k in range(3):
        s = FRAME - k * STEP
        corner_x = sx * (fw - FRAME - s / 2)
        corner_z = (fh - FRAME - s / 2)
        for cz in (-1, 1):
            step = box(f'FrameZigzag_{sx}_{k}_{cz}', s, 0.42, s,
                       (corner_x, 0.21, cz * corner_z), M_BRONZE)
            step.parent = frame
# rivets along the frame face
for i in range(7):
    x = -fw + 0.5 + i * ((2 * fw - 1.0) / 6)
    for cz in (fh - FRAME / 2, -fh + FRAME / 2):
        riv = cyl(f'FrameRivet_{i}_{cz}', 0.02, 0.03, (x, 0.44, cz),
                  M_BRONZE, rot=(1.5708, 0, 0), verts=6)
        riv.parent = frame
for i in range(4):
    z = -fh + 0.6 + i * ((2 * fh - 1.2) / 3)
    for sx in (fw - FRAME / 2, -fw + FRAME / 2):
        riv = cyl(f'FrameRivetSide_{i}_{sx}', 0.02, 0.03, (sx, 0.44, z),
                  M_BRONZE, rot=(1.5708, 0, 0), verts=6)
        riv.parent = frame

# ---------------------------------------------------------------- BackTruss
# Structural lattice behind: Ø0.04 diagonal tubes every ~1 m.
truss = empty('BackTruss', loc=(0, 0.0, 0))
for i in range(3):  # 4 verticals -> 3 bays, diagonals alternate direction
    x0 = -fw + FRAME + i * 1.0
    x1 = x0 + 1.0
    z0, z1 = -fh + FRAME / 2, fh - FRAME / 2
    if i % 2 == 0:
        p0, p1 = (x0, 0.12, z0), (x1, 0.12, z1)
    else:
        p0, p1 = (x1, 0.12, z0), (x0, 0.12, z1)
    mid = ((p0[0] + p1[0]) / 2, 0.12, (p0[2] + p1[2]) / 2)
    length = math.dist(p0, p1)
    # align the cylinder's +Z axis with (dx, 0, dz): a single yaw about Y
    diag = cyl(f'TrussDiagonal_{i}', 0.02, length, mid, M_STEEL,
               rot=(0, math.atan2(x1 - x0, z1 - z0), 0),
               verts=8)
    diag.parent = truss
for i in range(4):
    xv = -fw + FRAME / 2 + i * 1.0
    vert = cyl(f'TrussVertical_{i}', 0.02, H - FRAME, (xv, 0.12, 0), M_STEEL,
               verts=8)
    vert.parent = truss

# ---------------------------------------------------------------- ProjectorPods
# 3 projection spotlights hanging from the bottom edge, aimed at the screen.
# Each body's axis is +Z tilted 0.5 rad toward +Y (R_x(-0.5) maps +Z to
# (0, 0.479, 0.878)) so they aim up-forward at the screen face.
pods = empty('ProjectorPods')
AX_Y, AX_Z = 0.479, 0.878
for i, x in enumerate((-1.2, 0.0, 1.2)):
    pod = empty(f'ProjectorPod_{i}', loc=(x, 0.45, -fh - 0.30), parent=pods)
    # hanging arm from the frame edge down to the body
    arm = box(f'PodArm_{i}', 0.04, 0.06, 0.18, (0, 0.05, -0.09), M_STEEL)
    body = cyl(f'PodBody_{i}', 0.125, 0.5, (0, 0.12, -0.35), M_STEEL,
               rot=(-0.5, 0, 0), verts=12)
    lens = cyl(f'PodLens_{i}', 0.09, 0.04,
               (0, 0.12 + 0.43 * AX_Y + 0.02, -0.35 + 0.43 * AX_Z + 0.02),
               M_AMBER, rot=(-0.5, 0, 0), verts=12)
    # louver slats: 3 thin discs across the beam, in front of the body
    for k in range(3):
        o = 0.28 + k * 0.05
        slat = cyl(f'PodSlat_{i}_{k}', 0.11 - k * 0.015, 0.015,
                   (0, 0.12 + o * AX_Y, -0.35 + o * AX_Z), M_STEEL,
                   rot=(-0.5, 0, 0), verts=12)
        slat.parent = pod
    # children are authored in pod-local coords: direct parenting
    for part in (arm, body, lens):
        part.parent = pod

# ---------------------------------------------------------------- StatusLamps
# 2 amber pilot lamps (Ø0.06) on the top frame, emissive.
lamps = empty('StatusLamps')
for sx in (-1, 1):
    base = cyl(f'LampBase_{sx}', 0.035, 0.04, (sx * 1.6, 0.44, fh - 0.06), M_BRONZE,
               verts=10)
    bulb = sphere(f'LampBulb_{sx}', 0.03, (sx * 1.6, 0.44, fh - 0.02), M_AMBER,
                  segments=10, ring_count=6)
    base.parent = lamps
    bulb.parent = lamps

# ---------------------------------------------------------------- ScreenNode
# Empty in front of the surface center (interference-effect anchor).
screen_node = empty('ScreenNode', loc=(0, D - CURVE + 0.25, 0))

# ---------------------------------------------------------------- root
root = bpy.data.objects.new('FUR_CHR_05_VanceScreen', None)
root.empty_display_size = 0.2
scene.collection.objects.link(root)
for node in (surface, frame, truss, pods, lamps, screen_node):
    node.parent = root


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


# ---------------------------------------------------------------- merge pass
# Same perf route as chr02_diapason.py: static meshes merge BY MATERIAL; the
# named prompt nodes stay as empty transforms (ScreenSurface must exist as a
# node for the engine overlay; the glass mesh keeps its own name too).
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
    merged.name = f'VanceScreenStatic_{mat_name}'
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
    cam.location = (4.0, -8.5, 2.5)
    cam_data.lens = 45
    target = bpy.data.objects.new('PrevTarget', None)
    target.location = (0, 0.3, 0)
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
    print('CHR-05 exported OK')

# report tri count of the source meshes
tris = 0
for o in walk(root):
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print(f'VanceScreen tris (pre-export): {tris}')
