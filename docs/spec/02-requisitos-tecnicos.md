# SPEC 02 — Requisitos técnicos e integración

> Estado: v1.0 · Base: scaffold existente (ver [README del repo](../../README.md)) · Este doc define **cómo** se construye, no **qué** se juega.

---

## 1. Requisitos no funcionales (RNF)

| ID | Requisito | Objetivo medible | Prio |
| --- | --- | --- | --- |
| RNF-001 | Rendimiento | 60 FPS a 1080p en GPU media (Apple M1 / GTX 1650) en niveles completos | P0 |
| RNF-002 | Draw calls | < 1500 por frame en nivel completo; decoración masiva instanciada (< 50 draw calls de decoración) | P0 |
| RNF-003 | Memoria | < 1.5 GB de pestaña; sin fugas al morir/reintentar (cada respawn reutiliza escena) | P0 |
| RNF-004 | Carga | Primer paint < 3 s; carga de nivel < 8 s en conexión 20 Mbps con caché vacía | P1 |
| RNF-005 | Peso de assets | Total `public/models` < 250 MB; por nivel < 40 MB; compresión Draco en > 200 KB | P0 |
| RNF-006 | Compatibilidad | Últimas 2 versiones de Chrome, Firefox, Edge y Safari (WebGL2, Web Audio, localStorage) | P0 |
| RNF-007 | Guardado | localStorage ≤ 64 KB, versionado con campo `schemaVersion`; corrupto → reset limpio con aviso | P0 |
| RNF-008 | Robustez de assets | Un .glb faltante/corrupto no tira la app: pantalla de error del nivel + log claro | P0 |
| RNF-009 | Calidad de código | `npm run typecheck`, `npm run lint` y `npm run build` sin errores en cada etapa cerrada | P0 |
| RNF-010 | Configurabilidad | Todo número de gameplay/access en `core/config/*.ts`; cero constantes mágicas en entidades | P0 |
| RNF-011 | Accesibilidad | Subtítulos, modo daltónico (patrones por banda), tamaño de subtítulos, reducción de aberración en pantalla | P1 |
| RNF-012 | Diagnóstico | `DebugPanel` existente extendido: FPS, draw calls, entidades, estado del Diapasón, Estabilidad, fase de enemigos | P1 |
| RNF-013 | Tests | Unit tests de `core/` (frecuencias, estabilidad, balanza, guardado) con Vitest; objetivo: reglas puras cubiertas | P2 |

## 2. Mapa de integración con el scaffold

El scaffold ya provee: bus de eventos tipado, stores fuera de React, configs, pipeline Blender (Draco + caché + nodos nombrados), `BaseActor`, `InteractiveNode`, rigs de escena y post-procesado. El desarrollo del juego **extiende** estas capas sin romper sus reglas de dependencia:

```text
core/config ← core/events ← core/store ← { assets-pipeline, entities, scene, ui }
```

### 2.1 Nuevos módulos en `core/`

| Ruta | Contenido |
| --- | --- |
| `core/systems/frequency.ts` | Lógica pura de muestras, ranuras, bandas, validación emisor→receptor (sin Three/React) |
| `core/systems/harmony.ts` | Lógica pura de Estabilidad: daño, umbrales, curvas de feedback (valores, no shaders) |
| `core/systems/balance.ts` | Lógica pura de La Balanza: registro de decisiones, cómputo de final, matriz de efectos |
| `core/config/frequency.config.ts` | Bandas, rangos, tiempos de cast, radios, costos del Diapasón |
| `core/config/harmony.config.ts` | Tasas de daño, umbrales, parámetros de respawn |
| `core/config/player.config.ts` | Velocidades, salto, cámara, parámetros de input |
| `core/config/enemies.config.ts` | Parámetros FSM de los 4 enemigos |
| `core/config/levels.config.ts` | Manifiesto de niveles: id, título, cota, ambient config, assets requeridos |
| `core/config/audio.config.ts` | Buses, ganancias, reglas de síntesis por banda |

### 2.2 Nuevos stores (`core/store/`)

| Store | Estado |
| --- | --- |
| `toolStore` | Ranuras (3× muestra o vacía/bloqueada), ranura activa, modo actual, bloqueo tras chillido con timestamp |
| `harmonyStore` | Estabilidad actual, fuentes de daño activas, último checkpoint |
| `balanceStore` | Decisiones tomadas (array de `{'cristal'\|'hierro'}` por nivel), cómputo derivado, final resuelto |
| `progressStore` | Nivel actual, checkpoints, ranuras desbloqueadas, puzles resueltos, settings de accesibilidad |

### 2.3 Nuevos eventos (`core/events/GameEventMap`)

```text
tool:mode-changed       { mode: 'absorb'|'inject'|'invert'|'pulse' }
tool:slot-changed       { slot: 0|1|2 }
tool:locked             { durationMs: 5000, reason: 'watcher-shriek' }
frequency:absorb-start  { nodeId, hz, band }
frequency:absorbed      { slot, hz, phase, band }
frequency:injected      { nodeId, hz, phase, band, accepted }
frequency:rejected      { nodeId, reason: 'band'|'range'|'locked' }
pulse:released          { position, radius }
harmony:changed         { value, delta, source }
harmony:depleted        { position }
harmony:restored        { stationId }
vision:toggled          { enabled }
enemy:alerted           { enemyId, position }
enemy:stunned           { enemyId, durationMs }
level:completed         { levelId }
balance:chosen          { levelId, choice: 'cristal'|'hierro' }
checkpoint:saved        { stationId, levelId }
player:died             { cause: 'stability'|'void' }
boss:phase-changed      { phase: 1|2|3 }
boss:defeated           { outcome: 'harmony-zero' }
```

Regla: la comunicación transversal viaja **solo** por estos eventos o stores; nunca referencias directas entre subsystemas.

### 2.4 Entidades (`entities/`)

| Entidad | Base | Nota |
| --- | --- | --- |
| `Player` | `BaseActor` | Cápsula + visual Kael + estados de movimiento |
| `FrequencyNode` | `InteractiveNode` | Emisor o receptor según datos; visual de banda |
| `CalibrationStation` | `InteractiveNode` | Checkpoint + restore |
| `BalanceValve` | `InteractiveNode` | Válvula de la Balanza |
| `WatcherAutomaton` / `RailHound` / `SearchlightTurret` / `SparkSwarm` | `BaseActor` | FSM en `onTick` |
| `BossMoloch` | `BaseActor` | Orquestador de fases |
| `MovingPlatform` / `Floodgate` / `GravityZone` / `ShadowCaster` | componentes escena | Cinemáticos, gobernados por frecuencia |

### 2.5 Niveles (`scene/levels/`)

- Un módulo por nivel: `scene/levels/level-01/` … `level-08/`, con composición declarativa (sin lógica de reglas: las reglas viven en `core`).
- `levels.config.ts` define el orden y el ambiente (niebla `FogExp2`, paleta de luces, preset de post-proceso) por estrato.
- Code-splitting por nivel (import dinámico del módulo del nivel) — ya previsto en la hoja de ruta del repo.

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

Verificación: `npm run assets:verify` tras cada lote de assets; los prompts de [docs/blender](../blender/README.md) incluyen el presupuesto por asset.

## 4. Esquema de guardado (localStorage, clave `furiapolis.save.v1`)

```jsonc
{
  "schemaVersion": 1,
  "levelId": "level-04",
  "checkpointId": "st-n4-02",
  "harmony": 100,
  "slots": [ { "hz": 42, "phase": 1, "band": "media" }, null, null ],
  "slotsUnlocked": 2,
  "balance": [ "cristal", "hierro", "hierro" ],
  "puzzlesSolved": [ "PUZ-03-B" ],
  "settings": { "quality": "high", "subs": true, "colorblind": "none", "volumes": { "master": 0.8, "ambient": 0.7, "mechanic": 0.8, "ui": 0.6 } }
}
```

Reglas: escritura atómica (JSON.stringify → try/catch); si `schemaVersion` difiere → descartar y crear limpio avisando en pantalla; `settings` se guarda también al cambiarlos (independiente del checkpoint).

## 5. Pipeline de assets (operación estándar)

1. Crear el asset en Blender siguiendo su prompt individual en [docs/blender](../blender/README.md).
2. Exportar `.glb` (glTF 2.0, Y-up, aplicar modificadores) a `public/models/<categoría>/<nombre>.glb`.
3. Comprimir con Draco nivel 7 si supera 200 KB (`gltf-pipeline`).
4. Registrar en `src/assets-pipeline/registry.ts` con el `asset id` indicado en el prompt.
5. Verificar con `npm run assets:verify` (mismo GLTFLoader del juego).
6. Consumir con `<BlenderAsset asset="…">` + `useNamedNode` para anclajes.

## 6. Estándares transversales

- Comentarios y UI en español; identificadores en inglés (convención del repo).
- Nada de lógica de juego dentro de `scene/`: escena compone, `core` decide.
- Shaders (Visión Esquemática, materiales de banda) viven en `scene/` como materiales/post-proceso, pero sus parámetros vienen de `core/config`.
- Mutación imperativa de three.js solo dentro de hooks de R3F (con excepciones de lint documentadas, como marca el repo).
- Cada etapa termina con: typecheck + lint + build OK, verificación de assets (si aplicó) y DoD de su plan de etapa.
