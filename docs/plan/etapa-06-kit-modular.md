# ETAPA 06 — Kit modular v1 (20 piezas Blender)

**Tamaño:** L · **Depende de:** E01 · **Spec:** [blender/README](../blender/README.md) + prompts `KIT-01…KIT-20`

## Objetivo

Producir el catálogo base de 20 piezas modulares con los prompts individuales de `docs/blender/kit/`, exportarlas, registrarlas y validarlas, para que los niveles (E07+) se compongan solo con kit.

## Alcance

**Incluye:** ejecución de los 20 prompts (KIT-01…KIT-20), export `.glb` (+Draco donde aplique), registro en `registry.ts`, verificación con `assets:verify`, y una escena de "vitrina" con las 20 piezas montadas para revisión visual.
**No incluye:** props por nivel, personajes, enemigos (etapas posteriores / prompts ya listos).

## Tareas

- [ ] Ejecutar prompts de muros/bóveda (KIT-01..03) y validar modulación (esquinas y continuidades).
- [ ] Ejecutar prompts de estructura (KIT-04..06, KIT-17, KIT-18).
- [ ] Ejecutar prompts de ornamentación (KIT-05, KIT-07, KIT-19, KIT-20).
- [ ] Ejecutar prompts de mecanismos (KIT-10..12, KIT-13, KIT-14, KIT-16).
- [ ] Ejecutar prompts urbanos (KIT-08, KIT-09, KIT-15).
- [ ] Registrar las 20 piezas con ids `kit.*` y nodos nombrados según prompt.
- [ ] Escena-vitrina `scene/dev/kit-showcase` con 1 instancia de cada pieza (grid 5×4) + snapshot de revisión.
- [ ] Chequear budgets de tris y peso .glb contra SPEC 02 §3.

## Entregables

- 20 .glb verificados + registry completo de kit + vitrina navegable.

## DoD

1. Todas las piezas pasan `npm run assets:verify` con Draco.
2. Módulos combinables: muro+bóveda+viga forman un túnel sin gaps (revisión en vitrina).
3. Budgets respetados (tabla SPEC 02 §3).
4. Typecheck/lint/build OK.

## Riesgos

- Inconsistencia de estilo entre sesiones de generación: mitigar usando siempre los hexes y proporciones de los prompts; si una pieza se desvía, regenerar ANTES de avanzar (la vitrina es el punto de control).
