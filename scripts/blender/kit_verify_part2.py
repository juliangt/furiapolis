"""Verify KIT-04/06/17/18 exports: node names, dims, tris + modular checks.

- KIT-17 floor plates must tile seamlessly in a grid (numeric bbox check).
- KIT-04 beam must span exactly 4.0 m (joins the 4 m wall/vault grid).
- KIT-06 column height exactly 4.0 m, shaft section within 4 m grid.
Run: Blender -b -P scripts/blender/kit_verify_part2.py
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
    'KIT-04': DIR + 'beam-riveted.glb',
    'KIT-06': DIR + 'column-foundry.glb',
    'KIT-17': DIR + 'plate-floor.glb',
    'KIT-18': DIR + 'walkway-stairs.glb',
}

EXPECTED_NODES = {
    'KIT-04': {'FUR_KIT_04_BeamRiveted', 'BeamCore', 'EndPlate_L', 'EndPlate_R',
               'Rivets', 'GussetPlate'},
    'KIT-06': {'FUR_KIT_06_ColumnFoundry', 'BasePlate', 'ShaftFluted',
               'Collar_Lower', 'Collar_Upper', 'CapitalCone', 'BoltRing'},
    'KIT-17': {'FUR_KIT_17_PlateFloor', 'PlateCore', 'EdgeFrames',
               'AccessCovers', 'DrainGrate'},
    'KIT-18': ({'FUR_KIT_18_WalkwayStairs', 'StairStringers', 'Landing',
                'Rail_L', 'Rail_R', 'FootPads'}
               | {f'Step_{i:02d}' for i in range(1, 7)}),
}

BUDGETS = {'KIT-04': 1500, 'KIT-06': 2500, 'KIT-17': 2000, 'KIT-18': 3000}

failures = []


def fail(msg):
    failures.append(msg)
    print('FAIL:', msg)


report = {}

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
    print(f'{key}: tris={tris} dims=X{dims[0]:.3f} Y{dims[1]:.3f} Z{dims[2]:.3f} '
          f'zmin={min(zs):.3f} zmax={max(zs):.3f}')
    print(f'{key}: nodes={sorted(names)}')
    if tris > BUDGETS[key]:
        fail(f'{key} {tris} tris > {BUDGETS[key]}')

    if key == 'KIT-04':
        # 4 m grid join: length exactly 4.0, end plates flush at +/-2.0.
        if abs(dims[0] - 4.0) > 0.005:
            fail(f'KIT-04 not flush with 4 m grid: X={dims[0]:.4f}')
        # I-profile section: flanges 0.25 wide (Y), 0.45 tall (Z) body;
        # end plates (0.4 x 0.5) are intentionally proud per prompt.
        flange = next(o for o in bpy.context.scene.objects
                      if o.name == 'Flange_Top')
        if abs(flange.dimensions.y - 0.25) > 0.005:
            fail(f'KIT-04 flange width not 0.25: {flange.dimensions.y:.4f}')
        if abs(flange.dimensions.z - 0.03) > 0.005:
            fail(f'KIT-04 flange thickness not 0.03: {flange.dimensions.z:.4f}')
        body_z = sorted(flange.matrix_world @ v for flange_dummy in ()
                        for v in ())  # placeholder no-op
        top_z = max((flange.matrix_world @ v.co).z for v in flange.data.vertices)
        if abs(top_z - 0.225) > 0.005:
            fail(f'KIT-04 body height not 0.45 (top {top_z:.4f})')
        # body centered at origin: end-plate bottom at z=-0.25, symmetric
        if abs(min(zs) + 0.25) > 0.01:
            fail(f'KIT-04 origin not body-centered: zmin={min(zs):.4f}')
    elif key == 'KIT-06':
        if abs(dims[2] - 4.0) > 0.005 or abs(min(zs)) > 0.005:
            fail(f'KIT-06 not 4.0 m tall from z=0: Z={dims[2]:.4f} zmin={min(zs):.4f}')
        # shaft cross-section: core 0.6 m (grid join); capital opens to 0.85
        shaft = next(o for o in bpy.context.scene.objects
                     if o.name == 'ShaftFluted_Core')
        if abs(shaft.dimensions.x - 0.6) > 0.01 or abs(shaft.dimensions.y - 0.6) > 0.01:
            fail(f'KIT-06 shaft section not 0.6: {shaft.dimensions.x:.3f}x{shaft.dimensions.y:.3f}')
        if dims[0] > 0.87 or dims[1] > 0.87:
            fail(f'KIT-06 wider than capital 0.85: {dims[0]:.3f}x{dims[1]:.3f}')
    elif key == 'KIT-17':
        # exact 2x2x0.1 module, origin at base center
        if abs(dims[0] - 2.0) > 0.005 or abs(dims[1] - 2.0) > 0.005:
            fail(f'KIT-17 footprint not exactly 2x2: {dims[0]:.4f}x{dims[1]:.4f}')
        if abs(dims[2] - 0.1) > 0.002 or abs(min(zs)) > 0.005:
            fail(f'KIT-17 height/origin off: Z={dims[2]:.4f} zmin={min(zs):.4f}')
        # centered origin: x/y extents symmetric
        if abs(max(xs) - 1.0) > 0.005 or abs(min(xs) + 1.0) > 0.005:
            fail(f'KIT-17 origin not centered in X: [{min(xs):.4f},{max(xs):.4f}]')
    else:  # KIT-18
        if dims[0] > 2.05 or abs(dims[1] - 1.4) > 0.02:
            fail(f'KIT-18 footprint off: {dims[0]:.3f}x{dims[1]:.3f}')
        if max(zs) > 2.6:  # 1.5 rise + 1.05 handrail on landing
            fail(f'KIT-18 too tall: {max(zs):.3f}')
        if min(zs) < -0.005:
            fail(f'KIT-18 below base plane: zmin={min(zs):.4f}')
    report[key] = (dims, tris)

# ------------------------------------------------- KIT-17 tiling grid check
print('\n--- KIT-17 seamless tiling: 3x3 grid, shared edges ---')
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


k17 = FILES['KIT-17']
placements = {}
for gx in (-1, 0, 1):
    for gy in (-1, 0, 1):
        placements[(gx, gy)] = bbox(place(k17, (gx * 2.0, gy * 2.0, 0)))

for (gx, gy), bb in placements.items():
    right = placements.get((gx + 1, gy))
    up = placements.get((gx, gy + 1))
    if right and abs(bb[1] - right[0]) > 0.005:
        fail(f'tile ({gx},{gy})->(+1,{gy}) X seam gap: {bb[1] - right[0]:.4f}')
    if up and abs(bb[3] - up[2]) > 0.005:
        fail(f'tile ({gx},{gy})->({gx},+1) Y seam gap: {bb[3] - up[2]:.4f}')
    if abs(bb[4]) > 0.005:
        fail(f'tile ({gx},{gy}) not at z=0: {bb[4]:.4f}')
print('X seams at x=-2/0/2 and Y seams at y=-2/0/2 checked (gap tolerance 5 mm)')

# --------------------------------- KIT-04 joins 4 m grid: beam spans wall tops
k04 = FILES['KIT-04']
beam = place(k04, (0, 0, 0))
bb = bbox(beam)
print(f'beam bbox x[{bb[0]:.3f},{bb[1]:.3f}]  -> endpoints at +/-2.0')
if abs(bb[0] + 2.0) > 0.005 or abs(bb[1] - 2.0) > 0.005:
    fail(f'KIT-04 endpoints not at +/-2.0: [{bb[0]:.4f},{bb[1]:.4f}]')

# KIT-06 column under beam: shaft fits, capital clears
k06 = FILES['KIT-06']
col = place(k06, (0, 0, 0))
cb = bbox(col)
print(f'column bbox z[{cb[4]:.3f},{cb[5]:.3f}] xy {cb[1] - cb[0]:.3f}x{cb[3] - cb[2]:.3f}')
if abs(cb[5] - 4.0) > 0.005:
    fail(f'KIT-06 top not at 4.0: {cb[5]:.4f}')

print(f'\nRESULT: {"ALL CHECKS PASSED" if not failures else f"{len(failures)} FAILURES"}')
