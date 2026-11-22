# KIT-09 — Barandilla de hierro curva 90°

**Asset id:** `kit.railing-curve` · **Destino:** `public/models/kit/railing-curve.glb` · **Categoría:** kit modular

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** módulo curvo de 90° de la misma barandilla de hierro (KIT-08) para esquinas de pasarelas y balcones: pasamanos tubular curvo, 3 travesaños concéntricos, 3 montantes radiales. Debe casar exactamente con los extremos del módulo recto (misma sección y alturas).

**Dimensiones:** arco de 90° con radio de paso R = 1.5 m (medido al pasamanos), alto 1.05 m, grosor 0.12 m. Extremos del arco alineados con los ejes X e Y (entra/sale en direcciones ortogonales). Origen en el centro de curvatura, a nivel del piso (z = 0), con el arco entre +X y +Y.

**Construcción por partes (nodos exactos):**
- `TopRailArc` — pasamanos curvo Ø0.06 m (cuarto de círculo R=1.5) con tapas esféricas en extremos.
- `MidRailsArc` — 3 travesaños curvos concéntricos (R=1.47/1.44/1.41 aprox., Ø0.03) a 0.25/0.50/0.75 m.
- `Post_Start`, `Post_Mid45`, `Post_End` — 3 montantes verticales: extremos y a 45°, Ø0.05, con placas de pie y 2 remaches cada una.

**Materiales (máx. 2):** idénticos a KIT-08 (`FUR_Mat_IronCast` `#2B2E33` · `FUR_Mat_SteelRiveted` `#3A3F44`).

**Presupuesto:** ≤ 1.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_09_RailingCurve`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/railing-curve.glb`; asset id `kit.railing-curve` (`draco: true`).

---

## Criterios de aceptación

1. El extremo del arco casará sección y altura con KIT-08 (continuidad visual perfecta al unirlos).
2. Origen en centro de curvatura (facilita componer esquinas).
3. Nodos presentes según lista; ≤ 1.000 tris.
4. `npm run assets:verify` pasa.
