"""HITO-06 — La Confitería del Molino Aéreo (landmark.molino-aereo).

Builds the warm Guild refuge per
docs/blender/hitos/HITO-06-molino-aereo.md and exports
public/models/landmarks/molino-aereo.glb. Corner tower with dome and
its signature: a GREAT Ø12 m bronze windmill mounted on the raised
corner at 24 m (node MillSpin at the axle — the motor spins it slowly;
MillHub carries the stained-glass rosette). L-shaped 18x18 m body of
4 floors (4.5 m each), tower to 30 m, pointed copper dome, warm
emissive stained-glass band, hanging Guild brass sign. The one "kind"
landmark of the game (RF-086, interlude backdrop). Origin at the
center of the base of the tower (z = 0).

Budget: <= 35,000 tris (prompt).

Run:
  blender -b -P scripts/blender/hito06_molino_aereo.py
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

OUT_GLB_REL = 'public/models/landmarks/molino-aereo.glb'

scene = new_scene()

# ---------------------------------------------------------------- materials
# Prompt: max 4 — StoneWarm / Brass / CopperVerdigris / GlassAmber.
M_STONE = mat('FUR_Mat_StoneWarm', '#C9C2B4', 0.7, 0.0)
M_BRASS = mat('FUR_Mat_Brass', '#B08D3C', 0.35, 0.9)
M_COPPER = mat('FUR_Mat_CopperVerdigris', '#4E8A6A', 0.6, 0.4)
M_AMBER = mat('FUR_Mat_GlassAmber', '#D8B84A', 0.3, 0.0, emit=1.5)

ROOT = holder(scene, 'FUR_HITO_06_MolinoAereo', None)

# ---------------------------------------------------------------- CornerBuilding
# L-shaped corner body: two wings of 4 floors (4.5 m each = 18 m tall).
body_h = holder(scene, 'CornerBuilding', ROOT)
box('Wing_X', 18, 8, 18, body_h, (0, -5, 9), material=M_STONE)
box('Wing_Y', 8, 18, 18, body_h, (-5, 0, 9), material=M_STONE)
# Floor string courses.
for s in (4.5, 9, 13.5):
    box(f'String_X_{s}'.replace('.', '_'), 18.4, 8.4, 0.35, body_h,
        (0, -5, s), material=M_BRASS)
    box(f'String_Y_{s}'.replace('.', '_'), 8.4, 18.4, 0.35, body_h,
        (-5, 0, s), material=M_BRASS)
# Illuminated shop windows on the ground floor (both wing fronts).
for sw in (-6, 0, 6):
    box(f'ShopWindow_X_{abs(sw):02d}', 4, 0.2, 3, body_h,
        (sw, -9.05, 2.6), material=M_AMBER)
for sw in (-6, 0, 6):
    box(f'ShopWindow_Y_{abs(sw):02d}', 0.2, 4, 3, body_h,
        (-9.05, sw, 2.6), material=M_AMBER)
# Glass awnings (marquesinas) over the entrances.
box('Awning_X', 6, 2.0, 0.25, body_h, (0, -9.6, 4.6), material=M_BRASS)
box('Awning_Y', 2.0, 6, 0.25, body_h, (-9.6, 0, 4.6), material=M_BRASS)
# Upper-floor windows (regular grid, warm glow).
for fl, z in enumerate((6.5, 11, 15.5)):
    for wx in (-6, 0, 6):
        box(f'UpperWin_X_{fl}_{abs(wx):02d}', 1.8, 0.18, 2.6, body_h,
            (wx, -9.05, z), material=M_AMBER)
    for wy in (-6, 0, 6):
        box(f'UpperWin_Y_{fl}_{abs(wy):02d}', 0.18, 1.8, 2.6, body_h,
            (-9.05, wy, z), material=M_AMBER)

# ---------------------------------------------------------------- Tower
# Central corner tower: 2 extra floors (18-30 m) with twin arches and
# balustrades; 12x12 base centered on the corner.
tower_h = holder(scene, 'Tower', ROOT)
box('TowerBody', 12, 12, 12, tower_h, (0, 0, 24), material=M_STONE)
box('TowerCornice', 13, 13, 0.8, tower_h, (0, 0, 30), material=M_BRASS)
# Twin arches per face at 26 m.
for fx, fy in ((0, 1), (1, 0), (0, -1), (-1, 0)):
    for s in (-1, 1):
        ax = fx * 6.05 + s * 2.2 * abs(fy)
        ay = fy * 6.05 + s * 2.2 * abs(fx)
        box(f'TowerArch_{fx}_{s}', 2.4 if fx else 0.5, 0.5 if fx else 2.4,
            4.0, tower_h, (ax, ay, 26), material=M_AMBER)
        cone(f'TowerArchTop_{fx}_{s}', 1.3, 1.3, 0.5, 10, tower_h,
             (ax, ay, 28.2),
             rot=(0, math.pi / 2, 0) if fx else (math.pi / 2, 0, 0),
             material=M_BRASS)
    # Balustrade: corner posts + rail per face.
    box(f'TowerRail_{fx}', (5.5 if fx else 0.4), (0.4 if fx else 5.5), 0.35,
        tower_h, (fx * 6.4, fy * 6.4, 30.6), material=M_BRASS)

# ---------------------------------------------------------------- Dome
# Pointed copper dome Ø8 with lantern on top of the tower.
dome_h = holder(scene, 'Dome', ROOT, loc=(0, 0, 30.5))
cyl('DomeDrum', 4.2, 1.2, 12, dome_h, (0, 0, 0.6), material=M_BRASS)
cone('DomeShell', 4.4, 0.5, 6, 12, dome_h, (0, 0, 1.2 + 3), material=M_COPPER)
cyl('DomeLantern', 1.1, 1.8, 8, dome_h, (0, 0, 7.0), material=M_AMBER)
cone('DomeLanternCap', 1.3, 0.2, 1.0, 8, dome_h, (0, 0, 8.3),
     material=M_COPPER)
sphere('DomeFinial', 0.3, dome_h, (0, 0, 9.0), material=M_BRASS)

# ---------------------------------------------------------------- StainedGlassBand
# Geometric stained-glass band (diapasón/gear motifs) between floors 3-4
# of the wings (z 13.5-15.5), warm emissive.
band_h = holder(scene, 'StainedGlassBand', ROOT)
for wx in (-7, 0, 7):
    box(f'BandPanel_X_{abs(wx):02d}', 4.2, 0.15, 1.6, band_h,
        (wx, -9.02, 14.4), material=M_AMBER)
    torus(f'BandMotif_X_{abs(wx):02d}', 0.6, 0.06, 12, band_h,
          (wx, -9.12, 14.4), (math.pi / 2, 0, 0), M_BRASS)
for wy in (-7, 0, 7):
    box(f'BandPanel_Y_{abs(wy):02d}', 0.15, 4.2, 1.6, band_h,
        (-9.02, wy, 14.4), material=M_AMBER)
    torus(f'BandMotif_Y_{abs(wy):02d}', 0.6, 0.06, 12, band_h,
          (-9.12, wy, 14.4), (0, math.pi / 2, 0), M_BRASS)

# ---------------------------------------------------------------- Windmill
# THE signature: horizontal axle out of the tower corner at 24 m, 4 bronze
# lattice blades, Ø12 m total. MillSpin = axle node (motor spins slowly);
# MillHub carries the amber stained-glass rosette.
mill_h = holder(scene, 'Windmill', ROOT, loc=(6, 6, 24))
spin = holder(scene, 'MillSpin', mill_h)
cyl('MillAxle', 0.5, 3.5, 10, mill_h, (2.2, 2.2, 0),
    rot=(0, math.pi / 2, math.pi / 4), material=M_BRASS)
hub_h = holder(scene, 'MillHub', spin, loc=(2.6, 2.6, 0))
sphere('MillHubCore', 0.9, hub_h, (0, 0, 0), material=M_BRASS)
cyl('MillRosette', 1.4, 0.12, 16, hub_h, (0, 0, 1.2),
    rot=(math.pi / 2, 0, 0), material=M_AMBER)
for b in range(4):
    ang = b * math.pi / 2
    # Blade arm along its direction, in the plane normal to the axle
    # (axle along the X=Y diagonal -> blade plane is the XY of hub).
    arm = cyl(f'Blade_{b + 1}_Arm', 0.18, 4.6, 6, hub_h,
              (math.cos(ang) * 2.6, math.sin(ang) * 2.6, 0.8),
              rot=(0, math.pi / 2, ang), material=M_BRASS)
    # Lattice sail: framed curved-lamella suggestion (grille of slats).
    sail = box(f'Blade_{b + 1}_Sail', 2.2, 4.4, 0.1, hub_h,
               (math.cos(ang) * 3.4, math.sin(ang) * 3.4, 0.9),
               rot=(0, 0, ang), material=M_BRASS)
    for slat in range(4):
        t = -1.4 + slat * 0.9
        box(f'Blade_{b + 1}_Slat_{slat}', 2.0, 0.22, 0.14, hub_h,
            (math.cos(ang) * 3.4 + math.sin(ang) * t,
             math.sin(ang) * 3.4 - math.cos(ang) * t, 1.35),
            rot=(0, 0, ang), material=M_BRASS)
    cyl(f'Blade_{b + 1}_TipRing', 0.5, 0.1, 8, hub_h,
        (math.cos(ang) * 5.4, math.sin(ang) * 5.4, 1.1),
        rot=(math.pi / 2, 0, 0), material=M_BRASS)

# ---------------------------------------------------------------- GuildSign
# Hanging Guild sign: brass Ø1 m plate with diapasón emblem on a wrought
# iron arm (front wing, ground floor).
sign_h = holder(scene, 'GuildSign', ROOT, loc=(7, -9.4, 0))
box('SignArm', 1.8, 0.15, 0.15, sign_h, (0.6, 0, 5.6), material=M_BRASS)
box('SignStay', 0.15, 0.15, 1.2, sign_h, (1.3, 0, 6.2), material=M_BRASS)
cyl('SignPlate', 0.5, 0.08, 16, sign_h, (0, -0.6, 4.6),
    rot=(math.pi / 2, 0, 0), material=M_BRASS)
torus('SignEmblemRing', 0.28, 0.05, 12, sign_h, (0, -0.66, 4.6),
      (math.pi / 2, 0, 0), M_AMBER)
box('SignEmblemFork', 0.08, 0.05, 0.5, sign_h, (0, -0.66, 4.6),
    material=M_AMBER)

# ---------------------------------------------------------------- export
from paths import out_path  # noqa: E402

export_landmark(ROOT, out_path(OUT_GLB_REL))
