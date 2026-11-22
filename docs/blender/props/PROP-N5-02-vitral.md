# PROP-N5-02 — Vitral geométrico (galería comercial)

**Asset id:** `prop.n5.stained-glass` · **Destino:** `public/models/props/n5-stained-glass.glb` · **Nivel:** N5 · **Presupuesto:** 5.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop.

**Prop:** vitral geométrico Art Déco de galería cubierta: panel de 4×4 m con marco de bronce, tracería radial de sol geométrico (motivo art déco porteño) y paños de cristal de colores planos (ámbar dominante con toques cian y carmesí). NO figurativo: pura geometría de radios y escalones. Emisivo tenue: ilumina los pasajes.

**Dimensiones:** 4.0×4.0 m × 0.12 m de profundidad de marco. Origen en el centro de la base del panel (montable en muro o como lucernario).

**Construcción (nodos exactos):**
- `FrameBorder` — marco de bronce con escalones Déco en las esquinas (zigzag).
- `Tracery` — tracería radial: 16 radios de bronce desde el centro-bajo del panel + 3 arcos concéntricos (celosía fina Ø0.03 m).
- `GlassPanels` — paños de cristal planos rellenando la tracería: 3 materiales (ámbar dominante `#D8B84A`, cian `#45C8D8`, carmesí `#C84B5A`) — emisivos 0.8.
- `CenterMedallion` — medallón central Ø0.5 m con diapasón estilizado en relieve (marca del Gremio en galerías).
- `AnchorFlanges` — 4 pestañas de anclaje lateral con pernos.

**Materiales (máx. 4):** `FUR_Mat_BronzeDark` `#6E5A28` (marco/tracería) + los 3 cristales emisivos según hex arriba.

**Presupuesto:** ≤ 5.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N5_02_StainedGlass`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n5-stained-glass.glb`; asset id `prop.n5.stained-glass` (`draco: true`).

---

## Criterios de aceptación

1. Motivo Déco geométrico (sol/radios), sin figuras humanas.
2. Emisivo tenue que "ilumina pasajes"; colores solo ámbar/cian/carmesí (paleta de bandas).
3. ≤ 5.000 tris; `npm run assets:verify` pasa.
