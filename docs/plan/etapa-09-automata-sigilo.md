# ETAPA 09 — Autómata Vigía y sigilo v1

**Estado:** por empezar · **Issue:** [#10](https://github.com/juliangt/furiapolis/issues/10) · **Tamaño:** L · **Depende de:** E08 · **Spec:** [07](../spec/07-enemigos.md), [04](../spec/04-vision-esquematica.md)

## Objetivo

Primer enemigo completo —Autómata Vigía con FSM, detección real, chillido que bloquea el Diapasón y cono visible en Visión Esquemática— y, antes que nada, **fijar el modelo de detección del sigilo** (D-17), del que dependen N4 y N5.

## Alcance

**Incluye:** validación del modelo de detección; modelo `enemy.watcher` (ENM-01) riggeado con animaciones; FSM completa; cono sincronizado con Visión; `tool:locked` real; retro-posición tras respawn; spawn y configuración por nivel; sala de sigilo de pruebas.
**No incluye:** niveles definitivos con sigilo (E12, E13), Torretas, Sabuesos y reflectores girables (E13).

## Tareas (una por parte, en orden)

- [x] **Modelo de detección (D-17).** Prototipar en la sala de pruebas las tres condiciones —cono, línea de visión y **Kael iluminado por algún foco de la zona**— y validar la decisión; reflejar el resultado en SPEC 07. *(E09 part 0 — done, see notes below.)*
- [x] **Asset `enemy.watcher`** (ENM-01): modelo, rig y animaciones `idle`, `patrol`, `alert`, `shriek`, `stunned`, `recover`; registro y `assets:verify`. *(E09 part 1 — done, see notes below.)*
- [x] **FSM.** `enemies.config.ts` y tabla de transiciones pura en `core` (con tests); entidad sobre `BaseActor` con cuerpo cinemático; waypoints y parámetros desde los datos de nivel. *(E09 part 2 — done, see notes below.)*
- [x] **Detección.** Cono de 60° × 20 m, *raycast* de línea de visión, prueba de iluminación contra los focos activos; histéresis de 0.3 s antes de confirmar. *(E09 part 3 — done, see notes below.)*
- [ ] **Chillido.** `tool:locked` durante 5 s con el reloj de juego, alerta en cadena a 15 m y sting provisional.
- [ ] **Daño, aturdimiento y reset.** 15/s mientras el cono mantiene al jugador en alerta o persecución; Pulso → `stunned` 5 s; todos los Vigías vuelven a patrulla en el respawn (desde `HarmonyDeathSystem`).
- [ ] **Cono en Visión.** Misma data de detección a través de `RevealCone`; color según estado; nueva capa revelada con el volumen de luz de los focos de prueba.
- [ ] **Sala de sigilo.** Oclusores maniobrables (compuertas), focos, rutas de patrulla; 60 FPS con 4 Vigías.

## Entregables

- Vigía completo y sala de sigilo que demuestra que los corredores de sombra funcionan.

## DoD

1. RF-060, RF-061, RF-065 y RF-066 verificados; RF-008 completa su criterio (el bloqueo expira a los 5 s).
2. Esquivable por diseño: ocultarse tras geometría o quedar en sombra evita la detección; estar iluminado dentro del cono la provoca.
3. El bloqueo del Diapasón es perceptible y justo (feedback doble).
4. 60 FPS con 4 Vigías simultáneos.
5. `npm run typecheck && npm run lint && npm run test && npm run build` y `assets:verify` en verde; documentación actualizada.

## Riesgos

- **Falsas detecciones y parpadeos:** probar los bordes del cono; la histéresis de 0.3 s es obligatoria.
- **Modelo de iluminación:** si el prototipo de D-17 no convence, la alternativa es la detección puramente geométrica; en ese caso N5 necesita rediseñar sus puzles de sombra antes de E13.

## Notas de producción

### Part 0 — Modelo de detección (D-17) · issue #10

**Veredicto: el modelo de tres condiciones de SPEC 07 §0.1 queda VALIDADO; se descarta la alternativa puramente geométrica.** N5 mantiene sus puzles de sombra diseñados.

- Implementación pura en `src/core/systems/detection.ts` (inyección de *raycast* como callback; core sin dependencias de Rapier/escena): `isInsideCone` (condición 1), `hasLineOfSight` (2), `isIlluminated` (3), `evaluateDetection` (AND perezoso: sin cono no se lanzan *raycasts* — el cono actúa de filtro barato) y `stepDetectionHysteresis` (acumulador de 0.3 s con reset al primer frame sin condiciones). Parámetros en `core/config/enemies.config.ts` (`WATCHER_DETECTION_CONFIG`: cono 60° × 20 m, altura de ojo 2.2, histéresis 0.3 s; contrato `LightFocusParams` para los focos de zona). 20 tests unitarios.
- Sala prototipo dev-only `?scene=stealth` (`src/scene/sandbox/StealthProtoScene.tsx`, mesmo patrón que las otras sandboxes): Vigía graybox que barre ±20° (cono visible construido con LOS MISMOS parámetros de detección, RF-065), oclusor físico central, dos focos de zona con volumen de luz dibujado y `SpotLight` real, corredor oeste en sombra. Puentes de consola: `__stealthProto()` (estado por frame), `__tpTest(inCone, lit, occluded)`, `__teleport`, `__setFocus(false)` (apaga los focos: sala a oscuras).
- Validación en navegador (sondas + capturas): (0,2) cono+luz+línea → `detected` tras 0.3 s (ojo ámbar); (0,5) tras el oclusor → `lineOfSight:false`, sin detección; (-8,4) corredor oscuro → `illuminated:false`, sin detección aunque el cono barrido lo cubre a ratos; detrás del Vigía → `inCone:false`; con `__setFocus(false)` la sala entera queda sin detección aun dentro del cono. Sin errores en consola.
- Hallazgos para las siguientes partes: (1) la histéresis estricta (reset al primer frame sin condiciones) parpadea con el barrido en los bordes del cono — el FSM (part 3) debe añadir memoria de `chase`/`search` para que el barrido no cancele una persecución; (2) el oclusor alto también bloquea la línea del foco al jugador: la condición 3 necesita el *raycast* por foco (como dice la spec), no solo el volumen; (3) el oclusor bloquea también la cámara orbital (boom) — en la sala de sigilo final conviene oclusores por debajo de la altura de cámara o muros finos.
- La capa `light-volume` en Visión Esquemática (part 7) reutilizará estos mismos `LightFocusParams`.

### Part 1 — Asset `enemy.watcher` (ENM-01) · issue #10

- **Exportado:** `public/models/enemies/watcher.glb` (Draco 7) — 3.212 tris / 130 KB (presupuesto 25k / 2 MB). Script `scripts/blender/enm01_watcher.py`, misma ruta headless que `chr01_kael.py` (piezas rígidas por hueso, anclajes bone-parented, silueta B/N renderizada y validada: figura elegante de tinta con corona-farol y zancas estilizadas — no militar).
- **Nodos:** raíz `FUR_ENM_01_Watcher`, malla `WatcherMesh`, huesos exactos del prompt (`Root, Hips, Waist, Chest, Neck, Head, LampHead, Shoulder_L/R, UpperArm_L/R, LowerArm_L/R, Hand_L/R, Fingers_L/R, UpperLeg_L/R, LowerLeg_L/R, Foot_L/R`) + anclajes `Chest_Anchor`, `Head_Top`. **El cono de detección (Part 2) proyecta desde el nodo-hueso `LampHead`** (centro de la cabeza, cola hacia −Y = frente en Blender, +Z tras exportar); las 6 aletas-farol cuelgan de `LampHead` para que el motor module el parpadeo.
- **Clips (6, in-place, sin root motion):** `idle` 3 s, `patrol` 1.6 s, `alert` 0.8 s, `shriek` 1.2 s, `stunned` 2 s, `recover` 1 s. Contrato en el registro (`animations` en `ModelAssetDefinition`; `assets:verify` cruza la lista contra los clips reales del .glb — nueva columna `clips`).
- **Desviación del prompt (documentada):** el prompt pide 8 animaciones; el alcance de Part 1 fija 6. `chase` y `search` quedan aplazados a la parte de FSM (reutilizan la marcha de `patrol` a más tempo).
- **Visor dev:** `WatcherClipViewer` montado en la sala `?scene=stealth` (pedestal NO colisionable en la esquina NO); consola: `__watcherClip()` lista clips, `__watcherClip('shriek')` reproduce; `__watcherDebug()` expone mixer/acciones. La FSM (Part 3) consumirá el mismo asset vía mixer como `KaelModel`.
- **HALLAZGO — bug latente en la ruta chr01:** el helper `key_pose` de `chr01_kael.py` deriva los huesos de `tables[0].keys()`, que son NÚMEROS DE FRAME: las rotaciones se keyframeaban a identidad y **los clips de Kael solo animan la traslación de Hips** (verificado inspeccionando `kael.glb`: 0 canales de rotación reales). `enm01_watcher.py` lo corrige (unión de nombres de hueso sobre todas las tablas + `loop()` reparte las poses uniformemente sobre el rango). **Pendiente de decisión: re-exportar CHR-01 con el helper corregido** (tarea aparte, no bloquea E09). **RESUELTO (issue #10, corrección posterior a Part 1):** el helper de `chr01_kael.py` se corrigió con el patrón de `enm01_watcher.py` y `char.kael` se re-exportó (mismos 12 clips in-place, 1.092 tris, 154 KB, anclajes intactos). Verificación del .glb: los 12 clips con canales de rotación en los 20 huesos (desviación cuaternión-identidad hasta 1.0) + bob de Hips; renders de mid-frame de `idle/walk/run/jump/absorb/death/fall/land` muestran poses articuladas; en el motor (`?scene=sandbox`) los huesos oscilan con `idle` y `walk` arranca con stridesync (0.60→0.75→1.00).

### Part 2 — FSM del Vigía · issue #10

- **Tabla pura:** `src/core/systems/watcherFsm.ts` — `stepWatcherFsm(state, inputs, deltaS) → newState` (inmutable) con los estados/tiempos de SPEC 07 §1: `patrol → alert` (detección confirmada 0.3 s), `alert → chase` (0.6 s), `chase → search` (visión perdida 3 s CONTINUOS o presupuesto de 8 s), `search → chase` (re-adquisición cono+línea, sin reconfirmar iluminación), `search → patrol` (6 s), `* → stunned` (pulso, 5 s) y reset total en `player:died` (SPEC 07 §0). 19 tests unitarios cubren todas las transiciones, los límites exactos de temporizador y el mapeo de clips.
- **Memoria anti-parpadeo (hallazgo part 0):** en fases adquiridas la visibilidad es cono + línea de visión SIN iluminación (la sombra solo protege ANTES de la detección, SPEC 07 §0.1) y el paso `chase → search` exige 3 s de pérdida continua — el barrido del cono ya no cancela persecuciones. `lastSeen` persiste a `search` y se refresca durante `chase`.
- **Config:** `WATCHER_FSM_CONFIG` en `enemies.config.ts` (alerta 0.6 s, persecución 8 s, gracia 3 s, búsqueda 6 s, aturdido 5 s, velocidades 1.2/3.0 m/s, giro 3 rad/s, zona 25 m) + contrato `WatcherRouteDef` (waypoints XZ, `groundY`, `initialYaw`) para los datos de nivel (validador en part 6).
- **Entidad:** `src/entities/WatcherAutomaton.tsx` sobre `BaseActor` (`kinematicPosition`, SIN collider — nunca empuja a Kael): por frame evalúa D-17 (inyectando el *raycast* de Rapier, mismo patrón que el prototipo; ojo desde el hueso `LampHead`), aplica el FSM y mueve el cuerpo (waypoints en bucle / persecución al `lastSeen` con clamp a la zona / búsqueda = andar al punto y barrido triangular de cabeza). Escucha `pulse:released` (aturde por radio) y `player:died` (reset a patrulla). Sin React state en el frame (AGENTS rule 1).
- **Animación:** mixer propio sobre `FUR_ENM_01_Watcher` (misma ruta que KaelModel) con mapeo puro `resolveWatcherClip`: `patrol`→patrol 1×; `alert`→alert loop; `chase`→patrol a 3.0/1.2 (marcha acelerada, lee como carrera); `search`→alert a 0.75× (barrido de cabeza); `stunned`→stunned once + `recover` en el último segundo. Desviación documentada (part 1): `chase`/`search` sin clips propios.
- **Sala:** el Vigía real patrulla el bucle este de `?scene=stealth` (ruta `watcher.proto`, [(4,-4),(12,-4),(12,6),(4,6)]) junto al prototipo D-17 y el visor de clips. Puente: `__watchers['watcher.proto']()` → `{ fsm, inCone, lineOfSight, illuminated, detected, confirmedS, targetVisible, waypointIndex, yaw }`.
- **Verificación en navegador:** con el jugador en la ruta iluminada por F2: `patrol → alert (0.6 s) → chase` observado por consola; al bloquear la línea con el oclusor: gracia de 3 s → `search`; el barrido de búsqueda re-adquirió al jugador → `chase` (la memoria funciona en ambos sentidos). `stunned` cubierto por tests (el Pulso real requiere input del jugador, no disparable headless). Sin errores de consola.
- Pendiente por descubrir en parts 4–5: chillido/bloqueo, daño por cono, alerta en cadena — extenderán `WATCHER_FSM_CONFIG`/eventos, no la tabla.

### Part 3 — Detección con oclusión consciente de la cápsula · issue #10

- **Cápsula en la condición 2 (SPEC 07 §0.1):** `core/systems/detection.ts` añade `capsuleSamplePoints` + `hasCapsuleLineOfSight` — rayos del ojo a los puntos de muestra verticales de la cápsula (centro + cabeza, `capsuleSampleOffsetsM: [0, 0.6]` en `WATCHER_DETECTION_CONFIG`); la línea pasa si CUALQUIER muestra está libre. Un oclusor de altura de rodilla NO esconde a un Kael de pie; solo la geometría que cubra TODAS las muestras (test unitarios: parcial por altura, roceso de esquina). La iluminación (condición 3) sigue punto a punto, como dice la spec.
- **Semántica de oclusores dirigida por datos de nivel:** `DetectionOccluderDef` en `enemies.config.ts` + registro `core/systems/detectionOccluders.ts` (handles). Estática (fixed) ocluye por defecto; cuerpos no fixed SOLO si el nivel los declara `dynamic: true` (compuertas) y se registran — las cajas sueltas nunca ciegan a un Vigía. Filtro compartido `entities/detectionOcclusion.ts` (`createOcclusionQuery`): excluye al jugador, acepta fixed y dinámicos registrados, margen de 0.15 m en el extremo (el objetivo no se autoocluye). Componente `entities/DetectionOccluder.tsx` monta malla + collider desde el def (con `castShadow`). Consumen la MISMA query el prototipo D-17 y `WatcherAutomaton` (antes duplicaban el raycast).
- **Histéresis estable en bordes:** `stepDetectionHysteresis` pasa a estado explícito (`createHysteresisState`) con gracio de LIBERACIÓN (`hysteresisReleaseGraceS`, 0.1 s): confirmar sigue exigiendo 0.3 s continuos, pero una vez confirmada aguanta dropouts de un frame (rozar el borde del cono no parpadea `detected`); sin confirmar, cualquier dropout resetea (no hay acumulación gratis). La memoria FSM de part 2 (gracia 3 s chase/search) sigue siendo la capa anti-parpadeo de estados.
- **Sombra real verificada:** los oclusores de la sala `?scene=stealth` renderizan malla y collider del MISMO def (`DetectionOccluder`), con `castShadow` + focos con `castShadow` — lo que bloquea el rayo es lo que proyecta la sombra. Sondas: spawn tras el muro → `lineOfSight:false` (el muro de 2.5 m cubre centro y cabeza); (0,2) cono+luz+línea → `detected` tras 0.3 s; (0,5) tras el muro → sin detección; (-8,4) corredor oscuro → `illuminated:false`. Roce del borde del barrido (jugador a ~19.6° del eje, muestreo 30 ms × 12 s): `inCone` alterna con el barrido pero `detected` sin parpadeo por frame — confirmación de segundos y liberación limpia al acabar el ciclo (hallazgo part 0 resuelto también en la capa de detección, no solo en el FSM).
- **Compuerta dinámica de demo:** `gate.proto` en la sala (cuerpo kinematic registrado; `__setGate(false)` la alza fuera de las líneas de visión, sin desregistrar — el bloqueo es geométrico). Verificado en dev: registro activo (`detectionOccluderCount === 1`) y toggle funcionando; consola sin errores tras carga limpia.
- **Hallazgo part 0 (3) — cámara:** el oclusor alto SIGUE bloqueando el boom orbital (comportamiento correcto del boom: colisiona con geometría fixed real). Decisión: DOCUMENTADO, sin cambio de cámara — la sala de sigilo final (part 6) usará oclusores por debajo de la altura de cámara o muros finos, como ya recomendaba la nota.
- Pendiente parts 4–7: chillido/bloqueo, daño, alerta en cadena, cono en Visión y sala final reutilizarán `createOcclusionQuery` + `DetectionOccluderDef` tal cual (los datos de nivel son contratos, no graybox).
