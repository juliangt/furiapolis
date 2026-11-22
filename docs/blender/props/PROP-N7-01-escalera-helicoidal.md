# PROP-N7-01 — Escalera helicoidal (ascenso de la Torre)

**Asset id:** `prop.n7.spiral-stairs` · **Destino:** `public/models/props/n7-spiral-stairs.glb` · **Nivel:** N7 · **Presupuesto:** 10.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de estructuras estilizadas para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop.

**Prop:** módulo de escalera helicoidal de la Torre Barolo-Rotwang: 3/4 de vuelta (270°) que sube 8 m alrededor de un núcleo cilíndrico, peldaños de placa estriada sobre largueros curvos, barandilla exterior de hierro y nucleo con escalones de acceso a bobinas. Se apila verticalmente para el ascenso vertiginoso del nivel.

**Dimensiones:** radio de giro 3.0 m (peldaños entre r2.4 y r3.6) × 8.0 m de alto en 270° de arco. 26 peldaños de 0.3 m de alto (subibles sin salto: < 0.35). Origen en el centro del núcleo, en la base (z = 0, eje Z = eje de giro).

**Construcción (nodos exactos):**
- `CoreColumn` — núcleo cilíndrico Ø2.4 m con puertas de acceso escalonadas al interior (2) y ventanas-flecha.
- `StringerArc_L`, `StringerArc_R` — 2 largueros curvos (vigas caja de 0.15×0.25 m) siguiendo la hélice.
- `Steps` — 26 peldaños radiales de placa estriada (1.2 m de largo radial × 0.5 m) — nodos `Step_01..Step_26`.
- `OuterRail` — barandilla exterior curva (pasamanos + 14 montantes, alto 1.05 m).
- `RestLanding` — descanso intermedio (a mitad de la vuelta) de 1.5×1.2 m con pequeña banca.
- `BottomCap`, `TopCap` — remates de núcleo con anillos de latón.

**Materiales (máx. 3):** `FUR_Mat_SteelRiveted` `#3A3F44` · `FUR_Mat_IronCast` `#2B2E33` (barandilla/núcleo) · `FUR_Mat_Brass` `#B08D3C` (anillos).

**Presupuesto:** ≤ 10.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N7_01_SpiralStairs`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n7-spiral-stairs.glb`; asset id `prop.n7.spiral-stairs` (`draco: true`).

---

## Criterios de aceptación

1. Origen en el eje de giro; peldaños 0.3 m de alto (subibles).
2. Apilable verticalmente (cada módulo sube exactamente 8 m girando 270°).
3. ≤ 10.000 tris; `npm run assets:verify` pasa.
