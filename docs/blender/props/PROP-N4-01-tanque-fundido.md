# PROP-N4-01 — Tanque de hierro fundido

**Asset id:** `prop.n4.iron-tank` · **Destino:** `public/models/props/n4-iron-tank.glb` · **Nivel:** N4 · **Presupuesto:** 8.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop (hero del interior del Palacio de las Aguas).

**Prop:** tanque vertical de hierro fundido a presión (laberinto funcional del Palacio): cuerpo de paños remachados con tapas esféricas arriba y abajo, patas de fundición curvas, mirilla de nivel, tapa de hombre con pernos en anillo y placa del fabricante. Se apilan/acomodan formando el laberinto.

**Dimensiones:** Ø4.0 m × 6.0 m de alto. Origen en el centro de la base.

**Construcción (nodos exactos):**
- `TankBody` — cilindro de 3 paños remachados (remaches Ø0.05 en todas las juntas circulares y verticales).
- `EndCaps` — tapas esféricas superior e inferior (flecha 0.5 m).
- `CurvedLegs` — 4 patas curvas de fundición con zapatas y pernos.
- `SightGlass` — mirilla de nivel vertical (tubo de cristal entre latones, marco protector).
- `Manhole` — tapa de hombre Ø0.6 m con 8 pernos en anillo y volante pequeño.
- `MakerPlate` — placa del fabricante con relieve de emblema (sin texto).
- `LevelNode` — Empty en el centro (para efectos de llenado/vibración del motor si el nivel la usa como cámara de agua).

**Materiales (máx. 3):** `FUR_Mat_IronCast` `#2B2E33` · `FUR_Mat_SteelRust` `#4A3B32` (patas/placa) · `FUR_Mat_GlassDark` `#22303A` (mirilla).

**Presupuesto:** ≤ 8.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N4_01_IronTank`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n4-iron-tank.glb`; asset id `prop.n4.iron-tank` (`draco: true`).

---

## Criterios de aceptación

1. Remachado fundición pesada; apilable/sideable en muros del laberinto.
2. Nodos según lista; ≤ 8.000 tris; `npm run assets:verify` pasa.
