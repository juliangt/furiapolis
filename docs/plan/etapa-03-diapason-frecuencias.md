# ETAPA 03 — Diapasón Cronométrico y sistema de frecuencias

**Tamaño:** L · **Depende de:** E02 · **Spec:** [03](../spec/03-sistema-frecuencias-diapason.md), [12 §2](../spec/12-audio-procedural.md)

## Objetivo

El corazón del juego: capturar/inyectar/invertir/pulsar frecuencias entre emisores y receptores, con feedback visual y sonoro por banda.

## Alcance

**Incluye:** `core/systems/frequency.ts` (puro) + `toolStore` + targeting + los 4 modos + nodos emisor/receptor genéricos + feedback básico (colores banda, retícula con estados, tonos sintéticos mínimos) + bloqueo por "chillido" (evento, aunque el Vigía llegue en E09) + ranuras activas y desbloqueos.
**No incluye:** Visión Esquemática (E04), modelos finales del Diapasón (placeholder en mano), puzles de nivel.

## Tareas

- [ ] `frequency.config.ts` + `core/systems/frequency.ts` (bandas, muestras, validaciones, casos borde §7).
- [ ] `toolStore` (ranuras, activa, modo, bloqueo con timestamp).
- [ ] Componente `FrequencyNode` (emisor/receptor declarativo, datos desde config de nivel).
- [ ] Targeting: raycast con tolerancia angular + estados de retícula (RF-101).
- [ ] Modo Absorber con canalización 0.8 s cancelable.
- [ ] Modo Inyectar con validación por bandas + rechazo informativo.
- [ ] Modo Invertir (toggle de fase) con feedback de ranura.
- [ ] Modo Pulso (radio, costo, parálisis/disipación como eventos; los efectos concretos por sistema se conectan aquí).
- [ ] Eventos del GameEventMap del grupo tool/frequency (SPEC 02 §2.3).
- [ ] Audio mínimo: síntesis por banda según SPEC 12 §2 (motor `core/audio` v0 con bus Mecánica).
- [ ] Suite de tests unitarios de la lógica pura (bandas, rechazos, casos borde).

## Entregables

- Sala de pruebas con 3 emisores (uno por banda) y 3 receptores (compuerta baja, plataforma media, bobina alta) jugables.
- HUD mínimo de ranuras (versión funcional, el art llega en E19).

## DoD

1. Los 4 modos cumplen sus criterios RF-010…RF-019 en la sala de pruebas.
2. Lógica pura cubierta por tests (bandas, rechazo por banda, sobrescritura de ranura, 0 Hz).
3. Las bandas se distinguen por color y por sonido.
4. Typecheck/lint/build OK.

## Riesgos

- Costo de partículas/hilos de absorción: usar materiales baratos (no sistemas de partículas pesados) y budget de 2 ms.
