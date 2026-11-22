# PROP-N3-01 — Silo-condensador de energía

**Asset id:** `prop.n3.silo` · **Destino:** `public/models/props/n3-silo.glb` · **Nivel:** N3 · **Presupuesto:** 9.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop (fondo estructural del puerto).

**Prop:** silo de granos convertido en condensador de energía (los silos de Puerto Madero reimaginados): torre cilíndrica de hormigón cellulosic con 4 cell-ducts verticales, anillos de bandas metálicas de refuerzo, escalera exterior con jaula, conducto de "condensado" superior con bobinas de cobre envolventes y luz ámbar intermitente en la cúpula.

**Dimensiones:** Ø6.0 m × 18.0 m de alto. Origen en el centro de la base.

**Construcción (nodos exactos):**
- `SiloBody` — cilindro de hormigón con verticales de desencofrado (relieve) y 4 cell-ducts salientes (medio cilindros Ø1 m).
- `Bands` — 6 bandas metálicas perimetrales de refuerzo (relieve 0.05 m, cada 3 m).
- `CondenserCoils` — bobinas de cobre envolviendo el tercio superior (helix sugerida por anillos inclinados).
- `CondensateStack` — conducto superior Ø0.8 m con bridas — nodo `SteamVent`.
- `CagedLadder` — escalera con jaula de aros (18 m) y descansillos.
- `DomeCap` — tapa cónica con luz de baliza ámbar intermitente — nodo `BeaconLamp`.

**Materiales (máx. 3):** `FUR_Mat_ConcreteGray` `#8A8A86` roughness 0.85 · `FUR_Mat_SteelRiveted` `#3A3F44` (bandas/escalera) · `FUR_Mat_CopperWire` `#8A5A32` (bobinas).

**Presupuesto:** ≤ 9.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N3_01_Silo`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n3-silo.glb`; asset id `prop.n3.silo` (`draco: true`).

---

## Criterios de aceptación

1. Lectura "silo portuario" + colector/rendondeo superior industrial.
2. `SteamVent` y `BeaconLamp` presentes.
3. ≤ 9.000 tris; `npm run assets:verify` pasa.
