# PROP-N5-03 — Tranvía aéreo (cabina colgante)

**Asset id:** `prop.n5.tram` · **Destino:** `public/models/props/n5-tram.glb` · **Nivel:** N5 (PUZ-05-C) · **Presupuesto:** 9.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de vehículos estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE (el tranvía aéreo de la avenida).

**Prop:** cabina de tranvía aéreo (aerosilla monumental de la ciudad): vagón-cápsula colgante estilo tranvía porteño (Lacroze) pero suspendido de un bogie de riel aéreo: cuerpo con ventanas corridas, techo con pantógrafo-rodillo sobre riel, puertas de fuelle, faroles de borde y cartel de destino con relieve abstracto. El motor lo anima por su riel (ciclo sincronizable en PUZ-05-C).

**Dimensiones:** 6.0 m (X) × 2.4 m (Y) × 3.4 m (Z, incluyendo bogie superior 0.6 m). Origen en el centro de la base de la cabina.

**Construcción (nodos exactos):**
- `CabinBody` — cuerpo de chapa con ventanas corridas (marco de latón) y zócalo de falda.
- `RoofRailBogie` — bogie superior: 2 rodillos Ø0.4 m sobre riel implícito (+ brazo de suspensión) — pivotes correctos, nodo `RailBogie` (anclaje al riel del nivel).
- `BellowsDoors` — 2 puertas de fuelle (acordeón de lamillas) en los extremos — el motor las abre en el desembarco trasero.
- `InteriorSeats` — 6 asientos de madera visibles por ventanas.
- `EdgeLanterns` — 4 faroles de borde (emisivos ámbar tenue).
- `DestinationBoard` — cartel de destino con relieve abstracto (sin texto real).
- `CouplingHook` — enganche frontal con cadena.

**Materiales (máx. 4):** `FUR_Mat_SteelRiveted` `#3A3F44` (cuerpo) · `FUR_Mat_Brass` `#B08D3C` (ventanas/cartel) · `FUR_Mat_WoodCrate` `#3E2F23` (asientos) · `FUR_Mat_GlassAmber` `#D8B84A` (faroles).

**Presupuesto:** ≤ 9.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N5_03_Tram`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n5-tram.glb`; asset id `prop.n5.tram` (`draco: true`).

---

## Criterios de aceptación

1. `RailBogie` arriba con rodillos con pivote; puertas de fuelle animables.
2. Lectura "tranvía porteño volado" (cálido, no futurista).
3. ≤ 9.000 tris; `npm run assets:verify` pasa.
