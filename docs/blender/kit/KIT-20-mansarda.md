# KIT-20 — Mansarda / remate de azotea

**Asset id:** `kit.mansard-roof` · **Destino:** `public/models/kit/mansard-roof.glb` · **Categoría:** kit modular (urbano) · **Niveles:** N5–N8

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** mansarda de azotea porteña: techo troncopiramidal de pizarra oscura con buhardillas de arco, chimeneas de ladrillo con capuchones de latón y cornisa de cobre. Remata los edificios de 3–6 plantas del estrato cívico y da la firma de "ciudad vieja crecida hacia arriba".

**Dimensiones:** 4.0×4.0 m de base × 2.2 m de alto total. Origen en el centro de la base (z = 0).

**Construcción por partes (nodos exactos):**
- `Cornice` — cornisa de transición 4.4×4.4×0.3 m de cobre (saliente 0.2 m) con dentículos.
- `MansardCore` — cuerpo troncopiramidal: de 4×4 m (base) a 2.4×2.4 m (borde superior a 1.6 m), caras con pendiente ~45°, pizarra con relieve de hiladas (3 hiladas).
- `Dormer_A`, `Dormer_B` — 2 buhardillas frontales (+Y): marco de arco de medio punto (0.6×0.9 m) saliente 0.15 m, cristal oscuro y pequeño tejadillo de cobre.
- `Chimney_A`, `Chimney_B` — 2 chimeneas de ladrillo (0.5×0.5×0.7 m) sobre las aguas traseras, con capuchón cónico de latón y tirantes.
- `RidgeCap` — remate superior de cobre (2.4×2.4 m plano elevado 0.3 m con pequeñas barandillas de latón: azotea accesible).

**Materiales (máx. 4):** `FUR_Mat_SlateDark` `#26292E` roughness 0.7 (pizarra) · `FUR_Mat_CopperVerdigris` `#4E8A6A` (cornisa/remates) · `FUR_Mat_BrickDark` `#4A2E22` (chimeneas) · `FUR_Mat_Brass` `#B08D3C` (capuchones).

**Presupuesto:** ≤ 4.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_20_Mansard`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/mansard-roof.glb`; asset id `kit.mansard-roof` (`draco: true`).

---

## Criterios de aceptación

1. Combina con KIT-19 (misma huella de 4 m de módulo).
2. Nodos `Cornice/MansardCore/Dormer_A/Dormer_B/Chimney_A/Chimney_B/RidgeCap` presentes.
3. ≤ 4.000 tris; materiales según hex.
4. `npm run assets:verify` pasa.
