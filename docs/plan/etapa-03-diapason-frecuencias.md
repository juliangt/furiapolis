# ETAPA 03 — Diapasón Cronométrico y sistema de frecuencias

**Estado:** ✅ cerrada el 2026-11-23 · [PR #24](https://github.com/juliangt/furiapolis/pull/24), cierra la issue [#4](https://github.com/juliangt/furiapolis/issues/4) · **Tamaño:** L · **Depende de:** E02 · **Spec:** [03](../spec/03-sistema-frecuencias-diapason.md), [12 §2](../spec/12-audio-procedural.md)

## Objetivo

El corazón del juego: capturar/inyectar/invertir/pulsar frecuencias entre emisores y receptores, con feedback visual y sonoro por banda.

## Alcance

**Incluye:** `core/systems/frequency.ts` (puro) + `toolStore` + targeting + las 4 operaciones + nodos emisor/receptor genéricos + feedback básico (colores banda, retícula con estados, tonos sintéticos mínimos) + bloqueo por «chillido» (evento, aunque el Vigía llegue en E09) + ranuras activas y desbloqueos.
**No incluye:** Visión Esquemática (E04), modelos finales del Diapasón (placeholder en mano), puzles de nivel.

## Tareas

- [x] `frequency.config.ts` + `core/systems/frequency.ts` (bandas, muestras, validaciones, casos borde §7).
- [x] `toolStore` (ranuras, activa, bloqueo con marca de tiempo).
- [x] Entidad `FrequencyNode` (emisor/receptor declarativo, datos desde config de nivel).
- [x] Targeting: cono angular desde el centro de cámara + estados de retícula (RF-101).
- [x] Absorber con canalización de 0.8 s cancelable.
- [x] Inyectar con validación por bandas + rechazo informativo.
- [x] Invertir (conmutación de fase) con feedback de ranura.
- [x] Pulso (radio, costo; los efectos concretos se conectan desde cada sistema).
- [x] Eventos del grupo tool/frequency (SPEC 02 §2.4).
- [x] Audio mínimo: motor `core/audio` v0 con síntesis por banda.
- [x] Suite de tests de la lógica pura.
- [x] Sala de pruebas (`?scene=frequency`) + HUD mínimo de ranuras.

## Entregables

- Sala de pruebas con 3 emisores y 4 receptores (compuerta baja, plataforma media, bobina alta, multibanda).
- HUD mínimo de ranuras (la versión con arte llega en E19).

## DoD

1. Los 4 modos cumplen RF-010…RF-019 en la sala de pruebas.
2. Lógica pura cubierta por tests (bandas, rechazo por banda, sobrescritura de ranura, `0 Hz`).
3. Las bandas se distinguen por color y por sonido.
4. Typecheck/lint/build OK.

## Notas de ejecución

- Se ejecutó en 9 partes más dos correcciones de revisión (nombres exactos de eventos; rueda del ratón para cambiar de ranura).
- **No hay selección de modo:** cada operación se dispara con su botón (decisión D-06). Inyectar nunca consume la muestra.
- **La puntería no comprueba línea de visión** y mide el alcance desde la cámara: ambas cosas se corrigen en E07b (RF-057).
- El bloqueo por chillido existe, pero `tickLock` no se llama y el flag `locked` del store no vuelve a `false` (E07b).
- No existe la acción de «descartar muestra» (E11, RF-058).
