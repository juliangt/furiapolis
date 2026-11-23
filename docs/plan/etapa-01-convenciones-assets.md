# ETAPA 01 — Convenciones de assets y registro

**Estado:** ✅ cerrada el 2026-11-22 · [PR #22](https://github.com/juliangt/furiapolis/pull/22), cierra la issue [#2](https://github.com/juliangt/furiapolis/issues/2) · **Tamaño:** S · **Depende de:** — · **Spec:** [02 §3, §5](../spec/02-requisitos-tecnicos.md), [blender/README](../blender/README.md)

## Objetivo

Dejar operativa la convención de assets del proyecto (naming, rutas, registry, verificación) para que todas las piezas Blender que lleguen después encajen sin decisiones ad-hoc.

## Alcance

**Incluye:** documento de convenciones operativas final, estructura de carpetas `public/models/{kit,chars,enemies,landmarks,props,game,boss}`, plantilla de entrada de `registry.ts` por categoría, checklist de verificación con `npm run assets:verify`.
**No incluye:** crear los assets (eso es E06 y los prompts individuales), ni tocar loaders.

## Tareas

- [x] Crear carpetas destino por categoría en `public/models/`.
- [x] Definir la tabla final de asset ids (75 assets) como checklist operativa → [`docs/blender/ASSET-IDS.md`](../blender/ASSET-IDS.md).
- [x] Ampliar `verify-assets.mjs` para reportar presupuesto de tris por clase (SPEC 02 §3).
- [x] Documentar en blender/README el flujo de exportación → Draco → registro → verificación.

## Entregables

- Carpetas y convención documentada + checklist de assets vigente.
- Verificador que valida estructura de registry y budgets.

## DoD

1. Un .glb de prueba colocado en `public/models/kit/` pasa `npm run assets:verify`.
2. La checklist de assets de blender/README refleja exactamente los ids normativos.
3. Typecheck/lint/build OK.

## Notas de ejecución

- Se ejecutó en 5 partes. `npm run assets:verify` es desde aquí el *gate* de SPEC 02 §3: carga cada `.glb`, aplica la clase normativa y las excepciones por asset, y cruza el registry con el disco.
- Los ids quedaron congelados 1:1 con la línea `Asset id` de cada prompt. Algunos cuerpos de issue usan ids abreviados que no coinciden (`prop.n1.rotating-track`, `enemy.rail-hound`, `enemy.turret`): en caso de duda manda `ASSET-IDS.md`.
- En E06 el verificador recibió soporte de Draco (antes no podía cargar los `.glb` comprimidos).
