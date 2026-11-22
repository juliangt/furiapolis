# KIT-18 — Pasarela metálica con escalones

**Asset id:** `kit.walkway-stairs` · **Destino:** `public/models/kit/walkway-stairs.glb` · **Categoría:** kit modular (estructura)

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** tramo de pasarela elevada con 6 escalones y reposo intermedio: estructura de viga en I, pisos estriados, barandilla de hierro a ambos lados y zapatas de apoyo. Combina KIT-04 (viga), KIT-08 (barandilla) y KIT-17 (placa) en una pieza compuesta lista para usar en verticales de nivel.

**Dimensiones:** 2.0 m (X, avance con escalones) × 1.4 m (Y, ancho) × 1.5 m (Z, sube 1.5 m en el tramo). 6 peldaños de 0.25 m de alto (step offset del juego: 0.35 m, subibles sin salto). Origen en el centro de la base del extremo inferior (x = −1.0).

**Construcción por partes (nodos exactos):**
- `StairStringers` — 2 largueros laterales (perfil caja 0.15×0.25 m) con corte escalonado para 6 peldaños.
- `Steps` — 6 peldaños de placa estriada (1.2×0.3×0.04 m), nombrados `Step_01..Step_06`.
- `Landing` — descanso superior de 0.6 m de avance con piso estriado.
- `Rail_L`, `Rail_R` — barandillas simplificadas (pasamanos + 3 montantes por lado, alto 1.05 m sobre cada piso).
- `FootPads` — 4 zapatas de apoyo (0.2×0.2×0.03 m) con perno.

**Materiales (máx. 2):** `FUR_Mat_SteelRiveted` `#3A3F44` · `FUR_Mat_IronCast` `#2B2E33` (barandilla).

**Presupuesto:** ≤ 3.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_18_WalkwayStairs`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/walkway-stairs.glb`; asset id `kit.walkway-stairs` (`draco: true`).

---

## Criterios de aceptación

1. Los 6 peldaños son subibles con el controlador (alto 0.25 m < step offset 0.35 m).
2. Nodos `StairStringers/Step_01..06/Landing/Rail_L/Rail_R/FootPads` presentes.
3. ≤ 3.000 tris; materiales según hex.
4. `npm run assets:verify` pasa.
