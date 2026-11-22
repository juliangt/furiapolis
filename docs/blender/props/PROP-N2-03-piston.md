# PROP-N2-03 — Pistón gigante (ascensor de vapor)

**Asset id:** `prop.n2.piston` · **Destino:** `public/models/props/n2-piston.glb` · **Nivel:** N2 (PUZ-02-A: escalada) · **Presupuesto:** 8.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE (la plataforma-ascensor del puzle-escuela de inversión de fase).

**Prop:** pistón de vapor monumental que sube y baja una plataforma: cilindro base de 1.6 m de diámetro con remaches y glándula de vástago, vástago de acero pulido Ø0.5 m, y plataforma superior de 4×4 m con barandillas y guías laterales. El vapor lo añade el motor. El jugador invierte la fase para alternar ascenso/descenso.

**Dimensiones:** cilindro Ø1.6×2.5 m de alto (base); carrera del vástago 8 m (el motor anima plataforma entre 3 y 11 m); plataforma 4×4×0.3 m. Origen en el centro de la base del cilindro.

**Construcción (nodos exactos):**
- `CylinderBase` — cilindro remachado con brida inferior, anillo de glándula superior y purgador.
- `PistonRod` — vástago pulido Ø0.5 m con anillos de guiado.
- `Platform` — piso estriado 4×4×0.3 con marco perimetral.
- `PlatformRailings` — barandillas de hierro (estilo KIT-08) en los 4 lados con apertura frontal de 1 m.
- `GuideColumns` — 2 columnas-guía laterales (vigas en C de 12 m) con zapatas y roldanas.
- `SteamManifold` — colector de vapor inferior con 2 válvulas y tubos hacia el cilindro.
- `MoveNode` — Empty en el centro de la plataforma (el motor mueve ESTE nodo en la carrera).

**Materiales (máx. 3):** `FUR_Mat_IronCast` `#2B2E33` (cilindro) · `FUR_Mat_SteelPolished` `#8A9096` (vástago) · `FUR_Mat_SteelRiveted` `#3A3F44` (plataforma).

**Presupuesto:** ≤ 8.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N2_03_Piston`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n2-piston.glb`; asset id `prop.n2.piston` (`draco: true`).

---

## Criterios de aceptación

1. `MoveNode` centrado en plataforma; guías alineadas al eje del pistón.
2. Lectura clara de "ascensor mecánico de vapor".
3. ≤ 8.000 tris; `npm run assets:verify` pasa.
