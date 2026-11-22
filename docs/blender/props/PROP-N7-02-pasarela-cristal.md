# PROP-N7-02 — Pasarela de cristal (sobre el vacío)

**Asset id:** `prop.n7.glass-walkway` · **Destino:** `public/models/props/n7-glass-walkway.glb` · **Nivel:** N7 · **Presupuesto:** 6.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de estructuras estilizadas para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop.

**Prop:** pasarela de cristal sobre el vacío (las vertiginosas de la Torre): tablero de cristal translúcido con nervaduras de acero visibles por debajo, vigas de apoyo, barandillas de perfil fino con pasamanos de latón y zapatas de anclaje. La transparencia expone el abismo: terror controlado.

**Dimensiones:** 8.0 m (X) × 2.4 m (Y) × 0.25 m (Z de espesor de tablero). Origen en el centro de la base.

**Construcción (nodos exactos):**
- `GlassDeck` — tablero de cristal translúcido (`#A8C8D8`, α 0.35, roughness 0.1) con 7 nervaduras de acero debajo (vigas en I de 0.2 m).
- `EdgeBeams` — 2 vigas perimetrales con tornapuntas y placas de unión.
- `Railings` — barandillas de perfil fino: pasamanos de latón Ø0.04 + postes verticales Ø0.03 cada 1 m, alto 1.05 m (mínimo material: el vacío debe verse).
- `AnchorShoes` — 4 zapatas de anclaje con pernos y bisagras de dilatación.
- `WarningStrip` — franja antideslizante central de latón perforado (0.2 m de ancho).

**Materiales (máx. 3):** `FUR_Mat_GlassClear` `#A8C8D8` translúcido · `FUR_Mat_SteelRiveted` `#3A3F44` · `FUR_Mat_Brass` `#B08D3C` (pasamanos/franja).

**Presupuesto:** ≤ 6.000 tris. UVs no solapadas. Sin texturas de imagen. Raíz única `FUR_N7_02_GlassWalkway`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Registro:** `public/models/props/n7-glass-walkway.glb`; asset id `prop.n7.glass-walkway` (`draco: true`).

---

## Criterios de aceptación

1. Cristal translúcido real (se ve el vacío debajo); barandilla minimalista pero segura visualmente.
2. Extremos estandarizados para empalmar módulos en cadena.
3. ≤ 6.000 tris; `npm run assets:verify` pasa.
