"""HITO-07 — El Teatro Colón Mecánico (landmark.teatro-colon).

Builds the monumental acoustic coliseum per
docs/blender/hitos/HITO-07-teatro-colon.md and exports
public/models/landmarks/teatro-colon.glb. Footprint 70x55 m; frontal U
foyer with a 12-column colonnade (14 m) and Déco stained glass; the
auditorium as a Ø45x40 m masonry drum with two twin-arc galleries and a
crown balustrade; 6 half-embedded bronze resonance drums (nodes
ResDrum_01..06); a monumental Ø50 m gear ring (48 teeth) wrapping the
drum waist; copper roof lantern with 12 warm windows; lateral stage
gate (8x10 m arch). Landmark of N6 (RF-086). Origin at the center of
the base (z = 0).

Budget: <= 45,000 tris (prompt).

Run:
  blender -b -P scripts/blender/hito07_teatro_colon.py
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
    box, cone, cyl, export_landmark, holder, mat, new_scene, sphere, torus,
)

OUT_GLB_REL = 'public/models/landmarks/teatro-colon.glb'

scene = new_scene()

# ---------------------------------------------------------------- materials
# Prompt: max 4 — StoneWarm / BrickMid / Brass / GlassAmber.
M_STONE = mat('FUR_Mat_StoneWarm', '#C9C2B4', 0.7, 0.0)
M_BRICK = mat('FUR_Mat_BrickMid', '#6B3F2E', 0.8, 0.0)
M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
M_AMBER = mat('FUR_Mat_GlassAmber', '#D8B84A', 0.3, 0.0, emit=1.2)

ROOT = holder(scene, 'FUR_HITO_07_TeatroColon', None)

DRUM_Z = 40  # auditorium drum height (Ø45)
DRUM_CY = -8  # drum center offset to the back

# ---------------------------------------------------------------- MainFoyer
# Frontal U-shaped foyer (front = +Y), 18 m tall, 12 columns of 14 m.
foyer_h = holder(scene, 'MainFoyer', ROOT)
box('FoyerBase', 50, 4, 1.2, foyer_h, (0, 21, 0.6), material=M_STONE)
box('FoyerSlab', 50, 18, 1.0, foyer_h, (0, 15, 18.5), material=M_STONE)
box('FoyerWing_L', 4, 18, 18, foyer_h, (-23, 15, 9), material=M_STONE)
box('FoyerWing_R', 4, 18, 18, foyer_h, (23, 15, 9), material=M_STONE)
box('FoyerBack', 50, 4, 18, foyer_h, (0, 6, 9), material=M_STONE)
# Colonnade: 12 monumental columns across the front.
for c in range(12):
    cx = -24.2 + c * 4.4
    cyl(f'ColonnadeColumn_{c + 1:02d}', 1.0, 14, 10, foyer_h, (cx, 23, 7.6),
        material=M_STONE)
    box(f'ColonnadeCapital_{c + 1:02d}', 2.4, 2.4, 0.8, foyer_h,
        (cx, 23, 15.0), material=M_STONE)
    box(f'ColonnadeBase_{c + 1:02d}', 2.2, 2.2, 0.8, foyer_h,
        (cx, 23, 0.8), material=M_STONE)
# Déco stained glass between the columns (upper band).
for g in range(11):
    gx = -22 + g * 4.4
    box(f'FoyerStainedGlass_{g + 1:02d}', 2.6, 0.2, 8, foyer_h,
        (gx, 23, 10), material=M_AMBER)
    box(f'FoyerGlassMullion_{g + 1:02d}', 0.2, 0.3, 8, foyer_h,
        (gx, 23.15, 10), material=M_BRASS)
# Geometric pediment over the colonnade.
box('FoyerArchitrave', 50, 3, 1.6, foyer_h, (0, 23, 16.4), material=M_STONE)
box('FoyerCornice', 52, 4, 1.0, foyer_h, (0, 23, 17.6), material=M_STONE)
for t in range(6):  # Déco relief blocks
    box(f'PedimentRelief_{t + 1}', 3.0, 0.4, 1.4, foyer_h,
        (-18.5 + t * 7.4, 23.2, 16.4), material=M_BRASS)

# ---------------------------------------------------------------- AuditoriumDrum
# Ø45x40 m masonry drum at the back with 2 twin-arc galleries and a crown
# balustrade.
drum_h = holder(scene, 'AuditoriumDrum', ROOT, loc=(0, DRUM_CY, 0))
cyl('DrumBody', 22.5, DRUM_Z, 24, drum_h, (0, 0, DRUM_Z / 2), material=M_BRICK)
for gal in range(2):  # twin-arc galleries
    gz = 12 + gal * 14
    torus(f'DrumGallery_{gal + 1}_Rail', 22.8, 0.3, 24, drum_h, (0, 0, gz),
          material=M_STONE)
    for k in range(10):
        ang = k * math.pi / 5
        wx, wy = math.cos(ang) * 22.2, math.sin(ang) * 22.2
        box(f'DrumGallery_{gal + 1}_Arc_{k + 1:02d}', 3.2, 0.5, 4.0, drum_h,
            (wx, wy, gz + 2.6), rot=(0, 0, ang), material=M_AMBER)
        cyl(f'DrumGallery_{gal + 1}_ArcTop_{k + 1:02d}', 1.7, 0.6, 10,
            drum_h, (wx, wy, gz + 4.8),
            rot=(0, ang, 0) if abs(wx) > abs(wy) else (ang, 0, 0),
            material=M_STONE)
box('DrumCornice', 46.5, 46.5, 1.2, drum_h, (0, 0, DRUM_Z + 0.6),
    material=M_STONE)
torus('DrumBalustrade_Rail', 22.9, 0.4, 24, drum_h, (0, 0, DRUM_Z),
      material=M_STONE)
for k in range(16):
    ang = k * math.pi / 8
    bx, by = math.cos(ang) * 22.9, math.sin(ang) * 22.9
    box(f'DrumBaluster_{k + 1:02d}', 0.5, 0.5, 1.6, drum_h, (bx, by, DRUM_Z + 0.8),
        rot=(0, 0, ang), material=M_STONE)

# ---------------------------------------------------------------- ResonanceDrums
# 6 bronze resonance drums (Ø8x5 m) half-embedded around the drum base,
# with riveted reinforcement rings — nodes ResDrum_01..06.
for ri in range(6):
    ang = ri * math.pi / 3 + math.pi / 6
    rx = math.cos(ang) * 21.0
    ry = DRUM_CY + math.sin(ang) * 21.0
    rh = holder(scene, f'ResDrum_{ri + 1:02d}', ROOT, loc=(rx, ry, 0))
    cyl(f'ResDrum_{ri + 1:02d}_Body', 4.0, 5.0, 16, rh, (0, 0, 2.5),
        material=M_BRASS)
    cone(f'ResDrum_{ri + 1:02d}_Head', 4.2, 3.8, 0.8, 16, rh, (0, 0, 5.2),
         material=M_BRASS)
    for rz in (1.2, 2.5, 3.8):
        torus(f'ResDrum_{ri + 1:02d}_Ring_{rz}'.replace('.', '_'), 4.1, 0.18,
              16, rh, (0, 0, rz), material=M_BRASS)

# ---------------------------------------------------------------- GearCrown
# Monumental gear ring Ø50 m (48 teeth) wrapping the drum waist, half
# embedded.
gear_h = holder(scene, 'GearCrown', ROOT, loc=(0, DRUM_CY, 0))
torus('GearCrown_Ring', 24.6, 1.2, 32, gear_h, (0, 0, 20), material=M_BRASS)
for t in range(48):
    ang = t * math.pi / 24
    tx = math.cos(ang) * 25.6
    ty = math.sin(ang) * 25.6
    box(f'GearCrown_Tooth_{t:02d}', 1.4, 1.4, 2.0, gear_h, (tx, ty, 20),
        rot=(0, 0, ang), material=M_BRASS)

# ---------------------------------------------------------------- RoofLantern
# Copper lantern on the drum top (Ø12x8 m) with 12 warm windows.
lan_h = holder(scene, 'RoofLantern', ROOT, loc=(0, DRUM_CY, DRUM_Z))
cyl('LanternDrum', 6.0, 5.0, 12, lan_h, (0, 0, 2.5), material=M_BRICK)
for k in range(12):
    ang = k * math.pi / 6
    wx = math.cos(ang) * 5.8
    wy = math.sin(ang) * 5.8
    box(f'LanternWindow_{k + 1:02d}', 1.6, 0.35, 3.0, lan_h, (wx, wy, 2.8),
        rot=(0, 0, ang), material=M_AMBER)
cone('LanternDome', 6.4, 0.5, 4.5, 12, lan_h, (0, 0, 5 + 2.2),
     material=M_BRASS)
cyl('LanternFinial', 0.3, 2.0, 6, lan_h, (0, 0, 12.2), material=M_BRASS)
sphere('LanternOrb', 0.4, lan_h, (0, 0, 13.3), material=M_AMBER)

# ---------------------------------------------------------------- StageGate
# Lateral stage-house gate: 8x10 m arch with iron doors + hoist pulleys
# (where the stage is "loaded"), on the +X side of the drum.
gate_h = holder(scene, 'StageGate', ROOT, loc=(26, DRUM_CY, 0))
box('StageGate_Wall', 12, 16, 26, gate_h, (3, 0, 13), material=M_BRICK)
cone('StageGate_Arch', 4.5, 4.5, 1.0, 14, gate_h, (-3.2, 0, 9),
     rot=(0, math.pi / 2, 0), material=M_BRICK)
box('StageGate_Door', 0.5, 8, 10, gate_h, (-3.2, 0, 5), material=M_BRASS)
for b in range(5):
    box(f'StageGate_DoorBar_{b + 1}', 0.6, 8.2, 0.5, gate_h,
        (-3.2, 0, 1 + b * 2), material=M_BRASS)
for pi in (-3, 3):
    cyl(f'StageGate_Pulley_{pi:+d}'.replace('+', 'p').replace('-', 'm'),
        0.8, 0.4, 12, gate_h, (-3.8, pi, 10.5),
        rot=(math.pi / 2, 0, 0), material=M_BRASS)

# ---------------------------------------------------------------- export
from paths import out_path  # noqa: E402

export_landmark(ROOT, out_path(OUT_GLB_REL))
