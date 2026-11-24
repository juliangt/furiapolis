# ETAPA 10 — Nivel 2: La Usina del Riachuelo

**Estado:** por empezar · **Issue:** [#11](https://github.com/juliangt/furiapolis/issues/11) · **Tamaño:** L · **Depende de:** E07c, E09b, E08 (se ejecuta a continuación de E09 por orden de trabajo: N2 no tiene enemigos) · **Spec:** [09 §N2](../spec/09-niveles.md), [13](../spec/13-fisica-plataformas-peligros.md)

## Objetivo

Nivel de la Usina con la mecánica nueva **Invertir Fase** en puzles de pistones y calderas, más la entrega de la ranura 2.

## Alcance

**Incluye:** módulo `level-02` con shell HITO-03 (Usina) o graybox equivalente si el hito aún no existe, puzles PUZ-02-A..C (timer en C), peligros de vapor intermitente, estaciones, beats narrativos, interludio de ranura 2, válvula #2 con Balanza.
**No incluye:** art pass definitivo si HITO-03 no está listo (se planifica el hito en paralelo con su prompt).

## Tareas (una por parte, en orden)

- [x] Layout: sala de calderas vertical con recorrido de pistones al centro. Primer nivel con desnivel: escalones ≤ 0.35 m o plataformas.
  - **Hecho (E10 parte 1):** módulo `scene/levels/level-02/` (`level-02.data.ts` + `Level02.tsx`) + entrada en el manifiesto (`getNextLevelId('level-01') → 'level-02'`; la campaña avanza tras la Válvula #1). Sala de calderas en x 200..236 / z −12..12 con foso central de canales (x 210..226, z −6..6, suelo a −7 sobre kill volume `kv.n2.canal`; caer = respawn en checkpoint, nunca Stability). Ruta: espiral antihoraria en 4 tramos KIT-18 (peldaños de 0.25 m < autostep 0.35) — A sur y 1.6 → B SO y 3.1 → C oeste y 4.6 → D norte y 6.1 → puente → plataforma CIMERA central (x 215..221, z −3..3, y 6.1) con `st-n2-02`. Verificada en navegador con `?level=level-02` (puente dev nuevo en `main.tsx`): raycast de superficies exactas en cada tramo, kill volume del canal disparado y respawn en el checkpoint; N1 intacto. SIN puzles aún (partes 2-4; `puzzleIds` vacío en el manifiesto hasta entonces). HITO-03 (`landmark.usina`) no producido: interior compuesto con kit + tarjeta de siluetas documentada (`BoilerSilhouettes`) para el art pass. Validador RF-139 en verde para level-02 (tests en `levelDataValidator.test.ts`).
- [x] `PUZ-02-A` escalada por pistones alternos con fase invertida — el puzle-escuela de la mecánica — sobre los transportadores verticales de E07c.
  - **Hecho (E10 parte 2):** `scene/levels/level-02/PistonClimb.tsx` sobre dos `KinematicCarrier` verticales (`carrier.n2.piston-1/2`, eje y, datos en `LEVEL_02_PISTONS`): pistón 1 x 211.6 / pistón 2 x 214, ambos en z 0 dentro del foso; recorrido 1 (top 1.0 ↔ 3.55, mano a mano con el 2) y recorrido 2 (3.55 ↔ 6.1, flush con la plataforma cimera). Ambos montan aparcados (`active={false}`) en su extremo de reposo; la capa de puzle lee el efecto de `rx.n2.pistones` cada frame: inyección NORMAL (dirección +1) abre el pistón 1; inyección INVERTIDA (Q antes de inyectar → RF-013 niega la dirección) abre ambos y marca `PUZ-02-A` resuelto. Sin invertir es imposible llegar a la cima (pistón 1 topa en 3.55, 2.55 m por debajo de la plataforma; empezar invirtiendo deja el pistón 1 en bajo con el 2 fuera de alcance vertical) y los errores de fase se autocorrigen (el receptor se libera tras cada inyección aceptada). Audio mecánico de procedencia (SPEC 12, ToneSpec sin catálogo): tick de llegada en cada extremo (subida/bajada) + embrague al abrir compuerta — el ritmo se lee y oye ANTES de la primera inyección. RF-087: caída con puzle sin resolver → remount en extremos de reposo + receptor limpio (epoca de reset); resuelto → ignora resets y al recargar restaura ambas compuertas abiertas. Señal diegética `level-02.sign.pistones` con glifo de Invertir (RF-109). Verificado en navegador (`?level=level-02` + puentes dev): geometría exacta por raycast (tops 1.0 / 3.55 / 6.1), ciclo visible del pistón 1 con fase normal, reset por caída sin corromper estado, resolución con fase invertida (`puzzlesSolved`), persistencia tras recargar con ambas compuertas abiertas; consola limpia. Validador RF-139 en verde con nodos + carriers + `PUZ-02-A` en el manifiesto.
- [x] `PUZ-02-B` 4 calderas con medidores visibles y presión estabilizable.
  - **Hecho (E10 parte 3):** `scene/levels/level-02/BoilerPressure.tsx` sobre `LEVEL_02_BOILERS`; modelo puro en `core/systems/pressure.ts` (+ tests). 4 calderas repartidas por la espiral (suelo SE → A 1.6 → B 3.1 → D 6.1), cada una con receptor media (`rx.n2.caldera-1..4`) y medidor mecánico en escena (aguja ↔ presión, arco de franja estable 0.45..0.65, lámpara, respiro de vapor si sobrepresión — nunca HUD). Normal +0.2, invertida (RF-013) −0.2, fuga 0.004 u/s hacia ambiente: solo se resuelve con las 4 en franja SIMULTÁNEAMENTE (latch `PUZ-02-B` inmediato, fijadas a 0.55). Presiones iniciales 0.2/0.8/0.35/0.0 → mezcla de fases distinta por caldera. Repetidor `em.n2.calderas` en el tramo B (§12.7) y cartel `level-02.sign.presion` con glifo de Invertir. **Gating (decisión):** los receptores solo son inyectables desde su tramo de la espiral, así que la espiral ES la ruta del puzle; la cima no se re-gatea (PUZ-02-A ya filtra la subida) y PUZ-02-C consumirá el latch de PUZ-02-B como compuerta de la válvula maestra. RF-087: caída sin resolver → presiones iniciales; resuelto → persiste fijado. Verificado en navegador (`?level=level-02` + puentes dev): agujas mueven con cada inyección, venteo visible sobre 0.65, resolución exige las 4 a la vez, recarga restaura medidores fijados; consola limpia. Validador RF-139 en verde con `PUZ-02-B` + 4 receptores en el manifiesto.
- [x] `PUZ-02-C` válvula maestra con timer de 90 s legible (indicador mecánico en escena, no HUD abstracto).
  - **Hecho (E10 parte 4):** `scene/levels/level-02/MasterValve.tsx` sobre `LEVEL_02_VALVE`; modelo puro en `core/systems/timer.ts` (+ tests) y máquina de estado en `masterValveRuntime.ts` (+ tests). Flujo: el latch de PUZ-02-B arma la válvula; pisar la placa `tv.n2.valvula` (banda oeste, junto al panel `em.n2.pistones` — muestra media fresca donde empieza el ciclo) arranca los 90 s SOLO cuando el jugador decide (inicio justo); subir e inyectar media en `rx.n2.valvula` (sobre la válvula, borde norte de la cimera) desarma y latching `PUZ-02-C`. Receptor busy-bloqueado (§7 case 2) mientras no hay ciclo: imposible resolver antes de engage. Timer NUNCA HUD: volante regulador en la cara sur del cuerpo que se frena según el tiempo restante + lámpara que parpadea más rápido al agotarse (1.5→5 Hz), legible desde la subida/espiral; mutaciones solo por refs (regla 1). Expiración → alarma (audio + lámpara) + reset a checkpoint vía `player:fell` (mismo canal de kill volumes; check fuera del guard de tick para expiraciones entre frames); placa re-armada, sin soft-lock. El estado del ciclo NUNCA persiste (recarga/muerte → idle); el latch resuelto sí (RF-087). Balanza: `timer-window` escala la duración al engage (cristal ×0.9 → 81 s) — documentado en SPEC 05 §4.2. Verificado en navegador (`?level=level-02` + puentes dev): gate armado por latch, ciclo de 90 s drena con el reloj de juego (pausa lo congela), inyección desarma y persiste tras recargar (medio-ciclo no), expiración natural y forzada → alarma + reset + reintentable, escala cristal 81 s medida; consola limpia. Validador RF-139 en verde con `PUZ-02-C` + `rx.n2.valvula`.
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
