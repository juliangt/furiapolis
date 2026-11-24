# ETAPA 09b — Sistema de narrativa: canales diegéticos, subtítulos y disparadores

**Estado:** por empezar · **Issue:** [#41](https://github.com/juliangt/furiapolis/issues/41) · **Tamaño:** M · **Depende de:** E07e, E08 · **Spec:** [10](../spec/10-narrativa-finales.md), [13 §4](../spec/13-fisica-plataformas-peligros.md) · **Prompts:** [CHR-04](../blender/personajes/CHR-04-tubo-acustico.md), [CHR-05](../blender/personajes/CHR-05-pantalla-vance.md)

## Objetivo

Construir el sistema que reproduce la historia: los tubos acústicos de Clara, las pantallas de Vance, los subtítulos y los disparadores de zona y de evento. N2 ya necesita sus beats y el plan v1.0 no asignaba este sistema a ninguna etapa.

## Alcance

**Incluye:** props `prop.voice-tube` y `prop.vance-screen`; beats declarados en datos y disparados por `TriggerVolume` o por evento, con antirrebote (RF-094); subtítulos por canal (RF-093); firma sonora por personaje; interludio genérico de mejora de ranura; beats de N1.
**No incluye:** texto final de toda la campaña (cada nivel escribe los suyos al construirse), Varga presencial (E15), finales (E17), arte definitivo de subtítulos (E19).

## Tareas (una por parte, en orden)

- [x] **Assets.** `prop.voice-tube` y `prop.vance-screen` según sus prompts; registro y `assets:verify`.
- [x] **Reglas de beats.** Datos de `story` (id, nivel, canal, disparador, líneas por clave, único o repetible) y el motor de disparo en `core`, con tests de antirrebote.
- [x] **Subtítulos.** `Subtitles.tsx`: nombre del canal, duración mínima de 2 s + 1 s por cada 15 caracteres, salto con la acción de interactuar; escucha solo el bus.
- [ ] **Firma sonora por personaje.** Murmullo sintético bajo cada línea (grave para Vance, cálido para Clara), sin voces grabadas.
- [ ] **Interludio de mejora de ranura.** Escena genérica con la Confitería del Molino de fondo (`landmark.molino-aereo` o tarjeta), cámara scripted y una línea de Clara; actualiza `slotsUnlocked` y guarda.
- [ ] **Beats de N1.** Clara en el tubo del andén y Vance al reactivar la subestación. Sesión de juego que comprueba que ningún beat bloquea el control.

## Entregables

- Sistema de narrativa jugable en N1, listo para que N2–N8 declaren sus beats.

## DoD

1. RF-090 (canales de N1), RF-091, RF-093 y RF-094 verificados.
2. Un beat único no se repite al re-entrar en su zona ni tras morir.
3. Ningún beat bloquea el control más allá de su línea, y todos se pueden saltar.
4. Todas las líneas salen del catálogo de textos.
5. `npm run typecheck && npm run lint && npm run test && npm run build` en verde; `assets:verify` en verde; documentación actualizada.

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
