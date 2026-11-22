# GAME-04 — Nodo Bobina (receptor/emisor de alta frecuencia)

**Asset id:** `game.node-coil` · **Destino:** `public/models/game/node-coil.glb` · **Categoría:** sistema de juego (bobina genérica) · **Presupuesto:** 4.500 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de mecanismos estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE.

**Prop:** nodo de bobina: bobina de inducción compacta de panel: núcleo vertical de varillas con anillos de cobre, campana de descarga superior, terminal de esfera, aisladores de montaje a muro y palanca de circuito. Receptor/emisor genérico de ALTA frecuencia (bobinas de N6/N7, reguladores secundarios del jefe, lámparas de pulso). Diseño neutro de banda: el motor la colorea.

**Dimensiones:** 1.2 m de alto × 0.6 m de ancho × 0.3 m de fondo (montable en muro). Origen en el centro de la base (cara de montaje hacia −Y).

**Construcción (nodos exactos):**
- `CoreRod` — núcleo vertical: varilla central Ø0.05 m con 10 anillos de cobre Ø0.25 m (bobinado sugerido).
- `DischargeCap` — campana superior de latón Ø0.3 m con terminal de esfera Ø0.12 m — nodo `CapNode` (anclaje de arcos/brillo del motor).
- `WallMount` — placa mural con 2 aisladores cerámicos costillados.
- `CircuitLever` — palanca de circuito con cuadrante de 3 posiciones — pivote en la bisagra — nodo `CircuitLever` (estado abierto/cerrado/invertido: el motor la anima según fase).
- `FieldRing` — anillo de descarga Ø0.5 m flotando alrededor del núcleo sobre 3 tirantes — el motor lo ilumina por banda — nodo `FieldRing`.
- `InteractionNode` — Empty al frente (punto de absorber/inyectar).

**Materiales (máx. 3):** `FUR_Mat_CopperWire` `#8A5A32` · `FUR_Mat_Brass` `#B08D3C` (campana/palanca) · `FUR_Mat_CeramicWhite` `#D9D4C8` (aisladores).

**Presupuesto:** ≤ 4.500 tris (instanciable). UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_GAME_04_NodeCoil`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/game/node-coil.glb`; asset id `game.node-coil` (`draco: true`).

---

## Criterios de aceptación

1. `CapNode`, `FieldRing`, `CircuitLever` (pivote bisagra), `InteractionNode` presentes.
2. Montaje a muro limpio (cara −Y plana); diseño neutro de banda.
3. ≤ 4.500 tris; `npm run assets:verify` pasa.
