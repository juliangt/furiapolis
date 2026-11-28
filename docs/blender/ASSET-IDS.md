# Normative asset-id table (E01 part 2)

This table freezes the registry asset ids for all 75 assets defined in the Blender prompt files (see [README.md](README.md)). Registry ids are taken 1:1 from the `Asset id` line of each prompt file — they are normative. Status is `pending` until the model is exported and registered in `src/assets-pipeline/registry.ts`, then `registered`.

Budget classes are normative per SPEC 02 §3:

| Class | Tri budget | .glb budget |
| --- | --- | --- |
| Modular kit piece | 5k tris | 300 KB |
| Level prop | 12k tris | 800 KB |
| Large vehicle/structure | 25k tris | 1.5 MB |
| Rigged character | 40k LOD0 / 20k LOD1 | 3 MB |
| Rigged enemy | 25k tris | 2 MB |
| Architectural landmark | 50k tris | 2.5 MB |
| Boss MOLOCH | 60k tris | 3 MB |

Each prompt may set a stricter per-asset budget (always ≤ class budget); the prompt value wins when present.

## Modular kit (20) → `kit.*`

| Prompt id | Registry id | Source prompt file | Budget class | Status |
| --- | --- | --- | --- | --- |
| KIT-01 | `kit.wall-brick-straight` | kit/KIT-01-muro-ladrillo.md | Modular kit piece | registered |
| KIT-02 | `kit.wall-brick-arch` | kit/KIT-02-muro-arco.md | Modular kit piece | registered |
| KIT-03 | `kit.vault-tunnel` | kit/KIT-03-boveda-tunel.md | Modular kit piece | registered |
| KIT-04 | `kit.beam-riveted` | kit/KIT-04-viga-acero.md | Modular kit piece | registered |
| KIT-05 | `kit.column-artdeco` | kit/KIT-05-columna-artdeco.md | Modular kit piece | registered |
| KIT-06 | `kit.column-foundry` | kit/KIT-06-columna-fundicion.md | Modular kit piece | registered |
| KIT-07 | `kit.dome-copper` | kit/KIT-07-cupula-cobre.md | Modular kit piece | registered |
| KIT-08 | `kit.railing-straight` | kit/KIT-08-barandilla-recta.md | Modular kit piece | registered |
| KIT-09 | `kit.railing-curve` | kit/KIT-09-barandilla-curva.md | Modular kit piece | registered |
| KIT-10 | `kit.gear-small` | kit/KIT-10-engranaje-s.md | Modular kit piece | registered |
| KIT-11 | `kit.gear-medium` | kit/KIT-11-engranaje-m.md | Modular kit piece | registered |
| KIT-12 | `kit.gear-large` | kit/KIT-12-engranaje-l.md | Modular kit piece | registered |
| KIT-13 | `kit.pipe-straight` | kit/KIT-13-tuberia-recta.md | Modular kit piece | registered |
| KIT-14 | `kit.pipe-elbow` | kit/KIT-14-tuberia-codo.md | Modular kit piece | registered |
| KIT-15 | `kit.lamp-monumental` | kit/KIT-15-farola.md | Modular kit piece | registered |
| KIT-16 | `kit.valve-giant` | kit/KIT-16-valvula-gigante.md | Modular kit piece | registered |
| KIT-17 | `kit.plate-floor` | kit/KIT-17-placa-suelo.md | Modular kit piece | registered |
| KIT-18 | `kit.walkway-stairs` | kit/KIT-18-pasarela-escalones.md | Modular kit piece | registered |
| KIT-19 | `kit.facade-artdeco` | kit/KIT-19-fachada-artdeco.md | Modular kit piece | registered |
| KIT-20 | `kit.mansard-roof` | kit/KIT-20-mansarda.md | Modular kit piece | registered |

## Characters (5) → `char.*` (see prefix notes)

| Prompt id | Registry id | Source prompt file | Budget class | Status |
| --- | --- | --- | --- | --- |
| CHR-01 | `char.juan` | personajes/CHR-01-juan.md | Rigged character | registered |
| CHR-02 | `tool.diapason` | personajes/CHR-02-diapason.md | Level prop | registered |
| CHR-03 | `char.varga` | personajes/CHR-03-varga.md | Rigged character (NPC, 25k) | registered |
| CHR-04 | `prop.voice-tube` | personajes/CHR-04-tubo-acustico.md | Level prop | registered |
| CHR-05 | `prop.vance-screen` | personajes/CHR-05-pantalla-vance.md | Level prop | registered |

## Enemies (4) → `enemy.*`

| Prompt id | Registry id | Source prompt file | Budget class | Status |
| --- | --- | --- | --- | --- |
| ENM-01 | `enemy.watcher` | enemigos/ENM-01-automata-vigia.md | Rigged enemy | registered |
| ENM-02 | `enemy.railhound` | enemigos/ENM-02-sabueso-riel.md | Rigged enemy | registered (E11 parte 8 — `scripts/blender/enm02_railhound.py`, 1368 tris, 6 clips in place) |
| ENM-03 | `enemy.searchlight-turret` | enemigos/ENM-03-torreta-reflectora.md | Level prop (static w/ rotor) | registered (E13 parte 1 — `scripts/blender/enm03_searchlight_turret.py`, ~3.2k tris, sin clips: barrido procedural por nodos `BaseYaw`/`ArmPitch`; `LensNode` origen del haz, `MotorHousing` emisor absorbible) |
| ENM-04 | `enemy.spark-swarm` | enemigos/ENM-04-enjambre-chispa.md | Level prop (VFX core) | pending |

## Boss (1) → `boss.*`

| Prompt id | Registry id | Source prompt file | Budget class | Status |
| --- | --- | --- | --- | --- |
| ENM-05 | `boss.moloch` | enemigos/ENM-05-moloch.md | Boss MOLOCH (prompt: core 40k + rings 6k each) | pending |

## Landmarks (8) → `landmark.*`

| Prompt id | Registry id | Source prompt file | Budget class | Status |
| --- | --- | --- | --- | --- |
| HITO-01 | `landmark.kavanagh-moloch` | hitos/HITO-01-kavanagh-moloch.md | Architectural landmark | registered |
| HITO-02 | `landmark.barolo-rotwang` | hitos/HITO-02-barolo-rotwang.md | Architectural landmark | registered |
| HITO-03 | `landmark.usina` | hitos/HITO-03-usina.md | Architectural landmark | registered |
| HITO-04 | `landmark.palacio-aguas` | hitos/HITO-04-palacio-aguas.md | Architectural landmark | registered |
| HITO-05 | `landmark.obelisco` | hitos/HITO-05-obelisco.md | Architectural landmark | registered |
| HITO-06 | `landmark.molino-aereo` | hitos/HITO-06-molino-aereo.md | Architectural landmark | registered |
| HITO-07 | `landmark.teatro-colon` | hitos/HITO-07-teatro-colon.md | Architectural landmark | registered |
| HITO-08 | `landmark.babel-dome` | hitos/HITO-08-babel.md | Architectural landmark | registered |

## Level props (31) → `prop.*`

| Prompt id | Registry id | Source prompt file | Budget class | Status |
| --- | --- | --- | --- | --- |
| PROP-N1-01 | `prop.n1.wagon` | props/PROP-N1-01-vagon.md | Large vehicle/structure | registered |
| PROP-N1-02 | `prop.n1.locomotive` | props/PROP-N1-02-locomotora.md | Large vehicle/structure | registered |
| PROP-N1-03 | `prop.n1.substation` | props/PROP-N1-03-subestacion.md | Level prop | registered |
| PROP-N1-04 | `prop.n1.funicular` | props/PROP-N1-04-funicular.md | Large vehicle/structure | registered |
| PROP-N1-05 | `prop.n1.turntable` | props/PROP-N1-05-via-giratoria.md | Level prop | registered |
| PROP-N2-01 | `prop.n2.boiler` | props/PROP-N2-01-caldera.md | Level prop | registered |
| PROP-N2-02 | `prop.n2.turbine` | props/PROP-N2-02-turbina.md | Level prop | registered |
| PROP-N2-03 | `prop.n2.piston` | props/PROP-N2-03-piston.md | Level prop | registered |
| PROP-N2-04 | `prop.n2.master-valve` | props/PROP-N2-04-valvula-maestra.md | Level prop | registered |
| PROP-N3-01 | `prop.n3.silo` | props/PROP-N3-01-silo.md | Level prop | pending |
| PROP-N3-02 | `prop.n3.gantry-crane` | props/PROP-N3-02-grua-portico.md | Large vehicle/structure | pending |
| PROP-N3-03 | `prop.n3.ferry-car` | props/PROP-N3-03-barquilla.md | Large vehicle/structure | pending |
| PROP-N3-04 | `prop.n3.container` | props/PROP-N3-04-contenedor.md | Level prop | pending |
| PROP-N4-01 | `prop.n4.iron-tank` | props/PROP-N4-01-tanque-fundido.md | Level prop | registered |
| PROP-N4-02 | `prop.n4.pressure-chamber` | props/PROP-N4-02-camara-sellada.md | Level prop | registered |
| PROP-N4-03 | `prop.n4.hydraulic-panel` | props/PROP-N4-03-panel-hidraulico.md | Level prop | registered |
| PROP-N5-01 | `prop.n5.searchlight` | props/PROP-N5-01-reflector.md | Level prop | registered (E13/#14 assets task — `scripts/blender/prop13_n5_searchlight.py`, ~2k tris, sin clips; jerarquía de nodos `RoofPlate→TripodMount→YawJoint→PitchYoke→ParabolicFocus→LensNode`; ShadowCaster monta el asset y escribe el yaw vivo en `YawJoint`) |
| PROP-N5-02 | `prop.n5.stained-glass` | props/PROP-N5-02-vitral.md | Level prop | pending |
| PROP-N5-03 | `prop.n5.tram` | props/PROP-N5-03-tranvia.md | Large vehicle/structure | registered (E13/#14 assets task — `scripts/blender/prop14_n5_tram.py`, ~1k tris; `RailBogie` ancla al riel, `BellowsDoors` para el desembarco trasero; PUZ-05-C lo monta dentro de su KinematicCarrier) |
| PROP-N5-04 | `prop.n5.tram-station` | props/PROP-N5-04-estacion-tranvia.md | Level prop | registered (E13/#14 assets task — `scripts/blender/prop15_n5_tram_station.py`, ~1.5k tris; andén 12 m con proxy sólido, colocado en x 118 de la avenida) |
| PROP-N6-01 | `prop.n6.box-seat` | props/PROP-N6-01-palco-movil.md | Level prop | pending |
| PROP-N6-02 | `prop.n6.resonator` | props/PROP-N6-02-resonador.md | Level prop | pending |
| PROP-N6-03 | `prop.n6.stage-rig` | props/PROP-N6-03-tramoya.md | Level prop | pending |
| PROP-N7-01 | `prop.n7.spiral-stairs` | props/PROP-N7-01-escalera-helicoidal.md | Level prop | pending |
| PROP-N7-02 | `prop.n7.glass-walkway` | props/PROP-N7-02-pasarela-cristal.md | Level prop | pending |
| PROP-N7-03 | `prop.n7.tesla-coil` | props/PROP-N7-03-bobina-gigante.md | Level prop | pending |
| PROP-N7-04 | `prop.n7.pulse-emitter` | props/PROP-N7-04-laboratorio-varga.md | Level prop | pending |
| PROP-N8-01 | `prop.n8.ring-walkway` | props/PROP-N8-01-anillo-pasarela.md | Level prop | registered (E16 parte 3 — `scripts/blender/prop22_n8_ring_walkway.py`, ~5.5k tris; servicio perimetral, sockets `PendulumSocket_01..04` / `RegulatorSocket_01..04`) |
| PROP-N8-02 | `prop.n8.pendulum` | props/PROP-N8-02-pendulo.md | Level prop | registered (E16 parte 3 — `scripts/blender/prop20_n8_pendulum.py`, ~2.4k tris; origen en el pivote, `SwingNode`/`EmitNode`) |
| PROP-N8-03 | `prop.n8.ring-regulator` | props/PROP-N8-03-regulador-anillo.md | Level prop | registered (E16 parte 3 — `scripts/blender/prop21_n8_ring_regulator.py`, ~3.2k tris; `BellowsSqueeze`/`DialNeedle`/`CrownGlow`/`InjectionNode`) |
| PROP-N8-04 | `prop.n8.lightning-rod` | props/PROP-N8-04-pararrayos.md | Level prop | pending |

## Game systems (6) → `game.*`

| Prompt id | Registry id | Source prompt file | Budget class | Status |
| --- | --- | --- | --- | --- |
| GAME-01 | `game.calibration-station` | sistemas/GAME-01-estacion-calibracion.md | Level prop | done (E08 part 3) |
| GAME-02 | `game.balance-valve` | sistemas/GAME-02-valvula-balanza.md | Level prop | done (E08 part 4) |
| GAME-03 | `game.node-turbine` | sistemas/GAME-03-nodo-turbina.md | Level prop | done (E08 part 3) |
| GAME-04 | `game.node-coil` | sistemas/GAME-04-nodo-bobina.md | Level prop | done (E08 part 3) |
| GAME-05 | `game.floodgate` | sistemas/GAME-05-compuerta.md | Level prop | done (E08 part 3) |
| GAME-06 | `game.lift-platform` | sistemas/GAME-06-plataforma-ascensor.md | Level prop | registered |

## Already registered

| Registry id | Source | Status |
| --- | --- | --- |
| `kit.*` (20 ids, table above) | Blender export via `scripts/blender/kitNN_*.py` (E06, PR #27) | registered |
| `prop.n1.*` (5 ids, table above) | Blender export via `scripts/blender/prop0N_*.py` (E08 part 1, issue #9) | registered |
| `prop.n2.*` (4 ids, table above) + `game.lift-platform` | Blender export via `scripts/blender/prop06..09_n2_*.py` + `game06_lift_platform.py` (E10 part 7, issue #11) | registered |
| `test.monolith` | Dev fixture (`public/models/test/`) | registered |
| `test.crate` | Dev fixture (`public/models/test/`) | registered |

35 of 75 assets are registered. `npm run assets:verify` cross-checks this table against the registry and the disk.

## Count

20 (kit) + 5 (characters) + 4 (enemies) + 1 (boss) + 8 (landmarks) + 31 (props) + 6 (game) = **75 assets**, matching the total declared in [README.md](README.md).

## Prefix notes (prompt deviations from the naive category prefix)

- CHR-02 Diapasón is a tool, registry id `tool.diapason` (folder `public/models/chars/`). The README already allows `char.* / tool.* / npc.* / prop.*` for that folder.
- CHR-04 and CHR-05 are narrative props with `prop.*` ids (`prop.voice-tube`, `prop.vance-screen`), exported to `public/models/props/`.
- ENM-05 is the boss: registry id `boss.moloch`, exported to `public/models/boss/` (5 files: core + 4 rings).
