# FURIÁPOLIS — Documentación de desarrollo

> Fuente de diseño: [gdd_furiapolis.md](gdd_furiapolis.md) · Documentación **v1.2** · Fecha: 2026-11-27
> **Estado del proyecto:** las 20 etapas del plan (**E01–E20** más las intermedias E07b–E07e y E09b) están implementadas y fusionadas: campaña completa de 8 niveles jugable de principio a fin, con jefe, 3 finales y los sistemas completos. El estado detallado vive en [SPEC 01](spec/01-requisitos-funcionales.md) (regenerado en el issue #145).

## Qué hay aquí

| Carpeta | Contenido | Empezar por |
| --- | --- | --- |
| [spec/](spec/README.md) | Especificación v1.1: 13 documentos. Cada uno abre con su **estado de implementación**; la SPEC 01 es la matriz de trazabilidad requisito ↔ código | [spec/README.md](spec/README.md) |
| [plan/](plan/README.md) | Plan v1.1: 20 etapas y 5 intermedias, con estado de ejecución, dependencias, hitos (M1–M4) y DoD por etapa | [plan/README.md](plan/README.md) |
| [blender/](blender/README.md) | 75 prompts individuales para generar cada asset, la tabla de ids congelada y los scripts del kit | [blender/README.md](blender/README.md) |
| [gdd_furiapolis.md](gdd_furiapolis.md) | Game Design Document (fuente de verdad de diseño) | — |

## Dónde mirar según lo que se necesita

| Pregunta | Respuesta |
| --- | --- |
| ¿Qué está hecho y qué falta? | Columna «Estado» de [SPEC 01](spec/01-requisitos-funcionales.md) y tabla de ejecución del [plan §2](plan/README.md) |
| ¿Por qué se decidió algo? | Registro de decisiones D-01…D-17 en [spec README §6](spec/README.md) |
| ¿Cómo funcionan la física, las plataformas, los peligros, la pausa? | [SPEC 13](spec/13-fisica-plataformas-peligros.md) |
| ¿Qué asset existe y con qué id? | [blender/ASSET-IDS.md](blender/ASSET-IDS.md) — los 75 ids congelados están registrados en `src/assets-pipeline/registry.ts` (más 2 fixtures de test); `npm run assets:verify` cruza tabla, registry y disco |
| ¿Qué quedó debiendo una etapa cerrada? | Sección «Notas de ejecución» de su archivo en `plan/` |

## Flujo de trabajo recomendado

1. **Leer** [spec/README.md](spec/README.md) (alcance, glosario y decisiones) y [plan/README.md](plan/README.md) (estado, etapas e hitos).
2. **Tomar la siguiente etapa** de la tabla del plan. Su issue de GitHub es la épica: se trabaja por partes, un *commit* convencional por parte.
3. **Generar assets** con un prompt por sesión (o su script equivalente): copiar el bloque PROMPT → Blender → exportar `.glb` → registrar en `src/assets-pipeline/registry.ts` → `npm run assets:verify` → marcarlo en el checklist.
4. **Cerrar la etapa** solo cuando: `typecheck + lint + test + build` en verde (`assets:verify` si se tocaron assets), todos sus criterios de aceptación pasan **y la documentación quedó actualizada** (RNF-015): tareas marcadas, notas de ejecución, estado en SPEC 01 y checklist de assets.

## Reglas de oro

- El GDD manda en diseño; la spec manda en técnica; el [README del repo](../README.md) manda en convenciones de código.
- **El código en `main` manda sobre lo que la spec marca como «hecho».** Si divergen, el mismo PR corrige la spec o abre una issue que lo haga.
- Todo número de gameplay vive en `core/config` (nunca hardcodeado).
- Los niveles son graybox primero, art después (nunca al revés).
- Un asset que no cumple su prompt (dimensiones, nodos, presupuesto) se regenera antes de entrar a un nivel.
