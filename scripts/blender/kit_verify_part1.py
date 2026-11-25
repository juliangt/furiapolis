"""Verify KIT-01..03 exports: node names, dims, tris + modular composition.

Run: Blender -b -P scripts/blender/kit_verify_part1.py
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

DIR = out_path('public/models/kit') + '/'
FILES = {
    'KIT-01': DIR + 'wall-brick-straight.glb',
    'KIT-02': DIR + 'wall-brick-arch.glb',
    'KIT-03': DIR + 'vault-tunnel.glb',
}

EXPECTED_NODES = {
    'KIT-01': {'FUR_KIT_01_WallBrick', 'WallCore', 'BrickPanel_Bottom', 'SteelFrame_L',
               'SteelFrame_R', 'SteelBeam_Top', 'CableBracket'},
    'KIT-02': {'FUR_KIT_02_WallArch', 'WallLeft', 'WallRight', 'WallTop', 'ArchDovetails',
               'SteelLintel', 'Keystone'} | {f'Dovetail_{i:02d}' for i in range(1, 14)},
    'KIT-03': {'FUR_KIT_03_VaultTunnel', 'VaultCore', 'VentGrate',
               'AnchorPlate_L', 'AnchorPlate_R'} | {f'SteelRib_{i}' for i in ('01', '02', '03')},
}

failures = []


def fail(msg):
    failures.append(msg)
    print('FAIL:', msg)


roots = {}
for key, path in FILES.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    names = {o.name for o in bpy.context.scene.objects}
    missing = EXPECTED_NODES[key] - names
    if missing:
        fail(f'{key} missing nodes: {sorted(missing)}')
    tris = 0
    xs, ys, zs = [], [], []
    for o in bpy.context.scene.objects:
        if o.type == 'MESH':
            me = o.data
            tris += sum(len(p.vertices) - 2 for p in me.polygons)
            for v in me.vertices:
                w = o.matrix_world @ v.co
                xs.append(w.x); ys.append(w.y); zs.append(w.z)
    dims = (max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))
    origin = min(zs)
    print(f'{key}: tris={tris} dims=X{dims[0]:.3f} Y{dims[1]:.3f} Z{dims[2]:.3f} '
          f'zmin={origin:.3f}')
    print(f'{key}: nodes={sorted(names)}')
    if key in ('KIT-01', 'KIT-02'):
        y_tol = 1.0 if key == 'KIT-01' else 0.65  # proud steel (01) / voussoirs (02)
        if abs(dims[0] - 4.0) > 0.02 or dims[1] > y_tol or dims[1] < 0.5 or abs(dims[2] - 4.0) > 0.02:
            fail(f'{key} dims off: {dims}')
    else:
        if abs(dims[0] - 4.0) > 0.02 or abs(dims[1] - 4.8) > 0.06 or abs(dims[2] - 2.5) > 0.05:
            fail(f'{key} dims off: {dims}')
    if abs(origin) > 0.01:
        fail(f'{key} origin not at base (zmin={origin})')
    budgets = {'KIT-01': 5000, 'KIT-02': 4000, 'KIT-03': 6000}
    if tris > budgets[key]:
        fail(f'{key} {tris} tris > {budgets[key]}')
    roots[key] = (dims, tris)

# ------------------------------- modularity composition (numeric continuity)
print('\n--- modularity: contiguous walls in X + tunnel closure wall/vault/wall ---')
bpy.ops.wm.read_factory_settings(use_empty=True)


def place(path, loc):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.context.scene.objects if o not in before]
    root = next(o for o in new if o.parent is None)
    root.location = loc
    bpy.context.view_layer.update()
    return new


def bbox(objs):
    xs, ys, zs = [], [], []
    for o in objs:
        if o.type != 'MESH':
            continue
        for v in o.data.vertices:
            w = o.matrix_world @ v.co
            xs.append(w.x); ys.append(w.y); zs.append(w.z)
    return min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)


k1, k2, k3 = FILES['KIT-01'], FILES['KIT-02'], FILES['KIT-03']
a = place(k1, (0, 0, 0))
b = place(k1, (4, 0, 0))          # contiguous along X (shared face x=4)
c = place(k2, (8, 0, 0))          # arch module continues the run
ba, bb, bc = bbox(a), bbox(b), bbox(c)
print(f'wall A bbox x[{ba[0]:.3f},{ba[1]:.3f}]  wall B x[{bb[0]:.3f},{bb[1]:.3f}]  '
      f'arch x[{bc[0]:.3f},{bc[1]:.3f}]')
if abs(ba[1] - bb[0]) > 0.005:
    fail(f'gap/overlap wall A-B: {ba[1] - bb[0]:.4f} m')
if abs(bb[1] - bc[0]) > 0.005:
    fail(f'gap/overlap wall B-arch: {bb[1] - bc[0]:.4f} m')

# tunnel: wall at y=-2.25, wall at y=+2.25, vault on top at z=4.
# Closure = the vault's bearing edges (|y| ~ 2.0..2.43) land within the wall
# footprint (wall core y in [2.25-0.27, 2.25+0.27] = 1.98..2.52, plus proud
# steel on the front face), so wall -> vault -> wall closes with no gaps.
w1 = place(k1, (0, -2.25, 0))
w2 = place(k1, (0, 2.25, 0))
v = place(k3, (0, 0, 4.0))
bw1, bw2, bv = bbox(w1), bbox(w2), bbox(v)
print(f'vault bbox y[{bv[2]:.3f},{bv[3]:.3f}] z[{bv[4]:.3f},{bv[5]:.3f}]  '
      f'wall1 y[{bw1[2]:.3f},{bw1[3]:.3f}] wall2 y[{bw2[2]:.3f},{bw2[3]:.3f}]')
if not (-2.55 <= bv[2] <= -1.95 and 1.95 <= bv[3] <= 2.55):
    fail(f'vault bearing edges not over wall footprints: y[{bv[2]:.3f},{bv[3]:.3f}]')
if abs(bv[4] - 4.0) > 0.005:
    fail(f'vault does not spring at z=4: {bv[4]:.4f}')
# arch passable: full height 4.0 m, base at z=0 -> opening 1.6x2.4 + r0.8 fits capsule d0.7
if bc[4] > 0.02 or bc[5] < 3.9:
    fail('arch wall vertical extent wrong')

print(f'\nRESULT: {"ALL CHECKS PASSED" if not failures else f"{len(failures)} FAILURES"}')
