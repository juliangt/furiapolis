# PROP-N8-04 — Pararrayos (disipador de Enjambres)

**Asset id:** `prop.n8.lightning-rod` · **Destino:** `public/models/props/n8-lightning-rod.glb` · **Nivel:** N7 (PUZ-07-C) + N8 · **Presupuesto:** 5.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de estructuras estilizadas para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE (la "trampa" anti-Enjambre).

**Prop:** pararrayos de descarga: aguja de 12 m sobre base de aisladores con bobina de inducción visible, cadena de cobre de bajada anclada al suelo, 3 brazos-horca superiores y anillo de captura a 4 m (donde se atrae y disipa el Enjambre de Chispa). Cuando un Enjambre se acerca a menos de 2 m con el pararrayos "armado" (alta frecuencia activa), se descarga y desaparece: el anillo flashea (motor).

**Dimensiones:** 12.0 m de alto; base Ø2 m; anillo de captura Ø1.5 m a 4 m de alto. Origen en el centro de la base.

**Construcción (nodos exactos):**
- `InsulatorBase` — base de 4 aisladores cerámicos costillados sobre placa de fundición.
- `InductionCoil` — bobina de inducción: 12 anillos de cobre Ø0.4 m apilados a 1.5 m de alto.
- `MainSpire` — aguja principal: cono de acero afinando de Ø0.3 a Ø0.05 m con juntas cada 2 m.
- `CatchRing` — anillo de captura Ø1.5 m de bronce a 4 m con 3 brazos-horca hacia la aguja — nodo `CatchNode` en el centro del anillo (punto de disipación de Enjambres).
- `DownChain` — cadena de cobre de bajada con tensor y ancla al suelo.
- `UpperForks` — 3 brazos-horca superiores con esferas punta.

**Materiales (máx. 3):** `FUR_Mat_CopperWire` `#8A5A32` (bobina/cadena) · `FUR_Mat_SteelPolished` `#8A9096` (aguja) · `FUR_Mat_CeramicWhite` `#D9D4C8` (aisladores).

**Presupuesto:** ≤ 5.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N8_04_LightningRod`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n8-lightning-rod.glb`; asset id `prop.n8.lightning-rod` (`draco: true`).

---

## Criterios de aceptación

1. `CatchNode` centrado en el anillo de 4 m (radio de disipación del Enjambre se mide desde ahí).
2. Silueta vertical distintiva (referencia visual clara en arenas).
3. ≤ 5.000 tris; `npm run assets:verify` pasa.
