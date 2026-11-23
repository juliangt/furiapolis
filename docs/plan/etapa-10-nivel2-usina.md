# ETAPA 10 — Nivel 2: La Usina del Riachuelo

**Estado:** por empezar · **Issue:** [#11](https://github.com/juliangt/furiapolis/issues/11) · **Tamaño:** L · **Depende de:** E07c, E09b, E08 (se ejecuta a continuación de E09 por orden de trabajo: N2 no tiene enemigos) · **Spec:** [09 §N2](../spec/09-niveles.md), [13](../spec/13-fisica-plataformas-peligros.md)

## Objetivo

Nivel de la Usina con la mecánica nueva **Invertir Fase** en puzles de pistones y calderas, más la entrega de la ranura 2.

## Alcance

**Incluye:** módulo `level-02` con shell HITO-03 (Usina) o graybox equivalente si el hito aún no existe, puzles PUZ-02-A..C (timer en C), peligros de vapor intermitente, estaciones, beats narrativos, interludio de ranura 2, válvula #2 con Balanza.
**No incluye:** art pass definitivo si HITO-03 no está listo (se planifica el hito en paralelo con su prompt).

## Tareas (una por parte, en orden)

- [ ] Layout: sala de calderas vertical con recorrido de pistones al centro. Primer nivel con desnivel: escalones ≤ 0.35 m o plataformas.
- [ ] `PUZ-02-A` escalada por pistones alternos con fase invertida — el puzle-escuela de la mecánica — sobre los transportadores verticales de E07c.
- [ ] `PUZ-02-B` 4 calderas con medidores visibles y presión estabilizable.
- [ ] `PUZ-02-C` válvula maestra con timer de 90 s legible (indicador mecánico en escena, no HUD abstracto).
- [ ] Chorros de vapor con daño e intermitentes (volúmenes con ciclo de E07c).
- [ ] Beats narrativos de N2 con el sistema de E09b.
- [ ] Assets: PROP-N2-01…04 (`prop.n2.*`) y `game.lift-platform` (GAME-06).
- [ ] Interludio de mejora de ranura 2 tras la Válvula #2 (escena genérica de E09b).
- [ ] Válvula #2 + checkpoint st-n2-02.
- [ ] Validador de datos de nivel en verde.

## Entregables

- N2 completo jugable con la mecánica de fase integrada en el vocabulario del jugador.

## DoD

1. PUZ-02-A..C resueltos por jugador de prueba sin ayuda.
2. El timer de PUZ-02-C se lee en escena y no estresa en exceso (playtest).
3. La ranura 2 se entrega en el interludio y persiste en el save.
4. 60 FPS; `npm run typecheck && npm run lint && npm run test && npm run build` y `assets:verify` en verde; documentación actualizada.

## Riesgos

- **Depender del hito-03 para el interior:** el interior se compone con kit; el hito es la cáscara exterior/fondo y puede llegar después.
- **Caídas en el ascenso vertical:** no hay daño de caída; una caída solo devuelve al jugador al pie del puzle. Colocar la estación para que repetir cueste ≤ 60 s.
