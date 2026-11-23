# ETAPA 05 — Estabilidad Armónica, Calibración y guardado

**Estado:** ✅ cerrada el 2026-11-23 · [PR #26](https://github.com/juliangt/furiapolis/pull/26), cierra la issue [#6](https://github.com/juliangt/furiapolis/issues/6) · **Tamaño:** M · **Depende de:** E03 · **Spec:** [05](../spec/05-estabilidad-progreso.md)

## Objetivo

Sistema de «salud» sin barra (feedback audiovisual), Estaciones de Calibración como checkpoints, guardado versionado en localStorage y lógica pura de La Balanza (la interfaz de Balanza llega en E08).

## Alcance

**Incluye:** `core/systems/harmony.ts` + `harmonyStore` + fuentes de daño (vapor, zona desincronizada, descarga, haz provisional) + curvas de feedback (aberración, viñeta, latido) + Estación de Calibración funcional + esquema de guardado v1 + `balance.ts` y matriz de efectos + eventos.
**No incluye:** pantalla de Balanza (E08), daño real de enemigos (E09+), pantalla de Desincronización final (E19).

## Tareas

- [x] `harmony.config.ts` + sistema puro con tasas y umbrales.
- [x] Volúmenes de daño reutilizables (vapor, zona desincronizada) como entidades de escena.
- [x] Curvas de feedback conectadas a PostFX (aberración) + viñeta + latido.
- [x] Entidad `CalibrationStation` (interacción E, animación 2 s, restore + checkpoint).
- [x] Guardado: schema v1, escritura atómica, carga en arranque, manejo de versión corrupta.
- [x] `balance.ts` puro (decisiones, cómputo de final, matriz de efectos) + eventos.
- [x] Respawn coherente (estado de puzles, enemigos provisionales re-inicializados).

## Entregables

- Sala de pruebas con estación, vapor, zona desincronizada y muerte/respawn completos; save que sobrevive a recarga.

## DoD

1. RF-030…RF-036 verificados.
2. Save/load ida y vuelta correcto (manual + caso corrupto).
3. Curvas de feedback reversibles y legibles.
4. Typecheck/lint/build OK.

## Notas de ejecución

- Se ejecutó en 7 partes más dos correcciones (validación estricta del guardado; puente de verificación `__teleport`).
- Los nombres de eventos difieren de la spec v1.0 (`harmony:desynced`, `calibration:*`, `checkpoint:requested`, `balance:decision-confirmed`): SPEC 02 v1.1 recoge los reales.
- **Regla de muerte tal como quedó** (D-09): los puzles resueltos y los latches se conservan; las ranuras vuelven al contenido del *checkpoint*; caer no restaura la Estabilidad; la desincronización sí.
- **Sin implementar de esta etapa:** las sombras alargadas ligadas a la Estabilidad (E08). El ajuste «reducir aberración» existe pero no se persiste (E19, RF-106).
- **Por vigilar en E08:** confirmar la Balanza pide un checkpoint con `stationId: null`, lo que pisaría el checkpoint anterior en el guardado.
- La Estación responde a `E` por radio (2.5 m), sin *prompt* ni cono (E07b), y no tiene collider (E07c).
