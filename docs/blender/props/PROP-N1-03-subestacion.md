# PROP-N1-03 — Subestación eléctrica subterránea (objetivo de N1)

**Asset id:** `prop.n1.substation` · **Destino:** `public/models/props/n1-substation.glb` · **Nivel:** N1 (objetivo PUZ-01-C) · **Presupuesto:** 10.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE.

**Prop:** la subestación eléctrica subterránea que el jugador reactiva en N1: panel de conmutadores monumental de mármol negro y latón (estilo los paneles de la estación Retiro) con 3 Interruptores-dínamo montados en fila, medidores circulares, barras colectoras de cobre superior y aisladores cerámicos. Es un receptor de frecuencia: 3 nodos de inyección, uno por conmutador.

**Dimensiones:** 6.0 m (X) × 0.8 m (Y) × 3.2 m (Z). Origen en el centro de la base (contra muro o isla, mirando +Y).

**Construcción (nodos exactos):**
- `PanelBody` — cuerpo de mármol negro con molduras de latón y friso superior con emblema del Gremio.
- `SwitchUnits` — 3 conmutadores verticales (0.9×1.8 m cada uno) con manijas de acero en D, trinquete y placa de muescas — nodos `Switch_01..03` (¡los receptores del puzle! pivote en la manija).
- `Meters` — 6 medidores circulares Ø0.2 m con aro de latón y aguja (estáticos; el motor anima).
- `BusBars` — barra colectoras de cobre sobre aisladores cerámicos blancos (Ø0.12) por encima del panel.
- `GroundPlate` — placa de piso con símbolo de tierra y 4 pernos.
- `InjectionNode_01..03` — Empties frente a cada conmutador (puntos exactos de inyección del Diapasón).

**Materiales (máx. 4):** `FUR_Mat_MarbleBlack` `#1E2022` roughness 0.3 · `FUR_Mat_Brass` `#B08D3C` · `FUR_Mat_CopperWire` `#8A5A32` (barras) · `FUR_Mat_CeramicWhite` `#D9D4C8` (aisladores).

**Presupuesto:** ≤ 10.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N1_03_Substation`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n1-substation.glb`; asset id `prop.n1.substation` (`draco: true`).

---

## Criterios de aceptación

1. `Switch_01..03` con pivotes en manijas + `InjectionNode_01..03` alineados: listo para el puzle.
2. Estilo panel monumental (mármol+latón), no moderno.
3. ≤ 10.000 tris; `npm run assets:verify` pasa.
