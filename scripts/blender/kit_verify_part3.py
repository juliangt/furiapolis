"""Verify KIT-05/07/19/20 exports: node names, dims, tris + stacking checks.

- KIT-19 facade must be exactly 4.0 m wide (X) and 8.0 m tall (Z), base at z=0.
- KIT-20 mansard core footprint must be exactly 4.0x4.0 m (KIT-19 module).
- Stacking: placing the mansard on top of the facade must leave ZERO vertical
  gap (facade zmax == mansard zmin placed at facade top) and the mansard core
  must not overhang the facade width.
Run: Blender -b -P scripts/blender/kit_verify_part3.py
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
    'KIT-05': DIR + 'column-artdeco.glb',
    'KIT-07': DIR + 'dome-copper.glb',
    'KIT-19': DIR + 'facade-artdeco.glb',
    'KIT-20': DIR + 'mansard-roof.glb',
}

EXPECTED_NODES = {
    'KIT-05': {'FUR_KIT_05_ColumnArtDeco', 'BasePedestal', 'Shaft',
               'Capital', 'BrassInlay_Top', 'BrassInlay_Base'},
    'KIT-07': {'FUR_KIT_07_DomeCopper', 'Drum', 'Cornice', 'DomeShell',
               'Lantern', 'Finial'},
    'KIT-19': {'FUR_KIT_19_FacadeArtDeco', 'WallCore', 'Window_A',
               'Window_B', 'Spandrels', 'Coping', 'MullionFrame'},
    'KIT-20': {'FUR_KIT_20_Mansard', 'Cornice', 'MansardCore', 'Dormer_A',
               'Dormer_B', 'Chimney_A', 'Chimney_B', 'RidgeCap'},
}

BUDGETS = {'KIT-05': 3500, 'KIT-07': 6000, 'KIT-19': 5000, 'KIT-20': 4000}

failures = []


def fail(msg):
    failures.append(msg)
    print('FAIL:', msg)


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
    if abs(min(zs)) > 0.005:
        fail(f'{key} origin not at base plane: zmin={min(zs):.4f}')

    if key == 'KIT-05':
        if abs(dims[2] - 5.0) > 0.005:
            fail(f'KIT-05 not 5.0 m tall: {dims[2]:.4f}')
        if dims[0] > 0.95 or dims[1] > 0.95:
            fail(f'KIT-05 base wider than 0.9: {dims[0]:.3f}x{dims[1]:.3f}')
        shaft = next(o for o in bpy.context.scene.objects if o.name.startswith('Shaft_Fluted'))
        if abs(shaft.dimensions.z - 3.4) > 0.01:
            fail(f'KIT-05 shaft not 3.4 m: {shaft.dimensions.z:.4f}')
    elif key == 'KIT-07':
        # drum core is the 6x6 module; cornice denticles are proud by design
        drum = next(o for o in bpy.context.scene.objects
                    if o.name.startswith('Drum_Core'))
        if abs(drum.dimensions.x - 6.0) > 0.01 or abs(drum.dimensions.y - 6.0) > 0.01:
            fail(f'KIT-07 drum core not 6x6: {drum.dimensions.x:.3f}x{drum.dimensions.y:.3f}')
        if dims[0] > 6.8 or dims[1] > 6.8:
            fail(f'KIT-07 footprint beyond cornice+denticles: {dims[0]:.3f}x{dims[1]:.3f}')
        if dims[2] > 6.7:
            fail(f'KIT-07 taller than 6.5 (tol 0.2): {dims[2]:.3f}')
    elif key == 'KIT-19':
        if abs(dims[0] - 4.0) > 0.005:
            fail(f'KIT-19 width not exactly 4.0: {dims[0]:.4f}')
        # wall core spans the full 0.6 m; proud frames/drip may exceed slightly
        slab = next(o for o in bpy.context.scene.objects
                    if o.name.startswith('WallCore_Slab'))
        slab_ymin = min((slab.matrix_world @ v.co).y for v in slab.data.vertices)
        if abs(slab_ymin + 0.3) > 0.005 or abs(slab.dimensions.y - 0.55) > 0.005:
            fail(f'KIT-19 wall core off: ymin={slab_ymin:.4f} depth={slab.dimensions.y:.4f}')
        if dims[1] > 0.9:
            fail(f'KIT-19 proud elements excessive: {dims[1]:.4f}')
        if abs(dims[2] - 8.0) > 0.005:
            fail(f'KIT-19 height not exactly 8.0: {dims[2]:.4f}')
    else:  # KIT-20
        if abs(dims[2] - 2.2) > 0.01:
            fail(f'KIT-20 not 2.2 m tall: {dims[2]:.4f}')
        core = next(o for o in bpy.context.scene.objects
                    if o.name.startswith('MansardCore_Body'))
        if abs(core.dimensions.x - 4.0) > 0.005 or abs(core.dimensions.y - 4.0) > 0.005:
            fail(f'KIT-20 core footprint not 4x4: '
                 f'{core.dimensions.x:.4f}x{core.dimensions.y:.4f}')

# ------------------------------------------------- KIT-19/20 stacking check
print('\n--- KIT-19 + KIT-20 stacking: zero gap, shared 4 m module ---')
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


fac = place(FILES['KIT-19'], (0, 0, 0))
fb = bbox(fac)
man = place(FILES['KIT-20'], (0, 0, fb[5]))  # sit mansard on facade top
mb = bbox(man)

fac_top = fb[5]
man_bot = mb[4]
gap = man_bot - fac_top
print(f'facade top z={fac_top:.4f}, mansard bottom z={man_bot:.4f}, gap={gap:.4f}')
if abs(gap) > 0.005:
    fail(f'stack gap {gap:.4f} m (expected 0 +/- 5 mm)')

print(f'facade width X={fb[1] - fb[0]:.4f}, mansard core width X=4.0')
# mansard CORE (not the proud cornice) must fit within facade width
core = next(o for o in bpy.context.scene.objects
            if o.name.startswith('MansardCore_Body'))
cb = bbox([core])
if cb[0] < fb[0] - 0.005 or cb[1] > fb[1] + 0.005:
    fail(f'mansard core overhangs facade: core[{cb[0]:.4f},{cb[1]:.4f}] '
         f'facade[{fb[0]:.4f},{fb[1]:.4f}]')
if abs((cb[1] - cb[0]) - (fb[1] - fb[0])) > 0.005:
    fail(f'module width mismatch: mansard core {cb[1] - cb[0]:.4f} '
         f'vs facade {fb[1] - fb[0]:.4f}')
print(f'stack total height: {mb[5]:.4f} (facade 8.0 + mansard 2.2 = 10.2)')
if abs(mb[5] - 10.2) > 0.02:
    fail(f'stack height off: {mb[5]:.4f}')

# side-by-side facades must abut exactly (X module continuity)
fac2 = place(FILES['KIT-19'], (4.0, 0, 0))
f2 = bbox(fac2)
if abs(f2[0] - fb[1]) > 0.005:
    fail(f'facade side seam gap: {f2[0] - fb[1]:.4f}')

print(f'\nRESULT: {"ALL CHECKS PASSED" if not failures else f"{len(failures)} FAILURES"}')
