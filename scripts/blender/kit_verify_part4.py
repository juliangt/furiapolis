"""Verify KIT-10/11/12/13/14/16 exports (E06 part 4 - mechanisms).

Checks:
- Node names, tri budgets, origin conventions per prompts.
- Gear family meshing (numeric): per prompt, tooth counts 16/24/36 on nominal
  pitch diameters 0.8/2.0/5.0 -> pitch radii 0.4/1.0/2.5, module m = d/N
  (0.05 / 0.0833 / 0.1389, per-prompt proportional tooth style). Pair center
  distance = r1 + r2 must sit between root-sum (no body clash) and tip-sum
  (tooth engagement), and the half-pitch phase rotation must present a tooth
  GAP of one gear toward the TOOTH of the other along the line of centers.
  Also counts actual tip vertices in each mesh (2 per tooth) to confirm tooth
  counts in the exported geometry.
- Pipe connection: straight+straight butt flange-to-flange with 0 gap; elbow
  inlet flange butts a straight run flange; elbow outlet flange butts a
  rotated straight run (vertical). Shared Ø0.4 core / Ø0.56 flanges.
- Valve: Handwheel_Spin pivot node present at the wheel center (0.9, 0, 1.0).
Run: Blender -b -P scripts/blender/kit_verify_part4.py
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
from math import cos, sin, tau, pi, atan2

DIR = out_path('public/models/kit') + '/'
FILES = {
    'KIT-10': DIR + 'gear-small.glb',
    'KIT-11': DIR + 'gear-medium.glb',
    'KIT-12': DIR + 'gear-large.glb',
    'KIT-13': DIR + 'pipe-straight.glb',
    'KIT-14': DIR + 'pipe-elbow.glb',
    'KIT-16': DIR + 'valve-giant.glb',
}

EXPECTED_NODES = {
    'KIT-10': {'FUR_KIT_10_GearSmall', 'GearBody', 'Hub', 'HubRivets'},
    'KIT-11': {'FUR_KIT_11_GearMedium', 'GearRing', 'Spokes', 'Hub',
               'ReinforceRing', 'HubRivets'},
    'KIT-12': {'FUR_KIT_12_GearLarge', 'GearRing', 'Spokes', 'Hub', 'InnerTeeth',
               'WalkwayA', 'WalkwayB'},
    'KIT-13': {'FUR_KIT_13_PipeStraight', 'PipeCore', 'Flange_L', 'Flange_R',
               'ReinforceRing', 'HangerCollar', 'IDPlate'},
    'KIT-14': {'FUR_KIT_14_PipeElbow', 'ElbowCore', 'Flange_In', 'Flange_Out',
               'CornerSupport', 'DrainPlug'},
    'KIT-16': {'FUR_KIT_16_ValveGiant', 'PipeStub', 'ValveBody', 'Handwheel',
               'Handwheel_Spin', 'Spindle', 'PositionPlate', 'LockHasp'},
}

BUDGETS = {'KIT-10': 1500, 'KIT-11': 3000, 'KIT-12': 5000,
           'KIT-13': 2000, 'KIT-14': 1800, 'KIT-16': 4000}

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
    dims = (x1 - x0, y1 - y0, z1 - z0)
    print(f'{key}: tris={tris} dims=X{dims[0]:.3f} Y{dims[1]:.3f} Z{dims[2]:.3f} '
          f'zmin={z0:.3f} zmax={z1:.3f}')
    if tris > BUDGETS[key]:
        fail(f'{key} {tris} tris > {BUDGETS[key]}')

    if key in ('KIT-10', 'KIT-11', 'KIT-12'):
        thick = {'KIT-10': 0.15, 'KIT-11': 0.30, 'KIT-12': 0.50}[key]
        # the toothed disc itself must be symmetric about z=0 (hub/walkways may
        # protrude); center of the whole gear must be on the rotation axis
        gear_mesh = find(objs, 'GearBody') or find(objs, 'GearRing')
        gxs, gzs = [], []
        for v in gear_mesh.data.vertices:
            w = gear_mesh.matrix_world @ v.co
            gxs.append(w.x); gzs.append(w.z)
        if abs(min(gzs) + thick / 2) > 0.005 or abs(max(gzs) - thick / 2) > 0.005:
            fail(f'{key} toothed disc not centered: z[{min(gzs):.4f},{max(gzs):.4f}]')
        if abs((x0 + x1) / 2) > 0.005 or abs((y0 + y1) / 2) > 0.005:
            fail(f'{key} gear center off origin: '
                 f'({(x0 + x1) / 2:.4f},{(y0 + y1) / 2:.4f})')
    elif key == 'KIT-13':
        if abs(dims[0] - 4.0) > 0.005:
            fail(f'KIT-13 length not 4.0: {dims[0]:.4f}')
        core = find(objs, 'PipeCore')
        cb = bbox([core])
        if abs(cb[5] - cb[4] - 0.4) > 0.005 or abs(cb[3] - cb[2] - 0.4) > 0.005:
            fail(f'KIT-13 core not Ø0.4: Z{cb[5] - cb[4]:.4f} Y{cb[3] - cb[2]:.4f}')
    elif key == 'KIT-16':
        if abs(z0) > 0.005:
            fail(f'KIT-16 origin not at pedestal base: zmin={z0:.4f}')
        if dims[2] > 1.75:
            fail(f'KIT-16 too tall vs ~1.6: {dims[2]:.3f}')
        wheel = find(objs, 'Handwheel_Spin')
        if wheel is None:
            fail('KIT-16 Handwheel_Spin pivot missing')
        else:
            loc = wheel.matrix_world.translation
            print(f'KIT-16 Handwheel_Spin pivot at '
                  f'({loc.x:.3f},{loc.y:.3f},{loc.z:.3f})')
            if abs(loc.x - 0.9) > 0.02 or abs(loc.z - 1.0) > 0.02:
                fail(f'KIT-16 wheel pivot off (0.9,0,1.0): '
                     f'({loc.x:.3f},{loc.y:.3f},{loc.z:.3f})')

# --------------------------------------------------- gear family mesh check
print('\n=== Gear meshing (numeric) ===')
# prompt dims: nominal diameter = OUTER (tip) diameter; tooth height h = 2*addendum
# -> tip_r = D/2, root_r = tip_r - h, pitch_r = tip_r - h/2, module = pitch_d/N
SPECS = {'S': (16, 0.8, 0.09), 'M': (24, 2.0, 0.14), 'L': (36, 5.0, 0.22)}
for k, (n, d, h) in SPECS.items():
    tip_r = d / 2
    root_r = tip_r - h
    pitch_r = tip_r - h / 2
    print(f'  gear {k}: teeth={n} module=2*pitch_r/N={2 * pitch_r / n:.4f} '
          f'pitch_r={pitch_r:.3f} root_r={root_r:.3f} tip_r={tip_r:.3f}')

bpy.ops.wm.read_factory_settings(use_empty=True)
gear_objs = {}
for k in ('S', 'M', 'L'):
    gear_objs[k] = import_file(FILES[{'S': 'KIT-10', 'M': 'KIT-11',
                                      'L': 'KIT-12'}[k]])

# tooth count from exported geometry: outline vertices at tip radius (2/tooth)
for k, objs in gear_objs.items():
    n, d, h = SPECS[k]
    tip_r = d / 2
    gear = find(objs, 'GearBody') or find(objs, 'GearRing')
    # Draco quantization moves vertices slightly: cluster angles near tip radius
    near_tip = [v.co for v in gear.data.vertices
                if abs((v.co.x ** 2 + v.co.y ** 2) ** 0.5 - tip_r) < 5e-3]
    angs = sorted(atan2(c.y, c.x) % tau for c in near_tip)
    clusters = []
    tol = 0.5 * tau / n  # 2 tip verts per tooth are 0.2*pitch apart
    for a in angs:
        if clusters and a - clusters[-1] < tol:
            clusters[-1] = a
        else:
            clusters.append(a)
    if clusters and (tau - (clusters[-1] - clusters[0])) < tol:
        clusters[0] = clusters.pop()  # wrap-around merge
    n_teeth = len(clusters)
    if n_teeth != n:
        fail(f'gear {k}: expected {n} teeth at tip radius, got {n_teeth}')
    else:
        print(f'  gear {k}: tooth count {n} confirmed in geometry '
              f'({len(near_tip)} tip vertices)')

# pairs: phase-rotate the larger gear by half its tooth pitch, place at
# center distance r1+r2, verify engagement window and gap alignment
def place(objs, loc=(0, 0, 0), rot_z=0.0):
    root = next(o for o in objs if o.parent is None)
    root.location = loc
    root.rotation_mode = 'XYZ'  # glTF importer defaults to QUATERNION
    root.rotation_euler = (0, 0, rot_z)
    bpy.context.view_layer.update()
    return root


def tooth_center_angles(gear_root, n, r_ref):
    """Angular positions of tooth centers (midpoints of the 2 tip vertices)."""
    gear = None
    for o in walk(gear_root):
        if o.name.split('.')[0].startswith(('GearBody', 'GearRing')):
            gear = o
    clusters = []  # [sum_sin, sum_cos, count]
    merge_tol = 0.5 * tau / n  # 2 tip verts per tooth are 0.2*pitch apart
    for v in gear.data.vertices:
        r = (v.co.x ** 2 + v.co.y ** 2) ** 0.5
        if abs(r - r_ref) < 5e-3:  # tip vertices (Draco quantization tolerant)
            ang = atan2(v.co.y, v.co.x)
            hit = None
            for c in clusters:
                mid = atan2(c[0], c[1])
                if min(abs(ang - mid), tau - abs(ang - mid)) < merge_tol:
                    hit = c
                    break
            if hit is None:
                clusters.append([sin(ang), cos(ang), 1])
            else:
                hit[0] += sin(ang); hit[1] += cos(ang); hit[2] += 1
    return sorted(atan2(c[0], c[1]) % tau for c in clusters)


PAIRS = [('S', 'M'), ('M', 'L'), ('S', 'L')]
for a, b in PAIRS:
    na, da, ha = SPECS[a]
    nb, db, hb = SPECS[b]
    ta, tb = da / 2, db / 2                      # tip radii
    ra, rb = ta - ha / 2, tb - hb / 2            # pitch radii
    roota, rootb = ta - ha, tb - hb              # root radii
    dist = ra + rb
    root_ok = roota + rootb < dist               # bodies do not clash
    tip_ok = ta + tb > dist                      # teeth engage radially
    if not root_ok:
        fail(f'gear pair {a}+{b}: root circles clash at dist {dist:.3f}')
    if not tip_ok:
        fail(f'gear pair {a}+{b}: teeth do not engage at dist {dist:.3f}')
    # place: a at origin (tooth centered at angle 0 -> toward +x), b at +x
    # with half-pitch phase so a gap faces the tooth of a
    place(gear_objs[a], (0, 0, 0), 0.0)
    place(gear_objs[b], (dist, 0, 0), pi / nb)
    tips_b = tooth_center_angles(find(gear_objs[b], 'GearRing')
                                 or find(gear_objs[b], 'GearBody'), nb, tb)
    # tips measured in b local space (tooth midpoints); world rot = pi/nb;
    # direction from b toward a is world angle pi
    pitch_b = tau / nb
    worst = tau
    for a_ in tips_b:
        # midpoint of the tooth's two tip vertices
        mid = (a_ + pi / nb) % tau
        dd = abs(mid - pi) % tau
        dd = min(dd, tau - dd)
        # distance from tooth center to gap center = |dd - pitch/2|
        worst = min(worst, abs(dd - pitch_b / 2))
    print(f'  pair {a}+{b}: center distance={dist:.3f} engagement window '
          f'(root_sum {roota + rootb:.3f} < dist < tip_sum {ta + tb:.3f}), '
          f'tooth-to-gap phase error={worst:.4f} rad (pitch {pitch_b:.4f})')
    if worst > 0.2 * pitch_b:
        fail(f'gear pair {a}+{b}: phase bad, gap not facing tooth ({worst:.4f})')

# ---------------------------------------------------- pipe connection checks
print('\n=== Pipe connection checks ===')
bpy.ops.wm.read_factory_settings(use_empty=True)

p1 = import_file(FILES['KIT-13'])
place(p1, (0, 0, 0))
f1r = bbox([find(p1, 'Flange_R')])  # right flange of straight A
print(f'straight A right flange: x outer face = {f1r[1]:.4f} (expect 2.0)')
if abs(f1r[1] - 2.0) > 0.005:
    fail(f'KIT-13 right flange face not at +2.0: {f1r[1]:.4f}')

# straight A + straight B butt in X: B at x=4.0 -> left flange outer face at 2.0
p2 = import_file(FILES['KIT-13'])
place(p2, (4.0, 0, 0))
f2l = bbox([find(p2, 'Flange_L')])
gap_ab = f2l[0] - f1r[1]
print(f'straight B left flange outer face {f2l[0]:.4f}: seam gap = {gap_ab:.5f} m')
if abs(gap_ab) > 0.005:
    fail(f'straight-to-straight seam gap {gap_ab:.5f}')

# straight A + elbow on +X (elbow origin at 2.66: inlet flange face butts x=2.0)
el = import_file(FILES['KIT-14'])
place(el, (2.66, 0, 0))
f_in = bbox([find(el, 'Flange_In')])
f_out = bbox([find(el, 'Flange_Out')])
gap_ae = f_in[0] - f1r[1]
print(f'elbow inlet flange spans x[{f_in[0]:.4f},{f_in[1]:.4f}]: '
      f'seam gap = {gap_ae:.5f} m')
if abs(gap_ae) > 0.005:
    fail(f'straight-to-elbow seam gap {gap_ae:.5f}')

# vertical straight on elbow outlet: rotated -90 deg about Y, root at z=2.66
# -> its bottom (local -X) flange outer face lands at z = 2.66 - 2.0 = 0.66
p3 = import_file(FILES['KIT-13'])
root3 = next(o for o in p3 if o.parent is None)
root3.location = (2.66, 0, 2.66)
root3.rotation_mode = 'XYZ'
root3.rotation_euler = (0, -pi / 2, 0)
bpy.context.view_layer.update()
f3b = bbox([find(p3, 'Flange_L')])
print(f'elbow outlet flange z[{f_out[4]:.4f},{f_out[5]:.4f}]; '
      f'vertical straight bottom flange z[{f3b[4]:.4f},{f3b[5]:.4f}]')
gap_e3 = f3b[4] - f_out[5]
print(f'elbow-to-vertical seam gap = {gap_e3:.5f} m')
if abs(gap_e3) > 0.005:
    fail(f'elbow-to-vertical seam gap {gap_e3:.5f}')

# shared section diameters
core14 = find(el, 'ElbowCore')
cb14 = bbox([core14])
print(f'elbow core: X{cb14[1] - cb14[0]:.4f} Y{cb14[3] - cb14[2]:.4f} '
      f'Z{cb14[5] - cb14[4]:.4f} (tube section Ø0.4 in Y)')
if abs(cb14[3] - cb14[2] - 0.4) > 0.01:
    fail(f'KIT-14 tube section not Ø0.4: {cb14[3] - cb14[2]:.4f}')
fb13 = bbox([find(p1, 'Flange_L')])
if abs(fb13[3] - fb13[2] - 0.56) > 0.005:
    fail(f'KIT-13 flange not Ø0.56: {fb13[3] - fb13[2]:.4f}')
fb14 = bbox([find(el, 'Flange_Out')])
if abs(fb14[3] - fb14[2] - 0.56) > 0.005:
    fail(f'KIT-14 flange not Ø0.56: {fb14[3] - fb14[2]:.4f}')
print(f'flange diameters match: KIT-13 {fb13[3] - fb13[2]:.4f} vs '
      f'KIT-14 {fb14[3] - fb14[2]:.4f}')

print(f'\nRESULT: {"ALL CHECKS PASSED" if not failures else f"{len(failures)} FAILURES"}')
for f in failures:
    print(' -', f)
