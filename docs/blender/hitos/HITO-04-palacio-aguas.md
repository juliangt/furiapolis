# HITO-04 — El Palacio de las Aguas Corrientes

**Asset id:** `landmark.palacio-aguas` · **Destino:** `public/models/landmarks/palacio-aguas.glb` · **Categoría:** hito arquitectónico · **Presupuesto:** 45.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de arquitectura low-poly estilizada para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente edificio emblemático SIN interior (el laberinto de tanques de N4 se compone con kit). Prioridad: palacio cerámico que esconde maquinaria.

**Edificio:** el Palacio de las Aguas Corrientes (el Depósito Central), inspirado en el Palacio de Aguas Corrientes de Buenos Aires: exterior palaciego recubierto de cerámica ornamental (bajorrelieves geométricos, tonos crema/terracota/verde); interior puramente funcional (aquí solo shell). 45 m de alto.

**Dimensiones:** huella 60×40 m, bloque macizo de 45 m de alto con mansardas y torreones. Origen en el centro de la base.

**Construcción (nodos exactos):**
- `PalaceBlock` — bloque principal con 3 plantas de altura duplicada (12 m por planta vista): muros con recubrimiento cerámico sugerido por paneles de bajorrelieve geométrico (motivos de onda y escudo, relieve 0.04 m, NO figurativo).
- `CornerTurrets` — 4 torreones de esquina de 52 m con cúpulas cónicas de cobre verde (estilo KIT-07 estilizado) y ventanas gemelas.
- `CentralPavilion` — pabellón central saliente (20×8×50 m) con frontón geométrico (relieve de ondas de agua) y loggia de 6 arcos.
- `Mansards` — mansardas de pizarra entre torreones (estilo KIT-20 estilizado, remates de cobre).
- `WaterConduits` — 4 tuberías monumentales Ø1.5 m que bajan por la cara trasera hacia el suelo con bridas y anclajes (la verdad funcional tras el palacio).
- `EntryLoggia` — entrada con escalinata de 5 escalones de piedra y portal de hierro forjado (puerta cerrada modelada).

**Materiales (máx. 4):** `FUR_Mat_CeramicCream` `#C8B890` roughness 0.6 (cerámica base) · `FUR_Mat_CeramicTerracotta` `#7A4A32` (bajorrelieves) · `FUR_Mat_CopperVerdigris` `#3E7A5E` (cúpulas/remates) · `FUR_Mat_IronCast` `#2B2E33` (conduits/puertas).

**Presupuesto:** ≤ 45.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_HITO_04_PalacioAguas`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/landmarks/palacio-aguas.glb`; asset id `landmark.palacio-aguas` (`draco: true`).

---

## Criterios de aceptación

1. Contraste palacio/maquinaria legible: cerámica al frente, tuberías expuestas atrás.
2. Nodos según lista; ≤ 45.000 tris; Draco; `npm run assets:verify` pasa.
