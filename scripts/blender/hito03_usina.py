"""HITO-03 — La Usina del Riachuelo (landmark.usina).

Builds the industrial brick cathedral per
docs/blender/hitos/HITO-03-usina.md and exports
public/models/landmarks/usina.glb. Footprint 80x50 m; main nave
50x30x40 m with gable roof + 20 m amber skylight; two 20 m side naves;
rear elevated turbine hall (30x25x28 m) with three giant round-arch
windows; 4 colossal Ø4x60 m chimneys (nodes Chimney_01..04 — the motor
adds vapor); 4 crenellated corner towers (24 m); 3 water intake gates
on the front. Background/shell landmark of N2 (RF-086). Origin at the
center of the base (z = 0).

Budget: <= 45,000 tris (prompt).

Run:
  blender -b -P scripts/blender/hito03_usina.py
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
    box, cone, cyl, export_landmark, holder, mat, new_scene,
)

OUT_GLB_REL = 'public/models/landmarks/usina.glb'

scene = new_scene()

# ---------------------------------------------------------------- materials
# Prompt: max 4 — BrickDark / BrickMid / IronCast / GlassAmber.
M_BRICK_D = mat('FUR_Mat_BrickDark', '#4A2E22', 0.85, 0.0)
M_BRICK_M = mat('FUR_Mat_BrickMid', '#6B3F2E', 0.8, 0.0)
M_IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.6, 0.7)
M_AMBER = mat('FUR_Mat_GlassAmber', '#D8B84A', 0.3, 0.0, emit=1.2)

ROOT = holder(scene, 'FUR_HITO_03_Usina', None)

# ---------------------------------------------------------------- MainNave
# Main hall along X (50x30, walls to 32 m, gable apex 40 m) centered on the
# front half of the footprint (front = +Y).
nave_h = holder(scene, 'MainNave', ROOT, loc=(0, -10, 0))
box('NaveWall_Front', 50, 1.2, 32, nave_h, (0, 15, 16), material=M_BRICK_D)
box('NaveWall_Back', 50, 1.2, 32, nave_h, (0, -15, 16), material=M_BRICK_D)
box('NaveWall_Left', 1.2, 30, 32, nave_h, (-25, 0, 16), material=M_BRICK_D)
box('NaveWall_Right', 1.2, 30, 32, nave_h, (25, 0, 16), material=M_BRICK_D)
# Brick band courses (BrickMid) every 8 m on the long faces.
for b in (8, 16, 24):
    box(f'NaveBand_Front_{b}', 50, 0.15, 0.8, nave_h, (0, 15.7, b),
        material=M_BRICK_M)
    box(f'NaveBand_Back_{b}', 50, 0.15, 0.8, nave_h, (0, -15.7, b),
        material=M_BRICK_M)
# Gable roof: two slabs meeting at 40 m apex + gable end walls.
cone('NaveGable_Front', 25.6, 0.0, 8, 4, nave_h, (0, 15, 36),
     rot=(0, 0, 0), material=M_BRICK_D)
cone('NaveGable_Back', 25.6, 0.0, 8, 4, nave_h, (0, -15, 36),
     rot=(0, 0, 0), material=M_BRICK_D)
slope = math.atan2(8, 30)
for side, sign in ((1, 1), (-1, -1)):
    roof = box(f'NaveRoof_{side}', 51, 31.2, 0.5, nave_h,
               (0, sign * 7.6, 35.6),
               rot=(sign * slope, 0, 0), material=M_IRON)
# Exposed roof beams.
for bx in (-20, -10, 0, 10, 20):
    box(f'NaveBeam_{bx:+03d}'.replace('+', 'p').replace('-', 'm'),
        0.5, 30, 0.7, nave_h, (bx, 0, 39.4), material=M_IRON)
# 20 m longitudinal skylight (amber glass) on the ridge.
box('NaveSkylight', 20, 2.2, 1.6, nave_h, (0, 0, 40.3), material=M_AMBER)
box('NaveSkylightFrame', 20.6, 2.8, 0.3, nave_h, (0, 0, 41.2),
    material=M_IRON)

# ---------------------------------------------------------------- SideNaves
# Two 20 m tall side halls (15x45 each) flanking the main nave along X.
side_h = holder(scene, 'SideNaves', ROOT)
for si, sx in enumerate((-32.5, 32.5)):
    box(f'SideNave_{si + 1}_Body', 15, 45, 20, side_h, (sx, -10, 10),
        material=M_BRICK_D)
    # Shed roofs (single slope to the outside).
    box(f'SideNave_{si + 1}_Roof', 16, 46, 0.5, side_h,
        (sx + (1.5 if sx > 0 else -1.5), -10, 20.6),
        rot=(-0.16 if sx > 0 else 0.16, 0, 0), material=M_IRON)
    # Iron gate doors (modeled closed) on the outer face, 3 per nave.
    for d in (-14, 0, 14):
        box(f'SideNave_{si + 1}_Door_{abs(d):02d}', 0.3, 6, 10, side_h,
            (sx + (7.6 if sx > 0 else -7.6), -10 + d, 5), material=M_IRON)
        box(f'SideNave_{si + 1}_DoorFrame_{abs(d):02d}', 0.4, 6.8, 0.5,
            side_h, (sx + (7.6 if sx > 0 else -7.6), -10 + d, 10.2),
            material=M_IRON)

# ---------------------------------------------------------------- TurbineHall
# Rear elevated volume (30x25x28 m, along X at the back) with three giant
# round-arch windows (8x16 m) with iron mullions on the +Y face.
th_h = holder(scene, 'TurbineHall', ROOT, loc=(20, 30, 0))
box('TurbineHall_Body', 30, 25, 28, th_h, (0, 0, 14), material=M_BRICK_D)
box('TurbineHall_Cornice', 31, 26, 1.0, th_h, (0, 0, 28.2), material=M_IRON)
for wi, wx in enumerate((-9, 0, 9)):
    # Arch window: amber slab + semicircular top + iron mullion grid.
    box(f'TurbineWindow_{wi + 1}_Glass', 8, 0.4, 12, th_h,
        (wx, 12.6, 9), material=M_AMBER)
    cyl(f'TurbineWindow_{wi + 1}_Top', 4.0, 0.5, 14, th_h,
        (wx, 12.6, 15), rot=(math.pi / 2, 0, 0), material=M_AMBER)
    cone(f'TurbineWindow_{wi + 1}_ArchRing', 4.3, 4.3, 0.6, 14, th_h,
         (wx, 12.6, 15), rot=(math.pi / 2, 0, 0), material=M_IRON)
    box(f'TurbineWindow_{wi + 1}_Mullion_V', 0.3, 0.5, 12, th_h,
        (wx, 12.8, 9), material=M_IRON)
    for my in (4, 8, 12):
        box(f'TurbineWindow_{wi + 1}_Mullion_H_{my}', 8, 0.5, 0.3, th_h,
            (wx, 12.8, my), material=M_IRON)

# ---------------------------------------------------------------- Chimneys
# 4 colossal Ø4 m, 60 m brick chimneys with brick rings + iron crowns.
# Nodes Chimney_01..04 for the engine vapor emitters.
CHIMNEYS = [(-38, -38), (-38, 18), (38, -38), (38, 18)]
for ci, (cx, cy) in enumerate(CHIMNEYS):
    ch = holder(scene, f'Chimney_{ci + 1:02d}', ROOT, loc=(cx, cy, 0))
    cone(f'Chimney_{ci + 1:02d}_Shaft', 2.6, 1.8, 60, 12, ch,
         (0, 0, 30), material=M_BRICK_D)
    for rz in (15, 30, 45):
        cyl(f'Chimney_{ci + 1:02d}_Ring_{rz}', 2.4 - rz * 0.012, 1.0, 12, ch,
            (0, 0, rz), material=M_BRICK_M)
    cyl(f'Chimney_{ci + 1:02d}_Crown', 2.1, 1.4, 12, ch, (0, 0, 60.2),
        material=M_IRON)

# ---------------------------------------------------------------- Battlements
# 4 crenellated corner towers (24 m, 6x6) with arrow-slit windows.
BAT = [(-40, 32), (-40, -32), (40, 32), (40, -32)]
for bi, (bx, by) in enumerate(BAT):
    bh = holder(scene, f'BattlementTower_{bi + 1:02d}', ROOT, loc=(bx, by, 0))
    box(f'BattlementTower_{bi + 1:02d}_Body', 6, 6, 24, bh, (0, 0, 12),
        material=M_BRICK_D)
    box(f'BattlementTower_{bi + 1:02d}_Cap', 6.8, 6.8, 1.0, bh, (0, 0, 24.2),
        material=M_BRICK_M)
    # Merlons: 3 per side.
    for s in range(3):
        off = -2 + s * 2
        box(f'BattlementTower_{bi + 1:02d}_Merlon_Xp_{s}', 1.2, 1.2, 1.2, bh,
            (off, 3.0, 25.3), material=M_BRICK_D)
        box(f'BattlementTower_{bi + 1:02d}_Merlon_Xn_{s}', 1.2, 1.2, 1.2, bh,
            (off, -3.0, 25.3), material=M_BRICK_D)
        box(f'BattlementTower_{bi + 1:02d}_Merlon_Yp_{s}', 1.2, 1.2, 1.2, bh,
            (3.0, off, 25.3), material=M_BRICK_D)
        box(f'BattlementTower_{bi + 1:02d}_Merlon_Yn_{s}', 1.2, 1.2, 1.2, bh,
            (-3.0, off, 25.3), material=M_BRICK_D)
    # Arrow-slit windows (thin recessed amber strips).
    box(f'BattlementTower_{bi + 1:02d}_Slit_Xp', 0.15, 0.3, 3, bh,
        (3.05, 0, 17), material=M_AMBER)
    box(f'BattlementTower_{bi + 1:02d}_Slit_Xn', 0.15, 0.3, 3, bh,
        (-3.05, 0, 17), material=M_AMBER)

# ---------------------------------------------------------------- IntakeGates
# 3 water-intake arch gates on the front (+Y) face: iron grilles + hoist
# pulleys, over the implied river.
gate_h = holder(scene, 'IntakeGates', ROOT, loc=(0, 24.4, 0))
for gi, gx in enumerate((-10, 0, 10)):
    cone(f'IntakeArch_{gi + 1}', 4.2, 4.2, 0.8, 14, gate_h,
         (gx, 0, 6), rot=(math.pi / 2, 0, 0), material=M_BRICK_D)
    box(f'IntakeGrille_{gi + 1}', 7, 0.4, 8, gate_h, (gx, 0, 4),
        material=M_IRON)
    for b in range(5):
        box(f'IntakeGrille_{gi + 1}_Bar_{b + 1}', 0.4, 0.55, 8, gate_h,
            (gx - 3 + b * 1.5, 0.06, 4), material=M_IRON)
    cyl(f'IntakePulley_{gi + 1}', 0.9, 0.4, 12, gate_h, (gx, 0.6, 9.5),
        rot=(0, math.pi / 2, 0), material=M_IRON)
box('IntakeDeck', 34, 3, 1.2, gate_h, (0, -0.6, 0.6), material=M_IRON)

# ---------------------------------------------------------------- export
from paths import out_path  # noqa: E402

export_landmark(ROOT, out_path(OUT_GLB_REL))
