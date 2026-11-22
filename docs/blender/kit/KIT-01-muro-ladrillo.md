# KIT-01 — Muro de ladrillo abovedado (tramo recto)

**Asset id:** `kit.wall-brick-straight` · **Destino:** `public/models/kit/wall-brick-straight.glb` · **Categoría:** kit modular · **Nivel:** N1–N2 (estrato Abisal)

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, en una escena nueva con unidades métricas (1 unidad = 1 m), el siguiente asset. No programes nada salvo lo necesario para construir y exportar.

**Asset:** tramo recto de muro de túnel de subte antiguo (estilo Subte de Buenos Aires, década de 1930) en ladrillo visto, con refuerzos de acero remachado. Estilo expresionismo alemán + Art Déco porteño: masa pesada, ángulos marcados, ornamento geométrico mínimo.

**Dimensiones:** 4.0 m (X, largo) × 0.5 m (Y, grosor) × 4.0 m (Z, alto). Origen del objeto en el centro de la base del muro (z = 0 al nivel del suelo).

**Construcción por partes (nombres de nodos exactos):**
- `WallCore` — cuerpo principal de ladrillo: caja 4×0.5×4 con relieve de hiladas (24 hiladas de ~0.15 m; sugerir relieve 2–3 cm con desplazamiento geométrico leve o bisel de aristas, NO texturas de imagen).
- `BrickPanel_Bottom` — zócalo inferior de 0.8 m de alto en ladrillo más oscuro, ligeramente saliente (2 cm).
- `SteelFrame_L` y `SteelFrame_R` — dos pilares verticales de viga de acero en los extremos X=±2.0, sección 0.25×0.25 m, con placas y cabezas de remache (esferas pequeñas de 4 cm, 6 por pilar).
- `SteelBeam_Top` — viga superior horizontal que une los pilares, sección 0.25×0.25, con 4 remaches visibles.
- `CableBracket` — soporte metálico pequeño a 2.8 m de alto en el centro del muro para tuberías/cables futuros.

**Materiales (máx. 3, Principled BSDF):**
- `FUR_Mat_BrickDark` — Ladrillo oscuro `#4A2E22`, roughness 0.9, metallic 0.
- `FUR_Mat_BrickMid` — Ladrillo medio `#6B3F2E` para variación de paneles, roughness 0.9.
- `FUR_Mat_SteelRiveted` — Acero `#3A3F44`, metallic 0.85, roughness 0.45.

**Presupuesto:** ≤ 5.000 tris. UVs no solapadas en una sola canal. Sin texturas de imagen.

**Convenciones obligatorias:** ejes X=largo/Y=profundidad/Z=altura; aplicar escala y rotación (Ctrl+A) a todo antes de exportar; raíz única llamada `FUR_KIT_01_WallBrick`; exportar glTF 2.0 (.glb) con "Apply Modifiers", sin cámaras ni luces; Y-up automático del exportador.

**Export y registro:** guardar como `wall-brick-straight.glb`; destino `public/models/kit/`; registrar con asset id `kit.wall-brick-straight` (`draco: true`) en `src/assets-pipeline/registry.ts`.

---

## Criterios de aceptación

1. Dimensiones exactas 4×0.5×4 m; origen en base central.
2. Los 6 nodos nombrados existen con esos nombres exactos (viajan al `.glb`).
3. ≤ 5.000 tris; 3 materiales con los nombres/hex indicados.
4. Dos instancias contiguas (X) encajan sin gaps ni solapes visibles.
5. `npm run assets:verify` pasa.
