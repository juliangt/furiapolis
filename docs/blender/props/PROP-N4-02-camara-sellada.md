# PROP-N4-02 — Cámara sellada de agua (tanque de nivel jugable)

**Asset id:** `prop.n4.pressure-chamber` · **Destino:** `public/models/props/n4-pressure-chamber.glb` · **Nivel:** N4 (PUZ-04-A) · **Presupuesto:** 12.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE (la cámara cuyo nivel de agua sube/baja en PUZ-04-A).

**Prop:** cámara cilíndrica sellada de presión con "aguja" central flotante: cilindro de 8 m de diámetro y 6 m de alto con tapa superior de campana de vidrio, columnas de bronce interiores, anillo de nivel con marcador de flotación, compuertas laterales a dos alturas (una se revela al bajar el agua), válvulas de bombeo en la base con manómetros y cristales de observación. El nivel interno (plano de agua) lo anima el motor sobre `WaterPlaneNode`.

**Dimensiones:** Ø8.0 m × 6.0 m de alto (+ campana 1.5 m). Origen en el centro de la base. El motor anima el agua entre z=0.5 y z=5.

**Construcción (nodos exactos):**
- `ChamberWalls` — cilindro con 2 mirillas-observatorio de cristal (Ø1 m) y anillos de refuerzo cada 2 m.
- `BellDome` — campana de vidrio superior con marco de latón en nervios (observar el interior).
- `InnerColumns` — 6 columnas de bronce interiores (Ø0.3 m) con collarinos.
- `FloatMarker` — marcador de flotación: flotador de latón en guía central con escala — nodo `FloatNode` (el motor lo anima con el agua).
- `SideGates` — 2 compuertas laterales selladas (1.4×2 m) a 1.2 y 4.2 m de altura — pivotes correctos.
- `PumpValves` — 2 válvulas de bombeo en la base con manómetros y volantes — nodos `PumpValve_01/02` (puntos de inyección: subir/bajar agua).
- `WaterPlaneNode` — Empty a media altura: el motor coloca el plano de agua aquí (guía, no geometría final).

**Materiales (máx. 4):** `FUR_Mat_IronCast` `#2B2E33` (paredes) · `FUR_Mat_Brass` `#B08D3C` (columnas/valvulas) · `FUR_Mat_GlassClear` `#A8C8D8` translúcido α0.3 (campana/mirillas) · `FUR_Mat_SteelRiveted` `#3A3F44` (compuertas).

**Presupuesto:** ≤ 12.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N4_02_PressureChamber`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n4-pressure-chamber.glb`; asset id `prop.n4.pressure-chamber` (`draco: true`).

---

## Criterios de aceptación

1. `WaterPlaneNode`, `FloatNode`, `PumpValve_01/02` presentes y alineados (puzle completo).
2. Compuertas a dos alturas visibles desde fuera (lectura del puzle).
3. ≤ 12.000 tris; `npm run assets:verify` pasa.
