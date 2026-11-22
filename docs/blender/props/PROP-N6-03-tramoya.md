# PROP-N6-03 — Tramoya / foso de engranajes acústicos

**Asset id:** `prop.n6.stage-rig` · **Destino:** `public/models/props/n6-stage-rig.glb` · **Nivel:** N6 · **Presupuesto:** 12.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de maquinaria teatral estilizada para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop.

**Prop:** foso de tramoya del Teatro: foso rectangular con 3 engranajes monumentales engranados entre sí (estilos KIT-10/11/12 combinados), ejes con soportes de bronce, poleas de contrapeso con sacos de arena, tablón de escenario con trampillas, y manivela de seguridad gigante. La maquinaria que amplifica las frecuencias de la ciudad (conexión lore con los ResDrum del hito HITO-07).

**Dimensiones:** foso implícito por el nivel; el prop es el MECANISMO: 8.0 m (X) × 3.0 m (Y) × 2.5 m (Z sobre el eje de los engranajes). Origen en el centro de la base del mecanismo.

**Construcción (nodos exactos):**
- `GearTrain` — tren de 3 engranajes engranados: Ø5 m (36 dientes) + Ø2 m + Ø0.8 m, ejes horizontales Z, engranados con módulo consistente — nodos `GearBig/GearMid/GearSmall` (pivotes en ejes).
- `AxleBearings` — 3 pares de soportes de bronce con engrase (pilares con cajas y tapas pernadas).
- `CounterweightPulleys` — 2 poleas de contrapeso con sacos de arena colgando (trapesoides de lona con cuerda).
- `StageApron` — tablón frontal de escenario con 2 trampillas y borde de latón.
- `SafetyCrank` — manivela de seguridad gigante (Ø0.8 m de volante) con trinquete — pivote correcto.
- `ResonanceChamber` — caja de resonancia semi-embebida bajo el tablón (boca circular visible).

**Materiales (máx. 3):** `FUR_Mat_Brass` `#B08D3C` (engranajes/soportes) · `FUR_Mat_WoodCrate` `#3E2F23` (tablón) · `FUR_Mat_IronCast` `#2B2E33` (poleas/trinquete).

**Presupuesto:** ≤ 12.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N6_03_StageRig`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n6-stage-rig.glb`; asset id `prop.n6.stage-rig` (`draco: true`).

---

## Criterios de aceptación

1. Los 3 engranajes engranan realmente (módulo de diente consistente: ratio 36/24/16 similar al kit).
2. `GearBig/GearMid/GearSmall` con pivotes en ejes (el motor los anima enlazados).
3. ≤ 12.000 tris; `npm run assets:verify` pasa.
