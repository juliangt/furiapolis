# ETAPA 01 — Convenciones de assets y registro

**Tamaño:** S · **Depende de:** — · **Spec:** [02 §3, §5](../spec/02-requisitos-tecnicos.md), [blender/README](../blender/README.md)

## Objetivo

Dejar operativa la convención de assets del proyecto (naming, rutas, registry, verificación) para que todas las piezas Blender que lleguen después encajen sin decisiones ad-hoc.

## Alcance

**Incluye:** documento de convenciones operativas final (ya esbozado en blender/README), estructura de carpetas `public/models/{kit,chars,enemies,landmarks,props,game,boss}`, plantilla de entrada de `registry.ts` por categoría, checklist de verificación con `npm run assets:verify`.
**No incluye:** crear los assets (eso es E06 y los prompts individuales), ni tocar loaders.

## Tareas

- [ ] Crear carpetas destino por categoría en `public/models/`.
- [ ] Definir la tabla final de asset ids (75 assets listados en blender/README) como checklist operativa.
- [ ] Ampliar `verify-assets.mjs` (si hace falta) para reportar presupuesto de tris por clase (normativa SPEC 02 §3).
- [ ] Documentar en blender/README el flujo de exportación→Draco→registro→verificación.

## Entregables

- Carpetas y convención documentada + checklist de assets vigente.
- Verificador que valida estructura de registry y budgets.

## DoD

1. Un .glb de prueba colocado en `public/models/kit/` pasa `npm run assets:verify`.
2. La checklist de assets de blender/README refleja exactamente los ids normativos.
3. Typecheck/lint/build OK.

## Riesgos

- Nombres de ids que cambian después: mitigar congelando la tabla de ids en esta etapa (cambios futuros = decisión explícita).
