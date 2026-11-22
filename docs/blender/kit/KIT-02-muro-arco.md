# KIT-02 — Muro de ladrillo con arco de puerta

**Asset id:** `kit.wall-brick-arch` · **Destino:** `public/models/kit/wall-brick-arch.glb` · **Categoría:** kit modular · **Nivel:** N1–N4

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, en una escena nueva con unidades métricas (1 unidad = 1 m), el siguiente asset.

**Asset:** muro modular de ladrillo visto idéntico en estilo al muro recto de túnel de subte (hiladas de 0.15 m, zócalo inferior), pero con un **hueco de puerta con arco de medio punto** enmarcado en dovelas de ladrillo más claro y dintel de acero remachado. Esquinas del arco biseladas; silueta pesada expresionista.

**Dimensiones:** 4.0 m (X) × 0.5 m (Y) × 4.0 m (Z). Hueco: 1.6 m de ancho × 2.4 m de alto hasta el arranque del arco + semicírculo de radio 0.8 m (claves del arco a 3.2 m). Arco centrado en X=0. Origen en el centro de la base del muro.

**Construcción por partes (nodos exactos):**
- `WallLeft` y `WallRight` — segmentos de muro a ambos lados del hueco (ladrillo oscuro).
- `WallTop` — friso superior sobre el arco (2.4→4.0 m, ladrillo medio).
- `ArchDovetails` — 13 dovelas radiales del arco en ladrillo claro, salientes 3 cm, cada dovela un objeto hijo nombrado `Dovetail_01..13`.
- `SteelLintel` — dintel de acero remachado bajo el arco (sección 0.2×0.2 m, 4 remaches de 4 cm).
- `Keystone` — clave central del arco (dovela 07) ligeramente mayor y más saliente (5 cm), tono más claro.

**Materiales (máx. 3):** `FUR_Mat_BrickDark` `#4A2E22` · `FUR_Mat_BrickLight` `#6B3F2E` para dovelas/friso · `FUR_Mat_SteelRiveted` `#3A3F44` metallic 0.85 roughness 0.45.

**Presupuesto:** ≤ 4.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación (Ctrl+A) antes de exportar; raíz única `FUR_KIT_02_WallArch`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/wall-brick-arch.glb`; asset id `kit.wall-brick-arch` (`draco: true`) en `src/assets-pipeline/registry.ts`.

---

## Criterios de aceptación

1. Hueco de 1.6×2.4 m + arco r=0.8 m, centrado; transitable por cápsula de jugador (Ø0.7 m) holgadamente.
2. Los nodos `WallLeft/WallRight/WallTop/ArchDovetails/SteelLintel/Keystone` + `Dovetail_01..13` existen.
3. ≤ 4.000 tris; materiales según hex.
4. Alineado modularmente con KIT-01 (grosor 0.5, altura 4).
5. `npm run assets:verify` pasa.
