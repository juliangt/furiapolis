# FURIAPOLIS

**Scaffolding base de un videojuego 3D en navegador** con estética expresionista industrial / Art Déco (tipo _Metropolis_). Este repositorio es puramente **infraestructura técnica**: bucle de render, gestión de estado desacoplada, pipeline de assets de Blender y arquitectura extensible. **No contiene mecánicas de juego** ni assets finales — eso se construye encima.

![stack](https://img.shields.io/badge/React%2019-TypeScript%20strict-blue) ![three](https://img.shields.io/badge/three.js-r187-green) ![vite](https://img.shields.io/badge/Vite%208-Rolldown-purple)

## Stack

| Capa           | Tecnología                                                      |
| -------------- | --------------------------------------------------------------- |
| Bundler        | Vite 8 (+Rolldown), alias `@/` → `src/`                         |
| UI             | React 19, TypeScript 6 (`strict: true`)                         |
| Motor 3D       | `three` + `@react-three/fiber` + `@react-three/drei`            |
| Físicas        | `@react-three/rapier` (mundo activo, cuerpos de prueba mínimos) |
| Post-procesado | `@react-three/postprocessing` (Bloom + Vignette + ACES)         |
| Estado         | `zustand` (stores fuera de React)                               |
| Calidad        | ESLint (flat) + Prettier + `tsc -b`                             |

## Arranque

```bash
npm install
npm run dev          # http://localhost:5173
```

Scripts adicionales:

| Script                                  | Qué hace                                                        |
| --------------------------------------- | --------------------------------------------------------------- |
| `npm run build`                         | Typecheck (`tsc -b`) + build de producción                      |
| `npm run typecheck` / `lint` / `format` | Verificación y formateo                                         |
| `npm run assets`                        | Regenera los fixtures `.glb` de prueba en `public/models/test/` |
| `npm run assets:verify`                 | Valida los `.glb` con el mismo GLTFLoader que usa el juego      |

## Arquitectura

```text
src/
├── core/                  # Lógica pura: CERO dependencias de Three.js/React (runtime)
│   ├── store/             # Zustand: gameStore, settingsStore, debugStore
│   ├── events/            # Bus de eventos tipado (TypedEventBus + GameEventMap)
│   └── config/            # Todo lo tunable: cámara, física, calidad, luces, assets
├── assets-pipeline/       # Infraestructura de activos Blender
│   ├── loaders/           # useBlenderModel (Draco+caché), AssetCache, preload
│   ├── registry.ts        # Manifiesto central: ids → rutas .glb / texturas
│   ├── named-nodes-context.ts  # Contexto + hooks para nodos nombrados
│   └── BlenderAsset.tsx   # Componente genérico de instanciación de .glb
├── scene/                 # Capa R3F (render)
│   ├── Experience.tsx     # Composición principal (sin lógica)
│   ├── EnvironmentRig.tsx # Iluminación expresionista + niebla + sombras
│   ├── CameraRig.tsx      # Modos de cámara declarativos (orbit/cinemática/vigilancia)
│   ├── WorldBounds.tsx    # Suelo visual + colisionadores fijos perimetrales
│   ├── PostFX.tsx         # Pipeline post-procesado por preset de calidad
│   └── StatsSampler.tsx   # Muestreo de stats dentro del Canvas → debugStore
├── entities/              # Entidades base genéricas (sin género)
│   ├── BaseActor.tsx      # Cuerpo físico + visual placeholder + hook onTick
│   └── InteractiveNode.tsx# Hover/activación vía bus de eventos
├── ui/                    # Capa HTML superpuesta
│   ├── HUD.tsx            # Fase, pausa, calidad, modos de cámara
│   ├── LoadingScreen.tsx  # Pantalla Art Déco alimentada por useProgress
│   └── DebugPanel.tsx     # Diagnóstico: FPS, draw calls, entidades, toggles
└── App.tsx                # Canvas + Suspense + UI
```

### Reglas de dependencia (impedir acoplamiento)

```text
core/config ← core/events ← core/store ← { assets-pipeline, entities, scene, ui }
```

- **core** nunca importa de las capas superiores. Es puro y testeable sin DOM/WebGL.
- **scene** compone; no decide. Los parámetros viven en `core/config`.
- **ui** solo habla con stores y con su propio CSS; la escena no importa UI y viceversa.
- La comunicación transversal viaja por el **bus de eventos** o por **stores**, nunca por referencias directas entre subsistemas.

### Flujo de datos tipo

```text
HUD "Pausa" ──► gameStore.setPhase('paused') ──► <Physics paused>  (escena)
                    │
                    └─► gameEvents.emit('game:phase-changed') ──► cualquier sistema suscrito
```

## Pipeline de assets Blender

1. Exporta desde Blender como **glTF 2.0 (.glb)**, con **Aplicar transformaciones** y los objetos/nodos **nombrados** (los nombres llegan a `nodes`).
2. Coloca el archivo en `public/models/…`.
3. Regístralo en `src/assets-pipeline/registry.ts`:

```ts
export const MODEL_ASSETS = {
  'city.monolith': { url: '/models/city/monolith.glb', draco: true, source: 'blender-export' },
};
```

4. Úsalo: `<BlenderAsset asset="city.monolith" position={[0, 0, 0]} />`.
5. Para compresión **Draco**: `gltf-pipeline -i in.glb -o out.glb --draco.compressionLevel 7` y marca `draco: true` (la ruta del decodificador está en `core/config/assets.config.ts`; para producción, self-hospeda los binarios).

### Consumir nodos nombrados

```tsx
<BlenderAsset asset="city.monolith">
  <Anchor toNode="Spire" /> {/* o dentro del subárbol: */}
</BlenderAsset>;

// En cualquier hijo del asset:
const spire = useNamedNode('Spire');
```

También disponibles: `useNamedNodes()` (mapa completo), `nodeName="Spire"` (renderiza solo ese subárbol) y `onNodesReady={(nodes) => …}` (callback).

## Cómo extender

- **Nuevo modo de cámara**: añade una entrada a `CAMERA_CONFIG.modes` (`core/config/camera.config.ts`). Los modos scripted aceptan `drift` (órbita automática) o quedan fijos. `CameraRig` no cambia.
- **Nuevo evento**: añade la entrada a `GameEventMap` (`core/events/game-events.ts`); emite y suscríbete con tipado total.
- **Nueva entidad**: extiende `BaseActor` y usa `onTick(body, delta)` para el comportamiento por-frame sin tocar la base.
- **Ajuste visual**: intensidades de luces, paleta, niebla y bloom están en `core/config/environment.config.ts` y `quality.config.ts`.

## Convenciones

- Comentarios y UI en español; identificadores en inglés.
- imports con alias `@/`; barriles (`index.ts`) por módulo.
- Mutación imperativa de objetos three.js solo dentro de hooks de R3F (documentada con excepciones de lint donde aplica).
- Los fixtures `.glb` son generados (`npm run assets`) — los assets reales de Blender los sustituirán vía `registry.ts` sin tocar más código.

## Hoja de ruta (no incluida en esta fase)

Combate/puzzles/narrativa · controlador de personaje sobre `BaseActor.onTick` · audio · guardado (sincronizar stores) · code-splitting por nivel · self-host de decodificadores Draco · entorno HDR local.
