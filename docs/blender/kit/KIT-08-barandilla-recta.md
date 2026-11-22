# KIT-08 — Barandilla de hierro recta

**Asset id:** `kit.railing-straight` · **Destino:** `public/models/kit/railing-straight.glb` · **Categoría:** kit modular

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** módulo recto de barandilla de hierro remachado (pasarelas de usina, puentes, balcones): pasamanos tubular, 3 travesaños intermedios en X, montantes verticales con base remachada y remate superior con esferita. Pieza de altísima repetición en el juego.

**Dimensiones:** 2.0 m (X, largo) × 0.12 m (Y) × 1.05 m (Z, alto estándar de barandilla). Origen en el centro de la base (z = 0, al nivel del piso).

**Construcción por partes (nodos exactos):**
- `TopRail` — pasamanos tubular Ø0.06 m de 2 m, con tapas esféricas en los extremos (Ø0.08 m).
- `MidRails` — 3 travesaños horizontales Ø0.03 m (a 0.25, 0.50 y 0.75 m).
- `Post_Start`, `Post_Mid`, `Post_End` — 3 montantes verticales Ø0.05 m con placas de pie (0.12×0.12×0.02 m) y 2 remaches cada placa.
- `BaseFlange` — chapa base continua opcional de 0.1 m de alto bajo los montantes (opción: solo plazas).

**Materiales (máx. 2):** `FUR_Mat_IronCast` `#2B2E33` metallic 0.75 roughness 0.6 · `FUR_Mat_SteelRiveted` `#3A3F44` para placas/remaches.

**Presupuesto:** ≤ 1.200 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_08_RailingStraight`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/railing-straight.glb`; asset id `kit.railing-straight` (`draco: true`).

---

## Criterios de aceptación

1. Módulos contiguos en X encajan exactamente (montante compartido implícito: extremos a x=±1.0).
2. Nodos `TopRail/MidRails/Post_Start/Post_Mid/Post_End` presentes.
3. ≤ 1.200 tris (máxima instancia en el juego).
4. `npm run assets:verify` pasa.
