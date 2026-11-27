"""HITO-04 — El Palacio de las Aguas Corrientes (landmark.palacio-aguas).

Builds the ceramic-clad palace per
docs/blender/hitos/HITO-04-palacio-aguas.md and exports
public/models/landmarks/palacio-aguas.glb. Footprint 60x40 m, solid
45 m block with mansard roofs and corner turrets; geometric ceramic
bas-relief panels on the front, 4 copper-coned corner turrets (52 m),
protruding central pavilion with water-wave pediment and 6-arch loggia,
slate mansards, and — the functional truth on the REAR face — 4
monumental Ø1.5 m water conduits down to the ground. Landmark of N4
(RF-086). Origin at the center of the base (z = 0).

Budget: <= 45,000 tris (prompt).

Run:
  blender -b -P scripts/blender/hito04_palacio_aguas.py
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

OUT_GLB_REL = 'public/models/landmarks/palacio-aguas.glb'

scene = new_scene()

# ---------------------------------------------------------------- materials
# Prompt: max 4 — CeramicCream / CeramicTerracotta / CopperVerdigris /
# IronCast.
M_CREAM = mat('FUR_Mat_CeramicCream', '#C8B890', 0.6, 0.0)
M_TERRA = mat('FUR_Mat_CeramicTerracotta', '#7A4A32', 0.6, 0.0)
M_COPPER = mat('FUR_Mat_CopperVerdigris', '#3E7A5E', 0.55, 0.3)
M_IRON = mat('FUR_Mat_IronCast', '#2B2E33', 0.6, 0.7)

ROOT = holder(scene, 'FUR_HITO_04_PalacioAguas', None)

# ---------------------------------------------------------------- PalaceBlock
# Main block 60x40x45 with 3 double-height stories (12 m each); the ceramic
# cladding is suggested by raised geometric relief panels (waves + shields,
# 0.04 m feel -> modeled 0.1 m deep, non-figurative).
block_h = holder(scene, 'PalaceBlock', ROOT)
box('PalaceBody', 60, 40, 45, block_h, (0, 0, 22.5), material=M_CREAM)
# String courses between the 3 stories.
for s in (12, 24, 36):
    box(f'StringCourse_{s}', 60.8, 40.8, 0.6, block_h, (0, 0, s),
        material=M_TERRA)
# Relief panels on the front (+Y) face: wave bands + shield medallions.
FRONT_Y = 20.15
for col in range(9):
    px = -26 + col * 6.5
    for row in range(3):
        pz = 6 + row * 12
        box(f'ReliefWave_{col:02d}_{row}', 5.2, 0.12, 2.2, block_h,
            (px, FRONT_Y, pz), material=M_TERRA)
        for w in range(4):  # wave teeth
            box(f'ReliefWave_{col:02d}_{row}_Tooth_{w}', 0.7, 0.16, 1.6,
                block_h, (px - 1.8 + w * 1.2, FRONT_Y + 0.03, pz + 0.4),
                material=M_TERRA)
        cyl(f'ReliefShield_{col:02d}_{row}', 1.2, 0.14, 12, block_h,
            (px, FRONT_Y + 0.03, pz + 3.2), rot=(math.pi / 2, 0, 0),
            material=M_TERRA)
# Twin windows flanking each panel column (recessed dark strips).
for col in range(10):
    px = -27 + col * 6
    for row in range(3):
        pz = 6 + row * 12
        box(f'Window_{col:02d}_{row}_L', 1.4, 0.15, 4.5, block_h,
            (px - 1.6, FRONT_Y, pz + 3.2), material=M_IRON)
        box(f'Window_{col:02d}_{row}_R', 1.4, 0.15, 4.5, block_h,
            (px + 1.6, FRONT_Y, pz + 3.2), material=M_IRON)

# ---------------------------------------------------------------- CornerTurrets
# 4 corner turrets, 52 m, square 8x8, with copper conical caps + twin
# windows per story.
TUR = [(-26, -16), (-26, 16), (26, -16), (26, 16)]
for ti, (tx, ty) in enumerate(TUR):
    th = holder(scene, f'CornerTurret_{ti + 1:02d}', ROOT, loc=(tx, ty, 0))
    box(f'CornerTurret_{ti + 1:02d}_Body', 8, 8, 45, th, (0, 0, 22.5),
        material=M_CREAM)
    box(f'CornerTurret_{ti + 1:02d}_Band', 8.8, 8.8, 0.8, th, (0, 0, 45),
        material=M_TERRA)
    cone(f'CornerTurret_{ti + 1:02d}_Cap', 5.2, 0.4, 7, 12, th,
         (0, 0, 48.5), material=M_COPPER)
    cyl(f'CornerTurret_{ti + 1:02d}_Finial', 0.25, 2.4, 6, th, (0, 0, 52.6),
        material=M_COPPER)
    for row in range(3):
        pz = 6 + row * 12
        box(f'CornerTurret_{ti + 1:02d}_Win_{row}_A', 1.2, 0.15, 4, th,
            (-2, 4.05, pz + 4), material=M_IRON)
        box(f'CornerTurret_{ti + 1:02d}_Win_{row}_B', 1.2, 0.15, 4, th,
            (2, 4.05, pz + 4), material=M_IRON)

# ---------------------------------------------------------------- CentralPavilion
# Protruding front pavilion (20x8x50 m) with geometric wave pediment and a
# 6-arch loggia.
pav_h = holder(scene, 'CentralPavilion', ROOT, loc=(0, 20, 0))
box('PavilionBody', 20, 8, 50, pav_h, (0, 0, 25), material=M_CREAM)
box('PavilionCornice', 21, 9, 1.0, pav_h, (0, 0, 50), material=M_TERRA)
# Wave pediment (triangle + wave relief).
cone('PavilionPediment', 11.2, 0.0, 4.5, 4, pav_h, (0, 0.4, 52.2),
     rot=(0, 0, math.pi / 4), material=M_CREAM)
for w in range(5):
    box(f'PedimentWave_{w + 1}', 1.6, 0.2, 1.0, pav_h,
        (-4 + w * 2, 0.55, 51.4 + abs(2 - w) * -0.5 + 1.2), material=M_TERRA)
# 6-arch loggia on the front face.
for a in range(6):
    ax = -7.5 + a * 3
    cyl(f'LoggiaArch_{a + 1}', 1.2, 0.5, 12, pav_h, (ax, -3.6, 46),
        rot=(math.pi / 2, 0, 0), material=M_TERRA)
    box(f'LoggiaGlow_{a + 1}', 2.0, 0.3, 6, pav_h, (ax, -3.7, 42),
        material=M_IRON)
    cyl(f'LoggiaColumn_{a + 1}', 0.5, 10, 8, pav_h, (ax, -4.2, 39),
        material=M_CREAM)

# ---------------------------------------------------------------- Mansards
# Slate mansard roofs between the turrets along the top, copper trim.
man_h = holder(scene, 'Mansards', ROOT)
for mi, (mx, my, w) in enumerate((
        (0, 16, 40), (0, -16, 40), (-26, 0, 22), (26, 0, 22))):
    box(f'Mansard_{mi + 1:02d}_Lower', w, 9, 3.0, man_h, (mx, my, 46.5),
        material=M_IRON)
    box(f'Mansard_{mi + 1:02d}_Upper', w - 1, 7, 2.0, man_h, (mx, my, 49.0),
        material=M_IRON)
    box(f'Mansard_{mi + 1:02d}_Trim', w + 0.4, 9.4, 0.4, man_h,
        (mx, my, 48.1), material=M_COPPER)

# ---------------------------------------------------------------- WaterConduits
# THE functional truth: 4 monumental Ø1.5 m pipes down the REAR face with
# flanges and ground anchors.
con_h = holder(scene, 'WaterConduits', ROOT, loc=(0, -20.2, 0))
for pi, px in enumerate((-18, -6, 6, 18)):
    cyl(f'Conduit_{pi + 1:02d}', 0.75, 45, 10, con_h, (px, 0, 22.5),
        material=M_IRON)
    for fz in (8, 20, 32, 44):
        cyl(f'Conduit_{pi + 1:02d}_Flange_{fz}', 1.0, 0.3, 10, con_h,
            (px, 0, fz), material=M_IRON)
    box(f'Conduit_{pi + 1:02d}_Anchor', 1.6, 1.6, 1.2, con_h, (px, 0, 0.6),
        material=M_IRON)

# ---------------------------------------------------------------- EntryLoggia
# Front entry: 5 stone steps + wrought-iron portal (door modeled closed).
ent_h = holder(scene, 'EntryLoggia', ROOT, loc=(0, 24, 0))
for s in range(5):
    box(f'EntryStep_{s + 1}', 16 - s * 0.8, 0.9, 0.4, ent_h,
        (0, s * 0.9, 0.2 + s * 0.4), material=M_CREAM)
box('EntryPortalFrame_L', 0.6, 0.6, 7, ent_h, (-4.5, 4.6, 3.9),
    material=M_IRON)
box('EntryPortalFrame_R', 0.6, 0.6, 7, ent_h, (4.5, 4.6, 3.9),
    material=M_IRON)
box('EntryPortalFrame_T', 9.6, 0.6, 0.6, ent_h, (0, 4.6, 7.2),
    material=M_IRON)
box('EntryDoor', 8.4, 0.3, 6.6, ent_h, (0, 4.6, 3.5), material=M_IRON)
torus('EntryEmblem', 1.0, 0.1, 16, ent_h, (0, 4.85, 5.2),
      (math.pi / 2, 0, 0), M_COPPER)
sphere('EntryKnob', 0.3, ent_h, (-2.4, 4.85, 3.2), material=M_COPPER)

# ---------------------------------------------------------------- export
from paths import out_path  # noqa: E402

export_landmark(ROOT, out_path(OUT_GLB_REL))
