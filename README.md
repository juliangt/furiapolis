# FURIAPOLIS

**Base scaffolding for a 3D browser game** with an industrial expressionist / Art Déco aesthetic (à la _Metropolis_). This repository is purely **technical infrastructure**: render loop, decoupled state management, Blender asset pipeline, and an extensible architecture. **No game mechanics or final assets** — those are built on top.

If you are working on this repository with AI agents, read [`AGENTS.md`](./AGENTS.md) — it defines the mandatory system rules.

![stack](https://img.shields.io/badge/React%2019-TypeScript%20strict-blue) ![three](https://img.shields.io/badge/three.js-r187-green) ![vite](https://img.shields.io/badge/Vite%208-Rolldown-purple)

## Stack

| Layer          | Technology                                                       |
| -------------- | ---------------------------------------------------------------- |
| Bundler        | Vite 8 (+Rolldown), `@/` alias → `src/`                          |
| UI             | React 19, TypeScript 6 (`strict: true`)                          |
| 3D engine      | `three` + `@react-three/fiber` + `@react-three/drei`             |
| Physics        | `@react-three/rapier` (active world, minimal test bodies)        |
| Post-processing| `@react-three/postprocessing` (Bloom + Vignette + ACES)          |
| State          | `zustand` (stores outside React)                                 |
| Quality        | ESLint (flat) + Prettier + `tsc -b`                              |

## Getting started

```bash
npm install
npm run dev          # http://localhost:5173
```

Additional scripts:

| Script                                  | What it does                                                          |
| --------------------------------------- | --------------------------------------------------------------------- |
| `npm run build`                         | Typecheck (`tsc -b`) + production build                               |
| `npm run typecheck` / `lint` / `format` | Verification and formatting                                           |
| `npm run assets`                        | Regenerates the test `.glb` fixtures in `public/models/test/`         |
| `npm run assets:verify`                 | Validates the `.glb` files with the same GLTFLoader the game uses     |

## Architecture

```text
src/
├── core/                  # Pure logic: ZERO Three.js/React dependencies (runtime)
│   ├── store/             # Zustand: gameStore, settingsStore, debugStore
│   ├── events/            # Typed event bus (TypedEventBus + GameEventMap)
│   └── config/            # Everything tunable: camera, physics, quality, lights, assets
├── assets-pipeline/       # Blender asset infrastructure
│   ├── loaders/           # useBlenderModel (Draco+cache), AssetCache, preload
│   ├── registry.ts        # Central manifest: ids → .glb / texture paths
│   ├── named-nodes-context.ts  # Context + hooks for named nodes
│   └── BlenderAsset.tsx   # Generic .glb instancing component
├── scene/                 # R3F layer (render)
│   ├── Experience.tsx     # Main composition (no logic)
│   ├── EnvironmentRig.tsx # Expressionist lighting + fog + shadows
│   ├── CameraRig.tsx      # Declarative camera modes (orbit/cinematic/surveillance)
│   ├── WorldBounds.tsx    # Visual floor + fixed perimeter colliders
│   ├── PostFX.tsx         # Post-processing pipeline per quality preset
│   └── StatsSampler.tsx   # Stats sampling inside the Canvas → debugStore
├── entities/              # Generic base entities (genre-free)
│   ├── BaseActor.tsx      # Physics body + placeholder visual + onTick hook
│   └── InteractiveNode.tsx# Hover/activation via event bus
├── ui/                    # Overlay HTML layer
│   ├── HUD.tsx            # Phase, pause, quality, camera modes
│   ├── LoadingScreen.tsx  # Art Déco loading screen powered by useProgress
│   └── DebugPanel.tsx     # Diagnostics: FPS, draw calls, entities, toggles
└── App.tsx                # Canvas + Suspense + UI
```

### Dependency rules (prevent coupling)

```text
core/config ← core/events ← core/store ← { assets-pipeline, entities, scene, ui }
```

- **core** never imports from upper layers. It is pure and testable without DOM/WebGL.
- **scene** composes; it does not decide. Parameters live in `core/config`.
- **ui** only talks to stores and its own CSS; the scene does not import UI and vice versa.
- Cross-cutting communication travels through the **event bus** or **stores**, never through direct references between subsystems.

### Typed data flow

```text
HUD "Pause" ──► gameStore.setPhase('paused') ──► <Physics paused>  (scene)
                    │
                    └─► gameEvents.emit('game:phase-changed') ──► any subscribed system
```

## Blender asset pipeline

The full end-to-end flow (export checklist → folder/id assignment → Draco → registry entry template → `assets:verify`) is documented in [docs/blender/README.md](docs/blender/README.md).

1. Export from Blender as **glTF 2.0 (.glb)**, with **Apply Transforms** and objects/nodes **named** (names arrive in `nodes`).
2. Place the file in `public/models/…`.
3. Register it in `src/assets-pipeline/registry.ts`:

```ts
export const MODEL_ASSETS = {
  'city.monolith': { url: '/models/city/monolith.glb', draco: true, source: 'blender-export' },
};
```

4. Use it: `<BlenderAsset asset="city.monolith" position={[0, 0, 0]} />`.
5. For **Draco** compression: `gltf-pipeline -i in.glb -o out.glb --draco.compressionLevel 7` and set `draco: true` (the decoder path is in `core/config/assets.config.ts`; for production, self-host the binaries).

### Consuming named nodes

```tsx
<BlenderAsset asset="city.monolith">
  <Anchor toNode="Spire" /> {/* or inside the subtree: */}
</BlenderAsset>;

// In any child of the asset:
const spire = useNamedNode('Spire');
```

Also available: `useNamedNodes()` (full map), `nodeName="Spire"` (renders only that subtree) and `onNodesReady={(nodes) => …}` (callback).

## How to extend

- **New camera mode**: add an entry to `CAMERA_CONFIG.modes` (`core/config/camera.config.ts`). Scripted modes accept `drift` (automatic orbit) or stay fixed. `CameraRig` does not change.
- **New event**: add the entry to `GameEventMap` (`core/events/game-events.ts`); emit and subscribe with full typing.
- **New entity**: extend `BaseActor` and use `onTick(body, delta)` for per-frame behavior without touching the base.
- **Visual tweak**: light intensities, palette, fog, and bloom live in `core/config/environment.config.ts` and `quality.config.ts`.

## Conventions

- **Language**: all code, comments, and documentation in English. Player-facing game content (UI strings, narrative) is in **Spanish**, served through the translation layer (i18n) — see `AGENTS.md` rule 4. That layer is pending; meanwhile, do not hardcode new player-facing strings in components.
- Imports with the `@/` alias; barrel files (`index.ts`) per module.
- Imperative mutation of three.js objects only inside R3F hooks (documented with lint exceptions where applicable).
- The `.glb` fixtures are generated (`npm run assets`) — real Blender assets will replace them via `registry.ts` without touching any other code.

## Roadmap (not included in this phase)

Combat/puzzles/narrative · character controller on `BaseActor.onTick` · audio · save system (store sync) · i18n translation layer (Spanish game content) · code-splitting per level · self-hosted Draco decoders · local HDR environment.
