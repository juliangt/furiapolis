# KIT-03 — Bóveda de túnel (segmento de techo)

**Asset id:** `kit.vault-tunnel` · **Destino:** `public/models/kit/vault-tunnel.glb` · **Categoría:** kit modular · **Nivel:** N1–N2

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** segmento de bóveda (techo) de túnel de subte: medio caño de ladrillo con nervaduras de acero, que cierra entre dos muros KIT-01 (separación interior de 4 m). Aspecto pesado y curvo, expresionista: la curva baja hacia los bordes como bóveda de cañón corrido porteña.

**Dimensiones:** 4.0 m (X, largo del segmento, coincide con el módulo de muro) × luz interior 4.0 m (Y) × espesor 0.4 m. La clave de la bóveda queda a 2.6 m sobre el nivel de los muros de 4 m (altura interior total máx. ~6.6 m; con muros de 4 m el caño arranca a 4.0 y sube). Origen en el centro de la base del segmento (a nivel de arranque, z = 0 en el pie del segmento).

**Construcción por partes (nodos exactos):**
- `VaultCore` — medio caño: superficie curva extruida 4 m en X, luz 4 m, espesor 0.4 m, en hiladas radiales sugeridas (6 anillos de bisel leve, sin texturas).
- `SteelRib_01..03` — 3 nervaduras de acero perpendiculares al caño (en X=−1.5, 0, +1.5), sección en T de 0.3 m de alto, con 5 remaches cada una.
- `VentGrate` — rejilla de ventilación rectangular 0.6×0.4 m incrustada en la clave del centro, marco de acero y lamillas cruzadas.
- `AnchorPlate_L`, `AnchorPlate_R` — placas de apoyo en cada extremo X (donde apoya el caño sobre los muros), 0.4×0.6 m, con 2 pernos cada una.

**Materiales (máx. 3):** `FUR_Mat_BrickDark` `#4A2E22` · `FUR_Mat_BrickMid` `#6B3F2E` (alternancia sutil de hiladas) · `FUR_Mat_SteelRiveted` `#3A3F44` metallic 0.85 roughness 0.45.

**Presupuesto:** ≤ 6.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_03_VaultTunnel`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/vault-tunnel.glb`; asset id `kit.vault-tunnel` (`draco: true`).

---

## Criterios de aceptación

1. Luz interior 4 m coincide con módulo de muros KIT-01/02; un túnel muro+bóveda+muro cierra sin gaps.
2. Nodos `VaultCore`, `SteelRib_01..03`, `VentGrate`, `AnchorPlate_L/R` presentes.
3. ≤ 6.000 tris; materiales según hex.
4. `npm run assets:verify` pasa.
