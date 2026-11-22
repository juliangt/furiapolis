# PROP-N7-04 — Laboratorio de Varga / Emisor de pulsos (objetivo de N7)

**Asset id:** `prop.n7.pulse-emitter` · **Destino:** `public/models/props/n7-pulse-emitter.glb` · **Nivel:** N7 (PUZ-07-D) · **Presupuesto:** 12.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de máquinas estilizadas para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE (el objetivo final de N7).

**Prop:** el emisor de pulsos de sincronización mental del Dr. Varga: catedral de mesa de laboratorio: mesa-fundición de hierro con una ESFERA DE VIDRIO central Ø1.2 m conteniendo un corazón-mecánico giratorio, 3 brazos-antena de cobre curvos alrededor, banco de reguladores con manómetros, cables que bajan al suelo y un telescopio de vigilancia apuntando fuera. La desconexión se hace en 3 pasos sobre los 3 reguladores.

**Dimensiones:** 4.0 m (X) × 3.0 m (Y) × 2.5 m de alto. Origen en el centro de la base.

**Construcción (nodos exactos):**
- `WorkBench` — mesa-fundición de hierro con patas remachadas y tabla superior con bordes de latón.
- `GlassSphere` — esfera de vidrio Ø1.2 m sobre soporte de anillo de bronce con tarugos — interior: corazón-mecánico (esfera de latón con aletas y tubos, Ø0.4) — nodo `CoreGlobe` (el motor rota el interior y lo ilumina).
- `AntennaArms` — 3 brazos-antena curvos de cobre (Ø0.06 m) con esferas punta alrededor de la esfera — nodos `Antenna_01..03`.
- `RegulatorBanks` — 3 bancos de regulador vertical (0.5×1.2 m) con manómetro, volante y trinquete — nodos `Regulator_01..03` (¡los 3 pasos del puzle! pivote en volantes).
- `CableTrunk` — fajo de cables blindados que baja de la mesa al suelo con abrazaderas.
- `ObservationScope` — telescopio de vigilancia sobre trípode (Ø0.15 m) apuntando +Y.
- `InjectionNode_01..03` — Empties frente a cada regulador.

**Materiales (máx. 4):** `FUR_Mat_IronCast` `#2B2E33` (mesa) · `FUR_Mat_Brass` `#B08D3C` (esfera interior/reguladores) · `FUR_Mat_CopperWire` `#8A5A32` (antenas/cables) · `FUR_Mat_GlassClear` `#A8C8D8` (esfera).

**Presupuesto:** ≤ 12.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N7_04_PulseEmitter`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n7-pulse-emitter.glb`; asset id `prop.n7.pulse-emitter` (`draco: true`).

---

## Criterios de aceptación

1. `Regulator_01..03` con pivotes + `InjectionNode_01..03` alineados (puzle de 3 pasos).
2. `CoreGlobe` girable/iluminable (el corazón de la máquina de Varga).
3. ≤ 12.000 tris; `npm run assets:verify` pasa.
