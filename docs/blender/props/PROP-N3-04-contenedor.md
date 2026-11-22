# PROP-N3-04 — Contenedor suspendido

**Asset id:** `prop.n3.container` · **Destino:** `public/models/props/n3-container.glb` · **Nivel:** N3 (PUZ-03-C: saltos) · **Presupuesto:** 5.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop JUGABLE (plataformas de salto del puerto).

**Prop:** contenedor de carga suspendido por eslingas: caja de acero ondulado (corrugado) con esquineros de fundición, eslingas de cadena hacia arriba, tapa con anillos de izaje y estiba levemente despareja (uno caído). Son las plataformas móviles entre las que salta el jugador; el techo es la superficie transitable.

**Dimensiones:** 6.0 m (X) × 2.4 m (Y) × 2.6 m (Z). Origen en el centro de la base.

**Construcción (nodos exactos):**
- `ContainerBox` — caja con paneles ondulados (ondas de 0.1 m, relieve) y marcos perimetrales.
- `CornerCasters` — 8 esquineros de fundición con ojales (montantes de eslinga).
- `SlingChains` — 4 eslingas de cadena (varillas eslabonadas simplificadas, 2 m de largo hacia arriba) — nodo `SlingTop` central para el anclaje del motor.
- `TopLashingRings` — 4 anillos de izaje en el techo.
- `IdPlate` — placa lateral con relieve de código abstracto.
- `StainPanels` — 2 paneles con variación de material (óxido) para vida visual.

**Materiales (máx. 3):** `FUR_Mat_SteelRiveted` `#3A3F44` · `FUR_Mat_SteelRust` `#4A3B32` (esquineros/óxido) · `FUR_Mat_IronCast` `#2B2E33` (cadenas).

**Presupuesto:** ≤ 5.000 tris (se instancian varias). UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N3_04_Container`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n3-container.glb`; asset id `prop.n3.container` (`draco: true`).

---

## Criterios de aceptación

1. Techo plano transitable (zona central limpia de 4×1.5 m sin relieve).
2. `SlingTop` central para anclaje; ≤ 5.000 tris (instanciable); `npm run assets:verify` pasa.
