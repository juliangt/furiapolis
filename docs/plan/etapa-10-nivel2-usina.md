# ETAPA 10 — Nivel 2: La Usina del Riachuelo

**Tamaño:** L · **Depende de:** E09 · **Spec:** [09 §N2](../spec/09-niveles.md)

## Objetivo

Nivel de la Usina con la mecánica nueva **Invertir Fase** en puzles de pistones y calderas, más el desbloqueo de la ranura 2.

## Alcance

**Incluye:** módulo `level-02` con shell HITO-03 (Usina) o graybox equivalente si el hito aún no existe, puzles PUZ-02-A..C (timer en C), peligros de vapor, estaciones, desbloqueo diegético de ranura 2, válvula #2 con Balanza.
**No incluye:** art pass definitivo si hito-03 no está listo (se planifica el hito en paralelo con el prompt HITO-03).

## Tareas

- [ ] Layout: sala de calderas vertical con recorrido de pistones al centro.
- [ ] `PUZ-02-A` escalada por pistones alternos (fase invertida) — el puzle-escuela de la mecánica.
- [ ] `PUZ-02-B` 4 calderas con medidores visibles y presión estabilizable.
- [ ] `PUZ-02-C` válvula maestra con timer 90 s legible (indicador mecánico en escena, no HUD abstracto).
- [ ] Chorros de vapor con daño (reusar volúmenes de E05).
- [ ] Desbloqueo de ranura 2 con mensaje diegético (rótulo del Molino).
- [ ] Válvula #2 + checkpoint st-n2-02.

## Entregables

- N2 completo jugable con mecánica de fase integrada en el vocabulario del jugador.

## DoD

1. PUZ-02-A..C resueltos por jugador de prueba sin ayuda.
2. El timer de PUZ-02-C se lee en escena y no estresa en exceso (playtest).
3. La ranura 2 se desbloquea y persiste en save.
4. 60 FPS; typecheck/lint/build OK.

## Riesgos

- Depender del hito-03 para el interior: el interior se compone con kit; el hito es la cáscara exterior/fondo y puede llegar después.
