# KIT-13 — Tubería recta modular

**Asset id:** `kit.pipe-straight` · **Destino:** `public/models/kit/pipe-straight.glb` · **Categoría:** kit modular (mecanismos)

---

## PROMPT (copiar desde aquí)

Actúa como modelador 3D de assets low-poly estilizados para un videojuego en navegador. Crea en Blender, escena nueva, unidades métricas (1 = 1 m), el siguiente asset.

**Asset:** tramo recto de tubería industrial de presión: cilindro de acero con bridas remachadas en ambos extremos, anillo de refuerzo central, soporte de collarín para colgar del techo/muro y placa de identificación estampada. Pieza de altísima repetición en N2/N4/N7.

**Dimensiones:** 4.0 m (X, largo del tramo) × Ø0.4 m. Eje de la tubería sobre el eje X. Origen en el centro del eje (EXCEPCIÓN de regla de base: pieza lineal centrada).

**Construcción por partes (nodos exactos):**
- `PipeCore` — cilindro Ø0.4 m, largo 4 m, con arista superior/inferior para leer la forma a distancia.
- `Flange_L`, `Flange_R` — bridas Ø0.56×0.06 m en cada extremo con 8 pernos hexagonales Ø0.05 m.
- `ReinforceRing` — anillo de refuerzo central Ø0.46×0.1 m.
- `HangerCollar` — collarín de soporte superior (Y+) con percha plana hacia arriba (0.3×0.1×0.15 m) y 2 pernos.
- `IDPlate` — placa estampada 0.16×0.1 m en el cuadrante superior-frontal, con relieve de 3 líneas (sin texto real).

**Materiales (máx. 2):** `FUR_Mat_SteelRiveted` `#3A3F44` metallic 0.85 roughness 0.45 · `FUR_Mat_SteelRust` `#4A3B32` roughness 0.8 (bridas/soporte).

**Presupuesto:** ≤ 2.000 tris. UVs no solapadas. Sin texturas de imagen.

**Convenciones obligatorias:** aplicar escala/rotación antes de exportar; raíz única `FUR_KIT_13_PipeStraight`; export glTF 2.0 (.glb), "Apply Modifiers", sin cámaras/luces.

**Export y registro:** `public/models/kit/pipe-straight.glb`; asset id `kit.pipe-straight` (`draco: true`).

---

## Criterios de aceptación

1. Tramos contiguos en X casan brida contra brida (gap de 0.02 m tolerable como "junta").
2. Origen centrado en el eje; rotación limpia en cualquier eje.
3. Nodos `PipeCore/Flange_L/Flange_R/ReinforceRing/HangerCollar/IDPlate` presentes; ≤ 2.000 tris.
4. `npm run assets:verify` pasa.
