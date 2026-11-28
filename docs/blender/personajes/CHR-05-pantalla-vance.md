# CHR-05 — Pantalla de proyección de Vance

**Asset id:** `prop.vance-screen` · **Destino:** `public/models/props/vance-screen.glb` · **Categoría:** prop de canal narrativo (fachada) · **Presupuesto:** 6.000 tris

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente prop arquitectónico.

**Prop:** pantalla de proyección monumental de fachada: donde Oliverio Vance aparece ante la ciudad. Marco de bronce Art Déco con escalones en zigzag, retícula de tubos de vacío visibles por detrás (estructura), pantalla curva de vidrio esmerilado y 3 focos de proyección inferiores. La pantalla es un PANEL PLANO/curvo simple: la cara de Vance se muestra como material/textura emisiva gestionada por el motor (aquí solo estructura + nodo de superficie).

**Dimensiones:** pantalla 4.0 m (X) × 3.0 m (Z de alto) con marco; profundidad total 0.5 m. Pensada para colgar en fachadas (módulo de fachada KIT-19 es de 4 m: encaja exacto). Origen en el centro de la cara trasera del panel (z = 0 contra el muro, la pantalla mira +Y).

**Construcción (nodos exactos):**
- `ScreenSurface` — panel curvo (radio grande, flecha de 0.15 m) de vidrio esmerilado 4×3 m, con material base neutro oscuro — nodo imprescindible: el motor le aplica el material del rostro/texto de Vance.
- `FrameDeco` — marco perimetral de bronce de 0.3 m con escalones de zigzag en las esquinas (motivo Déco) y remaches.
- `BackTruss` — retícula estructural visible por detrás: tubos Ø0.04 m en diagonal cada 1 m.
- `ProjectorPods` — 3 focos de proyección colgados del borde inferior: cilindros Ø0.25×0.5 m con persianas de lamillas y soporte articulado, apuntando a la pantalla.
- `StatusLamps` — 2 pequeñas lámparas piloto ámbar (Ø0.06 m) en el marco superior (emisivas).
- `ScreenNode` — Empty delante del centro de la superficie (anclaje para efectos de interferencia).

**Materiales (máx. 4):** `FUR_Mat_BronzeDark` `#6E5A28` metallic 0.85 roughness 0.4 (marco) · `FUR_Mat_SteelRiveted` `#3A3F44` (retícula) · `FUR_Mat_GlassScreen` `#D8D4C8` roughness 0.9 (superficie, ligeramente emisiva 0.1) · `FUR_Mat_GlassAmber` `#D8B84A` emisivo 2 (pilotos).

**Presupuesto:** ≤ 6.000 tris. UVs no solapadas. Sin texturas de imagen (la imagen de Vance la compone el motor sobre `ScreenSurface`).

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_CHR_05_VanceScreen`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/props/vance-screen.glb`; asset id `prop.vance-screen` (`draco: true`).

---

## Criterios de aceptación

1. Encaja en el módulo de fachada KIT-19 (4 m) sin ajustes.
2. `ScreenSurface` es un nodo único y llano (el motor le superpone contenido).
3. Nodos `FrameDeco/BackTruss/ProjectorPods/StatusLamps/ScreenNode` presentes; ≤ 6.000 tris.
4. `npm run assets:verify` pasa.
