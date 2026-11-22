# KIT-15 — Farola monumental

**Asset id:** `kit.lamp-monumental` · **Destino:** `public/models/kit/lamp-monumental.glb` · **Categoría:** kit modular (urbano)

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** farola monumental de avenida porteña (estilo faroles de Av. de Mayo): pedestal con molduras, fuste esbelto estriado que afina, collar de brazo corto y copa luminosa de vidrio ámbar con tapa de latón y remate. Debe emitir la sensación de "refugio de luz" en calles sombrías.

**Dimensiones:** 4.5 m de alto total; copa a 3.6 m con brazo saliente 0.5 m hacia +X. Origen en el centro de la base (z = 0).

**Construcción por partes (nodos exactos):**
- `Pedestal` — base escalonada 0.5×0.5×0.6 m con 2 molduras retranqueadas.
- `PostShaft` — fuste Ø0.14→0.10 m de 2.6 m con 8 estrías verticales.
- `ArmBracket` — brazo curvo (cuarto de arco R=0.5 m, Ø0.06 m) hacia +X con conector de latón.
- `LampGlobe` — copa de vidrio ámbar: prisma octogonal 0.36×0.5 m, translúcido, con marco de latón en 4 aristas.
- `LampCap` — tapa cónica de latón con remate esferita (Ø0.08 m).
- `GlowNode` — nodo vacío (Empty o mesh invisible) en el centro de la copa: punto de anclaje para la luz real del motor (nodo `GlowNode` imprescindible).

**Materiales (máx. 3):** `FUR_Mat_IronCast` `#2B2E33` (poste) · `FUR_Mat_Brass` `#B08D3C` (cap/remates) · `FUR_Mat_GlassAmber` `#D8B84A` **emissive 2.0** roughness 0.2 (vidrio).

**Presupuesto:** ≤ 2.500 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_15_LampMonumental`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces (la luz real la pone el motor en `GlowNode`).

**Export y registro:** `public/models/kit/lamp-monumental.glb`; asset id `kit.lamp-monumental` (`draco: true`).

---

## Criterios de aceptación

1. Vidrio emisivo ámbar (lee a distancia como punto de luz incluso sin luz real).
2. Nodo `GlowNode` presente y en el centro exacto de la copa.
3. Nodos del resto de partes presentes; ≤ 2.500 tris.
4. `npm run assets:verify` pasa.
