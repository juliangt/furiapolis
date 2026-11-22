# KIT-05 — Columna Art Déco

**Asset id:** `kit.column-artdeco` · **Destino:** `public/models/kit/column-artdeco.glb` · **Categoría:** kit modular · **Niveles:** N5–N8 (estratos Cívico/Celeste)

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** columna monumental Art Déco porteña (estilo Kavanagh/Barolo): fuste esbelto con estrías verticales escalonadas, capitel geométrico de escalones en zigzag y base de pedestal con molduras retranqueadas. Hormigón claro con detalles de latón. Ornamento GEOMÉTRICO (zigzag, escalones, sol), nunca figurativo.

**Dimensiones:** 0.9×0.9 m de base × 5.0 m de alto. Origen en el centro de la base (z = 0).

**Construcción por partes (nodos exactos):**
- `BasePedestal` — pedestal escalonado: 3 retranques (0.9→0.75→0.6 m) en 0.8 m de alto, con moldura de latón en el borde superior.
- `Shaft` — fuste de 3.4 m, sección que afina de 0.55 a 0.45 m, con 8 estrías verticales en V (zigzag suave de 2 cm de relieve).
- `Capital` — capitel de 0.8 m: 3 escalones de zigzag que se abren de 0.45 a 0.8 m, aristas biseladas.
- `BrassInlay_Top` — anillo de latón bajo el capitel (0.06 m de alto, saliente 2 cm) con patrón de dientes de siembre sugerido por 8 biseles.
- `BrassInlay_Base` — anillo de latón igual sobre la base del fuste.

**Materiales (máx. 3):** `FUR_Mat_StoneWhite` `#D9D4C8` roughness 0.7 · `FUR_Mat_Brass` `#B08D3C` metallic 0.9 roughness 0.35 · `FUR_Mat_StoneShade` `#B5AFA2` para retranques.

**Presupuesto:** ≤ 3.500 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_05_ColumnArtDeco`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/column-artdeco.glb`; asset id `kit.column-artdeco` (`draco: true`).

---

## Criterios de aceptación

1. Silueta Art Déco inequívoca (zigzag + escalones), legible a 40 m.
2. Nodos `BasePedestal/Shaft/Capital/BrassInlay_Top/BrassInlay_Base` presentes.
3. ≤ 3.500 tris; materiales según hex.
4. Instanciable en avenidas (filas): origen en base, escala 1.
5. `npm run assets:verify` pasa.
