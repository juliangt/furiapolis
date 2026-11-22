# PROP-N1-01 — Vagón de carga (Subte profundo)

**Asset id:** `prop.n1.wagon` · **Destino:** `public/models/props/n1-wagon.glb` · **Nivel:** N1 · **Presupuesto:** 6.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop.

**Prop:** vagón de carga ferroviario subterráneo detenido (túneles del subte profundo): caja de acero remachado con puertas correderas laterales, techo con trampillas, bogies con ruedas de disco grande, ganchos de tracción y estiba de cajones atada dentro visible por la puerta entreabierta. Es el objeto que el jugador MUEVE con el Diapasón en PUZ-01-A.

**Dimensiones:** 8.0 m (X) × 2.6 m (Y) × 3.2 m (Z de alto total con bogies; caja 2.2 m). Ruedas sobre eje inferior (riel implícito a z=0). Origen en el centro de la base entre bogies.

**Construcción (nodos exactos):**
- `WagonBody` — caja de acero remachado con nervios verticales (10, relieve 0.03 m) y bandas horizontales.
- `SlidingDoor` — puerta corredera derecha (2.2×2.0 m) entreabierta 0.6 m con riel superior, manija y candado; nodo `DoorSlide` (el motor la desliza si quiere mostrar interior).
- `CargoCrates` — 5 cajones de madera atados con cuerda visible por la abertura.
- `Bogies` — 2 bogies con 4 ruedas de disco Ø0.9 m cada uno, eje y resortes visibles.
- `CouplerFront`, `CouplerRear` — ganchos de tracción con muelle.
- `RoofHatches` — 3 trampillas de techo con bisagras.
- `RoofAnchor` — Empty superior central (anclaje de cables/gancho del funicular si el nivel lo conecta).

**Materiales (máx. 3):** `FUR_Mat_SteelRiveted` `#3A3F44` · `FUR_Mat_SteelRust` `#4A3B32` (bogies/bandas) · `FUR_Mat_WoodCrate` `#3E2F23` (cajones).

**Presupuesto:** ≤ 6.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N1_01_Wagon`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n1-wagon.glb`; asset id `prop.n1.wagon` (`draco: true`).

---

## Criterios de aceptación

1. Puerta entreabierta muestra carga (vida en la escena); `DoorSlide` presente.
2. Bogies alineados a un solo eje de riel implícito (el nivel pone rieles de kit).
3. ≤ 6.000 tris; `npm run assets:verify` pasa.
