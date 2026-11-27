"""HITO-02 — La Torre Barolo-Rotwang (landmark.barolo-rotwang).

Builds the esoteric gothic-industrial tower per
docs/blender/hitos/HITO-02-barolo-rotwang.md and exports
public/models/landmarks/barolo-rotwang.glb. 100 m tall, 22x22 m footprint,
THREE readable sections: HellBase (0-20 m, oven arches + 4 side chimneys),
PurgatoryShaft (20-75 m, twin-arch galleries + 4 monumental half-embedded
gears + 2 exterior Tesla coils), ParadiseDome (75-92 m octagonal drum +
pointed copper dome) topped by BeaconFaro (92-100 m amber glass lantern +
8 m spire, node BeaconNode at its center). Exterior fire-escape helix
wraps the shaft. Dr. Varga's lab, shell of N7 (RF-086). Origin at the
center of the base (z = 0).

Budget: <= 50,000 tris (prompt).

Run:
  blender -b -P scripts/blender/hito02_barolo_rotwang.py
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
    _parent, box, cone, cyl, export_landmark, holder, mat, new_scene, sphere,
    torus,
)

OUT_GLB_REL = 'public/models/landmarks/barolo-rotwang.glb'

scene = new_scene()

# ---------------------------------------------------------------- materials
# Prompt: max 4 — BrickDark / BronzeDark / CopperVerdigris / GlassAmber.
M_BRICK = mat('FUR_Mat_BrickDark', '#4A2E22', 0.85, 0.0)
M_BRONZE = mat('FUR_Mat_BronzeDark', '#6E5A28', 0.5, 0.85)
M_COPPER = mat('FUR_Mat_CopperVerdigris', '#4E8A6A', 0.6, 0.4)
M_AMBER = mat('FUR_Mat_GlassAmber', '#D8B84A', 0.3, 0.0, emit=2.0)

ROOT = holder(scene, 'FUR_HITO_02_BaroloRotwang', None)

# ---------------------------------------------------------------- HellBase
# 20 m massive brick plinth with 9 enlarged oven arches on the front face
# (glTF -Y... modeled on +Y face) and 4 side chimneys (8 m) at the corners.
hell_h = holder(scene, 'HellBase', ROOT)
box('HellPlinth', 22, 22, 20, hell_h, (0, 0, 10), material=M_BRICK)
box('HellCornice', 23, 23, 1.0, hell_h, (0, 0, 20.0), material=M_BRONZE)
# Oven arches: 3x3 grid of recessed amber-glow slots with bronze frames.
for ix in (-1, 0, 1):
    for iy in (-1, 0, 1):
        ax, ay = ix * 6.5, iy * 6.5
        box(f'OvenFrame_{ix}{iy}', 4.0, 0.4, 5.0, hell_h,
            (ax, 11.05, ay + 0.0 + 3.2), material=M_BRONZE)
        box(f'OvenGlow_{ix}{iy}', 3.2, 0.3, 4.0, hell_h,
            (ax, 11.1, 3.2), material=M_AMBER)
        cone(f'OvenArch_{ix}{iy}', 1.6, 1.6, 0.4, 12, hell_h,
             (ax, 11.1, 5.3), rot=(math.pi / 2, 0, 0), material=M_BRONZE)
# Side chimneys (4, 8 m tall, at plinth corners).
for i, (cx, cy) in enumerate(((-9, -9), (9, -9), (-9, 9), (9, 9))):
    cyl(f'HellChimney_{i + 1}', 1.2, 8, 10, hell_h, (cx, cy, 24),
        material=M_BRICK)
    cyl(f'HellChimney_{i + 1}_Crown', 1.4, 0.8, 10, hell_h, (cx, cy, 28.2),
        material=M_BRONZE)

# ---------------------------------------------------------------- PurgatoryShaft
# 20-75 m main shaft: slightly tapering square tower with 9 gallery levels
# of twin arches (Barolo echo), 4 monumental gears (Ø6) half-embedded at
# different heights/faces, and 2 exterior Tesla coils (10 m).
shaft_h = holder(scene, 'PurgatoryShaft', ROOT)
shaft_body = cone('ShaftBody', 9.5, 7.5, 55, 4, shaft_h, (0, 0, 20 + 27.5),
                  rot=(0, 0, math.pi / 4), material=M_BRICK)
# 9 gallery levels: bronze balcony slab + twin amber arches on each face.
for lvl in range(9):
    gz = 24 + lvl * 5.5
    t = (gz - 20) / 55
    half = 9.5 - 2.0 * t + 0.4
    box(f'Gallery_{lvl + 1:02d}_Slab', half * 2, half * 2, 0.4, shaft_h,
        (0, 0, gz), material=M_BRONZE)
    for fx, fy in ((0, 1), (1, 0), (0, -1), (-1, 0)):
        for s in (-1, 1):
            ax = (fx * half + s * 2.0 * abs(fy))
            ay = (fy * half + s * 2.0 * abs(fx))
            box(f'Gallery_{lvl + 1:02d}_Arch_{fx}_{s}', 2.2, 0.5, 3.0, shaft_h,
                (ax, ay, gz + 2.2), material=M_AMBER)
# 4 monumental gears (Ø6 m) half-embedded at staggered heights/faces.
GEARS = [(11.0, 34, 0), (-11.0, 44, 1), (0, 54, 2), (0, -58, 3)]
for gi, (off, gz, face) in enumerate(GEARS):
    gh = holder(scene, f'ShaftGear_{gi + 1}', shaft_h)
    gh.location = (0, 0, 0)
    rot = {0: (math.pi / 2, 0, 0), 1: (math.pi / 2, 0, 0),
           2: (0, math.pi / 2, 0), 3: (0, math.pi / 2, 0)}[face]
    px = {0: 0, 1: 0, 2: 8.0, 3: -8.0}[face]
    py = {0: 8.0, 1: -8.0, 2: 0, 3: 0}[face]
    cyl(f'ShaftGear_{gi + 1}_Disc', 3.0, 0.8, 16, gh, (px, py, gz),
        rot=rot, material=M_BRONZE)
    cyl(f'ShaftGear_{gi + 1}_Hub', 0.8, 1.4, 10, gh, (px, py, gz),
        rot=rot, material=M_BRONZE)
    for t in range(12):
        ang = t * math.pi / 6
        tx, ty = px + math.cos(ang) * 3.3, py + math.sin(ang) * 3.3
        box(f'ShaftGear_{gi + 1}_Tooth_{t:02d}', 0.7, 0.7, 0.9, gh,
            (tx, ty, gz), rot=(0, 0, ang), material=M_BRONZE)
# 2 exterior Tesla coils (10 m) flanking the shaft base.
for ci, (cx, cy) in enumerate(((-12, 0), (12, 0))):
    ch = holder(scene, f'TeslaCoil_{ci + 1}', shaft_h)
    cyl(f'TeslaCoil_{ci + 1}_Base', 1.6, 2.0, 12, ch, (cx, cy, 21),
        material=M_BRONZE)
    cyl(f'TeslaCoil_{ci + 1}_Stack', 0.9, 8.0, 12, ch, (cx, cy, 26),
        material=M_BRONZE)
    for r in range(6):
        torus(f'TeslaCoil_{ci + 1}_Ring_{r + 1}', 1.15, 0.12, 12, ch,
              (cx, cy, 23.5 + r * 1.3), material=M_BRONZE)
    cyl(f'TeslaCoil_{ci + 1}_Cap', 1.4, 1.0, 12, ch, (cx, cy, 30.5),
        material=M_BRONZE)
    cyl(f'TeslaCoil_{ci + 1}_Electrode', 0.25, 1.5, 6, ch, (cx, cy, 31.7),
        material=M_BRONZE)

# ---------------------------------------------------------------- ParadiseDome
# 75-92 m: octagonal drum with 8 pointed-arch windows + pointed copper dome.
dome_h = holder(scene, 'ParadiseDome', ROOT, loc=(0, 0, 75))
cyl('DomeDrum', 6.5, 9, 8, dome_h, (0, 0, 4.5), material=M_BRICK)
for k in range(8):
    ang = k * math.pi / 4
    wx, wy = math.cos(ang) * 6.3, math.sin(ang) * 6.3
    box(f'DomeWindow_{k + 1:02d}', 1.4, 0.4, 3.2, dome_h,
        (wx, wy, 5.0), rot=(0, 0, ang), material=M_AMBER)
    cone(f'DomeWindowArch_{k + 1:02d}', 0.8, 0.8, 0.8, 8, dome_h,
         (wx, wy, 7.2), rot=(0, ang, 0), material=M_BRONZE)
cone('DomeCone', 6.8, 0.6, 8, 8, dome_h, (0, 0, 9 + 4), material=M_COPPER)
cyl('DomeRibTop', 0.4, 1.2, 8, dome_h, (0, 0, 16.6), material=M_BRONZE)

# ---------------------------------------------------------------- BeaconFaro
# 92-100 m: Ø4x5 m amber glass lantern with bronze blinds + 8 m needle.
# BeaconNode sits at the lantern center (motor rotates the sync beam here).
beacon_h = holder(scene, 'BeaconFaro', ROOT, loc=(0, 0, 92))
node = holder(scene, 'BeaconNode', beacon_h)
cyl('BeaconFloor', 2.6, 0.5, 12, beacon_h, (0, 0, 0.25), material=M_BRONZE)
cyl('BeaconGlass', 2.0, 5.0, 12, beacon_h, (0, 0, 3.0), material=M_AMBER)
for k in range(6):  # bronze blinds (louvers)
    torus(f'BeaconBlind_{k + 1}', 2.1, 0.1, 12, beacon_h,
          (0, 0, 1.4 + k * 0.8), material=M_BRONZE)
cone('BeaconCap', 2.3, 0.4, 1.6, 12, beacon_h, (0, 0, 6.3), material=M_COPPER)
cyl('BeaconSpire', 0.18, 8, 6, beacon_h, (0, 0, 11.0), material=M_BRONZE)
sphere('BeaconOrb', 0.3, beacon_h, (0, 0, 15.2), material=M_AMBER)

# ---------------------------------------------------------------- FireEscape
# Exterior helical emergency stair wrapping the shaft: 1 full turn from
# 22 m to 70 m — modeled as a spiral of short straight steps + thin rail.
stair_h = holder(scene, 'FireEscape', ROOT)
STEPS = 36
for s in range(STEPS):
    t = s / STEPS
    ang = t * 2 * math.pi
    z = 22 + t * 48
    r = 9.0
    sx, sy = math.cos(ang) * r, math.sin(ang) * r
    box(f'FireStep_{s:02d}', 2.2, 1.0, 0.15, stair_h,
        (sx, sy, z), rot=(0, 0, ang), material=M_BRONZE)
    if s % 4 == 0:
        box(f'FirePost_{s:02d}', 0.12, 0.12, 1.2, stair_h,
            (sx + math.cos(ang) * 1.0, sy + math.sin(ang) * 1.0, z + 0.7),
            rot=(0, 0, ang), material=M_BRONZE)

# ---------------------------------------------------------------- export
from paths import out_path  # noqa: E402

export_landmark(ROOT, out_path(OUT_GLB_REL))
