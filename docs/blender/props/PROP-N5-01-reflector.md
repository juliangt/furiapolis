# PROP-N5-01 — Reflector antiaéreo monumental (girable)

**Asset id:** `prop.n5.searchlight` · **Destino:** `public/models/props/n5-searchlight.glb` · **Nivel:** N5 (PUZ-05-A: sombras) + Jefe F2 · **Presupuesto:** 9.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de estructuras mecánicas estilizadas para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE (la herramienta de sombras del sigilo).

**Prop:** reflector antiaéreo monumental sobre trípode-afuste (los que barren el cielo en los tejados de la avenida): foco parabólico Ø1.2 m con trasera de radiador, persianas frontales lamilladas, afuste de 2 ejes con volantes de ajuste manuales, motor visible y caja de conexiones. El motor lo rota por frecuencia inyectada (el receptor del sigilo); su luz real proyecta sombras (lámpara Spot del juego en `LensNode`).

**Dimensiones:** foco Ø1.2×1.0 m; afuste hasta 1.4 m de alto (trípode sobre plataforma de techo). Origen en el centro de la base de la plataforma.

**Construcción (nodos exactos):**
- `RoofPlate` — plataforma de anclaje 1.2×1.2×0.1 m con pernos y canal de drenaje.
- `TripodMount` — trípode de patas con rótula central (afuste).
- `YawJoint` — junta de giro horizontal con volante manual Ø0.3 y motor con aletas — pivote correcto.
- `PitchYoke` — yugo en C con junta de elevación y contrapeso — pivote correcto.
- `ParabolicFocus` — foco: carcasa con trasera de radiador (aletas) y frente de persianas lamilladas (24 láminas concéntricas).
- `LensNode` — Empty en el centro del frente del foco (la luz real del juego sale de aquí).
- `MotorHousing` — caja de motor apuntable (emisor de su frecuencia de rotación).
- `JunctionBox` — caja de conexiones con cable blindado flexible hacia la base.

**Materiales (máx. 3):** `FUR_Mat_BronzeDark` `#6E5A28` (foco) · `FUR_Mat_IronCast` `#2B2E33` (afuste/motor) · `FUR_Mat_GlassAmber` `#D8B84A` emissive 1.5 (frente entre lamillas).

**Presupuesto:** ≤ 9.000 tris. UVs no solapadas. Sin texturas de imagen. SIN armadura (rotación por nodos). Raíz única `FUR_N5_01_Searchlight`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n5-searchlight.glb`; asset id `prop.n5.searchlight` (`draco: true`).

---

## Criterios de aceptación

1. Jerarquía `RoofPlate → TripodMount → YawJoint → PitchYoke → ParabolicFocus → LensNode` con pivotes en las juntas exactas.
2. `MotorHousing` apuntable (frecuencia de rotación = receptor del sigilo).
3. ≤ 9.000 tris; `npm run assets:verify` pasa.
