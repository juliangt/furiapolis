# PROP-N7-03 — Bobina eléctrica gigante (Tesla torre)

**Asset id:** `prop.n7.tesla-coil` · **Destino:** `public/models/props/n7-tesla-coil.glb` · **Nivel:** N7 (gravedad alterada) + Jefe F2 · **Presupuesto:** 10.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de máquinas estilizadas para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE (emisor/receptor de alta frecuencia y controlador de gravedad).

**Prop:** bobina de Tesla monumental de torre: primaria helicoidal gruesa de cobre en base, secundaria de columna con bobinado sugerido por anillos, toroide terminal superior con superficie pulida, jaula de descarga con 4 varillas, panel de condensadores y aisladores de pieza cerámica. Los arcos eléctricos y el "campo de gravedad" los añade el motor.

**Dimensiones:** 6.0 m de alto total: base 2 m (Ø3), columna 3 m (Ø1.2), toroide superior Ø2 m. Origen en el centro de la base.

**Construcción (nodos exactos):**
- `PrimaryCoil` — primaria: helicoidal de cobre grueso (6 vueltas visibles, tubo Ø0.12 m) sobre soporte de vigas.
- `SecondaryColumn` — columna con bobinado: anillos de cobre cada 0.15 m sobre cilindro oscuro (marfil eléctrico `#D9D4C8`).
- `TorusTerminal` — toroide superior de acero pulido Ø2 m (Ø0.3 de sección) pulido espejo — nodo `FieldNode` en su centro (anclaje del campo de gravedad/efectos).
- `DischargeCage` — jaula de descarga: 4 varillas curvas con esferas punta alrededor del toroide.
- `CapacitorBank` — banco de condensadores: estantería de 2 niveles con 12 tarros de vidrio y latón.
- `InsulatorFeet` — 4 aisladores cerámicos de pieza bajo la base.
- `InjectionNode` — Empty frente al banco de condensadores (punto de absorber/inyectar).

**Materiales (máx. 4):** `FUR_Mat_CopperWire` `#8A5A32` (bobinados) · `FUR_Mat_SteelPolished` `#8A9096` (toroide) · `FUR_Mat_CeramicWhite` `#D9D4C8` (columna/aisladores) · `FUR_Mat_GlassDark` `#22303A` (tarros).

**Presupuesto:** ≤ 10.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N7_03_TeslaCoil`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n7-tesla-coil.glb`; asset id `prop.n7.tesla-coil` (`draco: true`).

---

## Criterios de aceptación

1. `FieldNode` centrado en el toroide (el campo de gravedad nace aquí).
2. `InjectionNode` frente al banco de condensadores (interacción clara).
3. ≤ 10.000 tris; `npm run assets:verify` pasa.
