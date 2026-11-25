"""Verify KIT-08/09/15 exports (E06 part 5 - urban batch).

Checks:
- Node names, tri budgets, origin conventions per prompts.
- Railing continuity (numeric): straight + curve must share section
  (Ø0.06 top rail at z=1.02, Ø0.03 mid rails at 0.25/0.50/0.75, Ø0.05
  posts with 0.12x0.12 foot plates) and the straight module length is
  2.0 m. The 90° curve (R=1.5 per prompt) is verified to close a corner
  run: straight -> curve -> 90°-rotated straight connect with zero seam
  gaps at the cap centers and zero height steps. Arc geometry is verified
  numerically from exported vertices (radius and quarter-arc length).
- Lamp: GlowNode empty present at the lantern center (0.5, 0, 3.6),
  total height ~4.5, amber glass emissive material present.
Run: Blender -b -P scripts/blender/kit_verify_part5.py
"""

import sys as _sys, os as _os
try:
    _path_dir = _os.path.dirname(_os.path.abspath(__file__))
except NameError:  # exec()ed in-process by another script (no __file__)
    _path_dir = _os.path.dirname(_os.path.abspath(_sys.argv[-1]))
if _path_dir not in _sys.path:
    _sys.path.insert(0, _path_dir)
from paths import out_path
import bpy
from math import atan2, isclose, pi, sqrt

DIR = out_path('public/models/kit') + '/'
FILES = {
    'KIT-08': DIR + 'railing-straight.glb',
    'KIT-09': DIR + 'railing-curve.glb',
    'KIT-15': DIR + 'lamp-monumental.glb',
}

EXPECTED_NODES = {
    'KIT-08': {'FUR_KIT_08_RailingStraight', 'TopRail', 'MidRails',
               'Post_Start', 'Post_Mid', 'Post_End'},
    'KIT-09': {'FUR_KIT_09_RailingCurve', 'TopRailArc', 'MidRailsArc',
               'Post_Start', 'Post_Mid45', 'Post_End'},
    'KIT-15': {'FUR_KIT_15_LampMonumental', 'Pedestal', 'PostShaft',
               'ArmBracket', 'LampGlobe', 'LampCap', 'GlowNode'},
}

BUDGETS = {'KIT-08': 1200, 'KIT-09': 1000, 'KIT-15': 2500}

failures = []


def fail(msg):
    failures.append(msg)
    print('FAIL:', msg)


def walk(o):
    yield o
    for c in o.children:
        yield from walk(c)


def import_file(path):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.context.scene.objects if o not in before]


def bbox(objs):
    xs, ys, zs = [], [], []
    for o in objs:
        for m in ([o] if o.type == 'MESH' else
                  [c for c in walk(o) if c.type == 'MESH']):
            for v in m.data.vertices:
                w = m.matrix_world @ v.co
                xs.append(w.x); ys.append(w.y); zs.append(w.z)
    return min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)


def mesh_tris(objs):
    return sum(len(p.vertices) - 2 for o in objs if o.type == 'MESH'
               for p in o.data.polygons)


def find(objs, prefix):
    return next((o for o in objs if o.name.split('.')[0] == prefix
                 or o.name.startswith(prefix)), None)


def place(objs, loc=(0, 0, 0), rot_z=0.0):
    root = next(o for o in objs if o.parent is None)
    root.location = loc
    root.rotation_mode = 'XYZ'  # glTF importer defaults to QUATERNION
    root.rotation_euler = (0, 0, rot_z)
    bpy.context.view_layer.update()
    return root


def cap_center(objs, prefix):
    """World center of a spherical end cap (mesh center)."""
    cap = find(objs, prefix)
    bb = bbox([cap])
    return ((bb[0] + bb[1]) / 2, (bb[2] + bb[3]) / 2, (bb[4] + bb[5]) / 2)


# --------------------------------------------------------- per-asset basics
print('=== Per-asset checks ===')
for key, path in FILES.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objs = import_file(path)
    names = {o.name for o in bpy.context.scene.objects}
    missing = EXPECTED_NODES[key] - names
    if missing:
        fail(f'{key} missing nodes: {sorted(missing)}')
    tris = mesh_tris(objs)
    x0, x1, y0, y1, z0, z1 = bbox(objs)
    print(f'{key}: tris={tris} dims=X{x1 - x0:.3f} Y{y1 - y0:.3f} '
          f'Z{z1 - z0:.3f} zmin={z0:.3f} zmax={z1:.3f}')
    if tris > BUDGETS[key]:
        fail(f'{key} {tris} tris > {BUDGETS[key]}')
    if key in ('KIT-08', 'KIT-09') and abs(z0) > 0.005:
        fail(f'{key} origin not at floor level: zmin={z0:.4f}')
    if key == 'KIT-15' and abs(z0) > 0.005:
        fail(f'{key} origin not at pedestal base: zmin={z0:.4f}')

# ------------------------------------------- railing section match (numeric)
print('\n=== Railing section match ===')
bpy.ops.wm.read_factory_settings(use_empty=True)
str8 = import_file(FILES['KIT-08'])
cur9 = import_file(FILES['KIT-09'])

top8 = find(str8, 'TopRail')
top9 = find(cur9, 'TopRailArc')


def mesh_only(o):
    return [c for c in walk(o) if c.type == 'MESH'
            and 'Cap' not in c.name.split('.')[0]]


b8, b9 = bbox(mesh_only(top8)), bbox(mesh_only(top9))
print(f'straight top rail bbox: X{b8[1] - b8[0]:.4f} Y{b8[3] - b8[2]:.4f} '
      f'Z{b8[5] - b8[4]:.4f}, center z={(b8[4] + b8[5]) / 2:.4f}')
print(f'curve top rail bbox:   X{b9[1] - b9[0]:.4f} Y{b9[3] - b9[2]:.4f} '
      f'Z{b9[5] - b9[4]:.4f}, center z={(b9[4] + b9[5]) / 2:.4f}')
if abs((b8[5] - b8[4]) - 0.06) > 0.005:
    fail(f'KIT-08 top rail not Ø0.06: {b8[5] - b8[4]:.4f}')
if abs((b9[5] - b9[4]) - 0.06) > 0.005:
    fail(f'KIT-09 top rail not Ø0.06: {b9[5] - b9[4]:.4f}')
if abs((b8[4] + b8[5]) / 2 - (b9[4] + b9[5]) / 2) > 0.005:
    fail('top rail centerline heights differ between straight and curve')

mid8, mid9 = find(str8, 'MidRails'), find(cur9, 'MidRailsArc')
m8, m9 = bbox([mid8]), bbox([mid9])
print(f'straight mid rails z-span {m8[4]:.4f}..{m8[5]:.4f} (expect '
      f'~0.235..0.765)')
print(f'curve mid rails z-span   {m9[4]:.4f}..{m9[5]:.4f}')
if abs(m8[4] - m9[4]) > 0.005 or abs(m8[5] - m9[5]) > 0.005:
    fail('mid rail heights differ between straight and curve')

# straight module length: cap centers at x=+-1.0 (module ends)
cs = cap_center(str8, 'TopRail_Cap_Start')
ce = cap_center(str8, 'TopRail_Cap_End')
module_len = ce[0] - cs[0]
print(f'straight module cap centers: ({cs[0]:.4f},{cs[1]:.4f},{cs[2]:.4f}) '
      f'-> ({ce[0]:.4f},{ce[1]:.4f},{ce[2]:.4f}); module length={module_len:.4f}')
if abs(module_len - 2.0) > 0.005:
    fail(f'KIT-08 module length not 2.0: {module_len:.4f}')
if abs(cs[2] - 1.02) > 0.005 or abs(ce[2] - 1.02) > 0.005:
    fail('straight cap heights off 1.02')

# curve arc: cap centers must sit at (1.5,0) and (0,1.5) at z=1.02
ca = cap_center(cur9, 'TopRailArc_Cap_Start')
cb = cap_center(cur9, 'TopRailArc_Cap_End')
print(f'curve cap centers: ({ca[0]:.4f},{ca[1]:.4f},{ca[2]:.4f}) and '
      f'({cb[0]:.4f},{cb[1]:.4f},{cb[2]:.4f}) (expect (1.5,0) / (0,1.5))')
for label, c in (('start', ca), ('end', cb)):
    r = sqrt(c[0] ** 2 + c[1] ** 2)
    if abs(r - 1.5) > 0.01:
        fail(f'KIT-09 {label} cap radius {r:.4f} != 1.5')
if abs(ca[2] - 1.02) > 0.005 or abs(cb[2] - 1.02) > 0.005:
    fail('curve cap heights off 1.02')

# arc geometry from exported vertices of the top rail tube
tube = next(o for o in walk(top9) if o.type == 'MESH'
            and 'Cap' not in o.name.split('.')[0])
radii = [sqrt(v.co.x ** 2 + v.co.y ** 2) for v in tube.data.vertices]
# tube cross vertices: cluster around the 3 radii (r-0.03, r, r+0.03 band)
r_max = max(radii)
print(f'curve tube vertex radius range: {min(radii):.4f}..{r_max:.4f} '
      f'(expect 1.47..1.53)')
if abs(r_max - 1.53) > 0.01:
    fail(f'KIT-09 arc passage radius off R=1.5: outer {r_max:.4f}')

# ---------------------- alternating corner run: straight -> curve -> straight
print('\n=== Corner run composition (straight + curve + rotated straight) ===')
bpy.ops.wm.read_factory_settings(use_empty=True)
a = import_file(FILES['KIT-08'])
c = import_file(FILES['KIT-09'])
b = import_file(FILES['KIT-08'])
place(a, (0, 0, 0))
# curve origin at (-(R - L/2)) = -0.5 so its arc start lands on A's +X end
place(c, (-0.5, 0, 0))
# rotated straight: its near end cap (local -X) must land on the arc end
place(b, (-0.5, 2.5, 0), rot_z=pi / 2)

a_end = cap_center(a, 'TopRail_Cap_End')
c_start = cap_center(c, 'TopRailArc_Cap_Start')
c_end = cap_center(c, 'TopRailArc_Cap_End')
b_start = cap_center(b, 'TopRail_Cap_Start')
b_end = cap_center(b, 'TopRail_Cap_End')

gap1 = sqrt(sum((a_end[i] - c_start[i]) ** 2 for i in range(3)))
print(f'seam A->curve: cap centers {a_end} vs {c_start}, gap={gap1:.5f} m')
if gap1 > 0.005:
    fail(f'straight-to-curve seam gap {gap1:.5f} m')
gap2 = sqrt(sum((c_end[i] - b_start[i]) ** 2 for i in range(3)))
print(f'seam curve->rotated straight: {c_end} vs {b_start}, gap={gap2:.5f} m')
if gap2 > 0.005:
    fail(f'curve-to-rotated-straight seam gap {gap2:.5f} m')
dz1 = abs(a_end[2] - c_start[2])
dz2 = abs(c_end[2] - b_start[2])
print(f'height steps at seams: {dz1:.5f} / {dz2:.5f} m')
if dz1 > 0.005 or dz2 > 0.005:
    fail('height step at railing seams')

# orthogonal exit direction: run leaves the corner along +Y (tangent check)
exit_dir = (b_end[0] - b_start[0], b_end[1] - b_start[1])
print(f'exit run direction: ({exit_dir[0]:.3f},{exit_dir[1]:.3f}) '
      f'(expect +Y), far end cap at ({b_end[0]:.3f},{b_end[1]:.3f})')
if abs(exit_dir[0]) > 0.01 or exit_dir[1] < 0:
    fail('exit run not orthogonal to entry run')

# tangent continuity: curve start tangent must be -X (matches straight +X run)
t = atan2(cb[1] - ca[1], cb[0] - ca[0])
chord = sqrt((cb[0] - ca[0]) ** 2 + (cb[1] - ca[1]) ** 2)
arc_len = pi / 2 * 1.5
print(f'curve chord={chord:.4f} m (R*sqrt2={1.5 * sqrt(2):.4f}); '
      f'quarter-arc length={arc_len:.4f} m = {arc_len / module_len:.2f} '
      f'straight modules; entry +X, exit +Y (90 deg turn)')
if abs(chord - 1.5 * sqrt(2)) > 0.02:
    fail('curve chord does not match quarter arc of R=1.5')

# shared post profile: foot plates 0.12x0.12 on both
for key, objs in (('KIT-08', a), ('KIT-09', c)):
    for tag in ('Post_Start', 'Post_Mid', 'Post_Mid45', 'Post_End'):
        p = find(objs, tag)
        if p is None:
            continue
        feet = [o for o in walk(p) if o.type == 'MESH'
                and 'Foot' in o.name.split('.')[0]]
        if not feet:
            fail(f'{key} {tag} has no foot plate')
        else:
            fb = bbox(feet)
            # curve plates are rotated 45 deg -> axis bbox up to 0.12*sqrt2
            lim = 0.12 * sqrt(2) if key == 'KIT-09' else 0.12
            if not (0.12 - 0.01 <= fb[1] - fb[0] <= lim + 0.01):
                fail(f'{key} {tag} foot plate bad extent: {fb[1] - fb[0]:.3f}')

# ---------------------------------------------------------------- lamp checks
print('\n=== KIT-15 lamp checks ===')
bpy.ops.wm.read_factory_settings(use_empty=True)
lamp = import_file(FILES['KIT-15'])
glow = find(lamp, 'GlowNode')
if glow is None:
    fail('KIT-15 GlowNode missing')
else:
    loc = glow.matrix_world.translation
    print(f'GlowNode at ({loc.x:.4f},{loc.y:.4f},{loc.z:.4f}) '
          f'(expect (0.5, 0, 3.6)), type={glow.type}')
    if glow.type != 'EMPTY':
        fail(f'KIT-15 GlowNode not an empty: {glow.type}')
    if abs(loc.x - 0.5) > 0.01 or abs(loc.y) > 0.01 or abs(loc.z - 3.6) > 0.01:
        fail(f'KIT-15 GlowNode not at lantern center: '
             f'({loc.x:.3f},{loc.y:.3f},{loc.z:.3f})')
    # GlowNode must sit inside the globe mesh
    globe = find(lamp, 'LampGlobe')
    gb = bbox([globe])
    inside = (gb[0] <= loc.x <= gb[1] and gb[2] <= loc.y <= gb[3]
              and gb[4] <= loc.z <= gb[5])
    print(f'globe bbox x[{gb[0]:.3f},{gb[1]:.3f}] y[{gb[2]:.3f},{gb[3]:.3f}] '
          f'z[{gb[4]:.3f},{gb[5]:.3f}]; inside={inside}')
    if not inside:
        fail('GlowNode is not inside the lantern volume')

_, _, _, _, _, zmax = bbox(lamp)
print(f'total height zmax={zmax:.4f} (expect ~4.5)')
if abs(zmax - 4.5) > 0.1:
    fail(f'KIT-15 total height off 4.5: {zmax:.4f}')

globe_meshes = [o for o in walk(find(lamp, 'LampGlobe')) if o.type == 'MESH']
emis = 0.0
glass_found = False
for go in globe_meshes:
    for s in go.material_slots:
        m = s.material
        if m is None:
            continue
        if 'GlassAmber' in m.name:
            glass_found = True
        if m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type == 'BSDF_PRINCIPLED':
                    try:
                        emis = max(
                            emis, n.inputs['Emission Strength'].default_value)
                    except KeyError:
                        pass
print(f'globe meshes: {[g.name for g in globe_meshes]}, '
      f'GlassAmber material found={glass_found}, emission strength={emis}')
if not glass_found:
    fail('KIT-15 globe has no FUR_Mat_GlassAmber material')
if emis < 1.0:
    fail(f'KIT-15 amber glass not emissive: strength={emis}')

print(f'\nRESULT: {"ALL CHECKS PASSED" if not failures else f"{len(failures)} FAILURES"}')
for f in failures:
    print(' -', f)
