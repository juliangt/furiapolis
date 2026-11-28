# ETAPA 12 — Nivel 4: El Palacio de las Aguas y los Tanques

**Estado:** ✅ cerrada — [#13](https://github.com/juliangt/furiapolis/issues/13) resuelta por el [PR #56](https://github.com/juliangt/furiapolis/pull/56) (estado verificado en el issue #145) · **Issue:** [#13](https://github.com/juliangt/furiapolis/issues/13) · **Tamaño:** M · **Depende de:** E11, E09 · **Spec:** [09 §N4](../spec/09-niveles.md)

## Objetivo

Puzles de presión y nivel de agua (mecánica nueva) dentro del laberinto funcional del Palacio, con la intro suave de Vigías y el primer nivel cuya guarnición depende de La Balanza.

## Alcance

**Incluye:** módulo `level-04` interior, sistema de agua por cámaras (nivel cinemático + flotación de plataformas), puzles PUZ-04-A..C, 2 Vigías introductorios, 1 Sabueso de riel interior, soporte para 0–1 Torreta según la Balanza, fachada/atrio con HITO-04 si está disponible, válvula #4.
**No incluye:** sigilo avanzado de sombras (E13), el comportamiento de la Torreta (E13), modelo final del Palacio completo (basta una cáscara).

## Tareas (una por parte, en orden)

- [x] Cámara sellada con nivel de agua animado (sube y baja por frecuencia de bombeo y fase) y plataformas flotantes sobre `KinematicCarrier`.

> **Notas de ejecución (parte 1, issue #13):** sistema de agua entregado como familia reutilizable.
> Matemática pura en `core/systems/waterLevel.ts` (`tickWaterLevel` con límite de tasa y clamp, `floatDeckCenterY`,
> constantes de vadeo `WADE_MAX_DEPTH_M` 0.5 m / `WADE_SPEED_SCALE` 0.6 + tests); escena en `scene/WaterChamber.tsx`
> (`WaterChamber` + `FloatingPlatform`: nivel animado por el efecto del receptor de bombeo — fase +1 llena, fase −1
> vacía, sin efecto = nivel —, plano de agua translúcido SIN simulación, y boyas cinemáticas rígidas que siguen el
> nivel con el contrato de transporte SPEC 13 §5: delta exacto por frame, sin deslizamiento). Tunelado: el nivel es
> rate-limitado (2 cm/frame a 1.2 m/s y 60 Hz) y el delta ofrecido al jugador IGUALA al del deck — verificado en
> `?scene=water` (sala dev, puentes `__pump`/`__waterChambers`). Defaults en `WATER_CONFIG` (`core/config/water.config.ts`).
> La REGLA del agua (vadeo ≤ 0.5 m al 60 %, depósitos profundos inaccesibles) es tarea 2 del plan: constantes ya
> definidas, integración en movimiento con esa parte.
> **Notas de ejecución (parte 2, issue #13):** regla del agua montada en el movimiento. Registro vivo de láminas
> vadeables `core/systems/wadeRegistry.ts` (cada `WaterChamber` registra su huella + getter de superficie al montar;
> el nivel sigue la parte de nivel/escena), sonda pura en `core/systems/waterLevel.ts` (`probeWadeDepth` mide
> inmersión desde los PIES dentro de la huella; `wadeSpeedScale` = 60 % solo sumergido) con tests. `Player.tsx`
> sondea el registro por frame (pies = centro de cápsula − semiesfera inferior), escala `speedMultiplier` y expone
> `playerRuntime.wading` (puente dev `__player()` en la sala `?scene=water`); el salto NO se restringe y el agua
> nunca daña (sin volúmenes de daño). Verificado en navegador: `wading` true con la lámina a +0.12 m sobre los
> pies, false al vaciar; consola limpia.
> **Notas de ejecución (parte 3, issue #13):** módulo `level-04` montado y unido a la campaña (manifest tras N3 →
> la Válvula #3 avanza a N4). Layout interior en graybox: enfilada atrio → galerías de columnas → sala de tanques
> (x 0..48, z −16..16, top 0.1), muros KIT-01 con dos dinteles ≥ 4 m (camino en S legible), laberinto de columnas
> foundry (bloqueadores de línea de vista del futuro PUZ-04-C), estaciones st-n4-01/02, carteles, kill volume SOLO
> global (el agua nunca daña — sin kill volumes de agua), decoración instanciada y landmarks dev. HITO-04
> (`landmark.palacio-aguas`) NO producido aún: placeholder documentado en `level-04.data.ts` (convención N2 parte 1).
> Sitio de PUZ-04-A reservado limpio (x 36..44, z −6..2). Manifest sin puzles (validador verde). Verificado en
 navegador: `?level=level-04` arranca, recorrido spawn → north-door → galleries → south-door → station →
> chamber-site estable, consola limpia.
> **Notas de ejecución (parte 4, issue #13):** PUZ-04-A montado en `scene/levels/level-04/Puzzle04A.tsx` (lógica) +
> datos en `level-04.data.ts` (`LEVEL_04_PUZZLE_A`/`LEVEL_04_CHAMBER_WALLS`/`LEVEL_04_WATER_MARKS`). UNA cámara sellada
> (`chamber.n4.puzle`, x 36..44 / z −6..2, fondo −2.9, llena 2.5) + UN receptor de bombeo (`rx.n4.bomba`, DENTRO del
> tanque — ambas direcciones operables desde el fondo; `em.n4.bomba` media 45 Hz junto a la entrada). Inyección media
> LLENA (fase +1), invertida VACÍA (RF-013), hold interino de 16 s (≫ los 4.5 s de llenado/vaciado a 1.2 m/s); el
> receptor JAMÁS queda pinned por el latch — la bomba es reutilizable (el agua es herramienta). DOS soluciones EN
> SERIE con latch RF-087: (1) `PUZ-04-A.subida` — llenar, flotar en `float.n4.puzle` hasta la repisa a 2.62 m
> (flush con la cubierta llena) y cruzar la puerta norte a la passarela (`tv.n4.subida`; escalera de 9 peldaños de
> 0.28 m baja a la sala, sin soft-lock); (2) `PUZ-04-A` — vaciar del todo: la boca sumergida del PASO INFERIOR
> (pared este, y −2.9..−1.0) queda seca → álacova con `tv.n4.paso`, que SOLO resuelve con el latch de subida (orden
> intencionado, legible en ambas direcciones). MARCAS DE AGUA diegéticas: líneas de moho en y 2.5 (cuba llena) y
> y −1.0 (corona de la boca). Kill volumes: SOLO el global — el agua nunca daña; caer 3 m por la ventana de entrada
> es seguro. Validador: fixture `level04` cierra sobre nodos/puzle/triggers/suelos partidos (`levelDataValidator`).
> `PUZ-04-A` añadido al manifest + unión `PuzzleId`. Puente dev `__pumpN4(1|-1|0)`/`__n4State()` + `__solvedPuzzles()`
> en LevelToolBridge. Verificado en navegador: llenado (cubierta sube con el jugador pegado, delta exacto), latch de
> subida, vaciado completo (−2.9), paso inferior → `PUZ-04-A` resuelto; recarga → flags restaurados del save
> (`furiapolis.save.v1`, RF-087); paso sin subida NO resuelve; consola limpia. Test de checkpoint ajustado: la
> decisión 3 de la Balanza ahora avanza LEGÍTIMAMENTE a N4 (st-n4-01); el caso sin objetivo sanable pasa a ser la
> decisión 4 desde un nivel desconocido.
- [x] Regla del agua: láminas de ≤ 0.5 m vadeables (velocidad al 60 %, sin daño); depósitos profundos inaccesibles.
- [x] `PUZ-04-A` cámara de nivel: flotar una plataforma para subir, vaciar para revelar un paso inferior.
- [x] `PUZ-04-B` cruce de 3 válvulas con fallo amable (alarma + reset parcial, sin muerte).

> **Notas de ejecución (parte 5, issue #13):** PUZ-04-B montado en
> `scene/levels/level-04/ValveCrossing.tsx` (escena) + datos en `level-04.data.ts`
> (`LEVEL_04_PUZZLE_B`) + regla PURA en `core/systems/valveSequence.ts` (con tests).
> Cruce hidráulico en la franja sur de la sala de tanques (x 32..47, z 9..15): TRES
> estaciones de válvula (`rx.n4.valvula.1..3`, media 45 Hz) numeradas 1→3 oeste→este
> bajo la tubería; el cruce ARRANCA con la placa-piso `tv.n4.cruce` (nada corre antes
> del compromiso del jugador, convención PUZ-02-C). Ventana GENEROSA de 30 s por paso
> en el reloj de juego (RF-137, pausa la congela); operación CORRECTA → acorde de paso
> y ventana fresca; la ÚLTIMA resuelve con latch RF-087 (`PUZ-04-B` en el manifest,
> persiste tras recargar). FALLO AMABLE (SPEC 09 §N4): estación EQUIVOCADA o TARDÍA →
> lámpara de alarma roja (parpadeo 3 s) + acorde disonante + RESET PARCIAL
> (`keepStepsOnFailure: 1` — el primer paso completado sobrevive; configurable) y los
> efectos pendientes se limpian (arranque fresco) — NUNCA muerte: sin ruta de daño ni
> `player:fell`. Progreso de la secuencia JAMÁS persiste (remount/muerte → idle).
> Legibilidad: lámpara ámbar parpadeante en la estación esperada, color de banda en las
> completadas, cartel diegético `level-04.sign.cruce`. Puentes dev `__n4Valve()`,
> `__n4ValveEngage()`, `__n4ValveOperate(id)` (misma escritura que la inyección
> aceptada). Fixture del validador ampliado (PUZ-04-B + 3 receptores →
> `valve-crossing` + trigger) y tests: fallo conserva la cabeza configurada, clamp
> bajo completado, ventana ≥ 20 s. Verificado en navegador: fallo equivocado → idle en
> nextIndex 0; mantener el paso 1 + fallo → nextIndex 1 conservado; re-engage no
> cuenta efectos rancios; solve → latch persistente tras recargar (RF-087); consola
> limpia.
- [x] `PUZ-04-C` sala de columnas con 2 Vigías, compuertas que cortan la línea de visión y columnas de vapor.

> **Notas de ejecución (parte 6, issue #13):** PUZ-04-C montado en
> `scene/levels/level-04/Puzzle04C.tsx` + datos en `level-04.data.ts`
> (`LEVEL_04_PUZZLE_C`, `LEVEL_04_WATCHER_ROUTES`, `LEVEL_04_OCCLUDERS`,
> `LEVEL_04_FOCI`). DOS Vigías INTRO en la sala de columnas (x 12..30) con el
> ajuste EN DATOS DE NIVEL: `WatcherRouteDef.patrolSpeedMps` (NUEVO campo
> opcional, validado finito > 0 en `levelDataValidator`) a 0.6 m/s = MITAD del
> global 1.2 — el jugador puede caminar más rápido que el barrido del cono;
> rutas en las carriles norte/sur con patas verticales SOLO en x 14/26 (limpias
> de columnas). `WatcherAutomaton` consume el override en patrulla y búsqueda
> (el global sigue siendo el default). Vapor: DOS columnas en el corredor
> central (`rx.n4.vapor.1/2`, media): inyectar SUELTA el vapor 10 s — el cuerpo
> kinematic del penacho (collider SENSOR: el jugador lo atraviesa) se REGISTRA
> como oclusor dinámico `DetectionOccluderDef dynamic:true` EXACTAMENTE mientras
> está activo (`core/systems/detectionOccluders`), así que el MISMO volumen que
> se ve corta los rayos de detección — verificado en navegador con la
> telemetría: cono sobre el jugador + vapor ON → `lineOfSight` false; vapor
> OFF → true (iluminación activa, `illuminated` true; condición 3 con
> `LEVEL_04_FOCI`, sala entera como pool — la sombra llega en N5). COMPUERTAS:
> dos medios-portones ESTÁTICOS en las dos puertas de las galerías
> (`gate.n4.atrio`/`gate.n4.tanques`, occlude-by-default) que cortan las
> diagonales de visión entre salas. «RELOJ» (zonas seguras visibles, SPEC 09
> §N4): dos relojes de piso en el corredor cuyo puntero SIGE el yaw VIVO del
> Vigía enlazado desde el registro `watcherCones` (RF-065: el MISMO dato que
> dibuja Visión) — ámbar en patrulla, rojo en alerta/persecución. SOLVE de
> travesía (convención PUZ-03-C: sin receptor): el trigger de salida este
> `tv.n4.cruza` latches `PUZ-04-C` (RF-087, persiste tras recargar —
> verificado en localStorage). Manifest `PUZ-04-C` añadido; fixture del
> validador ampliado (rutas + tests: tuning intro < 1.2, compuertas estáticas
> ≥ 2.5 m de alto, reloj por Vigía, receptor de vapor → mecanismo
> `steam-column`; PUZ-04-C fuera de `puzzles` del fixture por ser de
> travesía). Puentes dev `__n4C()` / `__n4Steam(0|1)`. Verificado en navegador
> (bajo throttling fuerte de rAF del entorno, el reloj de juego avanza en
> ráfagas — comportamiento correcto): patrullas lentas en bucle, LOS abierta
> delante del cono sin vapor, cortada con el vapor en medio, latch resuelto
> por el trigger y persistente; consola limpia.
- [x] Sabueso de riel interior (consolida `0 Hz`).

> **Notas de ejecución (parte 7, issue #13):** Sabueso INTERIOR montado con la
> entidad existente (`entities/RailHound`, FSM pura ya testeada): riel de
> servicio graybox por la pared SUR de la sala de tanques (z 15.3, x 32..47 —
> fuera de las estaciones de válvula (z 12) y de la cámara de PUZ-04-A),
> vaivén a 8 m/s (SPEC 07 §2). CONSOLIDA `0 Hz` SIN aguja:
> `RailHoundDef.divertedWaypoints`/`switchReceiverId` pasan a OPCIONALES (la
> vía muerta fue la lección de N3; aquí el único tratamiento es el freno) —
> la entidad guarda sin bifurcar cuando no hay switch. Tratamiento: `em.n4.
> nulo` (0 Hz, RF-017, bands []) junto al cruce del riel → `rx.n4.freno`
> (acepta SOLO 0 Hz) ARMA la sección de freno x 33.5..37 — justo en el acceso
> a la estación 1: armar y esperar al paso, 12 s de parada + reanudación a
> 2 m/s abren la ventana para trabajar la lane oeste. Contacto = descarga 30
> (1 s cd); línea frontal de 30 m + sirena = aviso justo. `Level04` monta
> AHORA `DamageVolumeCoordinator` (faltaba en N4: el drenaje del cono de los
> Vigías y la descarga del Sabueso comparten el único coordinador de armonía).
> Cartel diegético `level-04.sign.riel`; mecanismo `brake-section` en el mapa
> §12.3; fixture del validador ampliado (0 Hz-only, sin switch, carril dentro
> de la sala y separado de estaciones/cámara). Verificado en navegador
> (pestaña nueva): Sabueso montado y patrullando el carril (telemetría
> `__hounds['hound.n4.1']`: vaivén x 43→39 a z 15.3, sin desvío), Vigías y
> puentes intactos, consola limpia.
- [x] Guarnición según la Balanza: Vigías ×2 base, con el redondeo de SPEC 07 §6. **Torreta:** colocar solo su soporte; el comportamiento llega en E13 (evita construir dos veces).

> **Notas de ejecución (parte 8, issue #13):** guarnición montada en
> `scene/levels/level-04/Garrison04.tsx` (consumidor de La Balanza): los DOS
> Vigías de las galerías (parte 6) pasan a montarse a través de la guarnición —
> decisión 3 (Válvula #3) redondea `watcher-patrols` según SPEC 07 §6: cristal
> ×0.75 → floor = 1 Vigía; hierro ×1.25 → ceil = 3, acotado a los 2 que N4
> define; neutro = 2. Regla pura en `core/systems/garrison.ts`
> (`garrisonWatcherCount`/`garrisonTurretCount`, con tests — ayuda en core
> para reutilizar en N5+). Torreta: SOPORTE SOLO — `LEVEL_04_TURRET_MOUNTS`
> (1 pieza de datos: pedestal + placeholder inerte sin collider en la esquina
> NE de la sala de tanques, mirando el cruce de válvulas); cristal/neutro = 0
> mounts, hierro = 1; el COMPORTAMIENTO llega en E13 (no se construye dos
> veces). El Sabueso NO se rige por la Balanza (pie de riel de la parte 7).
> Fixture del validador sin cambios de contrato (los mounts son datos de
> escena). Verificado en navegador: decisiones vacías (neutro) → 2 Vigías +
> 0 torretas montadas, Sabueso intacto; consola limpia. La variante hierro
> queda cubierta por los tests unitarios del redondeo.
- [x] Tanques de hierro fundido y ornamento cerámicos (props `prop.n4.iron-tank`, `prop.n4.pressure-chamber`, `prop.n4.hydraulic-panel`).

> **Notas de ejecución (parte 10, issue #13 — tarea PROP-N4-01..03):** los tres
> assets PRODUCIDOS EN LA ETAPA (misma convención que E10 con PROP-N2-01..04;
> la nota de aplazamiento al art pass queda reemplazada por esta). Scripts
> Blender (`scripts/blender/prop10_n4_iron_tank.py` / `prop11_n4_pressure_
> chamber.py` / `prop12_n4_hydraulic_panel.py`), export GLB Draco 7:
> `prop.n4.iron-tank` 3.780 tris / 179 KB (presupuesto prompt 8k) ·
> `prop.n4.pressure-chamber` 1.880 tris / 102 KB (12k) ·
> `prop.n4.hydraulic-panel` 2.072 tris / 74 KB (6k). Registro con colliders
> E07c (tanque: sólido conservativo 'fit'; cámara: 'none' — la colisión sigue
> en los CuboidColliders del puzle; panel: sólido conservativo 'fit') +
> overrides de presupuesto en `scripts/verify-assets.mjs`; filas de
> ASSET-IDS.md a «registered». COLOCACIÓN: tanques ×3 (uno apilado) contra los
> flancos norte/este de la sala de tanques (`LEVEL_04_KIT`); el panel hidráulico
> viste las 3 estaciones de PUZ-04-B en `ValveCrossing.tsx` (grupo rotado −π/2
> hacia el oeste — receptores, lámpara y bucle de run INTACTOS); el
> `prop.n4.pressure-chamber` REEMPLAZA el graybox de `ChamberShell` como
> INTERCAMBIO VISUAL: reconstruye las mismas cajas de `LEVEL_04_CHAMBER_WALLS`
> caja a caja (origen en (40, −3, −2)), colisión/agua/raycasts idénticos.
> DESVIACIONES del prompt (documentadas en los docstrings de los scripts):
> (1) la cámara sellada es CUADRADA en vez del cilindro Ø8 — la colisión
> cuadrada del puzle manda y el visual se le ajusta; sin campana/columnas
> interiores/compuertas (las aberturas talladas SON las compuertas del puzle y
> la cubierta flota por la puerta norte); conserva espejos, anillos de
> refuerzo, remaches exteriores y válvulas de bombeo con manómetros +
> empties `WaterPlaneNode`/`FloatNode`/`PumpValve_01/02`; (2) las tapas
> esféricas del tanque son cúpulas cónicas suavizadas para que la base quede
> en z 0; (3) remaches hexagonales low-poly. Extra del pase: el proxy
> 'contains' de `prop.n1.substation` no contenía la bbox real (el GLB en
> disco era un stub de 28 tris — los grupos nunca se parentaban al root en
> `prop03_substation.py`); export regenerado + proxy de profundidad corregida,
> visible ahora porque `verify-assets.mjs` resuelve registry ids por
> normalización (puntos/guiones). Preload de N4 ampliado
> (`LEVEL_04_MECHANISM_ASSETS`). Verificado en navegador: props en anclas,
> PUZ-04-A resoluble en ambos sentidos (llenado con delta exacto + vaciado y
> paso inferior), fixture del validador sin cambios, consola limpia;
> `assets:verify` 46 assets / 0 errores.
- [x] Válvula #4 + estaciones st-n4-01/02 + validador de datos de nivel.

> **Notas de ejecución (parte 9, issue #13):** VÁLVULA #4 montada — consola
> `BalanceValve` (componente compartido N1..N3) en el extremo ESTE de la sala
> de tanques (`LEVEL_04_BALANCE_VALVE`: decisionIndex 3 = decisión 4 de 8,
> frente al jugador que llega desde el oeste), ARMADA por el latch final de
> la sala (`armOnPuzzle: 'PUZ-04-B'` — C y A son geográficamente anteriores:
> galerías / cámara). Cartel diegético `level-04.sign.salida` + landmarks
> `crossing`/`exit-valve` (recorrido documentado completo spawn → válvula).
> Estaciones st-n4-01/02 ya montadas desde la parte 2 (atrio/sala de tanques)
> — el fixture del validador cubre el nivel COMPLETO: puzles A/B/C,
> receptores (bomba, 3 válvulas, 2 vapores, freno 0 Hz), mecanismos,
> triggers, rutas de Vigías (tuning intro), hound sin switch, compuertas y
> consola de salida (decisionIndex + armOnPuzzle ∈ manifest — test nuevo).
> Verificado en navegador: consola montada y armada tras latch PUZ-04-B
> (`__devSolvePuzzle` + `__tp(46,6)`), overlay compartido N1..N3 sin errores,
> consola limpia. (La nota de aplazamiento de la tarea de PROPS que cerraba
> esta parte quedó REEMPLAZADA por las notas de ejecución de la parte 10 —
> los tres assets se produjeron en la etapa.)

## Entregables

- N4 con agua jugable (nivel, flotación; el agua no daña: es herramienta).

## DoD

1. Nivel de agua y flotación estables (sin túneles de colisión al subir o bajar).
2. PUZ-04-A..C según spec; el fallo de B es legible y no frustrante.
3. Vigías introductorios justos (patrullas lentas, zonas seguras visibles).
4. 60 FPS; `npm run typecheck && npm run lint && npm run test && npm run build` y `assets:verify` en verde; documentación actualizada.

## Riesgos

- **Flotación:** mantenerla simple (plataforma cinemática bajo el jugador, sin natación).
- **El jugador dentro de una cámara que se llena:** o la geometría lo impide (rejas con colisión) o la lámina es vadeable; nunca dejar una cámara inundable accesible sin probar los tres casos.
