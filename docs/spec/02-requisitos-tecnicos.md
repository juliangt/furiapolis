# SPEC 02 — Requisitos técnicos e integración

> Estado: v1.2 · Fecha: 2026-11-27 · Base: [README del repo](../../README.md) y código en `main` (actualizado en el issue #145, tras el cierre de E01–E20) · Este doc define **cómo** se construye, no **qué** se juega.
>
> §2 describe los módulos, stores, eventos y entidades **tal como existen**. Lo previsto y aún no construido se marca «pendiente» con su etapa.

---

## 1. Requisitos no funcionales (RNF)

| ID | Requisito | Objetivo medible | Prio | Estado |
| --- | --- | --- | --- | --- |
| RNF-001 | Rendimiento | 60 FPS a 1080p en GPU media (Apple M1 / GTX 1650) en niveles completos | P0 | pendiente de medir en hardware real (E08). El navegador de integración limita `requestAnimationFrame`; el coste de la Visión se estimó en 2–4.5 ms a 1080p |
| RNF-002 | Draw calls | < 1500 por frame en nivel completo; decoración masiva instanciada (< 50 draw calls de decoración) | P0 | en regla (E20 parte 1, issue #21): los 8 niveles + arena medidos bajo presupuesto (peor vista 1160 en fase 2 del jefe; decoración ≤ 5 por vista); tabla completa en issue #21 |
| RNF-003 | Memoria | < 1.5 GB de pestaña; sin fugas al morir/reintentar (cada respawn reutiliza escena) | P0 | verificado sin fugas (E20 parte 3, issue #21): 10 muertes + 5 transiciones con heap/recursos planos y listeners estables; 2 fugas de texturas por montaje corregidas (`LevelSign`, `FogDissipator`). Evidencia en issue #21 |
| RNF-004 | Carga | Primer paint < 3 s; carga de nivel < 8 s en conexión 20 Mbps con caché vacía | P1 | parcial (E20 parte 2, issue #21): el build ya NO es un único chunk — cada nivel es un chunk dinámico con precarga del nivel siguiente en la penúltima estación (RF-084); payload medido: `public/models` total 8.3 MB (≈3% del presupuesto, E20 parte 4). Falta medir en hardware real |
| RNF-005 | Peso de assets | Total `public/models` < 250 MB; por nivel < 40 MB; compresión Draco en > 200 KB | P0 | en regla: 9.8 MB en total (kit + personajes + enemigos + hitos + props), muy bajo presupuesto |
| RNF-006 | Compatibilidad | Últimas 2 versiones de Chrome, Firefox, Edge y Safari (WebGL2, Web Audio, localStorage) | P0 | pendiente (E20); solo se ha probado en Chromium |
| RNF-007 | Guardado | localStorage ≤ 64 KB, versionado con campo `schemaVersion`; corrupto → reset limpio con aviso | P0 | hecho (E05 + E19: aviso en pantalla incluido) |
| RNF-008 | Robustez de assets | Un .glb faltante/corrupto no tira la app: pantalla de error del nivel + log claro | P0 | hecho (E19 parte 6, issue #20): `SceneErrorBoundary` a nivel de App rodea el Canvas + `ui/LevelErrorScreen.tsx` (placa Déco, es-AR vía catálogo) con Reintentar (remezcla el árbol de escena y reingresa por `loading`) y Volver al menú; el error se registra completo por consola |
| RNF-009 | Calidad de código | `npm run typecheck`, `npm run lint` y `npm run build` sin errores en cada etapa cerrada | P0 | hecho; es el *gate* de cada PR |
| RNF-010 | Configurabilidad | Todo número de gameplay/access en `core/config/*.ts`; cero constantes mágicas en entidades | P0 | parcial. Sistemas y tunables en config; los puzles de N1 tienen alguna constante en el componente (E07c) |
| RNF-011 | Accesibilidad | Subtítulos, modo daltónico (patrones por banda), tamaño de subtítulos, reducción de aberración en pantalla | P1 | hecho (E04, E05 + E19: pantalla de Ajustes completa; #124 añade toggles por capa de revelado y «reducir parpadeo»; #163 ratón opcional) |
| RNF-012 | Diagnóstico | `DebugPanel` extendido: FPS, draw calls, entidades, estado del Diapasón, Estabilidad, fase de enemigos | P1 | hecho (E19 parte 6, issue #20): 5 secciones en vivo — FPS/draw calls (con presupuesto por nivel), estado del Diapasón (`toolStore`: modo, ranuras, captura, bloqueo), Estabilidad (`harmonyStore`: valor, nivel de feedback, desincronización) y FSM de enemigos (espejo read-only en `debugStore` alimentado por el borde de bus `enemy:fsm-changed` que emiten las entidades al transicionar; dev-only) |
| RNF-013 | Tests | Unit tests de `core/` (frecuencias, estabilidad, balanza, guardado) con Vitest; objetivo: reglas puras cubiertas | P2 | hecho: 2307 tests en 181 archivos (entorno `node`/`jsdom`) cubren reglas puras, matemáticas de escena, datos de nivel e i18n |
| RNF-014 | Datos de nivel válidos | Los tests fallan si un nivel incumple [SPEC 13 §12](13-fisica-plataformas-peligros.md) | P1 | hecho (E07c; N1–N8 desde #116 — el validador corre sobre los 8 niveles) |
| RNF-015 | Sincronía de documentación | Ningún PR cierra una etapa sin actualizar el estado de sus requisitos ([SPEC 01](01-requisitos-funcionales.md)), su archivo de etapa y el checklist de assets afectado | P0 | nuevo en v1.1 |

## 2. Mapa de integración real

```text
core/config ← core/events ← core/store ← { assets-pipeline, entities, scene, ui }
```

Regla de comunicación: lo transversal viaja **solo** por eventos o stores; nunca referencias directas entre subsistemas.

### 2.1 Módulos en `core/`

| Ruta | Contenido | Estado |
| --- | --- | --- |
| `core/config/game.config.ts` | Título, versión, fases (`loading`, `menu`, `playing`, `paused`), textos del overlay provisional de fin de nivel | hecho |
| `core/config/player.config.ts` | Movimiento, controlador, salto/gravedad, cámara orbital, spawn, respawn, rangos de ajuste | hecho |
| `core/config/input.config.ts` | Mapas teclado/ratón/gamepad, deadzone, umbral de gatillos | hecho |
| `core/config/camera.config.ts` | Modos de cámara declarativos (`orbit`, `orbit-player`, `cinematic`, `surveillance`) | hecho |
| `core/config/physics.config.ts` | Gravedad del mundo, límites de la demo, fricción de fixtures | hecho |
| `core/config/frequency.config.ts` | Bandas (color y patrón), absorción, inyección, pulso, bloqueo, ranuras, etiquetas del HUD | hecho |
| `core/config/harmony.config.ts` | Fuentes de daño, umbrales de feedback, calibración | hecho |
| `core/config/balance.config.ts` | Matriz de efectos, umbrales de finales | hecho |
| `core/config/levels.config.ts` | Manifiesto de los 8 niveles + arena, ambiente por estrato, reloj diegético por nivel (`clockHour`, #134) | hecho |
| `core/config/audio.config.ts` | Buses, volúmenes, síntesis por banda, latido, stings, música | hecho |
| `core/config/vision.config.ts` | Paleta esquemática, contorno, exclusiones, capas reveladas | hecho |
| `core/config/environment.config.ts` · `quality.config.ts` · `assets.config.ts` | Iluminación global, presets de calidad, ruta del decodificador Draco | hecho |
| resto de configs de gameplay | `enemies.config.ts` (FSM de los 4 enemigos, E09–E15), `story.config.ts` (beats), `boss.config.ts` (fases/anillos/ataques), `gravity.config.ts` (zonas + inversión real), `postfx.config.ts` (presets por estrato incl. `civico`/`celeste`), `endings.config.ts`, `credits.config.ts`, `fog.config.ts`, `backdrops.config.ts`, `decoration.config.ts`, `water.config.ts`, `interaction.config.ts`, `perf.config.ts` | hecho (28 archivos de config) |
| `core/events/` | `TypedEventBus` + `GameEventMap` (78 canales, §2.4) | hecho |
| `core/input/` | `input.ts` (snapshot semántico por frame, último dispositivo usado), `glyphs.ts` (glifos por acción/dispositivo), `cameraOrbit.ts` (delta de órbita) | hecho |
| `core/store/` | 21 stores (§2.2) | hecho |
| `core/systems/` | 55 módulos de reglas puras: `frequency`, `absorb`, `inject`, `pulse`, `targeting`, `calibration`, `harmony`, `balance`, `save`, `watcherFsm`, `turretFsm`, `hazardCycle`, `levelDataValidator`, `drawbridge`, `bossReflectors`, `reflectorFocus`, `story`, `detection`, `gravityZones`, `balanceEffects`, etc. | hecho |
| `core/audio/` | `engine` (grafo Web Audio), `tones`, `heartbeat`, `ambience`, `murmur`, `music`, `spatial`, `voiceBudget`, `hooks` | hecho completo (E18) |
| `core/levels/` | `levelDataValidator.ts` + tests por nivel | hecho (E07c; N1–N8 desde #116) |
| `core/time/` | Reloj de juego único | hecho (E07b) |
| catálogo de textos | Claves → español ([SPEC 11 §6](11-ui-hud.md)) | hecho (E07e parte 1): `core/i18n` con `t(key, params)` + guardería |
| glifos de acción | Token `{action:<nombre>}` → tecla/botón del último dispositivo ([SPEC 11 §6](11-ui-hud.md)) | hecho (E07e parte 2): `core/input/glyphs.ts` + suscripción `subscribeLastInputDevice` |

Nota sobre la v1.0: el `progressStore` previsto no existe. Sus responsabilidades quedaron repartidas: nivel, checkpoint y puzles en `saveStore`; snapshot de sesión en `checkpointStore`; Balanza en `balanceStore`; ajustes en `settingsStore`.

### 2.2 Stores (`core/store/`)

| Store | Estado | Escrito por frame |
| --- | --- | --- |
| `gameStore` | Fase de la app, registro de entidades | no |
| `toolStore` | Ranuras (3: vacía, llena o bloqueada), ranura activa, etiqueta de modo, bloqueo por chillido, captura y carga de pulso en curso, checkpoint de ranuras | sí, solo progreso (los suscriptores son selectores opt-in) |
| `harmonyStore` | Estabilidad, snapshot de feedback, inmunidad de zona desincronizada, reloj de contacto eléctrico, latch de desincronización | sí, solo con cambios materiales |
| `balanceStore` | Decisiones confirmadas (máx. 8) | no |
| `saveStore` | Último checkpoint persistido, registro `puzzlesSolved`, aviso de descarte; única puerta a `localStorage` | no |
| `checkpointStore` | Snapshot **de sesión** para el respawn: posición, yaw, ranuras, puzles | no |
| `settingsStore` | Calidad, modo de cámara, volúmenes por bus (incl. música), modo daltónico, reducir aberración, subtítulos y tamaño, toggles por capa de revelado, reducir parpadeo, ratón on/off (#124, #163, #181) | no |
| `visionStore` | Visión Esquemática activa | no |
| `debugStore` | Panel, wireframe de física, grid, estadísticas muestreadas | sí, a ~2 Hz |
| `campaignStore` / `devBootLevel` | Flujo de campaña (nivel actual, fin de demo) y boot de desarrollo (E07e) | no |
| `bossStore` | Fase del jefe, reguladores, Vigías, reflectores, láseres (E16) | sí, solo con cambios |
| `balanceUiStore` | Overlay de la Válvula de Balanza; ÚNICO grabador de decisiones (E08) | no |
| `storyStore` | Runtime narrativo: cola de beats, registro disparado (RF-094, E09b) | no |
| `interludeStore` / `fadeStore` | Interludios de la Confitería y fundidos de escena (E09b, E13) | no |
| `menuStore` / `pauseMenuStore` | Menú principal y pausa con navegación por foco (E19) | no |
| `keymapStore` | Overlay de controles rebindable (issue #70) | no |
| `endingStore` / `endingFlowStore` | Cómputo del final (4/4, ≥5) y dirección de la escena de final (E17) | no |

### 2.3 Runtimes (estado mutable por frame, fuera de stores)

Lo que cambia cada frame vive en objetos de módulo de lectura directa, nunca en un store: `playerRuntime` (posición, velocidad, estado, yaw de cámara, pin de estado, *carry*), `targetingRuntime`, `frequencyNodeRegistry`, el registro de volúmenes de daño, el registro de estaciones y `visionMixState`. Los stores solo reciben cambios de estado.

### 2.4 Eventos (`core/events/GameEventMap`)

El mapa completo tiene **78 canales**. Los grupos fundacionales (v1.0):
| App y ajustes | `game:phase-changed` · `settings:quality-changed` · `settings:volume-changed` · `settings:colorblind-changed` · `settings:reduce-aberration-changed` · `settings:subtitles-changed` · `camera:mode-changed` · `debug:panel-toggled` |
| Entidades | `entity:spawned` · `entity:removed` · `interaction:hover-start` · `interaction:hover-end` · `interaction:activated` · `asset:loaded` |
| Jugador | `player:fell {sourceId}` · `player:died {sourceId}` (desincronización) |
| Diapasón | `frequency:absorb-start` · `frequency:absorbed` · `frequency:injected` · `frequency:rejected` · `frequency:emitter-changed` · `frequency:receiver-busy-changed` · `tool:mode-changed` · `tool:slot-changed` · `tool:invert-toggled` · `tool:absorb-tick` · `tool:locked` · `tool:unlocked` · `pulse:released {origin, radius}` · `pulse:rejected` |
| Estabilidad | `harmony:changed` · `harmony:damaged` · `harmony:desynced` |
| Visión | `vision:toggled` |
| Calibración y guardado | `calibration:started` · `calibration:completed` · `checkpoint:requested` · `save:discarded` |
| Balanza | `balance:decision-confirmed` · `balance:effects-applied` |
| Nivel | `level:completed {levelId, nextLevelId}` |

Cambios de nombre respecto a la v1.0 (el código manda): `harmony:depleted` y `harmony:restored` pasan a ser `harmony:desynced` y `calibration:completed`; `balance:chosen` es `balance:decision-confirmed` (más `balance:effects-applied`); `checkpoint:saved` es `checkpoint:requested`; `player:died {cause}` se divide en `player:fell` y `player:died`; `pulse:released` lleva `origin` en lugar de `position`.

Añadidos después de la v1.0 (todos EMITIDOS; 78 canales en total): enemigos (`watcher:*`, `turret:*`, `enemy:fsm-changed`), jefe (`boss:*`, 6 canales: fases, reflectores, derrota), narrativa (`story:*`, `interlude:*`), finales (`ending:*`), puzzles y mecanismos (`puzzle:*`, `gate:*`, `chain:*`, `resonator:*`, `trigger:*`), jugador (salto, aterrizaje, interacción con válido), ajustes adicionales y nivel. La fuente canónica es `core/events/game-events.ts`.

### 2.5 Entidades (`entities/`)

| Entidad | Construcción | Estado |
| --- | --- | --- |
| `BaseActor` | Cuerpo Rapier opcional + visual *placeholder* + `onTick(body, delta)` | hecho |
| `InteractiveNode` | Hover y activación por el bus; registro en `gameStore` | hecho |
| `Player` | Compone `BaseActor` (`kinematicPosition`) + `KinematicCharacterController` | hecho (modelo `char.juan` + mocap Mixamo desde E07d/#58; salto variable #189) |
| `KillVolume` | Compone `InteractiveNode`; AABB que emite `player:fell` | hecho |
| `DamageVolume` + `DamageVolumeCoordinator` | Compone `InteractiveNode`; AABB de daño y único dueño del tick | hecho |
| `FrequencyNode` | Emisor o receptor declarativo; registro en `frequencyNodeRegistry` | hecho (assets Blender reales desde E08) |
| `CalibrationStation` | Canal de 2 s + restauración + checkpoint | hecho (asset real desde E08) |
| `KinematicCarrier`, `TriggerVolume` | Transportador genérico y disparador de eventos ([SPEC 13 §5](13-fisica-plataformas-peligros.md)) | hecho (E07c) |
| `BalanceValve` | Válvula de la Balanza (8: N1–N7 de nivel + la de N8, #112) | hecho (E08) |
| `WatcherAutomaton`, `RailHound`, `SearchlightTurret`, `SparkSwarm` | Enemigos con FSM en `onTick` | hecho (E09, E11, E13, E15) |
| Componentes de escena gobernados por frecuencia | `MovingPlatform` (lineal/rotor/anillo), `Floodgate`, `GravityZone` (inversión real #174), `ShadowCaster`, `WaterChamber`, `DrawbridgePuzzle`, `ResonanceChainConductor`, `DualGateConductor` | hecho (E07c–E15) |
| `BossMoloch` | Orquestador de fases + anillos + reflectores de la cúpula (#129) + torretas/enjambres de acceso (#130) | hecho (E16) |

Convención: los actores con cuerpo físico **componen** `BaseActor`; las entidades interactivas componen `InteractiveNode` como hijo (`KillVolume`, `DamageVolume`) o replican su contrato de registro (`FrequencyNode`, `CalibrationStation`). Antes de duplicar ese contrato una tercera vez, añadir el punto de extensión a la base.

### 2.6 Niveles (`scene/levels/`)

Un nivel son tres piezas (receta documentada en `levelFramework.tsx`):

1. **Manifiesto** en `core/config/levels.config.ts`: id, nombre, cota, estrato, ambiente (niebla `FogExp2`, acentos, preset de post-proceso), spawn, estaciones y puzles.
2. **Datos** en `scene/levels/level-NN/level-NN.data.ts`: solo transformas e ids (piezas de kit, suelos, nodos de frecuencia, volúmenes, estaciones, carteles, constantes de cada mecanismo).
3. **Entrada** `LevelNN.tsx`: composición fina que mapea los datos sobre las piezas compartidas (`LevelAmbience`, `LevelKit`, `LevelFloors`, `LevelSpawn`, `LevelSign`, `LevelFrequencySystems`) más los mecanismos de puzle propios del nivel.

- Los mecanismos de puzle son componentes de escena (presentación, cinemática y consumo del efecto del receptor). Las **reglas** viven en `core`: validaciones del Diapasón, latches (`saveStore`), Balanza y, más adelante, la cadena de resonancia.
- Sin división de código por nivel para las reglas (viven en `core`). **Flujo de campaña completo:** el build de producción arranca en el nivel del guardado o en N1 en partida nueva — `campaignStore` + `CampaignScene`, registro de los 8 niveles + arena en `scene/levels/index.ts`. `level:completed` avanza con guardado en la entrada del siguiente; N8 desemboca en la secuencia de final (`EndingDirector`). Las escenas `?scene=` quedan como overrides solo en desarrollo (`import.meta.env.DEV`).

| Escena de desarrollo | Contenido | Etapa |
| --- | --- | --- |
| `?scene=sandbox` | Terreno de prueba de control: rampas 15°/30°/45°, escalera de 0.3 m, huecos de salto, pasillo de muros finos, foso letal | E02 |
| `?scene=frequency` | Sala de pruebas del Diapasón, la Estabilidad, la Calibración y el guardado | E03, E05 |
| `?scene=kit` | Vitrina de las 20 piezas del kit | E06 |
| `?scene=demo` | Demo del scaffold (fixtures de física + balizas); ya no es la escena por defecto | E07e |
| `?scene=platforms` | Sala de verificación de `MovingPlatform` (lineal, rotor, anillo) | E11 |
| `?scene=stealth` | Sala de sigilo: 4 Vigías, cones de detección, alerta en cadena, compuertas frecuencia-accionadas | E09 |
| `?scene=shadow` | Sala de reflectores: sombra real vs. foco de detección vivo | E13 |
| `?scene=turret` | Sala de la Torreta Reflectora: barrido, congelado por motor, haz con oclusión | E13 |
| `?scene=lab` · `?scene=gravity` · `?scene=puz07` · `?scene=swarm` · `?scene=barolo` · `?scene=teatro` · `?scene=water` · `?scene=balance` · `?scene=watcher-clip` | Salas de verificación de N7 (gravedad real), Enjambre, Barolo, Teatro, agua de N4, Balanza y clips del Vigía | E10–E15 |

Cada escena de desarrollo expone puentes `window.__*` de verificación (teletransporte, llenado de ranuras, estado del Diapasón). Son código de desarrollo: no llegan al build de producción.

## 3. Presupuesto de assets (tabla normativa)

| Clase | Tris máx. | .glb máx. | Notas |
| --- | --- | --- | --- |
| Pieza de kit modular | 5.000 | 300 KB | Instanciable, pivote normalizado |
| Prop de nivel | 12.000 | 800 KB | Piezas hero de puzle |
| Vehículo/estructura grande (grúa, transbordador) | 25.000 | 1.5 MB | |
| Personaje riggeado | 40.000 (LOD0) / 20.000 (LOD1) | 3 MB | Animaciones glTF incluidas |
| Enemigo riggeado | 25.000 | 2 MB | |
| Hito arquitectónico (fondo) | 50.000 | 2.5 MB | Sin interior; lo jugable se compone con kit |
| Jefe MOLOCH | 60.000 | 3 MB | Anillos separados del núcleo |

Verificación: `npm run assets:verify` carga cada `.glb` con el mismo `GLTFLoader` (con Draco) del juego, cuenta triángulos y peso, aplica la clase normativa y las excepciones por asset de [ASSET-IDS.md](../blender/ASSET-IDS.md), y cruza el registry con el disco (falta un archivo → error; huérfano → aviso). Sale con código ≠ 0 si algo se pasa. Las 20 piezas del kit quedan en ≤ 2.608 tris y ≤ 100 KB.

## 4. Esquema de guardado (localStorage, clave `furiapolis.save.v1`)

```jsonc
{
  "schemaVersion": 1,
  "levelId": "level-01",
  "checkpointId": "st-n1-02",            // null si aún no hay checkpoint
  "harmony": 100,
  "slots": [ { "hz": 40, "phase": 1, "band": "media" }, null, null ],  // null = vacía o bloqueada
  "slotsUnlocked": 1,
  "balance": [],                          // 'cristal' | 'hierro', en orden
  "puzzlesSolved": [                      // puzles resueltos y sub-flags de paso
    "PUZ-01-A", "PUZ-01-C.rx.n1.sub-1", "PUZ-01-D.powered", "PUZ-01-C"
  ],
  "settings": {
    "quality": "high", "subs": true, "colorblind": false,
    "reduceAberration": false,             // opcional (aditivo); ausente en guardados antiguos
    "sensitivity": 0.12,                   // opcional (aditivo); rad/px
    "subtitleSize": "normal",              // opcional (aditivo, E19): 'small' | 'normal' | 'large'
    "revealLayers": { "cables": true },    // opcional (aditivo, #124); entrada ausente = capa activada
    "reduceFlicker": false,                // opcional (aditivo, #124)
    "mouseEnabled": false,                 // opcional (aditivo, #163): entrada de gameplay por ratón
    "musicVolume": 0,                      // opcional (aditivo, #181): por defecto 0 (música apagada)
    "volumes": { "master": 0.8, "ambient": 0.7, "mechanic": 0.9, "ui": 0.8 }
  },
  "storyBeatsFired": ["story.n1.clara-anden"]  // opcional (aditivo, E09b): beats ya disparados
}
```

Reglas:

- **Escritura atómica** (serializar con `try/catch`, luego un único `setItem`). Se escribe en: completar una calibración, fijar un latch de puzle, y cada cambio de ajustes (fusionando solo el bloque `settings`). No hay autoguardado por tiempo ni de posición libre.
- **Carga** al arrancar, antes de montar React. Si `schemaVersion` difiere o la validación estricta falla, el guardado se descarta y se arranca limpio con `save:discarded` (el aviso en pantalla llega en E19).
- `puzzlesSolved` admite ids de puzle y sub-flags con espacio de nombres ([SPEC 13 §8](13-fisica-plataformas-peligros.md)). Solo el id simple cuenta como «resuelto».
- `settings.colorblind` es un booleano (patrones por banda activados o no); el bus `mechanics` se serializa como `mechanic`. `sourceId` de una muestra no se persiste.
- `settings.reduceAberration`, `settings.sensitivity`, `settings.subtitleSize`, `settings.revealLayers`, `settings.reduceFlicker`, `settings.mouseEnabled`, `settings.musicVolume` y `storyBeatsFired` son opcionales (cambios aditivos, `schemaVersion` sigue en 1): los guardados que no los traen cargan con sus valores por defecto ([RF-106](01-requisitos-funcionales.md), RF-094).
- El checkpoint de la Válvula de Balanza apunta a la **entrada del nivel siguiente** ([SPEC 05 §4.1](05-estabilidad-progreso.md)); en N8 (sin nivel siguiente) cae a la entrada del nivel actual — nunca es `null`.
- El **snapshot de sesión** (`checkpointStore`: posición, yaw, ranuras, puzles) nunca se persiste: sirve solo al respawn.
- **Evolución del esquema:** un cambio aditivo (campo nuevo, opcional, con valor por defecto) mantiene `schemaVersion: 1`; un cambio incompatible sube la versión y descarta los guardados anteriores. Antes del release 0.9 se prefieren cambios aditivos.

## 5. Pipeline de assets (operación estándar)

1. Producir el asset siguiendo su prompt en [docs/blender](../blender/README.md). El kit se genera con **scripts de Python reproducibles ejecutados en Blender headless** (`scripts/blender/kitNN_*.py`, verificados por `kit_verify_part1..5.py`); un script por pieza es la vía recomendada también para props y personajes cuando el modelado lo permita.
2. Exportar `.glb` (glTF 2.0, Y-up, aplicar modificadores) a `public/models/<categoría>/<nombre>.glb`.
3. Comprimir con Draco nivel 7 si supera 200 KB.
4. Registrar en `src/assets-pipeline/registry.ts` con el `asset id` de [ASSET-IDS.md](../blender/ASSET-IDS.md) (ids congelados: no se inventan).
5. Verificar con `npm run assets:verify`.
6. Consumir con `<BlenderAsset asset="…">` + `useNamedNode` para anclajes. El pipeline ya expone las animaciones (`animations`) y clona esqueletos con `SkeletonUtils`.

## 6. Estándares transversales

- **Idioma:** código, comentarios, commits e issues en inglés (AGENTS.md, regla 4). El texto de jugador es en español a través del catálogo de claves ([SPEC 11 §6](11-ui-hud.md)). La documentación de diseño (GDD, spec, plan) está escrita en español y **está eximida** de la regla 4 por decisión del owner (#136, reflejada en AGENTS.md).
- **Frame:** nada de estado React por frame (AGENTS.md, regla 1). Lo mutable por frame va en runtimes (§2.3). El snapshot `readInput()` se consume exactamente una vez por frame, en el tick del jugador; los demás sistemas consultan `isActionHeld`.
- **Orden de montaje:** el coordinador de daño se monta después de sus volúmenes; los transportadores, antes que `<Player>`; los mecanismos que leen el registro de nodos, después de sus `FrequencyNode`.
- **Escena compone, `core` decide:** la escena no inventa reglas. Puede implementar la cinemática y la presentación de un mecanismo; las validaciones, los latches y los cómputos van en `core`.
- **Colisión:** los `.glb` no aportan colliders; se declaran aparte ([SPEC 13 §2](13-fisica-plataformas-peligros.md)).
- **Shaders** (Visión Esquemática, materiales de banda) viven en `scene/`, con parámetros de `core/config`.
- **`ui/`** solo lee stores y runtimes de `core`; no importa `scene/` ni `entities/`. Única excepción: `DebugPanel` lee el caché de assets.
- **Textos:** ningún texto de jugador escrito en un componente ni en datos de nivel (RF-109).
- **Cierre de etapa:** `npm run typecheck && npm run lint && npm run test && npm run build`; si se tocaron assets, `npm run assets:verify`; y documentación actualizada (RNF-015).
