"""HITO-01 — El Coloso Kavanagh-Moloch (landmark.kavanagh-moloch).

Builds the stepped concrete-and-steel "ship-prow" colossus per
docs/blender/hitos/HITO-01-kavanagh-moloch.md and exports
public/models/landmarks/kavanagh-moloch.glb. 120 m tall, footprint
45x35 m shrinking through 4 setbacks (+30/+60/+90/+110 m); beveled
vertical prow edge on the SW corner pointing +Y; gravity counterweights
on the rear face; red beacon mast on the roof. Background/shell landmark
of N5 and N6 (RF-086). Origin at the center of the base (z = 0).

Budget: <= 50,000 tris (prompt). Windows are relief strips, no modeled
openings. Draco applied afterwards if the file exceeds 200 KB.

Run:
  blender -b -P scripts/blender/hito01_kavanagh_moloch.py
"""

import sys as _sys, os as _os
try:
    _path_dir = _os.path.dirname(_os.path.abspath(__file__))
except NameError:  # exec()ed in-process by another script
    _path_dir = _os.path.dirname(_os.path.abspath(_sys.argv[-1]))
if _path_dir not in _sys.path:
    _sys.path.insert(0, _path_dir)
import math

from hito_common import (
    box, cone, cyl, export_landmark, holder, mat, new_scene, sphere,
)

OUT_GLB_REL = 'public/models/landmarks/kavanagh-moloch.glb'

scene = new_scene()

# ---------------------------------------------------------------- materials
# Prompt: max 4 — ConcreteDark / SteelRiveted / GlassDark / LampRed (beacons).
M_CONCRETE = mat('FUR_Mat_ConcreteDark', '#4A4A48', 0.85, 0.0)
M_STEEL = mat('FUR_Mat_SteelRiveted', '#3A3F44', 0.6, 0.8)
M_GLASS = mat('FUR_Mat_GlassDark', '#22303A', 0.15, 0.2)
M_RED = mat('FUR_Mat_LampRed', '#C84B5A', 0.4, 0.0, emit=2.0)

ROOT = holder(scene, 'FUR_HITO_01_KavanaghMoloch', None)

# ---------------------------------------------------------------- tiers
# 4 stepped masses shrinking with height, each with a 0.5 m bevel suggested
# by a slightly narrower cap slab; concrete pour-joint relief lines every 4 m
# (modeled as thin recessed strips — cheap: 1 strip per 8 m per face).
TIERS = [  # (half_x, half_y, z0, z1)
    (22.5, 17.5, 0, 30),
    (18.0, 14.0, 30, 60),
    (13.5, 10.5, 60, 90),
    (10.0, 8.0, 90, 110),
]
tiers_h = holder(scene, 'MassingTiers', ROOT)
for i, (hx, hy, z0, z1) in enumerate(TIERS):
    h = z1 - z0
    box(f'Tier{i + 1}_Body', hx * 2, hy * 2, h, tiers_h,
        (0, 0, z0 + h / 2), material=M_CONCRETE)
    # Bevel cap: slightly larger slab at the setback floor (0.5 m chamfer feel).
    box(f'Tier{i + 1}_Cap', hx * 2 + 1.0, hy * 2 + 1.0, 0.5, tiers_h,
        (0, 0, z0 + 0.25), material=M_CONCRETE)
    # Pour-joint relief: one horizontal steel strip every 8 m on each face.
    z = z0 + 8
    k = 0
    while z < z1 - 1:
        box(f'Tier{i + 1}_Joint_Xp_{k:02d}', hx * 2, 0.12, 0.2, tiers_h,
            (0, hy, z), material=M_STEEL)
        box(f'Tier{i + 1}_Joint_Xn_{k:02d}', hx * 2, 0.12, 0.2, tiers_h,
            (0, -hy, z), material=M_STEEL)
        box(f'Tier{i + 1}_Joint_Yp_{k:02d}', 0.12, hy * 2, 0.2, tiers_h,
            (hx, 0, z), material=M_STEEL)
        box(f'Tier{i + 1}_Joint_Yn_{k:02d}', 0.12, hy * 2, 0.2, tiers_h,
            (-hx, 0, z), material=M_STEEL)
        z += 8
        k += 1

# ---------------------------------------------------------------- ribbon windows
# Continuous dark-glass bands (0.05 m relief) one per floor (3 m), following
# the setbacks; modeled as thin protruding strips on the 4 faces.
windows_h = holder(scene, 'RibbonWindows', ROOT)
FLOOR = 3.0
for i, (hx, hy, z0, z1) in enumerate(TIERS):
    z = z0 + 1.5
    k = 0
    while z < z1 - 1.0:
        box(f'Ribbon_Xp_T{i + 1}_{k:02d}', hx * 2 - 1.0, 0.05, 1.2, windows_h,
            (0, hy + 0.03, z), material=M_GLASS)
        box(f'Ribbon_Xn_T{i + 1}_{k:02d}', hx * 2 - 1.0, 0.05, 1.2, windows_h,
            (0, -hy - 0.03, z), material=M_GLASS)
        box(f'Ribbon_Yp_T{i + 1}_{k:02d}', 0.05, hy * 2 - 1.0, 1.2, windows_h,
            (hx + 0.03, 0, z), material=M_GLASS)
        box(f'Ribbon_Yn_T{i + 1}_{k:02d}', 0.05, hy * 2 - 1.0, 1.2, windows_h,
            (-hx - 0.03, 0, z), material=M_GLASS)
        z += FLOOR
        k += 1

# ---------------------------------------------------------------- prow edge
# 60 m long beveled steel keel cutting the SW corner (which, oriented prow
# to +Y, is the -X face mid-line): 2 m wide, 1 m proud, tapering to a point
# at 100 m, topped by a 12 m flag mast.
prow_h = holder(scene, 'ProwEdge', ROOT, loc=(-22.5, 0, 0))
# Keel: triangular vertical fin (4-vertex cone flattened) 0-60 m, then
# tapering needle 60-100 m.
box('ProwKeel_Base', 1.0, 2.0, 12, prow_h, (0.5, 0, 6), material=M_STEEL)
# Fin: vertical blade (4-vertex cone flattened, rotated to blade plane).
fin = cone('ProwFin', 2.2, 0.0, 48, 4, prow_h, (0, 0, 12 + 24),
           material=M_STEEL)
fin.scale = (0.5, 1.0, 1.0)
cyl('ProwNeedle', 0.25, 40, 6, prow_h, (0, 0, 80), material=M_STEEL)
cone('ProwTip', 0.25, 0.0, 8, 6, prow_h, (0, 0, 102), material=M_STEEL)
cyl('FlagMast', 0.15, 12, 6, prow_h, (0, 0, 108), material=M_STEEL)
box('FlagPanel', 0.06, 2.2, 1.2, prow_h, (-0.7, 0, 112.5), material=M_RED)
cone('ProwTip', 0.25, 0.0, 8, 6, prow_h, (0.55, 0, 102), material=M_STEEL)
cyl('FlagMast', 0.15, 12, 6, prow_h, (0.55, 0, 108), material=M_STEEL)
box('FlagPanel', 0.06, 2.2, 1.2, prow_h, (-0.6, 0, 112.5), material=M_RED)

# ---------------------------------------------------------------- base columns
# 8 riveted steel pilasters (0.8x0.8x30 m) flanking the base perimeter.
cols_h = holder(scene, 'RivetColumns', ROOT)
PIER = [(-14, -17.5), (-7, -17.5), (7, -17.5), (14, -17.5),
        (-14, 17.5), (-7, 17.5), (7, 17.5), (14, 17.5)]
for i, (px, py) in enumerate(PIER):
    box(f'Pilaster_{i + 1:02d}', 0.8, 0.8, 30, cols_h,
        (px, py, 15), material=M_STEEL)
    # Rivet bands: 3 torus-like strips per column (cheap boxes).
    for b in (6, 15, 24):
        box(f'Pilaster_{i + 1:02d}_Band_{b}', 1.0, 1.0, 0.3, cols_h,
            (px, py, b), material=M_STEEL)

# ---------------------------------------------------------------- counterweights
# Rear face (-Y): exposed balance structure — 2 hanging 15 m concrete blocks
# on steel beams + stylized decorative gears. THE lore piece.
cw_h = holder(scene, 'GravityBalance', ROOT, loc=(0, -17.5, 0))
for i, cx in enumerate((-12, 12)):
    box(f'BalanceBeam_{i + 1}', 0.6, 6.0, 0.6, cw_h,
        (cx, -3.0, 36), material=M_STEEL)
    box(f'BalanceCable_{i + 1}a', 0.25, 0.25, 6, cw_h,
        (cx - 2, -5.5, 33), material=M_STEEL)
    box(f'BalanceCable_{i + 1}b', 0.25, 0.25, 6, cw_h,
        (cx + 2, -5.5, 33), material=M_STEEL)
    box(f'BalanceBlock_{i + 1}', 8, 6, 15, cw_h,
        (cx, -5.5, 22.5), material=M_CONCRETE)
    box(f'BalanceBlockFrame_{i + 1}t', 8.6, 6.6, 0.5, cw_h,
        (cx, -5.5, 30.2), material=M_STEEL)
    box(f'BalanceBlockFrame_{i + 1}b', 8.6, 6.6, 0.5, cw_h,
        (cx, -5.5, 14.8), material=M_STEEL)
# Decorative gears (stylized: toothed cylinders).
for i, (gx, gz, teeth) in enumerate(((-12, 38, 10), (12, 38, 12), (0, 40, 14))):
    gear = cyl(f'BalanceGear_{i + 1}', 2.5, 0.6, 14, cw_h,
               (gx, -3.0, gz), rot=(math.pi / 2, 0, 0), material=M_STEEL)
    for t in range(teeth):
        ang = t * 2 * math.pi / teeth
        box(f'BalanceGear_{i + 1}_Tooth_{t:02d}', 0.5, 0.6, 0.8, cw_h,
            (gx + math.cos(ang) * 2.7, -3.0, gz + math.sin(ang) * 2.7),
            rot=(0, 0, ang), material=M_STEEL)

# ---------------------------------------------------------------- roof mast
# Crown: parapet + transmission antenna (8 m) + 3 small red emissive beacons.
crown_h = holder(scene, 'RoofMast', ROOT)
hx, hy = TIERS[-1][0], TIERS[-1][1]
box('RoofParapet', hx * 2, hy * 2, 1.5, crown_h, (0, 0, 110.75),
    material=M_CONCRETE)
cyl('AntennaMast', 0.4, 8, 6, crown_h, (0, 0, 115), material=M_STEEL)
for i in range(3):
    sphere(f'Beacon_{i + 1}', 0.5, crown_h,
           (0, 0, 112 + i * 2.5), material=M_RED)
cone('AntennaTip', 0.15, 0.0, 2, 6, crown_h, (0, 0, 119.5), material=M_STEEL)

# ---------------------------------------------------------------- export
from paths import out_path  # noqa: E402

export_landmark(ROOT, out_path(OUT_GLB_REL))
