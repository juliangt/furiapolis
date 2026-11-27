# SPEC 07 — Bestiario mecánico (enemigos)

> Estado: v1.4 · Fecha: 2026-11-24 · **Implementación:** Vigía E09 partes 0–6 (queda la capa `light-volume` en Visión, part 7); resto E11–E16 · Fuente: [GDD §7](../gdd_furiapolis.md) · Cubre RF-060…RF-066. Sin combate armado: evadir, cegar o desincronizar.
>
> v1.1 fija la regla de `0 Hz`, los conteos base por nivel para que la matriz de La Balanza sea calculable, los contratos que el código ya ofrece a los enemigos (bloqueo del Diapasón, daño, reset al respawn) y el modelo de detección del sigilo (§0.1, propuesta a validar en E09).

---

## 0. Reglas comunes

- FSM por enemigo, tick en `BaseActor.onTick` sobre un cuerpo **cinemático** (nunca dinámico: [SPEC 13 §1](13-fisica-plataformas-peligros.md)). Parámetros en `core/config/enemies.config.ts` (pendiente, E09).
- El daño enemigo solo drena Estabilidad (RF-066): nunca retroceso ni muerte instantánea. Las fuentes `turret-beam` y `watcher-cone` ya existen en la tabla de daño ([SPEC 05 §1.1](05-estabilidad-progreso.md)).
- Tras el respawn del jugador, todos los enemigos vuelven a patrulla. Punto de enganche: `HarmonyDeathSystem`, justo antes de emitir `player:died`.
- El cono dibujado en Visión Esquemática es el MISMO dato que usa la detección (RF-065). `RevealCone` ya acepta `{origin, direction, angle, distance}`.
- **Pulso:** escuchar `pulse:released {origin, radius}` → estado `stunned` 5 s (luz apagada, sin detección, chispas).
- **Chillido del Vigía → bloqueo del Diapasón:** llamar `toolStore.lockTool(now)`; el bloqueo dura 5 s y expira solo si `tickLock` corre cada frame con el reloj de juego ([SPEC 13 §11](13-fisica-plataformas-peligros.md), E07b). Feedback doble obligatorio: HUD en gris con «RUIDO» y chillido.
- Los enemigos no desplazan a Kael: sus cuerpos no llevan collider que empuje; si bloquean el paso, es con un collider fijo aparte.

### 0.1 Modelo de detección del sigilo (D-17, validado en E09 part 0)

Un Vigía detecta a Kael cuando se cumplen **las tres** condiciones:

1. **Cono:** Kael está dentro del cono de 60° × 20 m.
2. **Línea de visión:** ningún collider obstruye el rayo del ojo del Vigía a la cápsula.
3. **Iluminación:** Kael está iluminado por **algún foco activo de la zona** (reflectores, torretas encendidas, focos fijos de vigilancia) que tenga línea de visión hasta él. Un corredor a oscuras es invisible para el Vigía aunque esté dentro de su cono.

- El cono del Vigía es su **campo de visión** (se dibuja en Visión), no una fuente de luz que lo delate. Por eso girar un reflector crea sombra «frente» a un Vigía.
- «Estar en sombra» se calcula con la posición real de los focos y de los oclusores (un *raycast* por foco activo y frame, compartido por todos los Vigías), no con el *shadow map*: determinista, barato y fiel al principio de RF-065 (lo que se dibuja es lo que se calcula).
- En **alerta o persecución** el Vigía ya adquirió al objetivo: sigue dañando mientras haya cono y línea de visión. La sombra solo protege antes de la detección.
- El vapor y las compuertas cortan la línea de visión (condición 2). Una torreta encendida es a la vez foco (condición 3) y daño.
- La Visión Esquemática añade la capa revelada `light-volume`, con el volumen iluminado de cada foco activo, para que el jugador lea dónde hay sombra ([SPEC 04 §2](04-vision-esquematica.md)). **HECHO (E13/#14 parte 2):** cada reflector (`ShadowCaster`) registra su foco VIVO en `core/systems/reflectorFocus.ts`; `collectIlluminationFoci` lo fusiona con los focos estáticos de la escena en la condición 3 de cada Vigía — la geometría entre el reflector y Kael (ocluir el rayo foco→jugador) falla la iluminación como cualquier otro foco. La capa `light-volume` de Visión dibuja ese mismo objeto. Verificado de punta a punta en `?scene=shadow`: jugador en la sombra real del muro → `illuminated: false` y NUNCA detectado (cono y línea libres 36 s); rotor apuntado a su posición → `illuminated: true` → alerta → chillido → persecución.
- **Por qué:** la spec v1.0 pedía «sombras reales que rompen la detección» y un N5 de corredores de sombra creados girando reflectores, sin decir cómo entra la luz en la fórmula. Con visión puramente geométrica, girar reflectores no cambia nada.
- **Validación (E09 part 0, issue #10 — CONFIRMADA):** prototipada en la sala dev `?scene=stealth` con matemática pura en `core/systems/detection.ts` (cono, línea de visión e iluminación como AND perezoso + histéresis de 0.3 s con reset). Las tres condiciones se verificaron en navegador: detectar requiere cono **y** línea libre **y** algún foco activo con línea hasta Kael; el corredor oscuro y el oclusor anulan la detección, y apagar los focos vacía la sala de amenazas. La alternativa puramente geométrica queda descartada; N5 conserva sus puzles de sombra. Notas de implementación y hallazgos (memoria de persecución frente al barrido, *raycast* por foco) en la plan de E09.
- **Semántica de oclusores y cápsula (E09 part 3, issue #10):** la condición 2 es consciente de la CÁPSULA — se lanzan rayos del ojo a puntos de muestra verticales de la cápsula de Kael (centro + cabeza, `capsuleSampleOffsetsM` en `enemies.config.ts`); hay línea de visión si CUALQUIER muestra está libre, así que un oclusor de altura de rodilla no esconde a un Kael de pie (solo geometría que cubra TODAS las muestras). La semántica de oclusores es explícita y dirigida por datos de nivel (`DetectionOccluderDef`): la geometría estática (cuerpos fixed) ocluye por defecto; los cuerpos NO fixed (compuertas, tapas maniobrables) solo ocluyen si el nivel los declara `dynamic: true` y se registran en `core/systems/detectionOccluders.ts` — las cajas sueltas nunca ciegan a un Vigía. La geometría que bloquea el rayo es la MISMA que proyecta la sombra renderizada (las mallas de `DetectionOccluder` hacen `castShadow`). Histéresis estable en bordes: confirmar exige los 0.3 s continuos, y una vez confirmada la detección aguanta un gracio de liberación (`hysteresisReleaseGraceS`, 0.1 s) antes de resetear — rozar el borde del cono un frame no parpadea.

---

## 1. Autómata Vigía (Modelo *Maschinenmensch*) — `enemy.watcher`

| Aspecto | Definición |
| --- | --- |
| Comportamiento | Patrulla ruta fija (waypoints) proyectando cono de luz estroboscópica |
| Detección | Cono horizontal 60° × 20 m **y** línea de visión libre **y** Kael iluminado por algún foco de la zona (§0.1). Histéresis de 0.3 s antes de confirmar |
| Al detectar | Fase `alert` 0.6 s (giro + chillido): bloquea el Diapasón 5 s y alerta a Vigías en 15 m |
| Persecución | Persigue 8 s dentro de su zona de patrulla (radio 25 m); si pierde visión 3 s → `search` 6 s → vuelve a `patrol` |
| Daño | 15/s mientras el cono mantiene al jugador en `alert`/`chase` |
| Neutralización | ① cortar línea de visión (compuertas, vapor) o quedar en sombra (reflectores, §0.1); ② Pulso de Resonancia (5 s) |
| No puede | Salir de su zona, abrir compuertas, subir escaleras |

**FSM:** `patrol → alert → chase → search → patrol` · `patrol|alert|chase → stunned (pulso) → patrol`.

**Implementación FSM (E09 part 2, issue #10):** tabla de transiciones PURA en `core/systems/watcherFsm.ts` (`stepWatcherFsm`, con tests) — la entidad `entities/WatcherAutomaton.tsx` (`BaseActor`, cuerpo `kinematicPosition` SIN collider: nunca empuja a Kael) solo la aplica. Memoria anti-parpadeo (hallazgo part 0): en fases adquiridas (`alert`/`chase`/`search`) la visibilidad pasa a cono + línea de visión SIN condición de iluminación (§0.1) y `chase` solo degrada a `search` tras 3 s de pérdida CONTINUA (el barrido del cono no cancela una persecución); `lastSeen` ancla la búsqueda. Movimiento cinemático por waypoints a 1.2 m/s (persecución 3.0 m/s, clamp a radio 25 m del ancla de ruta); parámetros en `core/config/enemies.config.ts` (`WATCHER_FSM_CONFIG`) y rutas como `WatcherRouteDef` (datos de nivel; cada ruta puede llevar `patrolSpeedMps` opcional — override de INTRO a mitad de velocidad en N4, E12/#13 parte 6, validado en el validator de datos). Mapeo de clips (desviación documentada: `chase` y `search` sin clip propio — part 1): `chase` → `patrol` a la razón de velocidades (3.0/1.2); `search` → `alert` a 0.75×; `stunned` → `stunned` + `recover` en el último segundo. Puente dev: `__watchers[id]()` en `?scene=stealth`.

**Oclusión (E09 part 3, issue #10):** la consulta de oclusión es compartida (`entities/detectionOcclusion.ts`, misma que consume el prototipo D-17): filtra el cuerpo del jugador, acepta cuerpos fixed (geometría estática) y cuerpos dinámicos SOLO si están registrados como oclusores declarados (§0.1). Los rayos van del ojo (nodo `LampHead`) a los puntos de muestra de la cápsula (centro + cabeza) — la detección es consciente de la cápsula en la condición 2, no en la 3 (el *raycast* por foco sigue siendo punto a punto).

**Chillido, bloqueo, cadena, daño, aturdimiento y reset (E09 part 4, issue #10):** el bucle completo de interacción vive en la entidad y en eventos tipados, no en la tabla (la tabla solo añadió la entrada `chainAlerted` y el flag `shrieked`). En la transición `patrol → alert` por detección PROPIA (`shrieked: true`): clip `shriek` once (abarca la fase alert de 0.6 s y la cola de chase hasta los 1.2 s del clip), `toolStore.lockTool(gameNowMs())` (5 s con el reloj de juego, RF-008; idempotente mientras esté bloqueado) y difusión `watcher:shrieked {origin}` en el bus. Feedback doble obligatorio (§0): el chillido procedural en el bus mechanics (`STING_CONFIG.watcherShriek`, dos sierras desafinadas deslizándose hacia ARRIBA — contorno de alarma) + retícula bloqueada con la leyenda `RUIDO` y HUD en gris (`tool:locked`/`tool:unlocked`, mismo par que consume `SlotHUD`). Los demás Vigías enganchan el evento y, si el origen cae dentro de `chainAlertRadiusM` (15 m, XZ), entran en `alert` con `shrieked: false` (sin chillido propio; el edge solo se honra en `patrol`). El daño usa la ruta E05 tal cual: la entidad registra `watcher-cone` (15/s, SPEC 05 §1.1) en el registro de volúmenes de daño y escribe `inside = alert|chase && cono && línea` por frame — el `DamageVolumeCoordinator` único aplica el drenaje. El aturdimiento es el latch `pulse:released` de part 2 completado: clip `stunned` + `recover` en el último segundo (mapeo puro) y salida a `patrol` a los 5 s. `player:died` resetea a TODOS los Vigías a patrulla (latch ya presente desde part 2, verificado con Vigías en `stunned`/`chase`). Verificación en `?scene=stealth` (dos Vigías, rutas este/oeste): detección → chillido → bloqueo visible (retícula+HUD) y audible; drenaje 100→43 con el cono sostenido; cadena a `alert` silenciosa; pulso → `stunned` → `patrol` (ciclo completo ~5 s de juego); muerte → ambos a `patrol`. Consola limpia.

**Asset (E09 part 1):** `enemy.watcher` registrado (3.2k tris / 130 KB, Draco) con 6 clips in-place: `idle`, `patrol`, `alert`, `shriek`, `stunned`, `recover` (contrato en el registro, verificado por `assets:verify`). El prompt de ENM-01 lista además `chase` y `search`: quedan aplazados a la parte de FSM (variaciones de la marcha de `patrol`). El cono se proyecta desde el nodo-hueso `LampHead` (cabeza). Detalles y hallazgos (bug de keyframes de la ruta chr01) en el plan de E09.

**Cono en Visión Esquemática (E09 part 5, issue #10 — RF-065):** cada Vigía registra su cono en el registro `core/systems/watcherCones.ts` al montarse: los MISMOS `WATCHER_DETECTION_CONFIG.coneAngle/coneDistance` que consume `isInsideCone` y un estado mutable por frame (`WatcherConeFrameState`: ojo, yaw, estado FSM) que el tick escribe desde los VALORES que acaba de pasar a `evaluateDetection` — el cono dibujado ES el volumen de detección por construcción, sin copia ni aproximación. La capa consumidora `scene/vision/WatcherCones` (montada por escena; `?scene=stealth`) dibuja el cono solo con Visión activa: geometría apex-en-ojo abierta según el yaw (misma construcción que `RevealCone`), relleno 30 % + borde sólido, color por fase FSM (amarillo `#D8B84A` en `patrol`/`search`/`stunned`, naranja `#E4572E` en `alert`/`chase`) escrito frame a fase sobre el material (sin React state). Con Visión apagada el coste es una comparación booleana por cono.

**Sala de sigilo final (E09 part 6, issue #10):** `?scene=stealth` es el campo de pruebas definitivo — 4 Vigías simultáneos (el conteo de N5, §5) patrullando bucles en la sala central iluminada; rutas con solape real del radio de cadena de 15 m entre pares (hallazgo de part 4: las rutas del proto nunca encadenaron; aquí el chillido de uno pone en `alert`/`chase` a los vecinos verificado). Oclusores estáticos (`DetectionOccluderDef`) tallan corredores perimetrales OSCUROS fuera de todo foco: la condición 3 falla por construcción y la ruta spawn→alcoba objetivo esquivable por diseño sin ser detectado. Dos COMPUERTAS GIRATORIAS frecuencia-accionadas (SPEC 03): el receptor junto al hueco acepta `media` y la inyección gira el panel cinemático 90° (abierto); al expirar la muestra vuelve a cerrado y vuelve a cegar a los Vigías — cuerpos `dynamic: true` registrados (semántica de oclusores declarados). Regla de luz respetada: UNA sola luz con sombra dinámica por vista (el key del hall, cuyas sombras de compuertas/occlusores lee el jugador); los otros dos focos son charcos sin sombra como el pase artístico de E08 — la verdad jugable de la condición 3 es el *raycast* por foco, nunca el shadow map. Datos de sala en `scene/sandbox/stealthRoom.data.ts` (rutas, oclusores, compuertas, focos): la puerta del validador (`validateTestRoomData`, sanidad de rutas: ids únicos, ≥2 waypoints finitos, alturas/yaw finitos, velocidades FSM positivas) valida los MISMOS datos que monta la escena. Puentes dev: `__watchers[id]()`, `__stealthPerf()` (fps/frame ms/draw calls/presupuesto físico), `__gate(id, open)` (ruta real es la inyección del Diapasón en el receptor).

## 2. Sabueso de Riel (dron ferroviario) — `enemy.railhound`

| Aspecto | Definición |
| --- | --- |
| Comportamiento | Circula por un tramo de riel electrificado a 8 m/s, vaivén de vigilancia en los extremos |
| Detección | Línea frontal de 30 m sobre su riel (no usa cono); si embiste al jugador: descarga de 30 (contacto) |
| Tramo de freno | Receptor que acepta **solo la muestra `0 Hz`**: el Sabueso se detiene 12 s y luego reinicia a 2 m/s |
| Aguja (desvío) | Receptor de banda media: fase normal → vía principal; **fase invertida → vía muerta** (el Sabueso se desvía) |
| Origen del `0 Hz` | Un **emisor nulificador** junto a la vía ([SPEC 03 §1.2](03-sistema-frecuencias-diapason.md)): activo, emite 0 Hz, se ve blanco |
| Particular | Su ruta es fija al riel: el nivel define los tramos tratables con sus receptores |

**FSM:** `patrol (riel) → braking (0 Hz) → stalled → patrol` · `patrol → diverted (aguja) → patrol (otro tramo)`.

> **Implementación (E11 parte 8, issue #12):** asset `enemy.railhound` registrado (ENM-02, `scripts/blender/enm02_railhound.py`, 1368 tris, 6 clips in place con los nombres de hueso exactos del prompt); FSM pura en `core/systems/railhoundFsm.ts` + entidad `entities/RailHound.tsx` (patrón WatcherAutomaton, cinemático sin collider). La línea frontal de 30 m dispara el one-shot `alert`; contacto = fuente compartida `electric-discharge` (30/1 s, registro E05). El tramo de freno es un receptor solo-0 Hz (`rx.n3.freno`, RF-017): la inyección ARMA la sección (30 s, place-and-wait) y el paso del Sabueso la consume (brake 0.8 s + stall 12 s + reanudación a 2 m/s, tabla §5). La aguja (`rx.n3.aguja`, media): fase −1 desvía a la vía muerta (latch PUZ-03-D, RF-087) y fase 1 restaura; `diverted` es terminal en la FSM. Puente dev `__hounds[id]()`. **Conteo N3 (#135, decisión A):** `LEVEL_03_HOUNDS` monta Sabueso ×2 según §5/SPEC 09 §N3 — `hound.n3.1` (tutorial: 0 Hz + aguja, desviable) y `hound.n3.2` (amenaza real: SIN aguja ni vía muerta, no desviable — solo tratable con el mismo tramo de freno `rx.n3.freno` x −14..−10; arranque antifase en el extremo este). Puerta de restauración RF-087 pura (`mountsDiverted` en `railhoundFsm.ts`): un Sabueso sin vía muerta monta siempre fresco aunque PUZ-03-D esté resuelto (afecta también al Sabueso interior de N4).

**Colocación:** N3 (2 rieles de muelle) y N4 (riel interior). En N1 aparece uno inactivo como decoración didáctica (sin detección): hoy ese hueco es solo vestuario (engranajes y válvula); el modelo inactivo llega con el prompt ENM-02 en E11.

## 3. Torreta Reflectora (Ojo de la Junta) — `enemy.searchlight-turret`

| Aspecto | Definición |
| --- | --- |
| Comportamiento | Fija en muros y cúpulas; barre un arco con haz de luz cálida intensa |
| Detección | El haz **es** la detección: al tocar al jugador aplica daño y alerta a Vigías cercanos. Se detiene en la primera geometría que encuentra |
| Daño | 25/s mientras el haz intersecta la cápsula |
| Neutralización | Absorber la frecuencia de su motor de rotación (media, ~48 Hz): la torreta queda congelada en su ángulo hasta nueva inyección |
| Particular | Su motor es un emisor apuntable: la torreta es a la vez enemigo y fuente de frecuencia media |

**FSM:** `sweep → lock (haz sobre jugador, +alerta) → sweep` · `sweep|lock → frozen (motor absorbido) → sweep`.

**Implementación (E13 parte 1, issue #14):** tabla pura `core/systems/turretFsm.ts` + entidad `entities/SearchlightTurret.tsx`. Asset registrado (`enemy.searchlight-turret`, SIN clips: el barrido es procedural — la FSM rota los nodos `BaseYaw` (yaw) y `ArmPitch` (pitch fijo de nivel)). Barrido 15°/s en ping-pong sobre el arco del nivel (±60° en la sala de prueba); `lock` NO persigue: el rotor se queda en el yaw donde el haz cazó al jugador (la escaping es dejar la línea del haz). El haz raycastea desde `LensNode` y se DETIENE en la primera geometría (mismo filtro de oclusión D-17; el cuerpo del jugador no lo para: drena 25/s vía `turret-beam`); visual = cono ámbar translúcido escalado sobre el raycast (volumen falso, no es una luz). El contacto con el jugador dispara el drenaje Y un `watcher:shrieked` en el EDGE de lock (alerta a Vigías cercanos, §3). El motor es un emisor media ~48 Hz registrado en el registro de frecuencia (`turret.motor.<id>`, ancla `MotorHousing`): absorberlo congela la torreta EN SU ÁNGULO ACTUAL para siempre (RF-063) — el haz se apaga, el emisor queda inactivo y un latch `turret.frozen.<id>` en `puzzlesSolved` restaura la congelación tras muerte y recarga (patrón PUZ-latch del Sabueso; el ángulo exacto no se guarda: el nivel define el arco). Sala dev `?scene=turret` (puentes `__turrets[id]`, `__absorbTurret`, `__die`).

**Colocación:** base 0 en N4; 3 en N5; 1 en N6; 2 en N8 (acceso a la cúpula). La Balanza suma o resta una unidad (§6). Implementación (E12/#13 parte 8): N4 monta el SOPORTE (`LEVEL_04_TURRET_MOUNTS`: pedestal + placeholder inerte, SIN detección/daño/collider — el comportamiento llega en E13) activado solo con hierro (`garrisonTurretCount`, `core/systems/garrison.ts`); la variante cristal queda a 0. **N8 (issue #130, implementado):** las 2 torretas del ACCESO viven y montan en `AccessScene` desde `LEVEL_08_TURRET_MOUNTS` (`level-08.data.ts`): pedestales grises flanqueando el paseo entre el deck del ascensor y el obelisco, motor absorbible (media ~48 Hz) con latch RF-063. No las recorta la Balanza: la decisión de N8 (Válvula #8) ocurre DESPUÉS del acceso, así que monta el conteo base de 2.

## 4. Enjambre de Chispa (anomalía eléctrica) — `enemy.spark-swarm`

| Aspecto | Definición |
| --- | --- |
| Comportamiento | Esfera de plasma Ø0.8 m generada por bobinas dañadas; flota y persigue **fuentes de alta frecuencia** (ranuras altas llenas del Diapasón, bobinas activas) |
| Persecución | Velocidad 4.5 m/s, aceleración lenta (esquivable corriendo); al tocar: descarga de 30 con recarga de 1 s |
| Neutralización | ① vaciar las ranuras altas con **Descartar muestra** (RF-058); ② atraerlo a un pararrayos: a menos de 2 m del pararrayos activo se descarga y desaparece |
| Particular | No patrulla ni detecta al jugador: detecta frecuencia alta. Con ranuras altas llenas cerca, es una amenaza que el propio jugador provoca |

**FSM:** `wander → seek (fuente alta) → discharge (contacto o pararrayos) → die`.

**Colocación:** N7 (4) y N8 (arena, 2 a partir de la Fase 2). Pararrayos: `prop.n8.lightning-rod`. **Depende de RF-058** (ninguna etapa anterior necesita vaciar una ranura). **N8 (issue #130, implementado):** los 2 Enjambres de la Fase 2 se montan en `MolochPhase2` desde `BOSS_CONFIG.phase2.swarms` (spawns en cuadrantes opuestos del centro de la arena): aparecen con la fase y desaparecen al cambiar de fase / derrota (unmount del conductor). Sin pararrayos en la arena — las salidas son el descarte de la ranura alta o la geometría; con las bobinas laterales activas, el Enjambre caza las bobinas hasta que Kael carga la muestra alta (regla «tus propias herramientas te delatan»).

---

## 5. Tabla de parámetros inicial (`enemies.config.ts`) y conteos base

> **Validación del conteo de Vigías (E09 part 6, issue #10):** la sala de sigilo de `?scene=stealth` monta los 4 Vigías del conteo N5 simultáneos (rutas/occlusores/compuertas como datos en `stealthRoom.data.ts`, validados por `validateTestRoomData`). Presupuesto medido en entorno headless (throttle del compositor; confirmación de 60 FPS pendiente en hardware real): draw calls ~90–107, paso de física ~0.02 ms (objetivo ≤2), cuerpos cinemáticos 7 (objetivo ≤40), *raycasts*/frame ≤5 con Vigías adquiridos — el AND perezoso de la detección (el cono filtra antes de lanzar rayos) mantiene el coste de detección cerca de cero en patrulla.

| Enemigo | Velocidad | Detección | Daño | Aturdible por Pulso | Bloquea Diapasón |
| --- | --- | --- | --- | --- | --- |
| Vigía | 1.2 patrulla / 3.0 persecución | cono 60°×20 m | 15/s | sí (5 s) | sí (5 s) |
| Sabueso | 8 patrulla / 2 tras el freno | línea 30 m | 30 por contacto | no (no aplica) | no |
| Torreta | barrido 15°/s | haz | 25/s | sí (congela 8 s) | no |
| Enjambre | 4.5 persecución | proximidad de fuente alta 18 m | 30 por contacto | sí (5 s) | no |

**Conteos base por nivel** (la matriz de La Balanza los modifica; son el máximo que el nivel define):

| Nivel | Vigías | Torretas | Sabuesos | Enjambres |
| --- | --- | --- | --- | --- |
| N1 | 0 | 0 | 0 (1 decorativo) | 0 |
| N2 | 0 | 0 | 0 | 0 |
| N3 | 0 | 0 | 2 | 0 |
| N4 | 2 | 0 | 1 | 0 |
| N5 | 4 | 3 | 0 | 0 |
| N6 | 2 | 1 | 0 | 0 |
| N7 | 2 | 0 | 0 | 4 |
| N8 | 0 (+3 en F2 del jefe) | 2 | 0 | 0 (+2 en F2) |

---

## 6. Ajuste por La Balanza (aplicación de la matriz de SPEC 05)

- **+Cristal** en la decisión previa: Vigías ×0.75, torretas −1, más fugas de vapor y plataformas más rápidas.
- **+Hierro**: Vigías ×1.25, torretas +1, plataformas más lentas y menos vapor.
- Redondeo ([SPEC 05 §4.2](05-estabilidad-progreso.md)): Vigías hacia abajo con Cristal y hacia arriba con Hierro, mínimo 1; torretas mínimo 0. Ejemplo N5 (base 4 Vigías, 3 torretas): Cristal → 3 Vigías, 2 torretas; Hierro → 5 Vigías, 4 torretas.
- Los spawns definidos por nivel son el máximo: la Balanza activa o desactiva unidades de la lista, nunca crea spawns nuevos. Con menos Vigías que rutas, se retiran rutas enteras (no se acortan patrullas).
- El Enjambre y el Sabueso no se ven afectados por la Balanza.
