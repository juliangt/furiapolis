# HITO-07 — El Teatro Colón Mecánico

**Asset id:** `landmark.teatro-colon` · **Destino:** `public/models/landmarks/teatro-colon.glb` · **Categoría:** hito arquitectónico · **Presupuesto:** 45.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de arquitectura low-poly estilizada para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente edificio emblemático SIN interior (el auditorio jugable de N6 se compone con kit). Prioridad: coliseo monumental con "corazón mecánico" visible.

**Edificio:** el Teatro Colón Mecánico: coliseo acústico porteño monumentalizado donde la tramoya es una máquina visible: las cajas de resonancia subterráneas asoman como tambores de bronce por el lateral, y un aro de engranajes envuelve el tambor del auditorio. 55 m de alto.

**Dimensiones:** huella 70×55 m; cuerpo principal (auditorio tamborizado) Ø45×40 m; foyer frontal en U de 18 m de alto con columnata. Origen en el centro de la base.

**Construcción (nodos exactos):**
- `MainFoyer` — foyer frontal en U: columnata de 12 columnas (estilo KIT-05 monumentalizadas, 14 m) con frontón geométrico y vidrieras Déco entre columnas.
- `AuditoriumDrum` — tambor del auditorio Ø45×40 m: cilindro de mampostería con 2 galeras de arcos gemelos y balaustrada coronal.
- `ResonanceDrums` — 6 tambores de resonancia de bronce (Ø8×5 m) medio-embebidos en la base del tambor, con anillos de refuerzo remachados — nodos `ResDrum_01..06` (son las "cajas de resonancia" que amplifican la ciudad).
- `GearCrown` — aro de engranaje monumental Ø50 m (estilo KIT-12 gigante) envolviendo la cintura del tambor, medio-incrustado: 48 dientes visibles.
- `RoofLantern` — linterna cupulada sobre el tambor (Ø12×8 m, cobre verde) con 12 ventanales emisivos cálidos.
- `StageGate` — portal lateral de tramoya: arco de 8×10 m con puertas de hierro y poleas de izaje (por donde se "carga" el escenario).

**Materiales (máx. 4):** `FUR_Mat_StoneWarm` `#C9C2B4` (foyer) · `FUR_Mat_BrickMid` `#6B3F2E` (tambor) · `FUR_Mat_Brass` `#B08D3C` (tambores de resonancia/engranaje) · `FUR_Mat_GlassAmber` `#D8B84A` emissive 1.2 (linterna/vidrieras).

**Presupuesto:** ≤ 45.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_HITO_07_TeatroColon`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/landmarks/teatro-colon.glb`; asset id `landmark.teatro-colon` (`draco: true`).

---

## Criterios de aceptación

1. "Coliseo + engranaje coronal + tambores de bronce" = lectura única en el skyline.
2. `ResDrum_01..06` presentes (conexión lore/puzles de N6).
3. ≤ 45.000 tris; Draco; `npm run assets:verify` pasa.
