# KIT-06 — Columna de fundición industrial

**Asset id:** `kit.column-foundry` · **Destino:** `public/models/kit/column-foundry.glb` · **Categoría:** kit modular · **Niveles:** N2–N4 (estratos Abisal/Portuario)

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** columna de hierro fundido de fábrica/usina (estilo galpones de Barracas y catedrales industriales): fuste cilíndrico estriado con collarinos anillados, capitel simple que abre en cono truncado y base de placa con pernos. Contra el Art Déco de arriba, esta es la columna del trabajo: pesada, utilitaria, sin ornamento.

**Dimensiones:** Ø0.6 m × 4.0 m de alto. Origen en el centro de la base (z = 0).

**Construcción por partes (nodos exactos):**
- `BasePlate` — placa cuadrada 0.7×0.7×0.1 m con 4 pernos de cabeza hexagonal (Ø6 cm).
- `ShaftFluted` — fuste de 3.2 m con 12 estrías longitudinales suaves (relieve 1.5 cm).
- `Collar_Lower` y `Collar_Upper` — dos collarinos anillados (Ø0.72 m, alto 0.12 m) a 0.9 y 2.6 m, con borde biselado.
- `CapitalCone` — cono truncado de apertura (Ø0.6→0.85 m, 0.5 m de alto) que remata la columna.
- `BoltRing` — anillo de 6 remaches bajo el capitel (Ø4 cm).

**Materiales (máx. 2):** `FUR_Mat_IronCast` `#2B2E33` metallic 0.75 roughness 0.6 · `FUR_Mat_IronWorn` `#3A3F44` roughness 0.7 para collarinos (desgaste).

**Presupuesto:** ≤ 2.500 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_06_ColumnFoundry`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/column-foundry.glb`; asset id `kit.column-foundry` (`draco: true`).

---

## Criterios de aceptación

1. Silueta industrial utilitaria, claramente distinta de KIT-05 (fondo de escena instanciable en naves).
2. Nodos `BasePlate/ShaftFluted/Collar_Lower/Collar_Upper/CapitalCone/BoltRing` presentes.
3. ≤ 2.500 tris; materiales según hex.
4. `npm run assets:verify` pasa.
