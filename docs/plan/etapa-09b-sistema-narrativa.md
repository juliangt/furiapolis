# ETAPA 09b — Sistema de narrativa: canales diegéticos, subtítulos y disparadores

**Estado:** completa · **Issue:** [#41](https://github.com/juliangt/furiapolis/issues/41) · **Tamaño:** M · **Depende de:** E07e, E08 · **Spec:** [10](../spec/10-narrativa-finales.md), [13 §4](../spec/13-fisica-plataformas-peligros.md) · **Prompts:** [CHR-04](../blender/personajes/CHR-04-tubo-acustico.md), [CHR-05](../blender/personajes/CHR-05-pantalla-vance.md)

## Objetivo

Construir el sistema que reproduce la historia: los tubos acústicos de Clara, las pantallas de Vance, los subtítulos y los disparadores de zona y de evento. N2 ya necesita sus beats y el plan v1.0 no asignaba este sistema a ninguna etapa.

## Alcance

**Incluye:** props `prop.voice-tube` y `prop.vance-screen`; beats declarados en datos y disparados por `TriggerVolume` o por evento, con antirrebote (RF-094); subtítulos por canal (RF-093); firma sonora por personaje; interludio genérico de mejora de ranura; beats de N1.
**No incluye:** texto final de toda la campaña (cada nivel escribe los suyos al construirse), Varga presencial (E15), finales (E17), arte definitivo de subtítulos (E19).

## Tareas (una por parte, en orden)

- [x] **Assets.** `prop.voice-tube` y `prop.vance-screen` según sus prompts; registro y `assets:verify`.
- [x] **Reglas de beats.** Datos de `story` (id, nivel, canal, disparador, líneas por clave, único o repetible) y el motor de disparo en `core`, con tests de antirrebote.
- [x] **Subtítulos.** `Subtitles.tsx`: nombre del canal, duración mínima de 2 s + 1 s por cada 15 caracteres, salto con la acción de interactuar; escucha solo el bus.
- [x] **Firma sonora por personaje.** Murmullo sintético bajo cada línea (grave para Vance, cálido para Clara), sin voces grabadas.
- [x] **Interludio de mejora de ranura.** Escena genérica con la Confitería del Molino de fondo (`landmark.molino-aereo` o tarjeta), cámara scripted y una línea de Clara; actualiza `slotsUnlocked` y guarda.
- [x] **Beats de N1.** Clara en el tubo del andén y Vance al reactivar la subestación. Sesión de juego que comprueba que ningún beat bloquea el control.

## Entregables

- Sistema de narrativa jugable en N1, listo para que N2–N8 declaren sus beats.

## DoD

1. [x] RF-090 (canales de N1), RF-091, RF-093 y RF-094 verificados.
2. [x] Un beat único no se repite al re-entrar en su zona ni tras morir (sesión parte 6: re-entrada, `__die` y recarga; latch persistido).
3. [x] Ningún beat bloquea el control más allá de su línea, y todos se pueden saltar (sesión parte 6: movimiento con subtítulo en pantalla, salto con E línea a línea y cierre).
4. [x] Todas las líneas salen del catálogo de textos (`findInvalidStoryBeats` en verde sobre los beats de N1; `level-01.story.test.ts`).
5. [x] `npm run typecheck && npm run lint && npm run test && npm run build` en verde; `assets:verify` en verde; documentación actualizada.

## Riesgos

- **Scope narrativo:** el texto final se escribe por nivel. Aquí solo la estructura, dos beats de N1 y la herramienta; el resto llega con cada nivel (SPEC 10 §3).
- **Solapado de líneas:** dos disparadores seguidos deben encolar, no pisarse. Probarlo en el andén de N1.

## Notas

### Parte 1 — Assets (canales diegéticos)

- Scripts: `scripts/blender/chr04_voice_tube.py` (964 tris, 12 KB) y
  `scripts/blender/chr05_vance_screen.py` (1828 tris, 19 KB), misma ruta
  headless que `chr02_diapason.py` (Draco nivel 7, merge estático por
  material, raíz única `FUR_CHR_04_VoiceTube` / `FUR_CHR_05_VanceScreen`).
- Nodos exactos del prompt presentes: `WallBracket/Horn/TubeRun/OpenLever/
  GuildPlate/VoiceNode` y `ScreenSurface/FrameDeco/BackTruss/ProjectorPods/
  StatusLamps/ScreenNode` (los grupos quedan como empties; el motor ancla
  audio/glow en `VoiceNode` y el material de Vance sobre `ScreenSurface`,
  cuya malla conserva el nombre `ScreenGlass`).
- Desviaciones de prompt, menores:
  - CHR-04 decía `draco: false` si < 200 KB; se exporta siempre con Draco 7
    (ruta del pipeline) y el registro queda `draco: true`.
  - El anillo de labio de la bocina deja la profundidad real del .glb en
    0.726 m (prompt pedía ~0.6 "con el tubo").
  - Los focos de proyección cuelgan ~0.93 m por debajo del panel (bbox z
    -2.43..1.51 en espacio glTF); el panel 4×3 encaja en KIT-19 sin ajustes.
- Colliders (E07c): proxy caja sólida `contains` sobre el bbox real de cada
  .glb (`prop.voice-tube` 0.3×0.96×0.74; `prop.vance-screen` 4×3.94×0.9),
  ambos en `src/assets-pipeline/registry.ts`; overrides de presupuesto
  (4k/6k tris) en `scripts/verify-assets.mjs`. ASSET-IDS.md: 29/75.
- Preload de N1 se deja para la parte 6 (beats de N1); aquí solo registro +
  verify + colocables.

### Parte 2 — Reglas de beats (motor puro)

- `src/core/systems/story.ts`: motor puro (sin three.js/React/Stores, patrón
  `carrier.ts`). Datos: `StoryBeat` (`id`, `levelId`, `channel`
  `clara-tube|vance-screen|varga-speaker`, `trigger` de zona `volumeId` o de
  evento `eventId` por convención `<bus-event>:<id>`, `lines` = claves del
  catálogo, `unique` + `cooldownS` para repetibles). API: `feedStoryEvents`
  (entra lote de eventos `zone-entered`/`gameplay`, devuelve beats arrancados),
  `finishStoryBeat` (completa O salta — ambos sueltan la cola, SPEC 10 §1.1),
  `createStoryEngineState`/`setStoryEngineLevel`/`markStoryBeatsFired`/
  `getFiredStoryBeatIds`, y `findInvalidStoryBeats` (guarda RF-109, acepta
  key-set propio para tests).
- Antirrebote (RF-094): un beat único se marca disparado AL EMPEZAR, no al
  terminar; no se repite por re-entrada, muerte/respawn ni recarga. Los
  repetibles se rearman por cooldown aplicado al terminar.
- Encolado: disparos con otro beat en curso encolan FIFO (sin duplicados en
  cola); nunca se pierden (riesgo del plan: solapado en el andén de N1).
- Persistencia: campo aditivo opcional `storyBeatsFired` en `SaveData`
  (SPEC 02 §4 regla de cambio aditivo: `schemaVersion` sigue en 1, guardados
  legacy cargan con registro vacío). `saveStore.markStoryBeatFired` sigue el
  patrón latch de `markPuzzleFlag` (persistencia inmediata e idempotente) y
  `loadSave` lo restaura.
- Bus: eventos `story:beat-started {beatId, channel}` y `story:beat-completed
  {beatId}` añadidos a `GameEventMap` (SPEC 10 §6) para la capa de subtítulos
  de la parte 3.
- Tests: `story.test.ts` (22 casos: disparo por zona/evento, filtro por
  nivel, antirrebote con re-entrada/respawn/guardado, cooldown, cola FIFO,
  validación de claves) + 2 casos nuevos en `saveStore.test.ts` (latch de
  beat y carga legacy).

### Parte 3 — Subtítulos (RF-093)

- `ui/Subtitles.tsx`: escucha SOLO el bus (`story:beat-started` /
  `story:beat-completed`); el payload del evento se amplió con
  `lines: string[]` (claves del catálogo) para que la UI resuelva el texto
  con `t()` sin leer el motor ni recibir props de la escena.
- Runtime conductor en `core/store/storyStore.ts`: posee el estado del
  motor puro (no reactivo), mapea `trigger:entered`/`level:completed`/
  `balance:decision-confirmed` a `StoryEngineEvent`, emite
  `story:beat-started`/`story:beat-completed`, y latcha únicos en
  `saveStore.markStoryBeatFired` AL EMPEZAR. `setStoryLevel(levelId,
  beats)` declara el registro del nivel (la composición de nivel lo llama;
  re-siembra el antirrebote desde el guardado). `advanceStoryBeat()`
  completa O salta con la misma liberación de cola; lo llama la UI al
  terminar la última línea o al pulsar interactuar (E / X de mando, bordes
  por `keydown` + sondeo rAF solo con subtítulo en pantalla).
- Duración RF-093: `subtitleLineDurationMs` en
  `core/config/story.config.ts` (2 s + 1 s por cada 15 caracteres del
  texto RESUELTO, chunk parcial cuenta como completo), con tests
  (`story.config.test.ts`) y 9 casos de integración bus→motor→bus en
  `storyStore.test.ts`.
- Estilo por canal en `ui.css` (`.subtitles--clara-tube` bronce cálido
  izquierdo, `.subtitles--vance-screen` monocromo centrado,
  `.subtitles--varga-speaker` neutro); tamaño configurable vía
  `--subtitles-size`; nombres de canal y pista de salto en el catálogo
  (`story.channel.*`, `story.subtitles.skipHint`). Con `settings.subs` en
  OFF no dibuja pero los timers/salto siguen (los beats nunca se atascan).
- Puente dev: botones «Narrativa» del `DebugPanel` (solo
  `import.meta.env.DEV`) disparan beats de prueba por la ruta real del bus
  (clic → `trigger:entered` → motor → subtítulo), útil para probar encolado
  FIFO y salto. Verificado en navegador: canal/clase correcta por beat,
  cola FIFO (Vance espera a Clara), salto línea a línea y cierre de beat,
  autoavance (~8 s para ~90 caracteres), consola limpia. Nota: un guardado
  viejo con `subs: false` oculta los subtítulos — comportamiento esperado.

### Parte 4 — Firma sonora por personaje (D-12)

- `src/core/audio/murmur.ts`: capa pura `murmurPlan` (sin Web Audio) +
  `MurmurScheduler` (patrón `heartbeat.ts`: renderiza vía
  `engine.playTone`, `stop()` cancela los timers pendientes). La cantidad
  de sílabas sigue la longitud del texto (`charsPerSyllable`, acotado a
  min/max) y el murmullo abarca una fracción fija de la duración RF-093 de
  la línea (`spanFraction` 0.6) — prosodia suelta sincronizada con la
  línea. Contorno de tono determinista por beat: FNV-1a del `beatId` →
  mulberry32 (misma línea = mismo "modo de hablar"); cada sílaba añade
  una cadencia ascendente leve hacia el fin de la línea.
- Timbres por canal en `VOICE_MURMUR_CONFIG`
  (`core/config/audio.config.ts`, SPEC 10 §1.1): Clara triángulo ~196 Hz
  con armónico de octava suave y lowpass 1100 (cálido, tubo de bronce);
  Vance sierra ~92 Hz con lowpass 340 (rumble grave de pantalla
  monocroma); Varga cuadrada ~139 Hz con lowpass 620 (nasal, altavoz de
  laboratorio). Bus AMBIENT (sonido diegético de mundo, no UI).
- Cableado: nuevo evento de bus `story:line-started {beatId, channel,
  line}` (texto RESUELTO — el murmullo mide la prosodia sin importar
  i18n), emitido por `ui/Subtitles.tsx` por cada línea mostrada (inicio,
  autoavance y salto; corre aunque `settings.subs` esté en OFF — el
  murmullo es audio, no UI). `attachAudio` (`core/audio/hooks.ts`)
  subscribe: `story:line-started` → `murmur.start(...)`,
  `story:beat-completed` → `murmur.stop()` (corta la cola al saltar en la
  última línea o al encolar el siguiente beat). Volúmenes y gating de
  gesto: los del motor existentes (silenciar AMBIENT o maestro silencia
  a los personajes).
- Tests: `murmur.test.ts` (10 casos: hash determinista, conteo de
  sílabas acotado, orden/ventana temporal, determinismo por semilla,
  timbre distinto y jerarquía de tono por canal, envolvente, plan vacío,
  y scheduler: reproducción en el bus correcto, stop cancela, nuevo
  start reemplaza).
- Verificado en navegador (botones «Narrativa» del DebugPanel): sílabas
  de Clara (~160–225 Hz, pares con armónico) y de Vance (~92 Hz, voz
  simple grave) observadas espiando `createOscillator`; salto con E
  avanza línea y corta el murmullo; el beat cierra y la cola libera; cero
  errores de consola.

### Parte 5 — Interludio de mejora de ranura (RF-088)

- Regla pura en `src/core/systems/interlude.ts` (patrón `story.ts`):
  registro declarativo `SLOT_UPGRADE_INTERLUDES` (nivel, `atDecision` =
  índice 1-based de la decisión de Balanza, `unlockedSlots` TOTAL tras la
  entrega, líneas = claves del catálogo), `interludeStoryBeat` (beat único
  `clara-tube` con trigger de evento `interlude:beat-trigger:<beatId>`),
  `findSlotUpgradeInterlude`, `isInterludeBeat` y
  `findInvalidInterludeLines` (RF-109). Tests: `interlude.test.ts`
  (11 casos, incluida la expansión de ranuras).
- Expansión de ranuras: `expandUnlockedSlots` en
  `core/systems/frequency.ts` — objetivo ABSOLUTO (nunca retrocede), las
  bloqueadas bajo el objetivo pasan a vacías sin tocar contenido capturado,
  misma referencia si nada cambia.
- Conductor `core/store/interludeStore.ts`: dispara con
  `balance:decision-confirmed` del nivel con entrada en el registro →
  concede ranuras + persiste AL INSTANTE (`saveStore.persistSnapshot`; si
  aún no hay checkpoint escribe uno de reserva `interlude:<beatId>` —
  `loadSave` solo aplica checkpoint con id no nulo, SPEC 05 §4.1), cambia a
  la cámara scripted `confiteria` (nuevo modo en `CAMERA_CONFIG.modes` con
  deriva lenta; excluido de los botones del HUD vía
  `CAMERA_CONFIG.interludeModeIds`; el modo de cámara NO se persiste), y
  reproduce el beat de Clara por la RUTA REAL del motor: registra con
  `storyStore.setStoryLevel` y emite `interlude:beat-trigger` (mapeado en
  `storyStore` a evento de juego). Subtítulos, murmullo, cola FIFO y
  antirrebote del beat único salen gratis; el salto con interact cierra el
  interludio (`story:beat-completed` → restaura cámara, cierra tarjeta,
  `interlude:finished`). Sin bloqueo de control más allá de la línea.
- Fondo: opción «tarjeta» del plan — `landmark.molino-aereo` no tiene
  asset (SPEC 09). `ui/InterludeOverlay.tsx` lee el store reactivo `active`
  (nada por frame); estilos propios en `ui.css`; textos nuevos en el
  catálogo (`interlude.card.*`, `story.interlude.confiteria.1`,
  `camera.mode.confiteria`).
- Trigger en la campaña: la decisión de Balanza cierra el nivel
  (SPEC 05 §4.1), así que el interludio queda en el punto natural de fin
  de nivel. Entrada DEMO: solo N1 existe, su única decisión entrega las
  DOS ranuras restantes (1→3); con N2/N5 en el manifiesto se sustituye por
  las entradas por nivel (RF-088: 2ª con decisión 2, 3ª con decisión 5).
  `saveStore.persistSnapshot` (nuevo) re-persiste el snapshot sin tocar el
  checkpoint. Puente dev: botón «Narrativa: interludio Confitería» en el
  DebugPanel (emite la decisión sin registrarla en la Balanza).
- Verificado en navegador (dev): 3 medallones en el HUD, línea de Clara
  con subtítulo y salto con E, tarjeta de la Confitería, cámara
  «Confitería» y restaurada a «Órbita jugador» al cerrar; guardado con
  `slotsUnlocked: 3` + `storyBeatsFired`; tras recargar las 3 ranuras
  vuelven y el beat NO se repite; consola limpia.

### Parte 6 — Beats de N1

- Props colocados en `LEVEL_01_KIT` (los recoge el preload de nivel
  automáticamente, `levelAssetIds`): `prop.voice-tube` montado en la pared
  sur del andén (−31, 1.2, 7.05; el cuerno sobresale hacia −z por defecto,
  rotationY 0) y `prop.vance-screen` en la pared norte de la subestación
  (48, 2.5, −8.05; rotationY π para mirar a la sala; origen en la cara
  trasera, bbox y −2.43..1.51 → base y 2.5 deja los proyectores sobre el
  suelo). Colliders de registro (E07c) montados por `LevelKit`.
- Datos de N1 en `level-01.data.ts`: `LEVEL_01_TRIGGER_VOLUMES` (caja
  `zone.n1.anden` en x −34..−26, z 1..7 — EXCLUYE el spawn para que el
  beat suene al ACERCARSE al tubo, no al cargar) y
  `LEVEL_01_STORY_BEATS`: `beat.n1.clara-anden` (zona, único, 3 líneas)
  y `beat.n1.vance-subestacion` (evento `puzzle:PUZ-01-C`, único, 2
  líneas — convención `<bus-event>:<id>` de SPEC 10 §6). Líneas = claves
  del catálogo (`story.n1.*`, español rioplatense por SPEC 10 §5: Clara
  corta e imperativa, Vance largo con cifras). Tests de datos en
  `level-01.story.test.ts` (ids, claves válidas vía
  `findInvalidStoryBeats`, disparadores y volumen).
- Cableado del evento de puzzle (RF-087 → RF-094): `saveStore
  .markPuzzleSolved` emite AHORA `puzzle:solved {puzzleId}` en el bus
  UNA vez por puzzle (el latch es idempotente) y `storyStore` lo mapea al
  evento de motor `puzzle:<puzzleId>`. `Level01.tsx` registra los beats
  con `setStoryLevel` al montar y lo limpia al desmontar; el botón dev
  «Narrativa: beat de Vance» usa el MISMO evento de bus (sin escribir
  guardado), y «Narrativa: beat de Clara» dispara el volumen real
  `zone.n1.anden` cuando el registro del nivel está vivo (no pisa más el
  registro con los beats dev: solo si `levelId` no es `level-01`).
- Sesión de juego (navegador, dev): el beat de Clara suena al entrar en
  la zona real (teleporte a `__tp(-31, 5)` dentro de la caja →
  `trigger:entered`), canal y estilo correctos
  (`.subtitles--clara-tube`); Vance encola mientras Clara habla y arranca
  al saltar la última línea de ella (cola FIFO observada línea a línea:
  L2→L3→Vance L1→Vance L2); salto con E avanza y cierra; ningún beat
  bloquea el control (tecla de movimiento mantenida con subtítulo en
  pantalla: el jugador se desplaza y el beat sigue); sin re-disparo por
  re-entrada, tras morir (`__die`) ni tras recargar (latch persistido
  `storyBeatsFired`); props montados en escena (raíces
  `FUR_CHR_04_VoiceTube` / `FUR_CHR_05_VanceScreen`); sin overlay de
  error ni errores de consola. La resolución REAL de PUZ-01-C inyectando
  las 3 bandas no se jugó headless: el botón dev emite exactamente el
  evento de bus que `markPuzzleSolved` emite al resolver (cubierto por
  test en `saveStore.test.ts`).
- Gates: `typecheck && lint && test (662) && build` en verde;
  `assets:verify` en verde (36 assets).
