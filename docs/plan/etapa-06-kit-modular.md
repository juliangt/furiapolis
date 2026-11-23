# ETAPA 06 — Kit modular v1 (20 piezas Blender)

**Estado:** ✅ cerrada el 2026-11-23 · [PR #27](https://github.com/juliangt/furiapolis/pull/27), cierra la issue [#7](https://github.com/juliangt/furiapolis/issues/7) · **Tamaño:** L · **Depende de:** E01 · **Spec:** [blender/README](../blender/README.md) + prompts `KIT-01…KIT-20`

## Objetivo

Producir el catálogo base de 20 piezas modulares con los prompts individuales de `docs/blender/kit/`, exportarlas, registrarlas y validarlas, para que los niveles (E07+) se compongan solo con kit.

## Alcance

**Incluye:** ejecución de los 20 prompts (KIT-01…KIT-20), export `.glb` (+Draco donde aplique), registro en `registry.ts`, verificación con `assets:verify`, y una escena de «vitrina» con las 20 piezas montadas para revisión visual.
**No incluye:** props por nivel, personajes, enemigos (etapas posteriores / prompts ya listos).

## Tareas

- [x] Ejecutar prompts de muros/bóveda (KIT-01..03) y validar modulación.
- [x] Ejecutar prompts de estructura (KIT-04..06, KIT-17, KIT-18).
- [x] Ejecutar prompts de ornamentación (KIT-05, KIT-07, KIT-19, KIT-20).
- [x] Ejecutar prompts de mecanismos (KIT-10..12, KIT-13, KIT-14, KIT-16).
- [x] Ejecutar prompts urbanos (KIT-08, KIT-09, KIT-15).
- [x] Registrar las 20 piezas con ids `kit.*` y nodos nombrados según prompt.
- [x] Escena-vitrina `?scene=kit` con 1 instancia de cada pieza (grid 5×4) + 3 demos de ensamblaje.
- [x] Chequear budgets de tris y peso .glb contra SPEC 02 §3.

## Entregables

- 20 .glb verificados + registry completo de kit + vitrina navegable.

## DoD

1. Todas las piezas pasan `npm run assets:verify` con Draco.
2. Módulos combinables: muro+bóveda+viga forman un túnel sin gaps (revisión en vitrina).
3. Budgets respetados (tabla SPEC 02 §3).
4. Typecheck/lint/build OK.

## Notas de ejecución

- Se ejecutó en 6 partes. Las 20 piezas se generaron con **scripts de Python reproducibles en Blender 5.3 headless** (`scripts/blender/kitNN_*.py`), no a mano; hay scripts de verificación de modularidad (`kit_verify_part1..5.py`).
- Resultado: cada pieza ≤ 2.608 tris y ≤ 100 KB, muy por debajo del presupuesto (5.000 tris / 300 KB).
- El verificador de assets aprendió a cargar Draco en esta etapa.
- **Las piezas del kit no aportan colisión** (por diseño: `<BlenderAsset>` solo renderiza). En N1 eso dejó paredes y barandillas atravesables; los *proxies* de colisión llegan en E07c.
- El checklist de [`docs/blender/README.md`](../blender/README.md) y el estado de `ASSET-IDS.md` no se actualizaron al cerrar la etapa; se pusieron al día con la spec v1.1.
