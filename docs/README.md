# FURIÁPOLIS — Documentación de desarrollo

> Generada a partir de [gdd_furiapolis.md](gdd_furiapolis.md) · Fecha: 2026-11-22 · **Solo documentación** (spec + plan + prompts de assets; el código llega con las etapas del plan).

## Qué hay aquí

| Carpeta | Contenido | Empezar por |
| --- | --- | --- |
| [spec/](spec/README.md) | Especificación: requisitos (RF/RNF), diseño detallado de sistemas, niveles, narrativa, UI, audio, integración técnica | [spec/README.md](spec/README.md) |
| [plan/](plan/README.md) | Plan de desarrollo en 20 etapas pequeñas con dependencias, hitos (M1–M4) y DoD por etapa | [plan/README.md](plan/README.md) |
| [blender/](blender/README.md) | 75 prompts individuales y autocontenidos para generar cada asset en Blender (kit, personajes, enemigos, jefe, hitos, props, sistemas) | [blender/README.md](blender/README.md) |
| [gdd_furiapolis.md](gdd_furiapolis.md) | Game Design Document (fuente de verdad de diseño) | — |

## Flujo de trabajo recomendado

1. **Leer** [spec/README.md](spec/README.md) (alcance + glosario) y [plan/README.md](plan/README.md) (etapas e hitos).
2. **Ejecutar etapas en orden** (E01→E20); cada etapa lista su spec, tareas, entregables y DoD. E06 y los lotes de assets se pueden paralelizar con las etapas de código (los prompts de Blender son independientes).
3. **Generar assets** con un prompt por sesión: copiar el bloque PROMPT del archivo del asset → Blender → exportar `.glb` → registrar en `src/assets-pipeline/registry.ts` → `npm run assets:verify`.
4. **Cerrar etapa** solo cuando: typecheck + lint + build OK y todos los criterios de aceptación pasan.

## Reglas de oro

- El GDD manda en diseño; el spec manda en técnica; el README del repo manda en convenciones de código.
- Todo número de gameplay vive en `core/config` (nunca hardcodeado).
- Los niveles son graybox primero, art después (nunca al revés).
- Un asset que no cumple su prompt (dimensiones/nodos/budget) se regenera antes de entrar a un nivel.
