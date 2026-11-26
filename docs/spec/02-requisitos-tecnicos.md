# SPEC 02 — Requisitos técnicos e integración

> Estado: v1.1 · Fecha: 2026-11-23 · Base: [README del repo](../../README.md) y código en `main` tras E07 · Este doc define **cómo** se construye, no **qué** se juega.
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
| RNF-005 | Peso de assets | Total `public/models` < 250 MB; por nivel < 40 MB; compresión Draco en > 200 KB | P0 | en regla: 836 KB de kit + 12 KB de fixtures |
| RNF-006 | Compatibilidad | Últimas 2 versiones de Chrome, Firefox, Edge y Safari (WebGL2, Web Audio, localStorage) | P0 | pendiente (E20); solo se ha probado en Chromium |
| RNF-007 | Guardado | localStorage ≤ 64 KB, versionado con campo `schemaVersion`; corrupto → reset limpio con aviso | P0 | hecho (E05). El aviso en pantalla llega en E19 |
| RNF-008 | Robustez de assets | Un .glb faltante/corrupto no tira la app: pantalla de error del nivel + log claro | P0 | hecho (E19 parte 6, issue #20): `SceneErrorBoundary` a nivel de App rodea el Canvas + `ui/LevelErrorScreen.tsx` (placa Déco, es-AR vía catálogo) con Reintentar (remezcla el árbol de escena y reingresa por `loading`) y Volver al menú; el error se registra completo por consola |
| RNF-009 | Calidad de código | `npm run typecheck`, `npm run lint` y `npm run build` sin errores en cada etapa cerrada | P0 | hecho; es el *gate* de cada PR |
| RNF-010 | Configurabilidad | Todo número de gameplay/access en `core/config/*.ts`; cero constantes mágicas en entidades | P0 | parcial. Sistemas y tunables en config; los puzles de N1 tienen alguna constante en el componente (E07c) |
| RNF-011 | Accesibilidad | Subtítulos, modo daltónico (patrones por banda), tamaño de subtítulos, reducción de aberración en pantalla | P1 | parcial (E04, E05). Patrones, reducir aberración y flag de subtítulos existen en el store; sin interfaz (E19) |
| RNF-012 | Diagnóstico | `DebugPanel` extendido: FPS, draw calls, entidades, estado del Diapasón, Estabilidad, fase de enemigos | P1 | hecho (E19 parte 6, issue #20): 5 secciones en vivo — FPS/draw calls (con presupuesto por nivel), estado del Diapasón (`toolStore`: modo, ranuras, captura, bloqueo), Estabilidad (`harmonyStore`: valor, nivel de feedback, desincronización) y FSM de enemigos (espejo read-only en `debugStore` alimentado por el borde de bus `enemy:fsm-changed` que emiten las entidades al transicionar; dev-only) |
| RNF-013 | Tests | Unit tests de `core/` (frecuencias, estabilidad, balanza, guardado) con Vitest; objetivo: reglas puras cubiertas | P2 | hecho: 324 tests en 26 archivos (entorno `node`) cubren reglas puras y las matemáticas puras de escena; sin tests de componentes |
| RNF-014 | Datos de nivel válidos | Los tests fallan si un nivel incumple [SPEC 13 §12](13-fisica-plataformas-peligros.md) | P1 | pendiente (E07c) |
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
| `core/config/levels.config.ts` | Manifiesto de niveles (solo `level-01`), ambiente por estrato | hecho; un nivel |
| `core/config/audio.config.ts` | Buses, volúmenes, síntesis por banda, latido, stings | hecho |
| `core/config/vision.config.ts` | Paleta esquemática, contorno, exclusiones, capas reveladas | hecho |
| `core/config/environment.config.ts` · `quality.config.ts` · `assets.config.ts` | Iluminación global, presets de calidad, ruta del decodificador Draco | hecho (scaffold) |
| `core/events/` | `TypedEventBus` + `GameEventMap` | hecho |
| `core/input/` | `input.ts` (snapshot semántico por frame, último dispositivo usado), `glyphs.ts` (glifos por acción/dispositivo), `cameraOrbit.ts` (delta de órbita) | hecho |
| `core/store/` | 9 stores (§2.2) | hecho |
| `core/systems/` | `frequency`, `absorb`, `inject`, `pulse`, `targeting`, `calibration`, `harmony`, `balance`, `save`: reglas puras | hecho |
| `core/audio/` | `engine` (grafo Web Audio), `tones`, `heartbeat`, `hooks` (suscripción al bus) | hecho (v0) |
| `core/config/enemies.config.ts` | Parámetros FSM de los 4 enemigos | pendiente (E09) |
| reloj de juego | Delta único de simulación ([SPEC 13 §11](13-fisica-plataformas-peligros.md)) | hecho (E07b) |
| catálogo de textos | Claves → español ([SPEC 11 §6](11-ui-hud.md)) | hecho (E07e parte 1): `core/i18n` con `t(key, params)` + guardería |
| glifos de acción | Token `{action:<nombre>}` → tecla/botón del último dispositivo ([SPEC 11 §6](11-ui-hud.md)) | hecho (E07e parte 2): `core/input/glyphs.ts` + suscripción `subscribeLastInputDevice` |
| `core/config/story.config.ts` | Beats narrativos | pendiente (E09b) |
| `core/config/boss.config.ts` + `bossStore` | Fases del jefe | pendiente (E16) |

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
| `settingsStore` | Calidad, modo de cámara, volúmenes por bus, modo daltónico, reducir aberración, subtítulos | no |
| `visionStore` | Visión Esquemática activa | no |
| `debugStore` | Panel, wireframe de física, grid, estadísticas muestreadas | sí, a ~2 Hz |

### 2.3 Runtimes (estado mutable por frame, fuera de stores)

Lo que cambia cada frame vive en objetos de módulo de lectura directa, nunca en un store: `playerRuntime` (posición, velocidad, estado, yaw de cámara, pin de estado, *carry*), `targetingRuntime`, `frequencyNodeRegistry`, el registro de volúmenes de daño, el registro de estaciones y `visionMixState`. Los stores solo reciben cambios de estado.

### 2.4 Eventos (`core/events/GameEventMap`)

Implementados:

| Grupo | Canales |
| --- | --- |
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

Previstos, aún sin emitir: `enemy:alerted {enemyId, position}`, `enemy:stunned {enemyId, durationMs}`, `boss:phase-changed {phase}`, `boss:defeated {outcome}` y los eventos de beat narrativo ([SPEC 10 §6](10-narrativa-finales.md)).

### 2.5 Entidades (`entities/`)

| Entidad | Construcción | Estado |
| --- | --- | --- |
| `BaseActor` | Cuerpo Rapier opcional + visual *placeholder* + `onTick(body, delta)` | hecho |
| `InteractiveNode` | Hover y activación por el bus; registro en `gameStore` | hecho |
| `Player` | Compone `BaseActor` (`kinematicPosition`) + `KinematicCharacterController` | hecho; sin modelo ni animaciones (E07d) |
| `KillVolume` | Compone `InteractiveNode`; AABB que emite `player:fell` | hecho |
| `DamageVolume` + `DamageVolumeCoordinator` | Compone `InteractiveNode`; AABB de daño y único dueño del tick | hecho |
| `FrequencyNode` | Emisor o receptor declarativo; registro en `frequencyNodeRegistry` | hecho; visual de disco *placeholder* |
| `CalibrationStation` | Canal de 2 s + restauración + checkpoint | hecho; visual *placeholder* |
| `KinematicCarrier`, `TriggerVolume` | Transportador genérico y disparador de eventos ([SPEC 13 §5](13-fisica-plataformas-peligros.md)) | pendiente (E07c) |
| `BalanceValve` | Válvula de la Balanza | pendiente (E08) |
| `WatcherAutomaton`, `RailHound`, `SearchlightTurret`, `SparkSwarm` | Enemigos con FSM en `onTick` | pendiente (E09, E11, E13, E15) |
| `MovingPlatform` (pistón, ascensor, palco), `Floodgate`, `GravityZone`, `ShadowCaster` | Componentes de escena gobernados por frecuencia | parcial (E11/#12 parte 1): `scene/MovingPlatform.tsx` — envoltorio declarativo sobre `KinematicCarrier` (modos `linear`/`rotor`/`ring`, gobierno RF-016: el efecto del receptor escala el ciclo vía `governanceRef`, sin React state); resto pendiente (E10–E15) · **`ShadowCaster` hecho (E13/#14 parte 2):** `scene/ShadowCaster.tsx` — reflector genérico con foco real con sombras; rotor gobernado por receptor (la inyección gira, sin efecto queda estacionado), foco de detección VIVO registrado en `core/systems/reflectorFocus` y `castShadow` por proximidad de cámara (40 m, escritura de propiedad por frame, sin React state) |
| `BossMoloch` | Orquestador de fases | pendiente (E16) |

Convención: los actores con cuerpo físico **componen** `BaseActor`; las entidades interactivas componen `InteractiveNode` como hijo (`KillVolume`, `DamageVolume`) o replican su contrato de registro (`FrequencyNode`, `CalibrationStation`). Antes de duplicar ese contrato una tercera vez, añadir el punto de extensión a la base.

### 2.6 Niveles (`scene/levels/`)

Un nivel son tres piezas (receta documentada en `levelFramework.tsx`):

1. **Manifiesto** en `core/config/levels.config.ts`: id, nombre, cota, estrato, ambiente (niebla `FogExp2`, acentos, preset de post-proceso), spawn, estaciones y puzles.
2. **Datos** en `scene/levels/level-NN/level-NN.data.ts`: solo transformas e ids (piezas de kit, suelos, nodos de frecuencia, volúmenes, estaciones, carteles, constantes de cada mecanismo).
3. **Entrada** `LevelNN.tsx`: composición fina que mapea los datos sobre las piezas compartidas (`LevelAmbience`, `LevelKit`, `LevelFloors`, `LevelSpawn`, `LevelSign`, `LevelFrequencySystems`) más los mecanismos de puzle propios del nivel.

- Los mecanismos de puzle son componentes de escena (presentación, cinemática y consumo del efecto del receptor). Las **reglas** viven en `core`: validaciones del Diapasón, latches (`saveStore`), Balanza y, más adelante, la cadena de resonancia.
- Sin división de código por nivel. **Flujo de campaña v0 (E07e parte 3):** el build de producción arranca en el nivel del guardado (`resolveBootLevelId` sobre el `levelId` del E05) o en N1 en partida nueva — `campaignStore` + `CampaignScene`, con registro de niveles en `scene/levels/index.ts`. `level:completed` con nivel siguiente avanza (persiste el guardado en la entrada del siguiente, fase `loading`, la pantalla de carga cubre la transición); sin nivel siguiente muestra el panel de fin de demo. Las escenas `?scene=` quedan como overrides solo en desarrollo (`import.meta.env.DEV`).

| Escena de desarrollo | Contenido | Etapa |
| --- | --- | --- |
| `?scene=sandbox` | Terreno de prueba de control: rampas 15°/30°/45°, escalera de 0.3 m, huecos de salto, pasillo de muros finos, foso letal | E02 |
| `?scene=frequency` | Sala de pruebas del Diapasón, la Estabilidad, la Calibración y el guardado: 3 emisores, 4 receptores, volúmenes de daño, `st-n1-01` | E03, E05 |
| `?scene=kit` | Vitrina de las 20 piezas del kit | E06 |
| `?scene=demo` | Demo del scaffold (fixtures de física + balizas); ya no es la escena por defecto | E07e |
| `?scene=platforms` | Sala de verificación de `MovingPlatform` (E11): barquilla lineal sobre canal, rotor y contenedor en anillo, todos gobernados por una inyección MEDIA en `rx.n3.plataforma` (25 % de velocidad); puentes `__teleport`/`__player`/`__platforms`/`__slowdown` | E11 |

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
    "volumes": { "master": 0.8, "ambient": 0.7, "mechanic": 0.9, "ui": 0.8 }
  }
}
```

Reglas:

- **Escritura atómica** (serializar con `try/catch`, luego un único `setItem`). Se escribe en: completar una calibración, fijar un latch de puzle, y cada cambio de ajustes (fusionando solo el bloque `settings`). No hay autoguardado por tiempo ni de posición libre.
- **Carga** al arrancar, antes de montar React. Si `schemaVersion` difiere o la validación estricta falla, el guardado se descarta y se arranca limpio con `save:discarded` (el aviso en pantalla llega en E19).
- `puzzlesSolved` admite ids de puzle y sub-flags con espacio de nombres ([SPEC 13 §8](13-fisica-plataformas-peligros.md)). Solo el id simple cuenta como «resuelto».
- `settings.colorblind` es un booleano (patrones por banda activados o no); el bus `mechanics` se serializa como `mechanic`. `sourceId` de una muestra no se persiste.
- `settings.reduceAberration` y `settings.sensitivity` son opcionales (cambio aditivo, `schemaVersion` sigue en 1): los guardados que no los traen cargan con sus valores por defecto ([RF-106](01-requisitos-funcionales.md)).
- El checkpoint de la Válvula de Balanza apunta a la **entrada del nivel siguiente** ([SPEC 05 §4.1](05-estabilidad-progreso.md)); mientras solo exista el nivel 1, cae a la entrada del nivel actual — nunca es `null`.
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

- **Idioma:** código, comentarios, commits e issues en inglés (AGENTS.md, regla 4). El texto de jugador es en español a través del catálogo de claves ([SPEC 11 §6](11-ui-hud.md)). La documentación de diseño (GDD, spec, plan) está escrita en español; AGENTS.md pide documentación en inglés: es una discrepancia abierta que debe resolver el proyecto. Mientras tanto, no se mezclan idiomas dentro de un mismo documento.
- **Frame:** nada de estado React por frame (AGENTS.md, regla 1). Lo mutable por frame va en runtimes (§2.3). El snapshot `readInput()` se consume exactamente una vez por frame, en el tick del jugador; los demás sistemas consultan `isActionHeld`.
- **Orden de montaje:** el coordinador de daño se monta después de sus volúmenes; los transportadores, antes que `<Player>`; los mecanismos que leen el registro de nodos, después de sus `FrequencyNode`.
- **Escena compone, `core` decide:** la escena no inventa reglas. Puede implementar la cinemática y la presentación de un mecanismo; las validaciones, los latches y los cómputos van en `core`.
- **Colisión:** los `.glb` no aportan colliders; se declaran aparte ([SPEC 13 §2](13-fisica-plataformas-peligros.md)).
- **Shaders** (Visión Esquemática, materiales de banda) viven en `scene/`, con parámetros de `core/config`.
- **`ui/`** solo lee stores y runtimes de `core`; no importa `scene/` ni `entities/`. Única excepción: `DebugPanel` lee el caché de assets.
- **Textos:** ningún texto de jugador escrito en un componente ni en datos de nivel (RF-109).
- **Cierre de etapa:** `npm run typecheck && npm run lint && npm run test && npm run build`; si se tocaron assets, `npm run assets:verify`; y documentación actualizada (RNF-015).
